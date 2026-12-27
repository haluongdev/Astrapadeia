/**
 * lessonCmsApi — Frontend service strictly matching the G2 CMS & Asset Backend API Contract.
 *
 * Endpoints verified against `backend/routes/api.php`, `CmsAssetApiController.php`,
 * `CmsApiController.php`, `AssetRepository.php`, and `AssetUpload.php`.
 */
import { API_BASE_URL, ApiError, request } from './http/apiClient';

export type AssetType = 'document' | 'image' | 'video';
export type AssetRole = AssetType | 'cover' | 'attachment';
export type AssetStatus = 'active' | 'archived';
export type StorageDisk = 'cms_private' | 'r2' | 's3';
export type LessonStatus = 'draft' | 'in_review' | 'scheduled' | 'published' | 'archived';
export type LessonAccessTier = 'public' | 'free' | 'vip';

export const CMS_ACCEPTED_EXTENSIONS = [
  'pdf',
  'txt',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'mp4',
  'webm',
] as const;

export const CMS_ACCEPT_ATTR = CMS_ACCEPTED_EXTENSIONS.map((ext) => `.${ext}`).join(',');

/** Mirrors `AssetUpload::MAX_SIZES_BYTES` on the backend. */
export const CMS_MAX_FILE_SIZES_BYTES: Record<AssetType, number> = {
  image: 10 * 1024 * 1024,
  document: 30 * 1024 * 1024,
  video: 200 * 1024 * 1024,
};

/** Default Vercel serverless request body threshold (~4.5 MB safety margin). */
export const CMS_VERCEL_DIRECT_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;

export interface CmsAsset {
  id: string;
  ten_tai_nguyen: string;
  mo_ta: string | null;
  loai_tai_nguyen: AssetType;
  nguon_tai_nguyen: 'upload' | 'youtube';
  dinh_dang: string;
  mime_type?: string | null;
  dung_luong?: number | string | null;
  video_id?: string | null;
  storage_disk?: StorageDisk;
  checksum_sha256?: string | null;
  trang_thai?: AssetStatus;
  media_version?: string | null;
  ten_file_goc?: string | null;
  url_nguon?: string | null;
  nguoi_tai_len?: string | null;
  uploader_name?: string | null;
  created_at?: string;
  updated_at?: string;
  lesson_count?: number | string;
  topic_count?: number | string;
  question_count?: number | string;
  key_point_count?: number | string;
  og_image_count?: number | string;
  vai_tro?: AssetRole;
  thu_tu?: number;
  ghi_chu?: string | null;
}

export interface CmsLesson {
  id: string;
  version?: number;
  title: string;
  content: string;
  subjectId: string;
  chapterId: string;
  topic?: string;
  description?: string | null;
  durationMinutes: number | null;
  displayOrder: number;
  status: LessonStatus;
  accessTier: LessonAccessTier;
  scheduledPublishAt?: string | null;
  slug?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  ogImage?: string | null;
  createdAt?: string;
  createdBy?: string;
  updatedBy?: string;
  updatedByName?: string | null;
}

export interface CmsLessonRow {
  id: string;
  payload: CmsLesson;
  updated_at: string;
}

export interface CmsCatalog {
  subjects: Array<{ ma_mon: string; ten_mon: string }>;
  topics: Array<{
    ma_chu_de: string;
    ma_mon: string;
    ten_chu_de: string;
    trang_thai: string;
    khoi_lop: number | null;
  }>;
  lessons: Array<{
    ma_bai_giang: string;
    ma_chu_de: string;
    tieu_de: string;
    trang_thai: string;
  }>;
  uploaders: Array<{
    id: string;
    full_name: string;
  }>;
}

export interface AssetListQuery {
  search?: string;
  type?: AssetType | '';
  format?: string;
  status?: AssetStatus | 'all' | '';
  uploader?: string;
  from?: string;
  to?: string;
  lesson?: string;
  topic?: string;
  subject?: string;
  page?: number;
}

export interface LessonListQuery {
  search?: string;
  subjectId?: string;
  topicId?: string;
  status?: LessonStatus | '';
  page?: number;
}

export interface PresignedUploadPrepared {
  loai_tai_nguyen: AssetType;
  nguon_tai_nguyen: 'upload';
  ten_file_goc: string;
  ten_file_luu_tru: string;
  duong_dan: string;
  dinh_dang: string;
  mime_type: string;
  dung_luong: number;
  storage_disk: StorageDisk;
  upload: {
    disk: StorageDisk;
    key: string;
    method: 'PUT';
    url: string;
    headers: Record<string, string | string[]>;
    expires_at: string;
    max_size: number;
  };
}

const base = '/api/cms';
const assetPath = (id: string) => `${base}/assets/${encodeURIComponent(id)}`;
const lessonPath = (id: string) => `${base}/lessons/${encodeURIComponent(id)}`;
const linksPath = (scope: 'lessons' | 'topics', id: string) =>
  `${base}/${scope}/${encodeURIComponent(id)}/assets`;

