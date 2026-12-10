import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Lock, Search, ShieldAlert, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import {
  adminAccountsApi,
  rbacApi,
  type AdminAccountRow,
  type RbacAssignment as Assignment,
  type RbacPermission as Permission,
  type RbacRole as Role,
} from '../services/adminApi';

const ROLE_DISPLAY_LABELS: Record<string, string> = {
  student: 'hoc_sinh / Học sinh (student)',
  qtnd: 'qtnd / Quản trị nội dung',
  qtv: 'qtv / Quản trị viên',
};

const SENSITIVE_PERMISSIONS = new Set([
  'admin.accounts',
  'rbac.manage',
  'system.config',
  'system.audit',
  'system.deletions',
  'vip.plans',
  'vip.transactions',
  'vip.revenue',
]);

const QTV_CORE_PERMISSIONS = new Set([
  'rbac.manage',
  'admin.accounts',
  'system.config',
  'system.audit',
  'system.stats',
  'system.deletions',
  'vip.plans',
  'vip.transactions',
  'vip.revenue',
]);

type ActionCategory = 'all' | 'read' | 'content' | 'admin';

function classifyPermissionCategory(p: Permission): Exclude<ActionCategory, 'all'> {
  if (SENSITIVE_PERMISSIONS.has(p.id) || ['ADMIN', 'RBAC', 'SYSTEM', 'VIP'].includes(p.module) && p.id !== 'vip.self') {
    return 'admin';
  }
  if (['CMS', 'FEEDBACK'].includes(p.module) && p.id !== 'feedback.send') {
    return 'content';
  }
  return 'read';
}

function formatActionLabel(p: Permission): string {
  const cat = classifyPermissionCategory(p);
  if (cat === 'admin') return 'Quản trị';
  if (cat === 'content') return 'Biên soạn / Duyệt';
  return 'Truy cập / Xem';
}

type ConfirmModalState =
  | { type: 'delete-role'; roleId: string }
  | { type: 'revoke-role'; accountId: string; roleId: string }
  | null;

