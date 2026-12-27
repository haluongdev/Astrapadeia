import type { MistakeItem, ScreenId } from '../types';

export interface AuthRedirectTarget {
  screenId: ScreenId;
  params?: Record<string, any>;
  openVipAfterLogin?: boolean;
}

const NON_REDIRECTABLE_SCREENS: ReadonlySet<ScreenId> = new Set<ScreenId>([
  'auth-login',
  'auth-register',
  'auth-otp',
  'auth-forgot',
]);

/**
 * Chuẩn hóa đích điều hướng sau đăng nhập / kích hoạt OTP:
 * Chặn vòng lặp quay lại các màn `auth-*`, giữ nguyên màn hình và `params` học sinh đang xem.
 */
export function sanitizeAuthRedirectTarget(
  target: AuthRedirectTarget | null | undefined
): AuthRedirectTarget | null {
  if (!target || !target.screenId) return null;
  if (NON_REDIRECTABLE_SCREENS.has(target.screenId)) {
    return null;
  }
  return {
    screenId: target.screenId,
    params: target.params ? { ...target.params } : undefined,
    openVipAfterLogin: Boolean(target.openVipAfterLogin),
  };
}

/**
 * Chuẩn hóa mã màn hình từ thông báo (`thong_bao.lien_ket` hoặc thông báo mặc định),
 * sửa triệt để link hỏng `"progress"` -> `"review-progress"`.
 */
export function normalizeNotificationScreenId(raw?: string | null): ScreenId {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return 'home';
  if (cleaned === 'progress' || cleaned === 'study-progress' || cleaned === 'analytics') {
    return 'review-progress';
  }
  return cleaned as ScreenId;
}

export type MistakeSrsStatus = 'urgent' | 'consolidating' | 'mastered';

export function classifyMistakeSrsStatus(
  item: Pick<MistakeItem, 'resolved' | 'streakCount' | 'srsStatus'>
): MistakeSrsStatus {
  if (item.srsStatus === 'urgent' || item.srsStatus === 'consolidating' || item.srsStatus === 'mastered') {
    return item.srsStatus;
  }
  const streak = typeof item.streakCount === 'number' ? item.streakCount : (item.resolved ? 2 : 0);
  if (item.resolved || streak >= 2) return 'mastered';
  if (streak >= 1) return 'consolidating';
  return 'urgent';
}

export function sortMistakesBySrsPriority<
  T extends Pick<MistakeItem, 'resolved' | 'streakCount' | 'srsStatus' | 'isDue' | 'failedCount'>
>(items: readonly T[]): T[] {
  const rank = (item: T): number => {
    const st = classifyMistakeSrsStatus(item);
    if (st === 'urgent') return 0;
    if (st === 'consolidating') return item.isDue ? 1 : 2;
    return 3;
  };
  return [...items].sort((a, b) => {
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return (b.failedCount ?? 0) - (a.failedCount ?? 0);
  });
}

export function formatNextReviewLabel(iso?: string | null, isDue?: boolean): string {
  if (isDue) return 'Đến hạn ôn ngay';
  if (!iso) return 'Ôn lại sau 24 giờ';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Đang củng cố';
  const diffMs = ts - Date.now();
  if (diffMs <= 0) return 'Đến hạn ôn ngay';
  const hours = Math.ceil(diffMs / 3600000);
  if (hours <= 24) return `Ôn lại sau ~${hours} giờ`;
  const days = Math.ceil(hours / 24);
  return `Ôn lại sau ${days} ngày`;
}

export type SocraticHintLevel = 1 | 2 | 3;

export interface SocraticHintStep {
  level: SocraticHintLevel;
  shortLabel: string;
  badge: string;
  description: string;
  buildPrompt: (questionContent: string, topic?: string) => string;
}

export const SOCRATIC_HINT_LADDER: readonly SocraticHintStep[] = [
  {
    level: 1,
    shortLabel: 'Nhắc công thức & định lý',
    badge: 'Bước 1/3 · Nền tảng',
    description: 'Chỉ nhắc định lý, công thức SGK liên quan (không lộ đáp án)',
    buildPrompt: (content, topic) =>
      `[Gợi ý Bước 1 — Nhắc công thức] Hãy nhắc giúp mình các công thức, định lý hoặc dấu hiệu nhận biết SGK liên quan đến câu hỏi${topic ? ` (${topic})` : ''} sau mà KHÔNG tiết lộ đáp án:\n"${content}"`,
  },
  {
    level: 2,
    shortLabel: 'Gợi ý bước giải đầu tiên',
    badge: 'Bước 2/3 · Định hướng',
    description: 'Phân tích dữ kiện và bước biến đổi đầu để bạn tự giải tiếp',
    buildPrompt: (content, topic) =>
      `[Gợi ý Bước 2 — Bước giải đầu tiên] Hãy gợi ý cách phân tích dữ kiện và bước biến đổi đầu tiên cho câu hỏi${topic ? ` (${topic})` : ''} sau để mình tự tính tiếp (chưa cần kết quả cuối):\n"${content}"`,
  },
  {
    level: 3,
    shortLabel: 'Giải thích lỗi sai chi tiết',
    badge: 'Bước 3/3 · Lời giải đầy đủ',
    description: 'Phân tích lỗi sai thường gặp, giải từng bước và mẹo tránh bẫy',
    buildPrompt: (content, topic) =>
      `[Gợi ý Bước 3 — Giải thích chi tiết] Hãy phân tích các lỗi sai hay gặp và trình bày lời giải từng bước hoàn chỉnh bằng LaTeX cho câu hỏi${topic ? ` (${topic})` : ''} sau:\n"${content}"`,
  },
];
