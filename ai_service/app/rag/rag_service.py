# app/rag/rag_service.py
"""
Dịch vụ truy xuất kho tri thức có nhãn (RAG) & Mở rộng nguồn ngoài 3 tầng cho Astrapeidia.
- Tầng 1 (internal_rag): Kho tri thức đã duyệt trong hệ thống, có chuẩn hóa ngôn ngữ tự nhiên & cache tốc độ cao.
- Tầng 2 (official_edu): Nguồn giáo dục chính thống bên ngoài (ghi rõ tên trang + URL).
- Tầng 3 (external_general): Nguồn bên ngoài khác kèm cảnh báo rõ ràng về độ chính xác.
"""

import hashlib
import os
import re
import time
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

from ..core.embedding import embed_texts
from ..core.llm import generate_answer, generate_multimodal_answer
from .vector_store import current_chunks, keyword_search, search_similar_chunks

IDK_MESSAGE = "Mình chưa tìm thấy nội dung này trong kho tài liệu nội bộ đã duyệt."
SIMILARITY_THRESHOLD = float(os.getenv("SIMILARITY_THRESHOLD", "0.32"))
MAX_CONTEXT_CHARS = int(os.getenv("MAX_CONTEXT_CHARS", "5200"))

# Danh sách tên miền giáo dục chính thống ưu tiên ở Tầng 2
OFFICIAL_EDU_DOMAINS = (
    "moet.gov.vn",
    "vietjack.com",
    "loigiaihay.com",
    "hoc247.net",
    "khanacademy.org",
    "britannica.com",
    "cambridge.org",
    "oxfordlearnersdictionaries.com",
    "britishcouncil.org",
    "openstax.org",
    "commons.wikimedia.org",
    "vi.wikipedia.org",
)

# Từ điển đồng nghĩa / viết tắt phổ biến của học sinh THPT giúp hiểu ngôn ngữ tự nhiên
VN_EDU_SYNONYMS: Dict[str, str] = {
    "gtln": "giá trị lớn nhất",
    "gtnn": "giá trị nhỏ nhất",
    "tcn": "tiệm cận ngang",
    "tcd": "tiệm cận đứng",
    "tcx": "tiệm cận xiên",
    "bbt": "bảng biến thiên",
    "txd": "tập xác định",
    "vtpt": "vectơ pháp tuyến",
    "vtcp": "vectơ chỉ phương",
    "pthh": "phương trình hóa học",
    "dlbt": "định luật bảo toàn",
    "ndlh": "nhiệt động lực học",
    "nst": "nhiễm sắc thể",
    "cltn": "chọn lọc tự nhiên",
    "thpt": "trung học phổ thông",
    "htht": "hiện tại hoàn thành",
    "qkd": "quá khứ đơn",
    "qktd": "quá khứ tiếp diễn",
}

# Bộ đệm RAM tốc độ cao (TTL 15 phút, tối đa 400 câu hỏi)
_RAG_CACHE: Dict[str, Tuple[float, Dict]] = {}
_RAG_CACHE_TTL = 900.0
_RAG_CACHE_MAX = 400

TUTOR_PROMPT = """Bạn là Trợ lý AI học tập Astrapeidia dành cho học sinh THPT Việt Nam.
Quy tắc bắt buộc:
- Ưu tiên tuyệt đối thông tin trong phần TÀI LIỆU NỘI BỘ bên dưới.
- Hiểu đúng ý định tự nhiên của học sinh ngay cả khi học sinh diễn đạt khác sách giáo khoa hoặc dùng viết tắt.
- Giải thích rõ ràng, mạch lạc từng bước bằng tiếng Việt, dùng LaTeX ($...$ hoặc $$...$$) cho công thức.
- Nếu TÀI LIỆU NỘI BỘ không có thông tin phù hợp để trả lời câu hỏi, hãy trả lời đúng cụm: "{idk}"
{extra}
TÀI LIỆU NỘI BỘ (ĐÃ DUYỆT):
{context}

CÂU HỎI CỦA HỌC SINH: {question}

TRẢ LỜI:"""


def normalize_natural_query(question: str) -> str:
    """Mở rộng từ viết tắt và chuẩn hóa ngôn ngữ tự nhiên để truy xuất chính xác hơn."""
    text = re.sub(r"\s+", " ", (question or "").strip())
    tokens = text.split(" ")
    expanded = []
    for tok in tokens:
        clean = re.sub(r"[^\w]", "", tok.lower())
        if clean in VN_EDU_SYNONYMS:
            expanded.append(f"{tok} ({VN_EDU_SYNONYMS[clean]})")
        else:
            expanded.append(tok)
    return " ".join(expanded)


