import type { Lesson, UserProfile } from '../types';

export const DEFAULT_SYSTEM_LIMITS = {
  maxFreePracticeDaily: 30,
  maxFreeAIQueriesDaily: 10,
  maxVIPAIQueriesDaily: 50,
} as const;

export interface ApiPrePlanRow {
  id: string;
  code?: string;
  name: string;
  duration_days: number;
  price_vnd: number;
  description?: string;
  benefits?: unknown;
}

export interface VipPlanCard {
  id: string;
  code: string;
  name: string;
  tagline: string;
  durationDays: number;
  priceVND: number;
  originalPriceVND: number | null;
  isPopular: boolean;
  features: string[];
}

export function mapApiPlanToVipCard(row: ApiPrePlanRow): VipPlanCard {
  const durationDays = Math.max(1, Number(row.duration_days ?? 30));
  const priceVND = Math.max(0, Number(row.price_vnd ?? 0));
  const code = String(row.code || row.id);

  const features: string[] = [];
  if (Array.isArray(row.benefits)) {
    for (const item of row.benefits) {
      if (typeof item === 'string' && item.trim() !== '') {
        features.push(item.trim());
      }
    }
  } else if (row.benefits && typeof row.benefits === 'object') {
    const obj = row.benefits as {
      features?: Record<string, boolean>;
      limits?: Record<string, number>;
    };
    const f = obj.features ?? {};
    const lim = obj.limits ?? {};
    if (f.unlimitedPractice !== false) {
      features.push('Luyện tập ngân hàng câu hỏi & Sổ câu sai không giới hạn');
    }
    if (f.fullMockExams !== false) {
      features.push('Mở khóa toàn bộ đề thi thử chuẩn QĐ 764 (cả đề VIP)');
    }
    const aiDaily = typeof lim.aiQuestionsPerDay === 'number' && lim.aiQuestionsPerDay > 0
      ? lim.aiQuestionsPerDay
      : DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily;
    features.push(`Trợ lý AI Cosmos chuyên sâu (${aiDaily} lượt/ngày + RAG VIP)`);
    if (f.personalizedRoadmap !== false) {
      features.push('Lộ trình ôn thi cá nhân hóa AI theo năng lực');
    }
    if (f.scoreDistribution !== false) {
      features.push('Xem phổ điểm thống kê & phân tích chủ đề chuyên sâu');
    }
  }

  if (features.length === 0) {
    features.push(
      'Luyện tập ngân hàng câu hỏi & Sổ câu sai không giới hạn',
      'Mở khóa toàn bộ bài giảng và đề thi VIP chuẩn QĐ 764',
      `Trợ lý AI Cosmos chuyên sâu (${DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily} lượt/ngày + RAG VIP)`,
      'Lộ trình ôn thi cá nhân hóa AI theo năng lực'
    );
  }

  const isPopular = durationDays === 90 || code === 'PRE_90' || code === 'plan-galaxy';
  const tagline =
    row.description && row.description.trim() !== ''
      ? row.description.trim()
      : `Thời hạn sử dụng ${durationDays} ngày`;

  return {
    id: String(row.id),
    code,
    name: String(row.name || `Gói PRE ${durationDays} ngày`),
    tagline,
    durationDays,
    priceVND,
    originalPriceVND: null,
    isPopular,
    features,
  };
}

/**
 * Kiểm tra quyền mở màn chi tiết bài giảng (`lesson-detail`):
 * - `Guest`: CHỈ được học bài `public`; bài `free`/`vip` trả `not_logged_in`.
 * - `Student Free`: học `public` & `free`; bài `vip` trả `vip_required`.
 * - `Student VIP` / `QTND` / `QTV`: mở toàn bộ bài giảng đã xuất bản.
 */
export function evaluateLessonDetailAccess(
  user: Pick<UserProfile, 'id' | 'role' | 'vipTier'>,
  lesson: Pick<Lesson, 'accessTier'>
): { allowed: boolean; reason?: 'not_logged_in' | 'vip_required' } {
  const isGuest = user.id === 'guest' || user.role === 'guest';
  if (isGuest) {
    if (lesson.accessTier === 'public') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'not_logged_in' };
  }
  if (user.role === 'student' && lesson.accessTier === 'vip' && user.vipTier !== 'vip') {
    return { allowed: false, reason: 'vip_required' };
  }
  return { allowed: true };
}
