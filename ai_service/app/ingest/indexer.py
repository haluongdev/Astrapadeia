"""Lập chỉ mục tài liệu tri thức: trích xuất → làm sạch → tách đoạn → embedding → ghi tai_lieu_tri_thuc_doan.
Python là CHỦ SỞ HỮU DUY NHẤT của bảng *_doan. PHP vẫn quản lý tai_lieu_tri_thuc (duyệt/thu hồi/so_doan)."""
import os
import re
import time
from pathlib import Path
from typing import List, Literal, Optional, Tuple
from fastapi import APIRouter, Body, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from ..core.db import SessionLocal
from ..core.embedding import embed_texts, get_embedding_runtime_info, MODEL_NAME
from ..core.text_cleaner import clean_text
from ..rag import semantic_cache, vector_store
from .chunker import chunk_text

router = APIRouter()
STORAGE_ROOT = Path(os.getenv("STORAGE_ROOT", "")).resolve() if os.getenv("STORAGE_ROOT") else None
CMS_UPLOAD_ROOT = (
    Path(os.getenv("CMS_UPLOAD_ROOT", "")).resolve()
    if os.getenv("CMS_UPLOAD_ROOT")
    else ((STORAGE_ROOT / "private" / "uploads").resolve() if STORAGE_ROOT else None)
)

_pgvec_probe = {"checked_at": 0.0, "type": None, "dim": None}


def _normalize_heading(raw: Optional[str]) -> Optional[str]:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = re.sub(r"\s+", " ", raw).strip()
    if not cleaned or cleaned.lower() == "general content":
        return None
    return cleaned[:200]


def _normalize_page(val) -> Optional[int]:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = int(val)
        return num if num >= 1 else None
    except (TypeError, ValueError):
        return None


def _detect_pgvector_column(db) -> Tuple[Optional[str], Optional[int]]:
    """Tự động phát hiện cột embedding_vec (vector/halfvec) và số chiều (Dual-Mode)."""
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


def _format_pgvector_literal(vec) -> str:
    return "[" + ",".join(f"{float(x):.8g}" for x in vec) + "]"


class IndexRequest(BaseModel):
    ma_tai_lieu: str = Field(min_length=1, max_length=200)
    file_path: Optional[str] = None   # đường dẫn tương đối trong STORAGE_ROOT; bỏ trống = dùng cột noi_dung
    raw_text: Optional[str] = None    # tùy chọn: PHP truyền trực tiếp nội dung đã đọc


class ExtractRequest(BaseModel):
    text: str = Field(min_length=1)
    source_type: str = "txt"


class ReindexAllRequest(BaseModel):
    mode: Literal["mismatched_only", "all"] = "mismatched_only"
    doc_ids: Optional[List[str]] = None
    clear_cache: bool = True


class ClearCacheRequest(BaseModel):
    scope: Literal["all", "expired", "mismatched_model", "doc_ids"] = "all"
    doc_ids: Optional[List[str]] = None


def _allowed_file_roots():
    """Trả về danh sách gốc lưu trữ hợp lệ (ưu tiên CMS_UPLOAD_ROOT đồng bộ với CmsStorage `cms_private`)."""
    roots = []
    env_cms = os.getenv("CMS_UPLOAD_ROOT", "").strip()
    env_storage = os.getenv("STORAGE_ROOT", "").strip()
    cms_root = Path(env_cms).resolve() if env_cms else CMS_UPLOAD_ROOT
    storage_root = Path(env_storage).resolve() if env_storage else STORAGE_ROOT
    if cms_root is None and storage_root is not None:
        cms_root = (storage_root / "private" / "uploads").resolve()
    for r in (cms_root, storage_root):
        if r is not None and r not in roots:
            roots.append(r)
    return roots


