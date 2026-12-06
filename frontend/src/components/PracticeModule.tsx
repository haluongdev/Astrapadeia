import React, { useState, useEffect, useRef, useCallback } from "react";
import { RichLessonContent } from "./common/RichLessonContent";
import {
  PenTool,
  Clock,
  CheckCircle2,
  XCircle,
  Flag,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Bot,
  AlertTriangle,
  Play,
  Award,
  Sparkles,
  Send,
  Check,
  X,
  Loader2,
  RefreshCw,
  Cloud,
  CloudOff,
  BookOpen,
  Filter,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  Question,
  CognitiveLevel,
  QuestionType,
  UserExamAnswer,
  ExamSubmission,
} from "../types";
import {
  learningApi,
  type ApiSubject,
  type ApiTopic,
  type ApiQuestion,
  type ApiPracticeQuota,
  type ApiSubmissionResult,
  type SubmittedAnswerPayload,
} from "../services/learningApi";
import confetti from "canvas-confetti";

interface PracticeModuleProps {
  initialSubjectId?: string;
  onOpenVIPModal: () => void;
  onAskAIQuestion: (question: Question) => void;
}

const SUBJECT_CODE_TO_UI: Record<string, string> = {
  TOAN: "toan",
  VAT_LI: "ly",
  HOA_HOC: "hoa",
  SINH_HOC: "sinh",
  LICH_SU: "su",
  DIA_LI: "dia",
  TIENG_ANH: "anh",
};

const UI_SUBJECT_TO_CODE: Record<string, string> = {
  toan: "TOAN",
  TOAN: "TOAN",
  ly: "VAT_LI",
  VAT_LI: "VAT_LI",
  hoa: "HOA_HOC",
  HOA_HOC: "HOA_HOC",
  sinh: "SINH_HOC",
  SINH_HOC: "SINH_HOC",
  su: "LICH_SU",
  LICH_SU: "LICH_SU",
  dia: "DIA_LI",
  DIA_LI: "DIA_LI",
  anh: "TIENG_ANH",
  TIENG_ANH: "TIENG_ANH",
};

function mapApiQuestionToUiQuestion(q: ApiQuestion): Question {
  const formatMap: Record<string, QuestionType> = {
    nhieu_lua_chon: "choice",
    dung_sai: "true_false",
    tra_loi_ngan: "short_answer",
  };
  const levelMap: Record<string, CognitiveLevel> = {
    biet: "nhan_biet",
    hieu: "thong_hieu",
    van_dung: "van_dung",
  };

  const options: string[] | undefined = Array.isArray(
    q.du_lieu_cau_hoi?.phuong_an,
  )
    ? q.du_lieu_cau_hoi.phuong_an.map((o: unknown) => String(o))
    : undefined;

  let propositions: Question["propositions"] = undefined;
  if (Array.isArray(q.du_lieu_cau_hoi?.menh_de)) {
    const keyMap = (q.dap_an_dung?.menh_de ?? {}) as Record<string, boolean>;
    propositions = q.du_lieu_cau_hoi.menh_de.map((m: any, idx: number) => {
      const id = String(m.id ?? ["a", "b", "c", "d"][idx] ?? `p${idx + 1}`);
      return {
        id,
        text: String(m.text ?? m.noi_dung ?? ""),
        isCorrect: Boolean(keyMap[id]),
      };
    });
  }

  return {
    id: q.ma_cau_hoi,
    subjectId: q.ma_mon
      ? (SUBJECT_CODE_TO_UI[q.ma_mon] ?? q.ma_mon.toLowerCase())
      : "toan",
    grade: (q.khoi_lop as 10 | 11 | 12) || 12,
    chapterId: q.ma_chu_de,
    topic: q.ten_chu_de || q.ma_chu_de,
    type: formatMap[q.dinh_dang_cau] ?? "choice",
    level: levelMap[q.muc_do] ?? "nhan_biet",
    content: q.noi_dung,
    options,
    correctOptionIndex:
      typeof q.dap_an_dung?.index === "number"
        ? q.dap_an_dung.index
        : undefined,
    propositions,
    shortAnswerKey:
      q.dap_an_dung?.gia_tri !== undefined
        ? String(q.dap_an_dung.gia_tri)
        : undefined,
    explanation: q.loi_giai ?? "",
    accessTier: q.muc_truy_cap ?? "free",
    status: "published",
    points:
      q.diem_toi_da ??
      (q.dinh_dang_cau === "dung_sai"
        ? 1.0
        : q.dinh_dang_cau === "tra_loi_ngan"
          ? 0.5
          : 0.25),
    tags: q.the ?? [],
  };
}

