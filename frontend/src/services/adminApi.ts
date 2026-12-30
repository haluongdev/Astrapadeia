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
  grade?: number | null;
  status: string;
  lock_reason?: string | null;
  last_login_at?: string | null;
  anonymized_at?: string | null;
  roles: string[];
  created_at: string;
}

export interface AdminAccountsSummary {
  total: number;
  active: number;
  locked: number;
  pending: number;
  disabled: number;
  anonymized?: number;
}

export interface AuditLogRow {
  id: number;
  actor_id: string | null;
  actor_name?: string | null;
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
  list: (
    query: {
      q?: string;
      role?: string;
      status?: string;
      page?: number;
      limit?: number;
      sort?: string;
      direction?: 'asc' | 'desc';
    },
    signal?: AbortSignal
  ) => admin.get<Paged<AdminAccountRow> & { summary?: AdminAccountsSummary }>('/accounts', { query, signal }),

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

export interface RbacSummary {
  totalRoles: number;
  systemRoles: number;
  customRoles: number;
  totalPermissions: number;
  assignedAccounts: number;
}

const rbac = createScopedClient('/api/admin/rbac');

export const rbacApi = {
  overview: (query?: { q?: string; role?: string; page?: number; limit?: number }, signal?: AbortSignal) =>
    rbac.get<{
      roles: RbacRole[];
      permissions: RbacPermission[];
      assignments: RbacAssignment[];
      assignmentsTotal?: number;
      assignmentsPage?: number;
      assignmentsLimit?: number;
      summary?: RbacSummary;
    }>('', { query, signal }),
  createRole: (id: string, description: string) => rbac.post<{ ok: boolean; id: string }>('/roles', { id, description }),
  updateRole: (id: string, description: string) => rbac.patch<{ ok: boolean }>(`/roles/${id}`, { description }),
  deleteRole: (id: string) => rbac.delete<{ ok: boolean }>(`/roles/${id}`),
  setPermissions: (id: string, permissions: string[]) => rbac.put<{ ok: boolean }>(`/roles/${id}/permissions`, { permissions }),
  changeAssignment: (accountId: string, role: string, mode: 'grant' | 'revoke' | 'replace') =>
    rbac.post<{ ok: boolean; roles?: string[] }>(`/accounts/${accountId}/role`, { role, mode }),
  effectivePermissions: (accountId: string) =>
    rbac.get<{ accountId: string; roles?: string[]; permissions: string[]; effectivePermissions?: string[] }>(`/accounts/${accountId}/effective`),
};

// ---------------------------------------------------------------------------
// /api/admin/sys — QTV dashboard (read-only)
// ---------------------------------------------------------------------------
export interface AuditFilter {
  actor?: string;
  action?: string;
  target?: string;
  result?: string;
  start?: string;
  end?: string;
}

export interface DeletionRequestQuery {
  status?: string;
  q?: string;
  start?: string;
  end?: string;
  page?: number;
  limit?: number;
}

export interface OverviewContentHealth {
  lessons: {
    total: number;
    published: number;
    inReview: number;
    scheduled: number;
    draft: number;
  };
  questions: {
    total: number;
    published: number;
    draft: number;
  };
  exams: {
    total: number;
    published: number;
    inReview: number;
    scheduled: number;
    draft: number;
  };
}

export interface OverviewRagAndFeedbackHealth {
  rag: {
    total: number;
    approved: number;
    pending: number;
    indexIssues: number;
    lessonSynced: number;
  };
  feedback: {
    contentPending: number;
    contentInProgress: number;
    aiPending: number;
  };
}

export interface ManualVipGrantPayload {
  accountId?: string;
  email?: string;
  planCode: string;
  durationDays?: number;
  reason: string;
}

const sys = createScopedClient('/api/admin/sys');

export const systemDashboardApi = {
  overview: (query?: { days?: number; start?: string; end?: string }, signal?: AbortSignal) =>
    sys.get<any>('/overview', { query, signal }),
  audit: (filter: AuditFilter & { page?: number; limit?: number }, signal?: AbortSignal) =>
    sys.get<Paged<AuditLogRow>>('/audit', { query: filter, signal }),
  auditCsv: (filter: AuditFilter) => sys.blob('/audit.csv', { query: filter }),
  deletionRequests: (query?: DeletionRequestQuery, signal?: AbortSignal) =>
    sys.get<{ items: any[]; total?: number; page?: number; limit?: number; summary?: Record<string, number>; notice: string }>(
      '/deletion-requests',
      { query, signal }
    ),
};

// ---------------------------------------------------------------------------
// /api/admin/management — settings + VIP/PRE management
// ---------------------------------------------------------------------------
export interface SystemSettingRow {
  key: string;
  value: unknown;
  group?: string;
  description?: string;
  defaultValue?: unknown;
  applied?: boolean;
  updated_at?: string;
}

const management = createScopedClient('/api/admin/management');

export const systemSettingsApi = {
  list: () => management.get<{ items: SystemSettingRow[]; history?: any[]; note: string }>('/settings'),
  update: (key: string, value: unknown) =>
    management.put<{ ok: boolean; key: string; value: unknown; applied: boolean }>(`/settings/${key}`, { value }),
  reviewDeletion: (id: string, status: 'in_review' | 'rejected', reason: string) =>
    management.post<{ ok: boolean; status: string }>(`/deletion-requests/${id}/review`, { status, reason }),
};

export const vipManagementApi = {
  listPlans: (signal?: AbortSignal) => management.get<{ items: any[] }>('/vip/plans', { signal }),
  createPlan: (body: Record<string, unknown>) => management.post<any>('/vip/plans', body),
  updatePlan: (id: string, body: Record<string, unknown>) => management.patch<any>(`/vip/plans/${id}`, body),
  updatePlanBenefits: (
    id: string,
    benefits: string[] | Record<string, boolean>,
    limits?: Record<string, number>
  ) =>
    management.put<any>(
      `/vip/plans/${id}/benefits`,
      Array.isArray(benefits) ? { benefits } : { benefits, limits: limits ?? {} }
    ),
  planHistory: (id: string) => management.get<{ plan: any; items: any[] }>(`/vip/plans/${id}/history`),
  subscriptions: (
    query?: { status?: string; q?: string; page?: number; limit?: number },
    signal?: AbortSignal
  ) =>
    management.get<{ items: any[]; total: number; page: number; limit: number; summary?: Record<string, number> }>(
      '/vip/subscriptions',
      { query, signal }
    ),
  manualGrantSubscription: (body: ManualVipGrantPayload) =>
    management.post<{ ok: boolean; subscription: any; account: { id: string; email: string | null; fullName: string | null } }>(
      '/vip/subscriptions/manual-grant',
      body
    ),
  revokeSubscription: (subscriptionId: string, reason: string) =>
    management.post<{ ok: boolean; subscription: any }>(
      `/vip/subscriptions/${encodeURIComponent(subscriptionId)}/revoke`,
      { reason }
    ),

  transactions: (status?: string, signal?: AbortSignal) =>
    management.get<{ items: any[]; note: string }>('/vip/transactions', { query: { status }, signal }),
  transactionsDetailed: (
    query: { status?: string; account?: string; days?: number; page?: number; limit?: number },
    signal?: AbortSignal
  ) =>
    management.get<{ items: any[]; total?: number; page?: number; limit?: number; providerConfigured: boolean; note: string }>(
      '/vip/transactions-detailed',
      { query, signal }
    ),
  transactionDetail: (id: string) => management.get<{ item: any }>(`/vip/transactions/${id}`),
  reconciliation: (signal?: AbortSignal) =>
    management.get<{ items: any[]; requiresProviderConnection: boolean; note: string }>('/vip/reconciliation', { signal }),
  report: (signal?: AbortSignal) => management.get<{ monthly: any[]; note: string }>('/vip/report', { signal }),
  reportFull: (days?: number, signal?: AbortSignal) =>
    management.get<{ daily: any[]; monthly: any[]; conversion: any; summary?: any; note: string }>('/vip/report-full', {
      query: { days },
      signal,
    }),
  demoTransactions: (signal?: AbortSignal) =>
    management.get<{ items: any[]; simulation: boolean }>('/vip/demo-transactions', { signal }),
};

// ---------------------------------------------------------------------------
// /api/notifications & /api/feedback — User notifications & editorial feedback
// ---------------------------------------------------------------------------
export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  desc: string;
  actionScreen: string;
  unread: boolean;
  createdAt: string;
}

