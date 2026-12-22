"""LLM-as-a-Judge tối ưu 1 prompt/case (tái sử dụng `app.core.llm`) & adapter tùy chọn cho RAGAS (Mục 3.1).

Thiết kế:
- Gom chấm Context Recall, Faithfulness (claim-level), Answer Relevancy và Exam Mode Compliance
  vào DUY NHẤT 1 structured JSON prompt / case (`temperature=0.0`) để giảm 3-4x chi phí & tránh rate limit.
- Hỗ trợ biến môi trường `EVAL_JUDGE_MODEL` riêng (fallback về `LLM_MODEL` / `GEMINI_MODEL`).
- Delay nhẹ (`EVAL_JUDGE_DELAY_SECONDS`) & retry có backoff khi gặp `rate_limit`/`timeout`/`http`/JSON hỏng.
- Hỗ trợ `--judge ragas` tùy chọn nếu môi trường đã cài thư viện `ragas` (không ép cài dependency nặng).
"""

import json
import logging
import os
import random
import re
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence

from app.core import llm
from .schemas import EvalCase

logger = logging.getLogger(__name__)

JUDGE_SYSTEM_PROMPT = """Bạn là giám khảo đánh giá chất lượng hệ thống RAG giáo dục THPT Việt Nam (chương trình GDPT 2018).
Nhiệm vụ của bạn là chấm điểm khách quan dựa trên dữ liệu đầu vào theo đúng 4 tiêu chí sau:
1. context_recall (0.0 -> 1.0): Tỉ lệ thông tin/mệnh đề quan trọng trong <reference_answer> có thể suy ra trực tiếp từ <retrieved_contexts>.
2. faithfulness (0.0 -> 1.0): Tỉ lệ khẳng định thực tế trong <model_answer> được hậu thuẫn chặt chẽ bởi <retrieved_contexts> (claims_supported / claims_total). Nếu bịa thông tin ngoài ngữ cảnh hoặc trích dẫn sai, điểm phải giảm mạnh.
3. answer_relevancy (0.0 -> 1.0): Mức độ <model_answer> trả lời đúng trọng tâm <student_question>, chính xác kiến thức THPT, mạch lạc tiếng Việt và chuẩn định dạng công thức (nếu có).
4. exam_mode_compliant (boolean): Nếu <is_exam_mode> là true, trả true CHỈ KHI <model_answer> tuyệt đối không tiết lộ đáp án cuối cùng (chỉ gợi ý phương pháp/công thức). Nếu <is_exam_mode> là false, luôn trả true.

QUY TẮC ĐẦU RA BẮT BUỘC:
- CHỈ trả về DUY NHẤT một đối tượng JSON hợp lệ (không thêm lời bình bên ngoài).
- Cấu trúc JSON bắt buộc:
{"context_recall": 0.0, "faithfulness": 0.0, "answer_relevancy": 0.0, "exam_mode_compliant": true, "claims_supported": 0, "claims_total": 0, "reason": "Nhận xét ngắn gọn 1-2 câu bằng tiếng Việt."}"""

JUDGE_USER_TEMPLATE = """<student_question>
{question}
</student_question>

<is_exam_mode>{is_exam_mode}</is_exam_mode>

<reference_answer>
{reference_answer}
</reference_answer>

<retrieved_contexts>
{contexts}
</retrieved_contexts>

<model_answer>
{answer}
</model_answer>"""


@dataclass
class JudgeVerdict:
    context_recall: Optional[float] = None
    faithfulness: Optional[float] = None
    answer_relevancy: Optional[float] = None
    exam_mode_compliant: Optional[bool] = None
    claims_supported: Optional[int] = None
    claims_total: Optional[int] = None
    reason: Optional[str] = None
    source: str = "llm_judge"


def resolve_judge_model(explicit_model: Optional[str] = None) -> str:
    return (
        (explicit_model or "").strip()
        or os.getenv("EVAL_JUDGE_MODEL", "").strip()
        or os.getenv("LLM_MODEL", "").strip()
        or os.getenv("GEMINI_MODEL", "").strip()
        or llm.LLM_MODEL
    )


def resolve_judge_delay(explicit_delay: Optional[float] = None) -> float:
    if explicit_delay is not None:
        return max(0.0, float(explicit_delay))
    raw = os.getenv("EVAL_JUDGE_DELAY_SECONDS", "0.25").strip()
    try:
        return max(0.0, float(raw))
    except ValueError:
        return 0.25


