import json
from typing import Any, Dict, Iterator, List, Literal, Optional
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from .chat_service import handle_chat, handle_chat_stream
from ..core.llm import generate_answer

router = APIRouter()


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str = Field(default="", max_length=2000)
    history: List[Turn] = []          # PHP gửi ~6-10 tin gần nhất từ tin_nhan_ai
    top_k: int = Field(default=3, ge=1, le=8)
    ma_mon: Optional[str] = None
    ma_chu_de: Optional[str] = None
    khoi_lop: Optional[int] = None
    context_hint: str = ""            # vd: nội dung câu hỏi/bài học đang mở
    is_exam_mode: bool = False
    image_base64: Optional[str] = None
    image_mime: Optional[str] = None
    audio_base64: Optional[str] = None
    audio_mime: Optional[str] = None
    allow_external: bool = True
    access_tier: Literal["public", "free", "vip"] = "free"
    student_profile: Optional[Dict[str, Any]] = None
    hint_level: Optional[Literal[1, 2, 3]] = None


class RoadmapAnalyzeRequest(BaseModel):
    lop_dang_hoc: int = 12
    so_phut_hoc_moi_ngay: int = 60
    days_until_exam: int = 90
    average_mastery: float = 0.0
    weak_topics: List[Dict[str, Any]] = []


class ExplainMistakeRequest(BaseModel):
    question_content: str = Field(min_length=1, max_length=2000)
    student_answer: str = ""
    correct_answer: str = ""
    official_explanation: str = ""
    subject_name: str = ""
    topic_name: str = ""


@router.post("")
def chat(p: ChatRequest):
    if not (p.question.strip() or p.image_base64 or p.audio_base64):
        raise HTTPException(422, "Vui lòng nhập câu hỏi hoặc đính kèm hình ảnh/âm thanh.")
    try:
        f = {k: v for k, v in {"ma_mon": p.ma_mon, "ma_chu_de": p.ma_chu_de, "khoi_lop": p.khoi_lop}.items() if v}
        f["access_tier"] = p.access_tier
        return handle_chat(
            p.question,
            [t.model_dump() for t in p.history],
            p.top_k,
            f,
            p.context_hint,
            p.is_exam_mode,
            image_base64=p.image_base64,
            image_mime=p.image_mime,
            audio_base64=p.audio_base64,
            audio_mime=p.audio_mime,
            allow_external=p.allow_external,
            student_profile=p.student_profile,
            hint_level=p.hint_level,
        )
    except Exception as e:
        raise HTTPException(500, f"AI service error: {e}")


def _format_sse_event(event_name: str, data: Dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/stream")
def chat_stream(p: ChatRequest):
    if not (p.question.strip() or p.image_base64 or p.audio_base64):
        raise HTTPException(422, "Vui lòng nhập câu hỏi hoặc đính kèm hình ảnh/âm thanh.")

    filters = {k: v for k, v in {"ma_mon": p.ma_mon, "ma_chu_de": p.ma_chu_de, "khoi_lop": p.khoi_lop}.items() if v}
    filters["access_tier"] = p.access_tier
    history_dicts = [t.model_dump() for t in p.history]

    def event_generator() -> Iterator[str]:
        try:
            for event_name, payload in handle_chat_stream(
                p.question,
                history_dicts,
                p.top_k,
                filters,
                p.context_hint,
                p.is_exam_mode,
                image_base64=p.image_base64,
                image_mime=p.image_mime,
                audio_base64=p.audio_base64,
                audio_mime=p.audio_mime,
                allow_external=p.allow_external,
                student_profile=p.student_profile,
                hint_level=p.hint_level,
            ):
                yield _format_sse_event(event_name, payload)
        except Exception as exc:
            yield _format_sse_event(
                "error",
                {"message": f"AI stream error: {exc}", "code": "AI_STREAM_ERROR"},
            )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream; charset=utf-8",
        headers={
            "Cache-Control": "no-cache, no-store",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/explain-mistake")
def explain_mistake(p: ExplainMistakeRequest):
    """Giải thích chi tiết vì sao học sinh làm sai và hướng dẫn phương pháp đúng."""
    prompt = f"""Bạn là gia sư AI môn {p.subject_name or 'THPT'} (chủ đề: {p.topic_name or 'Tổng hợp'}).
Học sinh vừa làm sai câu hỏi sau:
ĐỀ BÀI: {p.question_content}
ĐÁP ÁN HỌC SINH CHỌN: {p.student_answer or '(Bỏ trống)'}
ĐÁP ÁN ĐÚNG: {p.correct_answer}
LỜI GIẢI THAM KHẢO: {p.official_explanation}

Hãy giải thích ngắn gọn, rõ ràng bằng tiếng Việt (dùng LaTeX $...$ nếu có công thức):
1. Vì sao đáp án học sinh chọn chưa đúng (lỗi sai thường gặp).
2. Cách giải từng bước để ra đáp án đúng.
3. Một mẹo ghi nhớ nhanh tránh lặp lại lỗi này."""
    try:
        explanation = generate_answer(prompt, temperature=0.2)
        return {"explanation": explanation}
    except Exception as e:
        raise HTTPException(500, f"Explain mistake error: {e}")


@router.post("/roadmap-analyze")
def roadmap_analyze(p: RoadmapAnalyzeRequest):
    """Phân tích ngắn gọn điểm yếu & lý do đề xuất lộ trình học tập bằng LLM."""
    topics_txt = "\n".join(
        f"- {t.get('ten_chu_de', t.get('ma_chu_de', ''))}: thành thạo {round(float(t.get('mastery_ratio', 0)) * 100)}%, cấp độ {t.get('cap_do', 'yeu')}"
        for t in p.weak_topics[:6]
    ) or "- Chưa có dữ liệu làm bài chi tiết."
    prompt = f"""Bạn là cố vấn học tập AI cho học sinh lớp {p.lop_dang_hoc} ôn thi tốt nghiệp THPT.
Thông số hiện tại: thời gian còn {p.days_until_exam} ngày, học {p.so_phut_hoc_moi_ngay} phút/ngày, độ thành thạo trung bình {round(p.average_mastery * 100)}%.
Các chủ đề ưu tiên:
{topics_txt}

Hãy viết 1 đoạn nhận xét tổng quan ngắn gọn (3-4 câu tiếng Việt, tích cực, thực tế) nêu rõ chiến lược học theo 3 chặng (lấy gốc Nhận biết -> rèn Thông hiểu -> luyện Vận dụng)."""
    try:
        summary = generate_answer(prompt, temperature=0.2)
        return {"summary": summary}
    except Exception as e:
        raise HTTPException(500, f"Roadmap analysis error: {e}")
