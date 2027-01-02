import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertOctagon,
  CheckCircle,
  RotateCcw,
  Sparkles,
  Search,
  Check,
  Bot,
  Loader2,
  Play,
  Eye
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasActivePermission } from '../routes/screenRegistry';
import { Question, MistakeItem } from '../types';
import { learningApi, type ApiMistakeRow } from '../services/learningApi';
import { aiApi } from '../services/aiApi';
import { RichLessonContent } from './common/RichLessonContent';
import { normalizeServerSubjectId } from '../utils/loadLearningResource';
import { resolveQuestionImageUrl } from './admin/qtnd/qtndTypes';
import {
  classifyMistakeSrsStatus,
  formatNextReviewLabel,
  sortMistakesBySrsPriority,
} from '../utils/studentPhase4Helpers';

interface MistakeNotebookProps {
  onAskAIQuestion: (question: Question) => void;
  onOpenPracticeWithMistakes: () => void;
}

function mapApiMistakeToUi(row: ApiMistakeRow): MistakeItem {
  const uiSub = normalizeServerSubjectId(row.ma_mon);
  const dateStr = row.lan_sai_cuoi
    ? new Date(row.lan_sai_cuoi).toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Vừa xong';

  return {
    id: `mistake-${row.id}`,
    questionId: row.ma_cau_hoi,
    subjectId: uiSub,
    subjectName: row.ten_mon || row.ma_mon,
    topicId: row.ma_chu_de,
    topic: row.ten_chu_de || row.ma_chu_de,
    failedCount: row.so_lan_sai,
    lastFailedAt: dateStr,
    resolved: row.da_khac_phuc,
    streakCount: typeof row.streak_khac_phuc === 'number' ? row.streak_khac_phuc : row.da_khac_phuc ? 2 : 0,
    nextReviewAt: row.lan_on_tiep_theo ?? null,
    srsStatus: row.srs_status,
    isDue: typeof row.is_due === 'boolean' ? row.is_due : undefined,
    userLastAnswer: row.userLastAnswerSummary || 'Đã chọn đáp án sai',
    questionContent: row.noi_dung,
    explanation: row.loi_giai ?? undefined,
    questionFormat: row.dinh_dang_cau,
    questionLevel: row.muc_do,
    questionData: row.du_lieu_cau_hoi,
    correctAnswer: row.dap_an_dung,
  };
}

