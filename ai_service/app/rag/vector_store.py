"""Truy xuất đoạn tài liệu từ bảng Scholyx.
- Chỉ dùng tài liệu ĐÃ DUYỆT (FR-CMS-17).
- Lọc chặt phân quyền gói truy cập `muc_truy_cap` (Free chỉ đọc public/free, VIP đọc tất cả).
- Dual-Mode vector search: tự động dùng `pgvector` HNSW khi có cột `embedding_vec`, fallback an toàn sang NumPy L2-norm khi chưa cài `pgvector`.
- Hỗ trợ FTS tiếng Việt không/có dấu qua `public.scholyx_unaccent`.
"""
import json
import re
import time
import unicodedata
from typing import Dict, List, Optional, Tuple
import numpy as np
from sqlalchemy import text
from ..core.db import SessionLocal
from ..core.embedding import MODEL_NAME

_APPROVED = "t.da_duyet = true AND t.trang_thai = 'approved' AND d.rag_version = t.rag_version"
_VALID_TIERS = ("public", "free", "vip")
_VN_STOPWORDS = frozenset({
    "la", "cua", "va", "cac", "mot", "nhung", "trong", "cho", "voi", "khi", "thi",
    "co", "khong", "duoc", "ve", "tu", "theo", "cach", "gi", "nao", "sao", "nay",
    "do", "nhu", "hay", "hoac", "ma", "tai", "den", "len", "xuong", "ra",
    "vao", "tren", "duoi", "sau", "truoc", "nhieu", "it", "rat", "qua", "da",
    "dang", "se", "bi", "boi", "vi", "nen", "neu", "con", "cung", "chi", "het",
    "minh", "ban", "em", "thay", "hoi", "xin", "giup", "giai", "thich",
    "biet", "them", "hom", "ngay", "oi", "nhe", "nha", "nhi",
    "the", "and", "for", "with", "that", "this",
    "what", "how", "why", "are", "was", "can", "you",
})
_FTS_OR_MIN_RANK = 0.01
_cache = {"sig": None, "ts": 0.0, "meta": [], "mat": None}
_pgvec_probe = {"checked_at": 0.0, "type": None, "dim": None}


def _fold_vietnamese(raw: str) -> str:
    """Chuyển tiếng Việt có dấu sang chữ thường không dấu phục vụ lọc stopword & kiểm tra khớp từ khóa."""
    if not raw:
        return ""
    s = raw.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", s)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower()


def _extract_content_tokens(query: str, max_tokens: int = 8) -> List[str]:
    folded = _fold_vietnamese(query)
    seen = set()
    tokens: List[str] = []
    for tok in re.findall(r"[a-z0-9]{2,}", folded):
        if tok in _VN_STOPWORDS or tok in seen:
            continue
        seen.add(tok)
        tokens.append(tok)
        if len(tokens) >= max_tokens:
            break
    return tokens


def reset_caches() -> None:
    """Reset in-memory caches (useful in tests or after pgvector migration)."""
    global _cache
    _cache = {"sig": None, "ts": 0.0, "meta": [], "mat": None}
    _pgvec_probe.update({"checked_at": 0.0, "type": None, "dim": None})


def allowed_tiers_for(
    access_tier: Optional[str] = None,
    allowed_tiers: Optional[List[str]] = None,
) -> List[str]:
    if allowed_tiers is not None:
        clean = [str(t).strip().lower() for t in allowed_tiers if str(t).strip().lower() in _VALID_TIERS]
        return clean or ["public", "free"]
    tier = (access_tier or "free").strip().lower()
    if tier == "vip":
        return ["public", "free", "vip"]
    if tier == "public":
        return ["public"]
    return ["public", "free"]


