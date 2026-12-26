import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ApiLesson } from '../../services/learningApi';
import type { CmsAsset } from '../../services/lessonCmsApi';
import {
  LiveStudentLessonPreview,
  PublishedLessonContent,
  validatePublishedPreview,
} from './PublishedLessonPreview';
import { LessonVideoFrame, lessonEmbedUrl } from './LessonVideoFrame';

const lesson: ApiLesson = {
  ma_bai_giang: 'LESSON_TEST', ma_chu_de: 'TOPIC_TEST', tieu_de: 'Kiểm tra renderer',
  noi_dung: '**Markdown**', trang_thai: 'published', muc_truy_cap: 'public',
  assets: [], phien_ban: 5, thoi_luong_phut: null, thu_tu: 0,
  created_at: '', updated_at: '',
};

const video: CmsAsset = {
  id: '00000000-0000-0000-0000-000000000005', ten_tai_nguyen: 'Video CMS', mo_ta: null,
  loai_tai_nguyen: 'video', nguon_tai_nguyen: 'youtube', dinh_dang: 'youtube', video_id: 'dQw4w9WgXcQ',
};

test('Published preview accepts same ID/version including an empty linked-resource list', () => {
  assert.deepEqual(validatePublishedPreview(lesson, lesson.ma_bai_giang, 5), { lesson, assets: [] });
});

test('Published preview rejects a draft, mismatched ID/version, or omitted resource authorization result', () => {
  assert.throws(() => validatePublishedPreview({ ...lesson, trang_thai: 'draft' }, lesson.ma_bai_giang, 5), /Published/);
  assert.throws(() => validatePublishedPreview(lesson, 'OTHER', 5), /Published/);
  assert.throws(() => validatePublishedPreview(lesson, lesson.ma_bai_giang, 4), /phiên bản/);
  assert.throws(() => validatePublishedPreview({ ...lesson, assets: undefined }, lesson.ma_bai_giang, 5), /quyền/);
});

test('shared main video uses CMS video assets as primary source and falls back to embedVideoUrl when assets are absent', () => {
  const withCmsYoutube = renderToStaticMarkup(
    <LessonVideoFrame
      embedVideoUrl={lessonEmbedUrl('https://www.youtube.com/embed/dQw4w9WgXcQ?list=PL12345678&rel=0')}
      fallbackCmsVideo={video}
      title={lesson.tieu_de}
      lessonId={lesson.ma_bai_giang}
    />,
  );
  assert.match(withCmsYoutube, /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?list=PL12345678/);

  const uploadedVideo: CmsAsset = {
    id: '00000000-0000-0000-0000-000000000006',
    ten_tai_nguyen: 'Video Upload',
    mo_ta: null,
    loai_tai_nguyen: 'video',
    nguon_tai_nguyen: 'upload',
    dinh_dang: 'mp4',
    media_version: '11111111-1111-4111-8111-111111111111',
  };
  const withCmsUpload = renderToStaticMarkup(
    <LessonVideoFrame
      embedVideoUrl=""
      fallbackCmsVideo={uploadedVideo}
      title={lesson.tieu_de}
      lessonId={lesson.ma_bai_giang}
    />,
  );
  assert.match(withCmsUpload, /<video\b/);
  assert.match(withCmsUpload, /\/api\/lessons\/LESSON_TEST\/assets\/00000000-0000-0000-0000-000000000006\/file/);

  const guestFallback = renderToStaticMarkup(
    <LessonVideoFrame
      embedVideoUrl={lessonEmbedUrl('https://www.youtube.com/embed/M7lc1UVf-VE')}
      fallbackCmsVideo={null}
      title={lesson.tieu_de}
      lessonId={lesson.ma_bai_giang}
    />,
  );
  assert.match(guestFallback, /youtube-nocookie\.com\/embed\/M7lc1UVf-VE/);
});

test('published content uses shared Markdown rendering with no student form or textarea', () => {
  const html = renderToStaticMarkup(<PublishedLessonContent lesson={lesson} assets={[]} />);
  assert.match(html, /<strong>Markdown<\/strong>/);
  assert.match(html, /Chưa có tài nguyên liên kết/);
  assert.doesNotMatch(html, /<(form|textarea|input)\b/);
});

test('LiveStudentLessonPreview enforces VIP gating for Free student persona and unlocks content + timestamp KeyPoints for VIP persona', () => {
  const keyPoints = [
    {
      id: 'KP_1',
      order: 1,
      title: 'Cực trị hàm bậc ba',
      category: 'cong_thuc' as const,
      content: 'Điều kiện cần $y\'(x_0) = 0$',
      videoTimestampSec: 125,
    },
  ];

  const freeViewHtml = renderToStaticMarkup(
    <LiveStudentLessonPreview
      lessonId="LESSON_VIP"
      title="Chuyên đề VIP Nâng Cao"
      content="Nội dung bí mật **VIP**"
      accessTier="vip"
      durationMinutes={45}
      assets={[]}
      keyPoints={keyPoints}
      initialViewport="mobile"
      initialPersona="free"
    />,
  );
  assert.match(freeViewHtml, /data-preview-viewport="mobile"/);
  assert.match(freeViewHtml, /data-testid="live-preview-vip-gate"/);
  assert.doesNotMatch(freeViewHtml, /Nội dung bí mật/);

  const vipViewHtml = renderToStaticMarkup(
    <LiveStudentLessonPreview
      lessonId="LESSON_VIP"
      title="Chuyên đề VIP Nâng Cao"
      content="Nội dung bí mật **VIP**"
      accessTier="vip"
      durationMinutes={45}
      assets={[]}
      keyPoints={keyPoints}
      initialViewport="desktop"
      initialPersona="vip"
    />,
  );
  assert.match(vipViewHtml, /data-preview-viewport="desktop"/);
  assert.doesNotMatch(vipViewHtml, /data-testid="live-preview-vip-gate"/);
  assert.match(vipViewHtml, /Nội dung bí mật/);
  assert.match(vipViewHtml, /02:05/);
});
