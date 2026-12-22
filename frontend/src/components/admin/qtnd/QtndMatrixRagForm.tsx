import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookMarked,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import type { AccessTier } from '../../../services/qtndApi';
import {
  asObject,
  btnPrimary,
  btnSecondary,
  buildQd764MatrixCriteria,
  EXAM_TYPE_LABELS,
  formatCentsDisplay,
  getQd764Preset,
  inputCls,
  parseDecimalInput,
  RAG_ACCEPT_ATTR,
  RAG_ALLOWED_EXTENSIONS,
  RAG_JOB_STATE_META,
  RAG_MAX_FILE_BYTES,
  str,
  TIER_OPTIONS,
  type Row,
} from './qtndTypes';

interface DecimalScoreInputProps {
  valueCents: number;
  minCents?: number;
  maxCents?: number;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  onCommitCents: (cents: number) => void;
}

/**
 * Ô nhập điểm thập phân thân thiện cho giáo viên Việt Nam:
 * cho phép gõ cả dấu phẩy (",") và dấu chấm (".") mà không bị tự nhảy giá trị khi đang gõ dở.
 */
const DecimalScoreInput: React.FC<DecimalScoreInputProps> = ({
  valueCents,
  minCents = 0,
  maxCents = 9999,
  ariaLabel,
  placeholder = '0.25',
  className = inputCls,
  onCommitCents,
}) => {
  const [text, setText] = useState<string>(() => formatCentsDisplay(valueCents));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatCentsDisplay(valueCents));
    }
  }, [valueCents, focused]);

  const handleChange = (raw: string) => {
    setText(raw);
    const parsed = parseDecimalInput(raw);
    if (parsed !== null) {
      const cents = Math.round(parsed * 100);
      if (cents >= minCents && cents <= maxCents) {
        onCommitCents(cents);
      }
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = parseDecimalInput(text);
    if (parsed !== null) {
      const clamped = Math.max(minCents, Math.min(maxCents, Math.round(parsed * 100)));
      onCommitCents(clamped);
      setText(formatCentsDisplay(clamped));
    } else {
      setText(formatCentsDisplay(valueCents));
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      placeholder={placeholder}
      className={className}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={handleBlur}
    />
  );
};

interface QtndMatrixRagFormProps {
  mode: 'matrices' | 'rag';
  selectedId: string;
  draft: Row;
  expectedVersion?: number;
  catalog: CmsCatalog | null;
  busy: boolean;
  generateTitle: string;
  generateTier: AccessTier;
  onGenerateTitleChange: (val: string) => void;
  onGenerateTierChange: (val: AccessTier) => void;
  onResetToken: () => void;
  onChange: (next: Row) => void;
  onSave: () => void;
  onToggleMatrixStatus?: () => void;
  onGenerate: () => void;
  onRagAction: (action: 'approved' | 'draft' | 'revoked' | 'archived' | 'index') => void;
  pendingRagFile?: File | null;
  onPendingRagFileChange?: (file: File | null) => void;
  onUploadRagFile?: (file: File) => void;
  onOpenAiGenerateFromDoc?: (docId: string) => void;
  onClose: () => void;
}

export const QtndMatrixRagForm: React.FC<QtndMatrixRagFormProps> = ({
  mode,
  selectedId,
  draft,
  expectedVersion,
  catalog,
  busy,
  generateTitle,
  generateTier,
  onGenerateTitleChange,
  onGenerateTierChange,
  onResetToken,
  onChange,
  onSave,
  onToggleMatrixStatus,
  onGenerate,
  onRagAction,
  pendingRagFile,
  onPendingRagFileChange,
  onUploadRagFile,
  onOpenAiGenerateFromDoc,
  onClose,
}) => {
  const patch = (partial: Row) => onChange({ ...draft, ...partial });
  const ragFileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileValidationError, setFileValidationError] = useState<string>('');

  const isLessonSync = mode === 'rag' && str(draft.sourceKind) === 'lesson_sync';
  const ragJobState = str(draft.ragJobState) || 'idle';
  const ragJobMeta = RAG_JOB_STATE_META[ragJobState] ?? RAG_JOB_STATE_META.idle;
  const ragTopics = (catalog?.topics ?? []).filter(
    (t) => !str(draft.subjectId) || t.ma_mon === str(draft.subjectId),
  );

  const handleRagFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (ragFileInputRef.current) {
      ragFileInputRef.current.value = '';
    }
    if (!file) return;
    setFileValidationError('');

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!(RAG_ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
      setFileValidationError('Chỉ chấp nhận tệp định dạng PDF, DOCX, PPTX, TXT hoặc CSV.');
      return;
    }
    if (file.size < 1 || file.size > RAG_MAX_FILE_BYTES) {
      setFileValidationError('Dung lượng tệp phải nhỏ hơn hoặc bằng 20 MB.');
      return;
    }

    if (selectedId && onUploadRagFile) {
      onUploadRagFile(file);
    } else if (onPendingRagFileChange) {
      onPendingRagFileChange(file);
      patch({ fileType: ext });
    }
  };

  const matrixCriteriaList: Row[] = Array.isArray(draft.criteria)
    ? draft.criteria.map((c) => asObject(c))
    : [];
  const matrixTotalQuestions = matrixCriteriaList.reduce(
    (acc, c) => acc + (Number(c.count) || 0),
    0,
  );
  const matrixTotalCents = matrixCriteriaList.reduce(
    (acc, c) => acc + (Number(c.count) || 0) * (Number(c.pointCents) || 0),
    0,
  );
  const isMockExamType = (str(draft.examType) || 'thi_thu') === 'thi_thu';
  const isMockScoreValid = !isMockExamType || matrixTotalCents === 1000;
  const matrixStatus = str(draft.status) || 'active';

  const applyQd764Preset = () => {
    const subj = str(draft.subjectId) || catalog?.subjects?.[0]?.ma_mon || 'TOAN';
    const preset = getQd764Preset(subj);
    const subjName =
      catalog?.subjects?.find((s) => s.ma_mon === subj)?.ten_mon || subj;
    patch({
      subjectId: subj,
      examType: 'thi_thu',
      duration: preset.duration,
      passCents: 500,
      title: str(draft.title).trim() || `Ma trận Đề thi thử QĐ 764 — ${subjName}`,
      criteria: buildQd764MatrixCriteria(subj),
    });
  };

  return (
    <div className="qtnd-subsurface p-4 sm:p-5 space-y-5 border border-emerald-500/30">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-bold text-white">
              {selectedId
                ? mode === 'matrices'
                  ? 'Chỉnh sửa khuôn mẫu ma trận đề thi'
                  : isLessonSync
                    ? 'Chi tiết tài liệu RAG (Bài giảng đồng bộ)'
                    : 'Chỉnh sửa tài liệu tri thức RAG'
                : mode === 'matrices'
                  ? 'Tạo khuôn mẫu ma trận đề thi mới'
                  : 'Thêm tài liệu tri thức RAG mới'}
            </h4>
            {mode === 'rag' && selectedId && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ragJobMeta.cls}`}
              >
                {ragJobState === 'running' && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{ragJobMeta.label}</span>
              </span>
            )}
            {isLessonSync && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-indigo-500/15 text-indigo-200 border-indigo-400/35">
                <BookMarked className="w-3 h-3" />
                <span>Bài giảng đồng bộ</span>
              </span>
            )}
          </div>
          {expectedVersion !== undefined && (
            <span className="text-xs text-slate-400">
              Phiên bản hiện tại: lần cập nhật #{expectedVersion}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg border border-slate-700 cursor-pointer"
        >
          Đóng biểu mẫu
        </button>
      </div>

      {mode === 'matrices' && (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <label className="grid gap-1.5 lg:col-span-2">
              <span className="text-xs font-semibold text-slate-300">Tên khuôn mẫu ma trận đề *</span>
              <input
                type="text"
                className={inputCls}
                placeholder="Ví dụ: Ma trận Đề thi thử THPT chuẩn QĐ 764 — Môn Toán"
                value={str(draft.title)}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Môn thi *</span>
              <select
                className={inputCls}
                value={str(draft.subjectId)}
                onChange={(e) => {
                  const nextSubject = e.target.value;
                  // Xóa chủ đề cũ của các tiêu chí khi đổi môn để tránh lệch môn
                  const cleanedCriteria = matrixCriteriaList.map((c) => ({
                    ...c,
                    topicId: null,
                  }));
                  patch({ subjectId: nextSubject, criteria: cleanedCriteria });
                }}
              >
                <option value="">-- Chọn môn thi --</option>
                {(catalog?.subjects ?? []).map((s) => (
                  <option key={s.ma_mon} value={s.ma_mon}>
                    {s.ten_mon}
                  </option>
                ))}
                {str(draft.subjectId) &&
                  !(catalog?.subjects ?? []).some((s) => s.ma_mon === str(draft.subjectId)) && (
                    <option value={str(draft.subjectId)}>{str(draft.subjectId)}</option>
                  )}
              </select>
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Loại đề thi</span>
              <select
                className={inputCls}
                value={str(draft.examType) || 'thi_thu'}
                onChange={(e) => patch({ examType: e.target.value })}
              >
                {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Thời gian làm bài (phút)</span>
              <input
                type="number"
                min={1}
                max={600}
                className={inputCls}
                value={Number(draft.duration ?? 50)}
                onChange={(e) => patch({ duration: Math.max(1, Number(e.target.value) || 50) })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">
                Ngưỡng điểm đạt (chấp nhận dấu , hoặc .)
              </span>
              <DecimalScoreInput
                ariaLabel="Ngưỡng điểm đạt"
                valueCents={Number(draft.passCents) || 0}
                minCents={0}
                maxCents={9999}
                placeholder="5,00"
                onCommitCents={(cents) => patch({ passCents: cents })}
              />
            </label>
          </div>

          {/* Interactive Criteria Table */}
          <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Bảng tiêu chí phân bổ câu hỏi ({matrixCriteriaList.length} tiêu chí)
                </div>
                <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                  <span>
                    Tổng số câu: <strong className="text-white">{matrixTotalQuestions} câu</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Tổng điểm:{' '}
                    <strong className={isMockScoreValid ? 'text-emerald-300' : 'text-amber-300'}>
                      {(matrixTotalCents / 100).toFixed(2)} điểm
                    </strong>
                  </span>
                  {isMockExamType && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        isMockScoreValid
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-200 border-amber-500/40'
                      }`}
                    >
                      {isMockScoreValid ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Đủ 10.00 điểm chuẩn QĐ 764</span>
                        </>
                      ) : (
                        <span>Đề thi thử bắt buộc tổng điểm đúng bằng 10.00 điểm</span>
                      )}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={applyQd764Preset}
                  className={`${btnSecondary} inline-flex items-center gap-1.5 border-cyan-500/40 text-cyan-200 hover:border-cyan-400`}
                  title="Tự động điền cấu trúc 3 phần đúng 10.00 điểm theo QĐ 764 cho môn đang chọn"
                >
                  <Wand2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Áp mẫu chuẩn QĐ 764</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      criteria: [
                        ...matrixCriteriaList,
                        {
                          topicId: null,
                          format: 'nhieu_lua_chon',
                          level: 'biet',
                          count: 1,
                          pointCents: 25,
                        },
                      ],
                    })
                  }
                  className={btnSecondary}
                >
                  + Thêm dòng tiêu chí
                </button>
              </div>
            </div>

            {/* Clear Column Header Row */}
            <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <div className="sm:col-span-4">Chủ đề kiến thức</div>
              <div className="sm:col-span-3">Dạng thức câu hỏi</div>
              <div className="sm:col-span-2">Mức độ</div>
              <div className="sm:col-span-1 text-center">Số câu</div>
              <div className="sm:col-span-1 text-center">Điểm/câu</div>
              <div className="sm:col-span-1 text-right">Xóa</div>
            </div>

            <div className="space-y-2">
              {matrixCriteriaList.map((crit, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-lg border border-slate-800 bg-[#111827] items-center"
                >
                  <div className="sm:col-span-4">
                    <span className="sm:hidden text-[11px] text-slate-400 block mb-1">Chủ đề kiến thức</span>
                    <select
                      aria-label={`Chủ đề tiêu chí ${idx + 1}`}
                      className={inputCls}
                      value={str(crit.topicId)}
                      onChange={(e) => {
                        const copy = [...matrixCriteriaList];
                        copy[idx] = { ...crit, topicId: e.target.value || null };
                        patch({ criteria: copy });
                      }}
                    >
                      <option value="">Mọi chủ đề thuộc môn</option>
                      {(catalog?.topics ?? [])
                        .filter((t) => !str(draft.subjectId) || t.ma_mon === str(draft.subjectId))
                        .map((t) => (
                          <option key={t.ma_chu_de} value={t.ma_chu_de}>
                            {t.ten_chu_de}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <span className="sm:hidden text-[11px] text-slate-400 block mb-1">Dạng thức câu hỏi</span>
                    <select
                      aria-label={`Dạng câu tiêu chí ${idx + 1}`}
                      className={inputCls}
                      value={str(crit.format) || 'nhieu_lua_chon'}
                      onChange={(e) => {
                        const nextFmt = e.target.value;
                        const defaultPts =
                          nextFmt === 'dung_sai'
                            ? 100
                            : nextFmt === 'tra_loi_ngan'
                              ? getQd764Preset(str(draft.subjectId)).shortAnswerPointCents
                              : 25;
                        const copy = [...matrixCriteriaList];
                        copy[idx] = { ...crit, format: nextFmt, pointCents: defaultPts };
                        patch({ criteria: copy });
                      }}
                    >
                      <option value="nhieu_lua_chon">Phần I · Nhiều lựa chọn</option>
                      <option value="dung_sai">Phần II · Đúng / Sai</option>
                      <option value="tra_loi_ngan">Phần III · Trả lời ngắn</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <span className="sm:hidden text-[11px] text-slate-400 block mb-1">Mức độ</span>
                    <select
                      aria-label={`Mức độ tiêu chí ${idx + 1}`}
                      className={inputCls}
                      value={str(crit.level) || 'biet'}
                      onChange={(e) => {
                        const copy = [...matrixCriteriaList];
                        copy[idx] = { ...crit, level: e.target.value };
                        patch({ criteria: copy });
                      }}
                    >
                      <option value="biet">Nhận biết</option>
                      <option value="hieu">Thông hiểu</option>
                      <option value="van_dung">Vận dụng</option>
                    </select>
                  </div>

                  <div className="sm:col-span-1">
                    <span className="sm:hidden text-[11px] text-slate-400 block mb-1">Số câu</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      aria-label={`Số câu tiêu chí ${idx + 1}`}
                      title="Số lượng câu hỏi"
                      className={`${inputCls} text-center`}
                      value={Number(crit.count ?? 1)}
                      onChange={(e) => {
                        const copy = [...matrixCriteriaList];
                        copy[idx] = { ...crit, count: Math.max(1, Math.min(100, Number(e.target.value) || 1)) };
                        patch({ criteria: copy });
                      }}
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <span className="sm:hidden text-[11px] text-slate-400 block mb-1">Điểm/câu (VD: 0,25)</span>
                    <DecimalScoreInput
                      ariaLabel={`Điểm mỗi câu tiêu chí ${idx + 1}`}
                      valueCents={Number(crit.pointCents) || 25}
                      minCents={1}
                      maxCents={9999}
                      placeholder="0,25"
                      className={`${inputCls} text-center`}
                      onCommitCents={(cents) => {
                        const copy = [...matrixCriteriaList];
                        copy[idx] = { ...crit, pointCents: cents };
                        patch({ criteria: copy });
                      }}
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={matrixCriteriaList.length <= 1}
                      onClick={() =>
                        patch({ criteria: matrixCriteriaList.filter((_, i) => i !== idx) })
                      }
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                      title="Xóa dòng tiêu chí"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {mode === 'rag' && (
        <div className="space-y-4 text-sm">
          {isLessonSync && (
            <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-400/35 text-xs text-indigo-100 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-indigo-200">
                  Tài liệu đồng bộ một chiều từ Bài giảng hệ thống
                  {str(draft.sourceLessonId) ? ` (${str(draft.sourceLessonId)})` : ''}
                </div>
                <p className="text-indigo-200/85">
                  Để tránh xung đột dữ liệu, nội dung, phân quyền gói và trạng thái xuất bản của bản ghi này chỉ được chỉnh sửa tại mục <strong>Quản lý Bài giảng</strong>. Bạn vẫn có thể bấm <strong>Lập chỉ mục lại</strong> bên dưới.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="grid gap-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-300">Tên tài liệu tri thức *</span>
              <input
                type="text"
                disabled={isLessonSync}
                className={inputCls}
                placeholder="Ví dụ: SGK Toán 12 Tập 1 — Kết nối tri thức"
                value={str(draft.title)}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Môn học</span>
              <select
                disabled={isLessonSync}
                className={inputCls}
                value={str(draft.subjectId)}
                onChange={(e) => patch({ subjectId: e.target.value, topicId: '' })}
              >
                <option value="">-- Chọn môn học --</option>
                {(catalog?.subjects ?? []).map((s) => (
                  <option key={s.ma_mon} value={s.ma_mon}>
                    {s.ten_mon}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Chủ đề kiến thức</span>
              <select
                disabled={isLessonSync}
                aria-label="Chủ đề kiến thức RAG"
                className={inputCls}
                value={str(draft.topicId)}
                onChange={(e) => patch({ topicId: e.target.value })}
              >
                <option value="">-- Toàn bộ môn học --</option>
                {ragTopics.map((t) => (
                  <option key={t.ma_chu_de} value={t.ma_chu_de}>
                    {t.ten_chu_de}
                  </option>
                ))}
                {str(draft.topicId) &&
                  !ragTopics.some((t) => t.ma_chu_de === str(draft.topicId)) && (
                    <option value={str(draft.topicId)}>{str(draft.topicId)}</option>
                  )}
              </select>
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Khối lớp</span>
              <select
                disabled={isLessonSync}
                className={inputCls}
                value={String(draft.grade ?? 12)}
                onChange={(e) => patch({ grade: Number(e.target.value) || 12 })}
              >
                <option value="10">Lớp 10</option>
                <option value="11">Lớp 11</option>
                <option value="12">Lớp 12</option>
              </select>
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Phân quyền gói truy cập</span>
              <select
                disabled={isLessonSync}
                aria-label="Phân quyền gói truy cập RAG"
                className={inputCls}
                value={str(draft.accessTier) || 'free'}
                onChange={(e) => patch({ accessTier: e.target.value })}
              >
                {TIER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Nguồn trích dẫn</span>
              <input
                type="text"
                disabled={isLessonSync}
                className={inputCls}
                placeholder="Ví dụ: NXB Giáo dục Việt Nam"
                value={str(draft.source)}
                onChange={(e) => patch({ source: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Giấy phép bản quyền</span>
              <input
                type="text"
                disabled={isLessonSync}
                className={inputCls}
                placeholder="Ví dụ: Tài liệu học tập nội bộ THPT"
                value={str(draft.license)}
                onChange={(e) => patch({ license: e.target.value })}
              />
            </label>

            {/* Upload tệp vật lý PDF / DOCX / PPTX / TXT / CSV */}
            <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Tệp tài liệu vật lý (PDF, DOCX, PPTX, TXT, CSV · tối đa 20 MB)</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Tệp được lưu riêng tư qua CmsStorage và tự động đưa vào hàng đợi lập chỉ mục RAG (hỗ trợ trích xuất trang &amp; OCR).
                  </p>
                </div>
                {!isLessonSync && (
                  <div>
                    <input
                      ref={ragFileInputRef}
                      type="file"
                      accept={RAG_ACCEPT_ATTR}
                      onChange={handleRagFilePicked}
                      className="hidden"
                      aria-label="Chọn tệp tài liệu RAG"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => ragFileInputRef.current?.click()}
                      className={`${btnSecondary} inline-flex items-center gap-1.5 border-cyan-500/40 text-cyan-200 hover:border-cyan-400`}
                    >
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{str(draft.filePath) ? 'Thay tệp mới' : 'Tải tệp lên'}</span>
                    </button>
                  </div>
                )}
              </div>

              {(str(draft.fileName) || str(draft.filePath) || pendingRagFile) && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-700/80 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono uppercase text-[10px]">
                      {pendingRagFile
                        ? pendingRagFile.name.split('.').pop()?.toUpperCase() || 'FILE'
                        : (str(draft.fileType) || 'TXT').toUpperCase()}
                    </span>
                    <span className="text-slate-200 truncate font-medium">
                      {pendingRagFile
                        ? `${pendingRagFile.name} (sẽ tự động tải lên khi bấm Tạo mới)`
                        : str(draft.fileName) || str(draft.filePath)}
                    </span>
                  </div>
                  {pendingRagFile && onPendingRagFileChange && (
                    <button
                      type="button"
                      onClick={() => onPendingRagFileChange(null)}
                      className="text-rose-300 hover:text-rose-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Gỡ tệp chờ
                    </button>
                  )}
                </div>
              )}

              {fileValidationError && (
                <p role="alert" className="text-xs text-rose-300 font-medium">
                  {fileValidationError}
                </p>
              )}
            </div>

            <label className="grid gap-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-300">
                Nội dung kiến thức nguồn phục vụ AI tra cứu và sinh câu hỏi
              </span>
              <textarea
                rows={5}
                disabled={isLessonSync}
                className={inputCls}
                placeholder="Dán nội dung lý thuyết, định lý, công thức chuẩn sách giáo khoa tại đây (hoặc tải tệp vật lý ở trên)..."
                value={str(draft.content)}
                onChange={(e) => patch({ content: e.target.value })}
              />
            </label>
          </div>
        </div>
      )}

      {/* Primary Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80">
        {!isLessonSync && (
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || (mode === 'matrices' && !isMockScoreValid)}
            onClick={onSave}
          >
            {selectedId ? 'Lưu thay đổi' : 'Tạo mới'}
          </button>
        )}

        {mode === 'matrices' && selectedId && onToggleMatrixStatus && (
          <button
            type="button"
            className={`${btnSecondary} inline-flex items-center gap-1.5`}
            disabled={busy}
            onClick={onToggleMatrixStatus}
          >
            {matrixStatus === 'active' ? (
              <>
                <Archive className="w-3.5 h-3.5 text-amber-300" />
                <span>Lưu trữ ma trận</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5 text-emerald-300" />
                <span>Khôi phục hoạt động</span>
              </>
            )}
          </button>
        )}

        {mode === 'rag' &&
          selectedId &&
          !isLessonSync &&
          (['approved', 'draft', 'revoked', 'archived'] as const).map((action, i) => (
            <button
              key={action}
              type="button"
              className={btnSecondary}
              disabled={busy}
              onClick={() => onRagAction(action)}
            >
              {['Phê duyệt tài liệu', 'Trả về nháp', 'Thu hồi', 'Lưu trữ'][i]}
            </button>
          ))}

        {mode === 'rag' && selectedId && (
          <button
            type="button"
            className={`${btnSecondary} inline-flex items-center gap-1.5 border-emerald-500/40 text-emerald-200 hover:border-emerald-400`}
            disabled={busy || str(draft.status) === 'revoked' || str(draft.status) === 'archived'}
            onClick={() => onRagAction('index')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ragJobState === 'running' ? 'animate-spin' : ''}`} />
            <span>Lập chỉ mục lại</span>
          </button>
        )}

        {mode === 'rag' &&
          selectedId &&
          str(draft.status) === 'approved' &&
          onOpenAiGenerateFromDoc && (
            <button
              type="button"
              className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3.5 py-2 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              onClick={() => onOpenAiGenerateFromDoc(selectedId)}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sinh câu hỏi AI từ tài liệu này</span>
            </button>
          )}
      </div>

      {/* Strict Matrix Generation */}
      {mode === 'matrices' && selectedId && matrixStatus === 'active' && (
        <div className="p-4 rounded-xl bg-[#0b1120] border border-emerald-500/30 space-y-2.5">
          <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sinh đề thi nháp từ ma trận này</span>
          </div>
          <p className="text-xs text-slate-400">
            Hệ thống sẽ bốc ngẫu nhiên câu hỏi đã xuất bản khớp đúng từng tiêu chí và gói truy cập, sau đó tạo Đề nháp để giáo viên kiểm tra trước khi xuất bản.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${inputCls} flex-1 min-w-[220px]`}
              aria-label="Tên đề sinh"
              placeholder="Nhập tiêu đề đề thi cần sinh..."
              value={generateTitle}
              onChange={(e) => {
                onGenerateTitleChange(e.target.value);
                onResetToken();
              }}
            />
            <select
              aria-label="Gói truy cập của đề sinh"
              className="qtnd-input"
              value={generateTier}
              onChange={(e) => {
                onGenerateTierChange(e.target.value as AccessTier);
                onResetToken();
              }}
            >
              {TIER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Đề gói: {opt.shortLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !generateTitle.trim()}
              onClick={onGenerate}
            >
              Sinh đề nháp
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
