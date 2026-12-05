from typing import List, Optional
from fastapi import APIRouter
from pydantic import BaseModel, Field
from .rag_service import answer_question

router = APIRouter()


class RAGPayload(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=10)
    ma_mon: Optional[str] = None
    ma_chu_de: Optional[str] = None
    khoi_lop: Optional[int] = None
    is_exam_mode: bool = False


class Citation(BaseModel):
    ma_tai_lieu: str
    ten_tai_lieu: str = ""
    thu_tu_doan: int | None = None
    diem: float = 0.0
    trich_doan: str = ""


class RAGResponse(BaseModel):
    answer: str
    confidence_score: float
    grounded: bool
    citations: List[Citation]


@router.post("", response_model=RAGResponse)
def rag_answer(p: RAGPayload):
    ans, used, conf = answer_question(
        p.question, p.top_k, is_exam_mode=p.is_exam_mode,
        ma_mon=p.ma_mon, ma_chu_de=p.ma_chu_de, khoi_lop=p.khoi_lop
    )
    cites = [Citation(ma_tai_lieu=u["ma_tai_lieu"], ten_tai_lieu=u.get("ten_tai_lieu", ""),
                      thu_tu_doan=u.get("thu_tu_doan"), diem=round(u["score"], 3),
                      trich_doan=u["text"][:240]) for u in used]
    return RAGResponse(answer=ans, confidence_score=conf, grounded=bool(used), citations=cites)
