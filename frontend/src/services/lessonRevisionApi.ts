import type { LessonKeyPoint } from '../types';
import { request } from './http/apiClient';
import type { AssetRole, CmsLesson } from './lessonCmsApi';

export type RevisionState = 'draft' | 'in_review' | 'scheduled' | 'published' | 'archived';

export type RevisionDocument = Pick<
  CmsLesson,
  | 'id'
  | 'title'
  | 'content'
  | 'subjectId'
  | 'chapterId'
  | 'description'
  | 'durationMinutes'
  | 'displayOrder'
  | 'accessTier'
  | 'slug'
  | 'metaTitle'
  | 'metaDescription'
  | 'ogImage'
>;

export type RevisionEdit = {
  document: RevisionDocument;
  keyPoints: LessonKeyPoint[];
  assetLinks: { id: string; vai_tro: AssetRole; ghi_chu: string | null }[];
};

export type LessonDraft = RevisionEdit & {
  id: string;
  version: number;
  baseVersion: number;
  updatedAt: string;
  state: RevisionState;
  scheduledPublishAt?: string | null;
};

export type DraftResponse = { draft: LessonDraft | null; publishedVersion: number };

export type RevisionHistoryItem = {
  id: string;
  state: 'published' | 'archived';
  published_version: number | null;
  updated_at: string;
};

export type RevisionCompareSnapshot = RevisionEdit & {
  id: string;
  label: string;
  state: string;
  version: number;
  updatedAt: string | null;
};

export type RevisionCompareResponse = {
  left: RevisionCompareSnapshot;
  right: RevisionCompareSnapshot;
  publishedVersion: number;
};

export const revisionRequest = <T = DraftResponse>(
  id: string,
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown,
) =>
  request<T>(`/api/cms/lessons/${encodeURIComponent(id)}/revisions/${path}`, {
    method,
    body,
    cache: 'no-store',
  });

export const compareLessonRevisions = (id: string, left: string, right: string) =>
  request<RevisionCompareResponse>(
    `/api/cms/lessons/${encodeURIComponent(id)}/revisions/compare`,
    {
      query: { left, right },
      cache: 'no-store',
    },
  );
