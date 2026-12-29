"""Tests cho Giai đoạn 3.4 — Semantic Cache dùng chung & Auto-Reindex khi đổi Embedding Model:
1. Numeric / Formula Fingerprint Guard: chống trả nhầm bài Toán/Lí/Hóa khác số liệu dù cosine ~0.99; cho phép semantic hit câu lý thuyết tương đương.
2. Phân vùng chặt `(ma_mon, ma_chu_de, khoi_lop, access_tier, is_exam_mode, allow_external, embedding_model)`, bypass khi có `adaptive_instruction`, không cache `idk`/`external` mặc định, và tự hủy khi `rag_version` thay đổi / thu hồi.
3. SSE `/chat/stream` khi cache hit phát đúng chuỗi contract `citations -> delta -> done` với `cache_hit=True` và `usage.total_tokens == 0`.
4. `/index/embedding-status`, `/index/cache/clear`, và cảnh báo lệch số chiều vector (`768d <-> 3072d`).
5. Live PostgreSQL 17 test (khi PG khả dụng): upsert `ON CONFLICT (query_hash) DO UPDATE`, shared semantic hit + `hit_count`, provenance invalidation + `jsonb_array_elements` doc invalidation, và rolling `mismatched_only` reindex.
"""

import json
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.chat import chat_service
from app.core import embedding
from app.ingest import indexer
from app.main import app
from app.rag import rag_service, semantic_cache, vector_store


def _parse_sse(raw: str) -> List[Dict[str, Any]]:
    events: List[Dict[str, Any]] = []
    for block in raw.replace("\r\n", "\n").split("\n\n"):
        if not block.strip():
            continue
        ev_name = "message"
        data_lines: List[str] = []
        for line in block.split("\n"):
            if line.startswith("event:"):
                ev_name = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].lstrip(" "))
        if data_lines:
            events.append({"event": ev_name, "data": json.loads("\n".join(data_lines))})
    return events


