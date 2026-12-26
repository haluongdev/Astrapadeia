import type {
  AccessTier,
  BankStatus,
  QtndBankPayload,
  QtndBankRow,
  QtndQuestionFormat,
  QtndQuestionLevel,
  QtndQuestionPayload,
  QtndQuestionRow,
  QuestionStatus,
} from '../../../services/qtndApi';
import {
  isInternalQuestionImageUrl,
  isValidQuestionImageUrl,
  QUESTION_IMAGE_ACCEPT_ATTR,
  QUESTION_IMAGE_ALLOWED_EXTENSIONS,
  QUESTION_IMAGE_ALLOWED_MIME_TYPES,
  QUESTION_IMAGE_MAX_BYTES,
  QUESTION_IMAGE_MEDIA_PREFIX,
  resolveQuestionImageUrl,
  validateQuestionImageFile,
} from '../../../utils/questionMedia';

export {
  isInternalQuestionImageUrl,
  isValidQuestionImageUrl,
  QUESTION_IMAGE_ACCEPT_ATTR,
  QUESTION_IMAGE_ALLOWED_EXTENSIONS,
  QUESTION_IMAGE_ALLOWED_MIME_TYPES,
  QUESTION_IMAGE_MAX_BYTES,
  QUESTION_IMAGE_MEDIA_PREFIX,
  resolveQuestionImageUrl,
  validateQuestionImageFile,
};

export type Row = Record<string, unknown>;
export type Mode = 'banks' | 'questions' | 'matrices' | 'rag';

export const TIER_RANK: Record<AccessTier, number> = {
  public: 0,
  free: 1,
  vip: 2,
};

export const TIER_OPTIONS: Array<{ value: AccessTier; label: string; shortLabel: string }> = [
  { value: 'public', label: 'Công khai (Public — Khách & Học sinh)', shortLabel: 'Public' },
  { value: 'free', label: 'Miễn phí (Free — Tài khoản đăng nhập)', shortLabel: 'Free' },
  { value: 'vip', label: 'Hội viên VIP (VIP / PRE)', shortLabel: 'VIP' },
];

export const TIER_LABELS: Record<string, string> = {
  public: 'Công khai (Public)',
  free: 'Miễn phí (Free)',
  vip: 'Hội viên VIP',
};

export const FORMAT_LABELS: Record<string, string> = {
  nhieu_lua_chon: 'Phần I · Nhiều lựa chọn',
  dung_sai: 'Phần II · Đúng / Sai 4 ý',
  tra_loi_ngan: 'Phần III · Trả lời ngắn',
};

export const LEVEL_LABELS: Record<string, string> = {
  biet: 'Nhận biết',
  hieu: 'Thông hiểu',
  van_dung: 'Vận dụng',
};

export const EXAM_TYPE_LABELS: Record<string, string> = {
  thi_thu: 'Đề thi thử THPT',
  luyen_de: 'Đề luyện tập',
  chuyen_de: 'Đề theo chuyên đề',
  kiem_tra_dau_vao: 'Kiểm tra đầu vào',
};

