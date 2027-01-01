import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { systemDashboardApi, systemSettingsApi, type AuditLogRow } from '../services/adminApi';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatAuditActor } from '../utils/qtvPhase2Helpers';
import { summarizeOverviewOpsHealth } from '../utils/qtvPhase3Helpers';
import { formatAuditTarget, isAbortError } from '../utils/qtvPhase4Helpers';
import { DualRevenueBarChart } from './admin/DualRevenueBarChart';
import type { DailyDualPoint } from '../utils/qtvBillingHelpers';
import './QtvSystemPanels.css';

export { formatAuditActor };

type View = 'overview' | 'audit' | 'config';

function formatDt(val?: string | null): string {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString('vi-VN');
}

export function SystemRealPanel({ view }: { view: View }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  // Overview date filter & dual revenue chart toggle
  const [days, setDays] = useState<number>(30);
  const [overviewBillingChannel, setOverviewBillingChannel] = useState<'demo' | 'real'>('demo');
  const overviewChannelTouchedRef = useRef(false);

  // Audit Log filters
  const [page, setPage] = useState(1);
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [target, setTarget] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [selectedAudit, setSelectedAudit] = useState<AuditLogRow | null>(null);

  const debouncedActor = useDebouncedValue(actor, 280);
  const debouncedAction = useDebouncedValue(action, 280);
  const debouncedTarget = useDebouncedValue(target, 280);
  const debouncedResult = useDebouncedValue(resultFilter, 280);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (view === 'config') return;
    setLoading(true);
    setErr('');
    try {
      const next =
        view === 'overview'
          ? await systemDashboardApi.overview({ days }, signal)
          : await systemDashboardApi.audit(
              {
                actor: debouncedActor,
                action: debouncedAction,
                target: debouncedTarget,
                result: debouncedResult,
                start,
                end,
                page,
                limit: 30,
              },
              signal
            );
      if (signal?.aborted) return;
      setData(next);
      if (view === 'overview' && !overviewChannelTouchedRef.current && next) {
        const realCount = Number(next?.revenue?.paidTransactions ?? 0);
        const isSim = next?.paymentRuntime?.simulationEnabled !== false;
        setOverviewBillingChannel(realCount > 0 && !isSim ? 'real' : realCount > 0 && Number(next?.demoBilling?.completedCount ?? 0) === 0 ? 'real' : 'demo');
      }
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) return;
      setErr(e instanceof Error ? e.message : 'Không tải được dữ liệu');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [view, days, page, debouncedActor, debouncedAction, debouncedTarget, debouncedResult, start, end]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (view === 'config') {
    return (
      <div className="qtv-sys-root">
        <div className="qtv-sys-card p-5 rounded-xl space-y-2">
          <h3 className="qtv-sys-text-primary font-bold">Cấu hình tham số hệ thống</h3>
          <p className="qtv-sys-text-secondary text-sm">Vui lòng sử dụng tab Cấu Hình chính thức.</p>
        </div>
      </div>
    );
  }

  const totalAuditPages = Math.max(1, Math.ceil(Number(data?.total ?? 0) / 30));

  const overviewDualSeries: DailyDualPoint[] = useMemo(() => {
    if (view !== 'overview' || !Array.isArray(data?.dailyRevenue)) return [];
    const demoByDate = new Map<string, { amountVnd: number; transactions: number }>();
    if (Array.isArray(data?.dailyDemoBilling)) {
      for (const d of data.dailyDemoBilling) {
        demoByDate.set(String(d.date), {
          amountVnd: Number(d.amountVnd ?? 0),
          transactions: Number(d.transactions ?? 0),
        });
      }
    }
    return data.dailyRevenue.map((r: any) => {
      const dm = demoByDate.get(String(r.date));
      return {
        date: String(r.date),
        realRevenueVnd: Number(r.revenueVnd ?? 0),
        realTransactions: Number(r.transactions ?? 0),
        demoAmountVnd: dm?.amountVnd ?? 0,
        demoCompletedCount: dm?.transactions ?? 0,
        demoPendingCount: 0,
      };
    });
  }, [view, data]);

  return (
    <div className="qtv-sys-root space-y-5">
      <div className="qtv-sys-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h3 className="qtv-sys-text-primary font-bold text-base">
              {view === 'overview' ? 'Tổng quan hệ thống — dữ liệu thật' : 'Nhật ký kiểm toán hệ thống (Audit Log — chỉ đọc)'}
            </h3>
            <p className="qtv-sys-text-muted text-xs mt-0.5">
              {view === 'overview'
                ? 'Số liệu tổng hợp trực tiếp từ PostgreSQL (múi giờ Asia/Ho_Chi_Minh).'
                : 'Tra cứu và xuất CSV nhật ký thao tác quản trị và bảo mật.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {view === 'overview' && (
              <select
                aria-label="Khoảng thời gian thống kê"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm min-h-[36px]"
              >
                <option value={7}>7 ngày gần nhất</option>
                <option value={30}>30 ngày gần nhất</option>
                <option value={90}>90 ngày gần nhất</option>
                <option value={365}>365 ngày gần nhất</option>
              </select>
            )}
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-sm font-semibold min-h-[36px] disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Đang tải...' : 'Tải lại'}
            </button>
          </div>
        </div>

        {err && (
          <div role="alert" className="qtv-sys-alert-error rounded-xl p-3 text-sm font-medium">
            {err}
          </div>
        )}

        {view === 'overview' && data?.accounts && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {(
                [
                  ['Tài khoản', data.accounts.total],
                  ['Hoạt động', data.accounts.active],
                  ['Bị khóa', data.accounts.locked],
                  ['Chờ kích hoạt', data.accounts.pending],
                  ['Vô hiệu hóa', data.accounts.disabled],
                  ['Đăng nhập hôm nay', data.loginAccountsToday],
                  ['Yêu cầu xóa mới', data.pendingDeletionRequests],
                  ['Doanh thu kỳ (VND)', Number(data.revenue?.paidVnd ?? 0).toLocaleString('vi-VN') + ' ₫'],
                ] as Array<[string, string | number]>
              ).map(([name, n]) => (
                <div key={name} className="qtv-sys-card-alt p-4 rounded-xl border-l-4 border-l-indigo-500">
                  <p className="qtv-sys-text-muted text-xs font-semibold">{name}</p>
                  <strong className="qtv-sys-text-primary text-xl font-bold block mt-1">{n}</strong>
                </div>
              ))}
            </div>

            <div className="qtv-sys-card-alt rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="qtv-sys-text-secondary">
                Theo vai trò: {(data.roles || []).map((r: any) => `${r.id}: ${r.accounts}`).join(' • ')}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {data.paymentRuntime && (
                  <span
                    className={`${
                      data.paymentRuntime.simulationEnabled ? 'qtv-sys-badge-warn' : 'qtv-sys-badge-ok'
                    } rounded-full px-2.5 py-0.5 font-semibold`}
                  >
                    {data.paymentRuntime.simulationEnabled ? 'Thanh toán: Demo' : 'Thanh toán: Production'}
                    {' · '}
                    {data.paymentRuntime.salesEnabled ? 'Đang mở bán' : 'Tạm ngưng bán'}
                  </span>
                )}
                {data.conversion && (
                  <span className="qtv-sys-badge-info rounded-full px-2.5 py-0.5 font-semibold">
                    PRE Conversion: {data.conversion.active_pre}/{data.conversion.total_students} ({data.conversion.conversion_pct}%)
                  </span>
                )}
              </div>
            </div>

            {/* Read-only Dual Billing Summary (Real vs Demo) + Compact Chart */}
            {(data.revenue || data.demoBilling) && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-emerald-500">
                    <p className="qtv-sys-text-muted text-xs font-semibold">Doanh thu Thực kỳ (Paid)</p>
                    <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                      {Number(data.revenue?.paidVnd ?? 0).toLocaleString('vi-VN')} ₫
                    </strong>
                    <span className="qtv-sys-text-muted text-[11px]">
                      {data.revenue?.paidTransactions ?? 0} giao dịch thực · Chờ: {data.revenue?.pendingTransactions ?? 0}
                    </span>
                  </div>
                  <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-cyan-500">
                    <p className="qtv-sys-text-muted text-xs font-semibold">Nâng cấp Demo kỳ (Sandbox)</p>
                    <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                      {Number(data.demoBilling?.completedVnd ?? 0).toLocaleString('vi-VN')} ₫
                    </strong>
                    <span className="qtv-sys-text-muted text-[11px]">
                      {data.demoBilling?.completedCount ?? 0} lượt hoàn tất · {data.demoBilling?.pendingCount ?? 0} đang chờ
                    </span>
                  </div>
                  <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-indigo-500">
                    <p className="qtv-sys-text-muted text-xs font-semibold">Học sinh PRE đang hoạt động</p>
                    <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                      {data.conversion?.active_pre ?? 0}
                      <span className="qtv-sys-text-muted text-xs font-normal"> / {data.conversion?.total_students ?? 0}</span>
                    </strong>
                    <span className="qtv-sys-text-muted text-[11px]">
                      Chuyển đổi: {data.conversion?.conversion_pct ?? 0}%
                    </span>
                  </div>
                  <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-amber-500">
                    <p className="qtv-sys-text-muted text-xs font-semibold">Hoạt động học tập trong kỳ</p>
                    <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                      {Number(data.learningAttempts ?? 0) + Number(data.examAttempts ?? 0)}
                    </strong>
                    <span className="qtv-sys-text-muted text-[11px]">
                      Học/Luyện: {data.learningAttempts ?? 0} · Thi: {data.examAttempts ?? 0} · AI: {data.aiQuestions ?? 0}
                    </span>
                  </div>
                </div>

                {overviewDualSeries.length > 0 && (
                  <DualRevenueBarChart
                    series={overviewDualSeries}
                    channel={overviewBillingChannel}
                    onChannelChange={(next) => {
                      overviewChannelTouchedRef.current = true;
                      setOverviewBillingChannel(next);
                    }}
                    compact
                  />
                )}
              </div>
            )}

            {(() => {
              const ops = summarizeOverviewOpsHealth(data);
              if (!ops.hasData) return null;
              return (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="qtv-sys-text-primary font-bold text-sm">
                      Sức khỏe Học liệu, Kho tri thức RAG &amp; Phản hồi (Chỉ đọc)
                    </h4>
                    <span className="qtv-sys-text-muted text-[11px]">
                      Tổng hợp từ PostgreSQL — tách bạch nghiệp vụ biên tập với QTND
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-cyan-500 space-y-1">
                      <p className="qtv-sys-text-muted text-xs font-semibold">Bài giảng (Published)</p>
                      <strong className="qtv-sys-text-primary text-xl font-bold block">
                        {ops.content.lessons.published}
                        <span className="qtv-sys-text-muted text-xs font-normal"> / {ops.content.lessons.total}</span>
                      </strong>
                      <p className="qtv-sys-text-secondary text-[11px]">
                        Chờ duyệt: {ops.content.lessons.inReview} · Hẹn giờ: {ops.content.lessons.scheduled} · Nháp: {ops.content.lessons.draft}
                      </p>
                    </div>

                    <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-emerald-500 space-y-1">
                      <p className="qtv-sys-text-muted text-xs font-semibold">Câu hỏi đã xuất bản</p>
                      <strong className="qtv-sys-text-primary text-xl font-bold block">
                        {ops.content.questions.published}
                        <span className="qtv-sys-text-muted text-xs font-normal"> / {ops.content.questions.total}</span>
                      </strong>
                      <p className="qtv-sys-text-secondary text-[11px]">
                        Nháp/chưa duyệt: {ops.content.questions.draft}
                      </p>
                    </div>

                    <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-violet-500 space-y-1">
                      <p className="qtv-sys-text-muted text-xs font-semibold">Đề thi đã xuất bản</p>
                      <strong className="qtv-sys-text-primary text-xl font-bold block">
                        {ops.content.exams.published}
                        <span className="qtv-sys-text-muted text-xs font-normal"> / {ops.content.exams.total}</span>
                      </strong>
                      <p className="qtv-sys-text-secondary text-[11px]">
                        Chờ duyệt: {ops.content.exams.inReview} · Hẹn giờ: {ops.content.exams.scheduled}
                      </p>
                    </div>

                    <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-amber-500 space-y-1">
                      <p className="qtv-sys-text-muted text-xs font-semibold">Kho tri thức RAG</p>
                      <strong className="qtv-sys-text-primary text-xl font-bold block">
                        {ops.ragAndFeedback.rag.approved}
                        <span className="qtv-sys-text-muted text-xs font-normal"> đã duyệt</span>
                      </strong>
                      <p className="qtv-sys-text-secondary text-[11px]">
                        Chờ duyệt: {ops.ragAndFeedback.rag.pending} · Lỗi/thiếu index:{' '}
                        <span className={ops.ragAndFeedback.rag.indexIssues > 0 ? 'text-rose-400 font-bold' : ''}>
                          {ops.ragAndFeedback.rag.indexIssues}
                        </span>
                      </p>
                    </div>

                    <div className="qtv-sys-card-alt p-3.5 rounded-xl border-l-4 border-l-rose-500 space-y-1">
                      <p className="qtv-sys-text-muted text-xs font-semibold">Phản hồi chờ xử lý</p>
                      <strong className="qtv-sys-text-primary text-xl font-bold block">
                        {ops.totalPendingFeedback}
                        <span className="qtv-sys-text-muted text-xs font-normal"> mục mở</span>
                      </strong>
                      <p className="qtv-sys-text-secondary text-[11px]">
                        Học liệu: {ops.ragAndFeedback.feedback.contentPending + ops.ragAndFeedback.feedback.contentInProgress} · AI: {ops.ragAndFeedback.feedback.aiPending}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="qtv-sys-alert-warning rounded-xl p-3 text-xs font-medium">{data.metricsNote}</div>

            <DeletionRequests />
          </div>
        )}

        {view === 'audit' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
              <input
                aria-label="Người thực hiện"
                placeholder="Email, tên hoặc UUID actor"
                value={actor}
                onChange={(e) => {
                  setActor(e.target.value);
                  setPage(1);
                }}
                className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
              />
              <input
                aria-label="Hành động"
                placeholder="Hành động (vd: RBAC_)"
                value={action}
                onChange={(e) => {
                  setAction(e.target.value);
                  setPage(1);
                }}
                className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
              />
              <input
                aria-label="Đối tượng"
                placeholder="Target ID / Key"
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value);
                  setPage(1);
                }}
                className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
              />
              <input
                aria-label="Kết quả"
                placeholder="Kết quả (nếu có)"
                value={resultFilter}
                onChange={(e) => {
                  setResultFilter(e.target.value);
                  setPage(1);
                }}
                className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
              />
              <input
                aria-label="Từ ngày"
                type="date"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  setPage(1);
                }}
                className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
              />
              <input
                aria-label="Đến ngày"
                type="date"
                value={end}
                onChange={(e) => {
                  setEnd(e.target.value);
                  setPage(1);
                }}
                className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] cursor-pointer"
                  onClick={async () => {
                    try {
                      const blob = await systemDashboardApi.auditCsv({ actor, action, target, result: resultFilter, start, end });
                      const u = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = u;
                      a.download = 'astrapeidia-audit.csv';
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(u), 1000);
                    } catch (e) {
                      setErr(e instanceof Error ? e.message : 'Không xuất được CSV');
                    }
                  }}
                >
                  Xuất CSV theo bộ lọc (tối đa 10.000)
                </button>
                {(actor || action || target || resultFilter || start || end) && (
                  <button
                    type="button"
                    className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] cursor-pointer"
                    onClick={() => {
                      setActor('');
                      setAction('');
                      setTarget('');
                      setResultFilter('');
                      setStart('');
                      setEnd('');
                      setPage(1);
                    }}
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
              <span className="qtv-sys-text-secondary text-xs font-medium">
                Tổng: {data?.total ?? '—'} bản ghi (Trang {page}/{totalAuditPages})
              </span>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="qtv-sys-table-head">
                  <tr>
                    <th className="p-2.5 font-bold">Thời gian</th>
                    <th className="p-2.5 font-bold">Người thực hiện</th>
                    <th className="p-2.5 font-bold">Hành động</th>
                    <th className="p-2.5 font-bold">Đối tượng</th>
                    <th className="p-2.5 font-bold text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {(Array.isArray(data?.items) ? data.items : []).map((a: AuditLogRow) => (
                    <tr key={a.id} className="qtv-sys-table-row">
                      <td className="p-2.5 whitespace-nowrap qtv-sys-text-secondary">{formatDt(a.created_at)}</td>
                      <td className="p-2.5 break-all qtv-sys-text-primary">{formatAuditActor(a)}</td>
                      <td className="p-2.5">
                        <span className="qtv-sys-badge-info rounded px-2 py-0.5 text-[11px] font-semibold">{a.action}</span>
                      </td>
                      <td className="p-2.5 break-all qtv-sys-text-secondary" title={a.target_id || undefined}>
                        {formatAuditTarget(a)}
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedAudit(a)}
                          className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        >
                          Xem
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!loading && (!data?.items || data.items.length === 0) && (
                    <tr>
                      <td colSpan={5} className="p-4 text-center qtv-sys-text-muted">
                        Không có bản ghi nhật ký phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="md:hidden space-y-2.5">
              {(Array.isArray(data?.items) ? data.items : []).map((a: AuditLogRow) => (
                <div key={`m-${a.id}`} className="qtv-sys-card-alt rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="qtv-sys-badge-info rounded px-2 py-0.5 text-[11px] font-semibold">{a.action}</span>
                    <span className="qtv-sys-text-muted">{formatDt(a.created_at)}</span>
                  </div>
                  <div className="qtv-sys-text-primary font-medium break-all">
                    Actor: {formatAuditActor(a)}
                  </div>
                  <div className="qtv-sys-text-secondary break-all" title={a.target_id || undefined}>
                    Đối tượng: {formatAuditTarget(a)}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAudit(a)}
                    className="qtv-sys-btn qtv-sys-card rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] cursor-pointer"
                  >
                    Xem chi tiết
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                disabled={page <= 1}
                onClick={() => setPage((v) => v - 1)}
              >
                Trước
              </button>
              <span className="qtv-sys-text-primary font-semibold">
                Trang {page} / {totalAuditPages}
              </span>
              <button
                type="button"
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                disabled={page * 30 >= (data?.total ?? 0)}
                onClick={() => setPage((v) => v + 1)}
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Audit Event Detail Modal */}
      {selectedAudit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qtv-audit-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
        >
          <div className="qtv-sys-card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--sys-border)] pb-2">
              <h4 id="qtv-audit-detail-title" className="qtv-sys-text-primary font-bold text-base">
                Chi tiết sự kiện #{selectedAudit.id}
              </h4>
              <button
                type="button"
                onClick={() => setSelectedAudit(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="text-xs space-y-1.5">
              <div>
                <span className="qtv-sys-text-muted font-semibold">Hành động: </span>
                <span className="qtv-sys-text-primary font-bold">{selectedAudit.action}</span>
              </div>
              <div>
                <span className="qtv-sys-text-muted font-semibold">Người thực hiện: </span>
                <span className="qtv-sys-text-primary break-all">
                  {formatAuditActor(selectedAudit)}
                </span>
              </div>
              <div>
                <span className="qtv-sys-text-muted font-semibold">Đối tượng: </span>
                <span className="qtv-sys-text-primary break-all">{selectedAudit.target_id || '—'}</span>
              </div>
              <div>
                <span className="qtv-sys-text-muted font-semibold">Thời điểm: </span>
                <span className="qtv-sys-text-secondary">{formatDt(selectedAudit.created_at)}</span>
              </div>
            </div>
            <div>
              <p className="qtv-sys-text-muted text-xs font-semibold mb-1">Metadata:</p>
              <pre className="qtv-sys-card-alt rounded-xl p-3 text-xs overflow-x-auto whitespace-pre-wrap break-all">
                {JSON.stringify(selectedAudit.details || {}, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const DELETION_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  new: { label: 'Mới (chờ xử lý)', cls: 'qtv-sys-badge-warn' },
  in_review: { label: 'Đang xem xét', cls: 'qtv-sys-badge-info' },
  rejected: { label: 'Đã từ chối', cls: 'qtv-sys-badge-err' },
  done: { label: 'Đã hoàn tất', cls: 'qtv-sys-badge-ok' },
};

function DeletionRequests() {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<any | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'in_review' | 'rejected'>('in_review');
  const [reviewReason, setReviewReason] = useState('');
  const [reviewErr, setReviewErr] = useState('');

  const debouncedQ = useDebouncedValue(q, 280);

  const loadDeletions = useCallback(async (signal?: AbortSignal) => {
    setBusy(true);
    setError('');
    try {
      const d = await systemDashboardApi.deletionRequests(
        { status: statusFilter, q: debouncedQ.trim(), page, limit: 15 },
        signal
      );
      if (signal?.aborted) return;
      setItems(Array.isArray(d.items) ? d.items : []);
      setTotal(Number(d.total ?? d.items?.length ?? 0));
      setSummary(d.summary ?? {});
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [statusFilter, debouncedQ, page]);

  useEffect(() => {
    const controller = new AbortController();
    void loadDeletions(controller.signal);
    return () => controller.abort();
  }, [loadDeletions]);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    if (reviewReason.trim().length < 5) {
      setReviewErr('Vui lòng nhập lý do tối thiểu 5 ký tự.');
      return;
    }
    setBusy(true);
    setReviewErr('');
    setNotice('');
    try {
      await systemSettingsApi.reviewDeletion(reviewTarget.id, reviewStatus, reviewReason.trim());
      setNotice(`Đã cập nhật trạng thái yêu cầu xóa sang "${reviewStatus === 'in_review' ? 'Đang xem xét' : 'Từ chối'}" và ghi Audit Log.`);
      setReviewTarget(null);
      setReviewReason('');
      await loadDeletions();
    } catch (err) {
      setReviewErr(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="qtv-sys-card-alt rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="qtv-sys-text-primary font-bold text-sm">Quản lý yêu cầu xóa dữ liệu cá nhân</h4>
          <p className="qtv-sys-text-muted text-xs">
            Mới: {summary.new ?? 0} · Đang xem xét: {summary.in_review ?? 0} · Từ chối: {summary.rejected ?? 0} · Hoàn tất: {summary.done ?? 0}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDeletions()}
          disabled={busy}
          className="qtv-sys-btn qtv-sys-card rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer"
        >
          Tải lại
        </button>
      </div>

      <div className="qtv-sys-alert-warning rounded-lg p-2.5 text-xs font-medium">
        Chức năng xóa/ẩn danh tài khoản thực tế (trạng thái <code>done</code>) đang bị khóa theo quy định bảo toàn dữ liệu. Chỉ hỗ trợ theo dõi, chuyển <strong>Đang xem xét</strong> hoặc <strong>Từ chối</strong>.
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Tìm yêu cầu xóa"
          placeholder="Tìm theo email, tên hoặc lý do..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          className="qtv-sys-input rounded-lg px-3 py-1.5 text-xs min-h-[36px] flex-1 min-w-[180px]"
        />
        <select
          aria-label="Lọc trạng thái yêu cầu xóa"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="qtv-sys-input rounded-lg px-3 py-1.5 text-xs min-h-[36px]"
        >
          <option value="">Mọi trạng thái</option>
          <option value="new">Mới</option>
          <option value="in_review">Đang xem xét</option>
          <option value="rejected">Đã từ chối</option>
          <option value="done">Đã hoàn tất</option>
        </select>
      </div>

      {error && <p role="alert" className="qtv-sys-alert-error rounded-lg p-2 text-xs">{error}</p>}
      {notice && <p role="status" className="qtv-sys-alert-success rounded-lg p-2 text-xs">{notice}</p>}

      <div className="space-y-2">
        {items.map((i) => {
          const st = DELETION_STATUS_LABEL[i.status] ?? { label: i.status, cls: 'qtv-sys-badge-neutral' };
          const canReview = i.status === 'new' || i.status === 'in_review';
          return (
            <div key={i.id} className="qtv-sys-card rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="qtv-sys-text-primary font-bold break-all">{i.email || i.account_id}</span>
                  <span className={`${st.cls} rounded-full px-2 py-0.5 text-[11px] font-semibold`}>{st.label}</span>
                </div>
                <div className="qtv-sys-text-muted">
                  Tạo lúc: {formatDt(i.created_at)}
                  {i.handled_by_name || i.handled_by_email
                    ? ` · Người xử lý: ${formatAuditActor({ actor_name: i.handled_by_name, actor_email: i.handled_by_email })}`
                    : ''}
                </div>
                {i.reason && <div className="qtv-sys-text-secondary break-words">Lý do người gửi: {i.reason}</div>}
              </div>
              {canReview && (
                <button
                  type="button"
                  onClick={() => {
                    setReviewTarget(i);
                    setReviewStatus(i.status === 'new' ? 'in_review' : 'rejected');
                    setReviewReason('');
                    setReviewErr('');
                  }}
                  className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold min-h-[34px] cursor-pointer"
                >
                  Xử lý yêu cầu
                </button>
              )}
            </div>
          );
        })}
        {items.length === 0 && <p className="qtv-sys-text-muted text-xs">Không có yêu cầu xóa nào phù hợp.</p>}
      </div>

      {total > 15 && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="qtv-sys-btn qtv-sys-card rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer"
          >
            Trước
          </button>
          <span className="qtv-sys-text-primary font-semibold">Trang {page}</span>
          <button
            type="button"
            disabled={page * 15 >= total}
            onClick={() => setPage((p) => p + 1)}
            className="qtv-sys-btn qtv-sys-card rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer"
          >
            Sau
          </button>
        </div>
      )}

      {reviewTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <form onSubmit={(e) => void submitReview(e)} className="qtv-sys-card rounded-2xl w-full max-w-md p-5 space-y-3">
            <h5 className="qtv-sys-text-primary font-bold text-sm">Xem xét yêu cầu xóa dữ liệu</h5>
            <p className="qtv-sys-text-muted text-xs break-all">Tài khoản: {reviewTarget.email || reviewTarget.account_id}</p>
            <div>
              <label className="qtv-sys-text-secondary text-xs font-semibold block mb-1">Quyết định</label>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as 'in_review' | 'rejected')}
                className="qtv-sys-input w-full rounded-lg px-3 py-2 text-xs"
              >
                <option value="in_review">Chuyển sang Đang xem xét (in_review)</option>
                <option value="rejected">Từ chối yêu cầu (rejected)</option>
              </select>
            </div>
            <div>
              <label className="qtv-sys-text-secondary text-xs font-semibold block mb-1">Lý do xử lý (tối thiểu 5 ký tự)</label>
              <textarea
                rows={3}
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                className="qtv-sys-input w-full rounded-lg p-2.5 text-xs"
                placeholder="Nhập lý do xem xét hoặc từ chối..."
              />
            </div>
            {reviewErr && <p role="alert" className="qtv-sys-alert-error rounded p-2 text-xs">{reviewErr}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Xác nhận
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
