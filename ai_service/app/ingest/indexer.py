"""Lập chỉ mục tài liệu tri thức: trích xuất → làm sạch → tách đoạn → embedding → ghi tai_lieu_tri_thuc_doan.
Python là CHỦ SỞ HỮU DUY NHẤT của bảng *_doan. PHP vẫn quản lý tai_lieu_tri_thuc (duyệt/thu hồi/so_doan)."""
import os, re
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from ..core.db import SessionLocal
from ..core.embedding import embed_texts, MODEL_NAME
from ..core.text_cleaner import clean_text
from .chunker import chunk_text
from .router import route_file

router = APIRouter()
STORAGE_ROOT = Path(os.getenv("STORAGE_ROOT", "")).resolve() if os.getenv("STORAGE_ROOT") else None


class IndexRequest(BaseModel):
    ma_tai_lieu: str = Field(min_length=1, max_length=200)
    file_path: Optional[str] = None   # đường dẫn tương đối trong STORAGE_ROOT; bỏ trống = dùng cột noi_dung
    raw_text: Optional[str] = None    # tùy chọn: PHP truyền trực tiếp nội dung đã đọc


class ExtractRequest(BaseModel):
    text: str = Field(min_length=1)
    source_type: str = "txt"


def _read_file(rel: str, loai: str) -> str:
    if not STORAGE_ROOT:
        raise HTTPException(500, "STORAGE_ROOT chưa cấu hình")
    p = (STORAGE_ROOT / rel).resolve()
    if STORAGE_ROOT not in p.parents or not p.is_file():       # chặn path traversal
        raise HTTPException(400, "file_path không hợp lệ")
    if loai in ("txt", "md"):
        return p.read_text(encoding="utf-8", errors="replace")
    if loai == "html":
        return re.sub(r"<[^>]+>", " ", p.read_text(encoding="utf-8", errors="replace"))
    return route_file(str(p), loai)


@router.post("/extract")
def extract_and_embed(req: ExtractRequest):
    """Endpoint không ghi DB: tách đoạn + tạo embedding trả về cho PHP."""
    cleaned = clean_text(req.text)
    chunks = [c for c in chunk_text(text=cleaned, source_type=req.source_type or "txt") if c.get("text", "").strip()]
    if not chunks:
        raise HTTPException(400, "Không tách được đoạn nào")
    vecs = embed_texts([c["text"] for c in chunks], is_query=False)
    return {
        "embedding_model": MODEL_NAME,
        "chunks": [
            {"thu_tu_doan": i, "noi_dung_doan": c["text"], "so_ky_tu": len(c["text"]), "embedding": v}
            for i, (c, v) in enumerate(zip(chunks, vecs))
        ],
    }


@router.post("/document")
def index_document(req: IndexRequest):
    db = SessionLocal()
    try:
        row = db.execute(text("SELECT noi_dung, loai_tep FROM tai_lieu_tri_thuc WHERE ma_tai_lieu=:m"),
                         {"m": req.ma_tai_lieu}).fetchone()
        if not row:
            raise HTTPException(404, "Không tìm thấy tài liệu")
        if req.raw_text and req.raw_text.strip():
            raw = req.raw_text
        elif req.file_path:
            raw = _read_file(req.file_path, row[1])
        else:
            raw = row[0] or ""
        if not raw.strip():
            raise HTTPException(400, "Tài liệu không có nội dung")
        chunks = chunk_text(text=clean_text(raw), source_type=row[1] or "txt")
        chunks = [c for c in chunks if c.get("text", "").strip()]
        if not chunks:
            raise HTTPException(400, "Không tách được đoạn nào")
        vecs = embed_texts([c["text"] for c in chunks], is_query=False)
        db.execute(text("DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu=:m"), {"m": req.ma_tai_lieu})
        import json
        for i, (c, v) in enumerate(zip(chunks, vecs)):
            db.execute(text("""
                INSERT INTO tai_lieu_tri_thuc_doan
                  (ma_tai_lieu, thu_tu_doan, noi_dung_doan, so_ky_tu, embedding, embedding_model, ts_vector)
                VALUES (:m, :i, :t, :n, CAST(:e AS jsonb), :mod, to_tsvector('simple', :t))
            """), {"m": req.ma_tai_lieu, "i": i, "t": c["text"], "n": len(c["text"]),
                   "e": json.dumps(v), "mod": MODEL_NAME})
        db.commit()
        return {"ma_tai_lieu": req.ma_tai_lieu, "so_doan": len(chunks), "embedding_model": MODEL_NAME}
    except HTTPException:
        db.rollback(); raise
    except Exception as e:
        db.rollback(); raise HTTPException(500, f"Index error: {e}")
    finally:
        db.close()


@router.post("/reindex-all")
def reindex_all_approved():
    """Lập chỉ mục lại toàn bộ tài liệu đã duyệt theo MODEL_NAME hiện hành."""
    db = SessionLocal()
    try:
        rows = db.execute(
            text("SELECT ma_tai_lieu FROM tai_lieu_tri_thuc WHERE da_duyet = true AND trang_thai = 'approved'")
        ).fetchall()
    finally:
        db.close()
    indexed = []
    errors = []
    for r in rows:
        doc_id = r[0]
        try:
            res = index_document(IndexRequest(ma_tai_lieu=doc_id))
            indexed.append(res)
        except Exception as exc:
            errors.append({"ma_tai_lieu": doc_id, "error": str(exc)})
    return {"embedding_model": MODEL_NAME, "indexed_count": len(indexed), "indexed": indexed, "errors": errors}
