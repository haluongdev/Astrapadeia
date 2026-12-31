/**
 * PlacementAssessmentPanel.tsx — Bài kiểm tra đánh giá kiến thức đầu vào (tối đa 10 câu thật từ PostgreSQL,
 * phân bổ Dễ -> Khó, 100% chấm điểm phía Backend qua `/api/practice/placement/questions` & `/api/practice/placement/grade`).
 * Tuyệt đối không dùng câu hỏi mẫu cứng hay chấm điểm phía client.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ArrowRight,
  RotateCcw,
  Target,
  Brain,
  Award,
  BookOpen,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { Question, Subject } from '../../types';
import { RichLessonContent } from '../common/RichLessonContent';
import {
  learningApi,
  type ApiPlacementGradeResponse,
  type ApiQuestion,
} from '../../services/learningApi';
import { toServerSubjectCode } from '../../utils/loadLearningResource';
import {
  loadUserPlacement,
  savePlacementResult,
  type PlacementSubjectResult,
} from '../../services/studyPreferencesStore';

interface PlacementAssessmentPanelProps {
  userId: string;
  subjects: Subject[];
  /** Giữ tương thích ngược prop cũ — không sử dụng cho chấm điểm hoặc fallback dữ liệu giả. */
  allQuestions?: Question[];
  initialSubjectId?: string;
  onCompleted?: (result: PlacementSubjectResult) => void;
  onClose?: () => void;
}

type LevelKey = 'nhan_biet' | 'thong_hieu' | 'van_dung' | 'van_dung_cao';

