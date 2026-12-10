/**
 * QTV administration services: accounts, RBAC, system dashboard, settings and VIP/PRE management.
 * One typed facade per backend router; UI components must not build URLs themselves.
 */
import { createScopedClient } from './http/apiClient';

// ---------------------------------------------------------------------------
// Shared row types (mirror backend JSON shapes)
// ---------------------------------------------------------------------------
export interface AdminAccountRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: string;
  lock_reason?: string | null;
  last_login_at?: string | null;
  roles: string[];
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  actor_id: string | null;
  actor_email?: string | null;
  action: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export type AccountAction = 'lock' | 'unlock' | 'disable' | 'force-logout';

// ---------------------------------------------------------------------------
// /api/admin — accounts & invitations
// ---------------------------------------------------------------------------
const admin = createScopedClient('/api/admin');

export const adminAccountsApi = {
  list: (query: { q?: string; role?: string; status?: string; sort?: string; page?: number; limit?: number }) =>
    admin.get<Paged<AdminAccountRow>>('/accounts', { query }),

  recentAudit: () => admin.get<{ items: AuditLogRow[] }>('/audit'),

  manage: (accountId: string, action: AccountAction, reason: string) =>
    admin.post<{ ok: boolean; id: string; status: string; revokedSessions?: number }>(`/accounts/${accountId}/${action}`, { reason }),

  inviteInternal: (body: { fullName: string; email: string; role: 'qtnd' | 'qtv' }) =>
    admin.post<{ ok: boolean; message: string; id: string }>('/internal-invite', body),

  sendResetLink: (accountId: string) => admin.post<{ ok: boolean; message: string }>(`/accounts/${accountId}/reset-link`, {}),
};

// ---------------------------------------------------------------------------
// /api/admin/rbac
// ---------------------------------------------------------------------------
export interface RbacRole {
  id: string;
  description: string;
  is_system: boolean;
  account_count: number;
  permissions: string[];
}
export interface RbacPermission {
  id: string;
  description: string;
  module: string;
  action: string;
}
export interface RbacAssignment {
  account_id: string;
  role_id: string;
  email: string | null;
  full_name: string;
  status: string;
}

const rbac = createScopedClient('/api/admin/rbac');

export const rbacApi = {
  overview: () => rbac.get<{ roles: RbacRole[]; permissions: RbacPermission[]; assignments: RbacAssignment[] }>(''),
  createRole: (id: string, description: string) => rbac.post<{ ok: boolean; id: string }>('/roles', { id, description }),
  updateRole: (id: string, description: string) => rbac.patch<{ ok: boolean }>(`/roles/${id}`, { description }),
  deleteRole: (id: string) => rbac.delete<{ ok: boolean }>(`/roles/${id}`),
  setPermissions: (id: string, permissions: string[]) => rbac.put<{ ok: boolean }>(`/roles/${id}/permissions`, { permissions }),
  changeAssignment: (accountId: string, role: string, mode: 'grant' | 'revoke') =>
    rbac.post<{ ok: boolean }>(`/accounts/${accountId}/role`, { role, mode }),
  effectivePermissions: (accountId: string) => rbac.get<{ accountId: string; permissions: string[] }>(`/accounts/${accountId}/effective`),
};

// ---------------------------------------------------------------------------
// /api/admin/sys — QTV dashboard (read-only)
// ---------------------------------------------------------------------------
export interface AuditFilter {
  actor?: string;
  action?: string;
  target?: string;
  start?: string;
  end?: string;
}

export interface OverviewFilter {
  start?: string;
  end?: string;
}

export interface DeletionRequestRow {
  id: string;
  account_id: string;
  email?: string | null;
  full_name?: string | null;
  account_status?: string | null;
  status: 'new' | 'in_review' | 'done' | 'rejected';
  reason?: string | null;
  handled_by?: string | null;
  handled_by_email?: string | null;
  created_at: string;
  handled_at?: string | null;
}

const sys = createScopedClient('/api/admin/sys');

export const systemDashboardApi = {
  overview: (filter?: OverviewFilter) => sys.get<any>('/overview', { query: filter }),
  audit: (filter: AuditFilter & { page?: number; limit?: number }) => sys.get<Paged<AuditLogRow>>('/audit', { query: filter }),
  auditCsv: (filter: AuditFilter) => sys.blob('/audit.csv', { query: filter }),
  deletionRequests: () => sys.get<{ items: DeletionRequestRow[]; notice: string }>('/deletion-requests'),
};

// ---------------------------------------------------------------------------
// /api/admin/management — settings + VIP/PRE management
// ---------------------------------------------------------------------------
export interface SystemSettingRow {
  key: string;
  value: unknown;
  updated_at?: string;
}

const management = createScopedClient('/api/admin/management');

export const systemSettingsApi = {
  list: () => management.get<{ items: SystemSettingRow[]; note: string }>('/settings'),
  update: (key: string, value: unknown) =>
    management.put<{ ok: boolean; key: string; value: unknown; applied: boolean }>(`/settings/${key}`, { value }),
  reviewDeletion: (id: string, status: 'in_review' | 'rejected', reason: string) =>
    management.post<{ ok: boolean; status: string }>(`/deletion-requests/${id}/review`, { status, reason }),
};

export const vipManagementApi = {
  listPlans: () => management.get<{ items: any[] }>('/vip/plans'),
  planHistory: (id: string) => management.get<{ plan: any; items: AuditLogRow[]; note: string }>(`/vip/plans/${id}/history`),
  createPlan: (body: Record<string, unknown>) => management.post<any>('/vip/plans', body),
  updatePlan: (id: string, body: Record<string, unknown>) => management.patch<any>(`/vip/plans/${id}`, body),
  updatePlanBenefits: (id: string, benefits: Record<string, boolean>, limits: Record<string, number>) =>
    management.put<any>(`/vip/plans/${id}/benefits`, { benefits, limits }),

  transactions: (status?: string) => management.get<{ items: any[]; note: string }>('/vip/transactions', { query: { status } }),
  transactionsDetailed: (query: { status?: string; account?: string; q?: string; days?: number; start?: string; end?: string }) =>
    management.get<{ items: any[]; providerConfigured: boolean; note: string }>('/vip/transactions-detailed', { query }),
  transactionDetail: (id: string) => management.get<{ item: any; readOnly: boolean }>(`/vip/transactions/${id}`),
  reconciliation: () => management.get<{ items: any[]; requiresProviderConnection: boolean; note: string }>('/vip/reconciliation'),
  report: () => management.get<{ monthly: any[]; note: string }>('/vip/report'),
  reportFull: (query?: number | { days?: number; start?: string; end?: string }) => {
    const params = typeof query === 'number' ? { days: query } : query;
    return management.get<{
      timezone?: string;
      summary?: any;
      daily: any[];
      monthly: any[];
      conversion: any;
      conversionFormula?: string;
      note: string;
    }>('/vip/report-full', { query: params });
  },
  demoTransactions: () => management.get<{ items: any[]; simulation: boolean }>('/vip/demo-transactions'),

  subscriptions: (query?: { status?: string; q?: string; source?: string }) =>
    management.get<{ items: any[]; history: AuditLogRow[]; students: any[]; note: string }>('/vip/subscriptions', { query }),
  grantSubscription: (body: { accountId: string; planId?: string; planCode?: string; durationDays?: number; mode?: 'grant' | 'extend'; reason: string }) =>
    management.post<any>('/vip/subscriptions/grant', body),
  revokeSubscription: (subscriptionCode: string, reason: string) =>
    management.post<any>(`/vip/subscriptions/${encodeURIComponent(subscriptionCode)}/revoke`, { reason }),
};
