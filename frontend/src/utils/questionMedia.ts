import { resolveApiUrl } from '../services/http/apiClient';

export const QUESTION_IMAGE_MEDIA_PREFIX = '/api/media/questions/';
export const CMS_IMAGE_MEDIA_PREFIX = '/api/media/cms-images/';
export const QUESTION_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const QUESTION_IMAGE_ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;
export const QUESTION_IMAGE_ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif'] as const;
export const QUESTION_IMAGE_ACCEPT_ATTR = QUESTION_IMAGE_ALLOWED_MIME_TYPES.join(',');

const INTERNAL_QUESTION_IMAGE_REGEX =
  /^\/api\/media\/questions\/[A-Za-z0-9_-]{1,128}\.(?:jpg|jpeg|png|webp|gif)$/i;
const INTERNAL_CMS_IMAGE_REGEX =
  /^\/api\/media\/cms-images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// eslint-disable-next-line no-control-regex
const CONTROL_OR_SPACE_REGEX = /[\x00-\x1F\x7F\s]/;

export function isInternalCmsImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) return false;
  return INTERNAL_CMS_IMAGE_REGEX.test(trimmed);
}

export function isInternalQuestionImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) return false;
  return INTERNAL_QUESTION_IMAGE_REGEX.test(trimmed) || INTERNAL_CMS_IMAGE_REGEX.test(trimmed);
}

/**
 * Validates a question or key-point `imageUrl`:
 * - Accepts unified CMS asset image paths (`/api/media/cms-images/{uuid}`)
 * - Accepts legacy uploaded paths (`/api/media/questions/{safeFilename}`)
 * - Keeps backward compatibility with legacy `https://...` URLs
 * - Rejects `javascript:`, `data:`, `file:`, `http:`, `..` path traversal, and invalid syntax
 */
export function isValidQuestionImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (CONTROL_OR_SPACE_REGEX.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.includes('\\')) return false;

  if (trimmed.startsWith(CMS_IMAGE_MEDIA_PREFIX)) {
    return isInternalCmsImageUrl(trimmed);
  }

  if (trimmed.startsWith(QUESTION_IMAGE_MEDIA_PREFIX)) {
    return INTERNAL_QUESTION_IMAGE_REGEX.test(trimmed);
  }

  if (!/^https:\/\/.+/i.test(trimmed)) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && !parsed.pathname.includes('..');
  } catch {
    return false;
  }
}

/**
 * Returns the browser-loadable URL for a valid question image (`resolveApiUrl` for internal paths,
 * passthrough for legacy HTTPS URLs), or `null` when empty/invalid.
 */
export function resolveQuestionImageUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || !isValidQuestionImageUrl(trimmed)) return null;
  return resolveApiUrl(trimmed);
}

export interface QuestionImageFileLike {
  name: string;
  type: string;
  size: number;
}

/** Client-side pre-flight validation before uploading a question illustration image. */
export function validateQuestionImageFile(
  file: QuestionImageFileLike | null | undefined,
): { ok: true } | { ok: false; message: string } {
  if (!file || file.size <= 0) {
    return { ok: false, message: 'Vui lòng chọn tệp ảnh hợp lệ (không rỗng).' };
  }

  const mime = (file.type || '').trim().toLowerCase();
  const hasDot = file.name.includes('.');
  const ext = hasDot ? (file.name.split('.').pop()?.trim().toLowerCase() ?? '') : '';

  if (ext === 'svg' || mime === 'image/svg+xml') {
    return {
      ok: false,
      message: 'Định dạng SVG không được hỗ trợ vì lý do bảo mật. Vui lòng chọn ảnh PNG, JPG, WEBP hoặc GIF.',
    };
  }

  const allowedMimeSet = new Set<string>(QUESTION_IMAGE_ALLOWED_MIME_TYPES);
  const allowedExtSet = new Set<string>(QUESTION_IMAGE_ALLOWED_EXTENSIONS);

  if (ext && !allowedExtSet.has(ext)) {
    return {
      ok: false,
      message: 'Định dạng ảnh không hợp lệ. Chỉ hỗ trợ tệp PNG, JPG, WEBP hoặc GIF.',
    };
  }

  if (mime && !allowedMimeSet.has(mime)) {
    return {
      ok: false,
      message: 'Định dạng ảnh không hợp lệ. Chỉ hỗ trợ tệp PNG, JPG, WEBP hoặc GIF.',
    };
  }

  if (!ext && !mime) {
    return {
      ok: false,
      message: 'Không xác định được định dạng ảnh. Vui lòng chọn tệp PNG, JPG, WEBP hoặc GIF.',
    };
  }

  if (file.size > QUESTION_IMAGE_MAX_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      message: `Ảnh có dung lượng ${sizeMb}MB, vượt quá giới hạn tối đa 5MB. Vui lòng chọn ảnh nhẹ hơn.`,
    };
  }

  return { ok: true };
}
