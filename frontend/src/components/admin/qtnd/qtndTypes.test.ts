import test from 'node:test';
import assert from 'node:assert/strict';
import type { QtndBankRow, QtndQuestionRow } from '../../../services/qtndApi';
import {
  appendQuestionTagsFromRaw,
  buildQd764MatrixCriteria,
  effectiveTierOf,
  EMPTY_QUESTION_DRAFT,
  getQd764Preset,
  getShortAnswerQd764Warning,
  hasQuestionTag,
  isInternalQuestionImageUrl,
  isValidQuestionImageUrl,
  normalizeQuestionTag,
  normalizeQuestionTags,
  parseDecimalInput,
  QUESTION_IMAGE_MAX_BYTES,
  QUESTION_TAG_MAX_COUNT,
  QUESTION_TAG_MAX_LENGTH,
  QUESTION_TAG_QUICK_SUGGESTIONS,
  questionDraftToPayload,
  questionPayloadToDraft,
  questionRowToDraft,
  resolveQuestionImageUrl,
  validateQuestionDraft,
  validateQuestionImageFile,
  type QuestionDraft,
} from './qtndTypes';

const freeBank: QtndBankRow = {
  ma_ngan_hang: 'NH_TOAN_2026',
  ten_ngan_hang: 'Ngân hàng Toán 2026',
  ma_mon: 'TOAN',
  ma_chu_de: null,
  muc_truy_cap: 'free',
  trang_thai: 'active',
  phien_ban: 1,
};

const vipBank: QtndBankRow = {
  ...freeBank,
  ma_ngan_hang: 'NH_TOAN_VIP',
  muc_truy_cap: 'vip',
};

const archivedBank: QtndBankRow = {
  ...freeBank,
  ma_ngan_hang: 'NH_TOAN_ARCHIVED',
  trang_thai: 'archived',
};

test('computes dynamic effective tier as max(bank, question)', () => {
  assert.equal(effectiveTierOf('vip', 'free'), 'vip');
  assert.equal(effectiveTierOf('free', 'vip'), 'vip');
  assert.equal(effectiveTierOf('free', 'public'), 'free');
  assert.equal(effectiveTierOf('public', 'public'), 'public');
  assert.equal(effectiveTierOf(null, 'free'), 'free');
});

test('rejects duplicate MCQ options even with whitespace/case differences', () => {
  const draft: QuestionDraft = {
    ...EMPTY_QUESTION_DRAFT,
    bankId: freeBank.ma_ngan_hang,
    topicId: 'TOAN_KSHS',
    content: 'Test câu hỏi',
    format: 'nhieu_lua_chon',
    options: ['x = 2', '  X   =   2 ', 'x = 3', 'x = 4'],
    mcqAnswer: 0,
    status: 'draft',
  };
  const errs = validateQuestionDraft(draft, freeBank);
  assert.equal(errs.some((e) => e.includes('trùng nội dung')), true);
});

test('rejects duplicate True/False statements and enforces explanation on publish', () => {
  const draft: QuestionDraft = {
    ...EMPTY_QUESTION_DRAFT,
    bankId: freeBank.ma_ngan_hang,
    topicId: 'TOAN_KSHS',
    content: 'Xét tính đúng sai:',
    format: 'dung_sai',
    options: ['Mệnh đề 1', 'Mệnh đề 1', 'Mệnh đề 3', 'Mệnh đề 4'],
    tfAnswers: [true, false, true, false],
    explanation: '   ',
    status: 'published',
  };
  const errs = validateQuestionDraft(draft, freeBank);
  assert.equal(errs.some((e) => e.includes('trùng nội dung')), true);
  assert.equal(errs.some((e) => e.includes('Lời giải chi tiết')), true);
});

