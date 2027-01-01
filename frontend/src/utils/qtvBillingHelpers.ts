import { hasPermission, type PermissionSubject } from '../routes/screenRegistry';

export const QR_TTL_SECONDS = 900; // 15 phút

export interface VipPanelPermissions {
  canViewPlans: boolean;
  canViewSubscriptions: boolean;
  canViewTransactions: boolean;
  canViewRevenue: boolean;
  canToggleSales: boolean;
  canManageManualVip: boolean;
  canCancelPending: boolean;
  canExportRevenueCsv: boolean;
  canExportTransactionsCsv: boolean;
}

/**
 * Tách bạch quyền hiển thị từng khu vực trong màn Quản trị Gói PRE & Doanh thu (`SYSVipReal`)
 * theo đúng 3 quyền Billing (`vip.plans`, `vip.transactions`, `vip.revenue`) + `system.config`.
 */
export function resolveVipPanelPermissions(user: PermissionSubject | null | undefined): VipPanelPermissions {
  const permsHydrated = Array.isArray(user?.permissions);
  const canViewPlans = !permsHydrated || hasPermission(user, 'vip.plans');
  const canViewTransactions = !permsHydrated || hasPermission(user, 'vip.transactions');
  const canViewRevenue = !permsHydrated || hasPermission(user, 'vip.revenue');
  const canToggleSales = permsHydrated ? hasPermission(user, 'system.config') : false;

  return {
    canViewPlans,
    canViewSubscriptions: canViewPlans || canViewTransactions,
    canViewTransactions,
    canViewRevenue,
    canToggleSales,
    canManageManualVip: hasPermission(user, 'vip.transactions'),
    canCancelPending: hasPermission(user, 'vip.transactions'),
    canExportRevenueCsv: canViewRevenue,
    canExportTransactionsCsv: canViewTransactions,
  };
}

/**
 * Tính số giây còn lại của mã QR thanh toán dựa trên `expiresAtIso` từ máy chủ.
 */
export function computeQrRemainingSeconds(
  expiresAtIso?: string | null,
  nowMs: number = Date.now(),
  fallbackSeconds: number = QR_TTL_SECONDS
): number {
  if (!expiresAtIso || typeof expiresAtIso !== 'string') {
    return Math.max(0, Math.floor(fallbackSeconds));
  }
  const expiresMs = Date.parse(expiresAtIso);
  if (Number.isNaN(expiresMs)) {
    return Math.max(0, Math.floor(fallbackSeconds));
  }
  return Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
}

export function isQrExpiredError(error: unknown): boolean {
  const errObj = error as { code?: string; message?: string } | null | undefined;
  if (errObj?.code === 'QR_EXPIRED') return true;
  if (error instanceof Error && error.message.includes('QR_EXPIRED')) return true;
  return false;
}

export function resolveEffectiveSubscriptionStatus(
  sub: { status?: string | null; ngay_het_han?: string | null },
  nowMs: number = Date.now()
): string {
  const raw = String(sub.status || '').trim().toLowerCase();
  if (raw === 'active' && sub.ngay_het_han) {
    const expMs = Date.parse(sub.ngay_het_han);
    if (!Number.isNaN(expMs) && expMs <= nowMs) {
      return 'expired';
    }
  }
  return raw || 'expired';
}

const METHOD_LABELS: Record<string, string> = {
  vietqr: 'VietQR',
  momo: 'Ví MoMo',
  zalopay: 'Ví ZaloPay',
  vnpay: 'VNPAY-QR',
  payos: 'PayOS',
  pre_demo: 'Demo QR',
  scholyx_demo: 'Demo Mô phỏng',
  scholyx: 'Hệ thống',
  credit: 'Thẻ tín dụng',
  other: 'Khác',
};

export function formatPaymentMethodLabel(method?: string | null): string {
  const key = String(method || '').trim().toLowerCase();
  if (!key) return 'Chưa rõ';
  return METHOD_LABELS[key] || key.toUpperCase();
}

const SOURCE_LABELS: Record<string, string> = {
  thanh_toan: 'Thanh toán thật',
  dung_thu: 'Thanh toán Demo',
  cap_tay: 'QTV cấp tay',
  khuyen_mai: 'Khuyến mãi',
};

export function formatActivationSourceLabel(source?: string | null): string {
  const key = String(source || '').trim().toLowerCase();
  return SOURCE_LABELS[key] || key || '—';
}

export interface DailyDualPoint {
  date: string;
  realRevenueVnd: number;
  realTransactions: number;
  demoAmountVnd: number;
  demoCompletedCount: number;
  demoPendingCount: number;
}

export interface ChartBarDatum {
  key: string;
  shortLabel: string;
  tooltipRange: string;
  amountVnd: number;
  count: number;
  pendingCount: number;
  heightPct: number;
}

export interface ChartSeriesSummary {
  granularity: 'day' | 'week' | 'month';
  bars: ChartBarDatum[];
  maxAmountVnd: number;
  totalAmountVnd: number;
  totalCount: number;
  activeDays: number;
}

function formatDayShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

function formatMonthShort(isoMonth: string): string {
  const parts = isoMonth.split('-');
  if (parts.length !== 2) return isoMonth;
  return `T${Number(parts[1])}/${parts[0].slice(-2)}`;
}

/**
 * Chuẩn hóa chuỗi ngày Doanh thu Thực / Hoạt động Demo cho biểu đồ cột SVG/CSS thuần:
 * - <= 35 ngày: hiển thị từng ngày (DD/MM)
 * - 36..120 ngày: gộp theo tuần 7 ngày để cột gọn gàng, dễ đọc
 * - > 120 ngày: gộp theo tháng (T1..T12)
 */
