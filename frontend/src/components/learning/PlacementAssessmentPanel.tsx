/**
 * PlacementAssessmentPanel.tsx — Bài kiểm tra đánh giá kiến thức đầu vào 10 câu (tự chọn môn, đủ mức độ Dễ -> Khó)
 * làm dữ liệu cho AI sinh lộ trình học tập ban đầu và mở rộng thêm môn mới về sau.
 */
import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  Target,
  Brain,
  Award,
  BookOpen
} from 'lucide-react';
import { Question, Subject } from '../../types';
import { LESSON_QUESTION_BANK } from '../../data/curriculum/lessonQuestionBank';
import { RichLessonContent } from '../common/RichLessonContent';
import {
  loadUserPlacement,
  savePlacementResult,
  type PlacementLevelBreakdown,
  type PlacementSubjectResult,
} from '../../services/studyPreferencesStore';

interface PlacementAssessmentPanelProps {
  userId: string;
  subjects: Subject[];
  allQuestions: Question[];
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

/** Tạo bộ câu hỏi dự phòng chuẩn THPT nếu môn được chọn có ít hơn 10 câu trắc nghiệm. */
function buildFallbackQuestionsForSubject(subjectId: string, subjectName: string, needed: number): Question[] {
  const templates: Array<{ level: LevelKey; topic: string; content: string; options: string[]; ans: number; exp: string }> = [
    {
      level: 'nhan_biet',
      topic: `Kiến thức nền tảng ${subjectName}`,
      content: `Trong chương trình ${subjectName} THPT, bước đầu tiên quan trọng nhất khi tiếp cận một chuyên đề trọng tâm là gì?`,
      options: ['Nắm vững khái niệm cốt lõi và định nghĩa chuẩn', 'Học thuộc đáp án không cần hiểu bản chất', 'Bỏ qua phần lý thuyết nền tảng', 'Chỉ làm câu vận dụng cao ngay từ đầu'],
      ans: 0,
      exp: 'Nắm vững khái niệm cốt lõi giúp xử lý chắc chắn nhóm câu Nhận biết và Thông hiểu.',
    },
    {
      level: 'nhan_biet',
      topic: `Hệ thống hóa kiến thức ${subjectName}`,
      content: `Phương pháp nào giúp ghi nhớ lâu các quy luật, công thức hoặc mốc sự kiện của môn ${subjectName}?`,
      options: ['Tóm tắt theo sơ đồ ý và làm bài tập củng cố ngay', 'Đọc lướt một lần trước ngày thi', 'Không ghi chú lại lỗi sai', 'Học rời rạc không liên kết chương'],
      ans: 0,
      exp: 'Kết hợp kiến thức trọng tâm ngắn gọn với bài tập củng cố ngay sau bài giảng tăng khả năng ghi nhớ vượt trội.',
    },
    {
      level: 'thong_hieu',
      topic: `Phân tích dạng bài ${subjectName}`,
      content: `Khi gặp câu hỏi mức Thông hiểu môn ${subjectName}, chiến lược xử lý hiệu quả nhất là gì?`,
      options: ['Xác định từ khóa trọng tâm và đối chiếu trực tiếp quy luật/công thức liên quan', 'Chọn ngẫu nhiên đáp án dài nhất', 'Bỏ qua dữ kiện điều kiện của đề', 'Không kiểm tra lại đơn vị hay ngữ cảnh'],
      ans: 0,
      exp: 'Phân tích từ khóa và điều kiện đề bài giúp tránh bẫy suy luận ở mức Thông hiểu.',
    },
    {
      level: 'van_dung',
      topic: `Vận dụng liên chương ${subjectName}`,
      content: `Đặc trưng của câu hỏi mức Vận dụng trong đề thi THPT môn ${subjectName} là gì?`,
      options: ['Kết hợp từ 2 đơn vị kiến thức trở lên để giải quyết tình huống mới', 'Chỉ hỏi lại nguyên văn một định nghĩa', 'Không liên quan đến chương trình THPT', 'Luôn chỉ có 1 bước suy luận trực tiếp'],
      ans: 0,
      exp: 'Câu Vận dụng yêu cầu kết nối kiến thức giữa các chuyên đề để xử lý bài toán thực tiễn hoặc tổng hợp.',
    },
    {
      level: 'van_dung_cao',
      topic: `Tối ưu điểm 9+ môn ${subjectName}`,
      content: `Để chinh phục nhóm câu Vận dụng cao (mục tiêu 9+ môn ${subjectName}), học sinh cần ưu tiên rèn kỹ năng nào?`,
      options: ['Phân tích bản chất sâu, nhận diện bẫy nâng cao và phân bổ thời gian làm đề hợp lý', 'Chỉ làm đi làm lại câu nhận biết', 'Bỏ qua bước kiểm chứng lại kết quả', 'Không phân tích lại các câu đã làm sai'],
      ans: 0,
      exp: 'Câu Vận dụng cao phân loại thí sinh ở tư duy bản chất, kỹ năng kiểm chứng và quản trị thời gian.',
    },
  ];

  const out: Question[] = [];
  for (let i = 0; i < needed; i++) {
    const t = templates[i % templates.length];
    out.push({
      id: `PLACE_FB_${subjectId}_${i + 1}`,
      subjectId,
      grade: 12,
      chapterId: `${subjectId.toUpperCase()}_CH1`,
      topic: t.topic,
      type: 'choice',
      level: t.level,
      content: t.content,
      options: t.options,
      correctOptionIndex: t.ans,
      explanation: t.exp,
      accessTier: 'free',
      status: 'published',
      points: 1,
    });
  }
  return out;
}

/** Tuyển chọn đúng 10 câu hỏi từ Dễ -> Khó (3 Nhận biết, 3 Thông hiểu, 2 Vận dụng, 2 Vận dụng cao). */
function assemblePlacement10(subjectId: string, subjectName: string, pool: Question[]): Question[] {
  const choicePool = pool.filter(
    q => q.subjectId === subjectId && q.type === 'choice' && Array.isArray(q.options) && q.options.length >= 2
  );

  const pickByLevel = (level: LevelKey, count: number, usedIds: Set<string>): Question[] => {
    const matching = choicePool.filter(q => q.level === level && !usedIds.has(q.id));
    const picked = matching.slice(0, count);
    picked.forEach(q => usedIds.add(q.id));
    return picked;
  };

  const used = new Set<string>();
  const selected: Question[] = [
    ...pickByLevel('nhan_biet', 3, used),
    ...pickByLevel('thong_hieu', 3, used),
    ...pickByLevel('van_dung', 2, used),
    ...pickByLevel('van_dung_cao', 2, used),
  ];

  // Bù thêm từ cùng môn nếu còn thiếu
  if (selected.length < 10) {
    for (const q of choicePool) {
      if (selected.length >= 10) break;
      if (!used.has(q.id)) {
        used.add(q.id);
        selected.push(q);
      }
    }
  }

  // Bù câu chuẩn dự phòng nếu môn chưa đủ 10 câu trắc nghiệm
  if (selected.length < 10) {
    selected.push(...buildFallbackQuestionsForSubject(subjectId, subjectName, 10 - selected.length));
  }

  const order: Record<string, number> = { nhan_biet: 1, thong_hieu: 2, van_dung: 3, van_dung_cao: 4 };
  return selected.slice(0, 10).sort((a, b) => (order[a.level] || 2) - (order[b.level] || 2));
}

export const PlacementAssessmentPanel: React.FC<PlacementAssessmentPanelProps> = ({
  userId,
  subjects,
  allQuestions,
  initialSubjectId,
  onCompleted,
  onClose,
}) => {
  const existingState = useMemo(() => loadUserPlacement(userId), [userId]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(initialSubjectId || subjects[0]?.id || 'toan');
  const [stage, setStage] = useState<'pick' | 'quiz' | 'result'>(initialSubjectId ? 'quiz' : 'pick');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<PlacementSubjectResult | null>(null);

  const selectedSubject = subjects.find(s => s.id === selectedSubjectId) || subjects[0];

  const mergedPool = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of LESSON_QUESTION_BANK) map.set(q.id, q);
    for (const q of allQuestions) map.set(q.id, q);
    return Array.from(map.values());
  }, [allQuestions]);

  const quizQuestions = useMemo(
    () => assemblePlacement10(selectedSubjectId, selectedSubject?.name || selectedSubjectId, mergedPool),
    [selectedSubjectId, selectedSubject?.name, mergedPool]
  );

  const answeredCount = Object.keys(answers).length;

  const handleStartSubject = (subId: string) => {
    setSelectedSubjectId(subId);
    setAnswers({});
    setResult(null);
    setStage('quiz');
  };

  const handleSubmitQuiz = () => {
    const breakdown: PlacementLevelBreakdown = {
      nhan_biet: { total: 0, correct: 0 },
      thong_hieu: { total: 0, correct: 0 },
      van_dung: { total: 0, correct: 0 },
      van_dung_cao: { total: 0, correct: 0 },
    };

    const topicStats: Record<string, { total: number; correct: number }> = {};
    let correctCount = 0;

    for (const q of quizQuestions) {
      const lvl: LevelKey =
        q.level === 'nhan_biet' || q.level === 'thong_hieu' || q.level === 'van_dung' || q.level === 'van_dung_cao'
          ? q.level
          : 'thong_hieu';
      breakdown[lvl].total += 1;

      const topic = q.topic || selectedSubject?.name || 'Chuyên đề THPT';
      if (!topicStats[topic]) topicStats[topic] = { total: 0, correct: 0 };
      topicStats[topic].total += 1;

      const isRight = answers[q.id] === q.correctOptionIndex;
      if (isRight) {
        correctCount += 1;
        breakdown[lvl].correct += 1;
        topicStats[topic].correct += 1;
      }
    }

    const score10 = Number(((correctCount / quizQuestions.length) * 10).toFixed(1));
    const abilityLevel: PlacementSubjectResult['abilityLevel'] =
      score10 >= 8.5 ? 'gioi' : score10 >= 6.5 ? 'kha' : score10 >= 4.5 ? 'trung_binh' : 'co_ban';

    const weakTopics = Object.entries(topicStats)
      .filter(([, s]) => s.correct / s.total < 0.6)
      .map(([t]) => t)
      .slice(0, 4);
    const strongTopics = Object.entries(topicStats)
      .filter(([, s]) => s.correct / s.total >= 0.75)
      .map(([t]) => t)
      .slice(0, 4);

    const subName = selectedSubject?.name || selectedSubjectId;
    const recommendedSteps =
      abilityLevel === 'co_ban'
        ? [
            `Giai đoạn 1 (Tuần 1-2): Học chắc video nền tảng và Kiến thức trọng tâm các chuyên đề yếu (${weakTopics.slice(0, 2).join(', ') || subName}).`,
            `Giai đoạn 2 (Tuần 3-4): Luyện bộ câu hỏi Nhận biết & Thông hiểu (tỷ lệ 70/30) đạt trên 80% độ chính xác.`,
            `Giai đoạn 3 (Tuần 5+): Làm đề thi thử chuẩn THPT và dùng Trợ lý AI giải thích từng lỗi sai.`,
          ]
        : abilityLevel === 'trung_binh'
          ? [
              `Giai đoạn 1 (Tuần 1-2): Lấp lỗ hổng các phần còn hổng (${weakTopics.slice(0, 2).join(', ') || 'Thông hiểu - Vận dụng'}).`,
              `Giai đoạn 2 (Tuần 3-4): Tăng tốc luyện bài tập Vận dụng theo từng bài giảng video.`,
              `Giai đoạn 3 (Tuần 5+): Thi thử bấm giờ 1 đề/tuần để tối ưu tốc độ làm bài.`,
            ]
          : [
              `Giai đoạn 1 (Tuần 1-2): Rà soát nhanh lỗi sai ở nhóm câu Vận dụng & Vận dụng cao.`,
              `Giai đoạn 2 (Tuần 3-4): Chuyên sâu bộ câu hỏi mở rộng 30% và đề thi thật các năm môn ${subName}.`,
              `Giai đoạn 3 (Tuần 5+): Tối ưu chiến thuật đạt 9+ cùng Trợ lý AI phân tích chi tiết từng câu phân loại.`,
            ];

    const aiRoadmapSummary = `Đánh giá đầu vào môn ${subName}: ${correctCount}/${quizQuestions.length} câu đúng (${score10}/10 điểm). AI đã tự động thiết lập lộ trình 3 giai đoạn phù hợp trình độ ${
      abilityLevel === 'gioi' ? 'Giỏi' : abilityLevel === 'kha' ? 'Khá' : abilityLevel === 'trung_binh' ? 'Trung bình' : 'Nền tảng'
    }.`;

    const payload: PlacementSubjectResult = {
      subjectId: selectedSubjectId,
      subjectName: subName,
      completedAt: new Date().toISOString(),
      totalQuestions: quizQuestions.length,
      correctCount,
      score10,
      abilityLevel,
      levelBreakdown: breakdown,
      weakTopics,
      strongTopics,
      aiRoadmapSummary,
      recommendedSteps,
    };

    savePlacementResult(userId, payload);
    setResult(payload);
    setStage('result');
    onCompleted?.(payload);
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
              ? 'Chọn Môn Làm Bài Đánh Giá 10 Câu (Dễ → Khó)'
              : stage === 'quiz'
                ? `Bài Đánh Giá 10 Câu — Môn ${selectedSubject?.name || ''}`
                : `Kết Quả & Lộ Trình AI — Môn ${result?.subjectName || ''}`}
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
          >
            Đóng
          </button>
        )}
      </div>

      {/* BƯỚC 1: CHỌN MÔN */}
      {stage === 'pick' && (
        <div className="space-y-4">
          <p className="text-slate-300 leading-relaxed">
            Chọn một môn bạn muốn AI đánh giá trình độ hiện tại (gồm <strong>10 câu hỏi từ Dễ → Trung bình → Khá → Khó</strong>).
            Sau này khi muốn thêm môn mới, bạn chỉ cần làm thêm bài 10 câu của môn đó để AI bổ sung lộ trình riêng.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {subjects.map(sub => {
              const done = existingState.subjects[sub.id];
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleStartSubject(sub.id)}
                  className="p-3.5 rounded-xl bg-[#0a0f25] hover:bg-indigo-600/20 border border-white/10 hover:border-cyan-400/60 text-left transition flex flex-col justify-between gap-2"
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
                    {done ? 'Bấm để làm lại & cập nhật lộ trình AI' : '10 câu • Nhận biết → Vận dụng cao'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* BƯỚC 2: LÀM BÀI 10 CÂU (KHÔNG Ô CUỘN MẤT CHỮ) */}
      {stage === 'quiz' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#0a0f25] border border-cyan-500/25">
            <span className="text-slate-200">
              Đã chọn: <strong className="text-cyan-300">{answeredCount}/{quizQuestions.length}</strong> câu
            </span>
            <button
              type="button"
              onClick={() => setStage('pick')}
              className="text-cyan-300 hover:underline font-semibold"
            >
              Đổi môn khác
            </button>
          </div>

          <div className="space-y-3.5">
            {quizQuestions.map((q, idx) => {
              const lvlKey: LevelKey =
                q.level === 'nhan_biet' || q.level === 'thong_hieu' || q.level === 'van_dung' || q.level === 'van_dung_cao'
                  ? q.level
                  : 'thong_hieu';
              const meta = LEVEL_META[lvlKey];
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
                    {(q.options || []).map((opt, optIdx) => {
                      const picked = answers[q.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => setAnswers(prev => ({ ...prev, [q.id]: optIdx }))}
                          className={`p-2.5 rounded-lg border text-left transition ${
                            picked
                              ? 'bg-indigo-600/35 border-cyan-400 text-white'
                              : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <RichLessonContent content={opt} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <span className="text-slate-400">
              {answeredCount < quizQuestions.length
                ? `Bạn còn ${quizQuestions.length - answeredCount} câu chưa chọn (vẫn có thể nộp ngay).`
                : 'Đã hoàn thành đủ 10/10 câu! Bấm Nộp bài để AI phân tích lộ trình.'}
            </span>
            <button
              type="button"
              onClick={handleSubmitQuiz}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold flex items-center gap-2 shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              <span>Nộp Bài & Tạo Lộ Trình AI</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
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
              <div className="text-[11px] text-slate-400">{result.correctCount}/{result.totalQuestions} câu đúng</div>
            </div>
          </div>

          {/* Phân tích 4 mức độ */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(Object.keys(LEVEL_META) as LevelKey[]).map(lvl => {
              const st = result.levelBreakdown[lvl];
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

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setStage('pick')}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-cyan-200 font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm bài đánh giá thêm môn khác</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1.5"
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
