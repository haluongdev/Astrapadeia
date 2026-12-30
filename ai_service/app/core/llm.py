# app/core/llm.py
"""
Cổng gọi LLM chuẩn cho Astrapeidia AI Service.
- Mặc định ưu tiên model Gemini 4 Hydrogen (cấu hình qua GEMINI_MODEL / LLM_MODEL).
- Tối ưu tốc độ: dùng requests.Session (HTTP Keep-Alive), timeout gọn (25s), xoay model tức thì khi 404/unsupported.
- Hỗ trợ đa phương thức (văn bản + hình ảnh + âm thanh) và tìm kiếm web có trích nguồn (Google Search Grounding).
"""

import json
import os
import random
import re
import threading
import time
from contextvars import ContextVar, Token
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Sequence, Tuple
from urllib.parse import quote

import requests
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=ENV_PATH)

DEFAULT_GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
DEFAULT_OPENAI_URL = "https://api.openai.com/v1/chat/completions"

LLM_API_KEY = os.getenv("LLM_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY")
LLM_URL = os.getenv("LLM_URL", DEFAULT_GEMINI_URL)
LLM_MODEL = os.getenv("LLM_MODEL") or os.getenv("GEMINI_MODEL") or "gemini-2.5-flash"
LLM_TIMEOUT = int(os.getenv("LLM_TIMEOUT_SECONDS", "25"))

# Tái sử dụng kết nối TCP/TLS để giảm độ trễ mỗi lượt gọi LLM
_HTTP_SESSION = requests.Session()
_ADAPTER = requests.adapters.HTTPAdapter(pool_connections=16, pool_maxsize=32)
_HTTP_SESSION.mount("https://", _ADAPTER)
_HTTP_SESSION.mount("http://", _ADAPTER)


@dataclass(frozen=True)
class TokenUsage:
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    model: Optional[str] = None
    step: str = "generation"


@dataclass
class UsageAccumulator:
    """Bộ cộng dồn token an toàn luồng (mutated in-place) gắn qua ContextVar cho từng request."""

    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    has_usage: bool = False
    model_used: Optional[str] = None
    by_step: Dict[str, Dict[str, int]] = field(default_factory=dict)
    calls: int = 0
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False, compare=False)

    def record_model(self, model: Optional[str], step: Optional[str] = None) -> None:
        m = str(model or "").strip()
        if not m:
            return
        eff_step = str(step or "generation").strip() or "generation"
        with self._lock:
            if self.model_used is None or eff_step in ("generation", "multimodal", "external_fallback"):
                self.model_used = m

    def add(
        self,
        prompt_tokens: int,
        completion_tokens: int,
        total_tokens: Optional[int] = None,
        *,
        model: Optional[str] = None,
        step: str = "generation",
    ) -> None:
        p = max(0, int(prompt_tokens or 0))
        c = max(0, int(completion_tokens or 0))
        t = max(0, int(total_tokens)) if total_tokens is not None else (p + c)
        if t == 0 and (p > 0 or c > 0):
            t = p + c
        eff_step = str(step or "generation").strip() or "generation"
        with self._lock:
            self.prompt_tokens += p
            self.completion_tokens += c
            self.total_tokens += t
            self.has_usage = True
            self.calls += 1
            if model:
                m = str(model).strip()
                if m and (self.model_used is None or eff_step in ("generation", "multimodal", "external_fallback")):
                    self.model_used = m
            bucket = self.by_step.get(eff_step)
            if bucket is None:
                bucket = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0, "calls": 0}
                self.by_step[eff_step] = bucket
            bucket["prompt_tokens"] += p
            bucket["completion_tokens"] += c
            bucket["total_tokens"] += t
            bucket["calls"] += 1

    def to_dict(self) -> Optional[Dict[str, Any]]:
        with self._lock:
            if not self.has_usage:
                return None
            return {
                "prompt_tokens": self.prompt_tokens,
                "completion_tokens": self.completion_tokens,
                "total_tokens": self.total_tokens,
                "by_step": {k: dict(v) for k, v in self.by_step.items()},
            }


@dataclass(frozen=True)
class LlmRuntimeConfig:
    """Cấu hình LLM động theo từng request nội bộ đã xác thực từ PHP (ẩn api_key khỏi repr/log)."""

    provider: str = "gemini"
    model: Optional[str] = None
    api_key: Optional[str] = None
    base_url: Optional[str] = None

    def __repr__(self) -> str:
        masked = "***" if (self.api_key or "").strip() else ""
        return (
            f"LlmRuntimeConfig(provider={self.provider!r}, model={self.model!r}, "
            f"api_key={masked!r}, base_url={self.base_url!r})"
        )


_USAGE_CTX: ContextVar[Optional[UsageAccumulator]] = ContextVar("astrapeidia_llm_usage", default=None)
_STEP_CTX: ContextVar[str] = ContextVar("astrapeidia_llm_step", default="generation")
_LLM_CONFIG_CTX: ContextVar[Optional[LlmRuntimeConfig]] = ContextVar("astrapeidia_llm_config", default=None)

