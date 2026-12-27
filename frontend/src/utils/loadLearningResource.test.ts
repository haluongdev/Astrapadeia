import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  canPersistUserScopedState,
  createGenerationGuard,
  loadLearningResource,
  normalizeServerSubjectId,
  toServerSubjectCode,
} from './loadLearningResource';

test('a failing secondary resource does not delay or destroy the catalog', async () => {
  const events: string[] = [];
  let fail!: (error: Error) => void;
  const pending = new Promise<never>((_, reject) => {
    fail = reject;
  });

  const auxiliary = loadLearningResource(
    () => true,
    () => pending,
    () => assert.fail('secondary should not succeed'),
    () => events.push('secondary failed'),
  );

  await loadLearningResource(
    () => true,
    async () => 'catalog',
    (value) => events.push(value),
    () => assert.fail('catalog should not fail'),
  );

  assert.deepEqual(events, ['catalog']);
  fail(new Error('progress failed'));
  await auxiliary;
  assert.deepEqual(events, ['catalog', 'secondary failed']);
});

test('ignores success and failure after scope changes or unmount', async () => {
  let current = true;
  const success = loadLearningResource(
    () => current,
    async () => ['lesson'],
    () => assert.fail('stale success must not commit'),
    () => assert.fail('stale success should not error'),
  );
  const failure = loadLearningResource(
    () => current,
    async () => {
      throw new Error('old scope');
    },
    () => assert.fail('stale failure should not succeed'),
    () => assert.fail('stale failure must not commit'),
  );
  current = false;
  await Promise.all([success, failure]);
});

test('generation guard prevents out-of-order responses and aborts superseded requests', async () => {
  const guard = createGenerationGuard('["student-1","student",12]');
  const committed: string[] = [];

  let resolveSlow!: (v: string) => void;
  const slowPromise = new Promise<string>((resolve) => {
    resolveSlow = resolve;
  });

  const ticketA = guard.begin('["student-1","student",12]');
  assert.ok(ticketA);
  assert.equal(ticketA.signal.aborted, false);

  const reqA = loadLearningResource(
    ticketA.isCurrent,
    () => slowPromise,
    (v) => committed.push(`A:${v}`),
    () => committed.push('A:error'),
  );

  // Trigger a newer refresh B before A finishes
  const ticketB = guard.begin('["student-1","student",12]');
  assert.ok(ticketB);
  assert.equal(ticketA.signal.aborted, true, 'Ticket A must be aborted when Ticket B starts');
  assert.equal(ticketA.isCurrent(), false);
  assert.equal(ticketB.isCurrent(), true);

  await loadLearningResource(
    ticketB.isCurrent,
    async () => 'fresh-B',
    (v) => committed.push(`B:${v}`),
    () => assert.fail(),
  );

  // Now slow request A resolves late -> MUST be dropped
  resolveSlow('stale-A');
  await reqA;

  assert.deepEqual(committed, ['B:fresh-B']);
});

test('scope change and logout invalidate in-flight requests cleanly', () => {
  const guard = createGenerationGuard('["user-a","student",12]');
  const ticket = guard.begin('["user-a","student",12]');
  assert.ok(ticket);
  assert.equal(ticket.isCurrent(), true);

  // Switch user scope
  guard.setScope('["user-b","student",12]');
  assert.equal(ticket.isCurrent(), false);
  assert.equal(ticket.signal.aborted, true);
  assert.equal(guard.begin('["user-a","student",12]'), null);

  // Start request on user-b, then logout -> invalidate
  const ticketB = guard.begin('["user-b","student",12]');
  assert.ok(ticketB);
  guard.invalidate();
  assert.equal(ticketB.isCurrent(), false);
  assert.equal(ticketB.signal.aborted, true);
});

test('normalizes all backend subject codes consistently including TIENG_ANH -> anh', () => {
  assert.equal(normalizeServerSubjectId('TOAN'), 'toan');
  assert.equal(normalizeServerSubjectId('VAT_LI'), 'ly');
  assert.equal(normalizeServerSubjectId('HOA_HOC'), 'hoa');
  assert.equal(normalizeServerSubjectId('SINH_HOC'), 'sinh');
  assert.equal(normalizeServerSubjectId('LICH_SU'), 'su');
  assert.equal(normalizeServerSubjectId('DIA_LI'), 'dia');
  assert.equal(normalizeServerSubjectId('TIENG_ANH'), 'anh');
  assert.equal(normalizeServerSubjectId('tieng_anh'), 'anh');
  assert.equal(normalizeServerSubjectId(''), 'toan');
});

test('canPersistUserScopedState blocks cross-account writes during account transition', () => {
  assert.equal(canPersistUserScopedState('user-a', 'user-a'), true);
  assert.equal(canPersistUserScopedState('user-a', 'user-b'), false);
  assert.equal(canPersistUserScopedState('user-a', 'guest'), false);
  assert.equal(canPersistUserScopedState('', ''), false);
});

test('F-03 dynamic subject codes preserve canonical ma_mon and map legacy aliases cleanly', () => {
  assert.equal(normalizeServerSubjectId('TIN_HOC'), 'TIN_HOC');
  assert.equal(normalizeServerSubjectId('CONG_NGHE'), 'CONG_NGHE');
  assert.equal(normalizeServerSubjectId('GDKTPL'), 'GDKTPL');
  assert.equal(toServerSubjectCode('toan'), 'TOAN');
  assert.equal(toServerSubjectCode('ly'), 'VAT_LI');
  assert.equal(toServerSubjectCode('anh'), 'TIENG_ANH');
  assert.equal(toServerSubjectCode('tin'), 'TIN_HOC');
  assert.equal(toServerSubjectCode('TIN_HOC'), 'TIN_HOC');
  assert.equal(toServerSubjectCode('CONG_NGHE'), 'CONG_NGHE');
});

test('F-01 & F-02 regression guards: Guest syncs live catalog and LessonStudyWorkspace uses zero mock questions', () => {
  const appCtxSrc = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
  assert.match(appCtxSrc, /currentUser\.role === 'guest'/, 'AppContext must trigger refreshLearningState for guest');

  const workspaceSrc = readFileSync(
    resolve(process.cwd(), 'src/components/learning/LessonStudyWorkspace.tsx'),
    'utf8',
  );
  assert.doesNotMatch(
    workspaceSrc,
    /getLessonExerciseSetFromQTND/,
    'LessonStudyWorkspace must not import or call mock question generator getLessonExerciseSetFromQTND',
  );
});