test('enforces bank tier floor and archived bank guard on form validation', () => {
  const base: QuestionDraft = {
    ...EMPTY_QUESTION_DRAFT,
    bankId: vipBank.ma_ngan_hang,
    topicId: 'TOAN_KSHS',
    content: 'Câu hỏi VIP',
    format: 'tra_loi_ngan',
    shortAnswer: '5',
    tier: 'free',
    status: 'draft',
  };
  assert.equal(
    validateQuestionDraft(base, vipBank).some((e) => e.includes('thấp hơn gói')),
    true,
  );
  assert.equal(
    validateQuestionDraft({ ...base, bankId: archivedBank.ma_ngan_hang }, archivedBank).some((e) =>
      e.includes('Lưu trữ'),
    ),
    true,
  );
});

test('omits options and preserves unit/tolerance on short answer payload without leaking MCQ index', () => {
  const draft: QuestionDraft = {
    ...EMPTY_QUESTION_DRAFT,
    bankId: 'NH_TOAN_2026',
    topicId: 'TOAN_NT',
    content: 'Tính diện tích',
    format: 'tra_loi_ngan',
    mcqAnswer: 2,
    shortAnswer: '5.28',
    unit: 'gam',
    tolerance: '0.02',
    status: 'draft',
  };
  const payload = questionDraftToPayload(draft, 3);
  assert.equal(payload.options, undefined);
  assert.equal(payload.answer, '5.28');
  assert.equal(payload.unit, 'gam');
  assert.equal(payload.tolerance, 0.02);
  assert.equal(payload.expectedVersion, 3);
});

test('maps don_vi and imageUrl cleanly from server row to draft', () => {
  const row: QtndQuestionRow = {
    ma_cau_hoi: 'CH_HOA_05',
    ma_ngan_hang: 'NH_HOA_2026',
    ma_chu_de: 'HOA_HUUCO',
    noi_dung: 'Khối lượng este?',
    dinh_dang_cau: 'tra_loi_ngan',
    muc_do: 'van_dung',
    du_lieu_cau_hoi: { don_vi: 'gam', imageUrl: 'https://example.com/a.png' },
    dap_an_dung: { gia_tri: '5.28' },
    loi_giai: 'm = 5.28g',
    muc_truy_cap: 'free',
    trang_thai: 'published',
    sai_so_cho_phep: 0.02,
    the: ['este'],
    phien_ban: 2,
  };
  const draft = questionRowToDraft(row);
  assert.equal(draft.unit, 'gam');
  assert.equal(draft.imageUrl, 'https://example.com/a.png');
  assert.equal(draft.shortAnswer, '5.28');
  assert.equal(draft.tolerance, '0.02');
});

test('warns non-blockingly when short answer exceeds QĐ 764 4-char sheet format', () => {
  assert.equal(getShortAnswerQd764Warning('5.28'), null);
  assert.equal(getShortAnswerQd764Warning('-2,5'), null);
  assert.notEqual(getShortAnswerQd764Warning('12345'), null);
  assert.notEqual(getShortAnswerQd764Warning('NaCl'), null);
});

