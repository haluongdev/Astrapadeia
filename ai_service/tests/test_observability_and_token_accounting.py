"""Kiểm thử Mục 3.2: Token Accounting, Latency Breakdown, ContextVar Streaming Safety & Tích hợp Mục 3.1."""

import json
import sys
from pathlib import Path
from typing import Any, Dict, List

import pytest
from fastapi.testclient import TestClient

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from app.chat import chat_service
from app.core import llm
from app.main import app
from app.rag import rag_service, reranker
from eval.runner import _extract_optional_observability
from eval.schemas import EvalCase


class _FakeHttpResponse:
    def __init__(
        self,
        status_code: int = 200,
        json_body: Any = None,
        text_body: str = "",
        lines: List[str] | None = None,
    ):
        self.status_code = status_code
        self._json_body = json_body
        self.text = text_body or (json.dumps(json_body) if json_body is not None else "")
        self._lines = lines or []
        self.encoding = "utf-8"
        self.closed = False

    def json(self):
        return self._json_body

    def iter_lines(self, decode_unicode: bool = True):
        for line in self._lines:
            yield line

    def close(self):
        self.closed = True


def _parse_sse(raw: str):
    events = []
    for block in raw.strip().split("\n\n"):
        ev = "message"
        data_lines = []
        for line in block.splitlines():
            if line.startswith("event:"):
                ev = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if data_lines:
            events.append((ev, json.loads("\n".join(data_lines))))
    return events