export interface FeedbackRow {
  id: string;
  userId: string;
  userName?: string;
  type: 'question_error' | 'lesson_error' | 'general';
  rawType?: string;
  relatedId?: string | null;
  content: string;
  status: 'new' | 'in_progress' | 'resolved' | 'rejected';
  rawStatus?: string;
  response?: string | null;
  createdAt: string;
}

const commonApi = createScopedClient('/api');

export const notificationsApi = {
  list: () => commonApi.get<{ items: NotificationRow[]; unreadCount: number }>('/notifications'),
  markRead: (id: string) => commonApi.patch<{ ok: boolean; updated: number }>(`/notifications/${encodeURIComponent(id)}/read`, {}),
  markAllRead: () => commonApi.patch<{ ok: boolean; updated: number }>('/notifications/all/read', {}),
};

export const feedbackApi = {
  list: () => commonApi.get<{ items: FeedbackRow[]; isStaff: boolean }>('/feedback'),
  create: (body: {
    type: 'question_error' | 'lesson_error' | 'general';
    content: string;
    relatedId?: string;
    questionId?: string;
    lessonId?: string;
    examId?: string;
  }) =>
    commonApi.post<{ ok: boolean; item: FeedbackRow }>('/feedback', body),
  reply: (id: string, response: string, status: 'da_xu_ly' | 'dang_xu_ly' | 'tu_choi' = 'da_xu_ly') =>
    commonApi.patch<{ ok: boolean; id: string; status: string; response: string }>(`/feedback/${encodeURIComponent(id)}/reply`, { response, status }),
};
