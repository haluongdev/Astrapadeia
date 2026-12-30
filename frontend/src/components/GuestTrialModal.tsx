import React, { useEffect, useState } from 'react';
import {
  Check,
  X,
  RotateCcw,
  Award,
  UserPlus,
  Loader2,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import { learningApi, type ApiQuestion } from '../services/learningApi';
import { useApp } from '../context/AppContext';
import { RichLessonContent } from './common/RichLessonContent';
import { resolveQuestionImageUrl } from './admin/qtnd/qtndTypes';

interface GuestTrialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSignUpAsStudent: () => void;
}

interface GradedTrialItem {
  questionId: string;
  isCorrect: boolean;
  selectedOptionIndex: number | null;
  correctOptionIndex: number | null;
  explanation: string;
}

export const GuestTrialModal: React.FC<GuestTrialModalProps> = ({
  isOpen,
  onClose,
  onSignUpAsStudent,
}) => {
  const { systemConfig } = useApp();
  const [trialQuestions, setTrialQuestions] = useState<ApiQuestion[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [grading, setGrading] = useState<boolean>(false);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [gradedResult, setGradedResult] = useState<{
    total: number;
    correctCount: number;
    items: GradedTrialItem[];
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    setGradedResult(null);
    setCurrentIndex(0);
    setSelectedAnswers({});

    void learningApi
      .getPublicTrialQuestions({ limit: 5 })
      .then((res) => {
        if (!active) return;
        setTrialQuestions(Array.isArray(res.items) ? res.items : []);
      })
      .catch(() => {
        if (!active) return;
        setTrialQuestions([]);
        setLoadError('Không thể tải bộ câu hỏi làm thử từ máy chủ. Vui lòng thử lại sau.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const currentQ = trialQuestions[currentIndex];
  const currentOptions: string[] = Array.isArray(currentQ?.du_lieu_cau_hoi?.phuong_an)
    ? (currentQ.du_lieu_cau_hoi.phuong_an as unknown[]).map((o) => String(o))
    : [];
  const currentImageUrl =
    typeof currentQ?.du_lieu_cau_hoi?.imageUrl === 'string'
      ? resolveQuestionImageUrl(currentQ.du_lieu_cau_hoi.imageUrl)
      : undefined;

  const handleSelect = (idx: number) => {
    if (!currentQ || gradedResult || grading) return;
    setSelectedAnswers((prev) => ({ ...prev, [currentQ.ma_cau_hoi]: idx }));
  };

  const handleFinishTrial = async () => {
    if (trialQuestions.length === 0 || grading) return;
    setGrading(true);
    setLoadError(null);
    try {
      const payload: Record<string, number | null> = {};
      for (const q of trialQuestions) {
        payload[q.ma_cau_hoi] =
          typeof selectedAnswers[q.ma_cau_hoi] === 'number'
            ? selectedAnswers[q.ma_cau_hoi]
            : null;
      }
      const res = await learningApi.gradePublicTrialAnswers(payload);
      setGradedResult(res);
    } catch {
      setLoadError('Không thể chấm bài làm thử lúc này. Vui lòng thử lại.');
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-2xl p-6 sm:p-8 rounded-xl cosmic-card border border-cyan-500/40 relative my-auto space-y-5 animate-fadeIn max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-2 rounded-xl"
          aria-label="Đóng hộp thoại làm thử"
        >
          <X className="w-5 h-5" />
        </button>

        {loading ? (
          <div className="py-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 mx-auto text-cyan-400 animate-spin" />
            <p className="text-xs text-slate-300">Đang nạp câu hỏi công khai thật từ ngân hàng đề THPT...</p>
          </div>
        ) : loadError && trialQuestions.length === 0 ? (
          <div className="py-10 text-center space-y-4">
            <p className="text-sm text-rose-300 font-semibold">{loadError}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
            >
              Đóng
            </button>
          </div>
        ) : trialQuestions.length === 0 ? (
          <div className="py-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center mx-auto">
              <BookOpen className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white font-space">
              Hiện chưa có câu hỏi làm thử công khai
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Hãy đăng ký tài khoản Học sinh miễn phí ({systemConfig.maxFreePracticeDaily} câu luyện tập/ngày + kho bài giảng công khai) để truy cập đầy đủ ngân hàng câu hỏi THPT.
            </p>
            <button
              type="button"
              onClick={() => {
                onSignUpAsStudent();
                onClose();
              }}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              <span>Đăng Ký Miễn Phí Ngay</span>
            </button>
          </div>
        ) : !gradedResult ? (
          <>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                Làm Thử Công Khai ({trialQuestions.length} câu thật)
              </span>
              <h3 className="text-xl font-bold text-white font-space mt-2">
                Trải Nghiệm Câu Hỏi THPT Chuẩn GDPT 2018
              </h3>
              <p className="text-xs text-slate-400">
                Dữ liệu công khai từ PostgreSQL. Đăng ký tài khoản Học sinh để lưu kết quả, sổ câu sai và lộ trình AI.
              </p>
            </div>

            {loadError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs">
                {loadError}
              </div>
            )}

            {currentQ && (
              <div className="p-5 rounded-2xl bg-[#090d20] border border-white/5 space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-400 gap-2">
                  <span className="font-bold text-cyan-300">
                    Câu {currentIndex + 1} / {trialQuestions.length}
                  </span>
                  <span className="truncate">{currentQ.ten_chu_de || currentQ.ma_chu_de}</span>
                </div>

                <div className="text-sm text-slate-100 font-medium leading-relaxed">
                  <RichLessonContent content={currentQ.noi_dung} />
                </div>

                {currentImageUrl && (
                  <div className="flex justify-center">
                    <img
                      src={currentImageUrl}
                      alt="Hình minh họa câu hỏi"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="max-h-56 rounded-lg border border-white/10 bg-white/95 p-1 object-contain"
                    />
                  </div>
                )}

                {currentOptions.length > 0 && (
                  <div className="space-y-2">
                    {currentOptions.map((opt, idx) => {
                      const isSelected = selectedAnswers[currentQ.ma_cau_hoi] === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => handleSelect(idx)}
                          className={`p-3 rounded-xl cursor-pointer border text-xs font-medium transition flex items-center gap-3 ${
                            isSelected
                              ? 'bg-indigo-600/30 border-cyan-400 text-white'
                              : 'bg-[#0c1126] border-white/5 text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                              isSelected
                                ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                                : 'border-slate-500 text-slate-400'
                            }`}
                          >
                            {['A', 'B', 'C', 'D'][idx]}
                          </div>
                          <RichLessonContent content={opt} mode="inline" className="min-w-0 flex-1" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => prev - 1)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-300 disabled:opacity-30"
              >
                Câu trước
              </button>

              {currentIndex < trialQuestions.length - 1 ? (
                <button
                  onClick={() => setCurrentIndex((prev) => prev + 1)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                >
                  Câu tiếp theo
                </button>
              ) : (
                <button
                  disabled={grading}
                  onClick={() => void handleFinishTrial()}
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {grading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Chấm Kết Quả ({trialQuestions.length} câu)</span>
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-5 py-2">
            <div className="text-center space-y-2">
              <div className="inline-flex p-3 rounded-2xl bg-cyan-500/20 text-cyan-300">
                <Award className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-bold text-white font-space">
                Hoàn Thành Bài Làm Thử!
              </h3>
              <p className="text-sm text-slate-200">
                Bạn đã trả lời đúng{' '}
                <strong className="text-cyan-400 text-base">
                  {gradedResult.correctCount} / {gradedResult.total}
                </strong>{' '}
                câu hỏi công khai.
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Đăng ký tài khoản Học Sinh chính thức để mở khóa {systemConfig.maxFreePracticeDaily} câu luyện tập miễn phí/ngày, sổ tay lỗi sai lặp lại ngắt quãng và Trợ lý AI Cosmos.
              </p>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {gradedResult.items.map((item, idx) => {
                const q = trialQuestions.find((tq) => tq.ma_cau_hoi === item.questionId);
                return (
                  <div
                    key={item.questionId}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                      item.isCorrect
                        ? 'bg-emerald-950/25 border-emerald-500/35'
                        : 'bg-rose-950/25 border-rose-500/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">Câu {idx + 1}</span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          item.isCorrect ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {item.isCorrect ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                        <span>
                          {item.isCorrect
                            ? 'Chính xác'
                            : `Đáp án đúng: ${
                                item.correctOptionIndex !== null
                                  ? ['A', 'B', 'C', 'D'][item.correctOptionIndex] ?? item.correctOptionIndex
                                  : '—'
                              }`}
                        </span>
                      </span>
                    </div>
                    {q && (
                      <div className="text-slate-200">
                        <RichLessonContent content={q.noi_dung} mode="inline" />
                      </div>
                    )}
                    {item.explanation && (
                      <div className="p-2 rounded-lg bg-black/30 text-slate-300 flex items-start gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <RichLessonContent content={item.explanation} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                onClick={() => {
                  setGradedResult(null);
                  setCurrentIndex(0);
                  setSelectedAnswers({});
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Làm lại</span>
              </button>
              <button
                onClick={() => {
                  onSignUpAsStudent();
                  onClose();
                }}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/25"
              >
                <UserPlus className="w-4 h-4" />
                <span>Đăng Ký Tài Khoản Học Sinh Ngay</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
