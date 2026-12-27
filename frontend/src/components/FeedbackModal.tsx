import React, { useEffect, useState } from 'react';
import { MessageSquare, X, Send, Link2, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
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

  const [feedbackType, setFeedbackType] = useState<FeedbackType>('general');
  const [content, setContent] = useState<string>('');
  const [submitted, setSubmitted] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setSubmitted(false);
    if (effectiveContext?.type) {
      setFeedbackType(effectiveContext.type);
    } else if (effectiveContext?.questionId || effectiveContext?.examId) {
      setFeedbackType('question_error');
    } else if (effectiveContext?.lessonId) {
      setFeedbackType('lesson_error');
    } else {
      setFeedbackType('general');
    }
  }, [isOpen, effectiveContext?.type, effectiveContext?.questionId, effectiveContext?.lessonId, effectiveContext?.examId]);

  if (!isOpen) return null;

  const contextTag = effectiveContext?.questionId
    ? `Câu hỏi: ${effectiveContext.questionId}`
    : effectiveContext?.lessonId
    ? `Bài giảng: ${effectiveContext.lessonId}`
    : effectiveContext?.examId
    ? `Đề thi: ${effectiveContext.examId}`
    : null;

  const handleSubmit = () => {
    if (isGuest || !content.trim()) return;
    const payload = resolveFeedbackPayload(feedbackType, effectiveContext);
    submitFeedback(payload.type, content.trim(), payload.relatedId, {
      questionId: payload.questionId,
      lessonId: payload.lessonId,
      examId: payload.examId,
    });
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      setContent('');
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md p-6 sm:p-8 rounded-xl cosmic-card border border-indigo-500/40 relative space-y-4 animate-fadeIn">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-2 rounded-xl"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-xs uppercase font-bold text-cyan-400">
          <MessageSquare className="w-4 h-4" />
          <span>Hỗ Trợ & Góp Ý Sản Phẩm</span>
        </div>
        <h3 className="text-xl font-bold text-white font-space">
          Gửi Phản Hồi Cho Ban Biên Tập
        </h3>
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

        {isGuest ? (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-3">
            <div className="flex items-center gap-2 font-bold">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Vui lòng đăng nhập để gửi báo lỗi & góp ý</span>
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
        ) : (
          <>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Loại phản hồi:</label>
                <select
                  value={feedbackType}
                  onChange={e => setFeedbackType(e.target.value as FeedbackType)}
                  className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-white focus:outline-none"
                >
                  <option value="general">Góp ý tính năng & trải nghiệm</option>
                  <option value="question_error">Báo lỗi câu hỏi hoặc đề thi</option>
                  <option value="lesson_error">Báo lỗi nội dung bài học</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Chi tiết đóng góp:</label>
                <textarea
                  rows={4}
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  placeholder="Mô tả lỗi sai đề, sai đáp án, công thức hiển thị chưa đúng hoặc đề xuất cải tiến..."
                  className="w-full p-3 rounded-xl bg-[#090d20] border border-white/10 text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            {submitted ? (
              <div className="p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-center text-xs space-y-1 animate-fadeIn">
                <p className="font-bold">Cảm ơn ý kiến đóng góp của bạn!</p>
                <p className="text-slate-300">Đội ngũ Astrapeidia đã ghi nhận kèm mã học liệu để xử lý nhanh nhất.</p>
              </div>
            ) : (
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:bg-white/5"
                >
                  Hủy
                </button>
                <button
                  disabled={content.trim().length < 3}
                  onClick={handleSubmit}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi Phản Hồi</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
