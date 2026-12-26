/**
 * revisionDiffUtils — Thuật toán so sánh trực quan (Side-by-Side Diff)
 * giữa 2 phiên bản revision bài giảng: văn bản/công thức, metadata/SEO,
 * danh sách tài nguyên đính kèm và Kiến thức trọng tâm (KeyPoints).
 */

import type { LessonKeyPoint } from '../types';

export interface DiffSnapshot {
  label?: string;
  state?: string;
  version?: number;
  updatedAt?: string | null;
  document: {
    id?: string;
    title: string;
    content: string;
    subjectId?: string;
    chapterId?: string;
    description?: string | null;
    durationMinutes?: number | null;
    displayOrder?: number;
    accessTier?: string;
    slug?: string | null;
    metaTitle?: string | null;
    metaDescription?: string | null;
    ogImage?: string | null;
  };
  assetLinks: Array<{ id: string; vai_tro: string; ghi_chu?: string | null }>;
  keyPoints: LessonKeyPoint[];
}

export interface LineDiffRow {
  type: 'unchanged' | 'added' | 'removed';
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftText: string;
  rightText: string;
}

export interface FieldDiffRow {
  key: string;
  label: string;
  leftValue: string;
  rightValue: string;
  changed: boolean;
}

export interface AssetDiffRow {
  id: string;
  status: 'unchanged' | 'added' | 'removed' | 'changed';
  leftRole: string | null;
  rightRole: string | null;
  leftNote: string | null;
  rightNote: string | null;
}

export interface KeyPointDiffRow {
  id: string;
  status: 'unchanged' | 'added' | 'removed' | 'changed';
  left: LessonKeyPoint | null;
  right: LessonKeyPoint | null;
  changedFields: string[];
}

export interface RevisionDiffSummary {
  metadata: FieldDiffRow[];
  contentLines: LineDiffRow[];
  assets: AssetDiffRow[];
  keyPoints: KeyPointDiffRow[];
  stats: {
    metadataChanged: number;
    linesAdded: number;
    linesRemoved: number;
    assetsChanged: number;
    keyPointsChanged: number;
  };
}

