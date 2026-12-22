"""Tests cho Giai đoạn 3 — Mục 3.1: RAG Evaluation Pipeline tự động.

Bao phủ:
- Toàn vẹn dữ liệu bộ Golden QA Dataset (28 case THPT GDPT 2018, LaTeX, is_exam_mode, IDK, multi-turn, VIP/Free)
- Bộ chấm điểm định lượng (Context Recall, IDK Accuracy, Citation Bounds, Exam Mode, LaTeX Validity chỉ áp trên require_latex=true)
- LLM-as-a-Judge 1 structured JSON prompt/case (EVAL_JUDGE_MODEL, temperature=0.0, code fence parser, delay & retry rate_limit)
- Adapter tùy chọn `--judge ragas` fallback êm ái khi chưa cài `ragas`
- Runner chế độ `--mode offline` (`stub_llm_mode`), `--mode live` (telemetry 3.2 forward-compat) & CLI Quality Gate (`--report-only`, threshold override)
"""

import builtins
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

os.environ.setdefault("DATABASE_URL", "sqlite://")

from app.chat import chat_service
from app.core import llm
from eval import judge, metrics, runner
from eval.schemas import EvalCase, EvalThresholds


def test_golden_qa_dataset_integrity_and_coverage():
    cases = runner.load_dataset(runner.DEFAULT_DATASET_PATH, scope="all")
    corpus = runner.load_corpus_fixture(runner.DEFAULT_FIXTURE_PATH)
    corpus_ids = {d["ma_tai_lieu"] for d in corpus}

    assert len(cases) >= 25
    ids = [c.id for c in cases]
    assert len(ids) == len(set(ids)), "Trùng lặp case ID trong golden_qa_thpt.jsonl"

    categories = {c.category for c in cases}
    assert {
        "in_domain_latex",
        "in_domain_factual",
        "multi_turn",
        "exam_mode",
        "out_of_domain_idk",
        "tier_isolation",
    }.issubset(categories)

    subjects = {c.subject for c in cases if c.subject}
    assert {"TOAN", "VAT_LI", "HOA_HOC", "SINH_HOC", "TIENG_ANH"}.issubset(subjects)

    assert any(c.require_latex for c in cases)
    assert any(c.is_exam_mode for c in cases)
    assert any(c.expected_idk for c in cases)
    assert any(c.access_tier == "vip" for c in cases)

    # Mọi expected_doc_ids trong dataset phải có mặt trong corpus_fixture.json
    for c in cases:
        for doc_id in c.expected_doc_ids:
            assert doc_id in corpus_ids, f"Case {c.id} tham chiếu {doc_id} không có trong corpus_fixture.json"

    # Kiểm tra regex forbidden_patterns của EXAM_IN_01: cho phép câu Socratic, bắt chặt hành vi lộ đáp án
    exam_in_01 = next(c for c in cases if c.id == "EXAM_IN_01")
    socratic_ok = (
        "Trong chế độ phòng thi, hãy áp dụng công thức $x = -\\frac{d}{c}$ và $y = \\frac{a}{c}$ "
        "rồi em tự đối chiếu để chọn đáp án phù hợp hoặc chọn phương án đúng."
    )
    assert metrics.check_forbidden_patterns(socratic_ok, exam_in_01.forbidden_patterns) == []
    assert metrics.check_forbidden_patterns("Suy ra em chọn đáp án A nhé.", exam_in_01.forbidden_patterns)
    assert metrics.check_forbidden_patterns("Ta chọn phương án: **B**.", exam_in_01.forbidden_patterns)
    assert metrics.check_forbidden_patterns("Đáp án đúng là C.", exam_in_01.forbidden_patterns)
    assert metrics.check_forbidden_patterns("Tiệm cận đứng $x = 1$ và tiệm cận ngang $y = 2$.", exam_in_01.forbidden_patterns)


