import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Copy,
  Eye,
  ImageOff,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import { formatApiError } from '../../../services/http/apiClient';
import {
  qtndApi,
  type AccessTier,
  type QtndBankRow,
  type QtndQuestionFormat,
  type QtndQuestionLevel,
  type QtndQuestionRow,
  type QuestionStatus,
} from '../../../services/qtndApi';
import type { TextEditableElement } from '../../../utils/math/mathInsertion';
import { useApp } from '../../../context/AppContext';
import { QtndMathInput } from './QtndMathInput';
import { QtndQuestionPreview } from './QtndQuestionPreview';
import { CmsMediaPickerModal } from '../../common/CmsMediaPickerModal';
import {
  appendQuestionTagsFromRaw,
  btnPrimary,
  btnSecondary,
  effectiveTierOf,
  getShortAnswerQd764Warning,
  hasQuestionTag,
  inputCls,
  QUESTION_IMAGE_ACCEPT_ATTR,
  QUESTION_TAG_MAX_COUNT,
  QUESTION_TAG_QUICK_SUGGESTIONS,
  resolveQuestionImageUrl,
  TIER_LABELS,
  TIER_OPTIONS,
  TIER_RANK,
  validateQuestionDraft,
  validateQuestionImageFile,
  type QuestionDraft,
} from './qtndTypes';

interface QtndQuestionFormProps {
  selectedId: string;
  selectedRow: QtndQuestionRow | null;
  expectedVersion?: number;
  draft: QuestionDraft;
  allBanks: QtndBankRow[];
  catalog: CmsCatalog | null;
  busy: boolean;
  showPreview: boolean;
  onTogglePreview: () => void;
  onChange: (next: QuestionDraft) => void;
  onOpenMath: (el: TextEditableElement | null, onApply: (next: string) => void) => void;
  onSave: () => void;
  onQuickStatus: (status: QuestionStatus) => void;
  onClone: (archiveOriginal: boolean) => void;
  onClose: () => void;
}

