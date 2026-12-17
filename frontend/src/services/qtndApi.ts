/**
 * Typed API facade for QTND (Quản trị nội dung) domain services:
 * - Question Banks (`/api/cms/qtnd/banks`)
 * - Questions & Bulk Import (`/api/cms/qtnd/questions`)
 * - Exam Matrices & Strict Generation (`/api/cms/qtnd/matrices`)
 * - Grading & Regrade Queue (`/api/grading`)
 */
import { createScopedClient, request } from './http/apiClient';

export interface QtndBankRow {
  ma_ngan_hang: string;
  ten_ngan_hang: string;
  ma_mon: string;
  ma_chu_de: string | null;
  khoi_lop?: number | null;
  muc_truy_cap: 'public' | 'free' | 'vip';
  trang_thai: 'active' | 'archived';
  phien_ban: number;
  created_at?: string;
  updated_at?: string;
}

export interface QtndBankPayload {
  title: string;
  subjectId: string;
  topicId?: string | null;
  tier: 'public' | 'free' | 'vip';
  status: 'active' | 'archived';
  expectedVersion?: number;
}

export type QtndQuestionFormat = 'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan';
export type QtndQuestionLevel = 'biet' | 'hieu' | 'van_dung';

export interface QtndQuestionRow {
  ma_cau_hoi: string;
  ma_ngan_hang: string | null;
  ma_chu_de: string;
  noi_dung: string;
  dinh_dang_cau: QtndQuestionFormat;
  muc_do: QtndQuestionLevel;
  du_lieu_cau_hoi: {
    phuong_an?: string[];
    menh_de?: Array<{ id: string; text: string }>;
    imageUrl?: string;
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
  muc_truy_cap: 'public' | 'free' | 'vip';
  trang_thai: 'draft' | 'published' | 'archived';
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
  tier: 'public' | 'free' | 'vip';
  status: 'draft' | 'published' | 'archived';
  tags?: string[];
  imageUrl?: string | null;
  tolerance?: number | null;
  expectedVersion?: number;
}

export interface QtndImportItemResult {
  index?: number;
  row?: number;
  id?: string;
  state: 'ready' | 'imported' | 'duplicate' | 'invalid' | string;
  message?: string;
  errors?: Record<string, string[]>;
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

export interface QtndMatrixRow {
  ma_khuon: string;
  ten_khuon: string;
  ma_mon: string;
  loai_de: 'luyen_de' | 'thi_thu' | 'chuyen_de' | 'kiem_tra_dau_vao';
  thoi_luong_phut: number;
  thang_diem: string;
  nguong_dat: string;
  trang_thai: 'active' | 'archived';
  phien_ban: number;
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
  reviewer_name?: string | null;
  created_at: string;
}

const qtnd = createScopedClient('/api/cms/qtnd');
const grading = createScopedClient('/api/grading');

export const qtndApi = {
  // Banks
  listBanks: (signal?: AbortSignal) =>
    request<{ items: QtndBankRow[] }>('/api/cms/qtnd/banks', { signal, cache: 'no-store' }),
  getBank: (id: string) =>
    request<{ item: QtndBankRow }>(`/api/cms/qtnd/banks/${encodeURIComponent(id)}`, { cache: 'no-store' }),
  createBank: (body: QtndBankPayload) =>
    qtnd.post<{ item: QtndBankRow }>('/banks', body),
  updateBank: (id: string, body: QtndBankPayload) =>
    qtnd.put<{ item: QtndBankRow }>(`/banks/${encodeURIComponent(id)}`, body),

  // Questions
  listQuestions: (params?: { page?: number; bank?: string }, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.bank) query.set('bank', params.bank);
    const qs = query.toString();
    return request<{ items: QtndQuestionRow[]; hasMore?: boolean }>(
      `/api/cms/qtnd/questions${qs ? `?${qs}` : ''}`,
      { signal, cache: 'no-store' },
    );
  },
  getQuestion: (id: string) =>
    request<{ item: QtndQuestionRow }>(`/api/cms/qtnd/questions/${encodeURIComponent(id)}`, { cache: 'no-store' }),
  createQuestion: (body: QtndQuestionPayload) =>
    qtnd.post<{ item: QtndQuestionRow }>('/questions', body),
  updateQuestion: (id: string, body: QtndQuestionPayload) =>
    qtnd.put<{ item: QtndQuestionRow }>(`/questions/${encodeURIComponent(id)}`, body),
  previewImportQuestions: (rows: unknown[]) =>
    qtnd.post<{ items: QtndImportItemResult[] }>('/questions/import/preview', { rows }),
  importQuestions: (rows: unknown[]) =>
    qtnd.post<{ items: QtndImportItemResult[] }>('/questions/import', { rows }),

  // Matrices
  listMatrices: (signal?: AbortSignal) =>
    request<{ items: QtndMatrixRow[] }>('/api/cms/qtnd/matrices', { signal, cache: 'no-store' }),
  getMatrix: (id: string) =>
    request<{ item: QtndMatrixRow; criteria: QtndMatrixCriterion[] }>(
      `/api/cms/qtnd/matrices/${encodeURIComponent(id)}`,
      { cache: 'no-store' },
    ),
  createMatrix: (body: QtndMatrixPayload) =>
    qtnd.post<{ item: QtndMatrixRow; criteria: QtndMatrixCriterion[] }>('/matrices', body),
  updateMatrix: (id: string, body: QtndMatrixPayload) =>
    qtnd.put<{ item: QtndMatrixRow; criteria: QtndMatrixCriterion[] }>(`/matrices/${encodeURIComponent(id)}`, body),
  generateStrictExam: (
    id: string,
    body: { title: string; expectedVersion: number; requestId: string },
  ) =>
    qtnd.post<{ examId: string; questionCount: number; replayed: boolean }>(
      `/matrices/${encodeURIComponent(id)}/generate`,
      body,
    ),

  // Grading & Regrade
  listGradingQueue: () => grading.get<{ items: GradingQueueItem[] }>('/queue'),
  getGradingHistory: (attemptId: string) =>
    grading.get<{ items: RegradeHistoryRow[] }>(`/${encodeURIComponent(attemptId)}/history`),
  regradeAttempt: (
    attemptId: string,
    body: {
      newScore?: number;
      questionId?: string;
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