def _detect_pgvector_column(db) -> Tuple[Optional[str], Optional[int]]:
    now = time.time()
    if now - _pgvec_probe["checked_at"] < 300.0:
        return _pgvec_probe["type"], _pgvec_probe["dim"]
    try:
        row = db.execute(text("""
            SELECT ic.udt_name, format_type(a.atttypid, a.atttypmod) AS ftype
            FROM pg_attribute a
            JOIN pg_class c ON c.oid = a.attrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            JOIN information_schema.columns ic
              ON ic.table_schema = n.nspname AND ic.table_name = c.relname AND ic.column_name = a.attname
            WHERE n.nspname = 'public'
              AND c.relname = 'tai_lieu_tri_thuc_doan'
              AND a.attname = 'embedding_vec'
            LIMIT 1
        """)).fetchone()
        if row and row[0] in ("vector", "halfvec"):
            m = re.search(r"\((\d+)\)", str(row[1] or ""))
            dim = int(m.group(1)) if m else None
            _pgvec_probe.update({"checked_at": now, "type": row[0], "dim": dim})
            return row[0], dim
    except Exception:
        pass
    _pgvec_probe.update({"checked_at": now, "type": None, "dim": None})
    return None, None


def _verify_current_chunks(chunks: List[Dict], tiers: List[str]) -> List[Dict]:
    """Gọi current_chunks có truyền allowed_tiers, tương thích ngược với monkeypatch 1 tham số trong test cũ."""
    try:
        return current_chunks(chunks, allowed_tiers=tiers)
    except TypeError:
        return current_chunks(chunks)


def _signature(db):
    r = db.execute(text(f"""
        SELECT count(*),
               coalesce(max(d.id), 0),
               coalesce(max(t.updated_at)::text, ''),
               coalesce(sum(CASE WHEN t.muc_truy_cap = 'vip' THEN 1 ELSE 0 END), 0),
               coalesce(sum(CASE WHEN t.muc_truy_cap = 'public' THEN 1 ELSE 0 END), 0)
        FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
        WHERE {_APPROVED} AND d.embedding IS NOT NULL AND d.embedding_model = :m
    """), {"m": MODEL_NAME}).fetchone()
    return tuple(r)


def _load(db):
    global _cache
    sig = _signature(db)
    if _cache["sig"] == sig and time.time() - _cache["ts"] < 300:
        return _cache["mat"], _cache["meta"]
    rows = db.execute(text(f"""
        SELECT d.id, d.ma_tai_lieu, t.ten_tai_lieu, t.ma_mon, t.ma_chu_de, t.khoi_lop,
               d.thu_tu_doan, d.noi_dung_doan, d.embedding,
               d.page_start, d.page_end, d.section_heading,
               COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap
        FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
        WHERE {_APPROVED} AND d.embedding IS NOT NULL AND d.embedding_model = :m
    """), {"m": MODEL_NAME}).fetchall()
    meta, vecs = [], []
    expected_dim: Optional[int] = None
    for r in rows:
        v = r[8] if isinstance(r[8], list) else json.loads(r[8])
        if not isinstance(v, list) or not v:
            continue
        if expected_dim is None:
            expected_dim = len(v)
        elif len(v) != expected_dim:
            continue
        meta.append({
            "id": r[0],
            "ma_tai_lieu": r[1],
            "ten_tai_lieu": r[2],
            "ma_mon": r[3],
            "ma_chu_de": r[4],
            "khoi_lop": r[5],
            "thu_tu_doan": r[6],
            "text": r[7],
            "page_start": r[9],
            "page_end": r[10],
            "section_heading": r[11],
            "muc_truy_cap": r[12] or "free",
        })
        vecs.append(v)
    # Publish a complete snapshot, never pair a matrix with another thread's metadata.
    if vecs:
        mat = np.asarray(vecs, dtype=np.float32)
        norms = np.linalg.norm(mat, axis=1, keepdims=True)
        mat = np.divide(mat, np.maximum(norms, 1e-12))
    else:
        mat = None
    _cache = {"sig": sig, "ts": time.time(), "meta": meta, "mat": mat}
    return mat, meta


