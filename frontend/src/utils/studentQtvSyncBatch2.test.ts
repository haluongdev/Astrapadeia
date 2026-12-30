import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPlanBenefitLabels,
  formatPlanDurationLabel,
  hasPlanBenefitsDraftChanged,
  mapApiPlanToVipCard,
  mapServerTransactionToUi,
  parsePlanBenefitsForEditor,
} from './studentPhase2Helpers';

test('parsePlanBenefitsForEditor preserves string[] quyen_loi intact when QTV only edits price or duration', () => {
  const originalBenefits = [
    'Luyện tập không giới hạn câu hỏi',
    'Mở khóa toàn bộ đề thi VIP chuẩn QĐ 764',
    'Trợ lý AI Cosmos 50 lượt/ngày',
  ];

  const parsed = parsePlanBenefitsForEditor(originalBenefits);
  assert.equal(parsed.mode, 'list');
  assert.deepEqual(parsed.summaryLabels, originalBenefits);
  assert.equal(parsed.listText, originalBenefits.join('\n'));

  // Không sửa gì phần quyền lợi (hoặc chỉ dư khoảng trắng) -> KHÔNG gọi updatePlanBenefits
  assert.equal(
    hasPlanBenefitsDraftChanged(parsed, { ...parsed, listText: `  ${originalBenefits[0]}  \n${originalBenefits[1]}\n${originalBenefits[2]}\n` }),
    false
  );

  // Sửa 1 dòng quyền lợi -> phát hiện thay đổi
  assert.equal(
    hasPlanBenefitsDraftChanged(parsed, { ...parsed, listText: `${originalBenefits[0]}\nQuyền lợi mới` }),
    true
  );
});

test('parsePlanBenefitsForEditor and mapApiPlanToVipCard unify structured benefits and aiPerDay/aiQuestionsPerDay aliases', () => {
  const legacyStructured = {
    features: { unlimitedPractice: true, fullMockExams: true, ai: true, scoreDistribution: false },
    limits: { aiPerDay: 80 },
  };

  const parsed = parsePlanBenefitsForEditor(legacyStructured);
  assert.equal(parsed.mode, 'structured');
  assert.ok(parsed.limitsJson.includes('"aiQuestionsPerDay": 80'));
  assert.ok(!parsed.limitsJson.includes('"aiPerDay"'));

  const card = mapApiPlanToVipCard({
    id: 'plan-1',
    code: 'PRE_60',
    name: 'Gói 60 Ngày',
    duration_days: 60,
    price_vnd: 149000,
    benefits: legacyStructured,
  });
  assert.ok(card.features.some((f) => f.includes('80 lượt/ngày')));
  assert.ok(card.features.every((f) => !f.includes('phổ điểm')));

  // Khi ai: false -> không hiển thị dòng Trợ lý AI
  const noAiLabels = extractPlanBenefitLabels({
    features: { unlimitedPractice: true, ai: false },
    limits: { aiQuestionsPerDay: 50 },
  });
  assert.ok(noAiLabels.every((f) => !f.includes('Trợ lý AI')));

  // Khi benefits rỗng -> mapApiPlanToVipCard dùng dynamic systemVipAiDailyLimit
  const dynamicCard = mapApiPlanToVipCard(
    { id: 'plan-2', code: 'PRE_30', name: 'Gói 30 Ngày', duration_days: 30, price_vnd: 79000, benefits: [] },
    120
  );
  assert.ok(dynamicCard.features.some((f) => f.includes('120 lượt/ngày')));
});

test('formatPlanDurationLabel formats arbitrary durationDays dynamically instead of hardcoded 1/3/12 months', () => {
  assert.equal(formatPlanDurationLabel(7), '7 ngày');
  assert.equal(formatPlanDurationLabel(14), '14 ngày');
  assert.equal(formatPlanDurationLabel(30), '30 ngày (1 tháng)');
  assert.equal(formatPlanDurationLabel(45), '45 ngày');
  assert.equal(formatPlanDurationLabel(90), '90 ngày (3 tháng)');
  assert.equal(formatPlanDurationLabel(180), '180 ngày (6 tháng)');
  assert.equal(formatPlanDurationLabel(365), '365 ngày (1 năm)');
  assert.equal(formatPlanDurationLabel(null, 'PRE_365'), '365 ngày (1 năm)');
  assert.equal(formatPlanDurationLabel(undefined, 'UNKNOWN'), 'Theo kỳ hạn gói');
});

test('mapServerTransactionToUi maps QR Demo (pre_demo) and scholyx_demo transactions faithfully for post-F5 history', () => {
  const user = { id: 'acc-1', name: 'Nguyễn Văn A' };

  const qrSimulated = mapServerTransactionToUi(
    {
      id: 'uuid-tx-1',
      client_reference: 'TXN-884422',
      status: 'simulated',
      amount_vnd: 199000,
      provider: 'pre_demo',
      payment_method: 'momo',
      plan_code: 'PRE_90',
      plan_name: 'Gói Nhật Thực (3 Tháng)',
      duration_days: 90,
      is_demo: true,
      created_at: '2026-12-30T07:00:00Z',
      demo_completed_at: '2026-12-30T07:01:00Z',
    },
    user
  );
  assert.equal(qrSimulated.id, 'TXN-884422');
  assert.equal(qrSimulated.status, 'success');
  assert.equal(qrSimulated.paymentMethod, 'momo');
  assert.equal(qrSimulated.durationDays, 90);
  assert.equal(qrSimulated.isDemo, true);
  assert.equal(qrSimulated.amountVND, 199000);

  const pendingDemo = mapServerTransactionToUi(
    {
      id: 'uuid-tx-2',
      client_reference: null,
      status: 'pending',
      amount_vnd: 79000,
      provider: 'scholyx_demo',
      plan_code: 'PRE_30',
      plan_name: 'Gói 30 Ngày',
      duration_days: 45,
      is_demo: true,
      created_at: '2026-12-30T07:05:00Z',
    },
    user
  );
  assert.equal(pendingDemo.id, 'uuid-tx-2');
  assert.equal(pendingDemo.status, 'pending');
  assert.equal(pendingDemo.durationDays, 45);
  assert.equal(pendingDemo.isDemo, true);
});
