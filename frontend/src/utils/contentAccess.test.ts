import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessLesson, matchesVietnameseSearch, normalizeVietnameseSearch } from './contentAccess';

test('Vietnamese accented and unaccented search normalize equivalently', () => {
  assert.equal(normalizeVietnameseSearch('Đạo hàm'), normalizeVietnameseSearch('dao ham'));
  assert.equal(matchesVietnameseSearch('Khảo sát hàm số', 'Đạo hàm và ứng dụng', 'dao ham'), true);
  assert.equal(matchesVietnameseSearch('Khảo sát hàm số', 'Đạo hàm và ứng dụng', 'tích phân'), false);
});

test('Guest can access only public lesson content', () => {
  assert.equal(canAccessLesson('public', 'guest', 'free'), true);
  assert.equal(canAccessLesson('free', 'guest', 'free'), false);
  assert.equal(canAccessLesson('vip', 'guest', 'free'), false);
});

test('Free student accesses public/free, VIP accesses all tiers', () => {
  assert.equal(canAccessLesson('public', 'student', 'free'), true);
  assert.equal(canAccessLesson('free', 'student', 'free'), true);
  assert.equal(canAccessLesson('vip', 'student', 'free'), false);
  assert.equal(canAccessLesson('vip', 'student', 'vip'), true);
});
