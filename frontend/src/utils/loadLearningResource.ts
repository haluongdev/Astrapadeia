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
};

export const UI_SUBJECT_TO_SERVER_CODE: Readonly<Record<string, string>> = {
  toan: 'TOAN',
  ly: 'VAT_LI',
  vat_li: 'VAT_LI',
  vat_ly: 'VAT_LI',
  hoa: 'HOA_HOC',
  hoa_hoc: 'HOA_HOC',
  sinh: 'SINH_HOC',
  sinh_hoc: 'SINH_HOC',
  su: 'LICH_SU',
  lich_su: 'LICH_SU',
  dia: 'DIA_LI',
  dia_li: 'DIA_LI',
  dia_ly: 'DIA_LI',
  anh: 'TIENG_ANH',
  tieng_anh: 'TIENG_ANH',
  van: 'NGU_VAN',
  ngu_van: 'NGU_VAN',
  tin: 'TIN_HOC',
  tin_hoc: 'TIN_HOC',
  ktpl: 'GDKTPL',
  gdktpl: 'GDKTPL',
  cong_nghe: 'CONG_NGHE',
};

/**
 * Chuẩn hóa `ma_mon` từ PostgreSQL sang ID UI:
 * - Giữ 7 alias kinh điển (`TOAN` -> `toan`, `VAT_LI` -> `ly`, ..., `TIENG_ANH` -> `anh`).
 * - Bảo toàn nguyên mã chuẩn viết hoa từ DB cho mọi môn mới/động (`TIN_HOC`, `CONG_NGHE`, `GDKTPL`...)
 *   để không bao giờ bị cắt mã `'tin' -> 'TIN'`.
 */
export function normalizeServerSubjectId(rawCode?: string | null, fallback = 'toan'): string {
  const key = String(rawCode ?? '').trim().toUpperCase();
  if (!key) return fallback;
  return SERVER_SUBJECT_MAP[key] ?? key;
}

/**
 * Chuyển ngược ID môn trên UI (alias ngắn hoặc mã chuẩn DB như `TIN_HOC`, `CONG_NGHE`)
 * về mã chuẩn `ma_mon` gửi lên Backend API.
 */
export function toServerSubjectCode(rawSubjectId?: string | null): string {
  const trimmed = String(rawSubjectId ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  return UI_SUBJECT_TO_SERVER_CODE[lower] ?? trimmed.toUpperCase();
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