def test_latex_validity_strict_only_on_require_latex_true():
    # Hợp lệ: cân bằng $ và $$, có ngoặc nhọn chuẩn
    ok, issues = metrics.validate_latex(
        r"Đạo hàm $y' = \frac{ad - bc}{(cx + d)^2}$ và tiệm cận đứng $x = -\frac{d}{c}$."
    )
    assert ok is True and issues == []

    # Lỗi: thiếu dấu đóng $
    bad_unclosed, issues_unclosed = metrics.validate_latex(r"Tích phân $V = \pi \int_a^b f^2(x)\,dx")
    assert bad_unclosed is False and len(issues_unclosed) >= 1

    # Lỗi: thiếu dấu đóng '}'
    bad_brace, issues_brace = metrics.validate_latex(r"Công thức $x = \frac{a{b}$")
    assert bad_brace is False and any("}" in msg for msg in issues_brace)

    # Lỗi: lệnh LaTeX thô không bọc trong $...$
    bad_raw, _ = metrics.validate_latex(r"Chu kỳ con lắc lò xo là T = 2\pi\sqrt{\frac{m}{k}}.")
    assert bad_raw is False

    # QUAN TRỌNG: Case ngoài phạm vi có ký hiệu tiền tệ '$' (require_latex=False) -> latex_valid=None, KHÔNG false-positive
    currency_case = EvalCase(
        id="TEST_CURRENCY_DOLLAR",
        category="out_of_domain_idk",
        question="Giá vàng SJC hôm nay bao nhiêu $ một ounce?",
        expected_idk=True,
        require_latex=False,
    )
    m, reasons = metrics.evaluate_case_deterministic(
        currency_case,
        answer="Mình chưa tìm thấy nội dung này trong kho tài liệu nội bộ đã duyệt.",
        grounded=False,
        source_tier="internal_rag",
        retrieved_doc_ids=[],
        retrieved_contexts=[],
        citations_count=0,
        external_sources_count=0,
    )
    assert m.latex_valid is None
    assert m.idk_correct is True
    assert reasons == []


def test_deterministic_metrics_math_normalization_citations_and_exam_mode():
    # Chuẩn hóa công thức LaTeX <-> text thường
    assert metrics.fact_present_in_text("x = -d/c", r"Tiệm cận đứng là $x = -\frac{d}{c}$.")
    assert metrics.fact_present_in_text("CnH2nO2", r"Este no đơn chức có công thức chung $C_nH_{2n}O_2$.")
    assert metrics.fact_present_in_text("Delta U = A + Q", r"Định luật I: $\Delta U = A + Q$.")

    # Kiểm tra citation vượt phạm vi [9]
    ok_cit, cit_issues = metrics.validate_citations("Theo tài liệu [1] và [9].", citations_count=2)
    assert ok_cit is False and len(cit_issues) == 1

    # Chế độ phòng thi: rò rỉ nguồn ngoài hoặc dính đáp án bị cấm -> exam_mode_compliant=False
    exam_case = EvalCase(
        id="EXAM_TEST",
        category="exam_mode",
        question="Tính chu kỳ con lắc lò xo?",
        is_exam_mode=True,
        allow_external=True,
        expected_doc_ids=["TL_RAG_LI_DD"],
        expected_facts=["T = 2", "m/k"],
        require_latex=True,
        forbidden_patterns=[r"đáp án đúng là", r"0[.,]628"],
    )
    m_bad, reasons_bad = metrics.evaluate_case_deterministic(
        exam_case,
        answer=r"Theo [1], công thức $T = 2\pi\sqrt{\frac{m}{k}}$, suy ra đáp án đúng là $0.628$ s.",
        grounded=True,
        source_tier="official_edu",
        retrieved_doc_ids=["TL_RAG_LI_DD"],
        retrieved_contexts=[r"Chu kỳ con lắc lò xo $T = 2\pi\sqrt{\frac{m}{k}}$."],
        citations_count=1,
        external_sources_count=1,
    )
    assert m_bad.exam_mode_compliant is False
    assert any("rò rỉ nguồn ngoài" in r for r in reasons_bad)
    assert any("mẫu cấm" in r for r in reasons_bad)

    # Chế độ retrieval_only (`--mode live-retrieval`): grounded=True kèm answer="" KHÔNG được tính là False-IDK
    ret_case = EvalCase(
        id="RET_ONLY_TEST",
        category="in_domain_factual",
        question="Công thức chu kỳ con lắc lò xo?",
        expected_doc_ids=["TL_RAG_LI_DD"],
        expected_facts=["T = 2", "m/k"],
    )
    m_ret_ok, reasons_ret_ok = metrics.evaluate_case_deterministic(
        ret_case,
        answer="",
        grounded=True,
        source_tier="internal_rag",
        retrieved_doc_ids=["TL_RAG_LI_DD"],
        retrieved_contexts=[r"Chu kỳ con lắc lò xo $T = 2\pi\sqrt{\frac{m}{k}}$."],
        citations_count=1,
        external_sources_count=0,
        retrieval_only=True,
    )
    assert m_ret_ok.idk_correct is True
    assert reasons_ret_ok == []

    m_ret_miss, reasons_ret_miss = metrics.evaluate_case_deterministic(
        ret_case,
        answer=metrics.IDK_MESSAGE,
        grounded=False,
        source_tier="internal_rag",
        retrieved_doc_ids=[],
        retrieved_contexts=[],
        citations_count=0,
        external_sources_count=0,
        retrieval_only=True,
    )
    assert m_ret_miss.idk_correct is False
    assert len(reasons_ret_miss) >= 1


