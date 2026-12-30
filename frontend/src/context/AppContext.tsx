import React, { createContext, useCallback, useContext, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { authApi, type ApiUser } from '../services/authApi';
import { ApiError, isForbidden, isUnauthorized } from '../services/http/apiClient';
import {
  canPersistUserScopedState,
  createGenerationGuard,
  loadLearningResource,
  normalizeServerSubjectId,
} from '../utils/loadLearningResource';
import {
  DEFAULT_SYSTEM_LIMITS,
  mapServerTransactionToUi,
  type ApiStudentTransactionRow,
} from '../utils/studentPhase2Helpers';
import { mergeDynamicLimitsIntoSystemConfig } from '../utils/qtvPhase2Helpers';
import {
  GAMIFICATION_SCOPED_KEYS,
  type FeedbackContext,
} from '../utils/studentPhase3Helpers';
import {
  sanitizeAuthRedirectTarget,
  type AuthRedirectTarget,
} from '../utils/studentPhase4Helpers';
import {
  createEmptyWeeklyPlan,
  shouldResetTransientLearningRam,
} from '../utils/studentQtvSyncBatch3Helpers';
import { hasActivePermission } from '../routes/screenRegistry';
import {
  clearActiveSession,
  findAccountByIdentifier,
  getStoredAccounts,
  loginWithGoogleLocal,
  loginWithPasswordLocal,
  registerAccountLocal,
  registerWithGoogleLocal,
  resendOtpLocal,
  syncProfileToLocalStore,
  toUserProfile,
  verifyActivationOtpLocal,
  type GoogleAccountInput,
  type PendingOtpRecord,
} from '../services/localAuthStore';
import { markUserNeedsInitialPlacement, loadUserPlacement } from '../services/studyPreferencesStore';
import { preApi } from '../services/preApi';
import { learningApi } from '../services/learningApi';
import { aiApi } from '../services/aiApi';
import { feedbackApi } from '../services/adminApi';
import {
  useServerSession,
  resolveServerVipStatus,
  canInitiateStudentVipCheckout,
} from './session/useServerSession';
import { loadJson, loadUserScopedData, saveJson, saveUserScopedData, STORAGE_KEYS } from './persistence/localStore';
import {
  UserProfile,
  UserRole,
  VIPTier,
  Subject,
  Chapter,
  Lesson,
  Question,
  Exam,
  ExamSubmission,
  MistakeItem,
  WeakTopic,
  WeeklyStudyPlan,
  RAGDocument,
  AIChatMessage,
  Transaction,
  AuditLog,
  FeedbackReport,
  UserGameStats,
  GameQuest,
  PlanetStage,
  CelestialPassReward,
  LeaderboardEntry,
  RankTier,
  ScreenId
} from '../types';
import { getScreenMetadata } from '../routes/screenRegistry';
import { screenFromLocation, hashForScreen } from '../routes/navigation';
import {
  INITIAL_USERS,
  INITIAL_SUBJECTS,
  INITIAL_CHAPTERS,
  INITIAL_LESSONS,
  INITIAL_QUESTIONS,
  INITIAL_EXAMS,
  INITIAL_RAG_DOCS,
  INITIAL_TRANSACTIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_FEEDBACKS,
  INITIAL_GAME_STATS,
  INITIAL_GAME_QUESTS,
  INITIAL_PLANET_STAGES,
  INITIAL_CELESTIAL_PASS_REWARDS,
  INITIAL_LEADERBOARD,
  MOCK_PAYMENT_CONFIG,
  RANK_TIER_CONFIG
} from '../data/mockData';

interface SystemConfig {
  minPasswordLength: number;
  sessionTimeoutMinutes: number;
  allowRegistration: boolean;
  enableAI: boolean;
  enableVIPSale: boolean;
  maxFreePracticeDaily: number;
  maxFreeMistakeBookLimit: number;
  maxFreeAIQueriesDaily: number;
  maxVIPAIQueriesDaily: number;
}

interface AppContextType {
  currentUser: UserProfile;
  switchRole: (role: UserRole, vip?: VIPTier) => void;
  users: UserProfile[];
  subjects: Subject[];
  chapters: Chapter[];
  lessons: Lesson[];
  questions: Question[];
  exams: Exam[];
  ragDocs: RAGDocument[];
  completedLessonIds: string[];
  favoriteLessonIds: string[];
  lessonNotes: Record<string, string>;
  mistakeItems: MistakeItem[];
  examSubmissions: ExamSubmission[];
  weakTopics: WeakTopic[];
  weeklyPlan: WeeklyStudyPlan;
  aiMessages: AIChatMessage[];
  aiDailyUsage: number;
  maxAIDailyUsage: number;
  transactions: Transaction[];
  auditLogs: AuditLog[];
  feedbacks: FeedbackReport[];
  systemConfig: SystemConfig;
  activeNavTab: string;
  setActiveNavTab: (tab: string) => void;
  activeScreenId: ScreenId;
  navigateTo: (screenId: ScreenId, params?: Record<string, any>) => void;
  screenParams: Record<string, any>;
  authRedirectTarget: AuthRedirectTarget | null;
  setAuthRedirectTarget: (target: AuthRedirectTarget | null) => void;
  consumeAuthRedirectTarget: () => AuthRedirectTarget | null;
  isSidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  isSearchPaletteOpen: boolean;
  setSearchPaletteOpen: (open: boolean) => void;
  activeLessonId: string | null;
  setActiveLessonId: (id: string | null) => void;
  activeExamId: string | null;
  setActiveExamId: (id: string | null) => void;

  // Gamification & Ranked Arena
  userGameStats: UserGameStats;
  gameQuests: GameQuest[];
  planetStages: PlanetStage[];
  celestialPassRewards: CelestialPassReward[];
  leaderboard: LeaderboardEntry[];
  claimQuestReward: (questId: string) => void;
  claimDailyEnergyChest: (chestPercent: number) => void;
  completePlanetStage: (stageId: string, stars: number, earnedCP: number) => void;
  claimPassReward: (level: number, isVip: boolean) => void;
  recordRankedMatchResult: (won: boolean, lpDelta: number, earnedCP: number, matchQuestions?: number) => void;
  createPendingQRTransaction: (planId: string, method: 'vietqr' | 'momo' | 'zalopay' | 'vnpay', coupon?: string) => Promise<Transaction>;
  simulateScanAndPay: (transactionId: string) => Promise<boolean>;
  refreshTransactions: () => Promise<void>;
  approveTransaction: (transactionId: string) => void;
  rejectTransaction: (transactionId: string) => void;

  // Authentication & Pending Registration
  pendingRegistration: {
    name: string;
    email: string;
    grade: 10 | 11 | 12;
    school?: string;
    province?: string;
    phone?: string;
    deliveryMode?: 'gmail_sent' | 'local_preview';
    deliveryMessage?: string;
    devOtp?: string;
  } | null;
  setPendingRegistration: (data: any) => void;
  completeRegistrationWithOtp: (otp: string) => Promise<{ success: boolean; message: string; user?: UserProfile; needsLogin?: boolean }>;
  registerWithEmailOtp: (params: {
    fullName: string;
    email: string;
    grade: 10 | 11 | 12;
    password: string;
    phone?: string;
  }) => Promise<{
    success: boolean;
    message: string;
    deliveryMode?: 'gmail_sent' | 'local_preview';
    deliveryMessage?: string;
    devOtp?: string;
    otpRecord?: PendingOtpRecord;
  }>;
  verifyRegistrationOtp: (email: string, otp: string) => Promise<{ success: boolean; message: string; user?: UserProfile; needsLogin?: boolean }>;
  resendRegistrationOtp: (email: string) => Promise<{
    success: boolean;
    message: string;
    deliveryMode?: 'gmail_sent' | 'local_preview';
    deliveryMessage?: string;
    devOtp?: string;
    otpRecord?: PendingOtpRecord;
  }>;
  registerWithGoogle: (input: GoogleAccountInput) => { success: boolean; message: string; targetScreen?: ScreenId; user?: UserProfile };
  loginWithGoogle: (input: GoogleAccountInput) => { success: boolean; message: string; targetScreen?: ScreenId; user?: UserProfile; notRegistered?: boolean };
  loginWithCredentials: (identifier: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; message: string; targetScreen?: ScreenId; user?: UserProfile; needsOtp?: boolean; pendingEmail?: string }>;

  // Active Session Persistence (Requirement 5)
  activeExamSession: any;
  setActiveExamSession: (session: any) => void;
  clearActiveExamSession: () => void;
  activePracticeSession: any;
  setActivePracticeSession: (session: any) => void;
  clearActivePracticeSession: () => void;

  // Actions
  toggleLessonCompleted: (lessonId: string) => void;
  toggleLessonFavorite: (lessonId: string) => void;
  saveLessonNote: (lessonId: string, note: string) => void;
  submitExamOrPractice: (submission: ExamSubmission) => void;
  resolveMistake: (mistakeId: string) => void;
  refreshLearningState: () => Promise<void>;
  learningSyncStatus: 'idle' | 'loading' | 'ready' | 'error';
  cmsRevision: number;
  notifyCmsContentChanged: () => void;
  sendAIMessage: (text: string, contextQuestion?: Question) => Promise<void>;
  syncAiQuota: (usedToday: number, dailyLimit?: number) => void;
  rateAIMessage: (messageId: string, feedback: 'helpful' | 'not_helpful', serverMessageId?: number) => Promise<boolean>;
  reportAIMessage: (messageId: string, serverMessageId?: number, reason?: string) => Promise<boolean>;
  clearAIChat: () => void;
  purchaseVIP: (planId: string, method: 'vnpay' | 'momo' | 'zalopay' | 'vietqr', coupon?: string) => Promise<boolean>;
  updateProfile: (updates: Partial<UserProfile>) => void;
  toggleTaskCompletion: (taskId: string) => void;
  updateStudyHours: (hours: number) => void;

  // QTND actions
  addOrUpdateLesson: (lesson: Lesson) => void;
  addOrUpdateQuestion: (question: Question) => void;
  deleteQuestion: (questionId: string) => void;
  addOrUpdateExam: (exam: Exam) => void;
  uploadRAGDoc: (doc: Partial<RAGDocument>) => void;
  toggleRAGDocStatus: (id: string, status: 'approved' | 'revoked') => void;
  regradeExam: (submissionId: string, newScore: number, reason: string) => void;
  replyFeedback: (id: string, response: string) => void;

  // QTV actions
  lockUnlockUser: (userId: string, reason: string) => void;
  resetUserPassword: (userId: string) => void;
  deleteUser: (userId: string) => void;
  updateSystemConfig: (updates: Partial<SystemConfig>) => void;
  addAuditLog: (action: string, target: string, details: string) => void;
  submitFeedback: (
    type: 'question_error' | 'lesson_error' | 'general',
    content: string,
    relatedId?: string,
    extra?: { questionId?: string; lessonId?: string; examId?: string }
  ) => Promise<{ ok: boolean; error?: string; status?: number }>;
  feedbackModalOpen: boolean;
  feedbackModalContext: FeedbackContext | null;
  openFeedbackModal: (context?: FeedbackContext) => void;
  closeFeedbackModal: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const FREE_USER_SEEDS = {
  completedLessons: ['BG_TOAN_KSHS_01'],
  favoriteLessons: ['BG_TOAN_KSHS_02'],
  lessonNotes: { 'BG_TOAN_KSHS_01': 'Nhớ chú ý điều kiện dấu bằng xảy ra tại hữu hạn điểm.' },
  mistakes: [
    {
      id: 'mistake-free-1',
      questionId: 'q-toan-04',
      subjectId: 'toan',
      topic: 'Khảo sát hàm phân thức hữu tỉ',
      failedCount: 2,
      lastFailedAt: 'Hôm qua, 21:15',
      resolved: false,
      userLastAnswer: 'Chọn đồng biến trên R'
    }
  ],
  submissions: [
    {
      id: 'sub-demo-free-001',
      examId: 'exam-thpt-toan-2025',
      examTitle: 'Đề Thi Thử Tốt Nghiệp THPT 2025 Môn Toán',
      subjectId: 'toan',
      userId: 'user-student-free',
      startedAt: '2026-03-14T09:00:00Z',
      submittedAt: '2026-03-14T10:15:20Z',
      durationSeconds: 4520,
      score: 7.25,
      maxScore: 10,
      correctCount: 4,
      wrongCount: 1,
      unansweredCount: 0,
      answers: {},
      partScores: { p1: 2.25, p2: 2.5, p3: 2.5 },
      topicBreakdown: {
        'Tính đơn điệu hàm số': { total: 1, correct: 1 },
        'Khảo sát hàm phân thức hữu tỉ': { total: 1, correct: 0 }
      }
    }
  ]
};

const VIP_USER_SEEDS = {
  completedLessons: ['BG_TOAN_KSHS_01', 'BG_TOAN_KSHS_02', 'BG_LI_NH_01', 'BG_LI_NH_02'],
  favoriteLessons: ['BG_TOAN_KSHS_01', 'BG_TOAN_OXYZ_01'],
  lessonNotes: {
    'BG_TOAN_KSHS_02': 'Công thức toạ độ hình chiếu vuông góc lên trục và mặt phẳng Oxyz.',
    'BG_LI_NH_01': 'Định luật I nhiệt động lực học: Delta U = Q + A.'
  },
  mistakes: [],
  submissions: [
    {
      id: 'sub-demo-vip-001',
      examId: 'exam-thpt-toan-2025',
      examTitle: 'Đề Thi Thử Tốt Nghiệp THPT 2025 Môn Toán',
      subjectId: 'toan',
      userId: 'user-student-vip',
      startedAt: '2026-04-02T14:00:00Z',
      submittedAt: '2026-04-02T15:25:00Z',
      durationSeconds: 5100,
      score: 9.5,
      maxScore: 10,
      correctCount: 5,
      wrongCount: 0,
      unansweredCount: 0,
      answers: {},
      partScores: { p1: 3.0, p2: 3.5, p3: 3.0 },
      topicBreakdown: {
        'Tính đơn điệu hàm số': { total: 1, correct: 1 },
        'Khảo sát hàm phân thức hữu tỉ': { total: 1, correct: 1 }
      }
    }
  ]
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Current user & role
  const makeGuest = (): UserProfile => ({
    ...INITIAL_USERS[0],
    id: 'guest',
    role: 'guest',
    roles: ['guest'],
    permissions: [],
    name: 'Khách Tham Quan',
    email: 'guest@scholyx.vn',
    vipTier: 'free',
    status: 'active',
  });
  const fromApiUser = (u: ApiUser): UserProfile => {
    const serverVip = resolveServerVipStatus(u);
    return {
      ...INITIAL_USERS[0],
      id: u.id,
      name: u.fullName || 'Học sinh Astrapeidia',
      email: u.email || '',
      phone: u.phone || undefined,
      grade: u.grade || 12,
      role: u.role,
      roles: Array.isArray(u.roles) ? u.roles : [u.role],
      permissions: Array.isArray(u.permissions) ? u.permissions : undefined,
      vipTier: serverVip.vipTier,
      vipExpiresAt: serverVip.vipExpiresAt,
      status: u.status || 'active',
    };
  };
  // Giữ mật khẩu tạm CHỈ trong React memory để tự đăng nhập ngay sau khi kích hoạt OTP (tuyệt đối không lưu localStorage/sessionStorage)
  const pendingRegistrationPasswordRef = useRef<string | null>(null);
  // SCHOLYX_REAL_LOGIN_V1: never trust saved localStorage as authentication.
  const [currentUser, setCurrentUser] = useState<UserProfile>(makeGuest);

  const [users, setUsers] = useState<UserProfile[]>(() => loadJson(STORAGE_KEYS.allUsers, INITIAL_USERS));

  const [subjects, setSubjects] = useState<Subject[]>(INITIAL_SUBJECTS);
  const [chapters, setChapters] = useState<Chapter[]>(INITIAL_CHAPTERS);
  const [lessons, setLessons] = useState<Lesson[]>(() => loadJson(STORAGE_KEYS.lessons, []));
  const [questions, setQuestions] = useState<Question[]>(() => loadJson(STORAGE_KEYS.questions, INITIAL_QUESTIONS));
  const [exams, setExams] = useState<Exam[]>(() => loadJson(STORAGE_KEYS.exams, []));
  const [ragDocs, setRagDocs] = useState<RAGDocument[]>(() => loadJson(STORAGE_KEYS.rag, INITIAL_RAG_DOCS));

  // User learning state (strictly partitioned by userId)
  const initialUid = currentUser.id;
  const initialSeeds =
    initialUid === 'user-student-vip'
      ? VIP_USER_SEEDS
      : initialUid === 'user-student-free'
      ? FREE_USER_SEEDS
      : { completedLessons: [], favoriteLessons: [], lessonNotes: {}, mistakes: [], submissions: [] };

  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(() =>
    loadUserScopedData(initialUid, 'completed_lessons', initialSeeds.completedLessons)
  );
  const [favoriteLessonIds, setFavoriteLessonIds] = useState<string[]>(() =>
    loadUserScopedData(initialUid, 'fav_lessons', initialSeeds.favoriteLessons)
  );
  const [lessonNotes, setLessonNotes] = useState<Record<string, string>>(() =>
    loadUserScopedData(initialUid, 'notes', initialSeeds.lessonNotes)
  );

  // Mistake Notebook partitioned by userId
  const [mistakeItems, setMistakeItems] = useState<MistakeItem[]>(() =>
    loadUserScopedData(initialUid, 'mistakes', initialSeeds.mistakes)
  );

  // Submissions partitioned by userId
  const [examSubmissions, setExamSubmissions] = useState<ExamSubmission[]>(() =>
    loadUserScopedData(initialUid, 'submissions', initialSeeds.submissions)
  );

  // Pending Registration & Auth (Requirement 4)
  const [pendingRegistration, setPendingRegistration] = useState<any>(() => {
    const saved = sessionStorage.getItem('scholyx_pending_registration');
    if (!saved) return null;
    try { const record = JSON.parse(saved); delete record.password; return record; } catch { return null; }
  });

  // In-Progress Session persistence (Requirement 5)
  const [activeExamSession, setActiveExamSessionState] = useState<any>(() => {
    return loadUserScopedData(initialUid, 'active_exam', null);
  });
  const [activePracticeSession, setActivePracticeSessionState] = useState<any>(() => {
    return loadUserScopedData(initialUid, 'active_practice', null);
  });

  const setActiveExamSession = (session: any) => {
    setActiveExamSessionState(session);
    saveUserScopedData(currentUser.id, 'active_exam', session);
  };

  const clearActiveExamSession = () => {
    setActiveExamSessionState(null);
    saveUserScopedData(currentUser.id, 'active_exam', null);
  };

  const setActivePracticeSession = (session: any) => {
    setActivePracticeSessionState(session);
    saveUserScopedData(currentUser.id, 'active_practice', session);
  };

  const clearActivePracticeSession = () => {
    setActivePracticeSessionState(null);
    saveUserScopedData(currentUser.id, 'active_practice', null);
  };

  // Weak Topics (chỉ nạp từ dữ liệu tiến độ thật trên PostgreSQL, không gán 4 chủ đề yếu giả cho học sinh mới)
  const [weakTopics, setWeakTopics] = useState<WeakTopic[]>([]);

  // Weekly study plan (khởi tạo rỗng an toàn, tránh kế hoạch giả cứng 16/03/2026)
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyStudyPlan>(createEmptyWeeklyPlan);

  // AI chat
  const INITIAL_AI_WELCOME: AIChatMessage = {
    id: 'ai-init',
    role: 'assistant',
    content: 'Xin chào bạn! Mình là **Cosmos** - Trợ lý AI học tập & ôn thi THPT của Astrapeidia. Mình được trang bị kho tri thức chương trình lớp 12 (SGK Kết nối tri thức, Cánh diều, QĐ 764 Bộ GD&ĐT). Bạn có câu hỏi nào về Toán, Lí, Hóa, Văn hay cấu trúc đề thi mới không?',
    timestamp: '08:00',
    sources: ['Hệ tri thức Astrapeidia THPT 2018']
  };
  const [aiMessages, setAiMessages] = useState<AIChatMessage[]>([INITIAL_AI_WELCOME]);
  const [aiSessionId, setAiSessionId] = useState<string | null>(null);
  const [aiDailyUsage, setAiDailyUsage] = useState<number>(0);
  const [serverAiDailyLimit, setServerAiDailyLimit] = useState<number | null>(null);

  // E-Commerce & Transactions (đồng bộ 100% từ PostgreSQL `/api/pre/transactions`, không trộn dữ liệu giả)
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [feedbacks, setFeedbacks] = useState<FeedbackReport[]>(INITIAL_FEEDBACKS);

  useEffect(() => {
    // Tách bạch phân quyền: chỉ học sinh (feedback.send) và QTND (feedback.manage) tải danh sách phản hồi; QTV và khách không gọi API này.
    const canListFeedback =
      currentUser.id !== 'guest' &&
      currentUser.role !== 'qtv' &&
      (hasActivePermission(currentUser, 'feedback.send') ||
        hasActivePermission(currentUser, 'feedback.manage'));
    if (!canListFeedback) {
      setFeedbacks(INITIAL_FEEDBACKS);
      return;
    }
    let active = true;
    feedbackApi
      .list()
      .then(res => {
        if (!active) return;
        if (res && Array.isArray(res.items) && res.items.length > 0) {
          setFeedbacks(
            res.items.map(item => ({
              id: String(item.id),
              userId: String(item.userId || ''),
              type: item.type,
              relatedId: item.relatedId ?? undefined,
              content: item.content,
              status: item.status === 'resolved' ? 'resolved' : 'new',
              response: item.response ?? undefined,
              createdAt: item.createdAt,
            }))
          );
        }
      })
      .catch(() => {
        // Fallback to local feedback state when unauthenticated or offline
      });
    return () => {
      active = false;
    };
  }, [currentUser.id, currentUser.role, currentUser.permissions]);

  // System Config (đồng bộ động từ `system_settings` qua GET /api/pre/plans & GET /api/ai/status)
  const [systemConfig, setSystemConfig] = useState<SystemConfig>({
    minPasswordLength: 8,
    sessionTimeoutMinutes: 30,
    allowRegistration: true,
    enableAI: true,
    enableVIPSale: true,
    maxFreePracticeDaily: DEFAULT_SYSTEM_LIMITS.maxFreePracticeDaily,
    maxFreeMistakeBookLimit: DEFAULT_SYSTEM_LIMITS.maxFreeMistakeBookLimit,
    maxFreeAIQueriesDaily: DEFAULT_SYSTEM_LIMITS.maxFreeAIQueriesDaily,
    maxVIPAIQueriesDaily: DEFAULT_SYSTEM_LIMITS.maxVIPAIQueriesDaily,
  });

  const [activeNavTab, setActiveNavTab] = useState<string>('home');
  const [activeScreenId, setActiveScreenId] = useState<ScreenId>(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      const match = screenFromLocation(window.location.hash);
      if (match) return match;
    }
    return 'home';
  });
  const [screenParams, setScreenParams] = useState<Record<string, any>>({});
  const [authRedirectTarget, setAuthRedirectTargetState] = useState<AuthRedirectTarget | null>(null);
  const authRedirectTargetRef = useRef<AuthRedirectTarget | null>(null);

  const setAuthRedirectTarget = useCallback((target: AuthRedirectTarget | null) => {
    const clean = sanitizeAuthRedirectTarget(target);
    authRedirectTargetRef.current = clean;
    setAuthRedirectTargetState(clean);
  }, []);

  const consumeAuthRedirectTarget = useCallback((): AuthRedirectTarget | null => {
    const current = authRedirectTargetRef.current;
    authRedirectTargetRef.current = null;
    setAuthRedirectTargetState(null);
    return current;
  }, []);
  const [isSidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [isSearchPaletteOpen, setSearchPaletteOpen] = useState<boolean>(false);
  const [activeLessonId, setActiveLessonId] = useState<string | null>('BG_TOAN_KSHS_01');
  const [activeExamId, setActiveExamId] = useState<string | null>('exam-thpt-toan-2025');

  const toggleSidebar = useCallback(() => setSidebarOpen(prev => !prev), []);

  const navigateTo = useCallback((screenId: ScreenId, params?: Record<string, any>) => {
    setActiveScreenId(screenId);
    setActiveNavTab(screenId);
    // Clear screen-specific parameters when changing pages to avoid leaking
    // a previous practice subject or AI context into an unrelated flow.
    setScreenParams(params ?? {});
    const meta = getScreenMetadata(screenId);
    if (meta && typeof window !== 'undefined') {
      if (window.location.hash !== hashForScreen(screenId)) {
        window.location.hash = hashForScreen(screenId);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Server-authoritative session: identity resolution, global 401 guard, visibility RBAC sync & VIP expiry.
  useServerSession(currentUser, setCurrentUser, {
    makeGuest,
    fromApiUser,
    activeScreenId,
    onSessionExpired: (message) => {
      navigateTo('auth-login', { sessionExpiredMessage: message });
    },
  });

  // Sync hash changes from browser history
  useEffect(() => {
    const handleHash = () => {
      if (typeof window !== 'undefined' && window.location.hash) {
        const match = screenFromLocation(window.location.hash);
        if (match && match !== activeScreenId) {
          setActiveScreenId(match);
          setActiveNavTab(match);
          setScreenParams({});
        }
      }
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [activeScreenId]);

  // Global FeedbackModal state with deep-link context (questionId / lessonId / examId)
  const [feedbackModalOpen, setFeedbackModalOpen] = useState<boolean>(false);
  const [feedbackModalContext, setFeedbackModalContext] = useState<FeedbackContext | null>(null);
  const openFeedbackModal = useCallback((context?: FeedbackContext) => {
    setFeedbackModalContext(context ?? null);
    setFeedbackModalOpen(true);
  }, []);
  const closeFeedbackModal = useCallback(() => {
    setFeedbackModalOpen(false);
    setFeedbackModalContext(null);
  }, []);

  // Gamification & Ranked Arena state — phân vùng localStorage theo từng userId để không lẫn giữa các tài khoản
  const [userGameStats, setUserGameStats] = useState<UserGameStats>(() =>
    loadUserScopedData(initialUid, GAMIFICATION_SCOPED_KEYS.gameStats, INITIAL_GAME_STATS)
  );

  const [gameQuests, setGameQuests] = useState<GameQuest[]>(() =>
    loadUserScopedData(initialUid, GAMIFICATION_SCOPED_KEYS.gameQuests, INITIAL_GAME_QUESTS)
  );

  const [planetStages, setPlanetStages] = useState<PlanetStage[]>(() =>
    loadUserScopedData(initialUid, GAMIFICATION_SCOPED_KEYS.planetStages, INITIAL_PLANET_STAGES)
  );

  const [celestialPassRewards, setCelestialPassRewards] = useState<CelestialPassReward[]>(() =>
    loadUserScopedData(initialUid, GAMIFICATION_SCOPED_KEYS.celestialPass, INITIAL_CELESTIAL_PASS_REWARDS)
  );

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD);

  // Sync to local storage
  useEffect(() => {
    saveJson(STORAGE_KEYS.user, currentUser);
  }, [currentUser]);

  // G5: Cross-module CMS revision & generation-guarded learning data synchronization
  const [cmsRevision, setCmsRevision] = useState<number>(0);
  const [learningSyncStatus, setLearningSyncStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const learningGuardRef = useRef(createGenerationGuard(''));
  const { id: learningUserId, role: learningRole, grade: learningGrade, vipTier: learningVipTier } = currentUser;
  const learningScope = JSON.stringify([learningUserId, learningRole, learningGrade, learningVipTier]);

  useLayoutEffect(() => {
    learningGuardRef.current.setScope(learningScope);
    return () => {
      learningGuardRef.current.invalidate();
    };
  }, [learningScope]);

  // Dọn sạch RAM tạm thời (AI chat, quota, weakTopics, weeklyPlan, transactions) khi đổi tài khoản
  // hoặc khi phiên bị đẩy về `guest` sau 401 (khóa tài khoản / buộc đăng xuất / hết phiên nhàn rỗi).
  const prevTransientUserIdRef = useRef<string>(learningUserId);
  useEffect(() => {
    setServerAiDailyLimit(null);
    const shouldReset = shouldResetTransientLearningRam(
      prevTransientUserIdRef.current,
      learningUserId,
      learningRole
    );
    prevTransientUserIdRef.current = learningUserId;

    if (shouldReset) {
      setAiMessages([INITIAL_AI_WELCOME]);
      setAiSessionId(null);
      setAiDailyUsage(0);
      setWeakTopics([]);
      setWeeklyPlan(createEmptyWeeklyPlan());
      setTransactions([]);
    }

    if (learningUserId === 'guest' || learningRole === 'guest') {
      setTransactions([]);
      if (shouldReset) {
        setCompletedLessonIds([]);
        setFavoriteLessonIds([]);
        setLessonNotes({});
        setMistakeItems([]);
        setExamSubmissions([]);
        setActiveExamSessionState(null);
        setActivePracticeSessionState(null);
        setFeedbacks(INITIAL_FEEDBACKS);
      }
    } else if (learningRole !== 'student') {
      setTransactions([]);
    }
  }, [learningUserId, learningRole, learningVipTier]);

  const refreshTransactions = useCallback(async () => {
    if (currentUser.id === 'guest' || currentUser.role !== 'student') {
      setTransactions([]);
      return;
    }
    try {
      const res = await preApi.myTransactions();
      if (Array.isArray(res?.items)) {
        setTransactions(
          res.items.map((row: ApiStudentTransactionRow) =>
            mapServerTransactionToUi(row, { id: currentUser.id, name: currentUser.name })
          )
        );
      }
    } catch {
      // Giữ trạng thái hiện có nếu mạng tạm gián đoạn
    }
  }, [currentUser.id, currentUser.name, currentUser.role]);

  // Synchronize learning catalog & user states (bao gồm cả Guest tải danh mục thật từ PostgreSQL)
  const refreshLearningState = useCallback(async () => {
    if (!learningUserId) return;

    const ticket = learningGuardRef.current.begin(learningScope);
    if (!ticket) return;
    setLearningSyncStatus('loading');

    const load = <T,>(name: string, read: () => Promise<T>, commit: (value: T) => void) =>
      loadLearningResource(ticket.isCurrent, read, commit, (err) => {
        console.warn(`refreshLearningState [${name}] error:`, err);
      });

    let mappedLessonsFromServer: Lesson[] = [];
    const tasks: Array<Promise<boolean>> = [
      load(
        'lessons',
        () => learningApi.listLessons({ grade: learningGrade }),
        (lessonsRes) => {
          const mappedLessons: Lesson[] = Array.isArray(lessonsRes.items)
            ? lessonsRes.items.map((lesson: any) => {
                const subjectId = normalizeServerSubjectId(lesson.ma_mon);
                const content = String(lesson.noi_dung ?? '');
                const keyFormulas: string[] | undefined =
                  Array.isArray(lesson.key_formulas) && lesson.key_formulas.length > 0
                    ? lesson.key_formulas
                    : undefined;

                return {
                  id: lesson.ma_bai_giang,
                  chapterId: lesson.ma_chu_de,
                  subjectId,
                  grade: (lesson.khoi_lop as 10 | 11 | 12) || learningGrade,
                  title: lesson.tieu_de,
                  content,
                  accessTier: lesson.muc_truy_cap === 'vip' ? 'vip' : lesson.muc_truy_cap === 'public' ? 'public' : 'free',
                  status: 'published',
                  order: Number(lesson.thu_tu ?? 0),
                  summary: content.replace(/[#*`$]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180),
                  keyFormulas,
                  videoUrl: lesson.video_url || undefined,
                  videoWatchUrl: lesson.video_watch_url || undefined,
                  playlistUrl: lesson.playlist_url || undefined,
                  videoChannel: lesson.video_channel || undefined,
                  videoTitle: lesson.video_title || undefined,
                  sourceDocument: lesson.source_document || undefined,
                  slug: lesson.slug || undefined,
                  metaTitle: lesson.meta_title || undefined,
                  metaDescription: lesson.meta_description || undefined,
                  ogImage: lesson.og_image || undefined,
                  createdAt: String(lesson.created_at ?? ''),
                };
              })
            : [];

          mappedLessonsFromServer = mappedLessons;
          setLessons(mappedLessons);

          if (learningRole === 'student' && Array.isArray(lessonsRes.progress)) {
            const completed = lessonsRes.progress
              .filter((item: any) => item.da_hoan_thanh)
              .map((item: any) => item.ma_bai_giang);
            const favorites = lessonsRes.progress
              .filter((item: any) => item.la_yeu_thich)
              .map((item: any) => item.ma_bai_giang);
            setCompletedLessonIds(completed);
            setFavoriteLessonIds(favorites);
            setLessonNotes(Object.fromEntries(
              lessonsRes.progress
                .filter((item: any) => typeof item.ghi_chu === 'string')
                .map((item: any) => [item.ma_bai_giang, item.ghi_chu])
            ));
          }
        },
      ),
      load(
        'catalog',
        () => learningApi.getCatalog({ grade: learningGrade }),
        (catalogRes) => {
          if (Array.isArray(catalogRes.subjects) && catalogRes.subjects.length > 0) {
            const subjectStyles: Record<string, Pick<Subject, 'icon' | 'color'>> = {
              toan: { icon: 'Calculator', color: 'from-blue-500 to-indigo-600' },
              ly: { icon: 'Atom', color: 'from-cyan-400 to-blue-600' },
              hoa: { icon: 'FlaskConical', color: 'from-emerald-400 to-teal-600' },
              sinh: { icon: 'Dna', color: 'from-green-500 to-emerald-700' },
              su: { icon: 'Scroll', color: 'from-orange-500 to-red-600' },
              dia: { icon: 'Compass', color: 'from-teal-500 to-cyan-700' },
              anh: { icon: 'Languages', color: 'from-purple-400 to-indigo-600' },
            };
            setSubjects(catalogRes.subjects.map((subject: any) => {
              const id = normalizeServerSubjectId(subject.ma_mon);
              return {
                id,
                name: subject.ten_mon,
                code: subject.ma_mon,
                icon: subjectStyles[id]?.icon ?? 'BookOpen',
                color: subjectStyles[id]?.color ?? 'from-slate-500 to-slate-700',
                isCompulsory: subject.la_mon_bat_buoc,
                description: subject.ten_mon,
              };
            }));
            if (Array.isArray(catalogRes.topics)) {
              const fallbackChapterMeta = new Map(
                INITIAL_CHAPTERS.map((c) => [c.id, { playlistUrl: c.playlistUrl, videoChannel: c.videoChannel, description: c.description }])
              );
              setChapters(catalogRes.topics.map((topic: any) => {
                const firstWithVideo = mappedLessonsFromServer.find((l) => l.chapterId === topic.ma_chu_de && l.playlistUrl);
                const fallback = fallbackChapterMeta.get(topic.ma_chu_de);
                return {
                  id: topic.ma_chu_de,
                  subjectId: normalizeServerSubjectId(topic.ma_mon),
                  grade: (topic.khoi_lop as 10 | 11 | 12) || learningGrade,
                  title: topic.ten_chu_de,
                  order: Number(topic.thu_tu ?? 0),
                  description: fallback?.description || topic.ten_chu_de,
                  parentId: topic.ma_chu_de_cha ?? null,
                  isKeyTopic: Boolean(topic.la_trong_tam),
                  playlistUrl: firstWithVideo?.playlistUrl || fallback?.playlistUrl,
                  videoChannel: firstWithVideo?.videoChannel || fallback?.videoChannel,
                };
              }));
            }
          }
        },
      ),
      load(
        'prePlans',
        () => preApi.plans(),
        (plansRes) => {
          setSystemConfig((prev) =>
            mergeDynamicLimitsIntoSystemConfig(prev, {
              salesEnabled: plansRes?.salesEnabled,
              limits: plansRes?.limits,
            })
          );
        },
      ),
      load(
        'authConfig',
        () => authApi.publicConfig(),
        (authCfg) => {
          if (!authCfg) return;
          setSystemConfig((prev) => ({
            ...prev,
            allowRegistration:
              typeof authCfg.registrationEnabled === 'boolean'
                ? authCfg.registrationEnabled
                : prev.allowRegistration,
            minPasswordLength:
              typeof authCfg.minPasswordLength === 'number' && authCfg.minPasswordLength >= 8
                ? authCfg.minPasswordLength
                : prev.minPasswordLength,
            sessionTimeoutMinutes:
              typeof authCfg.sessionIdleMinutes === 'number' && authCfg.sessionIdleMinutes >= 5
                ? authCfg.sessionIdleMinutes
                : prev.sessionTimeoutMinutes,
          }));
        },
      ),
    ];

    if (learningRole === 'student' && learningUserId !== 'guest') {
      tasks.push(
        load(
          'aiStatus',
          () => aiApi.status(),
          (aiStatusRes) => {
            setSystemConfig((prev) =>
              mergeDynamicLimitsIntoSystemConfig(prev, {
                aiEnabled: typeof aiStatusRes?.enabled === 'boolean' ? aiStatusRes.enabled : undefined,
                limits: aiStatusRes?.limits,
              })
            );
            if (aiStatusRes?.quota) {
              setAiDailyUsage(Number(aiStatusRes.quota.usedToday ?? 0));
              if (typeof aiStatusRes.quota.dailyLimit === 'number' && aiStatusRes.quota.dailyLimit > 0) {
                setServerAiDailyLimit(aiStatusRes.quota.dailyLimit);
              }
            }
          },
        ),
        load(
          'mistakes',
          () => learningApi.listMistakes(true),
          (mistakesRes) => {
            if (Array.isArray(mistakesRes.items)) {
              const mappedMistakes: MistakeItem[] = mistakesRes.items.map((r: any) => ({
                id: `mistake-${r.id}`,
                questionId: r.ma_cau_hoi,
                subjectId: normalizeServerSubjectId(r.ma_mon),
                subjectName: r.ten_mon || r.ma_mon,
                topicId: r.ma_chu_de,
                topic: r.ten_chu_de || r.ma_chu_de,
                failedCount: Number(r.so_lan_sai ?? 1),
                lastFailedAt: r.lan_sai_cuoi
                  ? new Date(r.lan_sai_cuoi).toLocaleString('vi-VN', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Vừa xong',
                resolved: Boolean(r.da_khac_phuc),
                streakCount: typeof r.streak_khac_phuc === 'number' ? r.streak_khac_phuc : r.da_khac_phuc ? 2 : 0,
                nextReviewAt: r.lan_on_tiep_theo ?? null,
                srsStatus: r.srs_status,
                isDue: typeof r.is_due === 'boolean' ? r.is_due : undefined,
                userLastAnswer: r.userLastAnswerSummary || 'Đã chọn đáp án sai',
                questionContent: r.noi_dung,
                explanation: r.loi_giai ?? undefined,
                questionFormat: r.dinh_dang_cau,
                questionLevel: r.muc_do,
                questionData: r.du_lieu_cau_hoi,
                correctAnswer: r.dap_an_dung,
              }));
              setMistakeItems(mappedMistakes);
            }
          },
        ),
        load(
          'attempts',
          () => learningApi.listMyAttempts(),
          (attemptsRes) => {
            if (Array.isArray(attemptsRes.items)) {
              const completedAttempts = attemptsRes.items.filter(
                (a: any) => a.trang_thai && a.trang_thai !== 'dang_lam'
              );
              const mappedSubs: ExamSubmission[] = completedAttempts.map((a: any) => {
                const uiSub = normalizeServerSubjectId(a.ma_mon);
                return {
                  id: a.ma_bai_lam,
                  examId: a.ma_de || a.ma_bai_luyen_tap || 'practice',
                  examTitle: a.tieu_de_de || a.ten_bai_luyen_tap || 'Bài luyện tập',
                  subjectId: uiSub,
                  userId: a.ma_tai_khoan,
                  startedAt: a.thoi_gian_bat_dau,
                  submittedAt: a.thoi_gian_nop || a.thoi_gian_bat_dau,
                  durationSeconds: Number(a.thoi_gian_lam_giay ?? 0),
                  answers: {},
                  score: Number(a.tong_diem ?? 0),
                  maxScore: 10,
                  correctCount: Number(a.so_cau_dung ?? 0),
                  wrongCount: Number(a.so_cau_sai ?? 0),
                  unansweredCount: Number(a.so_cau_bo_trong ?? 0),
                  partScores: { main: Number(a.tong_diem ?? 0) },
                  topicBreakdown: a.diem_theo_chu_de ?? {},
                };
              });
              setExamSubmissions(mappedSubs);
            }
          },
        ),
        load(
          'myTransactions',
          () => preApi.myTransactions(),
          (txRes) => {
            if (Array.isArray(txRes?.items)) {
              setTransactions(
                txRes.items.map((row: ApiStudentTransactionRow) =>
                  mapServerTransactionToUi(row, { id: learningUserId, name: currentUser.name })
                )
              );
            }
          },
        ),
        load(
          'progressDashboard',
          () => learningApi.getProgressDashboard(),
          (progressRes) => {
            if (Array.isArray(progressRes.topics)) {
              const activeTopics = progressRes.topics.filter((t: any) => t.total_questions_answered > 0);
              const statusMap: Record<string, 'Yếu' | 'Trung bình' | 'Khá' | 'Tốt'> = {
                yeu: 'Yếu',
                trung_binh: 'Trung bình',
                kha: 'Khá',
                tot: 'Tốt',
                chua_du_du_lieu: 'Trung bình',
              };
              setWeakTopics(
                activeTopics.map((t: any) => ({
                  topic: t.ten_chu_de,
                  subjectId: normalizeServerSubjectId(t.ma_mon),
                  masteryPercentage: Math.round((t.mastery_ratio ?? 0) * 100),
                  status: statusMap[t.cap_do] ?? 'Trung bình',
                  sampleCount: Number(t.total_questions_answered ?? 0),
                }))
              );
            }
          },
        ),
      );
    }

    const outcomes = await Promise.all(tasks);
    if (ticket.isCurrent()) {
      setLearningSyncStatus(outcomes.some(Boolean) ? 'ready' : 'error');
    }
  }, [learningScope, learningUserId, learningRole, learningGrade, learningVipTier, currentUser.name]);

  const notifyCmsContentChanged = useCallback(() => {
    setCmsRevision((rev) => rev + 1);
    void refreshLearningState();
  }, [refreshLearningState]);

  const [hydratedLearningUserId, setHydratedLearningUserId] = useState<string>(currentUser.id);

  useLayoutEffect(() => {
    const uid = currentUser.id;
    let fallbackSeeds: {
      completedLessons: string[];
      favoriteLessons: string[];
      lessonNotes: Record<string, string>;
      mistakes: any[];
      submissions: ExamSubmission[];
    } = { completedLessons: [], favoriteLessons: [], lessonNotes: {}, mistakes: [], submissions: [] };
    if (uid === 'user-student-free') {
      fallbackSeeds = FREE_USER_SEEDS;
    } else if (uid === 'user-student-vip') {
      fallbackSeeds = VIP_USER_SEEDS;
    }

    setCompletedLessonIds(loadUserScopedData(uid, 'completed_lessons', fallbackSeeds.completedLessons));
    setFavoriteLessonIds(loadUserScopedData(uid, 'fav_lessons', fallbackSeeds.favoriteLessons));
    setLessonNotes(loadUserScopedData(uid, 'notes', fallbackSeeds.lessonNotes));
    setMistakeItems(loadUserScopedData(uid, 'mistakes', fallbackSeeds.mistakes));
    setExamSubmissions(loadUserScopedData(uid, 'submissions', fallbackSeeds.submissions));
    setActiveExamSessionState(loadUserScopedData(uid, 'active_exam', null));
    setActivePracticeSessionState(loadUserScopedData(uid, 'active_practice', null));
    setUserGameStats(loadUserScopedData(uid, GAMIFICATION_SCOPED_KEYS.gameStats, INITIAL_GAME_STATS));
    setGameQuests(loadUserScopedData(uid, GAMIFICATION_SCOPED_KEYS.gameQuests, INITIAL_GAME_QUESTS));
    setPlanetStages(loadUserScopedData(uid, GAMIFICATION_SCOPED_KEYS.planetStages, INITIAL_PLANET_STAGES));
    setCelestialPassRewards(loadUserScopedData(uid, GAMIFICATION_SCOPED_KEYS.celestialPass, INITIAL_CELESTIAL_PASS_REWARDS));
    setHydratedLearningUserId(uid);
  }, [currentUser.id]);

  useEffect(() => {
    if (
      currentUser.role === 'guest' ||
      (currentUser.id !== 'guest' && currentUser.role === 'student')
    ) {
      void refreshLearningState();
    }
  }, [currentUser.id, currentUser.role, currentUser.vipTier, refreshLearningState]);

  // Persist user-scoped data ONLY after hydration matches `currentUser.id` (prevents cross-account leak)
  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, GAMIFICATION_SCOPED_KEYS.gameStats, userGameStats);
    }
  }, [userGameStats, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, GAMIFICATION_SCOPED_KEYS.gameQuests, gameQuests);
    }
  }, [gameQuests, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, GAMIFICATION_SCOPED_KEYS.planetStages, planetStages);
    }
  }, [planetStages, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, GAMIFICATION_SCOPED_KEYS.celestialPass, celestialPassRewards);
    }
  }, [celestialPassRewards, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, 'completed_lessons', completedLessonIds);
    }
  }, [completedLessonIds, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, 'fav_lessons', favoriteLessonIds);
    }
  }, [favoriteLessonIds, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, 'notes', lessonNotes);
    }
  }, [lessonNotes, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, 'mistakes', mistakeItems);
    }
  }, [mistakeItems, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    if (canPersistUserScopedState(hydratedLearningUserId, currentUser.id)) {
      saveUserScopedData(currentUser.id, 'submissions', examSubmissions);
    }
  }, [examSubmissions, currentUser.id, hydratedLearningUserId]);

  useEffect(() => {
    localStorage.removeItem(STORAGE_KEYS.pendingRegistration);
    if (pendingRegistration) {
      const { devOtp: _omitOtp, ...safe } = pendingRegistration;
      sessionStorage.setItem('scholyx_pending_registration', JSON.stringify(safe));
    } else {
      sessionStorage.removeItem('scholyx_pending_registration');
    }
  }, [pendingRegistration]);

  // Đăng ký tài khoản thật trên PostgreSQL (`POST /api/auth/register`) — Backend sinh & gửi OTP nội bộ
  const registerWithEmailOtp = async (params: {
    fullName: string;
    email: string;
    grade: 10 | 11 | 12;
    password: string;
    phone?: string;
  }): Promise<{
    success: boolean;
    message: string;
    deliveryMode?: 'gmail_sent' | 'local_preview';
    deliveryMessage?: string;
    devOtp?: string;
    otpRecord?: PendingOtpRecord;
  }> => {
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.fullName.trim();
    try {
      const res = await authApi.register({
        fullName: cleanName,
        email: cleanEmail,
        grade: params.grade,
        password: params.password,
        agreeTerms: true,
        agreePrivacy: true,
        termsVersion: '2026-01',
        privacyVersion: '2026-01',
      });
      pendingRegistrationPasswordRef.current = params.password;
      setPendingRegistration({
        name: cleanName,
        email: cleanEmail,
        grade: params.grade,
        phone: params.phone?.trim(),
        deliveryMode: res.deliveryMode,
        deliveryMessage: res.deliveryMessage || res.message,
        devOtp: res.devOtp,
      });
      return {
        success: true,
        message: res.deliveryMessage || res.message || 'Đã tạo tài khoản và gửi mã OTP xác thực.',
        deliveryMode: res.deliveryMode,
        deliveryMessage: res.deliveryMessage,
        devOtp: res.devOtp,
      };
    } catch (err) {
      pendingRegistrationPasswordRef.current = null;
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Không thể đăng ký tài khoản. Vui lòng thử lại.',
      };
    }
  };

  // Xác thực OTP thật với PostgreSQL (`POST /api/auth/activate`) & tự đăng nhập nhận cookie `sx_session` nếu còn mật khẩu trong memory
  const verifyRegistrationOtp = async (
    email: string,
    otp: string
  ): Promise<{ success: boolean; message: string; user?: UserProfile; needsLogin?: boolean }> => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      await authApi.activate(cleanEmail, otp.trim());
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Mã OTP không chính xác hoặc đã hết hạn.',
      };
    }

    const memPassword = pendingRegistrationPasswordRef.current;
    pendingRegistrationPasswordRef.current = null;

    if (memPassword) {
      try {
        const loginRes = await authApi.login(cleanEmail, memPassword, 8000);
        clearActiveSession();
        const profile = fromApiUser(loginRes.user);
        setUsers((prev) => {
          const filtered = prev.filter((u) => u.id !== profile.id && u.email !== profile.email);
          return [profile, ...filtered];
        });
        setCurrentUser(profile);
        setPendingRegistration(null);
        markUserNeedsInitialPlacement(profile.id);
        return {
          success: true,
          message: 'Kích hoạt tài khoản và đăng nhập thành công.',
          user: profile,
        };
      } catch {
        // Kích hoạt đã thành công trong DB; chuyển người dùng sang trang đăng nhập
      }
    }

    setPendingRegistration(null);
    return {
      success: true,
      needsLogin: true,
      message: 'Kích hoạt tài khoản thành công! Vui lòng đăng nhập để bắt đầu học.',
    };
  };

  const resendRegistrationOtp = async (
    email: string
  ): Promise<{
    success: boolean;
    message: string;
    deliveryMode?: 'gmail_sent' | 'local_preview';
    deliveryMessage?: string;
    devOtp?: string;
    otpRecord?: PendingOtpRecord;
  }> => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await authApi.resendOtp(cleanEmail, 'activate');
      setPendingRegistration((prev: AppContextType['pendingRegistration']) =>
        prev
          ? {
              ...prev,
              deliveryMode: res.deliveryMode ?? prev.deliveryMode,
              deliveryMessage: res.deliveryMessage || res.message,
              devOtp: res.devOtp,
            }
          : {
              name: cleanEmail.split('@')[0] || 'Học sinh',
              email: cleanEmail,
              grade: 12,
              deliveryMode: res.deliveryMode,
              deliveryMessage: res.deliveryMessage || res.message,
              devOtp: res.devOtp,
            }
      );
      return {
        success: true,
        message: res.deliveryMessage || res.message || 'Đã gửi lại mã OTP mới.',
        deliveryMode: res.deliveryMode,
        deliveryMessage: res.deliveryMessage,
        devOtp: res.devOtp,
      };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Không thể gửi lại mã OTP. Vui lòng thử lại.',
      };
    }
  };

  // Google OAuth Backend chưa triển khai: tuyệt đối không tạo tài khoản ảo trên localStorage
  const registerWithGoogle = (
    _input: GoogleAccountInput
  ): { success: boolean; message: string; targetScreen?: ScreenId; user?: UserProfile } => {
    return {
      success: false,
      message: 'Đăng ký nhanh qua Google OAuth đang được phát triển (Sắp ra mắt). Vui lòng đăng ký bằng Email & mã OTP.',
    };
  };

  const loginWithGoogle = (
    _input: GoogleAccountInput
  ): { success: boolean; message: string; targetScreen?: ScreenId; user?: UserProfile; notRegistered?: boolean } => {
    return {
      success: false,
      message: 'Đăng nhập nhanh qua Google OAuth đang được phát triển (Sắp ra mắt). Vui lòng đăng nhập bằng Email và mật khẩu.',
    };
  };

  // Complete registration via OTP (giữ tương thích)
  const completeRegistrationWithOtp = async (
    otp: string
  ): Promise<{ success: boolean; message: string; user?: UserProfile; needsLogin?: boolean }> => {
    if (pendingRegistration?.email) {
      return verifyRegistrationOtp(pendingRegistration.email, otp);
    }
    return { success: false, message: 'Thiếu email đăng ký. Vui lòng quay lại màn hình Đăng ký.' };
  };

  // Xác thực 100% qua Backend Laravel (`/api/auth/login`) để cấp cookie phiên `sx_session` thật trên PostgreSQL
  const loginWithCredentials = async (
    identifier: string,
    password: string,
    _rememberMe = true
  ): Promise<{ success: boolean; message: string; targetScreen?: ScreenId; user?: UserProfile; needsOtp?: boolean; pendingEmail?: string }> => {
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      return { success: false, message: 'Vui lòng nhập email/số điện thoại và mật khẩu.' };
    }

    try {
      const result = await authApi.login(cleanId, password, 8000);
      if (result.user.status !== 'active') {
        return { success: false, message: 'Tài khoản chưa được kích hoạt hoặc đã bị khóa.' };
      }
      pendingRegistrationPasswordRef.current = null;
      clearActiveSession();
      const profile = fromApiUser(result.user);
      setUsers((prev) => {
        const filtered = prev.filter((u) => u.id !== profile.id && u.email !== profile.email);
        return [profile, ...filtered];
      });
      setCurrentUser(profile);
      return {
        success: true,
        message: 'Đăng nhập thành công.',
        targetScreen: 'home',
        user: profile,
      };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403 && cleanId.includes('@') && err.message.toLowerCase().includes('kích hoạt')) {
          const normalizedEmail = cleanId.toLowerCase();
          pendingRegistrationPasswordRef.current = password;
          setPendingRegistration({
            name: normalizedEmail.split('@')[0] || 'Học sinh',
            email: normalizedEmail,
            grade: 12,
          });
          return {
            success: false,
            needsOtp: true,
            pendingEmail: normalizedEmail,
            message: err.message,
          };
        }
        return {
          success: false,
          message: err.message || 'Email/số điện thoại hoặc mật khẩu không chính xác.',
        };
      }
      return {
        success: false,
        message: 'Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra kết nối và thử lại.',
      };
    }
  };

  // Cập nhật ngay lập tức toàn hệ thống khi đăng xuất (< 20ms) & dọn sạch toàn bộ state nhạy cảm
  const switchRole = (role: UserRole, _vip?: VIPTier) => {
    if (role !== 'guest') {
      console.warn('Demo role switching is disabled.');
      return;
    }

    learningGuardRef.current.invalidate();
    pendingRegistrationPasswordRef.current = null;
    clearActiveSession();
    localStorage.removeItem(STORAGE_KEYS.user);
    setLearningSyncStatus('idle');
    setActiveLessonId(null);
    setActiveExamId(null);
    setActiveExamSessionState(null);
    setActivePracticeSessionState(null);
    setPendingRegistration(null);
    setCompletedLessonIds([]);
    setFavoriteLessonIds([]);
    setLessonNotes({});
    setMistakeItems([]);
    setExamSubmissions([]);
    setWeakTopics([]);
    setWeeklyPlan(createEmptyWeeklyPlan());
    setAiSessionId(null);
    setAiDailyUsage(0);
    setServerAiDailyLimit(null);
    setAiMessages([INITIAL_AI_WELCOME]);
    setTransactions([]);
    setFeedbacks(INITIAL_FEEDBACKS);
    setUserGameStats(INITIAL_GAME_STATS);
    setGameQuests(INITIAL_GAME_QUESTS);
    setPlanetStages(INITIAL_PLANET_STAGES);
    setCelestialPassRewards(INITIAL_CELESTIAL_PASS_REWARDS);
    setCurrentUser(makeGuest());
    navigateTo('home');
    void authApi.logout().catch(() => {});
  };

  const toggleLessonCompleted = (lessonId: string) => {
    const uid = currentUser.id;
    setCompletedLessonIds(prev => {
      const isCompleting = !prev.includes(lessonId);
      if (uid !== 'guest' && currentUser.role === 'student') {
        void learningApi
          .saveLessonProgress(lessonId, { completed: isCompleting, progressPercent: isCompleting ? 100 : 0 })
          .catch((err) => {
            // Rollback optimistic update only on explicit server rejection (401/403), keep offline demo working
            if (isUnauthorized(err) || isForbidden(err)) {
              setCompletedLessonIds(curr =>
                isCompleting ? curr.filter(id => id !== lessonId) : (curr.includes(lessonId) ? curr : [...curr, lessonId])
              );
            }
          });
      }
      if (isCompleting) {
        // Advance Daily Quest for new lesson
        setGameQuests(quests => quests.map(q => {
          if (q.id === 'quest-d3') {
            const nextProg = Math.min(q.maxProgress, q.currentProgress + 1);
            return { ...q, currentProgress: nextProg, completed: nextProg >= q.maxProgress };
          }
          return q;
        }));
        setUserGameStats(gs => {
          const newExp = gs.currentExp + 50;
          const levelUp = newExp >= gs.maxExp;
          return {
            ...gs,
            combatPower: gs.combatPower + 150,
            currentExp: levelUp ? newExp - gs.maxExp : newExp,
            level: levelUp ? gs.level + 1 : gs.level,
            dailyEnergy: Math.min(100, gs.dailyEnergy + 15)
          };
        });
      }
      return isCompleting ? [...prev, lessonId] : prev.filter(id => id !== lessonId);
    });
  };

  const toggleLessonFavorite = (lessonId: string) => {
    const uid = currentUser.id;
    setFavoriteLessonIds(prev => {
      const isFav = !prev.includes(lessonId);
      if (uid !== 'guest' && currentUser.role === 'student') {
        void learningApi.saveLessonProgress(lessonId, { favorite: isFav }).catch((err) => {
          if (isUnauthorized(err) || isForbidden(err)) {
            setFavoriteLessonIds(curr =>
              isFav ? curr.filter(id => id !== lessonId) : (curr.includes(lessonId) ? curr : [...curr, lessonId])
            );
          }
        });
      }
      return isFav ? [...prev, lessonId] : prev.filter(id => id !== lessonId);
    });
  };

  const saveLessonNote = (lessonId: string, note: string) => {
    setLessonNotes(prev => ({ ...prev, [lessonId]: note }));
    if (currentUser.id !== 'guest' && currentUser.role === 'student') {
      void learningApi.saveLessonProgress(lessonId, { note }).catch(() => {});
    }
  };

  const submitExamOrPractice = (submission: ExamSubmission) => {
    setExamSubmissions(prev => [submission, ...prev]);

    // Check for wrong answers to add into Mistake Notebook automatically (FR-PRAC-09)
    Object.entries(submission.answers).forEach(([questionId, ans]) => {
      const q = questions.find(item => item.id === questionId);
      if (!q) return;

      let isWrong = false;
      let wrongSummary = '';

      if (q.type === 'choice') {
        if (ans.selectedOptionIndex !== undefined && ans.selectedOptionIndex !== q.correctOptionIndex) {
          isWrong = true;
          wrongSummary = `Chọn đáp án ${ans.selectedOptionIndex !== undefined ? ['A', 'B', 'C', 'D'][ans.selectedOptionIndex] : 'trống'}`;
        }
      } else if (q.type === 'true_false' && q.propositions && ans.selectedPropositions) {
        const correctProps = q.propositions.every(p => ans.selectedPropositions?.[p.id] === p.isCorrect);
        if (!correctProps) {
          isWrong = true;
          wrongSummary = 'Sai một hoặc nhiều ý trong câu Đúng/Sai';
        }
      } else if (q.type === 'short_answer' && q.shortAnswerKey) {
        const normalizedUser = (ans.shortAnswerText || '').trim().replace(',', '.');
        const normalizedKey = q.shortAnswerKey.trim().replace(',', '.');
        if (normalizedUser !== normalizedKey) {
          isWrong = true;
          wrongSummary = `Nhập: "${ans.shortAnswerText || 'trống'}" (Đáp án đúng: ${q.shortAnswerKey})`;
        }
      }

      if (isWrong) {
        setMistakeItems(prev => {
          const existing = prev.find(m => m.questionId === questionId);
          if (existing) {
            return prev.map(m =>
              m.questionId === questionId
                ? { ...m, failedCount: m.failedCount + 1, lastFailedAt: 'Vừa xong', resolved: false, userLastAnswer: wrongSummary }
                : m
            );
          } else {
            return [
              {
                id: `mistake-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                questionId,
                subjectId: q.subjectId,
                topic: q.topic,
                failedCount: 1,
                lastFailedAt: 'Vừa xong',
                resolved: false,
                userLastAnswer: wrongSummary
              },
              ...prev
            ];
          }
        });
      }
    });

    // Advance Gamification Quests (Daily & Weekly)
    const totalQ = submission.correctCount + submission.wrongCount;
    setGameQuests(quests => quests.map(q => {
      if (q.id === 'quest-d2') { // Xạ thủ trắc nghiệm
        const next = Math.min(q.maxProgress, q.currentProgress + submission.correctCount);
        return { ...q, currentProgress: next, completed: next >= q.maxProgress };
      }
      if (q.id === 'quest-w1') { // Đại đột phá tuần
        const next = Math.min(q.maxProgress, q.currentProgress + totalQ);
        return { ...q, currentProgress: next, completed: next >= q.maxProgress };
      }
      if (q.id === 'quest-w2' && submission.score >= 8.0) { // Đạt 8+ điểm
        return { ...q, currentProgress: 1, completed: true };
      }
      return q;
    }));

    // Grant Combat Power (Chiến Lực) proportional to score and correct answers
    const earnedCP = Math.round(submission.score * 35) + submission.correctCount * 20;
    setUserGameStats(gs => {
      const newExp = gs.currentExp + Math.round(submission.score * 10);
      const levelUp = newExp >= gs.maxExp;
      const subKey = submission.subjectId === 'toan' ? 'mathCP' : submission.subjectId === 'ly' ? 'physicsCP' : 'chemistryCP';
      return {
        ...gs,
        combatPower: gs.combatPower + earnedCP,
        currentExp: levelUp ? newExp - gs.maxExp : newExp,
        level: levelUp ? gs.level + 1 : gs.level,
        [subKey]: (gs as any)[subKey] + earnedCP,
        dailyEnergy: Math.min(100, gs.dailyEnergy + 20)
      };
    });

    // Update study streak & hours
    setCurrentUser(prev => ({
      ...prev,
      streakDays: prev.streakDays + 1
    }));
  };

  const resolveMistake = (mistakeId: string) => {
    const target = mistakeItems.find(item => item.id === mistakeId);
    if (target && currentUser.id !== 'guest' && currentUser.role === 'student') {
      void learningApi.resolveMistake(target.questionId).catch(() => {});
    }
    setMistakeItems(prev =>
      prev.map(item => item.id === mistakeId ? { ...item, resolved: true } : item)
    );
    // Advance quest and award CP
    setGameQuests(quests => quests.map(q => {
      if (q.id === 'quest-d5') {
        const next = Math.min(q.maxProgress, q.currentProgress + 1);
        return { ...q, currentProgress: next, completed: next >= q.maxProgress };
      }
      return q;
    }));
    setUserGameStats(gs => ({
      ...gs,
      combatPower: gs.combatPower + 120,
      dailyEnergy: Math.min(100, gs.dailyEnergy + 10)
    }));
  };

  const sendAIMessage = async (text: string, contextQuestion?: Question) => {
    // SCHOLYX_PROFILE_V231_AI_GUARD: verify the stored choice before simulated response.
    if (currentUser.role === 'student') {
      const serverProfile: any = await authApi.profile();
      if (serverProfile.user?.id !== currentUser.id || !serverProfile.profile?.ai_personalization) {
        setCurrentUser(prev => prev.id === currentUser.id ? { ...prev, allowAIPersonalization: false } : prev);
        throw new Error('Trợ lý AI đang tắt trong Cài đặt & Quyền riêng tư. Bật lại để đặt câu hỏi.');
      }
      setCurrentUser(prev => prev.id === currentUser.id ? { ...prev, allowAIPersonalization: true } : prev);
    }
    const userMsg: AIChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    };
    setAiMessages(prev => [...prev, userMsg]);
    setAiDailyUsage(prev => prev + 1);

    if (currentUser.id !== 'guest' && currentUser.role === 'student') {
      try {
        const res = await aiApi.chat({
          message: text,
          sessionId: aiSessionId || undefined,
          questionId: contextQuestion?.id,
          subjectId: contextQuestion?.subjectId,
        });
        if (res.sessionId) {
          setAiSessionId(res.sessionId);
        }
        if (res.quota && typeof res.quota.usedToday === 'number') {
          setAiDailyUsage(res.quota.usedToday);
        }
        const botMsg: AIChatMessage = {
          id: `ai-${res.aiMessageId || Date.now()}`,
          role: 'assistant',
          content: res.reply,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          sources: Array.isArray(res.sources) && res.sources.length > 0
            ? res.sources
            : [res.providerConfigured ? 'AI RAG & Kho tri thức đã duyệt' : 'Kho tri thức RAG nội bộ (Chế độ Demo)'],
        };
        setAiMessages(prev => [...prev, botMsg]);
        return;
      } catch (err) {
        if (err instanceof Error && (err.message.includes('hạn mức') || err.message.includes('tạm dừng') || err.message.includes('Quyền riêng tư'))) {
          throw err;
        }
      }
    }

    if (currentUser.role === 'student') {
      void learningApi.recordProgressActivity('hoi_ai', 0).catch((error) => {
        console.warn('Could not record AI learning activity:', error);
      });
    }

    // AI Guardrail check: Self-harm or safety (BR-AI-07)
    const lower = text.toLowerCase();
    if (lower.includes('tự tử') || lower.includes('chết') || lower.includes('làm hại bản thân') || lower.includes('tổn thương')) {
      const safetyResponse: AIChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: `❤️ **Astrapeidia luôn bên bạn và lắng nghe bạn!**\n\nMình nhận thấy bạn có thể đang trải qua cảm xúc căng thẳng hoặc khó khăn. Bạn không hề đơn độc! Hãy chia sẻ ngay với người thân, thầy cô hoặc liên hệ:\n\n- 📞 **Tổng đài Quốc gia Bảo vệ Trẻ em & Học sinh: 111** (Miễn phí 24/7)\n- 📞 **Đường dây nóng hỗ trợ tâm lý Ngày Mai: 096 306 1414**\n\nCuộc sống này còn rất nhiều điều tươi đẹp đang chờ đón bạn. Hãy chăm sóc sức khỏe của mình bạn nhé!`,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        sources: ['Quy chuẩn an toàn sức khỏe tâm thần Astrapeidia']
      };
      setAiMessages(prev => [...prev, safetyResponse]);
      return;
    }

    // AI Guardrail check: Non-educational content (FR-AI-04, BR-AI-07)
    if (lower.includes('chứng khoán') || lower.includes('bitcoin') || lower.includes('đánh bạc') || lower.includes('hack')) {
      const outOfScopeResponse: AIChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: `Trợ lý Cosmos được thiết kế chuyên biệt để hỗ trợ học tập và ôn thi tốt nghiệp THPT theo Chương trình THPT Lớp 12 (Toán, Lí, Hóa, Văn, Anh, Sinh, Sử, Địa). Yêu cầu này nằm ngoài phạm vi học tập THPT, bạn hãy đặt câu hỏi liên quan đến kiến thức môn học nhé!`,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        sources: ['Quy chế hỗ trợ học tập THPT']
      };
      setAiMessages(prev => [...prev, outOfScopeResponse]);
      return;
    }

    // Simulate RAG retrieval from approved RAG documents
    const relevantDoc = ragDocs.find(d => d.status === 'approved' && (text.includes('Toán') || text.includes('hàm số') || text.includes('đạo hàm') || text.includes('Oxyz') || text.includes('nhiệt') || text.includes('đề thi')));
    const sourceTitle = relevantDoc ? relevantDoc.title : 'SGK Toán 12 Tập 1 - Kết Nối Tri Thức Với Cuộc Sống';

    let answerText = '';
    if (contextQuestion) {
      answerText = `### Phân tích câu hỏi: ${contextQuestion.topic} (${contextQuestion.subjectId.toUpperCase()})\n\n**Lời giải chi tiết:**\n${contextQuestion.explanation}\n\n**Phương pháp cốt lõi:**\n- Nhớ công thức chủ chốt và điều kiện xác định trước tiên.\n- Với trắc nghiệm Đúng/Sai, kiểm tra từng mệnh đề độc lập để đạt điểm tối đa theo quy chế 2025 (4 ý = 1.0 điểm).`;
    } else if (text.toLowerCase().includes('cấu trúc') || text.toLowerCase().includes('đề thi') || text.toLowerCase().includes('2025')) {
      answerText = `### Cấu trúc đề thi tốt nghiệp THPT từ năm 2025 theo Quyết định 764/QĐ-BGDĐT:\n\n1. **Phần I (Trắc nghiệm nhiều lựa chọn):**\n   - Môn Toán: 12 câu (0.25đ/câu = 3.0 điểm).\n   - Chọn 1 trong 4 phương án A, B, C, D.\n\n2. **Phần II (Trắc nghiệm Đúng/Sai):**\n   - Gồm 4 câu hỏi (4.0 điểm). Mỗi câu có 4 lệnh hỏi a, b, c, d.\n   - Đúng 1 ý: 0.1 điểm\n   - Đúng 2 ý: 0.25 điểm\n   - Đúng 3 ý: 0.50 điểm\n   - Đúng 4 ý: 1.00 điểm (Quy tắc lũy tiến).\n\n3. **Phần III (Trắc nghiệm trả lời ngắn):**\n   - Gồm 6 câu hỏi (3.0 điểm, mỗi câu 0.5 điểm). Thí sinh điền kết quả dạng số thập phân hoặc số nguyên.`;
    } else if (text.toLowerCase().includes('đạo hàm') || text.toLowerCase().includes('đồng biến')) {
      answerText = `### Quy tắc xét tính đồng biến, nghịch biến bằng đạo hàm:\n\nCho hàm số $y = f(x)$ xác định và có đạo hàm trên khoảng $K$:\n- Nếu $f'(x) \\ge 0, \\forall x \\in K$ và đẳng thức $f'(x) = 0$ chỉ xảy ra tại một số hữu hạn điểm thì hàm số **đồng biến** trên $K$.\n- Nếu $f'(x) \\le 0, \\forall x \\in K$ và đẳng thức chỉ xảy ra tại hữu hạn điểm thì hàm số **nghịch biến** trên $K$.\n\n**Mẹo Astrapeidia:** Đối với hàm phân thức bậc nhất trên bậc nhất $y = \\frac{ax+b}{cx+d}$, đạo hàm $y' = \\frac{ad - bc}{(cx+d)^2}$ không bao giờ bằng 0, do đó hàm số luôn đồng biến hoặc nghịch biến trên **từng khoảng xác định**, KHÔNG đồng biến trên $\\mathbb{R}$.`;
    } else {
      answerText = `Chào bạn, dựa trên kho tri thức chương trình lớp 12:\n\nVấn đề bạn hỏi "${text}" liên quan trực tiếp đến trọng tâm ôn thi tốt nghiệp THPT. Để giải quyết dạng bài này hiệu quả:\n1. Nắm chắc định nghĩa và tập xác định cơ bản.\n2. Vận dụng công thức chuyển đổi hoặc biểu diễn đại số.\n3. Rèn luyện kỹ năng phân loại phương án nhiễu.\n\nBạn có muốn mình giải một ví dụ mẫu hay gợi ý bài luyện tập chủ đề này không?`;
    }

    // Delay 700ms to simulate fast LLM generation
    setTimeout(() => {
      const botMsg: AIChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: answerText,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        sources: [
          'Gợi ý tham khảo từ mô hình tri thức ASTRAPEIDIA AI (Chế độ mô phỏng Sandbox)',
          'Tham khảo định hướng THPT Lớp 12 (Mô phỏng)'
        ]
      };
      setAiMessages(prev => [...prev, botMsg]);
    }, 700);
  };

  const syncAiQuota = (usedToday: number, dailyLimit?: number) => {
    if (Number.isFinite(usedToday)) {
      setAiDailyUsage(Math.max(0, usedToday));
    }
    if (typeof dailyLimit === 'number' && Number.isFinite(dailyLimit) && dailyLimit > 0) {
      setServerAiDailyLimit(dailyLimit);
    }
  };

  const resolveNumericAiMessageId = (messageId: string, explicitId?: number): number | null => {
    const candidate = typeof explicitId === 'number' ? explicitId : Number(messageId.replace(/^ai-/, ''));
    if (Number.isInteger(candidate) && candidate > 0 && candidate < 2147483647) {
      return candidate;
    }
    return null;
  };

  const rateAIMessage = async (
    messageId: string,
    feedback: 'helpful' | 'not_helpful',
    serverMessageId?: number
  ): Promise<boolean> => {
    setAiMessages(prev =>
      prev.map(m => m.id === messageId ? { ...m, feedback } : m)
    );
    const numericId = resolveNumericAiMessageId(messageId, serverMessageId);
    if (currentUser.id !== 'guest' && numericId !== null) {
      try {
        const res = await aiApi.feedback(numericId, { helpful: feedback === 'helpful' });
        return Boolean(res?.ok);
      } catch {
        return false;
      }
    }
    return false;
  };

  const reportAIMessage = async (
    messageId: string,
    serverMessageId?: number,
    reason?: string
  ): Promise<boolean> => {
    setAiMessages(prev =>
      prev.map(m => m.id === messageId ? { ...m, reported: true } : m)
    );
    const numericId = resolveNumericAiMessageId(messageId, serverMessageId);
    if (currentUser.id !== 'guest' && numericId !== null) {
      try {
        const res = await aiApi.feedback(numericId, {
          reportReason: reason?.trim() || 'Người dùng báo cáo câu trả lời chưa chính xác hoặc không phù hợp.'
        });
        return Boolean(res?.ok);
      } catch {
        return false;
      }
    }
    return false;
  };

  const clearAIChat = () => {
    setAiSessionId(null);
    setAiMessages([
      {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: 'Đã làm mới phiên hội thoại. Mình sẵn sàng hỗ trợ các câu hỏi mới của bạn!',
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  // E-Commerce & Simulated Payment
  const purchaseVIP = async (planId: string, method: 'vnpay' | 'momo' | 'zalopay' | 'vietqr', coupon?: string): Promise<boolean> => {
    const plansMap: Record<string, { name: string; price: number; days: number }> = {
      'plan-comet': { name: 'Gói Sao Băng (1 Tháng)', price: 79000, days: 30 },
      'plan-galaxy': { name: 'Gói Nhật Thực (3 Tháng)', price: 199000, days: 90 },
      'plan-cosmos': { name: 'Gói Thiên Hà Trọn Năm', price: 499000, days: 365 }
    };

    const targetPlan = plansMap[planId] || plansMap['plan-galaxy'];
    let discount = 0;
    if (coupon?.toUpperCase() === 'ASTRA2025' || coupon?.toUpperCase() === 'SCHOLYX2025') {
      discount = Math.round(targetPlan.price * 0.2); // 20%
    } else if (coupon?.toUpperCase() === 'VIP20') {
      discount = 20000;
    }

    const finalAmount = Math.max(0, targetPlan.price - discount);
    const invoiceNum = `INV-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const newTxn: Transaction = {
      id: `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
      userId: currentUser.id,
      userName: currentUser.name,
      planId,
      planName: targetPlan.name,
      amountVND: finalAmount,
      discountVND: discount,
      paymentMethod: method,
      status: 'success',
      createdAt: new Date().toLocaleString('vi-VN'),
      completedAt: new Date().toLocaleString('vi-VN'),
      invoiceNumber: invoiceNum,
      bankName: method === 'momo' ? MOCK_PAYMENT_CONFIG.momo.accountName : method === 'zalopay' ? MOCK_PAYMENT_CONFIG.zalopay.accountName : MOCK_PAYMENT_CONFIG.vietqr.bankName,
      accountNumber: method === 'vietqr' ? MOCK_PAYMENT_CONFIG.vietqr.accountNumber : MOCK_PAYMENT_CONFIG.momo.walletPhone,
      vatAmount: Math.round(finalAmount * 0.1 / 1.1),
      approvedBy: 'Cổng thanh toán tự động Astrapeidia Pay'
    };

    setTransactions(prev => [newTxn, ...prev]);

    // Activate VIP for user (BR-VIP-03)
    const currentExpire = currentUser.vipExpiresAt ? new Date(currentUser.vipExpiresAt) : new Date();
    const newExpire = new Date(Math.max(Date.now(), currentExpire.getTime()) + targetPlan.days * 24 * 60 * 60 * 1000);

    setCurrentUser(prev => ({
      ...prev,
      vipTier: 'vip',
      vipExpiresAt: newExpire.toISOString()
    }));

    // Bonus CP on VIP upgrade!
    setUserGameStats(gs => ({
      ...gs,
      combatPower: gs.combatPower + 1500,
      crystals: gs.crystals + 200
    }));

    addAuditLog('THANH_TOÁN_VIP_THÀNH_CÔNG', `Giao dịch ${newTxn.id}`, `Kích hoạt ${targetPlan.name} cho tài khoản ${currentUser.email}`);
    return true;
  };

  const createPendingQRTransaction = async (
    planId: string,
    method: 'vietqr' | 'momo' | 'zalopay' | 'vnpay',
    coupon?: string
  ): Promise<Transaction> => {
    if (!canInitiateStudentVipCheckout(currentUser)) {
      throw new Error('Vui lòng đăng nhập tài khoản học sinh trước khi đăng ký gói VIP.');
    }

    const plansMap: Record<string, { name: string; price: number; days: number }> = {
      'plan-comet': { name: 'Gói PRE 30 ngày', price: 79000, days: 30 },
      'PRE_30': { name: 'Gói PRE 30 ngày', price: 79000, days: 30 },
      'plan-galaxy': { name: 'Gói PRE 90 ngày', price: 199000, days: 90 },
      'PRE_90': { name: 'Gói PRE 90 ngày', price: 199000, days: 90 },
      'plan-cosmos': { name: 'Gói PRE 365 ngày', price: 499000, days: 365 },
      'PRE_365': { name: 'Gói PRE 365 ngày', price: 499000, days: 365 },
    };
    let targetPlan: { name: string; price: number; days: number } | null = null;
    try {
      const livePlans = await preApi.plans();
      const found = (livePlans.items ?? []).find(
        (p: any) => p.code === planId || p.id === planId
      );
      if (found) {
        targetPlan = {
          name: String(found.name || planId),
          price: Number(found.price_vnd ?? 0),
          days: Math.max(1, Number(found.duration_days ?? 30)),
        };
      }
    } catch {
      // Fallback below if catalog fetch fails
    }
    targetPlan = targetPlan || plansMap[planId] || plansMap['PRE_90'];
    let discount = 0;
    if (coupon?.toUpperCase() === 'ASTRA2025' || coupon?.toUpperCase() === 'SCHOLYX2025') {
      discount = Math.round(targetPlan.price * 0.2);
    } else if (coupon?.toUpperCase() === 'VIP20') {
      discount = 20000;
    }
    const finalAmount = Math.max(0, targetPlan.price - discount);
    const txnCode = Math.floor(100000 + Math.random() * 900000);
    const clientRef = `TXN-${txnCode}`;
    const transferSyntax = `ASTRAPEIDIA VIP ${txnCode}`;
    const invoiceNum = `INV-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    // Tạo giao dịch mô phỏng thật trên PostgreSQL (tôn trọng PAYMENT_SIMULATION_ENABLED & auth)
    await preApi.createDemo({ clientReference: clientRef, planCode: planId, method });

    const bankDetails = method === 'momo'
      ? { name: MOCK_PAYMENT_CONFIG.momo.accountName, num: MOCK_PAYMENT_CONFIG.momo.walletPhone }
      : method === 'zalopay'
      ? { name: MOCK_PAYMENT_CONFIG.zalopay.accountName, num: MOCK_PAYMENT_CONFIG.zalopay.walletPhone }
      : { name: MOCK_PAYMENT_CONFIG.vietqr.bankName, num: MOCK_PAYMENT_CONFIG.vietqr.accountNumber };

    const newTxn: Transaction = {
      id: clientRef,
      userId: currentUser.id,
      userName: currentUser.name,
      planId,
      planName: targetPlan.name,
      durationDays: targetPlan.days,
      isDemo: true,
      amountVND: finalAmount,
      discountVND: discount,
      paymentMethod: method,
      status: 'pending',
      createdAt: new Date().toLocaleString('vi-VN'),
      transferSyntax,
      invoiceNumber: invoiceNum,
      bankName: bankDetails.name,
      accountNumber: bankDetails.num,
      vatAmount: Math.round(finalAmount * 0.1 / 1.1),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toLocaleTimeString('vi-VN'),
      customerNote: 'Đang chờ xác nhận thanh toán Demo trên máy chủ'
    };

    setTransactions(prev => [newTxn, ...prev.filter(t => t.id !== newTxn.id)]);
    addAuditLog('TẠO_GIAO_DỊCH_QR_PENDING', `Mã ${newTxn.id}`, `Số tiền: ${finalAmount.toLocaleString('vi-VN')}đ qua ${method.toUpperCase()}`);
    return newTxn;
  };

  const simulateScanAndPay = async (transactionId: string): Promise<boolean> => {
    if (!canInitiateStudentVipCheckout(currentUser)) {
      throw new Error('Vui lòng đăng nhập tài khoản học sinh để xác nhận thanh toán.');
    }

    const res = await preApi.completeDemo(transactionId);

    setTransactions(prev =>
      prev.map(t =>
        t.id === transactionId
          ? {
              ...t,
              status: 'success',
              completedAt: new Date().toLocaleString('vi-VN'),
              approvedBy: 'Cổng thanh toán Demo Astrapeidia (dang_ky_pre)',
            }
          : t
      )
    );

    // Đồng bộ lại trạng thái VIP chính xác từ `/api/auth/me` (nguồn sự thật `dang_ky_pre`)
    try {
      const { user } = await authApi.me(5000);
      if (user) {
        setCurrentUser(fromApiUser(user));
      }
    } catch {
      const serverExpiresAt = (res as { subscription?: { expiresAt?: string } })?.subscription?.expiresAt;
      if (serverExpiresAt) {
        setCurrentUser(prev => ({ ...prev, vipTier: 'vip', vipExpiresAt: serverExpiresAt }));
      }
    }
    void refreshTransactions();

    setUserGameStats(gs => ({ ...gs, combatPower: gs.combatPower + 1500, crystals: gs.crystals + 250 }));
    addAuditLog('MÔ_PHỎNG_QR_HOÀN_TẤT', `Giao dịch ${transactionId}`, 'Kích hoạt kỳ hạn VIP trên dang_ky_pre thành công');
    return true;
  };

  const approveTransaction = (transactionId: string) => {
    setTransactions(prev =>
      prev.map(t => {
        if (t.id === transactionId) {
          return {
            ...t,
            status: 'success',
            completedAt: new Date().toLocaleString('vi-VN'),
            approvedBy: 'Quản trị viên (QTV) phê duyệt'
          };
        }
        return t;
      })
    );

    const txn = transactions.find(t => t.id === transactionId);
    if (txn) {
      const days = txn.planId === 'plan-cosmos' ? 365 : txn.planId === 'plan-comet' ? 30 : 90;
      const currentExpire = currentUser.vipExpiresAt ? new Date(currentUser.vipExpiresAt) : new Date();
      const newExpire = new Date(Math.max(Date.now(), currentExpire.getTime()) + days * 24 * 60 * 60 * 1000);

      setCurrentUser(prev => ({
        ...prev,
        vipTier: 'vip',
        vipExpiresAt: newExpire.toISOString()
      }));

      setUserGameStats(gs => ({
        ...gs,
        combatPower: gs.combatPower + 1500
      }));
    }

    addAuditLog('QTV_DUYỆT_THANH_TOÁN_QR', `Giao dịch ${transactionId}`, `Phê duyệt kích hoạt VIP thủ công`);
  };

  const rejectTransaction = (transactionId: string) => {
    setTransactions(prev =>
      prev.map(t => (t.id === transactionId ? { ...t, status: 'failed', approvedBy: 'QTV Từ chối (Lý do: Không nhận được tiền)' } : t))
    );
    addAuditLog('QTV_TỪ_CHỐI_GIAO_DỊCH', `Giao dịch ${transactionId}`, 'Từ chối giao dịch');
  };

  // Gamification Actions
  const claimQuestReward = (questId: string) => {
    const q = gameQuests.find(item => item.id === questId);
    if (!q || !q.completed || q.claimed) return;

    setGameQuests(prev =>
      prev.map(item => item.id === questId ? { ...item, claimed: true } : item)
    );

    setUserGameStats(prev => {
      const newExp = prev.currentExp + 60;
      const levelUp = newExp >= prev.maxExp;
      return {
        ...prev,
        combatPower: prev.combatPower + q.rewardCP,
        crystals: prev.crystals + q.rewardCrystals,
        currentExp: levelUp ? newExp - prev.maxExp : newExp,
        level: levelUp ? prev.level + 1 : prev.level,
        dailyEnergy: Math.min(100, prev.dailyEnergy + 20)
      };
    });
  };

  const claimDailyEnergyChest = (chestPercent: number) => {
    if (userGameStats.claimedEnergyChests.includes(chestPercent) || userGameStats.dailyEnergy < chestPercent) {
      return;
    }
    const bonusCP = chestPercent * 6;
    const bonusCrystals = chestPercent / 2;

    setUserGameStats(prev => ({
      ...prev,
      combatPower: prev.combatPower + bonusCP,
      crystals: prev.crystals + bonusCrystals,
      claimedEnergyChests: [...prev.claimedEnergyChests, chestPercent]
    }));
  };

  const completePlanetStage = (stageId: string, stars: number, earnedCP: number) => {
    setPlanetStages(prev => {
      const idx = prev.findIndex(s => s.id === stageId);
      if (idx === -1) return prev;
      const updated = [...prev];
      updated[idx] = {
        ...updated[idx],
        isCompleted: true,
        starsEarned: Math.max(updated[idx].starsEarned, stars)
      };
      // Unlock next stage if exists
      if (idx + 1 < updated.length && updated[idx + 1].planetId === updated[idx].planetId) {
        updated[idx + 1] = { ...updated[idx + 1], isUnlocked: true };
      }
      return updated;
    });

    setUserGameStats(prev => ({
      ...prev,
      combatPower: prev.combatPower + earnedCP,
      crystals: prev.crystals + stars * 20
    }));
  };

  const claimPassReward = (level: number, isVip: boolean) => {
    setCelestialPassRewards(prev =>
      prev.map(item => {
        if (item.level === level) {
          if (isVip && currentUser.vipTier === 'vip') {
            return { ...item, vipClaimed: true };
          } else if (!isVip) {
            return { ...item, freeClaimed: true };
          }
        }
        return item;
      })
    );

    const target = celestialPassRewards.find(r => r.level === level);
    if (!target) return;
    const reward = isVip ? target.vipReward : target.freeReward;

    setUserGameStats(prev => ({
      ...prev,
      combatPower: prev.combatPower + reward.cp,
      crystals: prev.crystals + reward.crystals
    }));
  };

  const recordRankedMatchResult = (won: boolean, lpDelta: number, earnedCP: number, matchQuestions: number = 5) => {
    setUserGameStats(prev => {
      let newRP = won ? prev.rankPoints + lpDelta : Math.max(0, prev.rankPoints - Math.abs(lpDelta));
      let currentTier = prev.rankTier;
      let currentDiv = prev.rankDivision;

      // Promotion logic if RP reaches 100
      if (newRP >= 100) {
        newRP = 20; // reset to 20 LP in next division
        if (currentDiv > 1) {
          currentDiv = (currentDiv - 1) as 1 | 2 | 3 | 4;
        } else {
          // Promote to higher tier
          const tiersOrder: RankTier[] = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'grandmaster', 'challenger'];
          const curIndex = tiersOrder.indexOf(currentTier);
          if (curIndex !== -1 && curIndex < tiersOrder.length - 1) {
            currentTier = tiersOrder[curIndex + 1];
            currentDiv = 4;
          }
        }
      }

      const nextStreak = won ? prev.winStreak + 1 : 0;
      const nextExp = prev.currentExp + 80;
      const isLevelUp = nextExp >= prev.maxExp;

      return {
        ...prev,
        rankPoints: newRP,
        rankTier: currentTier,
        rankDivision: currentDiv,
        combatPower: prev.combatPower + earnedCP,
        crystals: prev.crystals + (won ? 40 : 15),
        winStreak: nextStreak,
        totalMatches: prev.totalMatches + 1,
        winCount: won ? prev.winCount + 1 : prev.winCount,
        currentExp: isLevelUp ? nextExp - prev.maxExp : nextExp,
        level: isLevelUp ? prev.level + 1 : prev.level,
        dailyEnergy: Math.min(100, prev.dailyEnergy + 25)
      };
    });

    // Advance daily quest for ranked match
    setGameQuests(quests => quests.map(q => {
      if (q.id === 'quest-d4') {
        return { ...q, currentProgress: 1, completed: true };
      }
      return q;
    }));
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    setCurrentUser(prev => {
      const next = { ...prev, ...updates };
      syncProfileToLocalStore(next.id, updates);
      return next;
    });
  };

  const toggleTaskCompletion = (taskId: string) => {
    setWeeklyPlan(prev => ({
      ...prev,
      tasks: prev.tasks.map(t => t.id === taskId ? { ...t, completed: !t.completed } : t)
    }));
  };

  const updateStudyHours = (hours: number) => {
    const dailyMinutes = Math.max(30, Math.round(hours * 60));
    setCurrentUser(prev => {
      syncProfileToLocalStore(prev.id, { studyHoursPerDay: hours });
      return { ...prev, studyHoursPerDay: hours };
    });
    // Cập nhật lại ngay lập tức danh sách nhiệm vụ tuần theo số giờ học mới (< 10ms)
    setWeeklyPlan(prev => ({
      ...prev,
      totalStudyMinutesTarget: dailyMinutes * 7,
      tasks: prev.tasks.map((task, idx) => ({
        ...task,
        durationMinutes: Math.max(25, Math.round(dailyMinutes / (idx % 2 === 0 ? 2 : 3))),
      })),
    }));
  };

  // QTND actions
  const addOrUpdateLesson = (lesson: Lesson) => {
    setLessons(prev => {
      const idx = prev.findIndex(l => l.id === lesson.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = lesson;
        return copy;
      }
      return [lesson, ...prev];
    });
    addAuditLog('CẬP_NHẬT_BÀI_HỌC', `Bài học ${lesson.title}`, `Mức truy cập: ${lesson.accessTier}, Trạng thái: ${lesson.status}`);
  };

  const addOrUpdateQuestion = (q: Question) => {
    setQuestions(prev => {
      const idx = prev.findIndex(item => item.id === q.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = q;
        return copy;
      }
      return [q, ...prev];
    });
    addAuditLog('CẬP_NHẬT_CÂU_HỎI', `Câu hỏi ${q.id}`, `Chủ đề: ${q.topic}, Dạng: ${q.type}, Mức độ: ${q.level}`);
  };

  const deleteQuestion = (questionId: string) => {
    setQuestions(prev => prev.filter(q => q.id !== questionId));
    addAuditLog('XÓA_CÂU_HỎI', `Câu hỏi ${questionId}`, 'Xóa khỏi ngân hàng đề');
  };

  const addOrUpdateExam = (exam: Exam) => {
    setExams(prev => {
      const idx = prev.findIndex(e => e.id === exam.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = exam;
        return copy;
      }
      return [exam, ...prev];
    });
    addAuditLog('CẬP_NHẬT_ĐỀ_THI', `Đề ${exam.title}`, `Thời lượng: ${exam.durationMinutes} phút`);
  };

  const uploadRAGDoc = (doc: Partial<RAGDocument>) => {
    const localId = doc.id || `rag-${Date.now()}`;
    const newDoc: RAGDocument = {
      id: localId,
      title: doc.title || 'Tài liệu giáo dục mới',
      subjectId: doc.subjectId || 'toan',
      grade: doc.grade || 12,
      source: doc.source || 'Ban biên tập Astrapeidia',
      license: doc.license || 'Nội bộ',
      status: 'pending',
      uploadedAt: new Date().toLocaleDateString('vi-VN'),
      snippetCount: doc.snippetCount || 0,
      contentSnippet: doc.contentSnippet || 'Nội dung trích đoạn...'
    };
    setRagDocs(prev => [newDoc, ...prev]);
    addAuditLog('TẢI_LÊN_RAG_DOC', `Tài liệu: ${newDoc.title}`, 'Chờ kiểm duyệt');

    if (currentUser.id !== 'guest' && (currentUser.role === 'qtnd' || currentUser.role === 'qtv')) {
      void aiApi.saveRagDocument({
        id: localId,
        title: newDoc.title,
        subjectId: newDoc.subjectId,
        grade: newDoc.grade,
        source: newDoc.source,
        license: newDoc.license,
        content: newDoc.contentSnippet,
        status: 'draft',
      }).then((res) => {
        if (res.document) {
          setRagDocs(prev => prev.map(d => d.id === localId ? { ...d, snippetCount: res.document.so_doan || d.snippetCount } : d));
        }
      }).catch(() => {});
    }
  };

  const toggleRAGDocStatus = (id: string, status: 'approved' | 'revoked') => {
    setRagDocs(prev => prev.map(d => d.id === id ? { ...d, status } : d));
    addAuditLog('ĐỔI_TRẠNG_THÁI_RAG', `Tài liệu ${id}`, `Chuyển sang: ${status}`);

    if (currentUser.id !== 'guest' && (currentUser.role === 'qtnd' || currentUser.role === 'qtv')) {
      void aiApi.updateRagStatus(id, status).then((res) => {
        if (res.document && typeof res.document.so_doan === 'number') {
          setRagDocs(prev => prev.map(d => d.id === id ? { ...d, snippetCount: res.document.so_doan } : d));
        }
      }).catch(() => {});
    }
  };


  const regradeExam = (submissionId: string, newScore: number, reason: string) => {
    setExamSubmissions(prev =>
      prev.map(s => s.id === submissionId ? { ...s, score: newScore } : s)
    );
    addAuditLog('CHẤM_LẠI_ĐIỂM_THI', `Bài làm ${submissionId}`, `Điểm mới: ${newScore}, Lý do: ${reason}`);
  };

  const replyFeedback = (id: string, response: string) => {
    setFeedbacks(prev =>
      prev.map(f => f.id === id ? { ...f, status: 'resolved', response } : f)
    );
    if (currentUser.id !== 'guest' && /^\d+$/.test(id)) {
      feedbackApi.reply(id, response, 'da_xu_ly').catch(() => {});
    }
  };

  // QTV actions
  const lockUnlockUser = (userId: string, reason: string) => {
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const nextStatus = u.status === 'locked' ? 'active' : 'locked';
          return { ...u, status: nextStatus };
        }
        return u;
      })
    );
    addAuditLog('KHÓA_MỞ_KHÓA_TÀI_KHOẢN', `Tài khoản: ${userId}`, `Lý do: ${reason}`);
  };

  const resetUserPassword = (userId: string) => {
    addAuditLog('GỬI_LINK_ĐẶT_LẠI_MẬT_KHẨU', `Tài khoản: ${userId}`, 'Gửi OTP / Email khôi phục');
  };

  const deleteUser = (userId: string) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, status: 'disabled' } : u));
    addAuditLog('VÔ_HIỆU_HÓA_TÀI_KHOẢN', `Tài khoản: ${userId}`, 'Xóa mềm tuân thủ Luật Bảo vệ dữ liệu cá nhân 2025');
  };

  const updateSystemConfig = (updates: Partial<SystemConfig>) => {
    setSystemConfig(prev => ({ ...prev, ...updates }));
    addAuditLog('CẬP_NHẬT_CẤU_HÌNH_HỆ_THỐNG', 'SystemConfig', JSON.stringify(updates));
  };

  const addAuditLog = (action: string, target: string, details: string) => {
    const log: AuditLog = {
      id: `LOG-${Math.floor(1000 + Math.random() * 9000)}`,
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action,
      targetObject: target,
      details,
      ipAddress: '113.190.24.11',
      timestamp: new Date().toLocaleString('vi-VN')
    };
    setAuditLogs(prev => [log, ...prev]);
  };

  const submitFeedback = async (
    type: 'question_error' | 'lesson_error' | 'general',
    content: string,
    relatedId?: string,
    extra?: { questionId?: string; lessonId?: string; examId?: string }
  ): Promise<{ ok: boolean; error?: string; status?: number }> => {
    if (currentUser.id === 'guest' || currentUser.role === 'guest') {
      return {
        ok: false,
        status: 401,
        error: 'Vui lòng đăng nhập tài khoản để gửi phản hồi.',
      };
    }

    if (!hasActivePermission(currentUser, 'feedback.send')) {
      return {
        ok: false,
        status: 403,
        error:
          'Quyền gửi phản hồi (feedback.send) hiện đang bị Quản trị viên tạm tắt trên tài khoản của bạn.',
      };
    }

    const effectiveRelatedId = relatedId || extra?.questionId || extra?.lessonId || extra?.examId;
    try {
      const res = await feedbackApi.create({
        type,
        content,
        relatedId: effectiveRelatedId,
        questionId: extra?.questionId,
        lessonId: extra?.lessonId,
        examId: extra?.examId,
      });

      if (!res?.ok) {
        return {
          ok: false,
          error: 'Máy chủ không xác nhận tiếp nhận phản hồi. Vui lòng thử lại.',
        };
      }

      const createdFb: FeedbackReport = {
        id: res.item?.id ? String(res.item.id) : `FB-${Date.now()}`,
        userId: currentUser.id,
        type,
        relatedId: effectiveRelatedId,
        content,
        status: 'new',
        createdAt: res.item?.createdAt || new Date().toLocaleString('vi-VN'),
      };
      setFeedbacks(prev => [createdFb, ...prev]);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) {
          return {
            ok: false,
            status: 403,
            error:
              err.message ||
              'Bạn không có quyền gửi phản hồi (feedback.send) do Quản trị viên đã tạm tắt.',
          };
        }
        return {
          ok: false,
          status: err.status,
          error: err.message || 'Không thể gửi phản hồi lên máy chủ. Vui lòng thử lại.',
        };
      }
      return {
        ok: false,
        error:
          err instanceof Error && err.message
            ? err.message
            : 'Không thể kết nối máy chủ để gửi phản hồi. Vui lòng thử lại.',
      };
    }
  };

  const maxAIDailyUsage = serverAiDailyLimit ?? (currentUser.vipTier === 'vip' ? systemConfig.maxVIPAIQueriesDaily : systemConfig.maxFreeAIQueriesDaily);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        switchRole,
        users,
        subjects,
        chapters,
        lessons,
        questions,
        exams,
        ragDocs,
        completedLessonIds,
        favoriteLessonIds,
        lessonNotes,
        mistakeItems,
        examSubmissions,
        weakTopics,
        weeklyPlan,
        aiMessages,
        aiDailyUsage,
        maxAIDailyUsage,
        transactions,
        auditLogs,
        feedbacks,
        systemConfig,
        activeNavTab,
        setActiveNavTab,
        activeScreenId,
        navigateTo,
        screenParams,
        authRedirectTarget,
        setAuthRedirectTarget,
        consumeAuthRedirectTarget,
        isSidebarOpen,
        setSidebarOpen,
        toggleSidebar,
        isSearchPaletteOpen,
        setSearchPaletteOpen,
        activeLessonId,
        setActiveLessonId,
        activeExamId,
        setActiveExamId,
        // Demo Authentication & Pending Registration (Requirement 4)
        pendingRegistration,
        setPendingRegistration,
        completeRegistrationWithOtp,
        registerWithEmailOtp,
        verifyRegistrationOtp,
        resendRegistrationOtp,
        registerWithGoogle,
        loginWithGoogle,
        loginWithCredentials,
        // Active Session Persistence (Requirement 5)
        activeExamSession,
        setActiveExamSession,
        clearActiveExamSession,
        activePracticeSession,
        setActivePracticeSession,
        clearActivePracticeSession,
        // Gamification & Ranked Arena
        userGameStats,
        gameQuests,
        planetStages,
        celestialPassRewards,
        leaderboard,
        claimQuestReward,
        claimDailyEnergyChest,
        completePlanetStage,
        claimPassReward,
        recordRankedMatchResult,
        createPendingQRTransaction,
        simulateScanAndPay,
        refreshTransactions,
        approveTransaction,
        rejectTransaction,

        toggleLessonCompleted,
        toggleLessonFavorite,
        saveLessonNote,
        submitExamOrPractice,
        resolveMistake,
        refreshLearningState,
        learningSyncStatus,
        cmsRevision,
        notifyCmsContentChanged,
        sendAIMessage,
        syncAiQuota,
        rateAIMessage,
        reportAIMessage,
        clearAIChat,
        purchaseVIP,
        updateProfile,
        toggleTaskCompletion,
        updateStudyHours,
        addOrUpdateLesson,
        addOrUpdateQuestion,
        deleteQuestion,
        addOrUpdateExam,
        uploadRAGDoc,
        toggleRAGDocStatus,
        regradeExam,
        replyFeedback,
        lockUnlockUser,
        resetUserPassword,
        deleteUser,
        updateSystemConfig,
        addAuditLog,
        submitFeedback,
        feedbackModalOpen,
        feedbackModalContext,
        openFeedbackModal,
        closeFeedbackModal,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};
