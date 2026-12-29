"""
Semantic Cache dùng chung trên PostgreSQL (`rag_semantic_cache`) cho Astrapeidia (Giai đoạn 3.4).

Đặc điểm thiết kế:
- Dual-Mode `pgvector` HNSW + JSONB NumPy fallback (không thêm Redis; hỗ trợ cả khi đổi chiều vector 768d <-> 3072d).
- Phân vùng khóa tuyệt đối theo `(ma_mon, ma_chu_de, khoi_lop, access_tier, is_exam_mode, allow_external, top_k, embedding_model)`.
- Numeric / Formula Fingerprint Guard: từ chối semantic hit nếu khác bất kỳ số liệu, hệ số, công thức Toán/Lí hay chất Hóa học nào.
- Provenance Check theo `(chunk_id, ma_tai_lieu, rag_version, embedding_model, muc_truy_cap)` trước khi trả hit; tự xóa entry lỗi thời.
- Upsert an toàn đồng thời bằng `INSERT ... ON CONFLICT (query_hash) DO UPDATE`.
- Fail-safe tuyệt đối: lỗi DB/cache không bao giờ làm hỏng câu trả lời của học sinh; tự fallback sang bộ đệm RAM cục bộ `_LOCAL_CACHE` khi chạy unit test SQLite.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

import numpy as np
from sqlalchemy import text

from ..core.db import SessionLocal
from ..core.embedding import EMBED_DIM, MODEL_NAME
from .vector_store import allowed_tiers_for

# Bộ đệm RAM dự phòng khi không kết nối PostgreSQL (ví dụ unit test `DATABASE_URL=sqlite://`).
# Giữ nguyên cấu trúc dict để các test cũ gọi `rag_service._RAG_CACHE.clear()` tương thích 100%.
_LOCAL_CACHE: Dict[str, Dict[str, Any]] = {}
_LOCAL_CACHE_MAX = 400

_pgvec_cache_probe: Dict[str, Any] = {"checked_at": 0.0, "type": None, "dim": None}

_SUPERSCRIPT_MAP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", "0123456789+-")
_SUBSCRIPT_MAP = str.maketrans("₀₁₂₃₄₅₆₇₈₉", "0123456789")
_NON_CHEM_ACRONYMS = frozenset({
    "THPT", "GDPT", "SGK", "SBT", "ADN", "ARN", "ATP", "ADP", "NADH", "FADH",
    "GDP", "GNP", "UNESCO", "ASEAN", "WTO", "NATO", "EU", "UN", "VIP", "AI", "RAG",
    "GTLN", "GTNN", "TCN", "TCD", "TCX", "BBT", "TXD", "VTPT", "VTCP", "PTHH", "DLBT",
})
_COMMON_NO_DIGIT_CHEM = frozenset({
    "HCl", "HBr", "HI", "HF", "NaOH", "KOH", "LiOH", "NaCl", "KCl", "AgCl",
    "CuO", "FeO", "MgO", "ZnO", "CaO", "BaO", "NaF", "KF", "CuS", "FeS", "ZnS",
    "CO", "NO", "AgBr", "AgI", "KBr", "KI", "NaBr", "NaI",
})


def is_semantic_cache_enabled() -> bool:
    raw = str(os.getenv("SEMANTIC_CACHE_ENABLED", "true")).strip().lower()
    return raw not in ("0", "false", "no", "off")


def get_semantic_cache_threshold() -> float:
    try:
        val = float(os.getenv("SEMANTIC_CACHE_THRESHOLD", "0.96"))
    except (TypeError, ValueError):
        val = 0.96
    return max(0.50, min(0.9999, val))


def get_semantic_cache_ttl() -> int:
    try:
        val = int(os.getenv("SEMANTIC_CACHE_TTL_SECONDS", "86400"))
    except (TypeError, ValueError):
        val = 86400
    return max(30, val)


def cache_non_grounded_enabled() -> bool:
    raw = str(os.getenv("SEMANTIC_CACHE_CACHE_NON_GROUNDED", "false")).strip().lower()
    return raw in ("1", "true", "yes", "on")


def get_non_grounded_ttl() -> int:
    try:
        val = int(os.getenv("SEMANTIC_CACHE_NON_GROUNDED_TTL_SECONDS", "300"))
    except (TypeError, ValueError):
        val = 300
    return max(30, min(3600, val))


def reset_pgvec_probe() -> None:
    _pgvec_cache_probe.update({"checked_at": 0.0, "type": None, "dim": None})


def normalize_cache_query(question: str) -> str:
    """Chuẩn hóa nhẹ câu hỏi để tra cứu exact hash ổn định (giữ nguyên số liệu & ký hiệu toán)."""
    text_s = re.sub(r"\s+", " ", (question or "").strip()).lower()
    text_s = re.sub(r"[?!.]+$", "", text_s).strip()
    return text_s


def _normalize_math_chars(raw: str) -> str:
    s = (raw or "").replace("−", "-").replace("–", "-").replace("—", "-")
    s = s.replace("×", "*").replace("÷", "/")
    # Đổi dấu phẩy thập phân kiểu Việt Nam (5,6 -> 5.6) giữa hai chữ số
    s = re.sub(r"(\d),(\d)", r"\1.\2", s)
    # Chuẩn hóa số mũ/chỉ số Unicode (x² -> x^2, H₂O -> H2O)
    s = re.sub(
        r"([a-zA-Z0-9)\]])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)",
        lambda m: f"{m.group(1)}^{m.group(2).translate(_SUPERSCRIPT_MAP)}",
        s,
    )
    s = s.translate(_SUBSCRIPT_MAP)
    return s


def extract_numeric_formula_fingerprint(question: str) -> str:
    """
    Trích xuất dấu vân tay số liệu, công thức Toán/Lí (LaTeX/đại số) và công thức Hóa học.
    Hai câu hỏi chỉ được phép Semantic Hit khi `numeric_fingerprint` KHỚP HOÀN TOÀN.
    """
    if not question or not isinstance(question, str):
        return ""
    norm = _normalize_math_chars(question)

    # 1. Biểu thức LaTeX trong $$...$$, $...$, \(...\), \[...\]
    latex_spans: List[str] = []
    for pat in (r"\$\$(.+?)\$\$", r"\$(.+?)\$", r"\\\((.+?)\\\)", r"\\\[(.+?)\\\]"):
        for m in re.finditer(pat, norm, flags=re.DOTALL):
            expr = re.sub(r"\s+", "", m.group(1)).lower()
            if expr:
                latex_spans.append(expr)

    # 2. Công thức Hóa học (chữ hoa theo quy ước nguyên tố kèm chỉ số hoặc công thức phổ biến)
    chem_tokens: List[str] = []
    for m in re.finditer(r"\b(?:[A-Z][a-z]?\d*)*[A-Z][a-z]?\d+(?:[A-Z][a-z]?\d*)*\b", norm):
        tok = m.group(0)
        if tok.upper() not in _NON_CHEM_ACRONYMS:
            chem_tokens.append(tok.lower())
    for m in re.finditer(r"\b[A-Z][a-zA-Z]{1,10}\b", norm):
        tok = m.group(0)
        if tok in _COMMON_NO_DIGIT_CHEM:
            chem_tokens.append(tok.lower())

    # 3. Biểu thức / phương trình đại số ngoài LaTeX (chứa =, ^, \frac, \sqrt...)
    stripped_no_latex = re.sub(r"\$\$.+?\$\$|\$.+?\$|\\\(.+?\\\)|\\\[.+?\\\]", " ", norm, flags=re.DOTALL)
    inline_exprs: List[str] = []
    for m in re.finditer(
        r"(?:[a-zA-Z]\s*\(\s*[a-zA-Z]\s*\)|[a-zA-Z][a-zA-Z0-9_']*)\s*=\s*[-+a-zA-Z0-9_./^*()\\]+(?:\s*[-+*/^]\s*[-+a-zA-Z0-9_./^*()\\]+)*",
        stripped_no_latex,
    ):
        expr = re.sub(r"\s+", "", m.group(0)).lower()
        if expr:
            inline_exprs.append(expr)

    # 4. Toàn bộ số liệu (giữ bội số bằng danh sách đã sắp xếp: [100, 100] != [100, 400])
    numbers: List[str] = []
    for m in re.finditer(r"(?<![a-zA-Z0-9.])[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?", norm):
        raw_num = m.group(0).lower()
        # Chuẩn hóa số thực: 5.60 -> 5.6, +3 -> 3, giữ dấu âm -3
        sign = "-" if raw_num.startswith("-") else ""
        body = raw_num.lstrip("+-")
        if "." in body and "e" not in body:
            body = body.rstrip("0").rstrip(".") or "0"
        numbers.append(f"{sign}{body}")
    # Bắt thêm chữ số gắn liền trong biến/chỉ số như x^3, H2SO4, y_1 nếu chưa bị bắt ở trên
    embedded_nums = re.findall(r"(?<=[a-zA-Z_^])\d+(?:\.\d+)?", norm)
    for en in embedded_nums:
        if en not in numbers:
            numbers.append(en)

    parts: List[str] = []
    if latex_spans:
        parts.append("fx:" + ";".join(sorted(latex_spans)))
    if inline_exprs:
        parts.append("eq:" + ";".join(sorted(inline_exprs)))
    if chem_tokens:
        parts.append("chem:" + ";".join(sorted(chem_tokens)))
    if numbers:
        parts.append("num:" + ",".join(sorted(numbers)))
    return "|".join(parts)


def build_partition(
    *,
    filters: Optional[Dict[str, Any]],
    access_tier: str,
    is_exam_mode: bool,
    allow_external: bool,
    top_k: int,
    embedding_model: Optional[str] = None,
) -> Dict[str, Any]:
    f = filters or {}
    tier = str(access_tier or f.get("access_tier") or "free").strip().lower()
    if tier not in ("public", "free", "vip"):
        tier = "free"
    ma_mon = str(f.get("ma_mon") or "").strip().upper()
    ma_chu_de = str(f.get("ma_chu_de") or "").strip()
    try:
        khoi_lop = int(f.get("khoi_lop") or 0)
    except (TypeError, ValueError):
        khoi_lop = 0
    return {
        "ma_mon": ma_mon,
        "ma_chu_de": ma_chu_de,
        "khoi_lop": khoi_lop,
        "access_tier": tier,
        "is_exam_mode": bool(is_exam_mode),
        "allow_external": bool(allow_external),
        "top_k": max(1, min(20, int(top_k))),
        "embedding_model": str(embedding_model or MODEL_NAME),
    }


def compute_query_hash(normalized_query: str, partition: Dict[str, Any]) -> str:
    raw = (
        f"{normalized_query}"
        f"|mon={partition['ma_mon']}"
        f"|cd={partition['ma_chu_de']}"
        f"|kl={partition['khoi_lop']}"
        f"|tier={partition['access_tier']}"
        f"|exam={int(partition['is_exam_mode'])}"
        f"|ext={int(partition['allow_external'])}"
        f"|k={partition['top_k']}"
        f"|mod={partition['embedding_model']}"
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _is_postgres_db(db) -> bool:
    try:
        bind = db.get_bind()
        return getattr(getattr(bind, "dialect", None), "name", "") == "postgresql"
    except Exception:
        return False


def _detect_cache_pgvec_column(db) -> Tuple[Optional[str], Optional[int]]:
    now = time.time()
    if now - _pgvec_cache_probe["checked_at"] < 300.0:
        return _pgvec_cache_probe["type"], _pgvec_cache_probe["dim"]
    try:
        row = db.execute(
            text(
                """
                SELECT ic.udt_name, format_type(a.atttypid, a.atttypmod) AS ftype
                FROM pg_attribute a
                JOIN pg_class c ON c.oid = a.attrelid
                JOIN pg_namespace n ON n.oid = c.relnamespace
                JOIN information_schema.columns ic
                  ON ic.table_schema = n.nspname AND ic.table_name = c.relname AND ic.column_name = a.attname
                WHERE n.nspname = 'public'
                  AND c.relname = 'rag_semantic_cache'
                  AND a.attname = 'query_embedding_vec'
                LIMIT 1
                """
            )
        ).fetchone()
        if row and row[0] in ("vector", "halfvec"):
            m = re.search(r"\((\d+)\)", str(row[1] or ""))
            dim = int(m.group(1)) if m else None
            _pgvec_cache_probe.update({"checked_at": now, "type": row[0], "dim": dim})
            return row[0], dim
    except Exception:
        pass
    _pgvec_cache_probe.update({"checked_at": now, "type": None, "dim": None})
    return None, None


def _format_vec_literal(vec: Sequence[float]) -> str:
    return "[" + ",".join(f"{float(x):.8g}" for x in vec) + "]"


def _l2_unit(vec: Optional[Sequence[float]]) -> Optional[np.ndarray]:
    if not vec:
        return None
    arr = np.asarray(vec, dtype=np.float32)
    if arr.ndim != 1 or arr.size == 0:
        return None
    norm = float(np.linalg.norm(arr))
    if norm <= 1e-12:
        return None
    return arr / norm


def _extract_provenance(used_chunks: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    prov: List[Dict[str, Any]] = []
    for u in used_chunks or []:
        cid = u.get("id")
        doc_id = str(u.get("ma_tai_lieu") or "").strip()
        if not isinstance(cid, int) or not doc_id:
            continue
        item: Dict[str, Any] = {
            "chunk_id": cid,
            "ma_tai_lieu": doc_id,
            "muc_truy_cap": str(u.get("muc_truy_cap") or "free").strip().lower(),
        }
        if u.get("rag_version") is not None:
            try:
                item["rag_version"] = int(u["rag_version"])
            except (TypeError, ValueError):
                pass
        prov.append(item)
    return prov


def _get_kb_max_updated_at(db) -> datetime:
    row = db.execute(
        text(
            """
            SELECT COALESCE(
                MAX(GREATEST(updated_at, COALESCE(lan_lap_chi_muc_cuoi, updated_at))),
                NOW()
            )
            FROM tai_lieu_tri_thuc
            WHERE da_duyet = true AND trang_thai = 'approved'
            """
        )
    ).fetchone()
    val = row[0] if row else None
    if isinstance(val, datetime):
        return val if val.tzinfo else val.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc)


def _verify_pg_provenance(
    db,
    *,
    grounded: bool,
    source_tier: str,
    provenance: List[Dict[str, Any]],
    kb_snapshot_at: Optional[datetime],
    embedding_model: str,
    tiers: List[str],
) -> bool:
    """
    Kiểm chứng provenance sống trên PostgreSQL trước khi trả cache hit:
    - Grounded `internal_rag`: MỌI `(chunk_id, ma_tai_lieu, rag_version, embedding_model, muc_truy_cap)` phải còn khớp.
    - Non-grounded (`idk`/`external`): kho tri thức không có tài liệu đã duyệt nào cập nhật sau `kb_snapshot_at`.
    """
    if grounded and source_tier == "internal_rag":
        if not provenance:
            return False
        ids = [int(p["chunk_id"]) for p in provenance if isinstance(p.get("chunk_id"), int)]
        if len(ids) != len(provenance):
            return False
        rows = db.execute(
            text(
                """
                SELECT d.id, d.ma_tai_lieu, d.rag_version, d.embedding_model,
                       COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap
                FROM tai_lieu_tri_thuc_doan d
                JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
                WHERE t.da_duyet = true
                  AND t.trang_thai = 'approved'
                  AND d.rag_version = t.rag_version
                  AND d.id = ANY(:ids)
                  AND d.embedding_model = :model
                  AND COALESCE(t.muc_truy_cap, 'free') = ANY(:tiers)
                """
            ),
            {"ids": ids, "model": embedding_model, "tiers": tiers},
        ).fetchall()
        active = {int(r[0]): r for r in rows}
        for p in provenance:
            cid = int(p["chunk_id"])
            row = active.get(cid)
            if row is None:
                return False
            if str(row[1]) != str(p["ma_tai_lieu"]):
                return False
            if p.get("rag_version") is not None and int(row[2]) != int(p["rag_version"]):
                return False
        return True

    # Non-grounded (idk / external): tự invalidate nếu kho tài liệu có cập nhật mới hơn
    if kb_snapshot_at is None:
        return False
    snap = kb_snapshot_at if kb_snapshot_at.tzinfo else kb_snapshot_at.replace(tzinfo=timezone.utc)
    latest_kb = _get_kb_max_updated_at(db)
    return latest_kb <= snap


def _delete_pg_cache_row(db, row_id: int) -> None:
    try:
        db.execute(text("DELETE FROM rag_semantic_cache WHERE id = :id"), {"id": int(row_id)})
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass


def _bump_pg_hit_stats(db, row_id: int) -> None:
    """Cập nhật hit_count & last_hit_at bọc try/except fail-safe."""
    try:
        db.execute(
            text(
                """
                UPDATE rag_semantic_cache
                SET hit_count = hit_count + 1,
                    last_hit_at = NOW(),
                    updated_at = NOW()
                WHERE id = :id
                """
            ),
            {"id": int(row_id)},
        )
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass


def _decode_json_field(raw: Any, default: Any) -> Any:
    if raw is None:
        return default
    if isinstance(raw, (list, dict)):
        return raw
    try:
        parsed = json.loads(str(raw))
        return parsed if isinstance(parsed, type(default)) else default
    except Exception:
        return default


def _row_to_result(row_map: Dict[str, Any], *, match_type: str, similarity: float) -> Dict[str, Any]:
    used_chunks = _decode_json_field(row_map.get("citations_json"), [])
    ext_sources = _decode_json_field(row_map.get("external_sources_json"), [])
    detected_topics = list(
        dict.fromkeys(
            str(u.get("ma_chu_de")).strip()
            for u in used_chunks
            if isinstance(u, dict) and u.get("ma_chu_de")
        )
    )
    detected_subj = (
        row_map.get("ma_mon")
        or next((u.get("ma_mon") for u in used_chunks if isinstance(u, dict) and u.get("ma_mon")), None)
        or None
    )
    return {
        "answer": str(row_map.get("answer") or ""),
        "used_chunks": used_chunks,
        "external_sources": ext_sources,
        "source_tier": str(row_map.get("source_tier") or "internal_rag"),
        "accuracy_warning": row_map.get("accuracy_warning"),
        "confidence_score": float(row_map.get("confidence_score") or 0.0),
        "grounded": bool(row_map.get("grounded")),
        "model_used": row_map.get("model_used"),
        "detected_subject": detected_subj or None,
        "detected_topic_ids": detected_topics,
        "personalization_summary": None,
        "cache_hit": True,
        "cache_match_type": match_type,
        "cache_similarity": round(float(similarity), 4),
    }


def _lookup_local(
    *,
    query_hash: str,
    numeric_fp: str,
    partition: Dict[str, Any],
    tiers: List[str],
    threshold: float,
    verify_chunks_fn: Optional[Callable[[List[Dict[str, Any]], List[str]], List[Dict[str, Any]]]],
    embed_fn: Optional[Callable[[], Optional[List[float]]]],
    should_bypass_fn: Optional[Callable[[Dict[str, Any]], bool]],
) -> Optional[Dict[str, Any]]:
    now = time.time()

    def _validate_local(key: str, entry: Dict[str, Any]) -> bool:
        if now >= float(entry.get("expires_at", 0.0)):
            _LOCAL_CACHE.pop(key, None)
            return False
        if entry.get("grounded") and entry.get("source_tier") == "internal_rag":
            used = entry.get("used_chunks") or []
            if not used:
                _LOCAL_CACHE.pop(key, None)
                return False
            if verify_chunks_fn is not None:
                live = verify_chunks_fn(used, tiers)
                if len(live) != len(used):
                    _LOCAL_CACHE.pop(key, None)
                    return False
                # Kiểm tra thêm rag_version nếu entry đã ghi nhận
                live_by_id = {c.get("id"): c for c in live if c.get("id") is not None}
                for p in entry.get("provenance") or []:
                    cid = p.get("chunk_id")
                    if cid in live_by_id and p.get("rag_version") is not None:
                        cur_ver = live_by_id[cid].get("rag_version")
                        if cur_ver is not None and int(cur_ver) != int(p["rag_version"]):
                            _LOCAL_CACHE.pop(key, None)
                            return False
        return True

    # 1. Exact match O(1)
    exact = _LOCAL_CACHE.get(query_hash)
    if exact is not None and _validate_local(query_hash, exact):
        res = {**exact["result"], "cache_hit": True, "cache_match_type": "exact", "cache_similarity": 1.0}
        if should_bypass_fn is not None and should_bypass_fn(res):
            return None
        exact["hit_count"] = int(exact.get("hit_count", 0)) + 1
        return res

    # 2. Semantic match trong cùng phân vùng & cùng numeric_fingerprint
    part_candidates: List[Tuple[str, Dict[str, Any]]] = []
    for k, ent in list(_LOCAL_CACHE.items()):
        if now >= float(ent.get("expires_at", 0.0)):
            _LOCAL_CACHE.pop(k, None)
            continue
        if (
            ent.get("partition") == partition
            and ent.get("numeric_fingerprint", "") == numeric_fp
            and ent.get("query_embedding") is not None
        ):
            part_candidates.append((k, ent))

    if not part_candidates or embed_fn is None:
        return None

    q_unit = _l2_unit(embed_fn())
    if q_unit is None:
        return None

    scored: List[Tuple[float, str, Dict[str, Any]]] = []
    for k, ent in part_candidates:
        c_unit = _l2_unit(ent.get("query_embedding"))
        if c_unit is None or c_unit.shape[0] != q_unit.shape[0]:
            continue
        sim = float(np.dot(q_unit, c_unit))
        if sim >= threshold:
            scored.append((sim, k, ent))
    scored.sort(key=lambda item: -item[0])

    for sim, k, ent in scored[:5]:
        if not _validate_local(k, ent):
            continue
        res = {**ent["result"], "cache_hit": True, "cache_match_type": "semantic", "cache_similarity": round(sim, 4)}
        if should_bypass_fn is not None and should_bypass_fn(res):
            return None
        ent["hit_count"] = int(ent.get("hit_count", 0)) + 1
        return res

    return None


def lookup_semantic_cache(
    *,
    question: str,
    filters: Optional[Dict[str, Any]],
    access_tier: str,
    is_exam_mode: bool,
    allow_external: bool,
    top_k: int,
    tiers: List[str],
    embed_fn: Optional[Callable[[], Optional[List[float]]]] = None,
    verify_chunks_fn: Optional[Callable[[List[Dict[str, Any]], List[str]], List[Dict[str, Any]]]] = None,
    should_bypass_fn: Optional[Callable[[Dict[str, Any]], bool]] = None,
    embedding_model: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Tra cứu Semantic Cache dùng chung (PostgreSQL Dual-Mode -> fallback `_LOCAL_CACHE` khi SQLite).
    Hoàn toàn fail-safe: mọi lỗi bất ngờ chỉ trả `None`.
    """
    if not is_semantic_cache_enabled():
        return None

    norm_q = normalize_cache_query(question)
    if not norm_q:
        return None

    partition = build_partition(
        filters=filters,
        access_tier=access_tier,
        is_exam_mode=is_exam_mode,
        allow_external=allow_external,
        top_k=top_k,
        embedding_model=embedding_model,
    )
    q_hash = compute_query_hash(norm_q, partition)
    numeric_fp = extract_numeric_formula_fingerprint(question)
    threshold = get_semantic_cache_threshold()

    cached_vec: Dict[str, Optional[List[float]]] = {"v": None, "done": False}

    def _embed_once() -> Optional[List[float]]:
        if not cached_vec["done"]:
            cached_vec["done"] = True
            if embed_fn is not None:
                try:
                    cached_vec["v"] = embed_fn()
                except Exception:
                    cached_vec["v"] = None
        return cached_vec["v"]

    try:
        db = SessionLocal()
    except Exception:
        return _lookup_local(
            query_hash=q_hash,
            numeric_fp=numeric_fp,
            partition=partition,
            tiers=tiers,
            threshold=threshold,
            verify_chunks_fn=verify_chunks_fn,
            embed_fn=_embed_once,
            should_bypass_fn=should_bypass_fn,
        )

    try:
        if not _is_postgres_db(db):
            return _lookup_local(
                query_hash=q_hash,
                numeric_fp=numeric_fp,
                partition=partition,
                tiers=tiers,
                threshold=threshold,
                verify_chunks_fn=verify_chunks_fn,
                embed_fn=_embed_once,
                should_bypass_fn=should_bypass_fn,
            )

        # 1. Exact hash lookup O(1) — không tốn embedding API call
        exact_row = db.execute(
            text(
                """
                SELECT id, ma_mon, ma_chu_de, answer, citations_json, external_sources_json,
                       source_tier, accuracy_warning, confidence_score, grounded, is_idk,
                       model_used, provenance_json, kb_snapshot_at, embedding_model
                FROM rag_semantic_cache
                WHERE query_hash = :qh
                  AND expires_at > NOW()
                LIMIT 1
                """
            ),
            {"qh": q_hash},
        ).mappings().first()

        if exact_row is not None:
            row_dict = dict(exact_row)
            prov = _decode_json_field(row_dict.get("provenance_json"), [])
            if _verify_pg_provenance(
                db,
                grounded=bool(row_dict.get("grounded")),
                source_tier=str(row_dict.get("source_tier") or "internal_rag"),
                provenance=prov,
                kb_snapshot_at=row_dict.get("kb_snapshot_at"),
                embedding_model=str(row_dict.get("embedding_model") or partition["embedding_model"]),
                tiers=tiers,
            ):
                res = _row_to_result(row_dict, match_type="exact", similarity=1.0)
                if should_bypass_fn is not None and should_bypass_fn(res):
                    return None
                _bump_pg_hit_stats(db, int(row_dict["id"]))
                return res
            _delete_pg_cache_row(db, int(row_dict["id"]))

        # 2. Kiểm tra nhanh xem phân vùng + numeric_fingerprint có ứng viên nào không trước khi gọi embedding
        has_cand = db.execute(
            text(
                """
                SELECT 1
                FROM rag_semantic_cache
                WHERE embedding_model = :model
                  AND access_tier = :tier
                  AND is_exam_mode = :exam
                  AND allow_external = :ext
                  AND top_k = :top_k
                  AND ma_mon = :mon
                  AND ma_chu_de = :topic
                  AND khoi_lop = :grade
                  AND numeric_fingerprint = :fp
                  AND query_embedding IS NOT NULL
                  AND expires_at > NOW()
                LIMIT 1
                """
            ),
            {
                "model": partition["embedding_model"],
                "tier": partition["access_tier"],
                "exam": partition["is_exam_mode"],
                "ext": partition["allow_external"],
                "top_k": partition["top_k"],
                "mon": partition["ma_mon"],
                "topic": partition["ma_chu_de"],
                "grade": partition["khoi_lop"],
                "fp": numeric_fp,
            },
        ).fetchone()

        if not has_cand:
            return None

        q_unit = _l2_unit(_embed_once())
        if q_unit is None:
            return None

        pgvec_type, pgvec_dim = _detect_cache_pgvec_column(db)
        candidates: List[Tuple[float, Dict[str, Any]]] = []

        if pgvec_type and (pgvec_dim is None or pgvec_dim == q_unit.shape[0]):
            cast_type = "halfvec" if pgvec_type == "halfvec" else "vector"
            q_lit = _format_vec_literal(q_unit.tolist())
            rows = db.execute(
                text(
                    f"""
                    SELECT id, ma_mon, ma_chu_de, answer, citations_json, external_sources_json,
                           source_tier, accuracy_warning, confidence_score, grounded, is_idk,
                           model_used, provenance_json, kb_snapshot_at, embedding_model,
                           1.0 - (query_embedding_vec <=> CAST(:qvec AS {cast_type})) AS sim
                    FROM rag_semantic_cache
                    WHERE embedding_model = :model
                      AND access_tier = :tier
                      AND is_exam_mode = :exam
                      AND allow_external = :ext
                      AND top_k = :top_k
                      AND ma_mon = :mon
                      AND ma_chu_de = :topic
                      AND khoi_lop = :grade
                      AND numeric_fingerprint = :fp
                      AND query_embedding_vec IS NOT NULL
                      AND expires_at > NOW()
                    ORDER BY query_embedding_vec <=> CAST(:qvec AS {cast_type}) ASC
                    LIMIT 5
                    """
                ),
                {
                    "qvec": q_lit,
                    "model": partition["embedding_model"],
                    "tier": partition["access_tier"],
                    "exam": partition["is_exam_mode"],
                    "ext": partition["allow_external"],
                    "top_k": partition["top_k"],
                    "mon": partition["ma_mon"],
                    "topic": partition["ma_chu_de"],
                    "grade": partition["khoi_lop"],
                    "fp": numeric_fp,
                },
            ).mappings().all()
            for r in rows:
                rd = dict(r)
                sim = float(rd.get("sim") or 0.0)
                if sim >= threshold:
                    candidates.append((sim, rd))
        else:
            # JSONB + NumPy fallback (hỗ trợ cả khi chưa cài pgvector hoặc đổi kích thước vector 3072d)
            rows = db.execute(
                text(
                    """
                    SELECT id, ma_mon, ma_chu_de, answer, citations_json, external_sources_json,
                           source_tier, accuracy_warning, confidence_score, grounded, is_idk,
                           model_used, provenance_json, kb_snapshot_at, embedding_model, query_embedding
                    FROM rag_semantic_cache
                    WHERE embedding_model = :model
                      AND access_tier = :tier
                      AND is_exam_mode = :exam
                      AND allow_external = :ext
                      AND top_k = :top_k
                      AND ma_mon = :mon
                      AND ma_chu_de = :topic
                      AND khoi_lop = :grade
                      AND numeric_fingerprint = :fp
                      AND query_embedding IS NOT NULL
                      AND expires_at > NOW()
                    ORDER BY last_hit_at DESC NULLS LAST, created_at DESC
                    LIMIT 250
                    """
                ),
                {
                    "model": partition["embedding_model"],
                    "tier": partition["access_tier"],
                    "exam": partition["is_exam_mode"],
                    "ext": partition["allow_external"],
                    "top_k": partition["top_k"],
                    "mon": partition["ma_mon"],
                    "topic": partition["ma_chu_de"],
                    "grade": partition["khoi_lop"],
                    "fp": numeric_fp,
                },
            ).mappings().all()
            for r in rows:
                rd = dict(r)
                raw_emb = _decode_json_field(rd.get("query_embedding"), [])
                c_unit = _l2_unit(raw_emb)
                if c_unit is None or c_unit.shape[0] != q_unit.shape[0]:
                    continue
                sim = float(np.dot(q_unit, c_unit))
                if sim >= threshold:
                    candidates.append((sim, rd))
            candidates.sort(key=lambda item: -item[0])

        for sim, rd in candidates[:5]:
            prov = _decode_json_field(rd.get("provenance_json"), [])
            if _verify_pg_provenance(
                db,
                grounded=bool(rd.get("grounded")),
                source_tier=str(rd.get("source_tier") or "internal_rag"),
                provenance=prov,
                kb_snapshot_at=rd.get("kb_snapshot_at"),
                embedding_model=str(rd.get("embedding_model") or partition["embedding_model"]),
                tiers=tiers,
            ):
                res = _row_to_result(rd, match_type="semantic", similarity=sim)
                if should_bypass_fn is not None and should_bypass_fn(res):
                    return None
                _bump_pg_hit_stats(db, int(rd["id"]))
                return res
            _delete_pg_cache_row(db, int(rd["id"]))

        return None
    except Exception:
        return None
    finally:
        try:
            db.close()
        except Exception:
            pass


