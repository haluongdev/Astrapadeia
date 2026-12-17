import React, { useState } from 'react';
import { Download, ExternalLink, Eye, EyeOff, FileText, Film, Image as ImageIcon } from 'lucide-react';
import { assetUrl, formatFileSize, type CmsAsset } from '../../services/lessonCmsApi';

interface LessonAssetMediaProps {
  asset: CmsAsset;
  lessonId?: string;
  compact?: boolean;
}

/**
 * LessonAssetMedia — Displays CMS assets (YouTube, uploaded video, image, PDF, Office documents)
 * using the canonical Backend G2 file endpoints (`/api/cms/assets/{id}/file` or
 * `/api/lessons/{lessonId}/assets/{id}/file`). Never constructs raw storage paths.
 */
export const LessonAssetMedia: React.FC<LessonAssetMediaProps> = ({
  asset,
  lessonId,
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const title = asset.ten_tai_nguyen;
  const formatLabel = (asset.dinh_dang || '').toUpperCase();
  const sizeLabel = formatFileSize(asset.dung_luong);

  if (asset.nguon_tai_nguyen === 'youtube') {
    const validId = /^[\w-]{11}$/.test(asset.video_id ?? '');
    if (!validId) {
      return (
        <p className="text-xs text-rose-300">
          Video YouTube không hợp lệ (thiếu mã video).
        </p>
      );
    }
    return (
      <div className="space-y-2">
        <div className={`w-full ${compact ? 'max-w-lg' : 'max-w-2xl'} aspect-video rounded-xl overflow-hidden bg-black border border-white/10`}>
          <iframe
            className="w-full h-full"
            title={title}
            loading="lazy"
            src={`https://www.youtube-nocookie.com/embed/${asset.video_id}`}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        </div>
        {asset.url_nguon && (
          <a
            href={asset.url_nguon}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200 underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Mở video trên YouTube</span>
          </a>
        )}
      </div>
    );
  }

  const inlineUrl = assetUrl(asset.id, lessonId, false, asset.media_version);
  const downloadUrl = assetUrl(asset.id, lessonId, true, asset.media_version);
  const isPdf =
    asset.mime_type === 'application/pdf' ||
    (asset.dinh_dang || '').toLowerCase() === 'pdf';
  const isImage = asset.loai_tai_nguyen === 'image';
  const isVideo = asset.loai_tai_nguyen === 'video';
  const isOtherDoc = asset.loai_tai_nguyen === 'document' && !isPdf;

  return (
    <div className="space-y-2.5">
      {isImage && (
        imgError ? (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-2">
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span>Không thể tải hình ảnh xem trước (có thể phiên đã hết hạn hoặc tài nguyên bị hạn chế).</span>
          </div>
        ) : (
          <img
            className="max-h-72 max-w-full rounded-lg border border-white/10 bg-black/20 object-contain"
            src={inlineUrl}
            loading="lazy"
            alt={title}
            onError={() => setImgError(true)}
          />
        )
      )}

      {isVideo && (
        videoError ? (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-2">
            <Film className="w-4 h-4 shrink-0" />
            <span>Không thể phát trực tiếp video này. Bạn có thể tải xuống hoặc tải lại bài giảng.</span>
          </div>
        ) : (
          <video
            className={`w-full ${compact ? 'max-w-lg' : 'max-w-2xl'} rounded-xl border border-white/10 bg-black`}
            src={inlineUrl}
            controls
            preload="metadata"
            aria-label={title}
            onError={() => setVideoError(true)}
          />
        )
      )}

      {isPdf && showPdfPreview && (
        <div className="rounded-xl overflow-hidden border border-white/15 bg-[#090d20]">
          <iframe
            src={inlineUrl}
            title={`Xem trước PDF: ${title}`}
            className="w-full h-[460px] bg-white"
            loading="lazy"
          />
        </div>
      )}

      {isOtherDoc && (
        <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-300 flex items-center gap-2">
          <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            Tệp định dạng <strong>{formatLabel || 'Tài liệu'}</strong>
            {sizeLabel ? ` (${sizeLabel})` : ''} không hỗ trợ xem trực tiếp trên trình duyệt — hãy tải xuống để xem đầy đủ.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        {isPdf && (
          <>
            <button
              type="button"
              onClick={() => setShowPdfPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/30 font-semibold transition cursor-pointer"
            >
              {showPdfPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showPdfPreview ? 'Ẩn xem trước PDF' : 'Xem trước PDF'}</span>
            </button>
            <a
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10 font-semibold transition"
              href={inlineUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Mở PDF tab mới</span>
            </a>
          </>
        )}

        {isImage && !imgError && (
          <a
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10 font-semibold transition"
            href={inlineUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Mở ảnh gốc</span>
          </a>
        )}

        <a
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-200 border border-indigo-400/30 font-semibold transition"
          href={downloadUrl}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Tải xuống{formatLabel ? ` (${formatLabel})` : ''}</span>
        </a>
      </div>
    </div>
  );
};
