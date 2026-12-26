import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { formatApiError, resolveApiUrl } from '../../services/http/apiClient';
import { formatFileSize, lessonCms, type CmsAsset } from '../../services/lessonCmsApi';
import { qtndApi } from '../../services/qtndApi';
import {
  CMS_IMAGE_MEDIA_PREFIX,
  QUESTION_IMAGE_ACCEPT_ATTR,
  validateQuestionImageFile,
} from '../../utils/questionMedia';

interface CmsMediaPickerModalProps {
  open: boolean;
  title?: string;
  selectedUrl?: string;
  onClose: () => void;
  onSelect: (selection: {
    url: string;
    assetId: string;
    title: string;
    sourceName: string;
  }) => void;
}

export const CmsMediaPickerModal: React.FC<CmsMediaPickerModalProps> = ({
  open,
  title = 'Chọn ảnh từ Kho Media CMS',
  selectedUrl = '',
  onClose,
  onSelect,
}) => {
  const [items, setItems] = useState<CmsAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    lessonCms
      .list({
        type: 'image',
        status: 'active',
        search: search.trim() || undefined,
        page,
      })
      .then((res) => {
        if (!active) return;
        setItems(Array.isArray(res.items) ? res.items : []);
        setHasMore(Boolean(res.hasMore));
      })
      .catch((err) => {
        if (active) {
          setError(formatApiError(err, 'Không tải được thư viện ảnh CMS.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, search, page, reloadTick]);

  if (!open) return null;

  const handleUploadNew = async (file: File) => {
    const check = validateQuestionImageFile(file);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    setUploading(true);
    setError('');
    try {
      const uploaded = await qtndApi.uploadQuestionImage(file);
      const assetId = uploaded.assetId || uploaded.url.replace(CMS_IMAGE_MEDIA_PREFIX, '');
      setReloadTick((v) => v + 1);
      onSelect({
        url: uploaded.url,
        assetId,
        title: file.name,
        sourceName: 'Kho Media CMS',
      });
      onClose();
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải ảnh mới lên Kho Media CMS.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0d1428] border border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white">{title}</h3>
              <p className="text-xs text-slate-400">
                Chọn lại ảnh đã tải trong Kho Media thống nhất (`cms_assets`) hoặc tải tệp mới (PNG, JPG, WEBP, GIF ≤ 5MB).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white border border-slate-700 cursor-pointer"
            aria-label="Đóng trình chọn ảnh"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center gap-2.5 bg-[#0b1120]">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm ảnh theo tên tài nguyên..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <input
            ref={fileRef}
            type="file"
            accept={QUESTION_IMAGE_ACCEPT_ATTR}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleUploadNew(f);
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{uploading ? 'Đang tải lên...' : 'Tải ảnh mới vào Kho Media'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => setReloadTick((v) => v + 1)}
            className="px-3 py-2 rounded-lg border border-slate-700 bg-[#111827] text-xs font-semibold text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>

        {error && (
          <div className="mx-5 mt-3 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <span>Đang tải thư viện ảnh...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Chưa có ảnh phù hợp trong Kho Media CMS. Hãy bấm <strong>Tải ảnh mới vào Kho Media</strong>.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {items.map((asset) => {
                const mediaPath = `${CMS_IMAGE_MEDIA_PREFIX}${asset.id}`;
                const previewSrc = resolveApiUrl(mediaPath);
                const isSelected = selectedUrl.trim() === mediaPath;
                const totalRefs =
                  Number(asset.lesson_count ?? 0) +
                  Number(asset.topic_count ?? 0) +
                  Number((asset as CmsAsset & { question_count?: number }).question_count ?? 0) +
                  Number((asset as CmsAsset & { key_point_count?: number }).key_point_count ?? 0);

                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      onSelect({
                        url: mediaPath,
                        assetId: asset.id,
                        title: asset.ten_tai_nguyen,
                        sourceName: 'Kho Media CMS',
                      });
                      onClose();
                    }}
                    className={`group text-left rounded-xl border p-2.5 transition flex flex-col gap-2 cursor-pointer ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-500/10 ring-1 ring-emerald-400'
                        : 'border-slate-800 bg-[#0b1120] hover:border-emerald-500/60'
                    }`}
                  >
                    <div className="relative h-28 w-full rounded-lg bg-slate-950 overflow-hidden flex items-center justify-center border border-slate-800">
                      <img
                        src={previewSrc}
                        alt={asset.ten_tai_nguyen}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain"
                      />
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Đang chọn
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-white truncate" title={asset.ten_tai_nguyen}>
                        {asset.ten_tai_nguyen}
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center justify-between gap-1">
                        <span>{formatFileSize(asset.dung_luong)}</span>
                        <span>{totalRefs} liên kết</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 bg-[#0b1120] flex items-center justify-between text-xs text-slate-400">
          <span>Trang {page}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-700 disabled:opacity-40 cursor-pointer text-slate-200"
            >
              Trang trước
            </button>
            <button
              type="button"
              disabled={!hasMore || loading}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-700 disabled:opacity-40 cursor-pointer text-slate-200"
            >
              Trang sau
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
