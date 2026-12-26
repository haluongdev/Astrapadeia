import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  Pencil,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { QtndDomainPanel } from './admin/QtndDomainPanel';
import { QtndGradingPanel } from './admin/QtndGradingPanel';
import { QtndFeedbackPanel } from './admin/QtndFeedbackPanel';
import { AiObservabilityPanel } from './admin/AiObservabilityPanel';
import { QtndAiDraftEditModal } from './admin/qtnd/QtndAiDraftEditModal';
import { QtndExamManagerPanel } from './admin/qtnd/QtndExamManagerPanel';
import {
  EXAM_TYPE_LABELS,
  FORMAT_LABELS,
  getQd764Preset,
  LEVEL_LABELS,
  TIER_LABELS,
  TIER_OPTIONS,
} from './admin/qtnd/qtndTypes';
import { LessonCmsPanel } from './LessonCmsPanel';
import { RichLessonContent } from './common/RichLessonContent';
import { useApp } from '../context/AppContext';
import {
  aiApi,
  type AIDraftQuestion,
  type QuickMatrixAvailabilityResponse,
  type ServerRagDocument,
} from '../services/aiApi';
import { ApiError, formatApiError } from '../services/http/apiClient';
import { lessonCms, type CmsCatalog } from '../services/lessonCmsApi';
import { qtndApi, type AccessTier, type QtndBankRow } from '../services/qtndApi';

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

interface ShortageRow {
  part?: string;
  format?: string;
  required?: number;
  available?: number;
  shortBy?: number;
}

const PART_SHORT_LABELS: Record<string, string> = {
  phan_I: 'Phần I · Nhiều lựa chọn',
  phan_II: 'Phần II · Đúng / Sai',
  phan_III: 'Phần III · Trả lời ngắn',
};

const SELECTED_RAG_STORAGE_KEY = 'qtnd_selected_ai_rag_doc';

