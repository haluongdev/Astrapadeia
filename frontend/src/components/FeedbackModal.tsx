import React, { useEffect, useState } from 'react';
import { MessageSquare, X, Send, Link2, Lock, History, CheckCircle2, Clock, RefreshCw, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasActivePermission } from '../routes/screenRegistry';
import { feedbackApi, type FeedbackRow } from '../services/adminApi';
import { ApiError } from '../services/http/apiClient';
import {
  resolveFeedbackPayload,
  type FeedbackContext,
  type FeedbackType,
} from '../utils/studentPhase3Helpers';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  context?: FeedbackContext | null;
}

const FEEDBACK_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  new: { label: 'Mới tiếp nhận', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  in_progress: { label: 'Đang xử lý', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35' },
  resolved: { label: 'Đã phản hồi', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
  rejected: { label: 'Đã đóng', cls: 'bg-slate-500/15 text-slate-300 border-slate-500/35' },
};

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose, context }) => {
  const {
    submitFeedback,
    feedbackModalContext,
    currentUser,
    navigateTo,
    activeScreenId,
    screenParams,
    setAuthRedirectTarget,
  } = useApp();
  const effectiveContext = context ?? feedbackModalContext;
  const isGuest = currentUser.id === 'guest' || currentUser.role === 'guest';
  const canSendFeedback = !isGuest && hasActivePermission(currentUser, 'feedback.send');
  const canReadFeedbackHistory =
    !isGuest &&
    (hasActivePermission(currentUser, 'feedback.send') ||
      hasActivePermission(currentUser, 'feedback.manage'));

  const [activeTab, setActiveTab] = useState<'compose' | 'history'>('compose');
  const [feedbackType, setFeedbackType] = useState<FeedbackType>('general');
  const [content, setContent] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [submitted, setSubmitted] = useState<boolean>(false);

  const [historyItems, setHistoryItems] = useState<FeedbackRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string>('');

  const loadMyFeedbackHistory = async () => {
    if (isGuest) return;
    if (!canReadFeedbackHistory) {
      setHistoryItems([]);
      setHistoryError(
        'Quyền xem & gửi phản hồi (feedback.send) hiện đang bị Quản trị viên tạm tắt trên tài khoản của bạn.'
      );
      return;
    }
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const res = await feedbackApi.list();
      setHistoryItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setHistoryError(
          err.message ||
            'Bạn không có quyền truy cập lịch sử phản hồi (feedback.send) do Quản trị viên đã tạm tắt.'
        );
      } else {
        setHistoryError(
          err instanceof Error && err.message
            ? err.message
            : 'Không tải được lịch sử góp ý từ máy chủ.'
        );
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSubmitted(false);
    setSubmitError('');
    setSubmitting(false);
    if (effectiveContext?.initialTab === 'history' || effectiveContext?.focusFeedbackId) {
      setActiveTab('history');
    } else {
      setActiveTab('compose');
    }
    if (effectiveContext?.type) {
      setFeedbackType(effectiveContext.type);
    } else if (effectiveContext?.questionId || effectiveContext?.examId) {
      setFeedbackType('question_error');
    } else if (effectiveContext?.lessonId) {
      setFeedbackType('lesson_error');
    } else {
      setFeedbackType('general');
    }
  }, [
    isOpen,
    effectiveContext?.initialTab,
    effectiveContext?.focusFeedbackId,
    effectiveContext?.type,
    effectiveContext?.questionId,
    effectiveContext?.lessonId,
    effectiveContext?.examId,
  ]);

  useEffect(() => {
    if (isOpen && !isGuest && activeTab === 'history') {
      void loadMyFeedbackHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isGuest, activeTab]);

  if (!isOpen) return null;

  const contextParts: string[] = [];
  if (effectiveContext?.questionId) contextParts.push(`Câu hỏi: ${effectiveContext.questionId}`);
  if (effectiveContext?.examId) contextParts.push(`Đề thi: ${effectiveContext.examId}`);
  if (effectiveContext?.lessonId) contextParts.push(`Bài giảng: ${effectiveContext.lessonId}`);
  const contextTag = contextParts.length > 0 ? contextParts.join(' · ') : null;

  const handleSubmit = async () => {
    if (isGuest || submitting || !content.trim()) return;
    if (!canSendFeedback) {
      setSubmitError(
        'Quyền gửi phản hồi (feedback.send) hiện đang bị Quản trị viên tạm tắt trên vai trò của bạn.'
      );
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    const payload = resolveFeedbackPayload(feedbackType, effectiveContext);
    const res = await submitFeedback(payload.type, content.trim(), payload.relatedId, {
      questionId: payload.questionId,
      lessonId: payload.lessonId,
      examId: payload.examId,
    });
    setSubmitting(false);
    if (!res.ok) {
      setSubmitted(false);
      setSubmitError(
        res.error || 'Không thể gửi phản hồi lên máy chủ. Vui lòng thử lại sau.'
      );
      return;
    }
    setSubmitted(true);
    setContent('');
    setTimeout(() => {
      setSubmitted(false);
      setActiveTab('history');
      void loadMyFeedbackHistory();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col p-6 sm:p-7 rounded-xl cosmic-card border border-indigo-500/40 relative space-y-4 animate-fadeIn">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-2 rounded-xl cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1 pr-8">
          <div className="flex items-center gap-2 text-xs uppercase font-bold text-cyan-400">
            <MessageSquare className="w-4 h-4" />
            <span>Hỗ Trợ &amp; Phản Hồi Học Liệu</span>
          </div>
          <h3 className="text-xl font-bold text-white font-space">
            Hộp Thư Góp Ý &amp; Phản Hồi Ban Biên Tập
          </h3>
        </div>

        {!isGuest && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090d20] border border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('compose')}
              className={`py-2 px-3 rounded-lg font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'compose'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Gửi báo lỗi / Góp ý</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-2 px-3 rounded-lg font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Lịch sử &amp; Phản hồi ({historyItems.length})</span>
            </button>
          </div>
        )}

        {isGuest ? (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-3">
            <div className="flex items-center gap-2 font-bold">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Vui lòng đăng nhập để gửi báo lỗi &amp; xem phản hồi</span>
            </div>
            <p className="text-slate-300">
              Tài khoản học sinh giúp ban biên tập phản hồi trực tiếp kết quả xử lý về hộp thư của bạn.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-slate-300 hover:bg-white/5"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthRedirectTarget({
                    screenId: activeScreenId,
                    params: screenParams,
                  });
                  onClose();
                  navigateTo('auth-login');
                }}
                className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold cursor-pointer"
              >
                Đăng nhập ngay
              </button>
            </div>
          </div>
        ) : activeTab === 'history' ? (
          <div className="flex-1 min-h-0 flex flex-col space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Toàn văn các góp ý đã gửi và câu trả lời từ Ban biên tập:</span>
              <button
                type="button"
                onClick={() => void loadMyFeedbackHistory()}
                disabled={historyLoading}
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            </div>

            {historyError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                {historyError}
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 max-h-[52vh]">
              {historyLoading ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Đang tải lịch sử phản hồi của bạn…
                </p>
              ) : historyItems.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#090d20] border border-white/10 text-center text-xs text-slate-400 space-y-2">
                  <p>Bạn chưa gửi báo lỗi hay góp ý nào.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('compose')}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                  >
                    Gửi góp ý đầu tiên
                  </button>
                </div>
              ) : (
                historyItems.map((fb) => {
                  const badge = FEEDBACK_STATUS_BADGE[fb.status] ?? FEEDBACK_STATUS_BADGE.new;
                  const isFocused =
                    Boolean(effectiveContext?.focusFeedbackId) &&
                    String(fb.id) === String(effectiveContext?.focusFeedbackId);
                  return (
                    <div
                      key={fb.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                        isFocused
                          ? 'bg-cyan-500/10 border-cyan-400/60 shadow-lg shadow-cyan-500/10'
                          : 'bg-[#090d20] border-white/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-300">#{fb.id}</span>
                          {fb.relatedId && (
                            <span className="px-2 py-0.5 rounded bg-white/5 font-mono text-[10px] text-cyan-300">
                              {fb.relatedId}
                            </span>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>

                      <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {fb.content}
                      </p>

                      {fb.response ? (
                        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Phản hồi từ Ban biên tập:</span>
                          </div>
                          <p className="text-emerald-100 whitespace-pre-wrap leading-relaxed">
                            {fb.response}
                          </p>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Đang chờ Ban biên tập kiểm tra và trả lời…</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <>
            <p className="text-xs text-slate-300">
              Mọi báo lỗi câu hỏi, bài giảng hoặc góp ý của bạn đều được chuyển thẳng tới đội ngũ Quản trị Nội dung xử lý.
            </p>

            {contextTag && (
              <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs flex items-center gap-2 text-cyan-200">
                <Link2 className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                <div className="min-w-0">
                  <span className="font-mono font-bold block truncate">{contextTag}</span>
                  {effectiveContext?.label && (
                    <span className="text-[11px] text-slate-300 block truncate">{effectiveContext.label}</span>
                  )}
                </div>
              </div>
            )}

            {!canSendFeedback && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-rose-300">Chức năng gửi phản hồi đang bị tạm tắt</div>
                  <p>
                    Quyền <span className="font-mono font-bold">feedback.send</span> hiện đã bị Quản trị viên tạm tắt trên vai trò của bạn nên không thể gửi báo lỗi hoặc góp ý mới.
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Loại phản hồi:</label>
                <select
                  value={feedbackType}
                  disabled={!canSendFeedback || submitting}
                  onChange={e => setFeedbackType(e.target.value as FeedbackType)}
                  className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-white focus:outline-none disabled:opacity-50"
                >
                  <option value="general">Góp ý tính năng &amp; trải nghiệm</option>
                  <option value="question_error">Báo lỗi câu hỏi hoặc đề thi</option>
                  <option value="lesson_error">Báo lỗi nội dung bài học</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Chi tiết đóng góp:</label>
                <textarea
                  rows={4}
                  value={content}
                  disabled={!canSendFeedback || submitting}
                  onChange={e => {
                    setContent(e.target.value);
                    if (submitError) setSubmitError('');
                  }}
                  placeholder="Mô tả lỗi sai đề, sai đáp án, công thức hiển thị chưa đúng hoặc đề xuất cải tiến..."
                  className="w-full p-3 rounded-xl bg-[#090d20] border border-white/10 text-white focus:border-cyan-400 focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>

            {submitted ? (
              <div className="p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-center text-xs space-y-1 animate-fadeIn">
                <p className="font-bold">Cảm ơn ý kiến đóng góp của bạn!</p>
                <p className="text-slate-300">Đang mở Lịch sử góp ý để bạn theo dõi tiến độ xử lý…</p>
              </div>
            ) : (
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:bg-white/5 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!canSendFeedback || submitting || content.trim().length < 3}
                  onClick={() => void handleSubmit()}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Đang gửi...' : 'Gửi Phản Hồi'}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
