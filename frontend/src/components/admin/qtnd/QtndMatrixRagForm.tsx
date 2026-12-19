import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Code2, Sparkles, Trash2 } from 'lucide-react';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import type { AccessTier } from '../../../services/qtndApi';
import {
  asObject,
  btnPrimary,
  btnSecondary,
  EXAM_TYPE_LABELS,
  inputCls,
  pretty,
  str,
  TIER_OPTIONS,
  type Row,
} from './qtndTypes';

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
  onGenerate: () => void;
  onRagAction: (action: 'approved' | 'draft' | 'revoked' | 'archived' | 'index') => void;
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
  onGenerate,
  onRagAction,
  onClose,
}) => {
  const [showRawJson, setShowRawJson] = useState(false);
  const [rawJsonText, setRawJsonText] = useState('');
  const [rawJsonError, setRawJsonError] = useState('');

  const patch = (partial: Row) => onChange({ ...draft, ...partial });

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

  const toggleRawJson = () => {
    if (!showRawJson) {
      setRawJsonText(pretty(draft));
      setRawJsonError('');
    }
    setShowRawJson((v) => !v);
  };

  const applyRawJson = () => {
    try {
      const parsed = asObject(JSON.parse(rawJsonText));
      onChange(parsed);
      setRawJsonError('');
      setShowRawJson(false);
    } catch (e) {
      setRawJsonError(e instanceof Error ? `JSON không hợp lệ: ${e.message}` : 'Cú pháp JSON không hợp lệ.');
    }
  };

  return (
    <div className="qtnd-subsurface p-4 sm:p-5 space-y-5 border border-emerald-500/30">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h4 className="text-base font-bold text-white">
            {selectedId
              ? `Chỉnh sửa ${mode === 'matrices' ? 'ma trận đề thi' : 'tài liệu RAG'} (${selectedId})`
              : `Tạo ${mode === 'matrices' ? 'ma trận đề thi' : 'tài liệu RAG'} mới`}
          </h4>
          {expectedVersion !== undefined && (
            <span className="text-xs text-slate-400 font-mono">
              Phiên bản đồng bộ máy chủ: v{expectedVersion}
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
                placeholder="Ví dụ: Ma trận Đề thi thử THPT Quốc gia 2026 — Môn Toán"
                value={str(draft.title)}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">Môn thi *</span>
              <select
                className={inputCls}
                value={str(draft.subjectId)}
                onChange={(e) => patch({ subjectId: e.target.value })}
              >
                <option value="">-- Chọn môn thi --</option>
                {(catalog?.subjects ?? []).map((s) => (
                  <option key={s.ma_mon} value={s.ma_mon}>
                    {s.ten_mon} ({s.ma_mon})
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
                value={Number(draft.duration ?? 45)}
                onChange={(e) => patch({ duration: Math.max(1, Number(e.target.value) || 45) })}
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-slate-300">
                Ngưỡng điểm đạt (ví dụ 5.00 điểm)
              </span>
              <input
                type="number"
                step="0.25"
                min={0}
                className={inputCls}
                value={((Number(draft.passCents) || 0) / 100).toString()}
                onChange={(e) =>
                  patch({
                    passCents: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)),
                  })
                }
              />
            </label>
          </div>

          {/* Interactive Criteria Table */}
          <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Bảng tiêu chí phân bổ câu hỏi ({matrixCriteriaList.length} dòng)
                </div>
                <div className="text-xs text-slate-400">
                  Tổng hợp tự động:{' '}
                  <strong className="text-white">{matrixTotalQuestions} câu</strong> · Thang điểm:{' '}
                  <strong className="text-emerald-300">
                    {(matrixTotalCents / 100).toFixed(2)} điểm
                  </strong>
                </div>
              </div>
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

            <div className="space-y-2">
              {matrixCriteriaList.map((crit, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-lg border border-slate-800 bg-[#111827] items-center"
                >
                  <select
                    aria-label={`Chủ đề tiêu chí ${idx + 1}`}
                    className={`${inputCls} sm:col-span-4`}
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

                  <select
                    aria-label={`Dạng câu tiêu chí ${idx + 1}`}
                    className={`${inputCls} sm:col-span-3`}
                    value={str(crit.format) || 'nhieu_lua_chon'}
                    onChange={(e) => {
                      const copy = [...matrixCriteriaList];
                      copy[idx] = { ...crit, format: e.target.value };
                      patch({ criteria: copy });
                    }}
                  >
                    <option value="nhieu_lua_chon">Phần I · Nhiều lựa chọn</option>
                    <option value="dung_sai">Phần II · Đúng / Sai</option>
                    <option value="tra_loi_ngan">Phần III · Trả lời ngắn</option>
                  </select>

                  <select
                    aria-label={`Mức độ tiêu chí ${idx + 1}`}
                    className={`${inputCls} sm:col-span-2`}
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

                  <input
                    type="number"
                    min={1}
                    max={100}
                    aria-label={`Số câu tiêu chí ${idx + 1}`}
                    title="Số lượng câu hỏi"
                    className={`${inputCls} sm:col-span-1`}
                    value={Number(crit.count ?? 1)}
                    onChange={(e) => {
                      const copy = [...matrixCriteriaList];
                      copy[idx] = { ...crit, count: Number(e.target.value) || 0 };
                      patch({ criteria: copy });
                    }}
                  />

                  <input
                    type="number"
                    step="0.05"
                    min={0.05}
                    aria-label={`Điểm mỗi câu tiêu chí ${idx + 1}`}
                    title="Điểm cho mỗi câu (ví dụ 0.25)"
                    className={`${inputCls} sm:col-span-1`}
                    value={((Number(crit.pointCents) || 25) / 100).toString()}
                    onChange={(e) => {
                      const copy = [...matrixCriteriaList];
                      copy[idx] = {
                        ...crit,
                        pointCents: Math.max(1, Math.round((Number(e.target.value) || 0.25) * 100)),
                      };
                      patch({ criteria: copy });
                    }}
                  />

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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
          <label className="grid gap-1.5">
            <span className="text-xs font-semibold text-slate-300">Tên tài liệu tri thức *</span>
            <input
              type="text"
              className={inputCls}
              placeholder="Ví dụ: SGK Toán 12 Tập 1 — Kết nối tri thức"
              value={str(draft.title)}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>

          <label className="grid gap-1.5">
            <span className="text-xs font-semibold text-slate-300">Mã định danh tài liệu (tùy chọn)</span>
            <input
              type="text"
              className={inputCls}
              placeholder="Tự động sinh nếu để trống"
              value={str(draft.id)}
              onChange={(e) => {
                const v = e.target.value;
                const next = { ...draft };
                if (v.trim()) next.id = v;
                else delete next.id;
                onChange(next);
              }}
            />
          </label>

          <label className="grid gap-1.5">
            <span className="text-xs font-semibold text-slate-300">Môn học</span>
            <select
              className={inputCls}
              value={str(draft.subjectId)}
              onChange={(e) => patch({ subjectId: e.target.value })}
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
            <span className="text-xs font-semibold text-slate-300">Khối lớp</span>
            <select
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
            <span className="text-xs font-semibold text-slate-300">Nguồn trích dẫn</span>
            <input
              type="text"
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
              className={inputCls}
              placeholder="Ví dụ: Tài liệu học tập nội bộ THPT"
              value={str(draft.license)}
              onChange={(e) => patch({ license: e.target.value })}
            />
          </label>

          <label className="grid gap-1.5 sm:col-span-2">
            <span className="text-xs font-semibold text-slate-300">
              Nội dung văn bản nguồn phục vụ cắt đoạn &amp; lập chỉ mục Vector
            </span>
            <textarea
              rows={5}
              className={inputCls}
              placeholder="Dán nội dung lý thuyết, định lý, công thức chuẩn sách giáo khoa tại đây..."
              value={str(draft.content)}
              onChange={(e) => patch({ content: e.target.value })}
            />
          </label>
        </div>
      )}

      {/* Collapsible Raw JSON Drawer */}
      <div className="pt-2 border-t border-slate-800 space-y-2">
        <button
          type="button"
          onClick={toggleRawJson}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-300 cursor-pointer"
        >
          {showRawJson ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <Code2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Trình xem / chỉnh sửa JSON nâng cao</span>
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

      {/* Primary Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="button" className={btnPrimary} disabled={busy} onClick={onSave}>
          Lưu trên máy chủ
        </button>

        {mode === 'rag' &&
          selectedId &&
          (['approved', 'draft', 'revoked', 'archived', 'index'] as const).map((action, i) => (
            <button
              key={action}
              type="button"
              className={btnSecondary}
              disabled={busy}
              onClick={() => onRagAction(action)}
            >
              {['Duyệt', 'Trả về nháp', 'Thu hồi', 'Lưu trữ', 'Lập chỉ mục lại'][i]}
            </button>
          ))}
      </div>

      {/* Strict Matrix Generation */}
      {mode === 'matrices' && selectedId && (
        <div className="p-4 rounded-xl bg-[#0b1120] border border-emerald-500/30 space-y-2.5">
          <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sinh đề thi nháp nghiêm ngặt từ khuôn mẫu đã lưu (Idempotent Strict Assembly)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${inputCls} flex-1 min-w-[200px]`}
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
              Sinh đề nháp nghiêm ngặt / thử lại
            </button>
            <button type="button" className={btnSecondary} disabled={busy} onClick={onResetToken}>
              Bắt đầu lượt sinh mới
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
