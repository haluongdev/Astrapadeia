import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Award,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Play,
  RotateCcw,
  BarChart2,
  FileText,
  Lock,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Send,
  Flag,
  Sparkles,
  Check,
  X,
  Bot,
  Search,
  Filter,
  Cloud,
  CloudOff,
  Loader2,
  Trophy,
  BookOpen,
  ShieldCheck,
  TrendingUp
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasActivePermission } from '../routes/screenRegistry';
import { getVipUpgradeCtaState } from '../utils/studentQtvSyncBatch3Helpers';
import { RichLessonContent } from './common/RichLessonContent';
import { resolveQuestionImageUrl } from '../utils/questionMedia';
import {
  getDisplayedOptionEntries,
  getDisplayLabelForOriginalIndex,
} from '../utils/examShuffleUtils';
import { Question, CognitiveLevel, QuestionType, UserExamAnswer, ExamSubmission } from '../types';
import {
  learningApi,
  type ApiExam,
  type ApiExamSection,
  type ApiExamStudentStatus,
  type ApiQuestion,
  type ApiSubmissionResult,
  type ApiExamStatistics,
  type ApiExamLeaderboard,
  type SubmittedAnswerPayload
} from '../services/learningApi';
import {
  normalizeServerSubjectId,
  toServerSubjectCode,
} from '../utils/loadLearningResource';
import { applySeoHeadMetadata } from '../utils/seoHead';
import confetti from 'canvas-confetti';

interface MockExamModuleProps {
  onOpenVIPModal: () => void;
  onAskAIQuestion: (question: Question) => void;
}

const SUBJECT_CODE_LABELS: Record<string, string> = {
  TOAN: 'Toán học',
  TIENG_ANH: 'Tiếng Anh',
  VAT_LI: 'Vật lí',
  HOA_HOC: 'Hóa học',
  SINH_HOC: 'Sinh học',
  LICH_SU: 'Lịch sử',
  DIA_LI: 'Địa lí',
};

const EXAM_TYPE_LABELS: Record<string, string> = {
  thi_thu: 'Đề Thi Thử THPT',
  luyen_de: 'Đề Luyện Tổng Hợp',
  chuyen_de: 'Đề Chuyên Đề',
  kiem_tra_dau_vao: 'Kiểm Tra Đầu Vào',
};

