import { request } from './http/apiClient';

export type CurriculumNodeStatus = 'draft' | 'published' | 'archived';

export interface CmsCourseNode {
  ma_khoa: string;
  ten_khoa: string;
  khoi_lop: number | null;
  trang_thai: CurriculumNodeStatus;
  mo_ta: string;
  thu_tu: number;
  subject_count?: number;
}

export interface CmsSubjectNode {
  ma_mon: string;
  ma_khoa: string;
  ten_mon: string;
  thu_tu: number;
  he_so_diem: number;
  la_mon_bat_buoc: boolean;
  trang_thai: CurriculumNodeStatus;
  topic_count?: number;
}

export interface CmsTopicNode {
  ma_chu_de: string;
  ma_mon: string;
  ten_chu_de: string;
  la_trong_tam: boolean;
  ma_chu_de_cha: string | null;
  khoi_lop: number | null;
  thu_tu: number;
  trang_thai: CurriculumNodeStatus;
  lesson_count?: number;
  question_count?: number;
}

export interface CurriculumTreeResponse {
  courses: CmsCourseNode[];
  subjects: CmsSubjectNode[];
  topics: CmsTopicNode[];
}

export interface ModerationCommentItem {
  id: string;
  lessonId: string;
  lessonTitle: string;
  topicId: string | null;
  topicTitle: string | null;
  subjectId: string | null;
  subjectName: string | null;
  userId: string;
  userName: string;
  userRole: string;
  content: string;
  parentId: string | null;
  likes: number;
  createdAt: string | null;
  deletedAt: string | null;
}

export interface ModerationCommentListResponse {
  items: ModerationCommentItem[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

const enc = (value: string) => encodeURIComponent(value);

export const curriculumTreeApi = {
  getTree: (signal?: AbortSignal) =>
    request<CurriculumTreeResponse>('/api/cms/curriculum/tree', { method: 'GET', signal, cache: 'no-store' }),

  createCourse: (body: {
    ma_khoa: string;
    ten_khoa: string;
    khoi_lop?: number | null;
    trang_thai?: CurriculumNodeStatus;
    mo_ta?: string;
    thu_tu?: number;
  }) =>
    request<{ item: CmsCourseNode }>('/api/cms/curriculum/courses', {
      method: 'POST',
      body,
    }),

  updateCourse: (
    id: string,
    body: {
      ten_khoa?: string;
      khoi_lop?: number | null;
      mo_ta?: string;
      thu_tu?: number;
    },
  ) =>
    request<{ item: CmsCourseNode }>(`/api/cms/curriculum/courses/${enc(id)}`, {
      method: 'PATCH',
      body,
    }),

  updateCourseStatus: (id: string, trang_thai: CurriculumNodeStatus) =>
    request<{ item: CmsCourseNode }>(`/api/cms/curriculum/courses/${enc(id)}/status`, {
      method: 'PATCH',
      body: { trang_thai },
    }),

  createSubject: (body: {
    ma_mon: string;
    ma_khoa: string;
    ten_mon: string;
    thu_tu?: number;
    he_so_diem?: number;
    la_mon_bat_buoc?: boolean;
    trang_thai?: CurriculumNodeStatus;
  }) =>
    request<{ item: CmsSubjectNode }>('/api/cms/curriculum/subjects', {
      method: 'POST',
      body,
    }),

  updateSubject: (
    id: string,
    body: {
      ma_khoa?: string;
      ten_mon?: string;
      thu_tu?: number;
      he_so_diem?: number;
      la_mon_bat_buoc?: boolean;
    },
  ) =>
    request<{ item: CmsSubjectNode }>(`/api/cms/curriculum/subjects/${enc(id)}`, {
      method: 'PATCH',
      body,
    }),

  updateSubjectStatus: (id: string, trang_thai: CurriculumNodeStatus) =>
    request<{ item: CmsSubjectNode }>(`/api/cms/curriculum/subjects/${enc(id)}/status`, {
      method: 'PATCH',
      body: { trang_thai },
    }),

  createTopic: (body: {
    ma_chu_de: string;
    ma_mon: string;
    ten_chu_de: string;
    ma_chu_de_cha?: string | null;
    la_trong_tam?: boolean;
    khoi_lop?: number | null;
    thu_tu?: number;
    trang_thai?: CurriculumNodeStatus;
  }) =>
    request<{ item: CmsTopicNode }>('/api/cms/curriculum/topics', {
      method: 'POST',
      body,
    }),

  updateTopic: (
    id: string,
    body: {
      ten_chu_de?: string;
      ma_chu_de_cha?: string | null;
      la_trong_tam?: boolean;
      khoi_lop?: number | null;
      thu_tu?: number;
    },
  ) =>
    request<{ item: CmsTopicNode }>(`/api/cms/curriculum/topics/${enc(id)}`, {
      method: 'PATCH',
      body,
    }),

  updateTopicStatus: (id: string, trang_thai: CurriculumNodeStatus) =>
    request<{ item: CmsTopicNode }>(`/api/cms/curriculum/topics/${enc(id)}/status`, {
      method: 'PATCH',
      body: { trang_thai },
    }),

  reorderTopics: (
    ma_mon: string,
    items: Array<{ ma_chu_de: string; thu_tu: number; ma_chu_de_cha?: string | null }>,
  ) =>
    request<CurriculumTreeResponse>('/api/cms/curriculum/topics/reorder', {
      method: 'POST',
      body: { ma_mon, items },
    }),

  listModerationComments: (
    params?: {
      subjectId?: string;
      lessonId?: string;
      q?: string;
      status?: 'active' | 'deleted' | 'all';
      page?: number;
      limit?: number;
    },
    signal?: AbortSignal,
  ) => {
    const qs = new URLSearchParams();
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    if (params?.lessonId) qs.set('lessonId', params.lessonId);
    if (params?.q) qs.set('q', params.q);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const qstr = qs.toString();
    return request<ModerationCommentListResponse>(
      `/api/curriculum/admin/comments${qstr ? `?${qstr}` : ''}`,
      { method: 'GET', signal, cache: 'no-store' },
    );
  },

  deleteComment: (lessonId: string, commentId: string) =>
    request<{ ok: boolean; deletedId: string }>(
      `/api/curriculum/admin/lessons/${enc(lessonId)}/comments/${enc(commentId)}`,
      { method: 'DELETE' },
    ),
};
