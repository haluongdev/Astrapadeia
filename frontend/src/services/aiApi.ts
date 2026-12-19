/** Trợ lý AI, Vector RAG, Giải thích lỗi sai & AI Sinh Câu Hỏi / Đề Thi — /api/ai/* */
import { createScopedClient } from './http/apiClient';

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
  notice: string;
}

export interface AICitationItem {
  ma_tai_lieu: string;
  ten_tai_lieu: string;
  thu_tu_doan?: number | null;
  diem?: number;
  trich_doan?: string;
}

export interface ExternalSourceCitation {
  title: string;
  url: string;
  domain: string;
  sourceTier: 'internal_rag' | 'official_edu' | 'external_general';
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
  quota: {
    isVip: boolean;
    usedToday: number;
    dailyLimit: number;
    remainingToday: number;
  };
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
  trang_thai: 'draft' | 'processing' | 'approved' | 'revoked' | 'archived';
  da_duyet: boolean;
  so_doan: number;
  lan_lap_chi_muc_cuoi?: string | null;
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

const ai = createScopedClient('/api/ai');

export const aiApi = {
  status: () => ai.get<AIStatusResponse>('/status'),
  history: () => ai.get<{ items: any[]; quota: AIStatusResponse['quota'] }>('/history'),
  chat: (body: {
    message: string;
    sessionId?: string;
    questionId?: string;
    subjectId?: string;
    isExamMode?: boolean;
    imageBase64?: string;
    imageMime?: string;
    audioBase64?: string;
    audioMime?: string;
    allowExternal?: boolean;
  }) => ai.post<AIChatResponse>('/chat', body),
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
  listRagDocuments: () => ai.get<{ items: ServerRagDocument[] }>('/rag/documents'),
  saveRagDocument: (body: {
    id?: string;
    title: string;
    subjectId?: string;
    grade?: number;
    source?: string;
    license?: string;
    content?: string;
    status?: string;
  }) => ai.post<{ document: ServerRagDocument; index?: any }>('/rag/documents', body),
  updateRagStatus: (docId: string, status: 'draft' | 'approved' | 'revoked' | 'archived') =>
    ai.patch<{ document: ServerRagDocument }>(`/rag/documents/${encodeURIComponent(docId)}/status`, { status }),
  indexRagDocument: (docId: string) =>
    ai.post<{ ma_tai_lieu: string; so_doan: number; embedding_model: string; engine: string }>(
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
};
