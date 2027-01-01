import type { Lesson, Transaction, UserProfile } from '../types';

export const DEFAULT_SYSTEM_LIMITS = {
  maxFreePracticeDaily: 30,
  maxFreeMistakeBookLimit: 50,
  maxFreeAIQueriesDaily: 10,
  maxVIPAIQueriesDaily: 50,
} as const;

export const CANONICAL_DEFAULT_PLAN_FEATURES: Record<string, boolean> = {
  unlimitedPractice: true,
  fullMockExams: true,
  ai: true,
  personalizedRoadmap: true,
  scoreDistribution: true,
};

export const CANONICAL_DEFAULT_PLAN_LIMITS: Record<string, number> = {
  aiQuestionsPerDay: DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily,
};

export interface ApiPrePlanRow {
  id: string;
  code?: string;
  name: string;
  duration_days: number;
  price_vnd: number;
  description?: string;
  benefits?: unknown;
}

export interface VipPlanCard {
  id: string;
  code: string;
  name: string;
  tagline: string;
  durationDays: number;
  priceVND: number;
  originalPriceVND: number | null;
  isPopular: boolean;
  features: string[];
}

export interface ParsedPlanBenefitsEditorState {
  mode: 'list' | 'structured';
  listText: string;
  featuresJson: string;
  limitsJson: string;
  summaryLabels: string[];
}

/**
 * Rút trích danh sách dòng quyền lợi hiển thị nhất quán cho cả màn QTV (`SYSVipReal`)
 * và màn Khách/Học sinh (`VIPPaymentModal`, `FreeOverviewScreen`).
 * Hỗ trợ đầy đủ cả mảng chuỗi gốc `string[]` lẫn object `{ features, limits }` (kèm alias `aiPerDay`/`aiQuestionsPerDay`).
 */
export function extractPlanBenefitLabels(
  rawBenefits: unknown,
  fallbackVipAiDailyLimit: number = DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily
): string[] {
  const safeAiFallback =
    typeof fallbackVipAiDailyLimit === 'number' && Number.isFinite(fallbackVipAiDailyLimit) && fallbackVipAiDailyLimit > 0
      ? Math.floor(fallbackVipAiDailyLimit)
      : DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily;

  const features: string[] = [];
  if (Array.isArray(rawBenefits)) {
    for (const item of rawBenefits) {
      if (typeof item === 'string' && item.trim() !== '') {
        features.push(item.trim());
      }
    }
    return features;
  }

  if (rawBenefits && typeof rawBenefits === 'object') {
    const obj = rawBenefits as {
      features?: Record<string, unknown>;
      limits?: Record<string, unknown>;
      [key: string]: unknown;
    };
    const hasNested =
      (obj.features && typeof obj.features === 'object' && !Array.isArray(obj.features)) ||
      (obj.limits && typeof obj.limits === 'object' && !Array.isArray(obj.limits));
    const f: Record<string, unknown> = hasNested
      ? ((obj.features as Record<string, unknown>) ?? {})
      : obj;
    const lim: Record<string, unknown> = hasNested
      ? ((obj.limits as Record<string, unknown>) ?? {})
      : {};

    const hasAnyKey = Object.keys(f).length > 0 || Object.keys(lim).length > 0;
    if (!hasAnyKey) {
      return [];
    }

    if (f.unlimitedPractice !== false) {
      features.push('Luyện tập ngân hàng câu hỏi & Sổ câu sai không giới hạn');
    }
    if (f.fullMockExams !== false) {
      features.push('Mở khóa toàn bộ đề thi thử chuẩn QĐ 764 (cả đề VIP)');
    }
    if (f.ai !== false) {
      const rawAiLimit =
        typeof lim.aiQuestionsPerDay === 'number' && lim.aiQuestionsPerDay > 0
          ? lim.aiQuestionsPerDay
          : typeof lim.aiPerDay === 'number' && lim.aiPerDay > 0
            ? lim.aiPerDay
            : safeAiFallback;
      features.push(`Trợ lý AI Cosmos chuyên sâu (${Math.floor(rawAiLimit)} lượt/ngày + RAG VIP)`);
    }
    if (f.personalizedRoadmap !== false) {
      features.push('Lộ trình ôn thi cá nhân hóa AI theo năng lực');
    }
    if (f.scoreDistribution !== false) {
      features.push('Xem phổ điểm thống kê & phân tích chủ đề chuyên sâu');
    }
  }

  return features;
}

/**
 * Chuẩn bị dữ liệu quyền lợi của 1 gói PRE khi QTV mở form sửa trong `SYSVipReal`,
 * bảo toàn nguyên trạng mảng chuỗi `quyen_loi` gốc (không tự biến thành `{}`).
 */
