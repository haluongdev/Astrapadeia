import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from './http/apiClient';
import {
  assetUrl,
  formatFileSize,
  inferAssetTypeFromFilename,
  lessonCms,
  validateCmsUploadFile,
  type CmsAsset,
  type CmsLesson,
} from './lessonCmsApi';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('G3.2 lessonCmsApi — G2 Backend Contract Verification', () => {
  it('builds canonical admin & student asset URLs with optional download and version params', () => {
    const adminPreview = assetUrl('11111111-1111-4111-8111-111111111111');
    assert.match(adminPreview, /\/api\/cms\/assets\/11111111-1111-4111-8111-111111111111\/file$/);

    const studentDownload = assetUrl(
      '11111111-1111-4111-8111-111111111111',
      'BG_TOAN_KSHS_01',
      true,
      '22222222-2222-4222-8222-222222222222',
    );
    assert.match(
      studentDownload,
      /\/api\/lessons\/BG_TOAN_KSHS_01\/assets\/11111111-1111-4111-8111-111111111111\/file\?download=1&v=22222222-2222-4222-8222-222222222222$/,
    );
  });

  it('validates allowed extensions and backend size limits before upload', () => {
    assert.equal(inferAssetTypeFromFilename('bai1.PDF'), 'document');
    assert.equal(inferAssetTypeFromFilename('diagram.webp'), 'image');
    assert.equal(inferAssetTypeFromFilename('lecture.mp4'), 'video');
    assert.equal(inferAssetTypeFromFilename('malware.exe'), null);

    const okFile = new File([new Uint8Array(1024)], 'de-cuong.pdf', { type: 'application/pdf' });
    assert.deepEqual(validateCmsUploadFile(okFile), { ok: true, assetType: 'document' });

    const badExt = new File([new Uint8Array(128)], 'script.sh', { type: 'text/plain' });
    assert.equal(validateCmsUploadFile(badExt).ok, false);

    assert.equal(formatFileSize(1048576), '1.00 MB');
  });

  it('calls catalog, list (with status/type/search/page), detail, youtube, archive/restore, replace, delete & links', async () => {
    const calls: Array<{ url: string; method: string; body: unknown }> = [];

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      const m = init?.method ?? 'GET';
      calls.push({ url: u, method: m, body: init?.body });

      if (u.endsWith('/api/cms/lesson-catalog')) {
        return jsonResponse({ subjects: [], topics: [], lessons: [], uploaders: [] });
      }
      if (u.includes('/api/cms/assets?')) {
        return jsonResponse({ items: [], hasMore: false });
      }
      if (m === 'POST' && u.endsWith('/api/cms/assets')) {
        return jsonResponse({
          asset: {
            id: 'a-yt',
            ten_tai_nguyen: 'Video KSHS',
            mo_ta: null,
            loai_tai_nguyen: 'video',
            nguon_tai_nguyen: 'youtube',
            dinh_dang: 'youtube',
            video_id: 'dQw4w9WgXcQ',
            trang_thai: 'active',
          },
        });
      }
      if (m === 'PATCH' && u.includes('/api/cms/assets/a-yt')) {
        return jsonResponse({ asset: { id: 'a-yt', trang_thai: 'archived' } });
      }
      if (m === 'POST' && u.endsWith('/api/cms/assets/a-yt/file')) {
        return jsonResponse({ asset: { id: 'a-yt', media_version: 'v2' } });
      }
      if (m === 'DELETE' && u.endsWith('/api/cms/assets/a-yt')) {
        return jsonResponse({ error: 'Tài nguyên đang được sử dụng', code: 'ASSET_IN_USE' }, 409);
      }
      if (u.includes('/api/cms/lessons/BG_TOAN_KSHS_01/assets')) {
        return jsonResponse({ items: [] });
      }
      if (m === 'PUT' && u.endsWith('/api/cms/lessons/BG_TOAN_KSHS_01')) {
        return jsonResponse({ ok: true });
      }
      return jsonResponse({ ok: true });
    }) as typeof fetch;

    await lessonCms.catalog();
    await lessonCms.list({ search: 'Toán 12', type: 'document', status: 'archived', page: 2 });
    const yt = await lessonCms.youtube('Video KSHS', 'Mô tả', 'https://youtu.be/dQw4w9WgXcQ');
    assert.equal(yt.asset.id, 'a-yt');

    await lessonCms.archive(yt.asset);
    await lessonCms.restore(yt.asset);

    const videoFile = new File([new Uint8Array(64)], 'new.mp4', { type: 'video/mp4' });
    await lessonCms.replace('a-yt', videoFile);

    await assert.rejects(
      () => lessonCms.remove('a-yt'),
      (e: unknown) => e instanceof ApiError && e.status === 409 && e.code === 'ASSET_IN_USE',
    );

    const sampleAsset: CmsAsset = {
      id: '11111111-1111-4111-8111-111111111111',
      ten_tai_nguyen: 'PDF',
      mo_ta: null,
      loai_tai_nguyen: 'document',
      nguon_tai_nguyen: 'upload',
      dinh_dang: 'pdf',
      vai_tro: 'attachment',
    };
    await lessonCms.saveLinks('lessons', 'BG_TOAN_KSHS_01', [sampleAsset], 3);

    const sampleLesson: CmsLesson = {
      id: 'BG_TOAN_KSHS_01',
      version: 4,
      title: 'Tính đơn điệu của hàm số',
      content: 'Nội dung $f\'(x) > 0$',
      subjectId: 'TOAN',
      chapterId: 'TOAN_KSHS',
      durationMinutes: 45,
      displayOrder: 1,
      status: 'published',
      accessTier: 'free',
    };
    await lessonCms.save(sampleLesson, [sampleAsset]);

    // Verify exact query params & request bodies
    const listCall = calls.find((c) => c.url.includes('/api/cms/assets?'));
    assert.ok(listCall?.url.includes('status=archived'));
    assert.ok(listCall?.url.includes('type=document'));
    assert.ok(listCall?.url.includes('page=2'));

    const archiveCall = calls.find(
      (c) => c.method === 'PATCH' && String(c.body).includes('"trang_thai":"archived"'),
    );
    assert.ok(archiveCall);

    const restoreCall = calls.find(
      (c) => c.method === 'PATCH' && String(c.body).includes('"trang_thai":"active"'),
    );
    assert.ok(restoreCall);

    const replaceCall = calls.find((c) => c.url.endsWith('/api/cms/assets/a-yt/file'));
    assert.ok(replaceCall?.body instanceof FormData);

    const saveLessonCall = calls.find(
      (c) => c.method === 'PUT' && c.url.endsWith('/api/cms/lessons/BG_TOAN_KSHS_01'),
    );
    const parsedLesson = JSON.parse(String(saveLessonCall?.body));
    assert.equal(parsedLesson.expectedVersion, 4);
    assert.equal(parsedLesson.assetLinks[0].id, sampleAsset.id);
    assert.equal(parsedLesson.assetLinks[0].vai_tro, 'attachment');
  });

  it('executes 3-step presigned direct upload when multipart returns 413 UPLOAD_TOO_LARGE', async () => {
    const stages: string[] = [];
    let putCalled = false;

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith('/api/cms/assets') && init?.method === 'POST') {
        return jsonResponse({ error: 'File vượt giới hạn máy chủ', code: 'UPLOAD_TOO_LARGE' }, 413);
      }
      if (u.endsWith('/api/cms/assets/presign-upload')) {
        return jsonResponse({
          loai_tai_nguyen: 'video',
          nguon_tai_nguyen: 'upload',
          ten_file_goc: 'lecture.mp4',
          ten_file_luu_tru: 'uuid.mp4',
          duong_dan: 'videos/uuid.mp4',
          dinh_dang: 'mp4',
          mime_type: 'video/mp4',
          dung_luong: 1024,
          storage_disk: 'r2',
          upload: {
            disk: 'r2',
            key: 'videos/uuid.mp4',
            method: 'PUT',
            url: 'https://r2.example.test/bucket/videos/uuid.mp4?sig=1',
            headers: { 'Content-Type': 'video/mp4' },
            expires_at: '2026-12-13T12:00:00Z',
            max_size: 209715200,
          },
        });
      }
      if (u.startsWith('https://r2.example.test/')) {
        assert.equal(init?.method, 'PUT');
        assert.equal(init?.credentials, undefined);
        putCalled = true;
        return new Response(null, { status: 200 });
      }
      if (u.endsWith('/api/cms/assets/complete-upload')) {
        const body = JSON.parse(String(init?.body));
        assert.equal(body.object_key, 'videos/uuid.mp4');
        assert.equal(body.storage_disk, 'r2');
        return jsonResponse({
          asset: {
            id: 'a-r2',
            ten_tai_nguyen: body.ten_tai_nguyen,
            mo_ta: body.mo_ta,
            loai_tai_nguyen: 'video',
            nguon_tai_nguyen: 'upload',
            dinh_dang: 'mp4',
            storage_disk: 'r2',
            trang_thai: 'active',
          },
        });
      }
      throw new Error(`Unexpected fetch URL: ${u}`);
    }) as typeof fetch;

    const file = new File([new Uint8Array(1024)], 'lecture.mp4', { type: 'video/mp4' });
    const res = await lessonCms.uploadSmart('Video bài giảng', 'Mô tả', file, {
      onStage: (s) => stages.push(s),
    });

    assert.equal(putCalled, true);
    assert.equal(res.mode, 'presigned');
    assert.equal(res.asset.id, 'a-r2');
    assert.equal(res.asset.storage_disk, 'r2');
    assert.deepEqual(stages, ['uploading', 'presigning', 'transferring', 'completing']);
  });
});