test('accepts internal uploaded /api/media/questions/ imageUrl and legacy https:// while blocking unsafe URLs', () => {
  const internalUrl = '/api/media/questions/550e8400-e29b-41d4-a716-446655440000.png';
  const legacyHttps = 'https://cdn.example.com/geometry/hinh-1.webp';

  assert.equal(isInternalQuestionImageUrl(internalUrl), true);
  assert.equal(isValidQuestionImageUrl(internalUrl), true);
  assert.equal(isValidQuestionImageUrl('/api/media/questions/sample_01.jpg'), true);
  assert.equal(isValidQuestionImageUrl('/api/media/questions/sample_02.gif'), true);
  assert.equal(isValidQuestionImageUrl(legacyHttps), true);

  // Dangerous schemes & path traversal must be rejected
  for (const bad of [
    'javascript:alert(1)',
    'data:image/png;base64,iVBORw0KGgo=',
    'file:///etc/passwd',
    'http://example.com/image.png',
    '/api/media/questions/../../.env',
    '/api/media/questions/subdir/a.png',
    '/api/media/questions/evil.svg',
    '/storage/other/a.png',
  ]) {
    assert.equal(isValidQuestionImageUrl(bad), false, `Expected ${bad} to be invalid`);
    assert.equal(resolveQuestionImageUrl(bad), null);
  }

  // Resolve internal path against API base URL and preserve HTTPS URL
  const resolvedInternal = resolveQuestionImageUrl(internalUrl);
  assert.ok(resolvedInternal && resolvedInternal.endsWith(internalUrl));
  assert.equal(resolveQuestionImageUrl(legacyHttps), legacyHttps);

  // validateQuestionDraft passes with internal imageUrl and fails with unsafe imageUrl
  const validDraft: QuestionDraft = {
    ...EMPTY_QUESTION_DRAFT,
    bankId: freeBank.ma_ngan_hang,
    topicId: 'TOAN_KSHS',
    content: 'Câu hỏi có hình minh họa tải lên',
    format: 'tra_loi_ngan',
    shortAnswer: '10',
    status: 'draft',
    imageUrl: internalUrl,
  };
  assert.deepEqual(validateQuestionDraft(validDraft, freeBank), []);
  assert.equal(
    validateQuestionDraft({ ...validDraft, imageUrl: 'javascript:alert(1)' }, freeBank).some((e) =>
      e.includes('Ảnh minh họa không hợp lệ'),
    ),
    true,
  );
});

test('validates uploaded question image files on client (format, no SVG, max 5MB)', () => {
  assert.deepEqual(
    validateQuestionImageFile({ name: 'do-thi.png', type: 'image/png', size: 1024 }),
    { ok: true },
  );
  assert.deepEqual(
    validateQuestionImageFile({ name: 'anh.jpg', type: 'image/jpeg', size: QUESTION_IMAGE_MAX_BYTES }),
    { ok: true },
  );

  const svgRes = validateQuestionImageFile({ name: 'vector.svg', type: 'image/svg+xml', size: 512 });
  assert.equal(svgRes.ok, false);
  if (!svgRes.ok) assert.match(svgRes.message, /SVG/i);

  const bigRes = validateQuestionImageFile({
    name: 'large.png',
    type: 'image/png',
    size: QUESTION_IMAGE_MAX_BYTES + 1,
  });
  assert.equal(bigRes.ok, false);
  if (!bigRes.ok) assert.match(bigRes.message, /5MB/);

  const badType = validateQuestionImageFile({ name: 'de-thi.pdf', type: 'application/pdf', size: 2048 });
  assert.equal(badType.ok, false);

  const empty = validateQuestionImageFile({ name: 'empty.png', type: 'image/png', size: 0 });
  assert.equal(empty.ok, false);
});

