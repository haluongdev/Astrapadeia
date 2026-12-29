import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookPlus,
  CheckCircle2,
  Clock,
  Download,
  FileJson,
  Flag,
  RefreshCw,
  Search,
  Sparkles,
  ThumbsDown,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hasAnyPermission, hasPermission } from '../../routes/screenRegistry';
import {
  aiApi,
  QTND_PREFILL_RAG_STORAGE_KEY,
  type AiFeedbackIssueItem,
  type QtndRagPrefillPayload,
  type ServerRagDocument,
} from '../../services/aiApi';
import { formatApiError } from '../../services/http/apiClient';
import { RichLessonContent } from '../common/RichLessonContent';

const SUBJECT_OPTIONS = [
  { id: '', label: 'Tất cả môn học' },
  { id: 'TOAN', label: 'Toán học' },
  { id: 'VAT_LI', label: 'Vật lí' },
  { id: 'HOA_HOC', label: 'Hóa học' },
  { id: 'SINH_HOC', label: 'Sinh học' },
  { id: 'LICH_SU', label: 'Lịch sử' },
  { id: 'DIA_LI', label: 'Địa lí' },
  { id: 'TIENG_ANH', label: 'Tiếng Anh' },
];

const TIER_META: Record<string, { label: string; cls: string }> = {
  internal_rag: {
    label: 'Tầng 1 · Kho nội bộ',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  official_edu: {
    label: 'Tầng 2 · Nguồn GD chính thống',
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  external_general: {
    label: 'Tầng 3 · Nguồn ngoài',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
};

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface AiFeedbackLoopPanelProps {
  variant?: 'qtnd' | 'qtv';
  onCountsChange?: (counts: { open: number; resolved: number; total: number }) => void;
}

export const AiFeedbackLoopPanel: React.FC<AiFeedbackLoopPanelProps> = ({
  variant = 'qtnd',
  onCountsChange,
}) => {
  const { currentUser, navigateTo } = useApp();

  // Separation of Duties: QTV is strictly read-only on AI feedback triage;
  // only QTND holding `cms.rag` or `feedback.manage` can mutate triage status.
  const permissionsHydrated = Array.isArray(currentUser.permissions);
  const canManageRag =
    variant === 'qtnd' && (!permissionsHydrated || hasPermission(currentUser, 'cms.rag'));
  const canEditTriage =
    variant === 'qtnd' &&
    (!permissionsHydrated || hasAnyPermission(currentUser, ['cms.rag', 'feedback.manage']));

  const [items, setItems] = useState<AiFeedbackIssueItem[]>([]);
  const [counts, setCounts] = useState({ open: 0, resolved: 0, total: 0 });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [typeFilter, setTypeFilter] = useState<'all' | 'reported' | 'not_helpful'>('all');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Detail & Triage state
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [triageStatus, setTriageStatus] = useState<'open' | 'resolved'>('resolved');
  const [resolutionNote, setResolutionNote] = useState('');
  const [linkedDocId, setLinkedDocId] = useState('');
  const [ragDocs, setRagDocs] = useState<ServerRagDocument[]>([]);

  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Nạp danh sách tài liệu RAG (chỉ thành công với QTND có quyền cms.rag; QTV bỏ qua êm ái)
  useEffect(() => {
    if (!canManageRag) return;
    let active = true;
    aiApi
      .listRagDocuments()
      .then((res) => {
        if (active && Array.isArray(res.items)) {
          setRagDocs(res.items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canManageRag]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    aiApi
      .listAiFeedback({
        status: statusFilter,
        type: typeFilter,
        subjectId: subjectFilter || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 15,
      })
      .then((res) => {
        if (!active) return;
        const nextItems = res.items ?? [];
        setItems(nextItems);
        setCounts(res.counts ?? { open: 0, resolved: 0, total: 0 });
        onCountsChange?.(res.counts ?? { open: 0, resolved: 0, total: 0 });
        setTotalPages(res.pagination?.totalPages ?? 1);

        if (nextItems.length > 0) {
          const existing = nextItems.find((it) => it.messageId === selectedId);
          const chosen = existing ?? nextItems[0];
          setSelectedId(chosen.messageId);
          setTriageStatus(chosen.triageStatus === 'resolved' ? 'resolved' : 'resolved');
          setResolutionNote(chosen.resolutionNote ?? '');
          setLinkedDocId(chosen.linkedDocId ?? '');
        } else {
          setSelectedId(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(formatApiError(err, 'Không thể tải danh sách phản hồi Trợ lý AI.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, typeFilter, subjectFilter, debouncedSearch, page, reloadTick]);

  const selected = items.find((it) => it.messageId === selectedId) ?? null;

  const selectItem = (item: AiFeedbackIssueItem) => {
    setSelectedId(item.messageId);
    setTriageStatus(item.triageStatus === 'resolved' ? 'resolved' : 'resolved');
    setResolutionNote(item.resolutionNote ?? '');
    setLinkedDocId(item.linkedDocId ?? '');
    setNotice('');
    setError('');
  };

  const handleSaveTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await aiApi.resolveAiFeedback(selected.messageId, {
        status: triageStatus,
        resolutionNote: resolutionNote.trim() || undefined,
        linkedDocId: linkedDocId.trim() || null,
      });
      setNotice(
        triageStatus === 'resolved'
          ? `Đã đánh dấu xử lý xong cho phản hồi #${selected.messageId}.`
          : `Đã mở lại phản hồi #${selected.messageId} về trạng thái Chờ xử lý.`,
      );
      setReloadTick((n) => n + 1);
    } catch (err) {
      setError(formatApiError(err, 'Không thể cập nhật trạng thái xử lý phản hồi AI.'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportJsonl = async (singleMessageId?: number) => {
    setExporting(true);
    setError('');
    setNotice('');
    try {
      const blob = await aiApi.exportAiFeedbackJsonl(
        singleMessageId
          ? { messageId: singleMessageId, status: 'all' }
          : {
              status: statusFilter,
              type: typeFilter,
              subjectId: subjectFilter || undefined,
              search: debouncedSearch || undefined,
            },
      );
      const filename = singleMessageId
        ? `ai-feedback-FB_${singleMessageId}.jsonl`
        : `ai-feedback-golden-qa-${new Date().toISOString().slice(0, 10)}.jsonl`;
      triggerBlobDownload(blob, filename);
      setNotice(
        singleMessageId
          ? `Đã xuất case FB_${singleMessageId} sang JSONL (có gắn cờ needs_curation=true để bổ sung expected_facts).`
          : 'Đã xuất bộ case JSONL theo bộ lọc hiện tại (tương thích pipeline đánh giá Mục 3.1).',
      );
    } catch (err) {
      setError(formatApiError(err, 'Không thể xuất file Golden QA JSONL.'));
    } finally {
      setExporting(false);
    }
  };

  const handleJumpToAddRagDoc = (item: AiFeedbackIssueItem) => {
    const cleanQ = (item.question || '').trim();
    const suggestedTitle =
      cleanQ.length > 0
        ? `Bổ sung kiến thức: ${cleanQ.slice(0, 72)}${cleanQ.length > 72 ? '…' : ''}`
        : `Bổ sung tài liệu từ phản hồi AI #${item.messageId}`;
    const prefill: QtndRagPrefillPayload = {
      messageId: item.messageId,
      subjectId: item.subjectId,
      topicId: item.topicId,
      title: suggestedTitle,
      question: cleanQ,
      reportReason: item.reportReason,
    };
    try {
      window.sessionStorage.setItem(QTND_PREFILL_RAG_STORAGE_KEY, JSON.stringify(prefill));
    } catch {
      // ignore storage quota errors
    }
    navigateTo('cms-rag');
  };

  const cardCls = variant === 'qtv' ? 'cosmic-card border border-white/10 rounded-2xl' : 'qtnd-card';
  const subCardCls =
    variant === 'qtv' ? 'rounded-xl bg-[#090d20] border border-white/10' : 'qtnd-subsurface';
  const inputCls =
    variant === 'qtv'
      ? 'px-3 py-2 rounded-lg bg-[#090d20] border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:border-rose-500/60'
      : 'qtnd-input';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className={`${cardCls} p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-violet-400 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Vòng lặp cải thiện Kho tri thức RAG</span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-white mt-0.5">
            Phản Hồi Trợ Lý AI &amp; Báo Cáo Sai Từ Học Sinh
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Theo dõi các câu trả lời bị đánh giá &ldquo;Chưa hữu ích&rdquo; hoặc báo cáo sai, đối chiếu ngữ cảnh RAG,
            bổ sung tài liệu nguồn và xuất nhanh case sang bộ Golden QA JSONL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300">
            Cần xử lý: {counts.open}
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
            Đã xử lý: {counts.resolved}
          </div>
          <button
            type="button"
            onClick={() => void handleExportJsonl()}
            disabled={exporting || counts.total === 0}
            className="px-3.5 py-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 text-xs sm:text-sm font-semibold text-violet-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Đang xuất…' : 'Xuất Golden QA (.jsonl)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0b1120] hover:border-emerald-500/50 text-xs sm:text-sm font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <section className={`xl:col-span-7 ${cardCls} p-5 space-y-4 min-w-0`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm câu hỏi, lý do báo sai, nội dung AI…"
                aria-label="Tìm phản hồi AI"
                className={`${inputCls} w-full pl-9`}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'open' | 'resolved' | 'all');
                setPage(1);
              }}
              aria-label="Lọc trạng thái xử lý AI"
              className={inputCls}
            >
              <option value="open">Chờ xử lý ({counts.open})</option>
              <option value="resolved">Đã xử lý ({counts.resolved})</option>
              <option value="all">Tất cả ({counts.total})</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'all' | 'reported' | 'not_helpful');
                setPage(1);
              }}
              aria-label="Lọc loại đánh giá AI"
              className={inputCls}
            >
              <option value="all">Mọi tín hiệu</option>
              <option value="reported">Có báo cáo sai</option>
              <option value="not_helpful">Bấm chưa hữu ích</option>
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc môn học"
              className={inputCls}
            >
              {SUBJECT_OPTIONS.map((s) => (
                <option key={s.id || 'all'} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <p className="text-sm text-slate-400 py-10 text-center">
              Đang tải phản hồi Trợ lý AI…
            </p>
          ) : items.length === 0 ? (
            <div className={`py-10 text-center ${subCardCls}`}>
              <p className="text-sm text-slate-400">
                Chưa có phản hồi AI nào khớp bộ lọc hiện tại.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {items.map((item) => {
                const isSel = item.messageId === selectedId;
                const tierInfo = TIER_META[item.sourceTier] ?? TIER_META.internal_rag;
                return (
                  <button
                    key={item.messageId}
                    type="button"
                    onClick={() => selectItem(item)}
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                      isSel
                        ? 'bg-violet-500/15 border-violet-500/50'
                        : 'bg-[#0b1120]/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.reportReason && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                            <Flag className="w-3 h-3" />
                            Báo sai
                          </span>
                        )}
                        {item.helpful === false && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            <ThumbsDown className="w-3 h-3" />
                            Chưa hữu ích
                          </span>
                        )}
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${tierInfo.cls}`}
                        >
                          {tierInfo.label}
                        </span>
                        {item.subjectId && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                            {item.subjectId}
                          </span>
                        )}
                        {item.isIdk && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-700/70 text-slate-200">
                            IDK
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          item.triageStatus === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {item.triageStatus === 'resolved' ? 'Đã xử lý' : 'Chờ xử lý'}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-white line-clamp-2">
                      {item.question || '(Không có câu hỏi gốc)'}
                    </p>
                    {item.reportReason && (
                      <p className="text-xs text-rose-300/90 mt-1 line-clamp-1">
                        Lý do: &ldquo;{item.reportReason}&rdquo;
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-2">
                      <span className="font-mono">#{item.messageId}</span>
                      <span>{item.studentName || item.studentEmail || 'Học sinh'}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDateTime(item.reportedAt || item.createdAt)}
                      </span>
                      {item.linkedDocId && (
                        <span className="font-mono text-emerald-300">
                          Đã gắn: {item.linkedDocId}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs text-slate-400">
              <span>
                Trang {page} / {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Detail & Triage */}
        <section className={`xl:col-span-5 ${cardCls} p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <h4 className="text-base font-bold text-white">
              Chi tiết truy vết RAG &amp; Xử lý
            </h4>
            {selected && (
              <span className="text-xs font-mono text-slate-400">
                MSG #{selected.messageId}
              </span>
            )}
          </div>

          {!selected ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Chọn một phản hồi ở danh sách bên trái để kiểm tra ngữ cảnh truy xuất và cập nhật trạng thái.
            </p>
          ) : (
            <div className="space-y-4 text-sm">
              {/* Original & Rewritten Query */}
              <div className={`${subCardCls} p-3.5 space-y-2`}>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Câu hỏi học sinh
                </div>
                <p className="text-white font-medium leading-relaxed">
                  {selected.question || '—'}
                </p>
                {selected.rewrittenQuery && selected.rewrittenQuery !== selected.question && (
                  <div className="text-xs text-cyan-300/90 pt-1 border-t border-slate-800">
                    <span className="text-slate-400">Truy vấn viết lại: </span>
                    {selected.rewrittenQuery}
                  </div>
                )}
              </div>

              {/* Student Report Reason */}
              {selected.reportReason && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-1">
                  <div className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5" />
                    <span>Báo cáo sai từ học sinh</span>
                  </div>
                  <p className="text-xs sm:text-sm text-rose-100 leading-relaxed">
                    {selected.reportReason}
                  </p>
                </div>
              )}

              {/* Telemetry & Retrieved Context */}
              <div className={`${subCardCls} p-3.5 space-y-2 text-xs`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">
                    {selected.grounded ? 'Grounded (Nội bộ)' : 'Chưa bám kho nội bộ'}
                  </span>
                  {selected.isExamMode && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                      Phòng thi
                    </span>
                  )}
                  <span className="text-slate-400">
                    Model: <strong className="text-slate-200">{selected.modelUsed || '—'}</strong>
                  </span>
                  <span className="text-slate-400">
                    Tokens: <strong className="text-slate-200">{selected.totalTokens ?? '—'}</strong>
                  </span>
                  <span className="text-slate-400">
                    Trễ: <strong className="text-slate-200">{selected.latencyMs != null ? `${selected.latencyMs}ms` : '—'}</strong>
                  </span>
                </div>
                <div className="text-slate-400">
                  Top scores:{' '}
                  <span className="font-mono text-slate-200">
                    {selected.topScores.length > 0 ? selected.topScores.join(', ') : 'Không có hit'}
                  </span>
                </div>
                <div className="text-slate-400">
                  Tài liệu đã truy xuất:{' '}
                  <span className="font-mono text-emerald-300">
                    {selected.retrievedDocIds.length > 0
                      ? selected.retrievedDocIds.join(', ')
                      : selected.citations.length > 0
                        ? selected.citations.join('; ')
                        : 'Không có'}
                  </span>
                </div>
              </div>

              {/* AI Answer Rendered with LaTeX */}
              <div className={`${subCardCls} p-3.5 space-y-2`}>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Câu trả lời của Trợ lý AI
                </div>
                <div className="max-h-56 overflow-y-auto pr-1 text-xs sm:text-sm text-slate-200">
                  <RichLessonContent content={selected.aiAnswer} />
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {canManageRag && (
                  <button
                    type="button"
                    onClick={() => handleJumpToAddRagDoc(selected)}
                    className="flex-1 min-w-[180px] py-2 px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-bold text-emerald-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookPlus className="w-4 h-4" />
                    <span>Bổ sung tài liệu RAG</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleExportJsonl(selected.messageId)}
                  disabled={exporting}
                  className="flex-1 min-w-[160px] py-2 px-3 rounded-lg bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-xs font-bold text-violet-200 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileJson className="w-4 h-4" />
                  <span>Xuất case này (.jsonl)</span>
                </button>
              </div>

              {/* Triage Form (QTND editorial write) vs Read-only Summary (QTV monitoring SoD) */}
              {canEditTriage ? (
                <form onSubmit={handleSaveTriage} className="space-y-3 pt-2 border-t border-slate-800">
                  <label className="grid gap-1">
                    <span className="text-xs font-semibold text-slate-300">Trạng thái xử lý</span>
                    <select
                      value={triageStatus}
                      onChange={(e) => setTriageStatus(e.target.value as 'open' | 'resolved')}
                      className={`${inputCls} w-full`}
                    >
                      <option value="resolved">Đã xử lý (resolved)</option>
                      <option value="open">Chờ xử lý (open)</option>
                    </select>
                  </label>

                  <label className="grid gap-1">
                    <span className="text-xs font-semibold text-slate-300">
                      Mã tài liệu RAG đã bổ sung / liên kết (tùy chọn)
                    </span>
                    <input
                      type="text"
                      list="qtnd-rag-doc-id-suggestions"
                      value={linkedDocId}
                      onChange={(e) => setLinkedDocId(e.target.value)}
                      placeholder="VD: TL_TOAN12_GTLN (sẽ tự đưa vào expected_doc_ids khi xuất JSONL)"
                      className={`${inputCls} w-full font-mono`}
                    />
                    {ragDocs.length > 0 && (
                      <datalist id="qtnd-rag-doc-id-suggestions">
                        {ragDocs.map((d) => (
                          <option key={d.ma_tai_lieu} value={d.ma_tai_lieu}>
                            {d.ten_tai_lieu}
                          </option>
                        ))}
                      </datalist>
                    )}
                  </label>

                  <label className="grid gap-1">
                    <span className="text-xs font-semibold text-slate-300">
                      Ghi chú xử lý nội bộ
                    </span>
                    <textarea
                      rows={3}
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      placeholder="VD: Đã bổ sung chuyên đề cực trị hàm trùng phương và reindex thành công..."
                      className={`${inputCls} w-full`}
                    />
                  </label>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {notice && (
                    <div
                      role="status"
                      className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{notice}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 px-4 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
                  >
                    {saving ? 'Đang lưu…' : 'Lưu Trạng Thái Xử Lý'}
                  </button>
                </form>
              ) : (
                <div className={`${subCardCls} p-3.5 space-y-2 pt-3 border-t border-slate-800 text-xs`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">
                      Trạng thái xử lý biên tập (Chế độ chỉ đọc — SoD)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border font-semibold ${
                        selected.triageStatus === 'resolved'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {selected.triageStatus === 'resolved' ? 'Đã xử lý' : 'Chờ xử lý'}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Tài liệu RAG liên kết:{' '}
                    <span className="font-mono text-slate-200">{selected.linkedDocId || 'Chưa gắn'}</span>
                  </div>
                  <div className="text-slate-400">
                    Ghi chú xử lý:{' '}
                    <span className="text-slate-200">{selected.resolutionNote || 'Chưa có ghi chú'}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                    Theo nguyên tắc tách bạch vai trò (SoD), quyền cập nhật trạng thái xử lý phản hồi nội dung AI chỉ thuộc Quản trị nội dung (QTND).
                  </p>
                  {error && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}
                  {notice && (
                    <div
                      role="status"
                      className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{notice}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
