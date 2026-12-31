import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  applyPublicRuntimeConfigToSystemConfig,
  buildExamSubjectFilterOptions,
  buildFlashcardsFromPublishedLessons,
  canRefreshPublicRuntimeConfigOnVisibility,
  getProfileUiVisibility,
  PUBLIC_CONFIG_VISIBILITY_COOLDOWN_MS,
  resolveExamSubjectLabel,
} from './studentQtvSyncBatch3Helpers';
import type { Chapter, Lesson, Subject } from '../types';

test('F-04: visibilitychange refreshes public runtime config after 15s cooldown even when vipTier is unchanged', () => {
  assert.equal(PUBLIC_CONFIG_VISIBILITY_COOLDOWN_MS, 15_000);

  // Hidden tab never fires
  assert.equal(
    canRefreshPublicRuntimeConfigOnVisibility({
      visibilityState: 'hidden',
      lastCheckAtMs: 0,
      nowMs: 60_000,
    }),
    false
  );

  // Within 15s cooldown -> skipped
  assert.equal(
    canRefreshPublicRuntimeConfigOnVisibility({
      visibilityState: 'visible',
      lastCheckAtMs: 50_000,
      nowMs: 64_999,
    }),
    false
  );

  // At or past 15s cooldown -> allowed (works for Guest, Free & VIP alike)
  assert.equal(
    canRefreshPublicRuntimeConfigOnVisibility({
      visibilityState: 'visible',
      lastCheckAtMs: 50_000,
      nowMs: 65_000,
    }),
    true
  );

  const prev = {
    allowRegistration: true,
    minPasswordLength: 8,
    sessionTimeoutMinutes: 30,
    enableAI: true,
    enableVIPSale: true,
    maxFreePracticeDaily: 30,
    maxFreeMistakeBookLimit: 50,
    maxFreeAIQueriesDaily: 10,
    maxVIPAIQueriesDaily: 50,
  };

  const next = applyPublicRuntimeConfigToSystemConfig(prev, {
    registrationEnabled: false,
    minPasswordLength: 10,
    sessionIdleMinutes: 45,
    vipSalesEnabled: false,
    aiEnabled: false,
    limits: {
      freePracticeDailyLimit: 25,
      freeMistakeBookLimit: 40,
      freeAiDailyLimit: 6,
      vipAiDailyLimit: 90,
    },
  });

  assert.deepEqual(next, {
    allowRegistration: false,
    minPasswordLength: 10,
    sessionTimeoutMinutes: 45,
    enableAI: false,
    enableVIPSale: false,
    maxFreePracticeDaily: 25,
    maxFreeMistakeBookLimit: 40,
    maxFreeAIQueriesDaily: 6,
    maxVIPAIQueriesDaily: 90,
  });
});

test('F-07: qtnd hides student deletion request and FlashcardFlipBox builds strictly from published lesson keyPoints/formulas', () => {
  assert.equal(getProfileUiVisibility('qtnd').showStudentDeletionRequest, false);
  assert.equal(getProfileUiVisibility('qtv').showStudentDeletionRequest, false);
  assert.equal(getProfileUiVisibility('student').showStudentDeletionRequest, true);

  const subjects: Subject[] = [
    {
      id: 'toan',
      code: 'TOAN',
      name: 'Toán học',
      icon: 'Calculator',
      color: 'from-blue-500 to-indigo-600',
      isCompulsory: true,
      description: 'Toán 12',
    },
  ];
  const chapters: Chapter[] = [
    {
      id: 'TOAN_KSHS',
      subjectId: 'toan',
      grade: 12,
      title: 'Khảo sát hàm số',
      order: 1,
      description: '',
    },
  ];

  // Empty or locked lessons (no keyPoints / no formulas) -> returns empty array (no fake SAMPLE_FLASHCARDS)
  const lockedLesson: Lesson = {
    id: 'BG_VIP_LOCKED',
    chapterId: 'TOAN_KSHS',
    subjectId: 'toan',
    grade: 12,
    title: 'Bài VIP bị khóa',
    content: '',
    accessTier: 'vip',
    status: 'published',
    order: 1,
    summary: '',
    createdAt: '2026-12-31T00:00:00Z',
  };
  assert.deepEqual(buildFlashcardsFromPublishedLessons([lockedLesson], subjects, chapters), []);

  // Real unlocked published lesson with keyPoints + formulas
  const publishedLesson: Lesson = {
    id: 'BG_TOAN_01',
    chapterId: 'TOAN_KSHS',
    subjectId: 'toan',
    grade: 12,
    title: 'Tính đơn điệu của hàm số',
    content: 'Nội dung thật từ PostgreSQL',
    accessTier: 'public',
    status: 'published',
    order: 1,
    summary: 'Quy tắc xét dấu đạo hàm',
    createdAt: '2026-12-31T00:00:00Z',
    keyPoints: [
      {
        id: 'kp-1',
        order: 1,
        title: 'Đạo hàm hàm bậc nhất trên bậc nhất',
        category: 'cong_thuc',
        content: 'Hàm số đồng biến trên từng khoảng xác định khi $ad - bc > 0$.',
        formulas: ["$y' = \\frac{ad - bc}{(cx + d)^2}$"],
      },
    ],
  };

  const cards = buildFlashcardsFromPublishedLessons([lockedLesson, publishedLesson], subjects, chapters);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].lessonId, 'BG_TOAN_01');
  assert.equal(cards[0].subject, 'Toán học');
  assert.equal(cards[0].topic, 'Khảo sát hàm số');
  assert.equal(cards[0].frontTitle, 'Đạo hàm hàm bậc nhất trên bậc nhất');
  assert.ok(cards[0].backAnswer.includes('ad - bc'));
});