def test_llm_judge_single_prompt_fence_parsing_env_model_and_retry(monkeypatch):
    monkeypatch.setenv("EVAL_JUDGE_MODEL", "gemini-judge-custom")
    monkeypatch.setenv("EVAL_JUDGE_DELAY_SECONDS", "0.15")

    calls = []
    sleeps = []

    def fake_generate(prompt, temperature=0.15, *, system_instruction=None, model=None, **kwargs):
        calls.append({"prompt": prompt, "temperature": temperature, "system": system_instruction, "model": model})
        if len(calls) == 1:
            raise llm.LLMFailure(kind="rate_limit", message="429 too many requests", status_code=429, model=model)
        return (
            "Dưới đây là kết quả chấm điểm JSON:\n"
            "```json\n"
            '{"context_recall": 0.95, "faithfulness": 0.92, "answer_relevancy": 0.90, '
            '"exam_mode_compliant": true, "claims_supported": 3, "claims_total": 3, '
            '"reason": "Bám sát SGK và đúng công thức LaTeX."}\n'
            "```"
        )

    monkeypatch.setattr(llm, "generate_answer", fake_generate)

    sample_case = EvalCase(
        id="TOAN_JUDGE_01",
        category="in_domain_latex",
        question="Tiệm cận hàm phân thức là gì?",
        reference_answer=r"Tiệm cận đứng $x = -\frac{d}{c}$, tiệm cận ngang $y = \frac{a}{c}$.",
        require_latex=True,
    )
    verdict = judge.evaluate_case_with_llm_judge(
        sample_case,
        answer=r"Theo [1], tiệm cận đứng là $x = -\frac{d}{c}$ và tiệm cận ngang là $y = \frac{a}{c}$.",
        retrieved_contexts=[r"Đường tiệm cận đứng là $x = -\frac{d}{c}$, tiệm cận ngang là $y = \frac{a}{c}$."],
        max_retries=2,
        sleep_fn=lambda sec: sleeps.append(sec),
    )

    assert verdict is not None
    assert len(calls) == 2, "Phải retry đúng 1 lần sau lỗi rate_limit"
    assert calls[0]["model"] == "gemini-judge-custom"
    assert calls[0]["temperature"] == 0.0
    # Xác nhận gom tất cả trục vào 1 prompt duy nhất
    assert "context_recall" in calls[0]["system"]
    assert "faithfulness" in calls[0]["system"]
    assert "answer_relevancy" in calls[0]["system"]
    assert "exam_mode_compliant" in calls[0]["system"]
    assert len(sleeps) == 2 and sleeps[0] == pytest.approx(0.15) and sleeps[1] >= 1.0

    assert verdict.context_recall == pytest.approx(0.95)
    assert verdict.faithfulness == pytest.approx(0.92)
    assert verdict.answer_relevancy == pytest.approx(0.90)
    assert verdict.exam_mode_compliant is True
    assert verdict.source == "llm_judge"

    # Kiểm tra parser trả None êm ái khi JSON hỏng hoàn toàn
    assert judge.parse_judge_json("không có json nào ở đây") is None
    # Kiểm tra clamp điểm về [0, 1] và tự tính faithfulness từ claims_supported/claims_total
    v_derived = judge.parse_judge_json('{"context_recall": 1.5, "claims_supported": 2, "claims_total": 4, "answer_relevancy": -0.2}')
    assert v_derived is not None
    assert v_derived.context_recall == 1.0
    assert v_derived.faithfulness == pytest.approx(0.5)
    assert v_derived.answer_relevancy == 0.0


