import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSeoMetadata,
  isValidSeoSlug,
  slugifyVietnamese,
} from './seoSlugUtils';

test('slugifyVietnamese converts accented Vietnamese including đ/Đ and special chars into clean ASCII URL slug', () => {
  assert.equal(
    slugifyVietnamese('Đạo hàm & Khảo sát hàm số lớp 12 — Ôn thi THPT!'),
    'dao-ham-khao-sat-ham-so-lop-12-on-thi-thpt',
  );
  assert.equal(slugifyVietnamese('   Đề Thi Thử Toán 2026 (QĐ 764)  '), 'de-thi-thu-toan-2026-qd-764');
});

test('isValidSeoSlug validates canonical lowercase hyphenated slugs and rejects invalid formats', () => {
  assert.equal(isValidSeoSlug(''), true);
  assert.equal(isValidSeoSlug('khao-sat-ham-so-12'), true);
  assert.equal(isValidSeoSlug('Toan-12'), false);
  assert.equal(isValidSeoSlug('dao ham'), false);
  assert.equal(isValidSeoSlug('-leading-dash'), false);
  assert.equal(isValidSeoSlug('double--dash'), false);
});

test('evaluateSeoMetadata reports errors on bad slug and warnings on recommended title/description lengths', () => {
  const ok = evaluateSeoMetadata({
    slug: 'on-thi-toan-12',
    metaTitle: 'Ôn thi Toán 12 chuẩn QĐ 764',
    metaDescription: 'Tổng hợp đầy đủ kiến thức trọng tâm, bài giảng video và đề thi thử Toán 12 bám sát cấu trúc Bộ GD&ĐT.',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.warnings.length, 0);

  const warned = evaluateSeoMetadata({
    slug: 'BAD_SLUG!',
    metaTitle: 'A'.repeat(85),
    metaDescription: 'B'.repeat(185),
  });
  assert.equal(warned.valid, false);
  assert.ok(warned.errors.length >= 1);
  assert.ok(warned.warnings.length >= 2);
});