def test_numeric_formula_fingerprint_guard_blocks_math_phys_chem_number_mismatch(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("SEMANTIC_CACHE_ENABLED", "true")
    monkeypatch.setenv("SEMANTIC_CACHE_THRESHOLD", "0.96")

    # 1. Kiểm tra trực tiếp hàm `extract_numeric_formula_fingerprint`
    fp_math_1 = semantic_cache.extract_numeric_formula_fingerprint("Tìm cực trị của hàm số $y = x^3 - 3x + 1$")
    fp_math_2 = semantic_cache.extract_numeric_formula_fingerprint("Tìm cực trị của hàm số $y = x^3 - 6x + 2$")
    assert fp_math_1 != "" and fp_math_2 != ""
    assert fp_math_1 != fp_math_2

    fp_chem_1 = semantic_cache.extract_numeric_formula_fingerprint("Cho 5,6 gam Fe tác dụng với HCl dư, tính thể tích H2")
    fp_chem_2 = semantic_cache.extract_numeric_formula_fingerprint("Cho 11,2 gam Fe tác dụng với HCl dư, tính thể tích H2")
    fp_chem_3 = semantic_cache.extract_numeric_formula_fingerprint("Cho 5,6 gam Fe tác dụng với H2SO4 loãng dư, tính thể tích H2")
    assert fp_chem_1 != fp_chem_2
    assert fp_chem_1 != fp_chem_3

    fp_phys_1 = semantic_cache.extract_numeric_formula_fingerprint("Con lắc lò xo có k = 100 N/m, m = 400g, tính chu kì T")
    fp_phys_2 = semantic_cache.extract_numeric_formula_fingerprint("Con lắc lò xo có k = 100 N/m, m = 100g, tính chu kì T")
    assert fp_phys_1 != fp_phys_2

    fp_theory_1 = semantic_cache.extract_numeric_formula_fingerprint("Định luật Ohm cho toàn mạch là gì?")
    fp_theory_2 = semantic_cache.extract_numeric_formula_fingerprint("Phát biểu định luật Ôm đối với toàn mạch")
    assert fp_theory_1 == "" and fp_theory_2 == ""

    # 2. Kiểm tra end-to-end với vector cosine ~0.995:
    #    - Câu lý thuyết tương đương (cùng fingerprint "") -> SEMANTIC CACHE HIT (không gọi LLM lần 2)
    #    - Bài toán khác số liệu dù cosine ~0.995 -> BỊ TỪ CHỐI SEMANTIC HIT (phải gọi LLM mới)
    chunk = {
        "id": 910,
        "ma_tai_lieu": "TL_TOAN_CT",
        "ten_tai_lieu": "SGK Toán 12 — Cực trị",
        "ma_mon": "TOAN",
        "ma_chu_de": "CD_TOAN_CT",
        "thu_tu_doan": 0,
        "rag_version": 1,
        "score": 0.93,
        "text": "Định luật Ohm cho toàn mạch và quy tắc tìm cực trị hàm số bậc ba.",
        "muc_truy_cap": "free",
    }
    monkeypatch.setattr(rag_service, "retrieve", lambda *a, **kw: [chunk])
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))

    # Trả vector cực gần nhau (cosine ~0.999) để ép bài toán kiểm thử guard số liệu
    def fake_embed(texts, is_query=True):
        q = texts[0].lower()
        if "ohm" in q or "ôm" in q:
            return [[0.999, 0.0447] if "phát biểu" in q else [1.0, 0.0]]
        return [[0.0447, 0.999] if "6x" in q else [0.0, 1.0]]

    monkeypatch.setattr(rag_service, "embed_texts", fake_embed)

    llm_calls: List[str] = []

    def fake_gen(prompt, *a, **kw):
        llm_calls.append(prompt)
        return f"Lời giải lần #{len(llm_calls)} [1]"

    monkeypatch.setattr(rag_service, "generate_answer", fake_gen)

    # Câu lý thuyết 1 -> miss, ghi cache
    r1 = chat_service.handle_chat("Định luật Ohm cho toàn mạch là gì?", [], 3, {"ma_mon": "VAT_LI", "access_tier": "free"})
    assert r1["cache_hit"] is False
    assert len(llm_calls) == 1

    # Câu lý thuyết 2 diễn đạt khác -> SEMANTIC HIT!
    r2 = chat_service.handle_chat("Phát biểu định luật Ôm đối với toàn mạch", [], 3, {"ma_mon": "VAT_LI", "access_tier": "free"})
    assert r2["cache_hit"] is True
    assert r2["answer"] == r1["answer"]
    assert r2["usage"]["total_tokens"] == 0
    assert len(llm_calls) == 1

    # Bài Toán 1 -> miss, ghi cache
    m1 = chat_service.handle_chat("Tìm cực trị của hàm số $y = x^3 - 3x + 1$", [], 3, {"ma_mon": "TOAN", "access_tier": "free"})
    assert m1["cache_hit"] is False
    assert len(llm_calls) == 2

    # Bài Toán 2 khác số liệu (dù cosine = 0.999 > 0.96) -> PHẢI MISS do Numeric/Formula Guard!
    m2 = chat_service.handle_chat("Tìm cực trị của hàm số $y = x^3 - 6x + 2$", [], 3, {"ma_mon": "TOAN", "access_tier": "free"})
    assert m2["cache_hit"] is False
    assert len(llm_calls) == 3
    assert m2["answer"] != m1["answer"]