function toLinkItems(rows: CmsAsset[]) {
  return rows.map((a) => ({
    id: a.id,
    vai_tro: (a.vai_tro ?? a.loai_tai_nguyen) as AssetRole,
    ghi_chu: a.ghi_chu ?? null,
  }));
}

function cleanQuery<T extends object>(query: T): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, val] of Object.entries(query as Record<string, unknown>)) {
    if (val !== undefined && val !== null && val !== '') {
      out[key] = typeof val === 'number' ? val : String(val);
    }
  }
  return out;
}

function fileFormData(file: File): FormData {
  const form = new FormData();
  form.set('file', file);
  return form;
}

/** Classifies a filename extension to match backend `AssetUpload::typeForExtension`. */
export function inferAssetTypeFromFilename(filename: string): AssetType | null {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (!ext || !(CMS_ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)) return null;
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return 'image';
  if (['mp4', 'webm'].includes(ext)) return 'video';
  return 'document';
}

/** Client-side pre-flight check aligned with backend `AssetUpload::MAX_SIZES_BYTES` & `MIMES`. */
export function validateCmsUploadFile(file: File): { ok: true; assetType: AssetType } | { ok: false; message: string } {
  if (!file || file.size <= 0) {
    return { ok: false, message: 'Vui lòng chọn tệp hợp lệ (không rỗng).' };
  }
  const assetType = inferAssetTypeFromFilename(file.name);
  if (!assetType) {
    return {
      ok: false,
      message: `Định dạng tệp không được hỗ trợ. Chấp nhận: ${CMS_ACCEPTED_EXTENSIONS.join(', ')}.`,
    };
  }
  const maxBytes = CMS_MAX_FILE_SIZES_BYTES[assetType];
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      message: `Tệp vượt giới hạn dung lượng cho phép (${maxMb} MB đối với loại ${assetType}).`,
    };
  }
  return { ok: true, assetType };
}

/**
 * Builds the canonical backend file endpoint URL (never constructs raw storage paths).
 * - Admin preview/download: `/api/cms/assets/{id}/file`
 * - Student lesson access: `/api/lessons/{lessonId}/assets/{id}/file`
 */
export function assetUrl(
  id: string,
  lessonId?: string,
  download = false,
  version?: string | null,
): string {
  const path = lessonId
    ? `/api/lessons/${encodeURIComponent(lessonId)}/assets/${encodeURIComponent(id)}/file`
    : `${assetPath(id)}/file`;
  const url = new URL(path, API_BASE_URL);
  if (download) url.searchParams.set('download', '1');
  if (version) url.searchParams.set('v', version);
  return url.toString();
}