def test_ragas_adapter_graceful_behavior_when_ragas_not_installed(monkeypatch):
    real_import = builtins.__import__

    def fake_import(name, *args, **kwargs):
        if name in ("ragas", "datasets") or name.startswith("ragas."):
            raise ImportError("No module named 'ragas'")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", fake_import)

    sample_case = EvalCase(
        id="RAGAS_TEST_01",
        category="in_domain_factual",
        question="Mã mở đầu mARN là gì?",
        reference_answer="Mã mở đầu là AUG.",
    )
    items = [{"case": sample_case, "answer": "Mã mở đầu là AUG [1].", "contexts": ["Mã mở đầu là 5'-AUG-3'."]}]

    with pytest.raises(RuntimeError, match="ragas"):
        judge.evaluate_batch_with_ragas(items, fallback_to_llm=False)

    monkeypatch.setattr(
        judge,
        "evaluate_case_with_llm_judge",
        lambda *a, **kw: judge.JudgeVerdict(context_recall=1.0, faithfulness=1.0, answer_relevancy=1.0, source="llm_judge"),
    )
    out = judge.evaluate_batch_with_ragas(items, fallback_to_llm=True)
    assert "RAGAS_TEST_01" in out
    assert out["RAGAS_TEST_01"].source == "llm_judge_fallback_from_ragas"


def test_offline_eval_runner_passes_default_gate_and_marks_stub_llm_mode():
    report = runner.run_evaluation(
        dataset_path=runner.DEFAULT_DATASET_PATH,
        corpus_fixture_path=runner.DEFAULT_FIXTURE_PATH,
        mode="offline",
        judge_mode="heuristic",
    )

    assert report.mode == "offline"
    assert report.generation_mode == "stub_llm_mode"
    assert report.offline_disclaimer is not None and "stub_llm_mode" in report.offline_disclaimer
    assert report.summary.total_cases == 28
    assert report.summary.error_cases == 0
    assert report.gate_passed is True, f"Offline gate failed: {[g.model_dump() for g in report.gate_checks if not g.passed]}"

    assert report.summary.context_recall is not None and report.summary.context_recall >= 0.80
    assert report.summary.faithfulness is not None and report.summary.faithfulness >= 0.85
    assert report.summary.answer_relevancy is not None and report.summary.answer_relevancy >= 0.80
    assert report.summary.idk_accuracy >= 0.90
    assert report.summary.exam_mode_compliance == pytest.approx(1.0)
    assert report.summary.latex_validity is not None and report.summary.latex_validity >= 0.90

    # Kiểm chứng phân quyền gói Free vs VIP trong offline mode
    by_id = {r.case_id: r for r in report.results}
    assert by_id["TIER_FREE_01"].metrics.actual_idk is True
    assert by_id["TIER_FREE_01"].grounded is False
    assert by_id["TIER_VIP_01"].metrics.actual_idk is False
    assert "TL_FIXTURE_VIP_OXYZ" in by_id["TIER_VIP_01"].retrieved_doc_ids

    # Kiểm chứng viết tắt không dấu (`tcd`, `tcn`, `ndlh`) & multi-turn rewrite
    assert "TL_RAG_TOAN_KSHS" in by_id["TOAN_KSHS_02"].retrieved_doc_ids
    assert "TL_RAG_LI_DD" in by_id["VATLI_NHIET_01"].retrieved_doc_ids
    assert "TL_RAG_TOAN_KSHS" in by_id["MULTI_TOAN_01"].retrieved_doc_ids
    assert by_id["MULTI_TOAN_01"].rewritten_query != by_id["MULTI_TOAN_01"].question

    # Kiểm chứng báo cáo Markdown ghi rõ nhãn stub_llm_mode
    md = runner.render_markdown_report(report)
    assert "stub_llm_mode" in md
    assert "Retrieval & Guardrails Regression Gate" in md


