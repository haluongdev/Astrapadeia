"""Tests cho Giai đoạn 2 — Bước 2:
- Hybrid Search thực sự: chạy song song Dense + Sparse (unaccent FTS) và trộn bằng RRF (k=60)
- Lọc stopword tiếng Việt không dấu & gating nhánh OR để tránh grounded giả cho câu hỏi ngoài kho
- Reranker nhẹ RAM (USE_RERANKER=false mặc định, RERANKER_PROVIDER=llm, timeout 3.0s, fallback tức thì về RRF khi lỗi/timeout/JSON hỏng)
"""
import threading
import time
import requests
import pytest
from sqlalchemy import text

from app.core import llm
from app.rag import rag_service, reranker, vector_store


class _FakeResp:
    def __init__(self, status_code: int, body: dict):
        self.status_code = status_code
        self._body = body
        self.text = str(body)

    def json(self):
        return self._body


def test_vietnamese_stopword_filtering_for_or_fallback():
    # Chỉ gồm hư từ / stopword tiếng Việt có & không dấu -> trả rỗng
    only_stop = vector_store._extract_content_tokens(
        "Là của và các một những trong cho với khi thì có không được về từ theo cách gì nào sao này đó"
    )
    assert only_stop == []

    # Câu hỏi thật: giữ từ khóa mang nghĩa, bỏ hư từ
    tokens = vector_store._extract_content_tokens(
        "Công thức tính đạo hàm của hàm số bậc 3 là gì?"
    )
    assert "dao" in tokens and "ham" in tokens and "cong" in tokens and "thuc" in tokens
    for sw in ("cua", "la", "gi"):
        assert sw not in tokens


def test_rrf_fusion_promotes_overlap_and_runs_dense_and_fts_in_parallel(monkeypatch):
    monkeypatch.setenv("USE_RERANKER", "false")

    chunk_a = {
        "id": 1,
        "ma_tai_lieu": "DOC_DENSE_ONLY",
        "ten_tai_lieu": "Tài liệu chỉ Dense",
        "thu_tu_doan": 0,
        "text": "Khái niệm tổng quát về hàm số liên tục.",
        "score": 0.85,
    }
    chunk_b = {
        "id": 2,
        "ma_tai_lieu": "DOC_BOTH",
        "ten_tai_lieu": "Tài liệu khớp cả Dense & FTS",
        "thu_tu_doan": 0,
        "text": "Quyết định 764 cấu trúc đề thi THPT môn Toán gồm 3 phần.",
        "score": 0.78,
    }
    chunk_c = {
        "id": 3,
        "ma_tai_lieu": "DOC_FTS_ONLY",
        "ten_tai_lieu": "Tài liệu chỉ khớp từ khóa QĐ 764",
        "thu_tu_doan": 1,
        "text": "Quyết định 764 quy định chi tiết thang điểm Phần II Đúng Sai.",
        "score": 0.22,
        "match_type": "fts_and",
        "matched_terms": 3,
        "query_terms": 3,
    }

    barrier = threading.Barrier(2, timeout=2.0)
    called = {"dense": False, "fts": False, "parallel": False}

    def fake_embed(texts, is_query=True):
        return [[1.0, 0.0]]

    def fake_dense(q_vec, top_k=10, **filters):
        called["dense"] = True
        try:
            barrier.wait()
            called["parallel"] = True
        except threading.BrokenBarrierError:
            pass
        return [dict(chunk_a), dict(chunk_b)]

    def fake_fts(q, top_k=10, **filters):
        called["fts"] = True
        try:
            barrier.wait()
            called["parallel"] = True
        except threading.BrokenBarrierError:
            pass
        return [{**chunk_b, "score": 0.35, "match_type": "fts_and"}, dict(chunk_c)]

    monkeypatch.setattr(rag_service, "embed_texts", fake_embed)
    monkeypatch.setattr(rag_service, "search_similar_chunks", fake_dense)
    monkeypatch.setattr(rag_service, "keyword_search", fake_fts)

    hits = rag_service.retrieve("Quyết định 764 cấu trúc đề thi THPT", top_k=3)

    assert called["dense"] is True
    assert called["fts"] is True
    assert called["parallel"] is True, "Dense và FTS phải chạy song song chứ không phải waterfall"
    # Chunk B xuất hiện ở cả Dense (#2) lẫn FTS (#1) -> RRF = 1/62 + 1/61 phải đứng #1!
    assert hits[0]["ma_tai_lieu"] == "DOC_BOTH"
    assert set(hits[0]["retrieval_sources"]) == {"dense", "fts"}
    # Chunk C từ FTS vẫn được giữ lại (không bị mất như waterfall cũ)
    assert any(h["ma_tai_lieu"] == "DOC_FTS_ONLY" for h in hits)


