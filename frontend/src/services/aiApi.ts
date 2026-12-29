/** Trợ lý AI, Vector RAG, Giải thích lỗi sai & AI Sinh Câu Hỏi / Đề Thi — /api/ai/* */
import { createScopedClient } from './http/apiClient';
import type { DynamicSystemLimits } from './preApi';

export interface AIStatusResponse {
  enabled: boolean;
  provider: string;
  model?: string;
  providerConfigured: boolean;
  pythonAiConfigured?: boolean;
  pythonAiReachable?: boolean;
  mode: 'live_python_rag' | 'live_gemini_rag' | 'rag_local_demo';
  approvedDocumentsCount: number;
  quota?: {
    isVip: boolean;
    usedToday: number;
    dailyLimit: number;
    remainingToday: number;
  } | null;
  limits?: DynamicSystemLimits;
  notice: string;
}

export interface AICitationItem {
  ma_tai_lieu: string;
  ten_tai_lieu: string;
  ma_mon?: string | null;
  ma_chu_de?: string | null;
  thu_tu_doan?: number | null;
  page_start?: number | null;
  page_end?: number | null;
  section_heading?: string | null;
  chunk_id?: number;
  rag_version?: number;
  checksum?: string;
  diem?: number;
  trich_doan?: string;
}

export interface AIHistoryItem {
  ma_tin_nhan: number;
  ma_phien: string;
  ben_gui: 'hoc_sinh' | 'ai';
  noi_dung: string;
  nguon_trich_dan: string[];
  tao_luc: string;
  huu_ich: boolean | null;
  bao_cao_sai: string | null;
}

export interface ExternalSourceCitation {
  title: string;
  url: string;
  domain: string;
  sourceTier: 'internal_rag' | 'official_edu' | 'external_general';
}

export interface AIRecommendedLesson {
  lessonId: string;
  title: string;
  topicId: string;
  topicName: string;
  subjectId: string;
  subjectName: string;
  durationMinutes?: number | null;
  accessTier: 'public' | 'free' | 'vip';
  completed: boolean;
  reason: string;
}

export interface AIRecommendedPracticeTopic {
  topicId: string;
  topicName: string;
  subjectId: string;
  subjectName: string;
  availableQuestions: number;
  masteryLevel?: 'yeu' | 'trung_binh' | 'kha' | 'tot' | 'chua_du_du_lieu' | null;
  masteryRatio?: number | null;
  reason: string;
}

export interface AIRecommendations {
  lessons: AIRecommendedLesson[];
  practiceTopics: AIRecommendedPracticeTopic[];
}

export interface AIMediaExtractionSummary {
  extractedText: string;
  visualContext?: string;
  detectedSubject?: string | null;
  topicKeywords?: string[];
  needsVisualReasoning?: boolean;
  isEnglishSpeaking?: boolean;
}