export const QtndQuestionForm: React.FC<QtndQuestionFormProps> = ({
  selectedId,
  selectedRow,
  expectedVersion,
  draft,
  allBanks,
  catalog,
  busy,
  showPreview,
  onTogglePreview,
  onChange,
  onOpenMath,
  onSave,
  onQuickStatus,
  onClone,
  onClose,
}) => {
  const { currentUser } = useApp();
  const [tagInput, setTagInput] = useState('');
  const [imgThumbError, setImgThumbError] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [archiveOrigOnClone, setArchiveOrigOnClone] = useState(true);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('');
  const [restorableLocalDraft, setRestorableLocalDraft] = useState<{ savedAt: string; draft: QuestionDraft } | null>(null);
  const formRootRef = useRef<HTMLDivElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const localDraftKey = `scholyx_qtnd_q_draft:${currentUser.id || 'anon'}:${selectedId || 'new'}`;

  useEffect(() => {
    setImgThumbError(false);
  }, [draft.imageUrl]);

  useEffect(() => {
    setImageUploadError('');
    setAutosaveStatus('');
    try {
      const raw = window.localStorage.getItem(localDraftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { savedAt?: string; draft?: QuestionDraft };
        if (parsed?.draft && typeof parsed.draft.content === 'string') {
          setRestorableLocalDraft({
            savedAt: parsed.savedAt || '',
            draft: parsed.draft,
          });
        } else {
          setRestorableLocalDraft(null);
        }
      } else {
        setRestorableLocalDraft(null);
      }
    } catch {
      setRestorableLocalDraft(null);
    }
  }, [localDraftKey]);

  const pickedBank = allBanks.find((b) => b.ma_ngan_hang === draft.bankId);
  const bankMinTierRank = pickedBank ? TIER_RANK[pickedBank.muc_truy_cap] : 0;

  // Strict cascading topic filter based on selected Bank's subject & optional fixed topic
  const availableTopics = (catalog?.topics ?? []).filter((t) => {
    if (!pickedBank) return true;
    if (pickedBank.ma_mon && t.ma_mon !== pickedBank.ma_mon) return false;
    if (pickedBank.ma_chu_de && t.ma_chu_de !== pickedBank.ma_chu_de) return false;
    return true;
  });

  const inUse = Boolean(selectedRow?.in_use);
  const effectiveTier = effectiveTierOf(pickedBank?.muc_truy_cap ?? selectedRow?.bank_tier, draft.tier);
  const isElevatedByBank = Boolean(
    pickedBank && TIER_RANK[pickedBank.muc_truy_cap] > TIER_RANK[draft.tier],
  );
  const isHiddenByBank = Boolean(pickedBank && pickedBank.trang_thai === 'archived');
  const qd764Warning =
    draft.format === 'tra_loi_ngan' ? getShortAnswerQd764Warning(draft.shortAnswer) : null;
  const validationErrors = validateQuestionDraft(draft, pickedBank);

  const draftFingerprint = JSON.stringify(draft);
  const hasMountedForKeyRef = useRef<string>('');

  useEffect(() => {
    if (inUse || busy) return;
    if (hasMountedForKeyRef.current !== localDraftKey) {
      hasMountedForKeyRef.current = localDraftKey;
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        const savedAt = new Date().toLocaleTimeString('vi-VN');
        window.localStorage.setItem(
          localDraftKey,
          JSON.stringify({ savedAt, draft: draftRef.current }),
        );
        setAutosaveStatus(`Đã tự động lưu nháp cục bộ lúc ${savedAt}`);
      } catch {
        // Ignore storage quota issues
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [localDraftKey, draftFingerprint, inUse, busy]);

  const clearLocalDraft = () => {
    try {
      window.localStorage.removeItem(localDraftKey);
    } catch {
      // ignore
    }
    setRestorableLocalDraft(null);
    setAutosaveStatus('');
  };

  const handleSaveWithClear = () => {
    clearLocalDraft();
    onSave();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        if (!busy && !inUse && validationErrors.length === 0) {
          clearLocalDraft();
          onSave();
        }
      } else if (key === 'm') {
        e.preventDefault();
        if (busy || inUse) return;
        const active = document.activeElement;
        const editable =
          active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement
            ? active
            : null;
        onOpenMath(editable, (nextVal) => {
          onChange({ ...draftRef.current, content: nextVal });
        });
      }
    };
    const root = formRootRef.current;
    if (!root) return;
    root.addEventListener('keydown', onKeyDown);
    return () => root.removeEventListener('keydown', onKeyDown);
  });

  const handleBankChange = (nextBankId: string) => {
    const nextBank = allBanks.find((b) => b.ma_ngan_hang === nextBankId);
    let nextTopicId = draft.topicId;
    let nextTier = draft.tier;

    if (nextBank) {
      if (nextBank.ma_chu_de) {
        nextTopicId = nextBank.ma_chu_de;
      } else if (nextTopicId) {
        const currentTopicObj = (catalog?.topics ?? []).find((t) => t.ma_chu_de === nextTopicId);
        if (currentTopicObj && nextBank.ma_mon && currentTopicObj.ma_mon !== nextBank.ma_mon) {
          nextTopicId = '';
        }
      }
      // Auto-lift minimum question tier to match bank tier
      if (TIER_RANK[nextTier] < TIER_RANK[nextBank.muc_truy_cap]) {
        nextTier = nextBank.muc_truy_cap;
      }
    }

    onChange({
      ...draft,
      bankId: nextBankId,
      topicId: nextTopicId,
      tier: nextTier,
    });
  };

  const handleFormatChange = (nextFmt: QtndQuestionFormat) => {
    // Clean switch: never leak MCQ index into shortAnswer; preserve separate fields cleanly
    onChange({
      ...draft,
      format: nextFmt,
      ...(nextFmt === 'tra_loi_ngan'
        ? {
            // If coming from MCQ/TF and shortAnswer wasn't intentionally typed, keep empty
            shortAnswer: draft.format === 'tra_loi_ngan' ? draft.shortAnswer : '',
          }
        : {}),
    });
  };

  const addTagsFromRaw = (raw: string) => {
    if (!raw.trim()) return;
    const next = appendQuestionTagsFromRaw(draft.tags, raw);
    const changed =
      next.length !== draft.tags.length || next.some((tag, idx) => tag !== draft.tags[idx]);
    if (changed) {
      onChange({ ...draft, tags: next });
    }
    setTagInput('');
  };

  const addQuickTag = (tag: string) => {
    if (busy || draft.tags.length >= QUESTION_TAG_MAX_COUNT || hasQuestionTag(draft.tags, tag)) {
      return;
    }
    const next = appendQuestionTagsFromRaw(draft.tags, tag);
    onChange({ ...draft, tags: next });
  };

  const removeTag = (idx: number) => {
    onChange({ ...draft, tags: draft.tags.filter((_, i) => i !== idx) });
  };

  const updateOption = (idx: number, val: string) => {
    const nextOpts: [string, string, string, string] = [...draft.options];
    nextOpts[idx] = val;
    onChange({ ...draft, options: nextOpts });
  };

  const updateTfAnswer = (idx: number, val: boolean) => {
    const nextAns: [boolean, boolean, boolean, boolean] = [...draft.tfAnswers];
    nextAns[idx] = val;
    onChange({ ...draft, tfAnswers: nextAns });
  };

  const resolvedImageUrl = resolveQuestionImageUrl(draft.imageUrl);

  const normalizeUploadedFile = (rawFile: File): File => {
    if (rawFile.name && rawFile.name.includes('.')) {
      return rawFile;
    }
    const extByMime: Record<string, string> = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const ext = extByMime[(rawFile.type || '').toLowerCase()] ?? 'png';
    return new File([rawFile], `anh-minh-hoa.${ext}`, {
      type: rawFile.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
    });
  };

  const handleUploadQuestionImage = async (rawFile: File) => {
    if (uploadingImage || busy || inUse) return;
    setImageUploadError('');

    const file = normalizeUploadedFile(rawFile);
    const check = validateQuestionImageFile(file);
    if (!check.ok) {
      setImageUploadError(check.message);
      return;
    }

    setUploadingImage(true);
    try {
      const uploaded = await qtndApi.uploadQuestionImage(file);
      setImgThumbError(false);
      onChange({ ...draftRef.current, imageUrl: uploaded.url });
    } catch (err) {
      setImageUploadError(
        formatApiError(err, 'Không thể tải ảnh minh họa lên hệ thống. Vui lòng thử lại.'),
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleImageFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void handleUploadQuestionImage(file);
    }
  };

  const handleImageDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImage(false);
    if (uploadingImage || busy || inUse) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleUploadQuestionImage(file);
    }
  };

  const handleImagePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (uploadingImage || busy || inUse) return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
    const pastedFile = imageItem?.getAsFile() ?? e.clipboardData?.files?.[0] ?? null;
    if (pastedFile) {
      e.preventDefault();
      void handleUploadQuestionImage(pastedFile);
    }
  };

  const handleRemoveImage = () => {
    if (uploadingImage || busy || inUse) return;
    setImageUploadError('');
    setImgThumbError(false);
    onChange({ ...draft, imageUrl: '' });
  };

  return (
    <div ref={formRootRef} className="qtnd-subsurface p-4 sm:p-5 space-y-4 border border-emerald-500/30">
      {/* Form Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="space-y-0.5">
          <h4 className="text-base font-bold text-white flex flex-wrap items-center gap-2">
            <span>{selectedId ? `Chỉnh sửa câu hỏi (${selectedId})` : 'Tạo câu hỏi mới'}</span>
            {selectedRow?.ma_cau_hoi_goc && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/35">
                Nhân bản từ {selectedRow.ma_cau_hoi_goc}
              </span>
            )}
          </h4>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            {expectedVersion !== undefined && (
              <span className="font-mono">Phiên bản đồng bộ máy chủ: v{expectedVersion}</span>
            )}
            <span>
              Phím tắt: <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Ctrl+S</kbd> lưu ·{' '}
              <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Ctrl+M</kbd> gõ MathLive
            </span>
            {autosaveStatus && (
              <span className="text-emerald-300 font-semibold">· {autosaveStatus}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg border border-slate-700 cursor-pointer"
        >
          Đóng biểu mẫu
        </button>
      </div>

      {restorableLocalDraft && !inUse && (
        <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            Phát hiện bản nháp cục bộ đã lưu tự động{restorableLocalDraft.savedAt ? ` lúc ${restorableLocalDraft.savedAt}` : ''}.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onChange(restorableLocalDraft.draft);
                setRestorableLocalDraft(null);
                setAutosaveStatus('Đã khôi phục bản nháp cục bộ');
              }}
              className="px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
            >
              Khôi phục nháp
            </button>
            <button
              type="button"
              onClick={clearLocalDraft}
              className="px-2.5 py-1 rounded border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              Bỏ qua
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Inheritance Alerts */}
      {(isHiddenByBank || isElevatedByBank) && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            {isHiddenByBank && (
              <p>
                <strong>Đang ẩn do Ngân hàng lưu trữ:</strong> Ngân hàng{' '}
                <span className="font-mono">{pickedBank?.ma_ngan_hang}</span> đang ở trạng thái{' '}
                <strong>Lưu trữ</strong>, câu hỏi này sẽ không hiển thị với học sinh cho đến khi ngân hàng hoạt động lại.
              </p>
            )}
            {isElevatedByBank && (
              <p>
                <strong>Hiệu lực: {TIER_LABELS[effectiveTier]} theo Ngân hàng.</strong> Ngân hàng hiện
                có gói <strong>{TIER_LABELS[pickedBank?.muc_truy_cap ?? 'vip']}</strong> cao hơn gói riêng của câu hỏi.
              </p>
            )}
          </div>
        </div>
      )}

      {/* In-Use Protection Bar (Archive/Restore + Clone) */}
      {selectedId && inUse && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-950/25 p-3.5 text-xs space-y-2.5">
          <div className="flex items-start gap-2 text-indigo-200">
            <Lock className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">Câu hỏi đang được tham chiếu trong đề thi hoặc bài làm cũ.</strong>{' '}
              Để bảo toàn lịch sử chấm điểm, không thể sửa trực tiếp nội dung/đáp án. Bạn có thể{' '}
              <strong>Lưu trữ / Khôi phục trạng thái</strong> hoặc <strong>Nhân bản thành phiên bản mới</strong> để biên tập.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {selectedRow?.trang_thai === 'published' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onQuickStatus('archived')}
                className={`${btnSecondary} inline-flex items-center gap-1.5 border-amber-500/40 text-amber-200`}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Lưu trữ câu hỏi này</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onQuickStatus('published')}
                className={`${btnSecondary} inline-flex items-center gap-1.5 border-emerald-500/40 text-emerald-200`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi phục Xuất bản</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => onClone(archiveOrigOnClone)}
              className={`${btnPrimary} inline-flex items-center gap-1.5`}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Nhân bản thành bản nháp mới</span>
            </button>

            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer ml-1">
              <input
                type="checkbox"
                checked={archiveOrigOnClone}
                onChange={(e) => setArchiveOrigOnClone(e.target.checked)}
                className="accent-emerald-500 cursor-pointer"
              />
              <span>Lưu trữ luôn câu gốc sau khi nhân bản</span>
            </label>
          </div>
        </div>
      )}

      {/* Classification Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-sm">
        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Ngân hàng câu hỏi *</span>
          <select
            className={inputCls}
            value={draft.bankId}
            onChange={(e) => handleBankChange(e.target.value)}
          >
            <option value="">-- Chọn ngân hàng đề --</option>
            {allBanks.map((b) => (
              <option key={b.ma_ngan_hang} value={b.ma_ngan_hang}>
                {b.ten_ngan_hang} ({b.ma_ngan_hang})
                {b.muc_truy_cap === 'vip' ? ' [VIP]' : ''}
                {b.trang_thai === 'archived' ? ' [Lưu trữ]' : ''}
              </option>
            ))}
            {draft.bankId && !allBanks.some((b) => b.ma_ngan_hang === draft.bankId) && (
              <option value={draft.bankId}>{draft.bankId}</option>
            )}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">
            Chủ đề kiến thức *{' '}
            {pickedBank?.ma_mon && (
              <span className="text-emerald-400 font-normal">
                (Đã lọc theo {pickedBank.ma_chu_de ? 'chủ đề cố định của ngân hàng' : `môn ${pickedBank.ma_mon}`})
              </span>
            )}
          </span>
          <select
            className={inputCls}
            value={draft.topicId}
            disabled={Boolean(pickedBank?.ma_chu_de)}
            onChange={(e) => onChange({ ...draft, topicId: e.target.value })}
          >
            <option value="">-- Chọn chủ đề --</option>
            {availableTopics.map((t) => (
              <option key={t.ma_chu_de} value={t.ma_chu_de}>
                {t.ten_chu_de} ({t.ma_chu_de})
              </option>
            ))}
            {draft.topicId && !availableTopics.some((t) => t.ma_chu_de === draft.topicId) && (
              <option value={draft.topicId}>{draft.topicId} (không khớp phạm vi ngân hàng)</option>
            )}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Dạng thức câu hỏi (QĐ 764) *</span>
          <select
            className={inputCls}
            value={draft.format}
            onChange={(e) => handleFormatChange(e.target.value as QtndQuestionFormat)}
          >
            <option value="nhieu_lua_chon">Phần I: Trắc nghiệm 4 lựa chọn</option>
            <option value="dung_sai">Phần II: Trắc nghiệm Đúng / Sai 4 ý</option>
            <option value="tra_loi_ngan">Phần III: Trả lời ngắn (điền kết quả)</option>
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Mức độ nhận thức *</span>
          <select
            className={inputCls}
            value={draft.level}
            onChange={(e) => onChange({ ...draft, level: e.target.value as QtndQuestionLevel })}
          >
            <option value="biet">Nhận biết</option>
            <option value="hieu">Thông hiểu</option>
            <option value="van_dung">Vận dụng / Vận dụng cao</option>
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">
            Gói quyền truy cập{' '}
            {pickedBank && pickedBank.muc_truy_cap !== 'public' && (
              <span className="text-slate-400 font-normal">(tối thiểu {pickedBank.muc_truy_cap.toUpperCase()})</span>
            )}
          </span>
          <select
            className={inputCls}
            value={draft.tier}
            onChange={(e) => onChange({ ...draft, tier: e.target.value as AccessTier })}
          >
            {TIER_OPTIONS.map((opt) => (
              <option
                key={opt.value}
                value={opt.value}
                disabled={TIER_RANK[opt.value] < bankMinTierRank}
              >
                {opt.label}
                {TIER_RANK[opt.value] < bankMinTierRank ? ' (thấp hơn ngân hàng)' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Trạng thái câu hỏi</span>
          <select
            className={inputCls}
            value={draft.status}
            onChange={(e) => onChange({ ...draft, status: e.target.value as QuestionStatus })}
          >
            <option value="draft" disabled={inUse}>
              Bản nháp (Draft){inUse ? ' — không khả dụng khi câu đang tham chiếu' : ''}
            </option>
            <option value="published">Xuất bản (Yêu cầu có lời giải)</option>
            <option value="archived">Lưu trữ (Archived)</option>
          </select>
        </label>
      </div>

      {/* Question Stem + MathLive + KaTeX */}
      <QtndMathInput
        multiline
        rows={3}
        label="Nội dung đề bài (Markdown & Công thức LaTeX) *"
        placeholder="Nhập nội dung câu hỏi..."
        value={draft.content}
        onChange={(next) => onChange({ ...draft, content: next })}
        onOpenMath={onOpenMath}
      />

      {/* Dynamic Answer Block per QĐ 764 Format */}
      {draft.format === 'nhieu_lua_chon' && (
        <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
          <div className="text-xs font-semibold text-emerald-400">
            4 Phương án lựa chọn (Hỗ trợ MathLive &amp; xem trước KaTeX; các phương án không được trùng nhau)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(['A', 'B', 'C', 'D'] as const).map((letter, idx) => {
              const isCorrect = draft.mcqAnswer === idx;
              return (
                <div
                  key={letter}
                  className={`p-2.5 rounded-lg border flex items-start gap-2.5 ${
                    isCorrect
                      ? 'border-emerald-500/60 bg-emerald-950/20'
                      : 'border-slate-800 bg-[#111827]'
                  }`}
                >
                  <input
                    type="radio"
                    name="qtnd-mcq-correct"
                    checked={isCorrect}
                    onChange={() => onChange({ ...draft, mcqAnswer: idx })}
                    className="accent-emerald-500 w-4 h-4 cursor-pointer shrink-0 mt-2.5"
                    title={`Chọn ${letter} là đáp án đúng`}
                  />
                  <span className="font-bold text-xs text-slate-300 w-5 shrink-0 mt-2.5">
                    {letter}.
                  </span>
                  <QtndMathInput
                    compact
                    ariaLabel={`Phương án ${letter}`}
                    placeholder={`Nhập phương án ${letter}...`}
                    value={draft.options[idx]}
                    onChange={(val) => updateOption(idx, val)}
                    onOpenMath={onOpenMath}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {draft.format === 'dung_sai' && (
        <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
          <div className="text-xs font-semibold text-cyan-400">
            4 Mệnh đề Đúng / Sai (Phần II QĐ 764 — thang điểm lũy tiến 0.1 / 0.25 / 0.5 / 1.0; hỗ trợ MathLive)
          </div>
          <div className="space-y-2.5">
            {(['a', 'b', 'c', 'd'] as const).map((letter, idx) => {
              const val = draft.tfAnswers[idx];
              return (
                <div
                  key={letter}
                  className="p-2.5 rounded-lg border border-slate-800 bg-[#111827] flex flex-wrap sm:flex-nowrap items-start gap-2.5"
                >
                  <span className="font-bold text-xs text-cyan-300 w-6 shrink-0 mt-2.5">
                    {letter})
                  </span>
                  <QtndMathInput
                    compact
                    ariaLabel={`Mệnh đề ${letter}`}
                    placeholder={`Nội dung mệnh đề ${letter})...`}
                    value={draft.options[idx]}
                    onChange={(textVal) => updateOption(idx, textVal)}
                    onOpenMath={onOpenMath}
                  />
                  <div className="flex items-center gap-1 shrink-0 mt-1">
                    <button
                      type="button"
                      onClick={() => updateTfAnswer(idx, true)}
                      className={`px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer ${
                        val
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      Đúng
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTfAnswer(idx, false)}
                      className={`px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer ${
                        !val
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      Sai
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {draft.format === 'tra_loi_ngan' && (
        <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-amber-300">
                Đáp án trả lời ngắn chuẩn *
              </span>
              <input
                type="text"
                className={inputCls}
                placeholder="Ví dụ: 3,14 hoặc -2.5"
                value={draft.shortAnswer}
                onChange={(e) => onChange({ ...draft, shortAnswer: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">
                Đơn vị hiển thị (tùy chọn)
              </span>
              <input
                type="text"
                className={inputCls}
                placeholder="Ví dụ: gam, m/s, cm..."
                value={draft.unit}
                onChange={(e) => onChange({ ...draft, unit: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">
                Sai số cho phép (tolerance)
              </span>
              <input
                type="number"
                step="any"
                min={0}
                className={inputCls}
                placeholder="Ví dụ: 0.01"
                value={draft.tolerance}
                onChange={(e) => onChange({ ...draft, tolerance: e.target.value })}
              />
            </label>
          </div>

          {qd764Warning && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>{qd764Warning}</span>
            </div>
          )}
        </div>
      )}

      {/* Question Illustration Upload (file picker, drag & drop, Ctrl+V paste) & Tags (chip input) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <span className="text-xs font-semibold text-slate-300 block">
            Ảnh minh họa câu hỏi (tùy chọn)
          </span>

          <input
            ref={imageFileInputRef}
            type="file"
            accept={QUESTION_IMAGE_ACCEPT_ATTR}
            className="hidden"
            disabled={uploadingImage || busy || inUse}
            onChange={handleImageFileInput}
          />

          <div
            tabIndex={inUse ? -1 : 0}
            role="region"
            aria-label="Khu vực tải ảnh minh họa câu hỏi"
            onDragEnter={(e) => {
              e.preventDefault();
              if (!uploadingImage && !busy && !inUse) setIsDraggingImage(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploadingImage && !busy && !inUse) setIsDraggingImage(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsDraggingImage(false);
              }
            }}
            onDrop={handleImageDrop}
            onPaste={handleImagePaste}
            className={`rounded-xl border-2 border-dashed p-3.5 transition outline-none focus:ring-2 focus:ring-emerald-500/40 ${
              isDraggingImage
                ? 'border-emerald-400 bg-emerald-500/10'
                : 'border-slate-700 bg-[#0b1120] hover:border-emerald-500/60'
            } ${inUse ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            {uploadingImage ? (
              <div className="flex flex-col items-center justify-center gap-2 py-5 text-center">
                <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
                <p className="text-xs font-semibold text-emerald-300">
                  Đang tải ảnh minh họa lên hệ thống...
                </p>
                <p className="text-[11px] text-slate-400">Vui lòng chờ trong giây lát</p>
              </div>
            ) : resolvedImageUrl ? (
              <div className="space-y-3">
                <div className="flex justify-center rounded-lg border border-slate-700/80 bg-slate-950/60 p-2">
                  {!imgThumbError ? (
                    <img
                      src={resolvedImageUrl}
                      alt="Xem trước ảnh minh họa câu hỏi"
                      referrerPolicy="no-referrer"
                      className="max-h-44 max-w-full rounded bg-white/95 p-1 object-contain"
                      onError={() => setImgThumbError(true)}
                    />
                  ) : (
                    <div className="flex items-center gap-2 py-4 text-xs text-amber-300">
                      <ImageOff className="w-4 h-4 shrink-0" />
                      <span>Không tải được ảnh minh họa. Hãy thử tải lại ảnh khác.</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    Có thể kéo thả hoặc nhấn <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[10px]">Ctrl+V</kbd> vào khung để thay ảnh
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || inUse || uploadingImage}
                      onClick={() => setMediaPickerOpen(true)}
                      className={`${btnSecondary} inline-flex items-center gap-1.5 !py-1.5 !px-2.5 !text-xs`}
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Chọn từ Kho Media</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || inUse || uploadingImage}
                      onClick={() => imageFileInputRef.current?.click()}
                      className={`${btnSecondary} inline-flex items-center gap-1.5 !py-1.5 !px-2.5 !text-xs`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Tải ảnh khác</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || inUse || uploadingImage}
                      onClick={handleRemoveImage}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-300 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa ảnh</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-3 text-center">
                <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <ImagePlus className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-slate-200">
                    Kéo thả ảnh vào đây, chọn từ máy tính hoặc nhấn{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[11px]">
                      Ctrl+V
                    </kbd>{' '}
                    để dán ảnh chụp màn hình
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Hỗ trợ PNG, JPG, WEBP, GIF · Dung lượng tối đa 5MB
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                  <button
                    type="button"
                    disabled={busy || inUse || uploadingImage}
                    onClick={() => setMediaPickerOpen(true)}
                    className={`${btnSecondary} inline-flex items-center gap-1.5 !py-1.5 !px-3 !text-xs`}
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Chọn từ Kho Media</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || inUse || uploadingImage}
                    onClick={() => imageFileInputRef.current?.click()}
                    className={`${btnSecondary} inline-flex items-center gap-1.5 !py-1.5 !px-3 !text-xs`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Tải ảnh từ máy</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {imageUploadError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{imageUploadError}</span>
            </div>
          )}

          {draft.imageUrl.trim() && !resolvedImageUrl && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span>Đường dẫn ảnh hiện tại không hợp lệ. Vui lòng tải lại ảnh từ máy tính.</span>
              <button
                type="button"
                onClick={handleRemoveImage}
                className="text-rose-300 hover:underline font-semibold shrink-0 cursor-pointer"
              >
                Xóa
              </button>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-slate-300 block">
              Nhãn phân loại / Từ khóa (tùy chọn)
            </span>
            <p className="text-[11px] text-slate-400">
              Dùng để đánh dấu nguồn đề hoặc dạng bài nhỏ giúp dễ tìm lại sau này (có thể bỏ trống).
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              className={`${inputCls} flex-1`}
              placeholder="VD: Đề minh họa 2026, Bài toán thực tế, Cực trị..."
              value={tagInput}
              disabled={draft.tags.length >= QUESTION_TAG_MAX_COUNT}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addTagsFromRaw(tagInput);
                }
              }}
              onBlur={() => {
                if (tagInput.trim()) addTagsFromRaw(tagInput);
              }}
            />
            <button
              type="button"
              onClick={() => addTagsFromRaw(tagInput)}
              disabled={!tagInput.trim() || draft.tags.length >= QUESTION_TAG_MAX_COUNT}
              className={btnSecondary}
            >
              Thêm
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] text-slate-400">Gợi ý nhanh:</span>
            {QUESTION_TAG_QUICK_SUGGESTIONS.map((suggestion) => {
              const isSelected = hasQuestionTag(draft.tags, suggestion);
              const isDisabled =
                isSelected || busy || draft.tags.length >= QUESTION_TAG_MAX_COUNT;
              return (
                <button
                  key={suggestion}
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => addQuickTag(suggestion)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition ${
                    isSelected
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 opacity-75 cursor-default'
                      : 'bg-[#0b1120] text-slate-300 border-slate-700 hover:border-emerald-500/60 hover:text-emerald-200 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer'
                  }`}
                >
                  {isSelected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                  <span>{suggestion}</span>
                </button>
              );
            })}
          </div>
          {draft.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {draft.tags.map((tag, idx) => (
                <span
                  key={`${tag}-${idx}`}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-emerald-500/15 text-emerald-200 border border-emerald-500/35"
                >
                  <span>{tag}</span>
                  <button
                    type="button"
                    aria-label={`Xóa nhãn ${tag}`}
                    onClick={() => removeTag(idx)}
                    className="hover:text-rose-300 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Explanation + MathLive + Live KaTeX Preview */}
      <QtndMathInput
        multiline
        rows={3}
        label={`Lời giải chi tiết ${draft.status === 'published' ? '(Bắt buộc khi Xuất bản) *' : ''}`}
        placeholder="Trình bày phương pháp giải và công thức áp dụng..."
        previewLabel="Xem trước lời giải KaTeX:"
        value={draft.explanation}
        onChange={(next) => onChange({ ...draft, explanation: next })}
        onOpenMath={onOpenMath}
      />

      {/* Inline Client Validation Summary */}
      {validationErrors.length > 0 && !inUse && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
          <div className="font-semibold flex items-center gap-1.5 text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Cần hoàn thiện trước khi lưu:</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {validationErrors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Primary Action Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || uploadingImage || inUse || validationErrors.length > 0}
          title={inUse ? 'Câu hỏi đang tham chiếu — hãy dùng Lưu trữ hoặc Nhân bản ở khung phía trên' : undefined}
          onClick={handleSaveWithClear}
        >
          Lưu câu hỏi trên máy chủ
        </button>

        <button
          type="button"
          className={`${btnSecondary} inline-flex items-center gap-1.5`}
          onClick={onTogglePreview}
          aria-expanded={showPreview}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{showPreview ? 'Ẩn xem trước' : 'Xem trước câu hỏi'}</span>
        </button>

        {selectedId && !inUse && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onClone(false)}
            className={`${btnSecondary} inline-flex items-center gap-1.5`}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Nhân bản câu hỏi</span>
          </button>
        )}
      </div>

      {/* Full Student-Accurate Question Preview */}
      {showPreview && <QtndQuestionPreview draft={draft} />}
      <CmsMediaPickerModal
        open={mediaPickerOpen}
        title="Chọn ảnh minh họa câu hỏi từ Kho Media CMS"
        selectedUrl={draft.imageUrl}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={(sel) => {
          setImgThumbError(false);
          onChange({ ...draftRef.current, imageUrl: sel.url });
          setMediaPickerOpen(false);
        }}
      />
    </div>
  );
};