def test_semantic_cache_strict_partitioning_personalization_bypass_and_provenance_invalidation(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("SEMANTIC_CACHE_ENABLED", "true")
    monkeypatch.setenv("SEMANTIC_CACHE_CACHE_NON_GROUNDED", "false")

    live_state = {"version": 1, "revoked": False, "tier": "free"}

    def make_chunk():
        return {
            "id": 920,
            "ma_tai_lieu": "TL_HOA_ESTE",
            "ten_tai_lieu": "SGK Hóa 12 — Este",
            "ma_mon": "HOA_HOC",
            "ma_chu_de": "CD_HOA_ESTE",
            "thu_tu_doan": 0,
            "rag_version": live_state["version"],
            "score": 0.92,
            "text": "Phản ứng xà phòng hóa este tạo muối của axit cacboxylic và ancol.",
            "muc_truy_cap": live_state["tier"],
        }

    def fake_retrieve(q, top_k=3, **filters):
        if "ngoài phạm vi" in q.lower():
            return []
        return [make_chunk()]

    def fake_verify(chunks, tiers):
        if live_state["revoked"] or live_state["tier"] not in tiers:
            return []
        return [{**c, "rag_version": live_state["version"], "muc_truy_cap": live_state["tier"]} for c in chunks]

    monkeypatch.setattr(rag_service, "retrieve", fake_retrieve)
    monkeypatch.setattr(rag_service, "_verify_live_chunks", fake_verify)
    monkeypatch.setattr(rag_service, "embed_texts", lambda texts, is_query=True: [[1.0, 0.0] for _ in texts])

    call_count = {"n": 0}

    def fake_gen(*a, **kw):
        call_count["n"] += 1
        return f"Trả lời Este #{call_count['n']} [1]"

    monkeypatch.setattr(rag_service, "generate_answer", fake_gen)

    # 1. Warm cache (normal mode, free, HOA_HOC)
    base = chat_service.handle_chat(
        "Phản ứng xà phòng hóa este là gì?",
        [],
        3,
        {"ma_mon": "HOA_HOC", "access_tier": "free"},
        is_exam_mode=False,
        allow_external=False,
    )
    assert base["cache_hit"] is False
    assert call_count["n"] == 1

    # 2. Khác partition `is_exam_mode=True` -> KHÔNG được hit cache của chế độ thường
    exam = chat_service.handle_chat(
        "Phản ứng xà phòng hóa este là gì?",
        [],
        3,
        {"ma_mon": "HOA_HOC", "access_tier": "free"},
        is_exam_mode=True,
        allow_external=False,
    )
    assert exam["cache_hit"] is False
    assert call_count["n"] == 2

    # 3. Khác partition `access_tier=vip` -> KHÔNG dùng lẫn cache free
    vip = chat_service.handle_chat(
        "Phản ứng xà phòng hóa este là gì?",
        [],
        3,
        {"ma_mon": "HOA_HOC", "access_tier": "vip"},
        is_exam_mode=False,
        allow_external=False,
    )
    assert vip["cache_hit"] is False
    assert call_count["n"] == 3

    # 4. Có cá nhân hóa khớp chủ đề (`adaptive_instruction != ""`) -> BYPASS cache (không xóa cache chung)
    weak_hoa = {
        "weakTopics": [{"ma_chu_de": "CD_HOA_ESTE", "ten_chu_de": "Este", "ma_mon": "HOA_HOC", "cap_do": "yeu", "muc_thanh_thao": 0.25}]
    }
    pers = chat_service.handle_chat(
        "Phản ứng xà phòng hóa este là gì?",
        [],
        3,
        {"ma_mon": "HOA_HOC", "access_tier": "free"},
        is_exam_mode=False,
        allow_external=False,
        student_profile=weak_hoa,
    )
    assert pers["cache_hit"] is False
    assert call_count["n"] == 4

    # 5. Học sinh yếu môn KHÁC (`TOAN`), hỏi `HOA_HOC` (`adaptive_instruction == ""`) -> Vẫn HIT cache dùng chung!
    weak_other = {
        "weakTopics": [{"ma_chu_de": "CD_TOAN_1", "ten_chu_de": "Hàm số", "ma_mon": "TOAN", "cap_do": "yeu", "muc_thanh_thao": 0.20}]
    }
    hit_ok = chat_service.handle_chat(
        "Phản ứng xà phòng hóa este là gì?",
        [],
        3,
        {"ma_mon": "HOA_HOC", "access_tier": "free"},
        is_exam_mode=False,
        allow_external=False,
        student_profile=weak_other,
    )
    assert hit_ok["cache_hit"] is True
    assert hit_ok["answer"] == base["answer"]
    assert call_count["n"] == 4

    # 6. Provenance invalidation khi `rag_version` tăng từ 1 -> 2 -> tự hủy cache và chạy lại RAG!
    live_state["version"] = 2
    after_edit = chat_service.handle_chat(
        "Phản ứng xà phòng hóa este là gì?",
        [],
        3,
        {"ma_mon": "HOA_HOC", "access_tier": "free"},
        is_exam_mode=False,
        allow_external=False,
    )
    assert after_edit["cache_hit"] is False
    assert call_count["n"] == 5

    # 7. Câu IDK (non-grounded) KHÔNG được cache mặc định
    idk1 = chat_service.handle_chat("Câu hỏi ngoài phạm vi kiểm thử", [], 3, {"access_tier": "free"}, allow_external=False)
    idk2 = chat_service.handle_chat("Câu hỏi ngoài phạm vi kiểm thử", [], 3, {"access_tier": "free"}, allow_external=False)
    assert idk1["grounded"] is False and idk1["cache_hit"] is False
    assert idk2["grounded"] is False and idk2["cache_hit"] is False


def test_chat_stream_cache_hit_contract_citations_delta_done_zero_tokens(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-internal-key")
    monkeypatch.setenv("SEMANTIC_CACHE_ENABLED", "true")
    monkeypatch.setenv("SEMANTIC_CACHE_THRESHOLD", "0.96")

    chunk = {
        "id": 930,
        "ma_tai_lieu": "TL_SINH_ADN",
        "ten_tai_lieu": "SGK Sinh 12 — Nhân đôi ADN",
        "ma_mon": "SINH_HOC",
        "ma_chu_de": "CD_SINH_ADN",
        "thu_tu_doan": 0,
        "rag_version": 1,
        "score": 0.95,
        "text": "Quá trình nhân đôi ADN diễn ra theo nguyên tắc bổ sung và bán bảo toàn.",
        "muc_truy_cap": "free",
    }
    monkeypatch.setattr(rag_service, "retrieve", lambda *a, **kw: [chunk])
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))
    monkeypatch.setattr(rag_service, "embed_texts", lambda texts, is_query=True: [[1.0, 0.0] for _ in texts])

    stream_calls = {"n": 0}

    def fake_stream(*a, **kw):
        stream_calls["n"] += 1
        yield "Nhân đôi ADN diễn ra theo nguyên tắc bổ sung "
        yield "và bán bảo toàn [1]."

    monkeypatch.setattr(rag_service, "stream_answer", fake_stream)

    client = TestClient(app)
    headers = {"X-Internal-Key": "test-internal-key"}

    # Lần 1: miss -> stream LLM và lưu cache
    r1 = client.post(
        "/chat/stream",
        headers=headers,
        json={"question": "Nguyên tắc nhân đôi ADN là gì?", "ma_mon": "SINH_HOC", "access_tier": "free", "allow_external": False},
    )
    assert r1.status_code == 200
    evs1 = _parse_sse(r1.text)
    assert evs1[0]["event"] == "citations"
    assert any(e["event"] == "delta" for e in evs1)
    assert evs1[-1]["event"] == "done"
    assert evs1[-1]["data"]["cache_hit"] is False
    assert stream_calls["n"] == 1

    # Lần 2: câu diễn đạt tương đương -> SEMANTIC CACHE HIT trên SSE stream với đúng contract `citations -> delta -> done`, `total_tokens=0`
    r2 = client.post(
        "/chat/stream",
        headers=headers,
        json={"question": "Quá trình nhân đôi ADN tuân theo nguyên tắc nào?", "ma_mon": "SINH_HOC", "access_tier": "free", "allow_external": False},
    )
    assert r2.status_code == 200
    evs2 = _parse_sse(r2.text)
    assert evs2[0]["event"] == "citations"
    assert evs2[0]["data"]["grounded"] is True
    assert any(e["event"] == "delta" for e in evs2)
    assert evs2[-1]["event"] == "done"
    done_data = evs2[-1]["data"]
    assert done_data["cache_hit"] is True
    assert done_data["usage"]["prompt_tokens"] == 0
    assert done_data["usage"]["completion_tokens"] == 0
    assert done_data["usage"]["total_tokens"] == 0
    assert stream_calls["n"] == 1  # Không gọi LLM lần 2!


