import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Save, X } from 'lucide-react';
import type { AIDraftQuestion } from '../../../services/aiApi';
import { formatApiError } from '../../../services/http/apiClient';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import type { AccessTier, QtndBankRow } from '../../../services/qtndApi';
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  parseDecimalInput,
  TIER_OPTIONS,
} from './qtndTypes';
import { QtndMathInput } from './QtndMathInput';
import { MathEditorDialog } from '../../math-editor/MathEditorDialog';
import { useMathEditor } from '../../math-editor/useMathEditor';

interface QtndAiDraftEditModalProps {
  draft: AIDraftQuestion;
  catalog: CmsCatalog | null;
  activeBanks: QtndBankRow[];
  onClose: () => void;
  onSave: (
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
  ) => Promise<void>;
}

export const QtndAiDraftEditModal: React.FC<QtndAiDraftEditModalProps> = ({
  draft,
  catalog,
  activeBanks,
  onClose,
  onSave,
}) => {
  const initialOpts = (): [string, string, string, string] => {
    if (draft.dinh_dang_cau === 'dung_sai' && Array.isArray(draft.du_lieu_cau_hoi?.menh_de)) {
      const m = draft.du_lieu_cau_hoi.menh_de as Array<{ text?: string }>;
      return [m[0]?.text ?? '', m[1]?.text ?? '', m[2]?.text ?? '', m[3]?.text ?? ''];
    }
    const p = Array.isArray(draft.du_lieu_cau_hoi?.phuong_an)
      ? (draft.du_lieu_cau_hoi.phuong_an as string[])
      : [];
    return [p[0] ?? '', p[1] ?? '', p[2] ?? '', p[3] ?? ''];
  };

  const initialTf = (): [boolean, boolean, boolean, boolean] => {
    const map = draft.dap_an_dung?.menh_de as Record<string, boolean> | undefined;
    return [
      Boolean(map?.a),
      Boolean(map?.b),
      Boolean(map?.c),
      Boolean(map?.d),
    ];
  };

  const [topicId, setTopicId] = useState(draft.ma_chu_de || '');
  const [bankId, setBankId] = useState(draft.ma_ngan_hang || '');
  const [tier, setTier] = useState<AccessTier>((draft.muc_truy_cap as AccessTier) || 'free');
  const [format, setFormat] = useState<'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan'>(
    draft.dinh_dang_cau,
  );
  const [level, setLevel] = useState<'biet' | 'hieu' | 'van_dung'>(draft.muc_do);
  const [content, setContent] = useState(draft.noi_dung || '');
  const [options, setOptions] = useState<[string, string, string, string]>(initialOpts);
  const [mcqAnswer, setMcqAnswer] = useState<number>(
    typeof draft.dap_an_dung?.index === 'number' ? draft.dap_an_dung.index : 0,
  );
  const [tfAnswers, setTfAnswers] = useState<[boolean, boolean, boolean, boolean]>(initialTf);
  const [shortAnswer, setShortAnswer] = useState<string>(
    draft.dap_an_dung?.gia_tri !== undefined ? String(draft.dap_an_dung.gia_tri) : '',
  );
  const [unit, setUnit] = useState<string>(String(draft.du_lieu_cau_hoi?.don_vi ?? ''));
  const [tolerance, setTolerance] = useState<string>(
    draft.sai_so_cho_phep !== null && draft.sai_so_cho_phep !== undefined
      ? String(draft.sai_so_cho_phep)
      : '',
  );
  const [explanation, setExplanation] = useState(draft.loi_giai || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mathEditor = useMathEditor();

  const selectedTopic = (catalog?.topics ?? []).find((t) => t.ma_chu_de === topicId);
  const effectiveSubject = selectedTopic?.ma_mon || draft.ma_mon || '';
  const matchingBanks = activeBanks.filter(
    (b) =>
      b.trang_thai === 'active' &&
      (!effectiveSubject || b.ma_mon === effectiveSubject) &&
      (!b.ma_chu_de || b.ma_chu_de === topicId),
  );

  const handleSubmit = async (approveAfter: boolean) => {
    setError('');
    if (!content.trim()) {
      setError('Vui lòng nhập nội dung câu hỏi.');
      return;
    }
    if (!topicId) {
      setError('Vui lòng chọn chủ đề kiến thức.');
      return;
    }
    if (approveAfter && !explanation.trim()) {
      setError('Bắt buộc có lời giải chi tiết trước khi phê duyệt xuất bản.');
      return;
    }

    let parsedTol: number | null = null;
    if (format === 'tra_loi_ngan' && tolerance.trim() !== '') {
      const n = parseDecimalInput(tolerance);
      if (n === null || n < 0) {
        setError('Sai số cho phép phải là số không âm (chấp nhận dấu phẩy hoặc dấu chấm).');
        return;
      }
      parsedTol = n;
    }

    setBusy(true);
    try {
      await onSave(
        draft.ma_cau_hoi,
        {
          bankId: bankId || null,
          topicId,
          content: content.trim(),
          format,
          level,
          options: format === 'tra_loi_ngan' ? undefined : [...options],
          answer:
            format === 'nhieu_lua_chon'
              ? mcqAnswer
              : format === 'dung_sai'
                ? [...tfAnswers]
                : shortAnswer.trim(),
          unit: format === 'tra_loi_ngan' ? unit.trim() : undefined,
          tolerance: format === 'tra_loi_ngan' ? parsedTol : null,
          explanation: explanation.trim(),
          tier,
        },
        approveAfter,
      );
      onClose();
    } catch (err) {
      setError(formatApiError(err, 'Không thể lưu câu hỏi nháp AI.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh sửa câu hỏi nháp AI"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0f172a] p-5 sm:p-6 space-y-4 text-slate-200 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h4 className="text-base font-bold text-white">Chỉnh sửa câu hỏi nháp do AI sinh</h4>
            {draft.ten_tai_lieu && (
              <p className="text-xs text-slate-400 mt-0.5">Nguồn: {draft.ten_tai_lieu}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <label className="grid gap-1">
            <span className="text-xs font-semibold text-slate-300">Chủ đề kiến thức *</span>
            <select
              className={inputCls}
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
            >
              <option value="">-- Chọn chủ đề --</option>
              {(catalog?.topics ?? []).map((t) => (
                <option key={t.ma_chu_de} value={t.ma_chu_de}>
                  {t.ten_chu_de}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1">
            <span className="text-xs font-semibold text-slate-300">Ngân hàng câu hỏi đích</span>
            <select
              className={inputCls}
              value={bankId}
              onChange={(e) => {
                const nextId = e.target.value;
                setBankId(nextId);
                const picked = matchingBanks.find((b) => b.ma_ngan_hang === nextId);
                if (picked && picked.muc_truy_cap === 'vip') {
                  setTier('vip');
                }
              }}
            >
              <option value="">Chưa gắn ngân hàng cụ thể</option>
              {matchingBanks.map((b) => (
                <option key={b.ma_ngan_hang} value={b.ma_ngan_hang}>
                  {b.ten_ngan_hang} ({b.muc_truy_cap.toUpperCase()})
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1">
            <span className="text-xs font-semibold text-slate-300">Dạng thức câu hỏi</span>
            <select
              className={inputCls}
              value={format}
              onChange={(e) => setFormat(e.target.value as typeof format)}
            >
              <option value="nhieu_lua_chon">Phần I · Nhiều lựa chọn</option>
              <option value="dung_sai">Phần II · Đúng / Sai 4 ý</option>
              <option value="tra_loi_ngan">Phần III · Trả lời ngắn</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              <span className="text-xs font-semibold text-slate-300">Mức độ</span>
              <select
                className={inputCls}
                value={level}
                onChange={(e) => setLevel(e.target.value as typeof level)}
              >
                <option value="biet">Nhận biết</option>
                <option value="hieu">Thông hiểu</option>
                <option value="van_dung">Vận dụng</option>
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold text-slate-300">Gói truy cập</span>
              <select
                className={inputCls}
                value={tier}
                onChange={(e) => setTier(e.target.value as AccessTier)}
              >
                {TIER_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.shortLabel}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="sm:col-span-2">
            <QtndMathInput
              multiline
              rows={3}
              label="Nội dung đề bài *"
              placeholder="Nhập nội dung đề bài (hỗ trợ LaTeX $...$)..."
              previewLabel="Xem trước đề bài KaTeX:"
              value={content}
              onChange={setContent}
              onOpenMath={mathEditor.openForTextarea}
            />
          </div>

          {format === 'nhieu_lua_chon' && (
            <div className="sm:col-span-2 space-y-2 p-3 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-xs font-semibold text-emerald-400">
                4 phương án lựa chọn (chọn 1 đáp án đúng · hỗ trợ MathLive &amp; KaTeX)
              </div>
              {(['A', 'B', 'C', 'D'] as const).map((letter, idx) => (
                <div key={letter} className="flex items-start gap-2">
                  <input
                    type="radio"
                    name="ai-draft-mcq-ans"
                    className="mt-2.5"
                    checked={mcqAnswer === idx}
                    onChange={() => setMcqAnswer(idx)}
                    aria-label={`Chọn đáp án ${letter} đúng`}
                  />
                  <span className="text-xs font-bold w-5 mt-2 text-slate-300">{letter}.</span>
                  <QtndMathInput
                    compact
                    ariaLabel={`Phương án ${letter}`}
                    placeholder={`Nội dung phương án ${letter}...`}
                    value={options[idx]}
                    onChange={(nextVal) => {
                      const next: [string, string, string, string] = [...options];
                      next[idx] = nextVal;
                      setOptions(next);
                    }}
                    onOpenMath={mathEditor.openForTextarea}
                  />
                </div>
              ))}
            </div>
          )}

          {format === 'dung_sai' && (
            <div className="sm:col-span-2 space-y-2 p-3 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-xs font-semibold text-emerald-400">
                4 mệnh đề Đúng / Sai (a, b, c, d · hỗ trợ MathLive &amp; KaTeX)
              </div>
              {(['a', 'b', 'c', 'd'] as const).map((key, idx) => (
                <div key={key} className="flex items-start gap-2">
                  <span className="text-xs font-bold w-5 mt-2 text-slate-300">{key})</span>
                  <QtndMathInput
                    compact
                    ariaLabel={`Mệnh đề ${key}`}
                    placeholder={`Nội dung mệnh đề ${key}...`}
                    value={options[idx]}
                    onChange={(nextVal) => {
                      const next: [string, string, string, string] = [...options];
                      next[idx] = nextVal;
                      setOptions(next);
                    }}
                    onOpenMath={mathEditor.openForTextarea}
                  />
                  <select
                    aria-label={`Đáp án mệnh đề ${key}`}
                    className="qtnd-input w-24 shrink-0"
                    value={tfAnswers[idx] ? 'true' : 'false'}
                    onChange={(e) => {
                      const next: [boolean, boolean, boolean, boolean] = [...tfAnswers];
                      next[idx] = e.target.value === 'true';
                      setTfAnswers(next);
                    }}
                  >
                    <option value="true">ĐÚNG</option>
                    <option value="false">SAI</option>
                  </select>
                </div>
              ))}
            </div>
          )}

          {format === 'tra_loi_ngan' && (
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#0b1120] border border-slate-800">
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Đáp án chuẩn *</span>
                <input
                  type="text"
                  className={inputCls}
                  value={shortAnswer}
                  onChange={(e) => setShortAnswer(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Đơn vị (tùy chọn)</span>
                <input
                  type="text"
                  className={inputCls}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Sai số cho phép</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,01"
                  className={inputCls}
                  value={tolerance}
                  onChange={(e) => setTolerance(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="sm:col-span-2">
            <QtndMathInput
              multiline
              rows={3}
              label="Lời giải chi tiết * (bắt buộc để phê duyệt)"
              placeholder="Trình bày lời giải chi tiết (hỗ trợ LaTeX $...$)..."
              previewLabel="Xem trước lời giải KaTeX:"
              value={explanation}
              onChange={setExplanation}
              onOpenMath={mathEditor.openForTextarea}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button type="button" onClick={onClose} className={btnSecondary} disabled={busy}>
            Hủy
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit(false)}
            className={`${btnSecondary} inline-flex items-center gap-1.5 border-cyan-500/40 text-cyan-200`}
            disabled={busy}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Lưu bản nháp</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit(true)}
            className={`${btnPrimary} inline-flex items-center gap-1.5`}
            disabled={busy}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Lưu &amp; Phê duyệt</span>
          </button>
        </div>
      </div>
      <MathEditorDialog {...mathEditor.dialogProps} />
    </div>
  );
};
