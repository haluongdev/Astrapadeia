import json
import os
from typing import Any, Dict, List, Tuple

from fastapi.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("AI_INTERNAL_KEY", "test-dynamic-llm-internal-key")

from app.core import llm  # noqa: E402
from app.main import app  # noqa: E402
from app.rag import rag_service, reranker  # noqa: E402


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


class _FakeResponse:
    def __init__(self, status_code: int, body: Any = None, lines: List[str] = None, text: str = ""):
        self.status_code = status_code
        self._body = body
        self._lines = lines or []
        self.text = text if text else (json.dumps(body) if body is not None else "")
        self.encoding = "utf-8"
        self.closed = False

    def json(self) -> Any:
        if self._body is not None:
            return self._body
        return json.loads(self.text) if self.text else {}

    def iter_lines(self, decode_unicode: bool = True):
        for line in self._lines:
            yield line

    def close(self) -> None:
        self.closed = True


def test_dynamic_llm_config_rejects_unauthenticated_and_accepts_both_internal_headers(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-dynamic-llm-internal-key")
    calls: List[Dict[str, Any]] = []

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        calls.append({"url": url, "headers": dict(headers or {}), "json": json})
        return _FakeResponse(
            200,
            body={
                "model": json["model"],
                "choices": [{"message": {"content": "Kết nối động thành công!"}}],
                "usage": {"prompt_tokens": 10, "completion_tokens": 6, "total_tokens": 16},
            },
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)
    client = TestClient(app)

    # 1. Không có header nội bộ -> 401
    unauth = client.post(
        "/chat/test-llm",
        json={"llm_config": {"provider": "openai", "model": "gpt-4o-mini", "api_key": "sk-secret-key-1234567890"}},
    )
    assert unauth.status_code == 401
    assert len(calls) == 0

    # 2. X-Internal-Service-Key hợp lệ -> 200 & sử dụng OpenAI endpoint + key động
    ok_res = client.post(
        "/chat/test-llm",
        headers={"X-Internal-Service-Key": "test-dynamic-llm-internal-key"},
        json={
            "llm_config": {
                "provider": "openai",
                "model": "gpt-4o",
                "api_key": "sk-dynamic-openai-key-987654321",
                "base_url": "https://api.openai.com/v1/chat/completions",
            }
        },
    )
    assert ok_res.status_code == 200
    body = ok_res.json()
    assert body["ok"] is True
    assert body["provider"] == "openai"
    assert body["model"] == "gpt-4o"
    assert "sk-dynamic-openai-key-987654321" not in ok_res.text
    assert len(calls) == 1
    assert calls[0]["url"] == "https://api.openai.com/v1/chat/completions"
    assert calls[0]["headers"]["Authorization"] == "Bearer sk-dynamic-openai-key-987654321"
    assert calls[0]["json"]["model"] == "gpt-4o"


def test_dynamic_openai_and_gemini_switch_on_explain_roadmap_and_stream(monkeypatch):
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-dynamic-llm-internal-key")
    monkeypatch.setenv("LLM_API_KEY", "AIzaEnvFallbackKey1234567890")
    monkeypatch.setenv("LLM_MODEL", "gemini-2.5-flash")

    recorded_calls: List[Dict[str, Any]] = []

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        recorded_calls.append({"url": url, "headers": dict(headers or {}), "json": json, "stream": stream})
        if stream:
            return _FakeResponse(
                200,
                lines=[
                    'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"Đáp án "}}]}',
                    'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"từ OpenAI động."}}]}',
                    'data: {"model":"gpt-4o-mini","choices":[],"usage":{"prompt_tokens":20,"completion_tokens":10,"total_tokens":30}}',
                    "data: [DONE]",
                ],
            )
        return _FakeResponse(
            200,
            body={
                "model": json["model"],
                "choices": [{"message": {"content": f"Trả lời bằng {json['model']}"}}],
                "usage": {"prompt_tokens": 12, "completion_tokens": 8, "total_tokens": 20},
            },
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    sample_chunk = {
        "id": 901,
        "ma_tai_lieu": "TL_SYNC_B1",
        "ten_tai_lieu": "SGK Toán 12",
        "thu_tu_doan": 1,
        "page_start": 5,
        "page_end": 6,
        "section_heading": "Hàm số",
        "rag_version": 1,
        "checksum": "chk901",
        "score": 0.92,
        "text": "Hàm số đồng biến trên K khi đạo hàm không âm và bằng 0 tại hữu hạn điểm.",
    }
    monkeypatch.setattr(rag_service, "retrieve", lambda *args, **kwargs: [sample_chunk])
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))

    client = TestClient(app)

    # A. /chat/stream dùng OpenAI config động (không rơi sang Gemini URL hay model)
    stream_res = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-dynamic-llm-internal-key"},
        json={
            "question": "Khi nào hàm số đồng biến trên K?",
            "ma_mon": "TOAN",
            "access_tier": "free",
            "llm_config": {
                "provider": "openai",
                "model": "gpt-4o-mini",
                "api_key": "sk-live-openai-stream-1234567890",
            },
        },
    )
    assert stream_res.status_code == 200
    events = _parse_sse_events(stream_res.text)
    names = [n for n, _ in events]
    assert names[0] == "citations"
    assert names[-1] == "done"
    assert "".join(p["text"] for n, p in events if n == "delta") == "Đáp án từ OpenAI động."
    assert recorded_calls[-1]["url"] == "https://api.openai.com/v1/chat/completions"
    assert recorded_calls[-1]["headers"]["Authorization"] == "Bearer sk-live-openai-stream-1234567890"
    assert recorded_calls[-1]["json"]["model"] == "gpt-4o-mini"

    # B. /chat/explain-mistake dùng Gemini config động
    exp_res = client.post(
        "/chat/explain-mistake",
        headers={"X-Internal-Key": "test-dynamic-llm-internal-key"},
        json={
            "question_content": "Tính đạo hàm x^2",
            "student_answer": "x",
            "correct_answer": "2x",
            "llm_config": {
                "provider": "gemini",
                "model": "gemini-2.5-pro",
                "api_key": "AIzaDynamicGeminiKey1234567890",
            },
        },
    )
    assert exp_res.status_code == 200
    assert "gemini-2.5-pro" in exp_res.json()["explanation"]
    assert "generativelanguage.googleapis.com" in recorded_calls[-1]["url"]
    assert recorded_calls[-1]["headers"]["Authorization"] == "Bearer AIzaDynamicGeminiKey1234567890"

    # C. /chat/roadmap-analyze KHÔNG gửi llm_config -> fallback sạch về .env, không bị rò ContextVar từ request trước
    rm_res = client.post(
        "/chat/roadmap-analyze",
        headers={"X-Internal-Key": "test-dynamic-llm-internal-key"},
        json={
            "lop_dang_hoc": 12,
            "so_phut_hoc_moi_ngay": 60,
            "days_until_exam": 45,
            "average_mastery": 0.45,
            "weak_topics": [{"ten_chu_de": "Hàm số", "mastery_ratio": 0.35, "cap_do": "yeu"}],
        },
    )
    assert rm_res.status_code == 200
    assert recorded_calls[-1]["headers"]["Authorization"] == "Bearer AIzaEnvFallbackKey1234567890"
    assert recorded_calls[-1]["json"]["model"] == "gemini-2.5-flash"


