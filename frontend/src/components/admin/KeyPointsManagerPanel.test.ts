import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeKeyPointImage } from './keyPointsUtils';

test('normalizeKeyPointImage returns undefined when URL is cleared to empty string (prevents revision 400 validation trap)', () => {
  const existing = {
    url: 'https://example.com/diagram.png',
    caption: 'Sơ đồ hàm số',
    sourceName: 'SGK Toán 12',
    sourceUrl: 'https://example.com/source',
  };
  assert.equal(normalizeKeyPointImage(existing, 'url', ''), undefined);
  assert.equal(normalizeKeyPointImage(existing, 'url', '   '), undefined);
});

test('normalizeKeyPointImage returns undefined when all image fields are empty', () => {
  assert.equal(normalizeKeyPointImage(undefined, 'caption', '   '), undefined);
  assert.equal(normalizeKeyPointImage({ url: '', caption: '', sourceName: '', sourceUrl: '' }, 'sourceName', ''), undefined);
});

test('normalizeKeyPointImage preserves valid HTTPS image fields', () => {
  const next = normalizeKeyPointImage(undefined, 'url', 'https://example.com/chart.png');
  assert.deepEqual(next, {
    url: 'https://example.com/chart.png',
    caption: '',
    sourceName: '',
    sourceUrl: '',
  });
});
