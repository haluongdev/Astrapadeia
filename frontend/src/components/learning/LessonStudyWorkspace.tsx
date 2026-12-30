import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  CheckCircle,
  BookOpen,
  FileText,
  MessageSquare,
  ListTree,
  ClipboardCheck,
  ExternalLink,
  Save,
  Send,
  Trash2,
  Sparkles,
  Check,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  FolderOpen,
  Lock,
  Play,
  AlertTriangle,
} from "lucide-react";
import {
  Chapter,
  Lesson,
  LessonComment,
  LessonKeyPoint,
  Question,
  Subject,
  UserProfile,
} from "../../types";
import {
  LessonVideoFrame,
  lessonEmbedUrl,
  firstCmsLessonVideo,
} from "./LessonVideoFrame";
import { RichLessonContent } from "../common/RichLessonContent";
import { hasActivePermission } from "../../routes/screenRegistry";
import { LessonAssetMedia } from "../common/LessonAssetMedia";
import {
  SafeExternalImage,
  SubjectQuestionIllustration,
} from "../common/SubjectQuestionIllustration";
import { InfoTooltip } from "../common/InfoTooltip";
import { curriculumApi } from "../../services/curriculumApi";
import { resolveQuestionImageUrl } from "../../utils/questionMedia";
import { learningApi, type ApiLesson } from "../../services/learningApi";
import {
  assetUrl,
  formatFileSize,
  type AssetRole,
  type CmsAsset,
} from "../../services/lessonCmsApi";
import { formatApiError, isForbidden } from "../../services/http/apiClient";
import { useApp } from "../../context/AppContext";
import {
  formatVideoTimestamp,
  gradeLessonQuizQuestion,
  hasGradableAnswerKey,
  type LessonQuizAnswerValue,
  type VideoSeekRequest,
} from "../../utils/studentPhase3Helpers";
import { LESSON_KEY_POINTS } from "../../data/curriculum/lessonKeyPoints";
import { applySeoHeadMetadata } from "../../utils/seoHead";

interface LessonStudyWorkspaceProps {
  lesson: Lesson;
  subject?: Subject;
  chapters: Chapter[];
  lessonsInSubject: Lesson[];
  qtndQuestions?: Question[];
  currentUser: UserProfile;
  isCompleted: boolean;
  isFavorite: boolean;
  noteValue: string;
  onBack: () => void;
  onSelectLesson: (lesson: Lesson) => void;
  onToggleCompleted: () => void;
  onToggleFavorite: () => void;
  onSaveNote: (text: string) => void;
  onAskAI?: (lessonTitle: string) => void;
}

const CATEGORY_LABELS: Record<LessonKeyPoint["category"], string> = {
  khai_niem: "Khái niệm",
  cong_thuc: "Công thức",
  phuong_phap: "Phương pháp",
  vi_du: "Ví dụ",
  luu_y: "Lưu ý",
};

const ASSET_ROLE_LABELS: Record<AssetRole, string> = {
  video: "Video bài giảng",
  document: "Tài liệu học tập",
  image: "Hình ảnh minh họa",
  cover: "Ảnh bìa",
  attachment: "Tài liệu đính kèm",
};

/**
 * LessonStudyWorkspace — Màn hình học bài giảng không cuộn mất video:
 * - Cột trái: 1 Video chính gọn gàng + vùng dưới gồm (Bài tập bài học | Bình luận học sinh)
 * - Cột phải: 3 Task làm việc cố định (Kiến thức trọng tâm có ảnh nguồn | Ghi chú | Mục lục)
 */