def test_embedding_status_cache_clear_and_dimension_mismatch_warning(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-internal-key")
    monkeypatch.setattr(
        indexer,
        "get_embedding_runtime_info",
        lambda: {
            "embedding_model": "gemini-embedding-001",
            "embedding_dim": 3072,
            "embed_provider": "gemini",
            "configured_provider": "gemini",
            "local_model": "intfloat/multilingual-e5-base",
            "gemini_model": "gemini-embedding-001",
            "gemini_dim_override": 0,
        },
    )
    monkeypatch.setattr(indexer, "_detect_pgvector_column", lambda db: ("vector", 768))

    client = TestClient(app)
    headers = {"X-Internal-Key": "test-internal-key"}

    st = client.get("/index/embedding-status", headers=headers)
    assert st.status_code == 200
    body = st.json()
    assert body["embedding_dim"] == 3072
    assert body["pgvector_installed"] is True
    assert body["pgvector_column_dim"] == 768
    assert body["pgvector_dim_compatible"] is False
    assert body["dim_mismatch_warning"] is not None
    assert "3072" in body["dim_mismatch_warning"]

    # Endpoint xóa cache hoạt động sạch & idempotent
    clr = client.post("/index/cache/clear", headers=headers, json={"scope": "all"})
    assert clr.status_code == 200
    assert clr.json()["ok"] is True


def _make_pg_session_factory():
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
            db.execute(text("SELECT 1 FROM rag_semantic_cache LIMIT 1"))
        return factory
    except Exception:
        return None


def test_postgres_live_shared_semantic_cache_upsert_provenance_and_mismatched_reindex(monkeypatch):
    pg_session = _make_pg_session_factory()
    if pg_session is None:
        pytest.skip("PostgreSQL 17 local không khả dụng trong môi trường test sandbox")

    monkeypatch.setattr(semantic_cache, "SessionLocal", pg_session)
    monkeypatch.setattr(indexer, "SessionLocal", pg_session)
    monkeypatch.setattr(vector_store, "SessionLocal", pg_session)
    monkeypatch.setenv("SEMANTIC_CACHE_ENABLED", "true")
    monkeypatch.setenv("SEMANTIC_CACHE_THRESHOLD", "0.96")

    doc_id = f"TL_P34_{uuid.uuid4().hex[:8].upper()}"
    vec_a = [0.0] * 768
    vec_a[0] = 1.0
    vec_near = [0.0] * 768
    vec_near[0] = 0.995
    vec_near[1] = 0.099875  # cosine ~0.995

    monkeypatch.setattr(indexer, "embed_texts", lambda texts, is_query=False: [list(vec_a) for _ in texts])

    with pg_session() as db:
        db.execute(
            text(
                """
                INSERT INTO tai_lieu_tri_thuc (ma_tai_lieu, ten_tai_lieu, noi_dung, ma_mon, khoi_lop, trang_thai, da_duyet, muc_truy_cap)
                VALUES (:id, 'SGK Vật Lí 12 — Sóng dừng (Test 3.4)',
                        'Sóng dừng trên dây hai đầu cố định có khoảng cách giữa hai nút liên tiếp bằng nửa bước sóng.',
                        'VAT_LI', 12, 'approved', true, 'free')
                """
            ),
            {"id": doc_id},
        )
        db.commit()

    try:
        # 1. Index doc ban đầu
        idx_res = indexer.index_document(indexer.IndexRequest(ma_tai_lieu=doc_id))
        assert idx_res["so_doan"] >= 1

        with pg_session() as db:
            chunk_row = db.execute(
                text("SELECT id, rag_version FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id LIMIT 1"),
                {"id": doc_id},
            ).fetchone()
        assert chunk_row is not None
        chunk_id, chunk_ver = int(chunk_row[0]), int(chunk_row[1])

        used = [{
            "id": chunk_id,
            "ma_tai_lieu": doc_id,
            "ten_tai_lieu": "SGK Vật Lí 12 — Sóng dừng (Test 3.4)",
            "ma_mon": "VAT_LI",
            "rag_version": chunk_ver,
            "muc_truy_cap": "free",
            "score": 0.96,
            "text": "Khoảng cách giữa hai nút liên tiếp bằng nửa bước sóng.",
        }]
        result_payload = {
            "answer": "Khoảng cách giữa hai nút sóng liên tiếp bằng $\\frac{\\lambda}{2}$ [1].",
            "used_chunks": used,
            "external_sources": [],
            "source_tier": "internal_rag",
            "accuracy_warning": None,
            "confidence_score": 0.96,
            "grounded": True,
            "model_used": "gemini-2.5-flash",
        }

        # 2. Ghi vào `rag_semantic_cache` 2 lần liên tiếp cùng query_hash -> ON CONFLICT DO UPDATE không lỗi 23505
        ok1 = semantic_cache.store_semantic_cache(
            question="Khoảng cách giữa hai nút sóng dừng liên tiếp là bao nhiêu?",
            filters={"ma_mon": "VAT_LI"},
            access_tier="free",
            is_exam_mode=False,
            allow_external=False,
            top_k=3,
            result=result_payload,
            query_embedding=vec_a,
            embedding_model=indexer.MODEL_NAME,
        )
        ok2 = semantic_cache.store_semantic_cache(
            question="Khoảng cách giữa hai nút sóng dừng liên tiếp là bao nhiêu?",
            filters={"ma_mon": "VAT_LI"},
            access_tier="free",
            is_exam_mode=False,
            allow_external=False,
            top_k=3,
            result=result_payload,
            query_embedding=vec_a,
            embedding_model=indexer.MODEL_NAME,
        )
        assert ok1 is True and ok2 is True

        # 3. Worker khác tra cứu câu diễn đạt tương đương -> SEMANTIC HIT từ PostgreSQL + tăng hit_count
        hit = semantic_cache.lookup_semantic_cache(
            question="Hai nút liên tiếp trên dây sóng dừng cách nhau bao xa?",
            filters={"ma_mon": "VAT_LI"},
            access_tier="free",
            is_exam_mode=False,
            allow_external=False,
            top_k=3,
            tiers=["public", "free"],
            embed_fn=lambda: vec_near,
            embedding_model=indexer.MODEL_NAME,
        )
        assert hit is not None
        assert hit["cache_hit"] is True
        assert hit["cache_match_type"] == "semantic"
        assert hit["answer"] == result_payload["answer"]

        # 4. Sửa nội dung tài liệu (trigger tăng rag_version) -> Provenance check tự phát hiện & xóa entry lỗi thời!
        with pg_session() as db:
            db.execute(
                text("UPDATE tai_lieu_tri_thuc SET noi_dung = noi_dung || ' (cập nhật)' WHERE ma_tai_lieu = :id"),
                {"id": doc_id},
            )
            db.commit()

        after_bump = semantic_cache.lookup_semantic_cache(
            question="Khoảng cách giữa hai nút sóng dừng liên tiếp là bao nhiêu?",
            filters={"ma_mon": "VAT_LI"},
            access_tier="free",
            is_exam_mode=False,
            allow_external=False,
            top_k=3,
            tiers=["public", "free"],
            embed_fn=lambda: vec_a,
            embedding_model=indexer.MODEL_NAME,
        )
        assert after_bump is None

        # 5. Reindex `mismatched_only` chỉ lập chỉ mục lại tài liệu vừa stale (doc_id)
        reidx = indexer.reindex_all_approved(indexer.ReindexAllRequest(mode="mismatched_only", doc_ids=[doc_id], clear_cache=True))
        assert reidx["indexed_count"] == 1
        assert reidx["indexed"][0]["ma_tai_lieu"] == doc_id
    finally:
        with pg_session() as db:
            semantic_cache.invalidate_for_document(doc_id)
            db.execute(text("DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id"), {"id": doc_id})
            db.execute(text("DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id"), {"id": doc_id})
            db.commit()


def test_clear_cache_doc_ids_scope_evicts_only_target_doc_and_resets_vector_store(monkeypatch):
    """POST /index/cache/clear với scope='doc_ids' chỉ xóa cache RAM liên quan doc_ids và reset vector_store."""
    semantic_cache._LOCAL_CACHE.clear()
    reset_calls = {"count": 0}

    def fake_reset_caches():
        reset_calls["count"] += 1

    monkeypatch.setattr(indexer.vector_store, "reset_caches", fake_reset_caches)
    monkeypatch.setattr(semantic_cache, "_is_postgres_db", lambda _db: False)

    now = time.time()
    semantic_cache._LOCAL_CACHE["k_doc_a"] = {
        "query_hash": "k_doc_a",
        "grounded": True,
        "provenance": [{"ma_tai_lieu": "TL_DOC_A", "chunk_id": 1, "rag_version": 1}],
        "partition": {"embedding_model": indexer.MODEL_NAME},
        "expires_at": now + 600,
    }
    semantic_cache._LOCAL_CACHE["k_doc_b"] = {
        "query_hash": "k_doc_b",
        "grounded": True,
        "provenance": [{"ma_tai_lieu": "TL_DOC_B", "chunk_id": 2, "rag_version": 1}],
        "partition": {"embedding_model": indexer.MODEL_NAME},
        "expires_at": now + 600,
    }
    semantic_cache._LOCAL_CACHE["k_idk"] = {
        "query_hash": "k_idk",
        "grounded": False,
        "provenance": [],
        "partition": {"embedding_model": indexer.MODEL_NAME},
        "expires_at": now + 600,
    }

    try:
        res = indexer.clear_rag_caches(indexer.ClearCacheRequest(scope="doc_ids", doc_ids=["TL_DOC_A"]))
        assert res["ok"] is True
        assert res["scope"] == "doc_ids"
        assert reset_calls["count"] == 1
        assert "k_doc_a" not in semantic_cache._LOCAL_CACHE
        assert "k_idk" not in semantic_cache._LOCAL_CACHE
        assert "k_doc_b" in semantic_cache._LOCAL_CACHE
    finally:
        semantic_cache._LOCAL_CACHE.clear()
