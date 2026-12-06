export type LessonAccessTier = 'public' | 'free' | 'vip';

export function normalizeVietnameseSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function matchesVietnameseSearch(title: string, content: string, keyword: string): boolean {
  const needle = normalizeVietnameseSearch(keyword.trim());
  if (!needle) return true;
  return normalizeVietnameseSearch(`${title} ${content}`).includes(needle);
}

export function canAccessLesson(
  tier: LessonAccessTier,
  role: 'guest' | 'student',
  vipTier: 'free' | 'vip'
): boolean {
  if (tier === 'public') return true;
  if (role === 'guest') return false;
  if (tier === 'free') return true;
  return vipTier === 'vip';
}
