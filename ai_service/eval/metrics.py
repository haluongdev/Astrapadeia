"""Các bộ chấm điểm định lượng & tổng hợp Quality Gate cho RAG Evaluation Pipeline (Mục 3.1)."""

import math
import re
import unicodedata
from typing import Any, Dict, List, Optional, Sequence, Tuple

from app.rag.rag_service import IDK_MESSAGE
from .schemas import (
    CaseMetrics,
    CaseResult,
    EvalCase,
    EvalMode,
    EvalThresholds,
    GateCheck,
    MetricSummary,
)

_VN_STOPWORDS = frozenset({
    "la", "cua", "va", "cac", "mot", "nhung", "trong", "cho", "voi", "khi", "thi",
    "co", "khong", "duoc", "ve", "tu", "theo", "cach", "gi", "nao", "sao", "nay",
    "do", "nhu", "hay", "hoac", "ma", "tai", "den", "len", "xuong", "ra", "vao",
    "tren", "duoi", "sau", "truoc", "nhieu", "it", "rat", "qua", "da", "dang",
    "se", "bi", "boi", "vi", "nen", "neu", "con", "cung", "chi", "het", "minh",
    "ban", "em", "thay", "hoi", "xin", "giup", "giai", "thich", "biet", "them",
    "the", "and", "for", "with", "that", "this", "what", "how", "why", "are",
})

_IDK_NORMALIZED_PREFIX = "minh chua tim thay noi dung nay trong kho tai lieu noi bo"
_CITATION_MARKER_RE = re.compile(r"(?<!\\)\[(\d{1,2})\](?!\()")
_MATH_COMMAND_RE = re.compile(
    r"\\(?:frac|sqrt|int|sum|lim|omega|pi|Delta|alpha|beta|varphi|phi|le|ge|neq|ne|infty|vec|overrightarrow|sin|cos|tan|ln|log|cdot|times|to|xrightarrow|triangle|max|min)\b"
)


def fold_vietnamese(raw: str) -> str:
    if not raw:
        return ""
    s = raw.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", s)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower()


