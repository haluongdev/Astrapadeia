"""Unit tests cho Bước 2: Embedding batching + L2-norm, vector_store norm, LLM system role, Exam Mode guard, multi-turn history."""
import math
import os
import numpy as np

os.environ.setdefault("DATABASE_URL", "sqlite://")

from app.core import embedding, llm
from app.rag import rag_service, vector_store
from app.chat import chat_service


class _FakeResponse:
    def __init__(self, status_code: int, body: dict):
        self.status_code = status_code
        self._body = body
        self.text = str(body)

    def json(self):
        return self._body


def test_gemini_batch_embedding_payload_and_l2_normalization(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-1234567890")
    monkeypatch.setattr(embedding, "_GEMINI_BATCH_SIZE", 64)
    monkeypatch.setattr(embedding, "_GEMINI_EMBED_MODEL", "gemini-embedding-001")

    calls = []

    def fake_post(url, json=None, timeout=None, **kwargs):
        calls.append((url, json))
        reqs = json["requests"]
        # Trả vector chưa chuẩn hóa [3.0, 4.0] để kiểm tra L2-norm -> [0.6, 0.8]
        return _FakeResponse(200, {"embeddings": [{"values": [3.0, 4.0]} for _ in reqs]})

    monkeypatch.setattr(embedding._HTTP_SESSION, "post", fake_post)

    texts = [f"Đoạn kiến thức số {i}" for i in range(120)]
    vecs = embedding._embed_via_gemini(texts, is_query=False)

    # 120 đoạn với batch 64 -> đúng 2 HTTP request :batchEmbedContents
    assert len(calls) == 2
    assert ":batchEmbedContents" in calls[0][0]
    assert len(calls[0][1]["requests"]) == 64
    assert len(calls[1][1]["requests"]) == 56

    # Mọi item trong requests phải có đủ trường "model": "models/<model>" và taskType
    for _, payload in calls:
        for req in payload["requests"]:
            assert req["model"] == "models/gemini-embedding-001"
            assert req["taskType"] == "RETRIEVAL_DOCUMENT"
            assert "content" in req and "parts" in req["content"]

    # Toàn bộ vector đầu ra phải được L2-normalize (norm ≈ 1.0)
    assert len(vecs) == 120
    for v in vecs:
        assert math.isclose(math.sqrt(sum(x * x for x in v)), 1.0, rel_tol=1e-6)
        assert math.isclose(v[0], 0.6, rel_tol=1e-6)
        assert math.isclose(v[1], 0.8, rel_tol=1e-6)


def test_gemini_embedding_falls_back_to_single_when_batch_unsupported(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-1234567890")
    monkeypatch.setattr(embedding, "_GEMINI_EMBED_MODEL", "gemini-embedding-001")

    endpoints = []

    def fake_post(url, json=None, timeout=None, **kwargs):
        endpoints.append(url)
        if ":batchEmbedContents" in url:
            return _FakeResponse(404, {"error": {"message": "not supported"}})
        return _FakeResponse(200, {"embedding": {"values": [0.0, 5.0]}})

    monkeypatch.setattr(embedding._HTTP_SESSION, "post", fake_post)

    vecs = embedding._embed_via_gemini(["câu 1", "câu 2"], is_query=True)
    assert len(vecs) == 2
    assert any(":batchEmbedContents" in u for u in endpoints)
    assert sum(":embedContent" in u for u in endpoints) == 2
    assert math.isclose(vecs[0][1], 1.0, rel_tol=1e-6)


def test_vector_store_l2_normalizes_legacy_matrix_and_query(monkeypatch):
    # Giả lập DB chứa vector chưa chuẩn hóa [3.0, 4.0] và query chưa chuẩn hóa [6.0, 8.0]
    raw_mat = np.asarray([[3.0, 4.0], [0.0, 5.0]], dtype=np.float32)
    norms = np.linalg.norm(raw_mat, axis=1, keepdims=True)
    norm_mat = raw_mat / np.maximum(norms, 1e-12)
    meta = [
        {"id": 1, "ma_tai_lieu": "DOC1", "ten_tai_lieu": "Toán 12", "ma_mon": "TOAN", "ma_chu_de": None, "khoi_lop": 12, "thu_tu_doan": 0, "text": "Đạo hàm"},
        {"id": 2, "ma_tai_lieu": "DOC2", "ten_tai_lieu": "Lý 12", "ma_mon": "VAT_LI", "ma_chu_de": None, "khoi_lop": 12, "thu_tu_doan": 0, "text": "Dao động"},
    ]

    class _DummySession:
        def close(self):
            pass

    monkeypatch.setattr(vector_store, "SessionLocal", lambda: _DummySession())
    monkeypatch.setattr(vector_store, "_load", lambda db: (norm_mat, meta))
    monkeypatch.setattr(vector_store, "current_chunks", lambda chunks: chunks)

    hits = vector_store.search_similar_chunks([6.0, 8.0], top_k=2)
    assert len(hits) == 2
    assert hits[0]["ma_tai_lieu"] == "DOC1"
    # Cosine similarity phải bằng 1.0 chứ không phải 50.0 (dot product thô)
    assert math.isclose(hits[0]["score"], 1.0, rel_tol=1e-5)
    assert math.isclose(hits[1]["score"], 0.8, rel_tol=1e-5)


def test_llm_generate_answer_separates_system_role_and_history(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-1234567890")
    captured = {}

    def fake_post(url, headers=None, json=None, timeout=None, **kwargs):
        captured["payload"] = json
        return _FakeResponse(200, {"choices": [{"message": {"content": "Trả lời [1]"}}]})

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    ans = llm.generate_answer(
        "<student_question>Giải thích thêm bước 2</student_question>",
        system_instruction="Quy tắc hệ thống bắt buộc",
        history=[
            {"role": "user", "content": "Cách tìm cực trị hàm bậc 3?"},
            {"role": "assistant", "content": "Bước 1 tính đạo hàm, Bước 2 giải y' = 0."},
        ],
        temperature=0.15,
    )
    assert ans == "Trả lời [1]"
    msgs = captured["payload"]["messages"]
    assert msgs[0] == {"role": "system", "content": "Quy tắc hệ thống bắt buộc"}
    assert msgs[1]["role"] == "user"
    assert msgs[2]["role"] == "assistant"
    assert msgs[3]["role"] == "user"


def test_exam_mode_hard_blocks_external_search_even_when_allow_external_true(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setattr(rag_service, "retrieve", lambda *a, **kw: [])
    monkeypatch.setattr(rag_service, "current_chunks", lambda chunks: chunks)

    external_called = {"called": False}

    def fail_if_called(*a, **kw):
        external_called["called"] = True
        raise AssertionError("Không được gọi external fallback trong Chế độ phòng thi!")

    monkeypatch.setattr(rag_service, "answer_external_fallback", fail_if_called)

    res = rag_service.answer_question_detailed(
        "Đáp án câu 15 đề thi thử Toán là gì?",
        is_exam_mode=True,
        allow_external=True,
    )
    assert external_called["called"] is False
    assert res["grounded"] is False
    assert res["answer"] == rag_service.IDK_MESSAGE
    assert res["external_sources"] == []


def test_rag_bypasses_cache_with_history_and_isolates_history_authority(monkeypatch):
    rag_service._RAG_CACHE.clear()
    fake_chunk = {
        "id": 99,
        "ma_tai_lieu": "TL_TOAN_1",
        "ten_tai_lieu": "SGK Toán 12",
        "thu_tu_doan": 0,
        "text": "Hàm số đồng biến trên K nếu f'(x) >= 0 với mọi x thuộc K và f'(x) = 0 tại hữu hạn điểm.",
        "score": 0.88,
    }
    monkeypatch.setattr(rag_service, "retrieve", lambda *a, **kw: [fake_chunk])
    monkeypatch.setattr(rag_service, "current_chunks", lambda chunks: chunks)

    captured_calls = []

    def fake_generate(prompt, temperature=0.15, system_instruction=None, history=None, **kw):
        captured_calls.append({"prompt": prompt, "system": system_instruction, "history": history})
        return f"Trả lời lượt {len(captured_calls)} [1]"

    monkeypatch.setattr(rag_service, "generate_answer", fake_generate)

    # Lượt 1 không có history -> điền cache
    r1 = rag_service.answer_question_detailed("Khi nào hàm số đồng biến?", allow_external=False)
    assert r1["grounded"] is True
    assert len(captured_calls) == 1

    # Lượt 2 có history -> PHẢI bỏ qua cache và truyền history + system prompt cảnh báo không dùng history thay <internal_documents>
    hist = [
        {"role": "user", "content": "Khi nào hàm số đồng biến?"},
        {"role": "assistant", "content": "Khi f'(x) >= 0 trên K."},
    ]
    r2 = rag_service.answer_question_detailed("Khi nào hàm số đồng biến?", allow_external=False, history=hist)
    assert len(captured_calls) == 2
    assert r2["answer"] == "Trả lời lượt 2 [1]"
    assert captured_calls[1]["history"] == hist
    assert "TUYỆT ĐỐI KHÔNG dùng thông tin từ lịch sử hội thoại" in captured_calls[1]["system"]
    assert "<internal_documents>" in captured_calls[1]["prompt"]


def test_chat_service_keeps_assistant_history_for_rewrite_and_fixes_multimodal_grounding(monkeypatch):
    # 1. Kiểm tra rewrite nhận đầy đủ cả lượt assistant
    rewrite_seen = {}

    def fake_rewrite(question, history):
        rewrite_seen["history"] = history
        return "Giải thích bước 2 giải phương trình y' = 0 khi tìm cực trị hàm bậc 3"

    monkeypatch.setattr(chat_service, "rewrite_if_needed", fake_rewrite)
    monkeypatch.setattr(
        chat_service,
        "answer_question_detailed",
        lambda q, **kw: {
            "answer": "Bước 2 giải y' = 0 [1]",
            "used_chunks": [],
            "confidence_score": 0.8,
            "grounded": True,
            "source_tier": "internal_rag",
            "external_sources": [],
            "accuracy_warning": None,
        },
    )

    hist = [
        {"role": "user", "content": "Cách tìm cực trị hàm bậc 3?"},
        {"role": "assistant", "content": "Bước 1 tính đạo hàm y', Bước 2 giải y' = 0."},
    ]
    out = chat_service.handle_chat("Giải thích thêm bước 2 ở trên", hist, top_k=3, filters={})
    assert any(t["role"] == "assistant" for t in rewrite_seen["history"])
    assert "y' = 0" in out["rewritten_query"]

    # 2. Kiểm tra nhánh đa phương thức: Exam Mode tắt Google Search & không giả mạo internal_rag/grounded=True
    mm_calls = []

    def fake_mm(prompt, **kw):
        mm_calls.append(kw)
        return "Gợi ý phương pháp từ ảnh bài tập.", [], "gemini-2.5-flash"

    monkeypatch.setattr(chat_service, "generate_multimodal_answer", fake_mm)

    mm_out = chat_service.handle_chat(
        "Giải giúp mình ảnh này",
        history=[],
        top_k=3,
        filters={},
        is_exam_mode=True,
        image_base64="data:image/jpeg;base64,/9j/4AAQ",
        image_mime="image/jpeg",
        allow_external=True,
    )
    assert mm_calls[0]["use_google_search"] is False
    assert "CHẾ ĐỘ PHÒNG THI" in mm_calls[0]["system_instruction"]
    assert mm_out["grounded"] is False
    assert mm_out["source_tier"] == "external_general"
    assert mm_out["accuracy_warning"] is not None
