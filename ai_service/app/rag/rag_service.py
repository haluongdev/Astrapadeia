import os
from typing import Dict, List, Optional, Tuple
from ..core.embedding import embed_texts
from ..core.llm import generate_answer
from .vector_store import search_similar_chunks, keyword_search

IDK_MESSAGE = "Mình chưa tìm thấy nội dung này trong tài liệu đã được duyệt. Bạn thử diễn đạt lại câu hỏi hoặc hỏi giáo viên nhé."
SIMILARITY_THRESHOLD = float(os.getenv("SIMILARITY_THRESHOLD", "0.35"))
MAX_CONTEXT_CHARS = int(os.getenv("MAX_CONTEXT_CHARS", "6000"))

TUTOR_PROMPT = """Bạn là gia sư AI cho học sinh THPT Việt Nam.
Quy tắc bắt buộc:
- CHỈ dùng thông tin trong phần TÀI LIỆU bên dưới; không thêm kiến thức bên ngoài.
- Giải thích rõ ràng, từng bước, dễ hiểu, bằng tiếng Việt. Có thể sắp xếp lại và tóm lược.
- Không giải bài kiểm tra đang làm nếu câu hỏi yêu cầu đáp án trực tiếp; hãy gợi ý hướng làm.
- Nếu TÀI LIỆU không đủ để trả lời, trả lời đúng nguyên văn: "{idk}"
{extra}
TÀI LIỆU:
{context}

CÂU HỎI: {question}

TRẢ LỜI:"""


def build_context(chunks: List[Dict], max_chars: int = MAX_CONTEXT_CHARS) -> Tuple[str, List[Dict]]:
    parts, used, total = [], [], 0
    for c in chunks:
        t = (c.get("text") or "").strip()
        if not t: continue
        if total + len(t) > max_chars:
            if max_chars - total > 200:
                t = t[: max_chars - total].rstrip() + "..."
            else:
                break
        parts.append(f"[{len(used)+1}] ({c.get('ten_tai_lieu','')}) {t}")
        used.append(c); total += len(t)
    return "\n\n".join(parts), used


def retrieve(question: str, top_k: int = 5, **filters) -> List[Dict]:
    q = embed_texts([question], is_query=True)[0]
    hits = [h for h in search_similar_chunks(q, top_k=top_k * 2, **filters) if h["score"] >= SIMILARITY_THRESHOLD]
    if not hits:
        hits = keyword_search(question, top_k, **filters)  # dự phòng khi chưa có vector
    if os.getenv("USE_RERANKER", "false").lower() == "true" and hits:
        from sentence_transformers import CrossEncoder
        global _rr
        _rr = globals().get("_rr") or CrossEncoder(os.getenv("RERANK_MODEL", "BAAI/bge-reranker-v2-m3"))
        sc = _rr.predict([(question, h["text"]) for h in hits])
        hits = [h for _, h in sorted(zip(sc, hits), key=lambda x: -x[0])]
    return hits[:top_k]


def answer_question(question: str, top_k: int = 5, extra_instruction: str = "", is_exam_mode: bool = False, **filters):
    hits = retrieve(question, top_k, **filters)
    context, used = build_context(hits)
    if len(context.strip()) < 20:
        return IDK_MESSAGE, [], 0.0
    exam_guard = (
        "\n- CHẾ ĐỘ PHÒNG THI: Học sinh đang làm bài kiểm tra. TUYỆT ĐỐI KHÔNG đưa đáp án cuối cùng (A/B/C/D, Đúng/Sai hay kết quả số); chỉ gợi ý phương pháp, công thức và hướng tư duy."
        if is_exam_mode
        else ""
    )
    prompt = TUTOR_PROMPT.format(idk=IDK_MESSAGE, extra=(extra_instruction + exam_guard), context=context, question=question)
    try:
        ans = (generate_answer(prompt) or "").strip()
    except Exception:
        return IDK_MESSAGE, [], 0.0
    if not ans or (IDK_MESSAGE.lower()[:30] in ans.lower() and len(ans) < len(IDK_MESSAGE) + 40):
        return IDK_MESSAGE, [], 0.0
    conf = round(sum(h["score"] for h in used) / len(used), 3)
    return ans, used, conf
