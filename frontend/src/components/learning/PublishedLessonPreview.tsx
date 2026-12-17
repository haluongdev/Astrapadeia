import { useEffect, useState } from 'react';
import { learningApi, type ApiLesson } from '../../services/learningApi';
import { assetUrl, type CmsAsset } from '../../services/lessonCmsApi';
import { formatApiError } from '../../services/http/apiClient';
import { LessonAssetMedia } from '../common/LessonAssetMedia';
import { RichLessonContent } from '../common/RichLessonContent';
import { firstCmsLessonVideo, LessonVideoFrame, lessonEmbedUrl } from './LessonVideoFrame';

export function validatePublishedPreview(lesson: ApiLesson, lessonId: string, expectedVersion?: number) {
  if (lesson?.ma_bai_giang !== lessonId || lesson.trang_thai !== 'published') {
    throw new Error('Máy chủ không trả về bản Published của bài đang mở.');
  }
  if (typeof expectedVersion !== 'number' || lesson.phien_ban !== expectedVersion) {
    throw new Error('Không khớp phiên bản Published. Hãy mở lại bài để tải phiên bản hiện tại.');
  }
  if (!Array.isArray(lesson.assets)) {
    throw new Error('Không xác minh được quyền đọc danh sách tài nguyên của bài Published.');
  }
  return { lesson, assets: lesson.assets };
}

export function PublishedLessonContent({ lesson, assets }: { lesson: ApiLesson; assets: CmsAsset[] }) {
  return (
    <article className="mt-3 space-y-3" aria-label="Bản Published từ máy chủ">
      <h4 className="font-bold text-white">{lesson.tieu_de} · v{lesson.phien_ban}</h4>
      <p className="text-xs text-slate-300">Chỉ xem nội dung, video và tài nguyên. Không hiển thị ghi chú, tiến độ, bài tập hoặc bình luận; không gửi thao tác ghi.</p>
      <div className="overflow-hidden rounded-xl bg-black">
        <LessonVideoFrame embedVideoUrl={lessonEmbedUrl(lesson.video_url)} fallbackCmsVideo={firstCmsLessonVideo(assets)}
          lessonId={lesson.ma_bai_giang} title={lesson.video_title || lesson.tieu_de} />
      </div>
      <RichLessonContent content={lesson.noi_dung} resolveAssetImage={id =>
        assets.some(asset => asset.id === id && asset.loai_tai_nguyen === 'image') ? assetUrl(id, lesson.ma_bai_giang) : undefined} />
      {lesson.published_key_points?.length ? <section aria-label="Kiến thức trọng tâm">
        {lesson.published_key_points.map(point => <section key={point.id}><h5>{point.title}</h5><RichLessonContent content={point.content} /></section>)}
      </section> : null}
      <h5 className="font-semibold text-white">Tài nguyên bài và chủ đề</h5>
      {assets.length === 0 && <p className="text-xs text-slate-300">Chưa có tài nguyên liên kết.</p>}
      {assets.map(asset => <LessonAssetMedia key={asset.id} asset={asset} lessonId={lesson.ma_bai_giang} compact />)}
    </article>
  );
}

export function PublishedLessonPreview({ lessonId, expectedVersion }: { lessonId: string; expectedVersion?: number }) {
  const [data, setData] = useState<ReturnType<typeof validatePublishedPreview>>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    void learningApi.getLessonDetail(lessonId, { signal: controller.signal, includeKeyPoints: true }).then(({ lesson }) => {
      if (!controller.signal.aborted) setData(validatePublishedPreview(lesson, lessonId, expectedVersion));
    }).catch(err => {
      if (!controller.signal.aborted) setError(formatApiError(err));
    });
    return () => controller.abort();
  }, [lessonId, expectedVersion]);

  if (error) return <p role="alert" className="mt-2 text-xs text-rose-200">{error}</p>;
  if (!data || data.lesson.ma_bai_giang !== lessonId || data.lesson.phien_ban !== expectedVersion) {
    return <p role="status" className="mt-2 text-xs text-slate-300">Đang tải bản Published…</p>;
  }
  return <PublishedLessonContent {...data} />;
}