export const MistakeNotebook: React.FC<MistakeNotebookProps> = ({
  onAskAIQuestion,
}) => {
  const {
    mistakeItems: contextMistakes,
    questions,
    subjects,
    currentUser,
    resolveMistake,
    refreshLearningState,
    navigateTo,
  } = useApp();

  const [serverMistakes, setServerMistakes] = useState<MistakeItem[] | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [filterResolved, setFilterResolved] = useState<'all' | 'urgent' | 'consolidating' | 'resolved'>('urgent');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const canUseAi = hasActivePermission(currentUser, 'ai.self');

  const handleExplainMistakeAI = async (item: MistakeItem, fallbackQ?: Question) => {
    if (currentUser.id === 'guest') {
      onAskAIQuestion(buildQuestionForAI(item, fallbackQ));
      return;
    }
    if (!canUseAi) {
      setErrorMsg('Quyền sử dụng Trợ lý AI (ai.self) hiện đang bị Quản trị viên tạm tắt trên vai trò của bạn.');
      return;
    }
    setExplainingId(item.id);
    try {
      const correctAnswerText =
        typeof fallbackQ?.correctOptionIndex === 'number' && fallbackQ.options
          ? `${['A', 'B', 'C', 'D'][fallbackQ.correctOptionIndex]}. ${fallbackQ.options[fallbackQ.correctOptionIndex]}`
          : fallbackQ?.shortAnswerKey ||
            (item.correctAnswer ? JSON.stringify(item.correctAnswer) : '');

      const res = await aiApi.explainMistake({
        questionId: item.questionId,
        questionContent: item.questionContent || fallbackQ?.content || item.topic,
        studentAnswer: item.userLastAnswer,
        correctAnswer: correctAnswerText,
        officialExplanation: item.explanation || fallbackQ?.explanation || '',
      });
      setAiExplanations(prev => ({ ...prev, [item.id]: res.explanation }));
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Không gọi được AI giải thích lỗi sai.');
    } finally {
      setExplainingId(null);
    }
  };

  const loadMistakesFromDb = useCallback(async () => {
    if (currentUser.id === 'guest') {
      setServerMistakes(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await learningApi.listMistakes(true);
      if (Array.isArray(res.items)) {
        setServerMistakes(res.items.map(mapApiMistakeToUi));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được dữ liệu Sổ câu sai từ máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [currentUser.id]);

  useEffect(() => {
    void loadMistakesFromDb();
  }, [loadMistakesFromDb]);

  const activeMistakes = sortMistakesBySrsPriority(
    serverMistakes !== null ? serverMistakes : contextMistakes
  );

  const urgentMistakes = activeMistakes.filter(m => classifyMistakeSrsStatus(m) === 'urgent');
  const consolidatingMistakes = activeMistakes.filter(m => classifyMistakeSrsStatus(m) === 'consolidating');
  const masteredMistakes = activeMistakes.filter(m => classifyMistakeSrsStatus(m) === 'mastered');
  const unresolvedMistakes = activeMistakes.filter(m => !m.resolved);

  const filteredMistakes = activeMistakes.filter(m => {
    const matchSub =
      selectedSubject === 'all' ||
      m.subjectId === selectedSubject ||
      m.subjectId.toUpperCase() === selectedSubject.toUpperCase();
    const srsStatus = classifyMistakeSrsStatus(m);
    const matchStatus =
      filterResolved === 'all'
        ? true
        : filterResolved === 'urgent'
        ? srsStatus === 'urgent'
        : filterResolved === 'consolidating'
        ? srsStatus === 'consolidating'
        : srsStatus === 'mastered';
    const qLower = searchQuery.trim().toLowerCase();
    const matchQuery =
      !qLower ||
      m.topic.toLowerCase().includes(qLower) ||
      m.userLastAnswer.toLowerCase().includes(qLower) ||
      (m.questionContent && m.questionContent.toLowerCase().includes(qLower)) ||
      m.questionId.toLowerCase().includes(qLower);

    return matchSub && matchStatus && matchQuery;
  });

  const handleResolveItem = async (item: MistakeItem) => {
    setResolvingId(item.id);
    try {
      if (currentUser.id !== 'guest') {
        await learningApi.resolveMistake(item.questionId);
      }
      resolveMistake(item.id);
      setServerMistakes(prev =>
        prev
          ? prev.map(m =>
              m.questionId === item.questionId
                ? {
                    ...m,
                    resolved: true,
                    streakCount: 2,
                    srsStatus: 'mastered',
                    isDue: false,
                    nextReviewAt: null,
                  }
                : m
            )
          : prev
      );
      await refreshLearningState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái khắc phục.');
    } finally {
      setResolvingId(null);
    }
  };

  const handleRetryMistakes = (questionIds?: string[], subjectId?: string) => {
    const targetIds =
      questionIds && questionIds.length > 0
        ? questionIds
        : filteredMistakes.filter(m => !m.resolved).map(m => m.questionId);

    if (targetIds.length === 0) {
      const fallbackIds = unresolvedMistakes.map(m => m.questionId);
      if (fallbackIds.length === 0) return;
      navigateTo('practice-room', {
        retryMistakes: true,
        questionIds: fallbackIds,
        subjectId: subjectId || (selectedSubject !== 'all' ? selectedSubject : undefined),
      });
      return;
    }

    navigateTo('practice-room', {
      retryMistakes: true,
      questionIds: targetIds,
      subjectId: subjectId || (selectedSubject !== 'all' ? selectedSubject : undefined),
    });
  };

  const buildQuestionForAI = (item: MistakeItem, fallbackQ?: Question): Question => {
    if (fallbackQ) return fallbackQ;
    return {
      id: item.questionId,
      subjectId: item.subjectId,
      grade: 12,
      chapterId: item.topicId || item.topic,
      topic: item.topic,
      type:
        item.questionFormat === 'dung_sai'
          ? 'true_false'
          : item.questionFormat === 'tra_loi_ngan'
          ? 'short_answer'
          : 'choice',
      level:
        item.questionLevel === 'van_dung'
          ? 'van_dung'
          : item.questionLevel === 'hieu'
          ? 'thong_hieu'
          : 'nhan_biet',
      content: item.questionContent || item.topic,
      explanation: item.explanation || '',
      accessTier: 'free',
      status: 'published',
      points: 0.25,
    };
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-rose-500/25">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-rose-400">
            <AlertOctagon className="w-4 h-4" />
            <span>Sổ Câu Sai Tự Động</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            Nhật Ký Lỗ Hổng Kiến Thức & Ôn Lại Trọng Điểm
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Hệ thống lặp lại ngắt quãng (2-Streak): làm đúng 2 lần liên tiếp để tốt nghiệp khỏi danh sách cần ôn và củng cố trí nhớ dài hạn
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <div className="px-3 py-1.5 rounded-xl bg-[#090d20] border border-white/10 text-xs text-slate-300">
            Cần ôn gấp: <strong className="text-rose-400">{urgentMistakes.length}</strong> • Đang củng cố:{' '}
            <strong className="text-amber-300">{consolidatingMistakes.length}</strong> • Đã khắc phục:{' '}
            <strong className="text-emerald-400">{masteredMistakes.length}</strong>
          </div>

          {unresolvedMistakes.length > 0 && (
            <button
              onClick={() =>
                handleRetryMistakes(
                  (urgentMistakes.length > 0 ? urgentMistakes : unresolvedMistakes).map(m => m.questionId)
                )
              }
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 hover:brightness-110 text-white font-bold text-xs shadow-md shadow-rose-500/20 flex items-center gap-2 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                {urgentMistakes.length > 0
                  ? `Luyện Câu Cần Ôn Gấp (${urgentMistakes.length} câu)`
                  : `Ôn Thêm Câu Đang Củng Cố (${consolidatingMistakes.length} câu)`}
              </span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-slate-300 hover:text-white ml-2">
            ✕
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Tìm theo nội dung câu hỏi, chủ đề hoặc đáp án đã chọn..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0c1126] border border-white/10 text-slate-200 placeholder-slate-500 text-xs focus:border-cyan-400 focus:outline-none"
          />
        </div>

        {/* Subject filter */}
        <select
          value={selectedSubject}
          onChange={e => setSelectedSubject(e.target.value)}
          className="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-[#0c1126] border border-white/10 text-slate-300 text-xs focus:outline-none"
        >
          <option value="all">Tất cả môn học</option>
          {subjects.map(s => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        {/* Resolution & SRS status filter */}
        <div className="flex flex-wrap items-center gap-1 bg-[#0a0e22] p-1 rounded-xl border border-white/5 w-full sm:w-auto">
          <button
            onClick={() => setFilterResolved('urgent')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              filterResolved === 'urgent' ? 'bg-rose-500/30 text-rose-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            Cần Ôn Gấp ({urgentMistakes.length})
          </button>
          <button
            onClick={() => setFilterResolved('consolidating')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              filterResolved === 'consolidating' ? 'bg-amber-500/25 text-amber-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            Đang Củng Cố ({consolidatingMistakes.length})
          </button>
          <button
            onClick={() => setFilterResolved('resolved')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              filterResolved === 'resolved' ? 'bg-emerald-500/30 text-emerald-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            Đã Khắc Phục ({masteredMistakes.length})
          </button>
          <button
            onClick={() => setFilterResolved('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              filterResolved === 'all' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Tất Cả ({activeMistakes.length})
          </button>
        </div>
      </div>

      {/* Loading Indicator */}
      {loading ? (
        <div className="p-12 text-center rounded-2xl cosmic-card border border-white/5 space-y-3">
          <Loader2 className="w-8 h-8 mx-auto text-cyan-400 animate-spin" />
          <p className="text-xs text-slate-300">Đang tải danh sách Sổ câu sai từ PostgreSQL...</p>
        </div>
      ) : filteredMistakes.length === 0 ? (
        <div className="p-12 text-center rounded-2xl cosmic-card border border-white/5 space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-400">
            <CheckCircle className="w-6 h-6" />
          </div>
          <h4 className="text-base font-bold text-white">Tuyệt Vời! Không Có Câu Sai Nào Trong Mục Này</h4>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {filterResolved === 'urgent' && consolidatingMistakes.length > 0
              ? `Bạn không còn câu nào đến hạn ôn gấp. Hiện có ${consolidatingMistakes.length} câu đang ở giai đoạn củng cố (chuỗi đúng 1/2).`
              : 'Mọi bài luyện tập và đề thi đều được bạn hoàn thành tốt hoặc đã khắc phục hoàn toàn.'}
          </p>
          {filterResolved === 'urgent' && consolidatingMistakes.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterResolved('consolidating')}
              className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 text-xs font-bold transition cursor-pointer"
            >
              Xem {consolidatingMistakes.length} câu đang củng cố
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMistakes.map(item => {
            const fallbackQ = questions.find(question => question.id === item.questionId);
            const contentText = item.questionContent || fallbackQ?.content || item.topic;
            const explanationText = item.explanation || fallbackQ?.explanation || '';
            const isExpanded = Boolean(expandedIds[item.id]);
            const options: string[] | undefined = Array.isArray(item.questionData?.phuong_an)
              ? item.questionData.phuong_an
              : fallbackQ?.options;
            const propositions: Array<{ id: string; text: string }> | undefined = Array.isArray(
              item.questionData?.menh_de
            )
              ? item.questionData.menh_de
              : fallbackQ?.propositions;

            const srsStatus = classifyMistakeSrsStatus(item);
            const streak = Math.min(2, Math.max(0, Number(item.streakCount ?? (item.resolved ? 2 : 0))));
            const nextReviewLabel = formatNextReviewLabel(item.nextReviewAt, item.isDue);

            return (
              <div
                key={item.id}
                className={`p-5 rounded-2xl cosmic-card border transition space-y-3 ${
                  srsStatus === 'mastered'
                    ? 'border-emerald-500/30 opacity-85'
                    : srsStatus === 'consolidating'
                    ? 'border-amber-500/35'
                    : 'border-rose-500/30'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-rose-300">
                      {item.subjectName ||
                        subjects.find(s => s.id === item.subjectId)?.name ||
                        item.subjectId.toUpperCase()}
                    </span>
                    <span>•</span>
                    <span className="text-slate-200 font-semibold">{item.topic}</span>
                    <span className="text-[10px] bg-rose-500/20 text-rose-300 px-2 py-0.5 rounded-full font-bold">
                      Sai {item.failedCount} lần
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        srsStatus === 'mastered'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : srsStatus === 'consolidating'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                          : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                      }`}
                    >
                      {srsStatus === 'mastered'
                        ? 'Đã khắc phục (2/2)'
                        : srsStatus === 'consolidating'
                        ? `Đang củng cố (${streak}/2 · ${nextReviewLabel})`
                        : `Cần ôn gấp (${streak}/2)`}
                    </span>
                  </div>

                  <span className="text-[11px] text-slate-400">Lần sai gần nhất: {item.lastFailedAt}</span>
                </div>

                {/* Question content */}
                <div className="text-sm text-slate-100 font-medium leading-relaxed">
                  <RichLessonContent content={contentText} />
                </div>

                {(() => {
                  const rawImg =
                    typeof item.questionData?.imageUrl === 'string'
                      ? item.questionData.imageUrl
                      : fallbackQ?.imageUrl;
                  const resolvedImg = resolveQuestionImageUrl(rawImg);
                  if (!resolvedImg) return null;
                  return (
                    <div className="flex justify-center">
                      <img
                        src={resolvedImg}
                        alt="Hình minh họa câu hỏi"
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="max-h-60 rounded-lg border border-white/10 bg-white/95 p-1 object-contain"
                      />
                    </div>
                  );
                })()}

                {/* Expandable question details (options / propositions) */}
                {(options || propositions) && isExpanded && (
                  <div className="space-y-2 pt-1 text-xs">
                    {options && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {options.map((opt, idx) => {
                          const isCorrectIdx =
                            item.correctAnswer?.index === idx || fallbackQ?.correctOptionIndex === idx;
                          return (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-lg border flex items-baseline gap-1.5 ${
                                isCorrectIdx
                                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200 font-semibold'
                                  : 'bg-[#0a0e22] border-white/5 text-slate-300'
                              }`}
                            >
                              <strong className="shrink-0">{['A', 'B', 'C', 'D'][idx]}.</strong>
                              <RichLessonContent content={opt} mode="inline" className="min-w-0" />
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {propositions && (
                      <div className="space-y-1.5">
                        {propositions.map((p, idx) => {
                          const pId = p.id || ['a', 'b', 'c', 'd'][idx];
                          const expected = item.correctAnswer?.menh_de?.[pId];
                          return (
                            <div
                              key={pId}
                              className="p-2.5 rounded-lg bg-[#0a0e22] border border-white/5 flex items-center justify-between gap-2 text-slate-300"
                            >
                              <span className="flex items-baseline gap-1.5 min-w-0 flex-1">
                                <strong className="shrink-0">{pId})</strong>
                                <RichLessonContent content={p.text} mode="inline" className="min-w-0" />
                              </span>
                              {typeof expected === 'boolean' && (
                                <span className="text-cyan-300 font-bold shrink-0">
                                  Đáp án: {expected ? 'Đúng' : 'Sai'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Wrong answer record */}
                <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/20 text-xs text-rose-200">
                  <span className="font-bold">Đáp án đã chọn gần nhất:</span> {item.userLastAnswer}
                </div>

                {/* Solution snippet */}
                {explanationText && (
                  <div className="p-3.5 rounded-xl bg-[#090d20] border border-cyan-500/20 text-xs space-y-1">
                    <div className="font-bold text-cyan-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Lời giải chuẩn:</span>
                    </div>
                    <div className="text-slate-300 leading-relaxed">
                      <RichLessonContent content={explanationText} />
                    </div>
                  </div>
                )}

                {aiExplanations[item.id] && (
                  <div className="p-3.5 rounded-xl bg-indigo-950/30 border border-indigo-400/30 text-xs space-y-1">
                    <div className="font-bold text-indigo-300 flex items-center gap-1">
                      <Bot className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Phân tích lỗi sai từ Gia sư AI:</span>
                    </div>
                    <div className="text-slate-200 leading-relaxed">
                      <RichLessonContent content={aiExplanations[item.id]} />
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {canUseAi && (
                      <>
                        <button
                          onClick={() => void handleExplainMistakeAI(item, fallbackQ)}
                          disabled={explainingId === item.id}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          {explainingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                          )}
                          <span>{explainingId === item.id ? 'Đang phân tích...' : 'AI Phân Tích Lỗi Sai'}</span>
                        </button>

                        <button
                          onClick={() => onAskAIQuestion(buildQuestionForAI(item, fallbackQ))}
                          className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          <Bot className="w-3.5 h-3.5 text-cyan-300" />
                          <span>Hỏi tiếp trong Chat AI</span>
                        </button>
                      </>
                    )}

                    {(options || propositions) && (
                      <button
                        onClick={() =>
                          setExpandedIds(prev => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{isExpanded ? 'Ẩn chi tiết câu hỏi' : 'Xem chi tiết câu hỏi'}</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleRetryMistakes([item.questionId], item.subjectId)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Luyện lại câu này</span>
                    </button>
                  </div>

                  {!item.resolved ? (
                    <button
                      onClick={() => void handleResolveItem(item)}
                      disabled={resolvingId === item.id}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 disabled:opacity-50 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      {resolvingId === item.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>Đánh Dấu Đã Nắm Vững</span>
                    </button>
                  ) : (
                    <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                      <CheckCircle className="w-4 h-4" /> Đã khắc phục
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