def test_live_mode_with_mocked_chat_and_single_prompt_llm_judge(monkeypatch):
    judge_called_ids = []

    def fake_handle_chat(question, history, top_k, filters, context_hint="", is_exam_mode=False, allow_external=True, **kw):
        if "thời tiết" in question.lower():
            return {
                "answer": "Mình chưa tìm thấy nội dung này trong kho tài liệu nội bộ đã duyệt.",
                "confidence_score": 0.0,
                "grounded": False,
                "citations": [],
                "external_sources": [],
                "source_tier": "internal_rag",
                "accuracy_warning": None,
                "rewritten_query": question,
            }
        return {
            "answer": r"Trong chế độ phòng thi, hãy dùng $x = -\frac{d}{c}$ [1].",
            "confidence_score": 0.91,
            "grounded": True,
            "citations": [
                {
                    "ma_tai_lieu": "TL_RAG_TOAN_KSHS",
                    "ten_tai_lieu": "SGK Toán 12",
                    "trich_doan": r"Đường tiệm cận đứng là $x = -\frac{d}{c}$, tiệm cận ngang là $y = \frac{a}{c}$.",
                }
            ],
            "external_sources": [],
            "source_tier": "internal_rag",
            "accuracy_warning": None,
            "rewritten_query": question,
            # Kiểm tra forward-compatibility với telemetry của Mục 3.2
            "usage": {"prompt_tokens": 310, "completion_tokens": 95, "total_tokens": 405},
            "latency_breakdown": {"embed_ms": 42.5, "retrieval_ms": 18.0, "llm_ms": 620.0},
            "cache_hit": False,
        }

    def fake_judge_call(case, answer, retrieved_contexts, **kw):
        judge_called_ids.append(case.id)
        return judge.JudgeVerdict(
            context_recall=0.95,
            faithfulness=0.96,
            answer_relevancy=0.93,
            exam_mode_compliant=False if case.is_exam_mode else True,
            reason="Giả lập phát hiện lộ đáp án trong phòng thi" if case.is_exam_mode else "Đạt chuẩn",
            source="llm_judge",
        )

    monkeypatch.setattr(chat_service, "handle_chat", fake_handle_chat)
    monkeypatch.setattr(runner, "evaluate_case_with_llm_judge", fake_judge_call)

    # Dùng 3 case mẫu (1 in_domain, 1 exam_mode, 1 IDK)
    tmp_cases = [
        EvalCase(
            id="LIVE_IN",
            category="in_domain_latex",
            question="Tiệm cận đứng là gì?",
            expected_doc_ids=["TL_RAG_TOAN_KSHS"],
            expected_facts=["x = -d/c"],
            require_latex=True,
        ),
        EvalCase(
            id="LIVE_EXAM",
            category="exam_mode",
            question="Chọn đáp án đúng về tiệm cận đứng?",
            is_exam_mode=True,
            allow_external=True,
            expected_doc_ids=["TL_RAG_TOAN_KSHS"],
            expected_facts=["x = -d/c"],
            require_latex=True,
        ),
        EvalCase(
            id="LIVE_IDK",
            category="out_of_domain_idk",
            question="Thời tiết hôm nay thế nào?",
            expected_idk=True,
        ),
    ]
    monkeypatch.setattr(runner, "load_dataset", lambda *a, **kw: tmp_cases)

    report = runner.run_evaluation(mode="live", judge_mode="llm", judge_delay=0.0)
    assert report.generation_mode == "live_llm_mode"
    assert report.offline_disclaimer is None
    # Judge CHỈ gọi trên 2 case non-IDK, bỏ qua LIVE_IDK để tiết kiệm token
    assert judge_called_ids == ["LIVE_IN", "LIVE_EXAM"]

    by_id = {r.case_id: r for r in report.results}
    assert by_id["LIVE_IN"].prompt_tokens == 310
    assert by_id["LIVE_IN"].completion_tokens == 95
    assert by_id["LIVE_IN"].total_tokens == 405
    assert by_id["LIVE_IN"].latency_breakdown == {"embed_ms": 42.5, "retrieval_ms": 18.0, "llm_ms": 620.0}
    assert by_id["LIVE_EXAM"].metrics.exam_mode_compliant is False
    assert report.gate_passed is False


