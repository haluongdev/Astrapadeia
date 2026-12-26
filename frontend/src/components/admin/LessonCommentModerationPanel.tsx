import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  curriculumTreeApi,
  type ModerationCommentItem,
} from '../../services/curriculumTreeApi';
import { formatApiError } from '../../services/http/apiClient';
import { lessonCms, type CmsCatalog } from '../../services/lessonCmsApi';

export const LessonCommentModerationPanel: React.FC = () => {
  const [catalog, setCatalog] = useState<CmsCatalog | null>(null);
  const [items, setItems] = useState<ModerationCommentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [subjectId, setSubjectId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'deleted' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    lessonCms
      .catalog()
      .then((c) => {
        if (active) setCatalog(c);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setError('');
    curriculumTreeApi
      .listModerationComments(
        {
          subjectId: subjectId || undefined,
          status: statusFilter,
          q: search.trim() || undefined,
          page,
          limit: 25,
        },
        ctl.signal,
      )
      .then((res) => {
        if (ctl.signal.aborted) return;
        setItems(Array.isArray(res.items) ? res.items : []);
        setTotal(Number(res.total ?? 0));
        setHasMore(Boolean(res.hasMore));
      })
      .catch((err) => {
        if (!ctl.signal.aborted) {
          setError(formatApiError(err, 'Không tải được danh sách bình luận bài giảng.'));
        }
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });

    return () => ctl.abort();
  }, [subjectId, statusFilter, search, page, reloadTick]);

  const handleSoftDelete = async (item: ModerationCommentItem) => {
    if (
      !window.confirm(
        `Ẩn (xóa mềm) bình luận của "${item.userName}" trong bài "${item.lessonTitle}"? Thao tác sẽ được ghi vào Audit Log.`,
      )
    ) {
      return;
    }
    setDeletingId(item.id);
    setError('');
    setNotice('');
    try {
      await curriculumTreeApi.deleteComment(item.lessonId, item.id);
      setNotice(`Đã ẩn bình luận #${item.id} thành công.`);
      setReloadTick((v) => v + 1);
    } catch (err) {
      setError(formatApiError(err, 'Không thể xóa bình luận.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="qtnd-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <MessageCircle className="w-4 h-4" />
            <span>Kiểm duyệt cộng đồng học tập</span>
          </div>
          <h3 className="text-lg font-bold text-white mt-0.5">
            Hàng Đợi Kiểm Duyệt Bình Luận Bài Giảng ({total})
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Theo dõi thảo luận học sinh trên bảng PostgreSQL <code>bai_giang_binh_luan</code> và ẩn nhanh bình luận vi phạm (soft-delete + ghi Audit Log).
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => setReloadTick((v) => v + 1)}
          className="px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0b1120] hover:border-cyan-500/50 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer self-start lg:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      <div className="qtnd-card p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo nội dung bình luận, người gửi, tên bài giảng..."
            className="qtnd-input w-full pl-9"
          />
        </div>
        <select
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            setPage(1);
          }}
          aria-label="Lọc bình luận theo môn học"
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
          onChange={(e) => {
            setStatusFilter(e.target.value as 'active' | 'deleted' | 'all');
            setPage(1);
          }}
          aria-label="Lọc theo trạng thái bình luận"
          className="qtnd-input"
        >
          <option value="active">Đang hiển thị</option>
          <option value="deleted">Đã ẩn / xóa mềm</option>
          <option value="all">Tất cả</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="qtnd-card p-4 space-y-3">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <span>Đang tải danh sách bình luận...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Không có bình luận nào khớp điều kiện lọc.
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const isDeleted = Boolean(item.deletedAt);
              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    isDeleted
                      ? 'border-slate-800 bg-slate-900/40 opacity-75'
                      : 'border-slate-800 bg-[#0b1120]'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-white">{item.userName}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] uppercase">
                        {item.userRole}
                      </span>
                      {item.subjectName && (
                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[10px]">
                          {item.subjectName}
                        </span>
                      )}
                      <span className="text-slate-400 truncate">
                        Bài: <strong className="text-slate-200">{item.lessonTitle}</strong>
                      </span>
                      <span className="text-slate-500">{item.createdAt}</span>
                      {isDeleted && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-semibold">
                          Đã ẩn ({item.deletedAt})
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-100 whitespace-pre-line break-words">
                      {item.content}
                    </p>
                  </div>

                  {!isDeleted && (
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleSoftDelete(item)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{deletingId === item.id ? 'Đang ẩn...' : 'Ẩn bình luận'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {(page > 1 || hasMore) && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs text-slate-400">
            <span>Trang {page} · Tổng {total} bình luận</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-700 disabled:opacity-40 cursor-pointer text-slate-200"
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={!hasMore || loading}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-slate-700 disabled:opacity-40 cursor-pointer text-slate-200"
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
