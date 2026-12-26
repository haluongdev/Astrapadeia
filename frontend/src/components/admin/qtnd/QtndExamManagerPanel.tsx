import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { formatApiError } from '../../../services/http/apiClient';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import {
  qtndApi,
  type AccessTier,
  type QtndExamDetailResponse,
  type QtndExamQuestionRow,
  type QtndExamReplacementCandidate,
  type QtndExamRow,
  type QtndExamStatus,
} from '../../../services/qtndApi';
import { RichLessonContent } from '../../common/RichLessonContent';
import { CmsMediaPickerModal } from '../../common/CmsMediaPickerModal';
import { evaluateSeoMetadata, slugifyVietnamese } from '../../../utils/seoSlugUtils';
import { resolveQuestionImageUrl } from '../../../utils/questionMedia';
import {
  btnPrimary,
  btnSecondary,
  EXAM_TYPE_LABELS,
  inputCls,
  LEVEL_LABELS,
  parseDecimalInput,
  STATUS_META,
  TIER_LABELS,
  TIER_OPTIONS,
} from './qtndTypes';

interface QtndExamManagerPanelProps {
  catalog: CmsCatalog | null;
  refreshSignal: number;
  highlightExamId?: string | null;
  onHighlightCleared?: () => void;
  onNotify?: (msg: string) => void;
}

const PART_TITLES: Record<string, string> = {
  phan_I: 'Phần I · Câu trắc nghiệm nhiều phương án lựa chọn',
  phan_II: 'Phần II · Câu trắc nghiệm Đúng / Sai (4 ý)',
  phan_III: 'Phần III · Câu trắc nghiệm trả lời ngắn',
};

const SHOW_ANSWERS_LABELS: Record<'sau_khi_nop' | 'sau_khi_dong' | 'khong_hien', string> = {
  sau_khi_nop: 'Hiện ngay sau khi nộp bài',
  sau_khi_dong: 'Chỉ hiện sau khi đóng đề',
  khong_hien: 'Không hiện đáp án/lời giải',
};

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultPointsForPart(part: 'phan_I' | 'phan_II' | 'phan_III'): number {
  if (part === 'phan_II') return 1.0;
  if (part === 'phan_III') return 0.5;
  return 0.25;
}

