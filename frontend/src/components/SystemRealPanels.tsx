import React, { useCallback, useEffect, useState } from 'react';
import {
  systemDashboardApi,
  systemSettingsApi,
  type DeletionRequestRow,
} from '../services/adminApi';

type View = 'overview' | 'audit' | 'config';

const ROLE_LABELS: Record<string, string> = {
  student: 'hoc_sinh / Học sinh (student)',
  qtnd: 'qtnd / Quản trị nội dung',
  qtv: 'qtv / Quản trị viên',
};

const DELETION_STATUS_META: Record<
  DeletionRequestRow['status'],
  { label: string; cls: string }
> = {
  new: {
    label: 'Mới tiếp nhận',
    cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200',
  },
  in_review: {
    label: 'Đang xem xét',
    cls: 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300',
  },
  rejected: {
    label: 'Đã từ chối',
    cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300',
  },
  done: {
    label: 'Hoàn tất',
    cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
  },
};

function AuditResultBadge({ details }: { details: Record<string, unknown> | undefined }) {
  const result = typeof details?.result === 'string' ? details.result : '';
  if (result === 'failure' || result === 'failed') {
    return (
      <span className="inline-flex items-center rounded bg-rose-500/15 border border-rose-500/35 px-2 py-0.5 text-xs font-semibold text-rose-300">
        Thất bại
      </span>
    );
  }
  if (result === 'success') {
    return (
      <span className="inline-flex items-center rounded bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 text-xs font-semibold text-emerald-300">
        Thành công
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded bg-slate-500/15 border border-white/15 px-2 py-0.5 text-xs text-slate-300">
      Đã ghi
    </span>
  );
}

function ActivityDistributionChart({
  learning,
  exam,
  ai,
  periodLabel,
}: {
  learning: number;
  exam: number;
  ai: number;
  periodLabel: string;
}) {
  const total = Math.max(learning + exam + ai, 0);
  const series = [
    { key: 'learning', label: 'Lượt học (bài giảng / luyện tập)', value: learning, color: '#4338ca' },
    { key: 'exam', label: 'Lượt thi (thi thử / đầu vào)', value: exam, color: '#0369a1' },
    { key: 'ai', label: 'Lượt hỏi AI', value: ai, color: '#047857' },
  ];

  return (
    <div className="cosmic-card border border-white/15 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-sm text-white">
          Phân bố hoạt động học tập — {periodLabel}
        </h4>
        <span className="text-xs text-slate-400">
          Tổng lượt ghi nhận: <strong className="text-white">{total.toLocaleString('vi-VN')}</strong>
        </span>
      </div>

      {/* Pure SVG proportional bar chart + accessible numeric labels */}
      <svg
        role="img"
        aria-label={`Biểu đồ tỷ lệ hoạt động ${periodLabel}`}
        viewBox="0 0 600 28"
        className="w-full h-7 rounded-lg overflow-hidden border border-white/15 bg-slate-900"
      >
        {total === 0 ? (
          <rect x="0" y="0" width="600" height="28" fill="#64748b" fillOpacity="0.25" />
        ) : (
          (() => {
            let offsetX = 0;
            return series.map((s) => {
              const width = (s.value / total) * 600;
              const rect = (
                <rect
                  key={s.key}
                  x={offsetX}
                  y="0"
                  width={Math.max(width, s.value > 0 ? 4 : 0)}
                  height="28"
                  fill={s.color}
                >
                  <title>{`${s.label}: ${s.value}`}</title>
                </rect>
              );
              offsetX += width;
              return rect;
            });
          })()
        )}
      </svg>

      {/* Legend with explicit counts & percentages (never relies on color alone) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        {series.map((s) => {
          const pct = total > 0 ? ((s.value / total) * 100).toFixed(1) : '0.0';
          return (
            <div
              key={s.key}
              className="flex items-center justify-between gap-2 rounded-lg bg-[#090d20] border border-white/10 px-3 py-2"
            >
              <span className="flex items-center gap-2 text-slate-300">
                <span
                  aria-hidden="true"
                  className="inline-block w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.label}</span>
              </span>
              <span className="font-bold text-white whitespace-nowrap">
                {s.value.toLocaleString('vi-VN')} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SystemRealPanel({ view }: { view: View }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  // Overview date filter
  const [ovStart, setOvStart] = useState('');
  const [ovEnd, setOvEnd] = useState('');
  const [appliedOvStart, setAppliedOvStart] = useState('');
  const [appliedOvEnd, setAppliedOvEnd] = useState('');
  const [chartScope, setChartScope] = useState<'total' | 'today' | 'range'>('total');

  // Audit filter & paging
  const [page, setPage] = useState(1);
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [target, setTarget] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');

  const load = useCallback(async () => {
    if (view === 'config') return;
    setLoading(true);
    setErr('');
    try {
      if (view === 'overview') {
        const filter: { start?: string; end?: string } = {};
        if (appliedOvStart) filter.start = appliedOvStart;
        if (appliedOvEnd) filter.end = appliedOvEnd;
        setData(await systemDashboardApi.overview(filter));
      } else {
        setData(
          await systemDashboardApi.audit({
            actor,
            action,
            target,
            start,
            end,
            page,
            limit: 30,
          })
        );
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tải được dữ liệu');
    } finally {
      setLoading(false);
    }
  }, [view, appliedOvStart, appliedOvEnd, page, actor, action, target, start, end]);

  useEffect(() => {
    void load();
  }, [load]);

  if (view === 'config') {
    return null;
  }

  const inputCls =
    'rounded-lg bg-[#090d20] border border-white/20 text-white px-3 py-2 text-sm';
  const btnSecondary =
    'rounded-lg bg-[#090d20] border border-white/20 text-white hover:border-indigo-400 px-3 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer';
  const btnPrimary =
    'rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white px-3 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer';

  const activeChartMetrics =
    chartScope === 'today'
      ? {
          learning: Number(data?.today?.learningAttempts ?? 0),
          exam: Number(data?.today?.examAttempts ?? 0),
          ai: Number(data?.today?.aiQuestions ?? 0),
          label: `Hôm nay (${data?.timezone || 'Asia/Ho_Chi_Minh'})`,
        }
      : chartScope === 'range' && data?.range?.applied
      ? {
          learning: Number(data?.range?.learningAttempts ?? 0),
          exam: Number(data?.range?.examAttempts ?? 0),
          ai: Number(data?.range?.aiQuestions ?? 0),
          label: `Khoảng ${data.range.start || 'đầu'} → ${data.range.end || 'nay'}`,
        }
      : {
          learning: Number(data?.learningAttempts ?? 0),
          exam: Number(data?.examAttempts ?? 0),
          ai: Number(data?.aiQuestions ?? 0),
          label: 'Toàn thời gian',
        };

  return (
    <div className="space-y-4 text-white">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h3 className="font-bold">
            {view === 'overview'
              ? 'Tổng quan hệ thống — dữ liệu thật'
              : 'Audit Log — chỉ đọc'}
          </h3>
          {view === 'overview' && (
            <p className="text-xs text-slate-400">
              Múi giờ tính &ldquo;Hôm nay&rdquo; và lọc ngày:{' '}
              <strong className="text-slate-300">
                {data?.timezone || 'Asia/Ho_Chi_Minh'}
              </strong>
            </p>
          )}
        </div>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => void load()}
          disabled={loading}
        >
          Tải lại
        </button>
      </div>

      {err && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-3 text-sm text-rose-300"
        >
          {err}
        </div>
      )}
      {loading && <p className="text-sm text-slate-400">Đang tải...</p>}

      {view === 'overview' && data?.accounts && (
        <div className="space-y-4">
          {/* Date-range filter for Dashboard */}
          <div className="cosmic-card border border-white/15 rounded-xl p-3 flex flex-wrap items-end gap-2">
            <label className="text-xs text-slate-300 flex flex-col gap-1">
              <span>Từ ngày ({data?.timezone || 'Asia/Ho_Chi_Minh'})</span>
              <input
                type="date"
                aria-label="Từ ngày thống kê"
                value={ovStart}
                onChange={(e) => setOvStart(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="text-xs text-slate-300 flex flex-col gap-1">
              <span>Đến ngày ({data?.timezone || 'Asia/Ho_Chi_Minh'})</span>
              <input
                type="date"
                aria-label="Đến ngày thống kê"
                value={ovEnd}
                onChange={(e) => setOvEnd(e.target.value)}
                className={inputCls}
              />
            </label>
            <button
              type="button"
              className={btnPrimary}
              onClick={() => {
                setAppliedOvStart(ovStart);
                setAppliedOvEnd(ovEnd);
                if (ovStart || ovEnd) setChartScope('range');
              }}
            >
              Lọc khoảng ngày
            </button>
            {(appliedOvStart || appliedOvEnd || ovStart || ovEnd) && (
              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  setOvStart('');
                  setOvEnd('');
                  setAppliedOvStart('');
                  setAppliedOvEnd('');
                  setChartScope('total');
                }}
              >
                Xóa bộ lọc
              </button>
            )}
          </div>

          {/* Account Status & Security Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(
              [
                ['Tổng số tài khoản', data.accounts.total, `Mới hôm nay: ${data.today?.newAccounts ?? 0}`],
                ['Đang hoạt động', data.accounts.active, 'Trạng thái active'],
                ['Bị khóa / Vô hiệu hóa', Number(data.accounts.locked ?? 0) + Number(data.accounts.disabled ?? 0), `Khóa: ${data.accounts.locked ?? 0} • Vô hiệu: ${data.accounts.disabled ?? 0}`],
                ['Chờ kích hoạt', data.accounts.pending, `Đã ẩn danh: ${data.accounts.anonymized ?? 0}`],
                ['Đăng nhập hôm nay', data.loginAccountsToday, `Tài khoản tạo phiên (${data.timezone || 'Asia/Ho_Chi_Minh'})`],
                ['Yêu cầu xóa mới', data.pendingDeletionRequests, `Phát sinh hôm nay: ${data.today?.deletionRequests ?? 0}`],
              ] as Array<[string, number, string]>
            ).map(([name, n, sub]) => (
              <div
                key={name}
                className="p-4 rounded-xl cosmic-card border border-white/15 space-y-1"
              >
                <p className="text-xs text-slate-400">{name}</p>
                <strong className="text-2xl text-white block">
                  {Number(n ?? 0).toLocaleString('vi-VN')}
                </strong>
                <p className="text-xs text-slate-400">{sub}</p>
              </div>
            ))}
          </div>

          {/* Learning / Exam / AI Attempt Metrics (Total vs Today vs Selected Range) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                [
                  'Lượt học',
                  data.learningAttempts,
                  data.today?.learningAttempts,
                  data.range?.learningAttempts,
                ],
                [
                  'Lượt thi',
                  data.examAttempts,
                  data.today?.examAttempts,
                  data.range?.examAttempts,
                ],
                [
                  'Lượt hỏi AI',
                  data.aiQuestions,
                  data.today?.aiQuestions,
                  data.range?.aiQuestions,
                ],
              ] as Array<[string, number, number | undefined, number | undefined]>
            ).map(([title, totalVal, todayVal, rangeVal]) => (
              <div
                key={title}
                className="p-4 rounded-xl cosmic-card border border-white/15 space-y-1.5"
              >
                <p className="text-xs text-slate-400">{title} (Tổng)</p>
                <strong className="text-2xl text-white block">
                  {Number(totalVal ?? 0).toLocaleString('vi-VN')}
                </strong>
                <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                  <span>
                    Hôm nay: <strong>{Number(todayVal ?? 0).toLocaleString('vi-VN')}</strong>
                  </span>
                  {data?.range?.applied && (
                    <span>
                      Khoảng lọc: <strong>{Number(rangeVal ?? 0).toLocaleString('vi-VN')}</strong>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Filtered range summary banner if date filter active */}
          {data?.range?.applied && (
            <div className="cosmic-card border border-indigo-500/35 rounded-xl p-3 text-xs text-slate-300 flex flex-wrap gap-4">
              <span>
                Khoảng lọc ({data.range.start || 'đầu'} → {data.range.end || 'nay'}):
              </span>
              <span>
                Tài khoản mới: <strong className="text-white">{data.range.newAccounts}</strong>
              </span>
              <span>
                Đăng nhập: <strong className="text-white">{data.range.loginAccounts}</strong>
              </span>
              <span>
                Yêu cầu xóa: <strong className="text-white">{data.range.deletionRequests}</strong>
              </span>
            </div>
          )}

          {/* Chart scope selector + Pure SVG Chart */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Hiển thị biểu đồ theo:</span>
              {(
                [
                  ['total', 'Toàn thời gian'],
                  ['today', 'Hôm nay'],
                  ...(data?.range?.applied ? [['range', 'Khoảng đã chọn'] as const] : []),
                ] as Array<['total' | 'today' | 'range', string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setChartScope(id)}
                  className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                    chartScope === id
                      ? 'bg-indigo-700 border-indigo-600 text-white'
                      : 'bg-[#090d20] border-white/20 text-slate-300 hover:border-indigo-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <ActivityDistributionChart
              learning={activeChartMetrics.learning}
              exam={activeChartMetrics.exam}
              ai={activeChartMetrics.ai}
              periodLabel={activeChartMetrics.label}
            />
          </div>

          {/* Role counts */}
          <div className="cosmic-card border border-white/15 rounded-xl p-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-medium">Phân bố theo vai trò:</span>
            {(data.roles || []).map((r: any) => (
              <span
                key={r.id}
                className="inline-flex items-center gap-1 rounded-lg bg-[#090d20] border border-white/15 px-2.5 py-1 text-slate-200"
              >
                <span>{ROLE_LABELS[r.id] || r.id}:</span>
                <strong className="text-white">{r.accounts}</strong>
              </span>
            ))}
          </div>

          <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 text-amber-200 text-sm">
            {data.metricsNote}
          </div>

          <DeletionRequests onReviewed={() => void load()} />
        </div>
      )}

      {view === 'audit' && (
        <div className="space-y-3">
          <div className="cosmic-card border border-white/15 rounded-xl p-3 flex flex-wrap items-end gap-2">
            <input
              aria-label="Người thực hiện"
              placeholder="Email hoặc tên người thực hiện"
              value={actor}
              onChange={(e) => {
                setActor(e.target.value);
                setPage(1);
              }}
              className={inputCls}
            />
            <input
              aria-label="Hành động"
              placeholder="Hành động"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              className={inputCls}
            />
            <input
              aria-label="Đối tượng"
              placeholder="Đối tượng"
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
                setPage(1);
              }}
              className={inputCls}
            />
            <label className="text-xs text-slate-300 flex items-center gap-1.5">
              <span>Từ</span>
              <input
                type="date"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  setPage(1);
                }}
                className={inputCls}
              />
            </label>
            <label className="text-xs text-slate-300 flex items-center gap-1.5">
              <span>Đến</span>
              <input
                type="date"
                value={end}
                onChange={(e) => {
                  setEnd(e.target.value);
                  setPage(1);
                }}
                className={inputCls}
              />
            </label>
            <button
              type="button"
              className={btnPrimary}
              onClick={async () => {
                try {
                  const blob = await systemDashboardApi.auditCsv({
                    actor,
                    action,
                    target,
                    start,
                    end,
                  });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = u;
                  a.download = 'astrapeidia-audit.csv';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(u), 1000);
                } catch (e) {
                  setErr(
                    e instanceof Error ? e.message : 'Không xuất được CSV'
                  );
                }
              }}
            >
              Xuất CSV theo bộ lọc (tối đa 10.000)
            </button>
          </div>

          <p className="text-sm text-slate-400">
            Tổng: <strong className="text-white">{data?.total ?? '—'}</strong> bản ghi (chỉ đọc; bất biến ở cấp ứng dụng)
          </p>

          <div className="cosmic-card border border-white/15 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-300 border-b border-white/15">
                  <th className="p-3">Thời gian</th>
                  <th className="p-3">Người thực hiện</th>
                  <th className="p-3">Hành động</th>
                  <th className="p-3">Đối tượng</th>
                  <th className="p-3">Kết quả</th>
                  <th className="p-3">Chi tiết &amp; Truy vết</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(data?.items) ? data.items : []).map((a: any) => {
                  const details = (a.details && typeof a.details === 'object' ? a.details : {}) as Record<string, unknown>;
                  const reasonText = typeof details.reason === 'string' ? details.reason : '';
                  const requestId = typeof details.request_id === 'string' ? details.request_id : '';
                  return (
                    <tr key={a.id} className="border-t border-white/10">
                      <td className="p-3 whitespace-nowrap text-slate-300">
                        {new Date(a.created_at).toLocaleString('vi-VN')}
                      </td>
                      <td className="p-3 text-white">
                        {a.actor_email || a.actor_id || 'Hệ thống'}
                      </td>
                      <td className="p-3 font-medium text-white">{a.action}</td>
                      <td className="p-3 text-slate-300 break-all max-w-44">
                        {a.target_id || '—'}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <AuditResultBadge details={details} />
                      </td>
                      <td className="p-3 break-all max-w-sm space-y-1 text-slate-300">
                        {reasonText && (
                          <div>
                            <span className="text-slate-400">Lý do:</span> {reasonText}
                          </div>
                        )}
                        {requestId && (
                          <div className="text-slate-400">
                            Request ID: <code>{requestId}</code>
                          </div>
                        )}
                        <div className="text-slate-400">
                          {JSON.stringify(details)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {Array.isArray(data?.items) && data.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-4 text-center text-slate-400">
                      Không có bản ghi Audit log nào khớp bộ lọc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <button
              type="button"
              className={btnSecondary}
              disabled={page <= 1}
              onClick={() => setPage((v) => v - 1)}
            >
              Trước
            </button>
            <span className="text-slate-300">Trang {page}</span>
            <button
              type="button"
              className={btnSecondary}
              disabled={page * 30 >= (data?.total ?? 0)}
              onClick={() => setPage((v) => v + 1)}
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DeletionRequests({ onReviewed }: { onReviewed?: () => void }) {
  const [items, setItems] = useState<DeletionRequestRow[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const [selected, setSelected] = useState<DeletionRequestRow | null>(null);
  const [pendingAction, setPendingAction] = useState<'in_review' | 'rejected' | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const d = await systemDashboardApi.deletionRequests();
      setItems(Array.isArray(d.items) ? d.items : []);
      setNotice(d.notice || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !pendingAction) return;
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      setError('Cần nhập lý do tối thiểu 5 ký tự.');
      return;
    }
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      await systemSettingsApi.reviewDeletion(selected.id, pendingAction, trimmedReason);
      setMessage(
        pendingAction === 'in_review'
          ? 'Đã chuyển yêu cầu sang trạng thái Đang xem xét và ghi Audit log.'
          : 'Đã từ chối yêu cầu xóa dữ liệu và ghi Audit log.'
      );
      setPendingAction(null);
      setSelected(null);
      setReason('');
      await loadRequests();
      onReviewed?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cosmic-card rounded-2xl border border-white/15 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-white">
          Tiếp nhận &amp; xem xét yêu cầu xóa dữ liệu cá nhân
        </h4>
        <button
          type="button"
          className="rounded-lg bg-[#090d20] border border-white/20 text-white hover:border-indigo-400 px-3 py-1.5 text-xs font-medium cursor-pointer"
          onClick={() => void loadRequests()}
          disabled={loading}
        >
          Làm mới danh sách
        </button>
      </div>

      <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 text-sm text-amber-200">
        {notice ||
          'Chỉ theo dõi và phân loại (Đang xem xét / Từ chối). Chưa triển khai quy trình xóa hoặc ẩn danh dữ liệu cá nhân tự động.'}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      {message && (
        <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3 text-sm text-green-300">
          {message}
        </p>
      )}

      {items.length === 0 ? (
        <p className="text-slate-400 text-sm">
          {loading ? 'Đang tải danh sách...' : 'Không có yêu cầu trong dữ liệu đã tải.'}
        </p>
      ) : (
        <div className="space-y-2">
          {items.slice(0, 20).map((item) => {
            const meta = DELETION_STATUS_META[item.status] || DELETION_STATUS_META.new;
            const canReview = item.status === 'new' || item.status === 'in_review';
            return (
              <div
                key={item.id}
                className="rounded-xl bg-[#090d20] border border-white/15 p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-white">
                      {item.email || item.account_id}
                    </span>
                    {item.full_name && (
                      <span className="text-slate-400">({item.full_name})</span>
                    )}
                    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${meta.cls}`}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-slate-400 flex flex-wrap gap-3">
                    <span>Tạo lúc: {new Date(item.created_at).toLocaleString('vi-VN')}</span>
                    {item.handled_at && (
                      <span>
                        Cập nhật: {new Date(item.handled_at).toLocaleString('vi-VN')}
                        {item.handled_by_email ? ` bởi ${item.handled_by_email}` : ''}
                      </span>
                    )}
                  </div>
                  {item.reason && (
                    <div className="text-slate-300">
                      <span className="text-slate-400">Lý do xử lý:</span> {item.reason}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="rounded-lg bg-[#090d20] border border-white/20 text-white hover:border-indigo-400 px-3 py-1.5 text-xs font-medium cursor-pointer"
                    onClick={() => {
                      setSelected(item);
                      setPendingAction(null);
                      setReason(item.reason || '');
                      setError('');
                    }}
                  >
                    {canReview ? 'Xem phạm vi & xử lý' : 'Xem phạm vi'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Data Scope Inspection & Review Confirmation Modal */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết yêu cầu xóa dữ liệu cá nhân"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
        >
          <div className="scholyx-modal-surface w-full max-w-xl rounded-2xl border border-white/20 bg-[#0b1026] p-5 space-y-4 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h5 className="font-bold text-base text-white">
                  Phạm vi dữ liệu &amp; xử lý yêu cầu
                </h5>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tài khoản: <strong className="text-white">{selected.email || selected.account_id}</strong> • Trạng thái tài khoản:{' '}
                  <span>{selected.account_status || 'chưa rõ'}</span>
                </p>
              </div>
              <button
                type="button"
                className="rounded-lg bg-[#090d20] border border-white/20 text-white px-2.5 py-1 text-xs cursor-pointer"
                onClick={() => {
                  setSelected(null);
                  setPendingAction(null);
                }}
              >
                Đóng
              </button>
            </div>

            <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 text-xs space-y-1.5 text-slate-300">
              <div className="font-semibold text-white">Phạm vi dữ liệu liên quan:</div>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong>Hồ sơ &amp; xác thực:</strong> <code>accounts</code>, <code>student_profiles</code>, <code>sessions</code>, <code>one_time_codes</code>.
                </li>
                <li>
                  <strong>Học tập &amp; AI:</strong> <code>ho_so_hoc_tap</code>, <code>bai_lam</code>, <code>hoat_dong_hoc_tap</code>, <code>phien_hoi_thoai</code>, <code>tin_nhan_ai</code>.
                </li>
                <li>
                  <strong>Dữ liệu bắt buộc lưu trữ / không tự động xóa:</strong> <code>giao_dich</code> (ràng buộc <code>ON DELETE RESTRICT</code> phục vụ đối soát) và <code>audit_logs</code> (nhật ký kiểm toán).
                </li>
              </ul>
            </div>

            {(selected.status === 'new' || selected.status === 'in_review') ? (
              <form onSubmit={handleConfirmReview} className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {selected.status === 'new' && (
                    <button
                      type="button"
                      onClick={() => setPendingAction('in_review')}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold border cursor-pointer ${
                        pendingAction === 'in_review'
                          ? 'bg-indigo-700 border-indigo-600 text-white'
                          : 'bg-[#090d20] border-white/20 text-white hover:border-indigo-400'
                      }`}
                    >
                      Đánh dấu Đang xem xét
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPendingAction('rejected')}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold border cursor-pointer ${
                      pendingAction === 'rejected'
                        ? 'bg-rose-700 border-rose-600 text-white'
                        : 'bg-[#090d20] border-white/20 text-white hover:border-rose-400'
                    }`}
                  >
                    Từ chối yêu cầu
                  </button>
                </div>

                {pendingAction && (
                  <div className="space-y-2 rounded-xl border border-white/15 bg-[#090d20] p-3">
                    <label className="block text-xs font-medium text-slate-300">
                      Lý do {pendingAction === 'in_review' ? 'chuyển Đang xem xét' : 'từ chối'} (tối thiểu 5 ký tự):
                    </label>
                    <textarea
                      rows={3}
                      required
                      minLength={5}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Nhập lý do chi tiết..."
                      className="w-full rounded-lg bg-[#090d20] border border-white/20 text-white p-2 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        className="rounded-lg bg-[#090d20] border border-white/20 text-white px-3 py-1.5 text-xs cursor-pointer"
                        onClick={() => setPendingAction(null)}
                      >
                        Hủy bước này
                      </button>
                      <button
                        type="submit"
                        disabled={submitting || reason.trim().length < 5}
                        className={
                          pendingAction === 'rejected'
                            ? 'rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer'
                            : 'rounded-lg bg-indigo-700 hover:bg-indigo-600 px-3 py-1.5 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer'
                        }
                      >
                        {submitting ? 'Đang lưu...' : 'Xác nhận cập nhật'}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            ) : (
              <div className="text-xs text-slate-300">
                Yêu cầu đã ở trạng thái kết thúc (<strong>{DELETION_STATUS_META[selected.status]?.label || selected.status}</strong>).
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