def _resolve_safe_file_path(rel: str) -> Path:
    """Chặn triệt để path traversal (`../`, ổ đĩa, đường dẫn tuyệt đối) và symlink escape bằng `.resolve().is_relative_to(...)`."""
    if not rel or not isinstance(rel, str):
        raise HTTPException(400, "file_path không hợp lệ")
    cleaned = rel.strip()
    if (
        not cleaned
        or "\x00" in cleaned
        or "\\" in cleaned
        or cleaned.startswith("/")
        or ":" in cleaned
        or ".." in Path(cleaned).parts
    ):
        raise HTTPException(400, "file_path chứa ký tự không hợp lệ")

    roots = _allowed_file_roots()
    if not roots:
        raise HTTPException(500, "CMS_UPLOAD_ROOT / STORAGE_ROOT chưa cấu hình")

    for root in roots:
        root_resolved = root.resolve()
        candidate = (root_resolved / cleaned).resolve()
        if not candidate.is_relative_to(root_resolved):
            raise HTTPException(400, "file_path vượt khỏi thư mục lưu trữ cho phép")
        if candidate.is_file():
            return candidate

    raise HTTPException(400, "Không tìm thấy tệp tài liệu trong kho lưu trữ")


def _read_file(rel: str, loai: str) -> str:
    p = _resolve_safe_file_path(rel)
    ext = (loai or p.suffix.lstrip(".")).strip().lower()
    if ext in ("txt", "md"):
        return p.read_text(encoding="utf-8", errors="replace")
    if ext == "csv":
        import csv as _csv
        rows = []
        with p.open("r", encoding="utf-8", errors="replace", newline="") as f:
            for row in _csv.reader(f):
                line = " | ".join(cell.strip() for cell in row if cell and cell.strip())
                if line:
                    rows.append(line)
        return "\n".join(rows)
    if ext == "html":
        return re.sub(r"<[^>]+>", " ", p.read_text(encoding="utf-8", errors="replace"))
    from .router import route_file
    return route_file(str(p), ext)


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
            {
                "thu_tu_doan": i,
                "noi_dung_doan": c["text"],
                "so_ky_tu": len(c["text"]),
                "page_start": _normalize_page(c.get("page_start")),
                "page_end": _normalize_page(c.get("page_end")),
                "section_heading": _normalize_heading(c.get("heading")),
                "embedding": v,
            }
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
        raw_parts = []
        if (row['noi_dung'] or '').strip():
            raw_parts.append(str(row['noi_dung']).strip())
        if row['duong_dan_tep']:
            file_text = _read_file(row['duong_dan_tep'], row['loai_tep'])
            if file_text and file_text.strip():
                raw_parts.append(file_text.strip())
        raw = "\n\n".join(raw_parts)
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
        if not latest or latest['rag_version'] != version or latest['job'] != job or latest['trang_thai'] in ('revoked', 'archived'):
            raise HTTPException(409, "Job đã được thay thế hoặc tài liệu đã thay đổi")

        pgvec_type, pgvec_dim = _detect_pgvector_column(db)
        write_pgvec = bool(pgvec_type and (pgvec_dim is None or len(vecs[0]) == pgvec_dim))

        db.execute(text("DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu=:m"), {"m": m})

        rows_payload = []
        for i, (c, v) in enumerate(zip(chunks, vecs)):
            heading = _normalize_heading(c.get("heading"))
            ps = _normalize_page(c.get("page_start"))
            pe = _normalize_page(c.get("page_end"))
            fts_source = f"{heading} {c['text']}" if heading else c["text"]
            item = {
                "m": m,
                "i": i,
                "t": c["text"],
                "n": len(c["text"]),
                "e": json.dumps(v, allow_nan=False),
                "mod": MODEL_NAME,
                "v": version,
                "ps": ps,
                "pe": pe,
                "sh": heading,
                "fts": fts_source,
            }
            if write_pgvec:
                item["ev"] = _format_pgvector_literal(v)
            rows_payload.append(item)

        if write_pgvec:
            cast_type = "halfvec" if pgvec_type == "halfvec" else "vector"
            db.execute(text(f"""INSERT INTO tai_lieu_tri_thuc_doan
                    (ma_tai_lieu, thu_tu_doan, noi_dung_doan, so_ky_tu, embedding, embedding_vec,
                     embedding_model, ts_vector, rag_version, page_start, page_end, section_heading)
                    VALUES (:m, :i, :t, :n, CAST(:e AS jsonb), CAST(:ev AS {cast_type}),
                            :mod, to_tsvector('simple', public.scholyx_unaccent(:fts)), :v, :ps, :pe, :sh)"""),
                    rows_payload)
        else:
            db.execute(text("""INSERT INTO tai_lieu_tri_thuc_doan
                    (ma_tai_lieu, thu_tu_doan, noi_dung_doan, so_ky_tu, embedding,
                     embedding_model, ts_vector, rag_version, page_start, page_end, section_heading)
                    VALUES (:m, :i, :t, :n, CAST(:e AS jsonb),
                            :mod, to_tsvector('simple', public.scholyx_unaccent(:fts)), :v, :ps, :pe, :sh)"""),
                    rows_payload)

        db.execute(text("""UPDATE tai_lieu_tri_thuc SET rag_job_state='ready', rag_checksum=:c, rag_job_at=now(),
            so_doan=:n, lan_lap_chi_muc_cuoi=now() WHERE ma_tai_lieu=:m"""), {"m": m, "c": checksum, "n": len(chunks)})
        db.commit()
        try:
            vector_store.reset_caches()
        except Exception:
            pass
        try:
            semantic_cache.invalidate_for_document(m)
        except Exception:
            pass
        return {
            "ma_tai_lieu": m,
            "so_doan": len(chunks),
            "embedding_model": MODEL_NAME,
            "embedding_dim": len(vecs[0]),
            "pgvector_active": write_pgvec,
            "version": version,
            "checksum": checksum,
        }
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