def _search_pgvector(
    db,
    q_vec: np.ndarray,
    pgvec_type: str,
    top_k: int,
    tiers: List[str],
    ma_mon: Optional[str] = None,
    ma_chu_de: Optional[str] = None,
    khoi_lop: Optional[int] = None,
) -> List[Dict]:
    cast_type = "halfvec" if pgvec_type == "halfvec" else "vector"
    q_literal = "[" + ",".join(f"{float(x):.8g}" for x in q_vec.tolist()) + "]"
    clauses = [
        _APPROVED,
        "d.embedding_vec IS NOT NULL",
        "d.embedding_model = :m",
        "COALESCE(t.muc_truy_cap, 'free') = ANY(:tiers)",
    ]
    params: Dict[str, object] = {"m": MODEL_NAME, "tiers": tiers, "qvec": q_literal, "k": top_k}
    if ma_mon:
        clauses.append("(t.ma_mon IS NULL OR t.ma_mon = :ma_mon)")
        params["ma_mon"] = ma_mon
    if ma_chu_de:
        clauses.append("(t.ma_chu_de IS NULL OR t.ma_chu_de = :ma_chu_de)")
        params["ma_chu_de"] = ma_chu_de
    if khoi_lop:
        clauses.append("(t.khoi_lop IS NULL OR t.khoi_lop = :khoi_lop)")
        params["khoi_lop"] = khoi_lop

    rows = db.execute(text(f"""
        SELECT d.id, d.ma_tai_lieu, t.ten_tai_lieu, t.ma_mon, t.ma_chu_de, t.khoi_lop,
               d.thu_tu_doan, d.noi_dung_doan,
               d.page_start, d.page_end, d.section_heading,
               COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap,
               1.0 - (d.embedding_vec <=> CAST(:qvec AS {cast_type})) AS score
        FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
        WHERE {" AND ".join(clauses)}
        ORDER BY d.embedding_vec <=> CAST(:qvec AS {cast_type}) ASC
        LIMIT :k
    """), params).fetchall()
    return [
        {
            "id": r[0],
            "ma_tai_lieu": r[1],
            "ten_tai_lieu": r[2],
            "ma_mon": r[3],
            "ma_chu_de": r[4],
            "khoi_lop": r[5],
            "thu_tu_doan": r[6],
            "text": r[7],
            "page_start": r[8],
            "page_end": r[9],
            "section_heading": r[10],
            "muc_truy_cap": r[11] or "free",
            "score": float(r[12]),
        }
        for r in rows
    ]


def search_similar_chunks(
    query_embedding,
    top_k: int = 10,
    ma_mon: Optional[str] = None,
    ma_chu_de: Optional[str] = None,
    khoi_lop: Optional[int] = None,
    access_tier: Optional[str] = None,
    allowed_tiers: Optional[List[str]] = None,
) -> List[Dict]:
    tiers = allowed_tiers_for(access_tier, allowed_tiers)
    q_vec = np.asarray(query_embedding, dtype=np.float32)
    q_norm = float(np.linalg.norm(q_vec))
    if q_norm > 1e-12:
        q_vec = q_vec / q_norm

    db = SessionLocal()
    try:
        pgvec_type, pgvec_dim = _detect_pgvector_column(db)
        if pgvec_type and (pgvec_dim is None or pgvec_dim == q_vec.shape[0]):
            out = _search_pgvector(db, q_vec, pgvec_type, top_k, tiers, ma_mon, ma_chu_de, khoi_lop)
            return _verify_current_chunks(out, tiers)
        mat, meta = _load(db)
    finally:
        db.close()

    if mat is None or mat.shape[1] != q_vec.shape[0]:
        return []
    scores = mat @ q_vec
    out = []
    for i in np.argsort(-scores):
        m = meta[i]
        doc_tier = str(m.get("muc_truy_cap") or "free").lower()
        if doc_tier not in tiers:
            continue
        if ma_mon and m["ma_mon"] and m["ma_mon"] != ma_mon:
            continue
        if ma_chu_de and m["ma_chu_de"] and m["ma_chu_de"] != ma_chu_de:
            continue
        if khoi_lop and m["khoi_lop"] and m["khoi_lop"] != khoi_lop:
            continue
        out.append({**m, "score": float(scores[i])})
        if len(out) >= top_k:
            break
    return _verify_current_chunks(out, tiers)


