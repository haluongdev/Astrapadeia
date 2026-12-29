import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateVipCheckoutGate,
  formatAuditActor,
  formatVipCheckoutError,
  mergeDynamicLimitsIntoSystemConfig,
  type DynamicQuotaSystemConfig,
} from './qtvPhase2Helpers';

test('formatAuditActor prefers full name + email and falls back cleanly', () => {
  assert.equal(
    formatAuditActor({
      actor_name: 'Nguyễn Quản Trị',
      actor_email: 'qtv@astrapeidia.vn',
      actor_id: 'uuid-1',
    }),
    'Nguyễn Quản Trị (qtv@astrapeidia.vn)'
  );
  assert.equal(
    formatAuditActor({ actor_name: '  Trần Biên Tập  ', actor_email: null, actor_id: 'uuid-2' }),
    'Trần Biên Tập'
  );
  assert.equal(
    formatAuditActor({ actor_name: '', actor_email: 'qtnd@astrapeidia.vn', actor_id: 'uuid-3' }),
    'qtnd@astrapeidia.vn'
  );
  assert.equal(formatAuditActor({ actor_name: null, actor_email: null, actor_id: 'uuid-4' }), 'uuid-4');
  assert.equal(formatAuditActor({ actor_name: null, actor_email: null, actor_id: null }), 'Hệ thống');
  assert.equal(formatAuditActor(null), 'Hệ thống');
});

test('mergeDynamicLimitsIntoSystemConfig applies live system_settings and ignores invalid values', () => {
  const base: DynamicQuotaSystemConfig = {
    enableAI: true,
    enableVIPSale: true,
    maxFreePracticeDaily: 30,
    maxFreeMistakeBookLimit: 50,
    maxFreeAIQueriesDaily: 10,
    maxVIPAIQueriesDaily: 50,
  };

  const merged = mergeDynamicLimitsIntoSystemConfig(base, {
    salesEnabled: false,
    aiEnabled: false,
    limits: {
      freePracticeDailyLimit: 12,
      freeMistakeBookLimit: 25,
      freeAiDailyLimit: 4,
      vipAiDailyLimit: 80,
    },
  });

  assert.equal(merged.enableVIPSale, false);
  assert.equal(merged.enableAI, false);
  assert.equal(merged.maxFreePracticeDaily, 12);
  assert.equal(merged.maxFreeMistakeBookLimit, 25);
  assert.equal(merged.maxFreeAIQueriesDaily, 4);
  assert.equal(merged.maxVIPAIQueriesDaily, 80);

  // Invalid / zero / NaN values keep safe previous defaults
  const guarded = mergeDynamicLimitsIntoSystemConfig(base, {
    limits: {
      freePracticeDailyLimit: 0,
      freeMistakeBookLimit: -5,
      freeAiDailyLimit: Number.NaN,
      vipAiDailyLimit: 75.9,
    },
  });
  assert.equal(guarded.maxFreePracticeDaily, 30);
  assert.equal(guarded.maxFreeMistakeBookLimit, 50);
  assert.equal(guarded.maxFreeAIQueriesDaily, 10);
  assert.equal(guarded.maxVIPAIQueriesDaily, 75);
});

test('evaluateVipCheckoutGate blocks checkout cleanly when vip_sales_enabled is false', () => {
  const disabled = evaluateVipCheckoutGate({
    salesEnabled: false,
    isGuestOrNonStudent: false,
    hasSelectedPlan: true,
  });
  assert.equal(disabled.allowed, false);
  assert.equal(disabled.reason, 'sales_disabled');
  assert.ok(disabled.message?.includes('tạm ngưng mở bán'));

  const guestBlocked = evaluateVipCheckoutGate({
    salesEnabled: true,
    isGuestOrNonStudent: true,
    hasSelectedPlan: true,
  });
  assert.equal(guestBlocked.allowed, false);
  assert.equal(guestBlocked.reason, 'guest_or_non_student');

  const noPlan = evaluateVipCheckoutGate({
    salesEnabled: true,
    isGuestOrNonStudent: false,
    hasSelectedPlan: false,
  });
  assert.equal(noPlan.allowed, false);
  assert.equal(noPlan.reason, 'no_plan');

  const ok = evaluateVipCheckoutGate({
    salesEnabled: true,
    isGuestOrNonStudent: false,
    hasSelectedPlan: true,
  });
  assert.deepEqual(ok, { allowed: true });
});

test('formatVipCheckoutError translates VIP_SALES_DISABLED cleanly', () => {
  const apiLikeErr = Object.assign(new Error('Forbidden'), {
    status: 403,
    code: 'VIP_SALES_DISABLED',
  });
  assert.ok(formatVipCheckoutError(apiLikeErr).includes('tạm ngưng mở bán'));
  assert.equal(formatVipCheckoutError(new Error('Lỗi kết nối mạng')), 'Lỗi kết nối mạng');
  assert.equal(formatVipCheckoutError(null, 'Fallback'), 'Fallback');
});
