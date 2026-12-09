/**
 * Browser persistence helpers for the demo/mock state kept in AppContext.
 *
 * Only non-sensitive learning/UI state goes here. Authentication state is never
 * read back from storage (see useServerSession) — the backend session cookie is authoritative.
 */
const USER_SCOPE_PREFIX = 'scholyx_u_';

export const STORAGE_KEYS = {
  user: 'scholyx_user',
  allUsers: 'scholyx_all_users',
  lessons: 'scholyx_lessons_v2',
  questions: 'scholyx_questions',
  exams: 'scholyx_exams',
  rag: 'scholyx_rag_v2',
  gameStats: 'scholyx_game_stats',
  gameQuests: 'scholyx_game_quests',
  planetStages: 'scholyx_planet_stages',
  celestialPass: 'scholyx_celestial_pass',
  pendingRegistration: 'scholyx_pending_registration',
} as const;

const hasWindow = () => typeof window !== 'undefined';

/** Reads and JSON-parses a value; returns `fallback` when missing or corrupt. */
export function loadJson<T>(key: string, fallback: T): T {
  if (!hasWindow()) return fallback;
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson<T>(key: string, value: T): void {
  if (!hasWindow()) return;
  localStorage.setItem(key, JSON.stringify(value));
}

export function getUserScopedKey(userId: string, key: string): string {
  return `${USER_SCOPE_PREFIX}${userId}_${key}`;
}

/** Per-user partitioned read (learning progress, mistakes, sessions, …). */
export function loadUserScopedData<T>(userId: string, key: string, fallback: T): T {
  return loadJson(getUserScopedKey(userId, key), fallback);
}

export function saveUserScopedData<T>(userId: string, key: string, value: T): void {
  saveJson(getUserScopedKey(userId, key), value);
}