def test_openai_multimodal_reranker_and_secret_redaction(monkeypatch):
    secret_openai = "sk-super-secret-leak-test-9999999999"
    secret_gemini = "AIzaSuperSecretGeminiLeakTest999999"

    # 1. LlmRuntimeConfig.__repr__ ẩn api_key
    cfg = llm.normalize_llm_runtime_config("openai", "gpt-4o", secret_openai)
    assert cfg is not None
    assert secret_openai not in repr(cfg)

    # 2. OpenAI multimodal + reranker sử dụng đúng OpenAI endpoint & không append Gemini models
    seen: List[Dict[str, Any]] = []

    def fake_ok_post(url, headers=None, json=None, timeout=None, stream=False):
        seen.append({"url": url, "headers": dict(headers or {}), "json": json})
        if "ranking" in str(json.get("messages", [])):
            return _FakeResponse(200, body={"choices": [{"message": {"content": '{"ranking": [1, 0]}'}}]})
        return _FakeResponse(
            200,
            body={
                "model": json["model"],
                "choices": [{"message": {"content": "Phân tích ảnh bằng OpenAI Vision."}}],
                "usage": {"prompt_tokens": 30, "completion_tokens": 12, "total_tokens": 42},
            },
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_ok_post)
    with llm.use_llm_config(cfg):
        text, sources, used_model = llm.generate_multimodal_answer(
            "Giải bài trong ảnh",
            image_base64="AAAA",
            image_mime="image/png",
            use_google_search=True,
        )
        assert text == "Phân tích ảnh bằng OpenAI Vision."
        assert sources == []
        assert used_model == "gpt-4o"
        assert seen[0]["url"] == "https://api.openai.com/v1/chat/completions"
        assert isinstance(seen[0]["json"]["messages"][-1]["content"], list)

        order = reranker._rerank_via_llm(
            "hàm số",
            [{"text": "Đoạn A"}, {"text": "Đoạn B"}],
            timeout_seconds=2.0,
        )
        assert order == [1, 0]
        assert seen[1]["url"] == "https://api.openai.com/v1/chat/completions"
        assert seen[1]["json"]["model"] == "gpt-4o"

    # 3. Nếu upstream trả lỗi chứa cleartext API key -> redact tuyệt đối trong HTTP 500 & SSE error
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-dynamic-llm-internal-key")

    def fake_fail_post(url, headers=None, json=None, timeout=None, stream=False):
        return _FakeResponse(
            401,
            body={"error": {"message": f"Incorrect API key provided: {secret_gemini} at {url}"}},
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_fail_post)
    client = TestClient(app)

    fail_http = client.post(
        "/chat/test-llm",
        headers={"X-Internal-Key": "test-dynamic-llm-internal-key"},
        json={"llm_config": {"provider": "gemini", "model": "gemini-2.5-flash", "api_key": secret_gemini}},
    )
    assert fail_http.status_code == 500
    assert secret_gemini not in fail_http.text
    assert "[REDACTED]" in fail_http.text

    # SSE stream lỗi auth -> event: error không bao giờ chứa cleartext key
    rag_service._RAG_CACHE.clear()
    monkeypatch.setattr(rag_service, "retrieve", lambda *args, **kwargs: [])
    fail_sse = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-dynamic-llm-internal-key"},
        json={
            "question": "Câu hỏi bất kỳ kiểm tra ẩn khóa lỗi SSE",
            "allow_external": True,
            "llm_config": {"provider": "gemini", "model": "gemini-2.5-flash", "api_key": secret_gemini},
        },
    )
    assert secret_gemini not in fail_sse.text