export const LessonStudyWorkspace: React.FC<LessonStudyWorkspaceProps> = ({
  lesson: sourceLesson,
  subject,
  chapters,
  lessonsInSubject,
  qtndQuestions = [],
  currentUser,
  isCompleted,
  isFavorite,
  noteValue,
  onBack,
  onSelectLesson,
  onToggleCompleted,
  onToggleFavorite,
  onSaveNote,
  onAskAI,
}) => {
  // Tab bên phải (Task cạnh video)
  const [rightTab, setRightTab] = useState<"keypoints" | "notes" | "toc">(
    "keypoints",
  );
  // Tab phía dưới video
  const [bottomTab, setBottomTab] = useState<
    "exercise" | "resources" | "comments"
  >("exercise");
  const { cmsRevision, openFeedbackModal, navigateTo, setAuthRedirectTarget } = useApp();
  const isWorkspaceGuest = currentUser.id === "guest" || currentUser.role === "guest";
  const canAskAi = !isWorkspaceGuest && hasActivePermission(currentUser, "ai.self");
  const canSendFeedback = isWorkspaceGuest || hasActivePermission(currentUser, "feedback.send");
  const [seekRequest, setSeekRequest] = useState<VideoSeekRequest | null>(null);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);

  const handleSeekToTimestamp = (seconds: number) => {
    setSeekRequest({ seconds, nonce: Date.now() });
    if (videoContainerRef.current && typeof window !== "undefined" && window.innerWidth < 1024) {
      videoContainerRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  // Tài nguyên bài giảng lấy thống nhất từ hệ thống CMS Assets (`cms_assets` + `bai_giang_tai_nguyen`)
  const [details, setDetails] = useState<{ owner: string; value: ApiLesson }>();
  const sessionLesson =
    details?.owner === currentUser.id &&
    details.value.ma_bai_giang === sourceLesson.id
      ? details.value
      : undefined;
  const lesson: Lesson = sessionLesson
    ? {
        ...sourceLesson,
        title: sessionLesson.tieu_de,
        content: sessionLesson.noi_dung,
        videoUrl: sessionLesson.video_url ?? undefined,
        videoWatchUrl: sessionLesson.video_watch_url ?? undefined,
        playlistUrl: sessionLesson.playlist_url ?? undefined,
        videoTitle: sessionLesson.video_title ?? undefined,
        videoChannel: sessionLesson.video_channel ?? undefined,
        sourceDocument: sessionLesson.source_document ?? undefined,
        keyFormulas: sessionLesson.key_formulas,
        slug: sessionLesson.slug ?? sourceLesson.slug,
        metaTitle: sessionLesson.meta_title ?? sourceLesson.metaTitle,
        metaDescription: sessionLesson.meta_description ?? sourceLesson.metaDescription,
        ogImage: sessionLesson.og_image ?? sourceLesson.ogImage,
      }
    : sourceLesson;

  useEffect(() => {
    return applySeoHeadMetadata({
      title: lesson.metaTitle || lesson.title,
      description: lesson.metaDescription || lesson.summary,
      ogImage: lesson.ogImage,
    });
  }, [lesson.metaTitle, lesson.title, lesson.metaDescription, lesson.summary, lesson.ogImage]);
  const cmsAssets = sessionLesson?.assets ?? [];
  const [detailRefresh, setDetailRefresh] = useState(0);
  useEffect(() => {
    const refresh = () => setDetailRefresh((v) => v + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const [assetsLoading, setAssetsLoading] = useState<boolean>(false);
  const [assetsError, setAssetsError] = useState<string | null>(null);
  const [assetsVipBlocked, setAssetsVipBlocked] = useState<boolean>(false);

  // Dữ liệu đồng bộ từ Backend QTND
  const [legacyKeyPoints, setKeyPoints] = useState<LessonKeyPoint[]>(() =>
    lesson.keyPoints?.length
      ? lesson.keyPoints
      : LESSON_KEY_POINTS[lesson.id] || [],
  );
  const keyPoints = sessionLesson?.published_key_points ?? legacyKeyPoints;
  const [checkedPointIds, setCheckedPointIds] = useState<string[]>([]);
  const [noteDraft, setNoteDraft] = useState<string>(noteValue);
  const [noteSavedToast, setNoteSavedToast] = useState<boolean>(false);

  // Bài tập luyện tập gắn với bài học (chỉ dùng câu hỏi thật từ PostgreSQL, không sinh mock)
  const [lessonQuestions, setLessonQuestions] = useState<Question[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState<boolean>(false);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, LessonQuizAnswerValue>
  >({});
  const [submittedQuiz, setSubmittedQuiz] = useState<boolean>(false);
  const [quizPage, setQuizPage] = useState<number>(0);

  // Bình luận bài giảng
  const [comments, setComments] = useState<LessonComment[]>([]);
  const [commentInput, setCommentInput] = useState<string>("");
  const [commentBusy, setCommentBusy] = useState<boolean>(false);
  const [commentError, setCommentError] = useState<string>("");

  // Hiệu ứng Ambient Mode (Hào quang tỏa sáng quanh khung xem video như YouTube Ambient Light)
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("astrapeidia_video_ambient_v1");
      if (raw) return JSON.parse(raw).enabled !== false;
    } catch {}
    return true;
  });
  const [ambientBlur, setAmbientBlur] = useState<number>(() => {
    try {
      const raw = localStorage.getItem("astrapeidia_video_ambient_v1");
      if (raw) return Number(JSON.parse(raw).blur ?? 64);
    } catch {}
    return 64;
  });
  const [ambientSpread, setAmbientSpread] = useState<number>(() => {
    try {
      const raw = localStorage.getItem("astrapeidia_video_ambient_v1");
      if (raw) return Number(JSON.parse(raw).spread ?? 124);
    } catch {}
    return 124;
  });
  const [ambientFadeSec, setAmbientFadeSec] = useState<number>(() => {
    try {
      const raw = localStorage.getItem("astrapeidia_video_ambient_v1");
      if (raw) return Number(JSON.parse(raw).fadeSec ?? 1.6);
    } catch {}
    return 1.6;
  });
  const [showAmbientSettings, setShowAmbientSettings] =
    useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        "astrapeidia_video_ambient_v1",
        JSON.stringify({
          enabled: ambientEnabled,
          blur: ambientBlur,
          spread: ambientSpread,
          fadeSec: ambientFadeSec,
        }),
      );
    } catch {}
  }, [ambientEnabled, ambientBlur, ambientSpread, ambientFadeSec]);

  // Đồng bộ khi đổi bài học từ Mục lục
  useEffect(() => {
    setNoteDraft(noteValue);
    setSelectedAnswers({});
    setSubmittedQuiz(false);
    setQuizPage(0);

    const localKps = lesson.keyPoints?.length
      ? lesson.keyPoints
      : LESSON_KEY_POINTS[lesson.id] || [];
    setKeyPoints(localKps);

    setLessonQuestions([]);
    setQuestionsLoading(true);

    let active = true;
    void curriculumApi
      .getLessonKeyPoints(lesson.id, true)
      .then((res) => {
        if (active && res.items && res.items.length > 0)
          setKeyPoints(res.items);
      })
      .catch(() => {});

    void curriculumApi
      .getLessonQuestions(lesson.id)
      .then((res) => {
        if (active) {
          setLessonQuestions(Array.isArray(res.items) ? res.items : []);
        }
      })
      .catch(() => {
        if (active) setLessonQuestions([]);
      })
      .finally(() => {
        if (active) setQuestionsLoading(false);
      });

    void curriculumApi
      .listComments(lesson.id)
      .then((res) => {
        if (active) setComments(res.items || []);
      })
      .catch(() => {
        if (active) setComments([]);
      });

    return () => {
      active = false;
    };
  }, [lesson.id, noteValue]);

  // Tách riêng effect tải tài nguyên CMS theo [lesson.id, currentUser.id, cmsRevision]
  // có AbortController để chống race condition và KHÔNG bao giờ ghi đè ghi chú/bình luận đang gõ dở.
  useEffect(() => {
    setAssetsError(null);
    setAssetsVipBlocked(false);

    let active = true;
    const controller = new AbortController();
    setAssetsLoading(true);

    void learningApi
      .getLessonDetail(lesson.id, {
        signal: controller.signal,
        includeKeyPoints: true,
      })
      .then((res) => {
        if (!active) return;
        if (res.lesson?.ma_bai_giang === lesson.id)
          setDetails({ owner: currentUser.id, value: res.lesson });
      })
      .catch((err) => {
        if (
          !active ||
          (err instanceof DOMException && err.name === "AbortError")
        )
          return;
        if (isForbidden(err)) {
          setDetails(undefined);
          setAssetsVipBlocked(true);
          setAssetsError(
            formatApiError(
              err,
              "Bạn cần gói PRE hoặc quyền phù hợp để xem tài nguyên bài giảng này.",
            ),
          );
        }
        // Khi backend offline hoặc bài demo local chưa có trên DB, giữ nguyên dữ liệu cũ không gây lỗi giao diện
      })
      .finally(() => {
        if (active) setAssetsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [lesson.id, currentUser.id, cmsRevision, detailRefresh]);

  // Chuyển URL YouTube sang dạng youtube-nocookie để giảm tracking & tải nhẹ hơn
  const embedVideoUrl = lessonEmbedUrl(lesson.videoUrl);
  const fallbackCmsVideo = firstCmsLessonVideo(cmsAssets);
  const hasCmsYoutubeWatch = cmsAssets.some(
    (a) => a.nguon_tai_nguyen === "youtube" && Boolean(a.url_nguon),
  );
  const effectiveKeyFormulas =
    lesson.keyFormulas && lesson.keyFormulas.length > 0
      ? lesson.keyFormulas
      : keyPoints.flatMap((kp) => kp.formulas ?? []);
  const supplementaryMetaCount =
    (!hasCmsYoutubeWatch && lesson.videoWatchUrl ? 1 : 0) +
    (lesson.playlistUrl ? 1 : 0) +
    (lesson.sourceDocument ? 1 : 0);
  const totalResourceCount = cmsAssets.length + supplementaryMetaCount;

  const resolveLessonAssetImage = (assetId: string) =>
    cmsAssets.some((a) => a.id === assetId && a.loai_tai_nguyen === "image")
      ? assetUrl(assetId, lesson.id)
      : undefined;

  const handleSaveNoteClick = () => {
    onSaveNote(noteDraft);
    setNoteSavedToast(true);
    window.setTimeout(() => setNoteSavedToast(false), 2000);
  };

  const handlePostComment = async () => {
    const content = commentInput.trim();
    if (!content || commentBusy) return;
    if (currentUser.id === "guest") return;
    setCommentBusy(true);
    setCommentError("");
    try {
      const res = await curriculumApi.addComment(lesson.id, content);
      setComments((prev) => [res.comment, ...prev]);
      setCommentInput("");
    } catch (err) {
      setCommentError(
        formatApiError(err, "Không thể gửi bình luận lên máy chủ. Vui lòng thử lại."),
      );
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setCommentError("");
    try {
      await curriculumApi.deleteComment(lesson.id, commentId);
      setComments((prev) =>
        prev.filter((c) => c.id !== commentId && c.parentId !== commentId),
      );
    } catch (err) {
      setCommentError(
        formatApiError(err, "Không thể xóa bình luận. Vui lòng thử lại."),
      );
    }
  };

  // Phân trang bài tập nhỏ phía dưới video (5 câu / trang để không phải cuộn dài)
  const PAGE_SIZE = 5;
  const visibleQuestions = lessonQuestions.slice(
    quizPage * PAGE_SIZE,
    (quizPage + 1) * PAGE_SIZE,
  );
  const totalPages = Math.max(1, Math.ceil(lessonQuestions.length / PAGE_SIZE));

  const quizGradingSummary = useMemo(() => {
    if (!submittedQuiz) {
      return { exactCorrectCount: 0, totalScoreRatio: 0 };
    }
    let exactCorrectCount = 0;
    let totalScoreRatio = 0;
    for (const q of visibleQuestions) {
      const res = gradeLessonQuizQuestion(q, selectedAnswers[q.id]);
      if (res.isFullyCorrect) exactCorrectCount += 1;
      totalScoreRatio += res.scoreRatio;
    }
    return {
      exactCorrectCount,
      totalScoreRatio: Math.round(totalScoreRatio * 100) / 100,
    };
  }, [submittedQuiz, visibleQuestions, selectedAnswers]);

  const isGuestUser = currentUser.id === "guest" || currentUser.role === "guest";
  const pageHasAnswerKeys = useMemo(
    () => visibleQuestions.some((q) => hasGradableAnswerKey(q)),
    [visibleQuestions],
  );

  const canModerateComments =
    currentUser.role === "qtnd" || currentUser.role === "qtv";

  // Tính bài trước & bài sau theo đúng thứ tự danh sách bài học trong môn
  const { prevLesson, nextLesson } = useMemo(() => {
    const idx = lessonsInSubject.findIndex((l) => l.id === lesson.id);
    return {
      prevLesson: idx > 0 ? lessonsInSubject[idx - 1] : null,
      nextLesson:
        idx >= 0 && idx < lessonsInSubject.length - 1
          ? lessonsInSubject[idx + 1]
          : null,
    };
  }, [lessonsInSubject, lesson.id]);

  // Trích xuất YouTube Video ID để tạo lớp hào quang Ambient đổi màu thật theo chính video đang phát
  const ambientThumbUrl = useMemo(() => {
    if (!embedVideoUrl) return null;
    const match = embedVideoUrl.match(/\/embed\/([a-zA-Z0-9_-]{6,})/);
    return match ? `https://i.ytimg.com/vi/${match[1]}/hqdefault.jpg` : null;
  }, [embedVideoUrl]);

  return (
    <div className="relative flex flex-col gap-3 pb-10">
      {/* Lớp hào quang Ambient Light chỉ chạy trên Desktop (lg+) để tối ưu GPU & pin cho Mobile */}
      {ambientEnabled && (
        <div
          aria-hidden="true"
          className="hidden lg:block astr-ambient-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden"
          style={{
            transition: `opacity ${ambientFadeSec}s ease, filter ${ambientFadeSec}s ease, transform ${ambientFadeSec}s ease`,
          }}
        >
          {ambientThumbUrl ? (
            <img
              src={ambientThumbUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="astr-ambient-image w-full h-full object-cover"
              style={{
                filter: `blur(${ambientBlur}px) saturate(145%)`,
                transform: `scale(${(ambientSpread / 100).toFixed(2)})`,
                transition: `filter ${ambientFadeSec}s ease, transform ${ambientFadeSec}s ease, opacity ${ambientFadeSec}s ease`,
              }}
            />
          ) : (
            <div
              className="astr-ambient-image w-full h-full"
              style={{
                background:
                  "radial-gradient(circle at 28% 28%, rgba(56, 189, 248, 0.55), transparent 55%), radial-gradient(circle at 72% 35%, rgba(99, 102, 241, 0.5), transparent 55%)",
                filter: `blur(${ambientBlur}px)`,
                transform: `scale(${(ambientSpread / 100).toFixed(2)})`,
              }}
            />
          )}
          {/* Lớp phủ cân bằng tương phản giữ chữ viết luôn cực rõ ở cả 2 chế độ Ngày & Đêm */}
          <div className="astr-ambient-scrim absolute inset-0" />
        </div>
      )}

      {/* Thanh điều hướng bài giảng trên cùng */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl cosmic-card border border-indigo-500/25 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Danh sách</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-cyan-400 font-semibold">
              <span>{subject?.name || "THPT"}</span>
              <span>•</span>
              <span className="truncate text-white font-bold">
                {lesson.title}
              </span>
              <InfoTooltip
                position="bottom"
                text="Video chính luôn cố định bên trái. Bên phải gồm 3 thẻ Kiến thức trọng tâm (kèm ảnh minh họa có nguồn), Ghi chú cá nhân và Mục lục chuyển bài nhanh. Phía dưới video là Bài tập bài học và Bình luận."
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            disabled={!prevLesson}
            onClick={() => prevLesson && onSelectLesson(prevLesson)}
            title={
              prevLesson
                ? `Bài trước: ${prevLesson.title}`
                : "Đây là bài đầu tiên"
            }
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Bài trước</span>
          </button>
          <button
            type="button"
            disabled={!nextLesson}
            onClick={() => nextLesson && onSelectLesson(nextLesson)}
            title={
              nextLesson
                ? `Bài sau: ${nextLesson.title}`
                : "Đây là bài cuối cùng"
            }
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/25 hover:bg-indigo-600/40 text-cyan-200 border border-indigo-400/35 transition flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <span className="hidden md:inline">Bài sau</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {onAskAI && canAskAi && (
            <button
              type="button"
              onClick={() => onAskAI(lesson.title)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600/25 text-cyan-300 border border-cyan-500/35 hover:bg-cyan-600/40 transition flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Hỏi AI</span>
            </button>
          )}
          {canSendFeedback && (
            <button
              type="button"
              onClick={() =>
                openFeedbackModal({
                  type: "lesson_error",
                  lessonId: lesson.id,
                  label: lesson.title,
                })
              }
              className="p-1.5 rounded-lg border border-white/10 bg-white/5 text-slate-400 hover:text-rose-300 hover:border-rose-400/40 transition"
              title="Báo lỗi nội dung bài giảng"
            >
              <AlertTriangle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`p-1.5 rounded-lg border transition ${
              isFavorite
                ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                : "bg-white/5 text-slate-400 hover:text-white border-white/10"
            }`}
            title="Lưu bài giảng yêu thích"
          >
            <Bookmark className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleCompleted}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition flex items-center gap-1 ${
              isCompleted
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-white/5 text-slate-300 hover:text-white border-white/10"
            }`}
          >
            <CheckCircle className="w-3.5 h-3.5" />
            <span>{isCompleted ? "Đã học xong" : "Hoàn thành"}</span>
          </button>
        </div>
      </div>

      {/* HÀNG TRÊN (chiếm trọn chiều dọc màn hình trừ Header): Trái 60% Video lớn | Phải 40% Khung cuộn gọn (Trọng tâm / Ghi chú / Mục lục) */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-3.5 items-stretch lg:h-[calc(100dvh-7.75rem)] lg:min-h-[540px]">
        {/* CỘT TRÁI (60% chiều ngang trên Desktop; sticky 16:9 gọn dưới Navbar h-16 trên Mobile): Video bài giảng */}
        <div className="sticky top-16 z-20 lg:static lg:z-auto relative rounded-2xl cosmic-card border border-white/15 shadow-2xl flex flex-col lg:h-full lg:min-h-[340px]">
          {ambientEnabled && (
            <div
              aria-hidden="true"
              className="hidden lg:block astr-video-halo pointer-events-none absolute -inset-3 -z-10 rounded-2xl"
              style={{
                backgroundImage: ambientThumbUrl
                  ? `url(${ambientThumbUrl})`
                  : undefined,
                backgroundSize: "cover",
                backgroundPosition: "center",
                filter: `blur(${Math.max(20, Math.round(ambientBlur * 0.65))}px) saturate(155%)`,
                transition: `opacity ${ambientFadeSec}s ease, filter ${ambientFadeSec}s ease`,
              }}
            />
          )}
          <div ref={videoContainerRef} className="aspect-video lg:aspect-auto lg:flex-1 lg:min-h-0 rounded-t-2xl overflow-hidden bg-black">
            <LessonVideoFrame
              embedVideoUrl={embedVideoUrl}
              fallbackCmsVideo={fallbackCmsVideo}
              lessonId={lesson.id}
              title={lesson.videoTitle || lesson.title}
              seekRequest={seekRequest}
            />
          </div>
          <div className="relative px-3.5 py-2 flex items-center justify-between gap-2 text-xs bg-[#090d20] border-t border-white/10 rounded-b-2xl shrink-0">
            <span className="text-slate-300 truncate">
              Nguồn bài giảng:{" "}
              <strong className="text-white">
                {lesson.videoChannel || "Kho bài giảng THPT"}
              </strong>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!prevLesson}
                onClick={() => prevLesson && onSelectLesson(prevLesson)}
                title={
                  prevLesson
                    ? `Bài trước: ${prevLesson.title}`
                    : "Đây là bài đầu tiên"
                }
                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition flex items-center gap-0.5 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Trước</span>
              </button>
              <button
                type="button"
                disabled={!nextLesson}
                onClick={() => nextLesson && onSelectLesson(nextLesson)}
                title={
                  nextLesson
                    ? `Bài sau: ${nextLesson.title}`
                    : "Đây là bài cuối cùng"
                }
                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/35 text-cyan-200 transition flex items-center gap-0.5 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <span>Sau</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAmbientEnabled((v) => !v)}
                className={`hidden lg:flex px-2 py-1 rounded-lg text-[11px] font-semibold border transition items-center gap-1 ${
                  ambientEnabled
                    ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-300"
                    : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                }`}
                title="Bật/tắt hiệu ứng ánh sáng Ambient quanh video"
              >
                <Sparkles className="w-3 h-3" />
                <span>Ambient</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAmbientSettings((v) => !v)}
                className={`hidden lg:inline-flex p-1.5 rounded-lg border transition ${
                  showAmbientSettings
                    ? "bg-indigo-600 border-cyan-400 text-white"
                    : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
                }`}
                title="Tùy chỉnh độ mờ (Blur), độ lan tỏa (Spread) & tốc độ chuyển (Fade)"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Popover tùy chỉnh hiệu ứng Ambient Mode (Blur / Spread / Fade) */}
            {showAmbientSettings && (
              <div className="absolute right-3 bottom-11 z-30 w-64 p-3.5 rounded-xl cosmic-card border border-indigo-400/40 shadow-2xl space-y-3 text-xs">
                <div className="flex items-center justify-between font-bold text-white border-b border-white/10 pb-2">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    Ánh sáng Ambient Video
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAmbientSettings(false)}
                    className="text-slate-400 hover:text-white text-xs"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300">Độ mờ (Blur)</span>
                    <span className="font-mono text-cyan-300">
                      {ambientBlur}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={110}
                    step={2}
                    value={ambientBlur}
                    onChange={(e) => setAmbientBlur(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300">Độ lan tỏa (Spread)</span>
                    <span className="font-mono text-cyan-300">
                      {ambientSpread}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={105}
                    max={160}
                    step={2}
                    value={ambientSpread}
                    onChange={(e) => setAmbientSpread(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300">Chuyển mượt (Fade)</span>
                    <span className="font-mono text-cyan-300">
                      {ambientFadeSec.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={3.0}
                    step={0.1}
                    value={ambientFadeSec}
                    onChange={(e) => setAmbientFadeSec(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CỘT PHẢI (40% chiều ngang, 1 ô cuộn gọn bằng đúng chiều cao video): Kiến thức trọng tâm | Ghi chú | Mục lục */}
        <aside className="rounded-2xl cosmic-card border border-white/10 flex flex-col h-[520px] lg:h-full min-h-0 overflow-hidden">
          <div className="grid grid-cols-3 border-b border-white/10 bg-[#090d20] shrink-0">
            <button
              type="button"
              onClick={() => setRightTab("keypoints")}
              className={`py-2.5 px-2 text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5 ${
                rightTab === "keypoints"
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Trọng tâm</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab("notes")}
              className={`py-2.5 px-2 text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5 ${
                rightTab === "notes"
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Ghi chú</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab("toc")}
              className={`py-2.5 px-2 text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5 ${
                rightTab === "toc"
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <ListTree className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Mục lục</span>
            </button>
          </div>

          {/* TASK 1: Kiến thức trọng tâm — gói gọn trong 1 ô cuộn bên trong, không tràn xuống dưới */}
          {rightTab === "keypoints" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
              {keyPoints.map((kp) => {
                const isChecked = checkedPointIds.includes(kp.id);
                return (
                  <div
                    key={kp.id}
                    className={`p-3.5 rounded-xl border transition space-y-2.5 ${
                      isChecked
                        ? "bg-emerald-950/20 border-emerald-500/35"
                        : "bg-[#0a0f25] border-white/10"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-[11px] font-semibold">
                            Mục {kp.order} •{" "}
                            {CATEGORY_LABELS[kp.category] || "Trọng tâm"}
                          </span>
                          {typeof kp.videoTimestampSec === "number" &&
                            Number.isFinite(kp.videoTimestampSec) &&
                            kp.videoTimestampSec >= 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSeekToTimestamp(kp.videoTimestampSec as number)
                                }
                                title={`Tua video tới mốc ${formatVideoTimestamp(kp.videoTimestampSec)}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-cyan-200 text-[11px] font-mono font-bold transition cursor-pointer"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>{formatVideoTimestamp(kp.videoTimestampSec)}</span>
                              </button>
                            )}
                        </div>
                        <h4 className="text-sm font-bold text-white">
                          {kp.title}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCheckedPointIds((prev) =>
                            prev.includes(kp.id)
                              ? prev.filter((x) => x !== kp.id)
                              : [...prev, kp.id],
                          )
                        }
                        className={`p-1.5 rounded-md border shrink-0 transition ${
                          isChecked
                            ? "bg-emerald-500/25 border-emerald-400 text-emerald-300"
                            : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                        }`}
                        title={
                          isChecked
                            ? "Đã nắm vững mục này"
                            : "Đánh dấu đã hiểu mục này"
                        }
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      <RichLessonContent
                        content={kp.content}
                        resolveAssetImage={resolveLessonAssetImage}
                      />
                    </div>

                    {kp.formulas && kp.formulas.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {kp.formulas.map((f, idx) => (
                          <li
                            key={idx}
                            className="px-2.5 py-1.5 rounded-md bg-indigo-950/50 border border-indigo-500/25 text-xs text-cyan-200"
                          >
                            <RichLessonContent content={f} />
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Hình ảnh minh họa từ Kho Media CMS hoặc nguồn ngoài + fallback SVG an toàn */}
                    {kp.image && kp.image.url && (
                      <SafeExternalImage
                        src={resolveQuestionImageUrl(kp.image.url) || kp.image.url}
                        alt={kp.image.caption}
                        source={kp.image.sourceName}
                        subjectId={lesson.subjectId}
                      />
                    )}
                  </div>
                );
              })}

              {lesson.content && lesson.content.trim().length > 0 && (
                <div className="p-3.5 rounded-xl border border-white/10 bg-[#0a0f25] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[11px] font-semibold">
                      Nội dung bài giảng
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    <RichLessonContent
                      content={lesson.content}
                      resolveAssetImage={resolveLessonAssetImage}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TASK 2: Ghi chú cá nhân của học sinh */}
          {rightTab === "notes" && (
            <div className="flex-1 min-h-0 flex flex-col p-3.5 gap-2.5 overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">
                  Sổ ghi chú riêng cho bài học
                </span>
                <button
                  type="button"
                  onClick={handleSaveNoteClick}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{noteSavedToast ? "Đã lưu!" : "Lưu ghi chú"}</span>
                </button>
              </div>
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Ghi lại công thức quan trọng, ví dụ hay hoặc đoạn video cần xem lại..."
                className="flex-1 w-full resize-none p-3 rounded-lg bg-[#0a0f25] border border-white/15 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 leading-relaxed"
              />
            </div>
          )}

          {/* TASK 3: Mục lục các bài giảng để chọn bài dễ dàng cạnh video */}
          {rightTab === "toc" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              {chapters.map((ch) => {
                const chLessons = lessonsInSubject.filter(
                  (l) => l.chapterId === ch.id,
                );
                if (chLessons.length === 0) return null;
                return (
                  <div key={ch.id} className="space-y-1">
                    <div className="text-xs font-bold text-cyan-300 px-2 py-1 bg-white/5 rounded-md">
                      {ch.title}
                    </div>
                    <div className="space-y-1 pl-1">
                      {chLessons.map((item) => {
                        const active = item.id === lesson.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectLesson(item)}
                            className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                              active
                                ? "bg-indigo-600/30 border border-indigo-400/50 text-white font-bold"
                                : "text-slate-300 hover:bg-white/5 hover:text-white"
                            }`}
                          >
                            <span className="truncate">{item.title}</span>
                            <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      {/* HÀNG DƯỚI (toàn chiều ngang dưới Video & Trọng tâm): Bài tập luyện tập cho bài học & Bình luận học sinh */}
      <div className="relative z-10 rounded-2xl cosmic-card border border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-3 border-b border-white/10 bg-[#090d20] shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBottomTab("exercise")}
              className={`px-3 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                bottomTab === "exercise"
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Bài tập bài học ({lessonQuestions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("resources")}
              className={`px-3 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                bottomTab === "resources"
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Tài nguyên ({totalResourceCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("comments")}
              className={`px-3 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                bottomTab === "comments"
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Bình luận ({comments.length})</span>
            </button>
          </div>

          {bottomTab === "exercise" && totalPages > 1 && (
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <button
                type="button"
                disabled={quizPage === 0}
                onClick={() => {
                  setQuizPage((p) => p - 1);
                  setSubmittedQuiz(false);
                }}
                className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 disabled:opacity-40"
              >
                Trước
              </button>
              <span>
                {quizPage + 1}/{totalPages}
              </span>
              <button
                type="button"
                disabled={quizPage >= totalPages - 1}
                onClick={() => {
                  setQuizPage((p) => p + 1);
                  setSubmittedQuiz(false);
                }}
                className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          )}
        </div>

        {/* Nội dung Bài tập cho bài học — hiển thị thoáng đầy đủ không ô cuộn cắt chữ */}
        {bottomTab === "exercise" && (
          <div className="p-3.5 space-y-3.5">
            {questionsLoading ? (
              <p className="text-xs text-slate-400">
                Đang tải câu hỏi bài tập từ ngân hàng học liệu…
              </p>
            ) : visibleQuestions.length === 0 ? (
              <p className="text-xs text-slate-400">
                Chưa có câu hỏi bài tập đã xuất bản cho bài giảng này. QTND có
                thể thêm câu hỏi bài giảng hoặc duyệt câu hỏi cùng chủ đề trong
                Ngân hàng câu hỏi.
              </p>
            ) : (
              <>
                {visibleQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-lg bg-[#0a0f25] border border-white/10 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-white leading-relaxed min-w-0 flex-1">
                        <span className="text-cyan-300 mr-1.5">
                          Câu {quizPage * PAGE_SIZE + idx + 1}:
                        </span>
                        <RichLessonContent content={q.content} />
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-white/5 text-[11px] text-slate-300 shrink-0">
                        {q.level === "nhan_biet"
                          ? "Nhận biết"
                          : q.level === "thong_hieu"
                            ? "Thông hiểu"
                            : "Vận dụng"}
                      </span>
                    </div>

                    <SubjectQuestionIllustration
                      subjectId={q.subjectId || lesson.subjectId}
                      content={q.content}
                      topic={q.topic}
                      imageUrl={q.imageUrl}
                    />

                    {q.type === "choice" && q.options && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {q.options.map((opt, optIdx) => {
                          const picked = selectedAnswers[q.id] === optIdx;
                          const isRight =
                            submittedQuiz && optIdx === q.correctOptionIndex;
                          const isWrong =
                            submittedQuiz &&
                            picked &&
                            optIdx !== q.correctOptionIndex;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                !submittedQuiz &&
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-left transition ${
                                isRight
                                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                                  : isWrong
                                    ? "bg-rose-500/20 border-rose-400 text-rose-200"
                                    : picked
                                      ? "bg-indigo-600/30 border-indigo-400 text-white"
                                      : "bg-white/5 border-white/10 text-slate-200 hover:bg-white/10"
                              }`}
                            >
                              <RichLessonContent content={opt} mode="inline" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === "true_false" && q.propositions && q.propositions.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-slate-400 italic">
                          Chọn Đúng hoặc Sai cho từng mệnh đề (chấm lũy tiến chuẩn QĐ 764):
                        </div>
                        {q.propositions.map((prop) => {
                          const currentMap =
                            selectedAnswers[q.id] &&
                            typeof selectedAnswers[q.id] === "object" &&
                            !Array.isArray(selectedAnswers[q.id])
                              ? (selectedAnswers[q.id] as Record<string, boolean>)
                              : {};
                          const pickedVal = currentMap[prop.id];
                          const hasKey = typeof prop.isCorrect === "boolean";
                          const isPropRight = submittedQuiz && hasKey && pickedVal === prop.isCorrect;
                          const isPropWrong =
                            submittedQuiz && hasKey && pickedVal !== undefined && pickedVal !== prop.isCorrect;

                          return (
                            <div
                              key={prop.id}
                              className={`px-2.5 py-2 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                isPropRight
                                  ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-100"
                                  : isPropWrong
                                    ? "bg-rose-500/15 border-rose-400/50 text-rose-100"
                                    : "bg-white/5 border-white/10 text-slate-200"
                              }`}
                            >
                              <span className="flex items-baseline gap-1.5 min-w-0 flex-1">
                                <strong className="text-cyan-300 uppercase shrink-0">{prop.id})</strong>
                                <RichLessonContent content={prop.text} mode="inline" className="min-w-0" />
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {submittedQuiz && hasKey && (
                                  <span className="text-[10px] font-bold text-emerald-300 mr-1">
                                    Đáp án: {prop.isCorrect ? "Đúng" : "Sai"}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={submittedQuiz}
                                  onClick={() =>
                                    !submittedQuiz &&
                                    setSelectedAnswers((prev) => {
                                      const existing =
                                        prev[q.id] && typeof prev[q.id] === "object"
                                          ? (prev[q.id] as Record<string, boolean>)
                                          : {};
                                      return {
                                        ...prev,
                                        [q.id]: { ...existing, [prop.id]: true },
                                      };
                                    })
                                  }
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-bold transition ${
                                    pickedVal === true
                                      ? "bg-emerald-600 text-white border-emerald-400"
                                      : "bg-white/5 text-slate-300 border-white/10 hover:text-white"
                                  }`}
                                >
                                  Đúng
                                </button>
                                <button
                                  type="button"
                                  disabled={submittedQuiz}
                                  onClick={() =>
                                    !submittedQuiz &&
                                    setSelectedAnswers((prev) => {
                                      const existing =
                                        prev[q.id] && typeof prev[q.id] === "object"
                                          ? (prev[q.id] as Record<string, boolean>)
                                          : {};
                                      return {
                                        ...prev,
                                        [q.id]: { ...existing, [prop.id]: false },
                                      };
                                    })
                                  }
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-bold transition ${
                                    pickedVal === false
                                      ? "bg-rose-600 text-white border-rose-400"
                                      : "bg-white/5 text-slate-300 border-white/10 hover:text-white"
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

                    {q.type === "short_answer" && (
                      <div className="space-y-1">
                        <input
                          type="text"
                          disabled={submittedQuiz}
                          value={typeof selectedAnswers[q.id] === "string" ? String(selectedAnswers[q.id]) : ""}
                          onChange={(e) =>
                            setSelectedAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Nhập đáp án số..."
                          className="w-full sm:w-56 px-2.5 py-1.5 rounded-lg bg-[#0d142c] border border-white/15 text-xs text-white"
                        />
                        {submittedQuiz && q.shortAnswerKey && (
                          <div className="text-[11px] text-emerald-300 font-semibold">
                            Đáp án chuẩn: {q.shortAnswerKey}
                          </div>
                        )}
                      </div>
                    )}

                    {submittedQuiz && q.explanation && (
                      <div className="p-2 rounded-lg bg-emerald-950/35 border border-emerald-500/25 text-slate-200">
                        <strong className="text-emerald-300">Lời giải: </strong>
                        <RichLessonContent content={q.explanation} />
                      </div>
                    )}
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {isGuestUser && !pageHasAnswerKeys ? (
                    <>
                      <span className="text-xs text-amber-200 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Đăng nhập tài khoản Học sinh miễn phí để chấm điểm tự động và xem lời giải chi tiết.</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthRedirectTarget({
                            screenId: "lesson-detail",
                            params: { lessonId: lesson.id },
                          });
                          navigateTo("auth-login");
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition cursor-pointer"
                      >
                        Đăng nhập để chấm bài
                      </button>
                    </>
                  ) : (
                    <>
                      {submittedQuiz ? (
                        <div className="text-xs font-bold text-emerald-300">
                          Kết quả trang này: {quizGradingSummary.exactCorrectCount} /{" "}
                          {visibleQuestions.length} câu đúng trọn vẹn
                          {quizGradingSummary.totalScoreRatio !== quizGradingSummary.exactCorrectCount && (
                            <span className="text-cyan-300 font-normal ml-1.5">
                              (Điểm lũy tiến: {quizGradingSummary.totalScoreRatio.toFixed(2)} / {visibleQuestions.length})
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Chọn đáp án rồi bấm Chấm bài ngay bên phải.
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setSubmittedQuiz((s) => !s)}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
                      >
                        {submittedQuiz ? "Làm lại trang này" : "Chấm bài tập"}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Nội dung Tài nguyên bài học: quản lý tập trung qua hệ thống CMS Assets */}
        {bottomTab === "resources" && (
          <div className="p-4 space-y-4">
            {assetsLoading && (
              <p className="text-xs text-slate-400">
                Đang tải danh sách tài nguyên bài giảng…
              </p>
            )}

            {assetsError && (
              <div
                role="alert"
                className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                  assetsVipBlocked
                    ? "bg-amber-500/10 border-amber-400/35 text-amber-200"
                    : "bg-rose-500/10 border-rose-400/35 text-rose-200"
                }`}
              >
                {assetsVipBlocked && <Lock className="w-4 h-4 shrink-0" />}
                <span>{assetsError}</span>
              </div>
            )}

            {cmsAssets.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Học liệu &amp; Tài nguyên bài giảng ({cmsAssets.length})
                </h4>
                <div className="space-y-3">
                  {cmsAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="p-3.5 rounded-xl bg-[#0a0f25] border border-white/10 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-sm text-white">
                              {asset.ten_tai_nguyen}
                            </strong>
                            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-[10px] font-semibold text-cyan-200">
                              {ASSET_ROLE_LABELS[
                                (asset.vai_tro ??
                                  asset.loai_tai_nguyen) as AssetRole
                              ] || asset.loai_tai_nguyen}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {asset.dinh_dang.toUpperCase()}
                            {asset.dung_luong
                              ? ` · ${formatFileSize(asset.dung_luong)}`
                              : ""}
                            {asset.ghi_chu ? ` · ${asset.ghi_chu}` : ""}
                          </p>
                        </div>
                      </div>
                      {asset.mo_ta && (
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {asset.mo_ta}
                        </p>
                      )}
                      <LessonAssetMedia asset={asset} lessonId={lesson.id} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(supplementaryMetaCount > 0 || effectiveKeyFormulas.length > 0) && (
              <div className="space-y-2.5 pt-1">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  Thông tin tham khảo &amp; Công thức trọng tâm
                </h4>
                <div className="p-3.5 rounded-xl bg-[#0a0f25] border border-white/10 space-y-2.5 text-xs">
                  <div className="flex flex-wrap gap-2">
                    {!hasCmsYoutubeWatch && lesson.videoWatchUrl && (
                      <a
                        href={lesson.videoWatchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-300 font-semibold transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Xem video trên YouTube</span>
                      </a>
                    )}
                    {lesson.playlistUrl && (
                      <a
                        href={lesson.playlistUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-400/30 text-indigo-200 font-semibold transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Danh sách phát cả chương</span>
                      </a>
                    )}
                  </div>

                  {lesson.sourceDocument && (
                    <p className="text-slate-300">
                      <span className="text-slate-400">Nguồn tài liệu: </span>
                      <strong>{lesson.sourceDocument}</strong>
                    </p>
                  )}

                  {effectiveKeyFormulas.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[11px] font-semibold text-cyan-300">
                        Công thức trọng tâm bài giảng:
                      </div>
                      <ul className="space-y-1.5">
                        {effectiveKeyFormulas.map((formula, idx) => (
                          <li
                            key={idx}
                            className="px-2.5 py-1.5 rounded-md bg-indigo-950/50 border border-indigo-500/25 text-xs text-cyan-100"
                          >
                            <RichLessonContent content={formula} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!assetsLoading &&
              !assetsError &&
              cmsAssets.length === 0 &&
              supplementaryMetaCount === 0 &&
              effectiveKeyFormulas.length === 0 && (
                <p className="text-xs text-slate-400">
                  {currentUser.id === "guest"
                    ? "Vui lòng đăng nhập để xem đầy đủ tài nguyên đính kèm của bài giảng."
                    : "Bài giảng này chưa có tài nguyên đính kèm bổ sung."}
                </p>
              )}
          </div>
        )}

        {/* Nội dung Bình luận bài giảng */}
        {bottomTab === "comments" && (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Chưa có bình luận nào. Hãy đặt câu hỏi hoặc chia sẻ cách hiểu
                  của bạn về bài giảng này!
                </p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-lg bg-[#0a0f25] border border-white/10 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <strong className="text-white">{c.userName}</strong>
                        <span className="text-[11px] text-slate-400">
                          {c.createdAt}
                        </span>
                      </div>
                      {canModerateComments && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(c.id)}
                          className="text-slate-400 hover:text-rose-400"
                          title="Xóa bình luận"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-slate-200 whitespace-pre-line">
                      {c.content}
                    </p>
                  </div>
                ))
              )}
            </div>

            {commentError && (
              <div
                role="alert"
                className="mx-3.5 mb-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200"
              >
                {commentError}
              </div>
            )}

            <div className="p-2.5 border-t border-white/10 bg-[#090d20] flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handlePostComment();
                }}
                disabled={currentUser.id === "guest"}
                placeholder={
                  currentUser.id === "guest"
                    ? "Đăng nhập để bình luận bài giảng..."
                    : "Viết bình luận hoặc thắc mắc về bài giảng..."
                }
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#0d142c] border border-white/15 text-xs text-white"
              />
              <button
                type="button"
                disabled={
                  currentUser.id === "guest" ||
                  !commentInput.trim() ||
                  commentBusy
                }
                onClick={() => void handlePostComment()}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Gửi</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
