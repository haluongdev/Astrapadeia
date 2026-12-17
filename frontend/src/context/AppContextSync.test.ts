import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canPersistUserScopedState } from '../utils/loadLearningResource';
import { getUserScopedKey } from './persistence/localStore';

test('account switch persistence guard prevents User A data from leaking into User B or guest storage', () => {
  const storage = new Map<string, string>();
  const writeScoped = (hydratedId: string, activeId: string, key: string, value: unknown) => {
    if (!canPersistUserScopedState(hydratedId, activeId)) return false;
    storage.set(getUserScopedKey(activeId, key), JSON.stringify(value));
    return true;
  };

  // User A is hydrated and saves their completed lessons and notes
  assert.equal(writeScoped('user-a', 'user-a', 'completed_lessons', ['BG_TOAN_KSHS_01']), true);
  assert.equal(writeScoped('user-a', 'user-a', 'notes', { BG_TOAN_KSHS_01: 'Ghi chú A' }), true);

  // User A logs out -> activeUserId becomes 'guest', before hydration finishes hydratedId is still 'user-a'
  assert.equal(writeScoped('user-a', 'guest', 'completed_lessons', ['BG_TOAN_KSHS_01']), false);
  assert.equal(storage.has(getUserScopedKey('guest', 'completed_lessons')), false);

  // User B logs in -> before hydration finishes hydratedId is still 'guest'
  assert.equal(writeScoped('guest', 'user-b', 'notes', { BG_TOAN_KSHS_01: 'Ghi chú A' }), false);
  assert.equal(storage.has(getUserScopedKey('user-b', 'notes')), false);

  // After hydration completes for User B, User B writes only to User B's scoped key
  assert.equal(writeScoped('user-b', 'user-b', 'completed_lessons', ['BG_TOAN_OXYZ_01']), true);
  assert.deepEqual(
    JSON.parse(storage.get(getUserScopedKey('user-a', 'completed_lessons')) ?? '[]'),
    ['BG_TOAN_KSHS_01'],
  );
  assert.deepEqual(
    JSON.parse(storage.get(getUserScopedKey('user-b', 'completed_lessons')) ?? '[]'),
    ['BG_TOAN_OXYZ_01'],
  );
});