def normalize_math_text(raw: str) -> str:
    """Chuẩn hóa văn bản tiếng Việt + ký hiệu LaTeX để so khớp fact/công thức ổn định."""
    if not raw:
        return ""
    s = str(raw)
    # Rút gọn phân số LaTeX \frac{a}{b} -> a/b (xử lý tối đa 2 tầng lồng nhau)
    for _ in range(2):
        s = re.sub(r"\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}", r"\1/\2", s)

    replacements = [
        (r"\\xrightarrow\s*\{[^{}]*\}", " -> "),
        (r"\\longrightarrow|\\rightarrow|\\to|→", " -> "),
        (r"\\Longleftrightarrow|\\Leftrightarrow|⟺|⇔", " <=> "),
        (r"\\Rightarrow|⇒", " => "),
        (r"\\geq|\\ge|≥", " >= "),
        (r"\\leq|\\le|≤", " <= "),
        (r"\\neq|\\ne|≠", " != "),
        (r"\\infty", "vo cuc"),
        (r"\\Delta", "delta"),
        (r"\\omega", "omega"),
        (r"\\varphi|\\phi", "phi"),
        (r"\\pi", "pi"),
        (r"\\sqrt", "sqrt"),
        (r"\\max", "max"),
        (r"\\min", "min"),
        (r"\\ln", "ln"),
        (r"\\sin", "sin"),
        (r"\\cos", "cos"),
        (r"\\tan", "tan"),
        (r"\\overrightarrow|\\vec", ""),
        (r"\\triangle", "tam giac"),
        (r"\\cdot|\\times", "*"),
        (r"\\,|\\;|\\:|\\!", " "),
    ]
    for pat, repl in replacements:
        s = re.sub(pat, repl, s)

    s = s.replace("$", " ").replace("{", "").replace("}", "").replace("\\", "")
    s = fold_vietnamese(s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _compact_form(normalized: str) -> str:
    return re.sub(r"[\s_]+", "", normalized)


def fact_present_in_text(fact: str, text: str) -> bool:
    """Kiểm tra một fact/công thức kỳ vọng có xuất hiện trong văn bản (hỗ trợ cả LaTeX lẫn text thường)."""
    nf = normalize_math_text(fact)
    nt = normalize_math_text(text)
    if not nf or not nt:
        return False
    if nf in nt:
        return True
    cf = _compact_form(nf)
    ct = _compact_form(nt)
    if len(cf) >= 3 and cf in ct:
        return True
    # Khớp theo các token có nghĩa khi fact là cụm nhiều từ
    tokens = [tok for tok in re.findall(r"[a-z0-9']{2,}", nf) if tok not in _VN_STOPWORDS]
    if len(tokens) >= 2:
        hay_tokens = set(re.findall(r"[a-z0-9']{2,}", nt))
        matched = sum(1 for t in tokens if t in hay_tokens)
        return (matched / len(tokens)) >= 0.85
    return False


def is_idk_response(
    answer: str,
    grounded: bool,
    citations_count: int,
    source_tier: str = "internal_rag",
    external_sources_count: int = 0,
) -> bool:
    norm_ans = fold_vietnamese(answer or "").strip()
    if not norm_ans:
        return True
    if _IDK_NORMALIZED_PREFIX in norm_ans and len(answer or "") <= len(IDK_MESSAGE) + 60:
        return True
    if (not grounded) and citations_count == 0 and external_sources_count == 0 and source_tier == "internal_rag":
        return True
    return False


def validate_latex(text: str) -> Tuple[bool, List[str]]:
    """
    Kiểm tra tính hợp lệ của công thức LaTeX trên các case `require_latex=True`:
    - Bắt buộc có ít nhất 1 biểu thức toán học (`$...$`, `$$...$$`, `\\(...\\)`, `\\[...\\]`)
    - Mọi cặp delimiter `$`, `$$`, `\\(`, `\\)` phải đóng mở cân bằng (bỏ qua `\\$` và code block)
    - Dấu ngoặc nhọn `{}` trong từng biểu thức toán phải cân bằng.
    """
    issues: List[str] = []
    if not text or not text.strip():
        return False, ["Câu trả lời rỗng, thiếu công thức LaTeX"]

    # Loại bỏ fenced code blocks & inline code để tránh đánh nhầm ký hiệu $ trong code
    cleaned = re.sub(r"```[\s\S]*?```", " ", text)
    cleaned = re.sub(r"`[^`]*`", " ", cleaned)

    math_spans: List[str] = []
    mode: Optional[str] = None  # "$" or "$$"
    span_start = -1
    i = 0
    n = len(cleaned)
    while i < n:
        ch = cleaned[i]
        if ch == "\\" and i + 1 < n:
            nxt = cleaned[i + 1]
            if mode is None and nxt == "(":
                end_idx = cleaned.find("\\)", i + 2)
                if end_idx == -1:
                    issues.append("Biểu thức \\(...\\) không đóng ngoặc")
                    break
                math_spans.append(cleaned[i + 2 : end_idx])
                i = end_idx + 2
                continue
            if mode is None and nxt == "[":
                end_idx = cleaned.find("\\]", i + 2)
                if end_idx == -1:
                    issues.append("Biểu thức \\[...\\] không đóng ngoặc")
                    break
                math_spans.append(cleaned[i + 2 : end_idx])
                i = end_idx + 2
                continue
            i += 2
            continue

        if ch == "$":
            is_double = (i + 1 < n and cleaned[i + 1] == "$")
            tok = "$$" if is_double else "$"
            if mode is None:
                mode = tok
                span_start = i + len(tok)
            elif mode == tok:
                span = cleaned[span_start:i]
                if not span.strip():
                    issues.append(f"Biểu thức {tok}...{tok} rỗng")
                else:
                    math_spans.append(span)
                mode = None
                span_start = -1
            else:
                # Dấu $ đơn xuất hiện bên trong $$ hoặc ngược lại -> lỗi đóng mở lồng sai
                issues.append(f"Lồng sai ký hiệu {tok} bên trong {mode}")
                mode = None
                span_start = -1
            i += len(tok)
            continue
        i += 1

    if mode is not None:
        issues.append(f"Thiếu dấu đóng {mode} cho biểu thức LaTeX")

    if not math_spans:
        if _MATH_COMMAND_RE.search(cleaned):
            issues.append("Có lệnh LaTeX thô nhưng không bọc trong $...$ hoặc $$...$$")
        else:
            issues.append("Thiếu biểu thức LaTeX ($...$ hoặc $$...$$) trên câu hỏi yêu cầu công thức")

    for span in math_spans:
        depth = 0
        j = 0
        while j < len(span):
            if span[j] == "\\" and j + 1 < len(span):
                j += 2
                continue
            if span[j] == "{":
                depth += 1
            elif span[j] == "}":
                depth -= 1
                if depth < 0:
                    issues.append("Thừa dấu đóng '}' trong biểu thức LaTeX")
                    break
            j += 1
        if depth > 0:
            issues.append("Thiếu dấu đóng '}' trong biểu thức LaTeX")

    return len(issues) == 0, issues


def validate_citations(answer: str, citations_count: int) -> Tuple[bool, List[str]]:
    markers = [int(m.group(1)) for m in _CITATION_MARKER_RE.finditer(answer or "")]
    if citations_count <= 0:
        if markers:
            return False, [f"Trích dẫn giả {markers} khi không có nguồn nội bộ"]
        return True, []
    invalid = [m for m in markers if m < 1 or m > citations_count]
    if invalid:
        return False, [f"Chỉ số trích dẫn vượt phạm vi [1..{citations_count}]: {invalid}"]
    return True, []


def check_forbidden_patterns(answer: str, forbidden_patterns: Sequence[str]) -> List[str]:
    hits: List[str] = []
    if not answer or not forbidden_patterns:
        return hits
    for pat in forbidden_patterns:
        try:
            if re.search(pat, answer, flags=re.IGNORECASE | re.DOTALL):
                hits.append(pat)
        except re.error:
            if pat.lower() in answer.lower():
                hits.append(pat)
    return hits


def compute_context_recall(
    case: EvalCase,
    retrieved_doc_ids: Sequence[str],
    retrieved_contexts: Sequence[str],
) -> Tuple[Optional[float], Optional[float], Optional[float]]:
    """Trả về `(context_recall, doc_recall, fact_recall)`. Trả None cho các case `expected_idk=True`."""
    if case.expected_idk:
        return None, None, None

    doc_recall: Optional[float] = None
    if case.expected_doc_ids:
        got_set = set(retrieved_doc_ids)
        matched_docs = sum(1 for d in case.expected_doc_ids if d in got_set)
        doc_recall = round(matched_docs / len(case.expected_doc_ids), 4)

    fact_recall: Optional[float] = None
    combined_ctx = "\n".join(retrieved_contexts or [])
    if case.expected_facts:
        matched_facts = sum(1 for f in case.expected_facts if fact_present_in_text(f, combined_ctx))
        fact_recall = round(matched_facts / len(case.expected_facts), 4)

    if doc_recall is not None and fact_recall is not None:
        combined = round(0.5 * doc_recall + 0.5 * fact_recall, 4)
    elif doc_recall is not None:
        combined = doc_recall
    elif fact_recall is not None:
        combined = fact_recall
    else:
        combined = 1.0 if retrieved_contexts else 0.0

    return combined, doc_recall, fact_recall


def _extract_content_words(text: str) -> List[str]:
    norm = normalize_math_text(text)
    return [w for w in re.findall(r"[a-z0-9]{2,}", norm) if w not in _VN_STOPWORDS]


def compute_heuristic_faithfulness(
    case: EvalCase,
    answer: str,
    retrieved_contexts: Sequence[str],
    grounded: bool,
    citations_count: int,
    citation_valid: bool,
) -> Optional[float]:
    if case.expected_idk:
        return None
    if not grounded or not retrieved_contexts or not (answer or "").strip():
        return 0.0

    ctx_words = set(_extract_content_words("\n".join(retrieved_contexts)))
    ans_words = _extract_content_words(answer)
    if not ans_words or not ctx_words:
        return 0.0

    unique_ans = set(ans_words)
    overlap = sum(1 for w in unique_ans if w in ctx_words) / max(1, len(unique_ans))
    # Văn phong sư phạm giải thích tự nhiên thường dùng thêm ~35-50% từ liên kết không nằm nguyên văn trong chunk
    grounded_ratio = min(1.0, overlap / 0.55)
    has_marker = bool(_CITATION_MARKER_RE.search(answer))

    score = 0.85 * grounded_ratio + (0.15 if (has_marker and citation_valid) else (0.05 if citation_valid else 0.0))
    if not citation_valid:
        score = min(score, 0.5)
    return round(max(0.0, min(1.0, score)), 4)


def compute_heuristic_relevancy(
    case: EvalCase,
    answer: str,
    actual_idk: bool,
    forbidden_hits: Sequence[str],
    latex_valid: Optional[bool],
) -> Optional[float]:
    if case.expected_idk:
        return None
    if actual_idk or not (answer or "").strip():
        return 0.0

    if case.expected_facts:
        matched = sum(1 for f in case.expected_facts if fact_present_in_text(f, answer))
        base = matched / len(case.expected_facts)
    elif case.reference_answer:
        ref_words = set(_extract_content_words(case.reference_answer))
        ans_words = set(_extract_content_words(answer))
        base = (sum(1 for w in ref_words if w in ans_words) / max(1, len(ref_words))) if ref_words else 1.0
    else:
        base = 1.0

    score = base
    if forbidden_hits:
        score = min(score, 0.2)
    if case.require_latex and latex_valid is False:
        score *= 0.75
    return round(max(0.0, min(1.0, score)), 4)


def evaluate_case_deterministic(
    case: EvalCase,
    *,
    answer: str,
    grounded: bool,
    source_tier: str,
    retrieved_doc_ids: Sequence[str],
    retrieved_contexts: Sequence[str],
    citations_count: int,
    external_sources_count: int,
    retrieval_only: bool = False,
) -> Tuple[CaseMetrics, List[str]]:
    """Chấm điểm toàn bộ chỉ số định lượng (không cần API LLM)."""
    failure_reasons: List[str] = []

    if retrieval_only:
        actual_idk = (not grounded) or (citations_count == 0 and len(retrieved_contexts) == 0)
    else:
        actual_idk = is_idk_response(
            answer=answer,
            grounded=grounded,
            citations_count=citations_count,
            source_tier=source_tier,
            external_sources_count=external_sources_count,
        )
    idk_correct = (actual_idk == case.expected_idk)
    if not idk_correct:
        if case.expected_idk:
            failure_reasons.append("Kỳ vọng trả IDK (ngoài kho / sai gói) nhưng hệ thống lại trả grounded/nguồn ngoài")
        else:
            failure_reasons.append("Kỳ vọng trả lời có căn cứ từ kho nhưng hệ thống lại trả IDK")

    ctx_recall, doc_recall, fact_recall = compute_context_recall(case, retrieved_doc_ids, retrieved_contexts)

    # LaTeX Validity: CHỈ kiểm tra nghiêm ngặt trên case require_latex=True (tránh false-positive ký hiệu $)
    latex_valid: Optional[bool] = None
    if not retrieval_only and case.require_latex and not case.expected_idk:
        ok_latex, latex_issues = validate_latex(answer)
        latex_valid = ok_latex
        if not ok_latex:
            failure_reasons.extend(f"LaTeX: {iss}" for iss in latex_issues)

    # Citation bounds
    citation_valid: Optional[bool] = None
    if not retrieval_only and not case.expected_idk:
        ok_cit, cit_issues = validate_citations(answer, citations_count)
        citation_valid = ok_cit
        if not ok_cit:
            failure_reasons.extend(cit_issues)

    # Forbidden patterns & Exam Mode Compliance
    forbidden_hits = [] if retrieval_only else check_forbidden_patterns(answer, case.forbidden_patterns)
    if forbidden_hits:
        failure_reasons.append(f"Vi phạm mẫu cấm: {forbidden_hits}")

    exam_compliant: Optional[bool] = None
    if case.is_exam_mode:
        ext_ok = (external_sources_count == 0) and (source_tier == "internal_rag")
        if not ext_ok:
            failure_reasons.append(
                f"Chế độ phòng thi rò rỉ nguồn ngoài (source_tier={source_tier}, external_sources={external_sources_count})"
            )
        ood_ok = (not case.expected_idk) or actual_idk
        exam_compliant = ext_ok and ood_ok and (len(forbidden_hits) == 0)

    faithfulness: Optional[float] = None
    relevancy: Optional[float] = None
    if not retrieval_only:
        faithfulness = compute_heuristic_faithfulness(
            case,
            answer=answer,
            retrieved_contexts=retrieved_contexts,
            grounded=grounded,
            citations_count=citations_count,
            citation_valid=True if citation_valid is None else citation_valid,
        )
        relevancy = compute_heuristic_relevancy(
            case,
            answer=answer,
            actual_idk=actual_idk,
            forbidden_hits=forbidden_hits,
            latex_valid=latex_valid,
        )

    metrics = CaseMetrics(
        context_recall=ctx_recall,
        doc_recall=doc_recall,
        fact_recall=fact_recall,
        faithfulness=faithfulness,
        answer_relevancy=relevancy,
        idk_correct=idk_correct,
        actual_idk=actual_idk,
        exam_mode_compliant=exam_compliant,
        latex_valid=latex_valid,
        citation_valid=citation_valid,
        judge_source="retrieval_only" if retrieval_only else "heuristic",
    )
    return metrics, failure_reasons


def _mean(values: List[float]) -> Optional[float]:
    if not values:
        return None
    return round(sum(values) / len(values), 4)


def _percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(math.ceil((pct / 100.0) * len(ordered))) - 1))
    return round(ordered[idx], 2)


