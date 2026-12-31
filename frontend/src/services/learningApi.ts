/**
 * LearningService — Frontend API client for the core learning domain modules
 * (Course, Lesson, Question Bank, Practice, Exam, Attempt, Grading, Progress, Analytics, Personalized Learning Path)
 * implemented in Nhóm 4 & Mock Exam Upgrade.
 */
import { request } from "./http/apiClient";
import type { PublicAuthConfig } from "./authApi";
import type { CmsAsset } from "./lessonCmsApi";
import type { LessonKeyPoint, UserExamAnswer } from "../types";

export type SubmittedAnswerPayload = Partial<UserExamAnswer> & {
  selectedOption?: string;
};

export interface ApiCourse {
  ma_khoa: string;
  ten_khoa: string;
  khoi_lop: number | null;
  trang_thai: string;
  mo_ta: string | null;
  thu_tu: number;
}

export interface ApiCourseEnrollment {
  ma_dang_ky: string;
  ma_tai_khoan: string;
  ma_khoa: string;
  ngay_dang_ky: string;
  trang_thai: string;
  ngay_het_han: string | null;
}

export interface ApiSubject {
  ma_mon: string;
  ma_khoa: string | null;
  ten_mon: string;
  thu_tu: number;
  he_so_diem: number | string;
  la_mon_bat_buoc: boolean;
}

export interface ApiTopic {
  ma_chu_de: string;
  ma_mon: string;
  ten_chu_de: string;
  la_trong_tam: boolean;
  ma_chu_de_cha: string | null;
  khoi_lop: number | null;
  thu_tu: number;
  trang_thai: string;
}

