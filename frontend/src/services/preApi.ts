/** Student PRE (VIP) simulation service — /api/pre. Everything here is explicitly a demo flow. */
import { createScopedClient } from './http/apiClient';

export type DemoPaymentMethod = 'vietqr' | 'momo' | 'zalopay' | 'vnpay';

export interface DemoEntitlement {
  active: boolean;
  kind: 'pre_demo';
  simulation: boolean;
  expiresAt: string | null;
  clientReference: string | null;
  notice: string;
}

const pre = createScopedClient('/api/pre');

export interface DynamicSystemLimits {
  freePracticeDailyLimit: number;
  freeMistakeBookLimit: number;
  freeAiDailyLimit: number;
  vipAiDailyLimit: number;
}

export const preApi = {
  plans: () =>
    pre.get<{
      items: any[];
      mode: 'simulation' | 'production';
      salesEnabled?: boolean;
      limits?: DynamicSystemLimits;
    }>('/plans'),
  myTransactions: () => pre.get<{ items: any[] }>('/transactions'),
  createTransaction: (planId: string) => pre.post<{ transaction: any; mode: 'simulation' }>('/transactions', { planId }),
  simulateTransaction: (id: string) => pre.post<{ transaction: any; note: string }>(`/transactions/${id}/simulate`, {}),

  /** QR/OTP bridge used by the mock payment modal. */
  createDemo: (body: { clientReference: string; planCode: string; method: DemoPaymentMethod }) =>
    pre.post<{
      transaction: {
        id: string;
        client_reference: string;
        status: string;
        ma_goi?: string;
        amount_vnd?: number;
        created_at?: string;
        expires_at?: string;
      };
      simulation: true;
    }>('/demo-transactions', body),
  completeDemo: (clientReference: string) =>
    pre.post<{
      transaction: any;
      subscription?: {
        ma_dang_ky: string;
        ma_goi: string;
        expiresAt: string;
        isRenewal: boolean;
      };
      simulation: true;
      notice: string;
    }>(`/demo-transactions/${encodeURIComponent(clientReference)}/complete`, {}),
  demoEntitlement: () => pre.get<DemoEntitlement>('/demo-entitlement', { cache: 'no-store' }),
};