_KEY_QUERY_RE = re.compile(r"([?&]key=)[^&\s\"']+", re.IGNORECASE)
_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9._\-]{12,}", re.IGNORECASE)
_KNOWN_SECRET_RE = re.compile(r"\b(?:AIza[0-9A-Za-z_\-]{16,}|sk-[A-Za-z0-9_\-]{16,})\b")


def normalize_llm_runtime_config(
    provider: Optional[str] = None,
    model: Optional[str] = None,
    api_key: Optional[str] = None,
    base_url: Optional[str] = None,
) -> Optional[LlmRuntimeConfig]:
    p = str(provider or "").strip().lower()
    m = str(model or "").strip() or None
    k = str(api_key or "").strip().strip('"').strip("'") or None
    u = str(base_url or "").strip() or None
    if not (p or m or k or u):
        return None
    eff_provider = p if p in ("gemini", "openai") else "gemini"
    if u and not (u.startswith("https://") or u.startswith("http://")):
        u = None
    return LlmRuntimeConfig(provider=eff_provider, model=m, api_key=k, base_url=u)


def bind_llm_config(cfg: Optional[LlmRuntimeConfig]) -> Token:
    return _LLM_CONFIG_CTX.set(cfg)


def reset_llm_config(token: Token) -> None:
    _LLM_CONFIG_CTX.reset(token)


def get_active_llm_config() -> Optional[LlmRuntimeConfig]:
    return _LLM_CONFIG_CTX.get()


class _UseLlmConfig:
    """Context manager không dùng generator để tránh `gen.throw()` trên frozen exception (LLMFailure)."""

    def __init__(self, cfg: Optional[LlmRuntimeConfig]) -> None:
        self._cfg = cfg
        self._token: Optional[Token] = None

    def __enter__(self) -> Optional[LlmRuntimeConfig]:
        self._token = _LLM_CONFIG_CTX.set(self._cfg)
        return self._cfg

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> bool:
        if self._token is not None:
            _LLM_CONFIG_CTX.reset(self._token)
            self._token = None
        return False


def use_llm_config(cfg: Optional[LlmRuntimeConfig]) -> _UseLlmConfig:
    return _UseLlmConfig(cfg)


def redact_secret(text: Any, secret: Optional[str] = None) -> str:
    """Gỡ bỏ API key khỏi chuỗi lỗi/URL/log để đảm bảo không bao giờ lộ cleartext key."""
    out = str(text or "")
    if not out:
        return ""
    candidates: List[str] = []
    if secret:
        candidates.append(secret.strip())
    active = _LLM_CONFIG_CTX.get()
    if active and active.api_key:
        candidates.append(active.api_key.strip())
    for raw in candidates:
        if len(raw) >= 8:
            out = out.replace(raw, "[REDACTED]")
            encoded = quote(raw, safe="")
            if encoded and encoded != raw:
                out = out.replace(encoded, "[REDACTED]")
    out = _KEY_QUERY_RE.sub(r"\1[REDACTED]", out)
    out = _BEARER_RE.sub(r"\1[REDACTED]", out)
    out = _KNOWN_SECRET_RE.sub("[REDACTED]", out)
    return out


def create_usage_accumulator() -> UsageAccumulator:
    return UsageAccumulator()


def bind_usage_accumulator(acc: Optional[UsageAccumulator]) -> Token:
    return _USAGE_CTX.set(acc)


def reset_usage_accumulator(token: Token) -> None:
    _USAGE_CTX.reset(token)


def get_active_usage_accumulator() -> Optional[UsageAccumulator]:
    return _USAGE_CTX.get()


class _TrackLlmUsage:
    """Context manager không dùng generator để không gọi `gen.throw()` lên frozen exception (LLMFailure)."""

    def __init__(self, acc: Optional[UsageAccumulator] = None) -> None:
        self._acc = acc if acc is not None else UsageAccumulator()
        self._token: Optional[Token] = None

    def __enter__(self) -> UsageAccumulator:
        self._token = _USAGE_CTX.set(self._acc)
        return self._acc

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> bool:
        if self._token is not None:
            _USAGE_CTX.reset(self._token)
            self._token = None
        return False


class _LlmStep:
    """Context manager gắn tên bước gọi LLM (rewrite/rerank/generation/external_fallback/multimodal)."""

    def __init__(self, step_name: str) -> None:
        self._step = str(step_name or "generation").strip() or "generation"
        self._token: Optional[Token] = None

    def __enter__(self) -> None:
        self._token = _STEP_CTX.set(self._step)

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> bool:
        if self._token is not None:
            _STEP_CTX.reset(self._token)
            self._token = None
        return False


def track_llm_usage(acc: Optional[UsageAccumulator] = None) -> _TrackLlmUsage:
    return _TrackLlmUsage(acc)


def llm_step(step_name: str) -> _LlmStep:
    return _LlmStep(step_name)


def _safe_non_neg_int(val: Any) -> Optional[int]:
    if val is None or isinstance(val, bool):
        return None
    try:
        n = int(val)
        return n if n >= 0 else None
    except (TypeError, ValueError):
        return None


