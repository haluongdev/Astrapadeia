import { request } from './http/apiClient';

export interface CmsAuditLogRow {
  id: number;
  actorId: string | null;
  actorName: string;
  actorEmail: string | null;
  action: string;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string | null;
}

export interface CmsAuditListResponse {
  items: CmsAuditLogRow[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export const cmsAuditApi = {
  list: (
    params?: {
      action?: string;
      q?: string;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    },
    signal?: AbortSignal,
  ) => {
    const query: Record<string, string | number> = {};
    if (params?.action) query.action = params.action;
    if (params?.q?.trim()) query.q = params.q.trim();
    if (params?.from) query.from = params.from;
    if (params?.to) query.to = params.to;
    if (params?.page) query.page = params.page;
    if (params?.limit) query.limit = params.limit;
    return request<CmsAuditListResponse>('/api/cms/audit', {
      query,
      signal,
      cache: 'no-store',
    });
  },
};
