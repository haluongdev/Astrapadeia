import { useEffect, useMemo, useRef } from 'react';
import { assetUrl, type CmsAsset } from '../../services/lessonCmsApi';
import {
  buildYoutubeJsApiEmbedUrl,
  type VideoSeekRequest,
} from '../../utils/studentPhase3Helpers';

export function lessonEmbedUrl(url?: string | null) {
  return url?.replace('www.youtube.com/embed/', 'www.youtube-nocookie.com/embed/') ?? '';
}

export function firstCmsLessonVideo(assets: readonly CmsAsset[]) {
  return (
    assets.find(asset => asset.loai_tai_nguyen === 'video' && asset.vai_tro === 'video')
    ?? assets.find(asset => asset.loai_tai_nguyen === 'video')
    ?? null
  );
}

export function LessonVideoFrame({
  embedVideoUrl,
  fallbackCmsVideo,
  lessonId,
  title,
  seekRequest,
}: {
  embedVideoUrl: string;
  fallbackCmsVideo: CmsAsset | null;
  lessonId: string;
  title: string;
  seekRequest?: VideoSeekRequest | null;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const pageOrigin = typeof window !== 'undefined' ? window.location.origin : undefined;

  const cmsYoutubeId =
    fallbackCmsVideo?.nguon_tai_nguyen === 'youtube' && /^[\w-]{11}$/.test(fallbackCmsVideo.video_id ?? '')
      ? fallbackCmsVideo.video_id
      : null;

  const resolvedYoutubeEmbed = useMemo(() => {
    if (!cmsYoutubeId) return '';
    const base =
      embedVideoUrl && embedVideoUrl.includes(`/embed/${cmsYoutubeId}`)
        ? embedVideoUrl
        : `https://www.youtube-nocookie.com/embed/${cmsYoutubeId}`;
    return buildYoutubeJsApiEmbedUrl(base, pageOrigin);
  }, [cmsYoutubeId, embedVideoUrl, pageOrigin]);

  const directYoutubeEmbed = useMemo(() => {
    if (!embedVideoUrl) return '';
    return buildYoutubeJsApiEmbedUrl(embedVideoUrl, pageOrigin);
  }, [embedVideoUrl, pageOrigin]);

  // Tua mượt theo mốc thời gian `videoTimestampSec` KHÔNG reload iframe (postMessage seekTo + playVideo cho YouTube, currentTime cho HTML5 video)
  useEffect(() => {
    if (!seekRequest) return;
    const sec = Math.max(0, Math.floor(seekRequest.seconds));
    if (videoRef.current) {
      try {
        videoRef.current.currentTime = sec;
        void videoRef.current.play().catch(() => {});
      } catch {}
      return;
    }
    const targetWindow = iframeRef.current?.contentWindow;
    if (targetWindow) {
      try {
        targetWindow.postMessage(
          JSON.stringify({ event: 'command', func: 'seekTo', args: [sec, true] }),
          '*'
        );
        targetWindow.postMessage(
          JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
          '*'
        );
      } catch {}
    }
  }, [seekRequest]);

  return (
    <>
      {fallbackCmsVideo ? (
        <div className="w-full h-full aspect-video lg:aspect-auto bg-black flex items-center justify-center">
          {resolvedYoutubeEmbed ? (
            <iframe
              ref={iframeRef}
              src={resolvedYoutubeEmbed}
              title={fallbackCmsVideo.ten_tai_nguyen || title}
              className="w-full h-full"
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            <video
              ref={videoRef}
              src={assetUrl(fallbackCmsVideo.id, lessonId, false, fallbackCmsVideo.media_version)}
              controls
              preload="metadata"
              aria-label={fallbackCmsVideo.ten_tai_nguyen}
              className="w-full h-full object-contain bg-black"
            />
          )}
        </div>
      ) : directYoutubeEmbed ? (
        <div className="w-full h-full aspect-video lg:aspect-auto bg-black">
          <iframe
            ref={iframeRef}
            src={directYoutubeEmbed}
            title={title}
            className="w-full h-full"
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        </div>
      ) : (
        <div className="w-full h-full aspect-video lg:aspect-auto flex items-center justify-center bg-[#090d20] text-slate-400 text-xs">
          Bài học này đang cập nhật video bài giảng.
        </div>
      )}
    </>
  );
}
