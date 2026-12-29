import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  adminAccountsApi,
  type AdminAccountRow as Account,
  type AdminAccountsSummary,
  type AuditLogRow,
} from '../services/adminApi';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatAuditActor } from '../utils/qtvPhase2Helpers';
import { formatAuditTarget, isAbortError } from '../utils/qtvPhase4Helpers';
import './AdminAccountsReal.css';

type SortField = 'created_at' | 'full_name' | 'email' | 'status' | 'last_login_at';
type SortDir = 'asc' | 'desc';
type PendingAction = 'lock' | 'unlock' | 'disable' | 'force-logout';

const STATUS_LABELS: Record<string, string> = {
  active: 'Hoạt động',
  locked: 'Bị khóa',
  pending: 'Chờ kích hoạt',
  disabled: 'Vô hiệu hóa',
  anonymized: 'Đã ẩn danh',
};

const STATUS_BADGE_CLASS: Record<string, string> = {
  active: 'qtv-badge-active',
  locked: 'qtv-badge-locked',
  pending: 'qtv-badge-pending',
  disabled: 'qtv-badge-disabled',
  anonymized: 'qtv-badge-anonymized',
};

function formatDateTime(value?: string | null): string {
  if (!value) return 'Chưa có';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('vi-VN');
}

export function AdminAccountsReal() {
  const { currentUser } = useApp();
  const [items, setItems] = useState<Account[]>([]);
  const [summary, setSummary] = useState<AdminAccountsSummary | null>(null);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<SortField>('created_at');
  const [direction, setDirection] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [activeQtvCount, setActiveQtvCount] = useState<number | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [notice, setNotice] = useState('');

  const [auditItems, setAuditItems] = useState<AuditLogRow[]>([]);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [auditBusy, setAuditBusy] = useState(false);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'qtnd' | 'qtv'>('qtnd');

  // Detail & Action Modal state
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalBusy, setModalBusy] = useState(false);

  const debouncedSearch = useDebouncedValue(search, 280);
  const hasFilters = Boolean(search.trim() || role || status || sort !== 'created_at' || direction !== 'desc');

  const load = useCallback(async (signal?: AbortSignal) => {
    setBusy(true);
    setError('');
    setPermissionDenied(false);
    setActiveQtvCount(null);
    try {
      const [data, qtvs] = await Promise.all([
        adminAccountsApi.list({ q: debouncedSearch.trim(), role, status, page, limit: 20, sort, direction }, signal),
        adminAccountsApi.list({ role: 'qtv', status: 'active', page: 1, limit: 1 }, signal),
      ]);
      if (signal?.aborted) return;
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(Number(data.total ?? 0));
      setSummary(data.summary ?? null);
      setActiveQtvCount(Number(qtvs.total ?? 0));
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) return;
      const msg = e instanceof Error ? e.message : 'Lỗi tải danh sách tài khoản';
      setError(msg);
      if (/403|không có quyền|forbidden/i.test(msg)) {
        setPermissionDenied(true);
      }
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [debouncedSearch, role, status, page, sort, direction]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function clearFilters() {
    setSearch('');
    setRole('');
    setStatus('');
    setSort('created_at');
    setDirection('desc');
    setPage(1);
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await adminAccountsApi.inviteInternal({
        fullName: inviteName,
        email: inviteEmail,
        role: inviteRole,
      });
      setNotice(result.message || 'Đã gửi lời mời thiết lập tài khoản.');
      setInviteName('');
      setInviteEmail('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể gửi lời mời');
    } finally {
      setBusy(false);
    }
  }

  async function resetLink(a: Account) {
    if (a.status === 'anonymized') return;
    if (!window.confirm(`Gửi email đặt lại mật khẩu đến ${a.email}? QTV không nhận hoặc xem được mật khẩu.`)) return;
    setModalBusy(true);
    setError('');
    setModalError('');
    setNotice('');
    try {
      const result = await adminAccountsApi.sendResetLink(a.id);
      setNotice(result.message || 'Đã gửi liên kết đặt lại mật khẩu.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không thể gửi email';
      if (selectedAccount) setModalError(msg);
      else setError(msg);
    } finally {
      setModalBusy(false);
    }
  }

  async function showAudit() {
    setAuditBusy(true);
    setError('');
    try {
      const result = await adminAccountsApi.recentAudit();
      setAuditItems(Array.isArray(result.items) ? result.items : []);
      setAuditLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải nhật ký quản trị');
    } finally {
      setAuditBusy(false);
    }
  }

  function openDetail(a: Account, initialAction: PendingAction | null = null) {
    setSelectedAccount(a);
    setPendingAction(initialAction);
    setActionReason('');
    setModalError('');
  }

  function canLockOrDisable(a: Account): { allowed: boolean; reason?: string } {
    if (a.status === 'anonymized') return { allowed: false, reason: 'Tài khoản đã ẩn danh' };
    if (a.id === currentUser.id) return { allowed: false, reason: 'Không thể tự khóa/vô hiệu tài khoản đang dùng' };
    if (a.status === 'active' && a.roles.includes('qtv') && (activeQtvCount === null || activeQtvCount <= 1)) {
      return { allowed: false, reason: 'Bảo vệ QTV hoạt động cuối cùng' };
    }
    return { allowed: true };
  }

  async function submitAction(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAccount || !pendingAction) return;

    if (selectedAccount.status === 'anonymized') {
      setModalError('Tài khoản đã ẩn danh, không thể thực hiện thao tác quản trị.');
      return;
    }

    const trimmedReason = actionReason.trim();
    if (pendingAction !== 'force-logout' && (trimmedReason.length < 5 || trimmedReason.length > 500)) {
      setModalError('Vui lòng nhập lý do từ 5 đến 500 ký tự.');
      return;
    }

    setModalBusy(true);
    setModalError('');
    setNotice('');
    try {
      const result = await adminAccountsApi.manage(selectedAccount.id, pendingAction, trimmedReason);
      if (pendingAction === 'force-logout') {
        const count = Number.isInteger(result.revokedSessions) ? result.revokedSessions : null;
        setNotice(
          count === null
            ? 'Đã xử lý buộc đăng xuất tài khoản.'
            : `Đã thu hồi ${count} phiên đăng nhập của ${selectedAccount.email || selectedAccount.full_name}.`
        );
      } else {
        const actionText = { lock: 'khóa', unlock: 'mở khóa', disable: 'vô hiệu hóa' }[pendingAction];
        setNotice(`Đã ${actionText} tài khoản ${selectedAccount.email || selectedAccount.full_name} và ghi audit.`);
      }
      setSelectedAccount(null);
      setPendingAction(null);
      setActionReason('');
      await load();
    } catch (err) {
      // Keep modal open and show exact API error
      setModalError(err instanceof Error ? err.message : 'Thao tác thất bại');
    } finally {
      setModalBusy(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="qtv-accounts-root space-y-5">
      {/* C1. KPI Summary Cards */}
      <section aria-label="Thống kê tài khoản" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Tổng tài khoản', value: summary?.total ?? total, accent: 'border-l-4 border-l-indigo-500' },
          { label: 'Hoạt động', value: summary?.active ?? '—', accent: 'border-l-4 border-l-emerald-500' },
          { label: 'Bị khóa', value: summary?.locked ?? '—', accent: 'border-l-4 border-l-rose-500' },
          { label: 'Chờ kích hoạt', value: summary?.pending ?? '—', accent: 'border-l-4 border-l-amber-500' },
          { label: 'Vô hiệu hóa', value: summary?.disabled ?? '—', accent: 'border-l-4 border-l-slate-500' },
        ].map((kpi) => (
          <div key={kpi.label} className={`qtv-card rounded-xl p-4 ${kpi.accent}`}>
            <p className="qtv-text-muted text-xs font-semibold uppercase tracking-wide">{kpi.label}</p>
            <p className="qtv-text-primary text-2xl font-bold mt-1">{kpi.value}</p>
          </div>
        ))}
      </section>

      {/* Internal Staff Invitation */}
      <form onSubmit={(e) => void invite(e)} className="qtv-card rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h4 className="qtv-text-primary font-bold text-sm">Mời tài khoản nội bộ QTND / QTV qua email</h4>
          <span className="qtv-text-muted text-xs">Liên kết thiết lập mật khẩu có hiệu lực 30 phút</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <input
            required
            minLength={2}
            maxLength={150}
            aria-label="Họ tên nhân sự"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            placeholder="Họ và tên"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
          />
          <input
            required
            type="email"
            aria-label="Email nhân sự"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            placeholder="Email người nhận"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          />
          <select
            aria-label="Vai trò tài khoản mới"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as 'qtnd' | 'qtv')}
          >
            <option value="qtnd">QTND (Quản trị nội dung)</option>
            <option value="qtv">QTV (Quản trị viên)</option>
          </select>
          <button
            disabled={busy}
            className="qtv-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 text-sm min-h-[38px] disabled:opacity-50 cursor-pointer"
          >
            Gửi lời mời
          </button>
        </div>
      </form>

      {/* C2. Search, Filter & Sort Toolbar */}
      <section aria-label="Tìm kiếm và lọc tài khoản" className="qtv-card rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <input
            aria-label="Tìm tài khoản"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px] lg:col-span-2"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo tên, email, số điện thoại..."
          />
          <select
            aria-label="Lọc vai trò"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Mọi vai trò</option>
            <option value="student">Học sinh (student)</option>
            <option value="qtnd">QTND</option>
            <option value="qtv">QTV</option>
          </select>
          <select
            aria-label="Lọc trạng thái"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Mọi trạng thái</option>
            <option value="active">Hoạt động</option>
            <option value="pending">Chờ kích hoạt</option>
            <option value="locked">Bị khóa</option>
            <option value="disabled">Vô hiệu hóa</option>
            <option value="anonymized">Đã ẩn danh</option>
          </select>
          <select
            aria-label="Sắp xếp theo"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortField);
              setPage(1);
            }}
          >
            <option value="created_at">Ngày tạo</option>
            <option value="last_login_at">Đăng nhập gần nhất</option>
            <option value="full_name">Họ tên</option>
            <option value="email">Email</option>
            <option value="status">Trạng thái</option>
          </select>
          <select
            aria-label="Thứ tự sắp xếp"
            className="qtv-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            value={direction}
            onChange={(e) => {
              setDirection(e.target.value as SortDir);
              setPage(1);
            }}
          >
            <option value="desc">Giảm dần</option>
            <option value="asc">Tăng dần</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={busy}
              className="qtv-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1.5 text-sm min-h-[36px] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Đang tải...' : 'Tải lại'}
            </button>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                disabled={busy}
                className="qtv-btn qtv-card-alt hover:opacity-90 rounded-lg px-3 py-1.5 text-sm font-medium min-h-[36px] cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            )}
            <button
              type="button"
              disabled={auditBusy}
              onClick={() => void showAudit()}
              className="qtv-btn qtv-card-alt hover:opacity-90 rounded-lg px-3 py-1.5 text-sm font-medium min-h-[36px] cursor-pointer"
            >
              {auditBusy ? 'Đang tải nhật ký...' : 'Xem Audit Log'}
            </button>
          </div>
          <span className="qtv-text-secondary text-xs font-medium">
            Hiển thị {items.length} / {total} tài khoản (Trang {page}/{totalPages})
          </span>
        </div>
      </section>

      {/* C5. Error, Permission Denied & Success Notifications */}
      {error && (
        <div role="alert" className="qtv-alert-error rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold text-sm">{permissionDenied ? 'Không đủ quyền truy cập' : 'Không thể tải dữ liệu tài khoản'}</p>
            <p className="text-xs mt-0.5">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="qtv-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {notice && (
        <div role="status" className="qtv-alert-success rounded-xl p-3 text-sm font-medium flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs underline cursor-pointer">
            Đóng
          </button>
        </div>
      )}

      {/* C3. Accounts Table (Desktop/Tablet) & Card List (Mobile) */}
      <section aria-label="Danh sách tài khoản" className="qtv-card rounded-xl overflow-hidden">
        {busy && items.length === 0 ? (
          <div className="p-8 text-center qtv-text-secondary text-sm">Đang tải danh sách tài khoản từ PostgreSQL...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="qtv-text-primary font-semibold text-sm">
              {hasFilters ? 'Không tìm thấy tài khoản khớp với bộ lọc hiện tại.' : 'Chưa có tài khoản nào trong hệ thống.'}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="qtv-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="qtv-table-head">
                  <tr>
                    <th className="p-3 font-bold">Tài khoản</th>
                    <th className="p-3 font-bold">Vai trò</th>
                    <th className="p-3 font-bold">Trạng thái</th>
                    <th className="p-3 font-bold">Đăng nhập gần nhất</th>
                    <th className="p-3 font-bold">Ngày tạo</th>
                    <th className="p-3 font-bold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((a) => {
                    const guard = canLockOrDisable(a);
                    const badgeCls = STATUS_BADGE_CLASS[a.status] ?? 'qtv-badge-disabled';
                    return (
                      <tr key={a.id} className="qtv-table-row">
                        <td className="p-3 max-w-[260px]">
                          <div className="qtv-text-primary font-semibold text-sm break-words">{a.full_name}</div>
                          <div className="qtv-text-secondary break-all">{a.email || a.phone || a.id}</div>
                          {a.status === 'locked' && a.lock_reason && (
                            <div className="qtv-text-muted mt-0.5 italic break-words">Lý do khóa: {a.lock_reason}</div>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {a.roles.map((r) => (
                              <span key={r} className="qtv-badge-role rounded px-2 py-0.5 text-[11px] font-semibold">
                                {r}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span className={`${badgeCls} rounded-full px-2.5 py-0.5 text-[11px] font-semibold inline-block`}>
                            {STATUS_LABELS[a.status] ?? a.status}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap qtv-text-secondary">{formatDateTime(a.last_login_at)}</td>
                        <td className="p-3 whitespace-nowrap qtv-text-secondary">{formatDateTime(a.created_at)}</td>
                        <td className="p-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetail(a, null)}
                              className="qtv-btn qtv-card-alt rounded px-2.5 py-1 text-xs font-semibold cursor-pointer"
                            >
                              Chi tiết
                            </button>
                            {a.status !== 'anonymized' && a.status === 'active' && guard.allowed && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openDetail(a, 'lock')}
                                className="qtv-btn rounded bg-rose-700 hover:bg-rose-800 text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                              >
                                Khóa
                              </button>
                            )}
                            {a.status === 'locked' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openDetail(a, 'unlock')}
                                className="qtv-btn rounded bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                              >
                                Mở khóa
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout (< 768px) */}
            <div className="md:hidden divide-y divide-[var(--qtv-border)]">
              {items.map((a) => {
                const badgeCls = STATUS_BADGE_CLASS[a.status] ?? 'qtv-badge-disabled';
                return (
                  <div key={a.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="qtv-text-primary font-bold text-sm break-words">{a.full_name}</div>
                        <div className="qtv-text-secondary text-xs break-all">{a.email || a.phone || a.id}</div>
                      </div>
                      <span className={`${badgeCls} rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0`}>
                        {STATUS_LABELS[a.status] ?? a.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {a.roles.map((r) => (
                        <span key={r} className="qtv-badge-role rounded px-2 py-0.5 text-[11px] font-semibold">
                          {r}
                        </span>
                      ))}
                    </div>
                    <div className="qtv-text-muted text-xs space-y-0.5">
                      <div>Đăng nhập cuối: {formatDateTime(a.last_login_at)}</div>
                      <div>Ngày tạo: {formatDateTime(a.created_at)}</div>
                      {a.status === 'locked' && a.lock_reason && <div>Lý do khóa: {a.lock_reason}</div>}
                    </div>
                    <div className="pt-1 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openDetail(a, null)}
                        className="qtv-btn qtv-card-alt rounded-lg px-3 py-2 text-xs font-semibold min-h-[36px] cursor-pointer"
                      >
                        Chi tiết &amp; Thao tác
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="qtv-text-secondary font-medium">Tổng số kết quả: {total}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="qtv-btn qtv-card-alt rounded-lg px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
          >
            Trước
          </button>
          <span className="qtv-text-primary font-semibold">
            Trang {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={busy || page * 20 >= total}
            onClick={() => setPage((p) => p + 1)}
            className="qtv-btn qtv-card-alt rounded-lg px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
          >
            Sau
          </button>
        </div>
      </div>

      {/* Audit Log Panel */}
      {auditLoaded && (
        <section aria-label="Nhật ký quản trị tài khoản" className="qtv-card rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="qtv-text-primary font-bold text-sm">Nhật ký quản trị tài khoản (100 sự kiện gần nhất)</h4>
            <button
              type="button"
              disabled={auditBusy}
              onClick={() => void showAudit()}
              className="qtv-btn qtv-card-alt rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer"
            >
              Làm mới
            </button>
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="qtv-table-head">
                <tr>
                  <th className="p-2 font-bold">Thời điểm</th>
                  <th className="p-2 font-bold">Thao tác</th>
                  <th className="p-2 font-bold">Người thực hiện</th>
                  <th className="p-2 font-bold">Tài khoản mục tiêu</th>
                  <th className="p-2 font-bold">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {auditItems
                  .filter((e) => e.action.startsWith('ADMIN_ACCOUNT_') || e.action === 'FIRST_QTV_BOOTSTRAP')
                  .map((e) => (
                    <tr key={e.id} className="qtv-table-row">
                      <td className="p-2 whitespace-nowrap qtv-text-secondary">{formatDateTime(e.created_at)}</td>
                      <td className="p-2 font-semibold qtv-text-primary">{e.action}</td>
                      <td className="p-2 break-all qtv-text-secondary">{formatAuditActor(e)}</td>
                      <td className="p-2 break-all qtv-text-secondary" title={e.target_id || undefined}>
                        {formatAuditTarget(e)}
                      </td>
                      <td className="p-2 qtv-text-muted">
                        {String(e.details?.reason ?? '')}
                        {typeof e.details?.revokedSessions === 'number' ? ` • ${e.details.revokedSessions} phiên` : ''}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* C4. Account Detail & Action Modal */}
      {selectedAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qtv-account-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
        >
          <div className="qtv-card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--qtv-border)] pb-3">
              <div>
                <h4 id="qtv-account-modal-title" className="qtv-text-primary font-bold text-base">
                  Chi tiết tài khoản
                </h4>
                <p className="qtv-text-muted text-xs break-all mt-0.5">ID: {selectedAccount.id}</p>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thoại"
                onClick={() => {
                  setSelectedAccount(null);
                  setPendingAction(null);
                  setModalError('');
                }}
                className="qtv-btn qtv-card-alt rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="qtv-card-alt rounded-xl p-3 space-y-2 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="qtv-text-muted font-semibold">Họ tên:</span>
                <span className="qtv-text-primary font-bold">{selectedAccount.full_name}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="qtv-text-muted font-semibold">Email / SĐT:</span>
                <span className="qtv-text-primary break-all">
                  {selectedAccount.email || '—'} {selectedAccount.phone ? ` / ${selectedAccount.phone}` : ''}
                </span>
              </div>
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="qtv-text-muted font-semibold">Trạng thái:</span>
                <span
                  className={`${
                    STATUS_BADGE_CLASS[selectedAccount.status] ?? 'qtv-badge-disabled'
                  } rounded-full px-2.5 py-0.5 text-[11px] font-semibold`}
                >
                  {STATUS_LABELS[selectedAccount.status] ?? selectedAccount.status}
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="qtv-text-muted font-semibold">Vai trò:</span>
                <span className="qtv-text-primary font-semibold">{selectedAccount.roles.join(', ')}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="qtv-text-muted font-semibold">Đăng nhập gần nhất:</span>
                <span className="qtv-text-secondary">{formatDateTime(selectedAccount.last_login_at)}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="qtv-text-muted font-semibold">Ngày tạo:</span>
                <span className="qtv-text-secondary">{formatDateTime(selectedAccount.created_at)}</span>
              </div>
              {selectedAccount.lock_reason && (
                <div className="pt-1 border-t border-[var(--qtv-border)]">
                  <span className="qtv-text-muted font-semibold block">Lý do khóa:</span>
                  <span className="qtv-text-primary break-words">{selectedAccount.lock_reason}</span>
                </div>
              )}
              {selectedAccount.anonymized_at && (
                <div className="pt-1 border-t border-[var(--qtv-border)]">
                  <span className="qtv-text-muted font-semibold block">Thời điểm ẩn danh:</span>
                  <span className="qtv-text-primary">{formatDateTime(selectedAccount.anonymized_at)}</span>
                </div>
              )}
            </div>

            {selectedAccount.status === 'anonymized' ? (
              <div className="qtv-alert-warning rounded-xl p-3 text-xs font-medium">
                Tài khoản này đã được ẩn danh. Theo chính sách bảo mật dữ liệu, mọi thao tác khóa, mở khóa, vô hiệu hóa và thu hồi phiên đều bị vô hiệu.
              </div>
            ) : (
              <>
                {/* Action selector buttons */}
                <div className="flex flex-wrap gap-2">
                  {selectedAccount.status === 'active' && canLockOrDisable(selectedAccount).allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingAction('lock');
                        setModalError('');
                      }}
                      className="qtv-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Khóa tài khoản
                    </button>
                  )}
                  {selectedAccount.status === 'locked' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingAction('unlock');
                        setModalError('');
                      }}
                      className="qtv-btn rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Mở khóa
                    </button>
                  )}
                  {selectedAccount.status !== 'disabled' && canLockOrDisable(selectedAccount).allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingAction('disable');
                        setModalError('');
                      }}
                      className="qtv-btn rounded-lg bg-slate-700 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Vô hiệu hóa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPendingAction('force-logout');
                      setModalError('');
                    }}
                    className="qtv-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Buộc đăng xuất
                  </button>
                  {selectedAccount.email && selectedAccount.status === 'active' && (
                    <button
                      type="button"
                      disabled={modalBusy}
                      onClick={() => void resetLink(selectedAccount)}
                      className="qtv-btn rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Gửi link đặt lại MK
                    </button>
                  )}
                </div>

                {!canLockOrDisable(selectedAccount).allowed && (
                  <p className="qtv-alert-warning rounded-lg p-2.5 text-xs font-medium">
                    {canLockOrDisable(selectedAccount).reason}
                  </p>
                )}

                {pendingAction && (
                  <form onSubmit={(e) => void submitAction(e)} className="qtv-card-alt rounded-xl p-3 space-y-3">
                    <p className="qtv-text-primary text-xs font-bold">
                      Xác nhận thao tác:{' '}
                      {{
                        lock: 'Khóa tài khoản',
                        unlock: 'Mở khóa tài khoản',
                        disable: 'Vô hiệu hóa tài khoản',
                        'force-logout': 'Buộc đăng xuất toàn bộ phiên',
                      }[pendingAction]}
                    </p>
                    {pendingAction !== 'force-logout' ? (
                      <div>
                        <label htmlFor="qtv-action-reason" className="qtv-text-secondary text-xs font-semibold block mb-1">
                          Lý do thực hiện (bắt buộc 5–500 ký tự)
                        </label>
                        <textarea
                          id="qtv-action-reason"
                          rows={3}
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="Nhập lý do rõ ràng để ghi vào Audit Log..."
                          className="qtv-input w-full rounded-lg p-2.5 text-xs"
                        />
                      </div>
                    ) : (
                      <p className="qtv-text-secondary text-xs">
                        Toàn bộ phiên đăng nhập hiện tại sẽ bị thu hồi. Tài khoản và mật khẩu không bị thay đổi.
                      </p>
                    )}

                    {modalError && (
                      <p role="alert" className="qtv-alert-error rounded-lg p-2 text-xs font-medium">
                        {modalError}
                      </p>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={modalBusy}
                        onClick={() => {
                          setPendingAction(null);
                          setModalError('');
                        }}
                        className="qtv-btn qtv-card rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={modalBusy}
                        className="qtv-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {modalBusy ? 'Đang xử lý...' : 'Xác nhận thực hiện'}
                      </button>
                    </div>
                  </form>
                )}

                {!pendingAction && modalError && (
                  <p role="alert" className="qtv-alert-error rounded-lg p-2 text-xs font-medium">
                    {modalError}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
