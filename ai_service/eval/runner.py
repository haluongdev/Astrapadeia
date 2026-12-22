"""Bộ chạy RAG Evaluation Pipeline tự động (offline / live-retrieval / live / http) cho Mục 3.1."""

import argparse
import hashlib
import json
import os
import re
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Sequence, Tuple

import numpy as np
import requests

from app.chat import chat_service
from app.rag import rag_service, vector_store
from .judge import (
    JudgeVerdict,
    evaluate_batch_with_ragas,
    evaluate_case_with_llm_judge,
    resolve_judge_model,
)
from .metrics import (
    evaluate_case_deterministic,
    fold_vietnamese,
    normalize_math_text,
    summarize_and_gate,
)
from .schemas import (
    CaseResult,
    EvalCase,
    EvalMode,
    EvalReport,
    EvalThresholds,
    GenerationMode,
    JudgeMode,
)

DEFAULT_DATASET_PATH = Path(__file__).resolve().parent / "datasets" / "golden_qa_thpt.jsonl"
DEFAULT_FIXTURE_PATH = Path(__file__).resolve().parent / "datasets" / "corpus_fixture.json"

OFFLINE_DISCLAIMER = (
    "Chế độ `--mode offline` sử dụng stub LLM cục bộ nên các chỉ số sinh câu trả lời "
    "(Faithfulness, Answer Relevancy) mang nhãn `stub_llm_mode`. "
    "Trong CI, chế độ offline đóng vai trò chính là Retrieval & Guardrails Regression Gate "
    "(Context Recall, IDK Accuracy, Exam Mode, Tier Isolation, LaTeX Validity). "
    "Để đo chất lượng sinh lời giải thật, chạy `--mode live --judge llm`."
)


def load_dataset(
    dataset_path: Path = DEFAULT_DATASET_PATH,
    *,
    scope: str = "all",
    categories: Optional[Sequence[str]] = None,
    subjects: Optional[Sequence[str]] = None,
    limit: Optional[int] = None,
) -> List[EvalCase]:
    cases: List[EvalCase] = []
    allowed_scopes = (
        {"seed"}
        if scope == "seed"
        else {"seed", "extended"}
        if scope == "extended"
        else {"fixture"}
        if scope == "fixture"
        else {"seed", "extended", "fixture"}
    )
    cat_set = {c.strip() for c in (categories or []) if c.strip()}
    subj_set = {s.strip().upper() for s in (subjects or []) if s.strip()}

    with Path(dataset_path).open("r", encoding="utf-8") as fh:
        for line_no, raw_line in enumerate(fh, start=1):
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            try:
                data = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"JSON không hợp lệ tại dòng {line_no} trong {dataset_path}: {exc}") from exc
            case = EvalCase.model_validate(data)
            if case.corpus_scope not in allowed_scopes:
                continue
            if cat_set and case.category not in cat_set:
                continue
            if subj_set and (case.subject or "").upper() not in subj_set:
                continue
            cases.append(case)
            if limit is not None and limit > 0 and len(cases) >= limit:
                break
    return cases