def _cache_key(question: str, filters: Dict, is_exam_mode: bool) -> str:
    raw = f"{question.strip().lower()}|{sorted(filters.items())}|{is_exam_mode}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _cache_get(key: str) -> Optional[Dict]:
    item = _RAG_CACHE.get(key)
    if not item:
        return None
    ts, val = item
    if time.time() - ts > _RAG_CACHE_TTL:
        _RAG_CACHE.pop(key, None)
        return None
    return val


def _cache_set(key: str, value: Dict) -> None:
    if len(_RAG_CACHE) >= _RAG_CACHE_MAX:
        oldest = min(_RAG_CACHE.items(), key=lambda kv: kv[1][0])[0]
        _RAG_CACHE.pop(oldest, None)
    _RAG_CACHE[key] = (time.time(), value)


def build_context(chunks: List[Dict], max_chars: int = MAX_CONTEXT_CHARS) -> Tuple[str, List[Dict]]:
    parts, used, total = [], [], 0
    for c in chunks:
        t = (c.get("text") or "").strip()
        if not t:
            continue
        if total + len(t) > max_chars:
            if max_chars - total > 200:
                t = t[: max_chars - total].rstrip() + "..."
            else:
                break
        parts.append(f"[{len(used)+1}] ({c.get('ten_tai_lieu','')}) {t}")
        used.append(c)
        total += len(t)
    return "\n\n".join(parts), used


def retrieve(question: str, top_k: int = 3, **filters) -> List[Dict]:
    """Truy xuất lai kết hợp vector + từ khóa trên kho tri thức đã duyệt theo nhãn."""
    norm_q = normalize_natural_query(question)
    hits: List[Dict] = []
    try:
        q_vec = embed_texts([norm_q], is_query=True)[0]
        hits = [h for h in search_similar_chunks(q_vec, top_k=top_k * 2, **filters) if h["score"] >= SIMILARITY_THRESHOLD]
    except Exception:
        hits = []
    if not hits:
        hits = keyword_search(norm_q, top_k, **filters)
    return hits[:top_k]


def _classify_external_sources(web_sources: List[Dict[str, str]]) -> Tuple[List[Dict[str, str]], str, Optional[str]]:
    """
    Phân loại nguồn web thành 2 tầng:
    - official_edu: có ít nhất 1 nguồn giáo dục chính thống (moet, vietjack, khanacademy, cambridge...)
    - external_general: chỉ có nguồn bên ngoài khác -> bắt buộc gắn cảnh báo độ chính xác.
    """
    official = []
    general = []
    for src in web_sources:
        url = src.get("url", "")
        domain = urlparse(url).netloc.lower().replace("www.", "")
        entry = {
            "title": src.get("title") or domain or url,
            "url": url,
            "domain": domain,
            "sourceTier": "official_edu" if any(domain.endswith(d) for d in OFFICIAL_EDU_DOMAINS) else "external_general",
        }
        if entry["sourceTier"] == "official_edu":
            official.append(entry)
        else:
            general.append(entry)

    if official:
        return official + general[:2], "official_edu", None

    warning = (
        "Cảnh báo độ chính xác: Nội dung này chưa có trong kho tài liệu nội bộ và không tìm thấy trực tiếp "
        "từ trang giáo dục chính thống. Tài liệu được tổng hợp từ nguồn bên ngoài, học sinh cần kiểm chứng lại với SGK hoặc giáo viên."
    )
    return general[:4], "external_general", warning


