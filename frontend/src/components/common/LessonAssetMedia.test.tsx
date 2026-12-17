import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LessonAssetMedia } from './LessonAssetMedia';
import type { CmsAsset } from '../../services/lessonCmsApi';

describe('G3.4 LessonAssetMedia — Multi-format rendering & canonical URL contract', () => {
  it('renders YouTube embed using youtube-nocookie and rejects invalid IDs', () => {
    const ytAsset: CmsAsset = {
      id: '11111111-1111-4111-8111-111111111111',
      ten_tai_nguyen: 'Bài giảng Hàm số Toán 12',
      mo_ta: null,
      loai_tai_nguyen: 'video',
      nguon_tai_nguyen: 'youtube',
      dinh_dang: 'youtube',
      video_id: 'dQw4w9WgXcQ',
      url_nguon: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    };
    const html = renderToStaticMarkup(React.createElement(LessonAssetMedia, { asset: ytAsset, lessonId: 'BG_TOAN_KSHS_01' }));
    assert.match(html, /https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
    assert.match(html, /Mở video trên YouTube/);

    const badYt: CmsAsset = { ...ytAsset, video_id: '../invalid' };
    const badHtml = renderToStaticMarkup(React.createElement(LessonAssetMedia, { asset: badYt }));
    assert.match(badHtml, /Video YouTube không hợp lệ/);
  });

  it('renders uploaded video with media_version query param on student lesson endpoint', () => {
    const videoAsset: CmsAsset = {
      id: '22222222-2222-4222-8222-222222222222',
      ten_tai_nguyen: 'Video giảng trực tiếp',
      mo_ta: null,
      loai_tai_nguyen: 'video',
      nguon_tai_nguyen: 'upload',
      dinh_dang: 'mp4',
      mime_type: 'video/mp4',
      dung_luong: 5_242_880,
      media_version: '33333333-3333-4333-8333-333333333333',
    };
    const html = renderToStaticMarkup(
      React.createElement(LessonAssetMedia, { asset: videoAsset, lessonId: 'BG_TOAN_KSHS_01' }),
    );
    assert.match(html, /<video[^>]+controls/);
    assert.match(
      html,
      /\/api\/lessons\/BG_TOAN_KSHS_01\/assets\/22222222-2222-4222-8222-222222222222\/file\?v=33333333-3333-4333-8333-333333333333/,
    );
    assert.match(html, /download=1/);
  });

  it('renders PDF with preview toggle, open-in-tab and download links on admin endpoint', () => {
    const pdfAsset: CmsAsset = {
      id: '44444444-4444-4444-8444-444444444444',
      ten_tai_nguyen: 'Đề cương Toán 12',
      mo_ta: 'Tài liệu ôn thi',
      loai_tai_nguyen: 'document',
      nguon_tai_nguyen: 'upload',
      dinh_dang: 'pdf',
      mime_type: 'application/pdf',
      dung_luong: 1_048_576,
    };
    const html = renderToStaticMarkup(React.createElement(LessonAssetMedia, { asset: pdfAsset }));
    assert.match(html, /Xem trước PDF/);
    assert.match(html, /Mở PDF tab mới/);
    assert.match(html, /\/api\/cms\/assets\/44444444-4444-4444-8444-444444444444\/file/);
    assert.match(html, /Tải xuống \(PDF\)/);
  });

  it('renders image preview and Office document download fallback cleanly', () => {
    const imgAsset: CmsAsset = {
      id: '55555555-5555-4555-8555-555555555555',
      ten_tai_nguyen: 'Đồ thị hàm bậc 3',
      mo_ta: null,
      loai_tai_nguyen: 'image',
      nguon_tai_nguyen: 'upload',
      dinh_dang: 'png',
      mime_type: 'image/png',
    };
    const imgHtml = renderToStaticMarkup(
      React.createElement(LessonAssetMedia, { asset: imgAsset, lessonId: 'BG_TOAN_KSHS_01' }),
    );
    assert.match(imgHtml, /<img[^>]+alt="Đồ thị hàm bậc 3"/);
    assert.match(imgHtml, /Mở ảnh gốc/);

    const docxAsset: CmsAsset = {
      id: '66666666-6666-4666-8666-666666666666',
      ten_tai_nguyen: 'Phiếu bài tập Word',
      mo_ta: null,
      loai_tai_nguyen: 'document',
      nguon_tai_nguyen: 'upload',
      dinh_dang: 'docx',
      mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      dung_luong: 204_800,
    };
    const docxHtml = renderToStaticMarkup(React.createElement(LessonAssetMedia, { asset: docxAsset }));
    assert.match(docxHtml, /không hỗ trợ xem trực tiếp/);
    assert.match(docxHtml, /Tải xuống \(DOCX\)/);
  });
});
