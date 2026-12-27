import React, { useEffect, useState } from 'react';
import {
  MessageSquareWarning,
  RefreshCw,
  Search,
  Send,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  Sparkles,
  MessageCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { feedbackApi, type FeedbackRow } from '../../services/adminApi';
import { aiApi } from '../../services/aiApi';
import { formatApiError } from '../../services/http/apiClient';
import { isExamRelatedId } from '../../utils/studentPhase3Helpers';
import { AiFeedbackLoopPanel } from './AiFeedbackLoopPanel';
import { LessonCommentModerationPanel } from './LessonCommentModerationPanel';

const TYPE_META: Record<string, { label: string; cls: string }> = {
  question_error: {
    label: 'Báo lỗi câu hỏi / đề thi',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  lesson_error: {
    label: 'Báo lỗi bài giảng',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  general: {
    label: 'Góp ý chung',
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
  new: {
    label: 'Mới tiếp nhận',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  in_progress: {
    label: 'Đang xử lý',
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  resolved: {
    label: 'Đã xử lý',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  rejected: {
    label: 'Từ chối / Không hợp lệ',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  },
};

export const QtndFeedbackPanel: React.FC = () => {
  const { feedbacks, replyFeedback, navigateTo } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'content' | 'comments' | 'ai'>('content');
  const [aiOpenCount, setAiOpenCount] = useState<number>(0);

  const [items, setItems] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [selectedId, setSelectedId] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<'da_xu_ly' | 'dang_xu_ly' | 'tu_choi'>('da_xu_ly');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    aiApi
      .listAiFeedback({ status: 'open', limit: 1 })
      .then((res) => {
        if (active && res?.counts) {
          setAiOpenCount(res.counts.open);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    feedbackApi
      .list()
      .then((res) => {
        if (!active) return;
        const serverItems = Array.isArray(res?.items) ? res.items : [];
        setItems(serverItems);
        if (serverItems.length === 0) {
          setSelectedId('');
          setReplyText('');
        } else if (!selectedId || !serverItems.some((it) => String(it.id) === String(selectedId))) {
          setSelectedId(String(serverItems[0].id));
          setReplyText(serverItems[0].response ?? '');
        }
      })
      .catch((err) => {
        if (!active) return;
        setItems([]);
        setSelectedId('');
        setReplyText('');
        setLoadError(formatApiError(err, 'Không thể tải danh sách phản hồi từ máy chủ.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadTick]);

  const selectedItem = items.find((it) => String(it.id) === String(selectedId));

  const filteredItems = items.filter((it) => {
    if (typeFilter && it.type !== typeFilter) return false;
    if (statusFilter && it.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      it.content.toLowerCase().includes(q) ||
      String(it.id).toLowerCase().includes(q) ||
      (it.relatedId || '').toLowerCase().includes(q) ||
      (it.userName || it.userId || '').toLowerCase().includes(q)
    );
  });

  const pendingCount = items.filter(
    (x) => x.status === 'new' || x.status === 'in_progress',
  ).length;
  const resolvedCount = items.filter((x) => x.status === 'resolved').length;

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    setError('');
    setNotice('');

    if (!replyText.trim()) {
      setError('Vui lòng nhập nội dung phản hồi gửi tới người học.');
      return;
    }

    setSubmitting(true);
    const mappedUiStatus: FeedbackRow['status'] =
      replyStatus === 'da_xu_ly'
        ? 'resolved'
        : replyStatus === 'dang_xu_ly'
          ? 'in_progress'
          : 'rejected';

    try {
      await feedbackApi.reply(String(selectedItem.id), replyText.trim(), replyStatus);
      replyFeedback(String(selectedItem.id), replyText.trim());
      setItems((prev) =>
        prev.map((it) =>
          String(it.id) === String(selectedItem.id)
            ? { ...it, status: mappedUiStatus, response: replyText.trim() }
            : it,
        ),
      );
      setNotice('Đã lưu phản hồi và cập nhật trạng thái báo lỗi thành công.');
    } catch (err) {
      setError(formatApiError(err, 'Không thể gửi phản hồi lên máy chủ.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-tab Switcher: Phản hồi học liệu vs Phản hồi Trợ lý AI / RAG */}
      <div className="flex flex-wrap items-center gap-2 bg-[#0b1120] p-1.5 rounded-xl border border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setActiveSubTab('content')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer ${
            activeSubTab === 'content'
              ? 'bg-emerald-600 text-white shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <MessageSquareWarning className="w-4 h-4" />
          <span>Phản hồi học liệu</span>
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-200 border border-amber-500/40">
              {pendingCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('comments')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer ${
            activeSubTab === 'comments'
              ? 'bg-cyan-600 text-white shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <MessageCircle className="w-4 h-4" />
          <span>Bình luận bài giảng</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('ai')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer ${
            activeSubTab === 'ai'
              ? 'bg-violet-600 text-white shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Phản hồi Trợ lý AI / RAG</span>
          {aiOpenCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white">
              {aiOpenCount}
            </span>
          )}
        </button>
      </div>

      {activeSubTab === 'ai' ? (
        <AiFeedbackLoopPanel
          variant="qtnd"
          onCountsChange={(c) => setAiOpenCount(c.open)}
        />
      ) : activeSubTab === 'comments' ? (
        <LessonCommentModerationPanel />
      ) : (
        <>
          {/* Header & Summary Counters */}
      <div className="qtnd-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <MessageSquareWarning className="w-4 h-4" />
            <span>Kiểm soát chất lượng học liệu</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
            Hộp Thư Phản Hồi &amp; Xử Lý Báo Lỗi Từ Học Sinh
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Tiếp nhận báo lỗi câu hỏi, đáp án, bài giảng từ người học, mở nhanh học liệu liên quan để đính chính và gửi phản hồi trực tiếp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs font-semibold text-amber-300">
            Chờ xử lý: {pendingCount}
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
            Đã giải quyết: {resolvedCount}
          </div>
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            disabled={loading}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 bg-[#0b1120] hover:border-emerald-500/50 text-xs sm:text-sm font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Feedback Inbox Table (7 cols) */}
        <section className="xl:col-span-7 qtnd-card p-5 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo nội dung báo lỗi, mã câu hỏi/bài giảng…"
                aria-label="Tìm kiếm phản hồi"
                className="qtnd-input w-full pl-9"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Lọc loại phản hồi"
              className="qtnd-input"
            >
              <option value="">Mọi phân loại</option>
              <option value="question_error">Báo lỗi câu hỏi / đề thi</option>
              <option value="lesson_error">Báo lỗi bài giảng</option>
              <option value="general">Góp ý chung</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Lọc trạng thái phản hồi"
              className="qtnd-input"
            >
              <option value="">Mọi trạng thái</option>
              <option value="new">Mới tiếp nhận</option>
              <option value="in_progress">Đang xử lý</option>
              <option value="resolved">Đã xử lý</option>
              <option value="rejected">Từ chối</option>
            </select>
          </div>

          {loadError ? (
            <div
              role="alert"
              className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{loadError}</span>
              </span>
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="px-3 py-1 rounded-md border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 font-semibold cursor-pointer"
              >
                Thử tải lại
              </button>
            </div>
          ) : loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Đang tải danh sách phản hồi…
            </p>
          ) : filteredItems.length === 0 ? (
            <div className="py-10 text-center qtnd-subsurface">
              <p className="text-sm text-slate-400">
                Không có phản hồi hoặc báo lỗi nào khớp với bộ lọc.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-[540px] overflow-y-auto">
              <table className="qtnd-table">
                <thead>
                  <tr>
                    <th>Phân loại &amp; Nội dung</th>
                    <th>Mã học liệu</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((fb) => {
                    const isSelected = String(fb.id) === String(selectedId);
                    const tMeta = TYPE_META[fb.type] ?? TYPE_META.general;
                    const sMeta = STATUS_META[fb.status] ?? STATUS_META.new;
                    return (
                      <tr
                        key={fb.id}
                        className={isSelected ? 'bg-emerald-500/10' : undefined}
                      >
                        <td className="max-w-sm">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border mb-1 ${tMeta.cls}`}
                          >
                            {tMeta.label}
                          </span>
                          <p className="text-sm text-white line-clamp-2">{fb.content}</p>
                          <div className="text-xs text-slate-500 mt-0.5">
                            #{fb.id} · {fb.userName || fb.userId || 'Học sinh'} · {fb.createdAt}
                          </div>
                        </td>
                        <td className="font-mono text-xs text-slate-300">
                          {fb.relatedId || '—'}
                        </td>
                        <td>
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${sMeta.cls}`}
                          >
                            {sMeta.label}
                          </span>
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(String(fb.id));
                              setReplyText(fb.response ?? '');
                              setReplyStatus(
                                fb.status === 'in_progress'
                                  ? 'dang_xu_ly'
                                  : fb.status === 'rejected'
                                    ? 'tu_choi'
                                    : 'da_xu_ly',
                              );
                              setNotice('');
                              setError('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-emerald-500/50 text-xs font-semibold text-slate-200 cursor-pointer"
                          >
                            Xử lý
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Selected Feedback Detail & Editorial Reply Form (5 cols) */}
        <section className="xl:col-span-5 qtnd-card p-5 space-y-4">
          <h3 className="text-base font-bold text-white border-b border-slate-800 pb-2.5">
            Chi tiết báo lỗi &amp; Phản hồi ban biên tập
          </h3>

          {!selectedItem ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              Chọn một mục phản hồi ở danh sách bên trái để xem chi tiết và trả lời.
            </p>
          ) : (
            <form onSubmit={handleSendReply} className="space-y-4 text-sm">
              <div className="qtnd-subsurface p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-400">Mã phiếu: #{selectedItem.id}</span>
                  <span className="text-slate-400">{selectedItem.createdAt}</span>
                </div>
                <p className="text-white leading-relaxed">{selectedItem.content}</p>

                {selectedItem.relatedId && (
                  <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">
                      Học liệu liên quan:{' '}
                      <strong className="font-mono text-emerald-300">
                        {selectedItem.relatedId}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const rel = String(selectedItem.relatedId || '').trim();
                        if (selectedItem.type === 'lesson_error' || rel.startsWith('BG_')) {
                          navigateTo('cms-lessons', {
                            view: 'lessons',
                            openLessonId: rel,
                          });
                        } else if (isExamRelatedId(rel)) {
                          navigateTo('cms-matrix', {
                            focusExamId: rel,
                          });
                        } else {
                          navigateTo('cms-questions', {
                            focusQuestionId: rel,
                          });
                        }
                      }}
                      className="text-emerald-400 hover:underline inline-flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <span>Mở học liệu kiểm tra</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">
                  Cập nhật trạng thái xử lý
                </span>
                <select
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value as typeof replyStatus)}
                  className="qtnd-input w-full"
                >
                  <option value="da_xu_ly">Đã xử lý &amp; Đính chính học liệu</option>
                  <option value="dang_xu_ly">Đang kiểm tra chuyên môn</option>
                  <option value="tu_choi">Từ chối (Nội dung học liệu hiện tại đã chính xác)</option>
                </select>
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">
                  Nội dung phản hồi gửi học sinh *
                </span>
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Cảm ơn em đã đóng góp! Ban biên tập đã kiểm tra lại đáp án câu hỏi và cập nhật..."
                  className="qtnd-input w-full"
                  required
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
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Đang gửi phản hồi…' : 'Gửi Phản Hồi & Lưu Trạng Thái'}</span>
              </button>
            </form>
          )}
        </section>
      </div>
        </>
      )}
    </div>
  );
};