function RBACAdminContent() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selected, setSelected] = useState('qtv');
  const [chosen, setChosen] = useState<string[]>([]);
  const [newId, setNewId] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState<ActionCategory>('all');
  const [permQuery, setPermQuery] = useState('');

  const [account, setAccount] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [accountResults, setAccountResults] = useState<AdminAccountRow[]>([]);
  const [searchingAccounts, setSearchingAccounts] = useState(false);
  const [targetRole, setTargetRole] = useState('student');
  const [effectivePerms, setEffectivePerms] = useState<{ accountId: string; permissions: string[] } | null>(null);

  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>(null);

  const refresh = useCallback(async () => {
    const data = await rbacApi.overview();
    if (!Array.isArray(data?.roles) || !Array.isArray(data?.permissions) || !Array.isArray(data?.assignments)) {
      throw new Error('API RBAC trả dữ liệu không đúng cấu trúc. Kiểm tra backend /api/admin/rbac, quyền QTV và Console/Network.');
    }
    const safeRoles: Role[] = data.roles.map((r: Role) => ({
      ...r,
      permissions: Array.isArray(r.permissions) ? r.permissions : [],
    }));
    setRoles(safeRoles);
    setPermissions(data.permissions);
    setAssignments(data.assignments);
    const activeRole = safeRoles.find((r) => r.id === selected) || safeRoles[0];
    if (activeRole) {
      if (!safeRoles.some((r) => r.id === selected)) {
        setSelected(activeRole.id);
      }
      setChosen(activeRole.permissions);
      setEditDesc(activeRole.description || '');
    }
    setLoadError('');
  }, [selected]);

  useEffect(() => {
    refresh().catch((e) => setLoadError(e instanceof Error ? e.message : String(e)));
  }, [refresh]);

  useEffect(() => {
    const r = roles.find((item) => item.id === selected);
    setChosen(r?.permissions || []);
    setEditDesc(r?.description || '');
  }, [selected, roles]);

  const searchAccounts = useCallback(async (q: string) => {
    setSearchingAccounts(true);
    try {
      const res = await adminAccountsApi.list({ q: q.trim(), page: 1, limit: 10 });
      setAccountResults(Array.isArray(res.items) ? res.items : []);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Không thể tìm danh sách tài khoản');
    } finally {
      setSearchingAccounts(false);
    }
  }, []);

  useEffect(() => {
    void searchAccounts('');
  }, [searchAccounts]);

  async function run(fn: () => Promise<unknown>, successMessage = 'Đã lưu thay đổi và ghi Audit log thành công.') {
    setBusy(true);
    setNotice('');
    setErrorMsg('');
    try {
      await fn();
      await refresh();
      setNotice(successMessage);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function inspectEffectivePermissions() {
    const id = account.trim();
    if (!id) {
      setErrorMsg('Vui lòng chọn hoặc nhập UUID tài khoản cần kiểm tra quyền hiệu lực.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await rbacApi.effectivePermissions(id);
      setEffectivePerms(res);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Không tải được quyền hiệu lực');
    } finally {
      setBusy(false);
    }
  }

  const chosenRole = roles.find((r) => r.id === selected);

  const modules = useMemo(
    () => Array.from(new Set(permissions.map((p) => p.module))),
    [permissions]
  );

  const filteredPermissions = useMemo(() => {
    const q = permQuery.trim().toLowerCase();
    return permissions.filter((p) => {
      if (moduleFilter !== 'ALL' && p.module !== moduleFilter) return false;
      if (categoryFilter !== 'all' && classifyPermissionCategory(p) !== categoryFilter) return false;
      if (q && !p.id.toLowerCase().includes(q) && !p.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [permissions, moduleFilter, categoryFilter, permQuery]);

  const filteredModules = useMemo(
    () => Array.from(new Set(filteredPermissions.map((p) => p.module))),
    [filteredPermissions]
  );

  if (loadError) {
    return (
      <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-5 space-y-3 text-rose-300">
        <h3 className="font-bold">Không tải được Vai trò &amp; Quyền</h3>
        <p className="text-sm">{loadError}</p>
        <button
          type="button"
          className="rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-2 text-white text-sm font-semibold cursor-pointer"
          onClick={() => refresh().catch((e) => setLoadError(e instanceof Error ? e.message : String(e)))}
        >
          Thử tải lại
        </button>
      </div>
    );
  }

  const field = 'bg-[#090d20] text-white border border-white/20 rounded-lg px-3 py-2 text-sm';
  const btnPrimary = 'rounded-lg bg-indigo-700 hover:bg-indigo-600 px-3 py-2 text-white font-semibold text-sm disabled:opacity-50 cursor-pointer';
  const btnDanger = 'rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-2 text-white font-semibold text-sm disabled:opacity-50 cursor-pointer';
  const btnSecondary = 'rounded-lg bg-[#090d20] border border-white/20 hover:border-indigo-400 px-3 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer';

  return (
    <div className="space-y-5 text-slate-200">
      {/* Scope & Domain Boundaries Notice */}
      <div className="rounded-2xl cosmic-card border border-indigo-400/30 p-4 text-xs text-slate-300 space-y-1">
        <div className="font-bold text-sm text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-300" />
          <span>Phân tách RBAC &amp; gói dịch vụ PRE</span>
        </div>
        <p>
          Hệ thống có 3 vai trò mặc định: <strong>hoc_sinh / Học sinh (student)</strong>, <strong>qtnd / Quản trị nội dung</strong>, <strong>qtv / Quản trị viên</strong>.
          Trạng thái <strong>public / Khách</strong> là người dùng chưa đăng nhập (không lưu trong bảng vai trò).
          <strong> PRE/VIP</strong> là gói thuê bao dịch vụ, không phải vai trò RBAC và không thể tạo vai trò trùng tên <code>public</code>, <code>guest</code>, <code>vip</code>, <code>pre</code>, <code>free</code>.
        </p>
      </div>

      {/* Section 1: Roles Catalog */}
      <section className="rounded-2xl cosmic-card border border-white/15 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base text-white">1. Danh mục vai trò ({roles.length})</h3>
            <p className="text-xs text-slate-400">
              Chọn vai trò để xem mô tả, số tài khoản đang gán và cấu hình tập quyền. Vai trò mặc định và vai trò đang gán tài khoản không thể xóa.
            </p>
          </div>
          {chosenRole && (
            <div className="text-xs px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-semibold">
              Đang chọn: {ROLE_DISPLAY_LABELS[chosenRole.id] || chosenRole.id} ({chosenRole.permissions.length} quyền)
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {roles.map((r) => {
            const isSelected = selected === r.id;
            return (
              <button
                key={r.id}
                type="button"
                className={`rounded-xl px-3.5 py-2.5 border text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-500/15 border-indigo-500 text-indigo-200 shadow-sm'
                    : 'bg-[#090d20] border-white/20 text-slate-200 hover:border-indigo-400'
                }`}
                onClick={() => setSelected(r.id)}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold">
                  <span>{ROLE_DISPLAY_LABELS[r.id] || r.id}</span>
                  {r.is_system && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10px] text-amber-300">
                      <Lock className="w-2.5 h-2.5" /> Mặc định
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {r.description || 'Chưa có mô tả'} • {r.account_count} tài khoản • {r.permissions.length} quyền
                </div>
              </button>
            );
          })}
        </div>

        {/* Create custom role */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await rbacApi.createRole(newId, newDesc);
              setNewId('');
              setNewDesc('');
            }, 'Đã tạo vai trò mới và ghi Audit log.');
          }}
          className="rounded-xl border border-white/10 bg-[#0b1026] p-3.5 space-y-2"
        >
          <div className="text-xs font-semibold text-slate-300">Tạo vai trò tùy chỉnh mới</div>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Mã vai trò mới"
              placeholder="Mã vai trò (vd: kiem_duyet)"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              className={field}
            />
            <input
              aria-label="Mô tả vai trò mới"
              placeholder="Mô tả vai trò (tối thiểu 2 ký tự)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className={`${field} flex-1 min-w-52`}
            />
            <button type="submit" disabled={busy} className={btnPrimary}>
              Tạo vai trò
            </button>
          </div>
        </form>

        {/* Edit / Delete custom role */}
        {chosenRole && !chosenRole.is_system && (
          <div className="rounded-xl border border-white/10 bg-[#0b1026] p-3.5 flex flex-wrap items-center gap-2">
            <input
              aria-label="Sửa mô tả vai trò đang chọn"
              placeholder="Mô tả mới cho vai trò"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className={`${field} flex-1 min-w-52`}
            />
            <button
              type="button"
              disabled={busy}
              className={btnPrimary}
              onClick={() => void run(() => rbacApi.updateRole(selected, editDesc), 'Đã cập nhật mô tả vai trò.')}
            >
              Sửa mô tả
            </button>
            <button
              type="button"
              disabled={busy || chosenRole.account_count > 0}
              title={chosenRole.account_count > 0 ? 'Không thể xóa vai trò đang được gán cho tài khoản' : 'Xóa vai trò tùy chỉnh'}
              className={`${btnDanger} inline-flex items-center gap-1`}
              onClick={() => setConfirmModal({ type: 'delete-role', roleId: selected })}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{chosenRole.account_count > 0 ? `Đang gán (${chosenRole.account_count})` : 'Xóa vai trò'}</span>
            </button>
          </div>
        )}
      </section>

      {/* Section 2: Permissions Matrix by Module */}
      <section className="rounded-2xl cosmic-card border border-white/15 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base text-white">
              2. Tập quyền theo module của vai trò: {ROLE_DISPLAY_LABELS[selected] || selected}
            </h3>
            <p className="text-xs text-slate-400">
              Danh mục chuẩn gồm {permissions.length} quyền theo {modules.length} module (chỉ xem/lọc và gán/gỡ cho vai trò; không tạo/xóa mã quyền hệ thống). Đã chọn{' '}
              <strong>{chosen.length}/{permissions.length}</strong> quyền.
              {selected === 'qtv' && ' 9 quyền cốt lõi QTV được bảo vệ bắt buộc ở cả giao diện và máy chủ.'}
            </p>
            <p className="text-xs text-slate-300 mt-1">
              Khuyến nghị: tài khoản chỉ có vai trò tùy chỉnh (không kèm <code>student</code>, <code>qtnd</code> hoặc <code>qtv</code>) cần được cấp quyền <code>profile.self</code> để xem/sửa hồ sơ; nếu không sẽ nhận 403 ở màn hình hồ sơ.
            </p>
          </div>
          <button
            type="button"
            disabled={busy || !chosenRole}
            className={btnPrimary}
            onClick={() => void run(() => rbacApi.setPermissions(selected, chosen), 'Đã lưu tập quyền và ghi Audit log.')}
          >
            Lưu tập quyền và ghi Audit
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              aria-label="Tìm quyền theo mã hoặc mô tả"
              placeholder="Tìm quyền theo mã hoặc mô tả..."
              value={permQuery}
              onChange={(e) => setPermQuery(e.target.value)}
              className={`${field} w-full pl-8`}
            />
          </div>
          <select
            aria-label="Lọc theo module"
            className={field}
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
          >
            <option value="ALL">Tất cả module ({modules.length})</option>
            {modules.map((m) => (
              <option key={m} value={m}>Module {m}</option>
            ))}
          </select>
          <select
            aria-label="Lọc theo nhóm thao tác"
            className={field}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ActionCategory)}
          >
            <option value="all">Tất cả nhóm thao tác</option>
            <option value="read">Truy cập / Xem</option>
            <option value="content">Biên soạn / Duyệt nội dung</option>
            <option value="admin">Quản trị hệ thống &amp; Tài chính</option>
          </select>
        </div>

        {filteredModules.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">Không có quyền nào khớp bộ lọc hiện tại.</p>
        ) : (
          <div className="space-y-3">
            {filteredModules.map((m) => (
              <div key={m} className="rounded-xl border border-white/10 bg-[#0b1026] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="inline-flex items-center rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs font-bold text-indigo-300">
                    {m}
                  </h4>
                  <span className="text-xs text-slate-400">
                    {filteredPermissions.filter((p) => p.module === m && chosen.includes(p.id)).length}/
                    {filteredPermissions.filter((p) => p.module === m).length} quyền được cấp
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {filteredPermissions
                    .filter((p) => p.module === m)
                    .map((p) => {
                      const isGranted = chosen.includes(p.id);
                      const isSensitive = SENSITIVE_PERMISSIONS.has(p.id);
                      const isCoreQtv = selected === 'qtv' && QTV_CORE_PERMISSIONS.has(p.id);
                      return (
                        <label
                          key={p.id}
                          className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs transition cursor-pointer ${
                            isGranted
                              ? 'bg-emerald-500/10 border-emerald-500/35'
                              : 'bg-[#090d20]/60 border-white/10'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={isGranted}
                            disabled={busy || isCoreQtv}
                            onChange={(e) =>
                              setChosen((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, p.id]))
                                  : prev.filter((x) => x !== p.id)
                              )
                            }
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="font-medium text-slate-200">
                              {p.description}{' '}
                              <code className="text-[11px] text-slate-400">({p.id})</code>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isGranted ? (
                                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                                  <CheckCircle2 className="w-3 h-3" /> Đã cấp
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded border border-white/20 bg-slate-500/15 px-1.5 py-0.5 text-[11px] font-medium text-slate-400">
                                  <Circle className="w-3 h-3" /> Chưa cấp
                                </span>
                              )}
                              <span className="inline-flex items-center rounded border border-white/15 px-1.5 py-0.5 text-[11px] text-slate-300">
                                {formatActionLabel(p)}
                              </span>
                              {isSensitive && (
                                <span className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-rose-300">
                                  <ShieldAlert className="w-3 h-3" /> Nhạy cảm
                                </span>
                              )}
                              {isCoreQtv && (
                                <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">
                                  <Lock className="w-3 h-3" /> Cốt lõi QTV
                                </span>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Account Role Assignment */}
      <section className="rounded-2xl cosmic-card border border-white/15 p-5 space-y-4">
        <div>
          <h3 className="font-bold text-base text-white">3. Gán / gỡ vai trò cho tài khoản</h3>
          <p className="text-xs text-slate-400">
            Tìm tài khoản từ danh sách hoặc nhập UUID. Mọi thay đổi vai trò sẽ thu hồi phiên hiện tại ngay lập tức và ghi Audit log. Không thể tự gỡ QTV, gỡ vai trò duy nhất hoặc làm mất QTV cuối cùng.
          </p>
        </div>

        {/* Account search picker */}
        <div className="rounded-xl border border-white/10 bg-[#0b1026] p-3.5 space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Tìm tài khoản để gán vai trò"
              placeholder="Tìm tài khoản theo họ tên, email, SĐT..."
              value={accountSearch}
              onChange={(e) => setAccountSearch(e.target.value)}
              className={`${field} flex-1 min-w-52`}
            />
            <button
              type="button"
              disabled={searchingAccounts}
              onClick={() => void searchAccounts(accountSearch)}
              className={btnSecondary}
            >
              {searchingAccounts ? 'Đang tìm...' : 'Tìm tài khoản'}
            </button>
          </div>
          {accountResults.length > 0 && (
            <div className="max-h-40 overflow-auto divide-y divide-white/10 text-xs">
              {accountResults.map((acc) => (
                <div key={acc.id} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-200">{acc.full_name}</span>{' '}
                    <span className="text-slate-400">({acc.email || acc.phone || acc.id})</span>{' '}
                    <span className="text-indigo-300">[{acc.roles.map((r) => ROLE_DISPLAY_LABELS[r] || r).join(', ')}]</span>
                    <span className="ml-1.5 text-slate-400">• {acc.status}</span>
                  </div>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => {
                      setAccount(acc.id);
                      if (acc.roles[0]) setTargetRole(acc.roles[0]);
                      setEffectivePerms(null);
                    }}
                  >
                    Chọn
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="UUID tài khoản mục tiêu"
            value={account}
            onChange={(e) => {
              setAccount(e.target.value);
              setEffectivePerms(null);
            }}
            placeholder="UUID tài khoản đã chọn"
            className={`${field} flex-1 min-w-60 font-mono text-xs`}
          />
          <select
            aria-label="Vai trò cần gán hoặc gỡ"
            className={field}
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {ROLE_DISPLAY_LABELS[r.id] || r.id}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !account.trim()}
            className={btnPrimary}
            onClick={() =>
              void run(
                () => rbacApi.changeAssignment(account.trim(), targetRole, 'grant'),
                `Đã gán vai trò "${targetRole}" và thu hồi phiên hiện tại để áp dụng ngay.`
              )
            }
          >
            Gán vai trò
          </button>
          <button
            type="button"
            disabled={busy || !account.trim()}
            className={btnDanger}
            onClick={() => setConfirmModal({ type: 'revoke-role', accountId: account.trim(), roleId: targetRole })}
          >
            Gỡ vai trò
          </button>
          <button
            type="button"
            disabled={busy || !account.trim()}
            className={`${btnSecondary} inline-flex items-center gap-1`}
            onClick={() => void inspectEffectivePermissions()}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Xem quyền hiệu lực</span>
          </button>
        </div>

        {effectivePerms && (
          <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-3 text-xs space-y-1.5">
            <div className="font-semibold text-indigo-300">
              Quyền hiệu lực của tài khoản <code className="font-mono">{effectivePerms.accountId}</code> ({effectivePerms.permissions.length} quyền):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {effectivePerms.permissions.length === 0 ? (
                <span className="text-slate-400">Chưa có quyền nào.</span>
              ) : (
                effectivePerms.permissions.map((perm) => (
                  <span key={perm} className="rounded border border-indigo-400/30 bg-[#090d20] px-2 py-0.5 font-mono text-[11px] text-slate-200">
                    {perm}
                  </span>
                ))
              )}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-white/10 bg-[#0b1026] p-3 space-y-1.5">
          <div className="text-xs font-semibold text-slate-300">Phân công vai trò gần đây (tối đa 100 bản ghi từ API):</div>
          <div className="max-h-44 overflow-auto text-xs text-slate-300 divide-y divide-white/10">
            {assignments.map((a, i) => (
              <div key={`${a.account_id}-${a.role_id}-${i}`} className="py-1.5 flex items-center justify-between gap-2">
                <span>
                  {a.email || a.full_name} • <strong>{ROLE_DISPLAY_LABELS[a.role_id] || a.role_id}</strong> ({a.status})
                </span>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => {
                    setAccount(a.account_id);
                    setTargetRole(a.role_id);
                    setEffectivePerms(null);
                  }}
                >
                  Chọn
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-sm text-rose-300">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 p-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {confirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rbac-confirm-modal-title"
        >
          <div className="scholyx-modal-surface w-full max-w-md rounded-2xl bg-[#090d20] border border-white/20 p-5 space-y-4 shadow-2xl">
            <h4 id="rbac-confirm-modal-title" className="text-base font-bold">
              {confirmModal.type === 'delete-role' ? 'Xác nhận xóa vai trò' : 'Xác nhận gỡ vai trò khỏi tài khoản'}
            </h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              {confirmModal.type === 'delete-role' ? (
                <>
                  Bạn chắc chắn muốn xóa vai trò tùy chỉnh <strong>{confirmModal.roleId}</strong>? Thao tác sẽ được ghi vào Audit log.
                </>
              ) : (
                <>
                  Bạn chắc chắn muốn gỡ vai trò <strong>{confirmModal.roleId}</strong> khỏi tài khoản{' '}
                  <code className="font-mono">{confirmModal.accountId}</code>? Hệ thống sẽ thu hồi toàn bộ phiên đăng nhập hiện tại để thay đổi có hiệu lực ngay.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmModal(null)}
                className={btnSecondary}
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                className={btnDanger}
                onClick={() => {
                  const current = confirmModal;
                  setConfirmModal(null);
                  if (current.type === 'delete-role') {
                    void run(() => rbacApi.deleteRole(current.roleId), `Đã xóa vai trò "${current.roleId}".`);
                  } else {
                    void run(
                      () => rbacApi.changeAssignment(current.accountId, current.roleId, 'revoke'),
                      `Đã gỡ vai trò "${current.roleId}" và thu hồi các phiên đang hoạt động.`
                    );
                  }
                }}
              >
                Xác nhận
              </button>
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
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-5 text-rose-300 space-y-2">
          <b>Lỗi hiển thị Vai trò &amp; Quyền</b>
          <p>{this.state.error}</p>
          <p className="text-sm">Mở F12 → Console để xem chi tiết. Không cần chạy lại migration.</p>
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
