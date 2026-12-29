import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageManualVip,
  canSearchAccountsForManualVip,
  summarizeOverviewOpsHealth,
  validateManualVipGrantInput,
  validateVipRevokeInput,
} from './qtvPhase3Helpers';

test('dynamic permission guards separate vip.transactions from admin.accounts cleanly', () => {
  const fullQtv = { permissions: ['admin.accounts', 'vip.plans', 'vip.transactions', 'vip.revenue'] };
  const vipOnlyStaff = { permissions: ['vip.transactions'] };
  const plansOnlyStaff = { permissions: ['vip.plans'] };
  const qtnd = { permissions: ['cms.lessons', 'cms.questions'] };

  assert.equal(canManageManualVip(fullQtv), true);
  assert.equal(canSearchAccountsForManualVip(fullQtv), true);

  assert.equal(canManageManualVip(vipOnlyStaff), true);
  assert.equal(canSearchAccountsForManualVip(vipOnlyStaff), false);

  assert.equal(canManageManualVip(plansOnlyStaff), false);
  assert.equal(canSearchAccountsForManualVip(plansOnlyStaff), false);

  assert.equal(canManageManualVip(qtnd), false);
  assert.equal(canSearchAccountsForManualVip(qtnd), false);
});

test('validateManualVipGrantInput supports both email and UUID, enforces reason and day bounds', () => {
  const byEmail = validateManualVipGrantInput({
    target: '  Student.VIP@Example.VN ',
    planCode: 'PRE_30',
    durationDays: 45,
    reason: 'Học bổng học sinh xuất sắc tháng 12',
  });
  assert.equal(byEmail.valid, true);
  assert.deepEqual(byEmail.payload, {
    email: 'student.vip@example.vn',
    planCode: 'PRE_30',
    durationDays: 45,
    reason: 'Học bổng học sinh xuất sắc tháng 12',
  });

  const uuid = '11111111-2222-4333-8444-555555555555';
  const byUuid = validateManualVipGrantInput({
    target: uuid,
    planCode: 'PRE_90',
    durationDays: '',
    reason: 'Gia hạn bù sự cố kết nối',
  });
  assert.equal(byUuid.valid, true);
  assert.deepEqual(byUuid.payload, {
    accountId: uuid,
    planCode: 'PRE_90',
    reason: 'Gia hạn bù sự cố kết nối',
  });

  assert.equal(
    validateManualVipGrantInput({ target: 'bad-target', planCode: 'PRE_30', reason: 'Lý do hợp lệ' }).valid,
    false
  );
  assert.equal(
    validateManualVipGrantInput({ target: 'a@b.vn', planCode: 'PRE_30', reason: 'ngắn' }).valid,
    false
  );
  assert.equal(
    validateManualVipGrantInput({ target: 'a@b.vn', planCode: 'PRE_30', durationDays: 0, reason: 'Lý do hợp lệ' }).valid,
    false
  );
  assert.equal(
    validateManualVipGrantInput({ target: 'a@b.vn', planCode: 'PRE_30', durationDays: 4000, reason: 'Lý do hợp lệ' }).valid,
    false
  );
});

test('validateVipRevokeInput enforces subscriptionId and mandatory reason', () => {
  assert.equal(validateVipRevokeInput({ subscriptionId: '', reason: 'Thu hồi do cấp nhầm' }).valid, false);
  assert.equal(validateVipRevokeInput({ subscriptionId: 'SUB_123', reason: 'abc' }).valid, false);

  const ok = validateVipRevokeInput({
    subscriptionId: ' SUB_123456 ',
    reason: '  Thu hồi theo yêu cầu hủy dùng thử  ',
  });
  assert.deepEqual(ok, {
    valid: true,
    subscriptionId: 'SUB_123456',
    reason: 'Thu hồi theo yêu cầu hủy dùng thử',
  });
});

test('summarizeOverviewOpsHealth normalizes contentHealth and ragAndFeedbackHealth safely', () => {
  const empty = summarizeOverviewOpsHealth(null);
  assert.equal(empty.hasData, false);
  assert.equal(empty.totalPendingFeedback, 0);
  assert.equal(empty.content.lessons.published, 0);

  const hydrated = summarizeOverviewOpsHealth({
    contentHealth: {
      lessons: { total: 42, published: 35, inReview: 3, scheduled: 2, draft: 2 },
      questions: { total: 500, published: 480, draft: 20 },
      exams: { total: 18, published: 14, inReview: 1, scheduled: 1, draft: 2 },
    },
    ragAndFeedbackHealth: {
      rag: { total: 60, approved: 52, pending: 4, indexIssues: 2, lessonSynced: 35 },
      feedback: { contentPending: 5, contentInProgress: 2, aiPending: 3 },
    },
  });
  assert.equal(hydrated.hasData, true);
  assert.equal(hydrated.content.lessons.published, 35);
  assert.equal(hydrated.content.lessons.scheduled, 2);
  assert.equal(hydrated.content.questions.published, 480);
  assert.equal(hydrated.ragAndFeedback.rag.indexIssues, 2);
  assert.equal(hydrated.totalPendingFeedback, 10);
});
