"""Sinh câu hỏi nháp chuẩn 3 dạng thức THPT 2025-2026 từ tài liệu đã lập chỉ mục.
KHÔNG ghi DB: luôn trả JSON với da_duyet=False để PHP lưu vào cau_hoi cho QTND kiểm duyệt."""
import json
import re
from typing import Any, Dict, List, Literal, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from ..core.llm import generate_answer
from ..rag.vector_store import get_document_chunks
from .quiz_generate_router import QuizChunkInput, QuizGeneratePayload, generate_quiz

router = APIRouter()
BLOOM_TO_MUC_DO = {
    "remember": "biet",
    "understand": "hieu",
    "apply": "van_dung",
    "analyze": "van_dung",
    "evaluate": "van_dung",
    "create": "van_dung",
}
LETTERS = ["A", "B", "C", "D"]
MUC_DO_LABELS = {
    "biet": "Nhận biết",
    "hieu": "Thông hiểu",
    "van_dung": "Vận dụng / Vận dụng cao",
}


class FromDocRequest(BaseModel):
    ma_tai_lieu: str
    so_cau: int = Field(default=5, ge=1, le=30)
    dinh_dang_cau: Literal["nhieu_lua_chon", "dung_sai", "tra_loi_ngan", "mixed"] = "nhieu_lua_chon"
    muc_do: Optional[List[str]] = None       # lọc theo biet / hieu / van_dung
    ma_mon: Optional[str] = None
    ten_chu_de: Optional[str] = None
    khai_niem: List[str] = []
    toi_da_doan: int = Field(default=12, ge=1, le=40)


def _extract_json_array(raw: str) -> List[Dict[str, Any]]:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", (raw or "").strip(), flags=re.I | re.M)
    m = re.search(r"\[.*\]", cleaned, flags=re.S)
    if not m:
        return []
    try:
        data = json.loads(m.group(0))
        return data if isinstance(data, list) else []
    except Exception:
        return []


MUC_DO_TO_BLOOM = {
    "biet": "remember",
    "hieu": "understand",
    "van_dung": "apply",
}


def _parse_strict_bool(value: Any) -> Optional[bool]:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)) and value in (0, 1):
        return bool(value)
    if isinstance(value, str):
        norm = value.strip().lower()
        if norm in ("true", "1", "yes", "đúng", "dung", "đ", "d"):
            return True
        if norm in ("false", "0", "no", "sai", "s"):
            return False
    return None


def _normalize_mcq(item: Dict[str, Any], ma_tai_lieu: str, default_level: str) -> Optional[Dict[str, Any]]:
    noi_dung = str(item.get("noi_dung") or "").strip()
    opts = item.get("phuong_an") or []
    if not noi_dung or not isinstance(opts, list) or len(opts) < 4:
        return None
    phuong_an = [str(x).strip() for x in opts[:4]]
    if any(not o for o in phuong_an) or len({o.lower() for o in phuong_an}) < 4:
        return None
    ans_letter = str(item.get("dap_an") or "A").strip().upper()[:1]
    idx = LETTERS.index(ans_letter) if ans_letter in LETTERS else 0
    md = str(item.get("muc_do") or default_level).strip().lower()
    if md not in ("biet", "hieu", "van_dung"):
        md = default_level
    return {
        "noi_dung": noi_dung,
        "dinh_dang_cau": "nhieu_lua_chon",
        "muc_do": md,
        "du_lieu_cau_hoi": {"phuong_an": phuong_an},
        "dap_an_dung": {"index": idx, "dap_an": LETTERS[idx]},
        "loi_giai": str(item.get("loi_giai") or "").strip(),
        "nguon_chunk": str(item.get("nguon_chunk") or f"{ma_tai_lieu}#0"),
        "ma_tai_lieu": ma_tai_lieu,
        "da_duyet": False,
    }


def _normalize_true_false(item: Dict[str, Any], ma_tai_lieu: str, default_level: str) -> Optional[Dict[str, Any]]:
    noi_dung = str(item.get("noi_dung") or "").strip()
    raw_stmts = item.get("menh_de") or []
    raw_ans = item.get("dap_an_menh_de") or {}
    if not noi_dung or not isinstance(raw_stmts, list) or len(raw_stmts) < 4 or not isinstance(raw_ans, dict):
        return None
    menh_de = []
    ans_map = {}
    seen_texts = set()
    for i, key in enumerate(["a", "b", "c", "d"]):
        st = raw_stmts[i]
        text = str(st.get("text") if isinstance(st, dict) else st).strip()
        if not text or text.lower() in seen_texts:
            return None
        seen_texts.add(text.lower())
        parsed = _parse_strict_bool(raw_ans.get(key))
        if parsed is None:
            return None
        menh_de.append({"id": key, "text": text})
        ans_map[key] = parsed
    md = str(item.get("muc_do") or default_level).strip().lower()
    if md not in ("biet", "hieu", "van_dung"):
        md = default_level
    return {
        "noi_dung": noi_dung,
        "dinh_dang_cau": "dung_sai",
        "muc_do": md,
        "du_lieu_cau_hoi": {"menh_de": menh_de},
        "dap_an_dung": {"menh_de": ans_map},
        "loi_giai": str(item.get("loi_giai") or "").strip(),
        "nguon_chunk": str(item.get("nguon_chunk") or f"{ma_tai_lieu}#0"),
        "ma_tai_lieu": ma_tai_lieu,
        "da_duyet": False,
    }