export function parsePlanBenefitsForEditor(rawBenefits: unknown): ParsedPlanBenefitsEditorState {
  if (Array.isArray(rawBenefits)) {
    const cleanLines = rawBenefits
      .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      .map((item) => item.trim());
    return {
      mode: 'list',
      listText: cleanLines.join('\n'),
      featuresJson: JSON.stringify(CANONICAL_DEFAULT_PLAN_FEATURES, null, 2),
      limitsJson: JSON.stringify(CANONICAL_DEFAULT_PLAN_LIMITS, null, 2),
      summaryLabels: cleanLines,
    };
  }

  if (rawBenefits && typeof rawBenefits === 'object') {
    const obj = rawBenefits as {
      features?: Record<string, unknown>;
      limits?: Record<string, unknown>;
      [key: string]: unknown;
    };
    const rawFeatures =
      obj.features && typeof obj.features === 'object' && !Array.isArray(obj.features)
        ? obj.features
        : {};
    const rawLimits =
      obj.limits && typeof obj.limits === 'object' && !Array.isArray(obj.limits)
        ? obj.limits
        : {};

    const normalizedLimits: Record<string, unknown> = { ...rawLimits };
    if (
      typeof normalizedLimits.aiQuestionsPerDay !== 'number' &&
      typeof normalizedLimits.aiPerDay === 'number'
    ) {
      normalizedLimits.aiQuestionsPerDay = normalizedLimits.aiPerDay;
      delete normalizedLimits.aiPerDay;
    }

    const hasStructuredKeys =
      Object.keys(rawFeatures).length > 0 || Object.keys(normalizedLimits).length > 0;
    if (hasStructuredKeys) {
      return {
        mode: 'structured',
        listText: extractPlanBenefitLabels(rawBenefits).join('\n'),
        featuresJson: JSON.stringify(rawFeatures, null, 2),
        limitsJson: JSON.stringify(normalizedLimits, null, 2),
        summaryLabels: extractPlanBenefitLabels(rawBenefits),
      };
    }
  }

  return {
    mode: 'list',
    listText: '',
    featuresJson: JSON.stringify(CANONICAL_DEFAULT_PLAN_FEATURES, null, 2),
    limitsJson: JSON.stringify(CANONICAL_DEFAULT_PLAN_LIMITS, null, 2),
    summaryLabels: [],
  };
}

/**
 * Kiểm tra xem QTV có thực sự sửa phần quyền lợi/hạn mức trong form Sửa gói hay không.
 * Nếu trả về `false`, tuyệt đối KHÔNG gọi `PUT /vip/plans/:id/benefits` để bảo toàn `quyen_loi` gốc.
 */
export function hasPlanBenefitsDraftChanged(
  initial: Pick<ParsedPlanBenefitsEditorState, 'mode' | 'listText' | 'featuresJson' | 'limitsJson'>,
  current: Pick<ParsedPlanBenefitsEditorState, 'mode' | 'listText' | 'featuresJson' | 'limitsJson'>
): boolean {
  if (initial.mode !== current.mode) {
    return true;
  }
  if (current.mode === 'list') {
    const norm = (txt: string) =>
      txt
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n');
    return norm(initial.listText) !== norm(current.listText);
  }
  return (
    initial.featuresJson.trim() !== current.featuresJson.trim() ||
    initial.limitsJson.trim() !== current.limitsJson.trim()
  );
}

/**
 * Hiển thị thời hạn gói động trên Hóa đơn/Chi tiết gói theo `durationDays` thật từ PostgreSQL.
 */
export function formatPlanDurationLabel(
  durationDays?: number | null,
  fallbackPlanId?: string
): string {
  const days = typeof durationDays === 'number' && Number.isFinite(durationDays) && durationDays > 0
    ? Math.floor(durationDays)
    : null;
  if (days !== null) {
    if (days === 365) return '365 ngày (1 năm)';
    if (days % 30 === 0 && days <= 360) {
      const months = days / 30;
      return `${days} ngày (${months} tháng)`;
    }
    return `${days} ngày`;
  }
  const code = String(fallbackPlanId || '').trim();
  if (code === 'plan-cosmos' || code === 'PRE_365') return '365 ngày (1 năm)';
  if (code === 'plan-comet' || code === 'PRE_30') return '30 ngày (1 tháng)';
  if (code === 'plan-galaxy' || code === 'PRE_90') return '90 ngày (3 tháng)';
  return 'Theo kỳ hạn gói';
}

export interface ApiStudentTransactionRow {
  id: string;
  client_reference?: string | null;
  status?: string | null;
  amount_vnd?: number | string | null;
  provider?: string | null;
  payment_method?: string | null;
  plan_code?: string | null;
  plan_name?: string | null;
  duration_days?: number | string | null;
  is_demo?: boolean | null;
  created_at?: string | null;
  demo_completed_at?: string | null;
  expires_at?: string | null;
}

/**
 * Chuẩn hóa bản ghi từ `GET /api/pre/transactions` (gồm cả QR Demo `pre_demo`, `scholyx_demo`, và giao dịch thật)
 * thành đối tượng `Transaction` của Frontend để đồng bộ 100% sau F5.
 */
