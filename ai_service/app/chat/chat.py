import json
from typing import Any, Dict, Iterator, List, Literal, Optional
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from .chat_service import handle_chat, handle_chat_stream
from ..core.llm import (
    LlmRuntimeConfig,
    bind_llm_config,
    generate_answer,
    normalize_llm_runtime_config,
    redact_secret,
    reset_llm_config,
    use_llm_config,
)

router = APIRouter()


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class LlmConfigPayload(BaseModel):
    provider: Optional[Literal["gemini", "openai"]] = None
    model: Optional[str] = Field(default=None, max_length=120)
    api_key: Optional[str] = Field(default=None, max_length=512)
    base_url: Optional[str] = Field(default=None, max_length=512)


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
    llm_config: Optional[LlmConfigPayload] = None


class RoadmapAnalyzeRequest(BaseModel):
    lop_dang_hoc: int = 12
    so_phut_hoc_moi_ngay: int = 60
    days_until_exam: int = 90
    average_mastery: float = 0.0
    weak_topics: List[Dict[str, Any]] = []
    llm_config: Optional[LlmConfigPayload] = None


class ExplainMistakeRequest(BaseModel):
    question_content: str = Field(min_length=1, max_length=2000)
    student_answer: str = ""
    correct_answer: str = ""
    official_explanation: str = ""
    subject_name: str = ""
    topic_name: str = ""
    llm_config: Optional[LlmConfigPayload] = None


class TestLlmRequest(BaseModel):
    llm_config: Optional[LlmConfigPayload] = None


def _extract_trusted_llm_config(request: Request, payload: Optional[LlmConfigPayload]) -> Optional[LlmRuntimeConfig]:
    """Chỉ tiếp nhận cấu hình AI động khi request đã vượt qua xác thực nội bộ X-Internal-Key / X-Internal-Service-Key."""
    if payload is None or not bool(getattr(request.state, "internal_authenticated", False)):
        return None
    return normalize_llm_runtime_config(
        provider=payload.provider,
        model=payload.model,
        api_key=payload.api_key,
        base_url=payload.base_url,
    )


@router.post("")
def chat(p: ChatRequest, request: Request):
    if not (p.question.strip() or p.image_base64 or p.audio_base64):
        raise HTTPException(422, "Vui lòng nhập câu hỏi hoặc đính kèm hình ảnh/âm thanh.")
    runtime_cfg = _extract_trusted_llm_config(request, p.llm_config)
    secret = runtime_cfg.api_key if runtime_cfg else None
    try:
        f = {k: v for k, v in {"ma_mon": p.ma_mon, "ma_chu_de": p.ma_chu_de, "khoi_lop": p.khoi_lop}.items() if v}
        f["access_tier"] = p.access_tier
        with use_llm_config(runtime_cfg):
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
        raise HTTPException(500, f"AI service error: {redact_secret(str(e), secret)}")


def _format_sse_event(event_name: str, data: Dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/stream")
def chat_stream(p: ChatRequest, request: Request):
    if not (p.question.strip() or p.image_base64 or p.audio_base64):
        raise HTTPException(422, "Vui lòng nhập câu hỏi hoặc đính kèm hình ảnh/âm thanh.")

    runtime_cfg = _extract_trusted_llm_config(request, p.llm_config)
    secret = runtime_cfg.api_key if runtime_cfg else None
    filters = {k: v for k, v in {"ma_mon": p.ma_mon, "ma_chu_de": p.ma_chu_de, "khoi_lop": p.khoi_lop}.items() if v}
    filters["access_tier"] = p.access_tier
    history_dicts = [t.model_dump() for t in p.history]

    def event_generator() -> Iterator[str]:
        stream_it = iter(
            handle_chat_stream(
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
            )
        )
        try:
            while True:
                tok = bind_llm_config(runtime_cfg)
                try:
                    event_name, payload = next(stream_it)
                except StopIteration:
                    break
                finally:
                    reset_llm_config(tok)
                yield _format_sse_event(event_name, payload)
        except Exception as exc:
            yield _format_sse_event(
                "error",
                {"message": f"AI stream error: {redact_secret(str(exc), secret)}", "code": "AI_STREAM_ERROR"},
            )
        finally:
            if hasattr(stream_it, "close"):
                try:
                    stream_it.close()
                except Exception:
                    pass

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
def explain_mistake(p: ExplainMistakeRequest, request: Request):
    """Giải thích chi tiết vì sao học sinh làm sai và hướng dẫn phương pháp đúng."""
    runtime_cfg = _extract_trusted_llm_config(request, p.llm_config)
    secret = runtime_cfg.api_key if runtime_cfg else None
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
        with use_llm_config(runtime_cfg):
            explanation = generate_answer(prompt, temperature=0.2)
        return {"explanation": explanation}
    except Exception as e:
        raise HTTPException(500, f"Explain mistake error: {redact_secret(str(e), secret)}")


@router.post("/roadmap-analyze")
def roadmap_analyze(p: RoadmapAnalyzeRequest, request: Request):
    """Phân tích ngắn gọn điểm yếu & lý do đề xuất lộ trình học tập bằng LLM."""
    runtime_cfg = _extract_trusted_llm_config(request, p.llm_config)
    secret = runtime_cfg.api_key if runtime_cfg else None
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
        with use_llm_config(runtime_cfg):
            summary = generate_answer(prompt, temperature=0.2)
        return {"summary": summary}
    except Exception as e:
        raise HTTPException(500, f"Roadmap analysis error: {redact_secret(str(e), secret)}")


@router.post("/test-llm")
def test_llm(p: TestLlmRequest, request: Request):
    """Kiểm tra trực tiếp kết nối LLM động trên Python AI Service (không trả API key)."""
    runtime_cfg = _extract_trusted_llm_config(request, p.llm_config)
    secret = runtime_cfg.api_key if runtime_cfg else None
    try:
        with use_llm_config(runtime_cfg):
            reply = generate_answer(
                "Xin chào Cosmos, xác nhận kết nối API AI!",
                temperature=0.0,
                system_instruction="Trả lời đúng 1 câu tiếng Việt ngắn gọn xác nhận kết nối thành công.",
                max_tokens=64,
            )
        return {
            "ok": True,
            "provider": runtime_cfg.provider if runtime_cfg else "env",
            "model": runtime_cfg.model if runtime_cfg else None,
            "reply": reply,
        }
    except Exception as e:
        raise HTTPException(500, f"Test LLM error: {redact_secret(str(e), secret)}")
