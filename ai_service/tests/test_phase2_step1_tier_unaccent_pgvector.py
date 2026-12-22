"""Tests cho Giai đoạn 2 — Bước 1:
- Gemini outputDimensionality=768 (cả :batchEmbedContents & :embedContent lẻ) + L2-norm + model tag có chiều
- Phân quyền muc_truy_cap (Free vs VIP), cache isolation & live re-verification
- Dual-mode pgvector dispatch vs NumPy fallback
- Metadata phân cấp (page_start, page_end, section_heading) trong indexer -> DB -> citations
- unaccent FTS tiếng Việt không dấu khớp nội dung có dấu
"""
import math
import os
import uuid
import numpy as np
import pytest
from sqlalchemy import text

from app.core import embedding
from app.core.db import SessionLocal
from app.ingest import indexer
from app.rag import rag_service, vector_store
from app.chat import chat_service


class _FakeResp:
    def __init__(self, status_code: int, body: dict):
        self.status_code = status_code
        self._body = body
        self.text = str(body)

    def json(self):
        return self._body


def test_gemini_embedding_sends_output_dimensionality_in_batch_and_single(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-1234567890")
    monkeypatch.setattr(embedding, "_GEMINI_EMBED_MODEL", "gemini-embedding-001")
    monkeypatch.setattr(embedding, "_GEMINI_EMBED_DIM", 768)
    monkeypatch.setattr(embedding, "_PROVIDER", "gemini")

    assert embedding._resolve_model_name() == "gemini-embedding-001:768"

    # 1. Batch path
    batch_payloads = []

    def fake_batch(url, json=None, timeout=None, **kwargs):
        batch_payloads.append((url, json))
        return _FakeResp(200, {"embeddings": [{"values": [3.0, 4.0]} for _ in json["requests"]]})

    monkeypatch.setattr(embedding._HTTP_SESSION, "post", fake_batch)
    vecs = embedding._embed_via_gemini(["a", "b"], is_query=False)
    assert len(vecs) == 2
    assert ":batchEmbedContents" in batch_payloads[0][0]
    for req in batch_payloads[0][1]["requests"]:
        assert req["outputDimensionality"] == 768
        assert req["taskType"] == "RETRIEVAL_DOCUMENT"
    assert math.isclose(math.sqrt(sum(x * x for x in vecs[0])), 1.0, rel_tol=1e-6)

    # 2. Single fallback path
    single_payloads = []

    def fake_single(url, json=None, timeout=None, **kwargs):
        single_payloads.append((url, json))
        if ":batchEmbedContents" in url:
            return _FakeResp(404, {"error": {"message": "not supported"}})
        return _FakeResp(200, {"embedding": {"values": [6.0, 8.0]}})

    monkeypatch.setattr(embedding._HTTP_SESSION, "post", fake_single)
    vecs2 = embedding._embed_via_gemini(["câu hỏi"], is_query=True)
    assert len(vecs2) == 1
    single_reqs = [p for u, p in single_payloads if ":embedContent" in u]
    assert len(single_reqs) == 1
    assert single_reqs[0]["outputDimensionality"] == 768
    assert single_reqs[0]["taskType"] == "RETRIEVAL_QUERY"
    assert math.isclose(vecs2[0][0], 0.6, rel_tol=1e-6)
    assert math.isclose(vecs2[0][1], 0.8, rel_tol=1e-6)


def test_vector_store_tier_filtering_and_dual_mode_dispatch(monkeypatch):
    mat = np.asarray([[1.0, 0.0], [0.99, 0.141]], dtype=np.float32)
    mat = mat / np.linalg.norm(mat, axis=1, keepdims=True)
    meta = [
        {
            "id": 10,
            "ma_tai_lieu": "DOC_VIP",
            "ten_tai_lieu": "Tài liệu VIP",
            "ma_mon": "TOAN",
            "ma_chu_de": None,
            "khoi_lop": 12,
            "thu_tu_doan": 0,
            "text": "Bí kíp VIP hàm số",
            "page_start": 4,
            "page_end": 5,
            "section_heading": "Chương 1: Cực trị nâng cao",
            "muc_truy_cap": "vip",
        },
        {
            "id": 11,
            "ma_tai_lieu": "DOC_FREE",
            "ten_tai_lieu": "Tài liệu Free",
            "ma_mon": "TOAN",
            "ma_chu_de": None,
            "khoi_lop": 12,
            "thu_tu_doan": 0,
            "text": "Kiến thức cơ bản hàm số",
            "page_start": 1,
            "page_end": 1,
            "section_heading": "Bài 1: Khái niệm",
            "muc_truy_cap": "free",
        },
    ]

    class _DummyDB:
        def close(self):
            pass

    monkeypatch.setattr(vector_store, "SessionLocal", lambda: _DummyDB())
    monkeypatch.setattr(vector_store, "_detect_pgvector_column", lambda db: (None, None))
    monkeypatch.setattr(vector_store, "_load", lambda db: (mat, meta))
    monkeypatch.setattr(
        vector_store,
        "current_chunks",
        lambda chunks, allowed_tiers=None, access_tier=None: [
            c for c in chunks if not allowed_tiers or c.get("muc_truy_cap", "free") in allowed_tiers
        ],
    )

    # Free user MUST NOT see DOC_VIP
    free_hits = vector_store.search_similar_chunks([1.0, 0.0], top_k=5, access_tier="free")
    assert [h["ma_tai_lieu"] for h in free_hits] == ["DOC_FREE"]

    # VIP user sees both DOC_VIP and DOC_FREE
    vip_hits = vector_store.search_similar_chunks([1.0, 0.0], top_k=5, access_tier="vip")
    assert [h["ma_tai_lieu"] for h in vip_hits] == ["DOC_VIP", "DOC_FREE"]

    # Dual-Mode pgvector dispatch when embedding_vec column is detected
    pgvec_called = {"called": False, "tiers": None}

    def fake_pgvec(db, q_vec, pgvec_type, top_k, tiers, ma_mon=None, ma_chu_de=None, khoi_lop=None):
        pgvec_called["called"] = True
        pgvec_called["tiers"] = tiers
        return [{**meta[1], "score": 0.95}]

    monkeypatch.setattr(vector_store, "_detect_pgvector_column", lambda db: ("vector", 2))
    monkeypatch.setattr(vector_store, "_search_pgvector", fake_pgvec)

    pg_hits = vector_store.search_similar_chunks([1.0, 0.0], top_k=5, access_tier="free")
    assert pgvec_called["called"] is True
    assert pgvec_called["tiers"] == ["public", "free"]
    assert pg_hits[0]["ma_tai_lieu"] == "DOC_FREE"


def test_rag_cache_isolates_tiers_and_propagates_citation_metadata(monkeypatch):
    rag_service._RAG_CACHE.clear()
    vip_chunk = {
        "id": 501,
        "ma_tai_lieu": "DOC_VIP_CACHE",
        "ten_tai_lieu": "Chuyên đề VIP Vật Lí",
        "thu_tu_doan": 2,
        "page_start": 12,
        "page_end": 13,
        "section_heading": "Chương 2: Sóng cơ học",
        "muc_truy_cap": "vip",
        "text": "Phương trình sóng cơ truyền theo trục Ox với vận tốc v và bước sóng lambda.",
        "score": 0.91,
    }

    def fake_retrieve(q, top_k=3, **filters):
        tier = filters.get("access_tier", "free")
        return [vip_chunk] if tier == "vip" else []

    monkeypatch.setattr(rag_service, "retrieve", fake_retrieve)
    monkeypatch.setattr(
        rag_service,
        "current_chunks",
        lambda chunks, allowed_tiers=None, access_tier=None: [
            c for c in chunks if not allowed_tiers or c.get("muc_truy_cap", "free") in allowed_tiers
        ],
    )
    monkeypatch.setattr(rag_service, "generate_answer", lambda *a, **kw: "Lời giải từ tài liệu VIP [1]")

    # VIP warms cache
    vip_res = chat_service.handle_chat(
        "Phương trình sóng cơ là gì?",
        history=[],
        top_k=3,
        filters={"access_tier": "vip"},
        allow_external=False,
    )
    assert vip_res["grounded"] is True
    assert vip_res["citations"][0]["page_start"] == 12
    assert vip_res["citations"][0]["page_end"] == 13
    assert vip_res["citations"][0]["section_heading"] == "Chương 2: Sóng cơ học"

    # Free user asking the EXACT same question MUST NOT hit VIP cache
    free_res = chat_service.handle_chat(
        "Phương trình sóng cơ là gì?",
        history=[],
        top_k=3,
        filters={"access_tier": "free"},
        allow_external=False,
    )
    assert free_res["grounded"] is False
    assert free_res["citations"] == []
    assert free_res["answer"] == rag_service.IDK_MESSAGE


def _make_pg_session_factory():
    """Trả về sessionmaker nối PostgreSQL thật (kể cả khi test trước đó đặt DATABASE_URL=sqlite://)."""
    from pathlib import Path
    from dotenv import dotenv_values
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    env_path = Path(__file__).resolve().parents[1] / ".env"
    cfg = dotenv_values(env_path) if env_path.exists() else {}
    pg_url = (cfg.get("DATABASE_URL") or "").strip()
    if pg_url.startswith("postgres://"):
        pg_url = "postgresql://" + pg_url[len("postgres://"):]
    if not pg_url.startswith("postgresql"):
        return None
    if pg_url.startswith("postgresql://"):
        pg_url = pg_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    try:
        eng = create_engine(pg_url, pool_pre_ping=True)
        factory = sessionmaker(bind=eng, autoflush=False, autocommit=False)
        with factory() as db:
            db.execute(text("SELECT 1"))
        return factory
    except Exception:
        return None


def test_postgres_live_unaccent_metadata_and_tier_cache_invalidation(monkeypatch):
    pg_session = _make_pg_session_factory()
    if pg_session is None:
        pytest.skip("PostgreSQL local không khả dụng trong môi trường test")

    monkeypatch.setattr(indexer, "SessionLocal", pg_session)
    monkeypatch.setattr(vector_store, "SessionLocal", pg_session)

    doc_id = f"TL_P2S1_{uuid.uuid4().hex[:8].upper()}"
    rag_service._RAG_CACHE.clear()
    vector_store.reset_caches()

    # Deterministic 768-dim unit vector for test indexing (no external API call)
    unit_vec = [0.0] * 768
    unit_vec[0] = 1.0
    monkeypatch.setattr(indexer, "embed_texts", lambda texts, is_query=False: [list(unit_vec) for _ in texts])

    sample_text = (
        "__PGNUM_3__\n"
        "Chương 1: Dao động cơ học\n\n"
        "Dao động điều hòa là dao động trong đó li độ của vật là một hàm côsin (hoặc sin) của thời gian: "
        "$x = A\\cos(\\omega t + \\varphi)$ với biên độ $A > 0$ và tần số góc $\\omega > 0$."
    )

    try:
        with pg_session.begin() as db:
            db.execute(
                text("""INSERT INTO tai_lieu_tri_thuc
                        (ma_tai_lieu, ten_tai_lieu, noi_dung, ma_mon, khoi_lop, trang_thai, da_duyet, muc_truy_cap)
                        VALUES (:id, 'SGK Vật lí 12 — Kiểm thử Bước 1', :txt, 'VAT_LI', 12, 'approved', true, 'free')"""),
                {"id": doc_id, "txt": sample_text},
            )

        idx_res = indexer.index_document(indexer.IndexRequest(ma_tai_lieu=doc_id))
        assert idx_res["so_doan"] >= 1
        assert idx_res["embedding_dim"] == 768

        # 1. Verify hierarchical metadata saved in PostgreSQL
        with pg_session() as db:
            row = db.execute(
                text("SELECT page_start, page_end, section_heading FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id ORDER BY thu_tu_doan LIMIT 1"),
                {"id": doc_id},
            ).fetchone()
            assert row is not None
            assert row[0] == 3
            assert row[2] is not None and "Dao động" in row[2]

        # 2. Verify unaccent FTS: unaccented query matches accented Vietnamese content
        fts_hits = vector_store.keyword_search("dao dong dieu hoa", top_k=5, ma_mon="VAT_LI", access_tier="free")
        matched = [h for h in fts_hits if h["ma_tai_lieu"] == doc_id]
        assert len(matched) >= 1
        assert matched[0]["page_start"] == 3
        assert matched[0]["section_heading"] and "Dao động" in matched[0]["section_heading"]

        # 3. Warm vector_store RAM cache as Free user
        dense_free_before = vector_store.search_similar_chunks(unit_vec, top_k=5, ma_mon="VAT_LI", access_tier="free")
        assert any(h["ma_tai_lieu"] == doc_id for h in dense_free_before)

        # 4. Upgrade muc_truy_cap: free -> vip (MUST bump updated_at WITHOUT bumping rag_version or deleting chunks!)
        with pg_session.begin() as db:
            before_meta = db.execute(
                text("SELECT rag_version, updated_at FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id"),
                {"id": doc_id},
            ).fetchone()
            db.execute(
                text("UPDATE tai_lieu_tri_thuc SET muc_truy_cap = 'vip' WHERE ma_tai_lieu = :id"),
                {"id": doc_id},
            )
            after_meta = db.execute(
                text("SELECT rag_version, updated_at FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id"),
                {"id": doc_id},
            ).fetchone()
            assert after_meta[0] == before_meta[0], "Đổi muc_truy_cap không được làm tăng rag_version"
            assert after_meta[1] > before_meta[1], "Đổi muc_truy_cap PHẢI đẩy updated_at lên để làm mới cache ngay"

        # 5. Immediately after flip (no manual cache clear!): Free user MUST NOT see it, VIP user MUST see it
        dense_free_after = vector_store.search_similar_chunks(unit_vec, top_k=5, ma_mon="VAT_LI", access_tier="free")
        assert not any(h["ma_tai_lieu"] == doc_id for h in dense_free_after)

        fts_free_after = vector_store.keyword_search("dao dong dieu hoa", top_k=5, ma_mon="VAT_LI", access_tier="free")
        assert not any(h["ma_tai_lieu"] == doc_id for h in fts_free_after)

        dense_vip_after = vector_store.search_similar_chunks(unit_vec, top_k=5, ma_mon="VAT_LI", access_tier="vip")
        vip_hit = next((h for h in dense_vip_after if h["ma_tai_lieu"] == doc_id), None)
        assert vip_hit is not None
        assert vip_hit["page_start"] == 3
    finally:
        with pg_session.begin() as db:
            db.execute(text("DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id"), {"id": doc_id})
        vector_store.reset_caches()
        rag_service._RAG_CACHE.clear()
