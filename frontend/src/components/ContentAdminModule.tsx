import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { QtndDomainPanel } from './admin/QtndDomainPanel';
import { QtndGradingPanel } from './admin/QtndGradingPanel';
import { QtndFeedbackPanel } from './admin/QtndFeedbackPanel';
import { LessonCmsPanel } from './LessonCmsPanel';
import { RichLessonContent } from './common/RichLessonContent';
import { useApp } from '../context/AppContext';
import { aiApi, AIDraftQuestion, ServerRagDocument } from '../services/aiApi';
import {
  Exam,
  QuestionType,
  CognitiveLevel,
} from '../types';

export type ContentTab =
  | 'lessons'
  | 'questions'
  | 'exam_matrix'
  | 'grading'
  | 'rag'
  | 'feedback';

interface ContentAdminModuleProps {
  initialTab?: ContentTab;
}

export const ContentAdminModule: React.FC<ContentAdminModuleProps> = ({
  initialTab = 'lessons',
}) => {
  const {
    currentUser,
    subjects,
    questions,
    exams,
    ragDocs,
    addOrUpdateQuestion,
    addOrUpdateExam,
  } = useApp();

  const activeTab = initialTab;

  // Quick AI Exam Matrix Generator state
  const [matrixSubject, setMatrixSubject] = useState<string>('toan');
  const [matrixTitle, setMatrixTitle] = useState<string>(
    'Đề Thi Thử Chuẩn QĐ 764 — Sinh Tự Động 2026',
  );
  const [matrixDuration, setMatrixDuration] = useState<number>(90);
  const [mcqCount, setMcqCount] = useState<number>(12);
  const [trueFalseCount, setTrueFalseCount] = useState<number>(4);
  const [shortAnswerCount, setShortAnswerCount] = useState<number>(6);
  const [isGeneratingExam, setIsGeneratingExam] = useState<boolean>(false);

  // AI Draft Question Generation from RAG state
  const [serverRagDocs, setServerRagDocs] = useState<ServerRagDocument[]>([]);
  const [aiGenDocId, setAiGenDocId] = useState<string>('');
  const [aiGenFormat, setAiGenFormat] = useState<
    'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan' | 'mixed'
  >('mixed');
  const [aiGenLevel, setAiGenLevel] = useState<'biet' | 'hieu' | 'van_dung'>('hieu');
  const [aiGenCount, setAiGenCount] = useState<number>(3);
  const [isGeneratingDrafts, setIsGeneratingDrafts] = useState<boolean>(false);
  const [draftQuestions, setDraftQuestions] = useState<AIDraftQuestion[]>([]);
  const [cmsNotice, setCmsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser.id === 'guest' || activeTab !== 'exam_matrix') return;
    let active = true;
    void aiApi
      .listRagDocuments()
      .then((res) => {
        if (!active) return;
        const items = Array.isArray(res.items) ? res.items : [];
        setServerRagDocs(items);
        const firstApproved =
          items.find((d) => d.da_duyet && d.trang_thai === 'approved') || items[0];
        if (firstApproved) {
          setAiGenDocId((prev) => prev || firstApproved.ma_tai_lieu);
        }
      })
      .catch(() => {});

    void aiApi
      .listDraftQuestions()
      .then((res) => {
        if (active && Array.isArray(res.items)) setDraftQuestions(res.items);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [currentUser.id, activeTab]);

  const showToast = (msg: string) => {
    setCmsNotice(msg);
    setTimeout(() => {
      setCmsNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleGenerateExamByAI = async () => {
    setIsGeneratingExam(true);
    if (currentUser.id !== 'guest') {
      try {
        const res = await aiApi.generateExamMatrix({
          subjectId: matrixSubject,
          title: matrixTitle,
          loai_de: 'thi_thu',
          thoi_gian_phut: matrixDuration,
          mcqCount,
          trueFalseCount,
          shortAnswerCount,
        });
        const createdExam: Exam = {
          id: res.exam.ma_de,
          title: res.exam.tieu_de,
          code: res.exam.ma_de,
          subjectId: matrixSubject,
          grade: 12,
          year: 2026,
          durationMinutes: res.exam.thoi_gian_phut,
          maxScore: 10,
          accessTier: 'free',
          status: 'draft',
          isStandardTHPT: true,
          description: `Đề nháp AI ráp theo ma trận QĐ 764 (${res.matchedTotal}/${res.requestedTotal} câu từ ngân hàng đã duyệt).`,
          totalSubmissions: 0,
          parts: [],
        };
        addOrUpdateExam(createdExam);
        showToast(
          `Đã tạo đề NHÁP ${res.exam.ma_de} (${res.matchedTotal}/${res.requestedTotal} câu) trong PostgreSQL.`,
        );
        setIsGeneratingExam(false);
        return;
      } catch (e) {
        showToast(
          e instanceof Error ? e.message : 'Không tạo được đề theo ma trận từ máy chủ.',
        );
        setIsGeneratingExam(false);
        return;
      }
    }

    setTimeout(() => {
      const subQuestions = questions.filter((q) => q.subjectId === matrixSubject);
      const newExam: Exam = {
        id: `exam-ai-${Date.now()}`,
        title: matrixTitle,
        code: `AI-${Math.floor(100 + Math.random() * 900)}`,
        subjectId: matrixSubject,
        grade: 12,
        year: 2026,
        durationMinutes: matrixDuration,
        maxScore: 10,
        accessTier: 'free',
        status: 'draft',
        isStandardTHPT: true,
        description:
          'Đề thi nháp được tổng hợp dựa trên cấu trúc 3 phần QĐ 764 Bộ GD&ĐT.',
        totalSubmissions: 0,
        parts: [
          {
            id: 'p1',
            title: `Phần I: Trắc nghiệm 4 lựa chọn (${mcqCount} câu)`,
            description: 'Đúng 0.25đ/câu',
            questionIds: subQuestions
              .filter((q) => q.type === 'choice')
              .slice(0, mcqCount)
              .map((q) => q.id),
            maxScore: 3.0,
          },
          {
            id: 'p2',
            title: `Phần II: Đúng / Sai 4 ý (${trueFalseCount} câu)`,
            description: 'Điểm lũy tiến 0.1 - 0.25 - 0.5 - 1.0',
            questionIds: subQuestions
              .filter((q) => q.type === 'true_false')
              .slice(0, trueFalseCount)
              .map((q) => q.id),
            maxScore: 4.0,
          },
          {
            id: 'p3',
            title: `Phần III: Trả lời ngắn (${shortAnswerCount} câu)`,
            description: 'Đúng 0.5đ/câu',
            questionIds: subQuestions
              .filter((q) => q.type === 'short_answer')
              .slice(0, shortAnswerCount)
              .map((q) => q.id),
            maxScore: 3.0,
          },
        ],
      };
      addOrUpdateExam(newExam);
      setIsGeneratingExam(false);
      showToast('AI đã tổng hợp câu hỏi và tạo đề thi nháp thành công!');
    }, 500);
  };

  const handleGenerateDraftQuestions = async () => {
    const targetDocId =
      aiGenDocId || serverRagDocs[0]?.ma_tai_lieu || ragDocs[0]?.id || '';
    if (!targetDocId) {
      showToast('Chưa có tài liệu RAG nguồn. Hãy tải lên và duyệt một tài liệu RAG trước.');
      return;
    }
    if (currentUser.id === 'guest') {
      showToast('Chức năng AI sinh câu hỏi nháp cần đăng nhập tài khoản QTND và kết nối máy chủ.');
      return;
    }
    setIsGeneratingDrafts(true);
    try {
      const res = await aiApi.generateDraftQuestions({
        ma_tai_lieu: targetDocId,
        so_cau: aiGenCount,
        dinh_dang_cau: aiGenFormat,
        muc_do: aiGenLevel,
      });
      setDraftQuestions((prev) => [...res.questions, ...prev]);
      showToast(
        `AI đã sinh ${res.generatedCount} câu hỏi NHÁP (${res.engine}). Vui lòng kiểm tra phương án & đáp án trước khi duyệt!`,
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Không thể sinh câu hỏi nháp từ AI');
    } finally {
      setIsGeneratingDrafts(false);
    }
  };

  const handleApproveDraft = async (draft: AIDraftQuestion) => {
    try {
      await aiApi.approveDraftQuestion(draft.ma_cau_hoi);
      setDraftQuestions((prev) => prev.filter((d) => d.ma_cau_hoi !== draft.ma_cau_hoi));
      const mappedType: QuestionType =
        draft.dinh_dang_cau === 'dung_sai'
          ? 'true_false'
          : draft.dinh_dang_cau === 'tra_loi_ngan'
            ? 'short_answer'
            : 'choice';
      const mappedLevel: CognitiveLevel =
        draft.muc_do === 'biet'
          ? 'nhan_biet'
          : draft.muc_do === 'van_dung'
            ? 'van_dung'
            : 'thong_hieu';
      addOrUpdateQuestion({
        id: draft.ma_cau_hoi,
        subjectId: (draft.ma_mon || 'toan').toLowerCase(),
        grade: 12,
        chapterId: draft.ma_chu_de,
        topic: draft.ten_chu_de || draft.ma_chu_de,
        type: mappedType,
        level: mappedLevel,
        content: draft.noi_dung,
        options: Array.isArray(draft.du_lieu_cau_hoi?.phuong_an)
          ? draft.du_lieu_cau_hoi.phuong_an
          : undefined,
        correctOptionIndex:
          typeof draft.dap_an_dung?.index === 'number'
            ? draft.dap_an_dung.index
            : undefined,
        propositions: Array.isArray(draft.du_lieu_cau_hoi?.menh_de)
          ? draft.du_lieu_cau_hoi.menh_de.map((m: Record<string, unknown>) => ({
              id: String(m.id || ''),
              text: String(m.text || ''),
              isCorrect: Boolean(draft.dap_an_dung?.menh_de?.[String(m.id || '')]),
            }))
          : undefined,
        shortAnswerKey: draft.dap_an_dung?.gia_tri
          ? String(draft.dap_an_dung.gia_tri)
          : undefined,
        explanation: draft.loi_giai || 'Đã duyệt bởi QTND.',
        accessTier: 'free',
        status: 'published',
        points:
          mappedType === 'true_false' ? 1.0 : mappedType === 'short_answer' ? 0.5 : 0.25,
      });
      showToast(`Đã phê duyệt câu hỏi ${draft.ma_cau_hoi} vào ngân hàng chính thức!`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Lỗi phê duyệt câu hỏi nháp');
    }
  };

  const handleRejectDraft = async (questionId: string) => {
    try {
      await aiApi.rejectDraftQuestion(questionId);
      setDraftQuestions((prev) => prev.filter((d) => d.ma_cau_hoi !== questionId));
      showToast(`Đã từ chối và xóa câu hỏi nháp ${questionId}.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Lỗi xóa câu hỏi nháp');
    }
  };

  return (
    <section aria-label="Nội dung quản trị" className="qtnd-workspace space-y-6 pb-10">
      {cmsNotice && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-sm flex items-center justify-between"
        >
          <span>{cmsNotice}</span>
          <button
            type="button"
            onClick={() => setCmsNotice(null)}
            className="text-slate-400 hover:text-white text-xs ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* #21 · Soạn bài giảng, Cây chương mục & Kho tài nguyên CMS */}
      {activeTab === 'lessons' && <LessonCmsPanel />}

      {/* #22 · Ngân hàng đề & Câu hỏi chuẩn QĐ 764 (PostgreSQL) */}
      {activeTab === 'questions' && (
        <QtndDomainPanel key="questions" section="questions" />
      )}

      {/* #23 · Khuôn mẫu Ma trận đề thi & Công cụ AI Sinh đề / Sinh câu hỏi nháp */}
      {activeTab === 'exam_matrix' && (
        <div className="space-y-6">
          <QtndDomainPanel key="matrices" section="matrices" />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left Card: Quick AI Exam Generator per QĐ 764 */}
            <div className="qtnd-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-bold text-base sm:text-lg text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>Ráp Đề Thi Nhanh Bằng AI Theo Cấu Trúc QĐ 764</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Tự động chọn lọc câu hỏi đã duyệt từ ngân hàng PostgreSQL theo cấu trúc 3 phần chuẩn tốt nghiệp THPT (luôn tạo ở trạng thái Nháp để biên tập viên kiểm tra).
                </p>
              </div>

              <div className="space-y-3.5 text-sm">
                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Tên đề thi nháp</span>
                  <input
                    type="text"
                    value={matrixTitle}
                    onChange={(e) => setMatrixTitle(e.target.value)}
                    className="qtnd-input w-full"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="grid gap-1.5">
                    <span className="text-xs font-semibold text-slate-300">Môn thi</span>
                    <select
                      value={matrixSubject}
                      onChange={(e) => setMatrixSubject(e.target.value)}
                      className="qtnd-input w-full"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="grid gap-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      Thời lượng làm bài (phút)
                    </span>
                    <input
                      type="number"
                      min={15}
                      max={180}
                      value={matrixDuration}
                      onChange={(e) =>
                        setMatrixDuration(Math.max(15, Number(e.target.value) || 90))
                      }
                      className="qtnd-input w-full"
                    />
                  </label>
                </div>

                <div className="qtnd-subsurface p-3.5 space-y-2.5 text-xs">
                  <div className="font-semibold text-emerald-400">
                    Tùy chỉnh số lượng câu hỏi theo 3 phần (Tổng:{' '}
                    {mcqCount + trueFalseCount + shortAnswerCount} câu)
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="grid gap-1">
                      <span className="text-slate-400">Phần I (4 lựa chọn)</span>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={mcqCount}
                        onChange={(e) => setMcqCount(Math.max(0, Number(e.target.value) || 0))}
                        className="qtnd-input w-full"
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-slate-400">Phần II (Đúng/Sai)</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={trueFalseCount}
                        onChange={(e) =>
                          setTrueFalseCount(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="qtnd-input w-full"
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-slate-400">Phần III (Trả lời ngắn)</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={shortAnswerCount}
                        onChange={(e) =>
                          setShortAnswerCount(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="qtnd-input w-full"
                      />
                    </label>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleGenerateExamByAI()}
                  disabled={isGeneratingExam}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Sparkles className={`w-4 h-4 ${isGeneratingExam ? 'animate-spin' : ''}`} />
                  <span>
                    {isGeneratingExam ? 'AI đang tổng hợp đề thi…' : 'Sinh Đề Thi Nháp Bằng AI'}
                  </span>
                </button>
              </div>

              {exams.length > 0 && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-400">
                    Đề thi hiện có trong phiên làm việc ({exams.length})
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-2">
                    {exams.slice(0, 6).map((e) => (
                      <div
                        key={e.id}
                        className="qtnd-subsurface p-3 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{e.title}</div>
                          <div className="text-slate-400 inline-flex items-center gap-2 mt-0.5">
                            <span className="font-mono text-emerald-400">{e.code}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {e.durationMinutes} phút
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                            e.status === 'published'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {e.status === 'published' ? 'Đã xuất bản' : 'Bản nháp'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Card: AI Draft Question Generation & Full Review Queue */}
            <div className="qtnd-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-bold text-base sm:text-lg text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>AI Sinh Câu Hỏi Nháp Từ Kho Tri Thức RAG</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Câu hỏi do AI sinh ra luôn ở trạng thái <strong>Nháp chờ duyệt</strong>. Biên tập viên kiểm tra đầy đủ đề bài, phương án và đáp án trước khi xuất bản.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <label className="grid gap-1.5 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Tài liệu RAG nguồn đã duyệt
                  </span>
                  <select
                    value={aiGenDocId}
                    onChange={(e) => setAiGenDocId(e.target.value)}
                    className="qtnd-input w-full"
                  >
                    {(serverRagDocs.length > 0
                      ? serverRagDocs.map((d) => ({
                          id: d.ma_tai_lieu,
                          title: d.ten_tai_lieu,
                        }))
                      : ragDocs.map((d) => ({ id: d.id, title: d.title }))
                    ).map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">
                    Dạng thức câu hỏi (QĐ 764)
                  </span>
                  <select
                    value={aiGenFormat}
                    onChange={(e) => setAiGenFormat(e.target.value as typeof aiGenFormat)}
                    className="qtnd-input w-full"
                  >
                    <option value="mixed">Hỗn hợp cả 3 dạng thức</option>
                    <option value="nhieu_lua_chon">Phần I: Nhiều lựa chọn</option>
                    <option value="dung_sai">Phần II: Đúng / Sai 4 ý</option>
                    <option value="tra_loi_ngan">Phần III: Trả lời ngắn</option>
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Mức độ tư duy</span>
                  <select
                    value={aiGenLevel}
                    onChange={(e) => setAiGenLevel(e.target.value as typeof aiGenLevel)}
                    className="qtnd-input w-full"
                  >
                    <option value="biet">Nhận biết</option>
                    <option value="hieu">Thông hiểu</option>
                    <option value="van_dung">Vận dụng / Vận dụng cao</option>
                  </select>
                </label>

                <label className="grid gap-1.5 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Số lượng câu sinh nháp (1 – 20 câu)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={aiGenCount}
                    onChange={(e) =>
                      setAiGenCount(Math.max(1, Math.min(20, Number(e.target.value) || 3)))
                    }
                    className="qtnd-input w-full"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => void handleGenerateDraftQuestions()}
                disabled={isGeneratingDrafts}
                className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Sparkles className={`w-4 h-4 ${isGeneratingDrafts ? 'animate-spin' : ''}`} />
                <span>
                  {isGeneratingDrafts
                    ? 'AI đang sinh câu hỏi nháp…'
                    : 'Sinh Câu Hỏi Nháp Bằng AI'}
                </span>
              </button>

              {/* Full-Context Draft Review Queue (Shows Options, Answer & KaTeX) */}
              {draftQuestions.length > 0 && (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pt-3 border-t border-slate-800">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Hàng chờ kiểm duyệt ({draftQuestions.length} câu nháp)
                  </div>

                  {draftQuestions.map((dq) => {
                    const mcqOpts: string[] = Array.isArray(dq.du_lieu_cau_hoi?.phuong_an)
                      ? dq.du_lieu_cau_hoi.phuong_an
                      : [];
                    const correctIdx =
                      typeof dq.dap_an_dung?.index === 'number' ? dq.dap_an_dung.index : -1;
                    const tfProps: Array<{ id: string; text: string }> = Array.isArray(
                      dq.du_lieu_cau_hoi?.menh_de,
                    )
                      ? dq.du_lieu_cau_hoi.menh_de
                      : [];
                    const shortAns = dq.dap_an_dung?.gia_tri;

                    return (
                      <div
                        key={dq.ma_cau_hoi}
                        className="qtnd-subsurface p-3.5 text-xs sm:text-sm space-y-2.5 border border-amber-500/25"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs text-cyan-300 font-semibold">
                            {dq.dinh_dang_cau} · {dq.muc_do}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleApproveDraft(dq)}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Phê duyệt</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRejectDraft(dq.ma_cau_hoi)}
                              className="px-2.5 py-1 rounded-md bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/30 text-rose-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Từ chối</span>
                            </button>
                          </div>
                        </div>

                        <div className="text-white">
                          <RichLessonContent content={dq.noi_dung} />
                        </div>

                        {mcqOpts.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                            {mcqOpts.map((opt, idx) => (
                              <div
                                key={idx}
                                className={`px-2.5 py-1.5 rounded border ${
                                  idx === correctIdx
                                    ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200 font-semibold'
                                    : 'border-slate-800 text-slate-300'
                                }`}
                              >
                                {['A', 'B', 'C', 'D'][idx]}.{' '}
                                <RichLessonContent content={opt} mode="inline" />
                              </div>
                            ))}
                          </div>
                        )}

                        {tfProps.length > 0 && (
                          <div className="space-y-1 text-xs">
                            {tfProps.map((m) => {
                              const isTrue = Boolean(dq.dap_an_dung?.menh_de?.[m.id]);
                              return (
                                <div
                                  key={m.id}
                                  className="px-2.5 py-1.5 rounded border border-slate-800 flex items-center justify-between gap-2"
                                >
                                  <span>
                                    <strong>{m.id})</strong>{' '}
                                    <RichLessonContent content={m.text} mode="inline" />
                                  </span>
                                  <span
                                    className={`font-bold shrink-0 ${
                                      isTrue ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {isTrue ? 'ĐÚNG' : 'SAI'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {shortAns !== undefined && (
                          <div className="text-xs font-semibold text-emerald-300">
                            Đáp án trả lời ngắn: <span className="font-mono">{String(shortAns)}</span>
                          </div>
                        )}

                        {dq.loi_giai && (
                          <div className="pt-2 border-t border-slate-800 text-xs text-slate-300">
                            <span className="font-semibold text-slate-400 block mb-0.5">
                              Lời giải chi tiết:
                            </span>
                            <RichLessonContent content={dq.loi_giai} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* #24 · Phúc khảo & Chấm lại bài thi (PostgreSQL /api/grading/*) */}
      {activeTab === 'grading' && <QtndGradingPanel />}

      {/* #25 · Kho tri thức RAG & Lập chỉ mục Vector (PostgreSQL /api/ai/rag/*) */}
      {activeTab === 'rag' && <QtndDomainPanel key="rag" section="rag" />}

      {/* #26 · Hộp thư Phản hồi & Chất lượng nội dung (PostgreSQL /api/feedback/*) */}
      {activeTab === 'feedback' && <QtndFeedbackPanel />}
    </section>
  );
};