test('preserves natural accented Vietnamese tags, collapses whitespace, and deduplicates case-insensitively', () => {
  assert.equal(normalizeQuestionTag('  Đề   minh   họa   2026  '), 'Đề minh họa 2026');
  assert.equal(normalizeQuestionTag('   '), '');
  assert.equal(
    normalizeQuestionTag('A'.repeat(QUESTION_TAG_MAX_LENGTH + 15)).length,
    QUESTION_TAG_MAX_LENGTH,
  );

  const merged = appendQuestionTagsFromRaw(
    ['Đề minh họa 2026'],
    '  đề   minh họa 2026 , Bài toán   thực tế, Cực trị , CỰC TRỊ , , Hay nhầm lẫn ',
  );
  assert.deepEqual(merged, [
    'Đề minh họa 2026',
    'Bài toán thực tế',
    'Cực trị',
    'Hay nhầm lẫn',
  ]);

  assert.equal(hasQuestionTag(merged, 'ĐỀ MINH HỌA 2026'), true);
  assert.equal(hasQuestionTag(merged, '  bài toán   thực tế '), true);
  assert.equal(hasQuestionTag(merged, 'Câu trọng tâm'), false);

  // Quick suggestions should be natural accented Vietnamese labels
  assert.equal(QUESTION_TAG_QUICK_SUGGESTIONS.includes('Đề minh họa 2026'), true);
  assert.equal(QUESTION_TAG_QUICK_SUGGESTIONS.includes('Bài toán thực tế'), true);

  // Enforces max 30 unique tags
  const manyTags = Array.from({ length: 40 }, (_, i) => `Nhãn thứ ${i + 1}`);
  assert.equal(normalizeQuestionTags(manyTags).length, QUESTION_TAG_MAX_COUNT);

  // Payload & JSON draft conversions preserve and normalize Vietnamese tags
  const draft: QuestionDraft = {
    ...EMPTY_QUESTION_DRAFT,
    bankId: freeBank.ma_ngan_hang,
    topicId: 'TOAN_KSHS',
    content: 'Tìm cực trị hàm số',
    format: 'tra_loi_ngan',
    shortAnswer: '2',
    tags: ['  Đề   minh họa 2026 ', 'đề minh họa 2026', 'Cực trị'],
  };
  const payload = questionDraftToPayload(draft);
  assert.deepEqual(payload.tags, ['Đề minh họa 2026', 'Cực trị']);

  const roundTrip = questionPayloadToDraft(
    { tags: ['  Bài toán   thực tế ', 'BÀI TOÁN THỰC TẾ'] },
    draft,
  );
  assert.deepEqual(roundTrip.tags, ['Bài toán thực tế']);
});

test('parses Vietnamese comma and dot decimals smoothly and validates QĐ 764 presets equal 10.00 points', () => {
  assert.equal(parseDecimalInput('0,25'), 0.25);
  assert.equal(parseDecimalInput('0.25'), 0.25);
  assert.equal(parseDecimalInput(' 5,00 '), 5);
  assert.equal(parseDecimalInput('1,5'), 1.5);
  assert.equal(parseDecimalInput(''), null);
  assert.equal(parseDecimalInput('abc'), null);

  // Verify tolerance with comma passes validation & converts to numeric payload
  const commaTolDraft: QuestionDraft = {
    ...EMPTY_QUESTION_DRAFT,
    bankId: freeBank.ma_ngan_hang,
    topicId: 'TOAN_KSHS',
    content: 'Tính diện tích hình phẳng',
    format: 'tra_loi_ngan',
    shortAnswer: '3,5',
    tolerance: '0,05',
    status: 'draft',
  };
  assert.deepEqual(validateQuestionDraft(commaTolDraft, freeBank), []);
  assert.equal(questionDraftToPayload(commaTolDraft).tolerance, 0.05);

  // Every QĐ 764 subject preset & matrix criteria must sum to exactly 10.00 points (1000 cents)
  for (const subj of ['TOAN', 'VAT_LI', 'HOA_HOC', 'SINH_HOC', 'LICH_SU', 'DIA_LI', 'KTPL', 'TIENG_ANH']) {
    const preset = getQd764Preset(subj);
    const presetScore =
      preset.mcqCount * 25 +
      preset.trueFalseCount * 100 +
      preset.shortAnswerCount * preset.shortAnswerPointCents;
    assert.equal(presetScore, 1000, `Preset score for ${subj} must equal 10.00`);

    const criteria = buildQd764MatrixCriteria(subj);
    const critScore = criteria.reduce((sum, c) => sum + c.count * c.pointCents, 0);
    assert.equal(critScore, 1000, `Matrix criteria score for ${subj} must equal 10.00`);
  }

  assert.equal(getQd764Preset('TOAN').duration, 90);
  assert.equal(getQd764Preset('VAT_LI').mcqCount, 18);
  assert.equal(getQd764Preset('LICH_SU').mcqCount, 24);
  assert.equal(getQd764Preset('TIENG_ANH').mcqCount, 40);
});