export const PracticeModule: React.FC<PracticeModuleProps> = ({
  initialSubjectId,
  onOpenVIPModal,
  onAskAIQuestion,
}) => {
  const {
    subjects: contextSubjects,
    currentUser,
    submitExamOrPractice,
    submitFeedback,
    refreshLearningState,
    activeScreenId,
    screenParams,
    navigateTo,
  } = useApp();

  // Catalog state from PostgreSQL
  const [dbSubjects, setDbSubjects] = useState<ApiSubject[]>([]);
  const [dbTopics, setDbTopics] = useState<ApiTopic[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [availableBankCount, setAvailableBankCount] = useState<number | null>(
    null,
  );
  const [quotaInfo, setQuotaInfo] = useState<ApiPracticeQuota | null>(null);

  // Builder configuration state
  const explicitSubjectKey = initialSubjectId || screenParams?.subjectId;
  // Không chọn sẵn môn nào: chỉ dùng môn được truyền vào, còn lại lấy môn đầu tiên trong danh mục sau khi tải.
  const initialCode = explicitSubjectKey
    ? UI_SUBJECT_TO_CODE[explicitSubjectKey] ||
      String(explicitSubjectKey).toUpperCase()
    : "";
  const [selectedSubjectCode, setSelectedSubjectCode] =
    useState<string>(initialCode);
  const [selectedTopicId, setSelectedTopicId] = useState<string>("all");
  const [selectedLevelFilter, setSelectedLevelFilter] = useState<
    "biet" | "hieu" | "van_dung" | "hon_hop"
  >("hon_hop");
  const [selectedFormatFilter, setSelectedFormatFilter] = useState<
    "nhieu_lua_chon" | "dung_sai" | "tra_loi_ngan" | "hon_hop"
  >("hon_hop");
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [isStudyMode, setIsStudyMode] = useState<boolean>(false);
  const [practiceNotice, setPracticeNotice] = useState<string | null>(null);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [isStartingSession, setIsStartingSession] = useState<boolean>(false);

  // Active Session state
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [activePracticeMeta, setActivePracticeMeta] = useState<any>(null);
  const [isSessionActive, setIsSessionActive] = useState<boolean>(false);
  const [sessionQuestions, setSessionQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<
    Record<string, UserExamAnswer>
  >({});
  const [secondsElapsed, setSecondsElapsed] = useState<number>(0);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] =
    useState<ExamSubmission | null>(null);
  const [serverResultDetail, setServerResultDetail] =
    useState<ApiSubmissionResult | null>(null);

  // Auto-save state
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const saveVersionRef = useRef<number>(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAnswersRef = useRef<Record<string, UserExamAnswer>>({});

  // Confirmation & Feedback Modals
  const [showSubmitConfirmModal, setShowSubmitConfirmModal] =
    useState<boolean>(false);
  const [showExitConfirmModal, setShowExitConfirmModal] =
    useState<boolean>(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState<boolean>(false);
  const [feedbackText, setFeedbackText] = useState<string>("");

  const showToast = (msg: string) => {
    setPracticeNotice(msg);
    setTimeout(() => {
      setPracticeNotice((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  // UI persistence key for currentIndex only (PostgreSQL is the source of truth for session, questions & answers)
  const uiIndexKey = `scholyx_u_${currentUser.id}_prac_idx`;

  // Sync route params (e.g. subjectId or retryMistakes from MistakeNotebook)
  useEffect(() => {
    if (screenParams?.subjectId) {
      const mapped =
        UI_SUBJECT_TO_CODE[screenParams.subjectId] ||
        String(screenParams.subjectId).toUpperCase();
      if (mapped !== selectedSubjectCode) {
        setSelectedSubjectCode(mapped);
        setSelectedTopicId("all");
      }
    }
    if (screenParams?.topicId) {
      setSelectedTopicId(String(screenParams.topicId));
    }
  }, [screenParams?.subjectId, screenParams?.topicId]);

  // 1. Load catalog (subjects, topics) & quota & active session from PostgreSQL
  const loadCatalogAndQuota = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const catalog = await learningApi.getCatalog();
      if (Array.isArray(catalog.subjects) && catalog.subjects.length > 0) {
        setDbSubjects(catalog.subjects);
        if (!explicitSubjectKey) {
          setSelectedSubjectCode((prev) => prev || catalog.subjects[0].ma_mon);
        }
      }
      if (Array.isArray(catalog.topics)) {
        setDbTopics(catalog.topics);
      }

      if (currentUser.id !== "guest") {
        const activeRes = await learningApi.getActivePracticeSession();
        if (activeRes.quota) {
          setQuotaInfo(activeRes.quota);
        }
        // Auto-restore active session if one exists on the server
        if (
          activeRes.active &&
          activeRes.attemptId &&
          Array.isArray(activeRes.questions) &&
          activeRes.questions.length > 0 &&
          !screenParams?.retryMistakes
        ) {
          const restoredQuestions = activeRes.questions.map(
            mapApiQuestionToUiQuestion,
          );
          const restoredAnswers: Record<string, UserExamAnswer> = {};
          if (activeRes.savedAnswers) {
            for (const [qId, payload] of Object.entries(
              activeRes.savedAnswers,
            )) {
              restoredAnswers[qId] = {
                questionId: qId,
                selectedOptionIndex: payload.selectedOptionIndex,
                selectedPropositions: payload.selectedPropositions,
                shortAnswerText: payload.shortAnswerText,
                isFlagged: payload.isFlagged,
              };
            }
          }
          setActiveAttemptId(activeRes.attemptId);
          setActivePracticeMeta(activeRes.practice ?? null);
          setSessionQuestions(restoredQuestions);
          setUserAnswers(restoredAnswers);
          pendingAnswersRef.current = restoredAnswers;
          setSecondsElapsed(activeRes.elapsedSeconds ?? 0);
          setIsSubmitted(false);
          setIsSessionActive(true);
          setSaveStatus("saved");

          const savedIdx = Number(
            localStorage.getItem(`${uiIndexKey}_${activeRes.attemptId}`) || 0,
          );
          setCurrentIndex(
            Number.isInteger(savedIdx) &&
              savedIdx >= 0 &&
              savedIdx < restoredQuestions.length
              ? savedIdx
              : 0,
          );
        }
      }
    } catch (err) {
      console.warn(
        "Could not load practice catalog/session from backend:",
        err,
      );
    } finally {
      setCatalogLoading(false);
    }
  }, [currentUser.id, screenParams?.retryMistakes, uiIndexKey]);

  useEffect(() => {
    void loadCatalogAndQuota();
  }, [loadCatalogAndQuota]);

  // Auto-trigger mistake retry session when navigated from MistakeNotebook with retryMistakes=true
  useEffect(() => {
    if (
      screenParams?.retryMistakes &&
      currentUser.id !== "guest" &&
      !isStartingSession
    ) {
      const targetQuestionIds = Array.isArray(screenParams.questionIds)
        ? screenParams.questionIds
        : undefined;
      const targetSubject = screenParams.subjectId
        ? UI_SUBJECT_TO_CODE[screenParams.subjectId] || screenParams.subjectId
        : undefined;
      void handleStartPracticeSession({
        retryMistakes: true,
        questionIds: targetQuestionIds,
        subjectId: targetSubject,
        forceNew: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenParams?.retryMistakes]);

  // Query available question count in bank whenever filter changes
  useEffect(() => {
    let alive = true;
    const fetchCount = async () => {
      try {
        const res = await learningApi.listQuestions({
          subjectId: selectedSubjectCode,
          topicId: selectedTopicId !== "all" ? selectedTopicId : undefined,
          level:
            selectedLevelFilter !== "hon_hop" ? selectedLevelFilter : undefined,
          format:
            selectedFormatFilter !== "hon_hop"
              ? selectedFormatFilter
              : undefined,
          limit: 100,
        });
        if (!alive) return;
        const count = Array.isArray(res.items) ? res.items.length : 0;
        setAvailableBankCount(count);
        if (count > 0 && questionCount > count) {
          setQuestionCount(count);
        }
      } catch {
        if (alive) setAvailableBankCount(null);
      }
    };
    void fetchCount();
    return () => {
      alive = false;
    };
  }, [
    selectedSubjectCode,
    selectedTopicId,
    selectedLevelFilter,
    selectedFormatFilter,
  ]);

  // Save currentIndex to localStorage for quick UI position restore
  useEffect(() => {
    if (activeAttemptId && isSessionActive && !isSubmitted) {
      try {
        localStorage.setItem(
          `${uiIndexKey}_${activeAttemptId}`,
          String(currentIndex),
        );
      } catch {
        // ignore storage errors
      }
    }
  }, [currentIndex, activeAttemptId, isSessionActive, isSubmitted, uiIndexKey]);

  // Timer
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (isSessionActive && !isSubmitted) {
      timer = setInterval(() => {
        setSecondsElapsed((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isSessionActive, isSubmitted]);

  // Debounced auto-save to Backend PostgreSQL with sequence guard & retry
  const flushSaveToServer = useCallback(
    async (
      attemptId: string,
      answersToSave: Record<string, UserExamAnswer>,
      version: number,
    ) => {
      if (!attemptId || currentUser.id === "guest" || isSubmitted) return;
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

      setSaveStatus("saving");
      try {
        const res = await learningApi.savePracticeAnswers(attemptId, payload);
        // Only update status if no newer change has been made
        if (version === saveVersionRef.current) {
          setSaveStatus("saved");
          setLastSavedAt(
            res.savedAt
              ? new Date(res.savedAt).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : new Date().toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                }),
          );
        }
      } catch (err) {
        if (version === saveVersionRef.current) {
          setSaveStatus("error");
        }
        console.warn("Auto-save practice answers failed:", err);
      }
    },
    [currentUser.id, isSubmitted],
  );

  const scheduleAutoSave = useCallback(
    (nextAnswers: Record<string, UserExamAnswer>, immediate = false) => {
      pendingAnswersRef.current = nextAnswers;
      if (!activeAttemptId || isSubmitted || currentUser.id === "guest") return;

      saveVersionRef.current += 1;
      const currentVersion = saveVersionRef.current;
      setSaveStatus("saving");

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      if (immediate) {
        void flushSaveToServer(activeAttemptId, nextAnswers, currentVersion);
      } else {
        saveTimerRef.current = setTimeout(() => {
          void flushSaveToServer(activeAttemptId, nextAnswers, currentVersion);
        }, 450);
      }
    },
    [activeAttemptId, isSubmitted, currentUser.id, flushSaveToServer],
  );

  // Retry auto-save when browser comes back online
  useEffect(() => {
    const handleOnline = () => {
      if (activeAttemptId && !isSubmitted && saveStatus === "error") {
        const v = ++saveVersionRef.current;
        void flushSaveToServer(activeAttemptId, pendingAnswersRef.current, v);
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [activeAttemptId, isSubmitted, saveStatus, flushSaveToServer]);

  // Start Practice via Backend PostgreSQL
  const handleStartPracticeSession = async (overrideParams?: {
    retryMistakes?: boolean;
    questionIds?: string[];
    subjectId?: string;
    forceNew?: boolean;
  }) => {
    setPracticeError(null);
    setPracticeNotice(null);

    if (currentUser.id === "guest") {
      setPracticeError(
        "Vui lòng đăng nhập tài khoản học sinh để tạo phiên luyện tập và lưu kết quả.",
      );
      return;
    }

    setIsStartingSession(true);
    try {
      const isRetry = Boolean(overrideParams?.retryMistakes);
      const res = await learningApi.startPracticeSession({
        subjectId: overrideParams?.subjectId ?? selectedSubjectCode,
        topicId:
          !isRetry && selectedTopicId !== "all" ? selectedTopicId : undefined,
        level: !isRetry ? selectedLevelFilter : "hon_hop",
        format: !isRetry ? selectedFormatFilter : "hon_hop",
        questionCount:
          overrideParams?.questionIds?.length ?? Math.max(1, questionCount),
        studyMode: isStudyMode,
        retryMistakes: isRetry,
        questionIds: overrideParams?.questionIds,
        forceNew: overrideParams?.forceNew ?? true,
      });

      const mappedQuestions = (res.questions ?? []).map(
        mapApiQuestionToUiQuestion,
      );
      if (mappedQuestions.length === 0) {
        setPracticeError(
          "Không tìm thấy câu hỏi phù hợp trong ngân hàng cho bộ lọc đã chọn.",
        );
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

      if (res.quota) {
        setQuotaInfo(res.quota);
      }

      setActiveAttemptId(res.attemptId);
      setActivePracticeMeta(res.practice ?? null);
      setSessionQuestions(mappedQuestions);
      setCurrentIndex(0);
      setUserAnswers(restoredAnswers);
      pendingAnswersRef.current = restoredAnswers;
      setSecondsElapsed(res.elapsedSeconds ?? 0);
      setIsSubmitted(false);
      setSubmissionResult(null);
      setServerResultDetail(null);
      setIsSessionActive(true);
      setSaveStatus("saved");
      setLastSavedAt(
        new Date().toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );

      if (activeScreenId !== "practice-room") {
        navigateTo("practice-room");
      }
      if (res.recovered) {
        showToast("Đã khôi phục phiên luyện tập đang thực hiện từ hệ thống.");
      } else if (isRetry) {
        showToast(
          `Đã tạo phiên luyện lại ${mappedQuestions.length} câu hỏi sai cần khắc phục.`,
        );
      }
    } catch (err: any) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể khởi tạo phiên luyện tập. Vui lòng thử lại.";
      setPracticeError(msg);
      if (err?.code === "DAILY_QUOTA_EXCEEDED" || msg.includes("hạn mức")) {
        void learningApi
          .getPracticeQuota()
          .then(setQuotaInfo)
          .catch(() => {});
      }
    } finally {
      setIsStartingSession(false);
    }
  };

  const handleAbandonPractice = async () => {
    try {
      if (activeAttemptId) {
        localStorage.removeItem(`${uiIndexKey}_${activeAttemptId}`);
        const res = await learningApi.abandonPracticeSession(activeAttemptId);
        if (res.quota) setQuotaInfo(res.quota);
      }
    } catch (e) {
      console.warn("Abandon session error:", e);
    }
    setActiveAttemptId(null);
    setActivePracticeMeta(null);
    setIsSessionActive(false);
    setIsSubmitted(false);
    setSessionQuestions([]);
    setUserAnswers({});
    setShowExitConfirmModal(false);
    navigateTo("practice-setup");
  };

  const currentQ = sessionQuestions[currentIndex];

  // Check if a question has been answered
  const isQuestionAnswered = (q: Question, ans?: UserExamAnswer): boolean => {
    if (!ans) return false;
    if (q.type === "choice") return typeof ans.selectedOptionIndex === "number";
    if (q.type === "true_false") {
      return Boolean(
        ans.selectedPropositions &&
        Object.keys(ans.selectedPropositions).length > 0,
      );
    }
    if (q.type === "short_answer")
      return Boolean(
        ans.shortAnswerText && ans.shortAnswerText.trim().length > 0,
      );
    if (
      q.type !== "choice" &&
      q.type !== "true_false" &&
      q.type !== "short_answer"
    )
      return false;
    return false;
  };

  const answeredCount = sessionQuestions.filter((q) =>
    isQuestionAnswered(q, userAnswers[q.id]),
  ).length;
  const unansweredCountInRoom = Math.max(
    0,
    sessionQuestions.length - answeredCount,
  );
  const flaggedCount = sessionQuestions.filter(
    (q) => userAnswers[q.id]?.isFlagged,
  ).length;

  // Answer handlers
  const handleSelectChoice = (optionIdx: number) => {
    if (!currentQ || isSubmitted) return;
    setUserAnswers((prev) => {
      const next = {
        ...prev,
        [currentQ.id]: {
          ...prev[currentQ.id],
          questionId: currentQ.id,
          selectedOptionIndex: optionIdx,
        },
      };
      scheduleAutoSave(next, false);
      return next;
    });
  };

  const handleSelectProposition = (propId: string, val: boolean) => {
    if (!currentQ || isSubmitted) return;
    setUserAnswers((prev) => {
      const currentProps = prev[currentQ.id]?.selectedPropositions || {};
      const next = {
        ...prev,
        [currentQ.id]: {
          ...prev[currentQ.id],
          questionId: currentQ.id,
          selectedPropositions: {
            ...currentProps,
            [propId]: val,
          },
        },
      };
      scheduleAutoSave(next, false);
      return next;
    });
  };

  const handleShortAnswerChange = (val: string) => {
    if (!currentQ || isSubmitted) return;
    setUserAnswers((prev) => {
      const next = {
        ...prev,
        [currentQ.id]: {
          ...prev[currentQ.id],
          questionId: currentQ.id,
          shortAnswerText: val,
        },
      };
      scheduleAutoSave(next, false);
      return next;
    });
  };

  const toggleFlagCurrent = () => {
    if (!currentQ || isSubmitted) return;
    setUserAnswers((prev) => {
      const next = {
        ...prev,
        [currentQ.id]: {
          ...prev[currentQ.id],
          questionId: currentQ.id,
          isFlagged: !prev[currentQ.id]?.isFlagged,
        },
      };
      scheduleAutoSave(next, true);
      return next;
    });
  };

  // Navigate between questions without losing pending saves
  const handleNavigateQuestion = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= sessionQuestions.length) return;
    if (saveTimerRef.current && activeAttemptId && !isSubmitted) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      const v = ++saveVersionRef.current;
      void flushSaveToServer(activeAttemptId, pendingAnswersRef.current, v);
    }
    setCurrentIndex(targetIdx);
  };

  // Submit and grade strictly on the server via POST /api/practice/sessions/:attemptId/submit
  const handleConfirmSubmitPractice = async () => {
    if (!activeAttemptId || isSubmitted || isSubmitting) return;
    setIsSubmitting(true);
    setPracticeError(null);

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    try {
      const payload: Record<string, SubmittedAnswerPayload> = {};
      for (const [qId, ans] of Object.entries(userAnswers)) {
        payload[qId] = {
          selectedOptionIndex: ans.selectedOptionIndex,
          selectedPropositions: ans.selectedPropositions,
          shortAnswerText: ans.shortAnswerText,
          isFlagged: ans.isFlagged,
        };
      }

      const result = await learningApi.submitPracticeSession(
        activeAttemptId,
        payload,
      );
      setServerResultDetail(result);
      if (result.quota) {
        setQuotaInfo(result.quota);
      }

      // Enrich sessionQuestions with correct answers & explanations returned by server AFTER submission
      if (Array.isArray(result.items)) {
        const itemMap = new Map(result.items.map((it) => [it.questionId, it]));
        setSessionQuestions((prev) =>
          prev.map((q) => {
            const detail = itemMap.get(q.id);
            if (!detail) return q;
            const correctAns = detail.correctAnswer ?? {};
            let updatedProps = q.propositions;
            if (
              q.type === "true_false" &&
              q.propositions &&
              correctAns.menh_de
            ) {
              updatedProps = q.propositions.map((p) => ({
                ...p,
                isCorrect: Boolean(correctAns.menh_de[p.id]),
              }));
            }
            return {
              ...q,
              correctOptionIndex:
                typeof correctAns.index === "number"
                  ? correctAns.index
                  : typeof correctAns.correctOptionIndex === "number"
                    ? correctAns.correctOptionIndex
                    : q.correctOptionIndex,
              propositions: updatedProps,
              shortAnswerKey:
                correctAns.gia_tri !== undefined
                  ? String(correctAns.gia_tri)
                  : q.shortAnswerKey,
              explanation: detail.explanation ?? q.explanation,
            };
          }),
        );
      }

      const topicBreakdownSimple: Record<
        string,
        { total: number; correct: number }
      > = {};
      for (const [tId, tb] of Object.entries(result.topicBreakdown || {})) {
        const label = tb.topicName || tId;
        topicBreakdownSimple[label] = {
          total: tb.total,
          correct: tb.correct,
        };
      }

      const uiSubjectId =
        SUBJECT_CODE_TO_UI[selectedSubjectCode] ||
        selectedSubjectCode.toLowerCase();
      const subjectLabel =
        dbSubjects.find((s) => s.ma_mon === selectedSubjectCode)?.ten_mon ||
        contextSubjects.find((s) => s.id === uiSubjectId)?.name ||
        selectedSubjectCode;

      const sub: ExamSubmission = {
        id: result.attemptId,
        examId: result.practiceId || `practice-${selectedSubjectCode}`,
        examTitle: activePracticeMeta?.ten_bai || `Luyện tập ${subjectLabel}`,
        subjectId: uiSubjectId,
        userId: currentUser.id,
        startedAt: new Date(
          Date.now() - result.durationSeconds * 1000,
        ).toISOString(),
        submittedAt: new Date().toISOString(),
        durationSeconds: result.durationSeconds,
        answers: userAnswers,
        score: result.score,
        maxScore: result.maxScore,
        correctCount: result.correctCount,
        wrongCount: result.wrongCount,
        unansweredCount: result.unansweredCount,
        partScores: { main: result.score },
        topicBreakdown: topicBreakdownSimple,
      };

      try {
        localStorage.removeItem(`${uiIndexKey}_${activeAttemptId}`);
      } catch {}

      submitExamOrPractice(sub);
      await refreshLearningState();

      setSubmissionResult(sub);
      setIsSubmitted(true);
      setShowSubmitConfirmModal(false);

      if (result.score >= 7.0) {
        try {
          confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
        } catch {}
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Nộp bài thất bại. Vui lòng thử lại.";
      setPracticeError(msg);
      setShowSubmitConfirmModal(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Feedback report submission
  const handleReportFeedback = () => {
    if (!currentQ || !feedbackText.trim()) return;
    submitFeedback("question_error", feedbackText, currentQ.id);
    setShowFeedbackModal(false);
    setFeedbackText("");
    showToast(
      "Cảm ơn bạn! Ban biên tập QTND sẽ kiểm tra và phản hồi câu hỏi này sớm nhất.",
    );
  };

  // Filter topics for the currently selected subject
  const filteredTopics = dbTopics.filter(
    (t) => t.ma_mon === selectedSubjectCode,
  );
  const isFree = quotaInfo ? !quotaInfo.isVip : currentUser.vipTier === "free";
  const remainingToday = quotaInfo
    ? quotaInfo.remainingToday
    : isFree
      ? 30
      : null;
  const dailyLimit = quotaInfo ? quotaInfo.dailyLimit : isFree ? 30 : null;
  const usedToday = quotaInfo ? quotaInfo.usedToday : 0;

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-indigo-500/20">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-cyan-400">
            <PenTool className="w-4 h-4" />
            <span>Phòng Luyện Tập Theo Chủ Đề (PRAC)</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            {activePracticeMeta?.ten_bai ||
              "Luyện Tập Bám Sát Dạng Đề & Mức Độ Tư Duy"}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tự động lưu đáp án thời gian thực vào PostgreSQL, chấm điểm chuẩn QĐ
            764 tại máy chủ và đồng bộ Sổ câu sai
          </p>
        </div>

        {isSessionActive && !isSubmitted && (
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            {/* Real-time Save Status Badge */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                saveStatus === "saving"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                  : saveStatus === "error"
                    ? "bg-rose-500/15 border-rose-500/40 text-rose-300 cursor-pointer"
                    : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              }`}
              onClick={() => {
                if (saveStatus === "error" && activeAttemptId) {
                  const v = ++saveVersionRef.current;
                  void flushSaveToServer(
                    activeAttemptId,
                    pendingAnswersRef.current,
                    v,
                  );
                }
              }}
              title={
                saveStatus === "error"
                  ? "Nhấn để thử lưu lại ngay"
                  : lastSavedAt
                    ? `Đã lưu lúc ${lastSavedAt}`
                    : "Tự động lưu đáp án"
              }
            >
              {saveStatus === "saving" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : saveStatus === "error" ? (
                <>
                  <CloudOff className="w-3.5 h-3.5" />
                  <span>Lưu thất bại (Thử lại)</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Đã lưu{lastSavedAt ? ` (${lastSavedAt})` : ""}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#090d20] border border-cyan-500/30 text-cyan-300 font-mono text-sm font-bold">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>
                {Math.floor(secondsElapsed / 60)}:
                {String(secondsElapsed % 60).padStart(2, "0")}
              </span>
            </div>

            <button
              onClick={() => setShowExitConfirmModal(true)}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 text-xs font-bold transition"
            >
              Rời Phòng
            </button>
            <button
              onClick={() => setShowSubmitConfirmModal(true)}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs shadow-md shadow-emerald-500/30 hover:opacity-90 disabled:opacity-50 transition flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? "Đang chấm..." : "Nộp Bài"}</span>
            </button>
          </div>
        )}
      </div>

      {practiceNotice && (
        <div className="p-3.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 text-xs flex items-center justify-between animate-fadeIn">
          <span>{practiceNotice}</span>
          <button
            onClick={() => setPracticeNotice(null)}
            className="text-slate-400 hover:text-white text-xs ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {practiceError && (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{practiceError}</span>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {isFree && practiceError.includes("hạn mức") && (
              <button
                onClick={onOpenVIPModal}
                className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap"
              >
                Nâng Cấp VIP Ngay
              </button>
            )}
            <button
              onClick={() => setPracticeError(null)}
              className="text-slate-300 hover:text-white text-xs px-2"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal (Giai đoạn 4 - Mục 1) */}
      {showSubmitConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md p-6 rounded-2xl cosmic-card border border-emerald-500/40 space-y-4">
            <div className="flex items-center gap-3 text-emerald-400">
              <CheckCircle2 className="w-6 h-6 flex-shrink-0" />
              <h3 className="font-bold text-white text-base">
                Xác Nhận Nộp Bài Luyện Tập
              </h3>
            </div>

            <div className="p-4 rounded-xl bg-[#090d20] border border-white/10 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Tổng số câu hỏi:</span>
                <span className="font-bold text-white">
                  {sessionQuestions.length} câu
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Số câu đã trả lời:</span>
                <span className="font-bold text-emerald-400">
                  {answeredCount} câu
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">
                  Số câu chưa trả lời (bỏ trống):
                </span>
                <span
                  className={`font-bold ${unansweredCountInRoom > 0 ? "text-amber-400" : "text-slate-300"}`}
                >
                  {unansweredCountInRoom} câu
                </span>
              </div>
              {flaggedCount > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">
                    Câu đang đánh dấu xem lại:
                  </span>
                  <span className="font-bold text-amber-300">
                    {flaggedCount} câu
                  </span>
                </div>
              )}
            </div>

            {unansweredCountInRoom > 0 && (
              <p className="text-xs text-amber-300 leading-relaxed">
                Bạn vẫn còn{" "}
                <strong>{unansweredCountInRoom} câu chưa trả lời</strong>. Sau
                khi nộp bài, hệ thống sẽ chấm điểm tự động và không thể chỉnh
                sửa lại bài làm.
              </p>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2">
              <button
                onClick={() => setShowSubmitConfirmModal(false)}
                disabled={isSubmitting}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition"
              >
                Quay Lại Làm Tiếp
              </button>
              <button
                onClick={handleConfirmSubmitPractice}
                disabled={isSubmitting}
                className="w-full sm:w-auto px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang Nộp & Chấm Điểm...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Xác Nhận Nộp Bài</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {showExitConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md p-6 rounded-2xl cosmic-card border border-rose-500/40 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
              <h3 className="font-bold text-white text-base">
                Rời Khỏi Phòng Luyện Tập?
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Phiên làm bài hiện tại đã được tự động lưu trên máy chủ PostgreSQL
              theo tài khoản của bạn. Bạn có thể tạm rời đi (giữ phiên để làm
              tiếp sau) hoặc hủy bỏ phiên này.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2">
              <button
                onClick={() => setShowExitConfirmModal(false)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition"
              >
                Tiếp Tục Làm
              </button>
              <button
                onClick={() => {
                  setShowExitConfirmModal(false);
                  navigateTo("practice-setup");
                }}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/30 text-xs font-bold transition"
              >
                Tạm Lưu & Quay Lại Sau
              </button>
              <button
                onClick={handleAbandonPractice}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-600/30 hover:bg-rose-600/50 text-rose-300 border border-rose-500/30 text-xs font-bold transition"
              >
                Hủy & Xóa Phiên
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guard for practice-room when no active session */}
      {activeScreenId === "practice-room" &&
      !isSessionActive &&
      !isSubmitted ? (
        <div className="p-8 sm:p-12 rounded-2xl cosmic-card border border-indigo-500/30 text-center space-y-4 max-w-lg mx-auto my-8">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center mx-auto">
            {catalogLoading || isStartingSession ? (
              <Loader2 className="w-7 h-7 animate-spin" />
            ) : (
              <PenTool className="w-7 h-7" />
            )}
          </div>
          <h3 className="text-xl font-bold text-white font-space">
            {catalogLoading || isStartingSession
              ? "Đang Khôi Phục Phiên Luyện Tập..."
              : "Chưa Có Phiên Luyện Tập Đang Mở"}
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Bạn chưa bắt đầu bài luyện nào hoặc phiên luyện tập trước đó đã hoàn
            thành. Vui lòng thiết lập cấu hình môn học, chủ đề và mức độ để bắt
            đầu làm bài mới.
          </p>
          <button
            onClick={() => navigateTo("practice-setup")}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-600 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 hover:brightness-110 transition interactive-bounce"
          >
            Đến Cấu Hình Luyện Tập →
          </button>
        </div>
      ) : null}

      {/* Builder screen when on practice-setup (or not in active room) */}
      {(!isSessionActive || activeScreenId === "practice-setup") &&
      activeScreenId !== "practice-room" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Configuration Form */}
          <div className="lg:col-span-2 p-6 rounded-2xl cosmic-card border border-white/5 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                Cấu Hình Bài Luyện Tập Theo Chủ Đề
              </h3>
              {catalogLoading && (
                <span className="text-xs text-cyan-300 flex items-center gap-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải dữ
                  liệu...
                </span>
              )}
            </div>

            {/* Banner if an active session exists on server */}
            {isSessionActive && activeAttemptId && !isSubmitted && (
              <div className="p-4 rounded-xl bg-indigo-950/60 border border-cyan-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      Bạn đang có một phiên luyện tập chưa nộp (
                      {sessionQuestions.length} câu)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Đã làm {answeredCount}/{sessionQuestions.length} câu • Bạn
                    có thể tiếp tục làm ngay mà không tốn thêm hạn mức.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => navigateTo("practice-room")}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition"
                  >
                    Tiếp Tục Làm Bài →
                  </button>
                  <button
                    onClick={handleAbandonPractice}
                    className="px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-xs font-semibold transition"
                  >
                    Hủy phiên cũ
                  </button>
                </div>
              </div>
            )}

            {/* 1. Subject Selector (from PostgreSQL mon_hoc) */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">
                1. Chọn Môn Học (Ngân hàng câu hỏi chuẩn GDPT 2018):
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(dbSubjects.length > 0
                  ? dbSubjects.map((s) => ({ code: s.ma_mon, name: s.ten_mon }))
                  : [
                      { code: "TOAN", name: "Toán" },
                      { code: "VAT_LI", name: "Vật lí" },
                      { code: "HOA_HOC", name: "Hóa học" },
                      { code: "SINH_HOC", name: "Sinh học" },
                      { code: "LICH_SU", name: "Lịch sử" },
                      { code: "DIA_LI", name: "Địa lí" },
                    ]
                ).map((s) => (
                  <button
                    key={s.code}
                    onClick={() => {
                      setSelectedSubjectCode(s.code);
                      setSelectedTopicId("all");
                    }}
                    className={`p-3 rounded-xl text-xs font-bold text-left border transition flex items-center justify-between ${
                      selectedSubjectCode === s.code
                        ? "bg-indigo-600/40 text-cyan-300 border-cyan-400/50"
                        : "bg-[#0a0e22] text-slate-300 border-white/5 hover:border-white/20"
                    }`}
                  >
                    <span>{s.name}</span>
                    {selectedSubjectCode === s.code && (
                      <Check className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Topic Selector (from PostgreSQL chu_de) */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                <span>2. Chọn Chủ Đề Thuộc Môn Học:</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={() => setSelectedTopicId("all")}
                  className={`p-3 rounded-xl text-left border transition flex items-center justify-between ${
                    selectedTopicId === "all"
                      ? "bg-cyan-950/40 border-cyan-400/50 text-cyan-200"
                      : "bg-[#0a0e22] border-white/5 text-slate-300 hover:border-white/20"
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">
                      Tất cả chủ đề của môn học
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Tổng hợp toàn bộ chuyên đề ({filteredTopics.length} chủ
                      đề)
                    </div>
                  </div>
                  {selectedTopicId === "all" && (
                    <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  )}
                </button>

                {filteredTopics.map((topic) => (
                  <button
                    key={topic.ma_chu_de}
                    onClick={() => setSelectedTopicId(topic.ma_chu_de)}
                    className={`p-3 rounded-xl text-left border transition flex items-center justify-between ${
                      selectedTopicId === topic.ma_chu_de
                        ? "bg-cyan-950/40 border-cyan-400/50 text-cyan-200"
                        : "bg-[#0a0e22] border-white/5 text-slate-300 hover:border-white/20"
                    }`}
                  >
                    <div className="pr-2">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <span>{topic.ten_chu_de}</span>
                        {topic.la_trong_tam && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                            Trọng tâm
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Mã: {topic.ma_chu_de}
                      </div>
                    </div>
                    {selectedTopicId === topic.ma_chu_de && (
                      <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Cognitive Levels */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">
                3. Mức Độ Nhận Thức (Tư Duy):
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  {
                    id: "hon_hop" as const,
                    label: "Hỗn Hợp",
                    desc: "Đủ các mức độ",
                  },
                  {
                    id: "biet" as const,
                    label: "Nhận Biết",
                    desc: "Định nghĩa, công thức",
                  },
                  {
                    id: "hieu" as const,
                    label: "Thông Hiểu",
                    desc: "Áp dụng cơ bản",
                  },
                  {
                    id: "van_dung" as const,
                    label: "Vận Dụng",
                    desc: "Tổng hợp & nâng cao",
                  },
                ].map((lvl) => {
                  const isSelected = selectedLevelFilter === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      onClick={() => setSelectedLevelFilter(lvl.id)}
                      className={`p-3 rounded-xl text-left border transition ${
                        isSelected
                          ? "bg-indigo-600/30 border-indigo-400 text-white"
                          : "bg-[#0a0e22] border-white/5 text-slate-400 hover:border-white/20"
                      }`}
                    >
                      <div className="font-bold text-xs flex items-center justify-between">
                        <span>{lvl.label}</span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-cyan-400" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {lvl.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Question Formats */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">
                4. Dạng Câu Hỏi (Chuẩn Cấu Trúc THPT 2026):
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {[
                  { id: "hon_hop" as const, label: "Tất Cả Dạng" },
                  {
                    id: "nhieu_lua_chon" as const,
                    label: "Nhiều Lựa Chọn (4 đáp án)",
                  },
                  { id: "dung_sai" as const, label: "Đúng / Sai (4 mệnh đề)" },
                  {
                    id: "tra_loi_ngan" as const,
                    label: "Trả Lời Ngắn (Điền số)",
                  },
                ].map((t) => {
                  const isSelected = selectedFormatFilter === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setSelectedFormatFilter(t.id)}
                      className={`p-3 rounded-xl text-left border transition flex items-center justify-between ${
                        isSelected
                          ? "bg-cyan-950/40 border-cyan-400/60 text-cyan-200"
                          : "bg-[#0a0e22] border-white/5 text-slate-400 hover:border-white/20"
                      }`}
                    >
                      <span className="text-xs font-bold">{t.label}</span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Question count and mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">
                    5. Số lượng câu hỏi:
                  </label>
                  {availableBankCount !== null && (
                    <span className="text-[11px] text-cyan-300 font-semibold">
                      Ngân hàng hiện có: {availableBankCount} câu phù hợp
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 3, 5, 10, 15, 20].map((cnt) => {
                    const exceedsBank =
                      availableBankCount !== null &&
                      availableBankCount > 0 &&
                      cnt > availableBankCount;
                    return (
                      <button
                        key={cnt}
                        onClick={() => {
                          const capped =
                            availableBankCount !== null &&
                            availableBankCount > 0
                              ? Math.min(cnt, availableBankCount)
                              : cnt;
                          setQuestionCount(capped);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                          questionCount === cnt
                            ? "bg-indigo-600 text-white border-indigo-400"
                            : exceedsBank
                              ? "bg-[#0a0e22] text-slate-500 border-white/5 opacity-60"
                              : "bg-[#0a0e22] text-slate-300 border-white/5 hover:border-white/20"
                        }`}
                      >
                        {cnt} câu
                      </button>
                    );
                  })}
                  {availableBankCount !== null &&
                    availableBankCount > 0 &&
                    ![1, 3, 5, 10, 15, 20].includes(availableBankCount) && (
                      <button
                        onClick={() => setQuestionCount(availableBankCount)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                          questionCount === availableBankCount
                            ? "bg-indigo-600 text-white border-indigo-400"
                            : "bg-[#0a0e22] text-cyan-300 border-cyan-500/30"
                        }`}
                      >
                        Tối đa ({availableBankCount} câu)
                      </button>
                    )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300">
                  Chế độ luyện tập:
                </label>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsStudyMode(false)}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                      !isStudyMode
                        ? "bg-indigo-600/30 border-indigo-500/50 text-indigo-200"
                        : "bg-[#0a0e22] text-slate-400 border-white/5"
                    }`}
                  >
                    Bấm giờ & Xem giải sau khi nộp
                  </button>
                  <button
                    onClick={() => setIsStudyMode(true)}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                      isStudyMode
                        ? "bg-purple-600/30 border-purple-500/50 text-purple-200"
                        : "bg-[#0a0e22] text-slate-400 border-white/5"
                    }`}
                  >
                    Luyện tập chuyên đề
                  </button>
                </div>
              </div>
            </div>

            {availableBankCount === 0 && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
                <Filter className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Chưa có câu hỏi đã xuất bản (published) khớp với tổ hợp bộ lọc
                  hiện tại. Vui lòng chọn "Tất Cả Dạng" hoặc "Hỗn Hợp" mức độ!
                </span>
              </div>
            )}

            <button
              onClick={() =>
                void handleStartPracticeSession({ forceNew: true })
              }
              disabled={isStartingSession || availableBankCount === 0}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-500 hover:brightness-110 disabled:opacity-50 text-white font-bold text-sm shadow-xl shadow-indigo-500/30 flex items-center justify-center gap-2 transition"
            >
              {isStartingSession ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang Khởi Tạo Phiên Luyện Tập...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />
                  <span>
                    Khởi Tạo & Bắt Đầu Luyện Tập ({questionCount} câu)
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Right Info Box: Quota & Scoring Rules */}
          <div className="space-y-4">
            <div className="p-5 rounded-2xl cosmic-card border border-white/5 space-y-3">
              <h4 className="font-bold text-sm text-cyan-300 flex items-center gap-2">
                <Award className="w-4 h-4" />
                Hạn Mức & Quyền Lợi Tài Khoản
              </h4>
              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-400">Cấp tài khoản:</span>
                  <span className="font-bold text-white">
                    {!isFree ? "VIP / PRE" : "Miễn Phí (Free)"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-400">Hạn mức câu/ngày:</span>
                  <span className="font-bold text-emerald-400">
                    {dailyLimit === null
                      ? "Không giới hạn"
                      : `Tối đa ${dailyLimit} câu/ngày`}
                  </span>
                </div>
                {dailyLimit !== null && (
                  <>
                    <div className="flex justify-between py-1 border-b border-white/5">
                      <span className="text-slate-400">
                        Đã sử dụng hôm nay:
                      </span>
                      <span className="font-bold text-cyan-300">
                        {usedToday} / {dailyLimit} câu
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-white/5">
                      <span className="text-slate-400">
                        Số câu còn lại hôm nay:
                      </span>
                      <span
                        className={`font-bold ${(remainingToday ?? 0) <= 5 ? "text-rose-400" : "text-emerald-400"}`}
                      >
                        {remainingToday} câu
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between py-1 border-b border-white/5">
                  <span className="text-slate-400">Sổ câu sai:</span>
                  <span className="font-bold text-indigo-300">
                    {!isFree ? "Không giới hạn" : "Lưu tối đa 50 câu"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Lời giải sau khi nộp:</span>
                  <span className="font-bold text-amber-300">
                    {!isFree
                      ? "Lời giải chi tiết đầy đủ"
                      : "Đáp án & lời giải chuẩn"}
                  </span>
                </div>
              </div>

              {isFree && (
                <button
                  onClick={onOpenVIPModal}
                  className="w-full mt-2 py-2.5 rounded-xl bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-bold transition"
                >
                  Nâng Cấp VIP • Mở Khóa Không Giới Hạn →
                </button>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-indigo-950/30 border border-indigo-500/20 text-xs text-slate-300 space-y-2">
              <div className="font-bold text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                Quy tắc chấm điểm chuẩn QĐ 764:
              </div>
              <ul className="text-slate-400 leading-relaxed space-y-1 list-disc list-inside">
                <li>Nhiều lựa chọn (4 phương án): 0.25đ / câu.</li>
                <li>
                  Đúng/Sai (4 mệnh đề a, b, c, d): Đúng 1 ý = 0.1đ; 2 ý = 0.25đ;
                  3 ý = 0.5đ; 4 ý = 1.0đ.
                </li>
                <li>
                  Trả lời ngắn: Chấp nhận cả dấu chấm (.) và dấu phẩy (,) thập
                  phân kèm sai số cho phép.
                </li>
              </ul>
            </div>
          </div>
        </div>
      ) : isSubmitted && submissionResult ? (
        /* Result Screen (Giai đoạn 4 - Mục 3 & 4) */
        <div className="space-y-6">
          <div className="p-6 sm:p-8 rounded-2xl cosmic-card border border-indigo-500/30 text-center space-y-4">
            <div className="inline-flex p-3 rounded-2xl bg-gradient-to-tr from-indigo-500/20 to-cyan-500/20 border border-cyan-500/30 text-cyan-300">
              <Award className="w-8 h-8" />
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-white font-space">
              Kết Quả Bài Luyện Tập
            </h3>
            <div className="text-5xl font-black text-cyan-400 font-space tracking-tight">
              {submissionResult.score.toFixed(2)}{" "}
              <span className="text-lg text-slate-400 font-normal">
                / {submissionResult.maxScore}
              </span>
            </div>
            {serverResultDetail?.rawMaxScore !== undefined && (
              <div className="text-xs text-slate-400">
                Điểm gốc đạt được:{" "}
                <strong className="text-slate-200">
                  {serverResultDetail.rawScore} /{" "}
                  {serverResultDetail.rawMaxScore} điểm
                </strong>
                {serverResultDetail.status === "cho_cham" && (
                  <span className="ml-2 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                    Có câu tự luận chờ chấm
                  </span>
                )}
              </div>
            )}

            {/* Quick Metrics */}
            <div className="max-w-2xl mx-auto grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-[#0b0f24] border border-white/5">
                <div className="text-lg font-bold text-emerald-400">
                  {submissionResult.correctCount}
                </div>
                <div className="text-[11px] text-slate-400">Câu Đúng</div>
              </div>
              <div className="p-3 rounded-xl bg-[#0b0f24] border border-white/5">
                <div className="text-lg font-bold text-rose-400">
                  {submissionResult.wrongCount}
                </div>
                <div className="text-[11px] text-slate-400">
                  Câu Sai (Lưu sổ)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0b0f24] border border-white/5">
                <div className="text-lg font-bold text-slate-400">
                  {submissionResult.unansweredCount}
                </div>
                <div className="text-[11px] text-slate-400">Bỏ Trống</div>
              </div>
              <div className="p-3 rounded-xl bg-[#0b0f24] border border-white/5">
                <div className="text-lg font-bold text-cyan-400">
                  {serverResultDetail?.accuracyPercent ??
                    (sessionQuestions.length > 0
                      ? Math.round(
                          (submissionResult.correctCount /
                            sessionQuestions.length) *
                            100,
                        )
                      : 0)}
                  %
                </div>
                <div className="text-[11px] text-slate-400">
                  Tỷ Lệ Chính Xác
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0b0f24] border border-white/5 col-span-2 sm:col-span-1">
                <div className="text-lg font-bold text-indigo-300">
                  {Math.floor(submissionResult.durationSeconds / 60)}p{" "}
                  {submissionResult.durationSeconds % 60}s
                </div>
                <div className="text-[11px] text-slate-400">Thời Gian Làm</div>
              </div>
            </div>

            {/* Topic Breakdown Table */}
            {serverResultDetail?.topicBreakdown &&
              Object.keys(serverResultDetail.topicBreakdown).length > 0 && (
                <div className="max-w-2xl mx-auto pt-3 text-left">
                  <div className="text-xs font-bold text-slate-300 mb-2">
                    Kết quả theo từng chủ đề:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(serverResultDetail.topicBreakdown).map(
                      ([tId, tb]) => (
                        <div
                          key={tId}
                          className="p-3 rounded-xl bg-[#090d20] border border-white/5 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-bold text-white">
                              {tb.topicName || tId}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Đúng {tb.correct}/{tb.total} câu
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="font-mono font-bold text-cyan-300">
                              {tb.earned} / {tb.max}đ
                            </span>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              )}

            <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => {
                  setIsSubmitted(false);
                  setIsSessionActive(false);
                  setActiveAttemptId(null);
                  navigateTo("practice-setup");
                }}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-2 transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tạo Bài Luyện Tập Mới</span>
              </button>
              <button
                onClick={() => navigateTo("practice-result")}
                className="px-5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 font-bold text-xs flex items-center gap-2 transition"
              >
                <span>
                  Mở Sổ Câu Sai ({submissionResult.wrongCount} câu sai mới)
                </span>
              </button>
              <button
                onClick={() =>
                  navigateTo("review-progress", { tab: "progress" })
                }
                className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-cyan-300 border border-cyan-500/30 font-bold text-xs flex items-center gap-2 transition"
              >
                <span>Xem Tiến Độ Học Tập</span>
              </button>
            </div>
          </div>

          {/* Detailed Question Review (Giai đoạn 4 - Mục 4) */}
          <div className="space-y-4">
            <h4 className="text-base font-bold text-white">
              Xem Lại Đáp Án & Lời Giải Chi Tiết Từng Câu
            </h4>
            {sessionQuestions.map((q, idx) => {
              const ans = userAnswers[q.id];
              const serverItem = serverResultDetail?.items?.find(
                (it) => it.questionId === q.id,
              );
              const isCorrect = serverItem ? serverItem.isCorrect : false;
              const isUnanswered = serverItem
                ? serverItem.isUnanswered
                : !isQuestionAnswered(q, ans);

              return (
                <div
                  key={q.id}
                  className={`p-5 rounded-2xl cosmic-card border space-y-3 ${
                    isCorrect
                      ? "border-emerald-500/30"
                      : isUnanswered
                        ? "border-slate-500/30"
                        : "border-rose-500/30"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-cyan-300">
                        Câu {idx + 1}: {q.topic}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/5 text-slate-300 text-[10px]">
                        {q.type === "choice"
                          ? "Nhiều lựa chọn"
                          : q.type === "true_false"
                            ? "Đúng/Sai 4 ý"
                            : "Trả lời ngắn"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isUnanswered ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-500/20 text-slate-300 font-bold">
                          Bỏ trống (0 / {serverItem?.maxScore ?? q.points}đ)
                        </span>
                      ) : isCorrect ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đúng (+{serverItem?.earnedScore ?? q.points} /{" "}
                          {serverItem?.maxScore ?? q.points}đ)
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-bold flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" />
                          Sai ({serverItem?.earnedScore ?? 0} /{" "}
                          {serverItem?.maxScore ?? q.points}đ)
                        </span>
                      )}
                    </div>
                  </div>

                  <RichLessonContent
                    content={q.content}
                    className="text-sm text-slate-100 font-medium whitespace-pre-line"
                  />

                  {/* 1. Multiple Choice Review */}
                  {q.type === "choice" && q.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {q.options.map((opt, oIdx) => {
                        const isCorrectOpt = oIdx === q.correctOptionIndex;
                        const isUserChoice = ans?.selectedOptionIndex === oIdx;
                        const letter =
                          ["A", "B", "C", "D"][oIdx] ?? String(oIdx + 1);
                        return (
                          <div
                            key={oIdx}
                            className={`p-3 rounded-xl border flex items-center justify-between ${
                              isCorrectOpt
                                ? "bg-emerald-950/40 border-emerald-500 text-emerald-200 font-semibold"
                                : isUserChoice
                                  ? "bg-rose-950/40 border-rose-500 text-rose-200"
                                  : "bg-[#0a0e22] border-white/5 text-slate-300"
                            }`}
                          >
                            <span className="min-w-0">
                              <strong>{letter}.</strong>{" "}
                              <RichLessonContent mode="inline" content={opt} />
                            </span>
                            {isCorrectOpt && (
                              <span className="text-[10px] text-emerald-300 font-bold">
                                Đáp án đúng
                              </span>
                            )}
                            {!isCorrectOpt && isUserChoice && (
                              <span className="text-[10px] text-rose-300 font-bold">
                                Bạn chọn
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. True/False Proposition Breakdown Review */}
                  {q.type === "true_false" && q.propositions && (
                    <div className="space-y-2 text-xs">
                      <div className="text-[11px] text-slate-400 font-semibold">
                        Phân tích từng mệnh đề (QĐ 764):
                      </div>
                      {q.propositions.map((prop) => {
                        const userVal = ans?.selectedPropositions?.[prop.id];
                        const expectedVal = prop.isCorrect;
                        const propRight =
                          serverItem?.propositionBreakdown?.[prop.id] ??
                          userVal === expectedVal;
                        return (
                          <div
                            key={prop.id}
                            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              propRight
                                ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
                                : "bg-rose-950/30 border-rose-500/40 text-rose-200"
                            }`}
                          >
                            <span className="font-medium min-w-0">
                              <strong>{prop.id})</strong>{" "}
                              <RichLessonContent
                                mode="inline"
                                content={prop.text}
                              />
                            </span>
                            <div className="flex items-center gap-3 text-[11px] shrink-0">
                              <span>
                                Bạn chọn:{" "}
                                <strong>
                                  {userVal === undefined
                                    ? "Bỏ trống"
                                    : userVal
                                      ? "Đúng"
                                      : "Sai"}
                                </strong>
                              </span>
                              <span>•</span>
                              <span className="text-cyan-300">
                                Đáp án chuẩn:{" "}
                                <strong>{expectedVal ? "Đúng" : "Sai"}</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 3. Short Answer Review */}
                  {q.type === "short_answer" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-[#0a0e22] border border-white/10">
                        <span className="text-slate-400">
                          Câu trả lời của bạn:{" "}
                        </span>
                        <strong
                          className={
                            isCorrect ? "text-emerald-300" : "text-rose-300"
                          }
                        >
                          <RichLessonContent
                            mode="inline"
                            content={
                              ans?.shortAnswerText?.trim() || "(Bỏ trống)"
                            }
                          />
                        </strong>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30">
                        <span className="text-slate-300">Đáp án chuẩn: </span>
                        <strong className="text-emerald-300">
                          <RichLessonContent
                            mode="inline"
                            content={String(q.shortAnswerKey ?? "—")}
                          />
                        </strong>
                      </div>
                    </div>
                  )}

                  {/* Detailed Solution Block */}
                  {q.explanation && (
                    <div className="p-3.5 rounded-xl bg-[#090d20] border border-cyan-500/20 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-cyan-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Lời giải chi tiết & Giải thích:</span>
                        </div>
                        <button
                          onClick={() => onAskAIQuestion(q)}
                          className="text-indigo-300 hover:text-cyan-300 font-semibold flex items-center gap-1"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span>Hỏi thêm AI</span>
                        </button>
                      </div>
                      <RichLessonContent
                        content={q.explanation}
                        className="text-slate-300 whitespace-pre-line leading-relaxed"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Running Practice Test Session (Giai đoạn 3) */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Main Question Panel (3 Cols) */}
          <div className="lg:col-span-3 space-y-4">
            {/* Progress Bar */}
            <div className="p-4 rounded-2xl cosmic-card border border-white/5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-semibold">
                  Tiến độ hoàn thành:{" "}
                  <strong className="text-cyan-300">
                    {answeredCount} / {sessionQuestions.length}
                  </strong>{" "}
                  câu đã trả lời
                </span>
                <span className="text-slate-400">
                  {sessionQuestions.length > 0
                    ? Math.round(
                        (answeredCount / sessionQuestions.length) * 100,
                      )
                    : 0}
                  %
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-300"
                  style={{
                    width: `${
                      sessionQuestions.length > 0
                        ? Math.round(
                            (answeredCount / sessionQuestions.length) * 100,
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {currentQ && (
              <div className="p-6 rounded-2xl cosmic-card border border-indigo-500/30 space-y-5">
                {/* Header row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold text-xs">
                      Câu {currentIndex + 1} / {sessionQuestions.length}
                    </span>
                    <span className="text-xs text-slate-300 font-semibold">
                      {currentQ.topic}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-400">
                      {currentQ.level === "nhan_biet"
                        ? "Nhận biết"
                        : currentQ.level === "thong_hieu"
                          ? "Thông hiểu"
                          : "Vận dụng"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Ask AI Context button */}
                    <button
                      onClick={() => onAskAIQuestion(currentQ)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1 transition"
                      title="Hỏi Trợ lý AI Cosmos gợi ý phương pháp câu này"
                    >
                      <Bot className="w-3.5 h-3.5 text-cyan-300" />
                      <span className="hidden sm:inline">Hỏi AI câu này</span>
                    </button>

                    {/* Report Error button */}
                    <button
                      onClick={() => setShowFeedbackModal(true)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/5 transition"
                      title="Báo lỗi câu hỏi"
                    >
                      <AlertTriangle className="w-4 h-4" />
                    </button>

                    {/* Flag / Unflag button */}
                    <button
                      onClick={toggleFlagCurrent}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 border transition ${
                        userAnswers[currentQ.id]?.isFlagged
                          ? "text-amber-300 bg-amber-500/15 border-amber-500/40"
                          : "text-slate-400 border-white/10 hover:text-white hover:bg-white/5"
                      }`}
                      title="Đánh dấu hoặc bỏ đánh dấu xem lại"
                    >
                      <Flag className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {userAnswers[currentQ.id]?.isFlagged
                          ? "Đã đánh dấu"
                          : "Đánh dấu xem lại"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Question Body */}
                <RichLessonContent
                  content={currentQ.content}
                  className="text-base text-slate-100 font-medium leading-relaxed whitespace-pre-line"
                />

                {/* Question Type 1: 4 Options Choice */}
                {currentQ.type === "choice" && currentQ.options && (
                  <div className="space-y-2.5">
                    {currentQ.options.map((opt, idx) => {
                      const isSelected =
                        userAnswers[currentQ.id]?.selectedOptionIndex === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => handleSelectChoice(idx)}
                          className={`p-3.5 rounded-xl cursor-pointer border text-sm font-medium transition flex items-center gap-3 box-lift-subtle interactive-bounce ${
                            isSelected
                              ? "bg-indigo-600/30 border-cyan-400 text-white shadow-md shadow-indigo-600/20"
                              : "bg-[#0a0e22] border-white/5 text-slate-300 hover:border-indigo-500/40 hover:text-white"
                          }`}
                        >
                          <div
                            className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                              isSelected
                                ? "border-cyan-400 bg-cyan-400 text-slate-950"
                                : "border-slate-500 text-slate-400"
                            }`}
                          >
                            {["A", "B", "C", "D"][idx]}
                          </div>
                          <RichLessonContent
                            mode="inline"
                            content={opt}
                            className="flex-1"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Question Type 2: True/False with 4 propositions per QĐ 764 */}
                {currentQ.type === "true_false" && currentQ.propositions && (
                  <div className="space-y-3">
                    <p className="text-xs text-cyan-300 font-bold uppercase">
                      Chọn Đúng hoặc Sai cho từng mệnh đề sau:
                    </p>
                    <div className="space-y-2">
                      {currentQ.propositions.map((prop) => {
                        const curPropVal =
                          userAnswers[currentQ.id]?.selectedPropositions?.[
                            prop.id
                          ];
                        return (
                          <div
                            key={prop.id}
                            className="p-3.5 rounded-xl bg-[#0a0e22] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <span className="text-slate-200 font-medium flex-1 min-w-0">
                              <strong className="text-cyan-300 mr-1.5">
                                {prop.id})
                              </strong>
                              <RichLessonContent
                                mode="inline"
                                content={prop.text}
                              />
                            </span>
                            <div className="flex items-center gap-2 self-end sm:self-auto">
                              <button
                                onClick={() =>
                                  handleSelectProposition(prop.id, true)
                                }
                                className={`px-3.5 py-1.5 rounded-lg font-bold border transition flex items-center gap-1 ${
                                  curPropVal === true
                                    ? "bg-emerald-600 text-white border-emerald-400"
                                    : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Đúng</span>
                              </button>
                              <button
                                onClick={() =>
                                  handleSelectProposition(prop.id, false)
                                }
                                className={`px-3.5 py-1.5 rounded-lg font-bold border transition flex items-center gap-1 ${
                                  curPropVal === false
                                    ? "bg-rose-600 text-white border-rose-400"
                                    : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
                                }`}
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Sai</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Question Type 3: Short Answer Input */}
                {currentQ.type === "short_answer" && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-cyan-300 uppercase">
                      Nhập kết quả số (Chấp nhận cả dấu . và , thập phân):
                    </label>
                    <input
                      type="text"
                      value={userAnswers[currentQ.id]?.shortAnswerText || ""}
                      onChange={(e) => handleShortAnswerChange(e.target.value)}
                      placeholder="Ví dụ: 6 hoặc 1,33"
                      className="w-full sm:w-72 p-3 rounded-xl bg-[#0a0e22] border border-indigo-500/30 text-white font-mono text-base focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                )}

                {/* Navigation Buttons */}
                <div className="flex items-center justify-between pt-4 border-t border-white/10">
                  <button
                    disabled={currentIndex === 0}
                    onClick={() => handleNavigateQuestion(currentIndex - 1)}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-xs font-bold text-slate-300 flex items-center gap-1.5 transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Câu Trước</span>
                  </button>

                  {currentIndex < sessionQuestions.length - 1 ? (
                    <button
                      onClick={() => handleNavigateQuestion(currentIndex + 1)}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center gap-1.5 transition"
                    >
                      <span>Câu Tiếp Theo</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={() => setShowSubmitConfirmModal(true)}
                      disabled={isSubmitting}
                      className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-500/25 hover:opacity-90 transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Hoàn Tất & Nộp Bài</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Question Navigation Matrix (1 Col) */}
          <div className="space-y-4">
            <div className="p-5 rounded-2xl cosmic-card border border-white/5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-300">
                  Danh Sách Câu Hỏi
                </h4>
                <span className="text-[11px] text-cyan-300 font-bold">
                  {answeredCount}/{sessionQuestions.length}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {sessionQuestions.map((q, idx) => {
                  const ans = userAnswers[q.id];
                  const hasAnswered = isQuestionAnswered(q, ans);
                  const isCurrent = idx === currentIndex;
                  const isFlagged = Boolean(ans?.isFlagged);

                  return (
                    <button
                      key={q.id}
                      onClick={() => handleNavigateQuestion(idx)}
                      className={`relative w-9 h-9 rounded-xl font-bold text-xs transition flex items-center justify-center border ${
                        isCurrent
                          ? "border-cyan-400 text-cyan-300 bg-cyan-950/60 ring-2 ring-cyan-500/30"
                          : hasAnswered
                            ? "bg-indigo-600/40 text-white border-indigo-500/40"
                            : "bg-[#0a0e22] text-slate-400 border-white/5 hover:border-white/20"
                      }`}
                    >
                      <span>{idx + 1}</span>
                      {isFlagged && (
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 absolute -top-1 -right-1 border border-slate-950" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="pt-3 border-t border-white/10 space-y-1.5 text-[11px] text-slate-400">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded bg-indigo-600/40 border border-indigo-500/40" />
                    <span>Đã trả lời</span>
                  </div>
                  <span className="font-bold text-slate-200">
                    {answeredCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded bg-[#0a0e22] border border-white/10" />
                    <span>Chưa trả lời</span>
                  </div>
                  <span className="font-bold text-slate-200">
                    {unansweredCountInRoom}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span>Đánh dấu xem lại</span>
                  </div>
                  <span className="font-bold text-amber-300">
                    {flaggedCount}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setShowSubmitConfirmModal(true)}
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white font-bold text-xs shadow-md shadow-emerald-500/20 flex items-center justify-center gap-1.5 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Nộp Bài Luyện Tập</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Modal */}
      {showFeedbackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md p-6 rounded-2xl cosmic-card border border-indigo-500/40 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Báo Lỗi Câu Hỏi
              </h3>
              <button
                onClick={() => setShowFeedbackModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Nhập chi tiết về sai sót nội dung, đáp án hoặc hình ảnh để đội ngũ
              QTND kiểm tra:
            </p>
            <textarea
              rows={4}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Ví dụ: Đề bài câu này bị thiếu điều kiện mẫu số x khác 0..."
              className="w-full p-3 rounded-xl bg-[#090d20] border border-white/10 text-white text-xs focus:border-cyan-400 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowFeedbackModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-slate-300 hover:bg-white/5"
              >
                Hủy
              </button>
              <button
                onClick={handleReportFeedback}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
              >
                Gửi Phản Hồi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
