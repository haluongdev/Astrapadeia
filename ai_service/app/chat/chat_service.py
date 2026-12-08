"""Chat nhiều lượt không trạng thái: PHP gửi sẵn lịch sử (từ tin_nhan_ai). Tối đa 1 lần gọi LLM cho việc viết lại câu hỏi."""
import re
from typing import Dict, List
from ..core.llm import generate_answer
from ..rag.rag_service import answer_question, IDK_MESSAGE

GREETING = re.compile(r"^\s*(xin chào|chào|hello|hi|hey|alo|chào bạn|chào gia sư)[\s!.,?]*$", re.I)
FOLLOWUP = re.compile(r"\b(nó|cái đó|cái này|đó|này|vậy|thế|còn|tiếp|ở trên|phía trên|ví dụ khác|giải thích thêm)\b", re.I)

REWRITE_PROMPT = """Viết lại câu hỏi mới nhất thành MỘT câu hỏi độc lập (đầy đủ chủ ngữ), dựa vào lịch sử hội thoại.
Giữ nguyên ngôn ngữ tiếng Việt, không thêm thông tin mới, không giải thích. Chỉ trả về câu hỏi đã viết lại.

LỊCH SỬ:
{history}

CÂU HỎI MỚI: {question}

CÂU HỎI ĐỘC LẬP:"""


def _fmt(history: List[Dict]) -> str:
    return "\n".join(f"{'Học sinh' if h['role']=='user' else 'Gia sư'}: {h['content'][:400]}" for h in history[-6:])


def rewrite_if_needed(question: str, history: List[Dict]) -> str:
    if not history or not (len(question.split()) <= 8 or FOLLOWUP.search(question)):
        return question
    try:
        out = generate_answer(REWRITE_PROMPT.format(history=_fmt(history), question=question), temperature=0.0)
        return out.strip().strip('"') or question
    except Exception:
        return question


def handle_chat(question: str, history: List[Dict], top_k: int, filters: Dict, context_hint: str = "", is_exam_mode: bool = False):
    if GREETING.match(question):
        return {"answer": "Chào bạn! Mình là gia sư AI. Bạn đang cần hỗ trợ kiến thức nào?",
                "confidence_score": 0.0, "grounded": False, "citations": [], "rewritten_query": question}
    q = rewrite_if_needed(question, history)
    extra = f"\nNgữ cảnh bài đang học: {context_hint}\n" if context_hint else ""
    ans, used, conf = answer_question(q, top_k, extra_instruction=extra, is_exam_mode=is_exam_mode, **filters)
    cites = [{"ma_tai_lieu": u["ma_tai_lieu"], "ten_tai_lieu": u.get("ten_tai_lieu", ""),
              "thu_tu_doan": u.get("thu_tu_doan"), "diem": round(u["score"], 3), "trich_doan": u["text"][:240]} for u in used]
    return {"answer": ans, "confidence_score": conf, "grounded": bool(used), "citations": cites, "rewritten_query": q}
