import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYoutubeJsApiEmbedUrl,
  formatVideoTimestamp,
  getGamificationStorageKey,
  gradeLessonQuizQuestion,
  hasGradableAnswerKey,
  resolveFeedbackPayload,
} from './studentPhase3Helpers';
import {
  canPersistUserScopedState,
  normalizeServerSubjectId,
} from './loadLearningResource';

test('formatVideoTimestamp formats seconds into mm:ss and h:mm:ss safely', () => {
  assert.equal(formatVideoTimestamp(0), '0:00');
  assert.equal(formatVideoTimestamp(5), '0:05');
  assert.equal(formatVideoTimestamp(125), '2:05');
  assert.equal(formatVideoTimestamp(3665), '1:01:05');
  assert.equal(formatVideoTimestamp(-10), '0:00');
  assert.equal(formatVideoTimestamp(undefined), '0:00');
});

test('buildYoutubeJsApiEmbedUrl upgrades domain and adds enablejsapi=1 without duplicate params', () => {
  const url = buildYoutubeJsApiEmbedUrl('https://www.youtube.com/embed/dQw4w9WgXcQ', 'http://localhost:3000');
  assert.ok(url.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?'));
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('enablejsapi'), '1');
  assert.equal(parsed.searchParams.get('rel'), '0');
  assert.equal(parsed.searchParams.get('origin'), 'http://localhost:3000');

  const existing = buildYoutubeJsApiEmbedUrl('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?enablejsapi=1&rel=0');
  assert.equal(new URL(existing).searchParams.getAll('enablejsapi').length, 1);
});

test('gradeLessonQuizQuestion scores choice, short_answer (comma/dot), and true_false progressive QĐ 764', () => {
  // Choice
  assert.deepEqual(
    gradeLessonQuizQuestion({ type: 'choice', correctOptionIndex: 2 }, 2),
    { isFullyCorrect: true, scoreRatio: 1 }
  );
  assert.deepEqual(
    gradeLessonQuizQuestion({ type: 'choice', correctOptionIndex: 2 }, 1),
    { isFullyCorrect: false, scoreRatio: 0 }
  );

  // Short answer comma/dot normalization
  assert.deepEqual(
    gradeLessonQuizQuestion({ type: 'short_answer', shortAnswerKey: '-1.25' }, ' -1,25 '),
    { isFullyCorrect: true, scoreRatio: 1 }
  );

  // True/False 4 propositions QĐ 764 progressive scale: 1->0.1, 2->0.25, 3->0.5, 4->1.0
  const tfQ = {
    type: 'true_false' as const,
    propositions: [
      { id: 'a', text: 'Mệnh đề a', isCorrect: true },
      { id: 'b', text: 'Mệnh đề b', isCorrect: false },
      { id: 'c', text: 'Mệnh đề c', isCorrect: true },
      { id: 'd', text: 'Mệnh đề d', isCorrect: false },
    ],
  };

  assert.equal(gradeLessonQuizQuestion(tfQ, { a: true, b: true, c: false, d: true }).scoreRatio, 0.1);
  assert.equal(gradeLessonQuizQuestion(tfQ, { a: true, b: false, c: false, d: true }).scoreRatio, 0.25);
  const threeRight = gradeLessonQuizQuestion(tfQ, { a: true, b: false, c: true, d: true });
  assert.equal(threeRight.scoreRatio, 0.5);
  assert.equal(threeRight.isFullyCorrect, false);
  assert.equal(threeRight.correctPropositionsCount, 3);

  const allRight = gradeLessonQuizQuestion(tfQ, { a: true, b: false, c: true, d: false });
  assert.equal(allRight.scoreRatio, 1.0);
  assert.equal(allRight.isFullyCorrect, true);

  // Guest stripped answer keys detection
  assert.equal(hasGradableAnswerKey({ type: 'choice', correctOptionIndex: undefined }), false);
  assert.equal(
    hasGradableAnswerKey({
      type: 'true_false',
      propositions: [{ id: 'a', text: 'Ẩn đáp án', isCorrect: undefined as unknown as boolean }],
    }),
    false
  );
  assert.equal(hasGradableAnswerKey(tfQ), true);
});

test('resolveFeedbackPayload preserves questionId/lessonId/examId and infers feedback type for QTND deep-links', () => {
  assert.deepEqual(
    resolveFeedbackPayload('general', { questionId: 'CH_TOAN_01', examId: 'DE_01' }),
    {
      type: 'question_error',
      relatedId: 'CH_TOAN_01',
      questionId: 'CH_TOAN_01',
      lessonId: undefined,
      examId: 'DE_01',
    }
  );
  assert.deepEqual(
    resolveFeedbackPayload('general', { lessonId: 'BG_TOAN_KSHS_01' }),
    {
      type: 'lesson_error',
      relatedId: 'BG_TOAN_KSHS_01',
      questionId: undefined,
      lessonId: 'BG_TOAN_KSHS_01',
      examId: undefined,
    }
  );
});

test('Gamification storage keys are strictly partitioned per userId and normalizeServerSubjectId handles TIENG_ANH', () => {
  const keyA = getGamificationStorageKey('acc-student-a', 'gameStats');
  const keyB = getGamificationStorageKey('acc-student-b', 'gameStats');
  const keyGuest = getGamificationStorageKey('guest', 'gameStats');
  assert.notEqual(keyA, keyB);
  assert.notEqual(keyA, keyGuest);
  assert.ok(keyA.includes('acc-student-a'));
  assert.equal(canPersistUserScopedState('acc-student-a', 'acc-student-b'), false);
  assert.equal(canPersistUserScopedState('acc-student-a', 'acc-student-a'), true);
  assert.equal(normalizeServerSubjectId('TIENG_ANH'), 'anh');
});
