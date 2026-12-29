import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  adminAccountsApi,
  rbacApi,
  type RbacAssignment as Assignment,
  type RbacPermission as Permission,
  type RbacRole as Role,
  type RbacSummary,
} from '../services/adminApi';
import { useApp } from '../context/AppContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  buildRiskyActionSummary,
  computePermissionDiff,
  isAbortError,
  resolveRbacAccountLookupMode,
  shortenUuid,
} from '../utils/qtvPhase4Helpers';
import './RBACAdminReal.css';

const SYSTEM_ROLES = new Set(['student', 'qtnd', 'qtv']);

const QTV_CORE_PERMISSIONS = [
  'rbac.manage',
  'admin.accounts',
  'system.config',
  'system.audit',
  'system.stats',
  'system.deletions',
  'vip.plans',
  'vip.transactions',
  'vip.revenue',
];

const SYSTEM_ROLE_SOD_FORBIDDEN: Record<string, { prefixes: string[]; exact: string[] }> = {
  qtv: {
    prefixes: ['cms.', 'study.'],
    exact: ['feedback.manage', 'feedback.send', 'ai.self', 'vip.self', 'public.try'],
  },
  qtnd: {
    prefixes: ['admin.', 'rbac.', 'system.', 'vip.', 'study.'],
    exact: ['ai.self', 'public.try'],
  },
  student: {
    prefixes: ['admin.', 'rbac.', 'system.', 'cms.'],
    exact: ['feedback.manage', 'vip.plans', 'vip.transactions', 'vip.revenue'],
  },
};

function isPermissionForbiddenBySod(roleId: string, permissionId: string): boolean {
  const rules = SYSTEM_ROLE_SOD_FORBIDDEN[roleId];
  if (!rules) return false;
  if (rules.exact.includes(permissionId)) return true;
  return rules.prefixes.some((prefix) => permissionId.startsWith(prefix));
}

