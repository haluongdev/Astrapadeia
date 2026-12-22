import json
import os
from typing import Any, Dict, List, Tuple

from fastapi.testclient import TestClient

# Đảm bảo test không phụ thuộc PostgreSQL khi import app.main
os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("AI_INTERNAL_KEY", "test-stream-internal-key")

from app.core import llm  # noqa: E402
from app.main import app  # noqa: E402
from app.rag import rag_service  # noqa: E402


def _parse_sse_events(raw_text: str) -> List[Tuple[str, Dict[str, Any]]]:
    events: List[Tuple[str, Dict[str, Any]]] = []
    normalized = raw_text.replace("\r\n", "\n")
    for block in normalized.split("\n\n"):
        block = block.strip()
        if not block:
            continue
        event_name = "message"
        data_lines: List[str] = []
        for line in block.split("\n"):
            if line.startswith(":"):
                continue
            if line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                val = line[5:]
                data_lines.append(val[1:] if val.startswith(" ") else val)
        if not data_lines:
            continue
        events.append((event_name, json.loads("\n".join(data_lines))))
    return events


class _FakeStreamResponse:
    def __init__(self, status_code: int, lines: List[str] = None, text: str = ""):
        self.status_code = status_code
        self._lines = lines or []
        self.text = text
        self.encoding = "utf-8"
        self.closed = False

    def json(self) -> Dict[str, Any]:
        return json.loads(self.text) if self.text else {}

    def iter_lines(self, decode_unicode: bool = True):
        for line in self._lines:
            yield line

    def close(self) -> None:
        self.closed = True


def test_llm_stream_answer_yields_deltas_and_falls_back_before_first_token(monkeypatch):
    monkeypatch.setenv("LLM_API_KEY", "test-key-1234567890")
    calls: List[Dict[str, Any]] = []

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        calls.append({"url": url, "json": json, "stream": stream})
        if json["model"] == "model-missing":
            return _FakeStreamResponse(404, text='{"error":{"message":"model not found"}}')
        return _FakeStreamResponse(
            200,
            lines=[
                ": keep-alive",
                'data: {"choices":[{"delta":{"content":"Đạo hàm của "}}]}',
                'data: {"choices":[{"delta":{"content":"$x^3$ là "}}]}',
                'data: {"choices":[{"delta":{"content":"$3x^2$."}}]}',
                "data: [DONE]",
            ],
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    tokens = list(
        llm.stream_answer(
            "Tính đạo hàm x^3",
            system_instruction="Gia sư Toán THPT",
            history=[{"role": "user", "content": "Hỏi trước"}, {"role": "assistant", "content": "Đáp trước"}],
            model="model-missing",
            fallback_models=["model-ok"],
        )
    )

    assert tokens == ["Đạo hàm của ", "$x^3$ là ", "$3x^2$."]
    assert len(calls) == 2
    assert calls[0]["stream"] is True
    assert calls[0]["json"]["stream"] is True
    assert calls[1]["json"]["model"] == "model-ok"
    assert calls[1]["json"]["messages"][0]["role"] == "system"
    assert calls[1]["json"]["messages"][-1]["content"] == "Tính đạo hàm x^3"


def test_chat_stream_endpoint_emits_citations_deltas_and_done_in_order(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-stream-internal-key")

    sample_chunk = {
        "id": 701,
        "ma_tai_lieu": "TL_TOAN12_DON_DIEU",
        "ten_tai_lieu": "SGK Toán 12 Kết nối tri thức",
        "thu_tu_doan": 2,
        "page_start": 12,
        "page_end": 13,
        "section_heading": "Bài 1. Tính đơn điệu và cực trị của hàm số",
        "rag_version": 3,
        "checksum": "abc123",
        "score": 0.91,
        "text": "Hàm số đồng biến trên khoảng K nếu f'(x) >= 0 với mọi x thuộc K và bằng 0 tại hữu hạn điểm.",
    }

    monkeypatch.setattr(rag_service, "retrieve", lambda *args, **kwargs: [sample_chunk])
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))

    def fake_stream_answer(*args, **kwargs):
        yield "Theo SGK Toán 12 [1], "
        yield "hàm số đồng biến khi $f'(x) \\ge 0$ "
        yield "và chỉ bằng $0$ tại hữu hạn điểm."

    monkeypatch.setattr(rag_service, "stream_answer", fake_stream_answer)

    client = TestClient(app)
    resp = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-stream-internal-key"},
        json={
            "question": "Khi nào hàm số đồng biến trên khoảng K?",
            "ma_mon": "TOAN",
            "access_tier": "free",
        },
    )

    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/event-stream")
    assert resp.headers.get("x-accel-buffering") == "no"
    assert "no-cache" in resp.headers.get("cache-control", "")

    events = _parse_sse_events(resp.text)
    names = [name for name, _ in events]
    assert names == ["citations", "delta", "delta", "delta", "done"]

    _, cite_payload = events[0]
    assert cite_payload["grounded"] is True
    assert cite_payload["source_tier"] == "internal_rag"
    assert len(cite_payload["citations"]) == 1
    assert cite_payload["citations"][0]["page_start"] == 12
    assert cite_payload["citations"][0]["page_end"] == 13
    assert cite_payload["citations"][0]["section_heading"] == "Bài 1. Tính đơn điệu và cực trị của hàm số"

    delta_text = "".join(payload["text"] for name, payload in events if name == "delta")
    assert delta_text == "Theo SGK Toán 12 [1], hàm số đồng biến khi $f'(x) \\ge 0$ và chỉ bằng $0$ tại hữu hạn điểm."

    _, done_payload = events[-1]
    assert done_payload["answer"] == delta_text
    assert done_payload["grounded"] is True
    assert done_payload["citations"][0]["page_start"] == 12
    assert done_payload["citations"][0]["section_heading"] == "Bài 1. Tính đơn điệu và cực trị của hàm số"
    assert done_payload["rewritten_query"] == "Khi nào hàm số đồng biến trên khoảng K?"


