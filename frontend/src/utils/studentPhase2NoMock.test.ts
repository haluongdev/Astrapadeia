import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SYSTEM_LIMITS,
  evaluateLessonDetailAccess,
  mapApiPlanToVipCard,
} from './studentPhase2Helpers';
import type { UserProfile } from '../types';

const makeUser = (
  overrides: Partial<Pick<UserProfile, 'id' | 'role' | 'vipTier'>>
): Pick<UserProfile, 'id' | 'role' | 'vipTier'> => ({
  id: 'u-test',
  role: 'student',
  vipTier: 'free',
  ...overrides,
});

test('DEFAULT_SYSTEM_LIMITS uses real backend quota caps (no 999/9999 fake limits)', () => {
  assert.equal(DEFAULT_SYSTEM_LIMITS.maxFreePracticeDaily, 30);
  assert.equal(DEFAULT_SYSTEM_LIMITS.maxFreeAIQueriesDaily, 10);
  assert.equal(DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily, 50);
});

test('mapApiPlanToVipCard maps live goi_pre rows accurately and avoids false unlimited AI copy', () => {
  const monthly = mapApiPlanToVipCard({
    id: 'PRE_30',
    code: 'PRE_30',
    name: 'Gói 1 Tháng',
    price_vnd: 99000,
    duration_days: 30,
    description: 'Luyện thi ngắn hạn',
  });
  assert.equal(monthly.code, 'PRE_30');
  assert.equal(monthly.priceVND, 99000);
  assert.equal(monthly.durationDays, 30);
  assert.equal(monthly.isPopular, false);
  assert.ok(monthly.features.some(f => f.includes('50 lượt/ngày')));
  assert.ok(monthly.features.every(f => !/(^|\s)ai\s+không giới hạn/i.test(f)));

  const quarterly = mapApiPlanToVipCard({
    id: 'PRE_90',
    code: 'PRE_90',
    name: 'Gói 3 Tháng',
    price_vnd: 249000,
    duration_days: 90,
  });
  assert.equal(quarterly.isPopular, true);

  const yearly = mapApiPlanToVipCard({
    id: 'PRE_365',
    code: 'PRE_365',
    name: 'Gói 1 Năm',
    price_vnd: 799000,
    duration_days: 365,
  });
  assert.equal(yearly.durationDays, 365);
  assert.equal(yearly.isPopular, false);
});

test('evaluateLessonDetailAccess permits Guest only on public lessons and gates free/vip strictly', () => {
  const guest = makeUser({ id: 'guest', role: 'guest', vipTier: 'free' });
  const freeStudent = makeUser({ id: 'free-1', role: 'student', vipTier: 'free' });
  const vipStudent = makeUser({ id: 'vip-1', role: 'student', vipTier: 'vip' });
  const qtnd = makeUser({ id: 'qtnd-1', role: 'qtnd', vipTier: 'free' });

  // Guest
  assert.deepEqual(evaluateLessonDetailAccess(guest, { accessTier: 'public' }), { allowed: true });
  assert.deepEqual(evaluateLessonDetailAccess(guest, { accessTier: 'free' }), {
    allowed: false,
    reason: 'not_logged_in',
  });
  assert.deepEqual(evaluateLessonDetailAccess(guest, { accessTier: 'vip' }), {
    allowed: false,
    reason: 'not_logged_in',
  });

  // Free student
  assert.deepEqual(evaluateLessonDetailAccess(freeStudent, { accessTier: 'public' }), { allowed: true });
  assert.deepEqual(evaluateLessonDetailAccess(freeStudent, { accessTier: 'free' }), { allowed: true });
  assert.deepEqual(evaluateLessonDetailAccess(freeStudent, { accessTier: 'vip' }), {
    allowed: false,
    reason: 'vip_required',
  });

  // VIP student & QTND
  assert.deepEqual(evaluateLessonDetailAccess(vipStudent, { accessTier: 'vip' }), { allowed: true });
  assert.deepEqual(evaluateLessonDetailAccess(qtnd, { accessTier: 'vip' }), { allowed: true });
});