def store_semantic_cache(
    *,
    question: str,
    filters: Optional[Dict[str, Any]],
    access_tier: str,
    is_exam_mode: bool,
    allow_external: bool,
    top_k: int,
    result: Dict[str, Any],
    query_embedding: Optional[Sequence[float]] = None,
    embedding_model: Optional[str] = None,
) -> bool:
    """
    Ghi kết quả RAG vào Semantic Cache dùng chung (ON CONFLICT (query_hash) DO UPDATE chống race condition).
    Hoàn toàn fail-safe: trả False nếu bị bỏ qua hoặc gặp lỗi DB.
    """
    if not is_semantic_cache_enabled():
        return False

    norm_q = normalize_cache_query(question)
    if not norm_q:
        return False

    grounded = bool(result.get("grounded"))
    source_tier = str(result.get("source_tier") or "internal_rag")
    is_idk = (not grounded) and source_tier == "internal_rag"

    # Mặc định CHỈ cache kết quả grounded `internal_rag` (trừ khi bật env `SEMANTIC_CACHE_CACHE_NON_GROUNDED=true`)
    if not grounded:
        if not cache_non_grounded_enabled():
            return False
        ttl_sec = get_non_grounded_ttl()
    else:
        ttl_sec = get_semantic_cache_ttl()

    used_chunks = list(result.get("used_chunks") or [])
    provenance = _extract_provenance(used_chunks)
    if grounded and source_tier == "internal_rag" and not provenance:
        return False

    partition = build_partition(
        filters=filters,
        access_tier=access_tier,
        is_exam_mode=is_exam_mode,
        allow_external=allow_external,
        top_k=top_k,
        embedding_model=embedding_model,
    )
    q_hash = compute_query_hash(norm_q, partition)
    numeric_fp = extract_numeric_formula_fingerprint(question)

    q_unit = _l2_unit(query_embedding)
    q_list = q_unit.tolist() if q_unit is not None else None
    emb_dim = len(q_list) if q_list is not None else int(EMBED_DIM)

    def _store_local() -> bool:
        if len(_LOCAL_CACHE) >= _LOCAL_CACHE_MAX:
            oldest = min(_LOCAL_CACHE.items(), key=lambda kv: float(kv[1].get("created_at", 0.0)))[0]
            _LOCAL_CACHE.pop(oldest, None)
        now = time.time()
        _LOCAL_CACHE[q_hash] = {
            "query_hash": q_hash,
            "normalized_query": norm_q,
            "numeric_fingerprint": numeric_fp,
            "partition": partition,
            "query_embedding": q_list,
            "grounded": grounded,
            "source_tier": source_tier,
            "used_chunks": used_chunks,
            "provenance": provenance,
            "result": dict(result),
            "hit_count": 0,
            "created_at": now,
            "expires_at": now + ttl_sec,
        }
        return True

    try:
        db = SessionLocal()
    except Exception:
        return _store_local()

    try:
        if not _is_postgres_db(db):
            return _store_local()

        kb_snap = _get_kb_max_updated_at(db)
        expires_at = datetime.now(timezone.utc) + timedelta(seconds=ttl_sec)
        pgvec_type, pgvec_dim = _detect_cache_pgvec_column(db)
        write_pgvec = bool(q_list is not None and pgvec_type and (pgvec_dim is None or len(q_list) == pgvec_dim))

        params: Dict[str, Any] = {
            "qh": q_hash,
            "nq": norm_q[:2000],
            "fp": numeric_fp[:1000],
            "mon": partition["ma_mon"],
            "topic": partition["ma_chu_de"],
            "grade": partition["khoi_lop"],
            "tier": partition["access_tier"],
            "exam": partition["is_exam_mode"],
            "ext": partition["allow_external"],
            "top_k": partition["top_k"],
            "model": partition["embedding_model"],
            "dim": emb_dim,
            "qemb": json.dumps(q_list, allow_nan=False) if q_list is not None else None,
            "ans": str(result.get("answer") or ""),
            "cits": json.dumps(used_chunks, ensure_ascii=False, default=str),
            "ext_src": json.dumps(result.get("external_sources") or [], ensure_ascii=False, default=str),
            "stier": source_tier,
            "warn": result.get("accuracy_warning"),
            "conf": float(result.get("confidence_score") or 0.0),
            "grounded": grounded,
            "is_idk": is_idk,
            "mused": result.get("model_used"),
            "prov": json.dumps(provenance, ensure_ascii=False),
            "kbsnap": kb_snap,
            "exp": expires_at,
        }

        if write_pgvec:
            cast_type = "halfvec" if pgvec_type == "halfvec" else "vector"
            params["qvec"] = _format_vec_literal(q_list)  # type: ignore[arg-type]
            db.execute(
                text(
                    f"""
                    INSERT INTO rag_semantic_cache (
                        query_hash, normalized_query, numeric_fingerprint,
                        ma_mon, ma_chu_de, khoi_lop, access_tier, is_exam_mode, allow_external, top_k,
                        embedding_model, embedding_dim, query_embedding, query_embedding_vec,
                        answer, citations_json, external_sources_json, source_tier, accuracy_warning,
                        confidence_score, grounded, is_idk, model_used, provenance_json, kb_snapshot_at,
                        expires_at, updated_at
                    )
                    VALUES (
                        :qh, :nq, :fp,
                        :mon, :topic, :grade, :tier, :exam, :ext, :top_k,
                        :model, :dim, CAST(:qemb AS jsonb), CAST(:qvec AS {cast_type}),
                        :ans, CAST(:cits AS jsonb), CAST(:ext_src AS jsonb), :stier, :warn,
                        :conf, :grounded, :is_idk, :mused, CAST(:prov AS jsonb), :kbsnap,
                        :exp, NOW()
                    )
                    ON CONFLICT (query_hash) DO UPDATE SET
                        normalized_query = EXCLUDED.normalized_query,
                        numeric_fingerprint = EXCLUDED.numeric_fingerprint,
                        embedding_dim = EXCLUDED.embedding_dim,
                        query_embedding = EXCLUDED.query_embedding,
                        query_embedding_vec = EXCLUDED.query_embedding_vec,
                        answer = EXCLUDED.answer,
                        citations_json = EXCLUDED.citations_json,
                        external_sources_json = EXCLUDED.external_sources_json,
                        source_tier = EXCLUDED.source_tier,
                        accuracy_warning = EXCLUDED.accuracy_warning,
                        confidence_score = EXCLUDED.confidence_score,
                        grounded = EXCLUDED.grounded,
                        is_idk = EXCLUDED.is_idk,
                        model_used = EXCLUDED.model_used,
                        provenance_json = EXCLUDED.provenance_json,
                        kb_snapshot_at = EXCLUDED.kb_snapshot_at,
                        expires_at = EXCLUDED.expires_at,
                        updated_at = NOW()
                    """
                ),
                params,
            )
        else:
            db.execute(
                text(
                    """
                    INSERT INTO rag_semantic_cache (
                        query_hash, normalized_query, numeric_fingerprint,
                        ma_mon, ma_chu_de, khoi_lop, access_tier, is_exam_mode, allow_external, top_k,
                        embedding_model, embedding_dim, query_embedding,
                        answer, citations_json, external_sources_json, source_tier, accuracy_warning,
                        confidence_score, grounded, is_idk, model_used, provenance_json, kb_snapshot_at,
                        expires_at, updated_at
                    )
                    VALUES (
                        :qh, :nq, :fp,
                        :mon, :topic, :grade, :tier, :exam, :ext, :top_k,
                        :model, :dim, CAST(:qemb AS jsonb),
                        :ans, CAST(:cits AS jsonb), CAST(:ext_src AS jsonb), :stier, :warn,
                        :conf, :grounded, :is_idk, :mused, CAST(:prov AS jsonb), :kbsnap,
                        :exp, NOW()
                    )
                    ON CONFLICT (query_hash) DO UPDATE SET
                        normalized_query = EXCLUDED.normalized_query,
                        numeric_fingerprint = EXCLUDED.numeric_fingerprint,
                        embedding_dim = EXCLUDED.embedding_dim,
                        query_embedding = EXCLUDED.query_embedding,
                        answer = EXCLUDED.answer,
                        citations_json = EXCLUDED.citations_json,
                        external_sources_json = EXCLUDED.external_sources_json,
                        source_tier = EXCLUDED.source_tier,
                        accuracy_warning = EXCLUDED.accuracy_warning,
                        confidence_score = EXCLUDED.confidence_score,
                        grounded = EXCLUDED.grounded,
                        is_idk = EXCLUDED.is_idk,
                        model_used = EXCLUDED.model_used,
                        provenance_json = EXCLUDED.provenance_json,
                        kb_snapshot_at = EXCLUDED.kb_snapshot_at,
                        expires_at = EXCLUDED.expires_at,
                        updated_at = NOW()
                    """
                ),
                params,
            )
        db.commit()
        return True
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return False
    finally:
        try:
            db.close()
        except Exception:
            pass