def answer_external_fallback(question: str, extra_instruction: str = "", is_exam_mode: bool = False) -> Dict:
    """Tầng 2 & Tầng 3: Tra cứu nguồn giáo dục chính thống bên ngoài, hoặc nguồn ngoài có cảnh báo."""
    exam_guard = (
        "\n- CHẾ ĐỘ PHÒNG THI: KHÔNG đưa đáp án cuối cùng; chỉ gợi ý phương pháp và hướng tư duy."
        if is_exam_mode
        else ""
    )
    ext_prompt = (
        "Bạn là Trợ lý học tập Astrapeidia. Kho tài liệu nội bộ chưa có nội dung cho câu hỏi sau.\n"
        "Hãy tìm kiếm thông tin từ các nguồn giáo dục chính thống uy tín (như Bộ GD&ĐT, VietJack, Khan Academy, Cambridge, Britannica, OpenStax...) "
        "để trả lời ngắn gọn, chính xác bằng tiếng Việt (dùng LaTeX $...$ nếu có công thức) và ghi rõ tên nguồn tham khảo.\n"
        f"{extra_instruction}{exam_guard}\n"
        f"CÂU HỎI: {question}"
    )
    try:
        ans, raw_sources, used_model = generate_multimodal_answer(ext_prompt, use_google_search=True, temperature=0.2)
    except Exception:
        # Dự phòng nếu Google Search grounding không khả dụng trên model hiện tại
        ans = generate_answer(ext_prompt, temperature=0.2)
        raw_sources = []
        used_model = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen")

    sources, tier, warning = _classify_external_sources(raw_sources)
    return {
        "answer": ans,
        "citations": [],
        "external_sources": sources,
        "source_tier": tier,
        "accuracy_warning": warning,
        "confidence_score": 0.65 if tier == "official_edu" else 0.4,
        "grounded": False,
        "model": used_model,
    }


def answer_question(
    question: str,
    top_k: int = 3,
    extra_instruction: str = "",
    is_exam_mode: bool = False,
    allow_external: bool = True,
    **filters,
):
    """
    Hàm trả lời RAG chuẩn 3 tầng (tương thích ngược trả về tuple 3 phần tử cho /rag,
    và có hàm answer_question_detailed trả về đầy đủ metadata cho /chat).
    """
    res = answer_question_detailed(
        question,
        top_k=top_k,
        extra_instruction=extra_instruction,
        is_exam_mode=is_exam_mode,
        allow_external=allow_external,
        **filters,
    )
    return res["answer"], res["used_chunks"], res["confidence_score"]


def answer_question_detailed(
    question: str,
    top_k: int = 3,
    extra_instruction: str = "",
    is_exam_mode: bool = False,
    allow_external: bool = True,
    **filters,
) -> Dict:
    ck = _cache_key(question, {**filters, "allow_external": allow_external, "top_k": top_k}, is_exam_mode)
    if not extra_instruction:
        cached = _cache_get(ck)
        if cached:
            used_cached = cached.get("used_chunks") or []
            if used_cached and len(current_chunks(used_cached)) == len(used_cached):
                return cached
            _RAG_CACHE.pop(ck, None)

    hits = retrieve(question, top_k, **filters)
    context, used = build_context(current_chunks(hits))

    exam_guard = (
        "\n- CHẾ ĐỘ PHÒNG THI: Học sinh đang làm bài kiểm tra. TUYỆT ĐỐI KHÔNG đưa đáp án cuối cùng; chỉ gợi ý phương pháp và hướng tư duy."
        if is_exam_mode
        else ""
    )

    if len(context.strip()) >= 20:
        prompt = TUTOR_PROMPT.format(
            idk=IDK_MESSAGE,
            extra=(extra_instruction + exam_guard),
            context=context,
            question=question,
        )
        try:
            ans = (generate_answer(prompt, temperature=0.15) or "").strip()
        except Exception:
            ans = ""

        if ans and len(current_chunks(used)) == len(used) and not (IDK_MESSAGE.lower()[:28] in ans.lower() and len(ans) < len(IDK_MESSAGE) + 45):
            conf = round(sum(h["score"] for h in used) / max(1, len(used)), 3)
            result = {
                "answer": ans,
                "used_chunks": used,
                "confidence_score": conf,
                "grounded": True,
                "source_tier": "internal_rag",
                "external_sources": [],
                "accuracy_warning": None,
            }
            if not extra_instruction:
                _cache_set(ck, result)
            return result

    # Không có trong kho nội bộ -> tự động tra nguồn giáo dục chính thống / nguồn ngoài có cảnh báo
    if allow_external:
        ext = answer_external_fallback(question, extra_instruction=extra_instruction, is_exam_mode=is_exam_mode)
        ext["used_chunks"] = []
        return ext

    return {
        "answer": IDK_MESSAGE,
        "used_chunks": [],
        "confidence_score": 0.0,
        "grounded": False,
        "source_tier": "internal_rag",
        "external_sources": [],
        "accuracy_warning": None,
    }
