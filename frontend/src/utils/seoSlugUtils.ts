/**
 * seoSlugUtils — Chuẩn hóa URL slug thân thiện SEO cho tiếng Việt có dấu
 * và đánh giá chất lượng SEO metadata (meta_title, meta_description, slug).
 */

const VIETNAMESE_MAP: Record<string, string> = {
  à: 'a', á: 'a', ạ: 'a', ả: 'a', ã: 'a',
  â: 'a', ầ: 'a', ấ: 'a', ậ: 'a', ẩ: 'a', ẫ: 'a',
  ă: 'a', ằ: 'a', ắ: 'a', ặ: 'a', ẳ: 'a', ẵ: 'a',
  è: 'e', é: 'e', ẹ: 'e', ẻ: 'e', ẽ: 'e',
  ê: 'e', ề: 'e', ế: 'e', ệ: 'e', ể: 'e', ễ: 'e',
  ì: 'i', í: 'i', ị: 'i', ỉ: 'i', ĩ: 'i',
  ò: 'o', ó: 'o', ọ: 'o', ỏ: 'o', õ: 'o',
  ô: 'o', ồ: 'o', ố: 'o', ộ: 'o', ổ: 'o', ỗ: 'o',
  ơ: 'o', ờ: 'o', ớ: 'o', ợ: 'o', ở: 'o', ỡ: 'o',
  ù: 'u', ú: 'u', ụ: 'u', ủ: 'u', ũ: 'u',
  ư: 'u', ừ: 'u', ứ: 'u', ự: 'u', ử: 'u', ữ: 'u',
  ỳ: 'y', ý: 'y', ỵ: 'y', ỷ: 'y', ỹ: 'y',
  đ: 'd',
};

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Chuyển tiêu đề tiếng Việt có dấu thành slug ASCII chuẩn SEO (`[a-z0-9-]`, tối đa 160 ký tự). */
export function slugifyVietnamese(input: string, maxLength = 120): string {
  const lowered = input.trim().toLowerCase();
  let ascii = '';
  for (const ch of lowered) {
    ascii += VIETNAMESE_MAP[ch] ?? ch;
  }
  const normalized = ascii
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return normalized.slice(0, Math.max(1, maxLength)).replace(/-+$/g, '');
}

export function isValidSeoSlug(slug: string): boolean {
  const trimmed = slug.trim();
  if (!trimmed) return true; // nullable / optional
  return trimmed.length <= 160 && SLUG_REGEX.test(trimmed);
}

export interface SeoHealthReport {
  valid: boolean;
  warnings: string[];
  errors: string[];
  metaTitleLength: number;
  metaDescriptionLength: number;
}

export function evaluateSeoMetadata(input: {
  slug?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  fallbackTitle?: string;
}): SeoHealthReport {
  const slug = (input.slug ?? '').trim();
  const title = (input.metaTitle ?? '').trim();
  const desc = (input.metaDescription ?? '').trim();
  const errors: string[] = [];
  const warnings: string[] = [];

  if (slug && !isValidSeoSlug(slug)) {
    errors.push('Slug chỉ chấp nhận chữ thường không dấu (a-z), chữ số (0-9) và dấu gạch ngang (-).');
  }
  if (title.length > 160) {
    errors.push('Meta Title tối đa 160 ký tự.');
  } else if (title.length > 70) {
    warnings.push(`Meta Title hiện dài ${title.length} ký tự (khuyến nghị ≤ 65–70 ký tự để không bị cắt trên Google).`);
  }
  if (desc.length > 320) {
    errors.push('Meta Description tối đa 320 ký tự.');
  } else if (desc.length > 160) {
    warnings.push(`Meta Description hiện dài ${desc.length} ký tự (khuyến nghị ≤ 155–160 ký tự).`);
  } else if (desc.length > 0 && desc.length < 50) {
    warnings.push('Meta Description hơi ngắn (khuyến nghị 80–160 ký tự).');
  }

  return {
    valid: errors.length === 0,
    warnings,
    errors,
    metaTitleLength: (title || (input.fallbackTitle ?? '')).length,
    metaDescriptionLength: desc.length,
  };
}
