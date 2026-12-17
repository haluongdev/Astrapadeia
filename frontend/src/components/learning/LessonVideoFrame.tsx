import { assetUrl, type CmsAsset } from '../../services/lessonCmsApi';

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

export function LessonVideoFrame({ embedVideoUrl, fallbackCmsVideo, lessonId, title }: {
  embedVideoUrl: string;
  fallbackCmsVideo: CmsAsset | null;
  lessonId: string;
  title: string;
}) {
  const cmsYoutubeId =
    fallbackCmsVideo?.nguon_tai_nguyen === 'youtube' && /^[\w-]{11}$/.test(fallbackCmsVideo.video_id ?? '')
      ? fallbackCmsVideo.video_id
      : null;
  const resolvedYoutubeEmbed = cmsYoutubeId
    ? (embedVideoUrl && embedVideoUrl.includes(`/embed/${cmsYoutubeId}`)
      ? embedVideoUrl
      : `https://www.youtube-nocookie.com/embed/${cmsYoutubeId}`)
    : '';

  return (
    <>
  {fallbackCmsVideo ? (
    <div className="w-full h-full aspect-video lg:aspect-auto bg-black flex items-center justify-center">
      {resolvedYoutubeEmbed ? (
        <iframe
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
          src={assetUrl(fallbackCmsVideo.id, lessonId, false, fallbackCmsVideo.media_version)}
          controls
          preload="metadata"
          aria-label={fallbackCmsVideo.ten_tai_nguyen}
          className="w-full h-full object-contain bg-black"
        />
      )}
    </div>
  ) : embedVideoUrl ? (
    <div className="w-full h-full aspect-video lg:aspect-auto bg-black">
      <iframe
        src={embedVideoUrl}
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