@router.get("/embedding-status")
def embedding_status():
    """Trả về trạng thái Embedding Model đang chạy, khả năng tương thích pgvector và cấu hình Semantic Cache."""
    info = get_embedding_runtime_info()
    pgvec_type: Optional[str] = None
    pgvec_dim: Optional[int] = None
    cache_cfg: dict = semantic_cache.get_cache_config_summary(None)
    db = SessionLocal()
    try:
        pgvec_type, pgvec_dim = _detect_pgvector_column(db)
        cache_cfg = semantic_cache.get_cache_config_summary(db)
    except Exception:
        pass
    finally:
        db.close()

    active_dim = int(info["embedding_dim"])
    pgvec_installed = pgvec_type is not None
    pgvec_compatible = bool(pgvec_installed and (pgvec_dim is None or pgvec_dim == active_dim))
    dim_warning = None
    if pgvec_installed and pgvec_dim is not None and pgvec_dim != active_dim:
        dim_warning = (
            f"Mô hình embedding hiện hành có {active_dim} chiều nhưng cột pgvector `embedding_vec` đang là "
            f"{pgvec_type}({pgvec_dim}). Hệ thống đang tự động chạy an toàn ở chế độ JSONB + NumPy fallback "
            f"(để kích hoạt lại HNSW, đặt GEMINI_EMBED_DIM={pgvec_dim} hoặc migrate cột sang halfvec({active_dim}))."
        )

    return {
        **info,
        "pgvector_installed": pgvec_installed,
        "pgvector_column_type": pgvec_type,
        "pgvector_column_dim": pgvec_dim,
        "pgvector_dim_compatible": pgvec_compatible,
        "dim_mismatch_warning": dim_warning,
        "semantic_cache": cache_cfg,
    }


