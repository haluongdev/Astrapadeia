"""Reranker nhẹ RAM cho bước xếp hạng lại ứng viên sau RRF (Giai đoạn 2 — Bước 2).

- Bật/tắt qua biến môi trường `USE_RERANKER` (mặc định `false`).
- Provider mặc định khi bật: `RERANKER_PROVIDER=llm` (0 MB RAM thêm, gọi LLM chấm điểm listwise tối đa top-8 ứng viên, mỗi đoạn rút gọn ~320 ký tự, timeout cứng 3.0s).
- Tùy chọn `RERANKER_PROVIDER=cross_encoder` (lazy-load chỉ khi máy đã cài `sentence-transformers` và người dùng chủ động cấu hình).
- An toàn tuyệt đối: mọi lỗi (timeout, HTTP error, thiếu API key, JSON hỏng) đều fallback tức thì về thứ hạng RRF ban đầu mà không throw.
"""

import json
import logging
import os
import re
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from typing import Dict, List, Optional

from ..core import llm

logger = logging.getLogger(__name__)

_cross_encoder_cache: Dict[str, object] = {}


def is_reranker_enabled() -> bool:
    return os.getenv("USE_RERANKER", "false").strip().lower() in ("1", "true", "yes", "on")


def get_reranker_provider() -> str:
    return os.getenv("RERANKER_PROVIDER", "llm").strip().lower() or "llm"


def get_reranker_timeout() -> float:
    try:
        val = float(os.getenv("RERANKER_TIMEOUT_SECONDS", "3.0"))
        return max(0.5, min(10.0, val))
    except (TypeError, ValueError):
        return 3.0


def get_reranker_max_candidates() -> int:
    try:
        val = int(os.getenv("RERANKER_MAX_CANDIDATES", "8"))
        return max(2, min(16, val))
    except (TypeError, ValueError):
        return 8


def get_reranker_snippet_chars() -> int:
    try:
        val = int(os.getenv("RERANKER_SNIPPET_CHARS", "320"))
        return max(80, min(800, val))
    except (TypeError, ValueError):
        return 320


def _build_llm_rerank_prompt(query: str, candidates: List[Dict], snippet_chars: int) -> str:
    lines = []
    for idx, c in enumerate(candidates):
        title = str(c.get("ten_tai_lieu") or c.get("ma_tai_lieu") or "").strip()
        heading = str(c.get("section_heading") or "").strip()
        prefix = f"{title} — {heading}" if heading else title
        snippet = re.sub(r"\s+", " ", str(c.get("text") or "").strip())[:snippet_chars]
        lines.append(f"[{idx}] ({prefix}) {snippet}")
    passages_block = "\n".join(lines)
    return (
        f"Câu hỏi học sinh: {query}\n\n"
        f"Các đoạn tài liệu ứng viên:\n{passages_block}\n\n"
        "Hãy sắp xếp các chỉ số đoạn từ phù hợp nhất đến ít phù hợp nhất để trả lời trực tiếp câu hỏi trên. "
        'CHỈ trả về đúng một JSON hợp lệ dạng {"ranking": [chỉ_số_1, chỉ_số_2, ...]} (không giải thích thêm).'
    )


def _parse_ranking_indices(raw_text: str, total: int) -> Optional[List[int]]:
    if not raw_text or not isinstance(raw_text, str):
        return None
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text.strip(), flags=re.IGNORECASE | re.MULTILINE).strip()
    candidate_json = cleaned
    m_obj = re.search(r"\{[\s\S]*\}", cleaned)
    m_arr = re.search(r"\[[\s\S]*\]", cleaned)
    if m_obj:
        candidate_json = m_obj.group(0)
    elif m_arr:
        candidate_json = m_arr.group(0)

    parsed = json.loads(candidate_json)
    raw_list = None
    if isinstance(parsed, dict):
        raw_list = parsed.get("ranking") or parsed.get("order") or parsed.get("indices")
    elif isinstance(parsed, list):
        raw_list = parsed

    if not isinstance(raw_list, list) or not raw_list:
        return None

    ordered: List[int] = []
    seen = set()
    for item in raw_list:
        idx = item.get("index") if isinstance(item, dict) else item
        if isinstance(idx, bool):
            continue
        try:
            idx_int = int(idx)
        except (TypeError, ValueError):
            continue
        if 0 <= idx_int < total and idx_int not in seen:
            seen.add(idx_int)
            ordered.append(idx_int)

    if not ordered:
        return None
    # Bổ sung các chỉ số chưa được liệt kê theo đúng thứ tự RRF gốc
    for i in range(total):
        if i not in seen:
            ordered.append(i)
    return ordered