export const QtndExamManagerPanel: React.FC<QtndExamManagerPanelProps> = ({
  catalog,
  refreshSignal,
  highlightExamId,
  onHighlightCleared,
  onNotify,
}) => {
  const [exams, setExams] = useState<QtndExamRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Filters
  const [subjectFilter, setSubjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [search, setSearch] = useState('');
  const [localRev, setLocalRev] = useState(0);

  // Selected Exam Detail Drawer/Panel
  const [selectedDetail, setSelectedDetail] = useState<QtndExamDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Metadata edit state (bao gồm 7 cấu hình ca thi của `de_thi`)
  const [editingMeta, setEditingMeta] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDuration, setEditDuration] = useState(50);
  const [editType, setEditType] = useState<'luyen_de' | 'thi_thu' | 'chuyen_de' | 'kiem_tra_dau_vao'>('thi_thu');
  const [editTier, setEditTier] = useState<AccessTier>('free');
  const [editPassText, setEditPassText] = useState('5.00');
  const [editYear, setEditYear] = useState<string>('');
  const [editMaxAttempts, setEditMaxAttempts] = useState<string>('');
  const [editOpenAt, setEditOpenAt] = useState<string>('');
  const [editCloseAt, setEditCloseAt] = useState<string>('');
  const [editShuffleQuestions, setEditShuffleQuestions] = useState<boolean>(false);
  const [editShuffleOptions, setEditShuffleOptions] = useState<boolean>(false);
  const [editShowAnswers, setEditShowAnswers] = useState<'sau_khi_nop' | 'sau_khi_dong' | 'khong_hien'>('sau_khi_nop');
  const [editSlug, setEditSlug] = useState('');
  const [editMetaTitle, setEditMetaTitle] = useState('');
  const [editMetaDescription, setEditMetaDescription] = useState('');
  const [editOgImage, setEditOgImage] = useState('');
  const [ogPickerOpen, setOgPickerOpen] = useState(false);
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);
  const [scheduleAtInput, setScheduleAtInput] = useState('');

  // Exam Composer Modal State (Swap or Add question on draft exam)
  const [composerMode, setComposerMode] = useState<
    | { kind: 'swap'; sourceQuestion: QtndExamQuestionRow }
    | { kind: 'add'; part: 'phan_I' | 'phan_II' | 'phan_III'; pointsText: string }
    | null
  >(null);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidates, setCandidates] = useState<QtndExamReplacementCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setError('');
    qtndApi
      .listExams(
        {
          subjectId: subjectFilter || undefined,
          status: statusFilter || undefined,
          tier: tierFilter || undefined,
          q: search.trim() || undefined,
          limit: 60,
        },
        ctl.signal,
      )
      .then((res) => {
        if (!ctl.signal.aborted) {
          setExams(res.items ?? []);
        }
      })
      .catch((err) => {
        if (!ctl.signal.aborted) {
          setError(formatApiError(err, 'Không tải được danh sách đề thi.'));
        }
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });

    return () => ctl.abort();
  }, [subjectFilter, statusFilter, tierFilter, search, refreshSignal, localRev]);

  const openExamDetail = async (examId: string) => {
    setDetailLoading(true);
    setActionError('');
    setEditingMeta(false);
    try {
      const detail = await qtndApi.getExam(examId);
      setSelectedDetail(detail);
      setEditTitle(detail.item.tieu_de);
      setEditDuration(detail.item.thoi_gian_phut);
      setEditType(detail.item.loai_de);
      setEditTier(detail.item.muc_truy_cap);
      setEditPassText(Number(detail.item.nguong_dat).toFixed(2));
      setEditYear(detail.item.nam != null ? String(detail.item.nam) : '');
      setEditMaxAttempts(detail.item.so_lan_lam_toi_da != null ? String(detail.item.so_lan_lam_toi_da) : '');
      setEditOpenAt(toDatetimeLocalValue(detail.item.mo_luc));
      setEditCloseAt(toDatetimeLocalValue(detail.item.dong_luc));
      setEditShuffleQuestions(Boolean(detail.item.xao_tron_cau));
      setEditShuffleOptions(Boolean(detail.item.xao_tron_phuong_an));
      setEditShowAnswers(detail.item.hien_dap_an ?? 'sau_khi_nop');
      setEditSlug(detail.item.slug ?? '');
      setEditMetaTitle(detail.item.meta_title ?? '');
      setEditMetaDescription(detail.item.meta_description ?? '');
      setEditOgImage(detail.item.og_image ?? '');
      setScheduleAtInput(toDatetimeLocalValue(detail.item.scheduled_publish_at || detail.item.mo_luc));
      setSchedulePickerOpen(false);
    } catch (err) {
      setError(formatApiError(err, 'Không tải được chi tiết đề thi.'));
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (highlightExamId) {
      void openExamDetail(highlightExamId);
      onHighlightCleared?.();
    }
  }, [highlightExamId, onHighlightCleared]);

  const handleSaveMeta = async () => {
    if (!selectedDetail) return;
    const parsedPass = parseDecimalInput(editPassText);
    if (parsedPass === null || parsedPass < 0) {
      setActionError('Ngưỡng điểm đạt không hợp lệ (hỗ trợ cả dấu phẩy và dấu chấm).');
      return;
    }
    const openIso = editOpenAt.trim() ? new Date(editOpenAt).toISOString() : null;
    const closeIso = editCloseAt.trim() ? new Date(editCloseAt).toISOString() : null;
    if (openIso && closeIso && new Date(closeIso).getTime() <= new Date(openIso).getTime()) {
      setActionError('Thời gian đóng đề phải sau thời gian mở đề.');
      return;
    }
    setActionBusy(true);
    setActionError('');
    try {
      const updated = await qtndApi.updateExam(selectedDetail.item.ma_de, {
        title: editTitle.trim(),
        duration: Math.max(1, editDuration),
        examType: editType,
        tier: editTier,
        passCents: Math.round(parsedPass * 100),
        year: editYear.trim() ? Number(editYear) : null,
        maxAttempts: editMaxAttempts.trim() ? Number(editMaxAttempts) : null,
        openAt: openIso,
        closeAt: closeIso,
        shuffleQuestions: editShuffleQuestions,
        shuffleOptions: editShuffleOptions,
        showAnswersPolicy: editShowAnswers,
        slug: editSlug.trim() || null,
        metaTitle: editMetaTitle.trim() || null,
        metaDescription: editMetaDescription.trim() || null,
        ogImage: editOgImage.trim() || null,
        expectedVersion: selectedDetail.item.phien_ban,
      });
      setSelectedDetail(updated);
      setEditingMeta(false);
      setLocalRev((v) => v + 1);
      onNotify?.(`Đã cập nhật thông tin & cấu hình ca thi cho đề "${updated.item.tieu_de}".`);
    } catch (err) {
      setActionError(formatApiError(err, 'Không thể cập nhật thông tin đề thi.'));
    } finally {
      setActionBusy(false);
    }
  };

  const canComposeStructure = Boolean(
    selectedDetail &&
      selectedDetail.item.trang_thai === 'draft' &&
      selectedDetail.validation.attemptCount === 0,
  );

  useEffect(() => {
    if (!composerMode || !selectedDetail) return;
    let active = true;
    setLoadingCandidates(true);
    qtndApi
      .getExamReplacementCandidates(selectedDetail.item.ma_de, {
        questionId: composerMode.kind === 'swap' ? composerMode.sourceQuestion.ma_cau_hoi : undefined,
        part: composerMode.kind === 'add' ? composerMode.part : undefined,
        q: candidateSearch.trim() || undefined,
        limit: 30,
      })
      .then((res) => {
        if (active) setCandidates(res.items ?? []);
      })
      .catch((err) => {
        if (active) setActionError(formatApiError(err, 'Không tải được danh sách câu hỏi ứng viên.'));
      })
      .finally(() => {
        if (active) setLoadingCandidates(false);
      });
    return () => {
      active = false;
    };
  }, [composerMode, candidateSearch, selectedDetail?.item.ma_de]);

  const commitQuestionList = async (
    nextItems: Array<{ ma_cau_hoi: string; phan_thi: 'phan_I' | 'phan_II' | 'phan_III'; diem_toi_da: number }>,
    successMsg: string,
  ) => {
    if (!selectedDetail) return;
    setActionBusy(true);
    setActionError('');
    try {
      const updated = await qtndApi.updateExamQuestions(selectedDetail.item.ma_de, {
        expectedVersion: selectedDetail.item.phien_ban,
        items: nextItems,
      });
      setSelectedDetail(updated);
      setLocalRev((v) => v + 1);
      onNotify?.(successMsg);
    } catch (err) {
      setActionError(formatApiError(err, 'Không thể cập nhật danh sách câu hỏi của đề nháp.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSwapQuestion = async (replacementQuestionId: string) => {
    if (!selectedDetail || composerMode?.kind !== 'swap') return;
    setActionBusy(true);
    setActionError('');
    try {
      const updated = await qtndApi.swapExamQuestion(
        selectedDetail.item.ma_de,
        composerMode.sourceQuestion.ma_cau_hoi,
        {
          replacementQuestionId,
          expectedVersion: selectedDetail.item.phien_ban,
        },
      );
      setSelectedDetail(updated);
      setComposerMode(null);
      setCandidateSearch('');
      setLocalRev((v) => v + 1);
      onNotify?.(`Đã hoán đổi câu ${composerMode.sourceQuestion.thu_tu} thành công.`);
    } catch (err) {
      setActionError(formatApiError(err, 'Không thể hoán đổi câu hỏi.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddCandidateQuestion = async (candidate: QtndExamReplacementCandidate) => {
    if (!selectedDetail || composerMode?.kind !== 'add') return;
    const pts = parseDecimalInput(composerMode.pointsText);
    if (pts === null || pts <= 0) {
      setActionError('Điểm tối đa của câu mới thêm phải lớn hơn 0.');
      return;
    }
    const existing = selectedDetail.questions.map((q) => ({
      ma_cau_hoi: q.ma_cau_hoi,
      phan_thi: (q.phan_thi as 'phan_I' | 'phan_II' | 'phan_III') || 'phan_I',
      diem_toi_da: Number(q.diem_toi_da),
    }));
    existing.push({
      ma_cau_hoi: candidate.ma_cau_hoi,
      phan_thi: composerMode.part,
      diem_toi_da: pts,
    });
    await commitQuestionList(existing, `Đã thêm câu hỏi ${candidate.ma_cau_hoi} vào đề nháp.`);
    setComposerMode(null);
    setCandidateSearch('');
  };

  const handleRemoveQuestion = async (questionId: string) => {
    if (!selectedDetail) return;
    const remaining = selectedDetail.questions
      .filter((q) => q.ma_cau_hoi !== questionId)
      .map((q) => ({
        ma_cau_hoi: q.ma_cau_hoi,
        phan_thi: (q.phan_thi as 'phan_I' | 'phan_II' | 'phan_III') || 'phan_I',
        diem_toi_da: Number(q.diem_toi_da),
      }));
    await commitQuestionList(remaining, 'Đã gỡ câu hỏi khỏi đề thi nháp.');
  };

  const handleMoveQuestionInPart = async (
    partKey: 'phan_I' | 'phan_II' | 'phan_III',
    questionId: string,
    delta: -1 | 1,
  ) => {
    if (!selectedDetail) return;
    const partList = selectedDetail.questions.filter((q) => q.phan_thi === partKey);
    const idx = partList.findIndex((q) => q.ma_cau_hoi === questionId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= partList.length) return;
    const reorderedPart = [...partList];
    const [moved] = reorderedPart.splice(idx, 1);
    reorderedPart.splice(targetIdx, 0, moved);

    const rebuilt: Array<{ ma_cau_hoi: string; phan_thi: 'phan_I' | 'phan_II' | 'phan_III'; diem_toi_da: number }> = [];
    for (const p of ['phan_I', 'phan_II', 'phan_III'] as const) {
      const src = p === partKey ? reorderedPart : selectedDetail.questions.filter((q) => q.phan_thi === p);
      for (const q of src) {
        rebuilt.push({ ma_cau_hoi: q.ma_cau_hoi, phan_thi: p, diem_toi_da: Number(q.diem_toi_da) });
      }
    }
    await commitQuestionList(rebuilt, 'Đã cập nhật thứ tự câu hỏi trong đề nháp.');
  };

  const handleStatusChange = async (
    exam: QtndExamRow,
    nextStatus: QtndExamStatus,
    scheduledPublishAt?: string | null,
  ) => {
    setActionBusy(true);
    setActionError('');
    try {
      const updated = await qtndApi.updateExamStatus(exam.ma_de, {
        status: nextStatus,
        scheduledPublishAt: nextStatus === 'scheduled' ? (scheduledPublishAt ?? null) : null,
        expectedVersion: exam.phien_ban,
      });
      if (selectedDetail?.item.ma_de === exam.ma_de) {
        setSelectedDetail(updated);
      }
      setSchedulePickerOpen(false);
      setLocalRev((v) => v + 1);
      const label = STATUS_META[nextStatus]?.label ?? nextStatus;
      onNotify?.(`Đã chuyển đề thi "${updated.item.tieu_de}" sang trạng thái ${label}.`);
    } catch (err) {
      const msg = formatApiError(err, 'Không thể thay đổi trạng thái đề thi.');
      if (selectedDetail?.item.ma_de === exam.ma_de) {
        setActionError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const groupedParts = selectedDetail
    ? (['phan_I', 'phan_II', 'phan_III'] as const)
        .map((partKey) => ({
          key: partKey,
          title: PART_TITLES[partKey],
          questions: selectedDetail.questions.filter((q) => q.phan_thi === partKey),
        }))
        .filter((g) => g.questions.length > 0)
    : [];

  return (
    <section aria-label="Quản lý đề thi đã tạo" className="qtnd-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            <span>Quản Lý Đề Thi (Bản Nháp · Đã Xuất Bản · Lưu Trữ)</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Xem chi tiết câu hỏi theo 3 phần QĐ 764, chỉnh sửa thông tin, kiểm tra điều kiện gói truy cập và xuất bản đề cho học sinh.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLocalRev((v) => v + 1)}
          disabled={loading}
          className={`${btnSecondary} inline-flex items-center gap-1.5 self-start sm:self-auto`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Tải lại danh sách</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tên đề thi..."
          aria-label="Tìm đề thi"
          className="qtnd-input flex-1 min-w-[200px] max-w-sm"
        />
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Lọc đề theo môn học"
          className="qtnd-input"
        >
          <option value="">Tất cả môn học</option>
          {(catalog?.subjects ?? []).map((s) => (
            <option key={s.ma_mon} value={s.ma_mon}>
              {s.ten_mon}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Lọc đề theo trạng thái"
          className="qtnd-input"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="draft">Bản nháp</option>
          <option value="in_review">Chờ duyệt</option>
          <option value="scheduled">Hẹn giờ xuất bản</option>
          <option value="published">Đã xuất bản</option>
          <option value="archived">Lưu trữ</option>
        </select>
        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          aria-label="Lọc đề theo gói truy cập"
          className="qtnd-input"
        >
          <option value="">Tất cả gói truy cập</option>
          {TIER_OPTIONS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.shortLabel}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-xs sm:text-sm text-rose-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Exam List Table */}
      {!loading && exams.length === 0 ? (
        <div className="py-8 text-center qtnd-subsurface text-sm text-slate-400">
          Chưa có đề thi nào khớp bộ lọc. Hãy sinh đề mới từ Ma trận chuẩn hoặc Ráp đề nhanh QĐ 764 ở trên.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-96 overflow-y-auto">
          <table className="qtnd-table">
            <thead>
              <tr>
                <th>Đề thi</th>
                <th>Môn &amp; Gói</th>
                <th>Cấu trúc 3 phần</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam) => {
                const stMeta = STATUS_META[exam.trang_thai] ?? STATUS_META.draft;
                const isSelected = selectedDetail?.item.ma_de === exam.ma_de;
                return (
                  <tr key={exam.ma_de} className={isSelected ? 'bg-emerald-500/10' : undefined}>
                    <td className="max-w-md">
                      <button
                        type="button"
                        onClick={() => void openExamDetail(exam.ma_de)}
                        className="text-left group cursor-pointer max-w-full"
                      >
                        <div className="font-semibold text-white group-hover:text-emerald-300 transition line-clamp-2">
                          {exam.tieu_de}
                        </div>
                        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {exam.thoi_gian_phut} phút
                          </span>
                          <span>·</span>
                          <span>{EXAM_TYPE_LABELS[exam.loai_de] || exam.loai_de}</span>
                          {exam.so_luot_lam > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-cyan-300">{exam.so_luot_lam} lượt thi</span>
                            </>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="text-xs">
                      <div className="font-medium text-slate-200">{exam.ten_mon}</div>
                      <div className="text-slate-400">
                        {TIER_LABELS[exam.muc_truy_cap] || exam.muc_truy_cap}
                      </div>
                    </td>
                    <td className="text-xs">
                      <div className="text-slate-200 font-medium">
                        {exam.so_cau_thuc_te} câu · {Number(exam.tong_diem_toi_da).toFixed(2)}đ
                      </div>
                      <div className="text-slate-400">
                        I: {exam.so_cau_phan_1} · II: {exam.so_cau_phan_2} · III: {exam.so_cau_phan_3}
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${stMeta.cls}`}
                      >
                        {stMeta.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openExamDetail(exam.ma_de)}
                          className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-emerald-500/60 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Xem</span>
                        </button>
                        {exam.trang_thai !== 'published' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleStatusChange(exam, 'published')}
                            className="px-2.5 py-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Xuất bản</span>
                          </button>
                        )}
                        {exam.trang_thai !== 'archived' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleStatusChange(exam, 'archived')}
                            className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-amber-500/50 text-xs font-semibold text-slate-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Archive className="w-3 h-3" />
                            <span>Lưu trữ</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Selected Exam Detail Inspector & Editor */}
      {detailLoading && (
        <div className="p-4 text-xs text-cyan-300 qtnd-subsurface">Đang tải chi tiết đề thi...</div>
      )}

      {selectedDetail && !detailLoading && (
        <div className="qtnd-subsurface p-4 sm:p-5 border border-emerald-500/30 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-bold text-white">{selectedDetail.item.tieu_de}</h4>
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                    (STATUS_META[selectedDetail.item.trang_thai] ?? STATUS_META.draft).cls
                  }`}
                >
                  {(STATUS_META[selectedDetail.item.trang_thai] ?? STATUS_META.draft).label}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                <span>{selectedDetail.item.ten_mon}</span>
                <span>·</span>
                <span>{selectedDetail.item.thoi_gian_phut} phút</span>
                <span>·</span>
                <span>
                  {selectedDetail.validation.questionCount} câu ({selectedDetail.validation.totalScore.toFixed(2)} điểm)
                </span>
                <span>·</span>
                <span>Gói: {TIER_LABELS[selectedDetail.item.muc_truy_cap]}</span>
                {selectedDetail.item.ten_khuon && (
                  <>
                    <span>·</span>
                    <span>Từ ma trận: {selectedDetail.item.ten_khuon}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditingMeta((v) => !v)}
                className={`${btnSecondary} inline-flex items-center gap-1`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{editingMeta ? 'Đóng sửa' : 'Sửa thông tin'}</span>
              </button>
              {selectedDetail.item.trang_thai === 'draft' && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleStatusChange(selectedDetail.item, 'in_review')}
                  className={`${btnSecondary} inline-flex items-center gap-1`}
                >
                  <ClipboardCheck className="w-3.5 h-3.5 text-violet-300" />
                  <span>Gửi duyệt</span>
                </button>
              )}
              {(selectedDetail.item.trang_thai === 'draft' ||
                selectedDetail.item.trang_thai === 'in_review' ||
                selectedDetail.item.trang_thai === 'scheduled') && (
                <button
                  type="button"
                  disabled={actionBusy || !selectedDetail.validation.canPublish}
                  onClick={() => setSchedulePickerOpen((v) => !v)}
                  className={`${btnSecondary} inline-flex items-center gap-1`}
                >
                  <CalendarClock className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Hẹn giờ</span>
                </button>
              )}
              {selectedDetail.item.trang_thai !== 'published' && (
                <button
                  type="button"
                  disabled={actionBusy || !selectedDetail.validation.canPublish}
                  onClick={() => void handleStatusChange(selectedDetail.item, 'published')}
                  className={`${btnPrimary} inline-flex items-center gap-1`}
                  title={
                    selectedDetail.validation.canPublish
                      ? 'Xuất bản đề thi cho học sinh'
                      : 'Cần khắc phục các điều kiện chưa đạt trước khi xuất bản'
                  }
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Xuất bản đề</span>
                </button>
              )}
              {selectedDetail.item.trang_thai !== 'draft' &&
                selectedDetail.validation.attemptCount === 0 && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleStatusChange(selectedDetail.item, 'draft')}
                    className={`${btnSecondary} inline-flex items-center gap-1`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Đưa về nháp</span>
                  </button>
                )}
              {selectedDetail.item.trang_thai !== 'archived' && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleStatusChange(selectedDetail.item, 'archived')}
                  className={`${btnSecondary} inline-flex items-center gap-1`}
                >
                  <Archive className="w-3.5 h-3.5 text-amber-300" />
                  <span>Lưu trữ</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white border border-slate-700 cursor-pointer"
                title="Đóng chi tiết đề"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {selectedDetail.item.trang_thai === 'scheduled' && selectedDetail.item.scheduled_publish_at && (
            <div className="rounded-lg bg-cyan-500/15 border border-cyan-500/40 p-2.5 text-xs text-cyan-200 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>
                Đề thi đang <strong>Hẹn giờ tự động xuất bản</strong> lúc{' '}
                <strong>{new Date(selectedDetail.item.scheduled_publish_at).toLocaleString('vi-VN')}</strong>.
              </span>
            </div>
          )}

          {schedulePickerOpen && (
            <div className="rounded-xl bg-[#0b1120] border border-cyan-500/40 p-3.5 flex flex-wrap items-end gap-3 text-xs">
              <label className="grid gap-1 flex-1 min-w-[220px]">
                <span className="font-semibold text-cyan-300">Thời điểm hẹn giờ tự động xuất bản (tương lai)</span>
                <input
                  type="datetime-local"
                  className={inputCls}
                  value={scheduleAtInput}
                  onChange={(e) => setScheduleAtInput(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={actionBusy || !scheduleAtInput.trim()}
                onClick={() => {
                  const iso = new Date(scheduleAtInput).toISOString();
                  void handleStatusChange(selectedDetail.item, 'scheduled', iso);
                }}
                className={btnPrimary}
              >
                Xác nhận hẹn giờ
              </button>
              <button
                type="button"
                onClick={() => setSchedulePickerOpen(false)}
                className={btnSecondary}
              >
                Đóng
              </button>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-200 flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Publish Readiness & Attempt Guard Banners */}
          {!selectedDetail.validation.canPublish && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/35 p-3 text-xs text-amber-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>Chưa đủ điều kiện xuất bản đề thi:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {selectedDetail.validation.issues.map((iss, i) => (
                  <li key={i}>{iss}</li>
                ))}
              </ul>
            </div>
          )}

          {selectedDetail.validation.canPublish && selectedDetail.item.trang_thai === 'draft' && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Đề thi đạt đủ điều kiện toàn vẹn (câu hỏi đã xuất bản, ngân hàng đang hoạt động, không rò rỉ câu VIP). Sẵn sàng xuất bản!
              </span>
            </div>
          )}

          {selectedDetail.validation.attemptCount > 0 && (
            <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/30 p-2.5 text-xs text-cyan-200">
              Đề thi đã có <strong>{selectedDetail.validation.attemptCount} lượt học sinh làm bài</strong>. Để bảo toàn lịch sử điểm số, hệ thống chỉ cho phép chuyển sang Lưu trữ (không cho hạ về Bản nháp).
            </div>
          )}

          {/* Tóm tắt 7 cấu hình ca thi hiện tại */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-[#0b1120] border border-slate-800 rounded-xl p-3 text-slate-300">
            <div>
              <span className="text-slate-500 block">Năm / Số lượt tối đa</span>
              <strong className="text-white">
                {selectedDetail.item.nam ?? '—'} ·{' '}
                {selectedDetail.item.so_lan_lam_toi_da != null
                  ? `${selectedDetail.item.so_lan_lam_toi_da} lần`
                  : 'Không giới hạn'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Mở đề · Đóng đề</span>
              <strong className="text-white">
                {selectedDetail.item.mo_luc
                  ? new Date(selectedDetail.item.mo_luc).toLocaleString('vi-VN')
                  : 'Mở tự do'}{' '}
                →{' '}
                {selectedDetail.item.dong_luc
                  ? new Date(selectedDetail.item.dong_luc).toLocaleString('vi-VN')
                  : 'Không đóng'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Xáo trộn đề thi</span>
              <strong className="text-cyan-300">
                {selectedDetail.item.xao_tron_cau ? 'Trộn câu' : 'Giữ thứ tự câu'} ·{' '}
                {selectedDetail.item.xao_tron_phuong_an ? 'Trộn A/B/C/D' : 'Giữ A/B/C/D'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Chính sách hiện đáp án</span>
              <strong className="text-emerald-300">
                {SHOW_ANSWERS_LABELS[selectedDetail.item.hien_dap_an] ?? selectedDetail.item.hien_dap_an}
              </strong>
            </div>
          </div>

          {/* Edit Exam Metadata & 7 Session Config Form */}
          {editingMeta && (
            <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <label className="grid gap-1 lg:col-span-2">
                <span className="text-xs font-semibold text-slate-300">Tiêu đề đề thi</span>
                <input
                  type="text"
                  className={inputCls}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Gói truy cập</span>
                <select
                  className={inputCls}
                  value={editTier}
                  onChange={(e) => setEditTier(e.target.value as AccessTier)}
                >
                  {TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Loại đề</span>
                <select
                  className={inputCls}
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as typeof editType)}
                >
                  {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Thời gian làm bài (phút)</span>
                <input
                  type="number"
                  min={1}
                  max={600}
                  className={inputCls}
                  value={editDuration}
                  onChange={(e) => setEditDuration(Math.max(1, Number(e.target.value) || 50))}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Ngưỡng điểm đạt</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className={inputCls}
                  value={editPassText}
                  onChange={(e) => setEditPassText(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Năm thi / Bộ đề (`nam`)</span>
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  placeholder="VD: 2026"
                  className={inputCls}
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Số lần làm tối đa (`so_lan_lam_toi_da`)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  placeholder="Để trống = không giới hạn"
                  className={inputCls}
                  value={editMaxAttempts}
                  onChange={(e) => setEditMaxAttempts(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Chính sách hiện đáp án (`hien_dap_an`)</span>
                <select
                  className={inputCls}
                  value={editShowAnswers}
                  onChange={(e) => setEditShowAnswers(e.target.value as typeof editShowAnswers)}
                >
                  <option value="sau_khi_nop">Hiện ngay sau khi nộp bài</option>
                  <option value="sau_khi_dong">Chỉ hiện sau khi đóng đề</option>
                  <option value="khong_hien">Không hiện đáp án/lời giải</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Thời gian mở đề (`mo_luc`)</span>
                <input
                  type="datetime-local"
                  className={inputCls}
                  value={editOpenAt}
                  onChange={(e) => setEditOpenAt(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Thời gian đóng đề (`dong_luc`)</span>
                <input
                  type="datetime-local"
                  className={inputCls}
                  value={editCloseAt}
                  onChange={(e) => setEditCloseAt(e.target.value)}
                />
              </label>
              <div className="flex flex-col justify-center gap-2 pt-1 text-xs text-slate-200">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editShuffleQuestions}
                    onChange={(e) => setEditShuffleQuestions(e.target.checked)}
                  />
                  <span>Xáo trộn thứ tự câu trong từng phần (`xao_tron_cau`)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editShuffleOptions}
                    onChange={(e) => setEditShuffleOptions(e.target.checked)}
                  />
                  <span>Xáo trộn phương án A/B/C/D (`xao_tron_phuong_an`)</span>
                </label>
              </div>
              {/* SEO Metadata cho đề thi công khai */}
              <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-cyan-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" />
                    SEO Metadata (Slug URL, Meta Title, Meta Description, OG Image)
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditSlug(slugifyVietnamese(editTitle))}
                    className="text-[11px] text-emerald-300 hover:underline cursor-pointer"
                  >
                    Tự sinh slug từ tiêu đề
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="grid gap-1">
                    <span className="text-xs font-semibold text-slate-300">SEO Slug (duy nhất)</span>
                    <input
                      type="text"
                      placeholder="de-thi-thu-toan-thpt-2026"
                      className={inputCls}
                      value={editSlug}
                      onChange={(e) => setEditSlug(e.target.value.toLowerCase())}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-xs font-semibold text-slate-300">
                      Meta Title ({editMetaTitle.length}/70 khuyến nghị)
                    </span>
                    <input
                      type="text"
                      maxLength={160}
                      className={inputCls}
                      value={editMetaTitle}
                      onChange={(e) => setEditMetaTitle(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 sm:col-span-2">
                    <span className="text-xs font-semibold text-slate-300">
                      Meta Description ({editMetaDescription.length}/160 khuyến nghị)
                    </span>
                    <textarea
                      rows={2}
                      maxLength={320}
                      className={inputCls}
                      value={editMetaDescription}
                      onChange={(e) => setEditMetaDescription(e.target.value)}
                    />
                  </label>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="OG Image (/api/media/cms-images/... hoặc https://...)"
                      className={`${inputCls} flex-1 min-w-[200px]`}
                      value={editOgImage}
                      onChange={(e) => setEditOgImage(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setOgPickerOpen(true)}
                      className={`${btnSecondary} inline-flex items-center gap-1`}
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Chọn OG Image từ Kho Media</span>
                    </button>
                    {resolveQuestionImageUrl(editOgImage) && (
                      <img
                        src={resolveQuestionImageUrl(editOgImage)!}
                        alt="OG preview"
                        className="h-9 w-16 rounded border border-slate-700 object-cover bg-slate-900"
                      />
                    )}
                  </div>
                </div>
                {(() => {
                  const seo = evaluateSeoMetadata({
                    slug: editSlug,
                    metaTitle: editMetaTitle,
                    metaDescription: editMetaDescription,
                    fallbackTitle: editTitle,
                  });
                  if (seo.errors.length === 0 && seo.warnings.length === 0) return null;
                  return (
                    <div className="text-[11px] space-y-0.5">
                      {seo.errors.map((err, i) => (
                        <div key={`e-${i}`} className="text-rose-300">{err}</div>
                      ))}
                      {seo.warnings.map((w, i) => (
                        <div key={`w-${i}`} className="text-amber-300">{w}</div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={actionBusy || !editTitle.trim()}
                  onClick={() => void handleSaveMeta()}
                  className={btnPrimary}
                >
                  Lưu thay đổi đề thi
                </button>
                <button
                  type="button"
                  onClick={() => setEditingMeta(false)}
                  className={btnSecondary}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {/* Exam Composer Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b1120] border border-slate-800 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              {canComposeStructure ? (
                <span className="text-emerald-300 font-semibold">
                  Chế độ Soạn đề (Bản nháp): có thể hoán đổi câu tương đương, thêm, xóa hoặc đổi thứ tự câu hỏi.
                </span>
              ) : (
                <span className="text-amber-300 inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Đề thi đã xuất bản / lưu trữ hoặc đã có lượt làm bài — cấu trúc câu hỏi được khóa toàn vẹn.
                </span>
              )}
            </div>
            {canComposeStructure && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(['phan_I', 'phan_II', 'phan_III'] as const).map((pKey, i) => (
                  <button
                    key={pKey}
                    type="button"
                    disabled={actionBusy}
                    onClick={() => {
                      setCandidateSearch('');
                      setComposerMode({
                        kind: 'add',
                        part: pKey,
                        pointsText: defaultPointsForPart(pKey).toFixed(2),
                      });
                    }}
                    className={`${btnSecondary} !py-1 !px-2.5 !text-[11px] inline-flex items-center gap-1`}
                  >
                    <Plus className="w-3 h-3 text-emerald-400" />
                    <span>Thêm câu Phần {i + 1}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Questions Grouped by 3 Parts */}
          <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
            {groupedParts.length === 0 ? (
              <p className="text-xs text-slate-400">Đề thi hiện chưa có câu hỏi nào.</p>
            ) : (
              groupedParts.map((part) => (
                <div key={part.key} className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 border-b border-slate-800 pb-1">
                    {part.title} ({part.questions.length} câu)
                  </div>
                  {part.questions.map((q, partIdx) => {
                    const opts = Array.isArray(q.du_lieu_cau_hoi?.phuong_an)
                      ? q.du_lieu_cau_hoi.phuong_an
                      : [];
                    const props = Array.isArray(q.du_lieu_cau_hoi?.menh_de)
                      ? q.du_lieu_cau_hoi.menh_de
                      : [];
                    const correctIdx =
                      typeof q.dap_an_dung?.index === 'number' ? q.dap_an_dung.index : -1;
                    return (
                      <div
                        key={`${q.thu_tu}-${q.ma_cau_hoi}`}
                        className="p-3 rounded-lg bg-[#0b1120] border border-slate-800 text-xs space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white">Câu {q.thu_tu}</span>
                            <span className="text-emerald-300 font-semibold">
                              ({Number(q.diem_toi_da).toFixed(2)} điểm)
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                              {LEVEL_LABELS[q.muc_do] || q.muc_do}
                            </span>
                            {q.ten_chu_de && (
                              <span className="text-slate-400">{q.ten_chu_de}</span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded border border-slate-700 text-slate-300">
                              Gói hiệu lực: {TIER_LABELS[q.effective_tier] || q.effective_tier}
                            </span>
                            {canComposeStructure && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => {
                                    setCandidateSearch('');
                                    setComposerMode({ kind: 'swap', sourceQuestion: q });
                                  }}
                                  className="px-2 py-0.5 rounded bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-cyan-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Hoán đổi câu hỏi tương đương"
                                >
                                  <ArrowLeftRight className="w-3 h-3" />
                                  <span>Đổi câu</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy || partIdx === 0}
                                  onClick={() => void handleMoveQuestionInPart(part.key, q.ma_cau_hoi, -1)}
                                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 cursor-pointer"
                                  title="Đưa lên"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy || partIdx === part.questions.length - 1}
                                  onClick={() => void handleMoveQuestionInPart(part.key, q.ma_cau_hoi, 1)}
                                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 cursor-pointer"
                                  title="Đưa xuống"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void handleRemoveQuestion(q.ma_cau_hoi)}
                                  className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 cursor-pointer"
                                  title="Gỡ câu khỏi đề nháp"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-slate-100 text-sm">
                          <RichLessonContent content={q.noi_dung} />
                        </div>

                        {opts.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {opts.map((opt, idx) => (
                              <div
                                key={idx}
                                className={`px-2.5 py-1 rounded border ${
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

                        {props.length > 0 && (
                          <div className="space-y-1">
                            {props.map((m) => {
                              const isTrue = Boolean(q.dap_an_dung?.menh_de?.[m.id]);
                              return (
                                <div
                                  key={m.id}
                                  className="px-2.5 py-1 rounded border border-slate-800 flex items-center justify-between gap-2"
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

                        {q.dinh_dang_cau === 'tra_loi_ngan' && (
                          <div className="text-emerald-300 font-semibold">
                            Đáp án: {String(q.dap_an_dung?.gia_tri ?? '—')}
                            {q.du_lieu_cau_hoi?.don_vi ? ` ${q.du_lieu_cau_hoi.don_vi}` : ''}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal chọn câu hỏi tương đương / thêm câu mới vào đề nháp */}
      {composerMode && selectedDetail && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-[#0d1428] border border-slate-700 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-white">
                  {composerMode.kind === 'swap'
                    ? `Hoán đổi Câu ${composerMode.sourceQuestion.thu_tu} (${composerMode.sourceQuestion.ten_chu_de || composerMode.sourceQuestion.ma_chu_de})`
                    : `Thêm câu hỏi vào ${PART_TITLES[composerMode.part]}`}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Chỉ hiển thị câu hỏi đã xuất bản, cùng môn, đúng định dạng và không vượt gói truy cập ({TIER_LABELS[selectedDetail.item.muc_truy_cap]}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerMode(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white border border-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-800 bg-[#0b1120] flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={candidateSearch}
                  onChange={(e) => setCandidateSearch(e.target.value)}
                  placeholder="Tìm câu hỏi theo nội dung, mã câu hoặc tên chủ đề..."
                  className={`${inputCls} w-full pl-9`}
                />
              </div>
              {composerMode.kind === 'add' && (
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Điểm tối đa:</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    className={`${inputCls} w-20`}
                    value={composerMode.pointsText}
                    onChange={(e) =>
                      setComposerMode({ ...composerMode, pointsText: e.target.value })
                    }
                  />
                </label>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {loadingCandidates ? (
                <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                  <span>Đang tìm câu hỏi tương đương...</span>
                </div>
              ) : candidates.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Không có câu hỏi ứng viên phù hợp (chưa nằm trong đề và thỏa gói truy cập).
                </div>
              ) : (
                candidates.map((cand) => (
                  <div
                    key={cand.ma_cau_hoi}
                    className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-slate-400">{cand.ma_cau_hoi}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                          {LEVEL_LABELS[cand.muc_do] || cand.muc_do}
                        </span>
                        <span className="text-slate-300">{cand.ten_chu_de}</span>
                        {cand.same_topic && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                            Cùng chủ đề
                          </span>
                        )}
                        {cand.same_level && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                            Cùng mức độ
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-slate-100">
                        <RichLessonContent content={cand.noi_dung} />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        composerMode.kind === 'swap'
                          ? void handleSwapQuestion(cand.ma_cau_hoi)
                          : void handleAddCandidateQuestion(cand)
                      }
                      className={`${btnPrimary} shrink-0`}
                    >
                      {composerMode.kind === 'swap' ? 'Chọn thay thế' : 'Thêm vào đề'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      <CmsMediaPickerModal
        open={ogPickerOpen}
        title="Chọn ảnh đại diện SEO (OG Image) cho đề thi"
        selectedUrl={editOgImage}
        onClose={() => setOgPickerOpen(false)}
        onSelect={(sel) => {
          setEditOgImage(sel.url);
          setOgPickerOpen(false);
        }}
      />
    </section>
  );
};