def _normalize_short_answer(item: Dict[str, Any], ma_tai_lieu: str, default_level: str) -> Optional[Dict[str, Any]]:
    noi_dung = str(item.get("noi_dung") or "").strip()
    gia_tri = str(item.get("gia_tri") or item.get("dap_an") or "").strip()
    if not noi_dung or not gia_tri:
        return None
    md = str(item.get("muc_do") or default_level).strip().lower()
    if md not in ("biet", "hieu", "van_dung"):
        md = default_level
    return {
        "noi_dung": noi_dung,
        "dinh_dang_cau": "tra_loi_ngan",
        "muc_do": md,
        "du_lieu_cau_hoi": {"don_vi": str(item.get("don_vi") or "").strip()},
        "dap_an_dung": {"gia_tri": gia_tri},
        "sai_so_cho_phep": float(item.get("sai_so_cho_phep") or 0.01),
        "loi_giai": str(item.get("loi_giai") or "").strip(),
        "nguon_chunk": str(item.get("nguon_chunk") or f"{ma_tai_lieu}#0"),
        "ma_tai_lieu": ma_tai_lieu,
        "da_duyet": False,
    }


def _generate_vietnamese_thpt(chunks: List[Dict], req: FromDocRequest) -> List[Dict[str, Any]]:
    context = "\n\n".join(f"[Đoạn {c['thu_tu_doan']}] {c['text'][:1200]}" for c in chunks[:8])
    levels = req.muc_do or ["biet", "hieu", "van_dung"]
    level_desc = ", ".join(f"{lv} ({MUC_DO_LABELS.get(lv, lv)})" for lv in levels)
    topic_hint = req.ten_chu_de or chunks[0].get("ten_tai_lieu", "Kiến thức THPT")

    if req.dinh_dang_cau == "nhieu_lua_chon":
        format_spec = """Dạng câu hỏi: "nhieu_lua_chon" (Phần I QĐ 764: 4 phương án A, B, C, D không trùng nhau, chọn 1 đáp án đúng).
Schema JSON mỗi phần tử:
{
  "dinh_dang_cau": "nhieu_lua_chon",
  "muc_do": "biet|hieu|van_dung",
  "noi_dung": "Đề bài tiếng Việt...",
  "phuong_an": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
  "dap_an": "A|B|C|D",
  "loi_giai": "Giải thích chi tiết...",
  "nguon_chunk": "<ma_tai_lieu>#<so_doan>"
}"""
    elif req.dinh_dang_cau == "dung_sai":
        format_spec = """Dạng câu hỏi: "dung_sai" (Phần II QĐ 764: mỗi câu có 4 mệnh đề a, b, c, d đúng hoặc sai).
Schema JSON mỗi phần tử:
{
  "dinh_dang_cau": "dung_sai",
  "muc_do": "biet|hieu|van_dung",
  "noi_dung": "Đề bài dẫn nhập tiếng Việt...",
  "menh_de": [{"id":"a","text":"..."},{"id":"b","text":"..."},{"id":"c","text":"..."},{"id":"d","text":"..."}],
  "dap_an_menh_de": {"a": true, "b": false, "c": true, "d": false},
  "loi_giai": "Giải thích chi tiết từng ý a, b, c, d...",
  "nguon_chunk": "<ma_tai_lieu>#<so_doan>"
}"""
    elif req.dinh_dang_cau == "tra_loi_ngan":
        format_spec = """Dạng câu hỏi: "tra_loi_ngan" (Phần III QĐ 764: kết quả là số nguyên hoặc số thập phân ngắn).
Schema JSON mỗi phần tử:
{
  "dinh_dang_cau": "tra_loi_ngan",
  "muc_do": "biet|hieu|van_dung",
  "noi_dung": "Đề bài tiếng Việt...",
  "don_vi": "",
  "gia_tri": "6",
  "sai_so_cho_phep": 0.01,
  "loi_giai": "Lời giải từng bước...",
  "nguon_chunk": "<ma_tai_lieu>#<so_doan>"
}"""
    else:
        format_spec = """Dạng câu hỏi: hỗn hợp 3 dạng thức THPT 2025-2026 ("nhieu_lua_chon", "dung_sai", "tra_loi_ngan").
- Nếu "nhieu_lua_chon": {"dinh_dang_cau":"nhieu_lua_chon","muc_do":"...","noi_dung":"...","phuong_an":["...","...","...","..."],"dap_an":"A|B|C|D","loi_giai":"...","nguon_chunk":"..."}
- Nếu "dung_sai": {"dinh_dang_cau":"dung_sai","muc_do":"...","noi_dung":"...","menh_de":[{"id":"a","text":"..."},{"id":"b","text":"..."},{"id":"c","text":"..."},{"id":"d","text":"..."}],"dap_an_menh_de":{"a":true,"b":false,"c":true,"d":false},"loi_giai":"...","nguon_chunk":"..."}
- Nếu "tra_loi_ngan": {"dinh_dang_cau":"tra_loi_ngan","muc_do":"...","noi_dung":"...","don_vi":"","gia_tri":"...","loi_giai":"...","nguon_chunk":"..."}"""

    prompt = f"""Bạn là chuyên gia biên soạn đề thi tốt nghiệp THPT Việt Nam (Chương trình GDPT 2018, Quyết định 764/QĐ-BGDĐT).
Hãy tạo ĐÚNG {req.so_cau} câu hỏi bằng tiếng Việt cho chủ đề "{topic_hint}" (mã tài liệu: {req.ma_tai_lieu}), mức độ ưu tiên: {level_desc}.
Chỉ dựa trên TÀI LIỆU NGUỒN dưới đây, đảm bảo chính xác kiến thức và đáp án, có lời giải chi tiết.

{format_spec}

CHỈ trả về một JSON array hợp lệ, không giải thích thêm ngoài JSON.

TÀI LIỆU NGUỒN:
{context}"""

    raw = generate_answer(prompt, temperature=0.2)
    items = _extract_json_array(raw)
    default_level = levels[0] if levels else "hieu"
    normalized: List[Dict[str, Any]] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        fmt = str(item.get("dinh_dang_cau") or req.dinh_dang_cau)
        if fmt == "dung_sai":
            q = _normalize_true_false(item, req.ma_tai_lieu, default_level)
        elif fmt == "tra_loi_ngan":
            q = _normalize_short_answer(item, req.ma_tai_lieu, default_level)
        else:
            q = _normalize_mcq(item, req.ma_tai_lieu, default_level)
        if q and (not req.muc_do or q["muc_do"] in req.muc_do):
            normalized.append(q)
        if len(normalized) >= req.so_cau:
            break
    return normalized