def normalize_usage(raw_usage: Any) -> Optional[Tuple[int, int, int]]:
    """Chuẩn hóa usage từ OpenAI (`usage`) hoặc Gemini Native (`usageMetadata`)."""
    if not isinstance(raw_usage, dict) or not raw_usage:
        return None

    # OpenAI / OpenAI-compatible (Chat Completions + Responses API aliases)
    prompt_t = _safe_non_neg_int(raw_usage.get("prompt_tokens"))
    if prompt_t is None:
        prompt_t = _safe_non_neg_int(raw_usage.get("input_tokens"))
    if prompt_t is None:
        prompt_t = _safe_non_neg_int(raw_usage.get("promptTokenCount"))

    comp_t = _safe_non_neg_int(raw_usage.get("completion_tokens"))
    if comp_t is None:
        comp_t = _safe_non_neg_int(raw_usage.get("output_tokens"))
    if comp_t is None:
        comp_t = _safe_non_neg_int(raw_usage.get("candidatesTokenCount"))

    thoughts_t = _safe_non_neg_int(raw_usage.get("thoughtsTokenCount"))

    total_t = _safe_non_neg_int(raw_usage.get("total_tokens"))
    if total_t is None:
        total_t = _safe_non_neg_int(raw_usage.get("totalTokenCount"))

    if prompt_t is None and comp_t is None and total_t is None:
        return None

    p = prompt_t or 0
    if comp_t is not None:
        c = comp_t + (thoughts_t or 0)
    elif total_t is not None and total_t >= p:
        c = total_t - p
    else:
        c = thoughts_t or 0

    t = total_t if total_t is not None else (p + c)
    if t < p + c:
        t = p + c
    return (p, c, t)


def record_usage(
    raw_usage: Any,
    *,
    model: Optional[str] = None,
    step: Optional[str] = None,
    accumulator: Optional[UsageAccumulator] = None,
) -> None:
    """Ghi nhận token usage vào accumulator hiện hành (fail-safe nếu không có accumulator hoặc usage)."""
    acc = accumulator if accumulator is not None else _USAGE_CTX.get()
    if acc is None:
        return
    eff_step = str(step or _STEP_CTX.get() or "generation").strip() or "generation"
    acc.record_model(model, step=eff_step)
    parsed = normalize_usage(raw_usage)
    if parsed is not None:
        acc.add(parsed[0], parsed[1], parsed[2], model=model, step=eff_step)


@dataclass(frozen=True)
class LLMFailure(Exception):
    kind: str  # "rate_limit" | "token_limit" | "auth" | "not_found" | "timeout" | "http" | "network" | "unknown"
    message: str
    status_code: Optional[int] = None
    model: Optional[str] = None

    def __str__(self) -> str:
        s = f"{self.kind}: {self.message}"
        if self.status_code is not None:
            s += f" (status={self.status_code})"
        if self.model:
            s += f" (model={self.model})"
        return s


def _parse_failure(resp: requests.Response, model: str, secret: Optional[str] = None) -> LLMFailure:
    status = resp.status_code
    text = (resp.text or "").strip()
    err_msg = ""
    err_type = ""
    try:
        j = resp.json()
        if isinstance(j, dict) and isinstance(j.get("error"), dict):
            err_msg = str(j["error"].get("message") or "").strip()
            err_type = str(j["error"].get("type") or j["error"].get("status") or "").strip()
    except Exception:
        pass

    msg = redact_secret(err_msg or text or f"HTTP {status}", secret)
    msg_l = msg.lower()
    err_type_l = err_type.lower()

    if status == 404 or "not found" in msg_l or "is not supported" in msg_l:
        return LLMFailure(kind="not_found", message=msg, status_code=status, model=model)
    if status == 429 or "rate limit" in msg_l or "too many requests" in msg_l or "rate_limit" in err_type_l:
        return LLMFailure(kind="rate_limit", message=msg, status_code=status, model=model)
    if (
        "context length" in msg_l
        or "maximum context" in msg_l
        or "too many tokens" in msg_l
        or "token limit" in msg_l
        or "context_window_exceeded" in err_type_l
    ):
        return LLMFailure(kind="token_limit", message=msg, status_code=status, model=model)
    if (
        status in (401, 403)
        or "invalid api key" in msg_l
        or "api key not valid" in msg_l
        or "api_key_invalid" in msg_l
        or "unauthorized" in msg_l
    ):
        return LLMFailure(kind="auth", message=msg, status_code=status, model=model)
    if status >= 500:
        return LLMFailure(kind="http", message=msg, status_code=status, model=model)
    return LLMFailure(kind="unknown", message=msg, status_code=status, model=model)


def _sleep_with_jitter(seconds: float) -> None:
    seconds = max(0.0, float(seconds))
    jitter = random.uniform(0.0, min(0.4, seconds * 0.1))
    time.sleep(seconds + jitter)


def _compute_backoff(attempt: int, base: float = 0.8, cap: float = 4.0) -> float:
    return min(cap, base * max(1, attempt))


