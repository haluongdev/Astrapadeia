import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidKeyPointImageUrl,
  normalizeKeyPointImage,
  resolveKeyPointImageUrl,
} from './keyPointsUtils';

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

test('isValidKeyPointImageUrl and resolveKeyPointImageUrl accept unified CMS asset images, legacy question images, and HTTPS while rejecting unsafe URLs', () => {
  const cmsUrl = '/api/media/cms-images/11111111-2222-4333-8444-555555555555';
  const legacyUrl = '/api/media/questions/legacy-graph_01.png';
  const httpsUrl = 'https://cdn.example.org/graph.webp';

  assert.equal(isValidKeyPointImageUrl(cmsUrl), true);
  assert.equal(isValidKeyPointImageUrl(legacyUrl), true);
  assert.equal(isValidKeyPointImageUrl(httpsUrl), true);
  assert.ok(resolveKeyPointImageUrl(cmsUrl)?.endsWith(cmsUrl));
  assert.ok(resolveKeyPointImageUrl(legacyUrl)?.endsWith(legacyUrl));
  assert.equal(resolveKeyPointImageUrl(httpsUrl), httpsUrl);

  assert.equal(isValidKeyPointImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidKeyPointImageUrl('data:image/png;base64,AAA'), false);
  assert.equal(isValidKeyPointImageUrl('/api/media/cms-images/not-a-uuid'), false);
  assert.equal(isValidKeyPointImageUrl('/api/media/questions/../../secret.png'), false);
  assert.equal(resolveKeyPointImageUrl('javascript:alert(1)'), null);
});