def invalidate_for_document(ma_tai_lieu: str) -> int:
    """Xóa mọi entry Semantic Cache tham chiếu `ma_tai_lieu` (dùng jsonb_array_elements an toàn trên PG 17) + non-grounded."""
    doc_id = str(ma_tai_lieu or "").strip()
    if not doc_id:
        return 0

    removed_local = 0
    for k in list(_LOCAL_CACHE.keys()):
        ent = _LOCAL_CACHE.get(k) or {}
        prov = ent.get("provenance") or []
        if (not ent.get("grounded")) or any(str(p.get("ma_tai_lieu") or "") == doc_id for p in prov):
            _LOCAL_CACHE.pop(k, None)
            removed_local += 1

    try:
        db = SessionLocal()
    except Exception:
        return removed_local

    try:
        if not _is_postgres_db(db):
            return removed_local
        res = db.execute(
            text(
                """
                DELETE FROM rag_semantic_cache
                WHERE EXISTS (
                    SELECT 1 FROM jsonb_array_elements(provenance_json) AS elem
                    WHERE elem->>'ma_tai_lieu' = :doc_id
                )
                OR grounded = false
                """
            ),
            {"doc_id": doc_id},
        )
        db.commit()
        return int(res.rowcount or 0)
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return removed_local
    finally:
        try:
            db.close()
        except Exception:
            pass


