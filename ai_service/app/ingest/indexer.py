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
    """Claim one generation; validate again under the row lock before replacing chunks."""
    import hashlib
    import json
    import uuid

    m = req.ma_tai_lieu
    job = str(uuid.uuid4())
    db = SessionLocal()
    claimed = False
    try:
        row = db.execute(text("""SELECT noi_dung, loai_tep, duong_dan_tep, trang_thai, rag_version,
          rag_job_state, rag_checksum, so_doan
          FROM tai_lieu_tri_thuc WHERE ma_tai_lieu=:m FOR UPDATE"""), {"m": m}).mappings().first()
        if not row:
            raise HTTPException(404, "Không tìm thấy tài liệu")
        if row['trang_thai'] in ('revoked', 'archived'):
            raise HTTPException(409, "Tài liệu không cho phép lập chỉ mục")
        # Index canonical DB content only. Old callers may pass the same snapshot fields.
        if ((req.raw_text is not None and req.raw_text != row['noi_dung'])
                or (req.file_path is not None and req.file_path != row['duong_dan_tep'])):
            raise HTTPException(409, "Nội dung gửi không khớp tài liệu")
        version = row['rag_version']
        db.execute(text("""UPDATE tai_lieu_tri_thuc SET rag_job_id=:j, rag_job_state='running', rag_job_at=now()
            WHERE ma_tai_lieu=:m"""), {"m": m, "j": job})
        db.commit()
        claimed = True
        raw = row['noi_dung'] or ''
        if not raw.strip() and row['duong_dan_tep']:
            raw = _read_file(row['duong_dan_tep'], row['loai_tep'])
        if not raw.strip() or len(raw.encode()) > 2_000_000:
            raise HTTPException(400, "Nội dung rỗng hoặc vượt kích thước lập chỉ mục")
        checksum = hashlib.sha256(raw.encode()).hexdigest()
        chunks = [c for c in chunk_text(text=clean_text(raw), source_type=row['loai_tep'] or 'txt') if c.get('text', '').strip()]
        if not chunks or len(chunks) > 3000:
            raise HTTPException(400, "Số đoạn không hợp lệ")
        vecs = embed_texts([c['text'] for c in chunks], is_query=False)
        if len(vecs) != len(chunks) or not vecs or not vecs[0] or any(len(v) != len(vecs[0]) for v in vecs):
            raise RuntimeError('Invalid embedding batch')
        latest = db.execute(text("""SELECT rag_version, rag_job_id::text AS job, trang_thai FROM tai_lieu_tri_thuc
            WHERE ma_tai_lieu=:m FOR UPDATE"""), {"m": m}).mappings().first()
        if not latest or latest['rag_version'] != version or latest['job'] != job or latest['trang_thai'] in ('revoked','archived'):
            raise HTTPException(409, "Job đã được thay thế hoặc tài liệu đã thay đổi")
        db.execute(text("DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu=:m"), {"m": m})
        db.execute(text("""INSERT INTO tai_lieu_tri_thuc_doan
                (ma_tai_lieu, thu_tu_doan, noi_dung_doan, so_ky_tu, embedding, embedding_model, ts_vector, rag_version)
                VALUES (:m, :i, :t, :n, CAST(:e AS jsonb), :mod, to_tsvector('simple', :t), :v)"""),
                [{"m": m, "i": i, "t": c['text'], "n": len(c['text']), "e": json.dumps(v, allow_nan=False), "mod": MODEL_NAME, "v": version}
                 for i, (c, v) in enumerate(zip(chunks, vecs))])
        db.execute(text("""UPDATE tai_lieu_tri_thuc SET rag_job_state='ready', rag_checksum=:c, rag_job_at=now(),
            so_doan=:n, lan_lap_chi_muc_cuoi=now() WHERE ma_tai_lieu=:m"""), {"m": m, "c": checksum, "n": len(chunks)})
        db.commit()
        return {"ma_tai_lieu": m, "so_doan": len(chunks), "embedding_model": MODEL_NAME, "version": version, "checksum": checksum}
    except Exception as error:
        db.rollback()
        if claimed:
            db.execute(text("""UPDATE tai_lieu_tri_thuc SET rag_job_state='failed', rag_job_at=now()
               WHERE ma_tai_lieu=:m AND rag_job_id=:j AND rag_job_state='running'"""), {"m": m, "j": job})
            db.commit()
        if isinstance(error, HTTPException):
            raise
        raise HTTPException(503, 'Lập chỉ mục thất bại; có thể thử lại') from error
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