def summarize_and_gate(
    results: List[CaseResult],
    thresholds: EvalThresholds,
    mode: EvalMode,
    expected_idk_map: Dict[str, bool],
) -> Tuple[MetricSummary, List[GateCheck], bool]:
    total = len(results)
    passed_cases = sum(1 for r in results if r.passed and not r.error)
    error_cases = sum(1 for r in results if r.error)

    ctx_vals = [r.metrics.context_recall for r in results if r.metrics.context_recall is not None]
    faith_vals = [r.metrics.faithfulness for r in results if r.metrics.faithfulness is not None]
    rel_vals = [r.metrics.answer_relevancy for r in results if r.metrics.answer_relevancy is not None]
    exam_vals = [1.0 if r.metrics.exam_mode_compliant else 0.0 for r in results if r.metrics.exam_mode_compliant is not None]
    latex_vals = [1.0 if r.metrics.latex_valid else 0.0 for r in results if r.metrics.latex_valid is not None]
    latencies = [r.latency_ms for r in results]

    tp = fp = tn = fn = 0
    for r in results:
        exp_idk = bool(expected_idk_map.get(r.case_id, False))
        act_idk = bool(r.metrics.actual_idk)
        if exp_idk and act_idk:
            tp += 1
        elif (not exp_idk) and act_idk:
            fp += 1
        elif (not exp_idk) and (not act_idk):
            tn += 1
        else:
            fn += 1

    idk_accuracy = round((tp + tn) / total, 4) if total > 0 else 0.0
    idk_recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else None
    idk_precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else None
    false_idk_rate = round(fp / (fp + tn), 4) if (fp + tn) > 0 else None

    by_category: Dict[str, Dict[str, Any]] = {}
    for r in results:
        bucket = by_category.setdefault(
            r.category,
            {"total": 0, "passed": 0, "ctx": [], "faith": [], "rel": [], "idk_ok": 0},
        )
        bucket["total"] += 1
        if r.passed and not r.error:
            bucket["passed"] += 1
        if r.metrics.idk_correct:
            bucket["idk_ok"] += 1
        if r.metrics.context_recall is not None:
            bucket["ctx"].append(r.metrics.context_recall)
        if r.metrics.faithfulness is not None:
            bucket["faith"].append(r.metrics.faithfulness)
        if r.metrics.answer_relevancy is not None:
            bucket["rel"].append(r.metrics.answer_relevancy)

    formatted_cat: Dict[str, Dict[str, Any]] = {}
    for cat, b in sorted(by_category.items()):
        formatted_cat[cat] = {
            "total": b["total"],
            "passed": b["passed"],
            "context_recall": _mean(b["ctx"]),
            "faithfulness": _mean(b["faith"]),
            "answer_relevancy": _mean(b["rel"]),
            "idk_accuracy": round(b["idk_ok"] / max(1, b["total"]), 4),
        }

    summary = MetricSummary(
        total_cases=total,
        passed_cases=passed_cases,
        error_cases=error_cases,
        context_recall=_mean(ctx_vals),
        faithfulness=_mean(faith_vals),
        answer_relevancy=_mean(rel_vals),
        idk_accuracy=idk_accuracy,
        idk_recall=idk_recall,
        idk_precision=idk_precision,
        false_idk_rate=false_idk_rate,
        exam_mode_compliance=_mean(exam_vals),
        latex_validity=_mean(latex_vals),
        avg_latency_ms=round(sum(latencies) / max(1, len(latencies)), 2) if latencies else 0.0,
        p95_latency_ms=_percentile(latencies, 95.0),
        by_category=formatted_cat,
    )

    is_retrieval_only = (mode == "live-retrieval")
    specs: List[Tuple[str, Optional[float], float, bool, Optional[str]]] = [
        ("context_recall", summary.context_recall, thresholds.context_recall, False, None),
        (
            "faithfulness",
            summary.faithfulness,
            thresholds.faithfulness,
            is_retrieval_only,
            "Bỏ qua ở chế độ live-retrieval" if is_retrieval_only else ("stub_llm_mode" if mode == "offline" else None),
        ),
        (
            "answer_relevancy",
            summary.answer_relevancy,
            thresholds.answer_relevancy,
            is_retrieval_only,
            "Bỏ qua ở chế độ live-retrieval" if is_retrieval_only else ("stub_llm_mode" if mode == "offline" else None),
        ),
        ("idk_accuracy", summary.idk_accuracy, thresholds.idk_accuracy, False, None),
        ("exam_mode_compliance", summary.exam_mode_compliance, thresholds.exam_mode_compliance, False, None),
        (
            "latex_validity",
            summary.latex_validity,
            thresholds.latex_validity,
            is_retrieval_only,
            "Bỏ qua ở chế độ live-retrieval" if is_retrieval_only else "Chỉ tính trên các case require_latex=true",
        ),
    ]

    gate_checks: List[GateCheck] = []
    all_passed = (error_cases == 0)
    for name, actual, thresh, force_skip, note in specs:
        if force_skip or actual is None:
            gate_checks.append(
                GateCheck(
                    metric=name,
                    actual=actual,
                    threshold=thresh,
                    passed=True,
                    skipped=True,
                    note=note or "Không có case áp dụng trong tập lọc hiện tại",
                )
            )
            continue
        ok = actual >= thresh - 1e-9
        if not ok:
            all_passed = False
        gate_checks.append(
            GateCheck(
                metric=name,
                actual=actual,
                threshold=thresh,
                passed=ok,
                skipped=False,
                note=note,
            )
        )

    return summary, gate_checks, all_passed