export const ContentAdminModule: React.FC<ContentAdminModuleProps> = ({
  initialTab = 'lessons',
}) => {
  const { currentUser, navigateTo } = useApp();

  const activeTab = initialTab;

  // Shared curriculum & active banks catalog
  const [catalog, setCatalog] = useState<CmsCatalog | null>(null);
  const [activeBanks, setActiveBanks] = useState<QtndBankRow[]>([]);

  // Quick QĐ 764 Exam Assembly state
  const [matrixSubject, setMatrixSubject] = useState<string>('TOAN');
  const [matrixTitle, setMatrixTitle] = useState<string>(
    'Đề Thi Thử Chuẩn QĐ 764 — Môn Toán',
  );
  const [matrixExamType, setMatrixExamType] = useState<
    'thi_thu' | 'luyen_de' | 'chuyen_de' | 'kiem_tra_dau_vao'
  >('thi_thu');
  const [matrixTier, setMatrixTier] = useState<AccessTier>('free');
  const [matrixDuration, setMatrixDuration] = useState<number>(90);
  const [mcqCount, setMcqCount] = useState<number>(12);
  const [trueFalseCount, setTrueFalseCount] = useState<number>(4);
  const [shortAnswerCount, setShortAnswerCount] = useState<number>(6);
  const [isGeneratingExam, setIsGeneratingExam] = useState<boolean>(false);
  const [availability, setAvailability] = useState<QuickMatrixAvailabilityResponse | null>(null);
  const [loadingAvailability, setLoadingAvailability] = useState<boolean>(false);
  const [quickShortages, setQuickShortages] = useState<ShortageRow[]>([]);
  const [quickError, setQuickError] = useState<string>('');

  // Real Exams Manager refresh & highlight state
  const [examRefreshTick, setExamRefreshTick] = useState<number>(0);
  const [highlightExamId, setHighlightExamId] = useState<string | null>(null);

  // AI Draft Question Generation from RAG state
  const [serverRagDocs, setServerRagDocs] = useState<ServerRagDocument[]>([]);
  const [aiGenDocId, setAiGenDocId] = useState<string>('');
  const [aiGenBankId, setAiGenBankId] = useState<string>('');
  const [aiGenTier, setAiGenTier] = useState<AccessTier>('free');
  const [aiGenFormat, setAiGenFormat] = useState<
    'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan' | 'mixed'
  >('mixed');
  const [aiGenLevel, setAiGenLevel] = useState<'biet' | 'hieu' | 'van_dung'>('hieu');
  const [aiGenCount, setAiGenCount] = useState<number>(3);
  const [isGeneratingDrafts, setIsGeneratingDrafts] = useState<boolean>(false);
  const [draftQuestions, setDraftQuestions] = useState<AIDraftQuestion[]>([]);
  const [editingDraft, setEditingDraft] = useState<AIDraftQuestion | null>(null);
  const [cmsNotice, setCmsNotice] = useState<string | null>(null);
  const [ragSubTab, setRagSubTab] = useState<'docs' | 'observability'>('docs');

  const showToast = (msg: string) => {
    setCmsNotice(msg);
    setTimeout(() => {
      setCmsNotice((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  // Load catalog, banks, RAG docs, and AI draft queue on exam_matrix tab
  useEffect(() => {
    if (currentUser.id === 'guest' || activeTab !== 'exam_matrix') return;
    let active = true;

    void lessonCms
      .catalog()
      .then((cat) => {
        if (active) setCatalog(cat);
      })
      .catch(() => {});

    void qtndApi
      .listBanks({ status: 'active' })
      .then((res) => {
        if (active && Array.isArray(res.items)) setActiveBanks(res.items);
      })
      .catch(() => {});

    void aiApi
      .listRagDocuments()
      .then((res) => {
        if (!active) return;
        const items = Array.isArray(res.items) ? res.items : [];
        setServerRagDocs(items);
        const approved = items.filter((d) => d.da_duyet && d.trang_thai === 'approved');
        const preselected = sessionStorage.getItem(SELECTED_RAG_STORAGE_KEY);
        if (preselected && approved.some((d) => d.ma_tai_lieu === preselected)) {
          setAiGenDocId(preselected);
          sessionStorage.removeItem(SELECTED_RAG_STORAGE_KEY);
        } else if (approved[0]) {
          setAiGenDocId((prev) =>
            approved.some((d) => d.ma_tai_lieu === prev) ? prev : approved[0].ma_tai_lieu,
          );
        } else {
          setAiGenDocId('');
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

  // Fetch live question availability whenever Subject or Tier changes
  useEffect(() => {
    if (currentUser.id === 'guest' || activeTab !== 'exam_matrix') return;
    let active = true;
    setLoadingAvailability(true);
    void aiApi
      .getExamAvailability(matrixSubject, matrixTier)
      .then((res) => {
        if (active) setAvailability(res);
      })
      .catch(() => {
        if (active) setAvailability(null);
      })
      .finally(() => {
        if (active) setLoadingAvailability(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser.id, activeTab, matrixSubject, matrixTier, draftQuestions.length]);

  const handleSubjectChange = (nextSubject: string) => {
    setMatrixSubject(nextSubject);
    setQuickShortages([]);
    setQuickError('');
    const preset = getQd764Preset(nextSubject);
    setMatrixDuration(preset.duration);
    setMcqCount(preset.mcqCount);
    setTrueFalseCount(preset.trueFalseCount);
    setShortAnswerCount(preset.shortAnswerCount);
    const subjName =
      catalog?.subjects?.find((s) => s.ma_mon === nextSubject)?.ten_mon || nextSubject;
    setMatrixTitle(`Đề Thi Thử Chuẩn QĐ 764 — ${subjName}`);
  };

  const presetForCurrent = getQd764Preset(matrixSubject);
  const computedScoreCents =
    mcqCount * 25 + trueFalseCount * 100 + shortAnswerCount * presetForCurrent.shortAnswerPointCents;
  const isMockExamScoreValid = matrixExamType !== 'thi_thu' || computedScoreCents === 1000;

  const availP1 = availability?.available?.phan_I ?? null;
  const availP2 = availability?.available?.phan_II ?? null;
  const availP3 = availability?.available?.phan_III ?? null;

  const handleGenerateQuickExam = async () => {
    setQuickError('');
    setQuickShortages([]);
    if (currentUser.id === 'guest') {
      showToast('Chức năng ráp đề thi cần đăng nhập tài khoản quản trị nội dung.');
      return;
    }
    setIsGeneratingExam(true);
    try {
      const res = await aiApi.generateExamMatrix({
        subjectId: matrixSubject,
        title: matrixTitle.trim(),
        loai_de: matrixExamType,
        thoi_gian_phut: matrixDuration,
        tier: matrixTier,
        mcqCount,
        trueFalseCount,
        shortAnswerCount,
      });
      setExamRefreshTick((v) => v + 1);
      setHighlightExamId(res.exam.ma_de);
      showToast(
        `Đã ráp xong đề nháp "${res.exam.tieu_de}" (${res.matchedTotal} câu hỏi). Kiểm tra chi tiết và xuất bản ở danh sách Đề thi bên dưới.`,
      );
    } catch (e) {
      if (e instanceof ApiError && e.code === 'MATRIX_SHORTAGE' && e.details) {
        const det = e.details as { criteria?: ShortageRow[] };
        if (Array.isArray(det.criteria)) {
          setQuickShortages(det.criteria);
        }
      }
      setQuickError(formatApiError(e, 'Không thể ráp đề thi theo cấu trúc đã chọn.'));
    } finally {
      setIsGeneratingExam(false);
    }
  };

  const approvedRagDocs = serverRagDocs.filter((d) => d.da_duyet && d.trang_thai === 'approved');
  const selectedRagDoc = approvedRagDocs.find((d) => d.ma_tai_lieu === aiGenDocId) || null;
  const matchingBanksForRag = activeBanks.filter(
    (b) => !selectedRagDoc?.ma_mon || b.ma_mon === selectedRagDoc.ma_mon,
  );

  const handleGenerateDraftQuestions = async () => {
    if (!aiGenDocId) {
      showToast('Chưa có tài liệu RAG đã duyệt. Hãy phê duyệt ít nhất một tài liệu ở mục Tài liệu RAG trước.');
      return;
    }
    if (currentUser.id === 'guest') {
      showToast('Chức năng AI sinh câu hỏi nháp cần đăng nhập tài khoản quản trị nội dung.');
      return;
    }
    setIsGeneratingDrafts(true);
    try {
      const res = await aiApi.generateDraftQuestions({
        ma_tai_lieu: aiGenDocId,
        so_cau: aiGenCount,
        dinh_dang_cau: aiGenFormat,
        muc_do: aiGenLevel,
        bankId: aiGenBankId || undefined,
        tier: aiGenTier,
      });
      // Reload full queue so metadata (bank name, topic name, source title) is complete
      const fresh = await aiApi.listDraftQuestions();
      setDraftQuestions(Array.isArray(fresh.items) ? fresh.items : [...res.questions, ...draftQuestions]);
      showToast(
        `AI đã sinh ${res.generatedCount} câu hỏi nháp mới. Vui lòng kiểm tra, chỉnh sửa nếu cần và phê duyệt vào ngân hàng chính thức.`,
      );
    } catch (e) {
      showToast(formatApiError(e, 'Không thể sinh câu hỏi nháp từ AI.'));
    } finally {
      setIsGeneratingDrafts(false);
    }
  };

  const handleSaveEditedDraft = async (
    questionId: string,
    payload: {
      bankId?: string | null;
      topicId: string;
      content: string;
      format: 'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan';
      level: 'biet' | 'hieu' | 'van_dung';
      options?: string[];
      answer: number | boolean[] | string;
      unit?: string;
      tolerance?: number | null;
      explanation: string;
      tier: AccessTier;
    },
    approveAfter: boolean,
  ) => {
    await aiApi.updateDraftQuestion(questionId, payload);
    if (approveAfter) {
      await aiApi.approveDraftQuestion(questionId, {
        bankId: payload.bankId,
        topicId: payload.topicId,
        tier: payload.tier,
      });
      setDraftQuestions((prev) => prev.filter((d) => d.ma_cau_hoi !== questionId));
      showToast('Đã lưu chỉnh sửa và phê duyệt câu hỏi vào ngân hàng chính thức.');
    } else {
      const fresh = await aiApi.listDraftQuestions();
      if (Array.isArray(fresh.items)) setDraftQuestions(fresh.items);
      showToast('Đã lưu chỉnh sửa câu hỏi nháp AI.');
    }
  };

  const handleApproveDraft = async (draft: AIDraftQuestion) => {
    try {
      await aiApi.approveDraftQuestion(draft.ma_cau_hoi);
      setDraftQuestions((prev) => prev.filter((d) => d.ma_cau_hoi !== draft.ma_cau_hoi));
      showToast('Đã phê duyệt câu hỏi vào ngân hàng chính thức.');
    } catch (e) {
      showToast(formatApiError(e, 'Không thể phê duyệt câu hỏi nháp. Hãy mở Chỉnh sửa để kiểm tra đầy đủ đáp án và lời giải.'));
    }
  };

  const handleRejectDraft = async (questionId: string) => {
    try {
      await aiApi.rejectDraftQuestion(questionId);
      setDraftQuestions((prev) => prev.filter((d) => d.ma_cau_hoi !== questionId));
      showToast('Đã từ chối và xóa câu hỏi nháp AI.');
    } catch (e) {
      showToast(formatApiError(e, 'Không thể xóa câu hỏi nháp AI.'));
    }
  };

  const handleJumpFromRagToAi = (docId: string) => {
    sessionStorage.setItem(SELECTED_RAG_STORAGE_KEY, docId);
    setAiGenDocId(docId);
    navigateTo('cms-matrix');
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

      {/* #21 · Soạn bài giảng, Cây chương mục & Kho tài nguyên */}
      {activeTab === 'lessons' && <LessonCmsPanel />}

      {/* #22 · Ngân hàng đề & Câu hỏi chuẩn QĐ 764 */}
      {activeTab === 'questions' && (
        <QtndDomainPanel key="questions" section="questions" />
      )}

      {/* #23 · Khuôn mẫu Ma trận, Ráp đề nhanh QĐ 764, AI RAG & Quản lý Đề thi */}
      {activeTab === 'exam_matrix' && (
        <div className="space-y-6">
          <QtndDomainPanel
            key="matrices"
            section="matrices"
            onExamGenerated={(examId) => {
              setExamRefreshTick((v) => v + 1);
              setHighlightExamId(examId);
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left Card: Quick QĐ 764 Exam Assembly */}
            <div className="qtnd-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-bold text-base sm:text-lg text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-400" />
                  <span>Ráp Đề Thi Nhanh Theo Cấu Trúc QĐ 764</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Bốc ngẫu nhiên câu hỏi đã duyệt từ Ngân hàng câu hỏi theo cấu trúc 3 phần chuẩn tốt nghiệp THPT. Nếu kho chưa đủ câu, hệ thống sẽ báo rõ phần thiếu thay vì tạo đề thiếu.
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
                      onChange={(e) => handleSubjectChange(e.target.value)}
                      className="qtnd-input w-full"
                    >
                      {(catalog?.subjects ?? []).length > 0 ? (
                        (catalog?.subjects ?? []).map((s) => (
                          <option key={s.ma_mon} value={s.ma_mon}>
                            {s.ten_mon}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="TOAN">Toán học</option>
                          <option value="VAT_LI">Vật lí</option>
                          <option value="HOA_HOC">Hóa học</option>
                          <option value="SINH_HOC">Sinh học</option>
                          <option value="LICH_SU">Lịch sử</option>
                          <option value="DIA_LI">Địa lí</option>
                          <option value="TIENG_ANH">Tiếng Anh</option>
                        </>
                      )}
                    </select>
                  </label>

                  <label className="grid gap-1.5">
                    <span className="text-xs font-semibold text-slate-300">Gói truy cập đề thi</span>
                    <select
                      value={matrixTier}
                      onChange={(e) => {
                        setMatrixTier(e.target.value as AccessTier);
                        setQuickShortages([]);
                        setQuickError('');
                      }}
                      className="qtnd-input w-full"
                    >
                      {TIER_OPTIONS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="grid gap-1.5">
                    <span className="text-xs font-semibold text-slate-300">Loại đề thi</span>
                    <select
                      value={matrixExamType}
                      onChange={(e) => setMatrixExamType(e.target.value as typeof matrixExamType)}
                      className="qtnd-input w-full"
                    >
                      {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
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
                        setMatrixDuration(Math.max(15, Number(e.target.value) || presetForCurrent.duration))
                      }
                      className="qtnd-input w-full"
                    />
                  </label>
                </div>

                {/* Live Availability & 3-part Counts */}
                <div className="qtnd-subsurface p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-emerald-400">
                      Cấu trúc 3 phần QĐ 764 (Tổng: {mcqCount + trueFalseCount + shortAnswerCount} câu ·{' '}
                      <span className={isMockExamScoreValid ? 'text-emerald-300' : 'text-amber-300'}>
                        {(computedScoreCents / 100).toFixed(2)} điểm
                      </span>
                      )
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSubjectChange(matrixSubject)}
                      className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                    >
                      Đặt lại chuẩn môn ({presetForCurrent.mcqCount}/{presetForCurrent.trueFalseCount}/{presetForCurrent.shortAnswerCount})
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="grid gap-1">
                      <span className="text-slate-300 font-medium">Phần I (4 lựa chọn)</span>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={mcqCount}
                        onChange={(e) => setMcqCount(Math.max(0, Math.min(40, Number(e.target.value) || 0)))}
                        className="qtnd-input w-full"
                      />
                      <span
                        className={`text-[11px] font-medium ${
                          availP1 === null
                            ? 'text-slate-400'
                            : availP1 >= mcqCount
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                        }`}
                      >
                        {loadingAvailability
                          ? 'Đang kiểm tra kho…'
                          : availP1 === null
                            ? '—'
                            : `Khả dụng: ${availP1} câu`}
                      </span>
                    </label>

                    <label className="grid gap-1">
                      <span className="text-slate-300 font-medium">Phần II (Đúng/Sai)</span>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={trueFalseCount}
                        onChange={(e) =>
                          setTrueFalseCount(Math.max(0, Math.min(12, Number(e.target.value) || 0)))
                        }
                        className="qtnd-input w-full"
                      />
                      <span
                        className={`text-[11px] font-medium ${
                          availP2 === null
                            ? 'text-slate-400'
                            : availP2 >= trueFalseCount
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                        }`}
                      >
                        {loadingAvailability
                          ? 'Đang kiểm tra kho…'
                          : availP2 === null
                            ? '—'
                            : `Khả dụng: ${availP2} câu`}
                      </span>
                    </label>

                    <label className="grid gap-1">
                      <span className="text-slate-300 font-medium">Phần III (Trả lời ngắn)</span>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={shortAnswerCount}
                        onChange={(e) =>
                          setShortAnswerCount(Math.max(0, Math.min(12, Number(e.target.value) || 0)))
                        }
                        className="qtnd-input w-full"
                      />
                      <span
                        className={`text-[11px] font-medium ${
                          availP3 === null
                            ? 'text-slate-400'
                            : availP3 >= shortAnswerCount
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                        }`}
                      >
                        {loadingAvailability
                          ? 'Đang kiểm tra kho…'
                          : availP3 === null
                            ? '—'
                            : `Khả dụng: ${availP3} câu`}
                      </span>
                    </label>
                  </div>

                  {!isMockExamScoreValid && (
                    <p className="text-amber-300 text-[11px]">
                      Lưu ý: Đề Thi thử chuẩn QĐ 764 yêu cầu tổng điểm đúng bằng 10.00 điểm (hiện tại là {(computedScoreCents / 100).toFixed(2)} điểm). Hãy đặt lại chuẩn môn hoặc chọn loại "Đề luyện tập".
                    </p>
                  )}
                </div>

                {quickError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-xs text-rose-200 space-y-2"
                  >
                    <div className="flex items-start gap-2 font-medium">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{quickError}</span>
                    </div>
                    {quickShortages.length > 0 && (
                      <ul className="list-disc pl-5 space-y-0.5 text-amber-200">
                        {quickShortages.map((sh, idx) => (
                          <li key={idx}>
                            {PART_SHORT_LABELS[sh.part ?? ''] || FORMAT_LABELS[sh.format ?? ''] || sh.format}: cần{' '}
                            <strong>{sh.required}</strong> câu, hiện có{' '}
                            <strong className="text-rose-300">{sh.available}</strong> câu (thiếu{' '}
                            {sh.shortBy ?? Math.max(0, (sh.required ?? 0) - (sh.available ?? 0))} câu).
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleGenerateQuickExam()}
                  disabled={isGeneratingExam || !isMockExamScoreValid || !matrixTitle.trim()}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Layers className={`w-4 h-4 ${isGeneratingExam ? 'animate-pulse' : ''}`} />
                  <span>
                    {isGeneratingExam ? 'Đang ráp đề thi nháp…' : 'Ráp Đề Thi Nhanh QĐ 764'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Card: AI Draft Question Generation & Full Review Queue */}
            <div className="qtnd-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-bold text-base sm:text-lg text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>AI Sinh Câu Hỏi Nháp Từ Kho Tri Thức RAG</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Câu hỏi do AI sinh ra luôn ở trạng thái <strong>Nháp chờ duyệt</strong>, tách biệt với câu hỏi giáo viên tự soạn. Bạn có thể chỉnh sửa đầy đủ trước khi phê duyệt vào ngân hàng.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <label className="grid gap-1.5 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Tài liệu tri thức RAG đã phê duyệt ({approvedRagDocs.length} tài liệu)
                  </span>
                  <select
                    value={aiGenDocId}
                    onChange={(e) => {
                      setAiGenDocId(e.target.value);
                      setAiGenBankId('');
                    }}
                    className="qtnd-input w-full"
                    disabled={approvedRagDocs.length === 0}
                  >
                    {approvedRagDocs.length === 0 ? (
                      <option value="">Chưa có tài liệu RAG nào được phê duyệt</option>
                    ) : (
                      approvedRagDocs.map((doc) => (
                        <option key={doc.ma_tai_lieu} value={doc.ma_tai_lieu}>
                          {doc.ten_tai_lieu}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">
                    Ngân hàng câu hỏi đích (tùy chọn)
                  </span>
                  <select
                    value={aiGenBankId}
                    onChange={(e) => setAiGenBankId(e.target.value)}
                    className="qtnd-input w-full"
                  >
                    <option value="">Tự động chọn theo môn học</option>
                    {matchingBanksForRag.map((b) => (
                      <option key={b.ma_ngan_hang} value={b.ma_ngan_hang}>
                        {b.ten_ngan_hang}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Gói truy cập câu hỏi</span>
                  <select
                    value={aiGenTier}
                    onChange={(e) => setAiGenTier(e.target.value as AccessTier)}
                    className="qtnd-input w-full"
                  >
                    {TIER_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.shortLabel}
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
                    <option value="nhieu_lua_chon">Phần I · Nhiều lựa chọn</option>
                    <option value="dung_sai">Phần II · Đúng / Sai 4 ý</option>
                    <option value="tra_loi_ngan">Phần III · Trả lời ngắn</option>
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
                disabled={isGeneratingDrafts || approvedRagDocs.length === 0}
                className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Sparkles className={`w-4 h-4 ${isGeneratingDrafts ? 'animate-spin' : ''}`} />
                <span>
                  {isGeneratingDrafts
                    ? 'AI đang sinh câu hỏi nháp…'
                    : 'Sinh Câu Hỏi Nháp Từ Tài Liệu RAG'}
                </span>
              </button>

              {/* Full-Context Draft Review Queue (AI Drafts ONLY, Vietnamese labels, Edit + Approve + Reject) */}
              {draftQuestions.length > 0 && (
                <div className="space-y-3 max-h-[460px] overflow-y-auto pt-3 border-t border-slate-800">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Hàng chờ kiểm duyệt câu hỏi AI ({draftQuestions.length} câu nháp)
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
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-200 font-semibold border border-cyan-500/30">
                              {FORMAT_LABELS[dq.dinh_dang_cau] || dq.dinh_dang_cau}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-medium">
                              {LEVEL_LABELS[dq.muc_do] || dq.muc_do}
                            </span>
                            {dq.muc_truy_cap && (
                              <span className="px-2 py-0.5 rounded border border-slate-700 text-slate-300">
                                {TIER_LABELS[dq.muc_truy_cap] || dq.muc_truy_cap}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingDraft(dq)}
                              className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-cyan-500/60 text-slate-200 hover:text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Chỉnh sửa</span>
                            </button>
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

                        {(dq.ten_ngan_hang || dq.ten_chu_de || dq.ten_tai_lieu) && (
                          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                            {dq.ten_chu_de && <span>Chủ đề: {dq.ten_chu_de}</span>}
                            {dq.ten_ngan_hang && (
                              <>
                                <span>·</span>
                                <span>Ngân hàng: {dq.ten_ngan_hang}</span>
                              </>
                            )}
                            {dq.ten_tai_lieu && (
                              <>
                                <span>·</span>
                                <span>Nguồn: {dq.ten_tai_lieu}</span>
                              </>
                            )}
                          </div>
                        )}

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
                            Đáp án trả lời ngắn: <span>{String(shortAns)}</span>
                          </div>
                        )}

                        {dq.loi_giai ? (
                          <div className="pt-2 border-t border-slate-800 text-xs text-slate-300">
                            <span className="font-semibold text-slate-400 block mb-0.5">
                              Lời giải chi tiết:
                            </span>
                            <RichLessonContent content={dq.loi_giai} />
                          </div>
                        ) : (
                          <div className="pt-2 border-t border-slate-800 text-xs text-amber-300">
                            Chưa có lời giải chi tiết — vui lòng bấm Chỉnh sửa để bổ sung trước khi phê duyệt.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Real Exam Management Panel (View 3 parts, Edit, Publish, Archive) */}
          <QtndExamManagerPanel
            catalog={catalog}
            refreshSignal={examRefreshTick}
            highlightExamId={highlightExamId}
            onHighlightCleared={() => setHighlightExamId(null)}
            onNotify={showToast}
          />
        </div>
      )}

      {/* #24 · Phúc khảo & Chấm lại bài thi */}
      {activeTab === 'grading' && <QtndGradingPanel />}

      {/* #25 · Kho tri thức RAG & Quan sát sức khỏe RAG (Chế độ chỉ đọc cho QTND) */}
      {activeTab === 'rag' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 bg-[#0b1120] p-1.5 rounded-xl border border-slate-800 w-fit">
            <button
              type="button"
              onClick={() => setRagSubTab('docs')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                ragSubTab === 'docs'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Kho tài liệu RAG &amp; Lập chỉ mục
            </button>
            <button
              type="button"
              onClick={() => setRagSubTab('observability')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                ragSubTab === 'observability'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sức khỏe &amp; Chẩn đoán RAG (Chỉ đọc)
            </button>
          </div>

          {ragSubTab === 'docs' ? (
            <QtndDomainPanel
              key="rag"
              section="rag"
              onOpenAiGenerateFromDoc={handleJumpFromRagToAi}
            />
          ) : (
            <AiObservabilityPanel mode="qtnd" />
          )}
        </div>
      )}

      {/* #26 · Hộp thư Phản hồi & Chất lượng nội dung */}
      {activeTab === 'feedback' && <QtndFeedbackPanel />}

      {editingDraft && (
        <QtndAiDraftEditModal
          draft={editingDraft}
          catalog={catalog}
          activeBanks={activeBanks}
          onClose={() => setEditingDraft(null)}
          onSave={handleSaveEditedDraft}
        />
      )}
    </section>
  );
};
