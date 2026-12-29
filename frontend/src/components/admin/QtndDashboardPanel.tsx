import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  PenTool,
  Database,
  MessageSquareWarning,
  Sparkles,
  FolderOpen,
  ClipboardCheck,
  ArrowRight,
  Plus,
  RefreshCw,
  CheckCircle2,
  Clock,
  FileText,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hasAnyPermission, hasPermission } from '../../routes/screenRegistry';
import { lessonCms, type CmsCatalog, type CmsLessonRow } from '../../services/lessonCmsApi';
import { qtndApi, type GradingQueueItem } from '../../services/qtndApi';
import { aiApi, type AIDraftQuestion, type ServerRagDocument } from '../../services/aiApi';
import { feedbackApi, type FeedbackRow } from '../../services/adminApi';

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  published: {
    label: 'Đã xuất bản',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  draft: {
    label: 'Bản nháp',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  archived: {
    label: 'Lưu trữ',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  },
};

export const QtndDashboardPanel: React.FC = () => {
  const { currentUser, navigateTo } = useApp();

  const permissionsHydrated = Array.isArray(currentUser.permissions);
  const permissionsKey = permissionsHydrated ? currentUser.permissions!.join(',') : '__pending__';

  const canLessons = permissionsHydrated && hasPermission(currentUser, 'cms.lessons');
  const canQuestions = permissionsHydrated && hasPermission(currentUser, 'cms.questions');
  const canMatrix = permissionsHydrated && hasAnyPermission(currentUser, ['cms.questions', 'cms.rules']);
  const canGrading = permissionsHydrated && hasPermission(currentUser, 'cms.grading');
  const canRag = permissionsHydrated && hasPermission(currentUser, 'cms.rag');
  const canFeedback = permissionsHydrated && hasPermission(currentUser, 'feedback.manage');
  const canFeedbackScreen =
    permissionsHydrated && hasAnyPermission(currentUser, ['feedback.manage', 'cms.rag', 'cms.reports']);

  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [catalog, setCatalog] = useState<CmsCatalog | null>(null);
  const [recentLessons, setRecentLessons] = useState<CmsLessonRow[]>([]);
  const [bankCount, setBankCount] = useState<number>(0);
  const [questionCount, setQuestionCount] = useState<number>(0);
  const [questionHasMore, setQuestionHasMore] = useState(false);
  const [draftQuestions, setDraftQuestions] = useState<AIDraftQuestion[]>([]);
  const [serverRag, setServerRag] = useState<ServerRagDocument[]>([]);
  const [gradingQueue, setGradingQueue] = useState<GradingQueueItem[]>([]);
  const [serverFeedbacks, setServerFeedbacks] = useState<FeedbackRow[]>([]);

  useEffect(() => {
    if (!permissionsHydrated) {
      setLoading(true);
      return;
    }

    let active = true;
    const ctl = new AbortController();
    setLoading(true);

    // Clear stale slices whenever a permission is revoked dynamically
    if (!canLessons) {
      setCatalog(null);
      setRecentLessons([]);
    }
    if (!canQuestions) {
      setBankCount(0);
      setQuestionCount(0);
      setQuestionHasMore(false);
      setDraftQuestions([]);
    }
    if (!canRag) setServerRag([]);
    if (!canGrading) setGradingQueue([]);
    if (!canFeedback) setServerFeedbacks([]);

    Promise.allSettled([
      canLessons ? lessonCms.catalog() : Promise.resolve(null),
      canLessons
        ? lessonCms.lessons({ page: 1, search: '', subjectId: '', topicId: '', status: '' }, { signal: ctl.signal })
        : Promise.resolve(null),
      canQuestions ? qtndApi.listBanks(ctl.signal) : Promise.resolve(null),
      canQuestions ? qtndApi.listQuestions({ page: 1 }, ctl.signal) : Promise.resolve(null),
      canQuestions ? aiApi.listDraftQuestions() : Promise.resolve(null),
      canRag ? aiApi.listRagDocuments() : Promise.resolve(null),
      canGrading ? qtndApi.listGradingQueue() : Promise.resolve(null),
      canFeedback ? feedbackApi.list() : Promise.resolve(null),
    ])
      .then(([catRes, lesRes, bankRes, qRes, draftRes, ragRes, gradRes, fbRes]) => {
        if (!active) return;
        if (catRes.status === 'fulfilled' && catRes.value) setCatalog(catRes.value);
        if (lesRes.status === 'fulfilled' && lesRes.value) setRecentLessons(lesRes.value.items);
        if (bankRes.status === 'fulfilled' && bankRes.value) setBankCount(bankRes.value.items.length);
        if (qRes.status === 'fulfilled' && qRes.value) {
          setQuestionCount(qRes.value.total ?? qRes.value.items.length);
          setQuestionHasMore(qRes.value.total === undefined && Boolean(qRes.value.hasMore));
        }
        if (draftRes.status === 'fulfilled' && draftRes.value && Array.isArray(draftRes.value.items)) {
          setDraftQuestions(draftRes.value.items);
        }
        if (ragRes.status === 'fulfilled' && ragRes.value && Array.isArray(ragRes.value.items)) {
          setServerRag(ragRes.value.items);
        }
        if (gradRes.status === 'fulfilled' && gradRes.value && Array.isArray(gradRes.value.items)) {
          setGradingQueue(gradRes.value.items);
        }
        if (fbRes.status === 'fulfilled' && fbRes.value && Array.isArray(fbRes.value.items)) {
          setServerFeedbacks(fbRes.value.items);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      ctl.abort();
    };
  }, [reloadTick, permissionsHydrated, permissionsKey, canLessons, canQuestions, canRag, canGrading, canFeedback]);

  const subjectMap = new Map(
    (catalog?.subjects ?? []).map((s) => [s.ma_mon.toLowerCase(), s.ten_mon]),
  );
  const topicMap = new Map(
    (catalog?.topics ?? []).map((t) => [t.ma_chu_de, t.ten_chu_de]),
  );

  // Strictly server-backed metrics only — never fallback to local mock arrays (INITIAL_*)
  const totalLessonsDisplay = catalog?.lessons?.length ?? recentLessons.length;
  const totalTopicsDisplay = catalog?.topics?.length ?? 0;
  const totalSubjectsDisplay = catalog?.subjects?.length ?? 0;

  const effectiveRagCount = serverRag.length;
  const approvedRagCount = serverRag.filter((d) => d.trang_thai === 'approved').length;

  const activeFeedbackList = serverFeedbacks.filter(
    (f) => f.status !== 'resolved' && f.status !== 'rejected',
  );

  const pendingGradingList = gradingQueue.filter((g) => g.trang_thai === 'cho_cham');

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      {/* Page Title & Primary Quick Actions */}
      <div className="qtnd-card px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 space-y-0.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <span>Không gian làm việc Ban biên tập</span>
            <span>•</span>
            <span>Xin chào, {currentUser.name}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
            Bảng Điều Khiển Quản Trị Nội Dung (QTND)
          </h1>
          <p className="text-xs text-slate-400 lg:truncate">
            Quản lý tập trung bài giảng THPT, kho học liệu đa phương tiện, ngân hàng câu hỏi chuẩn QĐ 764, khuôn mẫu ma trận đề thi và kho tri thức AI RAG.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-slate-500 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới số liệu</span>
          </button>
          {canQuestions && (
            <button
              type="button"
              onClick={() => navigateTo('cms-questions')}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-emerald-500/50 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Soạn câu hỏi</span>
            </button>
          )}
          {canLessons && (
            <button
              type="button"
              onClick={() => navigateTo('cms-lessons', { view: 'lessons' })}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Biên soạn bài giảng</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
        {canLessons && (
          <button
            type="button"
            onClick={() => navigateTo('cms-lessons', { view: 'lessons' })}
            className="qtnd-card px-4 py-3 text-left space-y-1.5 hover:border-emerald-500/40 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400 truncate">Bài giảng & Chương mục</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-white leading-tight">{totalLessonsDisplay}</div>
            <div className="text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">
                {totalSubjectsDisplay > 0
                  ? `${totalSubjectsDisplay} môn · ${totalTopicsDisplay} chủ đề`
                  : 'Hệ thống bài giảng CMS'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-emerald-400 transition shrink-0" />
            </div>
          </button>
        )}

        {canQuestions && (
          <button
            type="button"
            onClick={() => navigateTo('cms-questions')}
            className="qtnd-card px-4 py-3 text-left space-y-1.5 hover:border-cyan-500/40 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400 truncate">Ngân hàng đề & Câu hỏi</span>
              <div className="w-8 h-8 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center shrink-0">
                <PenTool className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-white leading-tight">
              {questionCount}
              {questionHasMore ? '+' : ''}
            </div>
            <div className="text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">
                {bankCount} ngân hàng · {draftQuestions.length} nháp AI chờ duyệt
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition shrink-0" />
            </div>
          </button>
        )}

        {canRag && (
          <button
            type="button"
            onClick={() => navigateTo('cms-rag')}
            className="qtnd-card px-4 py-3 text-left space-y-1.5 hover:border-indigo-500/40 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400 truncate">Kho tri thức AI RAG</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-white leading-tight">
              {approvedRagCount} <span className="text-sm font-normal text-slate-400">/ {effectiveRagCount}</span>
            </div>
            <div className="text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">Tài liệu đã duyệt cấp cho AI</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-400 transition shrink-0" />
            </div>
          </button>
        )}

        {(canFeedback || canGrading) && (
          <button
            type="button"
            onClick={() => navigateTo(canFeedbackScreen ? 'cms-feedback' : 'cms-grading')}
            className="qtnd-card px-4 py-3 text-left space-y-1.5 hover:border-amber-500/40 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400 truncate">Phản hồi & Chấm lại</span>
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <MessageSquareWarning className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-white leading-tight">
              {canFeedback ? activeFeedbackList.length : pendingGradingList.length}
            </div>
            <div className="text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">
                {canFeedback ? 'Báo lỗi chờ xử lý' : 'Bài thi chờ chấm'}
                {canGrading ? ` · ${gradingQueue.length} bài thi tra cứu` : ''}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 transition shrink-0" />
            </div>
          </button>
        )}
      </div>

      {/* 2-Column Main Operational Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:flex-1 lg:min-h-0">
        {/* Left Column: Editorial Action Inbox (5 cols) */}
        <section className="lg:col-span-5 qtnd-card p-4 flex flex-col justify-between gap-2.5 lg:min-h-0">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 shrink-0">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">Hàng chờ kiểm duyệt & Xử lý</h2>
              <p className="text-xs text-slate-400">Các tác vụ ưu tiên cần biên tập viên xác nhận</p>
            </div>
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
          </div>

          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2 overflow-y-auto">
            {/* Queue Item 1: AI Draft Questions */}
            {canQuestions && (
              <div className="qtnd-subsurface px-3.5 py-2.5 flex-1 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-white">Câu hỏi nháp AI sinh từ RAG</span>
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                      {draftQuestions.length}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                    Kiểm tra phương án, đáp án đúng và lời giải trước khi đưa vào ngân hàng chính thức.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo(canMatrix ? 'cms-matrix' : 'cms-questions')}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-cyan-500/50 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer"
                >
                  Kiểm duyệt
                </button>
              </div>
            )}

            {/* Queue Item 2: Student Error Reports */}
            {canFeedbackScreen && (
              <div className="qtnd-subsurface px-3.5 py-2.5 flex-1 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-white">Báo lỗi học liệu từ học sinh</span>
                    {canFeedback && (
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${
                          activeFeedbackList.length > 0
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {activeFeedbackList.length}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                    Phản hồi góp ý về đề bài, đáp án câu hỏi hoặc nội dung bài giảng.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('cms-feedback')}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-amber-500/50 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer"
                >
                  Mở hộp thư
                </button>
              </div>
            )}

            {/* Queue Item 3: Regrading */}
            {canGrading && (
              <div className="qtnd-subsurface px-3.5 py-2.5 flex-1 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-white">Phúc khảo & Chấm lại bài thi</span>
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      {pendingGradingList.length > 0 ? `${pendingGradingList.length} chờ` : `${gradingQueue.length} bài`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                    Rà soát điểm bài thi, cập nhật điểm phúc khảo có lưu vết lịch sử kiểm toán.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('cms-grading')}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-indigo-500/50 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer"
                >
                  Tra cứu
                </button>
              </div>
            )}

            {permissionsHydrated && !canQuestions && !canFeedbackScreen && !canGrading && (
              <div className="qtnd-subsurface px-4 py-6 text-center text-xs text-slate-400">
                Tài khoản hiện không được cấp quyền kiểm duyệt câu hỏi, phản hồi hoặc phúc khảo.
              </div>
            )}
          </div>

          {/* Shortcut Cards for CMS Assets & Matrix */}
          {(canLessons || canMatrix) && (
            <div className="pt-2.5 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5 shrink-0">
              {canLessons && (
                <button
                  type="button"
                  onClick={() => navigateTo('cms-lessons', { view: 'assets' })}
                  className="qtnd-subsurface p-2.5 text-left hover:border-emerald-500/40 transition flex items-center gap-2.5 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">Kho Tài Nguyên CMS</div>
                    <div className="text-[11px] text-slate-400 truncate">PDF, Ảnh, Video & YouTube</div>
                  </div>
                </button>
              )}

              {canMatrix && (
                <button
                  type="button"
                  onClick={() => navigateTo('cms-matrix')}
                  className="qtnd-subsurface p-2.5 text-left hover:border-emerald-500/40 transition flex items-center gap-2.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">Khuôn Mẫu Ma Trận</div>
                    <div className="text-[11px] text-slate-400 truncate">Cấu trúc 3 phần QĐ 764</div>
                  </div>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Right Column: Recent Lessons Table (7 cols) */}
        <section className="lg:col-span-7 qtnd-card p-4 flex flex-col justify-between gap-2.5 lg:min-h-0 min-w-0">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 gap-2 shrink-0">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">Bài giảng trong hệ thống CMS</h2>
              <p className="text-xs text-slate-400">Danh sách bài giảng cập nhật gần đây từ cơ sở dữ liệu</p>
            </div>
            {canLessons && (
              <button
                type="button"
                onClick={() => navigateTo('cms-lessons', { view: 'lessons' })}
                className="text-xs font-semibold text-emerald-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!permissionsHydrated || (loading && recentLessons.length === 0) ? (
            <div className="flex-1 flex items-center justify-center py-6 text-center text-sm text-slate-400">
              Đang tải danh sách bài giảng từ máy chủ…
            </div>
          ) : !canLessons ? (
            <div className="flex-1 flex flex-col items-center justify-center py-6 text-center space-y-2 qtnd-subsurface px-4">
              <FileText className="w-7 h-7 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
                Tài khoản hiện không có quyền quản lý bài giảng (<code className="font-mono text-amber-300">cms.lessons</code>).
              </p>
              <p className="text-xs text-slate-400">
                Liên hệ Quản trị viên hệ thống (QTV) nếu cần khôi phục quyền biên tập bài giảng.
              </p>
            </div>
          ) : recentLessons.length > 0 ? (
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="qtnd-table qtnd-table-compact">
                <thead>
                  <tr>
                    <th>Bài giảng</th>
                    <th>Môn & Chủ đề</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLessons.slice(0, 5).map(({ id, payload }) => {
                    const subName =
                      subjectMap.get((payload.subjectId || '').toLowerCase()) ||
                      payload.subjectId ||
                      '—';
                    const topName =
                      topicMap.get(payload.chapterId) || payload.topic || payload.chapterId || '—';
                    const st = STATUS_BADGE[payload.status] ?? {
                      label: payload.status,
                      cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
                    };
                    return (
                      <tr key={id}>
                        <td>
                          <div className="text-xs sm:text-[13px] font-semibold text-white line-clamp-1">
                            {payload.title || id}
                          </div>
                          <div className="text-xs text-slate-400 font-mono line-clamp-1">
                            {id} · {payload.accessTier.toUpperCase()}
                          </div>
                        </td>
                        <td>
                          <div className="text-slate-200 text-xs font-medium line-clamp-1">{subName}</div>
                          <div className="text-slate-400 text-xs line-clamp-1">{topName}</div>
                        </td>
                        <td>
                          <span
                            className={`inline-flex px-2 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              navigateTo('cms-lessons', { view: 'lessons', openLessonId: id })
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-700 hover:border-emerald-500/50 text-xs font-semibold text-slate-200 cursor-pointer"
                          >
                            Biên tập
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-6 text-center space-y-2 qtnd-subsurface">
              <FileText className="w-7 h-7 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
                Chưa tải được danh sách bài giảng từ máy chủ hoặc chưa có bài giảng mới.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('cms-lessons', { view: 'lessons' })}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                Mở không gian Bài giảng
              </button>
            </div>
          )}

          <div className="pt-2.5 flex items-center justify-between gap-3 text-xs text-slate-400 border-t border-slate-800 shrink-0">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                Mọi thay đổi trên bản nháp Revision đều được tự động lưu và không ảnh hưởng nội dung học sinh đang học cho tới khi Xuất bản.
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
              <ClipboardCheck className="w-3.5 h-3.5" />
              Lưu nhật ký biên tập
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
