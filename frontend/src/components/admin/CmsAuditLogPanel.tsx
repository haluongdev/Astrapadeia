import React, { useEffect, useState } from 'react';
import { ClipboardList, Loader2, RefreshCw, Search } from 'lucide-react';
import { cmsAuditApi, type CmsAuditLogRow } from '../../services/cmsAuditApi';
import { formatApiError } from '../../services/http/apiClient';

const ACTION_GROUP_OPTIONS = [
  { value: '', label: 'Tất cả thao tác CMS' },
  { value: 'CMS_REVISION_*', label: 'Revision bài giảng (Nháp/Duyệt/Hẹn giờ/Xuất bản)' },
  { value: 'CMS_SCHEDULED_PUBLISH_*', label: 'Xuất bản tự động theo lịch hẹn' },
  { value: 'CMS_EXAM_*', label: 'Đề thi & Exam Composer' },
  { value: 'CMS_QUESTION_*', label: 'Ngân hàng & Câu hỏi' },
  { value: 'CMS_ASSET_*', label: 'Kho tài nguyên Media' },
  { value: 'CMS_COURSE_*', label: 'Cây chương trình — Khóa học' },
  { value: 'CMS_SUBJECT_*', label: 'Cây chương trình — Môn học' },
  { value: 'CMS_TOPIC_*', label: 'Cây chương trình — Chủ đề' },
  { value: 'CMS_LESSON_*', label: 'KeyPoints & Bình luận bài giảng' },
  { value: 'CMS_RAG_*', label: 'Kho tri thức RAG' },
  { value: 'ATTEMPT_REGRADED', label: 'Phúc khảo & Chấm lại điểm' },
  { value: 'FEEDBACK_REPLY', label: 'Trả lời phản hồi học liệu' },
];

export const CmsAuditLogPanel: React.FC = () => {
  const [items, setItems] = useState<CmsAuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionFilter, setActionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setError('');
    cmsAuditApi
      .list(
        {
          action: actionFilter || undefined,
          q: search.trim() || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          page,
          limit: 30,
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
          setError(formatApiError(err, 'Không tải được nhật ký kiểm toán CMS.'));
        }
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });
    return () => ctl.abort();
  }, [actionFilter, search, fromDate, toDate, page, reloadTick]);

  return (
    <div className="space-y-4">
      <div className="cosmic-card qtnd-card rounded-xl border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-white flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-400" />
            <span>Nhật Ký Kiểm Toán Học Liệu CMS ({total})</span>
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Theo dõi lịch sử biên tập, duyệt bài, hẹn giờ xuất bản, hoán đổi câu hỏi, chấm lại và kiểm duyệt bình luận (tách biệt hoàn toàn khỏi nhật ký quản trị hệ thống của QTV).
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => setReloadTick((v) => v + 1)}
          className="rounded-lg bg-[#0b1120] border border-slate-700 hover:border-emerald-500/60 px-3 py-1.5 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Tải lại</span>
        </button>
      </div>

      <div className="cosmic-card qtnd-card rounded-xl border border-slate-800 p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo mã đối tượng, hành động hoặc người thực hiện..."
            className="qtnd-input w-full pl-9"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Lọc theo nhóm hành động CMS"
          className="qtnd-input"
        >
          {ACTION_GROUP_OPTIONS.map((opt) => (
            <option key={opt.value || 'all'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          aria-label="Từ ngày"
          className="qtnd-input"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          aria-label="Đến ngày"
          className="qtnd-input"
        />
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="cosmic-card qtnd-card rounded-xl border border-slate-800 overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <span>Đang tải nhật ký kiểm toán CMS...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-400">
            Chưa có bản ghi kiểm toán nào khớp điều kiện lọc.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900/90 border-b border-slate-800 text-slate-300">
                  <th className="px-3.5 py-2.5">Thời gian</th>
                  <th className="px-3.5 py-2.5">Người thực hiện</th>
                  <th className="px-3.5 py-2.5">Hành động</th>
                  <th className="px-3.5 py-2.5">Đối tượng</th>
                  <th className="px-3.5 py-2.5">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {items.map((row) => (
                  <tr key={row.id} className="hover:bg-white/[0.02]">
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-400">
                      {row.createdAt ? new Date(row.createdAt).toLocaleString('vi-VN') : '—'}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-white">{row.actorName}</div>
                      {row.actorEmail && <div className="text-[10px] text-slate-400">{row.actorEmail}</div>}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[11px]">
                        {row.action}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-cyan-300">{row.targetId ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-slate-300 max-w-xs truncate font-mono text-[11px]">
                      {Object.keys(row.details || {}).length > 0 ? JSON.stringify(row.details) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(page > 1 || hasMore) && (
          <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Trang {page} · Tổng {total} bản ghi</span>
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