def _rerank_via_llm(query: str, candidates: List[Dict], timeout_seconds: float) -> Optional[List[int]]:
    provider = llm._resolve_provider()
    api_key = llm._resolve_api_key(provider)
    model_chain = llm._resolve_model_chain(os.getenv("RERANKER_LLM_MODEL"), None, provider)
    model_name = model_chain[0] if model_chain else llm.LLM_MODEL
    url = llm._resolve_url(provider)
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    prompt = _build_llm_rerank_prompt(query, candidates, get_reranker_snippet_chars())
    payload = {
        "model": model_name,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Bạn là bộ chấm điểm xếp hạng lại đoạn tài liệu RAG THPT. "
                    'Chỉ trả về duy nhất JSON hợp lệ theo mẫu {"ranking": [0, 1, ...]}.'
                ),
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.0,
        "max_tokens": 120,
    }

    resp = llm._HTTP_SESSION.post(
        url,
        headers=headers,
        json=payload,
        timeout=(min(1.5, timeout_seconds), timeout_seconds),
    )
    if resp.status_code != 200:
        return None
    data = resp.json()
    llm.record_usage(
        data.get("usage") or data.get("usageMetadata"),
        model=str(data.get("model") or model_name),
        step="rerank",
    )
    content = str(((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
    return _parse_ranking_indices(content, len(candidates))


def _rerank_via_cross_encoder(query: str, candidates: List[Dict], timeout_seconds: float) -> Optional[List[int]]:
    model_name = os.getenv("CROSS_ENCODER_MODEL", "cross-encoder/mmarco-mMiniLMv2-L12-H384-v1").strip()
    snippet_chars = get_reranker_snippet_chars()
    pairs = [(query, str(c.get("text") or "")[:snippet_chars]) for c in candidates]

    def _predict():
        if model_name not in _cross_encoder_cache:
            from sentence_transformers import CrossEncoder
            _cross_encoder_cache[model_name] = CrossEncoder(model_name)
        ce = _cross_encoder_cache[model_name]
        return list(ce.predict(pairs))

    pool = ThreadPoolExecutor(max_workers=1)
    fut = pool.submit(_predict)
    try:
        scores = fut.result(timeout=timeout_seconds)
    except FutureTimeout:
        pool.shutdown(wait=False, cancel_futures=True)
        return None
    else:
        pool.shutdown(wait=False)

    if not scores or len(scores) != len(candidates):
        return None
    return sorted(range(len(candidates)), key=lambda i: float(scores[i]), reverse=True)


def rerank_chunks(query: str, chunks: List[Dict], top_k: int) -> List[Dict]:
    """Xếp hạng lại ứng viên sau RRF nếu `USE_RERANKER=true`; luôn fallback êm ái về thứ tự RRF khi lỗi/timeout."""
    if not chunks:
        return []
    safe_k = max(1, int(top_k))
    if not is_reranker_enabled() or len(chunks) <= 1:
        return chunks[:safe_k]

    max_cand = get_reranker_max_candidates()
    candidates = chunks[:max_cand]
    tail = chunks[max_cand:]
    timeout_sec = get_reranker_timeout()
    provider = get_reranker_provider()

    try:
        if provider == "cross_encoder":
            order = _rerank_via_cross_encoder(query, candidates, timeout_sec)
        else:
            order = _rerank_via_llm(query, candidates, timeout_sec)

        if not order or len(order) != len(candidates):
            return chunks[:safe_k]

        reordered: List[Dict] = []
        total = len(order)
        for rank_pos, orig_idx in enumerate(order):
            item = dict(candidates[orig_idx])
            item["reranked"] = True
            item["rerank_rank"] = rank_pos + 1
            item["rerank_score"] = round(1.0 - (rank_pos / max(1, total)), 4)
            reordered.append(item)
        reordered.extend(tail)
        return reordered[:safe_k]
    except Exception as exc:
        logger.warning("Reranker (%s) fallback về thứ hạng RRF: %s", provider, exc)
        return chunks[:safe_k]
