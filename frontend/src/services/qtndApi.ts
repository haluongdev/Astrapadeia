/**
 * Typed API facade for QTND (Quản trị nội dung) domain services:
 * - Question Banks (`/api/cms/qtnd/banks`)
 * - Questions, Status, Clone & Bulk Import (`/api/cms/qtnd/questions`)
 * - Exam Matrices & Strict Generation (`/api/cms/qtnd/matrices`)
 * - Grading & Regrade Queue (`/api/grading`)
 */
import { createScopedClient, request } from './http/apiClient';

export type AccessTier = 'public' | 'free' | 'vip';
export type BankStatus = 'active' | 'archived';
export type QuestionStatus = 'draft' | 'published' | 'archived';
export type QtndQuestionFormat = 'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan';
export type QtndQuestionLevel = 'biet' | 'hieu' | 'van_dung';

export interface QtndBankRow {
  ma_ngan_hang: string;
  ten_ngan_hang: string;
  ma_mon: string;
  ma_chu_de: string | null;
  khoi_lop?: number | null;
  muc_truy_cap: AccessTier;
  trang_thai: BankStatus;
  phien_ban: number;
  question_count?: number;
  published_count?: number;
  draft_count?: number;
  archived_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface QtndBankPayload {
  title: string;
  subjectId: string;
  topicId?: string | null;
  tier: AccessTier;
  status: BankStatus;
  expectedVersion?: number;
}

export interface QtndQuestionRow {
  ma_cau_hoi: string;
  ma_ngan_hang: string | null;
  ten_ngan_hang?: string | null;
  ma_chu_de: string;
  ten_chu_de?: string | null;
  ma_mon?: string | null;
  khoi_lop?: number | null;
  ma_cau_hoi_goc?: string | null;
  noi_dung: string;
  dinh_dang_cau: QtndQuestionFormat;
  muc_do: QtndQuestionLevel;
  du_lieu_cau_hoi: {
    phuong_an?: string[];
    menh_de?: Array<{ id: string; text: string }>;
    imageUrl?: string;
    don_vi?: string;
  };
  dap_an_dung: {
    index?: number;
    correctOptionIndex?: number;
    menh_de?: Record<string, boolean>;
    gia_tri?: string;
    shortAnswerKey?: string;
    dap_an?: string;
  };
  loi_giai: string | null;
  muc_truy_cap: AccessTier;
  bank_tier?: AccessTier | null;
  bank_status?: BankStatus | null;
  effective_tier?: AccessTier;
  is_hidden_by_bank?: boolean;
  in_use?: boolean;
  trang_thai: QuestionStatus;
  da_duyet?: boolean;
  the?: string[];
  sai_so_cho_phep?: number | null;
  phien_ban: number;
}

export interface QtndQuestionPayload {
  bankId: string;
  topicId: string;
  content: string;
  format: QtndQuestionFormat;
  level: QtndQuestionLevel;
  options?: string[];
  answer: number | boolean[] | string;
  explanation?: string;
  tier: AccessTier;
  status: QuestionStatus;
  tags?: string[];
  imageUrl?: string | null;
  tolerance?: number | null;
  unit?: string | null;
  expectedVersion?: number;
}

export interface QtndQuestionImageUploadResponse {
  url: string;
  assetId?: string;
  filename: string;
  size: number;
  mimeType: string;
}

export interface QtndImportItemResult {
  index?: number;
  row?: number;
  id?: string | null;
  state: 'ready' | 'imported' | 'duplicate' | 'invalid' | string;
  error?: string;
  message?: string;
  warning?: string;
  errors?: Record<string, string[]>;
}

export interface QtndImportResponse {
  items: QtndImportItemResult[];
  atomic?: boolean;
  rolledBack?: boolean;
  importedCount?: number;
  invalidCount?: number;
  duplicateCount?: number;
  warningCount?: number;
  message?: string;
}

export interface QtndBankListParams {
  subjectId?: string;
  tier?: string;
  status?: string;
  search?: string;
}

export interface QtndQuestionListParams {
  page?: number;
  bank?: string;
  subjectId?: string;
  topicId?: string;
  format?: string;
  level?: string;
  tier?: string;
  status?: string;
  search?: string;
}

export interface QtndMatrixCriterion {
  id?: number;
  ma_chu_de?: string | null;
  topicId?: string | null;
  dinh_dang_cau?: QtndQuestionFormat;
  format?: QtndQuestionFormat;
  muc_do?: QtndQuestionLevel;
  level?: QtndQuestionLevel;
  so_cau?: number;
  count?: number;
  diem_moi_cau?: string | number;
  pointCents?: number;
  phan_thi?: string;
}

export type QtndExamStatus = 'draft' | 'in_review' | 'scheduled' | 'published' | 'archived';

export interface QtndMatrixRow {
  ma_khuon: string;
  ten_khuon: string;
  ma_mon: string;
  ten_mon?: string;
  loai_de: 'luyen_de' | 'thi_thu' | 'chuyen_de' | 'kiem_tra_dau_vao';
  thoi_luong_phut: number;
  thang_diem: string;
  nguong_dat: string;
  trang_thai: 'active' | 'archived';
  phien_ban: number;
  tong_so_cau?: number;
  so_tieu_chi?: number;
  so_de_da_sinh?: number;
}

export interface QtndMatrixListParams {
  subjectId?: string;
  status?: string;
  examType?: string;
  q?: string;
}

export interface QtndExamRow {
  ma_de: string;
  ma_mon: string;
  ten_mon: string;
  tieu_de: string;
  ten_de: string;
  loai_de: 'luyen_de' | 'thi_thu' | 'chuyen_de' | 'kiem_tra_dau_vao';
  thoi_gian_phut: number;
  trang_thai: QtndExamStatus;
  muc_truy_cap: AccessTier;
  thang_diem: number;
  nguong_dat: number;
  nam: number | null;
  so_lan_lam_toi_da: number | null;
  mo_luc: string | null;
  dong_luc: string | null;
  xao_tron_cau: boolean;
  xao_tron_phuong_an: boolean;
  hien_dap_an: 'sau_khi_nop' | 'sau_khi_dong' | 'khong_hien';
  scheduled_publish_at?: string | null;
  slug?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  og_image?: string | null;
  phien_ban: number;
  ma_khuon: string | null;
  ten_khuon: string | null;
  so_cau_thuc_te: number;
  tong_diem_toi_da: number;
  so_cau_phan_1: number;
  so_cau_phan_2: number;
  so_cau_phan_3: number;
  so_luot_lam: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface QtndExamReplacementCandidate {
  ma_cau_hoi: string;
  noi_dung: string;
  dinh_dang_cau: QtndQuestionFormat;
  phan_thi_de_xuat: 'phan_I' | 'phan_II' | 'phan_III';
  muc_do: QtndQuestionLevel;
  ma_chu_de: string;
  ten_chu_de: string;
  ma_ngan_hang: string | null;
  ten_ngan_hang: string | null;
  effective_tier: AccessTier;
  same_topic: boolean;
  same_level: boolean;
  match_score: number;
}

export interface QtndExamQuestionRow {
  thu_tu: number;
  phan_thi: 'phan_I' | 'phan_II' | 'phan_III' | string;
  diem_toi_da: number;
  ma_cau_hoi: string;
  noi_dung: string;
  dinh_dang_cau: QtndQuestionFormat;
  muc_do: QtndQuestionLevel;
  du_lieu_cau_hoi: {
    phuong_an?: string[];
    menh_de?: Array<{ id: string; text: string }>;
    don_vi?: string;
    imageUrl?: string;
  };
  dap_an_dung: {
    index?: number;
    menh_de?: Record<string, boolean>;
    gia_tri?: string;
    dap_an?: string;
  };
  loi_giai: string;
  trang_thai: QuestionStatus;
  da_duyet: boolean;
  muc_truy_cap: AccessTier;
  effective_tier: AccessTier;
  ma_ngan_hang: string | null;
  ten_ngan_hang: string | null;
  bank_trang_thai: BankStatus | null;
  ma_chu_de: string;
  ten_chu_de: string | null;
  topic_trang_thai: string | null;
  sinh_boi_ai: boolean;
}

export interface QtndExamDetailResponse {
  item: QtndExamRow;
  questions: QtndExamQuestionRow[];
  validation: {
    canPublish: boolean;
    issues: string[];
    questionCount: number;
    totalScore: number;
    attemptCount: number;
  };
}

export interface QtndExamListParams {
  subjectId?: string;
  status?: string;
  tier?: string;
  examType?: string;
  q?: string;
  limit?: number;
}

export interface QtndMatrixPayload {
  title: string;
  subjectId: string;
  duration: number;
  examType: 'luyen_de' | 'thi_thu' | 'chuyen_de' | 'kiem_tra_dau_vao';
  passCents: number;
  status: 'active' | 'archived';
  criteria: Array<{
    topicId: string | null;
    format: QtndQuestionFormat;
    level: QtndQuestionLevel;
    count: number;
    pointCents: number;
  }>;
  expectedVersion?: number;
}

export interface GradingQueueItem {
  ma_bai_lam: string;
  ma_tai_khoan: string;
  full_name: string;
  email: string | null;
  ma_de: string | null;
  ten_de: string | null;
  ma_bai_luyen_tap: string | null;
  thoi_gian_bat_dau: string;
  thoi_gian_nop: string | null;
  tong_diem: number | string | null;
  trang_thai: string;
}

export interface RegradeHistoryRow {
  id: number;
  ma_bai_lam: string;
  diem_cu: number | string | null;
  diem_moi: number | string;
  ly_do: string;
  nguoi_thuc_hien: string;
  nguoi_thuc_hien_ten?: string | null;
  reviewer_name?: string | null;
  created_at: string;
}

export interface GradingAttemptAnswerItem {
  ma_cau_hoi: string;
  thu_tu: number;
  thu_tu_hien_thi?: number | null;
  phan_thi: string | null;
  dinh_dang_cau: string;
  muc_do: string;
  ma_chu_de: string;
  ten_chu_de: string;
  noi_dung: string;
  diem_dat: number;
  diem_toi_da: number;
  dap_an_da_luu: Record<string, unknown>;
  user_answer_summary: string;
  du_lieu_cau_hoi: Record<string, unknown>;
  dap_an_dung: Record<string, unknown>;
  dung_sai_tung_y: Record<string, boolean>;
}

export interface GradingAttemptAnswersResponse {
  attempt: {
    ma_bai_lam: string;
    ma_tai_khoan: string;
    full_name: string;
    email: string | null;
    ma_de: string | null;
    ten_de: string | null;
    thang_diem: number;
    xao_tron_cau?: boolean;
    xao_tron_phuong_an?: boolean;
    ma_bai_luyen_tap: string | null;
    tong_diem: number | null;
    trang_thai: string;
    so_cau_dung: number;
    so_cau_sai: number;
    so_cau_bo_trong: number;
    thoi_gian_bat_dau: string;
    thoi_gian_nop: string | null;
  };
  items: GradingAttemptAnswerItem[];
}

const qtnd = createScopedClient('/api/cms/qtnd');
const grading = createScopedClient('/api/grading');

export const qtndApi = {
  // Banks
  listBanks: (paramsOrSignal?: QtndBankListParams | AbortSignal, maybeSignal?: AbortSignal) => {
    const isSignal = typeof AbortSignal !== 'undefined' && paramsOrSignal instanceof AbortSignal;
    const params = isSignal ? undefined : (paramsOrSignal as QtndBankListParams | undefined);
    const signal = isSignal ? (paramsOrSignal as AbortSignal) : maybeSignal;
    const query = new URLSearchParams();
    if (params?.subjectId) query.set('subjectId', params.subjectId);
    if (params?.tier) query.set('tier', params.tier);
    if (params?.status) query.set('status', params.status);
    if (params?.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    return request<{ items: QtndBankRow[]; total?: number }>(
      `/api/cms/qtnd/banks${qs ? `?${qs}` : ''}`,
      { signal, cache: 'no-store' },
    );
  },
  getBank: (id: string) =>
    request<{ item: QtndBankRow }>(`/api/cms/qtnd/banks/${encodeURIComponent(id)}`, { cache: 'no-store' }),
  createBank: (body: QtndBankPayload) =>
    qtnd.post<{ item: QtndBankRow }>('/banks', body),
  updateBank: (id: string, body: QtndBankPayload) =>
    qtnd.put<{ item: QtndBankRow }>(`/banks/${encodeURIComponent(id)}`, body),
  updateBankStatus: (id: string, body: { status: BankStatus; expectedVersion: number }) =>
    qtnd.patch<{ item: QtndBankRow }>(`/banks/${encodeURIComponent(id)}/status`, body),

  // Questions
  listQuestions: (params?: QtndQuestionListParams, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.bank) query.set('bank', params.bank);
    if (params?.subjectId) query.set('subjectId', params.subjectId);
    if (params?.topicId) query.set('topicId', params.topicId);
    if (params?.format) query.set('format', params.format);
    if (params?.level) query.set('level', params.level);
    if (params?.tier) query.set('tier', params.tier);
    if (params?.status) query.set('status', params.status);
    if (params?.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    return request<{
      items: QtndQuestionRow[];
      hasMore?: boolean;
      total?: number;
      page?: number;
      pageSize?: number;
    }>(`/api/cms/qtnd/questions${qs ? `?${qs}` : ''}`, { signal, cache: 'no-store' });
  },
  getQuestion: (id: string) =>
    request<{ item: QtndQuestionRow }>(`/api/cms/qtnd/questions/${encodeURIComponent(id)}`, { cache: 'no-store' }),
  createQuestion: (body: QtndQuestionPayload) =>
    qtnd.post<{ item: QtndQuestionRow }>('/questions', body),
  updateQuestion: (id: string, body: QtndQuestionPayload) =>
    qtnd.put<{ item: QtndQuestionRow }>(`/questions/${encodeURIComponent(id)}`, body),
  updateQuestionStatus: (id: string, body: { status: QuestionStatus; expectedVersion: number }) =>
    qtnd.patch<{ item: QtndQuestionRow }>(`/questions/${encodeURIComponent(id)}/status`, body),
  cloneQuestion: (
    id: string,
    body?: { archiveOriginal?: boolean; expectedVersion?: number },
  ) =>
    qtnd.post<{ item: QtndQuestionRow; originalArchived?: boolean }>(
      `/questions/${encodeURIComponent(id)}/clone`,
      body ?? {},
    ),
  previewImportQuestions: (rows: unknown[], allowPartial = false) =>
    qtnd.post<QtndImportResponse>('/questions/import/preview', { rows, allowPartial }),
  importQuestions: (rows: unknown[], allowPartial = false) =>
    qtnd.post<QtndImportResponse>('/questions/import', { rows, allowPartial }),
  uploadQuestionImage: (file: File) => {
    const form = new FormData();
    const safeName = file.name?.trim() || 'question-image.png';
    form.set('image', file, safeName);
    return request<QtndQuestionImageUploadResponse>('/api/cms/qtnd/questions/upload-image', {
      method: 'POST',
      body: form,
    });
  },

  // Matrices
  listMatrices: (paramsOrSignal?: QtndMatrixListParams | AbortSignal, maybeSignal?: AbortSignal) => {
    const isSignal = typeof AbortSignal !== 'undefined' && paramsOrSignal instanceof AbortSignal;
    const params = isSignal ? undefined : (paramsOrSignal as QtndMatrixListParams | undefined);
    const signal = isSignal ? (paramsOrSignal as AbortSignal) : maybeSignal;
    const query = new URLSearchParams();
    if (params?.subjectId) query.set('subjectId', params.subjectId);
    if (params?.status) query.set('status', params.status);
    if (params?.examType) query.set('examType', params.examType);
    if (params?.q?.trim()) query.set('q', params.q.trim());
    const qs = query.toString();
    return request<{ items: QtndMatrixRow[] }>(
      `/api/cms/qtnd/matrices${qs ? `?${qs}` : ''}`,
      { signal, cache: 'no-store' },
    );
  },
  getMatrix: (id: string) =>
    request<{ item: QtndMatrixRow; criteria: QtndMatrixCriterion[] }>(
      `/api/cms/qtnd/matrices/${encodeURIComponent(id)}`,
      { cache: 'no-store' },
    ),
  createMatrix: (body: QtndMatrixPayload) =>
    qtnd.post<{ item: QtndMatrixRow; criteria: QtndMatrixCriterion[] }>('/matrices', body),
  updateMatrix: (id: string, body: QtndMatrixPayload) =>
    qtnd.put<{ item: QtndMatrixRow; criteria: QtndMatrixCriterion[] }>(`/matrices/${encodeURIComponent(id)}`, body),
  updateMatrixStatus: (id: string, body: { status: 'active' | 'archived'; expectedVersion: number }) =>
    qtnd.patch<{ item: QtndMatrixRow; criteria: QtndMatrixCriterion[] }>(
      `/matrices/${encodeURIComponent(id)}/status`,
      body,
    ),
  generateStrictExam: (
    id: string,
    body: { title: string; expectedVersion: number; requestId: string; tier?: AccessTier },
  ) =>
    qtnd.post<{ examId: string; questionCount: number; replayed: boolean }>(
      `/matrices/${encodeURIComponent(id)}/generate`,
      body,
    ),

  // Exams Management (Draft / Published / Archived)
  listExams: (params?: QtndExamListParams, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (params?.subjectId) query.set('subjectId', params.subjectId);
    if (params?.status) query.set('status', params.status);
    if (params?.tier) query.set('tier', params.tier);
    if (params?.examType) query.set('examType', params.examType);
    if (params?.q?.trim()) query.set('q', params.q.trim());
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request<{ items: QtndExamRow[]; total: number }>(
      `/api/cms/qtnd/exams${qs ? `?${qs}` : ''}`,
      { signal, cache: 'no-store' },
    );
  },
  getExam: (id: string) =>
    request<QtndExamDetailResponse>(`/api/cms/qtnd/exams/${encodeURIComponent(id)}`, {
      cache: 'no-store',
    }),
  updateExam: (
    id: string,
    body: {
      title?: string;
      duration?: number;
      examType?: 'luyen_de' | 'thi_thu' | 'chuyen_de' | 'kiem_tra_dau_vao';
      tier?: AccessTier;
      passCents?: number;
      year?: number | null;
      maxAttempts?: number | null;
      openAt?: string | null;
      closeAt?: string | null;
      shuffleQuestions?: boolean;
      shuffleOptions?: boolean;
      showAnswersPolicy?: 'sau_khi_nop' | 'sau_khi_dong' | 'khong_hien';
      slug?: string | null;
      metaTitle?: string | null;
      metaDescription?: string | null;
      ogImage?: string | null;
      expectedVersion: number;
    },
  ) => qtnd.patch<QtndExamDetailResponse>(`/exams/${encodeURIComponent(id)}`, body),
  updateExamStatus: (
    id: string,
    body: { status: QtndExamStatus; scheduledPublishAt?: string | null; expectedVersion: number },
  ) => qtnd.patch<QtndExamDetailResponse>(`/exams/${encodeURIComponent(id)}/status`, body),
  getExamReplacementCandidates: (
    id: string,
    params?: { questionId?: string; part?: 'phan_I' | 'phan_II' | 'phan_III'; q?: string; limit?: number },
  ) => {
    const query = new URLSearchParams();
    if (params?.questionId) query.set('questionId', params.questionId);
    if (params?.part) query.set('part', params.part);
    if (params?.q?.trim()) query.set('q', params.q.trim());
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request<{ examId: string; items: QtndExamReplacementCandidate[]; totalEligible: number }>(
      `/api/cms/qtnd/exams/${encodeURIComponent(id)}/replacement-candidates${qs ? `?${qs}` : ''}`,
      { cache: 'no-store' },
    );
  },
  swapExamQuestion: (
    id: string,
    questionId: string,
    body: { replacementQuestionId: string; expectedVersion: number },
  ) =>
    qtnd.post<QtndExamDetailResponse>(
      `/exams/${encodeURIComponent(id)}/questions/${encodeURIComponent(questionId)}/swap`,
      body,
    ),
  updateExamQuestions: (
    id: string,
    body: {
      expectedVersion: number;
      items: Array<{ ma_cau_hoi: string; phan_thi: 'phan_I' | 'phan_II' | 'phan_III'; diem_toi_da: number }>;
    },
  ) => qtnd.put<QtndExamDetailResponse>(`/exams/${encodeURIComponent(id)}/questions`, body),

  // Grading & Regrade
  listGradingQueue: () => grading.get<{ items: GradingQueueItem[] }>('/queue'),
  getGradingAttemptAnswers: (attemptId: string) =>
    grading.get<GradingAttemptAnswersResponse>(`/${encodeURIComponent(attemptId)}/answers`),
  getGradingHistory: (attemptId: string) =>
    grading.get<{ items: RegradeHistoryRow[] }>(`/${encodeURIComponent(attemptId)}/history`),
  regradeAttempt: (
    attemptId: string,
    body: {
      newScore?: number;
      questionId?: string;
      propositionBreakdown?: Record<string, boolean>;
      answers?: Record<string, Record<string, unknown>>;
      reason: string;
    },
  ) =>
    grading.post<{
      attemptId: string;
      oldScore: number | null;
      newScore: number;
      reason: string;
      status?: string;
    }>(`/${encodeURIComponent(attemptId)}/regrade`, body),
};
