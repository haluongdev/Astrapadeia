import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDualChartSeries,
  computeQrRemainingSeconds,
  formatActivationSourceLabel,
  formatPaymentMethodLabel,
  isQrExpiredError,
  resolveEffectiveSubscriptionStatus,
  resolveVipPanelPermissions,
  validateCancelPendingInput,
  validateCustomDateRange,
  type DailyDualPoint,
} from './qtvBillingHelpers';
import { formatVipCheckoutError } from './qtvPhase2Helpers';
import { mapServerTransactionToUi } from './studentPhase2Helpers';

test('resolveVipPanelPermissions isolates vip.plans, vip.transactions, vip.revenue, and system.config', () => {
  const fullQtv = resolveVipPanelPermissions({
    permissions: ['vip.plans', 'vip.transactions', 'vip.revenue', 'system.config'],
  });
  assert.deepEqual(fullQtv, {
    canViewPlans: true,
    canViewSubscriptions: true,
    canViewTransactions: true,
    canViewRevenue: true,
    canToggleSales: true,
    canManageManualVip: true,
    canCancelPending: true,
    canExportRevenueCsv: true,
    canExportTransactionsCsv: true,
  });

  const plansOnly = resolveVipPanelPermissions({ permissions: ['vip.plans'] });
  assert.equal(plansOnly.canViewPlans, true);
  assert.equal(plansOnly.canViewSubscriptions, true);
  assert.equal(plansOnly.canViewTransactions, false);
  assert.equal(plansOnly.canViewRevenue, false);
  assert.equal(plansOnly.canToggleSales, false);
  assert.equal(plansOnly.canManageManualVip, false);
  assert.equal(plansOnly.canCancelPending, false);
  assert.equal(plansOnly.canExportRevenueCsv, false);

  const revenueOnly = resolveVipPanelPermissions({ permissions: ['vip.revenue'] });
  assert.equal(revenueOnly.canViewPlans, false);
  assert.equal(revenueOnly.canViewSubscriptions, false);
  assert.equal(revenueOnly.canViewTransactions, false);
  assert.equal(revenueOnly.canViewRevenue, true);
  assert.equal(revenueOnly.canExportRevenueCsv, true);
  assert.equal(revenueOnly.canExportTransactionsCsv, false);

  const txOnly = resolveVipPanelPermissions({ permissions: ['vip.transactions'] });
  assert.equal(txOnly.canViewPlans, false);
  assert.equal(txOnly.canViewSubscriptions, true);
  assert.equal(txOnly.canViewTransactions, true);
  assert.equal(txOnly.canViewRevenue, false);
  assert.equal(txOnly.canManageManualVip, true);
  assert.equal(txOnly.canCancelPending, true);
  assert.equal(txOnly.canExportTransactionsCsv, true);
});

test('computeQrRemainingSeconds and QR_EXPIRED error helpers enforce 15-minute expiry cleanly', () => {
  const now = Date.parse('2026-10-10T10:00:00.000Z');
  assert.equal(computeQrRemainingSeconds('2026-10-10T10:15:00.000Z', now), 900);
  assert.equal(computeQrRemainingSeconds('2026-10-10T10:04:30.000Z', now), 270);
  assert.equal(computeQrRemainingSeconds('2026-10-10T09:59:59.000Z', now), 0);
  assert.equal(computeQrRemainingSeconds(null, now, 600), 600);

  const qrErr = Object.assign(new Error('Expired'), { code: 'QR_EXPIRED' });
  assert.equal(isQrExpiredError(qrErr), true);
  assert.equal(isQrExpiredError(new Error('Network fail')), false);
  assert.ok(formatVipCheckoutError(qrErr).includes('15 phút'));
});

test('resolveEffectiveSubscriptionStatus reflects overdue active rows immediately as expired', () => {
  const now = Date.parse('2026-10-10T10:00:00.000Z');
  assert.equal(
    resolveEffectiveSubscriptionStatus({ status: 'active', ngay_het_han: '2026-10-09T23:59:59.000Z' }, now),
    'expired'
  );
  assert.equal(
    resolveEffectiveSubscriptionStatus({ status: 'active', ngay_het_han: '2026-10-15T00:00:00.000Z' }, now),
    'active'
  );
  assert.equal(
    resolveEffectiveSubscriptionStatus({ status: 'revoked', ngay_het_han: '2026-10-20T00:00:00.000Z' }, now),
    'revoked'
  );
});