const DIFFICULTY_LABELS: Record<string, { label: string; color: string }> = {
  biet: { label: 'Nhận biết', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  hieu: { label: 'Thông hiểu', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
  van_dung: { label: 'Vận dụng', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  hon_hop: { label: 'Tổng hợp chuẩn Bộ GD&ĐT', color: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' },
};

function mapApiQuestionToUiQuestion(q: ApiQuestion): Question & { sectionId?: string; orderInExam?: number } {
  const formatMap: Record<string, QuestionType> = {
    nhieu_lua_chon: 'choice',
    dung_sai: 'true_false',
    tra_loi_ngan: 'short_answer',
  };
  const levelMap: Record<string, CognitiveLevel> = {
    biet: 'nhan_biet',
    hieu: 'thong_hieu',
    van_dung: 'van_dung',
  };

  const options: string[] | undefined = Array.isArray(q.du_lieu_cau_hoi?.phuong_an)
    ? q.du_lieu_cau_hoi.phuong_an.map((o: unknown) => String(o))
    : undefined;

  let propositions: Question['propositions'] = undefined;
  if (Array.isArray(q.du_lieu_cau_hoi?.menh_de)) {
    const keyMap = (q.dap_an_dung?.menh_de ?? {}) as Record<string, boolean>;
    propositions = q.du_lieu_cau_hoi.menh_de.map((m: any, idx: number) => {
      const id = String(m.id ?? ['a', 'b', 'c', 'd'][idx] ?? `p${idx + 1}`);
      return {
        id,
        text: String(m.text ?? m.noi_dung ?? ''),
        isCorrect: Boolean(keyMap[id]),
      };
    });
  }

  return {
    id: q.ma_cau_hoi,
    subjectId: normalizeServerSubjectId(q.ma_mon),
    grade: (q.khoi_lop as 10 | 11 | 12) || 12,
    chapterId: q.ma_chu_de,
    topic: q.ten_chu_de || q.ma_chu_de,
    type: formatMap[q.dinh_dang_cau] ?? 'choice',
    level: levelMap[q.muc_do] ?? 'nhan_biet',
    content: q.noi_dung,
    imageUrl:
      typeof q.du_lieu_cau_hoi?.imageUrl === 'string' && q.du_lieu_cau_hoi.imageUrl.trim()
        ? q.du_lieu_cau_hoi.imageUrl.trim()
        : undefined,
    options,
    correctOptionIndex:
      typeof q.dap_an_dung?.index === 'number' ? q.dap_an_dung.index : undefined,
    propositions,
    shortAnswerKey:
      q.dap_an_dung?.gia_tri !== undefined ? String(q.dap_an_dung.gia_tri) : undefined,
    explanation: q.loi_giai ?? '',
    accessTier: q.muc_truy_cap ?? 'free',
    status: 'published',
    points: Number(q.diem_toi_da ?? (q.dinh_dang_cau === 'dung_sai' ? 1.0 : q.dinh_dang_cau === 'tra_loi_ngan' ? 0.5 : 0.25)),
    tags: q.the ?? [],
    sectionId: q.phan_thi ?? 'phan_I',
    orderInExam: q.thu_tu_trong_de ?? 1,
  };
}

export const MockExamModule: React.FC<MockExamModuleProps> = ({
  onOpenVIPModal,
  onAskAIQuestion
}) => {
  const {
    currentUser,
    systemConfig,
    subjects: contextSubjects,
    questions,
    examSubmissions,
    submitExamOrPractice,
    refreshLearningState,
    openFeedbackModal,
    activeScreenId,
    screenParams,
    navigateTo
  } = useApp();

  const canPractice = hasActivePermission(currentUser, 'study.practice');
  const canAskAi = hasActivePermission(currentUser, 'ai.self');
  const canSendFeedback = hasActivePermission(currentUser, 'feedback.send');
  const canUseVip = hasActivePermission(currentUser, 'vip.self');
  const vipCta = getVipUpgradeCtaState({
    enableVIPSale: systemConfig.enableVIPSale,
    isVip: currentUser.vipTier === 'vip',
    hasVipPermission: canUseVip,
    defaultLabel: 'Nâng Cấp PRE Để Mở Đề Này',
  });

  // 1. Catalog & Filters state (fetched from PostgreSQL)
  const [dbExams, setDbExams] = useState<ApiExam[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedExamType, setSelectedExamType] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // 2. Pre-Exam Detail Modal state
  const [selectedExamDetail, setSelectedExamDetail] = useState<ApiExam | null>(null);
  const [selectedExamSections, setSelectedExamSections] = useState<ApiExamSection[]>([]);
  const [selectedStudentStatus, setSelectedStudentStatus] = useState<ApiExamStudentStatus | null>(null);
  const [showPreExamModal, setShowPreExamModal] = useState<boolean>(false);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [startingExam, setStartingExam] = useState<boolean>(false);

  // 3. Active Exam Room state (PostgreSQL + Server Clock)
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [activeExam, setActiveExam] = useState<ApiExam | null>(null);
  const [activeSections, setActiveSections] = useState<ApiExamSection[]>([]);
  const [examQuestions, setExamQuestions] = useState<Array<Question & { sectionId?: string; orderInExam?: number }>>([]);
  const [isExamRunning, setIsExamRunning] = useState<boolean>(false);
  const [userAnswers, setUserAnswers] = useState<Record<string, UserExamAnswer>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>('all');

  // Server-authoritative timer refs & state
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);
  const deadlineEpochMsRef = useRef<number | null>(null);
  const serverClockOffsetMsRef = useRef<number>(0); // serverNow - Date.now()
  const perfStartMsRef = useRef<number | null>(null);
  const initialRemainingMsRef = useRef<number>(0);
  const autoSubmitTriggeredRef = useRef<boolean>(false);

  // Auto-save & Offline Queue state
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'offline' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [unsyncedCount, setUnsyncedCount] = useState<number>(0);
  const saveVersionRef = useRef<number>(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAnswersRef = useRef<Record<string, UserExamAnswer>>({});
  const unsyncedQuestionIdsRef = useRef<Set<string>>(new Set());

  // 4. Submit & Result state
  const [showSubmitConfirmModal, setShowSubmitConfirmModal] = useState<boolean>(false);
  const [showMobilePaletteSheet, setShowMobilePaletteSheet] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [examNotice, setExamNotice] = useState<string | null>(null);
  const [examError, setExamError] = useState<string | null>(null);

  const [serverResult, setServerResult] = useState<ApiSubmissionResult | null>(null);
  const [examStats, setExamStats] = useState<ApiExamStatistics | null>(null);
  const [examLeaderboard, setExamLeaderboard] = useState<ApiExamLeaderboard | null>(null);
  const [statsLoading, setStatsLoading] = useState<boolean>(false);
  const [myExamHistory, setMyExamHistory] = useState<any[]>([]);
  const [activeResultTab, setActiveResultTab] = useState<'overview' | 'distribution' | 'review_questions' | 'history'>('overview');

  const getOfflineQueueKey = useCallback(
    (attemptId: string) => `scholyx_exam_offline_${currentUser.id}_${attemptId}`,
    [currentUser.id]
  );

  const getUiIndexKey = useCallback(
    (attemptId: string) => `scholyx_exam_idx_${currentUser.id}_${attemptId}`,
    [currentUser.id]
  );

  // Calibrate monotonic server clock from `deadlineAt` and `serverNow`
  const calibrateServerClock = useCallback((deadlineAt: string | null, serverNow: string, fallbackSeconds: number) => {
    const clientNow = Date.now();
    const parsedServerNow = Date.parse(serverNow);
    const parsedDeadline = deadlineAt ? Date.parse(deadlineAt) : NaN;

    if (Number.isFinite(parsedServerNow) && Number.isFinite(parsedDeadline)) {
      serverClockOffsetMsRef.current = parsedServerNow - clientNow;
      deadlineEpochMsRef.current = parsedDeadline;
      const remMs = Math.max(0, parsedDeadline - parsedServerNow);
      initialRemainingMsRef.current = remMs;
      perfStartMsRef.current = typeof performance !== 'undefined' ? performance.now() : clientNow;
      setSecondsRemaining(Math.max(0, Math.floor(remMs / 1000)));
    } else {
      deadlineEpochMsRef.current = clientNow + fallbackSeconds * 1000;
      initialRemainingMsRef.current = fallbackSeconds * 1000;
      perfStartMsRef.current = typeof performance !== 'undefined' ? performance.now() : clientNow;
      setSecondsRemaining(fallbackSeconds);
    }
  }, []);

  // Nạp danh sách đề thi thật từ PostgreSQL (không dùng fallback đề mẫu cứng)
  const loadExamsCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setExamError(null);
    try {
      const res = await learningApi.listExams({
        subjectId: selectedSubject !== 'all' ? selectedSubject : undefined,
        examType: selectedExamType !== 'all' ? selectedExamType : undefined,
        year: selectedYear !== 'all' ? selectedYear : undefined,
        difficulty: selectedDifficulty !== 'all' ? selectedDifficulty : undefined,
        search: searchQuery.trim() || undefined,
      });
      setDbExams(Array.isArray(res.items) ? res.items : []);
    } catch (err) {
      setDbExams([]);
      setExamError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách đề thi thử từ máy chủ. Vui lòng thử lại.'
      );
    } finally {
      setCatalogLoading(false);
    }
  }, [selectedSubject, selectedExamType, selectedYear, selectedDifficulty, searchQuery]);

  useEffect(() => {
    void loadExamsCatalog();
  }, [loadExamsCatalog]);

  // Load user's exam attempt history from PostgreSQL
  const loadMyHistory = useCallback(async () => {
    if (currentUser.id === 'guest') {
      setMyExamHistory([]);
      return;
    }
    try {
      const res = await learningApi.listMyAttempts();
      if (Array.isArray(res.items)) {
        const examOnly = res.items.filter((a: any) => a.ma_de && a.trang_thai !== 'dang_lam');
        setMyExamHistory(examOnly);
      }
    } catch {
      // ignore
    }
  }, [currentUser.id]);

  useEffect(() => {
    void loadMyHistory();
  }, [loadMyHistory]);

  // Load statistics & leaderboard for an exam
  const loadExamStatisticsAndLeaderboard = useCallback(async (examId: string, attemptId?: string) => {
    setStatsLoading(true);
    try {
      const [stats, board] = await Promise.all([
        learningApi.getExamStatistics(examId, attemptId),
        learningApi.getExamLeaderboard(examId),
      ]);
      setExamStats(stats);
      setExamLeaderboard(board);
    } catch (err) {
      console.warn('Could not load exam statistics:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Flush answers to PostgreSQL Backend
  const flushSaveToServer = useCallback(
    async (attemptId: string, answersToSave: Record<string, UserExamAnswer>, version: number) => {
      if (!attemptId || currentUser.id === 'guest' || !isExamRunning) return;

      const payload: Record<string, SubmittedAnswerPayload> = {};
      for (const [qId, ans] of Object.entries(answersToSave)) {
        payload[qId] = {
          selectedOptionIndex: ans.selectedOptionIndex,
          selectedPropositions: ans.selectedPropositions,
          shortAnswerText: ans.shortAnswerText,
          isFlagged: ans.isFlagged,
        };
      }
      if (Object.keys(payload).length === 0) return;

      // Persist backup in localStorage queue in case of sudden disconnect
      try {
        localStorage.setItem(
          getOfflineQueueKey(attemptId),
          JSON.stringify({
            updatedAt: Date.now(),
            answers: payload,
            unsyncedIds: Array.from(unsyncedQuestionIdsRef.current),
          })
        );
      } catch {
        // ignore storage errors
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setSaveStatus('offline');
        setUnsyncedCount(unsyncedQuestionIdsRef.current.size);
        return;
      }

      setSaveStatus('saving');
      try {
        const res = await learningApi.saveAttemptAnswers(attemptId, payload);
        if (version === saveVersionRef.current) {
          unsyncedQuestionIdsRef.current.clear();
          setUnsyncedCount(0);
          setSaveStatus('saved');
          setIsOnline(true);
          setLastSavedAt(
            res.savedAt
              ? new Date(res.savedAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })
              : new Date().toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })
          );
          try {
            localStorage.removeItem(getOfflineQueueKey(attemptId));
          } catch {
            // ignore
          }
        }
      } catch (err: any) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('hết thời gian') || msg.includes('đã nộp')) {
          // Server already auto-closed the attempt! Fetch the official result immediately.
          void handleAutoSubmitOnTimeout();
          return;
        }
        if (version === saveVersionRef.current) {
          setSaveStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
          setUnsyncedCount(unsyncedQuestionIdsRef.current.size);
        }
      }
    },
    [currentUser.id, isExamRunning, getOfflineQueueKey]
  );

  const scheduleAutoSave = useCallback(
    (nextAnswers: Record<string, UserExamAnswer>, changedQuestionId?: string, immediate = false) => {
      pendingAnswersRef.current = nextAnswers;
      if (changedQuestionId) {
        unsyncedQuestionIdsRef.current.add(changedQuestionId);
        setUnsyncedCount(unsyncedQuestionIdsRef.current.size);
      }

      if (!activeAttemptId || !isExamRunning || currentUser.id === 'guest') return;

      // Save immediately to local offline backup before network request
      try {
        localStorage.setItem(
          getOfflineQueueKey(activeAttemptId),
          JSON.stringify({
            updatedAt: Date.now(),
            answers: nextAnswers,
            unsyncedIds: Array.from(unsyncedQuestionIdsRef.current),
          })
        );
      } catch {
        // ignore
      }

      saveVersionRef.current += 1;
      const currentVersion = saveVersionRef.current;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setSaveStatus('offline');
        return;
      }

      setSaveStatus('saving');
      if (immediate) {
        void flushSaveToServer(activeAttemptId, nextAnswers, currentVersion);
      } else {
        saveTimerRef.current = setTimeout(() => {
          void flushSaveToServer(activeAttemptId, nextAnswers, currentVersion);
        }, 400);
      }
    },
    [activeAttemptId, isExamRunning, currentUser.id, getOfflineQueueKey, flushSaveToServer]
  );

  // Network online/offline event listeners & automatic resync
  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
      if (isExamRunning) {
        setSaveStatus('offline');
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (activeAttemptId && isExamRunning) {
        const v = ++saveVersionRef.current;
        void flushSaveToServer(activeAttemptId, pendingAnswersRef.current, v);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [activeAttemptId, isExamRunning, flushSaveToServer]);

  // Restore active exam session from Backend PostgreSQL when entering exam-room or reloading page
  const restoreActiveSessionFromServer = useCallback(
    async (targetExamId?: string) => {
      if (currentUser.id === 'guest') return;
      try {
        const res = await learningApi.getActiveExamSession(targetExamId);
        if (res.active && res.attemptId && res.exam && Array.isArray(res.questions)) {
          const mappedQuestions = res.questions.map(mapApiQuestionToUiQuestion);
          const restoredAnswers: Record<string, UserExamAnswer> = {};
          if (res.savedAnswers) {
            for (const [qId, payload] of Object.entries(res.savedAnswers)) {
              restoredAnswers[qId] = {
                questionId: qId,
                selectedOptionIndex: payload.selectedOptionIndex,
                selectedPropositions: payload.selectedPropositions,
                shortAnswerText: payload.shortAnswerText,
                isFlagged: payload.isFlagged,
              };
            }
          }

          // Merge any newer offline unsynced answers from localStorage without letting old data overwrite new
          let hasOfflineUnsynced = false;
          try {
            const rawOffline = localStorage.getItem(getOfflineQueueKey(res.attemptId));
            if (rawOffline) {
              const parsed = JSON.parse(rawOffline);
              if (parsed && parsed.answers && typeof parsed.answers === 'object') {
                for (const [qId, offAns] of Object.entries(parsed.answers as Record<string, UserExamAnswer>)) {
                  restoredAnswers[qId] = {
                    ...(restoredAnswers[qId] ?? {}),
                    ...offAns,
                    questionId: qId,
                  };
                  unsyncedQuestionIdsRef.current.add(qId);
                  hasOfflineUnsynced = true;
                }
              }
            }
          } catch {
            // ignore
          }

          setActiveAttemptId(res.attemptId);
          setActiveExam(res.exam);
          setActiveSections(res.sections ?? []);
          setExamQuestions(mappedQuestions);
          setUserAnswers(restoredAnswers);
          pendingAnswersRef.current = restoredAnswers;
          autoSubmitTriggeredRef.current = false;
          setIsExamRunning(true);
          setSaveStatus(hasOfflineUnsynced ? 'saving' : 'saved');

          calibrateServerClock(
            res.deadlineAt ?? null,
            res.serverNow,
            res.remainingSeconds ?? res.exam.thoi_gian_phut * 60
          );

          const savedIdx = Number(localStorage.getItem(getUiIndexKey(res.attemptId)) || 0);
          setCurrentQuestionIndex(
            Number.isInteger(savedIdx) && savedIdx >= 0 && savedIdx < mappedQuestions.length ? savedIdx : 0
          );

          if (hasOfflineUnsynced) {
            const v = ++saveVersionRef.current;
            void flushSaveToServer(res.attemptId, restoredAnswers, v);
          }
        }
      } catch (err) {
        console.warn('Could not restore active exam session:', err);
      }
    },
    [currentUser.id, getOfflineQueueKey, getUiIndexKey, calibrateServerClock, flushSaveToServer]
  );

  // Sync route navigation (`exam-catalog`, `exam-room`, `exam-result`), hỗ trợ mở đề bằng cả `examId` lẫn SEO `slug`
  useEffect(() => {
    const examKey = String(screenParams?.examId || screenParams?.slug || '').trim();
    if (activeScreenId === 'exam-catalog' && examKey && !showPreExamModal) {
      let active = true;
      void learningApi
        .getExamDetail(examKey)
        .then((detail) => {
          if (!active || !detail?.exam) return;
          setSelectedExamDetail(detail.exam);
          setSelectedExamSections(detail.sections ?? []);
          setSelectedStudentStatus(detail.studentStatus ?? null);
          setShowPreExamModal(true);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
    if (activeScreenId === 'exam-room' && !isExamRunning) {
      void restoreActiveSessionFromServer(examKey || undefined);
    } else if (activeScreenId === 'exam-result') {
      setIsExamRunning(false);
      const targetSubId = screenParams?.submissionId || screenParams?.attemptId;
      if (targetSubId && currentUser.id !== 'guest' && (!serverResult || serverResult.attemptId !== targetSubId)) {
        learningApi
          .getExamAttemptResult(targetSubId)
          .then((res) => {
            setServerResult(res);
            if (res.examId) {
              void loadExamStatisticsAndLeaderboard(res.examId, res.attemptId);
            }
          })
          .catch(() => {});
      } else if (!serverResult && myExamHistory.length > 0 && currentUser.id !== 'guest') {
        const latest = myExamHistory[0];
        if (latest?.ma_bai_lam) {
          learningApi
            .getExamAttemptResult(latest.ma_bai_lam)
            .then((res) => {
              setServerResult(res);
              if (res.examId) {
                void loadExamStatisticsAndLeaderboard(res.examId, res.attemptId);
              }
            })
            .catch(() => {});
        }
      }
    }
  }, [
    activeScreenId,
    isExamRunning,
    showPreExamModal,
    screenParams?.examId,
    screenParams?.slug,
    screenParams?.submissionId,
    screenParams?.attemptId,
    currentUser.id,
    serverResult,
    myExamHistory,
    restoreActiveSessionFromServer,
    loadExamStatisticsAndLeaderboard,
  ]);

  // Đồng bộ thẻ SEO (document.title, description, og:*) khi mở chi tiết đề hoặc đang làm bài thi
  useEffect(() => {
    const targetExam = activeExam || (showPreExamModal ? selectedExamDetail : null);
    if (!targetExam) return;
    return applySeoHeadMetadata({
      title: targetExam.meta_title || targetExam.tieu_de,
      description:
        targetExam.meta_description ||
        `Đề thi thử ${targetExam.ten_mon || targetExam.ma_mon} — ${targetExam.thoi_gian_phut} phút chuẩn QĐ 764`,
      ogImage: targetExam.og_image,
    });
  }, [activeExam, selectedExamDetail, showPreExamModal]);

  // Persist current question index for quick reload restoration
  useEffect(() => {
    if (activeAttemptId && isExamRunning) {
      try {
        localStorage.setItem(getUiIndexKey(activeAttemptId), String(currentQuestionIndex));
      } catch {
        // ignore
      }
    }
  }, [currentQuestionIndex, activeAttemptId, isExamRunning, getUiIndexKey]);

  // Monotonic countdown timer driven by Server deadline & performance.now()
  // Immune to user changing Windows/Browser system clock!
  useEffect(() => {
    if (!isExamRunning) return;

    const tick = () => {
      let remSec = 0;
      if (perfStartMsRef.current !== null) {
        const elapsedSinceCalibration =
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - perfStartMsRef.current;
        const remMs = Math.max(0, initialRemainingMsRef.current - elapsedSinceCalibration);
        remSec = Math.floor(remMs / 1000);
      } else if (deadlineEpochMsRef.current !== null) {
        const estimatedServerNow = Date.now() + serverClockOffsetMsRef.current;
        remSec = Math.max(0, Math.floor((deadlineEpochMsRef.current - estimatedServerNow) / 1000));
      }

      setSecondsRemaining(remSec);

      if (remSec <= 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        void handleAutoSubmitOnTimeout();
      }
    };

    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [isExamRunning]);

  // Open pre-exam information modal (mở ngay tức thì < 20ms cho đề Quốc gia chương trình mới)
  const handleOpenExamInfo = async (exam: ApiExam) => {
    setExamError(null);
    setSelectedExamDetail(exam);
    setSelectedExamSections([]);
    setSelectedStudentStatus(null);
    setShowPreExamModal(true);

    setDetailLoading(true);
    try {
      const detail = await learningApi.getExamDetail(exam.ma_de);
      setSelectedExamDetail(detail.exam);
      setSelectedExamSections(detail.sections ?? []);
      setSelectedStudentStatus(detail.studentStatus ?? null);
    } catch (err) {
      setExamError(
        err instanceof Error
          ? err.message
          : 'Không thể tải thông tin chi tiết đề thi từ máy chủ.'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  // Start or resume an exam session on Backend PostgreSQL (100% server-authoritative)
  const handleStartExam = async () => {
    const examDetail = selectedExamDetail;
    if (!examDetail) return;
    setExamError(null);

    if (currentUser.id === 'guest') {
      setShowPreExamModal(false);
      navigateTo('auth-login');
      return;
    }

    if (!canPractice) {
      setShowPreExamModal(false);
      setExamError('Quyền thi thử & luyện tập (study.practice) hiện đang bị Quản trị viên tạm tắt trên vai trò của bạn.');
      return;
    }

    if (
      selectedExamDetail.muc_truy_cap === 'vip' &&
      currentUser.vipTier !== 'vip' &&
      !selectedStudentStatus?.isVipAccount
    ) {
      setShowPreExamModal(false);
      if (vipCta.disabled) {
        setExamError(vipCta.detailMessage || 'Đề thi yêu cầu gói PRE. Hiện không thể đăng ký mới gói PRE.');
      } else {
        onOpenVIPModal();
      }
      return;
    }

    setStartingExam(true);
    try {
      const res = await learningApi.startOrRecoverExam(examDetail.ma_de);
      const mappedQuestions = (res.questions ?? []).map(mapApiQuestionToUiQuestion);
      if (mappedQuestions.length === 0) {
        setExamError('Đề thi hiện chưa có câu hỏi hợp lệ để bắt đầu làm bài.');
        return;
      }
      const restoredAnswers: Record<string, UserExamAnswer> = {};
      if (res.savedAnswers) {
        for (const [qId, payload] of Object.entries(res.savedAnswers)) {
          restoredAnswers[qId] = {
            questionId: qId,
            selectedOptionIndex: payload.selectedOptionIndex,
            selectedPropositions: payload.selectedPropositions,
            shortAnswerText: payload.shortAnswerText,
            isFlagged: payload.isFlagged,
          };
        }
      }

      setActiveAttemptId(res.attemptId);
      setActiveExam(res.exam);
      setActiveSections(res.sections ?? []);
      setExamQuestions(mappedQuestions);
      setUserAnswers(restoredAnswers);
      pendingAnswersRef.current = restoredAnswers;
      unsyncedQuestionIdsRef.current.clear();
      setUnsyncedCount(0);
      setCurrentQuestionIndex(0);
      setActiveSectionFilter('all');
      autoSubmitTriggeredRef.current = false;
      setIsExamRunning(true);
      setShowPreExamModal(false);
      setServerResult(null);
      setSaveStatus('saved');
      setLastSavedAt(
        new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );

      calibrateServerClock(
        res.deadlineAt,
        res.serverNow,
        res.remainingSeconds ?? res.exam.thoi_gian_phut * 60
      );

      if (res.recovered) {
        setExamNotice('Hệ thống đã khôi phục phiên thi đang diễn ra và toàn bộ đáp án đã lưu của bạn.');
      } else {
        setExamNotice(null);
      }

      navigateTo('exam-room', { examId: res.exam.ma_de, attemptId: res.attemptId });
    } catch (err: any) {
      const code = String(err?.code || '');
      const rawMsg = err instanceof Error ? err.message : 'Không thể bắt đầu bài thi.';
      if (code === 'VIP_REQUIRED' || rawMsg.includes('VIP')) {
        setShowPreExamModal(false);
        if (vipCta.disabled) {
          setExamError(vipCta.detailMessage || rawMsg);
        } else {
          onOpenVIPModal();
        }
      } else if (code === 'MAX_ATTEMPTS_REACHED') {
        setShowPreExamModal(false);
        setExamError(rawMsg || 'Bạn đã sử dụng hết số lượt làm bài tối đa của đề thi này.');
      } else if (code === 'EXAM_NOT_OPEN') {
        setShowPreExamModal(false);
        setExamError(rawMsg || 'Đề thi chưa đến thời gian mở.');
      } else if (code === 'EXAM_CLOSED') {
        setShowPreExamModal(false);
        setExamError(rawMsg || 'Đề thi đã kết thúc thời gian làm bài.');
      } else {
        setShowPreExamModal(false);
        setExamError(rawMsg);
      }
    } finally {
      setStartingExam(false);
    }
  };

  // Submit exam to Backend PostgreSQL (both manual and auto-timeout)
  const executeExamSubmit = async (isAutoTimeout = false) => {
    if (!activeAttemptId || isSubmitting) return;
    setIsSubmitting(true);
    setExamError(null);

    try {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      const payload: Record<string, SubmittedAnswerPayload> = {};
      for (const [qId, ans] of Object.entries(pendingAnswersRef.current)) {
        payload[qId] = {
          selectedOptionIndex: ans.selectedOptionIndex,
          selectedPropositions: ans.selectedPropositions,
          shortAnswerText: ans.shortAnswerText,
          isFlagged: ans.isFlagged,
        };
      }

      const result = await learningApi.submitExamAttempt(activeAttemptId, payload);
      try {
        localStorage.removeItem(getOfflineQueueKey(activeAttemptId));
        localStorage.removeItem(getUiIndexKey(activeAttemptId));
      } catch {
        // ignore
      }

      // Build compatible ExamSubmission object for AppContext sync
      const partScores: Record<string, number> = {};
      if (result.sectionBreakdown) {
        for (const [secKey, secVal] of Object.entries(result.sectionBreakdown)) {
          partScores[secKey] = secVal.earned;
        }
      }
      const topicBreakdownSimple: Record<string, { total: number; correct: number }> = {};
      for (const [tId, tVal] of Object.entries(result.topicBreakdown || {})) {
        topicBreakdownSimple[tVal.topicName || tId] = {
          total: tVal.total,
          correct: tVal.correct,
        };
      }

      const sub: ExamSubmission = {
        id: result.attemptId,
        examId: result.examId || activeExam?.ma_de || '',
        examTitle: result.examTitle || activeExam?.tieu_de || 'Đề thi thử THPT',
        subjectId: normalizeServerSubjectId(result.subjectId || activeExam?.ma_mon || 'TOAN'),
        userId: currentUser.id,
        startedAt: result.startedAt || new Date().toISOString(),
        submittedAt: result.submittedAt || new Date().toISOString(),
        durationSeconds: result.durationSeconds,
        answers: pendingAnswersRef.current,
        score: result.score,
        maxScore: result.maxScore,
        correctCount: result.correctCount,
        wrongCount: result.wrongCount,
        unansweredCount: result.unansweredCount,
        partScores,
        topicBreakdown: topicBreakdownSimple,
      };

      submitExamOrPractice(sub);
      setServerResult(result);
      setIsExamRunning(false);
      setShowSubmitConfirmModal(false);
      setActiveResultTab('overview');

      if (isAutoTimeout || result.autoSubmitted) {
        setExamNotice(
          'Đã hết thời gian làm bài! Hệ thống máy chủ đã tự động khóa phiên thi, chấm điểm từ các đáp án đã lưu gần nhất và ghi nhận kết quả.'
        );
      } else {
        setExamNotice('Nộp bài thi thành công! Kết quả đã được chấm và lưu.');
      }

      const targetExamId = result.examId || activeExam?.ma_de;
      if (targetExamId) {
        void loadExamStatisticsAndLeaderboard(targetExamId, result.attemptId);
      }
      void loadMyHistory();
      void loadExamsCatalog();
      void refreshLearningState();

      navigateTo('exam-result', { submissionId: result.attemptId, examId: targetExamId });

      if (result.score >= 8.0) {
        try {
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
        } catch {
          // ignore
        }
      }
    } catch (err) {
      setExamError(
        err instanceof Error
          ? err.message
          : 'Có lỗi xảy ra khi nộp bài thi. Đáp án của bạn vẫn được lưu an toàn, vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAutoSubmitOnTimeout = async () => {
    await executeExamSubmit(true);
  };

  // Helper to check if a question has been answered
  const isQuestionAnswered = (q: Question, ans?: UserExamAnswer): boolean => {
    if (!ans) return false;
    if (q.type === 'choice') return typeof ans.selectedOptionIndex === 'number';
    if (q.type === 'true_false') {
      return Boolean(ans.selectedPropositions && Object.keys(ans.selectedPropositions).length > 0);
    }
    if (q.type === 'short_answer') return Boolean(ans.shortAnswerText && ans.shortAnswerText.trim().length > 0);
    if (q.type !== 'choice' && q.type !== 'true_false' && q.type !== 'short_answer') return false;
    return false;
  };

  const answeredCount = examQuestions.filter((q) => isQuestionAnswered(q, userAnswers[q.id])).length;
  const unansweredCount = Math.max(0, examQuestions.length - answeredCount);
  const flaggedCount = examQuestions.filter((q) => userAnswers[q.id]?.isFlagged).length;

  const currentQ = examQuestions[currentQuestionIndex];

  // Handlers for updating answers in exam room
  const handleSelectOption = (idx: number) => {
    if (!currentQ || !isExamRunning) return;
    setUserAnswers((prev) => {
      const next = {
        ...prev,
        [currentQ.id]: {
          ...prev[currentQ.id],
          questionId: currentQ.id,
          selectedOptionIndex: idx,
        },
      };
      scheduleAutoSave(next, currentQ.id, false);
      return next;
    });
  };

  const handleSelectProposition = (propId: string, val: boolean) => {
    if (!currentQ || !isExamRunning) return;
    setUserAnswers((prev) => {
      const curProps = prev[currentQ.id]?.selectedPropositions || {};
      const next = {
        ...prev,
        [currentQ.id]: {
          ...prev[currentQ.id],
          questionId: currentQ.id,
          selectedPropositions: {
            ...curProps,
            [propId]: val,
          },
        },
      };
      scheduleAutoSave(next, currentQ.id, false);
      return next;
    });
  };

  const handleShortAnswerChange = (val: string) => {
    if (!currentQ || !isExamRunning) return;
    setUserAnswers((prev) => {
      const next = {
        ...prev,
        [currentQ.id]: {
          ...prev[currentQ.id],
          questionId: currentQ.id,
          shortAnswerText: val,
        },
      };
      scheduleAutoSave(next, currentQ.id, false);
      return next;
    });
  };


  const handleToggleFlag = (questionId: string) => {
    if (!isExamRunning) return;
    setUserAnswers((prev) => {
      const curFlag = Boolean(prev[questionId]?.isFlagged);
      const next = {
        ...prev,
        [questionId]: {
          ...prev[questionId],
          questionId,
          isFlagged: !curFlag,
        },
      };
      scheduleAutoSave(next, questionId, true);
      return next;
    });
  };

  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins} phút ${String(rem).padStart(2, '0')} giây`;
  };

  return (
    <div className={isExamRunning && activeScreenId !== 'exam-result' ? 'space-y-6 pb-28 lg:pb-8' : 'space-y-6 pb-16'}>
      {/* Top Banner Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-indigo-500/25">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-cyan-400">
            <Award className="w-4 h-4" />
            <span>Phòng Thi Thử Chuẩn Tốt Nghiệp THPT</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            {isExamRunning && activeExam
              ? activeExam.tieu_de
              : 'Hệ Thống Đề Thi Thử & Đánh Giá Năng Lực Quốc Gia'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Đồng hồ máy chủ chống gian lận • Tự động lưu đáp án PostgreSQL • Chấm điểm chuẩn BR-SCORE & Phổ điểm thực tế
          </p>
        </div>

        {isExamRunning && (
          <div className="flex flex-wrap items-center gap-3">
            {/* Auto-save & Connection Indicator */}
            <div
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                !isOnline || saveStatus === 'offline'
                  ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                  : saveStatus === 'saving'
                  ? 'bg-indigo-950/60 border-indigo-500/40 text-cyan-300'
                  : saveStatus === 'error'
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                  : 'bg-emerald-950/50 border-emerald-500/30 text-emerald-300'
              }`}
            >
              {!isOnline || saveStatus === 'offline' ? (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                  <span>Mất kết nối ({unsyncedCount} câu chờ đồng bộ)</span>
                </>
              ) : saveStatus === 'saving' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                  <span>Đang lưu...</span>
                </>
              ) : saveStatus === 'error' ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  <span>Lỗi lưu ({unsyncedCount} câu chưa đồng bộ)</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Đã lưu {lastSavedAt ? `lúc ${lastSavedAt}` : ''}</span>
                </>
              )}
            </div>

            {/* Server Countdown Clock */}
            <div
              data-testid="exam-countdown-timer"
              className={`flex items-center gap-2 px-4 py-2 rounded-xl border font-mono text-base font-bold ${
                secondsRemaining <= 300
                  ? 'bg-rose-950/70 border-rose-500 text-rose-200 animate-pulse'
                  : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
              }`}
            >
              <Clock className="w-4 h-4 text-rose-400" />
              <span>
                {String(Math.floor(secondsRemaining / 60)).padStart(2, '0')}:
                {String(secondsRemaining % 60).padStart(2, '0')}
              </span>
            </div>

            <button
              onClick={() => setShowSubmitConfirmModal(true)}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs shadow-lg shadow-emerald-500/30 hover:opacity-90 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Nộp Bài Thi</span>
            </button>
          </div>
        )}
      </div>

      {/* Offline Warning Banner */}
      {!isOnline && isExamRunning && (
        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CloudOff className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <strong className="block text-amber-100">Cảnh báo mất kết nối Internet!</strong>
              <span>
                Đáp án của bạn đang được giữ an toàn tại trình duyệt ({unsyncedCount} thay đổi chờ đồng bộ). Hệ thống sẽ tự động đồng bộ lên máy chủ PostgreSQL ngay khi có mạng trở lại.
              </span>
            </div>
          </div>
        </div>
      )}

      {examNotice && (
        <div className="p-3.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 text-xs flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{examNotice}</span>
          </div>
          <button
            onClick={() => setExamNotice(null)}
            className="text-slate-400 hover:text-white text-xs ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {examError && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{examError}</span>
          </div>
          <button
            onClick={() => setExamError(null)}
            className="text-slate-400 hover:text-white text-xs ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* =====================================================================
          SCREEN 13: EXAM CATALOG & MULTI-DIMENSIONAL FILTERS
         ===================================================================== */}
      {activeScreenId === 'exam-catalog' ||
      (!isExamRunning && activeScreenId !== 'exam-room' && activeScreenId !== 'exam-result') ? (
        <div className="space-y-6">
          {/* Multi-Dimensional Filter Panel */}
          <div className="p-5 rounded-2xl cosmic-card border border-white/10 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase text-cyan-300">
                <Filter className="w-4 h-4" />
                <span>Bộ Lọc Đề Thi Thử</span>
              </div>

              {/* Search Input */}
              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên đề, mã đề, môn học..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Subject Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <button
                onClick={() => setSelectedSubject('all')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border cursor-pointer ${
                  selectedSubject === 'all'
                    ? 'bg-indigo-600 text-white border-cyan-400/50'
                    : 'bg-[#0a0e22] text-slate-300 border-white/5 hover:text-white'
                }`}
              >
                Tất Cả Môn
              </button>
              {(contextSubjects.length > 0
                ? contextSubjects.map((s) => [toServerSubjectCode(s.code || s.id), s.name] as [string, string])
                : Object.entries(SUBJECT_CODE_LABELS)
              ).map(([code, name]) => (
                <button
                  key={code}
                  onClick={() => setSelectedSubject(code)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border cursor-pointer ${
                    selectedSubject === code
                      ? 'bg-indigo-600 text-white border-cyan-400/50'
                      : 'bg-[#0a0e22] text-slate-300 border-white/5 hover:text-white'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>

            {/* Secondary Filters: Exam Type, Year, Difficulty */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">1. Loại đề thi</label>
                <select
                  aria-label="Lọc theo loại đề thi"
                  value={selectedExamType}
                  onChange={(e) => setSelectedExamType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="all">Tất cả loại đề</option>
                  <option value="thi_thu">Đề thi thử THPT Quốc gia</option>
                  <option value="luyen_de">Đề luyện tổng hợp</option>
                  <option value="chuyen_de">Đề chuyên đề trọng tâm</option>
                  <option value="kiem_tra_dau_vao">Đề kiểm tra đầu vào</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">2. Năm thi</label>
                <select
                  aria-label="Lọc theo năm thi"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="all">Tất cả các năm</option>
                  <option value="2026">Năm 2026 (Chuẩn mới)</option>
                  <option value="2025">Năm 2025</option>
                  <option value="2024">Năm 2024</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">3. Mức độ nhận thức / Độ khó</label>
                <select
                  aria-label="Lọc theo độ khó"
                  value={selectedDifficulty}
                  onChange={(e) => setSelectedDifficulty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="all">Tất cả mức độ</option>
                  <option value="hon_hop">Tổng hợp chuẩn (4:3:3)</option>
                  <option value="biet">Nhận biết (Cơ bản)</option>
                  <option value="hieu">Thông hiểu (Trung bình - Khá)</option>
                  <option value="van_dung">Vận dụng & Vận dụng cao</option>
              </select>
            </div>
          </div>

          {selectedSubject !== 'all' && (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-indigo-500/15 border border-indigo-400/35">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 shrink-0">
                  <BookOpen className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-bold text-white truncate">
                  Đang lọc môn: {SUBJECT_CODE_LABELS[selectedSubject] || selectedSubject}
                </span>
              </div>
              <button
                type="button"
                aria-label="Xóa bộ lọc môn học"
                onClick={() => setSelectedSubject('all')}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

          {/* Exam Cards Listing */}
          {catalogLoading ? (
            <div className="p-12 rounded-2xl cosmic-card border border-white/5 flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
              <span className="text-xs">Đang tải danh sách đề thi từ cơ sở dữ liệu PostgreSQL...</span>
            </div>
          ) : dbExams.length === 0 ? (
            <div className="p-10 rounded-2xl cosmic-card border border-white/5 text-center space-y-3">
              <FileText className="w-10 h-10 text-slate-500 mx-auto" />
              <h4 className="text-base font-bold text-white">Không Tìm Thấy Đề Thi Phù Hợp</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Không có đề thi nào khớp với tổ hợp bộ lọc hiện tại. Hãy thử đặt lại bộ lọc môn học, năm thi hoặc độ khó.
              </p>
              <button
                onClick={() => {
                  setSelectedSubject('all');
                  setSelectedExamType('all');
                  setSelectedYear('all');
                  setSelectedDifficulty('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 transition cursor-pointer"
              >
                Đặt Lại Bộ Lọc
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {dbExams.map((exam) => {
                const isVIP = exam.muc_truy_cap === 'vip';
                const isLocked = isVIP && currentUser.vipTier !== 'vip';
                const diffMeta = DIFFICULTY_LABELS[exam.muc_do_de || 'hon_hop'] ?? DIFFICULTY_LABELS.hon_hop;
                const mySub = myExamHistory.find((h) => h.ma_de === exam.ma_de);
                const subjectName = exam.ten_mon || SUBJECT_CODE_LABELS[exam.ma_mon] || exam.ma_mon;

                return (
                  <div
                    key={exam.ma_de}
                    data-testid={`exam-card-${exam.ma_de}`}
                    className="p-6 rounded-2xl cosmic-card border border-white/5 hover:border-indigo-500/30 transition flex flex-col justify-between space-y-4 box-lift"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                            {subjectName}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            {EXAM_TYPE_LABELS[exam.loai_de] || exam.loai_de}
                          </span>
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${diffMeta.color}`}>
                            {diffMeta.label}
                          </span>
                        </div>

                        {isLocked ? (
                          <span className="flex items-center gap-1 text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                            <Lock className="w-3 h-3" /> PRE
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                            {exam.muc_truy_cap === 'vip' ? 'PRE (Đã mở)' : 'Miễn phí'}
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-base text-white hover:text-cyan-300 transition">
                        {exam.tieu_de}
                      </h3>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 font-mono">
                        <span className="text-slate-300">{exam.tieu_de}</span>
                        <span>•</span>
                        <span>Năm thi: <strong className="text-slate-200">{exam.nam || 2026}</strong></span>
                        <span>•</span>
                        <span>Trạng thái: <strong className="text-emerald-400">Đã xuất bản</strong></span>
                      </div>
                    </div>

                    {/* Exam Specs Grid */}
                    <div className="grid grid-cols-4 gap-2 py-3 border-y border-white/5 text-xs text-slate-300">
                      <div>
                        <span className="text-slate-500 block text-[10px]">Số câu hỏi</span>
                        <strong className="text-white">{exam.so_cau_thuc_te ?? 0} câu</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Thời gian</span>
                        <strong className="text-white">{exam.thoi_gian_phut} phút</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Thang điểm</span>
                        <strong className="text-cyan-400">{Number(exam.thang_diem || 10).toFixed(1)}đ</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Số lượt thi</span>
                        <strong className="text-amber-300">{exam.so_luot_thi ?? 0} lượt</strong>
                      </div>
                    </div>

                    {/* Footer Action */}
                    <div className="flex items-center justify-between pt-1">
                      {mySub ? (
                        <button
                          onClick={() => {
                            learningApi
                              .getExamAttemptResult(mySub.ma_bai_lam)
                              .then((res) => {
                                setServerResult(res);
                                void loadExamStatisticsAndLeaderboard(exam.ma_de, mySub.ma_bai_lam);
                                navigateTo('exam-result', { submissionId: mySub.ma_bai_lam, examId: exam.ma_de });
                              })
                              .catch(() => {});
                          }}
                          className="text-xs font-semibold text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Đã thi: {Number(mySub.tong_diem ?? 0).toFixed(2)}đ (Xem KQ)</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {(exam.so_luot_thi ?? 0) >= 30 ? '📊 Đã mở Phổ điểm thống kê' : `Cấu trúc ${exam.so_phan || 3} phần thi`}
                        </span>
                      )}

                      <button
                        onClick={() => void handleOpenExamInfo(exam)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                          isLocked
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30'
                            : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30'
                        }`}
                      >
                        <span>{isLocked ? 'Xem Thông Tin (PRE)' : mySub ? 'Xem Thông Tin / Thi Lại' : 'Xem Thông Tin & Thi'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeScreenId === 'exam-result' ? (
        /* =====================================================================
           SCREEN 15: EXAM RESULT, SCORE DISTRIBUTION (>=30) & LEADERBOARD
           ===================================================================== */
        serverResult ? (
          <div className="space-y-6">
            {/* Result Sub-Navigation Tabs */}
            <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#080c1d] border border-white/5 overflow-x-auto">
              <button
                onClick={() => setActiveResultTab('overview')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  activeResultTab === 'overview'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>1. Tổng Quan Kết Quả</span>
              </button>
              <button
                onClick={() => {
                  setActiveResultTab('distribution');
                  if (serverResult.examId && (!examStats || examStats.examId !== serverResult.examId)) {
                    void loadExamStatisticsAndLeaderboard(serverResult.examId, serverResult.attemptId);
                  }
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  activeResultTab === 'distribution'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>2. Phổ Điểm Thống Kê</span>
              </button>
              <button
                onClick={() => setActiveResultTab('review_questions')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  activeResultTab === 'review_questions'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>3. Xem Lại Bài Thi & Lời Giải ({serverResult.items?.length ?? 0} câu)</span>
              </button>
              <button
                onClick={() => setActiveResultTab('history')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  activeResultTab === 'history'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>4. Lịch Sử Thi Thử ({myExamHistory.length})</span>
              </button>
            </div>

            {/* TAB 1: OVERVIEW */}
            {activeResultTab === 'overview' && (
              <div className="space-y-6">
                <div className="p-6 sm:p-8 rounded-2xl cosmic-card border border-indigo-500/30 text-center space-y-5">
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="font-mono text-cyan-400 font-bold bg-cyan-950/40 px-2.5 py-0.5 rounded border border-cyan-500/30">
                      {/* Attempt identifier intentionally hidden */}
                    </span>
                    <span className="text-slate-500">•</span>
                    <span className="text-slate-300">
                      Môn thi: <strong className="text-white">{serverResult.subjectName || serverResult.subjectId}</strong>
                    </span>
                    <span className="text-slate-500">•</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                        serverResult.status === 'cho_cham'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {serverResult.status === 'cho_cham' ? 'Kết quả đang được xử lý' : 'Đã chấm hoàn tất'}
                    </span>
                  </div>

                  <h3 className="text-lg sm:text-xl font-bold text-white">
                    {serverResult.examTitle || activeExam?.tieu_de || 'Kết Quả Bài Thi Thử'}
                  </h3>

                  <div className="text-6xl font-black text-cyan-300 font-space tracking-tight">
                    {Number(serverResult.score).toFixed(2)}{' '}
                    <span className="text-lg text-slate-400 font-normal">
                      / {Number(serverResult.maxScore || 10).toFixed(2)} (Thang điểm {serverResult.examScale ?? 10})
                    </span>
                  </div>

                  <p className="text-xs text-slate-300">
                    Thời gian hoàn thành: <strong>{formatDuration(serverResult.durationSeconds)}</strong>
                    {serverResult.submittedAt && (
                      <>
                        {' '}
                        • Nộp lúc:{' '}
                        <strong>
                          {new Date(serverResult.submittedAt).toLocaleTimeString('vi-VN')}{' '}
                          {new Date(serverResult.submittedAt).toLocaleDateString('vi-VN')}
                        </strong>
                      </>
                    )}
                  </p>

                  {/* Correct / Wrong / Unanswered Summary */}
                  <div className="max-w-xl mx-auto grid grid-cols-3 gap-3 pt-1 text-center">
                    <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30">
                      <div className="text-[10px] text-emerald-300 font-bold uppercase">Số Câu Đúng</div>
                      <div className="text-xl font-black text-emerald-400">{serverResult.correctCount} câu</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/30">
                      <div className="text-[10px] text-rose-300 font-bold uppercase">Số Câu Sai</div>
                      <div className="text-xl font-black text-rose-400">{serverResult.wrongCount} câu</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-700">
                      <div className="text-[10px] text-slate-400 font-bold uppercase">Số Câu Bỏ Trống</div>
                      <div className="text-xl font-black text-slate-300">{serverResult.unansweredCount} câu</div>
                    </div>
                  </div>

                  {/* Section Breakdown (Điểm từng phần) */}
                  {serverResult.sectionBreakdown && Object.keys(serverResult.sectionBreakdown).length > 0 && (
                    <div className="max-w-3xl mx-auto pt-3 text-left space-y-2">
                      <h4 className="text-xs font-bold uppercase text-slate-300">Điểm Theo Từng Phần Thi:</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {Object.values(serverResult.sectionBreakdown).map((sec) => (
                          <div
                            key={sec.sectionId}
                            className="p-3.5 rounded-xl bg-[#0b0f24] border border-white/10 space-y-1"
                          >
                            <div className="text-[11px] font-semibold text-slate-300 line-clamp-1">
                              {sec.sectionName}
                            </div>
                            <div className="flex items-baseline justify-between">
                              <span className="text-lg font-black text-cyan-400">
                                {sec.earned.toFixed(2)} / {sec.max.toFixed(2)}đ
                              </span>
                              <span className="text-[11px] text-slate-400">
                                Đúng {sec.correct}/{sec.total} câu
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Topic Breakdown & Weak Topics Analysis */}
                  {serverResult.topicBreakdown && Object.keys(serverResult.topicBreakdown).length > 0 && (
                    <div className="max-w-3xl mx-auto pt-3 text-left space-y-3">
                      <h4 className="text-xs font-bold uppercase text-slate-300">
                        Điểm Theo Chủ Đề & Phân Tích Chủ Đề Còn Yếu:
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {Object.entries(serverResult.topicBreakdown).map(([tId, tb]) => {
                          const ratio = tb.max > 0 ? Math.round((tb.earned / tb.max) * 100) : 0;
                          const isWeak = ratio < 60;
                          return (
                            <div
                              key={tId}
                              className={`p-3.5 rounded-xl border space-y-1.5 ${
                                isWeak
                                  ? 'bg-rose-950/20 border-rose-500/30'
                                  : 'bg-[#0b0f24] border-white/10'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-white">{tb.topicName || tId}</span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    isWeak
                                      ? 'bg-rose-500/20 text-rose-300'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                  }`}
                                >
                                  {isWeak ? 'Cần ôn tập thêm' : 'Đạt yêu cầu'} ({ratio}%)
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-400">
                                <span>
                                  Điểm đạt: <strong className="text-slate-200">{tb.earned.toFixed(2)}/{tb.max.toFixed(2)}đ</strong>
                                </span>
                                <span>
                                  Đúng trọn vẹn: <strong className="text-slate-200">{tb.correct}/{tb.total} câu</strong>
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      onClick={() => setActiveResultTab('review_questions')}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-600 text-slate-950 font-bold text-xs flex items-center gap-2 transition cursor-pointer shadow-lg shadow-cyan-500/20"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Xem Lại Bài Thi & Lời Giải</span>
                    </button>

                    <button
                      onClick={() => setActiveResultTab('distribution')}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600/30 border border-indigo-400/40 text-cyan-200 hover:bg-indigo-600/50 font-bold text-xs flex items-center gap-2 transition cursor-pointer"
                    >
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span>Xem Phổ Điểm Thống Kê</span>
                    </button>

                    <button
                      onClick={() => {
                        setServerResult(null);
                        navigateTo('exam-catalog');
                      }}
                      className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-2 transition cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Làm Đề Khác / Về Danh Sách Đề</span>
                    </button>

                    <button
                      onClick={() => navigateTo('practice-result')}
                      className="px-5 py-2.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30 font-bold text-xs flex items-center gap-2 transition cursor-pointer"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      <span>Sổ Câu Sai</span>
                    </button>

                    <button
                      onClick={() => navigateTo('review-progress')}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 font-bold text-xs flex items-center gap-2 transition cursor-pointer"
                    >
                      <TrendingUp className="w-4 h-4" />
                      <span>Xem Tiến Độ Học Tập</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: SCORE DISTRIBUTION (>= 30 VALID ATTEMPTS RULE) & LEADERBOARD */}
            {activeResultTab === 'distribution' && (
              <div className="space-y-6">
                {statsLoading ? (
                  <div className="p-10 rounded-2xl cosmic-card border border-white/5 flex flex-col items-center gap-3">
                    <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
                    <span className="text-xs text-slate-300">Đang tính toán phổ điểm thống kê từ hệ thống...</span>
                  </div>
                ) : !examStats || !examStats.unlocked ? (
                  /* LOCKED WHEN < 30 VALID ATTEMPTS */
                  <div
                    data-testid="exam-stats-locked-banner"
                    className="p-8 rounded-2xl cosmic-card border border-amber-500/40 bg-amber-950/15 text-center space-y-4 max-w-2xl mx-auto"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center mx-auto">
                      <Lock className="w-7 h-7" />
                    </div>
                    <h4 className="text-lg font-bold text-white font-space">
                      Chưa Mở Khóa Phổ Điểm Thống Kê
                    </h4>
                    <p className="text-sm font-semibold text-amber-300">
                      {examStats?.message ||
                        'Đề thi cần tối thiểu 30 lượt thi hợp lệ để mở khóa chức năng phổ điểm thống kê.'}
                    </p>
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-slate-300">
                      <span>Số lượt thi hợp lệ hiện tại:</span>
                      <strong className="text-cyan-400">
                        {examStats?.validAttemptsCount ?? 0} / {examStats?.minimumRequiredAttempts ?? 30} lượt
                      </strong>
                    </div>
                  </div>
                ) : (
                  /* UNLOCKED WHEN >= 30 VALID ATTEMPTS */
                  <div data-testid="exam-stats-unlocked-panel" className="space-y-6">
                    {/* Summary KPI Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                      <div className="p-4 rounded-2xl cosmic-card border border-white/10">
                        <div className="text-[11px] text-slate-400">Số lượt thi hợp lệ</div>
                        <div className="text-2xl font-black text-white font-space">
                          {examStats.summary?.validAttemptsCount}
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl cosmic-card border border-white/10">
                        <div className="text-[11px] text-slate-400">Điểm trung bình</div>
                        <div className="text-2xl font-black text-cyan-400 font-space">
                          {examStats.summary?.averageScore.toFixed(2)}
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl cosmic-card border border-white/10">
                        <div className="text-[11px] text-slate-400">Điểm cao nhất</div>
                        <div className="text-2xl font-black text-emerald-400 font-space">
                          {examStats.summary?.highestScore.toFixed(2)}
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl cosmic-card border border-white/10">
                        <div className="text-[11px] text-slate-400">Điểm thấp nhất</div>
                        <div className="text-2xl font-black text-rose-400 font-space">
                          {examStats.summary?.lowestScore.toFixed(2)}
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl cosmic-card border border-indigo-500/30 bg-indigo-950/20">
                        <div className="text-[11px] text-cyan-300 font-semibold">Thứ hạng của bạn</div>
                        <div className="text-2xl font-black text-amber-300 font-space">
                          {examStats.myRanking
                            ? `#${examStats.myRanking.rank} / ${examStats.myRanking.totalAttempts}`
                            : '—'}
                        </div>
                        {examStats.myRanking && (
                          <div className="text-[10px] text-slate-300 mt-0.5">
                            ≥ {examStats.myRanking.percentileLessOrEqual}% thí sinh
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Histogram Chart */}
                    <div className="p-6 rounded-2xl cosmic-card border border-white/10 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-white text-sm flex items-center gap-2">
                            <BarChart2 className="w-4 h-4 text-cyan-400" />
                            <span>Biểu Đồ Phân Bố Phổ Điểm Thực Tế ({examStats.validAttemptsCount} lượt hợp lệ)</span>
                          </h4>
                          <p className="text-xs text-slate-400">
                            Tính toán trực tiếp từ các bài thi đã chấm hoàn tất trong PostgreSQL
                          </p>
                        </div>
                        {examStats.myRanking && (
                          <span className="text-xs font-bold text-cyan-300 bg-cyan-950/50 px-3 py-1 rounded-lg border border-cyan-500/30">
                            Điểm của bạn: {examStats.myRanking.score.toFixed(2)}đ (Hạng #{examStats.myRanking.rank})
                          </span>
                        )}
                      </div>

                      {(() => {
                        const dist = examStats.distribution ?? [];
                        const maxBucketCount = Math.max(1, ...dist.map((b) => b.count));
                        return (
                          <div className="grid grid-cols-10 gap-2 items-end h-44 pt-6 px-2">
                            {dist.map((b) => {
                              const isMyBucket = examStats.myRanking?.bucketIndex === b.bucketIndex;
                              const heightPct = Math.max(4, Math.round((b.count / maxBucketCount) * 100));
                              return (
                                <div key={b.bucketIndex} className="flex flex-col items-center justify-end h-full gap-1.5">
                                  <span className="text-[10px] font-bold text-slate-300">{b.count}</span>
                                  <div
                                    className={`w-full rounded-t-lg transition ${
                                      isMyBucket
                                        ? 'bg-gradient-to-t from-cyan-500 to-amber-300 shadow-lg shadow-cyan-500/30'
                                        : 'bg-indigo-500/50 hover:bg-indigo-400/70'
                                    }`}
                                    style={{ height: `${heightPct}%` }}
                                    title={`Khoảng ${b.label} điểm: ${b.count} lượt (${b.percentage}%)`}
                                  />
                                  <span className="text-[10px] text-slate-400 font-mono text-center">{b.label}</span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {/* Score Ranges Comparison */}
                      {examStats.scoreRanges && (
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10">
                          {examStats.scoreRanges.map((r) => (
                            <div key={r.id} className="p-3 rounded-xl bg-[#0a0e22] border border-white/5 text-xs">
                              <div className="text-slate-400 text-[11px]">{r.label}</div>
                              <div className="text-base font-bold text-white mt-1">
                                {r.count} lượt <span className="text-cyan-400 text-xs">({r.percentage}%)</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Tính năng bảng xếp hạng tạm ẩn theo yêu cầu nghiệp vụ hiện tại */}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: DETAILED QUESTION REVIEW & EXPLANATIONS */}
            {activeResultTab === 'review_questions' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl cosmic-card border border-white/5 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-white text-sm">Chi Tiết Từng Câu Hỏi & Lời Giải Chuẩn</h4>
                    <p className="text-xs text-slate-400">
                      {serverResult.canShowSolutions === false
                        ? 'Đề thi này áp dụng chính sách ẩn đáp án/lời giải cho đến khi đóng kỳ thi.'
                        : 'Đối chiếu đáp án đã chọn, điểm từng câu (kể cả từng ý Đúng/Sai) và lời giải chi tiết'}
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveResultTab('overview')}
                    className="text-xs text-cyan-400 hover:underline cursor-pointer"
                  >
                    ← Về tổng quan
                  </button>
                </div>

                {(serverResult.items ?? []).map((item, idx) => {
                  const status = item.isUnanswered
                    ? 'unanswered'
                    : item.requiresManualGrading
                    ? 'pending'
                    : item.isCorrect
                    ? 'correct'
                    : 'wrong';

                  return (
                    <div
                      key={item.questionId}
                      className={`p-5 rounded-2xl cosmic-card border space-y-3 ${
                        status === 'correct'
                          ? 'border-emerald-500/30 bg-emerald-950/10'
                          : status === 'wrong'
                          ? 'border-rose-500/30 bg-rose-950/10'
                          : 'border-white/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs px-2.5 py-0.5 rounded-full bg-white/10 text-white font-mono">
                            Câu {idx + 1}
                          </span>
                          <span className="text-xs text-cyan-300 font-semibold">
                            {item.topicName || item.topicId}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                              status === 'correct'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : status === 'wrong'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : status === 'pending'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'bg-slate-700/40 text-slate-300 border border-slate-600'
                            }`}
                          >
                            {status === 'correct'
                              ? 'Đúng trọn vẹn'
                              : status === 'wrong'
                              ? item.earnedScore > 0
                                ? `Đúng một phần (+${item.earnedScore}đ)`
                                : 'Sai'
                              : status === 'pending'
                              ? 'Chờ chấm tự luận'
                              : 'Bỏ trống'}
                          </span>
                          <span className="text-xs text-amber-300 font-bold font-mono">
                            {item.earnedScore.toFixed(2)} / {item.maxScore.toFixed(2)}đ
                          </span>
                        </div>
                      </div>

                      <div className="text-sm text-slate-100 font-medium leading-relaxed">
                        <RichLessonContent content={item.content || ''} />
                      </div>

                      {(() => {
                        const matchedQ =
                          examQuestions.find((eq) => eq.id === item.questionId) ??
                          questions.find((q) => q.id === item.questionId);
                        const reviewImageUrl = resolveQuestionImageUrl(matchedQ?.imageUrl);
                        if (!reviewImageUrl) return null;
                        return (
                          <div className="flex justify-center">
                            <img
                              src={reviewImageUrl}
                              alt="Hình minh họa câu hỏi"
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="max-h-64 rounded-lg border border-white/10 bg-white/95 p-1 object-contain"
                            />
                          </div>
                        );
                      })()}

                      {(() => {
                        const reviewShuffleEnabled = Boolean(
                          serverResult.shuffleOptions ?? activeExam?.xao_tron_phuong_an,
                        );
                        const reviewOptions = Array.isArray(item.questionData?.phuong_an)
                          ? (item.questionData.phuong_an as unknown[]).map((o) => String(o))
                          : [];
                        const selectedOriginalIdx =
                          typeof item.userAnswer?.selectedOptionIndex === 'number'
                            ? item.userAnswer.selectedOptionIndex
                            : typeof (item.userAnswer as Record<string, unknown> | undefined)?.index === 'number'
                            ? Number((item.userAnswer as Record<string, unknown>).index)
                            : null;
                        const correctOriginalIdx =
                          typeof item.correctAnswer?.index === 'number'
                            ? Number(item.correctAnswer.index)
                            : null;
                        const displayedReviewEntries =
                          item.format === 'nhieu_lua_chon' && reviewOptions.length > 0
                            ? getDisplayedOptionEntries(
                                reviewOptions,
                                serverResult.attemptId,
                                item.questionId,
                                reviewShuffleEnabled,
                              )
                            : [];
                        const selectedDisplayLabel =
                          item.format === 'nhieu_lua_chon' && reviewOptions.length > 0
                            ? getDisplayLabelForOriginalIndex(
                                reviewOptions.length,
                                selectedOriginalIdx,
                                serverResult.attemptId,
                                item.questionId,
                                reviewShuffleEnabled,
                              )
                            : null;
                        const correctDisplayLabel =
                          item.format === 'nhieu_lua_chon' && reviewOptions.length > 0
                            ? getDisplayLabelForOriginalIndex(
                                reviewOptions.length,
                                correctOriginalIdx,
                                serverResult.attemptId,
                                item.questionId,
                                reviewShuffleEnabled,
                              )
                            : null;

                        return (
                          <div className="space-y-2">
                            {displayedReviewEntries.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                                {displayedReviewEntries.map((entry) => {
                                  const isStudentChoice =
                                    selectedOriginalIdx !== null &&
                                    entry.originalIdx === selectedOriginalIdx;
                                  const isCorrectChoice =
                                    serverResult.canShowSolutions !== false &&
                                    correctOriginalIdx !== null &&
                                    entry.originalIdx === correctOriginalIdx;
                                  const rowCls = isCorrectChoice
                                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-100'
                                    : isStudentChoice
                                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-100'
                                    : 'border-white/10 bg-black/25 text-slate-300';
                                  return (
                                    <div
                                      key={entry.originalIdx}
                                      className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${rowCls}`}
                                    >
                                      <span className="min-w-0 flex items-baseline gap-1.5">
                                        <strong className="shrink-0">{entry.label}.</strong>
                                        <RichLessonContent content={entry.text} mode="inline" className="min-w-0" />
                                      </span>
                                      <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold">
                                        {isStudentChoice && (
                                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                                            Bạn chọn
                                          </span>
                                        )}
                                        {isCorrectChoice && (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/40">
                                            Đáp án đúng
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {item.format === 'dung_sai' && Array.isArray(item.questionData?.menh_de) && (
                              <div className="space-y-1.5 text-xs">
                                {(item.questionData.menh_de as Array<{ id?: string; text?: string; noi_dung?: string }>).map((prop, pIdx) => {
                                  const pId = String(prop.id || ['a', 'b', 'c', 'd'][pIdx] || pIdx);
                                  const pText = String(prop.text ?? prop.noi_dung ?? '');
                                  const userMap = (item.userAnswer as Record<string, any> | undefined)?.selectedPropositions
                                    ?? (item.userAnswer as Record<string, any> | undefined)?.menh_de
                                    ?? {};
                                  const picked = typeof userMap[pId] === 'boolean' ? userMap[pId] : undefined;
                                  const expectedMap = (item.correctAnswer?.menh_de ?? {}) as Record<string, boolean>;
                                  const expected = typeof expectedMap[pId] === 'boolean' ? expectedMap[pId] : undefined;
                                  const propRight =
                                    serverResult.canShowSolutions !== false && expected !== undefined
                                      ? picked === expected
                                      : undefined;
                                  return (
                                    <div
                                      key={pId}
                                      className={`px-3 py-2 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                        propRight === true
                                          ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-100'
                                          : propRight === false
                                          ? 'border-rose-500/40 bg-rose-950/25 text-rose-100'
                                          : 'border-white/10 bg-black/25 text-slate-300'
                                      }`}
                                    >
                                      <span className="min-w-0 flex-1 flex items-baseline gap-1.5">
                                        <strong className="text-cyan-300 uppercase shrink-0">{pId})</strong>
                                        <RichLessonContent content={pText} mode="inline" className="min-w-0" />
                                      </span>
                                      <div className="flex items-center gap-2 shrink-0 text-[11px]">
                                        <span>
                                          Bạn chọn:{' '}
                                          <strong>{picked === undefined ? 'Bỏ trống' : picked ? 'Đúng' : 'Sai'}</strong>
                                        </span>
                                        {serverResult.canShowSolutions !== false && expected !== undefined && (
                                          <span className="text-emerald-300">
                                            • Đáp án: <strong>{expected ? 'Đúng' : 'Sai'}</strong>
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-xs space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="text-slate-400">Câu trả lời của bạn:</span>
                                <span className="font-semibold text-white">
                                  {selectedDisplayLabel
                                    ? `Đáp án ${selectedDisplayLabel}`
                                    : item.userAnswerSummary || 'Bỏ trống'}
                                </span>
                              </div>

                              {serverResult.canShowSolutions !== false && item.correctAnswer && (
                                <div className="flex items-center gap-2">
                                  <span className="text-slate-400">Đáp án chuẩn:</span>
                                  <span className="font-semibold text-emerald-400">
                                    {item.format === 'nhieu_lua_chon'
                                      ? `Đáp án ${
                                          correctDisplayLabel ??
                                          item.correctAnswer.dap_an ??
                                          ['A', 'B', 'C', 'D'][Number(item.correctAnswer.index ?? 0)]
                                        }`
                                      : item.format === 'dung_sai' && item.correctAnswer.menh_de
                                      ? Object.entries(item.correctAnswer.menh_de as Record<string, boolean>)
                                          .map(([k, v]) => `${k}: ${v ? 'Đúng' : 'Sai'}`)
                                          .join(', ')
                                      : item.format === 'tra_loi_ngan'
                                      ? String(item.correctAnswer.gia_tri ?? item.correctAnswer.dap_an ?? '')
                                      : String(item.correctAnswer.tom_tat ?? 'Xem hướng dẫn chấm')}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {serverResult.canShowSolutions !== false && item.explanation && (
                        <div className="p-3.5 rounded-xl bg-[#080d22] border border-indigo-500/20 text-xs text-slate-300 space-y-1">
                          <strong className="text-cyan-300 block">Lời giải chi tiết:</strong>
                          <div className="leading-relaxed">
                            <RichLessonContent content={item.explanation} />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {canSendFeedback && (
                          <button
                            type="button"
                            onClick={() =>
                              openFeedbackModal({
                                type: 'question_error',
                                questionId: item.questionId,
                                examId: serverResult.examId,
                                label: `Câu ${idx + 1} · ${serverResult.examTitle}`,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/15 text-slate-300 hover:text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition border border-white/10 hover:border-rose-400/30 cursor-pointer"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Báo lỗi câu này</span>
                          </button>
                        )}
                        {canAskAi && (
                          <button
                            onClick={() => {
                              const resolvedUiSubject = normalizeServerSubjectId(
                                item.subjectId || serverResult.subjectId || activeExam?.ma_mon || 'TOAN',
                              );
                              onAskAIQuestion({
                                id: item.questionId,
                                subjectId: resolvedUiSubject,
                                grade: 12,
                                chapterId: item.topicId,
                                topic: item.topicName || item.topicId,
                                type:
                                  item.format === 'dung_sai'
                                    ? 'true_false'
                                    : item.format === 'tra_loi_ngan'
                                    ? 'short_answer'
                                    : 'choice',
                                level: 'nhan_biet',
                                content: item.content || '',
                                explanation: item.explanation || '',
                                accessTier: 'free',
                                status: 'published',
                                points: item.maxScore,
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 transition border border-cyan-400/30 cursor-pointer"
                          >
                            <Bot className="w-3.5 h-3.5" />
                            <span>Hỏi Trợ Lý AI Về Câu Này</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 4: STUDENT EXAM HISTORY FROM POSTGRESQL */}
            {activeResultTab === 'history' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl cosmic-card border border-white/5 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-white text-sm">Lịch Sử Thi Thử Của Bạn (PostgreSQL)</h4>
                    <p className="text-xs text-slate-400">
                      Toàn bộ các lần nộp bài thi thử của tài khoản <strong>{currentUser.name}</strong>
                    </p>
                  </div>
                  <span className="text-xs font-bold text-cyan-400">Tổng số: {myExamHistory.length} lượt thi</span>
                </div>

                {myExamHistory.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs cosmic-card rounded-2xl border border-white/5">
                    Bạn chưa có lịch sử thi thử nào.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {myExamHistory.map((h) => {
                      const isCurrent = serverResult.attemptId === h.ma_bai_lam;
                      return (
                        <div
                          key={h.ma_bai_lam}
                          className={`p-5 rounded-2xl cosmic-card border space-y-3 transition ${
                            isCurrent ? 'border-cyan-400/60 bg-indigo-950/20' : 'border-white/5 hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono text-cyan-400">
                              {h.thoi_gian_nop
                                ? new Date(h.thoi_gian_nop).toLocaleString('vi-VN')
                                : new Date(h.thoi_gian_bat_dau).toLocaleString('vi-VN')}
                            </span>
                            <span className="text-xl font-black text-cyan-300 font-space">
                              {Number(h.tong_diem ?? 0).toFixed(2)}đ
                            </span>
                          </div>
                          <h5 className="font-bold text-sm text-white">{h.tieu_de_de || h.ma_de}</h5>
                          <div className="flex items-center gap-3 text-xs text-slate-400">
                            <span>⏱ {formatDuration(Number(h.thoi_gian_lam_giay ?? 0))}</span>
                            <span>✓ {h.so_cau_dung} đúng</span>
                            <span>✗ {h.so_cau_sai} sai</span>
                            <span>○ {h.so_cau_bo_trong} trống</span>
                          </div>
                          <div className="pt-2 flex justify-end">
                            <button
                              onClick={() => {
                                learningApi
                                  .getExamAttemptResult(h.ma_bai_lam)
                                  .then((res) => {
                                    setServerResult(res);
                                    if (res.examId) {
                                      void loadExamStatisticsAndLeaderboard(res.examId, res.attemptId);
                                    }
                                    setActiveResultTab('overview');
                                  })
                                  .catch(() => {});
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                isCurrent
                                  ? 'bg-cyan-400 text-slate-950'
                                  : 'bg-white/10 hover:bg-white/20 text-white'
                              }`}
                            >
                              {isCurrent ? 'Đang Xem' : 'Xem Kết Quả Lần Này'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 sm:p-12 rounded-xl cosmic-card border border-indigo-500/30 text-center space-y-4 max-w-xl mx-auto my-6">
            <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 text-cyan-300 flex items-center justify-center mx-auto border border-indigo-500/30">
              <BarChart2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-white font-space">Chưa Có Kết Quả Bài Thi Thử</h3>
            <p className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
              Hãy chọn một đề thi từ danh mục đề thi để bắt đầu làm bài và nhận phân tích kết quả chi tiết từ máy chủ!
            </p>
            <button
              onClick={() => navigateTo('exam-catalog')}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-600 text-slate-950 font-bold text-xs inline-flex items-center gap-2 hover:opacity-90 transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Mở Danh Mục Đề Thi</span>
            </button>
          </div>
        )
      ) : (
        /* =====================================================================
           SCREEN 14: ONLINE EXAM ROOM (PHÒNG THI TRỰC TUYẾN)
           ===================================================================== */
        isExamRunning && activeExam && examQuestions.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Left Main Question Workspace */}
            <div className="lg:col-span-3 space-y-4">
              {/* Section Tabs Bar */}
              {activeSections.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    onClick={() => setActiveSectionFilter('all')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                      activeSectionFilter === 'all'
                        ? 'bg-indigo-600 text-white border-cyan-400/50'
                        : 'bg-[#0a0e22] text-slate-300 border-white/5 hover:text-white'
                    }`}
                  >
                    Toàn Bộ Đề ({examQuestions.length} câu)
                  </button>
                  {activeSections.map((sec) => {
                    const secQuestions = examQuestions.filter((q) => q.sectionId === sec.phan_thi);
                    return (
                      <button
                        key={sec.phan_thi}
                        onClick={() => {
                          setActiveSectionFilter(sec.phan_thi);
                          const firstIdx = examQuestions.findIndex((q) => q.sectionId === sec.phan_thi);
                          if (firstIdx !== -1) setCurrentQuestionIndex(firstIdx);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                          activeSectionFilter === sec.phan_thi
                            ? 'bg-indigo-600 text-white border-cyan-400/50'
                            : 'bg-[#0a0e22] text-slate-300 border-white/5 hover:text-white'
                        }`}
                      >
                        {sec.ten_phan} ({secQuestions.length} câu)
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQ && (
                <div className="p-6 rounded-2xl cosmic-card border border-indigo-500/30 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 font-bold text-xs">
                        Câu {currentQuestionIndex + 1} / {examQuestions.length}
                      </span>
                      <span className="text-xs text-slate-300 font-semibold">{currentQ.topic}</span>
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/10">
                        {currentQ.type === 'choice'
                          ? 'Trắc nghiệm 4 lựa chọn'
                          : currentQ.type === 'true_false'
                          ? 'Đúng / Sai (4 mệnh đề)'
                          : currentQ.type === 'short_answer'
                          ? 'Trả lời ngắn'
                          : 'Đáp án trắc nghiệm'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3">
                      <span className="text-xs text-amber-300 font-bold font-mono">
                        Điểm tối đa: {currentQ.points}đ
                      </span>
                      {canSendFeedback && (
                        <button
                          type="button"
                          onClick={() =>
                            openFeedbackModal({
                              type: 'question_error',
                              questionId: currentQ.id,
                              examId: activeExam?.ma_de,
                              label: `Câu ${currentQuestionIndex + 1} · ${activeExam?.tieu_de || ''}`,
                            })
                          }
                          title="Báo lỗi câu hỏi / đề thi"
                          className="p-1.5 rounded-xl border border-white/10 bg-white/5 text-slate-400 hover:text-rose-300 hover:border-rose-400/40 transition cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => handleToggleFlag(currentQ.id)}
                        data-testid="flag-question-btn"
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                          userAnswers[currentQ.id]?.isFlagged
                            ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                            : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>
                          {userAnswers[currentQ.id]?.isFlagged ? 'Đã đánh dấu xem lại' : 'Đánh dấu xem lại'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="text-base text-slate-100 font-medium leading-relaxed">
                    <RichLessonContent content={currentQ.content} />
                  </div>

                  {(() => {
                    const resolvedImgUrl = resolveQuestionImageUrl(currentQ.imageUrl);
                    if (!resolvedImgUrl) return null;
                    return (
                      <div className="flex justify-center">
                        <img
                          src={resolvedImgUrl}
                          alt="Hình minh họa câu hỏi"
                          referrerPolicy="no-referrer"
                          className="max-h-64 rounded-lg border border-white/10 bg-white/95 p-1 object-contain"
                        />
                      </div>
                    );
                  })()}

                  {/* 1. Multiple Choice (`nhieu_lua_chon`) — hỗ trợ xao_tron_phuong_an tất định theo attemptId */}
                  {currentQ.type === 'choice' && currentQ.options && (
                    <div className="space-y-2.5">
                      {getDisplayedOptionEntries(
                        currentQ.options,
                        activeAttemptId,
                        currentQ.id,
                        Boolean(activeExam?.xao_tron_phuong_an),
                      ).map((entry) => {
                        const isSelected =
                          userAnswers[currentQ.id]?.selectedOptionIndex === entry.originalIdx;
                        return (
                          <div
                            key={entry.originalIdx}
                            onClick={() => handleSelectOption(entry.originalIdx)}
                            data-testid={`exam-option-${entry.displayIdx}`}
                            className={`p-3.5 rounded-xl cursor-pointer border text-sm font-medium transition flex items-center gap-3 ${
                              isSelected
                                ? 'bg-indigo-600/30 border-cyan-400 text-white'
                                : 'bg-[#0a0e22] border-white/5 text-slate-300 hover:border-indigo-500/40'
                            }`}
                          >
                            <div
                              className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                                isSelected
                                  ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                                  : 'border-slate-500 text-slate-400'
                              }`}
                            >
                              {entry.label}
                            </div>
                            <RichLessonContent content={entry.text} mode="inline" className="min-w-0 flex-1" />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. True/False 4 Propositions (`dung_sai`) */}
                  {currentQ.type === 'true_false' && currentQ.propositions && (
                    <div className="space-y-2.5">
                      <div className="text-xs text-slate-400 italic">
                        Chọn Đúng hoặc Sai cho từng mệnh đề a, b, c, d (Đúng 1 ý: 10%, 2 ý: 25%, 3 ý: 50%, 4 ý: 100% số điểm):
                      </div>
                      {currentQ.propositions.map((prop) => {
                        const curVal = userAnswers[currentQ.id]?.selectedPropositions?.[prop.id];
                        return (
                          <div
                            key={prop.id}
                            className="p-3.5 rounded-xl bg-[#0a0e22] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <span className="text-slate-200 font-medium flex-1 flex items-baseline gap-1.5 min-w-0">
                              <strong className="text-cyan-400 uppercase shrink-0">{prop.id})</strong>
                              <RichLessonContent content={prop.text} mode="inline" className="min-w-0" />
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => handleSelectProposition(prop.id, true)}
                                data-testid={`exam-tf-${prop.id}-true`}
                                className={`px-3.5 py-1.5 rounded-lg font-bold border transition cursor-pointer ${
                                  curVal === true
                                    ? 'bg-emerald-600 text-white border-emerald-400'
                                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                                }`}
                              >
                                Đúng
                              </button>
                              <button
                                onClick={() => handleSelectProposition(prop.id, false)}
                                data-testid={`exam-tf-${prop.id}-false`}
                                className={`px-3.5 py-1.5 rounded-lg font-bold border transition cursor-pointer ${
                                  curVal === false
                                    ? 'bg-rose-600 text-white border-rose-400'
                                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                                }`}
                              >
                                Sai
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 3. Short Answer (`tra_loi_ngan`) */}
                  {currentQ.type === 'short_answer' && (
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-cyan-300 uppercase block">
                        Điền đáp án trả lời ngắn (hỗ trợ cả dấu chấm hoặc dấu phẩy thập phân):
                      </label>
                      <input
                        type="text"
                        data-testid="exam-short-answer-input"
                        value={userAnswers[currentQ.id]?.shortAnswerText || ''}
                        onChange={(e) => handleShortAnswerChange(e.target.value)}
                        placeholder="Ví dụ: 6 hoặc 1,33..."
                        className="w-full sm:w-72 p-3 rounded-xl bg-[#0a0e22] border border-indigo-500/30 text-white font-mono text-base focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Prev / Next Navigation */}
                  <div className="flex items-center justify-between pt-4 border-t border-white/10">
                    <button
                      disabled={currentQuestionIndex === 0}
                      onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                      className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-xs font-bold text-slate-300 transition cursor-pointer"
                    >
                      ← Câu Trước
                    </button>

                    <span className="text-xs text-slate-400">
                      Tiến độ: <strong className="text-cyan-300">{answeredCount}/{examQuestions.length}</strong> câu đã trả lời
                    </span>

                    {currentQuestionIndex < examQuestions.length - 1 ? (
                      <button
                        onClick={() =>
                          setCurrentQuestionIndex((prev) => Math.min(examQuestions.length - 1, prev + 1))
                        }
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition cursor-pointer"
                      >
                        Câu Tiếp Theo →
                      </button>
                    ) : (
                      <button
                        onClick={() => setShowSubmitConfirmModal(true)}
                        className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold shadow-lg shadow-emerald-500/25 transition cursor-pointer"
                      >
                        Hoàn Tất & Nộp Bài
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Sidebar: Question Palette & Completion Progress (Desktop lg+) */}
            <div className="hidden lg:block space-y-4">
              <div className="p-5 rounded-2xl cosmic-card border border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs uppercase text-slate-200">Phiếu Trả Lời Điện Tử</h4>
                  <span className="text-xs font-bold text-cyan-400">
                    {Math.round((answeredCount / Math.max(1, examQuestions.length)) * 100)}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-300"
                    style={{ width: `${Math.round((answeredCount / Math.max(1, examQuestions.length)) * 100)}%` }}
                  />
                </div>

                {/* Legend */}
                <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-emerald-500/40 border border-emerald-400 inline-block" />
                    <span>Đã làm ({answeredCount})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#0a0e22] border border-white/15 inline-block" />
                    <span>Chưa làm ({unansweredCount})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-amber-500/40 border border-amber-400 inline-block" />
                    <span>Xem lại ({flaggedCount})</span>
                  </div>
                </div>

                {/* Question Number Grid */}
                <div className="grid grid-cols-5 gap-2 pt-2">
                  {examQuestions.map((q, idx) => {
                    const ans = userAnswers[q.id];
                    const hasAnswered = isQuestionAnswered(q, ans);
                    const isFlagged = Boolean(ans?.isFlagged);
                    const isCurrent = idx === currentQuestionIndex;

                    return (
                      <button
                        key={q.id}
                        onClick={() => setCurrentQuestionIndex(idx)}
                        data-testid={`palette-q-${idx + 1}`}
                        className={`relative h-9 rounded-xl font-bold text-xs transition flex items-center justify-center border cursor-pointer ${
                          isCurrent
                            ? 'border-cyan-400 text-cyan-200 bg-cyan-950/70 ring-2 ring-cyan-500/40'
                            : isFlagged
                            ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                            : hasAnswered
                            ? 'bg-emerald-600/35 text-emerald-200 border-emerald-500/40'
                            : 'bg-[#0a0e22] text-slate-400 border-white/10 hover:border-white/30'
                        }`}
                      >
                        <span>{idx + 1}</span>
                        {isFlagged && (
                          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => setShowSubmitConfirmModal(true)}
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs shadow-lg shadow-emerald-500/25 hover:opacity-90 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Nộp Bài Thi Ngay</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 sm:p-12 rounded-xl cosmic-card border border-amber-500/30 text-center space-y-4 max-w-xl mx-auto my-6">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center mx-auto border border-amber-500/30">
              <FileText className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-white font-space">Chưa Có Phiên Thi Đang Mở</h3>
            <p className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
              Vui lòng chọn một đề thi từ Danh mục đề thi để xem thông tin chi tiết và khởi tạo phiên làm bài theo giờ máy chủ.
            </p>
            <button
              onClick={() => navigateTo('exam-catalog')}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs inline-flex items-center gap-2 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
              <span>Về Danh Sách Đề Thi</span>
            </button>
          </div>
        )
      )}

      {/* =====================================================================
          PRE-EXAM INFORMATION MODAL (MÀN HÌNH THÔNG TIN ĐỀ THI TRƯỚC KHI BẮT ĐẦU)
         ===================================================================== */}
      {showPreExamModal && selectedExamDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div
            data-testid="pre-exam-info-modal"
            className="w-full max-w-2xl p-6 sm:p-8 rounded-2xl cosmic-card border border-indigo-500/40 space-y-5 my-8 animate-fadeIn"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase text-cyan-400 font-mono">
                </span>
                <span className="text-slate-500">•</span>
                <span className="text-xs text-slate-300">
                  Môn: <strong>{selectedExamDetail.ten_mon || SUBJECT_CODE_LABELS[selectedExamDetail.ma_mon] || selectedExamDetail.ma_mon}</strong>
                </span>
              </div>
              <button
                onClick={() => setShowPreExamModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div>
              <h3 className="text-xl font-bold text-white font-space">{selectedExamDetail.tieu_de}</h3>
              <p className="text-xs text-slate-400 mt-1">
                Năm thi: <strong className="text-slate-200">{selectedExamDetail.nam || 2026}</strong> • Độ khó:{' '}
                <strong className="text-cyan-300">
                  {DIFFICULTY_LABELS[selectedExamDetail.muc_do_de || 'hon_hop']?.label || 'Tổng hợp'}
                </strong>{' '}
                • Quyền truy cập:{' '}
                <strong className={selectedExamDetail.muc_truy_cap === 'vip' ? 'text-amber-300' : 'text-emerald-300'}>
                  {selectedExamDetail.muc_truy_cap === 'vip' ? 'Dành cho PRE' : 'Miễn phí (Free & PRE)'}
                </strong>
              </p>
            </div>

            {/* Key Exam Specifications */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#090d20] border border-white/10">
                <span className="text-[10px] text-slate-400 block">Thời gian làm bài</span>
                <strong className="text-sm text-white">{selectedExamDetail.thoi_gian_phut} phút</strong>
              </div>
              <div className="p-3 rounded-xl bg-[#090d20] border border-white/10">
                <span className="text-[10px] text-slate-400 block">Tổng số câu hỏi</span>
                <strong className="text-sm text-white">{selectedExamDetail.so_cau_thuc_te ?? 0} câu</strong>
              </div>
              <div className="p-3 rounded-xl bg-[#090d20] border border-white/10">
                <span className="text-[10px] text-slate-400 block">Thang điểm / Ngưỡng đạt</span>
                <strong className="text-sm text-cyan-400">
                  {Number(selectedExamDetail.thang_diem || 10).toFixed(1)}đ (Đạt ≥ {Number(selectedExamDetail.nguong_dat || 5).toFixed(1)}đ)
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-[#090d20] border border-white/10">
                <span className="text-[10px] text-slate-400 block">Giới hạn lượt thi</span>
                <strong className="text-sm text-amber-300">
                  {selectedExamDetail.so_lan_lam_toi_da
                    ? `Tối đa ${selectedExamDetail.so_lan_lam_toi_da} lần`
                    : 'Không giới hạn'}
                </strong>
              </div>
            </div>

            {/* Sections Structure & Scoring Rules */}
            <div className="p-4 rounded-xl bg-[#090d20] border border-white/10 space-y-2.5 text-xs">
              <div className="font-bold text-cyan-300 flex items-center justify-between">
                <span>Cấu trúc các phần thi & Quy tắc tính điểm:</span>
                {detailLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />}
              </div>
              {selectedExamSections.length > 0 ? (
                <div className="space-y-2">
                  {selectedExamSections.map((sec, idx) => (
                    <div
                      key={sec.id || idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-white/5 last:border-none gap-1"
                    >
                      <div>
                        <span className="font-semibold text-white">{sec.ten_phan}</span>
                        {sec.phan_thi === 'phan_II' && (
                          <span className="block text-[11px] text-slate-400">
                            Quy tắc Đúng/Sai 4 ý: đúng 1 ý = 10%, 2 ý = 25%, 3 ý = 50%, 4 ý = 100% điểm câu
                          </span>
                        )}
                      </div>
                      <div className="text-right font-mono text-slate-300 shrink-0">
                        <span className="text-cyan-300 font-bold">{sec.so_cau ?? 0} câu</span> •{' '}
                        <span className="text-amber-300 font-bold">{Number(sec.thang_diem ?? 0).toFixed(2)}đ</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400">Đề thi tiêu chuẩn THPT Quốc gia.</p>
              )}
            </div>

            {/* Conditions & Student Eligibility Status */}
            <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/30 text-xs space-y-1.5">
              <div className="font-bold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Điều kiện làm bài & Quy định phòng thi:</span>
              </div>
              <ul className="list-disc list-inside text-slate-300 space-y-1">
                <li>Đồng hồ đếm ngược tính theo thời gian máy chủ (Server), tự động nộp bài khi hết giờ.</li>
                <li>Đáp án được tự động lưu về PostgreSQL và hỗ trợ đồng bộ lại khi gián đoạn kết nối mạng.</li>
                {selectedStudentStatus && (
                  <li>
                    Số lần bạn đã hoàn thành đề này: <strong>{selectedStudentStatus.completedAttempts} lần</strong>
                    {selectedStudentStatus.maxAttempts
                      ? ` (Còn lại ${selectedStudentStatus.remainingAttempts} lượt)`
                      : ''}
                    {selectedStudentStatus.hasOpenAttempt && (
                      <span className="text-amber-300 font-bold ml-1">
                        • Bạn đang có 1 phiên làm bài dở dang (Nhấn Bắt đầu để khôi phục).
                      </span>
                    )}
                  </li>
                )}
              </ul>
              {selectedStudentStatus?.blockedReason && (
                <div className="p-2.5 mt-2 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 font-semibold">
                  ⚠️ {selectedStudentStatus.blockedReason}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowPreExamModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Đóng
              </button>
              <button
                onClick={() => void handleStartExam()}
                disabled={startingExam || (selectedStudentStatus !== null && !selectedStudentStatus.canStart && selectedExamDetail.muc_truy_cap !== 'vip')}
                data-testid="start-exam-btn"
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 hover:opacity-90 disabled:opacity-40 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 flex items-center gap-1.5 transition cursor-pointer"
              >
                {startingExam ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang Khởi Tạo Phiên Thi...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>
                      {selectedStudentStatus?.hasOpenAttempt ? 'Tiếp Tục Phiên Thi Đang Mở' : 'Bắt Đầu Thi Ngay'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MOBILE EXAM THUMB BAR & BOTTOM-SHEET ANSWER PALETTE (< lg)
         ===================================================================== */}
      {isExamRunning &&
        activeExam &&
        examQuestions.length > 0 &&
        activeScreenId !== 'exam-result' &&
        activeScreenId !== 'exam-catalog' && (
          <>
            <div
              data-testid="mobile-exam-thumb-bar"
              className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#070b1d]/95 backdrop-blur-md border-t border-indigo-500/30 px-3 py-2.5 shadow-2xl"
            >
              <div className="max-w-lg mx-auto grid grid-cols-4 gap-2 items-center">
                <button
                  type="button"
                  disabled={currentQuestionIndex === 0}
                  onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                  className="py-2 px-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-slate-200 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span>Trước</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowMobilePaletteSheet(true)}
                  data-testid="open-mobile-palette-btn"
                  className="py-2 px-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono">
                    {answeredCount}/{examQuestions.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => currentQ && handleToggleFlag(currentQ.id)}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                    currentQ && userAnswers[currentQ.id]?.isFlagged
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5 shrink-0" />
                  <span>Xem lại</span>
                </button>

                {currentQuestionIndex < examQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentQuestionIndex((prev) => Math.min(examQuestions.length - 1, prev + 1))
                    }
                    className="py-2 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <span>Sau</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSubmitConfirmModal(true)}
                    disabled={isSubmitting}
                    className="py-2 px-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>Nộp bài</span>
                  </button>
                )}
              </div>
            </div>

            {showMobilePaletteSheet && (
              <div
                className="fixed inset-0 z-50 lg:hidden bg-black/75 backdrop-blur-sm flex items-end"
                onClick={() => setShowMobilePaletteSheet(false)}
              >
                <div
                  data-testid="mobile-palette-bottom-sheet"
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-h-[78vh] overflow-y-auto rounded-t-3xl bg-[#090e24] border-t border-indigo-400/40 p-5 space-y-4 animate-fadeIn"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <h4 className="font-bold text-sm text-white">Phiếu Trả Lời Điện Tử</h4>
                      <p className="text-[11px] text-slate-400">
                        Chạm vào số câu để nhảy nhanh • Đã làm {answeredCount}/{examQuestions.length} câu
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMobilePaletteSheet(false)}
                      className="p-2 rounded-xl bg-white/5 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-emerald-500/40 border border-emerald-400 inline-block" />
                      <span>Đã làm ({answeredCount})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-[#0a0e22] border border-white/15 inline-block" />
                      <span>Chưa làm ({unansweredCount})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-amber-500/40 border border-amber-400 inline-block" />
                      <span>Xem lại ({flaggedCount})</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {examQuestions.map((q, idx) => {
                      const ans = userAnswers[q.id];
                      const hasAnswered = isQuestionAnswered(q, ans);
                      const isFlagged = Boolean(ans?.isFlagged);
                      const isCurrent = idx === currentQuestionIndex;

                      return (
                        <button
                          key={`mobile-sheet-${q.id}`}
                          type="button"
                          onClick={() => {
                            setCurrentQuestionIndex(idx);
                            setShowMobilePaletteSheet(false);
                          }}
                          className={`relative h-10 rounded-xl font-bold text-xs transition flex items-center justify-center border cursor-pointer ${
                            isCurrent
                              ? 'border-cyan-400 text-cyan-200 bg-cyan-950/70 ring-2 ring-cyan-500/40'
                              : isFlagged
                              ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                              : hasAnswered
                              ? 'bg-emerald-600/35 text-emerald-200 border-emerald-500/40'
                              : 'bg-[#0a0e22] text-slate-400 border-white/10'
                          }`}
                        >
                          <span>{idx + 1}</span>
                          {isFlagged && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMobilePaletteSheet(false);
                      setShowSubmitConfirmModal(true);
                    }}
                    disabled={isSubmitting}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Nộp Bài Thi Ngay</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}

      {/* =====================================================================
          MANUAL SUBMIT CONFIRMATION DIALOG (HỘP THOẠI XÁC NHẬN NỘP BÀI)
         ===================================================================== */}
      {showSubmitConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div
            data-testid="submit-confirm-modal"
            className="w-full max-w-md p-6 rounded-2xl cosmic-card border border-indigo-500/40 space-y-4 animate-fadeIn"
          >
            <div className="flex items-center gap-2 text-cyan-300 font-bold text-base">
              <Send className="w-5 h-5" />
              <span>Xác Nhận Nộp Bài Thi</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30">
                <div className="text-[10px] text-emerald-300 uppercase font-bold">Đã trả lời</div>
                <div className="text-lg font-black text-emerald-400">{answeredCount} câu</div>
              </div>
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30">
                <div className="text-[10px] text-rose-300 uppercase font-bold">Chưa trả lời</div>
                <div className="text-lg font-black text-rose-400">{unansweredCount} câu</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30">
                <div className="text-[10px] text-amber-300 uppercase font-bold">Đánh dấu xem lại</div>
                <div className="text-lg font-black text-amber-400">{flaggedCount} câu</div>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Cảnh báo: Bạn vẫn còn <strong>{unansweredCount} câu hỏi chưa hoàn thành</strong>. Các câu bỏ trống sẽ được tính 0 điểm.
                </span>
              </div>
            )}

            <p className="text-xs text-slate-300 leading-relaxed">
              Sau khi xác nhận nộp bài, hệ thống sẽ khóa phiên thi, chấm điểm tự động trên máy chủ và bạn không thể sửa lại đáp án.
            </p>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => setShowSubmitConfirmModal(false)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Quay lại làm tiếp
              </button>
              <button
                onClick={() => void executeExamSubmit(false)}
                disabled={isSubmitting}
                data-testid="confirm-submit-exam-btn"
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-90 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang chấm & lưu kết quả...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Xác Nhận Nộp Bài</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