def _resolve_provider() -> str:
    cfg = _LLM_CONFIG_CTX.get()
    if cfg is not None and cfg.provider in ("gemini", "openai"):
        return cfg.provider
    env_provider = (os.getenv("AI_PROVIDER") or "").strip().lower()
    if env_provider in ("gemini", "openai"):
        return env_provider
    env_url = (os.getenv("LLM_URL") or LLM_URL or "").lower()
    if "api.openai.com" in env_url:
        return "openai"
    return "gemini"


def _resolve_url(provider: Optional[str] = None) -> str:
    eff_provider = provider or _resolve_provider()
    cfg = _LLM_CONFIG_CTX.get()
    if eff_provider == "openai":
        if cfg is not None and cfg.base_url:
            return cfg.base_url
        return (os.getenv("OPENAI_BASE_URL") or DEFAULT_OPENAI_URL).strip() or DEFAULT_OPENAI_URL
    if cfg is not None and cfg.base_url and "api.openai.com" not in cfg.base_url.lower():
        return cfg.base_url
    return (os.getenv("LLM_URL") or LLM_URL or DEFAULT_GEMINI_URL).strip() or DEFAULT_GEMINI_URL


def _resolve_model_chain(
    model: Optional[str],
    fallback_models: Optional[Sequence[str]],
    provider: Optional[str] = None,
) -> List[str]:
    eff_provider = provider or _resolve_provider()
    cfg = _LLM_CONFIG_CTX.get()
    cfg_model = (cfg.model or "").strip() if cfg is not None else ""
    if eff_provider == "openai":
        primary = (model or cfg_model or os.getenv("OPENAI_MODEL") or "gpt-4o-mini").strip()
    else:
        primary = (model or cfg_model or os.getenv("LLM_MODEL") or os.getenv("GEMINI_MODEL") or LLM_MODEL).strip()

    if fallback_models is not None:
        fallbacks = [str(m).strip() for m in fallback_models if str(m).strip()]
    elif eff_provider == "openai":
        env_openai_fb = [m.strip() for m in os.getenv("OPENAI_FALLBACK_MODELS", "").split(",") if m.strip()]
        fallbacks = env_openai_fb if env_openai_fb else (["gpt-4o-mini"] if primary != "gpt-4o-mini" else [])
    else:
        env_fb = [m.strip() for m in os.getenv("LLM_FALLBACK_MODELS", "").split(",") if m.strip()]
        fallbacks = env_fb if env_fb else ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-flash"]
    chain: List[str] = []
    for m in [primary] + fallbacks:
        if m and m not in chain:
            chain.append(m)
    return chain


def _resolve_api_key(provider: Optional[str] = None) -> str:
    eff_provider = provider or _resolve_provider()
    cfg = _LLM_CONFIG_CTX.get()
    if cfg is not None and cfg.api_key:
        api_key = cfg.api_key
    elif eff_provider == "openai":
        api_key = os.getenv("OPENAI_API_KEY") or os.getenv("LLM_API_KEY") or LLM_API_KEY
    else:
        api_key = os.getenv("LLM_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY") or LLM_API_KEY
    cleaned = (api_key or "").strip().strip('"').strip("'")
    if not cleaned:
        raise LLMFailure(
            kind="auth",
            message="LLM_API_KEY / GEMINI_API_KEY chưa được cấu hình trong biến môi trường hoặc cấu hình AI hệ thống",
            status_code=401,
        )
    if len(cleaned) < 8 or any(ch.isspace() for ch in cleaned):
        raise LLMFailure(
            kind="auth",
            message=(
                f"LLM_API_KEY / GEMINI_API_KEY không hợp lệ (độ dài={len(cleaned)} ký tự hoặc chứa khoảng trắng). "
                "Vui lòng kiểm tra lại API key trong Cấu hình AI hệ thống hoặc tệp .env."
            ),
            status_code=401,
        )
    return cleaned


def _build_chat_messages(
    prompt: str,
    system_instruction: Optional[str] = None,
    history: Optional[Sequence[Dict[str, Any]]] = None,
) -> List[Dict[str, str]]:
    messages: List[Dict[str, str]] = []
    if system_instruction and system_instruction.strip():
        messages.append({"role": "system", "content": system_instruction.strip()})
    if history:
        for turn in list(history)[-6:]:
            if not isinstance(turn, dict):
                continue
            role = str(turn.get("role") or "").strip().lower()
            content = str(turn.get("content") or "").strip()
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content[:1200]})
    messages.append({"role": "user", "content": prompt})
    return messages


