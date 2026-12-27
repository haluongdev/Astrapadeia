import type { Question } from '../types';
import { getUserScopedKey } from '../context/persistence/localStore';

export type FeedbackType = 'general' | 'question_error' | 'lesson_error';

export interface FeedbackContext {
  type?: FeedbackType;
  questionId?: string;
  lessonId?: string;
  examId?: string;
  label?: string;
  initialTab?: 'compose' | 'history';
  focusFeedbackId?: string;
}

/**
 * Nhận diện mã đề thi (bao gồm cả mã đề thường `DE_*` lẫn đề sinh chặt từ Ma trận `STRICT-*` / `STRICT_*`)
 * để deep-link từ Hộp thư phản hồi `#26` mở đúng tab Quản lý đề thi (`cms-matrix`).
 */
export function isExamRelatedId(rawId?: string | null): boolean {
  const cleaned = String(rawId || '').trim().toUpperCase();
  return cleaned.startsWith('DE_') || cleaned.startsWith('STRICT-') || cleaned.startsWith('STRICT_');
}

export interface VideoSeekRequest {
  seconds: number;
  nonce: number;
}

/**
 * Định dạng số giây mốc video thành chuỗi dễ đọc: `mm:ss` (hoặc `h:mm:ss` nếu >= 1 giờ).
 */
export function formatVideoTimestamp(seconds?: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `${mins}:${pad2(secs)}`;
}

/**
 * Đảm bảo URL embed YouTube có `enablejsapi=1` ngay từ lần mount đầu để
 * `iframe.contentWindow.postMessage` có thể tua mượt bằng `seekTo` mà không reload iframe.
 */
export function buildYoutubeJsApiEmbedUrl(rawUrl?: string | null, origin?: string): string {
  if (!rawUrl || !rawUrl.trim()) return '';
  const normalized = rawUrl.trim().replace('www.youtube.com/embed/', 'www.youtube-nocookie.com/embed/');
  try {
    const parsed = new URL(normalized);
    if (!parsed.searchParams.has('enablejsapi')) {
      parsed.searchParams.set('enablejsapi', '1');
    }
    if (!parsed.searchParams.has('rel')) {
      parsed.searchParams.set('rel', '0');
    }
    if (origin && /^https?:\/\//i.test(origin) && !parsed.searchParams.has('origin')) {
      parsed.searchParams.set('origin', origin);
    }
    return parsed.toString();
  } catch {
    const sep = normalized.includes('?') ? '&' : '?';
    return normalized.includes('enablejsapi=') ? normalized : `${normalized}${sep}enablejsapi=1`;
  }
}

export type LessonQuizAnswerValue = number | string | Record<string, boolean>;

export interface LessonQuizQuestionGrade {
  isFullyCorrect: boolean;
  scoreRatio: number; // 0 .. 1 (hỗ trợ điểm lũy tiến QĐ 764 cho true_false: 0.1, 0.25, 0.5, 1.0)
  correctPropositionsCount?: number;
  totalPropositionsCount?: number;
}

/**
 * Chấm 1 câu hỏi bài tập củng cố trong `LessonStudyWorkspace` cho đủ cả 3 dạng QĐ 764:
 * - `choice`: khớp `correctOptionIndex`
 * - `true_false`: so khớp từng mệnh đề a/b/c/d, chấm lũy tiến (1 ý 10%, 2 ý 25%, 3 ý 50%, 4 ý 100%)
 * - `short_answer`: chuẩn hóa khoảng trắng và dấu phẩy/chấm thập phân
 */