/** LCS line-by-line diff cho nội dung Markdown + LaTeX. */
export function computeLineDiff(leftRaw: string, rightRaw: string): LineDiffRow[] {
  const left = (leftRaw ?? '').replace(/\r\n/g, '\n').split('\n');
  const right = (rightRaw ?? '').replace(/\r\n/g, '\n').split('\n');

  const n = left.length;
  const m = right.length;

  // Bảo vệ hiệu năng cho tài liệu cực lớn (>800 dòng): fallback theo prefix/suffix chung
  if (n * m > 640_000) {
    const rows: LineDiffRow[] = [];
    const maxLen = Math.max(n, m);
    for (let i = 0; i < maxLen; i += 1) {
      const l = i < n ? left[i] : null;
      const r = i < m ? right[i] : null;
      if (l !== null && r !== null && l === r) {
        rows.push({ type: 'unchanged', leftLineNumber: i + 1, rightLineNumber: i + 1, leftText: l, rightText: r });
      } else {
        if (l !== null) {
          rows.push({ type: 'removed', leftLineNumber: i + 1, rightLineNumber: null, leftText: l, rightText: '' });
        }
        if (r !== null) {
          rows.push({ type: 'added', leftLineNumber: null, rightLineNumber: i + 1, leftText: '', rightText: r });
        }
      }
    }
    return rows;
  }

  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (left[i] === right[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const rows: LineDiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (left[i] === right[j]) {
      rows.push({
        type: 'unchanged',
        leftLineNumber: i + 1,
        rightLineNumber: j + 1,
        leftText: left[i],
        rightText: right[j],
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({
        type: 'removed',
        leftLineNumber: i + 1,
        rightLineNumber: null,
        leftText: left[i],
        rightText: '',
      });
      i += 1;
    } else {
      rows.push({
        type: 'added',
        leftLineNumber: null,
        rightLineNumber: j + 1,
        leftText: '',
        rightText: right[j],
      });
      j += 1;
    }
  }
  while (i < n) {
    rows.push({ type: 'removed', leftLineNumber: i + 1, rightLineNumber: null, leftText: left[i], rightText: '' });
    i += 1;
  }
  while (j < m) {
    rows.push({ type: 'added', leftLineNumber: null, rightLineNumber: j + 1, leftText: '', rightText: right[j] });
    j += 1;
  }

  return rows;
}

const META_FIELDS: Array<{ key: keyof DiffSnapshot['document']; label: string }> = [
  { key: 'title', label: 'Tiêu đề bài giảng' },
  { key: 'subjectId', label: 'Môn học' },
  { key: 'chapterId', label: 'Chủ đề' },
  { key: 'accessTier', label: 'Gói truy cập' },
  { key: 'durationMinutes', label: 'Thời lượng (phút)' },
  { key: 'displayOrder', label: 'Thứ tự hiển thị' },
  { key: 'description', label: 'Mô tả ngắn' },
  { key: 'slug', label: 'SEO Slug' },
  { key: 'metaTitle', label: 'SEO Meta Title' },
  { key: 'metaDescription', label: 'SEO Meta Description' },
  { key: 'ogImage', label: 'SEO OG Image' },
];

const fmtMeta = (v: unknown): string => (v === null || v === undefined || v === '' ? '—' : String(v));

export function computeRevisionDiff(left: DiffSnapshot, right: DiffSnapshot): RevisionDiffSummary {
  const metadata: FieldDiffRow[] = META_FIELDS.map(({ key, label }) => {
    const lv = fmtMeta(left.document[key]);
    const rv = fmtMeta(right.document[key]);
    return { key, label, leftValue: lv, rightValue: rv, changed: lv !== rv };
  });

  const contentLines = computeLineDiff(left.document.content ?? '', right.document.content ?? '');

  // Asset links diff
  const leftAssetMap = new Map(left.assetLinks.map((a) => [a.id.toLowerCase(), a]));
  const rightAssetMap = new Map(right.assetLinks.map((a) => [a.id.toLowerCase(), a]));
  const allAssetIds = Array.from(new Set([...leftAssetMap.keys(), ...rightAssetMap.keys()]));
  const assets: AssetDiffRow[] = allAssetIds.map((id) => {
    const la = leftAssetMap.get(id) ?? null;
    const ra = rightAssetMap.get(id) ?? null;
    if (la && !ra) {
      return { id, status: 'removed', leftRole: la.vai_tro, rightRole: null, leftNote: la.ghi_chu ?? null, rightNote: null };
    }
    if (!la && ra) {
      return { id, status: 'added', leftRole: null, rightRole: ra.vai_tro, leftNote: null, rightNote: ra.ghi_chu ?? null };
    }
    const changed = la!.vai_tro !== ra!.vai_tro || (la!.ghi_chu ?? '') !== (ra!.ghi_chu ?? '');
    return {
      id,
      status: changed ? 'changed' : 'unchanged',
      leftRole: la!.vai_tro,
      rightRole: ra!.vai_tro,
      leftNote: la!.ghi_chu ?? null,
      rightNote: ra!.ghi_chu ?? null,
    };
  });

  // KeyPoints diff
  const leftKpMap = new Map((left.keyPoints ?? []).map((kp) => [kp.id, kp]));
  const rightKpMap = new Map((right.keyPoints ?? []).map((kp) => [kp.id, kp]));
  const allKpIds = Array.from(new Set([...leftKpMap.keys(), ...rightKpMap.keys()]));
  const keyPoints: KeyPointDiffRow[] = allKpIds.map((id) => {
    const lk = leftKpMap.get(id) ?? null;
    const rk = rightKpMap.get(id) ?? null;
    if (lk && !rk) {
      return { id, status: 'removed', left: lk, right: null, changedFields: ['Đã xóa'] };
    }
    if (!lk && rk) {
      return { id, status: 'added', left: null, right: rk, changedFields: ['Thêm mới'] };
    }
    const changedFields: string[] = [];
    if (lk!.title !== rk!.title) changedFields.push('Tiêu đề');
    if (lk!.category !== rk!.category) changedFields.push('Nhóm');
    if (lk!.content !== rk!.content) changedFields.push('Nội dung');
    if ((lk!.videoTimestampSec ?? 0) !== (rk!.videoTimestampSec ?? 0)) changedFields.push('Mốc video');
    if (JSON.stringify(lk!.formulas ?? []) !== JSON.stringify(rk!.formulas ?? [])) changedFields.push('Công thức');
    if (JSON.stringify(lk!.image ?? null) !== JSON.stringify(rk!.image ?? null)) changedFields.push('Ảnh minh họa');
    return {
      id,
      status: changedFields.length > 0 ? 'changed' : 'unchanged',
      left: lk,
      right: rk,
      changedFields,
    };
  });

  return {
    metadata,
    contentLines,
    assets,
    keyPoints,
    stats: {
      metadataChanged: metadata.filter((m) => m.changed).length,
      linesAdded: contentLines.filter((l) => l.type === 'added').length,
      linesRemoved: contentLines.filter((l) => l.type === 'removed').length,
      assetsChanged: assets.filter((a) => a.status !== 'unchanged').length,
      keyPointsChanged: keyPoints.filter((k) => k.status !== 'unchanged').length,
    },
  };
}
