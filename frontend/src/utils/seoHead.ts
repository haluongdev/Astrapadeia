/**
 * Cập nhật `document.title` và các thẻ `<meta name="description">`, `<meta property="og:*">`
 * khi Học sinh mở bài giảng hoặc đề thi có cấu hình SEO từ CMS (`qtnd`), tự khôi phục khi rời màn hình.
 */
export interface SeoHeadInput {
  title?: string | null;
  description?: string | null;
  ogImage?: string | null;
}

const DEFAULT_TITLE = 'Astrapeidia — Nền tảng Ôn thi THPT Quốc gia Thông minh';

function upsertMetaTag(attr: 'name' | 'property', key: string, value: string): () => void {
  if (typeof document === 'undefined') return () => {};
  const selector = `meta[${attr}="${key}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (existing) {
    const prev = existing.getAttribute('content') ?? '';
    existing.setAttribute('content', value);
    return () => {
      existing.setAttribute('content', prev);
    };
  }
  const el = document.createElement('meta');
  el.setAttribute(attr, key);
  el.setAttribute('content', value);
  document.head.appendChild(el);
  return () => {
    el.remove();
  };
}

export function applySeoHeadMetadata(input: SeoHeadInput): () => void {
  if (typeof document === 'undefined') return () => {};

  const prevTitle = document.title || DEFAULT_TITLE;
  const cleanTitle = (input.title || '').trim();
  const cleanDesc = (input.description || '').trim();
  const cleanOgImage = (input.ogImage || '').trim();

  const cleanups: Array<() => void> = [];

  if (cleanTitle) {
    document.title = `${cleanTitle} | Astrapeidia`;
    cleanups.push(upsertMetaTag('property', 'og:title', cleanTitle));
  }
  if (cleanDesc) {
    cleanups.push(upsertMetaTag('name', 'description', cleanDesc));
    cleanups.push(upsertMetaTag('property', 'og:description', cleanDesc));
  }
  if (cleanOgImage) {
    cleanups.push(upsertMetaTag('property', 'og:image', cleanOgImage));
  }

  return () => {
    document.title = prevTitle;
    for (const fn of cleanups) {
      fn();
    }
  };
}
