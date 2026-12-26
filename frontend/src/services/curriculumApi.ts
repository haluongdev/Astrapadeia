/**
 * Dịch vụ gọi API học liệu lớp 12 (`/api/curriculum/*`):
 * - Kiến thức trọng tâm & hình ảnh minh họa (đồng bộ QTND -> Học sinh)
 * - Bình luận bài giảng
 * - Ngân hàng câu hỏi bài giảng & sinh bộ đề luyện tập ngẫu nhiên 70% / 30%
 * - Bộ đề thi thật các năm
 */
import { createScopedClient } from "./http/apiClient";
import type { Exam, LessonComment, LessonKeyPoint, Question } from "../types";

const curriculum = createScopedClient("/api/curriculum");

export const curriculumApi = {
  getLessonKeyPoints: (lessonId: string, legacyOnly = false) =>
    curriculum.get<{ lessonId: string; items: LessonKeyPoint[]; version?: number }>(
      `/lessons/${encodeURIComponent(lessonId)}/key-points${legacyOnly ? "?legacyOnly=1" : ""}`,
    ),

  saveLessonKeyPoints: (
    lessonId: string,
    items: LessonKeyPoint[],
    expectedVersion?: number,
  ) =>
    curriculum.put<{
      lessonId: string;
      items: LessonKeyPoint[];
      version?: number;
      updatedAt: string;
    }>(`/admin/lessons/${encodeURIComponent(lessonId)}/key-points`, {
      items,
      ...(typeof expectedVersion === "number" ? { expectedVersion } : {}),
    }),

  listComments: (lessonId: string) =>
    curriculum.get<{ lessonId: string; items: LessonComment[] }>(
      `/lessons/${encodeURIComponent(lessonId)}/comments`,
    ),

  addComment: (lessonId: string, content: string, parentId?: string | null) =>
    curriculum.post<{ comment: LessonComment }>(
      `/lessons/${encodeURIComponent(lessonId)}/comments`,
      { content, parentId: parentId || null },
    ),

  deleteComment: (lessonId: string, commentId: string) =>
    curriculum.delete<{ ok: boolean; deletedId: string }>(
      `/admin/lessons/${encodeURIComponent(lessonId)}/comments/${encodeURIComponent(commentId)}`,
    ),

  getLessonQuestions: (lessonId: string) =>
    curriculum.get<{ lessonId: string; total: number; items: Question[] }>(
      `/lessons/${encodeURIComponent(lessonId)}/questions`,
    ),

  assemblePracticeSet7030: (params: {
    subjectId?: string;
    chapterId?: string;
    lessonId?: string;
    count?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.subjectId) qs.set("subjectId", params.subjectId);
    if (params.chapterId) qs.set("chapterId", params.chapterId);
    if (params.lessonId) qs.set("lessonId", params.lessonId);
    if (params.count) qs.set("count", String(params.count));
    return curriculum.get<{
      ratio: { lessonPercent: number; extendedPercent: number };
      requestedCount: number;
      lessonQuestionCount: number;
      extendedQuestionCount: number;
      items: Question[];
    }>(`/practice/assembled-set?${qs.toString()}`);
  },

  upsertQuestion: (question: Partial<Question>) =>
    curriculum.post<{ question: Question; totalQuestions: number }>(
      "/admin/questions",
      question,
    ),

  listPastNationalExams: (subjectId?: string) =>
    curriculum.get<{ items: Exam[]; total: number }>(
      `/exams/past-national${subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ""}`,
    ),
};