def test_chat_stream_exam_mode_hard_locks_allow_external_false(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-stream-internal-key")

    monkeypatch.setattr(rag_service, "retrieve", lambda *args, **kwargs: [])
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: [])

    called_external = False

    def fail_if_external(*args, **kwargs):
        nonlocal called_external
        called_external = True
        raise AssertionError("Không được phép gọi answer_external_fallback khi is_exam_mode=True")

    monkeypatch.setattr(rag_service, "answer_external_fallback", fail_if_external)

    client = TestClient(app)
    resp = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-stream-internal-key"},
        json={
            "question": "Giải giúp câu 45 đề thi thử không có trong kho tài liệu",
            "is_exam_mode": True,
            "allow_external": True,
        },
    )

    assert resp.status_code == 200
    assert called_external is False

    events = _parse_sse_events(resp.text)
    names = [name for name, _ in events]
    assert names == ["citations", "delta", "done"]
    assert events[-1][1]["answer"] == rag_service.IDK_MESSAGE
    assert events[-1][1]["grounded"] is False
    assert events[-1][1]["external_sources"] == []


def test_chat_stream_emits_error_event_when_llm_fails(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-stream-internal-key")

    sample_chunk = {
        "id": 702,
        "ma_tai_lieu": "TL_VATLI_12",
        "ten_tai_lieu": "SGK Vật lí 12",
        "thu_tu_doan": 0,
        "page_start": 5,
        "page_end": 5,
        "section_heading": "Chương 1. Vật lí nhiệt",
        "score": 0.85,
        "text": "Nội năng của một vật là tổng động năng và thế năng của các phân tử cấu tạo nên vật.",
    }
    monkeypatch.setattr(rag_service, "retrieve", lambda *args, **kwargs: [sample_chunk])
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))

    def failing_stream(*args, **kwargs):
        raise llm.LLMFailure(kind="http", message="Upstream 503 unavailable", status_code=503, model="gemini-2.5-flash")
        yield  # pragma: no cover

    monkeypatch.setattr(rag_service, "stream_answer", failing_stream)

    client = TestClient(app)
    resp = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-stream-internal-key"},
        json={"question": "Nội năng của vật là gì?", "ma_mon": "VAT_LI"},
    )

    assert resp.status_code == 200
    events = _parse_sse_events(resp.text)
    names = [name for name, _ in events]
    assert names == ["citations", "error"]
    assert events[-1][1]["code"] == "AI_STREAM_ERROR"
    assert "Upstream 503" in events[-1][1]["message"]


def test_chat_stream_rejects_empty_request_with_422(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-stream-internal-key")
    client = TestClient(app)
    resp = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-stream-internal-key"},
        json={"question": "   "},
    )
    assert resp.status_code == 422