def generate_answer(
    prompt: str,
    temperature: float = 0.15,
    *,
    system_instruction: Optional[str] = None,
    history: Optional[Sequence[Dict[str, Any]]] = None,
    model: Optional[str] = None,
    fallback_models: Optional[Sequence[str]] = None,
    max_retries_per_model: int = 2,
    max_tokens: Optional[int] = None,
) -> str:
    """Sinh câu trả lời văn bản nhanh qua OpenAI-compatible endpoint với HTTP Keep-Alive."""
    provider = _resolve_provider()
    api_key = _resolve_api_key(provider)
    model_chain = _resolve_model_chain(model, fallback_models, provider)
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    url = _resolve_url(provider)
    last_failure: Optional[LLMFailure] = None

    messages = _build_chat_messages(prompt, system_instruction=system_instruction, history=history)

    for m in model_chain:
        payload: Dict[str, Any] = {
            "model": m,
            "messages": messages,
            "temperature": temperature,
        }
        if max_tokens:
            payload["max_tokens"] = max_tokens

        for attempt in range(1, max(1, int(max_retries_per_model)) + 1):
            try:
                response = _HTTP_SESSION.post(url, headers=headers, json=payload, timeout=LLM_TIMEOUT)
            except requests.Timeout as exc:
                last_failure = LLMFailure(kind="timeout", message=redact_secret(str(exc), api_key), model=m)
                _sleep_with_jitter(_compute_backoff(attempt))
                continue
            except requests.RequestException as exc:
                last_failure = LLMFailure(kind="network", message=redact_secret(str(exc), api_key), model=m)
                _sleep_with_jitter(_compute_backoff(attempt))
                continue

            if response.status_code == 200:
                data = response.json()
                record_usage(
                    data.get("usage") or data.get("usageMetadata"),
                    model=str(data.get("model") or m),
                )
                return data["choices"][0]["message"]["content"].strip()

            failure = _parse_failure(response, model=m, secret=api_key)
            last_failure = failure
            if failure.kind == "auth":
                raise failure
            # Đổi model ngay lập tức nếu model không tồn tại hoặc quá giới hạn token/rate
            if failure.kind in ("not_found", "token_limit", "unknown"):
                break
            if failure.kind == "rate_limit":
                break
            _sleep_with_jitter(_compute_backoff(attempt))

    raise last_failure or LLMFailure(kind="unknown", message="Không nhận được phản hồi từ LLM")


def stream_answer(
    prompt: str,
    temperature: float = 0.15,
    *,
    system_instruction: Optional[str] = None,
    history: Optional[Sequence[Dict[str, Any]]] = None,
    model: Optional[str] = None,
    fallback_models: Optional[Sequence[str]] = None,
    max_tokens: Optional[int] = None,
) -> Iterator[str]:
    """
    Stream từng token thật từ OpenAI-compatible SSE endpoint (`stream: true`).
    - Xoay `model_chain` tự động nếu model đầu lỗi trước khi phát token đầu tiên.
    - Nếu lỗi xảy ra sau khi đã phát token, ném LLMFailure ngay để lớp trên phát `event: error`.
    """
    provider = _resolve_provider()
    api_key = _resolve_api_key(provider)
    model_chain = _resolve_model_chain(model, fallback_models, provider)
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "Accept": "text/event-stream",
    }
    url = _resolve_url(provider)
    last_failure: Optional[LLMFailure] = None
    messages = _build_chat_messages(prompt, system_instruction=system_instruction, history=history)

    # Giữ tham chiếu accumulator/step hiện hành làm lớp dự phòng an toàn qua các bước yield
    bound_acc = _USAGE_CTX.get()
    bound_step = _STEP_CTX.get()

    for m in model_chain:
        include_usage_variants = (True, False)
        for include_usage in include_usage_variants:
            payload: Dict[str, Any] = {
                "model": m,
                "messages": messages,
                "temperature": temperature,
                "stream": True,
            }
            if include_usage:
                payload["stream_options"] = {"include_usage": True}
            if max_tokens:
                payload["max_tokens"] = max_tokens

            yielded_any = False
            recorded = False
            stream_usage: Optional[Dict[str, Any]] = None
            stream_model: str = m
            response: Optional[requests.Response] = None
            try:
                response = _HTTP_SESSION.post(
                    url,
                    headers=headers,
                    json=payload,
                    timeout=(10, LLM_TIMEOUT),
                    stream=True,
                )
                if response.status_code != 200:
                    failure = _parse_failure(response, model=m, secret=api_key)
                    last_failure = failure
                    if failure.kind == "auth":
                        raise failure
                    err_l = (failure.message or "").lower()
                    if (
                        include_usage
                        and response.status_code in (400, 422)
                        and any(
                            kw in err_l
                            for kw in ("stream_options", "include_usage", "unknown", "unrecognized", "invalid", "extra")
                        )
                    ):
                        # Provider không hỗ trợ `stream_options` -> thử lại cùng model không gửi `stream_options`
                        continue
                    break

                response.encoding = "utf-8"
                for raw_line in response.iter_lines(decode_unicode=True):
                    if raw_line is None:
                        continue
                    line = raw_line.strip()
                    if not line or line.startswith(":"):
                        continue
                    if not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if not data_str:
                        continue
                    if data_str == "[DONE]":
                        break
                    try:
                        chunk_json = json.loads(data_str)
                    except Exception:
                        continue
                    if isinstance(chunk_json, dict):
                        if chunk_json.get("model"):
                            stream_model = str(chunk_json["model"])
                        # Đọc usage TRƯỚC khi kiểm tra `choices` vì chunk cuối cùng của OpenAI/Gemini thường có `choices: []`
                        chunk_usage = chunk_json.get("usage") or chunk_json.get("usageMetadata")
                        if isinstance(chunk_usage, dict) and normalize_usage(chunk_usage) is not None:
                            stream_usage = chunk_usage
                    choices = chunk_json.get("choices") if isinstance(chunk_json, dict) else None
                    if not isinstance(choices, list) or not choices:
                        continue
                    choice0 = choices[0] or {}
                    delta_obj = choice0.get("delta") if isinstance(choice0, dict) else None
                    token_text = None
                    if isinstance(delta_obj, dict) and isinstance(delta_obj.get("content"), str):
                        token_text = delta_obj["content"]
                    elif isinstance(choice0, dict) and isinstance(choice0.get("message"), dict):
                        msg_c = choice0["message"].get("content")
                        if isinstance(msg_c, str):
                            token_text = msg_c
                    if token_text:
                        yielded_any = True
                        yield token_text

                if yielded_any:
                    record_usage(
                        stream_usage,
                        model=stream_model,
                        step=_STEP_CTX.get() or bound_step,
                        accumulator=_USAGE_CTX.get() or bound_acc,
                    )
                    recorded = True
                    return
                last_failure = LLMFailure(kind="unknown", message="Luồng LLM trả về rỗng", model=m)
                break
            except LLMFailure:
                raise
            except requests.Timeout as exc:
                failure = LLMFailure(kind="timeout", message=redact_secret(str(exc), api_key), model=m)
                if yielded_any:
                    raise failure
                last_failure = failure
                break
            except requests.RequestException as exc:
                failure = LLMFailure(kind="network", message=redact_secret(str(exc), api_key), model=m)
                if yielded_any:
                    raise failure
                last_failure = failure
                break
            finally:
                if yielded_any and not recorded:
                    record_usage(
                        stream_usage,
                        model=stream_model,
                        step=_STEP_CTX.get() or bound_step,
                        accumulator=_USAGE_CTX.get() or bound_acc,
                    )
                if response is not None:
                    try:
                        response.close()
                    except Exception:
                        pass

    raise last_failure or LLMFailure(kind="unknown", message="Không nhận được luồng phản hồi từ LLM")