export function gradeLessonQuizQuestion(
  q: Pick<Question, 'type' | 'correctOptionIndex' | 'shortAnswerKey' | 'propositions'>,
  answer: LessonQuizAnswerValue | undefined
): LessonQuizQuestionGrade {
  if (q.type === 'choice') {
    const ok = typeof q.correctOptionIndex === 'number' && answer === q.correctOptionIndex;
    return { isFullyCorrect: ok, scoreRatio: ok ? 1 : 0 };
  }

  if (q.type === 'true_false') {
    const props = Array.isArray(q.propositions) ? q.propositions : [];
    const total = props.length;
    if (total === 0) {
      return { isFullyCorrect: false, scoreRatio: 0, correctPropositionsCount: 0, totalPropositionsCount: 0 };
    }
    const pickedMap =
      answer && typeof answer === 'object' && !Array.isArray(answer)
        ? (answer as Record<string, boolean>)
        : {};
    let matched = 0;
    for (const p of props) {
      if (typeof p.isCorrect === 'boolean' && pickedMap[p.id] === p.isCorrect) {
        matched += 1;
      }
    }
    let ratio = 0;
    if (total === 4) {
      if (matched === 1) ratio = 0.1;
      else if (matched === 2) ratio = 0.25;
      else if (matched === 3) ratio = 0.5;
      else if (matched === 4) ratio = 1.0;
    } else {
      ratio = matched / total;
    }
    return {
      isFullyCorrect: matched === total,
      scoreRatio: ratio,
      correctPropositionsCount: matched,
      totalPropositionsCount: total,
    };
  }

  if (q.type === 'short_answer' && q.shortAnswerKey) {
    const norm = (v: string) => v.trim().replace(/\s+/g, '').replace(/,/g, '.').toLowerCase();
    const ok = typeof answer === 'string' && norm(answer) !== '' && norm(answer) === norm(q.shortAnswerKey);
    return { isFullyCorrect: ok, scoreRatio: ok ? 1 : 0 };
  }

  return { isFullyCorrect: false, scoreRatio: 0 };
}

/**
 * Kiểm tra liệu bộ câu hỏi bài giảng có bị ẩn đáp án chuẩn (trường hợp Guest) hay không.
 */
export function hasGradableAnswerKey(q: Pick<Question, 'type' | 'correctOptionIndex' | 'shortAnswerKey' | 'propositions'>): boolean {
  if (q.type === 'choice') {
    return typeof q.correctOptionIndex === 'number';
  }
  if (q.type === 'short_answer') {
    return typeof q.shortAnswerKey === 'string' && q.shortAnswerKey.trim() !== '';
  }
  if (q.type === 'true_false') {
    return Array.isArray(q.propositions) && q.propositions.some(p => typeof p.isCorrect === 'boolean');
  }
  return false;
}

/**
 * Chuẩn hóa payload ngữ cảnh phản hồi học liệu gửi về `POST /api/feedback`
 * khớp tuyệt đối với deep-link `focusQuestionId` / `openLessonId` của `qtnd`.
 */
export function resolveFeedbackPayload(
  selectedType: FeedbackType,
  context?: FeedbackContext | null
): {
  type: FeedbackType;
  relatedId?: string;
  questionId?: string;
  lessonId?: string;
  examId?: string;
} {
  const questionId = context?.questionId?.trim() || undefined;
  const lessonId = context?.lessonId?.trim() || undefined;
  const examId = context?.examId?.trim() || undefined;
  const relatedId = questionId || lessonId || examId;
  const effectiveType: FeedbackType =
    selectedType !== 'general'
      ? selectedType
      : questionId || examId
      ? 'question_error'
      : lessonId
      ? 'lesson_error'
      : 'general';

  return {
    type: effectiveType,
    relatedId,
    questionId,
    lessonId,
    examId,
  };
}

export const GAMIFICATION_SCOPED_KEYS = {
  gameStats: 'game_stats',
  gameQuests: 'game_quests',
  planetStages: 'planet_stages',
  celestialPass: 'celestial_pass',
} as const;

export function getGamificationStorageKey(
  userId: string,
  slice: keyof typeof GAMIFICATION_SCOPED_KEYS
): string {
  const cleanUid = (userId || 'guest').trim() || 'guest';
  return getUserScopedKey(cleanUid, GAMIFICATION_SCOPED_KEYS[slice]);
}
