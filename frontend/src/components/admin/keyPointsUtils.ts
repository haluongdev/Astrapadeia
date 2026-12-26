import type { LessonKeyPoint } from "../../types";
import {
  isValidQuestionImageUrl,
  resolveQuestionImageUrl,
} from "../../utils/questionMedia";

export function isValidKeyPointImageUrl(url?: string | null): boolean {
  if (!url) return false;
  return isValidQuestionImageUrl(url);
}

export function resolveKeyPointImageUrl(url?: string | null): string | null {
  return resolveQuestionImageUrl(url);
}

/**
 * Chuẩn hóa patch ảnh minh họa của đầu mục kiến thức trọng tâm:
 * tự động trả về `undefined` khi người dùng xóa trắng URL hoặc toàn bộ trường ảnh đều rỗng,
 * tránh gửi object `{ url: "" }` gây lỗi 400 VALIDATION_ERROR khi lưu nháp revision.
 */
export function normalizeKeyPointImage(
  curr: LessonKeyPoint["image"] | undefined,
  field: "url" | "caption" | "sourceName" | "sourceUrl",
  value: string,
): LessonKeyPoint["image"] | undefined {
  const next = {
    url: curr?.url ?? "",
    caption: curr?.caption ?? "",
    sourceName: curr?.sourceName ?? "",
    sourceUrl: curr?.sourceUrl ?? "",
    [field]: value,
  };
  const hasAny =
    next.url.trim() !== "" ||
    next.caption.trim() !== "" ||
    next.sourceName.trim() !== "" ||
    next.sourceUrl.trim() !== "";
  if (!hasAny || (field === "url" && value.trim() === "")) {
    return undefined;
  }
  return {
    url: next.url,
    caption: next.caption,
    sourceName: next.sourceName,
    sourceUrl: next.sourceUrl.trim() ? next.sourceUrl : "",
  };
}
