"""Kiểm thử Đợt 1 (F-08): Nhận diện môn học động từ bảng `mon_hoc` trên PostgreSQL trong multimodal chat."""

import sys
from pathlib import Path
from typing import Any, Dict, List

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from app.chat import chat_service
from app.core import llm
from app.rag import rag_service


class _FakeResp:
    def __init__(self, json_body: Any):
        self.status_code = 200
        self._json_body = json_body
        self.text = ""

    def json(self):
        return self._json_body


def test_normalize_detected_subject_recognizes_dynamic_mon_hoc_and_gdpt2018_aliases(monkeypatch):
    """Nhận diện chính xác môn mới do QTND tạo trong `mon_hoc` theo cả mã `ma_mon` lẫn tên tiếng Việt có/không dấu."""
    chat_service.reset_dynamic_subject_cache()
    monkeypatch.setattr(
        chat_service,
        "_fetch_published_subjects_from_db",
        lambda: [
            ("TOAN", "Toán học"),
            ("TIN_HOC", "Tin học THPT"),
            ("GDKTPL", "Giáo dục Kinh tế và Pháp luật"),
            ("ROBOTICS_12", "Khoa học Robotics 12"),
            ("AM_NHAC", "Môn Âm nhạc THPT"),
        ],
    )

    # Môn mới tạo động: khớp theo mã viết hoa/thường, dấu gạch nối và tên tiếng Việt có dấu / không dấu
    assert chat_service._normalize_detected_subject("ROBOTICS_12") == "ROBOTICS_12"
    assert chat_service._normalize_detected_subject("robotics_12") == "ROBOTICS_12"
    assert chat_service._normalize_detected_subject("Khoa học Robotics 12") == "ROBOTICS_12"
    assert chat_service._normalize_detected_subject("khoa hoc robotics 12") == "ROBOTICS_12"
    assert chat_service._normalize_detected_subject("Âm nhạc THPT") == "AM_NHAC"
    assert chat_service._normalize_detected_subject("Môn Âm nhạc THPT") == "AM_NHAC"

    # Môn GDPT 2018 mở rộng ngoài 7 môn cũ
    assert chat_service._normalize_detected_subject("Tin học") == "TIN_HOC"
    assert chat_service._normalize_detected_subject("Giáo dục kinh tế và pháp luật") == "GDKTPL"
    assert chat_service._normalize_detected_subject("Ngữ văn") == "NGU_VAN"
    assert chat_service._normalize_detected_subject("Công nghệ") == "CONG_NGHE"

    # Prompt Bước 1 phải tự động liệt kê các môn động từ DB
    prompt = chat_service._build_media_extract_system_prompt()
    assert '"ROBOTICS_12"' in prompt
    assert '"AM_NHAC"' in prompt
    assert '"TIN_HOC"' in prompt

    # Từ chối mã bịa / không hợp lệ
    assert chat_service._normalize_detected_subject("MON_BIA_KHONG_TON_TAI") is None
    assert chat_service._normalize_detected_subject("null") is None
    assert chat_service._normalize_detected_subject("") is None
    assert chat_service._normalize_detected_subject(None) is None


def test_normalize_detected_subject_falls_back_gracefully_when_db_unavailable(monkeypatch):
    """Khi DB tạm không truy cập được, vẫn hỗ trợ đủ 11 môn chuẩn GDPT 2018 và không crash."""
    chat_service.reset_dynamic_subject_cache()
    monkeypatch.setattr(chat_service, "_fetch_published_subjects_from_db", lambda: None)

    assert chat_service._normalize_detected_subject("toán học") == "TOAN"
    assert chat_service._normalize_detected_subject("ngữ văn") == "NGU_VAN"
    assert chat_service._normalize_detected_subject("tin học") == "TIN_HOC"
    assert chat_service._normalize_detected_subject("ktpl") == "GDKTPL"
    assert chat_service._normalize_detected_subject("công nghệ") == "CONG_NGHE"
    assert chat_service._normalize_detected_subject("INVALID_RANDOM_XYZ") is None


def test_multimodal_handle_chat_routes_dynamic_subject_filter_to_rag(monkeypatch):
    """Luồng ảnh đa phương thức nhận diện môn động từ `mon_hoc` và truyền đúng `ma_mon` vào RAG retrieve."""
    rag_service._RAG_CACHE.clear()
    chat_service.reset_dynamic_subject_cache()
    monkeypatch.setenv("LLM_API_KEY", "test-key-1234567890")
    monkeypatch.setenv("LLM_MODEL", "gemini-2.5-flash")
    monkeypatch.setattr(
        chat_service,
        "_fetch_published_subjects_from_db",
        lambda: [("TIN_HOC_NC", "Tin học nâng cao")],
    )

    sample_chunk = {
        "id": 901,
        "ma_tai_lieu": "TL_TIN_NC_01",
        "ten_tai_lieu": "Chuyên đề Thuật toán Tin học nâng cao",
        "ma_mon": "TIN_HOC_NC",
        "ma_chu_de": "CD_TIN_NC_DP",
        "thu_tu_doan": 0,
        "score": 0.91,
        "text": "Quy hoạch động tối ưu bài toán con gối nhau theo công thức truy hồi.",
        "muc_truy_cap": "free",
    }

    retrieve_calls: List[Dict[str, Any]] = []

    def fake_retrieve(q, top_k=3, **filters):
        retrieve_calls.append({"q": q, "filters": dict(filters)})
        return [sample_chunk]

    monkeypatch.setattr(rag_service, "retrieve", fake_retrieve)
    monkeypatch.setattr(rag_service, "_verify_live_chunks", lambda chunks, tiers: list(chunks))

    def fake_post(url, headers=None, json=None, timeout=None, stream=False):
        if ":generateContent" in url:
            return _FakeResp(
                {
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": '{"extracted_text":"Thiết kế thuật toán quy hoạch động tìm dãy con tăng dài nhất.","visual_context":"","detected_subject":"Tin học nâng cao","topic_keywords":["quy hoạch động","LIS"],"needs_visual_reasoning":false,"is_english_speaking":false}'
                                    }
                                ]
                            }
                        }
                    ],
                    "usageMetadata": {"promptTokenCount": 50, "candidatesTokenCount": 25, "totalTokenCount": 75},
                }
            )
        return _FakeResp(
            {
                "model": "gemini-2.5-flash",
                "choices": [{"message": {"content": "Theo tài liệu [1], định nghĩa $dp[i]$ là độ dài dãy con tăng dài nhất kết thúc tại $i$."}}],
                "usage": {"prompt_tokens": 90, "completion_tokens": 30, "total_tokens": 120},
            }
        )

    monkeypatch.setattr(llm._HTTP_SESSION, "post", fake_post)

    res = chat_service.handle_chat(
        question="Giải bài trong ảnh",
        history=[],
        top_k=3,
        filters={"access_tier": "free"},
        image_base64="data:image/jpeg;base64,/9j/4AAQ",
        image_mime="image/jpeg",
    )

    assert len(retrieve_calls) == 1
    assert retrieve_calls[0]["filters"]["ma_mon"] == "TIN_HOC_NC"
    assert res["detected_subject"] == "TIN_HOC_NC"
    assert res["grounded"] is True