def _build_openai_multimodal_messages(
    prompt: str,
    *,
    system_instruction: Optional[str] = None,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
) -> List[Dict[str, Any]]:
    messages: List[Dict[str, Any]] = []
    if system_instruction and system_instruction.strip():
        messages.append({"role": "system", "content": system_instruction.strip()})
    if image_base64:
        clean_b64 = image_base64.split(",", 1)[-1].strip()
        mime = image_mime or "image/jpeg"
        messages.append(
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{clean_b64}"}},
                ],
            }
        )
    else:
        messages.append({"role": "user", "content": prompt})
    return messages


def generate_multimodal_answer(
    prompt: str,
    *,
    system_instruction: Optional[str] = None,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
    audio_base64: Optional[str] = None,
    audio_mime: Optional[str] = None,
    use_google_search: bool = False,
    temperature: float = 0.2,
    model: Optional[str] = None,
    max_output_tokens: int = 2048,
) -> Tuple[str, List[Dict[str, str]], str]:
    """
    Gọi LLM đa phương thức (Gemini Native API hỗ trợ ảnh/âm thanh/Google Search Grounding,
    hoặc OpenAI-compatible Vision Chat Completions khi provider='openai').
    Trả về: (noi_dung_tra_loi, danh_sach_nguon_web, ten_model_da_dung).
    """
    provider = _resolve_provider()
    api_key = _resolve_api_key(provider)
    model_chain = _resolve_model_chain(model, None, provider)

    if provider == "openai":
        url = _resolve_url("openai")
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        messages = _build_openai_multimodal_messages(
            prompt,
            system_instruction=system_instruction,
            image_base64=image_base64,
            image_mime=image_mime,
        )
        last_failure: Optional[LLMFailure] = None
        for m in model_chain:
            payload: Dict[str, Any] = {
                "model": m,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max(128, int(max_output_tokens)),
            }
            try:
                resp = _HTTP_SESSION.post(url, headers=headers, json=payload, timeout=LLM_TIMEOUT)
            except requests.RequestException as exc:
                last_failure = LLMFailure(kind="network", message=redact_secret(str(exc), api_key), model=m)
                continue
            if resp.status_code == 200:
                data = resp.json()
                answer_text = str(((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
                used_model = str(data.get("model") or m)
                if answer_text:
                    record_usage(data.get("usage") or data.get("usageMetadata"), model=used_model)
                    return answer_text, [], used_model
            failure = _parse_failure(resp, model=m, secret=api_key)
            last_failure = failure
            if failure.kind == "auth":
                raise failure
            continue
        raise last_failure or LLMFailure(kind="unknown", message="Không thể gọi OpenAI đa phương thức")

    parts: List[Dict[str, Any]] = []
    if image_base64:
        clean_b64 = image_base64.split(",", 1)[-1].strip()
        parts.append({
            "inline_data": {
                "mime_type": image_mime or "image/jpeg",
                "data": clean_b64,
            }
        })
    if audio_base64:
        clean_b64 = audio_base64.split(",", 1)[-1].strip()
        parts.append({
            "inline_data": {
                "mime_type": audio_mime or "audio/webm",
                "data": clean_b64,
            }
        })
    parts.append({"text": prompt})

    body: Dict[str, Any] = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max(128, int(max_output_tokens))},
    }
    if system_instruction and system_instruction.strip():
        body["systemInstruction"] = {"parts": [{"text": system_instruction.strip()}]}
    if use_google_search:
        body["tools"] = [{"google_search": {}}]

    last_failure: Optional[LLMFailure] = None
    encoded_key = quote(api_key, safe="")
    native_headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}
    for m in model_chain:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={encoded_key}"
        try:
            resp = _HTTP_SESSION.post(endpoint, headers=native_headers, json=body, timeout=LLM_TIMEOUT)
        except requests.RequestException as exc:
            last_failure = LLMFailure(kind="network", message=redact_secret(str(exc), api_key), model=m)
            continue

        if resp.status_code == 200:
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                continue
            cand = candidates[0]
            content_parts = (cand.get("content") or {}).get("parts") or []
            answer_text = "".join(str(p.get("text") or "") for p in content_parts).strip()

            web_sources: List[Dict[str, str]] = []
            grounding = cand.get("groundingMetadata") or {}
            for chunk in grounding.get("groundingChunks") or []:
                web = chunk.get("web") or {}
                uri = str(web.get("uri") or "").strip()
                title = str(web.get("title") or "").strip()
                if uri:
                    web_sources.append({"title": title or uri, "url": uri})
            if answer_text:
                record_usage(
                    data.get("usageMetadata") or data.get("usage"),
                    model=m,
                )
                return answer_text, web_sources, m

        failure = _parse_failure(resp, model=m, secret=api_key)
        last_failure = failure
        if failure.kind == "auth":
            raise failure
        # Thử model tiếp theo ngay lập tức nếu model chưa sẵn sàng
        continue

    raise last_failure or LLMFailure(kind="unknown", message="Không thể gọi Gemini đa phương thức")


