import { useEffect, useState } from 'react';
import { Clock, Crown, Lock, Monitor, Smartphone, User } from 'lucide-react';
import { learningApi, type ApiLesson } from '../../services/learningApi';
import { assetUrl, type CmsAsset, type LessonAccessTier } from '../../services/lessonCmsApi';
import { formatApiError } from '../../services/http/apiClient';
import type { LessonKeyPoint } from '../../types';
import { resolveQuestionImageUrl } from '../../utils/questionMedia';
import type { VideoSeekRequest } from '../../utils/studentPhase3Helpers';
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
        {lesson.published_key_points.map(point => <section key={point.id}><h5>{point.title}</h5><RichLessonContent content={point.content} resolveAssetImage={id =>
          assets.some(asset => asset.id === id && asset.loai_tai_nguyen === 'image') ? assetUrl(id, lesson.ma_bai_giang) : undefined} /></section>)}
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

export type PreviewViewportMode = 'desktop' | 'mobile';
export type PreviewStudentPersona = 'free' | 'vip';

function formatVideoTimestamp(sec?: number): string {
  const s = Math.max(0, Math.floor(Number(sec ?? 0)));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export interface LiveStudentLessonPreviewProps {
  lessonId: string;
  title: string;
  description?: string | null;
  content: string;
  accessTier: LessonAccessTier;
  durationMinutes?: number | null;
  assets: CmsAsset[];
  keyPoints: LessonKeyPoint[];
  initialViewport?: PreviewViewportMode;
  initialPersona?: PreviewStudentPersona;
  resolveAssetImage?: (id: string) => string | undefined;
}

/**
 * Split-Pane Live Student Preview — Mô phỏng góc nhìn Học sinh Free vs VIP
 * trên cả khung hình Desktop và Mobile theo thời gian thực khi đang biên tập.
 */
export function LiveStudentLessonPreview({
  lessonId,
  title,
  description,
  content,
  accessTier,
  durationMinutes,
  assets,
  keyPoints,
  initialViewport = 'desktop',
  initialPersona = 'vip',
  resolveAssetImage,
}: LiveStudentLessonPreviewProps) {
  const [viewport, setViewport] = useState<PreviewViewportMode>(initialViewport);
  const [persona, setPersona] = useState<PreviewStudentPersona>(initialPersona);
  const [activeTimestampSec, setActiveTimestampSec] = useState<number | null>(null);
  const [seekRequest, setSeekRequest] = useState<VideoSeekRequest | null>(null);

  const isLockedForPersona = accessTier === 'vip' && persona === 'free';
  const primaryVideo = firstCmsLessonVideo(assets);
  const effectiveResolveImage = resolveAssetImage ?? ((id: string) =>
    assets.some((a) => a.id === id && a.loai_tai_nguyen === 'image') ? assetUrl(id) : undefined);

  const handleSeekPreviewVideo = (seconds: number) => {
    setActiveTimestampSec(seconds);
    setSeekRequest({ seconds, nonce: Date.now() });
  };

  return (
    <div className="space-y-3" aria-label="Xem trước góc nhìn học sinh đa chế độ">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="inline-flex items-center rounded-lg bg-slate-950/90 p-0.5 border border-slate-800 text-[11px]">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            aria-pressed={viewport === 'desktop'}
            className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 font-semibold cursor-pointer ${
              viewport === 'desktop' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Monitor className="w-3 h-3" />
            <span>Desktop</span>
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            aria-pressed={viewport === 'mobile'}
            className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 font-semibold cursor-pointer ${
              viewport === 'mobile' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3 h-3" />
            <span>Mobile</span>
          </button>
        </div>

        <div className="inline-flex items-center rounded-lg bg-slate-950/90 p-0.5 border border-slate-800 text-[11px]">
          <button
            type="button"
            onClick={() => setPersona('free')}
            aria-pressed={persona === 'free'}
            className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 font-semibold cursor-pointer ${
              persona === 'free' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <User className="w-3 h-3" />
            <span>HS Free</span>
          </button>
          <button
            type="button"
            onClick={() => setPersona('vip')}
            aria-pressed={persona === 'vip'}
            className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 font-semibold cursor-pointer ${
              persona === 'vip' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Crown className="w-3 h-3" />
            <span>HS VIP</span>
          </button>
        </div>
      </div>

      <div
        data-preview-viewport={viewport}
        data-preview-persona={persona}
        className={`transition-all ${
          viewport === 'mobile'
            ? 'max-w-[390px] mx-auto rounded-[24px] border-4 border-slate-700 bg-[#070b18] p-3.5 shadow-xl'
            : 'w-full rounded-xl bg-[#070b18]/80 p-3.5 border border-slate-800/80'
        } space-y-3`}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 uppercase font-semibold">
              {accessTier === 'vip' ? 'Gói VIP' : accessTier === 'public' ? 'Công khai' : 'Miễn phí'}
            </span>
            {typeof durationMinutes === 'number' && durationMinutes > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> {durationMinutes} phút
              </span>
            )}
          </div>
          <h4 className="text-sm sm:text-base font-bold text-white leading-snug">
            {title.trim() || 'Chưa nhập tên bài giảng'}
          </h4>
          {description?.trim() && (
            <p className="text-xs text-slate-400">{description}</p>
          )}
        </div>

        {isLockedForPersona ? (
          <div
            data-testid="live-preview-vip-gate"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-center space-y-2"
          >
            <div className="w-10 h-10 mx-auto rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Lock className="w-5 h-5" />
            </div>
            <div className="text-sm font-bold text-amber-200">
              Nội dung dành riêng cho Học sinh gói VIP / PRE
            </div>
            <p className="text-xs text-amber-100/80">
              Ở góc nhìn <strong>Học sinh Free</strong>, video, nội dung chi tiết, Kiến thức trọng tâm và tài nguyên đính kèm của bài giảng mức VIP sẽ bị khóa và hiển thị lời mời nâng cấp gói.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {primaryVideo && (
              <div className="space-y-1">
                <div className="overflow-hidden rounded-xl bg-black border border-slate-800">
                  <LessonVideoFrame
                    embedVideoUrl={lessonEmbedUrl(primaryVideo.url_nguon)}
                    fallbackCmsVideo={primaryVideo}
                    lessonId={lessonId}
                    title={primaryVideo.ten_tai_nguyen || title}
                    seekRequest={seekRequest}
                  />
                </div>
                {activeTimestampSec !== null && (
                  <p className="text-[11px] text-cyan-300">
                    Đang xem mốc timestamp kiến thức trọng tâm: <strong>{formatVideoTimestamp(activeTimestampSec)}</strong>
                  </p>
                )}
              </div>
            )}

            <div className="rounded-xl border border-white/10 bg-[#0b1120] p-3 text-xs sm:text-sm text-slate-100">
              {content.trim() ? (
                <RichLessonContent
                  content={content}
                  resolveAssetImage={effectiveResolveImage}
                />
              ) : (
                <p className="text-xs italic text-slate-500">
                  Chưa có nội dung Markdown. Hãy nhập lý thuyết hoặc công thức LaTeX bên trái để xem kết quả tức thì.
                </p>
              )}
            </div>

            {keyPoints.length > 0 && (
              <section aria-label="Xem trước Kiến thức trọng tâm" className="space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Kiến thức trọng tâm ({keyPoints.length})
                </h5>
                <div className="space-y-2">
                  {keyPoints.map((kp, i) => {
                    const imgSrc = resolveQuestionImageUrl(kp.image?.url);
                    return (
                      <div
                        key={kp.id || i}
                        className="rounded-lg border border-slate-800 bg-[#0b1120] p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-white">
                            {i + 1}. {kp.title || 'Chưa đặt tiêu đề'}
                          </span>
                          {typeof kp.videoTimestampSec === 'number' && kp.videoTimestampSec >= 0 && (
                            <button
                              type="button"
                              onClick={() => handleSeekPreviewVideo(kp.videoTimestampSec ?? 0)}
                              className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 font-mono text-[10px] cursor-pointer"
                            >
                              ⏱ {formatVideoTimestamp(kp.videoTimestampSec)}
                            </button>
                          )}
                        </div>
                        <div className="text-slate-200">
                          <RichLessonContent
                            content={kp.content}
                            resolveAssetImage={effectiveResolveImage}
                          />
                        </div>
                        {kp.formulas && kp.formulas.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {kp.formulas.map((f, fIdx) => (
                              <span
                                key={fIdx}
                                className="px-2 py-0.5 rounded bg-indigo-950/60 border border-indigo-500/30 text-cyan-200 text-[11px]"
                              >
                                <RichLessonContent content={f} mode="inline" />
                              </span>
                            ))}
                          </div>
                        )}
                        {imgSrc && (
                          <img
                            src={imgSrc}
                            alt={kp.image?.caption || kp.title}
                            className="max-h-40 rounded-lg border border-slate-700 bg-white/95 p-1 object-contain"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {assets.length > 0 && (
              <section aria-label="Tài nguyên đính kèm" className="space-y-1.5">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Tài nguyên đính kèm ({assets.length})
                </h5>
                <div className="space-y-1.5">
                  {assets.map((asset) => (
                    <LessonAssetMedia key={asset.id} asset={asset} compact />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