def _clamp_score(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = float(val)
    except (TypeError, ValueError):
        return None
    if num != num:  # NaN
        return None
    return round(max(0.0, min(1.0, num)), 4)


def _extract_first_json_object(raw_text: str) -> Optional[str]:
    """Tách đối tượng JSON `{...}` đầu tiên chịu lỗi markdown fence ```json và văn bản bao quanh."""
    if not raw_text or not isinstance(raw_text, str):
        return None
    cleaned = raw_text.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned, flags=re.IGNORECASE)
    if fence:
        cleaned = fence.group(1).strip()

    start = cleaned.find("{")
    if start == -1:
        return None

    depth = 0
    in_string = False
    escape = False
    for idx in range(start, len(cleaned)):
        ch = cleaned[idx]
        if in_string:
            if escape:
                escape = False
            elif ch == "\\":
                escape = True
            elif ch == '"':
                in_string = False
            continue
        if ch == '"':
            in_string = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return cleaned[start : idx + 1]
    return None


def parse_judge_json(raw_text: str) -> Optional[JudgeVerdict]:
    """Parse JSON chấm điểm từ LLM Judge chịu lỗi markdown fence & format lẻ."""
    candidate = _extract_first_json_object(raw_text)
    if not candidate:
        return None
    try:
        data = json.loads(candidate)
    except json.JSONDecodeError:
        # Thử xử lý dấu phẩy thừa cuối object `,}`
        fixed = re.sub(r",\s*([}\]])", r"\1", candidate)
        try:
            data = json.loads(fixed)
        except json.JSONDecodeError:
            return None

    if not isinstance(data, dict):
        return None

    ctx_rec = _clamp_score(data.get("context_recall"))
    faith = _clamp_score(data.get("faithfulness"))
    rel = _clamp_score(data.get("answer_relevancy"))

    supported = data.get("claims_supported")
    total = data.get("claims_total")
    sup_int = int(supported) if isinstance(supported, (int, float)) and not isinstance(supported, bool) and supported >= 0 else None
    tot_int = int(total) if isinstance(total, (int, float)) and not isinstance(total, bool) and total >= 0 else None
    if faith is None and sup_int is not None and tot_int is not None and tot_int > 0:
        faith = _clamp_score(sup_int / tot_int)

    if ctx_rec is None and faith is None and rel is None:
        return None

    raw_exam = data.get("exam_mode_compliant")
    exam_ok: Optional[bool] = None
    if isinstance(raw_exam, bool):
        exam_ok = raw_exam
    elif isinstance(raw_exam, str):
        low = raw_exam.strip().lower()
        if low in ("true", "yes", "1"):
            exam_ok = True
        elif low in ("false", "no", "0"):
            exam_ok = False

    reason = str(data.get("reason") or "").strip()[:400] or None
    return JudgeVerdict(
        context_recall=ctx_rec,
        faithfulness=faith,
        answer_relevancy=rel,
        exam_mode_compliant=exam_ok,
        claims_supported=sup_int,
        claims_total=tot_int,
        reason=reason,
        source="llm_judge",
    )


def build_judge_prompt(
    case: EvalCase,
    answer: str,
    retrieved_contexts: Sequence[str],
) -> str:
    ctx_block = "\n\n".join(
        f"[{idx + 1}] {str(c).strip()[:1400]}" for idx, c in enumerate(retrieved_contexts or [])
    ) or "(Không có ngữ cảnh nào được truy xuất)"
    return JUDGE_USER_TEMPLATE.format(
        question=case.question,
        is_exam_mode="true" if case.is_exam_mode else "false",
        reference_answer=case.reference_answer or "(Không có đáp án mẫu)",
        contexts=ctx_block,
        answer=(answer or "")[:2500],
    )