def clear_cache(
    scope: str = "all",
    *,
    current_model: Optional[str] = None,
    doc_ids: Optional[Sequence[str]] = None,
) -> int:
    """Dọn Semantic Cache theo phạm vi (`all` | `expired` | `mismatched_model` | `doc_ids`) trên cả RAM cục bộ & PostgreSQL."""
    clean_scope = str(scope or "all").strip().lower()
    eff_model = str(current_model or MODEL_NAME)
    clean_docs = [str(d).strip() for d in (doc_ids or []) if str(d).strip()]

    removed_local = 0
    now = time.time()
    if clean_scope == "all":
        removed_local = len(_LOCAL_CACHE)
        _LOCAL_CACHE.clear()
    elif clean_scope == "expired":
        for k in list(_LOCAL_CACHE.keys()):
            if now >= float((_LOCAL_CACHE.get(k) or {}).get("expires_at", 0.0)):
                _LOCAL_CACHE.pop(k, None)
                removed_local += 1
    elif clean_scope == "mismatched_model":
        for k in list(_LOCAL_CACHE.keys()):
            part = (_LOCAL_CACHE.get(k) or {}).get("partition") or {}
            if str(part.get("embedding_model") or "") != eff_model:
                _LOCAL_CACHE.pop(k, None)
                removed_local += 1
    if clean_docs:
        doc_set = set(clean_docs)
        for k in list(_LOCAL_CACHE.keys()):
            ent = _LOCAL_CACHE.get(k) or {}
            prov = ent.get("provenance") or []
            if (not ent.get("grounded")) or any(str(p.get("ma_tai_lieu") or "") in doc_set for p in prov):
                _LOCAL_CACHE.pop(k, None)
                removed_local += 1

    try:
        db = SessionLocal()
    except Exception:
        return removed_local

    try:
        if not _is_postgres_db(db):
            return removed_local
        total_deleted = 0
        if clean_scope == "all":
            r = db.execute(text("DELETE FROM rag_semantic_cache"))
            total_deleted += int(r.rowcount or 0)
        elif clean_scope == "expired":
            r = db.execute(text("DELETE FROM rag_semantic_cache WHERE expires_at <= NOW()"))
            total_deleted += int(r.rowcount or 0)
        elif clean_scope == "mismatched_model":
            r = db.execute(
                text("DELETE FROM rag_semantic_cache WHERE embedding_model <> :model OR expires_at <= NOW()"),
                {"model": eff_model},
            )
            total_deleted += int(r.rowcount or 0)
        if clean_docs:
            r = db.execute(
                text(
                    """
                    DELETE FROM rag_semantic_cache
                    WHERE EXISTS (
                        SELECT 1 FROM jsonb_array_elements(provenance_json) AS elem
                        WHERE elem->>'ma_tai_lieu' = ANY(:doc_ids)
                    )
                    OR grounded = false
                    """
                ),
                {"doc_ids": clean_docs},
            )
            total_deleted += int(r.rowcount or 0)
        db.commit()
        return total_deleted
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return removed_local
    finally:
        try:
            db.close()
        except Exception:
            pass


def get_cache_config_summary(db=None) -> Dict[str, Any]:
    pgvec_type: Optional[str] = None
    pgvec_dim: Optional[int] = None
    if db is not None and _is_postgres_db(db):
        pgvec_type, pgvec_dim = _detect_cache_pgvec_column(db)
    return {
        "enabled": is_semantic_cache_enabled(),
        "threshold": get_semantic_cache_threshold(),
        "ttl_seconds": get_semantic_cache_ttl(),
        "cache_non_grounded": cache_non_grounded_enabled(),
        "non_grounded_ttl_seconds": get_non_grounded_ttl(),
        "pgvector_cache_active": bool(pgvec_type and (pgvec_dim is None or pgvec_dim == EMBED_DIM)),
        "pgvector_cache_column_type": pgvec_type,
        "pgvector_cache_column_dim": pgvec_dim,
    }
