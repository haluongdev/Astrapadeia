import { hasPermission, type PermissionSubject } from '../routes/screenRegistry';
import type { ScreenId } from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QtvSubTab =
  | 'overview'
  | 'accounts'
  | 'roles'
  | 'config'
  | 'audit'
  | 'revenue'
  | 'ai_observability';

export type QtvNavKey = QtvSubTab | 'profile-settings' | 'system-flow' | 'other';

/**
 * Ánh xạ đồng bộ `(activeScreenId, screenParams)` sang khóa mục điều hướng đang chọn
 * trên Sidebar `QtvWorkspaceLayout` (khớp 100% với `resolveAdminTab` của `App.tsx` & `SystemAdminModule`).
 */
export function resolveQtvActiveNavKey(
  activeScreenId: ScreenId,
  screenParams?: Record<string, unknown> | null
): QtvNavKey {
  const tab = typeof screenParams?.tab === 'string' ? screenParams.tab : '';
  if (activeScreenId === 'home') {
    return 'overview';
  }
  if (activeScreenId === 'admin-overview') {
    if (tab === 'accounts' || tab === 'ai_observability' || tab === 'overview') {
      return tab;
    }
    return 'overview';
  }
  if (activeScreenId === 'admin-roles') {
    return 'roles';
  }
  if (activeScreenId === 'admin-config-audit') {
    if (tab === 'config' || tab === 'audit' || tab === 'revenue') {
      return tab;
    }
    return 'config';
  }
  if (activeScreenId === 'profile-settings') {
    return 'profile-settings';
  }
  if (activeScreenId === 'system-flow') {
    return 'system-flow';
  }
  return 'other';
}

export interface PermissionDiffResult {
  added: string[];
  removed: string[];
  unchangedCount: number;
  hasChanges: boolean;
}

/**
 * Tính chính xác danh sách quyền được thêm (+) và bị gỡ (-) trước khi lưu RBAC.
 */
export function computePermissionDiff(
  previousPerms: readonly string[],
  nextPerms: readonly string[]
): PermissionDiffResult {
  const prevSet = new Set(previousPerms.filter((p) => typeof p === 'string' && p.trim() !== ''));
  const nextSet = new Set(nextPerms.filter((p) => typeof p === 'string' && p.trim() !== ''));

  const added: string[] = [];
  const removed: string[] = [];
  let unchangedCount = 0;

  for (const p of nextSet) {
    if (prevSet.has(p)) {
      unchangedCount += 1;
    } else {
      added.push(p);
    }
  }
  for (const p of prevSet) {
    if (!nextSet.has(p)) {
      removed.push(p);
    }
  }

  added.sort();
  removed.sort();

  return {
    added,
    removed,
    unchangedCount,
    hasChanges: added.length > 0 || removed.length > 0,
  };
}

export interface AuditTargetRowLike {
  target_id?: string | null;
  details?: Record<string, unknown> | null;
}

export function shortenUuid(value: string): string {
  const clean = value.trim();
  if (UUID_REGEX.test(clean)) {
    return `${clean.slice(0, 8)}…${clean.slice(-4)}`;
  }
  return clean;
}

/**
 * Chuẩn hóa hiển thị cột Đối tượng trong Audit Log:
 * ưu tiên thông tin dễ đọc từ `details` (email, tên gói, tên tài khoản) kèm mã rút gọn,
 * tránh hiển thị trần chuỗi UUID 36 ký tự gây khó đọc.
 */
export function formatAuditTarget(row: AuditTargetRowLike | null | undefined): string {
  if (!row) return '—';
  const rawTarget = typeof row.target_id === 'string' ? row.target_id.trim() : '';
  const details = row.details && typeof row.details === 'object' ? row.details : null;

  const friendlyCandidate =
    (typeof details?.accountEmail === 'string' && details.accountEmail.trim()) ||
    (typeof details?.email === 'string' && details.email.trim()) ||
    (typeof details?.planName === 'string' && details.planName.trim()) ||
    (typeof details?.name === 'string' && details.name.trim()) ||
    (typeof details?.accountName === 'string' && details.accountName.trim()) ||
    '';

  if (!rawTarget) {
    return friendlyCandidate || '—';
  }
  if (UUID_REGEX.test(rawTarget)) {
    const shortId = shortenUuid(rawTarget);
    return friendlyCandidate ? `${friendlyCandidate} (${shortId})` : shortId;
  }
  if (friendlyCandidate && friendlyCandidate !== rawTarget && !rawTarget.includes(friendlyCandidate)) {
    return `${rawTarget} · ${friendlyCandidate}`;
  }
  return rawTarget;
}

