# app/chat/chat_service.py
"""
Xử lý hội thoại thông minh Astrapeidia:
- Hiểu ngôn ngữ tự nhiên (viết lại truy vấn khi cần).
- Hỗ trợ hỏi bằng hình ảnh (đề bài, đồ thị, sơ đồ) và âm thanh (ghi âm giọng nói / luyện nói Tiếng Anh).
- Trả về đầy đủ nguồn nội bộ, nguồn giáo dục chính thống bên ngoài và cảnh báo độ chính xác nếu nguồn ngoài không chính thống.
"""

import re
from typing import Dict, List, Optional

from ..core.llm import generate_answer, generate_multimodal_answer
from ..rag.rag_service import answer_question_detailed, _classify_external_sources

GREETING = re.compile(r"^\s*(xin chào|chào|hello|hi|hey|alo|chào bạn|chào gia sư)[\s!.,?]*$", re.I)
FOLLOWUP = re.compile(r"\b(nó|cái đó|cái này|đó|này|vậy|thế|còn|tiếp|ở trên|phía trên|ví dụ khác|giải thích thêm)\b", re.I)

REWRITE_PROMPT = """Viết lại câu hỏi mới nhất thành MỘT câu hỏi độc lập (đầy đủ chủ ngữ), dựa vào lịch sử hội thoại.
Giữ nguyên ngôn ngữ tiếng Việt, không thêm thông tin mới, không giải thích. Chỉ trả về câu hỏi đã viết lại.

LỊCH SỬ:
{history}

CÂU HỎI MỚI: {question}

CÂU HỎI ĐỘC LẬP:"""


def _fmt(history: List[Dict]) -> str:
    return "\n".join(
        f"{'Học sinh' if h['role'] == 'user' else 'Trợ lý'}: {h['content'][:350]}"
        for h in history[-6:]
    )


def rewrite_if_needed(question: str, history: List[Dict]) -> str:
    if not history or not (len(question.split()) <= 8 or FOLLOWUP.search(question)):
        return question
    try:
        out = generate_answer(REWRITE_PROMPT.format(history=_fmt(history), question=question), temperature=0.0, max_tokens=120)
        return out.strip().strip('"') or question
    except Exception:
        return question


def handle_chat(
    question: str,
    history: List[Dict],
    top_k: int,
    filters: Dict,
    context_hint: str = "",
    is_exam_mode: bool = False,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
    audio_base64: Optional[str] = None,
    audio_mime: Optional[str] = None,
    allow_external: bool = True,
) -> Dict:
    has_media = bool(image_base64 or audio_base64)

    if not has_media and GREETING.match(question or ""):
        return {
            "answer": "Chào bạn! Mình là Trợ lý học tập Astrapeidia. Bạn có thể nhắn tin, tải ảnh bài tập hoặc ghi âm giọng nói (kể cả luyện nói Tiếng Anh) để mình hỗ trợ ngay nhé!",
            "confidence_score": 1.0,
            "grounded": True,
            "citations": [],
            "external_sources": [],
            "source_tier": "internal_rag",
            "accuracy_warning": None,
            "rewritten_query": question,
        }

    # Nhánh đa phương thức: xử lý hình ảnh / âm thanh trực tiếp bằng Gemini 4 Hydrogen (1 lượt gọi siêu nhanh)
    if has_media:
        media_hint = []
        if image_base64:
            media_hint.append("Học sinh vừa gửi kèm HÌNH ẢNH (đề bài, bảng biến thiên, đồ thị hoặc ghi chú). Hãy đọc kỹ nội dung trong ảnh và giải thích rõ ràng từng bước bằng tiếng Việt, dùng LaTeX cho công thức.")
        if audio_base64:
            media_hint.append("Học sinh vừa gửi kèm ÂM THANH (câu hỏi bằng giọng nói hoặc bài luyện nói Tiếng Anh). Hãy lắng nghe, chép lại ngắn gọn ý học sinh nói, sau đó giải đáp chi tiết (nếu là Tiếng Anh, hãy nhận xét phát âm/ngữ pháp và gợi ý cách diễn đạt tự nhiên hơn).")
        exam_guard = (
            "\nCHẾ ĐỘ PHÒNG THI: TUYỆT ĐỐI KHÔNG đưa đáp án cuối cùng; chỉ hướng dẫn phương pháp."
            if is_exam_mode
            else ""
        )
        prompt = (
            "Bạn là Trợ lý AI học tập Astrapeidia cho học sinh THPT.\n"
            + "\n".join(media_hint)
            + (f"\nNgữ cảnh bài học: {context_hint}" if context_hint else "")
            + exam_guard
            + f"\nYêu cầu kèm theo của học sinh: {question or 'Hãy phân tích và giải giúp mình nội dung đính kèm này.'}"
        )
        ans, raw_sources, _ = generate_multimodal_answer(
            prompt,
            image_base64=image_base64,
            image_mime=image_mime,
            audio_base64=audio_base64,
            audio_mime=audio_mime,
            use_google_search=allow_external,
            temperature=0.2,
        )
        ext_sources, tier, warning = _classify_external_sources(raw_sources) if raw_sources else ([], "internal_rag", None)
        return {
            "answer": ans,
            "confidence_score": 0.9,
            "grounded": True,
            "citations": [],
            "external_sources": ext_sources,
            "source_tier": tier,
            "accuracy_warning": warning,
            "rewritten_query": question,
        }

    q = rewrite_if_needed(question, [h for h in history if h.get("role") == "user"])
    extra = f"\nNgữ cảnh bài đang học: {context_hint}\n" if context_hint else ""
    res = answer_question_detailed(
        q,
        top_k=min(top_k, 4),
        extra_instruction=extra,
        is_exam_mode=is_exam_mode,
        allow_external=allow_external,
        **filters,
    )
    used = res.get("used_chunks") or []
    cites = [
        {
            "ma_tai_lieu": u["ma_tai_lieu"],
            "ten_tai_lieu": u.get("ten_tai_lieu", ""),
            "thu_tu_doan": u.get("thu_tu_doan"),
            "chunk_id": u.get("id"),
            "rag_version": u.get("rag_version"),
            "checksum": u.get("checksum"),
            "diem": round(u["score"], 3),
            "trich_doan": u["text"][:240],
        }
        for u in used
    ]
    return {
        "answer": res["answer"],
        "confidence_score": res.get("confidence_score", 0.0),
        "grounded": bool(res.get("grounded")),
        "citations": cites,
        "external_sources": res.get("external_sources") or [],
        "source_tier": res.get("source_tier", "internal_rag"),
        "accuracy_warning": res.get("accuracy_warning"),
        "rewritten_query": q,
    }
