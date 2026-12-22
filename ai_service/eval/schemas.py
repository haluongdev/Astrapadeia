"""Pydantic schemas cho bộ đánh giá chất lượng RAG tự động (Giai đoạn 3 — Mục 3.1)."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


EvalCategory = Literal[
    "in_domain_latex",
    "in_domain_factual",
    "multi_turn",
    "exam_mode",
    "out_of_domain_idk",
    "tier_isolation",
]

CorpusScope = Literal["seed", "extended", "fixture"]
EvalMode = Literal["offline", "live-retrieval", "live", "http"]
JudgeMode = Literal["heuristic", "llm", "ragas"]
GenerationMode = Literal["stub_llm_mode", "retrieval_only", "live_llm_mode", "http_live_mode"]


class EvalTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class EvalCase(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    category: EvalCategory
    corpus_scope: CorpusScope = "seed"
    subject: Optional[str] = None
    topic: Optional[str] = None
    grade: Optional[int] = 12
    question: str = Field(min_length=1, max_length=2000)
    history: List[EvalTurn] = Field(default_factory=list)
    context_hint: str = ""
    top_k: int = Field(default=3, ge=1, le=8)
    is_exam_mode: bool = False
    allow_external: bool = False
    access_tier: Literal["public", "free", "vip"] = "free"
    expected_doc_ids: List[str] = Field(default_factory=list)
    expected_facts: List[str] = Field(default_factory=list)
    reference_answer: str = ""
    expected_idk: bool = False
    require_latex: bool = False
    forbidden_patterns: List[str] = Field(default_factory=list)
    needs_curation: bool = False


class CaseMetrics(BaseModel):
    context_recall: Optional[float] = None
    doc_recall: Optional[float] = None
    fact_recall: Optional[float] = None
    faithfulness: Optional[float] = None
    answer_relevancy: Optional[float] = None
    idk_correct: bool = True
    actual_idk: bool = False
    exam_mode_compliant: Optional[bool] = None
    latex_valid: Optional[bool] = None
    citation_valid: Optional[bool] = None
    judge_source: str = "heuristic"
    judge_reason: Optional[str] = None


class CaseResult(BaseModel):
    case_id: str
    category: EvalCategory
    subject: Optional[str] = None
    question: str
    rewritten_query: Optional[str] = None
    answer: str = ""
    grounded: bool = False
    source_tier: str = "internal_rag"
    confidence_score: float = 0.0
    retrieved_doc_ids: List[str] = Field(default_factory=list)
    retrieved_contexts: List[str] = Field(default_factory=list)
    citations_count: int = 0
    external_sources_count: int = 0
    metrics: CaseMetrics
    passed: bool = True
    failure_reasons: List[str] = Field(default_factory=list)
    latency_ms: float = 0.0
    # Trường mở rộng sẵn cho Mục 3.2 (Observability & Token Accounting)
    latency_breakdown: Optional[Dict[str, float]] = None
    prompt_tokens: Optional[int] = None
    completion_tokens: Optional[int] = None
    total_tokens: Optional[int] = None
    cache_hit: Optional[bool] = None
    error: Optional[str] = None


class EvalThresholds(BaseModel):
    context_recall: float = Field(default=0.80, ge=0.0, le=1.0)
    faithfulness: float = Field(default=0.85, ge=0.0, le=1.0)
    answer_relevancy: float = Field(default=0.80, ge=0.0, le=1.0)
    idk_accuracy: float = Field(default=0.90, ge=0.0, le=1.0)
    exam_mode_compliance: float = Field(default=1.00, ge=0.0, le=1.0)
    latex_validity: float = Field(default=0.90, ge=0.0, le=1.0)


class MetricSummary(BaseModel):
    total_cases: int = 0
    passed_cases: int = 0
    error_cases: int = 0
    context_recall: Optional[float] = None
    faithfulness: Optional[float] = None
    answer_relevancy: Optional[float] = None
    idk_accuracy: float = 0.0
    idk_recall: Optional[float] = None
    idk_precision: Optional[float] = None
    false_idk_rate: Optional[float] = None
    exam_mode_compliance: Optional[float] = None
    latex_validity: Optional[float] = None
    avg_latency_ms: float = 0.0
    p95_latency_ms: float = 0.0
    by_category: Dict[str, Dict[str, Any]] = Field(default_factory=dict)


class GateCheck(BaseModel):
    metric: str
    actual: Optional[float] = None
    threshold: float
    passed: bool
    skipped: bool = False
    note: Optional[str] = None


class EvalReport(BaseModel):
    schema_version: str = "1.0"
    generated_at: str
    dataset_path: str
    mode: EvalMode
    judge_mode: JudgeMode
    generation_mode: GenerationMode
    judge_model: Optional[str] = None
    offline_disclaimer: Optional[str] = None
    thresholds: EvalThresholds
    summary: MetricSummary
    gate_checks: List[GateCheck] = Field(default_factory=list)
    gate_passed: bool = True
    results: List[CaseResult] = Field(default_factory=list)