const LEVEL_META: Record<LevelKey, { label: string; color: string }> = {
  nhan_biet: { label: 'Dễ (Nhận biết)', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30' },
  thong_hieu: { label: 'Trung bình (Thông hiểu)', color: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30' },
  van_dung: { label: 'Khá (Vận dụng)', color: 'text-amber-300 bg-amber-500/15 border-amber-500/30' },
  van_dung_cao: { label: 'Khó (Vận dụng cao)', color: 'text-rose-300 bg-rose-500/15 border-rose-500/30' },
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function mapApiLevelToUi(mucDo?: string | null): LevelKey {
  if (mucDo === 'biet' || mucDo === 'nhan_biet') return 'nhan_biet';
  if (mucDo === 'hieu' || mucDo === 'thong_hieu') return 'thong_hieu';
  if (mucDo === 'van_dung_cao') return 'van_dung_cao';
  if (mucDo === 'van_dung') return 'van_dung';
  return 'thong_hieu';
}

interface PlacementQuizItem {
  id: string;
  topic: string;
  level: LevelKey;
  content: string;
  options: string[];
}

function mapApiQuestionToPlacementItem(q: ApiQuestion): PlacementQuizItem {
  const rawOptions = Array.isArray(q.du_lieu_cau_hoi?.phuong_an)
    ? q.du_lieu_cau_hoi.phuong_an.map((o: unknown) => String(o))
    : [];
  return {
    id: q.ma_cau_hoi,
    topic: q.ten_chu_de || q.ma_chu_de || 'Chuyên đề THPT',
    level: mapApiLevelToUi(q.muc_do),
    content: q.noi_dung,
    options: rawOptions,
  };
}

export const PlacementAssessmentPanel: React.FC<PlacementAssessmentPanelProps> = ({
  userId,
  subjects,
  initialSubjectId,
  onCompleted,
  onClose,
}) => {
  const existingState = useMemo(() => loadUserPlacement(userId), [userId]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(initialSubjectId || subjects[0]?.id || 'toan');
  const [stage, setStage] = useState<'pick' | 'quiz' | 'result'>(initialSubjectId ? 'quiz' : 'pick');
  const [quizQuestions, setQuizQuestions] = useState<PlacementQuizItem[]>([]);
  const [resolvedSubjectName, setResolvedSubjectName] = useState<string>('');
  const [loadingQuestions, setLoadingQuestions] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<PlacementSubjectResult | null>(null);
  const [gradedResponse, setGradedResponse] = useState<ApiPlacementGradeResponse | null>(null);

  const fetchControllerRef = useRef<AbortController | null>(null);

  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0];
  const displaySubjectName = resolvedSubjectName || selectedSubject?.name || selectedSubjectId;

  const loadQuestionsForSubject = useCallback(
    async (subId: string) => {
      fetchControllerRef.current?.abort();
      const controller = new AbortController();
      fetchControllerRef.current = controller;

      setLoadingQuestions(true);
      setLoadError(null);
      setSubmitError(null);
      setQuizQuestions([]);
      setAnswers({});
      setResult(null);
      setGradedResponse(null);

      try {
        const subObj = subjects.find((s) => s.id === subId);
        const serverCode = toServerSubjectCode(subObj?.code || subId);
        const res = await learningApi.getPlacementQuestions(serverCode, {
          limit: 10,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setResolvedSubjectName(res.subjectName || subObj?.name || subId);
        const mapped = Array.isArray(res.items)
          ? res.items.map(mapApiQuestionToPlacementItem).filter((it) => it.options.length >= 2)
          : [];
        setQuizQuestions(mapped);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Không thể tải bộ câu hỏi đánh giá đầu vào từ máy chủ. Vui lòng thử lại.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingQuestions(false);
        }
      }
    },
    [subjects]
  );

  useEffect(() => {
    if (stage === 'quiz' && selectedSubjectId) {
      void loadQuestionsForSubject(selectedSubjectId);
    }
    return () => {
      fetchControllerRef.current?.abort();
    };
  }, [stage, selectedSubjectId, loadQuestionsForSubject]);

  const answeredCount = Object.keys(answers).length;

  const handleStartSubject = (subId: string) => {
    setSelectedSubjectId(subId);
    setStage('quiz');
  };

  const handleSubmitQuiz = async () => {
    if (quizQuestions.length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const serverCode = toServerSubjectCode(selectedSubject?.code || selectedSubjectId);
      const payloadAnswers: Record<string, number | null> = {};
      for (const q of quizQuestions) {
        payloadAnswers[q.id] = typeof answers[q.id] === 'number' ? answers[q.id] : null;
      }

      const graded = await learningApi.gradePlacement({
        subjectId: serverCode,
        questionIds: quizQuestions.map((q) => q.id),
        answers: payloadAnswers,
      });

      const payload: PlacementSubjectResult = {
        subjectId: selectedSubjectId,
        subjectName: graded.subjectName || displaySubjectName,
        completedAt: graded.completedAt || new Date().toISOString(),
        totalQuestions: graded.totalQuestions,
        correctCount: graded.correctCount,
        score10: graded.score10,
        abilityLevel: graded.abilityLevel,
        levelBreakdown: graded.levelBreakdown,
        weakTopics: graded.weakTopics ?? [],
        strongTopics: graded.strongTopics ?? [],
        aiRoadmapSummary: graded.aiRoadmapSummary,
        recommendedSteps: graded.recommendedSteps ?? [],
      };

      savePlacementResult(userId, payload);
      setGradedResponse(graded);
      setResult(payload);
      setStage('result');
      onCompleted?.(payload);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Không thể chấm bài đánh giá đầu vào trên máy chủ. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-cyan-400">
            <Brain className="w-3.5 h-3.5" />
            <span>Kiểm tra năng lực đầu vào cho AI lộ trình</span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-white font-space mt-0.5">
            {stage === 'pick'
              ? 'Chọn Môn Làm Bài Đánh Giá Đầu Vào (Tối Đa 10 Câu)'
              : stage === 'quiz'
                ? `Bài Đánh Giá${quizQuestions.length > 0 ? ` ${quizQuestions.length} Câu` : ''} — Môn ${displaySubjectName}`
                : `Kết Quả & Lộ Trình AI — Môn ${result?.subjectName || displaySubjectName}`}
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            Đóng
          </button>
        )}
      </div>

      {/* BƯỚC 1: CHỌN MÔN */}
      {stage === 'pick' && (
        <div className="space-y-4">
          <p className="text-slate-300 leading-relaxed">
            Chọn một môn bạn muốn hệ thống đánh giá trình độ hiện tại (tuyển chọn tối đa <strong>10 câu hỏi trắc nghiệm thật từ ngân hàng đề</strong> theo độ khó Dễ → Khó và chấm điểm hoàn toàn phía máy chủ).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {subjects.map((sub) => {
              const done = existingState.subjects[sub.id];
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleStartSubject(sub.id)}
                  className="p-3.5 rounded-xl bg-[#0a0f25] hover:bg-indigo-600/20 border border-white/10 hover:border-cyan-400/60 text-left transition flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-cyan-400" />
                      {sub.name}
                    </span>
                    {done ? (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        {done.score10}/10
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-white/5 text-slate-400 text-[10px]">
                        Chưa test
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {done ? 'Bấm để làm lại & cập nhật lộ trình AI' : 'Tối đa 10 câu thật • Nhận biết → Vận dụng'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* BƯỚC 2: LÀM BÀI ĐÁNH GIÁ */}
      {stage === 'quiz' && (
        <div className="space-y-4">
          {loadingQuestions ? (
            <div className="p-8 rounded-xl bg-[#0a0f25] border border-white/10 flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span>Đang tải câu hỏi thật môn {displaySubjectName} từ máy chủ…</span>
            </div>
          ) : loadError ? (
            <div className="p-5 rounded-xl bg-rose-500/10 border border-rose-500/35 space-y-3">
              <div className="flex items-start gap-2 text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{loadError}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadQuestionsForSubject(selectedSubjectId)}
                  className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer"
                >
                  Thử tải lại
                </button>
                <button
                  type="button"
                  onClick={() => setStage('pick')}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 font-semibold cursor-pointer"
                >
                  Chọn môn khác
                </button>
              </div>
            </div>
          ) : quizQuestions.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#0a0f25] border border-dashed border-white/15 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="text-sm font-bold text-white">
                Môn {displaySubjectName} chưa có câu hỏi đánh giá đầu vào
              </div>
              <p className="text-slate-400 max-w-md mx-auto leading-relaxed">
                Hiện ngân hàng câu hỏi trắc nghiệm đã xuất bản cho môn này đang trống. Ban biên tập sẽ bổ sung sớm — bạn vui lòng chọn môn học khác để làm bài đánh giá đầu vào.
              </p>
              <button
                type="button"
                onClick={() => setStage('pick')}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
              >
                Chọn môn học khác
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#0a0f25] border border-cyan-500/25">
                <span className="text-slate-200">
                  Đã chọn: <strong className="text-cyan-300">{answeredCount}/{quizQuestions.length}</strong> câu
                  {quizQuestions.length < 10 && (
                    <span className="text-slate-400 ml-1.5">
                      (hiện có {quizQuestions.length} câu trắc nghiệm đã xuất bản cho môn này)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setStage('pick')}
                  className="text-cyan-300 hover:underline font-semibold cursor-pointer"
                >
                  Đổi môn khác
                </button>
              </div>

              <div className="space-y-3.5">
                {quizQuestions.map((q, idx) => {
                  const meta = LEVEL_META[q.level] ?? LEVEL_META.thong_hieu;
                  return (
                    <div key={q.id} className="p-4 rounded-xl bg-[#0a0f25] border border-white/10 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-white leading-relaxed">
                          <span className="text-cyan-300 mr-1.5">Câu {idx + 1}:</span>
                          <RichLessonContent content={q.content} />
                        </div>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${meta.color}`}>
                          {meta.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => {
                          const picked = answers[q.id] === optIdx;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                              className={`p-2.5 rounded-lg border text-left transition cursor-pointer flex items-start gap-2 ${
                                picked
                                  ? 'bg-indigo-600/35 border-cyan-400 text-white'
                                  : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <span className="font-mono font-bold text-cyan-300 shrink-0">
                                {OPTION_LETTERS[optIdx] ?? `${optIdx + 1}`}.
                              </span>
                              <RichLessonContent content={opt} mode="inline" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 flex-wrap">
                <span className="text-slate-400">
                  {answeredCount < quizQuestions.length
                    ? `Bạn còn ${quizQuestions.length - answeredCount} câu chưa chọn (câu bỏ trống sẽ tính 0 điểm).`
                    : `Đã hoàn thành đủ ${quizQuestions.length}/${quizQuestions.length} câu! Bấm Nộp bài để máy chủ chấm điểm.`}
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitQuiz()}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50 text-white font-bold flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{submitting ? 'Đang chấm điểm...' : 'Nộp Bài & Tạo Lộ Trình AI'}</span>
                  {!submitting && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* BƯỚC 3: KẾT QUẢ & LỘ TRÌNH AI */}
      {stage === 'result' && result && (
        <div className="space-y-4 animate-fadeIn">
          <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <Award className="w-5 h-5" />
                <span>Hoàn thành đánh giá đầu vào môn {result.subjectName}!</span>
              </div>
              <p className="text-slate-200">{result.aiRoadmapSummary}</p>
            </div>
            <div className="text-center px-4 py-2 rounded-xl bg-[#0a0f25] border border-emerald-400/40 shrink-0">
              <div className="text-2xl font-extrabold text-cyan-300 font-mono">{result.score10}/10</div>
              <div className="text-[11px] text-slate-400">
                {result.correctCount}/{result.totalQuestions} câu đúng
              </div>
            </div>
          </div>

          {/* Phân tích 4 mức độ */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(Object.keys(LEVEL_META) as LevelKey[]).map((lvl) => {
              const st = result.levelBreakdown[lvl] ?? { total: 0, correct: 0 };
              return (
                <div key={lvl} className="p-3 rounded-xl bg-[#0a0f25] border border-white/10">
                  <div className="text-[11px] text-slate-400">{LEVEL_META[lvl].label}</div>
                  <div className="text-base font-bold text-white mt-1">
                    {st.correct}/{st.total} đúng
                  </div>
                </div>
              );
            })}
          </div>

          {/* Lộ trình AI đề xuất */}
          <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-2.5">
            <div className="font-bold text-cyan-300 flex items-center gap-1.5 text-sm">
              <Target className="w-4 h-4" />
              <span>Lộ trình AI đề xuất cho môn {result.subjectName}:</span>
            </div>
            <ul className="space-y-2">
              {result.recommendedSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-2 text-slate-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Chi tiết chấm từng câu từ máy chủ */}
          {gradedResponse && gradedResponse.items.length > 0 && (
            <div className="p-4 rounded-xl bg-[#0a0f25] border border-white/10 space-y-2.5">
              <div className="font-bold text-white text-xs uppercase tracking-wider">
                Chi tiết chấm điểm ({gradedResponse.correctCount} đúng · {gradedResponse.wrongCount} sai · {gradedResponse.unansweredCount} bỏ trống)
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {gradedResponse.items.map((item, idx) => {
                  const pickedLabel =
                    typeof item.selectedOptionIndex === 'number'
                      ? OPTION_LETTERS[item.selectedOptionIndex] ?? String(item.selectedOptionIndex + 1)
                      : 'Bỏ trống';
                  const correctLabel =
                    typeof item.correctOptionIndex === 'number'
                      ? OPTION_LETTERS[item.correctOptionIndex] ?? String(item.correctOptionIndex + 1)
                      : '—';
                  return (
                    <div
                      key={item.questionId}
                      className={`p-2.5 rounded-lg border space-y-1 ${
                        item.isCorrect
                          ? 'bg-emerald-500/10 border-emerald-500/25'
                          : item.isUnanswered
                            ? 'bg-slate-800/40 border-slate-700'
                            : 'bg-rose-500/10 border-rose-500/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white flex items-center gap-1.5">
                          {item.isCorrect ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          ) : item.isUnanswered ? (
                            <MinusCircle className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          )}
                          <span>Câu {idx + 1} · {item.topicName}</span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-300">
                          Chọn: <strong>{pickedLabel}</strong> · Đáp án: <strong className="text-emerald-300">{correctLabel}</strong>
                        </span>
                      </div>
                      {item.explanation && (
                        <div className="text-[11px] text-slate-300 pl-5">
                          <RichLessonContent content={item.explanation} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setStage('pick')}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-cyan-200 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm bài đánh giá thêm môn khác</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <span>Bắt đầu học theo lộ trình</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
