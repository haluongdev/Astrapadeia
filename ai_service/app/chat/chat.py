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
    question: str = Field(min_length=1, max_length=2000)
    history: List[Turn] = []          # PHP gửi ~10 tin gần nhất từ tin_nhan_ai (ben_gui: hoc_sinh→user, ai→assistant)
    top_k: int = Field(default=5, ge=1, le=10)
    ma_mon: Optional[str] = None
    ma_chu_de: Optional[str] = None
    khoi_lop: Optional[int] = None
    context_hint: str = ""            # vd: nội dung câu hỏi đang làm (phien_hoi_thoai.ma_cau_hoi_ngu_canh)
    is_exam_mode: bool = False


class RoadmapAnalyzeRequest(BaseModel):
    lop_dang_hoc: int = 12
    so_phut_hoc_moi_ngay: int = 60
    days_until_exam: int = 90
    average_mastery: float = 0.0
    weak_topics: List[Dict[str, Any]] = []


@router.post("")
def chat(p: ChatRequest):
    try:
        f = {k: v for k, v in {"ma_mon": p.ma_mon, "ma_chu_de": p.ma_chu_de, "khoi_lop": p.khoi_lop}.items() if v}
        return handle_chat(p.question, [t.model_dump() for t in p.history], p.top_k, f, p.context_hint, p.is_exam_mode)
    except Exception as e:
        raise HTTPException(500, f"AI service error: {e}")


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
