# app/core/llm.py
"""
Cổng gọi LLM chuẩn cho Astrapeidia AI Service.
- Mặc định ưu tiên model Gemini 4 Hydrogen (cấu hình qua GEMINI_MODEL / LLM_MODEL).
- Tối ưu tốc độ: dùng requests.Session (HTTP Keep-Alive), timeout gọn (25s), xoay model tức thì khi 404/unsupported.
- Hỗ trợ đa phương thức (văn bản + hình ảnh + âm thanh) và tìm kiếm web có trích nguồn (Google Search Grounding).
"""

import os
import random
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import requests
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=ENV_PATH)

LLM_API_KEY = os.getenv("LLM_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY")
LLM_URL = os.getenv("LLM_URL", "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
LLM_MODEL = os.getenv("LLM_MODEL") or os.getenv("GEMINI_MODEL") or "gemini-4-hydrogen"
LLM_TIMEOUT = int(os.getenv("LLM_TIMEOUT_SECONDS", "25"))

# Tái sử dụng kết nối TCP/TLS để giảm độ trễ mỗi lượt gọi LLM
_HTTP_SESSION = requests.Session()
_ADAPTER = requests.adapters.HTTPAdapter(pool_connections=16, pool_maxsize=32)
_HTTP_SESSION.mount("https://", _ADAPTER)
_HTTP_SESSION.mount("http://", _ADAPTER)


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


def _parse_failure(resp: requests.Response, model: str) -> LLMFailure:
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

    msg = err_msg or text or f"HTTP {status}"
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
    if status in (401, 403) or "invalid api key" in msg_l or "unauthorized" in msg_l:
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


def _resolve_model_chain(model: Optional[str], fallback_models: Optional[Sequence[str]]) -> List[str]:
    primary = (model or os.getenv("LLM_MODEL") or os.getenv("GEMINI_MODEL") or LLM_MODEL).strip()
    if fallback_models is not None:
        fallbacks = [str(m).strip() for m in fallback_models if str(m).strip()]
    else:
        env_fb = [m.strip() for m in os.getenv("LLM_FALLBACK_MODELS", "").split(",") if m.strip()]
        fallbacks = env_fb if env_fb else ["gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-flash-latest"]
    chain: List[str] = []
    for m in [primary] + fallbacks:
        if m and m not in chain:
            chain.append(m)
    return chain


def _resolve_api_key() -> str:
    api_key = os.getenv("LLM_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY") or LLM_API_KEY
    if not api_key:
        raise RuntimeError("LLM_API_KEY / GEMINI_API_KEY chưa được cấu hình trong biến môi trường")
    return api_key.strip()


def generate_answer(
    prompt: str,
    temperature: float = 0.15,
    *,
    model: Optional[str] = None,
    fallback_models: Optional[Sequence[str]] = None,
    max_retries_per_model: int = 2,
    max_tokens: Optional[int] = None,
) -> str:
    """Sinh câu trả lời văn bản nhanh qua OpenAI-compatible endpoint với HTTP Keep-Alive."""
    api_key = _resolve_api_key()
    model_chain = _resolve_model_chain(model, fallback_models)
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    url = os.getenv("LLM_URL") or LLM_URL
    last_failure: Optional[LLMFailure] = None

    for m in model_chain:
        payload: Dict[str, Any] = {
            "model": m,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": temperature,
        }
        if max_tokens:
            payload["max_tokens"] = max_tokens

        for attempt in range(1, max(1, int(max_retries_per_model)) + 1):
            try:
                response = _HTTP_SESSION.post(url, headers=headers, json=payload, timeout=LLM_TIMEOUT)
            except requests.Timeout as exc:
                last_failure = LLMFailure(kind="timeout", message=str(exc), model=m)
                _sleep_with_jitter(_compute_backoff(attempt))
                continue
            except requests.RequestException as exc:
                last_failure = LLMFailure(kind="network", message=str(exc), model=m)
                _sleep_with_jitter(_compute_backoff(attempt))
                continue

            if response.status_code == 200:
                data = response.json()
                return data["choices"][0]["message"]["content"].strip()

            failure = _parse_failure(response, model=m)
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


def generate_multimodal_answer(
    prompt: str,
    *,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
    audio_base64: Optional[str] = None,
    audio_mime: Optional[str] = None,
    use_google_search: bool = False,
    temperature: float = 0.2,
    model: Optional[str] = None,
) -> Tuple[str, List[Dict[str, str]], str]:
    """
    Gọi trực tiếp Gemini Native API để xử lý đa phương thức (hình ảnh, âm thanh)
    và/hoặc tìm kiếm nguồn web có trích dẫn (Google Search Grounding).
    Trả về: (noi_dung_tra_loi, danh_sach_nguon_web, ten_model_da_dung).
    """
    api_key = _resolve_api_key()
    model_chain = _resolve_model_chain(model, None)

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
        "generationConfig": {"temperature": temperature, "maxOutputTokens": 2048},
    }
    if use_google_search:
        body["tools"] = [{"google_search": {}}]

    last_failure: Optional[LLMFailure] = None
    for m in model_chain:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
        try:
            resp = _HTTP_SESSION.post(endpoint, json=body, timeout=LLM_TIMEOUT)
        except requests.RequestException as exc:
            last_failure = LLMFailure(kind="network", message=str(exc), model=m)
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
                return answer_text, web_sources, m

        failure = _parse_failure(resp, model=m)
        last_failure = failure
        if failure.kind == "auth":
            raise failure
        # Thử model tiếp theo ngay lập tức nếu model chưa sẵn sàng
        continue

    raise last_failure or LLMFailure(kind="unknown", message="Không thể gọi Gemini đa phương thức")
