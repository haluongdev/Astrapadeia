import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMistakeSrsStatus,
  formatNextReviewLabel,
  normalizeNotificationScreenId,
  sanitizeAuthRedirectTarget,
  SOCRATIC_HINT_LADDER,
  sortMistakesBySrsPriority,
} from './studentPhase4Helpers.ts';

test('sanitizeAuthRedirectTarget blocks auth-* loops and clones valid screen + params', () => {
  assert.equal(sanitizeAuthRedirectTarget(null), null);
  assert.equal(sanitizeAuthRedirectTarget(undefined), null);
  assert.equal(sanitizeAuthRedirectTarget({ screenId: 'auth-login' }), null);
  assert.equal(sanitizeAuthRedirectTarget({ screenId: 'auth-register' }), null);
  assert.equal(sanitizeAuthRedirectTarget({ screenId: 'auth-otp' }), null);
  assert.equal(sanitizeAuthRedirectTarget({ screenId: 'auth-forgot' }), null);

  const originalParams = { lessonId: 'BG_TOAN_01' };
  const cleaned = sanitizeAuthRedirectTarget({
    screenId: 'lesson-detail',
    params: originalParams,
    openVipAfterLogin: true,
  });
  assert.deepEqual(cleaned, {
    screenId: 'lesson-detail',
    params: { lessonId: 'BG_TOAN_01' },
    openVipAfterLogin: true,
  });
  originalParams.lessonId = 'MUTATED';
  assert.equal(cleaned?.params?.lessonId, 'BG_TOAN_01');
});

test('normalizeNotificationScreenId fixes legacy progress link to review-progress', () => {
  assert.equal(normalizeNotificationScreenId('progress'), 'review-progress');
  assert.equal(normalizeNotificationScreenId('study-progress'), 'review-progress');
  assert.equal(normalizeNotificationScreenId('analytics'), 'review-progress');
  assert.equal(normalizeNotificationScreenId('exam-catalog'), 'exam-catalog');
  assert.equal(normalizeNotificationScreenId(''), 'home');
  assert.equal(normalizeNotificationScreenId(null), 'home');
});

test('classifyMistakeSrsStatus implements 2-streak Spaced Repetition graduation', () => {
  assert.equal(classifyMistakeSrsStatus({ resolved: false, streakCount: 0 }), 'urgent');
  assert.equal(classifyMistakeSrsStatus({ resolved: false, streakCount: 1 }), 'consolidating');
  assert.equal(classifyMistakeSrsStatus({ resolved: false, streakCount: 2 }), 'mastered');
  assert.equal(classifyMistakeSrsStatus({ resolved: true, streakCount: 0 }), 'mastered');
  assert.equal(
    classifyMistakeSrsStatus({ resolved: false, streakCount: 0, srsStatus: 'consolidating' }),
    'consolidating'
  );
});

test('sortMistakesBySrsPriority orders urgent -> due consolidating -> scheduled consolidating -> mastered', () => {
  const items = [
    { id: 'm-mastered', resolved: true, streakCount: 2, failedCount: 5, isDue: false },
    { id: 'm-cons-later', resolved: false, streakCount: 1, failedCount: 4, isDue: false },
    { id: 'm-urgent-low', resolved: false, streakCount: 0, failedCount: 1, isDue: true },
    { id: 'm-cons-due', resolved: false, streakCount: 1, failedCount: 2, isDue: true },
    { id: 'm-urgent-high', resolved: false, streakCount: 0, failedCount: 6, isDue: true },
  ];
  const sorted = sortMistakesBySrsPriority(items);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['m-urgent-high', 'm-urgent-low', 'm-cons-due', 'm-cons-later', 'm-mastered']
  );
});

test('formatNextReviewLabel displays clear Vietnamese countdowns and due badge', () => {
  assert.equal(formatNextReviewLabel(null, true), 'Đến hạn ôn ngay');
  assert.equal(formatNextReviewLabel(null, false), 'Ôn lại sau 24 giờ');
  const in5Hours = new Date(Date.now() + 5 * 3600 * 1000).toISOString();
  assert.match(formatNextReviewLabel(in5Hours, false), /Ôn lại sau ~\d+ giờ/);
  const in3Days = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
  assert.match(formatNextReviewLabel(in3Days, false), /Ôn lại sau \d+ ngày/);
  const past = new Date(Date.now() - 60000).toISOString();
  assert.equal(formatNextReviewLabel(past, false), 'Đến hạn ôn ngay');
});

test('SOCRATIC_HINT_LADDER exposes 3 progressive pedagogical steps with distinct prompts', () => {
  assert.equal(SOCRATIC_HINT_LADDER.length, 3);
  assert.deepEqual(
    SOCRATIC_HINT_LADDER.map((s) => s.level),
    [1, 2, 3]
  );

  const q = 'Tìm cực đại của hàm số $y = x^3 - 3x + 2$';
  const p1 = SOCRATIC_HINT_LADDER[0].buildPrompt(q, 'Cực trị hàm số');
  const p2 = SOCRATIC_HINT_LADDER[1].buildPrompt(q, 'Cực trị hàm số');
  const p3 = SOCRATIC_HINT_LADDER[2].buildPrompt(q, 'Cực trị hàm số');

  assert.match(p1, /KHÔNG tiết lộ đáp án/i);
  assert.match(p2, /bước biến đổi đầu tiên/i);
  assert.match(p3, /LaTeX/i);
  assert.ok(p1.includes(q) && p2.includes(q) && p3.includes(q));
});