export function mapServerTransactionToUi(
  row: ApiStudentTransactionRow,
  user: Pick<UserProfile, 'id' | 'name'>
): Transaction {
  const rawStatus = String(row.status || 'pending').toLowerCase();
  const status: Transaction['status'] =
    rawStatus === 'simulated' || rawStatus === 'paid' || rawStatus === 'thanh_cong'
      ? 'success'
      : rawStatus === 'refunded' || rawStatus === 'da_hoan_tien'
        ? 'refunded'
        : rawStatus === 'expired' || rawStatus === 'het_han'
          ? 'expired'
          : rawStatus === 'failed' || rawStatus === 'cancelled' || rawStatus === 'that_bai' || rawStatus === 'da_huy'
            ? 'failed'
            : 'pending';

  const rawMethod = String(row.payment_method || 'vietqr').toLowerCase();
  const paymentMethod: Transaction['paymentMethod'] =
    rawMethod === 'momo' || rawMethod === 'zalopay' || rawMethod === 'vnpay' || rawMethod === 'credit'
      ? rawMethod
      : 'vietqr';

  const amountVND = Math.max(0, Math.round(Number(row.amount_vnd ?? 0) || 0));
  const parsedDays = Number(row.duration_days ?? 0);
  const durationDays = Number.isFinite(parsedDays) && parsedDays > 0 ? Math.floor(parsedDays) : undefined;
  const displayId = (row.client_reference && String(row.client_reference).trim()) || String(row.id);
  const formatTs = (iso?: string | null) => {
    if (!iso) return undefined;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString('vi-VN');
  };
  const isDemo = Boolean(
    row.is_demo || row.provider === 'pre_demo' || row.provider === 'scholyx_demo'
  );

  return {
    id: displayId,
    userId: user.id,
    userName: user.name,
    planId: String(row.plan_code || ''),
    planName: String(row.plan_name || 'Gói PRE Astrapeidia'),
    durationDays,
    isDemo,
    amountVND,
    discountVND: 0,
    paymentMethod,
    status,
    createdAt: formatTs(row.created_at) || '—',
    completedAt: formatTs(row.demo_completed_at),
    expiresAt: formatTs(row.expires_at),
    expiresAtIso: row.expires_at ? String(row.expires_at) : undefined,
    invoiceNumber: `INV-${displayId.replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase()}`,
    vatAmount: Math.round((amountVND * 0.1) / 1.1),
    approvedBy:
      status === 'success'
        ? isDemo
          ? 'Cổng thanh toán Demo Astrapeidia (dang_ky_pre)'
          : 'Cổng thanh toán đã xác minh'
        : undefined,
  };
}

export function mapApiPlanToVipCard(
  row: ApiPrePlanRow,
  systemVipAiDailyLimit: number = DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily
): VipPlanCard {
  const durationDays = Math.max(1, Number(row.duration_days ?? 30));
  const priceVND = Math.max(0, Number(row.price_vnd ?? 0));
  const code = String(row.code || row.id);
  const safeAiLimit =
    typeof systemVipAiDailyLimit === 'number' && Number.isFinite(systemVipAiDailyLimit) && systemVipAiDailyLimit > 0
      ? Math.floor(systemVipAiDailyLimit)
      : DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily;

  const features = extractPlanBenefitLabels(row.benefits, safeAiLimit);

  if (features.length === 0) {
    features.push(
      'Luyện tập ngân hàng câu hỏi & Sổ câu sai không giới hạn',
      'Mở khóa toàn bộ bài giảng và đề thi VIP chuẩn QĐ 764',
      `Trợ lý AI Cosmos chuyên sâu (${safeAiLimit} lượt/ngày + RAG VIP)`,
      'Lộ trình ôn thi cá nhân hóa AI theo năng lực'
    );
  }

  const isPopular = durationDays === 90 || code === 'PRE_90' || code === 'plan-galaxy';
  const tagline =
    row.description && row.description.trim() !== ''
      ? row.description.trim()
      : `Thời hạn sử dụng ${durationDays} ngày`;

  return {
    id: String(row.id),
    code,
    name: String(row.name || `Gói PRE ${durationDays} ngày`),
    tagline,
    durationDays,
    priceVND,
    originalPriceVND: null,
    isPopular,
    features,
  };
}

/**
 * Kiểm tra quyền mở màn chi tiết bài giảng (`lesson-detail`):
 * - `Guest`: CHỈ được học bài `public`; bài `free`/`vip` trả `not_logged_in`.
 * - `Student Free`: học `public` & `free`; bài `vip` trả `vip_required`.
 * - `Student VIP` / `QTND` / `QTV`: mở toàn bộ bài giảng đã xuất bản.
 */
export function evaluateLessonDetailAccess(
  user: Pick<UserProfile, 'id' | 'role' | 'vipTier'>,
  lesson: Pick<Lesson, 'accessTier'>
): { allowed: boolean; reason?: 'not_logged_in' | 'vip_required' } {
  const isGuest = user.id === 'guest' || user.role === 'guest';
  if (isGuest) {
    if (lesson.accessTier === 'public') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'not_logged_in' };
  }
  if (user.role === 'student' && lesson.accessTier === 'vip' && user.vipTier !== 'vip') {
    return { allowed: false, reason: 'vip_required' };
  }
  return { allowed: true };
}
