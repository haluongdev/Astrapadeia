from typing import Any, Dict, List, Literal, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from .chat_service import handle_chat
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
        )
    except Exception as e:
        raise HTTPException(500, f"AI service error: {e}")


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