export interface AIChatResponse {
  sessionId: string;
  userMessageId: number;
  aiMessageId: number;
  reply: string;
  sources: string[];
  citations?: AICitationItem[];
  externalSources?: ExternalSourceCitation[];
  sourceTier?: 'internal_rag' | 'official_edu' | 'external_general';
  accuracyWarning?: string | null;
  rewrittenQuery?: string | null;
  confidenceScore?: number | null;
  grounded?: boolean;
  isExamMode?: boolean;
  mode: string;
  providerConfigured: boolean;
  latencyMs?: number;
  cacheHit?: boolean;
  modelUsed?: string;
  recommendations?: AIRecommendations;
  mediaExtraction?: AIMediaExtractionSummary | null;
  personalizationApplied?: boolean;
  personalizationSummary?: string | null;
  usage?: {
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
  };
  quota: {
    isVip: boolean;
    usedToday: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

export interface AiObservabilitySummary {
  periodDays: number;
  subjectId: string | null;
  totals: {
    queries: number;
    groundedCount: number;
    groundedRate: number;
    tier1Count: number;
    tier2Count: number;
    tier3Count: number;
    externalFallbackCount: number;
    externalFallbackRate: number;
    idkCount: number;
    idkRate: number;
    fallbackOrIdkRate: number;
    cacheHitCount: number;
    cacheHitRate: number;
    examModeCount: number;
  };
  tokens: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    trackedQueries: number;
    avgTokensPerTrackedQuery: number;
    estimatedCostUsd: number;
    pricingPer1MUsd: {
      input: number;
      output: number;
    };
  };
  latency: {
    avgMs: number;
    p95Ms: number;
    breakdownAvgMs: {
      rewrite_ms: number;
      extract_ms?: number;
      retrieve_ms: number;
      rerank_ms: number;
      llm_ms: number;
    };
  };
  feedback: {
    helpfulCount: number;
    notHelpfulCount: number;
    reportedCount: number;
    totalIssues: number;
    openIssues: number;
    resolvedIssues: number;
  };
  bySubject: Array<{
    subjectId: string;
    queries: number;
    groundedCount: number;
    groundedRate: number;
    idkCount: number;
    externalCount: number;
    totalTokens: number;
    avgLatencyMs: number;
  }>;
  dailyTrend: Array<{
    date: string;
    queries: number;
    groundedCount: number;
    externalCount: number;
    idkCount: number;
    totalTokens: number;
    avgLatencyMs: number;
  }>;
}

export interface RagQueryLogItem {
  id: number;
  sessionId: string | null;
  userMessageId: number | null;
  aiMessageId: number | null;
  studentName: string | null;
  studentEmail: string | null;
  query: string;
  rewrittenQuery: string | null;
  subjectId: string | null;
  topicId: string | null;
  accessTier: 'public' | 'free' | 'vip';
  isExamMode: boolean;
  topScores: number[];
  retrievedDocIds: string[];
  sourceTier: 'internal_rag' | 'official_edu' | 'external_general';
  grounded: boolean;
  isIdk: boolean;
  cacheHit: boolean;
  mode: string;
  modelUsed: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  latencyMs: number | null;
  latencyBreakdown: Record<string, number>;
  helpful: boolean | null;
  reportReason: string | null;
  triageStatus: 'open' | 'resolved' | null;
  createdAt: string;
}

export interface RagQueryLogListResponse {
  items: RagQueryLogItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AiFeedbackIssueItem {
  messageId: number;
  sessionId: string;
  studentName: string | null;
  studentEmail: string | null;
  question: string;
  rewrittenQuery: string | null;
  aiAnswer: string;
  citations: string[];
  helpful: boolean | null;
  reportReason: string | null;
  reportedAt: string | null;
  createdAt: string;
  triageStatus: 'open' | 'resolved';
  resolutionNote: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  linkedDocId: string | null;
  linkedDocTitle: string | null;
  subjectId: string | null;
  topicId: string | null;
  accessTier: 'public' | 'free' | 'vip';
  isExamMode: boolean;
  sourceTier: 'internal_rag' | 'official_edu' | 'external_general';
  grounded: boolean;
  isIdk: boolean;
  topScores: number[];
  retrievedDocIds: string[];
  modelUsed: string | null;
  totalTokens: number | null;
  latencyMs: number | null;
}

export interface AiFeedbackListResponse {
  items: AiFeedbackIssueItem[];
  counts: {
    open: number;
    resolved: number;
    total: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Phase 3.4 — Semantic Cache dùng chung & Auto-Reindex khi đổi Embedding Model
export interface RagModelDistributionItem {
  embeddingModel: string;
  chunkCount: number;
  docCount: number;
  isCurrent: boolean;
}

export interface RagEmbeddingHealth {
  configuredModel: string;
  configuredDim: number;
  embedProvider: string;
  pythonAiConfigured: boolean;
  pythonReachable: boolean;
  pgvectorInstalled: boolean;
  pgvectorColumnType: string | null;
  pgvectorColumnDim: number | null;
  pgvectorDimCompatible: boolean;
  dimMismatchWarning: string | null;
  approvedDocsTotal: number;
  syncedDocsCount: number;
  mismatchedDocsCount: number;
  unindexedOrStaleDocsCount: number;
  needsReindexCount: number;
  hasModelDrift: boolean;
  modelDistribution: RagModelDistributionItem[];
}

export interface RagSemanticCacheHealth {
  enabled: boolean;
  threshold: number;
  ttlSeconds: number;
  cacheNonGrounded: boolean;
  pgvectorActive: boolean;
  totalEntries: number;
  activeEntries: number;
  expiredEntries: number;
  totalHits: number;
  groundedEntries: number;
  nonGroundedEntries: number;
  mismatchedModelEntries: number;
  hitRate7d: number;
  queries7d: number;
  cacheHits7d: number;
}

export interface RagReindexErrorItem {
  docId: string;
  title: string;
  error: string;
}

export interface RagReindexRunItem {
  id: number;
  runUuid: string;
  mode: 'mismatched_only' | 'all';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  targetEmbeddingModel: string;
  targetEmbeddingDim: number | null;
  totalDocs: number;
  processedDocs: number;
  succeededDocs: number;
  failedDocs: number;
  skippedDocs: number;
  progressPercent: number;
  errors: RagReindexErrorItem[];
  cacheCleared: boolean;
  triggeredBy: string | null;
  triggeredByName: string | null;
  triggeredByEmail: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  heartbeatAt: string | null;
  createdAt: string | null;
}

export interface RagHealthResponse {
  embedding: RagEmbeddingHealth;
  semanticCache: RagSemanticCacheHealth;
  reindex: {
    activeRun: RagReindexRunItem | null;
    recentRuns: RagReindexRunItem[];
  };
  permissions: {
    canManageCache: boolean;
    canTriggerReindex: boolean;
  };
}

export const QTND_PREFILL_RAG_STORAGE_KEY = 'qtnd_prefill_rag_from_feedback';

export interface QtndRagPrefillPayload {
  messageId: number;
  subjectId?: string | null;
  topicId?: string | null;
  title: string;
  question: string;
  reportReason?: string | null;
}

export interface ServerRagDocument {
  ma_tai_lieu: string;
  ten_tai_lieu: string;
  noi_dung: string;
  ma_chu_de?: string | null;
  ma_mon?: string | null;
  khoi_lop?: number | null;
  nguon?: string | null;
  giay_phep?: string | null;
  loai_tep?: string;
  duong_dan_tep?: string | null;
  ten_tep_goc?: string | null;
  storage_disk?: string | null;
  muc_truy_cap?: 'public' | 'free' | 'vip';
  nguon_loai?: 'manual' | 'lesson_sync';
  ma_bai_giang_nguon?: string | null;
  trang_thai: 'draft' | 'processing' | 'approved' | 'revoked' | 'archived';
  da_duyet: boolean;
  so_doan: number;
  lan_lap_chi_muc_cuoi?: string | null;
  rag_version?: number;
  rag_job_state?: 'idle' | 'running' | 'ready' | 'failed' | 'stale';
  rag_job_at?: string | null;
}

export interface AIDraftQuestion {
  ma_cau_hoi: string;
  ma_ngan_hang?: string | null;
  ten_ngan_hang?: string | null;
  bank_trang_thai?: string | null;
  bank_muc_truy_cap?: 'public' | 'free' | 'vip' | null;
  ma_chu_de: string;
  ten_chu_de?: string;
  ma_mon?: string;
  noi_dung: string;
  dinh_dang_cau: 'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan';
  muc_do: 'biet' | 'hieu' | 'van_dung';
  du_lieu_cau_hoi: Record<string, any>;
  dap_an_dung: Record<string, any>;
  loi_giai: string;
  sai_so_cho_phep?: number | null;
  muc_truy_cap?: 'public' | 'free' | 'vip';
  phien_ban?: number;
  da_duyet: boolean;
  trang_thai: string;
  sinh_boi_ai?: boolean;
  nguon_tai_lieu?: string | null;
  ten_tai_lieu?: string | null;
  nguon_chunk?: string | null;
  ma_tai_lieu?: string | null;
  created_at?: string;
}

export interface QuickMatrixAvailabilityResponse {
  subjectId: string;
  tier: 'public' | 'free' | 'vip';
  preset: {
    duration: number;
    mcqCount: number;
    trueFalseCount: number;
    shortAnswerCount: number;
    shortAnswerPoints: number;
  };
  available: {
    byFormat: Record<
      'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan',
      { total: number; biet: number; hieu: number; van_dung: number }
    >;
    phan_I: number;
    phan_II: number;
    phan_III: number;
    total: number;
  };
}

export interface AIChatRequestBody {
  message: string;
  sessionId?: string;
  questionId?: string;
  subjectId?: string;
  isExamMode?: boolean;
  hintLevel?: 1 | 2 | 3;
  imageBase64?: string;
  imageMime?: string;
  audioBase64?: string;
  audioMime?: string;
  allowExternal?: boolean;
}

export interface AIStreamCitationsEvent {
  sources?: string[];
  citations?: AICitationItem[];
  externalSources?: ExternalSourceCitation[];
  sourceTier?: 'internal_rag' | 'official_edu' | 'external_general';
  accuracyWarning?: string | null;
  confidenceScore?: number | null;
  grounded?: boolean;
  isExamMode?: boolean;
}

export interface AIStreamErrorEvent {
  message: string;
  code?: string;
}

export interface AIStreamHandlers {
  onCitations?: (payload: AIStreamCitationsEvent) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: AIChatResponse) => void;
  onError?: (payload: AIStreamErrorEvent) => void;
}

const ai = createScopedClient('/api/ai');

export const aiApi = {
  status: () => ai.get<AIStatusResponse>('/status'),
  history: () => ai.get<{ items: AIHistoryItem[]; quota: AIStatusResponse['quota'] }>('/history'),
  chat: (body: AIChatRequestBody) => ai.post<AIChatResponse>('/chat', body),
  streamChat: (body: AIChatRequestBody, handlers: AIStreamHandlers, signal?: AbortSignal) =>
    ai.streamPost(
      '/chat/stream',
      body,
      (eventName, rawData) => {
        let parsed: Record<string, any> | null = null;
        try {
          const obj = JSON.parse(rawData);
          if (obj && typeof obj === 'object') {
            parsed = obj as Record<string, any>;
          }
        } catch {
          return;
        }
        if (!parsed) return;

        if (eventName === 'citations') {
          handlers.onCitations?.(parsed as AIStreamCitationsEvent);
        } else if (eventName === 'delta' || eventName === 'token') {
          const text = typeof parsed.text === 'string' ? parsed.text : '';
          if (text) handlers.onDelta?.(text);
        } else if (eventName === 'done') {
          handlers.onDone?.(parsed as AIChatResponse);
        } else if (eventName === 'error') {
          handlers.onError?.({
            message:
              typeof parsed.message === 'string' && parsed.message
                ? parsed.message
                : 'Hệ thống AI gặp sự cố khi truyền dữ liệu.',
            code: typeof parsed.code === 'string' ? parsed.code : undefined,
          });
        }
      },
      { signal },
    ),
  feedback: (messageId: number, body: { helpful?: boolean; reportReason?: string }) =>
    ai.post<{ ok: boolean }>(`/messages/${messageId}/feedback`, body),
  explainMistake: (body: {
    questionId?: string;
    questionContent?: string;
    studentAnswer?: string;
    correctAnswer?: string;
    officialExplanation?: string;
  }) =>
    ai.post<{ explanation: string; mode: string; quota?: AIStatusResponse['quota'] }>('/explain-mistake', body),

  // QTND RAG Management & Indexing
  listRagDocuments: (params?: {
    page?: number;
    limit?: number;
    q?: string;
    subjectId?: string;
    status?: string;
    sourceKind?: string;
    includeContent?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    if (params?.status) qs.set('status', params.status);
    if (params?.sourceKind) qs.set('sourceKind', params.sourceKind);
    if (params?.includeContent) qs.set('includeContent', '1');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return ai.get<{
      items: ServerRagDocument[];
      total?: number;
      page?: number;
      limit?: number;
      hasMore?: boolean;
    }>(`/rag/documents${suffix}`);
  },
  getRagDocument: (docId: string) =>
    ai.get<{ document: ServerRagDocument }>(`/rag/documents/${encodeURIComponent(docId)}`),
  saveRagDocument: (body: {
    id?: string;
    title: string;
    subjectId?: string;
    topicId?: string;
    grade?: number;
    source?: string;
    license?: string;
    content?: string;
    status?: string;
    accessTier?: 'public' | 'free' | 'vip';
  }) => ai.post<{ document: ServerRagDocument; index?: any }>('/rag/documents', body),
  updateRagStatus: (docId: string, status: 'draft' | 'approved' | 'revoked' | 'archived') =>
    ai.patch<{ document: ServerRagDocument }>(`/rag/documents/${encodeURIComponent(docId)}/status`, { status }),
  uploadRagDocumentFile: (docId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return ai.post<{
      document: ServerRagDocument;
      file: {
        duong_dan_tep: string;
        ten_tep_goc: string;
        loai_tep: string;
        dung_luong: number;
        storage_disk: string;
      };
      index?: {
        ma_tai_lieu: string;
        so_doan?: number;
        queued?: boolean;
        rag_job_state?: string;
        warning?: string;
      } | null;
    }>(`/rag/documents/${encodeURIComponent(docId)}/file`, formData);
  },
  indexRagDocument: (docId: string) =>
    ai.post<{
      ma_tai_lieu: string;
      so_doan: number;
      embedding_model: string;
      engine: string;
      queued?: boolean;
      rag_job_state?: string;
      version?: number;
    }>(
      `/rag/index/${encodeURIComponent(docId)}`,
      {}
    ),

  // QTND AI Draft Question Generation, Approval & Quick QĐ 764 Exam Assembly
  generateDraftQuestions: (body: {
    ma_tai_lieu: string;
    so_cau: number;
    dinh_dang_cau: 'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan' | 'mixed';
    muc_do?: 'biet' | 'hieu' | 'van_dung';
    ma_chu_de?: string;
    ma_mon?: string;
    bankId?: string;
    tier?: 'public' | 'free' | 'vip';
  }) =>
    ai.post<{
      questions: AIDraftQuestion[];
      requestedCount: number;
      generatedCount: number;
      engine: string;
      requiresApproval: boolean;
    }>('/quiz/generate', body),
  listDraftQuestions: () => ai.get<{ items: AIDraftQuestion[] }>('/quiz/drafts'),
  updateDraftQuestion: (
    questionId: string,
    body: {
      bankId?: string | null;
      topicId: string;
      content: string;
      format: 'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan';
      level: 'biet' | 'hieu' | 'van_dung';
      options?: string[];
      answer: number | boolean[] | string;
      unit?: string;
      tolerance?: number | null;
      explanation: string;
      tier: 'public' | 'free' | 'vip';
    },
  ) => ai.put<{ question: AIDraftQuestion }>(`/quiz/drafts/${encodeURIComponent(questionId)}`, body),
  approveDraftQuestion: (
    questionId: string,
    body?: { bankId?: string | null; topicId?: string; tier?: 'public' | 'free' | 'vip' },
  ) => ai.post<{ question: AIDraftQuestion }>(`/quiz/drafts/${encodeURIComponent(questionId)}/approve`, body ?? {}),
  rejectDraftQuestion: (questionId: string) =>
    ai.delete<{ ok: boolean }>(`/quiz/drafts/${encodeURIComponent(questionId)}`),
  getExamAvailability: (subjectId: string, tier: 'public' | 'free' | 'vip') =>
    ai.get<QuickMatrixAvailabilityResponse>(
      `/exam/availability?subjectId=${encodeURIComponent(subjectId)}&tier=${encodeURIComponent(tier)}`,
    ),
  generateExamMatrix: (body: {
    subjectId: string;
    title: string;
    loai_de?: 'kiem_tra_dau_vao' | 'luyen_de' | 'thi_thu' | 'chuyen_de';
    thoi_gian_phut?: number;
    tier?: 'public' | 'free' | 'vip';
    mcqCount?: number;
    trueFalseCount?: number;
    shortAnswerCount?: number;
  }) =>
    ai.post<{
      exam: {
        ma_de: string;
        ma_mon: string;
        tieu_de: string;
        loai_de: string;
        thoi_gian_phut: number;
        thang_diem?: string | number;
        muc_truy_cap?: 'public' | 'free' | 'vip';
        trang_thai: string;
        questionCount: number;
      };
      requestedTotal: number;
      matchedTotal: number;
      tier?: 'public' | 'free' | 'vip';
      requiresApproval: boolean;
    }>('/exam/generate-matrix', body),

  // QTV AI Provider & API Key Config
  getConfig: () =>
    ai.get<{
      provider: string;
      model: string;
      configured: boolean;
      maskedKey: string;
      source: string;
      pythonAiConfigured: boolean;
      pythonAiReachable: boolean;
    }>('/config'),
  updateConfig: (body: { provider: 'gemini' | 'openai'; model: string; apiKey?: string }) =>
    ai.put<{
      provider: string;
      model: string;
      configured: boolean;
      maskedKey: string;
      source: string;
    }>('/config', body),
  testConfig: (body?: { provider?: string; model?: string; apiKey?: string }) =>
    ai.post<{ ok: boolean; provider?: string; model?: string; reply?: string; message: string }>(
      '/config/test',
      body || {}
    ),

  // Phase 3.2 — RAG Observability, Token Accounting & Feedback Loop (QTND + QTV)
  getObservabilitySummary: (params?: { days?: number; subjectId?: string }) =>
    ai.get<AiObservabilitySummary>('/observability/summary', { query: params }),
  listQueryLogs: (params?: {
    days?: number;
    subjectId?: string;
    sourceTier?: string;
    grounded?: string;
    isIdk?: string;
    isExamMode?: string;
    cacheHit?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => ai.get<RagQueryLogListResponse>('/observability/logs', { query: params }),
  listAiFeedback: (params?: {
    status?: 'open' | 'resolved' | 'all';
    type?: 'all' | 'reported' | 'not_helpful';
    subjectId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => ai.get<AiFeedbackListResponse>('/observability/feedback', { query: params }),
  resolveAiFeedback: (
    messageId: number,
    body: { status: 'open' | 'resolved'; resolutionNote?: string; linkedDocId?: string | null },
  ) =>
    ai.patch<{
      ok: boolean;
      item: {
        messageId: number;
        triageStatus: 'open' | 'resolved';
        resolutionNote: string | null;
        resolvedAt: string | null;
        linkedDocId: string | null;
      };
    }>(`/observability/feedback/${messageId}`, body),
  exportAiFeedbackJsonl: (params?: {
    messageId?: number;
    status?: 'open' | 'resolved' | 'all';
    type?: 'all' | 'reported' | 'not_helpful';
    subjectId?: string;
    search?: string;
    limit?: number;
  }) => ai.blob('/observability/feedback/export.jsonl', { query: params }),

  // Phase 3.4 — Semantic Cache & Auto-Reindex (QTV / QTND)
  getRagHealth: () => ai.get<RagHealthResponse>('/observability/rag-health'),
  clearSemanticCache: (scope: 'all' | 'expired' | 'mismatched_model' = 'all') =>
    ai.post<{
      ok: boolean;
      scope: string;
      deletedEntries: number;
      cacheStats: Partial<RagSemanticCacheHealth>;
    }>('/observability/cache/clear', { scope }),
  triggerRagReindex: (mode: 'mismatched_only' | 'all' = 'mismatched_only') =>
    ai.post<{
      queued: boolean;
      queueConnection?: string;
      message: string;
      run: RagReindexRunItem;
    }>('/observability/reindex', { mode }),
  getReindexRun: (runUuid: string) =>
    ai.get<{ run: RagReindexRunItem }>(`/observability/reindex/${encodeURIComponent(runUuid)}`),
};