test('F-08: MockExam dynamic subject labels & filter options include newly created subjects from PostgreSQL', () => {
  const subjects: Array<Pick<Subject, 'id' | 'code' | 'name'>> = [
    { id: 'toan', code: 'TOAN', name: 'Toán học' },
    { id: 'TIN_HOC', code: 'TIN_HOC', name: 'Tin học THPT' },
    { id: 'ROBOTICS_12', code: 'ROBOTICS_12', name: 'Khoa học Robotics 12' },
  ];
  const exams = [
    { ma_mon: 'ROBOTICS_12', ten_mon: 'Khoa học Robotics 12' },
    { ma_mon: 'GDKTPL', ten_mon: 'Giáo dục Kinh tế & Pháp luật' },
  ];

  assert.equal(resolveExamSubjectLabel('ROBOTICS_12', subjects, exams), 'Khoa học Robotics 12');
  assert.equal(resolveExamSubjectLabel('GDKTPL', subjects, exams), 'Giáo dục Kinh tế & Pháp luật');
  assert.equal(resolveExamSubjectLabel('CONG_NGHE', subjects, exams), 'Công nghệ');

  const options = buildExamSubjectFilterOptions(subjects, exams);
  const codes = options.map(([c]) => c);
  assert.deepEqual(codes, ['TOAN', 'TIN_HOC', 'ROBOTICS_12', 'GDKTPL']);
});

test('F-01, F-07 & F-10 static security & hygiene guards', () => {
  const readRel = (rel: string) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

  // F-01: PlacementAssessmentPanel must use 100% server endpoints and zero mock/client grading
  const placement = readRel('../components/learning/PlacementAssessmentPanel.tsx');
  assert.ok(!placement.includes('LESSON_QUESTION_BANK'), 'Must not import LESSON_QUESTION_BANK');
  assert.ok(!placement.includes('buildFallbackQuestionsForSubject'), 'Must not fabricate fallback questions');
  assert.ok(!placement.includes('correctCount +='), 'Must not tally score client-side');
  assert.ok(!placement.includes('q.correctOptionIndex'), 'Must not suffer undefined === undefined client grading');
  assert.ok(placement.includes('learningApi.getPlacementQuestions'), 'Must fetch real placement questions from server');
  assert.ok(placement.includes('learningApi.gradePlacement'), 'Must grade placement answers on server');

  // F-07: FlashcardFlipBox must have zero hardcoded SAMPLE_FLASHCARDS
  const flashcard = readRel('../components/FlashcardFlipBox.tsx');
  assert.ok(!flashcard.includes('SAMPLE_FLASHCARDS'), 'FlashcardFlipBox must not hardcode SAMPLE_FLASHCARDS');

  // F-10: Dead files deleted & legacy mock auth/context methods removed
  assert.equal(fs.existsSync(new URL('../components/common/Breadcrumbs.tsx', import.meta.url)), false);
  assert.equal(fs.existsSync(new URL('../services/questionPoolService.ts', import.meta.url)), false);

  const localAuth = readRel('../services/localAuthStore.ts');
  for (const dead of ['dispatchOtpToGmail', 'registerAccountLocal', 'loginWithPasswordLocal', 'ScholyxTest2026!']) {
    assert.ok(!localAuth.includes(dead), `Dead symbol ${dead} must be removed from localAuthStore.ts`);
  }

  const appCtx = readRel('../context/AppContext.tsx');
  for (const dead of ['const sendAIMessage =', 'const purchaseVIP =', 'const approveTransaction =', 'const rejectTransaction =', 'const lockUnlockUser =']) {
    assert.ok(!appCtx.includes(dead), `Dead legacy function "${dead}" must be removed from AppContext.tsx`);
  }
});