export const STATUS_META: Record<string, { label: string; cls: string }> = {
  active: {
    label: 'Đang hoạt động',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  published: {
    label: 'Đã xuất bản',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  approved: {
    label: 'Đã duyệt (AI RAG)',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  draft: {
    label: 'Bản nháp',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  in_review: {
    label: 'Chờ duyệt',
    cls: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  },
  scheduled: {
    label: 'Hẹn giờ xuất bản',
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  processing: {
    label: 'Đang lập chỉ mục',
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  revoked: {
    label: 'Đã thu hồi',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  archived: {
    label: 'Lưu trữ',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  },
};

export const RAG_JOB_STATE_LABELS: Record<string, string> = {
  ready: 'Sẵn sàng tra cứu',
  running: 'Đang lập chỉ mục',
  stale: 'Cần lập chỉ mục lại',
  failed: 'Lập chỉ mục lỗi',
  idle: 'Chưa lập chỉ mục',
};

export const RAG_JOB_STATE_META: Record<string, { label: string; cls: string }> = {
  ready: {
    label: 'Sẵn sàng tra cứu',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  running: {
    label: 'Đang lập chỉ mục…',
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  stale: {
    label: 'Cần lập chỉ mục lại',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  failed: {
    label: 'Lập chỉ mục lỗi',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  },
  idle: {
    label: 'Chưa lập chỉ mục',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
  },
};

export const RAG_ALLOWED_EXTENSIONS = ['pdf', 'docx', 'pptx', 'txt', 'csv'] as const;
export const RAG_ACCEPT_ATTR = '.pdf,.docx,.pptx,.txt,.csv';
export const RAG_MAX_FILE_BYTES = 20 * 1024 * 1024;

export interface Qd764SubjectPreset {
  duration: number;
  mcqCount: number;
  trueFalseCount: number;
  shortAnswerCount: number;
  shortAnswerPointCents: number;
  label: string;
}

export function normalizeSubjectCodeForPreset(subjectId: string): string {
  const norm = subjectId.trim().toUpperCase();
  if (norm === 'TOAN' || norm === 'TOÁN') return 'TOAN';
  if (norm === 'TIENG_ANH' || norm === 'ANH') return 'TIENG_ANH';
  if (norm === 'LICH_SU' || norm === 'SU') return 'LICH_SU';
  if (norm === 'VAT_LI' || norm === 'LY' || norm === 'LI') return 'VAT_LI';
  if (norm === 'HOA_HOC' || norm === 'HOA') return 'HOA_HOC';
  if (norm === 'SINH_HOC' || norm === 'SINH') return 'SINH_HOC';
  if (norm === 'DIA_LI' || norm === 'DIA') return 'DIA_LI';
  if (norm === 'KTPL' || norm === 'GDKT_PL') return 'KTPL';
  return norm || 'TOAN';
}

export function getQd764Preset(subjectId: string): Qd764SubjectPreset {
  const code = normalizeSubjectCodeForPreset(subjectId);
  if (code === 'TOAN') {
    return {
      duration: 90,
      mcqCount: 12,
      trueFalseCount: 4,
      shortAnswerCount: 6,
      shortAnswerPointCents: 50,
      label: 'Toán (90 phút · 12 / 4 / 6 = 10.00đ)',
    };
  }
  if (code === 'TIENG_ANH') {
    return {
      duration: 50,
      mcqCount: 40,
      trueFalseCount: 0,
      shortAnswerCount: 0,
      shortAnswerPointCents: 25,
      label: 'Tiếng Anh (50 phút · 40 / 0 / 0 = 10.00đ)',
    };
  }
  if (code === 'LICH_SU') {
    return {
      duration: 50,
      mcqCount: 24,
      trueFalseCount: 4,
      shortAnswerCount: 0,
      shortAnswerPointCents: 25,
      label: 'Lịch sử (50 phút · 24 / 4 / 0 = 10.00đ)',
    };
  }
  return {
    duration: 50,
    mcqCount: 18,
    trueFalseCount: 4,
    shortAnswerCount: 6,
    shortAnswerPointCents: 25,
    label: 'KHTN / Địa lí / KTPL (50 phút · 18 / 4 / 6 = 10.00đ)',
  };
}

export function buildQd764MatrixCriteria(subjectId: string): Array<{
  topicId: string | null;
  format: QtndQuestionFormat;
  level: QtndQuestionLevel;
  count: number;
  pointCents: number;
}> {
  const code = normalizeSubjectCodeForPreset(subjectId);
  if (code === 'TOAN') {
    return [
      { topicId: null, format: 'nhieu_lua_chon', level: 'biet', count: 4, pointCents: 25 },
      { topicId: null, format: 'nhieu_lua_chon', level: 'hieu', count: 5, pointCents: 25 },
      { topicId: null, format: 'nhieu_lua_chon', level: 'van_dung', count: 3, pointCents: 25 },
      { topicId: null, format: 'dung_sai', level: 'biet', count: 1, pointCents: 100 },
      { topicId: null, format: 'dung_sai', level: 'hieu', count: 1, pointCents: 100 },
      { topicId: null, format: 'dung_sai', level: 'van_dung', count: 2, pointCents: 100 },
      { topicId: null, format: 'tra_loi_ngan', level: 'biet', count: 2, pointCents: 50 },
      { topicId: null, format: 'tra_loi_ngan', level: 'hieu', count: 2, pointCents: 50 },
      { topicId: null, format: 'tra_loi_ngan', level: 'van_dung', count: 2, pointCents: 50 },
    ];
  }
  if (code === 'TIENG_ANH') {
    return [
      { topicId: null, format: 'nhieu_lua_chon', level: 'biet', count: 16, pointCents: 25 },
      { topicId: null, format: 'nhieu_lua_chon', level: 'hieu', count: 14, pointCents: 25 },
      { topicId: null, format: 'nhieu_lua_chon', level: 'van_dung', count: 10, pointCents: 25 },
    ];
  }
  if (code === 'LICH_SU') {
    return [
      { topicId: null, format: 'nhieu_lua_chon', level: 'biet', count: 10, pointCents: 25 },
      { topicId: null, format: 'nhieu_lua_chon', level: 'hieu', count: 8, pointCents: 25 },
      { topicId: null, format: 'nhieu_lua_chon', level: 'van_dung', count: 6, pointCents: 25 },
      { topicId: null, format: 'dung_sai', level: 'biet', count: 1, pointCents: 100 },
      { topicId: null, format: 'dung_sai', level: 'hieu', count: 1, pointCents: 100 },
      { topicId: null, format: 'dung_sai', level: 'van_dung', count: 2, pointCents: 100 },
    ];
  }
  return [
    { topicId: null, format: 'nhieu_lua_chon', level: 'biet', count: 7, pointCents: 25 },
    { topicId: null, format: 'nhieu_lua_chon', level: 'hieu', count: 6, pointCents: 25 },
    { topicId: null, format: 'nhieu_lua_chon', level: 'van_dung', count: 5, pointCents: 25 },
    { topicId: null, format: 'dung_sai', level: 'biet', count: 1, pointCents: 100 },
    { topicId: null, format: 'dung_sai', level: 'hieu', count: 1, pointCents: 100 },
    { topicId: null, format: 'dung_sai', level: 'van_dung', count: 2, pointCents: 100 },
    { topicId: null, format: 'tra_loi_ngan', level: 'biet', count: 2, pointCents: 25 },
    { topicId: null, format: 'tra_loi_ngan', level: 'hieu', count: 2, pointCents: 25 },
    { topicId: null, format: 'tra_loi_ngan', level: 'van_dung', count: 2, pointCents: 25 },
  ];
}

/** Parses a decimal string accepting both Vietnamese comma (",") and dot ("."). */
export function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (normalized === '' || !/^-?\d*(\.\d*)?$/.test(normalized) || normalized === '.' || normalized === '-' || normalized === '-.') {
    return null;
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

export function formatCentsDisplay(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return (safe / 100).toFixed(2);
}

export const inputCls = 'qtnd-input w-full';
export const btnSecondary =
  'rounded-lg border border-slate-700 bg-[#0b1120] hover:border-emerald-500/60 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer';
export const btnPrimary =
  'rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-bold text-white disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer';

export interface BankDraft {
  title: string;
  subjectId: string;
  topicId: string | null;
  tier: AccessTier;
  status: BankStatus;
}

export interface QuestionDraft {
  bankId: string;
  topicId: string;
  content: string;
  format: QtndQuestionFormat;
  level: QtndQuestionLevel;
  options: [string, string, string, string];
  mcqAnswer: number;
  tfAnswers: [boolean, boolean, boolean, boolean];
  shortAnswer: string;
  unit: string;
  tolerance: string;
  explanation: string;
  tier: AccessTier;
  status: QuestionStatus;
  tags: string[];
  imageUrl: string;
}

export const EMPTY_BANK_DRAFT: BankDraft = {
  title: '',
  subjectId: '',
  topicId: null,
  tier: 'free',
  status: 'active',
};

export const EMPTY_QUESTION_DRAFT: QuestionDraft = {
  bankId: '',
  topicId: '',
  content: '',
  format: 'nhieu_lua_chon',
  level: 'biet',
  options: ['', '', '', ''],
  mcqAnswer: 0,
  tfAnswers: [true, false, true, false],
  shortAnswer: '',
  unit: '',
  tolerance: '',
  explanation: '',
  tier: 'free',
  status: 'draft',
  tags: [],
  imageUrl: '',
};

export const pretty = (value: unknown) => JSON.stringify(value, null, 2);
export const str = (value: unknown) => (typeof value === 'string' ? value : '');
export const asObject = (v: unknown): Row =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : {};

export const QUESTION_TAG_MAX_COUNT = 30;
export const QUESTION_TAG_MAX_LENGTH = 60;
export const QUESTION_TAG_QUICK_SUGGESTIONS: readonly string[] = [
  'Đề minh họa 2026',
  'Bài toán thực tế',
  'Câu trọng tâm',
  'Hay nhầm lẫn',
];

export function normalizeCompare(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Normalizes a single question tag while preserving natural accented Vietnamese:
 * only trims outer spaces, collapses consecutive whitespace, and caps length.
 */
export function normalizeQuestionTag(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, QUESTION_TAG_MAX_LENGTH)
    .trim();
}

export function questionTagKey(tag: string): string {
  return normalizeQuestionTag(tag).toLocaleLowerCase('vi');
}

/**
 * Normalizes a tag list: cleans whitespace, drops empty entries, deduplicates
 * case-insensitively (preserving first-seen casing & order), and enforces max count.
 */
export function normalizeQuestionTags(
  tags: readonly string[],
  maxCount = QUESTION_TAG_MAX_COUNT,
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    if (result.length >= maxCount) break;
    const clean = normalizeQuestionTag(raw);
    if (!clean) continue;
    const key = clean.toLocaleLowerCase('vi');
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

/**
 * Parses comma-separated tag input and appends normalized, deduplicated tags
 * onto the existing tag list without stripping Vietnamese diacritics.
 */
export function appendQuestionTagsFromRaw(
  existingTags: readonly string[],
  rawInput: string,
  maxCount = QUESTION_TAG_MAX_COUNT,
): string[] {
  const parts = rawInput.split(',');
  return normalizeQuestionTags([...existingTags, ...parts], maxCount);
}

export function hasQuestionTag(tags: readonly string[], candidate: string): boolean {
  const key = questionTagKey(candidate);
  if (!key) return false;
  return tags.some((tag) => questionTagKey(tag) === key);
}

export function effectiveTierOf(
  bankTier: AccessTier | null | undefined,
  questionTier: AccessTier,
): AccessTier {
  const bRank = bankTier ? (TIER_RANK[bankTier] ?? 0) : 0;
  const qRank = TIER_RANK[questionTier] ?? 1;
  const max = Math.max(bRank, qRank);
  return max === 2 ? 'vip' : max === 1 ? 'free' : 'public';
}

export function bankRowToDraft(row: QtndBankRow): BankDraft {
  return {
    title: row.ten_ngan_hang ?? '',
    subjectId: row.ma_mon ?? '',
    topicId: row.ma_chu_de ?? null,
    tier: row.muc_truy_cap ?? 'free',
    status: row.trang_thai ?? 'active',
  };
}

export function bankDraftToPayload(
  draft: BankDraft,
  expectedVersion?: number,
): QtndBankPayload {
  const payload: QtndBankPayload = {
    title: draft.title.trim(),
    subjectId: draft.subjectId,
    topicId: draft.topicId || null,
    tier: draft.tier,
    status: draft.status,
  };
  if (expectedVersion !== undefined) {
    payload.expectedVersion = expectedVersion;
  }
  return payload;
}

export function questionRowToDraft(row: QtndQuestionRow): QuestionDraft {
  const p = row.du_lieu_cau_hoi ?? {};
  const a = row.dap_an_dung ?? {};
  const format: QtndQuestionFormat = row.dinh_dang_cau ?? 'nhieu_lua_chon';

  const rawOptions =
    format === 'dung_sai'
      ? Array.isArray(p.menh_de)
        ? p.menh_de.map((m) => String(m?.text ?? ''))
        : []
      : Array.isArray(p.phuong_an)
        ? p.phuong_an.map((o) => String(o ?? ''))
        : [];
  const options: [string, string, string, string] = [
    rawOptions[0] ?? '',
    rawOptions[1] ?? '',
    rawOptions[2] ?? '',
    rawOptions[3] ?? '',
  ];

  const tfMap = a.menh_de ?? {};
  const tfAnswers: [boolean, boolean, boolean, boolean] = [
    Boolean(tfMap.a),
    Boolean(tfMap.b),
    Boolean(tfMap.c),
    Boolean(tfMap.d),
  ];

  const mcqAnswer =
    typeof a.index === 'number'
      ? a.index
      : typeof a.correctOptionIndex === 'number'
        ? a.correctOptionIndex
        : 0;

  const shortAnswer =
    a.gia_tri !== undefined
      ? String(a.gia_tri)
      : a.shortAnswerKey !== undefined
        ? String(a.shortAnswerKey)
        : a.dap_an !== undefined
          ? String(a.dap_an)
          : '';

  return {
    bankId: row.ma_ngan_hang ?? '',
    topicId: row.ma_chu_de ?? '',
    content: row.noi_dung ?? '',
    format,
    level: row.muc_do ?? 'biet',
    options,
    mcqAnswer: Math.max(0, Math.min(3, mcqAnswer)),
    tfAnswers,
    shortAnswer,
    unit: typeof p.don_vi === 'string' ? p.don_vi : '',
    tolerance:
      row.sai_so_cho_phep !== null && row.sai_so_cho_phep !== undefined
        ? String(row.sai_so_cho_phep)
        : '',
    explanation: row.loi_giai ?? '',
    tier: row.muc_truy_cap ?? 'free',
    status: row.trang_thai ?? 'draft',
    tags: Array.isArray(row.the) ? normalizeQuestionTags(row.the.map((t) => String(t))) : [],
    imageUrl: typeof p.imageUrl === 'string' ? p.imageUrl : '',
  };
}

export function questionDraftToPayload(
  draft: QuestionDraft,
  expectedVersion?: number,
): QtndQuestionPayload {
  const answer: number | boolean[] | string =
    draft.format === 'nhieu_lua_chon'
      ? draft.mcqAnswer
      : draft.format === 'dung_sai'
        ? [...draft.tfAnswers]
        : draft.shortAnswer.trim();

  const parsedTol =
    draft.format === 'tra_loi_ngan' && draft.tolerance.trim() !== ''
      ? parseDecimalInput(draft.tolerance)
      : null;

  const payload: QtndQuestionPayload = {
    bankId: draft.bankId,
    topicId: draft.topicId,
    content: draft.content,
    format: draft.format,
    level: draft.level,
    answer,
    explanation: draft.explanation,
    tier: draft.tier,
    status: draft.status,
    tags: normalizeQuestionTags(draft.tags),
  };

  if (draft.format === 'nhieu_lua_chon' || draft.format === 'dung_sai') {
    payload.options = [...draft.options];
  }
  if (draft.format === 'tra_loi_ngan') {
    if (draft.unit.trim()) {
      payload.unit = draft.unit.trim();
    }
    if (parsedTol !== null && Number.isFinite(parsedTol)) {
      payload.tolerance = parsedTol;
    }
  }
  if (draft.imageUrl.trim()) {
    payload.imageUrl = draft.imageUrl.trim();
  }
  if (expectedVersion !== undefined) {
    payload.expectedVersion = expectedVersion;
  }
  return payload;
}

export function questionPayloadToDraft(raw: Row, fallback: QuestionDraft): QuestionDraft {
  const format: QtndQuestionFormat =
    raw.format === 'dung_sai' || raw.format === 'tra_loi_ngan' || raw.format === 'nhieu_lua_chon'
      ? raw.format
      : fallback.format;
  const level: QtndQuestionLevel =
    raw.level === 'biet' || raw.level === 'hieu' || raw.level === 'van_dung'
      ? raw.level
      : fallback.level;
  const tier: AccessTier =
    raw.tier === 'public' || raw.tier === 'free' || raw.tier === 'vip'
      ? raw.tier
      : fallback.tier;
  const status: QuestionStatus =
    raw.status === 'draft' || raw.status === 'published' || raw.status === 'archived'
      ? raw.status
      : fallback.status;

  const rawOpts = Array.isArray(raw.options) ? raw.options.map((o) => String(o ?? '')) : fallback.options;
  const options: [string, string, string, string] = [
    rawOpts[0] ?? '',
    rawOpts[1] ?? '',
    rawOpts[2] ?? '',
    rawOpts[3] ?? '',
  ];

  const tfAnswers: [boolean, boolean, boolean, boolean] =
    format === 'dung_sai' && Array.isArray(raw.answer) && raw.answer.length === 4
      ? [Boolean(raw.answer[0]), Boolean(raw.answer[1]), Boolean(raw.answer[2]), Boolean(raw.answer[3])]
      : fallback.tfAnswers;

  const mcqAnswer =
    format === 'nhieu_lua_chon' && typeof raw.answer === 'number' && raw.answer >= 0 && raw.answer <= 3
      ? Math.trunc(raw.answer)
      : fallback.mcqAnswer;

  const shortAnswer =
    format === 'tra_loi_ngan' && (typeof raw.answer === 'string' || typeof raw.answer === 'number')
      ? String(raw.answer)
      : fallback.shortAnswer;

  return {
    bankId: typeof raw.bankId === 'string' ? raw.bankId : fallback.bankId,
    topicId: typeof raw.topicId === 'string' ? raw.topicId : fallback.topicId,
    content: typeof raw.content === 'string' ? raw.content : fallback.content,
    format,
    level,
    options,
    mcqAnswer,
    tfAnswers,
    shortAnswer,
    unit:
      typeof raw.unit === 'string'
        ? raw.unit
        : typeof raw.don_vi === 'string'
          ? raw.don_vi
          : fallback.unit,
    tolerance:
      raw.tolerance === null || raw.tolerance === undefined
        ? ''
        : String(raw.tolerance),
    explanation: typeof raw.explanation === 'string' ? raw.explanation : fallback.explanation,
    tier,
    status,
    tags: Array.isArray(raw.tags)
      ? normalizeQuestionTags(raw.tags.map((t) => String(t)))
      : fallback.tags,
    imageUrl: typeof raw.imageUrl === 'string' ? raw.imageUrl : '',
  };
}

export function validateBankDraft(draft: BankDraft): string[] {
  const errs: string[] = [];
  if (!draft.title.trim()) errs.push('Vui lòng nhập tên ngân hàng câu hỏi.');
  if (!draft.subjectId) errs.push('Vui lòng chọn môn học cho ngân hàng.');
  return errs;
}

export function validateQuestionDraft(
  draft: QuestionDraft,
  pickedBank?: QtndBankRow,
): string[] {
  const errs: string[] = [];
  if (!draft.bankId) errs.push('Vui lòng chọn Ngân hàng câu hỏi.');
  if (!draft.topicId) errs.push('Vui lòng chọn Chủ đề kiến thức.');
  if (!draft.content.trim()) errs.push('Vui lòng nhập nội dung đề bài.');

  if (pickedBank) {
    if (draft.status !== 'archived' && pickedBank.trang_thai === 'archived') {
      errs.push('Ngân hàng đang ở trạng thái Lưu trữ; chỉ có thể lưu câu hỏi ở trạng thái Lưu trữ.');
    }
    if (TIER_RANK[draft.tier] < TIER_RANK[pickedBank.muc_truy_cap]) {
      errs.push(
        `Gói truy cập câu hỏi (${TIER_LABELS[draft.tier]}) không được thấp hơn gói của ngân hàng (${TIER_LABELS[pickedBank.muc_truy_cap]}).`,
      );
    }
  }

  if (draft.format === 'nhieu_lua_chon') {
    const emptyIdx = draft.options
      .map((o, i) => (!o.trim() ? ['A', 'B', 'C', 'D'][i] : null))
      .filter(Boolean);
    if (emptyIdx.length > 0) {
      errs.push(`Phần I còn trống phương án: ${emptyIdx.join(', ')}.`);
    } else {
      const seen = new Map<string, string>();
      const letters = ['A', 'B', 'C', 'D'];
      for (let i = 0; i < 4; i++) {
        const key = normalizeCompare(draft.options[i]);
        const prev = seen.get(key);
        if (prev) {
          errs.push(`Phương án ${prev} và ${letters[i]} bị trùng nội dung.`);
        } else {
          seen.set(key, letters[i]);
        }
      }
    }
  } else if (draft.format === 'dung_sai') {
    const emptyIdx = draft.options
      .map((o, i) => (!o.trim() ? ['a', 'b', 'c', 'd'][i] : null))
      .filter(Boolean);
    if (emptyIdx.length > 0) {
      errs.push(`Phần II còn trống mệnh đề: ${emptyIdx.join(', ')}.`);
    } else {
      const seen = new Map<string, string>();
      const letters = ['a', 'b', 'c', 'd'];
      for (let i = 0; i < 4; i++) {
        const key = normalizeCompare(draft.options[i]);
        const prev = seen.get(key);
        if (prev) {
          errs.push(`Mệnh đề ${prev}) và ${letters[i]}) bị trùng nội dung.`);
        } else {
          seen.set(key, letters[i]);
        }
      }
    }
  } else if (draft.format === 'tra_loi_ngan') {
    if (!draft.shortAnswer.trim()) {
      errs.push('Vui lòng nhập đáp án chuẩn cho câu Phần III.');
    }
    if (draft.tolerance.trim() !== '') {
      const n = parseDecimalInput(draft.tolerance);
      if (n === null || n < 0) {
        errs.push('Sai số cho phép phải là số thực không âm (hỗ trợ cả dấu phẩy và dấu chấm).');
      }
    }
  }

  if (draft.imageUrl.trim() && !isValidQuestionImageUrl(draft.imageUrl.trim())) {
    errs.push('Ảnh minh họa không hợp lệ (chỉ chấp nhận ảnh đã tải lên hệ thống hoặc đường dẫn HTTPS hợp lệ).');
  }

  if (draft.status === 'published' && !draft.explanation.trim()) {
    errs.push('Bắt buộc nhập Lời giải chi tiết khi chọn trạng thái Xuất bản.');
  }

  return errs;
}

/** Non-blocking QĐ 764 warning for short answer sheet (max 4 chars: digits, '-', ','). */
export function getShortAnswerQd764Warning(answer: string): string | null {
  const compact = answer.trim().replace(/\s+/g, '');
  if (!compact) return null;
  if (compact.length > 4 || !/^-?\d+([.,]\d+)?$/.test(compact)) {
    return 'Lưu ý phiếu tô QĐ 764: Đề thi tốt nghiệp chuẩn thường giới hạn đáp án Phần III tối đa 4 ký tự số (gồm dấu "-", dấu phẩy/chấm). Hệ thống vẫn cho phép lưu cho bài luyện tập mở rộng.';
  }
  return null;
}