@router.post("/cache/clear")
def clear_rag_caches(req: Optional[ClearCacheRequest] = Body(default=None)):
    """Xóa bộ đệm RAM cục bộ (`vector_store`) và Semantic Cache theo phạm vi."""
    body = req or ClearCacheRequest()
    try:
        vector_store.reset_caches()
    except Exception:
        pass
    try:
        semantic_cache.reset_pgvec_probe()
    except Exception:
        pass
    deleted = semantic_cache.clear_cache(
        scope=body.scope,
        current_model=MODEL_NAME,
        doc_ids=body.doc_ids,
    )
    return {
        "ok": True,
        "scope": body.scope,
        "embedding_model": MODEL_NAME,
        "deleted_entries": deleted,
    }


@router.post("/reindex-all")
def reindex_all_approved(req: Optional[ReindexAllRequest] = Body(default=None)):
    """Lập chỉ mục lại cuốn chiếu từng tài liệu đã duyệt theo MODEL_NAME hiện hành (không xóa sạch kho trước)."""
    body = req or ReindexAllRequest(mode="all")
    db = SessionLocal()
    try:
        pgvec_type, pgvec_dim = _detect_pgvector_column(db)
        info = get_embedding_runtime_info()
        target_model = MODEL_NAME or info["embedding_model"]
        require_pgvec = bool(pgvec_type and (pgvec_dim is None or pgvec_dim == int(info["embedding_dim"])))

        if body.doc_ids:
            clean_ids = [str(d).strip() for d in body.doc_ids if str(d).strip()]
            rows = db.execute(
                text(
                    """
                    SELECT ma_tai_lieu FROM tai_lieu_tri_thuc
                    WHERE da_duyet = true AND trang_thai = 'approved'
                      AND ma_tai_lieu = ANY(:ids)
                    ORDER BY ma_tai_lieu ASC
                    """
                ),
                {"ids": clean_ids},
            ).fetchall()
        elif body.mode == "mismatched_only":
            pgvec_clause = "OR d.embedding_vec IS NULL" if require_pgvec else ""
            rows = db.execute(
                text(
                    f"""
                    SELECT t.ma_tai_lieu
                    FROM tai_lieu_tri_thuc t
                    WHERE t.da_duyet = true
                      AND t.trang_thai = 'approved'
                      AND (
                        t.so_doan = 0
                        OR t.rag_job_state IN ('stale', 'failed')
                        OR NOT EXISTS (
                            SELECT 1 FROM tai_lieu_tri_thuc_doan d
                            WHERE d.ma_tai_lieu = t.ma_tai_lieu AND d.rag_version = t.rag_version
                        )
                        OR EXISTS (
                            SELECT 1 FROM tai_lieu_tri_thuc_doan d
                            WHERE d.ma_tai_lieu = t.ma_tai_lieu
                              AND d.rag_version = t.rag_version
                              AND (d.embedding_model IS DISTINCT FROM :mod {pgvec_clause})
                        )
                      )
                    ORDER BY t.ma_tai_lieu ASC
                    """
                ),
                {"mod": target_model},
            ).fetchall()
        else:
            rows = db.execute(
                text(
                    """
                    SELECT ma_tai_lieu FROM tai_lieu_tri_thuc
                    WHERE da_duyet = true AND trang_thai = 'approved'
                    ORDER BY ma_tai_lieu ASC
                    """
                )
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

    cache_deleted = 0
    if body.clear_cache:
        try:
            vector_store.reset_caches()
        except Exception:
            pass
        cache_scope = "all" if body.mode == "all" else "mismatched_model"
        cache_deleted = semantic_cache.clear_cache(
            scope=cache_scope,
            current_model=MODEL_NAME,
            doc_ids=[item["ma_tai_lieu"] for item in indexed] if cache_scope != "all" else None,
        )

    return {
        "mode": body.mode,
        "embedding_model": MODEL_NAME,
        "total_candidates": len(rows),
        "indexed_count": len(indexed),
        "failed_count": len(errors),
        "cache_cleared_entries": cache_deleted,
        "indexed": indexed,
        "errors": errors,
    }