def test_out_of_domain_query_gates_low_dense_and_weak_or_fts_hits(monkeypatch):
    monkeypatch.setenv("USE_RERANKER", "false")
    rag_service._RAG_CACHE.clear()

    # Dense trả điểm nhiễu thấp hơn SIMILARITY_THRESHOLD
    monkeypatch.setattr(rag_service, "embed_texts", lambda texts, is_query=True: [[1.0, 0.0]])
    monkeypatch.setattr(
        rag_service,
        "search_similar_chunks",
        lambda q_vec, top_k=10, **f: [{"id": 9, "ma_tai_lieu": "NOISE", "text": "nhiễu", "score": 0.14}],
    )
    # FTS chỉ khớp yếu 1 từ trong câu hỏi 4 từ khóa (fts_or) -> phải bị lọc sạch
    monkeypatch.setattr(
        rag_service,
        "keyword_search",
        lambda q, top_k=10, **f: [
            {
                "id": 10,
                "ma_tai_lieu": "WEAK_OR",
                "ten_tai_lieu": "Doc ngẫu nhiên",
                "text": "trùng đúng 1 từ",
                "score": 0.015,
                "match_type": "fts_or",
                "matched_terms": 1,
                "query_terms": 4,
            }
        ],
    )
    monkeypatch.setattr(rag_service, "current_chunks", lambda chunks, **kw: chunks)

    hits = rag_service.retrieve("Giá vàng hôm nay bao nhiêu tiền một lượng?", top_k=3)
    assert hits == []

    res = rag_service.answer_question_detailed(
        "Giá vàng hôm nay bao nhiêu tiền một lượng?",
        allow_external=False,
    )
    assert res["grounded"] is False
    assert res["used_chunks"] == []
    assert res["answer"] == rag_service.IDK_MESSAGE