def test_generate_answer_and_reranker_accumulate_multi_step_tokens(monkeypatch):
    """Kiểm tra cộng dồn đầy đủ prompt/completion/total tokens qua 3 bước: rewrite + rerank + generation."""
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("LLM_API_KEY", "test-key-1234567890")
    monkeypatch.setenv("LLM_MODEL", "gemini-2.5-flash")
    monkeypatch.setenv("USE_RERANKER", "true")
    monkeypatch.setenv("RERANKER_PROVIDER", "llm")

    chunks = [
        {
            "id": 101,
            "ma_tai_lieu": "TL_TOAN12_1",
            "ten_tai_lieu": "SGK Toán 12",
            "thu_tu_doan": 0,
            "score": 0.88,
            "text": "Hàm số đồng biến trên K khi đạo hàm $f'(x) \\ge 0$ với mọi $x \\in K$.",
            "muc_truy_cap": "free",
        },
        {
            "id": 102,
            "ma_tai_lieu": "TL_TOAN12_2",
            "ten_tai_lieu": "SGK Toán 12",
            "thu_tu_doan": 1,
            "score": 0.72,
            "text": "Định lý cực trị hàm số bậc ba và đạo hàm cấp hai $f''(x_0)$.",
            "muc_truy_cap": "free",
        },
    ]

    monkeypatch.setattr(rag_service, "embed_texts", lambda texts, is_query=True: [[1.0, 0.0]])
    monkeypatch.setattr(rag_service, "search_similar_chunks", lambda *a, **kw: list(chunks))
    monkeypatch.setattr(rag_service, "keyword_search", lambda *a, **kw: list(chunks))
    monkeypatch.setattr(rag_service, "current_chunks", lambda cs, **kw: list(cs))

    call_log: List[Dict[str, Any]] = []

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        call_log.append(json)
        sys_msg = (json.get("messages") or [{}])[0].get("content", "")
        if "Viết lại câu hỏi mới nhất" in sys_msg:
            return _FakeHttpResponse(
                200,
                {
                    "model": "gemini-2.5-flash",
                    "choices": [{"message": {"content": "Điều kiện để hàm số đồng biến trên khoảng K là gì?"}}],
                    "usage": {"prompt_tokens": 40, "completion_tokens": 12, "total_tokens": 52},
                },
            )
        if "chấm điểm xếp hạng lại" in sys_msg:
            return _FakeHttpResponse(
                200,
                {
                    "model": "gemini-2.5-flash",
                    "choices": [{"message": {"content": '{"ranking": [0, 1]}'}}],
                    "usage": {"prompt_tokens": 80, "completion_tokens": 10, "total_tokens": 90},
                },
            )
        return _FakeHttpResponse(
            200,
            {
                "model": "gemini-2.5-flash",
                "choices": [{"message": {"content": "Hàm số đồng biến trên $K$ khi $f'(x) \\ge 0$ [1]."}}],
                "usage": {"prompt_tokens": 220, "completion_tokens": 45, "total_tokens": 265},
            },
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    res = chat_service.handle_chat(
        question="Còn điều kiện của nó thì sao?",
        history=[{"role": "user", "content": "Hàm số đồng biến trên khoảng K là gì?"}],
        top_k=2,
        filters={"ma_mon": "TOAN", "access_tier": "free"},
        allow_external=False,
    )

    assert len(call_log) == 3
    assert res["grounded"] is True
    assert res["cache_hit"] is False
    assert res["model_used"] == "gemini-2.5-flash"
    assert res["usage"] is not None
    assert res["usage"]["prompt_tokens"] == 340
    assert res["usage"]["completion_tokens"] == 67
    assert res["usage"]["total_tokens"] == 407
    assert set(res["usage"]["by_step"].keys()) == {"rewrite", "rerank", "generation"}
    assert res["usage"]["by_step"]["rewrite"]["total_tokens"] == 52
    assert res["usage"]["by_step"]["rerank"]["total_tokens"] == 90
    assert res["usage"]["by_step"]["generation"]["total_tokens"] == 265
    assert isinstance(res["top_scores"], list) and len(res["top_scores"]) >= 1
    lb = res["latency_breakdown"]
    for key in ("rewrite_ms", "retrieve_ms", "rerank_ms", "llm_ms", "total_ms"):
        assert key in lb and isinstance(lb[key], int) and lb[key] >= 0

    # Kiểm tra nối sang Mục 3.1 `_extract_optional_observability`
    obs = _extract_optional_observability(res)
    assert obs["prompt_tokens"] == 340
    assert obs["completion_tokens"] == 67
    assert obs["total_tokens"] == 407
    assert obs["cache_hit"] is False
    assert isinstance(obs["latency_breakdown"], dict)


def test_stream_answer_captures_usage_chunk_and_retries_without_stream_options_on_400(monkeypatch):
    """Kiểm tra `stream_options.include_usage`, đọc chunk cuối `choices: []` và tự retry khi provider trả 400."""
    monkeypatch.setenv("LLM_API_KEY", "test-key-1234567890")
    monkeypatch.setenv("LLM_MODEL", "custom-openai-model")

    seen_payloads: List[Dict[str, Any]] = []

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        seen_payloads.append(dict(json))
        if "stream_options" in json:
            return _FakeHttpResponse(
                400,
                {"error": {"message": "Unknown parameter: stream_options"}},
            )
        return _FakeHttpResponse(
            200,
            lines=[
                'data: {"model":"custom-openai-model","choices":[{"delta":{"content":"Xin chào "}}]}',
                'data: {"model":"custom-openai-model","choices":[{"delta":{"content":"THPT [1]."}}]}',
                'data: {"model":"custom-openai-model","choices":[],"usage":{"prompt_tokens":111,"completion_tokens":29,"total_tokens":140}}',
                "data: [DONE]",
            ],
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    with llm.track_llm_usage() as acc:
        chunks = list(llm.stream_answer("Hỏi nhanh", fallback_models=[]))

    assert "".join(chunks) == "Xin chào THPT [1]."
    assert len(seen_payloads) == 2
    assert seen_payloads[0].get("stream_options") == {"include_usage": True}
    assert "stream_options" not in seen_payloads[1]
    assert acc.to_dict() == {
        "prompt_tokens": 111,
        "completion_tokens": 29,
        "total_tokens": 140,
        "by_step": {
            "generation": {
                "prompt_tokens": 111,
                "completion_tokens": 29,
                "total_tokens": 140,
                "calls": 1,
            }
        },
    }


def test_external_fallback_gemini_google_search_captures_usage_metadata(monkeypatch):
    """Đảm bảo `answer_external_fallback()` (Tier 2/3 Gemini Grounding) đọc & cộng dồn `usageMetadata`."""
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("LLM_API_KEY", "test-key-1234567890")
    monkeypatch.setenv("LLM_MODEL", "gemini-2.5-flash")

    monkeypatch.setattr(rag_service, "retrieve", lambda *a, **kw: [])

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        assert ":generateContent" in url
        assert json.get("tools") == [{"google_search": {}}]
        return _FakeHttpResponse(
            200,
            {
                "candidates": [
                    {
                        "content": {"parts": [{"text": "Theo Khan Academy, đạo hàm của $\\sin x$ là $\\cos x$."}]},
                        "groundingMetadata": {
                            "groundingChunks": [
                                {"web": {"title": "Khan Academy Calculus", "uri": "https://www.khanacademy.org/math/calculus"}}
                            ]
                        },
                    }
                ],
                "usageMetadata": {
                    "promptTokenCount": 95,
                    "candidatesTokenCount": 35,
                    "thoughtsTokenCount": 15,
                    "totalTokenCount": 145,
                },
            },
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    res = chat_service.handle_chat(
        question="Đạo hàm của sin x là gì?",
        history=[],
        top_k=3,
        filters={"ma_mon": "TOAN", "access_tier": "free"},
        allow_external=True,
    )

    assert res["source_tier"] == "official_edu"
    assert res["grounded"] is False
    assert res["model_used"] == "gemini-2.5-flash"
    assert res["usage"]["prompt_tokens"] == 95
    assert res["usage"]["completion_tokens"] == 50  # 35 candidates + 15 thoughts
    assert res["usage"]["total_tokens"] == 145
    assert "external_fallback" in res["usage"]["by_step"]


def test_chat_stream_endpoint_emits_telemetry_and_cleans_contextvar_on_disconnect(monkeypatch):
    """Kiểm tra SSE `/chat/stream` trả telemetry trong `done` và dọn sạch ContextVar khi client ngắt giữa chừng."""
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("AI_INTERNAL_KEY", "test-obs-key")
    monkeypatch.setenv("LLM_API_KEY", "test-key-1234567890")
    monkeypatch.setenv("LLM_MODEL", "gemini-2.5-flash")

    sample_chunk = {
        "id": 901,
        "ma_tai_lieu": "TL_HOA12",
        "ten_tai_lieu": "SGK Hóa học 12",
        "thu_tu_doan": 0,
        "score": 0.91,
        "text": "Ester được tạo thành khi thay nhóm OH ở nhóm carboxyl bằng nhóm OR'.",
        "muc_truy_cap": "free",
    }
    monkeypatch.setattr(rag_service, "retrieve", lambda *a, **kw: [sample_chunk])
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        return _FakeHttpResponse(
            200,
            lines=[
                'data: {"model":"gemini-2.5-flash","choices":[{"delta":{"content":"Ester là hợp chất hữu cơ "}}]}',
                'data: {"model":"gemini-2.5-flash","choices":[{"delta":{"content":"tạo từ carboxylic acid và alcohol [1]."}}]}',
                'data: {"model":"gemini-2.5-flash","choices":[],"usage":{"prompt_tokens":150,"completion_tokens":30,"total_tokens":180}}',
                "data: [DONE]",
            ],
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    # 1. Full stream qua FastAPI TestClient (đi qua Starlette StreamingResponse threadpool)
    client = TestClient(app)
    resp = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-obs-key"},
        json={"question": "Ester là gì?", "ma_mon": "HOA_HOC"},
    )
    assert resp.status_code == 200
    events = _parse_sse(resp.text)
    done_ev = [p for n, p in events if n == "done"][-1]
    assert done_ev["usage"]["prompt_tokens"] == 150
    assert done_ev["usage"]["completion_tokens"] == 30
    assert done_ev["usage"]["total_tokens"] == 180
    assert done_ev["model_used"] == "gemini-2.5-flash"
    assert done_ev["cache_hit"] is False
    assert done_ev["top_scores"] == [0.91]
    assert "llm_ms" in done_ev["latency_breakdown"]
    assert llm.get_active_usage_accumulator() is None

    # 2. Lần gọi thứ 2 -> cache_hit = True, usage.total_tokens = 0 (không tốn token LLM)
    resp2 = client.post(
        "/chat/stream",
        headers={"X-Internal-Key": "test-obs-key"},
        json={"question": "Ester là gì?", "ma_mon": "HOA_HOC"},
    )
    events2 = _parse_sse(resp2.text)
    done_ev2 = [p for n, p in events2 if n == "done"][-1]
    assert done_ev2["cache_hit"] is True
    assert done_ev2["usage"]["prompt_tokens"] == 0
    assert done_ev2["usage"]["completion_tokens"] == 0
    assert done_ev2["usage"]["total_tokens"] == 0
    assert done_ev2["latency_breakdown"]["llm_ms"] == 0

    # 3. Client ngắt kết nối giữa chừng (GeneratorExit) -> không rò rỉ ContextVar
    rag_service._RAG_CACHE.clear()
    gen = chat_service.handle_chat_stream(
        question="Ester là gì?",
        history=[],
        top_k=3,
        filters={"ma_mon": "HOA_HOC", "access_tier": "free"},
        allow_external=False,
    )
    ev1, _ = next(gen)
    assert ev1 == "citations"
    assert llm.get_active_usage_accumulator() is None
    ev2, _ = next(gen)
    assert ev2 == "delta"
    gen.close()  # Ném GeneratorExit
    assert llm.get_active_usage_accumulator() is None


def test_failsafe_when_provider_omits_usage_and_eval_case_accepts_needs_curation(monkeypatch):
    """Nếu provider không trả usage -> `usage` là None (không crash), và `EvalCase` hỗ trợ `needs_curation`."""
    rag_service._RAG_CACHE.clear()
    monkeypatch.setenv("LLM_API_KEY", "test-key-1234567890")
    monkeypatch.setattr(
        rag_service,
        "retrieve",
        lambda *a, **kw: [
            {
                "id": 999,
                "ma_tai_lieu": "TL_DEMO",
                "ten_tai_lieu": "SGK Demo",
                "thu_tu_doan": 0,
                "score": 0.85,
                "text": "Định luật bảo toàn năng lượng khẳng định năng lượng không tự sinh ra hay mất đi.",
                "muc_truy_cap": "free",
            }
        ],
    )
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))
    monkeypatch.setattr(
        llm._HTTP_SESSION,
        "post",
        lambda *a, **kw: _FakeHttpResponse(
            200,
            {"choices": [{"message": {"content": "Năng lượng được bảo toàn [1]."}}]},
        ),
    )

    res = chat_service.handle_chat(
        question="Định luật bảo toàn năng lượng là gì?",
        history=[],
        top_k=3,
        filters={"access_tier": "free"},
        allow_external=False,
    )
    assert res["usage"] is None
    assert res["grounded"] is True

    exported_case = EvalCase.model_validate(
        {
            "id": "FB_42",
            "category": "in_domain_latex",
            "corpus_scope": "extended",
            "subject": "TOAN",
            "question": "Tìm cực trị của $y = x^3 - 3x$",
            "expected_doc_ids": ["TL_TOAN12_CT"],
            "expected_facts": [],
            "reference_answer": "",
            "require_latex": True,
            "needs_curation": True,
        }
    )
    assert exported_case.needs_curation is True
    assert exported_case.expected_doc_ids == ["TL_TOAN12_CT"]