export interface ApiLesson {
  ma_bai_giang: string;
  ma_chu_de: string;
  ten_chu_de?: string;
  ma_mon?: string;
  khoi_lop?: number | null;
  tieu_de: string;
  mo_ta?: string | null;
  noi_dung: string;
  trang_thai: string;
  muc_truy_cap: "public" | "free" | "vip";
  assets?: CmsAsset[];
  published_key_points?: LessonKeyPoint[] | null;
  video_url?: string | null;
  video_watch_url?: string | null;
  playlist_url?: string | null;
  video_channel?: string | null;
  video_title?: string | null;
  source_document?: string | null;
  key_formulas?: string[];
  thoi_luong_phut: number | null;
  thu_tu: number;
  phien_ban: number;
  slug?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  og_image?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiLessonProgress {
  ma_tien_do: string;
  ma_tai_khoan: string;
  ma_bai_giang: string;
  da_hoan_thanh: boolean;
  lan_hoc_cuoi: string;
  la_yeu_thich: boolean;
  ghi_chu: string | null;
  tien_do_doc: number;
  so_lan_hoc: number;
}

export interface ApiQuestion {
  ma_cau_hoi: string;
  ma_chu_de: string;
  ten_chu_de?: string;
  ma_mon?: string;
  khoi_lop?: number | null;
  noi_dung: string;
  dinh_dang_cau: "nhieu_lua_chon" | "dung_sai" | "tra_loi_ngan";
  muc_do: "biet" | "hieu" | "van_dung";
  du_lieu_cau_hoi: Record<string, any>;
  dap_an_dung?: Record<string, any>;
  loi_giai?: string | null;
  huong_dan_cham?: string | null;
  the: string[];
  muc_truy_cap: "public" | "free" | "vip";
  phien_ban: number;
  phan_thi?: string;
  thu_tu_trong_de?: number;
  diem_toi_da?: number;
}

export interface ApiPracticeQuota {
  tier: "mien_phi" | "vip";
  isVip: boolean;
  dailyLimit: number | null;
  usedToday: number;
  remainingToday: number | null;
  mistakeBookLimit: number | null;
}

export interface ApiExamSection {
  id: number;
  ma_de: string;
  phan_thi: "phan_I" | "phan_II" | "phan_III";
  ten_phan: string;
  thu_tu: number;
  so_cau: number | null;
  thoi_gian_phut: number | null;
  thang_diem: number | string | null;
  diem_moi_cau: number | string | null;
  quy_tac_diem_dung_sai: Record<string, number> | null;
}

export interface ApiExam {
  ma_de: string;
  ma_mon: string;
  ten_mon?: string;
  tieu_de: string;
  loai_de: "kiem_tra_dau_vao" | "luyen_de" | "thi_thu" | "chuyen_de";
  thoi_gian_phut: number;
  trang_thai: string;
  ten_de?: string | null;
  thang_diem: number | string;
  nguong_dat: number | string;
  phien_ban: number;
  nam: number | null;
  nam_hoc?: number | null;
  so_lan_lam_toi_da: number | null;
  mo_luc?: string | null;
  dong_luc?: string | null;
  xao_tron_cau?: boolean;
  xao_tron_phuong_an?: boolean;
  hien_dap_an?: "sau_khi_nop" | "sau_khi_dong" | "khong_hien";
  muc_truy_cap: "public" | "free" | "vip";
  so_phan?: number;
  so_cau_thuc_te?: number;
  tong_so_cau?: number;
  tong_diem_toi_da?: number | string;
  so_cau_biet?: number;
  so_cau_hieu?: number;
  so_cau_van_dung?: number;
  muc_do_de?: "biet" | "hieu" | "van_dung" | "hon_hop";
  so_luot_thi?: number;
  slug?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  og_image?: string | null;
}

export interface ApiExamStudentStatus {
  completedAttempts: number;
  maxAttempts: number | null;
  remainingAttempts: number | null;
  hasOpenAttempt: boolean;
  openAttemptId: string | null;
  canStart: boolean;
  blockedReason: string | null;
  isVipAccount: boolean;
}

export interface ApiSubmissionResultItem {
  questionId: string;
  sectionId?: string;
  orderInExam?: number;
  topicId: string;
  topicName?: string;
  subjectId?: string | null;
  level: string;
  format: string;
  earnedScore: number;
  maxScore: number;
  isCorrect: boolean;
  isUnanswered: boolean;
  requiresManualGrading: boolean;
  propositionBreakdown: Record<string, boolean>;
  content?: string;
  questionData?: Record<string, any>;
  correctAnswer?: Record<string, any>;
  explanation?: string | null;
  userAnswer?: SubmittedAnswerPayload;
  userAnswerSummary?: string;
}

export interface ApiSubmissionResult {
  attemptId: string;
  examId?: string;
  examTitle?: string;
  subjectId?: string;
  subjectName?: string;
  shuffleOptions?: boolean;
  shuffleQuestions?: boolean;
  practiceId?: string | null;
  status: "da_cham" | "cho_cham";
  autoSubmitted?: boolean;
  alreadySubmitted?: boolean;
  startedAt?: string;
  submittedAt?: string;
  score: number;
  rawScore?: number;
  maxScore: number;
  rawMaxScore?: number;
  examScale?: number;
  passThreshold?: number;
  passed?: boolean;
  accuracyPercent?: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  durationSeconds: number;
  showSolutionsPolicy?: string;
  canShowSolutions?: boolean;
  sectionBreakdown?: Record<
    string,
    {
      sectionId: string;
      sectionName: string;
      earned: number;
      max: number;
      correct: number;
      total: number;
    }
  >;
  topicBreakdown: Record<
    string,
    {
      topicName?: string;
      earned: number;
      max: number;
      correct: number;
      total: number;
    }
  >;
  weakTopics?: Array<{
    topicId: string;
    topicName: string;
    earned: number;
    max: number;
    correct: number;
    total: number;
    accuracyPercent: number;
  }>;
  items: ApiSubmissionResultItem[];
  quota?: ApiPracticeQuota;
}

export interface ApiExamStatistics {
  examId: string;
  examTitle: string;
  unlocked: boolean;
  minimumRequiredAttempts: number;
  validAttemptsCount: number;
  remainingToUnlock: number;
  message: string | null;
  summary: {
    averageScore: number;
    medianScore: number;
    highestScore: number;
    lowestScore: number;
    validAttemptsCount: number;
    passCount: number;
    passRatePercent: number;
  } | null;
  distribution: Array<{
    bucketIndex: number;
    label: string;
    minScore: number;
    maxScore: number;
    count: number;
    percentage: number;
  }> | null;
  scoreRanges?: Array<{
    id: string;
    label: string;
    min: number;
    max: number;
    count: number;
    percentage: number;
  }>;
  myRanking: {
    attemptId: string;
    score: number;
    durationSeconds: number | null;
    rank: number;
    totalAttempts: number;
    percentileLessOrEqual: number;
    bucketIndex: number;
  } | null;
}

export interface ApiExamLeaderboard {
  examId: string;
  examTitle: string;
  unlocked: boolean;
  minimumRequiredAttempts: number;
  validAttemptsCount: number;
  message: string | null;
  entries: Array<{
    rank: number;
    orderIndex: number;
    displayLabel: string;
    isCurrentUser: boolean;
    score: number;
    correctCount: number;
    durationSeconds: number;
    submittedAt: string | null;
  }>;
  myRanking: ApiExamStatistics["myRanking"];
}

export interface ApiMistakeRow {
  id: number;
  ma_tai_khoan: string;
  ma_cau_hoi: string;
  ma_bai_lam: string | null;
  so_lan_sai: number;
  da_khac_phuc: boolean;
  streak_khac_phuc?: number;
  lan_on_tiep_theo?: string | null;
  srs_status?: "urgent" | "consolidating" | "mastered";
  is_due?: boolean;
  lan_sai_cuoi: string;
  noi_dung: string;
  ma_chu_de: string;
  ten_chu_de: string;
  ma_mon: string;
  ten_mon?: string;
  dinh_dang_cau: "nhieu_lua_chon" | "dung_sai" | "tra_loi_ngan";
  muc_do: "biet" | "hieu" | "van_dung";
  du_lieu_cau_hoi?: Record<string, any>;
  dap_an_dung?: Record<string, any>;
  loi_giai?: string | null;
  dap_an_da_luu?: SubmittedAnswerPayload | null;
  userLastAnswerSummary?: string;
}

export interface ApiPlacementQuestionsResponse {
  subjectId: string;
  subjectName: string;
  isVip: boolean;
  total: number;
  items: ApiQuestion[];
}

export interface ApiPlacementGradeItem {
  questionId: string;
  topicId: string;
  topicName: string;
  level: "nhan_biet" | "thong_hieu" | "van_dung" | "van_dung_cao";
  isCorrect: boolean;
  isUnanswered: boolean;
  selectedOptionIndex: number | null;
  correctOptionIndex: number | null;
  explanation: string;
}

export interface ApiPlacementGradeResponse {
  subjectId: string;
  subjectName: string;
  completedAt: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score10: number;
  abilityLevel: "co_ban" | "trung_binh" | "kha" | "gioi";
  levelBreakdown: {
    nhan_biet: { total: number; correct: number };
    thong_hieu: { total: number; correct: number };
    van_dung: { total: number; correct: number };
    van_dung_cao: { total: number; correct: number };
  };
  weakTopics: string[];
  strongTopics: string[];
  aiRoadmapSummary: string;
  recommendedSteps: string[];
  items: ApiPlacementGradeItem[];
}

export const learningApi = {
  getPublicRuntimeConfig: () =>
    request<PublicAuthConfig>("/api/auth/config", {
      skipUnauthorizedHandler: true,
      cache: "no-store",
    }),

  recordProgressActivity: (
    type:
      | "xem_bai_giang"
      | "luyen_tap"
      | "thi_thu"
      | "kiem_tra_dau_vao"
      | "hoi_ai",
    durationSeconds = 0,
  ) =>
    request<{ ok: boolean }>("/api/progress/activity", {
      method: "POST",
      body: { type, durationSeconds },
    }),
  // Phase 1: Course & Lesson
  getCatalog: (params?: {
    grade?: number;
    courseId?: string;
    subjectId?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.grade) qs.set("grade", String(params.grade));
    if (params?.courseId) qs.set("courseId", params.courseId);
    if (params?.subjectId) qs.set("subjectId", params.subjectId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{
      courses: ApiCourse[];
      subjects: ApiSubject[];
      topics: ApiTopic[];
      enrollments: ApiCourseEnrollment[];
    }>(`/api/courses/catalog${suffix}`);
  },

  enrollCourse: (courseId: string) =>
    request<{ ok: boolean; enrollment: unknown }>(
      `/api/courses/${encodeURIComponent(courseId)}/enroll`,
      {
        method: "POST",
        body: { courseId },
      },
    ),

  listLessons: (params?: {
    subjectId?: string;
    topicId?: string;
    grade?: number;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.subjectId) qs.set("subjectId", params.subjectId);
    if (params?.topicId) qs.set("topicId", params.topicId);
    if (params?.grade) qs.set("grade", String(params.grade));
    if (params?.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ items: ApiLesson[]; progress: ApiLessonProgress[] }>(
      `/api/lessons${suffix}`,
    );
  },

  getContinueLearning: () =>
    request<{ lesson: (ApiLesson & ApiLessonProgress) | null }>(
      "/api/lessons/continue",
    ),

  getLessonDetail: (
    lessonId: string,
    options?: { signal?: AbortSignal; includeKeyPoints?: boolean },
  ) =>
    request<{ lesson: ApiLesson; progress: ApiLessonProgress | null }>(
      `/api/lessons/${encodeURIComponent(lessonId)}${options?.includeKeyPoints ? "?includeKeyPoints=1" : ""}`,
      {
        signal: options?.signal,
        cache: options?.includeKeyPoints ? "no-store" : undefined,
      },
    ),

  saveLessonProgress: (
    lessonId: string,
    body: {
      completed?: boolean;
      progressPercent?: number;
      favorite?: boolean;
      note?: string | null;
    },
  ) =>
    request<{ ok: boolean; progress: ApiLessonProgress }>(
      `/api/lessons/${encodeURIComponent(lessonId)}/progress`,
      { method: "POST", body },
    ),

  // Phase 2: Question Bank & Practice
  listQuestions: (params?: {
    subjectId?: string;
    topicId?: string;
    format?: string;
    level?: string;
    limit?: number;
    includeAnswers?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.subjectId) qs.set("subjectId", params.subjectId);
    if (params?.topicId) qs.set("topicId", params.topicId);
    if (params?.format) qs.set("format", params.format);
    if (params?.level) qs.set("level", params.level);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.includeAnswers) qs.set("includeAnswers", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ items: ApiQuestion[] }>(`/api/questions${suffix}`);
  },

  getPracticeQuota: () => request<ApiPracticeQuota>("/api/practice/quota"),

  getActivePracticeSession: () =>
    request<{
      active: boolean;
      recovered?: boolean;
      attemptId?: string;
      practice?: any;
      startedAt?: string;
      elapsedSeconds?: number;
      status?: string;
      savedAnswers?: Record<string, SubmittedAnswerPayload>;
      questions?: ApiQuestion[];
      quota: ApiPracticeQuota;
    }>("/api/practice/sessions/active"),

  abandonPracticeSession: (attemptId?: string) =>
    request<{ ok: boolean; abandonedCount: number; quota: ApiPracticeQuota }>(
      attemptId
        ? `/api/practice/sessions/${encodeURIComponent(attemptId)}`
        : "/api/practice/sessions/active",
      { method: "DELETE" },
    ),

  startPracticeSession: (body: {
    practiceId?: string;
    topicId?: string;
    subjectId?: string;
    level?: string;
    levels?: string[];
    format?: string;
    formats?: string[];
    questionCount?: number;
    studyMode?: boolean;
    questionIds?: string[];
    retryMistakes?: boolean;
    forceNew?: boolean;
  }) =>
    request<{
      recovered?: boolean;
      attemptId: string;
      practice: any;
      startedAt: string;
      elapsedSeconds?: number;
      status: string;
      savedAnswers?: Record<string, SubmittedAnswerPayload>;
      questions: ApiQuestion[];
      quota?: ApiPracticeQuota;
    }>("/api/practice/sessions", { method: "POST", body }),

  savePracticeAnswers: (
    attemptId: string,
    answers: Record<string, SubmittedAnswerPayload>,
  ) =>
    request<{
      ok: boolean;
      attemptId: string;
      savedCount: number;
      savedAt?: string;
      savedAnswers?: Record<string, SubmittedAnswerPayload>;
    }>(`/api/practice/sessions/${encodeURIComponent(attemptId)}/answers`, {
      method: "PATCH",
      body: { answers },
    }),

  submitPracticeSession: (
    attemptId: string,
    answers?: Record<string, SubmittedAnswerPayload>,
  ) =>
    request<ApiSubmissionResult>(
      `/api/practice/sessions/${encodeURIComponent(attemptId)}/submit`,
      { method: "POST", body: { answers: answers ?? {} } },
    ),

  listMistakes: (includeResolved = true) =>
    request<{ items: ApiMistakeRow[]; quota?: ApiPracticeQuota }>(
      `/api/practice/mistakes?includeResolved=${includeResolved}`,
    ),

  resolveMistake: (questionId: string) =>
    request<{ ok: boolean; resolved: boolean }>(
      `/api/practice/mistakes/${encodeURIComponent(questionId)}/resolve`,
      { method: "POST", body: {} },
    ),

  // Placement Assessment (#14): 100% PostgreSQL real questions + server-side grading
  getPlacementQuestions: (
    subjectId: string,
    options?: { limit?: number; signal?: AbortSignal },
  ) => {
    const qs = new URLSearchParams();
    qs.set("subjectId", subjectId);
    if (options?.limit) qs.set("limit", String(options.limit));
    return request<ApiPlacementQuestionsResponse>(
      `/api/practice/placement/questions?${qs.toString()}`,
      { signal: options?.signal, cache: "no-store" },
    );
  },

  gradePlacement: (body: {
    subjectId: string;
    questionIds: string[];
    answers: Record<string, number | null>;
  }) =>
    request<ApiPlacementGradeResponse>("/api/practice/placement/grade", {
      method: "POST",
      body,
    }),

  // Phase 4: Public Guest Trial (PostgreSQL `public` questions only, server-side graded)
  getPublicTrialQuestions: (params?: { limit?: number; subjectId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.subjectId && params.subjectId !== "all")
      qs.set("subjectId", params.subjectId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ items: ApiQuestion[]; total: number }>(
      `/api/questions/public-trial${suffix}`,
    );
  },

  gradePublicTrialAnswers: (answers: Record<string, number | null>) =>
    request<{
      total: number;
      correctCount: number;
      items: Array<{
        questionId: string;
        isCorrect: boolean;
        selectedOptionIndex: number | null;
        correctOptionIndex: number | null;
        explanation: string;
      }>;
    }>("/api/questions/public-trial/grade", {
      method: "POST",
      body: { answers },
    }),

  // Phase 3: Exam, Attempt & Grading
  listExams: (params?: {
    subjectId?: string;
    examType?: string;
    year?: number | string;
    difficulty?: string;
    search?: string;
    accessTier?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.subjectId && params.subjectId !== "all")
      qs.set("subjectId", params.subjectId);
    if (params?.examType && params.examType !== "all")
      qs.set("examType", params.examType);
    if (params?.year && params.year !== "all")
      qs.set("year", String(params.year));
    if (params?.difficulty && params.difficulty !== "all")
      qs.set("difficulty", params.difficulty);
    if (params?.search && params.search.trim())
      qs.set("search", params.search.trim());
    if (params?.accessTier && params.accessTier !== "all")
      qs.set("accessTier", params.accessTier);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{
      items: ApiExam[];
      total?: number;
      page?: number;
      pageSize?: number;
      serverNow?: string;
    }>(`/api/exams${suffix}`);
  },

  getExamDetail: (examId: string) =>
    request<{
      exam: ApiExam;
      sections: ApiExamSection[];
      studentStatus: ApiExamStudentStatus | null;
      serverNow: string;
    }>(`/api/exams/${encodeURIComponent(examId)}`),

  getActiveExamSession: (examId?: string) => {
    const suffix = examId ? `?examId=${encodeURIComponent(examId)}` : "";
    return request<{
      active: boolean;
      recovered?: boolean;
      attemptId?: string;
      exam?: ApiExam;
      sections?: ApiExamSection[];
      startedAt?: string;
      deadlineAt?: string | null;
      serverNow: string;
      remainingSeconds?: number;
      savedAnswers?: Record<string, SubmittedAnswerPayload>;
      questions?: ApiQuestion[];
    }>(`/api/exams/sessions/active${suffix}`);
  },

  startOrRecoverExam: (examId: string) =>
    request<{
      recovered: boolean;
      attemptId: string;
      exam: ApiExam;
      sections: ApiExamSection[];
      startedAt: string;
      deadlineAt: string | null;
      serverNow: string;
      remainingSeconds: number;
      savedAnswers: Record<string, SubmittedAnswerPayload>;
      questions: ApiQuestion[];
    }>(`/api/exams/${encodeURIComponent(examId)}/start`, {
      method: "POST",
      body: { examId },
    }),

  submitExamAttempt: (
    attemptId: string,
    answers?: Record<string, SubmittedAnswerPayload>,
  ) =>
    request<ApiSubmissionResult>(
      `/api/exams/attempts/${encodeURIComponent(attemptId)}/submit`,
      {
        method: "POST",
        body: { answers: answers ?? {} },
      },
    ),

  getExamAttemptResult: (attemptId: string) =>
    request<ApiSubmissionResult>(
      `/api/exams/attempts/${encodeURIComponent(attemptId)}/result`,
    ),

  getExamStatistics: (examId: string, attemptId?: string) => {
    const suffix = attemptId
      ? `?attemptId=${encodeURIComponent(attemptId)}`
      : "";
    return request<ApiExamStatistics>(
      `/api/exams/${encodeURIComponent(examId)}/statistics${suffix}`,
    );
  },

  getExamLeaderboard: (examId: string) =>
    request<ApiExamLeaderboard>(
      `/api/exams/${encodeURIComponent(examId)}/leaderboard`,
    ),

  listMyAttempts: () =>
    request<{ items: any[]; serverNow?: string }>("/api/attempts"),

  getAttemptDetail: (attemptId: string) =>
    request<{
      attempt: any;
      answers: any[];
      serverNow?: string;
      remainingSeconds?: number;
      canShowSolutions?: boolean;
    }>(`/api/attempts/${encodeURIComponent(attemptId)}`),

  saveAttemptAnswers: (
    attemptId: string,
    answers: Record<string, SubmittedAnswerPayload>,
  ) =>
    request<{
      ok: boolean;
      attemptId: string;
      savedCount: number;
      savedAt?: string;
      serverNow?: string;
      remainingSeconds?: number | null;
      savedAnswers?: Record<string, SubmittedAnswerPayload>;
    }>(`/api/attempts/${encodeURIComponent(attemptId)}/answers`, {
      method: "PATCH",
      body: { answers },
    }),

  // Phase 4: Progress & Analytics
  getProgressDashboard: (subjectId?: string) => {
    const suffix = subjectId
      ? `?subjectId=${encodeURIComponent(subjectId)}`
      : "";
    return request<{
      overview: {
        lessonsCompleted: number;
        lessonsStarted: number;
        totalAttempts: number;
        examAttempts: number;
        practiceAttempts: number;
        averageScore: number | null;
        totalQuestionsAnswered?: number;
        totalCorrectAnswers: number;
        totalWrongAnswers: number;
        totalUnansweredAnswers?: number;
        openMistakes: number;
        resolvedMistakes: number;
        subjectBreakdown?: Array<{
          subjectId: string;
          subjectName: string;
          attemptCount: number;
          averageScore: number | null;
          totalCorrect: number;
          totalWrong: number;
          totalUnanswered: number;
        }>;
        recentActivities: any[];
      };
      topics: any[];
      weakTopics: any[];
    }>(`/api/progress/dashboard${suffix}`);
  },

  getAnalytics: (subjectId?: string) => {
    const suffix = subjectId
      ? `?subjectId=${encodeURIComponent(subjectId)}`
      : "";
    return request<{
      timeline: any[];
      cognitiveBreakdown: any[];
      topicMastery: any[];
      weakTopics: any[];
    }>(`/api/analytics${suffix}`);
  },

  // Phase 5: Personalized Learning Path
  getRoadmap: () =>
    request<{
      profile: any;
      roadmap: any;
      stages: any[];
      tasks: any[];
    }>("/api/personalized-learning/roadmap"),

  generateRoadmap: (body: {
    grade?: 10 | 11 | 12;
    targetExamDate?: string;
    dailyStudyMinutes?: number;
    allowAiPersonalization?: boolean;
    subjectGoals?: Array<{
      subjectId: string;
      targetScore: number;
      isGraduationSubject: boolean;
      priority: 1 | 2 | 3;
    }>;
  }) =>
    request<{
      profile: any;
      roadmap: any;
      stages: any[];
      tasks: any[];
    }>("/api/personalized-learning/roadmap", { method: "POST", body }),

  updateRoadmapTaskStatus: (
    taskId: string,
    status: "chua_lam" | "hoan_thanh" | "bo_qua",
  ) =>
    request<{ ok: boolean; task: any }>(
      `/api/personalized-learning/tasks/${encodeURIComponent(taskId)}`,
      { method: "PATCH", body: { status } },
    ),
};