export function buildDualChartSeries(
  series: readonly DailyDualPoint[],
  channel: 'real' | 'demo'
): ChartSeriesSummary {
  const safe = Array.isArray(series) ? series : [];
  if (safe.length === 0) {
    return {
      granularity: 'day',
      bars: [],
      maxAmountVnd: 0,
      totalAmountVnd: 0,
      totalCount: 0,
      activeDays: 0,
    };
  }

  let totalAmountVnd = 0;
  let totalCount = 0;
  let activeDays = 0;
  for (const pt of safe) {
    const amt = channel === 'real' ? Number(pt.realRevenueVnd || 0) : Number(pt.demoAmountVnd || 0);
    const cnt = channel === 'real' ? Number(pt.realTransactions || 0) : Number(pt.demoCompletedCount || 0);
    totalAmountVnd += amt;
    totalCount += cnt;
    if (amt > 0 || cnt > 0) activeDays += 1;
  }

  type Bucket = {
    key: string;
    shortLabel: string;
    tooltipRange: string;
    amountVnd: number;
    count: number;
    pendingCount: number;
  };

  let granularity: 'day' | 'week' | 'month' = 'day';
  const buckets: Bucket[] = [];

  if (safe.length <= 35) {
    granularity = 'day';
    for (const pt of safe) {
      buckets.push({
        key: pt.date,
        shortLabel: formatDayShort(pt.date),
        tooltipRange: pt.date,
        amountVnd: channel === 'real' ? Number(pt.realRevenueVnd || 0) : Number(pt.demoAmountVnd || 0),
        count: channel === 'real' ? Number(pt.realTransactions || 0) : Number(pt.demoCompletedCount || 0),
        pendingCount: channel === 'demo' ? Number(pt.demoPendingCount || 0) : 0,
      });
    }
  } else if (safe.length <= 120) {
    granularity = 'week';
    for (let i = 0; i < safe.length; i += 7) {
      const slice = safe.slice(i, i + 7);
      const first = slice[0];
      const last = slice[slice.length - 1];
      let amt = 0;
      let cnt = 0;
      let pend = 0;
      for (const pt of slice) {
        amt += channel === 'real' ? Number(pt.realRevenueVnd || 0) : Number(pt.demoAmountVnd || 0);
        cnt += channel === 'real' ? Number(pt.realTransactions || 0) : Number(pt.demoCompletedCount || 0);
        pend += channel === 'demo' ? Number(pt.demoPendingCount || 0) : 0;
      }
      buckets.push({
        key: `${first.date}_${last.date}`,
        shortLabel: formatDayShort(first.date),
        tooltipRange: first.date === last.date ? first.date : `${first.date} → ${last.date}`,
        amountVnd: amt,
        count: cnt,
        pendingCount: pend,
      });
    }
  } else {
    granularity = 'month';
    const byMonth = new Map<string, Bucket>();
    for (const pt of safe) {
      const ym = pt.date.slice(0, 7);
      const existing = byMonth.get(ym) ?? {
        key: ym,
        shortLabel: formatMonthShort(ym),
        tooltipRange: `Tháng ${ym}`,
        amountVnd: 0,
        count: 0,
        pendingCount: 0,
      };
      existing.amountVnd += channel === 'real' ? Number(pt.realRevenueVnd || 0) : Number(pt.demoAmountVnd || 0);
      existing.count += channel === 'real' ? Number(pt.realTransactions || 0) : Number(pt.demoCompletedCount || 0);
      existing.pendingCount += channel === 'demo' ? Number(pt.demoPendingCount || 0) : 0;
      byMonth.set(ym, existing);
    }
    buckets.push(...byMonth.values());
  }

  const maxAmountVnd = buckets.reduce((m, b) => Math.max(m, b.amountVnd), 0);
  const bars: ChartBarDatum[] = buckets.map((b) => ({
    ...b,
    heightPct:
      maxAmountVnd > 0 && b.amountVnd > 0
        ? Math.max(6, Math.round((b.amountVnd / maxAmountVnd) * 100))
        : 0,
  }));

  return {
    granularity,
    bars,
    maxAmountVnd,
    totalAmountVnd,
    totalCount,
    activeDays,
  };
}

export function validateCancelPendingInput(input: {
  transactionId: string;
  reason: string;
  status?: 'cancelled' | 'expired';
}): { valid: boolean; error?: string; payload?: { id: string; reason: string; status: 'cancelled' | 'expired' } } {
  const id = String(input.transactionId || '').trim();
  const reason = String(input.reason || '').trim();
  const status = input.status === 'expired' ? 'expired' : 'cancelled';

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { valid: false, error: 'Mã UUID giao dịch không hợp lệ.' };
  }
  if (reason.length < 5 || reason.length > 500) {
    return { valid: false, error: 'Cần nhập lý do đóng giao dịch treo (5–500 ký tự).' };
  }
  return { valid: true, payload: { id, reason, status } };
}

export function validateCustomDateRange(
  start: string,
  end: string
): { valid: boolean; error?: string } {
  const s = start.trim();
  const e = end.trim();
  if (!s && !e) return { valid: true };
  if (!s) return { valid: false, error: 'Vui lòng chọn ngày bắt đầu.' };
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoRe.test(s) || (e && !isoRe.test(e))) {
    return { valid: false, error: 'Ngày không đúng định dạng YYYY-MM-DD.' };
  }
  if (e && s > e) {
    return { valid: false, error: 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.' };
  }
  if (e) {
    const msDiff = Date.parse(`${e}T00:00:00Z`) - Date.parse(`${s}T00:00:00Z`);
    const days = Math.floor(msDiff / 86_400_000) + 1;
    if (days > 365) {
      return { valid: false, error: 'Khoảng thời gian báo cáo tối đa 365 ngày.' };
    }
  }
  return { valid: true };
}