def keyword_search(
    query: str,
    top_k: int = 5,
    ma_mon: Optional[str] = None,
    ma_chu_de: Optional[str] = None,
    khoi_lop: Optional[int] = None,
    access_tier: Optional[str] = None,
    allowed_tiers: Optional[List[str]] = None,
) -> List[Dict]:
    """Tìm kiếm toàn văn (FTS) hỗ trợ tiếng Việt có/không dấu qua `scholyx_unaccent` + lọc `muc_truy_cap` & stopword."""
    tiers = allowed_tiers_for(access_tier, allowed_tiers)
    content_tokens = _extract_content_tokens(query, max_tokens=8)
    db = SessionLocal()
    try:
        clauses = [
            _APPROVED,
            "COALESCE(t.muc_truy_cap, 'free') = ANY(:tiers)",
            "d.ts_vector @@ plainto_tsquery('simple', public.scholyx_unaccent(:q))",
        ]
        params: Dict[str, object] = {"q": query, "k": top_k, "tiers": tiers}
        if ma_mon:
            clauses.append("(t.ma_mon IS NULL OR t.ma_mon = :ma_mon)")
            params["ma_mon"] = ma_mon
        if ma_chu_de:
            clauses.append("(t.ma_chu_de IS NULL OR t.ma_chu_de = :ma_chu_de)")
            params["ma_chu_de"] = ma_chu_de
        if khoi_lop:
            clauses.append("(t.khoi_lop IS NULL OR t.khoi_lop = :khoi_lop)")
            params["khoi_lop"] = khoi_lop
        where_sql = " AND ".join(clauses)
        rows = db.execute(text(f"""
            SELECT d.id, d.ma_tai_lieu, t.ten_tai_lieu, t.ma_mon, t.ma_chu_de, t.khoi_lop,
                   d.thu_tu_doan, d.noi_dung_doan,
                   d.page_start, d.page_end, d.section_heading,
                   COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap,
                   ts_rank(d.ts_vector, plainto_tsquery('simple', public.scholyx_unaccent(:q))) AS s
            FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
            WHERE {where_sql}
            ORDER BY s DESC, d.id ASC LIMIT :k
        """), params).fetchall()

        if rows:
            return [
                {
                    "id": r[0],
                    "ma_tai_lieu": r[1],
                    "ten_tai_lieu": r[2],
                    "ma_mon": r[3],
                    "ma_chu_de": r[4],
                    "khoi_lop": r[5],
                    "thu_tu_doan": r[6],
                    "text": r[7],
                    "page_start": r[8],
                    "page_end": r[9],
                    "section_heading": r[10],
                    "muc_truy_cap": r[11] or "free",
                    "score": float(r[12]),
                    "match_type": "fts_and",
                    "matched_terms": len(content_tokens) or 1,
                    "query_terms": len(content_tokens) or 1,
                }
                for r in rows
            ]

        if not content_tokens:
            return []

        # Stage 2: AND trên các từ khóa mang nghĩa sau khi lọc bỏ stopword tiếng Việt không dấu (dùng trực tiếp GIN index)
        and_q = " & ".join(content_tokens)
        and_clauses = [
            _APPROVED,
            "COALESCE(t.muc_truy_cap, 'free') = ANY(:tiers)",
            "d.ts_vector @@ to_tsquery('simple', :q)",
        ]
        and_params: Dict[str, object] = {"q": and_q, "k": top_k, "tiers": tiers}
        if ma_mon:
            and_clauses.append("(t.ma_mon IS NULL OR t.ma_mon = :ma_mon)")
            and_params["ma_mon"] = ma_mon
        if ma_chu_de:
            and_clauses.append("(t.ma_chu_de IS NULL OR t.ma_chu_de = :ma_chu_de)")
            and_params["ma_chu_de"] = ma_chu_de
        if khoi_lop:
            and_clauses.append("(t.khoi_lop IS NULL OR t.khoi_lop = :khoi_lop)")
            and_params["khoi_lop"] = khoi_lop

        and_rows = db.execute(text(f"""
            SELECT d.id, d.ma_tai_lieu, t.ten_tai_lieu, t.ma_mon, t.ma_chu_de, t.khoi_lop,
                   d.thu_tu_doan, d.noi_dung_doan,
                   d.page_start, d.page_end, d.section_heading,
                   COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap,
                   ts_rank(d.ts_vector, to_tsquery('simple', :q)) AS s
            FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
            WHERE {" AND ".join(and_clauses)}
            ORDER BY s DESC, d.id ASC LIMIT :k
        """), and_params).fetchall()

        if and_rows:
            return [
                {
                    "id": r[0],
                    "ma_tai_lieu": r[1],
                    "ten_tai_lieu": r[2],
                    "ma_mon": r[3],
                    "ma_chu_de": r[4],
                    "khoi_lop": r[5],
                    "thu_tu_doan": r[6],
                    "text": r[7],
                    "page_start": r[8],
                    "page_end": r[9],
                    "section_heading": r[10],
                    "muc_truy_cap": r[11] or "free",
                    "score": float(r[12]),
                    "match_type": "fts_and",
                    "matched_terms": len(content_tokens),
                    "query_terms": len(content_tokens),
                }
                for r in and_rows
            ]

        # Stage 3: Fallback OR query chỉ dùng từ khóa mang nghĩa sau khi loại bỏ stopword tiếng Việt không dấu
        or_q = " | ".join(content_tokens)
        or_clauses = [
            _APPROVED,
            "COALESCE(t.muc_truy_cap, 'free') = ANY(:tiers)",
            "d.ts_vector @@ to_tsquery('simple', public.scholyx_unaccent(:q))",
        ]
        or_params: Dict[str, object] = {"q": or_q, "k": max(top_k * 2, 10), "tiers": tiers}
        if ma_mon:
            or_clauses.append("(t.ma_mon IS NULL OR t.ma_mon = :ma_mon)")
            or_params["ma_mon"] = ma_mon
        if ma_chu_de:
            or_clauses.append("(t.ma_chu_de IS NULL OR t.ma_chu_de = :ma_chu_de)")
            or_params["ma_chu_de"] = ma_chu_de
        if khoi_lop:
            or_clauses.append("(t.khoi_lop IS NULL OR t.khoi_lop = :khoi_lop)")
            or_params["khoi_lop"] = khoi_lop

        or_rows = db.execute(text(f"""
            SELECT d.id, d.ma_tai_lieu, t.ten_tai_lieu, t.ma_mon, t.ma_chu_de, t.khoi_lop,
                   d.thu_tu_doan, d.noi_dung_doan,
                   d.page_start, d.page_end, d.section_heading,
                   COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap,
                   ts_rank(d.ts_vector, to_tsquery('simple', public.scholyx_unaccent(:q))) AS s
            FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
            WHERE {" AND ".join(or_clauses)}
            ORDER BY s DESC, d.id ASC LIMIT :k
        """), or_params).fetchall()

        filtered_or: List[Dict] = []
        total_terms = len(content_tokens)
        for r in or_rows:
            rank_score = float(r[12])
            if rank_score < _FTS_OR_MIN_RANK:
                continue
            haystack_tokens = set(re.findall(
                r"[a-z0-9]{2,}",
                _fold_vietnamese(f"{r[2] or ''} {r[10] or ''} {r[7] or ''}"),
            ))
            matched = [tok for tok in content_tokens if tok in haystack_tokens]
            matched_count = len(matched)
            # Kiểm soát độ khớp cho nhánh OR để tránh trùng 1 từ ngẫu nhiên trên câu hỏi ngoài kho tri thức
            if total_terms >= 3 and matched_count < 2:
                continue
            if total_terms == 2 and matched_count < 2 and (matched_count == 0 or max(len(t) for t in matched) < 4):
                continue
            if matched_count == 0:
                continue

            filtered_or.append({
                "id": r[0],
                "ma_tai_lieu": r[1],
                "ten_tai_lieu": r[2],
                "ma_mon": r[3],
                "ma_chu_de": r[4],
                "khoi_lop": r[5],
                "thu_tu_doan": r[6],
                "text": r[7],
                "page_start": r[8],
                "page_end": r[9],
                "section_heading": r[10],
                "muc_truy_cap": r[11] or "free",
                "score": rank_score,
                "match_type": "fts_or",
                "matched_terms": matched_count,
                "query_terms": total_terms,
            })
            if len(filtered_or) >= top_k:
                break

        return filtered_or
    finally:
        db.close()