def stream_multimodal_answer(
    prompt: str,
    *,
    system_instruction: Optional[str] = None,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
    audio_base64: Optional[str] = None,
    audio_mime: Optional[str] = None,
    temperature: float = 0.2,
    model: Optional[str] = None,
    max_output_tokens: int = 2048,
) -> Iterator[str]:
    """
    Stream từng token thật từ Gemini Native SSE endpoint (`:streamGenerateContent?alt=sse`)
    hoặc OpenAI Vision SSE (`stream: true`) khi provider='openai'.
    Tự động đọc usage vào `UsageAccumulator` hiện hành.
    """
    provider = _resolve_provider()
    api_key = _resolve_api_key(provider)
    model_chain = _resolve_model_chain(model, None, provider)
    bound_acc = _USAGE_CTX.get()
    bound_step = _STEP_CTX.get()

    if provider == "openai":
        url = _resolve_url("openai")
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
        }
        messages = _build_openai_multimodal_messages(
            prompt,
            system_instruction=system_instruction,
            image_base64=image_base64,
            image_mime=image_mime,
        )
        last_failure: Optional[LLMFailure] = None
        for m in model_chain:
            payload: Dict[str, Any] = {
                "model": m,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max(128, int(max_output_tokens)),
                "stream": True,
                "stream_options": {"include_usage": True},
            }
            yielded_any = False
            recorded = False
            stream_usage: Optional[Dict[str, Any]] = None
            stream_model = m
            response: Optional[requests.Response] = None
            try:
                response = _HTTP_SESSION.post(
                    url,
                    headers=headers,
                    json=payload,
                    timeout=(10, LLM_TIMEOUT),
                    stream=True,
                )
                if response.status_code != 200:
                    failure = _parse_failure(response, model=m, secret=api_key)
                    last_failure = failure
                    if failure.kind == "auth":
                        raise failure
                    continue
                response.encoding = "utf-8"
                for raw_line in response.iter_lines(decode_unicode=True):
                    if raw_line is None:
                        continue
                    line = raw_line.strip()
                    if not line or line.startswith(":") or not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if not data_str or data_str == "[DONE]":
                        break
                    try:
                        chunk_json = json.loads(data_str)
                    except Exception:
                        continue
                    if isinstance(chunk_json, dict):
                        if chunk_json.get("model"):
                            stream_model = str(chunk_json["model"])
                        chunk_usage = chunk_json.get("usage") or chunk_json.get("usageMetadata")
                        if isinstance(chunk_usage, dict) and normalize_usage(chunk_usage) is not None:
                            stream_usage = chunk_usage
                    choices = chunk_json.get("choices") if isinstance(chunk_json, dict) else None
                    if not isinstance(choices, list) or not choices:
                        continue
                    delta_obj = (choices[0] or {}).get("delta") if isinstance(choices[0], dict) else None
                    txt = delta_obj.get("content") if isinstance(delta_obj, dict) else None
                    if isinstance(txt, str) and txt:
                        yielded_any = True
                        yield txt
                if yielded_any:
                    record_usage(
                        stream_usage,
                        model=stream_model,
                        step=_STEP_CTX.get() or bound_step,
                        accumulator=_USAGE_CTX.get() or bound_acc,
                    )
                    recorded = True
                    return
                last_failure = LLMFailure(kind="unknown", message="Luồng OpenAI đa phương thức trả về rỗng", model=m)
            except LLMFailure:
                raise
            except requests.Timeout as exc:
                failure = LLMFailure(kind="timeout", message=redact_secret(str(exc), api_key), model=m)
                if yielded_any:
                    raise failure
                last_failure = failure
            except requests.RequestException as exc:
                failure = LLMFailure(kind="network", message=redact_secret(str(exc), api_key), model=m)
                if yielded_any:
                    raise failure
                last_failure = failure
            finally:
                if yielded_any and not recorded:
                    record_usage(
                        stream_usage,
                        model=stream_model,
                        step=_STEP_CTX.get() or bound_step,
                        accumulator=_USAGE_CTX.get() or bound_acc,
                    )
                if response is not None:
                    try:
                        response.close()
                    except Exception:
                        pass
        raise last_failure or LLMFailure(kind="unknown", message="Không thể stream từ OpenAI đa phương thức")

    parts: List[Dict[str, Any]] = []
    if image_base64:
        clean_b64 = image_base64.split(",", 1)[-1].strip()
        parts.append({
            "inline_data": {
                "mime_type": image_mime or "image/jpeg",
                "data": clean_b64,
            }
        })
    if audio_base64:
        clean_b64 = audio_base64.split(",", 1)[-1].strip()
        parts.append({
            "inline_data": {
                "mime_type": audio_mime or "audio/webm",
                "data": clean_b64,
            }
        })
    parts.append({"text": prompt})

    body: Dict[str, Any] = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max(128, int(max_output_tokens))},
    }
    if system_instruction and system_instruction.strip():
        body["systemInstruction"] = {"parts": [{"text": system_instruction.strip()}]}

    headers = {"Content-Type": "application/json", "Accept": "text/event-stream", "x-goog-api-key": api_key}
    last_failure: Optional[LLMFailure] = None
    encoded_key = quote(api_key, safe="")

    for m in model_chain:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:streamGenerateContent?alt=sse&key={encoded_key}"
        yielded_any = False
        recorded = False
        stream_usage: Optional[Dict[str, Any]] = None
        response: Optional[requests.Response] = None
        try:
            response = _HTTP_SESSION.post(
                endpoint,
                headers=headers,
                json=body,
                timeout=(10, LLM_TIMEOUT),
                stream=True,
            )
            if response.status_code != 200:
                failure = _parse_failure(response, model=m, secret=api_key)
                last_failure = failure
                if failure.kind == "auth":
                    raise failure
                continue

            response.encoding = "utf-8"
            for raw_line in response.iter_lines(decode_unicode=True):
                if raw_line is None:
                    continue
                line = raw_line.strip()
                if not line or line.startswith(":") or not line.startswith("data:"):
                    continue
                data_str = line[5:].strip()
                if not data_str or data_str == "[DONE]":
                    continue
                try:
                    chunk_json = json.loads(data_str)
                except Exception:
                    continue
                if not isinstance(chunk_json, dict):
                    continue
                chunk_usage = chunk_json.get("usageMetadata") or chunk_json.get("usage")
                if isinstance(chunk_usage, dict) and normalize_usage(chunk_usage) is not None:
                    stream_usage = chunk_usage
                candidates = chunk_json.get("candidates") or []
                if not isinstance(candidates, list) or not candidates:
                    continue
                cand = candidates[0] or {}
                content_parts = (cand.get("content") or {}).get("parts") or []
                for p in content_parts:
                    txt = p.get("text") if isinstance(p, dict) else None
                    if isinstance(txt, str) and txt:
                        yielded_any = True
                        yield txt

            if yielded_any:
                record_usage(
                    stream_usage,
                    model=m,
                    step=_STEP_CTX.get() or bound_step,
                    accumulator=_USAGE_CTX.get() or bound_acc,
                )
                recorded = True
                return
            last_failure = LLMFailure(kind="unknown", message="Luồng Gemini đa phương thức trả về rỗng", model=m)
        except LLMFailure:
            raise
        except requests.Timeout as exc:
            failure = LLMFailure(kind="timeout", message=redact_secret(str(exc), api_key), model=m)
            if yielded_any:
                raise failure
            last_failure = failure
        except requests.RequestException as exc:
            failure = LLMFailure(kind="network", message=redact_secret(str(exc), api_key), model=m)
            if yielded_any:
                raise failure
            last_failure = failure
        finally:
            if yielded_any and not recorded:
                record_usage(
                    stream_usage,
                    model=m,
                    step=_STEP_CTX.get() or bound_step,
                    accumulator=_USAGE_CTX.get() or bound_acc,
                )
            if response is not None:
                try:
                    response.close()
                except Exception:
                    pass

    raise last_failure or LLMFailure(kind="unknown", message="Không thể stream từ Gemini đa phương thức")
