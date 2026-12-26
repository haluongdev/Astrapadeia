import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLineDiff,
  computeRevisionDiff,
  type DiffSnapshot,
} from './revisionDiffUtils';

test('computeLineDiff accurately detects unchanged, added, and removed Markdown/LaTeX lines', () => {
  const left = '## Định nghĩa\nHàm số $y = x^2$\nKết luận cũ';
  const right = '## Định nghĩa\nHàm số $y = x^3 - 3x$\nKết luận mới\nThêm ví dụ';
  const rows = computeLineDiff(left, right);

  assert.equal(rows[0].type, 'unchanged');
  assert.equal(rows[0].leftText, '## Định nghĩa');
  assert.equal(rows.filter((r) => r.type === 'removed').length, 2);
  assert.equal(rows.filter((r) => r.type === 'added').length, 3);
});

test('computeRevisionDiff compares metadata/SEO, content lines, asset links, and keyPoints accurately', () => {
  const left: DiffSnapshot = {
    label: 'Published v1',
    document: {
      title: 'Khảo sát hàm số',
      content: 'Dòng 1\nDòng 2',
      accessTier: 'free',
      slug: 'khao-sat-ham-so',
      metaTitle: 'Khảo sát hàm số 12',
    },
    assetLinks: [
      { id: '11111111-1111-4111-8111-111111111111', vai_tro: 'video', ghi_chu: null },
      { id: '22222222-2222-4222-8222-222222222222', vai_tro: 'document', ghi_chu: 'Slide cũ' },
    ],
    keyPoints: [
      { id: 'KP_1', order: 1, title: 'Đạo hàm', category: 'cong_thuc', content: "$y' = 0$", videoTimestampSec: 30 },
      { id: 'KP_2', order: 2, title: 'Cực trị cũ', category: 'khai_niem', content: 'Nội dung cũ' },
    ],
  };

  const right: DiffSnapshot = {
    label: 'Draft v2',
    document: {
      title: 'Khảo sát và vẽ đồ thị hàm số',
      content: 'Dòng 1\nDòng 2 sửa\nDòng 3',
      accessTier: 'vip',
      slug: 'khao-sat-ve-do-thi-ham-so',
      metaTitle: 'Khảo sát hàm số 12',
    },
    assetLinks: [
      { id: '11111111-1111-4111-8111-111111111111', vai_tro: 'video', ghi_chu: 'Bản HD' },
      { id: '33333333-3333-4333-8333-333333333333', vai_tro: 'image', ghi_chu: null },
    ],
    keyPoints: [
      { id: 'KP_1', order: 1, title: 'Đạo hàm', category: 'cong_thuc', content: "$y' = 0$", videoTimestampSec: 45 },
      { id: 'KP_3', order: 2, title: 'Tiệm cận mới', category: 'phuong_phap', content: 'Nội dung mới' },
    ],
  };

  const diff = computeRevisionDiff(left, right);
  assert.equal(diff.stats.metadataChanged, 3); // title, accessTier, slug
  assert.equal(diff.stats.linesRemoved, 1);
  assert.equal(diff.stats.linesAdded, 2);
  assert.equal(diff.stats.assetsChanged, 3); // 1 changed, 1 removed, 1 added
  assert.equal(diff.stats.keyPointsChanged, 3); // KP_1 timestamp changed, KP_2 removed, KP_3 added

  const kp1 = diff.keyPoints.find((k) => k.id === 'KP_1');
  assert.equal(kp1?.status, 'changed');
  assert.deepEqual(kp1?.changedFields, ['Mốc video']);
});