def test_reranker_off_on_and_graceful_fallbacks(monkeypatch):
    candidates = [
        {"id": 1, "ma_tai_lieu": "D0", "ten_tai_lieu": "Tài liệu 0", "text": "Nội dung 0 " * 50, "score": 0.70, "rrf_score": 0.032},
        {"id": 2, "ma_tai_lieu": "D1", "ten_tai_lieu": "Tài liệu 1", "text": "Nội dung 1", "score": 0.68, "rrf_score": 0.030},
        {"id": 3, "ma_tai_lieu": "D2", "ten_tai_lieu": "Tài liệu 2", "text": "Định nghĩa chính xác nhất", "score": 0.65, "rrf_score": 0.028},
    ]

    # 1. USE_RERANKER=false -> không gọi HTTP, giữ nguyên thứ tự RRF
    monkeypatch.setenv("USE_RERANKER", "false")
    called = {"count": 0}

    def fail_if_http(*a, **kw):
        called["count"] += 1
        raise AssertionError("Không được gọi HTTP khi USE_RERANKER=false")

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fail_if_http)
    out_off = reranker.rerank_chunks("Định nghĩa là gì?", candidates, top_k=3)
    assert [c["ma_tai_lieu"] for c in out_off] == ["D0", "D1", "D2"]
    assert called["count"] == 0

    # 2. USE_RERANKER=true (LLM) thành công -> đổi thứ tự chuẩn + cắt gọn snippet <= 320 ký tự
    monkeypatch.setenv("USE_RERANKER", "true")
    monkeypatch.setenv("RERANKER_PROVIDER", "llm")
    monkeypatch.setenv("RERANKER_TIMEOUT_SECONDS", "3.0")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-1234567890")

    captured = {}

    def fake_ok_post(url, headers=None, json=None, timeout=None, **kw):
        captured["json"] = json
        captured["timeout"] = timeout
        return _FakeResp(200, {"choices": [{"message": {"content": '```json\n{"ranking": [2, 0, 1]}\n```'}}]})

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_ok_post)
    out_on = reranker.rerank_chunks("Định nghĩa là gì?", candidates, top_k=3)
    assert [c["ma_tai_lieu"] for c in out_on] == ["D2", "D0", "D1"]
    assert out_on[0]["reranked"] is True
    assert captured["timeout"][1] == 3.0
    # Đảm bảo snippet dài đã được cắt gọn (~320 ký tự)
    user_msg = captured["json"]["messages"][1]["content"]
    assert len(user_msg) < 1200

    # 3. Timeout -> fallback tức thì về thứ tự RRF ban đầu, KHÔNG throw
    def fake_timeout(*a, **kw):
        raise requests.Timeout("reranker timed out")

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_timeout)
    t0 = time.monotonic()
    out_to = reranker.rerank_chunks("Định nghĩa là gì?", candidates, top_k=3)
    assert time.monotonic() - t0 < 1.0
    assert [c["ma_tai_lieu"] for c in out_to] == ["D0", "D1", "D2"]

    # 4. JSON hỏng -> fallback tức thì về RRF
    monkeypatch.setattr(
        llm._HTTP_SESSION,
        "post",
        lambda *a, **kw: _FakeResp(200, {"choices": [{"message": {"content": "NOT_JSON {{{{"}}]}),
    )
    out_bad = reranker.rerank_chunks("Định nghĩa là gì?", candidates, top_k=3)
    assert [c["ma_tai_lieu"] for c in out_bad] == ["D0", "D1", "D2"]

    # 5. Thiếu API key -> fallback tức thì về RRF
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.setattr(llm, "LLM_API_KEY", None)
    out_nokey = reranker.rerank_chunks("Định nghĩa là gì?", candidates, top_k=3)
    assert [c["ma_tai_lieu"] for c in out_nokey] == ["D0", "D1", "D2"]


def _make_pg_session_factory():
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


def test_postgres_live_out_of_domain_returns_empty_and_domain_matches(monkeypatch):
    pg_session = _make_pg_session_factory()
    if pg_session is None:
        pytest.skip("PostgreSQL local không khả dụng")

    monkeypatch.setenv("USE_RERANKER", "false")
    monkeypatch.setattr(vector_store, "SessionLocal", pg_session)
    # Tắt dense API call để kiểm tra thuần nhánh FTS + gating
    monkeypatch.setattr(rag_service, "embed_texts", lambda *a, **kw: (_ for _ in ()).throw(RuntimeError("offline")))

    # Các câu hỏi ngoài kho tri thức nhiều stopword -> phải trả [] (không grounded giả)
    for unrelated in (
        "Hôm nay thời tiết ở Sài Gòn có mưa to không bạn ơi?",
        "Công thức nấu phở bò Hà Nội ngon nhất",
        "Giá vàng SJC hôm nay bao nhiêu tiền?",
        "Đội bóng nào vô địch World Cup 2022?",
    ):
        assert rag_service.retrieve(unrelated, top_k=3, access_tier="free") == [], f"Out-of-domain leaked: {unrelated}"

    # Câu hỏi tự nhiên có hư từ ("là gì?", "của") -> khớp chuẩn qua Stage 2 (AND sau lọc stopword)
    natural_domain = rag_service.retrieve(
        "Công thức tính đạo hàm của hàm số bậc 3 là gì?",
        top_k=3,
        ma_mon="TOAN",
        access_tier="free",
    )
    assert len(natural_domain) >= 1

    # Câu hỏi trong kho (không dấu) -> khớp tài liệu SGK Vật lí 12 đã seed
    in_domain = rag_service.retrieve(
        "dao dong dieu hoa con lac lo xo",
        top_k=3,
        ma_mon="VAT_LI",
        access_tier="free",
    )
    assert len(in_domain) >= 1
    assert any("TL_RAG_LI" in h["ma_tai_lieu"] or "Vật lí" in h["ten_tai_lieu"] for h in in_domain)