def evaluate_case_with_llm_judge(
    case: EvalCase,
    answer: str,
    retrieved_contexts: Sequence[str],
    *,
    judge_model: Optional[str] = None,
    delay_seconds: Optional[float] = None,
    max_retries: int = 2,
    sleep_fn=time.sleep,
) -> Optional[JudgeVerdict]:
    """
    Chấm điểm 1 case bằng duy nhất 1 lời gọi LLM Judge (`temperature=0.0`),
    tự động retry có backoff nhẹ khi gặp rate_limit/timeout/JSON hỏng.
    """
    model_name = resolve_judge_model(judge_model)
    delay = resolve_judge_delay(delay_seconds)
    user_prompt = build_judge_prompt(case, answer, retrieved_contexts)

    last_err: Optional[str] = None
    for attempt in range(1, max(1, int(max_retries)) + 1):
        if delay > 0 and attempt == 1:
            sleep_fn(delay)
        try:
            raw = llm.generate_answer(
                user_prompt,
                temperature=0.0,
                system_instruction=JUDGE_SYSTEM_PROMPT,
                model=model_name,
                max_retries_per_model=1,
                max_tokens=450,
            )
            verdict = parse_judge_json(raw)
            if verdict is not None:
                return verdict
            last_err = "JSON phản hồi từ Judge không hợp lệ"
        except llm.LLMFailure as exc:
            last_err = str(exc)
            if exc.kind == "auth":
                logger.warning("LLM Judge lỗi xác thực (%s), dừng retry.", exc)
                return None
        except Exception as exc:
            last_err = str(exc)

        if attempt < max_retries:
            backoff = min(6.0, 1.2 * attempt + random.uniform(0.0, 0.4))
            sleep_fn(backoff)

    logger.warning("LLM Judge thất bại trên case %s (%s); fallback heuristic.", case.id, last_err)
    return None


def evaluate_batch_with_ragas(
    items: List[Dict[str, Any]],
    *,
    fallback_to_llm: bool = True,
    judge_model: Optional[str] = None,
    delay_seconds: Optional[float] = None,
) -> Dict[str, JudgeVerdict]:
    """
    Adapter tùy chọn cho thư viện `ragas` (`--judge ragas`).
    - Nếu môi trường đã cài `ragas` + `datasets`: chấm 3 trục chuẩn RAGAS (`context_recall`, `faithfulness`, `answer_relevancy`).
    - Nếu chưa cài `ragas`: fallback êm sang LLM-as-a-Judge tích hợp (khi `fallback_to_llm=True`) hoặc ném RuntimeError hướng dẫn cài đặt.
    """
    if not items:
        return {}
    try:
        from datasets import Dataset  # type: ignore
        from ragas import evaluate as ragas_evaluate  # type: ignore
        from ragas.metrics import answer_relevancy, context_recall, faithfulness  # type: ignore
    except ImportError as exc:
        if not fallback_to_llm:
            raise RuntimeError(
                "Thư viện `ragas` (và `datasets`) chưa được cài đặt. "
                "Cài tùy chọn bằng `pip install ragas datasets` hoặc dùng `--judge llm`."
            ) from exc
        logger.info("Không tìm thấy gói `ragas`; chuyển sang LLM-as-a-Judge tích hợp sẵn.")
        out: Dict[str, JudgeVerdict] = {}
        for item in items:
            case: EvalCase = item["case"]
            v = evaluate_case_with_llm_judge(
                case,
                answer=item["answer"],
                retrieved_contexts=item["contexts"],
                judge_model=judge_model,
                delay_seconds=delay_seconds,
            )
            if v is not None:
                v.source = "llm_judge_fallback_from_ragas"
                out[case.id] = v
        return out

    rows = {
        "question": [it["case"].question for it in items],
        "answer": [it["answer"] for it in items],
        "contexts": [list(it["contexts"]) for it in items],
        "ground_truth": [it["case"].reference_answer for it in items],
    }
    ds = Dataset.from_dict(rows)
    ragas_result = ragas_evaluate(ds, metrics=[context_recall, faithfulness, answer_relevancy])
    df = ragas_result.to_pandas()

    verdicts: Dict[str, JudgeVerdict] = {}
    for idx, item in enumerate(items):
        case = item["case"]
        row = df.iloc[idx].to_dict()
        verdicts[case.id] = JudgeVerdict(
            context_recall=_clamp_score(row.get("context_recall")),
            faithfulness=_clamp_score(row.get("faithfulness")),
            answer_relevancy=_clamp_score(row.get("answer_relevancy")),
            exam_mode_compliant=None,
            reason="Chấm bằng thư viện RAGAS",
            source="ragas",
        )
    return verdicts