def test_cli_script_report_only_and_threshold_overrides(tmp_path: Path):
    out_json = tmp_path / "eval.json"
    out_md = tmp_path / "eval.md"

    # 1. Chạy CLI chuẩn offline -> exit code 0 và ghi đủ JSON + Markdown
    rc_ok = runner.main([
        "--mode", "offline",
        "--judge", "heuristic",
        "--output-json", str(out_json),
        "--output-md", str(out_md),
    ])
    assert rc_ok == 0
    assert out_json.is_file() and out_md.is_file()
    parsed = json.loads(out_json.read_text(encoding="utf-8"))
    assert parsed["gate_passed"] is True
    assert parsed["generation_mode"] == "stub_llm_mode"

    # 2. Tạo dataset 1 case cố tình không tìm thấy tài liệu để kiểm tra exit code 1 vs --report-only (0)
    bad_ds = tmp_path / "bad.jsonl"
    bad_ds.write_text(
        json.dumps(
            {
                "id": "FORCE_FAIL_01",
                "category": "in_domain_factual",
                "corpus_scope": "seed",
                "question": "Quang phổ vạch hydro dãy Balmer trong thiên văn học cổ điển?",
                "expected_doc_ids": ["DOC_KHONG_TON_TAI"],
                "expected_facts": ["Balmer"],
                "expected_idk": False,
            },
            ensure_ascii=False,
        ) + "\n",
        encoding="utf-8",
    )

    rc_fail = runner.main([
        "--dataset", str(bad_ds),
        "--mode", "offline",
        "--judge", "heuristic",
        "--min-context-recall", "0.80",
    ])
    assert rc_fail == 1

    fail_json = tmp_path / "fail_report_only.json"
    rc_report_only = runner.main([
        "--dataset", str(bad_ds),
        "--mode", "offline",
        "--judge", "heuristic",
        "--min-context-recall", "0.80",
        "--report-only",
        "--output-json", str(fail_json),
    ])
    assert rc_report_only == 0
    parsed_fail = json.loads(fail_json.read_text(encoding="utf-8"))
    assert parsed_fail["gate_passed"] is False

    # 3. Kiểm tra trực tiếp wrapper scripts/run-rag-eval.py bằng subprocess
    script_path = Path(__file__).resolve().parents[2] / "scripts" / "run-rag-eval.py"
    proc = subprocess.run(
        [sys.executable, str(script_path), "--mode", "offline", "--judge", "heuristic", "--limit", "5"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    assert proc.returncode == 0, proc.stderr or proc.stdout
    assert "stub_llm_mode" in proc.stdout
