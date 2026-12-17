"""Truy xuất đoạn tài liệu từ bảng Scholyx. Chỉ dùng tài liệu ĐÃ DUYỆT (FR-CMS-17)."""
import json, time
from typing import Dict, List, Optional
import numpy as np
from sqlalchemy import text
from ..core.db import SessionLocal
from ..core.embedding import MODEL_NAME

_APPROVED = "t.da_duyet = true AND t.trang_thai = 'approved' AND d.rag_version = t.rag_version"
_cache = {"sig": None, "ts": 0.0, "meta": [], "mat": None}


def _signature(db):
    r = db.execute(text(f"""
        SELECT count(*), coalesce(max(d.id),0), coalesce(max(t.updated_at)::text,'')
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
               d.thu_tu_doan, d.noi_dung_doan, d.embedding
        FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
        WHERE {_APPROVED} AND d.embedding IS NOT NULL AND d.embedding_model = :m
    """), {"m": MODEL_NAME}).fetchall()
    meta, vecs = [], []
    for r in rows:
        v = r[8] if isinstance(r[8], list) else json.loads(r[8])
        meta.append({"id": r[0], "ma_tai_lieu": r[1], "ten_tai_lieu": r[2], "ma_mon": r[3],
                     "ma_chu_de": r[4], "khoi_lop": r[5], "thu_tu_doan": r[6], "text": r[7]})
        vecs.append(v)
    # Publish a complete snapshot, never pair a matrix with another thread's metadata.
    mat = np.asarray(vecs, dtype=np.float32) if vecs else None
    _cache = {"sig": sig, "ts": time.time(), "meta": meta, "mat": mat}
    return mat, meta


def search_similar_chunks(query_embedding, top_k: int = 10, ma_mon: Optional[str] = None,
                          ma_chu_de: Optional[str] = None, khoi_lop: Optional[int] = None) -> List[Dict]:
    db = SessionLocal()
    try:
        mat, meta = _load(db)
    finally:
        db.close()
    if mat is None:
        return []
    scores = mat @ np.asarray(query_embedding, dtype=np.float32)
    out = []
    for i in np.argsort(-scores):
        m = meta[i]
        if ma_mon and m["ma_mon"] and m["ma_mon"] != ma_mon: continue
        if ma_chu_de and m["ma_chu_de"] and m["ma_chu_de"] != ma_chu_de: continue
        if khoi_lop and m["khoi_lop"] and m["khoi_lop"] != khoi_lop: continue
        out.append({**m, "score": float(scores[i])})
        if len(out) >= top_k: break
    return current_chunks(out)


def keyword_search(query: str, top_k: int = 5, ma_mon: Optional[str] = None,
                   ma_chu_de: Optional[str] = None, khoi_lop: Optional[int] = None) -> List[Dict]:
    """Dự phòng khi chưa có embedding: dùng ts_vector."""
    db = SessionLocal()
    try:
        clauses = [_APPROVED, "d.ts_vector @@ plainto_tsquery('simple', :q)"]
        params = {"q": query, "k": top_k}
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
                   ts_rank(d.ts_vector, plainto_tsquery('simple', :q)) AS s
            FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
            WHERE {where_sql}
            ORDER BY s DESC LIMIT :k
        """), params).fetchall()
        if not rows:
            import re as _re
            tokens = [tok for tok in _re.findall(r"[^\W_]{2,}", query.lower())][:8]
            if tokens:
                or_q = " | ".join(tokens)
                or_clauses = [_APPROVED, "d.ts_vector @@ to_tsquery('simple', :q)"]
                or_params = {"q": or_q, "k": top_k}
                if ma_mon:
                    or_clauses.append("(t.ma_mon IS NULL OR t.ma_mon = :ma_mon)")
                    or_params["ma_mon"] = ma_mon
                if ma_chu_de:
                    or_clauses.append("(t.ma_chu_de IS NULL OR t.ma_chu_de = :ma_chu_de)")
                    or_params["ma_chu_de"] = ma_chu_de
                if khoi_lop:
                    or_clauses.append("(t.khoi_lop IS NULL OR t.khoi_lop = :khoi_lop)")
                    or_params["khoi_lop"] = khoi_lop
                rows = db.execute(text(f"""
                    SELECT d.id, d.ma_tai_lieu, t.ten_tai_lieu, t.ma_mon, t.ma_chu_de, t.khoi_lop,
                           d.thu_tu_doan, d.noi_dung_doan,
                           ts_rank(d.ts_vector, to_tsquery('simple', :q)) AS s
                    FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
                    WHERE {" AND ".join(or_clauses)}
                    ORDER BY s DESC LIMIT :k
                """), or_params).fetchall()
        return [{"id": r[0], "ma_tai_lieu": r[1], "ten_tai_lieu": r[2], "ma_mon": r[3],
                 "ma_chu_de": r[4], "khoi_lop": r[5], "thu_tu_doan": r[6],
                 "text": r[7], "score": float(r[8])} for r in rows]
    finally:
        db.close()


def get_document_chunks(ma_tai_lieu: str, limit: int = 60) -> List[Dict]:
    db = SessionLocal()
    try:
        rows = db.execute(text(f"""
            SELECT d.id, d.thu_tu_doan, d.noi_dung_doan, t.ten_tai_lieu
            FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
            WHERE d.ma_tai_lieu = :m AND {_APPROVED} ORDER BY d.thu_tu_doan LIMIT :k
        """), {"m": ma_tai_lieu, "k": limit}).fetchall()
        return [{"id": r[0], "thu_tu_doan": r[1], "text": r[2], "ten_tai_lieu": r[3]} for r in rows]
    finally:
        db.close()


def current_chunks(chunks: List[Dict]) -> List[Dict]:
    """Recheck exact immutable index-row IDs against shared PostgreSQL, regardless of worker cache."""
    ids = [chunk.get('id') for chunk in chunks if isinstance(chunk.get('id'), int)]
    if not ids:
        return []
    with SessionLocal() as db:
        rows = db.execute(text(f"""SELECT d.id, d.ma_tai_lieu, d.rag_version, t.rag_checksum
           FROM tai_lieu_tri_thuc_doan d JOIN tai_lieu_tri_thuc t USING (ma_tai_lieu)
           WHERE {_APPROVED} AND d.id = ANY(:ids)"""), {'ids': ids}).fetchall()
    active = {r[0]: r for r in rows}
    return [{**c, 'rag_version': active[c['id']][2], 'checksum': active[c['id']][3]}
            for c in chunks if c.get('id') in active and c.get('ma_tai_lieu') == active[c['id']][1]]
