import { hasPermission, type PermissionSubject } from '../routes/screenRegistry';
import type {
  ManualVipGrantPayload,
  OverviewContentHealth,
  OverviewRagAndFeedbackHealth,
} from '../services/adminApi';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MAX_MANUAL_VIP_DAYS = 3650;

export function canManageManualVip(user: PermissionSubject | null | undefined): boolean {
  return hasPermission(user, 'vip.transactions');
}

export function canSearchAccountsForManualVip(user: PermissionSubject | null | undefined): boolean {
  return hasPermission(user, 'admin.accounts');
}

export interface ManualVipGrantValidationResult {
  valid: boolean;
  error?: string;
  payload?: ManualVipGrantPayload;
}

/**
 * Validate form cấp / gia hạn VIP thủ công của QTV (`vip.transactions`).
 * Chấp nhận trực tiếp UUID tài khoản hoặc Email học sinh (không phụ thuộc quyền `admin.accounts`).
 */
export function validateManualVipGrantInput(input: {
  target: string;
  planCode: string;
  durationDays?: string | number | null;
  reason: string;
}): ManualVipGrantValidationResult {
  const cleanTarget = String(input.target || '').trim();
  const cleanPlan = String(input.planCode || '').trim();
  const cleanReason = String(input.reason || '').trim();

  if (!cleanTarget) {
    return { valid: false, error: 'Vui lòng nhập email hoặc UUID tài khoản học sinh.' };
  }
  const isUuid = UUID_PATTERN.test(cleanTarget);
  const isEmail = EMAIL_PATTERN.test(cleanTarget);
  if (!isUuid && !isEmail) {
    return { valid: false, error: 'Định dạng tài khoản không hợp lệ (cần đúng Email hoặc UUID hợp lệ).' };
  }
  if (!cleanPlan) {
    return { valid: false, error: 'Vui lòng chọn gói PRE áp dụng.' };
  }
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    return { valid: false, error: 'Cần nhập lý do cấp/gia hạn VIP (từ 5 đến 500 ký tự).' };
  }

  let parsedDays: number | undefined;
  if (input.durationDays !== undefined && input.durationDays !== null && String(input.durationDays).trim() !== '') {
    const rawStr = String(input.durationDays).trim();
    if (!/^\d+$/.test(rawStr)) {
      return { valid: false, error: `Số ngày gia hạn phải là số nguyên từ 1 đến ${MAX_MANUAL_VIP_DAYS}.` };
    }
    const n = Number(rawStr);
    if (!Number.isInteger(n) || n < 1 || n > MAX_MANUAL_VIP_DAYS) {
      return { valid: false, error: `Số ngày gia hạn phải nằm trong khoảng 1–${MAX_MANUAL_VIP_DAYS} ngày.` };
    }
    parsedDays = n;
  }

  const payload: ManualVipGrantPayload = {
    ...(isUuid ? { accountId: cleanTarget } : { email: cleanTarget.toLowerCase() }),
    planCode: cleanPlan,
    ...(parsedDays !== undefined ? { durationDays: parsedDays } : {}),
    reason: cleanReason,
  };

  return { valid: true, payload };
}

export interface VipRevokeValidationResult {
  valid: boolean;
  error?: string;
  subscriptionId?: string;
  reason?: string;
}

export function validateVipRevokeInput(input: {
  subscriptionId: string;
  reason: string;
}): VipRevokeValidationResult {
  const cleanId = String(input.subscriptionId || '').trim();
  const cleanReason = String(input.reason || '').trim();
  if (!cleanId) {
    return { valid: false, error: 'Thiếu mã đăng ký PRE cần thu hồi.' };
  }
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    return { valid: false, error: 'Cần nhập lý do thu hồi gói VIP (từ 5 đến 500 ký tự).' };
  }
  return { valid: true, subscriptionId: cleanId, reason: cleanReason };
}

export interface NormalizedOverviewOpsHealth {
  hasData: boolean;
  content: OverviewContentHealth;
  ragAndFeedback: OverviewRagAndFeedbackHealth;
  totalPendingFeedback: number;
}

function toSafeCount(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

/**
 * Chuẩn hóa khối `contentHealth` & `ragAndFeedbackHealth` từ `GET /api/admin/sys/overview`
 * phục vụ hiển thị chỉ đọc trên Dashboard Tổng quan `#27`.
 */
export function summarizeOverviewOpsHealth(
  overview: {
    contentHealth?: Partial<OverviewContentHealth> | null;
    ragAndFeedbackHealth?: Partial<OverviewRagAndFeedbackHealth> | null;
  } | null | undefined
): NormalizedOverviewOpsHealth {
  const c = overview?.contentHealth;
  const rf = overview?.ragAndFeedbackHealth;
  const hasData = Boolean(c || rf);

  const content: OverviewContentHealth = {
    lessons: {
      total: toSafeCount(c?.lessons?.total),
      published: toSafeCount(c?.lessons?.published),
      inReview: toSafeCount(c?.lessons?.inReview),
      scheduled: toSafeCount(c?.lessons?.scheduled),
      draft: toSafeCount(c?.lessons?.draft),
    },
    questions: {
      total: toSafeCount(c?.questions?.total),
      published: toSafeCount(c?.questions?.published),
      draft: toSafeCount(c?.questions?.draft),
    },
    exams: {
      total: toSafeCount(c?.exams?.total),
      published: toSafeCount(c?.exams?.published),
      inReview: toSafeCount(c?.exams?.inReview),
      scheduled: toSafeCount(c?.exams?.scheduled),
      draft: toSafeCount(c?.exams?.draft),
    },
  };

  const ragAndFeedback: OverviewRagAndFeedbackHealth = {
    rag: {
      total: toSafeCount(rf?.rag?.total),
      approved: toSafeCount(rf?.rag?.approved),
      pending: toSafeCount(rf?.rag?.pending),
      indexIssues: toSafeCount(rf?.rag?.indexIssues),
      lessonSynced: toSafeCount(rf?.rag?.lessonSynced),
    },
    feedback: {
      contentPending: toSafeCount(rf?.feedback?.contentPending),
      contentInProgress: toSafeCount(rf?.feedback?.contentInProgress),
      aiPending: toSafeCount(rf?.feedback?.aiPending),
    },
  };

  return {
    hasData,
    content,
    ragAndFeedback,
    totalPendingFeedback:
      ragAndFeedback.feedback.contentPending +
      ragAndFeedback.feedback.contentInProgress +
      ragAndFeedback.feedback.aiPending,
  };
}