@router.post("/from-document")
def quiz_from_document(r: FromDocRequest):
    chunks = get_document_chunks(r.ma_tai_lieu, r.toi_da_doan)
    if not chunks:
        raise HTTPException(404, "Tài liệu chưa được lập chỉ mục")

    if r.dinh_dang_cau in ("dung_sai", "tra_loi_ngan", "mixed"):
        out = _generate_vietnamese_thpt(chunks, r)
        return {"cau_hoi": out, "yeu_cau": r.so_cau, "sinh_duoc": len(out)}

    requested_levels = [lv for lv in (r.muc_do or []) if lv in MUC_DO_TO_BLOOM]
    bloom_cycle = [MUC_DO_TO_BLOOM[lv] for lv in requested_levels] if requested_levels else ["remember", "understand", "apply"]

    inputs = [
        QuizChunkInput(
            chunk_id=f"{r.ma_tai_lieu}#{c['thu_tu_doan']}",
            chunk_text=c["text"],
            bloom_level=bloom_cycle[idx % len(bloom_cycle)],
            concepts=r.khai_niem or ([r.ten_chu_de] if r.ten_chu_de else [chunks[0]["ten_tai_lieu"]]),
        )
        for idx, c in enumerate(chunks)
    ]
    res = generate_quiz(QuizGeneratePayload(chunks=inputs, number_of_questions=r.so_cau, mcqs_per_chunk=2))
    out = []
    for m in res.mcqs:
        md = BLOOM_TO_MUC_DO.get(m.bloom_level.lower(), "hieu")
        if requested_levels and md not in requested_levels:
            continue
        opts = [o.text.strip() for o in m.options[:4] if o.text and o.text.strip()]
        if len(opts) < 4 or len({o.lower() for o in opts}) < 4:
            continue
        ans_letter = (m.correct_option or "A").strip().upper()[:1]
        idx = LETTERS.index(ans_letter) if ans_letter in LETTERS else 0
        out.append({
            "noi_dung": m.question_text,
            "dinh_dang_cau": "nhieu_lua_chon",
            "muc_do": md,
            "du_lieu_cau_hoi": {"phuong_an": opts},
            "dap_an_dung": {"index": idx, "dap_an": LETTERS[idx]},
            "loi_giai": m.explanation,
            "nguon_chunk": m.chunk_id,
            "ma_tai_lieu": r.ma_tai_lieu,
            "da_duyet": False,   # bắt buộc: AI không được tự xuất bản
        })
    if not out:
        out = _generate_vietnamese_thpt(chunks, r)
    return {"cau_hoi": out, "yeu_cau": r.so_cau, "sinh_duoc": len(out)}
