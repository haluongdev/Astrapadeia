/**
 * examShuffleUtils — Xáo trộn phương án trắc nghiệm (nhiều lựa chọn) tất định
 * theo `(attemptId, questionId)` để:
 *  - Học sinh thấy thứ tự A/B/C/D khác nhau giữa các phiên thi khi `xao_tron_phuong_an = true`
 *  - Tải lại trang / khôi phục phiên thi / xem lại bài nộp hiển thị CÙNG MỘT thứ tự nhất quán
 *  - Giá trị lưu và gửi lên Backend chấm điểm luôn là `originalIdx` (chỉ số gốc 0..3 trong DB),
 *    bảo toàn 100% tính chính xác của GradingService và Phúc khảo (`cms.grading`).
 */

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/** FNV-1a 32-bit hash cho chuỗi seed bất kỳ. */
function fnv1a32(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Mulberry32 PRNG tất định từ seed 32-bit. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Trả về hoán vị các chỉ số gốc `[0..optionCount-1]`.
 * - Khi `shuffleEnabled === false` hoặc `optionCount <= 1` hoặc thiếu `attemptId`: trả nguyên `[0, 1, ...]`.
 * - Khi `shuffleEnabled === true`: Fisher-Yates tất định theo `${attemptId}:${questionId}`.
 */
export function buildOptionPermutation(
  optionCount: number,
  attemptId: string | null | undefined,
  questionId: string,
  shuffleEnabled: boolean,
): number[] {
  const identity = Array.from({ length: Math.max(0, optionCount) }, (_, idx) => idx);
  if (!shuffleEnabled || optionCount <= 1 || !attemptId || !questionId) {
    return identity;
  }

  const rand = mulberry32(fnv1a32(`${attemptId}:${questionId}`));
  const perm = [...identity];
  for (let i = perm.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  return perm;
}

export interface DisplayedOptionEntry {
  displayIdx: number;
  label: string;
  originalIdx: number;
  text: string;
}

/**
 * Xây dựng danh sách phương án hiển thị theo thứ tự (đã xáo trộn hoặc giữ nguyên),
 * luôn giữ kèm `originalIdx` để so khớp đáp án học sinh chọn & đáp án đúng 100% chuẩn xác.
 */
export function getDisplayedOptionEntries(
  options: readonly string[],
  attemptId: string | null | undefined,
  questionId: string,
  shuffleEnabled: boolean,
): DisplayedOptionEntry[] {
  const perm = buildOptionPermutation(options.length, attemptId, questionId, shuffleEnabled);
  return perm.map((originalIdx, displayIdx) => ({
    displayIdx,
    label: OPTION_LABELS[displayIdx] ?? String(displayIdx + 1),
    originalIdx,
    text: options[originalIdx] ?? '',
  }));
}

/**
 * Tìm chữ cái hiển thị (A/B/C/D) tương ứng với một chỉ số phương án gốc `originalIdx`.
 */
export function getDisplayLabelForOriginalIndex(
  optionsLength: number,
  originalIdx: number | undefined | null,
  attemptId: string | null | undefined,
  questionId: string,
  shuffleEnabled: boolean,
): string | null {
  if (typeof originalIdx !== 'number' || originalIdx < 0 || originalIdx >= optionsLength) {
    return null;
  }
  const perm = buildOptionPermutation(optionsLength, attemptId, questionId, shuffleEnabled);
  const displayIdx = perm.indexOf(originalIdx);
  if (displayIdx < 0) return null;
  return OPTION_LABELS[displayIdx] ?? String(displayIdx + 1);
}