def get_document_chunks(ma_tai_lieu: str, limit: int = 60) -> List[Dict]:
    db = SessionLocal()
    try:
        rows = db.execute(text(f"""
            SELECT d.id, d.thu_tu_doan, d.noi_dung_doan, t.ten_tai_lieu,
                   d.page_start, d.page_end, d.section_heading
            FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
            WHERE d.ma_tai_lieu = :m AND {_APPROVED} ORDER BY d.thu_tu_doan LIMIT :k
        """), {"m": ma_tai_lieu, "k": limit}).fetchall()
        return [
            {
                "id": r[0],
                "thu_tu_doan": r[1],
                "text": r[2],
                "ten_tai_lieu": r[3],
                "page_start": r[4],
                "page_end": r[5],
                "section_heading": r[6],
            }
            for r in rows
        ]
    finally:
        db.close()


def current_chunks(
    chunks: List[Dict],
    access_tier: Optional[str] = None,
    allowed_tiers: Optional[List[str]] = None,
) -> List[Dict]:
    """Recheck exact immutable index-row IDs & tier permissions against shared PostgreSQL, regardless of worker cache."""
    ids = [chunk.get("id") for chunk in chunks if isinstance(chunk.get("id"), int)]
    if not ids:
        return []
    tier_filter = access_tier is not None or allowed_tiers is not None
    tiers = allowed_tiers_for(access_tier, allowed_tiers) if tier_filter else None

    sql = f"""SELECT d.id, d.ma_tai_lieu, d.rag_version, t.rag_checksum,
                     COALESCE(t.muc_truy_cap, 'free') AS muc_truy_cap,
                     d.page_start, d.page_end, d.section_heading
              FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
              WHERE {_APPROVED} AND d.id = ANY(:ids)"""
    params: Dict[str, object] = {"ids": ids}
    if tiers is not None:
        sql += " AND COALESCE(t.muc_truy_cap, 'free') = ANY(:tiers)"
        params["tiers"] = tiers

    with SessionLocal() as db:
        rows = db.execute(text(sql), params).fetchall()
    active = {r[0]: r for r in rows}
    return [
        {
            **c,
            "rag_version": active[c["id"]][2],
            "checksum": active[c["id"]][3],
            "muc_truy_cap": active[c["id"]][4],
            "page_start": c.get("page_start") if c.get("page_start") is not None else active[c["id"]][5],
            "page_end": c.get("page_end") if c.get("page_end") is not None else active[c["id"]][6],
            "section_heading": c.get("section_heading") or active[c["id"]][7],
        }
        for c in chunks
        if c.get("id") in active and c.get("ma_tai_lieu") == active[c["id"]][1]
    ]
