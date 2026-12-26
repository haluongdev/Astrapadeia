import React, { useMemo, useState } from 'react';
import { GitCompare, Loader2, X } from 'lucide-react';
import {
  computeRevisionDiff,
  type DiffSnapshot,
} from '../../utils/revisionDiffUtils';
import { RichLessonContent } from '../common/RichLessonContent';

interface LessonRevisionDiffModalProps {
  open: boolean;
  loading?: boolean;
  error?: string;
  left: DiffSnapshot | null;
  right: DiffSnapshot | null;
  onClose: () => void;
}

export const LessonRevisionDiffModal: React.FC<LessonRevisionDiffModalProps> = ({
  open,
  loading = false,
  error = '',
  left,
  right,
  onClose,
}) => {
  const [sectionTab, setSectionTab] = useState<'content' | 'meta' | 'keypoints' | 'assets'>('content');
  const [onlyChangedLines, setOnlyChangedLines] = useState(false);

  const diff = useMemo(() => {
    if (!left || !right) return null;
    return computeRevisionDiff(left, right);
  }, [left, right]);

  if (!open) return null;

  const visibleLines = diff
    ? onlyChangedLines
      ? diff.contentLines.filter((l) => l.type !== 'unchanged')
      : diff.contentLines
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="So sánh phiên bản bài giảng"
    >
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0d1428] border border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <GitCompare className="w-5 h-5 text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                So Sánh Phiên Bản Trực Quan (Side-by-Side Revision Diff)
              </h3>
              {left && right && (
                <p className="text-xs text-slate-400 truncate">
                  Trái: <strong className="text-rose-300">{left.label || 'Bản cũ'}</strong>
                  {'  ⇄  '}
                  Phải: <strong className="text-emerald-300">{right.label || 'Bản mới'}</strong>
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white border border-slate-700 cursor-pointer"
            aria-label="Đóng cửa sổ so sánh"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-300 text-sm">
            <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
            <span>Đang tải dữ liệu so sánh phiên bản...</span>
          </div>
        ) : error ? (
          <div className="p-6">
            <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-4 text-xs text-rose-200">
              {error}
            </div>
          </div>
        ) : diff && left && right ? (
          <>
            {/* Summary stats + sub-tabs */}
            <div className="px-5 py-3 border-b border-slate-800 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['content', `Nội dung & Công thức (+${diff.stats.linesAdded} / -${diff.stats.linesRemoved})`],
                    ['meta', `Thông tin & SEO (${diff.stats.metadataChanged} đổi)`],
                    ['keypoints', `Kiến thức trọng tâm (${diff.stats.keyPointsChanged} đổi)`],
                    ['assets', `Tài nguyên (${diff.stats.assetsChanged} đổi)`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSectionTab(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      sectionTab === key
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {sectionTab === 'content' && (
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyChangedLines}
                    onChange={(e) => setOnlyChangedLines(e.target.checked)}
                  />
                  <span>Chỉ hiện dòng thay đổi</span>
                </label>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {sectionTab === 'content' && (
                <div className="rounded-xl border border-slate-800 overflow-hidden font-mono text-xs">
                  <div className="grid grid-cols-2 bg-slate-900 border-b border-slate-800 text-[11px] font-bold text-slate-300">
                    <div className="px-3 py-2 border-r border-slate-800">{left.label || 'Bản trái'}</div>
                    <div className="px-3 py-2">{right.label || 'Bản phải'}</div>
                  </div>
                  {visibleLines.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 font-sans">
                      Không có thay đổi nào ở phần nội dung Markdown / công thức.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/60">
                      {visibleLines.map((row, idx) => (
                        <div key={idx} className="grid grid-cols-2">
                          <div
                            className={`px-3 py-1 border-r border-slate-800 whitespace-pre-wrap break-words flex gap-2 ${
                              row.type === 'removed'
                                ? 'bg-rose-500/15 text-rose-200'
                                : 'bg-[#090d1e] text-slate-300'
                            }`}
                          >
                            <span className="w-7 shrink-0 text-right text-slate-500 select-none">
                              {row.leftLineNumber ?? ''}
                            </span>
                            <span className="min-w-0 flex-1">
                              {row.type === 'removed' ? '- ' : '  '}
                              {row.leftText}
                            </span>
                          </div>
                          <div
                            className={`px-3 py-1 whitespace-pre-wrap break-words flex gap-2 ${
                              row.type === 'added'
                                ? 'bg-emerald-500/15 text-emerald-200'
                                : 'bg-[#090d1e] text-slate-300'
                            }`}
                          >
                            <span className="w-7 shrink-0 text-right text-slate-500 select-none">
                              {row.rightLineNumber ?? ''}
                            </span>
                            <span className="min-w-0 flex-1">
                              {row.type === 'added' ? '+ ' : '  '}
                              {row.rightText}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {sectionTab === 'meta' && (
                <div className="rounded-xl border border-slate-800 overflow-hidden text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-900 border-b border-slate-800 text-slate-300">
                        <th className="px-3 py-2.5 w-44">Trường</th>
                        <th className="px-3 py-2.5">{left.label || 'Bản cũ'}</th>
                        <th className="px-3 py-2.5">{right.label || 'Bản mới'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {diff.metadata.map((m) => (
                        <tr key={m.key} className={m.changed ? 'bg-amber-500/5' : ''}>
                          <td className="px-3 py-2 font-semibold text-slate-300">
                            {m.label}
                            {m.changed && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                                Đổi
                              </span>
                            )}
                          </td>
                          <td className={`px-3 py-2 break-all ${m.changed ? 'text-rose-200 bg-rose-500/10' : 'text-slate-400'}`}>
                            {m.leftValue}
                          </td>
                          <td className={`px-3 py-2 break-all ${m.changed ? 'text-emerald-200 bg-emerald-500/10' : 'text-slate-200'}`}>
                            {m.rightValue}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {sectionTab === 'keypoints' && (
                <div className="space-y-3">
                  {diff.keyPoints.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8">Cả hai phiên bản đều chưa có đầu mục kiến thức trọng tâm.</p>
                  ) : (
                    diff.keyPoints.map((kp) => (
                      <div
                        key={kp.id}
                        className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                          kp.status === 'added'
                            ? 'border-emerald-500/40 bg-emerald-500/5'
                            : kp.status === 'removed'
                            ? 'border-rose-500/40 bg-rose-500/5'
                            : kp.status === 'changed'
                            ? 'border-amber-500/40 bg-amber-500/5'
                            : 'border-slate-800 bg-[#0b1120]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-slate-400">{kp.id}</span>
                          <div className="flex flex-wrap items-center gap-1">
                            {kp.status === 'unchanged' ? (
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400">Không đổi</span>
                            ) : (
                              kp.changedFields.map((f) => (
                                <span
                                  key={f}
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    kp.status === 'added'
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : kp.status === 'removed'
                                      ? 'bg-rose-500/20 text-rose-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                  }`}
                                >
                                  {f}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-2.5 rounded-lg bg-[#090d1e] border border-slate-800 space-y-1">
                            <div className="text-[11px] font-bold text-rose-300">{left.label || 'Bản cũ'}</div>
                            {kp.left ? (
                              <>
                                <div className="font-semibold text-white">{kp.left.title}</div>
                                <RichLessonContent content={kp.left.content} />
                                {kp.left.formulas?.length ? (
                                  <div className="text-[11px] text-cyan-300">Công thức: {kp.left.formulas.join(' · ')}</div>
                                ) : null}
                              </>
                            ) : (
                              <span className="italic text-slate-500">(Không tồn tại ở bản này)</span>
                            )}
                          </div>
                          <div className="p-2.5 rounded-lg bg-[#090d1e] border border-slate-800 space-y-1">
                            <div className="text-[11px] font-bold text-emerald-300">{right.label || 'Bản mới'}</div>
                            {kp.right ? (
                              <>
                                <div className="font-semibold text-white">{kp.right.title}</div>
                                <RichLessonContent content={kp.right.content} />
                                {kp.right.formulas?.length ? (
                                  <div className="text-[11px] text-cyan-300">Công thức: {kp.right.formulas.join(' · ')}</div>
                                ) : null}
                              </>
                            ) : (
                              <span className="italic text-slate-500">(Đã gỡ bỏ ở bản này)</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {sectionTab === 'assets' && (
                <div className="rounded-xl border border-slate-800 overflow-hidden text-xs">
                  {diff.assets.length === 0 ? (
                    <p className="p-8 text-center text-slate-400">Cả hai phiên bản đều không có tài nguyên đính kèm.</p>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-800 text-slate-300">
                          <th className="px-3 py-2">Asset ID</th>
                          <th className="px-3 py-2">Trạng thái</th>
                          <th className="px-3 py-2">Vai trò / Ghi chú (Trái)</th>
                          <th className="px-3 py-2">Vai trò / Ghi chú (Phải)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {diff.assets.map((a) => (
                          <tr key={a.id}>
                            <td className="px-3 py-2 font-mono text-slate-300">{a.id}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`px-2 py-0.5 rounded font-semibold ${
                                  a.status === 'added'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : a.status === 'removed'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : a.status === 'changed'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {a.status === 'added'
                                  ? 'Thêm mới'
                                  : a.status === 'removed'
                                  ? 'Đã gỡ'
                                  : a.status === 'changed'
                                  ? 'Đổi vai trò/ghi chú'
                                  : 'Giữ nguyên'}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-300">
                              {a.leftRole ? `${a.leftRole}${a.leftNote ? ` · ${a.leftNote}` : ''}` : '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-200">
                              {a.rightRole ? `${a.rightRole}${a.rightNote ? ` · ${a.rightNote}` : ''}` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