test('buildDualChartSeries separates real vs demo and adapts granularity (day / week / month)', () => {
  const daily7: DailyDualPoint[] = Array.from({ length: 7 }, (_, i) => ({
    date: `2026-10-0${i + 1}`,
    realRevenueVnd: i === 2 ? 199000 : 0,
    realTransactions: i === 2 ? 1 : 0,
    demoAmountVnd: i === 4 ? 499000 : i === 5 ? 79000 : 0,
    demoCompletedCount: i === 4 || i === 5 ? 1 : 0,
    demoPendingCount: i === 6 ? 2 : 0,
  }));

  const realSummary = buildDualChartSeries(daily7, 'real');
  assert.equal(realSummary.granularity, 'day');
  assert.equal(realSummary.bars.length, 7);
  assert.equal(realSummary.totalAmountVnd, 199000);
  assert.equal(realSummary.totalCount, 1);
  assert.equal(realSummary.activeDays, 1);
  assert.equal(realSummary.bars[2].heightPct, 100);
  assert.equal(realSummary.bars[4].heightPct, 0);

  const demoSummary = buildDualChartSeries(daily7, 'demo');
  assert.equal(demoSummary.granularity, 'day');
  assert.equal(demoSummary.totalAmountVnd, 578000);
  assert.equal(demoSummary.totalCount, 2);
  assert.equal(demoSummary.bars[4].heightPct, 100);
  assert.equal(demoSummary.bars[6].pendingCount, 2);

  // 70 days -> weekly bucketing (10 buckets)
  const daily70: DailyDualPoint[] = Array.from({ length: 70 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 7, 1 + i));
    return {
      date: d.toISOString().slice(0, 10),
      realRevenueVnd: 0,
      realTransactions: 0,
      demoAmountVnd: 79000,
      demoCompletedCount: 1,
      demoPendingCount: 0,
    };
  });
  const weekSummary = buildDualChartSeries(daily70, 'demo');
  assert.equal(weekSummary.granularity, 'week');
  assert.equal(weekSummary.bars.length, 10);
  assert.equal(weekSummary.totalAmountVnd, 70 * 79000);

  // 180 days -> monthly bucketing
  const daily180: DailyDualPoint[] = Array.from({ length: 180 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 0, 1 + i));
    return {
      date: d.toISOString().slice(0, 10),
      realRevenueVnd: 10000,
      realTransactions: 1,
      demoAmountVnd: 0,
      demoCompletedCount: 0,
      demoPendingCount: 0,
    };
  });
  const monthSummary = buildDualChartSeries(daily180, 'real');
  assert.equal(monthSummary.granularity, 'month');
  assert.ok(monthSummary.bars.length >= 6 && monthSummary.bars.length <= 7);
  assert.equal(monthSummary.totalAmountVnd, 180 * 10000);
});

test('validateCancelPendingInput, validateCustomDateRange, labels & expired transaction mapping', () => {
  const validUuid = '11111111-2222-4333-8444-555555555555';
  assert.equal(validateCancelPendingInput({ transactionId: 'bad', reason: 'Quá hạn 15 phút' }).valid, false);
  assert.equal(validateCancelPendingInput({ transactionId: validUuid, reason: 'ngắn' }).valid, false);
  const okCancel = validateCancelPendingInput({
    transactionId: validUuid,
    reason: '  Đóng giao dịch treo quá 30 phút  ',
    status: 'expired',
  });
  assert.equal(okCancel.valid, true);
  assert.deepEqual(okCancel.payload, {
    id: validUuid,
    reason: 'Đóng giao dịch treo quá 30 phút',
    status: 'expired',
  });

  assert.equal(validateCustomDateRange('2026-10-01', '2026-10-15').valid, true);
  assert.equal(validateCustomDateRange('2026-10-20', '2026-10-15').valid, false);
  assert.equal(validateCustomDateRange('', '2026-10-15').valid, false);
  assert.equal(validateCustomDateRange('2025-01-01', '2026-01-02').valid, false);

  assert.equal(formatPaymentMethodLabel('vietqr'), 'VietQR');
  assert.equal(formatPaymentMethodLabel('momo'), 'Ví MoMo');
  assert.equal(formatActivationSourceLabel('dung_thu'), 'Thanh toán Demo');
  assert.equal(formatActivationSourceLabel('cap_tay'), 'QTV cấp tay');

  const mapped = mapServerTransactionToUi(
    {
      id: validUuid,
      client_reference: 'TXN-654321',
      status: 'expired',
      amount_vnd: 79000,
      payment_method: 'vietqr',
      plan_code: 'PRE_30',
      plan_name: 'PRE 30 ngày',
      duration_days: 30,
      is_demo: true,
      created_at: '2026-10-10T10:00:00.000Z',
      expires_at: '2026-10-10T10:15:00.000Z',
    },
    { id: 'u1', name: 'Nguyễn A' }
  );
  assert.equal(mapped.status, 'expired');
  assert.equal(mapped.expiresAtIso, '2026-10-10T10:15:00.000Z');
  assert.equal(mapped.amountVND, 79000);
});