function RBACAdminContent() {
  const { currentUser } = useApp();
  const lookupMode = resolveRbacAccountLookupMode(currentUser);

  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentsTotal, setAssignmentsTotal] = useState(0);
  const [summary, setSummary] = useState<RbacSummary | null>(null);

  const [selected, setSelected] = useState('qtv');
  const [chosen, setChosen] = useState<string[]>([]);
  const [roleSearch, setRoleSearch] = useState('');

  const [newId, setNewId] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const [assignQuery, setAssignQuery] = useState('');
  const debouncedAssignQuery = useDebouncedValue(assignQuery, 280);
  const [assignRoleFilter, setAssignRoleFilter] = useState('');
  const [assignPage, setAssignPage] = useState(1);

  // Account Autocomplete Picker state (replaces raw 36-char UUID typing)
  const [account, setAccount] = useState('');
  const [selectedAccountLabel, setSelectedAccountLabel] = useState('');
  const [pickerQuery, setPickerQuery] = useState('');
  const debouncedPickerQuery = useDebouncedValue(pickerQuery, 280);
  const [pickerResults, setPickerResults] = useState<
    Array<{ id: string; fullName: string; email: string | null; roles: string[]; status: string }>
  >([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [showManualUuidInput, setShowManualUuidInput] = useState(lookupMode === 'manual_only');
  const [targetRole, setTargetRole] = useState('student');

  // High-Risk Confirmation Modals
  const [permDiffModalOpen, setPermDiffModalOpen] = useState(false);
  const [assignConfirm, setAssignConfirm] = useState<{
    mode: 'replace' | 'grant' | 'revoke';
    accountId: string;
    accountLabel: string;
    targetRole: string;
  } | null>(null);

  const [effectiveModal, setEffectiveModal] = useState<{
    accountId: string;
    label: string;
    roles: string[];
    permissions: string[];
  } | null>(null);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const data = await rbacApi.overview(
      {
        q: debouncedAssignQuery.trim(),
        role: assignRoleFilter,
        page: assignPage,
        limit: 20,
      },
      signal
    );
    if (signal?.aborted) return;
    if (!Array.isArray(data?.roles) || !Array.isArray(data?.permissions) || !Array.isArray(data?.assignments)) {
      throw new Error('API RBAC trả dữ liệu không đúng cấu trúc.');
    }
    const safeRoles: Role[] = data.roles.map((r: Role) => ({
      ...r,
      permissions: Array.isArray(r.permissions) ? r.permissions : [],
    }));
    setRoles(safeRoles);
    setPermissions(data.permissions);
    setAssignments(data.assignments);
    setAssignmentsTotal(Number(data.assignmentsTotal ?? data.assignments.length));
    setSummary(data.summary ?? null);
    setLoadError('');
  }, [debouncedAssignQuery, assignRoleFilter, assignPage]);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch((e) => {
      if (isAbortError(e) || controller.signal.aborted) return;
      setLoadError(e instanceof Error ? e.message : String(e));
    });
    return () => controller.abort();
  }, [refresh]);

  // Autocomplete account search (respects admin.accounts vs rbac.manage with Debounce + AbortController)
  useEffect(() => {
    if (!pickerOpen || lookupMode === 'manual_only') {
      return;
    }
    const controller = new AbortController();
    setPickerLoading(true);
    const q = debouncedPickerQuery.trim();

    const searchPromise =
      lookupMode === 'accounts_api'
        ? adminAccountsApi
            .list({ q, page: 1, limit: 8 }, controller.signal)
            .then((res) =>
              (Array.isArray(res.items) ? res.items : []).map((a) => ({
                id: a.id,
                fullName: a.full_name,
                email: a.email,
                roles: Array.isArray(a.roles) ? a.roles : [],
                status: a.status,
              }))
            )
        : rbacApi.overview({ q, page: 1, limit: 12 }, controller.signal).then((res) => {
            const byId = new Map<
              string,
              { id: string; fullName: string; email: string | null; roles: string[]; status: string }
            >();
            for (const row of Array.isArray(res.assignments) ? res.assignments : []) {
              const prev = byId.get(row.account_id);
              if (prev) {
                if (!prev.roles.includes(row.role_id)) prev.roles.push(row.role_id);
              } else {
                byId.set(row.account_id, {
                  id: row.account_id,
                  fullName: row.full_name,
                  email: row.email,
                  roles: [row.role_id],
                  status: row.status,
                });
              }
            }
            return Array.from(byId.values()).slice(0, 8);
          });

    void searchPromise
      .then((rows) => {
        if (!controller.signal.aborted) setPickerResults(rows);
      })
      .catch((e) => {
        if (!isAbortError(e) && !controller.signal.aborted) setPickerResults([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPickerLoading(false);
      });

    return () => controller.abort();
  }, [pickerOpen, lookupMode, debouncedPickerQuery]);

  useEffect(() => {
    const found = roles.find((r) => r.id === selected);
    setChosen(found?.permissions || []);
    setEditDesc(found?.description || '');
  }, [selected, roles]);

  async function run(f: () => Promise<unknown>, successMessage = 'Đã lưu thay đổi RBAC và ghi Audit Log.') {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await f();
      await refresh();
      setNotice(successMessage);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function inspectEffective(accountId: string, label: string) {
    setBusy(true);
    setError('');
    try {
      const res = await rbacApi.effectivePermissions(accountId);
      setEffectiveModal({
        accountId,
        label,
        roles: res.roles ?? [],
        permissions: res.effectivePermissions ?? res.permissions ?? [],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải quyền hiệu lực');
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <div className="qtv-rbac-root">
        <div role="alert" className="qtv-rbac-alert-error rounded-xl p-5 space-y-3">
          <h3 className="font-bold text-base">Không tải được Vai trò &amp; Quyền</h3>
          <p className="text-sm">{loadError}</p>
          <button
            type="button"
            className="qtv-rbac-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-4 py-2 text-sm font-semibold cursor-pointer"
            onClick={() => refresh().catch((e) => setLoadError(e instanceof Error ? e.message : String(e)))}
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  const chosenRole = roles.find((r) => r.id === selected);
  const permMap = useMemo(() => new Map(permissions.map((p) => [p.id, p])), [permissions]);
  const permDiff = useMemo(
    () => computePermissionDiff(chosenRole?.permissions || [], chosen),
    [chosenRole, chosen]
  );
  const filteredRoles = roles.filter((r) => {
    const kw = roleSearch.trim().toLowerCase();
    return !kw || r.id.toLowerCase().includes(kw) || r.description.toLowerCase().includes(kw);
  });
  const modules = Array.from(new Set(permissions.map((p) => p.module)));
  const totalAssignPages = Math.max(1, Math.ceil(assignmentsTotal / 20));
  const resolvedAccountLabel = selectedAccountLabel || (account.trim() ? shortenUuid(account.trim()) : '');

  return (
    <div className="qtv-rbac-root space-y-5">
      {/* D1. RBAC Summary Cards */}
      <section aria-label="Tổng quan RBAC" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Tổng vai trò', value: summary?.totalRoles ?? roles.length },
          { label: 'Vai trò hệ thống', value: summary?.systemRoles ?? roles.filter((r) => r.is_system).length },
          { label: 'Vai trò tùy chỉnh', value: summary?.customRoles ?? roles.filter((r) => !r.is_system).length },
          { label: 'Tổng quyền RBAC', value: summary?.totalPermissions ?? permissions.length },
          { label: 'Tài khoản có phân quyền', value: summary?.assignedAccounts ?? '—' },
        ].map((card) => (
          <div key={card.label} className="qtv-rbac-card rounded-xl p-4 border-l-4 border-l-indigo-500">
            <p className="qtv-rbac-text-muted text-xs font-semibold uppercase tracking-wide">{card.label}</p>
            <p className="qtv-rbac-text-primary text-2xl font-bold mt-1">{card.value}</p>
          </div>
        ))}
      </section>

      {error && (
        <div role="alert" className="qtv-rbac-alert-error rounded-xl p-3 text-sm font-medium flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs underline cursor-pointer">
            Đóng
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="qtv-rbac-alert-success rounded-xl p-3 text-sm font-medium flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs underline cursor-pointer">
            Đóng
          </button>
        </div>
      )}

      {/* D2. Role Management */}
      <section aria-label="Quản lý vai trò" className="qtv-rbac-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="qtv-rbac-text-primary font-bold text-base">1. Danh sách vai trò &amp; tạo vai trò tùy chỉnh</h3>
          <input
            aria-label="Tìm kiếm vai trò"
            placeholder="Tìm vai trò..."
            value={roleSearch}
            onChange={(e) => setRoleSearch(e.target.value)}
            className="qtv-rbac-input rounded-lg px-3 py-1.5 text-sm min-h-[36px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredRoles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelected(r.id)}
              className={`qtv-rbac-btn rounded-xl p-3 text-left transition cursor-pointer ${
                selected === r.id ? 'qtv-rbac-role-chip-selected' : 'qtv-rbac-role-chip'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="qtv-rbac-text-primary font-bold text-sm">{r.id}</span>
                <span className={`${r.is_system ? 'qtv-rbac-badge-system' : 'qtv-rbac-badge-custom'} rounded-full px-2 py-0.5 text-[11px] font-semibold`}>
                  {r.is_system ? 'Hệ thống 🔒' : 'Tùy chỉnh'}
                </span>
              </div>
              <p className="qtv-rbac-text-secondary text-xs mt-1 line-clamp-2">{r.description}</p>
              <p className="qtv-rbac-text-muted text-[11px] mt-1">
                {r.account_count} tài khoản · {r.permissions.length} quyền
              </p>
            </button>
          ))}
        </div>

        <div className="qtv-rbac-card-alt rounded-xl p-3 space-y-2">
          <p className="qtv-rbac-text-secondary text-xs font-bold">Tạo vai trò mới (không được trùng tên hệ thống hoặc tên bảo lưu)</p>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Mã vai trò mới"
              placeholder="Mã vai trò (vd: content_reviewer)"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              className="qtv-rbac-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            />
            <input
              aria-label="Mô tả vai trò"
              placeholder="Mô tả vai trò"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="qtv-rbac-input rounded-lg px-3 py-2 text-sm min-h-[38px] flex-1 min-w-[200px]"
            />
            <button
              type="button"
              disabled={busy}
              className="qtv-rbac-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
              onClick={() =>
                void run(async () => {
                  await rbacApi.createRole(newId, newDesc);
                  setNewId('');
                  setNewDesc('');
                }, 'Đã tạo vai trò mới.')
              }
            >
              Tạo vai trò
            </button>
          </div>
        </div>

        {chosenRole && !chosenRole.is_system && (
          <div className="qtv-rbac-card-alt rounded-xl p-3 flex flex-wrap items-center gap-2">
            <input
              aria-label="Cập nhật mô tả vai trò"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="qtv-rbac-input rounded-lg px-3 py-1.5 text-sm min-h-[36px] flex-1 min-w-[200px]"
            />
            <button
              type="button"
              disabled={busy}
              className="qtv-rbac-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-sm font-semibold min-h-[36px] disabled:opacity-50 cursor-pointer"
              onClick={() => void run(() => rbacApi.updateRole(selected, editDesc), 'Đã cập nhật mô tả vai trò.')}
            >
              Sửa mô tả
            </button>
            <button
              type="button"
              disabled={busy}
              className="qtv-rbac-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-3 py-1.5 text-sm font-semibold min-h-[36px] disabled:opacity-50 cursor-pointer"
              onClick={() => {
                if (window.confirm(`Xác nhận xóa vai trò "${selected}"?`)) {
                  void run(() => rbacApi.deleteRole(selected), `Đã xóa vai trò ${selected}.`);
                }
              }}
            >
              Xóa vai trò
            </button>
          </div>
        )}
      </section>

      {/* D3. Permissions Matrix */}
      <section aria-label="Quản lý quyền của vai trò" className="qtv-rbac-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="qtv-rbac-text-primary font-bold text-base">
              2. Tập quyền của vai trò: <span className="underline">{selected}</span>
            </h3>
            <p className="qtv-rbac-text-muted text-xs mt-0.5">
              Dữ liệu quyền lấy từ PostgreSQL. Quyền chỉ có hiệu lực sau khi backend xác nhận và ghi Audit Log.
            </p>
          </div>
          <span className="qtv-rbac-badge-perm rounded-full px-3 py-1 text-xs font-semibold">
            Đã chọn: {chosen.length} / {permissions.length} quyền
          </span>
        </div>

        {selected === 'qtv' && (
          <div className="qtv-rbac-alert-info rounded-xl p-3 text-xs font-medium">
            Vai trò hệ thống <strong>qtv</strong> bắt buộc giữ đủ 9 quyền lõi ({QTV_CORE_PERMISSIONS.join(', ')}) và không được gán quyền biên tập/học tập theo nguyên tắc tách bạch vai trò (SoD).
          </div>
        )}
        {(selected === 'qtnd' || selected === 'student') && (
          <div className="qtv-rbac-alert-info rounded-xl p-3 text-xs font-medium">
            Vai trò hệ thống <strong>{selected}</strong> áp dụng rào chắn tách bạch vai trò (SoD): các quyền quản trị hệ thống/tài chính hoặc chéo miền đã được khóa để chống leo thang đặc quyền.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {modules.map((m) => (
            <div key={m} className="qtv-rbac-card-alt rounded-xl p-3 space-y-2">
              <h4 className="qtv-rbac-text-primary text-xs font-bold uppercase tracking-wide border-b border-[var(--rbac-border)] pb-1.5">
                {m}
              </h4>
              <div className="space-y-1.5">
                {permissions
                  .filter((p) => p.module === m)
                  .map((p) => {
                    const isCoreLocked = selected === 'qtv' && QTV_CORE_PERMISSIONS.includes(p.id);
                    const isSodForbidden = isPermissionForbiddenBySod(selected, p.id);
                    const checked = chosen.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        title={
                          isSodForbidden
                            ? `Quyền ${p.id} bị cấm trên vai trò hệ thống ${selected} theo nguyên tắc SoD`
                            : undefined
                        }
                        className={`flex items-start gap-2.5 text-xs py-1 ${isSodForbidden ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          className="qtv-rbac-checkbox mt-0.5 shrink-0"
                          checked={checked}
                          disabled={busy || isCoreLocked || isSodForbidden}
                          onChange={(e) =>
                            setChosen((prev) =>
                              e.target.checked ? Array.from(new Set([...prev, p.id])) : prev.filter((x) => x !== p.id)
                            )
                          }
                        />
                        <span className="qtv-rbac-text-primary leading-snug">
                          <span className="font-semibold">{p.description}</span>{' '}
                          <code className="qtv-rbac-text-muted text-[11px]">({p.id})</code>
                          {isCoreLocked && <span className="ml-1 text-[11px] font-semibold">[Bắt buộc]</span>}
                          {isSodForbidden && <span className="ml-1 text-[11px] font-semibold text-amber-400">[Cấm SoD]</span>}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy || !chosenRole || !permDiff.hasChanges}
            className="qtv-rbac-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
            onClick={() => setPermDiffModalOpen(true)}
          >
            {busy ? 'Đang lưu...' : 'Xem Diff & Lưu tập quyền'}
          </button>
          {permDiff.hasChanges ? (
            <span className="text-xs font-semibold text-amber-400">
              Thay đổi chờ lưu: +{permDiff.added.length} thêm · -{permDiff.removed.length} gỡ
            </span>
          ) : (
            <span className="qtv-rbac-text-muted text-xs">Chưa có thay đổi quyền so với máy chủ.</span>
          )}
        </div>
      </section>

      {/* D4. Role Assignments with Smart Account Picker */}
      <section aria-label="Gán và thu hồi vai trò tài khoản" className="qtv-rbac-card rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="qtv-rbac-text-primary font-bold text-base">3. Chuyển đổi / gán / thu hồi vai trò tài khoản</h3>
          <p className="qtv-rbac-text-muted text-xs mt-0.5">
            Dùng <strong>Chuyển vai trò (Replace)</strong> để chuyển đổi sạch giữa các vai trò hệ thống (student ↔ qtnd ↔ qtv) mà không gây xung đột SoD. Dùng <strong>Gán / Gỡ vai trò</strong> cho vai trò tùy chỉnh.
          </p>
        </div>

        <div className="space-y-3">
          {lookupMode !== 'manual_only' && (
            <div className="relative">
              <label className="qtv-rbac-text-secondary text-xs font-semibold block mb-1">
                Tìm chọn tài khoản theo Họ tên hoặc Email
              </label>
              <input
                aria-label="Tìm chọn tài khoản theo họ tên hoặc email"
                value={pickerQuery}
                onFocus={() => setPickerOpen(true)}
                onChange={(e) => {
                  setPickerQuery(e.target.value);
                  setPickerOpen(true);
                }}
                placeholder="Nhập họ tên hoặc email để tìm nhanh tài khoản..."
                className="qtv-rbac-input w-full rounded-lg px-3 py-2 text-sm min-h-[38px]"
              />
              {pickerOpen && (
                <div className="qtv-rbac-card rounded-xl border border-[var(--rbac-border)] shadow-xl mt-1 p-2 space-y-1 max-h-56 overflow-y-auto z-30">
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] qtv-rbac-text-muted border-b border-[var(--rbac-border)]">
                    <span>
                      {pickerLoading
                        ? 'Đang tìm tài khoản...'
                        : `Gợi ý tài khoản (${pickerResults.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPickerOpen(false)}
                      className="underline cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                  {!pickerLoading && pickerResults.length === 0 && (
                    <p className="px-2 py-2 text-xs qtv-rbac-text-muted">Không tìm thấy tài khoản khớp từ khóa.</p>
                  )}
                  {pickerResults.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        setAccount(acc.id);
                        setSelectedAccountLabel(acc.email ? `${acc.fullName} (${acc.email})` : acc.fullName);
                        setPickerQuery('');
                        setPickerOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-indigo-500/15 transition flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="qtv-rbac-text-primary font-semibold truncate">{acc.fullName}</div>
                        <div className="qtv-rbac-text-muted truncate">
                          {acc.email || shortenUuid(acc.id)} · {acc.status}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1 shrink-0">
                        {acc.roles.map((r) => (
                          <span key={r} className="qtv-rbac-badge-custom rounded px-1.5 py-0.5 text-[10px] font-semibold">
                            {r}
                          </span>
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {account.trim() && (
            <div className="qtv-rbac-card-alt rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="qtv-rbac-text-muted">Tài khoản đang chọn: </span>
                <strong className="qtv-rbac-text-primary">{resolvedAccountLabel}</strong>{' '}
                <code className="qtv-rbac-text-muted text-[11px]">({shortenUuid(account.trim())})</code>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAccount('');
                  setSelectedAccountLabel('');
                }}
                className="text-xs underline qtv-rbac-text-secondary cursor-pointer"
              >
                Bỏ chọn
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {showManualUuidInput ? (
              <input
                aria-label="UUID tài khoản"
                value={account}
                onChange={(e) => {
                  setAccount(e.target.value);
                  setSelectedAccountLabel('');
                }}
                placeholder="Dán UUID tài khoản (dự phòng)"
                className="qtv-rbac-input rounded-lg px-3 py-2 text-sm min-h-[38px] flex-1 min-w-[220px]"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowManualUuidInput(true)}
                className="text-xs underline qtv-rbac-text-muted cursor-pointer"
              >
                Nhập trực tiếp UUID dự phòng
              </button>
            )}
            <select
              aria-label="Chọn vai trò gán/gỡ"
              className="qtv-rbac-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id}{r.is_system ? ' (Hệ thống)' : ' (Tùy chỉnh)'}
                </option>
              ))}
            </select>
            {SYSTEM_ROLES.has(targetRole) && (
              <button
                type="button"
                disabled={busy || !account.trim()}
                className="qtv-rbac-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
                onClick={() =>
                  setAssignConfirm({
                    mode: 'replace',
                    accountId: account.trim(),
                    accountLabel: resolvedAccountLabel,
                    targetRole,
                  })
                }
              >
                Chuyển vai trò (Replace)
              </button>
            )}
            {!SYSTEM_ROLES.has(targetRole) && (
              <button
                type="button"
                disabled={busy || !account.trim()}
                className="qtv-rbac-btn rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-sm font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
                onClick={() =>
                  setAssignConfirm({
                    mode: 'grant',
                    accountId: account.trim(),
                    accountLabel: resolvedAccountLabel,
                    targetRole,
                  })
                }
              >
                Gán vai trò
              </button>
            )}
            <button
              type="button"
              disabled={busy || !account.trim()}
              className="qtv-rbac-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-4 py-2 text-sm font-semibold min-h-[38px] disabled:opacity-50 cursor-pointer"
              onClick={() =>
                setAssignConfirm({
                  mode: 'revoke',
                  accountId: account.trim(),
                  accountLabel: resolvedAccountLabel,
                  targetRole,
                })
              }
            >
              Gỡ vai trò
            </button>
          </div>
        </div>

        {/* Assignment Search & Filter */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--rbac-border)]">
          <input
            aria-label="Tìm phân quyền theo email hoặc tên"
            placeholder="Tìm theo email, họ tên hoặc UUID..."
            value={assignQuery}
            onChange={(e) => {
              setAssignQuery(e.target.value);
              setAssignPage(1);
            }}
            className="qtv-rbac-input rounded-lg px-3 py-1.5 text-sm min-h-[36px] flex-1 min-w-[200px]"
          />
          <select
            aria-label="Lọc phân quyền theo vai trò"
            value={assignRoleFilter}
            onChange={(e) => {
              setAssignRoleFilter(e.target.value);
              setAssignPage(1);
            }}
            className="qtv-rbac-input rounded-lg px-3 py-1.5 text-sm min-h-[36px]"
          >
            <option value="">Mọi vai trò</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id}
              </option>
            ))}
          </select>
        </div>

        {/* Desktop & Tablet Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="qtv-rbac-card-alt border-b border-[var(--rbac-border)]">
              <tr>
                <th className="p-2.5 font-bold">Tài khoản</th>
                <th className="p-2.5 font-bold">Vai trò</th>
                <th className="p-2.5 font-bold">Trạng thái</th>
                <th className="p-2.5 font-bold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a, idx) => (
                <tr key={`${a.account_id}-${a.role_id}-${idx}`} className="border-b border-[var(--rbac-border)]">
                  <td className="p-2.5">
                    <div className="qtv-rbac-text-primary font-semibold">{a.full_name}</div>
                    <div className="qtv-rbac-text-muted break-all">{a.email || a.account_id}</div>
                  </td>
                  <td className="p-2.5">
                    <span className="qtv-rbac-badge-custom rounded px-2 py-0.5 text-[11px] font-semibold">
                      {a.role_id}
                    </span>
                  </td>
                  <td className="p-2.5 qtv-rbac-text-secondary">{a.status}</td>
                  <td className="p-2.5 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        className="qtv-rbac-btn qtv-rbac-card-alt rounded px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        onClick={() => {
                          setAccount(a.account_id);
                          setSelectedAccountLabel(a.email ? `${a.full_name} (${a.email})` : a.full_name);
                          setTargetRole(a.role_id);
                        }}
                      >
                        Chọn
                      </button>
                      <button
                        type="button"
                        className="qtv-rbac-btn rounded bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        onClick={() => void inspectEffective(a.account_id, a.email || a.full_name)}
                      >
                        Quyền hiệu lực
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {assignments.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-4 text-center qtv-rbac-text-muted">
                    Không có bản ghi phân quyền phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View (< 768px) — No horizontal overflow */}
        <div className="md:hidden space-y-2.5">
          {assignments.map((a, idx) => (
            <div key={`m-${a.account_id}-${a.role_id}-${idx}`} className="qtv-rbac-card-alt rounded-xl p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="qtv-rbac-text-primary font-bold text-sm break-words">{a.full_name}</div>
                  <div className="qtv-rbac-text-muted text-xs break-all">{a.email || a.account_id}</div>
                </div>
                <span className="qtv-rbac-badge-custom rounded px-2 py-0.5 text-[11px] font-semibold shrink-0">
                  {a.role_id}
                </span>
              </div>
              <div className="qtv-rbac-text-secondary text-xs">
                Trạng thái: <span className="font-semibold">{a.status}</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  className="qtv-rbac-btn qtv-rbac-card rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] cursor-pointer"
                  onClick={() => {
                    setAccount(a.account_id);
                    setSelectedAccountLabel(a.email ? `${a.full_name} (${a.email})` : a.full_name);
                    setTargetRole(a.role_id);
                  }}
                >
                  Chọn
                </button>
                <button
                  type="button"
                  className="qtv-rbac-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold min-h-[36px] cursor-pointer"
                  onClick={() => void inspectEffective(a.account_id, a.email || a.full_name)}
                >
                  Quyền hiệu lực
                </button>
              </div>
            </div>
          ))}
          {assignments.length === 0 && (
            <div className="qtv-rbac-card-alt rounded-xl p-4 text-center text-xs qtv-rbac-text-muted">
              Không có bản ghi phân quyền phù hợp.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="qtv-rbac-text-secondary">Tổng phân quyền: {assignmentsTotal}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy || assignPage <= 1}
              onClick={() => setAssignPage((p) => p - 1)}
              className="qtv-rbac-btn qtv-rbac-card-alt rounded px-3 py-1 font-semibold disabled:opacity-40 cursor-pointer"
            >
              Trước
            </button>
            <span className="qtv-rbac-text-primary font-semibold">
              Trang {assignPage} / {totalAssignPages}
            </span>
            <button
              type="button"
              disabled={busy || assignPage >= totalAssignPages}
              onClick={() => setAssignPage((p) => p + 1)}
              className="qtv-rbac-btn qtv-rbac-card-alt rounded px-3 py-1 font-semibold disabled:opacity-40 cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      </section>

      {/* Confirmation Modal #1: RBAC Role Permissions Diff */}
      {permDiffModalOpen && chosenRole && (() => {
        const summaryCopy = buildRiskyActionSummary({
          type: 'rbac_permissions',
          roleId: selected,
          addedCount: permDiff.added.length,
          removedCount: permDiff.removed.length,
          affectedAccounts: chosenRole.account_count,
        });
        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
            <div className="qtv-rbac-card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--rbac-border)] pb-3">
                <h4 className="qtv-rbac-text-primary font-bold text-base">{summaryCopy.title}</h4>
                <button
                  type="button"
                  onClick={() => setPermDiffModalOpen(false)}
                  className="qtv-rbac-btn qtv-rbac-card-alt rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="qtv-rbac-alert-info rounded-xl p-3 text-xs leading-relaxed">{summaryCopy.warning}</div>

              {permDiff.added.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-emerald-400">+ Quyền được thêm ({permDiff.added.length}):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {permDiff.added.map((pid) => (
                      <span key={pid} className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-2 py-1 text-[11px] font-semibold">
                        + {permMap.get(pid)?.description ? `${permMap.get(pid)?.description} (${pid})` : pid}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {permDiff.removed.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-rose-400">- Quyền bị gỡ ({permDiff.removed.length}):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {permDiff.removed.map((pid) => (
                      <span key={pid} className="rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 px-2 py-1 text-[11px] font-semibold">
                        - {permMap.get(pid)?.description ? `${permMap.get(pid)?.description} (${pid})` : pid}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--rbac-border)]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPermDiffModalOpen(false)}
                  className="qtv-rbac-btn qtv-rbac-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setPermDiffModalOpen(false);
                    await run(
                      () => rbacApi.setPermissions(selected, chosen),
                      `Đã cập nhật tập quyền cho vai trò ${selected} (+${permDiff.added.length} / -${permDiff.removed.length}).`
                    );
                  }}
                  className="qtv-rbac-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {summaryCopy.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Confirmation Modal #2: Account Role Replace / Grant / Revoke */}
      {assignConfirm && (() => {
        const summaryCopy = buildRiskyActionSummary({
          type: 'rbac_assignment',
          mode: assignConfirm.mode,
          targetRole: assignConfirm.targetRole,
          accountLabel: assignConfirm.accountLabel,
        });
        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="qtv-rbac-card rounded-2xl w-full max-w-md p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--rbac-border)] pb-3">
                <h4 className="qtv-rbac-text-primary font-bold text-base">{summaryCopy.title}</h4>
                <button
                  type="button"
                  onClick={() => setAssignConfirm(null)}
                  className="qtv-rbac-btn qtv-rbac-card-alt rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 p-3 text-xs leading-relaxed">
                {summaryCopy.warning}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--rbac-border)]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAssignConfirm(null)}
                  className="qtv-rbac-btn qtv-rbac-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const pending = assignConfirm;
                    setAssignConfirm(null);
                    const successMsg =
                      pending.mode === 'replace'
                        ? `Đã chuyển vai trò hệ thống sang ${pending.targetRole} và thu hồi phiên cũ.`
                        : pending.mode === 'grant'
                          ? `Đã gán vai trò ${pending.targetRole} và thu hồi phiên cũ.`
                          : `Đã gỡ vai trò ${pending.targetRole} và thu hồi phiên cũ.`;
                    await run(
                      () => rbacApi.changeAssignment(pending.accountId, pending.targetRole, pending.mode),
                      successMsg
                    );
                  }}
                  className={`qtv-rbac-btn rounded-lg text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                    assignConfirm.mode === 'revoke'
                      ? 'bg-rose-700 hover:bg-rose-800'
                      : assignConfirm.mode === 'grant'
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {summaryCopy.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* D5. Effective Permissions Modal */}
      {effectiveModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qtv-effective-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
        >
          <div className="qtv-rbac-card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--rbac-border)] pb-3">
              <div>
                <h4 id="qtv-effective-modal-title" className="qtv-rbac-text-primary font-bold text-base">
                  Quyền hiệu lực thực tế
                </h4>
                <p className="qtv-rbac-text-muted text-xs break-all mt-0.5">{effectiveModal.label}</p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setEffectiveModal(null)}
                className="qtv-rbac-btn qtv-rbac-card-alt rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="qtv-rbac-alert-info rounded-xl p-3 text-xs">
              Hệ thống RBAC kế thừa toàn bộ quyền hiệu lực từ các vai trò được gán (không có quyền gán trực tiếp cấp tài khoản).
            </div>

            <div className="space-y-2">
              <p className="qtv-rbac-text-secondary text-xs font-bold">Vai trò hiện tại:</p>
              <div className="flex flex-wrap gap-1.5">
                {effectiveModal.roles.map((r) => (
                  <span key={r} className="qtv-rbac-badge-custom rounded-full px-2.5 py-0.5 text-xs font-semibold">
                    {r}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="qtv-rbac-text-secondary text-xs font-bold">
                Quyền hiệu lực ({effectiveModal.permissions.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {effectiveModal.permissions.map((p) => (
                  <span key={p} className="qtv-rbac-badge-perm rounded px-2 py-0.5 text-[11px] font-semibold">
                    {p}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

class RBACScreenBoundary extends React.Component<{ children: React.ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message || 'Lỗi React không xác định' };
  }
  componentDidCatch(error: Error) {
    console.error('RBAC UI render error', error);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="qtv-rbac-root">
          <div role="alert" className="qtv-rbac-alert-error rounded-xl p-5 space-y-2">
            <b>Lỗi hiển thị Vai trò &amp; Quyền</b>
            <p className="text-sm">{this.state.error}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function RBACAdminReal() {
  return (
    <RBACScreenBoundary>
      <RBACAdminContent />
    </RBACScreenBoundary>
  );
}