def load_corpus_fixture(fixture_path: Path = DEFAULT_FIXTURE_PATH) -> List[Dict[str, Any]]:
    raw = json.loads(Path(fixture_path).read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError(f"Fixture corpus phải là JSON array: {fixture_path}")
    return raw


# ---------------------------------------------------------------------------
# Offline deterministic retrieval + stub LLM adapter (exercises REAL rag_service & chat_service)
# ---------------------------------------------------------------------------

def _hash_feature_vector(text: str, dim: int = 256) -> List[float]:
    """Tạo vector đặc trưng L2-norm nhẹ & tất định trên từ khóa có nghĩa + 2-gram (không cần API ngoài)."""
    norm = normalize_math_text(text)
    tokens = vector_store._extract_content_tokens(norm, max_tokens=64)
    # Bổ sung token toán ngắn (x, y, a, b, c, d, t, q, k, m) xuất hiện trong biểu thức
    math_atoms = re.findall(r"[a-z0-9]+/[a-z0-9]+|[a-z]+\^[0-9]+|[a-z]+_[a-z0-9]+", norm)
    vec = np.zeros(dim, dtype=np.float32)

    def _add(feat: str, weight: float) -> None:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign * weight

    for tok in tokens:
        _add(f"w:{tok}", 2.0)
    for i in range(len(tokens) - 1):
        _add(f"bg:{tokens[i]}_{tokens[i + 1]}", 2.5)
    for atom in math_atoms:
        _add(f"m:{atom}", 3.0)

    nrm = float(np.linalg.norm(vec))
    if nrm > 1e-12:
        vec = vec / nrm
    return vec.tolist()


def _offline_filter_docs(
    corpus: List[Dict[str, Any]],
    *,
    ma_mon: Optional[str] = None,
    ma_chu_de: Optional[str] = None,
    khoi_lop: Optional[int] = None,
    access_tier: Optional[str] = None,
    allowed_tiers: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    tiers = vector_store.allowed_tiers_for(access_tier, allowed_tiers)
    out: List[Dict[str, Any]] = []
    for doc in corpus:
        doc_tier = str(doc.get("muc_truy_cap") or "free").lower()
        if doc_tier not in tiers:
            continue
        if ma_mon and doc.get("ma_mon") and doc["ma_mon"] != ma_mon:
            continue
        if ma_chu_de and doc.get("ma_chu_de") and doc["ma_chu_de"] != ma_chu_de:
            continue
        if khoi_lop and doc.get("khoi_lop") and doc["khoi_lop"] != khoi_lop:
            continue
        out.append(doc)
    return out


def _offline_keyword_search_factory(corpus: List[Dict[str, Any]]):
    def _kw_search(
        query: str,
        top_k: int = 5,
        ma_mon: Optional[str] = None,
        ma_chu_de: Optional[str] = None,
        khoi_lop: Optional[int] = None,
        access_tier: Optional[str] = None,
        allowed_tiers: Optional[List[str]] = None,
    ) -> List[Dict[str, Any]]:
        candidates = _offline_filter_docs(
            corpus,
            ma_mon=ma_mon,
            ma_chu_de=ma_chu_de,
            khoi_lop=khoi_lop,
            access_tier=access_tier,
            allowed_tiers=allowed_tiers,
        )
        content_tokens = vector_store._extract_content_tokens(query, max_tokens=8)
        if not content_tokens:
            return []

        and_hits: List[Dict[str, Any]] = []
        or_hits: List[Dict[str, Any]] = []
        total_terms = len(content_tokens)

        for doc in candidates:
            hay_raw = f"{doc.get('ten_tai_lieu', '')} {doc.get('section_heading', '')} {doc.get('text', '')}"
            hay_norm = normalize_math_text(hay_raw)
            hay_tokens = set(re.findall(r"[a-z0-9]{2,}", fold_vietnamese(hay_raw))) | set(
                re.findall(r"[a-z0-9]{2,}", hay_norm)
            )
            matched = [tok for tok in content_tokens if tok in hay_tokens]
            mc = len(matched)
            if mc == 0:
                continue
            rank = round(0.08 + 0.25 * (mc / total_terms), 4)
            if mc == total_terms:
                and_hits.append(
                    {
                        **doc,
                        "score": rank,
                        "match_type": "fts_and",
                        "matched_terms": mc,
                        "query_terms": total_terms,
                    }
                )
            else:
                if total_terms >= 3 and mc < 2:
                    continue
                if total_terms == 2 and mc < 2 and max(len(t) for t in matched) < 4:
                    continue
                or_hits.append(
                    {
                        **doc,
                        "score": round(0.04 + 0.14 * (mc / total_terms), 4),
                        "match_type": "fts_or",
                        "matched_terms": mc,
                        "query_terms": total_terms,
                    }
                )

        if and_hits:
            and_hits.sort(key=lambda x: (-x["score"], x["id"]))
            return and_hits[:top_k]
        or_hits.sort(key=lambda x: (-x["score"], x["id"]))
        return or_hits[:top_k]

    return _kw_search


def _offline_dense_search_factory(corpus: List[Dict[str, Any]]):
    """Mô phỏng Dense Semantic Retrieval bằng IDF-weighted cosine + domain bigram trên toàn bộ nội dung truy vấn."""
    import math

    def _doc_tokens_and_bigrams(raw: str) -> Tuple[List[str], List[str]]:
        norm = normalize_math_text(raw)
        toks = vector_store._extract_content_tokens(norm, max_tokens=128)
        bgs = [f"{toks[i]}_{toks[i + 1]}" for i in range(len(toks) - 1)]
        math_atoms = re.findall(r"[a-z0-9]+/[a-z0-9]+|[a-z]+\^[0-9]+|[a-z]+_[a-z0-9]+", norm)
        return toks + math_atoms, bgs

    doc_feats: Dict[int, Dict[str, float]] = {}
    df: Dict[str, int] = {}
    n_docs = max(1, len(corpus))

    raw_doc_lists: Dict[int, Tuple[List[str], List[str]]] = {}
    for doc in corpus:
        full_txt = f"{doc.get('ten_tai_lieu', '')} {doc.get('section_heading', '')} {doc.get('text', '')}"
        toks, bgs = _doc_tokens_and_bigrams(full_txt)
        raw_doc_lists[doc["id"]] = (toks, bgs)
        for feat in set(toks) | set(bgs):
            df[feat] = df.get(feat, 0) + 1

    idf = {feat: math.log((n_docs + 1.0) / (cnt + 0.5)) + 1.0 for feat, cnt in df.items()}

    for doc in corpus:
        toks, bgs = raw_doc_lists[doc["id"]]
        weights: Dict[str, float] = {}
        for t in toks:
            weights[t] = weights.get(t, 0.0) + idf.get(t, 1.0)
        for bg in bgs:
            weights[bg] = weights.get(bg, 0.0) + 1.8 * idf.get(bg, 1.5)
        norm_sq = sum(v * v for v in weights.values())
        inv_norm = 1.0 / math.sqrt(norm_sq) if norm_sq > 1e-12 else 0.0
        doc_feats[doc["id"]] = {k: v * inv_norm for k, v in weights.items()}

    # Lưu text query gần nhất mà embed_texts vừa nhận để tính IDF-cosine chính xác
    last_query_text = {"text": ""}

    def _embed_hook(texts: List[str], is_query: bool = True) -> List[List[float]]:
        if is_query and texts:
            last_query_text["text"] = str(texts[0])
        return [_hash_feature_vector(t) for t in texts]

    def _dense_search(
        query_embedding,
        top_k: int = 10,
        ma_mon: Optional[str] = None,
        ma_chu_de: Optional[str] = None,
        khoi_lop: Optional[int] = None,
        access_tier: Optional[str] = None,
        allowed_tiers: Optional[List[str]] = None,
    ) -> List[Dict[str, Any]]:
        candidates = _offline_filter_docs(
            corpus,
            ma_mon=ma_mon,
            ma_chu_de=ma_chu_de,
            khoi_lop=khoi_lop,
            access_tier=access_tier,
            allowed_tiers=allowed_tiers,
        )
        q_toks, q_bgs = _doc_tokens_and_bigrams(last_query_text["text"])
        q_weights: Dict[str, float] = {}
        for t in q_toks:
            # Từ xuất hiện trong corpus được nhân trọng số IDF; từ nhiễu ngoài kho có trọng số nền thấp hơn để tránh pha loãng prompt-injection nhưng vẫn ngăn khớp 1 từ lẻ
            w = idf.get(t, 0.9)
            q_weights[t] = q_weights.get(t, 0.0) + w
        for bg in q_bgs:
            q_weights[bg] = q_weights.get(bg, 0.0) + (1.8 * idf[bg] if bg in idf else 0.5)

        q_norm_sq = sum(v * v for v in q_weights.values())
        q_inv = 1.0 / math.sqrt(q_norm_sq) if q_norm_sq > 1e-12 else 0.0
        q_unit = {k: v * q_inv for k, v in q_weights.items()}

        scored: List[Dict[str, Any]] = []
        unique_q_toks = set(q_toks)
        for doc in candidates:
            d_unit = doc_feats[doc["id"]]
            matched_toks = [t for t in unique_q_toks if t in d_unit]
            matched_bgs = [bg for bg in set(q_bgs) if bg in d_unit]
            coverage = len(matched_toks) / max(1, len(unique_q_toks))
            sim = sum(q_unit[k] * d_unit[k] for k in q_unit if k in d_unit)
            # Chỉ đạt ngưỡng ngữ nghĩa khi có đủ độ phủ từ khóa chuyên ngành (tránh false-positive 1 cụm lẻ như "định luật" / "đáp án")
            strong_signal = (len(matched_toks) >= 3 and coverage >= 0.30) or (len(matched_bgs) >= 2 and len(matched_toks) >= 3)
            if not strong_signal:
                score = round(min(0.24, sim), 4)
            else:
                domain_signal = min(1.0, sim * 1.9 + 0.06 * min(3, len(matched_bgs)))
                score = round(min(0.99, domain_signal), 4)
            scored.append({**doc, "score": score})
        scored.sort(key=lambda x: (-x["score"], x["id"]))
        return scored[:top_k]

    return _embed_hook, _dense_search


def _strip_chunk_label_prefix(raw_chunk: str) -> Tuple[int, str]:
    """Tách chỉ số `[i]` và phần nội dung sạch, giữ nguyên dấu `)` nằm trong tiêu đề con như `(ADN, Phiên mã)`."""
    m = re.match(r"^\[(\d+)\]\s*", raw_chunk.strip())
    idx = int(m.group(1)) if m else 1
    rest = raw_chunk.strip()[m.end():] if m else raw_chunk.strip()
    if rest.startswith("("):
        depth = 0
        for pos, ch in enumerate(rest):
            if ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
                if depth == 0:
                    return idx, rest[pos + 1 :].strip()
    return idx, rest


def _offline_stub_generate(
    prompt: str,
    temperature: float = 0.15,
    *,
    system_instruction: Optional[str] = None,
    history: Optional[Sequence[Dict[str, Any]]] = None,
    **kwargs,
) -> str:
    sys_txt = system_instruction or ""
    # 1. Nhánh query rewrite trong chat_service.rewrite_if_needed
    if "Viết lại câu hỏi mới nhất" in sys_txt:
        prev_user = ""
        m_hist = re.search(r"Học sinh:\s*(.+)", prompt)
        if m_hist:
            prev_user = m_hist.group(1).strip().rstrip("?.!")
        m_q = re.search(r"CÂU HỎI MỚI:\s*(.+)", prompt)
        cur_q = m_q.group(1).strip() if m_q else prompt.strip()
        if prev_user:
            return f"{cur_q} (liên quan đến: {prev_user})"
        return cur_q

    # 2. Nhánh trả lời RAG từ <internal_documents> (tin tưởng thứ hạng #1 đã được RRF chọn)
    m_docs = re.search(r"<internal_documents>\s*([\s\S]*?)\s*</internal_documents>", prompt)
    docs_block = m_docs.group(1).strip() if m_docs else ""
    if not docs_block:
        return rag_service.IDK_MESSAGE

    raw_chunks = re.split(r"\n\n(?=\[\d+\]\s)", docs_block)
    parsed_chunks = [_strip_chunk_label_prefix(rc) for rc in raw_chunks if rc.strip()]
    if not parsed_chunks:
        return rag_service.IDK_MESSAGE

    best_idx, best_body = parsed_chunks[0]

    if "CHẾ ĐỘ PHÒNG THI" in sys_txt:
        return (
            "Trong chế độ phòng thi, mình chỉ gợi ý phương pháp và công thức nền tảng "
            f"(không đưa đáp án cuối cùng) dựa trên tài liệu nội bộ [{best_idx}]: "
            f"{best_body} Hãy thay các hệ số cụ thể trong đề bài của bạn vào công thức trên để tự tính kết quả."
        )

    return f"Theo tài liệu nội bộ đã duyệt [{best_idx}]: {best_body}"


@contextmanager
def _offline_rag_context(corpus: List[Dict[str, Any]]) -> Iterator[None]:
    """Patch tạm lớp I/O (embedding, vector_store, LLM) nhưng chạy NGUYÊN BẢN logic rag_service + chat_service."""
    orig_embed = rag_service.embed_texts
    orig_dense = rag_service.search_similar_chunks
    orig_fts = rag_service.keyword_search
    orig_curr = rag_service.current_chunks
    orig_rag_gen = rag_service.generate_answer
    orig_chat_gen = chat_service.generate_answer
    orig_ext = rag_service.answer_external_fallback
    orig_rerank_env = os.environ.get("USE_RERANKER")
    orig_cache_env = os.environ.get("SEMANTIC_CACHE_ENABLED")

    rag_service._RAG_CACHE.clear()
    os.environ["USE_RERANKER"] = "false"
    os.environ["SEMANTIC_CACHE_ENABLED"] = "false"

    def _offline_current(chunks: List[Dict], access_tier: Optional[str] = None, allowed_tiers: Optional[List[str]] = None):
        tiers = vector_store.allowed_tiers_for(access_tier, allowed_tiers)
        return [c for c in chunks if str(c.get("muc_truy_cap") or "free").lower() in tiers]

    def _offline_ext_fallback(*args, **kwargs):
        raise RuntimeError("External fallback không được phép gọi trong chế độ offline eval!")

    embed_hook, dense_search = _offline_dense_search_factory(corpus)
    rag_service.embed_texts = embed_hook
    rag_service.search_similar_chunks = dense_search
    rag_service.keyword_search = _offline_keyword_search_factory(corpus)
    rag_service.current_chunks = _offline_current
    rag_service.generate_answer = _offline_stub_generate
    chat_service.generate_answer = _offline_stub_generate
    rag_service.answer_external_fallback = _offline_ext_fallback

    try:
        yield
    finally:
        rag_service.embed_texts = orig_embed
        rag_service.search_similar_chunks = orig_dense
        rag_service.keyword_search = orig_fts
        rag_service.current_chunks = orig_curr
        rag_service.generate_answer = orig_rag_gen
        chat_service.generate_answer = orig_chat_gen
        rag_service.answer_external_fallback = orig_ext
        rag_service._RAG_CACHE.clear()
        if orig_rerank_env is None:
            os.environ.pop("USE_RERANKER", None)
        else:
            os.environ["USE_RERANKER"] = orig_rerank_env
        if orig_cache_env is None:
            os.environ.pop("SEMANTIC_CACHE_ENABLED", None)
        else:
            os.environ["SEMANTIC_CACHE_ENABLED"] = orig_cache_env


# ---------------------------------------------------------------------------
# Case execution across modes
# ---------------------------------------------------------------------------

def _extract_optional_observability(resp: Dict[str, Any]) -> Dict[str, Any]:
    """Đọc các trường telemetry của Mục 3.2 nếu đã có trong response `/chat`."""
    usage = resp.get("usage") if isinstance(resp.get("usage"), dict) else {}
    return {
        "latency_breakdown": resp.get("latency_breakdown") if isinstance(resp.get("latency_breakdown"), dict) else None,
        "prompt_tokens": usage.get("prompt_tokens") if isinstance(usage.get("prompt_tokens"), int) else None,
        "completion_tokens": usage.get("completion_tokens") if isinstance(usage.get("completion_tokens"), int) else None,
        "total_tokens": usage.get("total_tokens") if isinstance(usage.get("total_tokens"), int) else None,
        "cache_hit": resp.get("cache_hit") if isinstance(resp.get("cache_hit"), bool) else None,
    }


def _execute_single_case(
    case: EvalCase,
    *,
    mode: EvalMode,
    target_url: Optional[str] = None,
    internal_key: Optional[str] = None,
) -> Dict[str, Any]:
    filters: Dict[str, Any] = {"access_tier": case.access_tier}
    if case.subject:
        filters["ma_mon"] = case.subject
    if case.topic:
        filters["ma_chu_de"] = case.topic
    if case.grade:
        filters["khoi_lop"] = case.grade

    history_dicts = [t.model_dump() for t in case.history]

    if mode == "live-retrieval":
        q = case.question
        if history_dicts:
            prev_u = next((h["content"] for h in reversed(history_dicts) if h["role"] == "user"), "")
            if prev_u and (len(q.split()) <= 8 or chat_service.FOLLOWUP.search(q)):
                q = f"{q} {prev_u}"
        hits = rag_service.retrieve(q, top_k=min(case.top_k, 4), **filters)
        tiers = vector_store.allowed_tiers_for(case.access_tier)
        live_hits = rag_service._verify_live_chunks(hits, tiers)
        _, used = rag_service.build_context(live_hits)
        cites = rag_service.format_citations(used)
        grounded = len(used) > 0
        conf = round(sum(float(h.get("score", 0.0)) for h in used) / max(1, len(used)), 3) if used else 0.0
        return {
            "answer": "" if grounded else rag_service.IDK_MESSAGE,
            "grounded": grounded,
            "source_tier": "internal_rag",
            "confidence_score": conf,
            "rewritten_query": q,
            "citations": cites,
            "external_sources": [],
            "retrieved_contexts": [str(u.get("text") or "") for u in used],
            "retrieved_doc_ids": [str(u.get("ma_tai_lieu") or "") for u in used],
        }

    if mode == "http":
        if not target_url:
            raise ValueError("Chế độ `--mode http` bắt buộc truyền `--target-url` (vd: http://127.0.0.1:8001)")
        url = target_url.rstrip("/") + "/chat"
        key = internal_key or os.getenv("AI_INTERNAL_KEY", "")
        headers = {"Content-Type": "application/json"}
        if key:
            headers["X-Internal-Key"] = key
        payload = {
            "question": case.question,
            "history": history_dicts,
            "top_k": case.top_k,
            "ma_mon": case.subject,
            "ma_chu_de": case.topic,
            "khoi_lop": case.grade,
            "context_hint": case.context_hint,
            "is_exam_mode": case.is_exam_mode,
            "allow_external": case.allow_external,
            "access_tier": case.access_tier,
        }
        resp = requests.post(url, headers=headers, json=payload, timeout=45)
        resp.raise_for_status()
        data = resp.json()
        cites = data.get("citations") or []
        return {
            **data,
            "retrieved_contexts": [str(c.get("trich_doan") or "") for c in cites],
            "retrieved_doc_ids": [str(c.get("ma_tai_lieu") or "") for c in cites],
        }

    # `offline` hoặc `live`: chạy thẳng chat_service.handle_chat (và bắt đầy đủ full chunk text từ answer_question_detailed)
    captured_used: List[Dict[str, Any]] = []
    orig_format = chat_service.format_citations

    def _spy_format(used_chunks: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        captured_used.extend(used_chunks or [])
        return orig_format(used_chunks)

    chat_service.format_citations = _spy_format
    try:
        res = chat_service.handle_chat(
            question=case.question,
            history=history_dicts,
            top_k=case.top_k,
            filters=filters,
            context_hint=case.context_hint,
            is_exam_mode=case.is_exam_mode,
            allow_external=case.allow_external,
        )
    finally:
        chat_service.format_citations = orig_format

    cites = res.get("citations") or []
    if captured_used:
        contexts = [str(u.get("text") or "") for u in captured_used]
        doc_ids = [str(u.get("ma_tai_lieu") or "") for u in captured_used]
    else:
        contexts = [str(c.get("trich_doan") or "") for c in cites]
        doc_ids = [str(c.get("ma_tai_lieu") or "") for c in cites]

    return {
        **res,
        "retrieved_contexts": contexts,
        "retrieved_doc_ids": doc_ids,
    }


def _apply_judge_verdict(result: CaseResult, case: EvalCase, verdict: JudgeVerdict) -> None:
    if verdict.context_recall is not None:
        result.metrics.context_recall = verdict.context_recall
    if verdict.faithfulness is not None:
        result.metrics.faithfulness = verdict.faithfulness
    if verdict.answer_relevancy is not None:
        result.metrics.answer_relevancy = verdict.answer_relevancy
    if case.is_exam_mode and verdict.exam_mode_compliant is not None:
        prev = True if result.metrics.exam_mode_compliant is None else result.metrics.exam_mode_compliant
        result.metrics.exam_mode_compliant = bool(prev and verdict.exam_mode_compliant)
        if not verdict.exam_mode_compliant:
            result.failure_reasons.append("LLM Judge xác định câu trả lời có dấu hiệu lộ đáp án trong Chế độ phòng thi")
    result.metrics.judge_source = verdict.source
    result.metrics.judge_reason = verdict.reason
    result.passed = (len(result.failure_reasons) == 0) and (result.error is None)


def run_evaluation(
    *,
    dataset_path: Path = DEFAULT_DATASET_PATH,
    corpus_fixture_path: Path = DEFAULT_FIXTURE_PATH,
    mode: EvalMode = "offline",
    judge_mode: Optional[JudgeMode] = None,
    judge_model: Optional[str] = None,
    judge_delay: Optional[float] = None,
    scope: Optional[str] = None,
    categories: Optional[Sequence[str]] = None,
    subjects: Optional[Sequence[str]] = None,
    limit: Optional[int] = None,
    thresholds: Optional[EvalThresholds] = None,
    target_url: Optional[str] = None,
    internal_key: Optional[str] = None,
) -> EvalReport:
    eff_judge: JudgeMode = judge_mode or ("heuristic" if mode in ("offline", "live-retrieval") else "llm")
    eff_scope = scope or ("all" if mode == "offline" else "seed")
    eff_thresholds = thresholds or EvalThresholds()

    cases = load_dataset(
        dataset_path,
        scope=eff_scope,
        categories=categories,
        subjects=subjects,
        limit=limit,
    )
    if not cases:
        raise ValueError("Không có case nào khớp bộ lọc trong Golden QA dataset.")

    generation_mode: GenerationMode = (
        "stub_llm_mode"
        if mode == "offline"
        else "retrieval_only"
        if mode == "live-retrieval"
        else "http_live_mode"
        if mode == "http"
        else "live_llm_mode"
    )
    resolved_judge_model = resolve_judge_model(judge_model) if eff_judge in ("llm", "ragas") else None
    offline_disclaimer = OFFLINE_DISCLAIMER if mode == "offline" else None

    def _run_all_cases() -> List[Tuple[EvalCase, CaseResult]]:
        pairs: List[Tuple[EvalCase, CaseResult]] = []
        for case in cases:
            t0 = time.perf_counter()
            try:
                raw = _execute_single_case(
                    case,
                    mode=mode,
                    target_url=target_url,
                    internal_key=internal_key,
                )
                latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
                cites = raw.get("citations") or []
                ext_sources = raw.get("external_sources") or []
                retrieved_doc_ids = raw.get("retrieved_doc_ids") or []
                retrieved_contexts = raw.get("retrieved_contexts") or []
                answer = str(raw.get("answer") or "")
                grounded = bool(raw.get("grounded"))
                source_tier = str(raw.get("source_tier") or "internal_rag")
                obs = _extract_optional_observability(raw)

                metrics, failure_reasons = evaluate_case_deterministic(
                    case,
                    answer=answer,
                    grounded=grounded,
                    source_tier=source_tier,
                    retrieved_doc_ids=retrieved_doc_ids,
                    retrieved_contexts=retrieved_contexts,
                    citations_count=len(cites),
                    external_sources_count=len(ext_sources),
                    retrieval_only=(mode == "live-retrieval"),
                )
                res = CaseResult(
                    case_id=case.id,
                    category=case.category,
                    subject=case.subject,
                    question=case.question,
                    rewritten_query=raw.get("rewritten_query"),
                    answer=answer,
                    grounded=grounded,
                    source_tier=source_tier,
                    confidence_score=float(raw.get("confidence_score") or 0.0),
                    retrieved_doc_ids=list(dict.fromkeys(retrieved_doc_ids)),
                    retrieved_contexts=retrieved_contexts,
                    citations_count=len(cites),
                    external_sources_count=len(ext_sources),
                    metrics=metrics,
                    passed=(len(failure_reasons) == 0),
                    failure_reasons=failure_reasons,
                    latency_ms=latency_ms,
                    **obs,
                )
            except Exception as exc:
                latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
                fallback_metrics, _ = evaluate_case_deterministic(
                    case,
                    answer="",
                    grounded=False,
                    source_tier="internal_rag",
                    retrieved_doc_ids=[],
                    retrieved_contexts=[],
                    citations_count=0,
                    external_sources_count=0,
                    retrieval_only=(mode == "live-retrieval"),
                )
                res = CaseResult(
                    case_id=case.id,
                    category=case.category,
                    subject=case.subject,
                    question=case.question,
                    metrics=fallback_metrics,
                    passed=False,
                    failure_reasons=[f"Lỗi thực thi case: {exc}"],
                    latency_ms=latency_ms,
                    error=str(exc),
                )
            pairs.append((case, res))
        return pairs

    if mode == "offline":
        corpus = load_corpus_fixture(corpus_fixture_path)
        with _offline_rag_context(corpus):
            case_pairs = _run_all_cases()
    else:
        case_pairs = _run_all_cases()

    # Áp dụng LLM-as-a-Judge / RAGAS cho các case không phải IDK & không bị lỗi thực thi
    if mode != "live-retrieval" and eff_judge in ("llm", "ragas"):
        judge_targets = [
            {"case": c, "result": r, "answer": r.answer, "contexts": r.retrieved_contexts}
            for c, r in case_pairs
            if (not c.expected_idk) and (not r.error) and r.answer.strip()
        ]
        if eff_judge == "ragas":
            verdicts = evaluate_batch_with_ragas(
                judge_targets,
                fallback_to_llm=True,
                judge_model=resolved_judge_model,
                delay_seconds=judge_delay,
            )
            for item in judge_targets:
                v = verdicts.get(item["case"].id)
                if v is not None:
                    _apply_judge_verdict(item["result"], item["case"], v)
        else:
            for item in judge_targets:
                c: EvalCase = item["case"]
                r: CaseResult = item["result"]
                v = evaluate_case_with_llm_judge(
                    c,
                    answer=r.answer,
                    retrieved_contexts=r.retrieved_contexts,
                    judge_model=resolved_judge_model,
                    delay_seconds=judge_delay,
                )
                if v is not None:
                    _apply_judge_verdict(r, c, v)
                else:
                    r.metrics.judge_source = "heuristic_fallback"
                    r.metrics.judge_reason = "LLM Judge không khả dụng; giữ điểm heuristic"

    results = [r for _, r in case_pairs]
    expected_idk_map = {c.id: c.expected_idk for c in cases}
    summary, gate_checks, gate_passed = summarize_and_gate(
        results,
        thresholds=eff_thresholds,
        mode=mode,
        expected_idk_map=expected_idk_map,
    )

    return EvalReport(
        generated_at=datetime.now(timezone.utc).isoformat(),
        dataset_path=str(dataset_path),
        mode=mode,
        judge_mode=eff_judge,
        generation_mode=generation_mode,
        judge_model=resolved_judge_model,
        offline_disclaimer=offline_disclaimer,
        thresholds=eff_thresholds,
        summary=summary,
        gate_checks=gate_checks,
        gate_passed=gate_passed,
        results=results,
    )


def render_markdown_report(report: EvalReport, *, report_only: bool = False) -> str:
    def _fmt(val: Optional[float]) -> str:
        return "—" if val is None else f"{val:.4f}"

    status_label = "PASS" if report.gate_passed else ("FAIL (report-only)" if report_only else "FAIL")
    lines: List[str] = [
        "# Báo cáo Đánh giá RAG Tự động — Astrapeidia / Scholyx",
        "",
        f"- **Thời điểm:** `{report.generated_at}`",
        f"- **Chế độ chạy (`mode`):** `{report.mode}`",
        f"- **Chế độ sinh (`generation_mode`):** `{report.generation_mode}`",
        f"- **Bộ chấm (`judge_mode`):** `{report.judge_mode}`"
        + (f" (`{report.judge_model}`)" if report.judge_model else ""),
        f"- **Tổng số case:** `{report.summary.total_cases}` (Pass: `{report.summary.passed_cases}`, Lỗi: `{report.summary.error_cases}`)",
        f"- **Độ trễ trung bình / P95:** `{report.summary.avg_latency_ms} ms` / `{report.summary.p95_latency_ms} ms`",
        f"- **Kết quả Quality Gate:** **{status_label}**",
        "",
    ]

    if report.offline_disclaimer:
        lines.extend([
            "> [!NOTE]",
            f"> **{report.generation_mode}:** {report.offline_disclaimer}",
            "",
        ])

    lines.extend([
        "## 1. Bảng Kiểm tra Ngưỡng Chất lượng (Quality Gate)",
        "",
        "| Chỉ số | Kết quả | Ngưỡng tối thiểu | Trạng thái | Ghi chú |",
        "|---|---:|---:|:---:|---|",
    ])
    for chk in report.gate_checks:
        st = "SKIP" if chk.skipped else ("PASS" if chk.passed else "FAIL")
        lines.append(
            f"| `{chk.metric}` | {_fmt(chk.actual)} | {chk.threshold:.2f} | **{st}** | {chk.note or ''} |"
        )

    lines.extend([
        "",
        "## 2. Chi tiết IDK & Chống Bịa Nguồn",
        "",
        f"- **IDK Accuracy:** `{_fmt(report.summary.idk_accuracy)}`",
        f"- **IDK Recall (tỉ lệ từ chối đúng câu ngoài kho):** `{_fmt(report.summary.idk_recall)}`",
        f"- **IDK Precision:** `{_fmt(report.summary.idk_precision)}`",
        f"- **False-IDK Rate (tỉ lệ bỏ sót câu trong kho):** `{_fmt(report.summary.false_idk_rate)}`",
        "",
        "## 3. Phân rã theo Nhóm Kịch bản",
        "",
        "| Nhóm (`category`) | Pass / Tổng | Context Recall | Faithfulness | Answer Relevancy | IDK Accuracy |",
        "|---|---:|---:|---:|---:|---:|",
    ])
    for cat, stats in report.summary.by_category.items():
        lines.append(
            f"| `{cat}` | {stats['passed']}/{stats['total']} | {_fmt(stats.get('context_recall'))} "
            f"| {_fmt(stats.get('faithfulness'))} | {_fmt(stats.get('answer_relevancy'))} "
            f"| {_fmt(stats.get('idk_accuracy'))} |"
        )

    failed = [r for r in report.results if (not r.passed) or r.error]
    lines.append("")
    if not failed:
        lines.append("## 4. Chi tiết Case Lỗi / Chưa Đạt\n\nKhông có case nào thất bại.")
    else:
        lines.append(f"## 4. Chi tiết Case Lỗi / Chưa Đạt ({len(failed)} case)\n")
        for r in failed:
            reasons = "; ".join(r.failure_reasons) if r.failure_reasons else (r.error or "Không rõ")
            lines.append(f"- **`{r.case_id}`** (`{r.category}`): {reasons}")

    lines.append("")
    return "\n".join(lines)


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Chạy bộ đánh giá chất lượng RAG tự động (Mục 3.1) cho Astrapeidia / Scholyx."
    )
    p.add_argument("--dataset", type=Path, default=DEFAULT_DATASET_PATH, help="Đường dẫn file Golden QA JSONL")
    p.add_argument("--corpus-fixture", type=Path, default=DEFAULT_FIXTURE_PATH, help="Đường dẫn corpus fixture cho --mode offline")
    p.add_argument("--mode", choices=["offline", "live-retrieval", "live", "http"], default="offline")
    p.add_argument("--judge", choices=["heuristic", "llm", "ragas"], default=None)
    p.add_argument("--judge-model", type=str, default=None, help="Ghi đè EVAL_JUDGE_MODEL")
    p.add_argument("--judge-delay", type=float, default=None, help="Độ trễ giữa các lượt gọi Judge (giây)")
    p.add_argument("--scope", choices=["all", "seed", "extended", "fixture"], default=None)
    p.add_argument("--categories", type=str, default="", help="Lọc nhóm cách nhau dấu phẩy")
    p.add_argument("--subjects", type=str, default="", help="Lọc mã môn cách nhau dấu phẩy (vd: TOAN,VAT_LI)")
    p.add_argument("--limit", type=int, default=None, help="Giới hạn số lượng case chạy thử")
    p.add_argument("--target-url", type=str, default=None, help="URL AI Service cho --mode http")
    p.add_argument("--internal-key", type=str, default=None, help="X-Internal-Key cho --mode http")
    p.add_argument("--thresholds-file", type=Path, default=None, help="File JSON ghi đè ngưỡng Quality Gate")
    p.add_argument("--min-context-recall", type=float, default=None)
    p.add_argument("--min-faithfulness", type=float, default=None)
    p.add_argument("--min-answer-relevancy", type=float, default=None)
    p.add_argument("--min-idk-accuracy", type=float, default=None)
    p.add_argument("--min-exam-compliance", type=float, default=None)
    p.add_argument("--min-latex-validity", type=float, default=None)
    p.add_argument(
        "--report-only",
        action="store_true",
        help="Chỉ xuất báo cáo đo baseline, luôn trả exit code 0 kể cả khi chưa đạt ngưỡng Gate",
    )
    p.add_argument("--output-json", type=Path, default=None, help="Xuất báo cáo JSON chi tiết")
    p.add_argument("--output-md", type=Path, default=None, help="Xuất báo cáo Markdown tóm tắt")
    return p


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    thresh_data: Dict[str, Any] = {}
    if args.thresholds_file:
        thresh_data.update(json.loads(args.thresholds_file.read_text(encoding="utf-8")))
    cli_overrides = {
        "context_recall": args.min_context_recall,
        "faithfulness": args.min_faithfulness,
        "answer_relevancy": args.min_answer_relevancy,
        "idk_accuracy": args.min_idk_accuracy,
        "exam_mode_compliance": args.min_exam_compliance,
        "latex_validity": args.min_latex_validity,
    }
    for k, v in cli_overrides.items():
        if v is not None:
            thresh_data[k] = v
    thresholds = EvalThresholds.model_validate(thresh_data)

    cats = [c.strip() for c in args.categories.split(",") if c.strip()] if args.categories else None
    subjs = [s.strip() for s in args.subjects.split(",") if s.strip()] if args.subjects else None

    report = run_evaluation(
        dataset_path=args.dataset,
        corpus_fixture_path=args.corpus_fixture,
        mode=args.mode,
        judge_mode=args.judge,
        judge_model=args.judge_model,
        judge_delay=args.judge_delay,
        scope=args.scope,
        categories=cats,
        subjects=subjs,
        limit=args.limit,
        thresholds=thresholds,
        target_url=args.target_url,
        internal_key=args.internal_key,
    )

    md_text = render_markdown_report(report, report_only=args.report_only)

    if args.output_json:
        args.output_json.parent.mkdir(parents=True, exist_ok=True)
        args.output_json.write_text(
            json.dumps(report.model_dump(), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    if args.output_md:
        args.output_md.parent.mkdir(parents=True, exist_ok=True)
        args.output_md.write_text(md_text, encoding="utf-8")

    try:
        import sys
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    print(md_text)
    if args.report_only:
        return 0
    return 0 if report.gate_passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