/**
 * Nhận diện lỗi hủy yêu cầu từ `AbortController` để bỏ qua sạch sẽ khi người dùng đang gõ nhanh.
 */
export function isAbortError(error: unknown): boolean {
  if (!error) return false;
  if (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  if (typeof error === 'object' && 'name' in error && (error as { name?: unknown }).name === 'AbortError') {
    return true;
  }
  return false;
}

export type RbacAccountLookupMode = 'accounts_api' | 'rbac_assignments' | 'manual_only';

/**
 * Chọn nguồn tìm kiếm tài khoản an toàn trong màn RBAC theo quyền động của người dùng:
 * - Có `admin.accounts` -> dùng `GET /api/admin/accounts` (đầy đủ mọi tài khoản).
 * - Chỉ có `rbac.manage` -> tìm qua `GET /api/admin/rbac` (không bao giờ bắn 403).
 * - Khác -> chỉ nhập thủ công UUID.
 */
export function resolveRbacAccountLookupMode(user: PermissionSubject | null | undefined): RbacAccountLookupMode {
  if (hasPermission(user, 'admin.accounts')) {
    return 'accounts_api';
  }
  if (hasPermission(user, 'rbac.manage')) {
    return 'rbac_assignments';
  }
  return 'manual_only';
}

export interface RiskyActionSummary {
  title: string;
  warning: string;
  confirmLabel: string;
}

export function buildRiskyActionSummary(
  kind:
    | { type: 'rbac_permissions'; roleId: string; addedCount: number; removedCount: number; affectedAccounts: number }
    | { type: 'rbac_assignment'; mode: 'replace' | 'grant' | 'revoke'; targetRole: string; accountLabel: string }
    | { type: 'ai_provider'; currentProvider: string; nextProvider: string; nextModel: string; hasNewApiKey: boolean }
    | { type: 'disable_vip_plan'; planName: string; priceVnd: number; durationDays: number }
): RiskyActionSummary {
  if (kind.type === 'rbac_permissions') {
    return {
      title: `Xác nhận cập nhật tập quyền vai trò "${kind.roleId}"`,
      warning: `Thay đổi (+${kind.addedCount} quyền thêm, -${kind.removedCount} quyền gỡ) sẽ có hiệu lực tức thì với ${kind.affectedAccounts} tài khoản thuộc vai trò "${kind.roleId}" và được ghi vào Nhật ký kiểm toán.`,
      confirmLabel: 'Xác nhận lưu tập quyền',
    };
  }
  if (kind.type === 'rbac_assignment') {
    const modeLabel =
      kind.mode === 'replace'
        ? `chuyển đổi nguyên tử vai trò hệ thống sang "${kind.targetRole}"`
        : kind.mode === 'grant'
          ? `gán thêm vai trò "${kind.targetRole}"`
          : `gỡ vai trò "${kind.targetRole}"`;
    return {
      title: `Xác nhận ${modeLabel}`,
      warning: `Tài khoản ${kind.accountLabel} sẽ được ${modeLabel}. Toàn bộ phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi ngay lập tức để áp dụng quyền mới.`,
      confirmLabel:
        kind.mode === 'replace'
          ? 'Xác nhận chuyển vai trò'
          : kind.mode === 'grant'
            ? 'Xác nhận gán vai trò'
            : 'Xác nhận gỡ vai trò',
    };
  }
  if (kind.type === 'ai_provider') {
    const keyNote = kind.hasNewApiKey
      ? 'API Key mới sẽ ghi đè khóa đang lưu (không hiển thị lại sau khi lưu).'
      : 'Giữ nguyên API Key hiện tại trên máy chủ.';
    return {
      title: 'Xác nhận thay đổi cấu hình Nhà cung cấp AI toàn hệ thống',
      warning: `Chuyển cấu hình AI (${kind.currentProvider || 'chưa thiết lập'} → ${kind.nextProvider} · model "${kind.nextModel}"). ${keyNote} Thay đổi áp dụng ngay lập tức cho Trợ lý AI Cosmos và hệ thống RAG của toàn bộ người dùng.`,
      confirmLabel: 'Xác nhận lưu cấu hình AI',
    };
  }
  return {
    title: `Xác nhận tắt mở bán gói "${kind.planName}"`,
    warning: `Gói "${kind.planName}" (${kind.durationDays} ngày · ${kind.priceVnd.toLocaleString('vi-VN')} ₫) sẽ ngừng hiển thị để học sinh đăng ký mới. Các thuê bao đã kích hoạt trước đó vẫn giữ nguyên quyền lợi đến hết hạn.`,
    confirmLabel: 'Xác nhận tắt mở bán',
  };
}
