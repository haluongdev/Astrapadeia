/**
 * Shared Data Synchronization & Race-Condition Protection Utilities (G5).
 *
 * - `loadLearningResource`: isolates errors per resource and drops stale responses.
 * - `createGenerationGuard`: tracks scope + monotonic generation + AbortController to stop out-of-order overwrites.
 * - `SERVER_SUBJECT_MAP` / `normalizeServerSubjectId`: single source of truth mapping backend codes (incl. TIENG_ANH -> 'anh').
 * - `canPersistUserScopedState`: prevents writing previous user's state under the newly switched user's storage key.
 */

export const SERVER_SUBJECT_MAP: Readonly<Record<string, string>> = {
  TOAN: 'toan',
  VAT_LI: 'ly',
  HOA_HOC: 'hoa',
  SINH_HOC: 'sinh',
  LICH_SU: 'su',
  DIA_LI: 'dia',
  TIENG_ANH: 'anh',
  NGU_VAN: 'van',
  TIN_HOC: 'tin',
};

export function normalizeServerSubjectId(rawCode?: string | null, fallback = 'toan'): string {
  const key = String(rawCode ?? '').trim().toUpperCase();
  if (!key) return fallback;
  return SERVER_SUBJECT_MAP[key] ?? key.toLowerCase();
}

export function canPersistUserScopedState(hydratedUserId: string, activeUserId: string): boolean {
  return Boolean(activeUserId) && hydratedUserId === activeUserId;
}

/** Commit only to the still-current view. A rejection affects only this resource. */
export async function loadLearningResource<T>(
  isCurrent: () => boolean,
  read: () => Promise<T>,
  onSuccess: (value: T) => void,
  onError: (error: unknown) => void,
): Promise<boolean> {
  try {
    const value = await read();
    if (isCurrent()) {
      onSuccess(value);
      return true;
    }
    return false;
  } catch (error) {
    if (isCurrent()) {
      onError(error);
    }
    return false;
  }
}

export interface GenerationTicket {
  readonly scope: string;
  readonly generation: number;
  readonly signal: AbortSignal;
  isCurrent: () => boolean;
}

export interface GenerationGuard {
  /** Updates the active scope and aborts any in-flight work from the previous scope. */
  setScope: (scope: string) => void;
  /** Starts a new generation within the active scope, aborting any previous in-flight generation. */
  begin: (expectedScope?: string) => GenerationTicket | null;
  /** Invalidates and aborts all in-flight generations (e.g. on logout or unmount). */
  invalidate: () => void;
  readonly currentScope: string;
  readonly currentGeneration: number;
}

export function createGenerationGuard(initialScope = ''): GenerationGuard {
  let activeScope = initialScope;
  let generation = 0;
  let controller: AbortController | null = null;

  const abortCurrent = () => {
    if (controller) {
      controller.abort();
      controller = null;
    }
  };

  return {
    setScope(nextScope: string) {
      if (nextScope === activeScope) return;
      abortCurrent();
      activeScope = nextScope;
      generation += 1;
    },
    begin(expectedScope?: string): GenerationTicket | null {
      if (expectedScope !== undefined && expectedScope !== activeScope) {
        return null;
      }
      abortCurrent();
      generation += 1;
      const myScope = activeScope;
      const myGen = generation;
      controller = new AbortController();
      return {
        scope: myScope,
        generation: myGen,
        signal: controller.signal,
        isCurrent: () => activeScope === myScope && generation === myGen,
      };
    },
    invalidate() {
      abortCurrent();
      generation += 1;
    },
    get currentScope() {
      return activeScope;
    },
    get currentGeneration() {
      return generation;
    },
  };
}
