import React, { useState } from 'react';
import { AlertTriangle, Code2, Info, ChevronDown, ChevronRight } from 'lucide-react';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import type { AccessTier, BankStatus, QtndBankRow } from '../../../services/qtndApi';
import {
  asObject,
  btnPrimary,
  btnSecondary,
  inputCls,
  pretty,
  TIER_OPTIONS,
  validateBankDraft,
  type BankDraft,
} from './qtndTypes';

interface QtndBankFormProps {
  selectedId: string;
  selectedRow: QtndBankRow | null;
  expectedVersion?: number;
  draft: BankDraft;
  catalog: CmsCatalog | null;
  busy: boolean;
  onChange: (next: BankDraft) => void;
  onSave: () => void;
  onClose: () => void;
}

export const QtndBankForm: React.FC<QtndBankFormProps> = ({
  selectedId,
  selectedRow,
  expectedVersion,
  draft,
  catalog,
  busy,
  onChange,
  onSave,
  onClose,
}) => {
  const [showRawJson, setShowRawJson] = useState(false);
  const [rawJsonText, setRawJsonText] = useState('');
  const [rawJsonError, setRawJsonError] = useState('');

  const filteredTopics = (catalog?.topics ?? []).filter(
    (t) => !draft.subjectId || t.ma_mon === draft.subjectId,
  );
  const validationErrors = validateBankDraft(draft);
  const questionCount = Number(selectedRow?.question_count ?? 0);

  const toggleRawJson = () => {
    if (!showRawJson) {
      setRawJsonText(
        pretty({
          title: draft.title,
          subjectId: draft.subjectId,
          topicId: draft.topicId,
          tier: draft.tier,
          status: draft.status,
        }),
      );
      setRawJsonError('');
    }
    setShowRawJson((v) => !v);
  };

  const applyRawJson = () => {
    try {
      const parsed = asObject(JSON.parse(rawJsonText));
      const next: BankDraft = {
        title: typeof parsed.title === 'string' ? parsed.title : draft.title,
        subjectId: typeof parsed.subjectId === 'string' ? parsed.subjectId : draft.subjectId,
        topicId:
          parsed.topicId === null || parsed.topicId === ''
            ? null
            : typeof parsed.topicId === 'string'
              ? parsed.topicId
              : draft.topicId,
        tier:
          parsed.tier === 'public' || parsed.tier === 'free' || parsed.tier === 'vip'
            ? parsed.tier
            : draft.tier,
        status:
          parsed.status === 'active' || parsed.status === 'archived'
            ? parsed.status
            : draft.status,
      };
      onChange(next);
      setRawJsonError('');
      setShowRawJson(false);
    } catch (e) {
      setRawJsonError(e instanceof Error ? `JSON không hợp lệ: ${e.message}` : 'Cú pháp JSON không hợp lệ.');
    }
  };

  return (
    <div className="qtnd-subsurface p-4 sm:p-5 space-y-4 border border-emerald-500/30">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h4 className="text-base font-bold text-white">
            {selectedId ? `Chỉnh sửa ngân hàng câu hỏi (${selectedId})` : 'Tạo ngân hàng câu hỏi mới'}
          </h4>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-0.5">
            {expectedVersion !== undefined && (
              <span className="font-mono">Phiên bản máy chủ: v{expectedVersion}</span>
            )}
            {selectedId && (
              <span>
                Đang chứa <strong className="text-white">{questionCount}</strong> câu hỏi
              </span>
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

      {selectedId && questionCount > 0 && (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2.5 text-xs text-cyan-200 flex items-start gap-2">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>
              <strong>Kế thừa động quyền truy cập &amp; trạng thái:</strong> Đổi ngân hàng sang{' '}
              <strong>VIP</strong> hoặc <strong>Lưu trữ</strong> sẽ áp dụng hiệu lực tức thì cho học sinh
              mà không ghi đè dữ liệu gốc của {questionCount} câu hỏi bên trong (dễ dàng hoàn tác).
            </p>
            <p className="text-cyan-300/85">
              Bạn có thể mở rộng phạm vi từ 1 chủ đề sang <strong>Toàn bộ môn học</strong>; hệ thống chỉ
              chặn nếu phạm vi mới làm sai lệch câu hỏi đang có.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <label className="grid gap-1.5 md:col-span-2">
          <span className="text-xs font-semibold text-slate-300">Tên ngân hàng câu hỏi *</span>
          <input
            type="text"
            className={inputCls}
            placeholder="Ví dụ: Ngân hàng câu hỏi Toán THPT 2026"
            value={draft.title}
            onChange={(e) => onChange({ ...draft, title: e.target.value })}
          />
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Môn học *</span>
          <select
            className={inputCls}
            value={draft.subjectId}
            onChange={(e) => onChange({ ...draft, subjectId: e.target.value, topicId: null })}
          >
            <option value="">-- Chọn môn học --</option>
            {(catalog?.subjects ?? []).map((s) => (
              <option key={s.ma_mon} value={s.ma_mon}>
                {s.ten_mon} ({s.ma_mon})
              </option>
            ))}
            {draft.subjectId &&
              !(catalog?.subjects ?? []).some((s) => s.ma_mon === draft.subjectId) && (
                <option value={draft.subjectId}>{draft.subjectId}</option>
              )}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Phạm vi chủ đề (tùy chọn)</span>
          <select
            className={inputCls}
            value={draft.topicId ?? ''}
            onChange={(e) => onChange({ ...draft, topicId: e.target.value || null })}
          >
            <option value="">Toàn bộ môn học (chứa đa chủ đề)</option>
            {filteredTopics.map((t) => (
              <option key={t.ma_chu_de} value={t.ma_chu_de}>
                {t.ten_chu_de} ({t.ma_chu_de})
              </option>
            ))}
            {draft.topicId && !filteredTopics.some((t) => t.ma_chu_de === draft.topicId) && (
              <option value={draft.topicId}>{draft.topicId}</option>
            )}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Gói quyền truy cập</span>
          <select
            className={inputCls}
            value={draft.tier}
            onChange={(e) => onChange({ ...draft, tier: e.target.value as AccessTier })}
          >
            {TIER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-semibold text-slate-300">Trạng thái vận hành</span>
          <select
            className={inputCls}
            value={draft.status}
            onChange={(e) => onChange({ ...draft, status: e.target.value as BankStatus })}
          >
            <option value="active">Đang hoạt động (Active)</option>
            <option value="archived">Lưu trữ mềm (Archived — ẩn câu hỏi bên trong)</option>
          </select>
        </label>
      </div>

      {/* Collapsible Advanced Raw JSON Drawer */}
      <div className="pt-2 border-t border-slate-800 space-y-2">
        <button
          type="button"
          onClick={toggleRawJson}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-300 cursor-pointer"
        >
          {showRawJson ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <Code2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Trình xem / chỉnh sửa JSON nâng cao (không ảnh hưởng expectedVersion)</span>
        </button>

        {showRawJson && (
          <div className="space-y-2">
            <textarea
              rows={6}
              className={`${inputCls} block font-mono text-xs`}
              value={rawJsonText}
              spellCheck={false}
              onChange={(e) => {
                setRawJsonText(e.target.value);
                setRawJsonError('');
              }}
            />
            {rawJsonError && <p className="text-xs text-rose-300">{rawJsonError}</p>}
            <div className="flex items-center gap-2">
              <button type="button" className={btnSecondary} onClick={applyRawJson}>
                Áp dụng JSON vào biểu mẫu
              </button>
              <button type="button" className={btnSecondary} onClick={() => setShowRawJson(false)}>
                Hủy chỉnh JSON
              </button>
            </div>
          </div>
        )}
      </div>

      {validationErrors.length > 0 && (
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

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || validationErrors.length > 0}
          onClick={onSave}
        >
          Lưu ngân hàng trên máy chủ
        </button>
      </div>
    </div>
  );
};