export function formatFileSize(bytes?: number | string | null): string {
  const num = Number(bytes ?? 0);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / 1048576).toFixed(2)} MB`;
}

export const lessonCms = {
  catalog: () => request<CmsCatalog>(`${base}/lesson-catalog`),

  lessons: (query: LessonListQuery = {}, options?: { signal?: AbortSignal }) =>
    request<{ items: CmsLessonRow[]; hasMore: boolean }>(`${base}/lessons`, {
      query: cleanQuery(query),
      signal: options?.signal,
    }),

  lesson: (id: string) => request<{ item: CmsLessonRow }>(lessonPath(id)),

  save: (doc: CmsLesson, assets: CmsAsset[]) =>
    request<{ ok: boolean }>(lessonPath(doc.id), {
      method: 'PUT',
      body: {
        ...doc,
        expectedVersion: doc.version ?? 0,
        assetLinks: toLinkItems(assets),
      },
    }),

  list: (query: AssetListQuery = {}, options?: { signal?: AbortSignal }) =>
    request<{ items: CmsAsset[]; hasMore: boolean }>(`${base}/assets`, {
      query: cleanQuery(query),
      signal: options?.signal,
    }),

  detail: (id: string) => request<{ asset: CmsAsset }>(assetPath(id)),

  upload: (
    title: string,
    description: string,
    file: File,
    options?: { storageCategory?: 'lesson'; signal?: AbortSignal },
  ) => {
    const body = fileFormData(file);
    body.set('source', 'upload');
    body.set('ten_tai_nguyen', title);
    body.set('mo_ta', description);
    if (options?.storageCategory) {
      body.set('storage_category', options.storageCategory);
    }
    return request<{ asset: CmsAsset }>(`${base}/assets`, {
      method: 'POST',
      body,
      signal: options?.signal,
    });
  },

  presignUpload: (payload: {
    filename: string;
    mime_type: string;
    size_bytes: number;
    storage_category?: 'lesson';
  }) =>
    request<PresignedUploadPrepared>(`${base}/assets/presign-upload`, {
      method: 'POST',
      body: payload,
    }),

  uploadToPresignedUrl: async (
    prepared: PresignedUploadPrepared,
    file: File,
    signal?: AbortSignal,
  ): Promise<void> => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(prepared.upload.headers || {})) {
      headers[k] = Array.isArray(v) ? v.join(', ') : String(v);
    }
    if (!headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = prepared.mime_type || file.type || 'application/octet-stream';
    }
    const response = await fetch(prepared.upload.url, {
      method: prepared.upload.method || 'PUT',
      headers,
      body: file,
      signal,
    });
    if (!response.ok) {
      throw new ApiError(
        `Không thể tải tệp trực tiếp lên kho lưu trữ (${prepared.storage_disk}): HTTP ${response.status}`,
        response.status >= 500 ? 503 : response.status,
        'PRESIGNED_PUT_FAILED',
      );
    }
  },

  completePresignedUpload: (payload: {
    ten_tai_nguyen: string;
    mo_ta: string;
    object_key: string;
    original_filename: string;
    storage_disk?: StorageDisk;
  }) =>
    request<{ asset: CmsAsset }>(`${base}/assets/complete-upload`, {
      method: 'POST',
      body: payload,
    }),

  /**
   * Smart upload orchestrator:
   * - Uses direct multipart upload by default.
   * - If `preferPresigned` is true (e.g. cloud R2/S3 large file) or multipart returns HTTP 413 (`UPLOAD_TOO_LARGE`),
   *   executes the 3-step presigned direct upload workflow (presign -> PUT object -> complete).
   */
  uploadSmart: async (
    title: string,
    description: string,
    file: File,
    options?: {
      storageCategory?: 'lesson';
      preferPresigned?: boolean;
      onStage?: (stage: 'uploading' | 'presigning' | 'transferring' | 'completing') => void;
      signal?: AbortSignal;
    },
  ): Promise<{ asset: CmsAsset; mode: 'multipart' | 'presigned' }> => {
    const runPresigned = async (): Promise<{ asset: CmsAsset; mode: 'presigned' }> => {
      options?.onStage?.('presigning');
      const prepared = await lessonCms.presignUpload({
        filename: file.name,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
        ...(options?.storageCategory ? { storage_category: options.storageCategory } : {}),
      });
      options?.onStage?.('transferring');
      await lessonCms.uploadToPresignedUrl(prepared, file, options?.signal);
      options?.onStage?.('completing');
      const { asset } = await lessonCms.completePresignedUpload({
        ten_tai_nguyen: title,
        mo_ta: description,
        object_key: prepared.duong_dan,
        original_filename: file.name,
        storage_disk: prepared.storage_disk,
      });
      return { asset, mode: 'presigned' };
    };

    if (options?.preferPresigned) {
      return runPresigned();
    }

    options?.onStage?.('uploading');
    try {
      const { asset } = await lessonCms.upload(title, description, file, options);
      return { asset, mode: 'multipart' };
    } catch (err) {
      if (err instanceof ApiError && err.status === 413) {
        return runPresigned();
      }
      throw err;
    }
  },

  youtube: (title: string, description: string, url: string) =>
    request<{ asset: CmsAsset }>(`${base}/assets`, {
      method: 'POST',
      body: {
        source: 'youtube',
        ten_tai_nguyen: title,
        mo_ta: description,
        url,
      },
    }),

  update: (id: string, title: string, description: string, status?: AssetStatus) =>
    request<{ asset: CmsAsset }>(assetPath(id), {
      method: 'PATCH',
      body: {
        ten_tai_nguyen: title,
        mo_ta: description,
        ...(status ? { trang_thai: status } : {}),
      },
    }),

  archive: (asset: Pick<CmsAsset, 'id' | 'ten_tai_nguyen' | 'mo_ta'>) =>
    lessonCms.update(asset.id, asset.ten_tai_nguyen, asset.mo_ta ?? '', 'archived'),

  restore: (asset: Pick<CmsAsset, 'id' | 'ten_tai_nguyen' | 'mo_ta'>) =>
    lessonCms.update(asset.id, asset.ten_tai_nguyen, asset.mo_ta ?? '', 'active'),

  replace: (id: string, file: File) =>
    request<{ asset: CmsAsset }>(`${assetPath(id)}/file`, {
      method: 'POST',
      body: fileFormData(file),
    }),

  remove: (id: string) => request<{ ok: boolean }>(assetPath(id), { method: 'DELETE' }),

  links: (scope: 'lessons' | 'topics', id: string) =>
    request<{ items: CmsAsset[] }>(linksPath(scope, id)),

  saveLinks: (
    scope: 'lessons' | 'topics',
    id: string,
    rows: CmsAsset[],
    expectedVersion?: number,
  ) =>
    request<{ items: CmsAsset[] }>(linksPath(scope, id), {
      method: 'PUT',
      body: {
        items: toLinkItems(rows),
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      },
    }),
};

export const lessonCmsApi = lessonCms;
