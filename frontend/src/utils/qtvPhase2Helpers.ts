import type { DynamicSystemLimits } from '../services/preApi';

export interface AuditActorLike {
  actor_name?: string | null;
  actor_email?: string | null;
  actor_id?: string | null;
}

/**
 * Chuẩn hóa hiển thị người thực hiện trong Nhật ký Kiểm toán & Lịch sử Cấu hình/Gói VIP:
 * Ưu tiên "Họ tên (email)", rơi về tên, email, id hoặc "Hệ thống".
 */
export function formatAuditActor(row: AuditActorLike | null | undefined): string {
  if (!row) return 'Hệ thống';
  const name = typeof row.actor_name === 'string' ? row.actor_name.trim() : '';
  const email = typeof row.actor_email === 'string' ? row.actor_email.trim() : '';
  if (name && email) return `${name} (${email})`;
  if (name) return name;
  if (email) return email;
  const id = typeof row.actor_id === 'string' ? row.actor_id.trim() : '';
  return id || 'Hệ thống';
}

export interface DynamicQuotaSystemConfig {
  enableAI: boolean;
  enableVIPSale: boolean;
  maxFreePracticeDaily: number;
  maxFreeMistakeBookLimit: number;
  maxFreeAIQueriesDaily: number;
  maxVIPAIQueriesDaily: number;
}

export interface DynamicLimitsPayload {
  salesEnabled?: boolean;
  aiEnabled?: boolean;
  limits?: Partial<DynamicSystemLimits> | null;
}

function toPositiveInt(value: unknown, fallback: number): number {
  const num = Number(value);
  if (Number.isFinite(num) && num >= 1) {
    return Math.floor(num);
  }
  return fallback;
}

/**
 * Đồng bộ an toàn các hạn mức động (`system_settings`) và cờ mở bán VIP/AI từ API công khai
 * vào `systemConfig` của Frontend mà không ghi đè hỏng các giá trị mặc định hợp lệ.
 */
export function mergeDynamicLimitsIntoSystemConfig<T extends DynamicQuotaSystemConfig>(
  prev: T,
  payload: DynamicLimitsPayload | null | undefined
): T {
  if (!payload) return prev;
  const limits = payload.limits ?? null;
  return {
    ...prev,
    enableAI: typeof payload.aiEnabled === 'boolean' ? payload.aiEnabled : prev.enableAI,
    enableVIPSale: typeof payload.salesEnabled === 'boolean' ? payload.salesEnabled : prev.enableVIPSale,
    maxFreePracticeDaily: limits
      ? toPositiveInt(limits.freePracticeDailyLimit, prev.maxFreePracticeDaily)
      : prev.maxFreePracticeDaily,
    maxFreeMistakeBookLimit: limits
      ? toPositiveInt(limits.freeMistakeBookLimit, prev.maxFreeMistakeBookLimit)
      : prev.maxFreeMistakeBookLimit,
    maxFreeAIQueriesDaily: limits
      ? toPositiveInt(limits.freeAiDailyLimit, prev.maxFreeAIQueriesDaily)
      : prev.maxFreeAIQueriesDaily,
    maxVIPAIQueriesDaily: limits
      ? toPositiveInt(limits.vipAiDailyLimit, prev.maxVIPAIQueriesDaily)
      : prev.maxVIPAIQueriesDaily,
  };
}

export interface VipCheckoutGateResult {
  allowed: boolean;
  reason?: 'sales_disabled' | 'guest_or_non_student' | 'permission_restricted' | 'no_plan';
  message?: string;
}

/**
 * Rào chắn Frontend cho luồng khởi tạo thanh toán gói PRE/VIP (đồng bộ với `vip_sales_enabled` & RBAC `vip.self`).
 */
export function evaluateVipCheckoutGate(opts: {
  salesEnabled: boolean;
  isGuestOrNonStudent: boolean;
  hasSelectedPlan: boolean;
  hasVipPermission?: boolean;
}): VipCheckoutGateResult {
  if (!opts.salesEnabled) {
    return {
      allowed: false,
      reason: 'sales_disabled',
      message: 'Hệ thống đang tạm ngưng mở bán gói PRE/VIP để bảo trì cấu hình. Vui lòng quay lại sau.',
    };
  }
  if (opts.isGuestOrNonStudent) {
    return {
      allowed: false,
      reason: 'guest_or_non_student',
      message: 'Vui lòng đăng nhập tài khoản học sinh trước khi đăng ký gói PRE.',
    };
  }
  if (opts.hasVipPermission === false) {
    return {
      allowed: false,
      reason: 'permission_restricted',
      message: 'Quyền đăng ký gói PRE (vip.self) hiện đang bị Quản trị viên tạm tắt trên tài khoản của bạn.',
    };
  }
  if (!opts.hasSelectedPlan) {
    return {
      allowed: false,
      reason: 'no_plan',
      message: 'Hiện chưa có gói PRE nào đang mở bán.',
    };
  }
  return { allowed: true };
}

/**
 * Chuẩn hóa thông báo lỗi thanh toán gói PRE/VIP khi Backend trả mã `VIP_SALES_DISABLED`, `QR_EXPIRED` hoặc `PAYMENT_SIMULATION_DISABLED`.
 */
export function formatVipCheckoutError(error: unknown, fallback = 'Không xử lý được giao dịch'): string {
  const errObj = error as { code?: string; message?: string } | null | undefined;
  if (errObj?.code === 'VIP_SALES_DISABLED') {
    return 'Hệ thống đang tạm ngưng mở bán gói PRE/VIP theo cấu hình quản trị viên. Vui lòng quay lại sau.';
  }
  if (errObj?.code === 'QR_EXPIRED') {
    return 'Mã QR thanh toán đã hết hạn (quá 15 phút). Vui lòng bấm "Tạo mã QR mới" để tiếp tục.';
  }
  if (errObj?.code === 'PAYMENT_SIMULATION_DISABLED') {
    return 'Chế độ thanh toán mô phỏng (Demo) đang bị tắt bởi cấu hình máy chủ.';
  }
  if (error instanceof Error && error.message.trim() !== '') {
    if (error.message.includes('VIP_SALES_DISABLED')) {
      return 'Hệ thống đang tạm ngưng mở bán gói PRE/VIP theo cấu hình quản trị viên. Vui lòng quay lại sau.';
    }
    if (error.message.includes('QR_EXPIRED')) {
      return 'Mã QR thanh toán đã hết hạn (quá 15 phút). Vui lòng bấm "Tạo mã QR mới" để tiếp tục.';
    }
    return error.message;
  }
  return fallback;
}
