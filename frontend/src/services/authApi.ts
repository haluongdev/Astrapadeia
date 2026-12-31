/** Auth & profile service — typed facade over the shared API client. */
import { request } from './http/apiClient';
import type { DynamicSystemLimits } from './preApi';

export type ApiUser = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  grade: 10 | 11 | 12;
  status: 'pending' | 'active' | 'locked' | 'disabled';
  role: 'student' | 'qtnd' | 'qtv';
  roles?: string[];
  permissions?: string[];
  vipTier?: 'free' | 'vip';
  vipExpiresAt?: string | null;
};

export interface PublicAuthConfig {
  registrationEnabled: boolean;
  minPasswordLength: number;
  sessionIdleMinutes: number;
  vipSalesEnabled?: boolean;
  aiEnabled?: boolean;
  limits?: DynamicSystemLimits;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  grade: 10 | 11 | 12;
  password: string;
  agreeTerms: boolean;
  agreePrivacy: boolean;
  termsVersion: string;
  privacyVersion: string;
}

export interface DeletionRequestItem {
  id: string;
  status: 'new' | 'in_review' | 'rejected' | 'done';
  reason?: string | null;
  review_note?: string | null;
  created_at: string;
  handled_at?: string | null;
}

export interface ProfileResponse {
  user: Omit<ApiUser, 'role'>;
  profile: Record<string, any> | null;
  deletionRequest?: DeletionRequestItem | null;
  deletionRequests?: DeletionRequestItem[];
}

export interface PersonalDataExport {
  exportedAt: string;
  scope: string;
  account: unknown;
  profile: unknown;
  deletionRequests: unknown[];
}

export const authApi = {
  publicConfig: () =>
    request<PublicAuthConfig>('/api/auth/config', {
      skipUnauthorizedHandler: true,
      cache: 'no-store',
    }),

  register: (body: RegisterPayload) =>
    request<{
      status: 'pending';
      message: string;
      deliveryMode?: 'gmail_sent' | 'local_preview';
      deliveryMessage?: string;
      devOtp?: string;
    }>('/api/auth/register', { method: 'POST', body }),

  resendOtp: (email: string, purpose: 'activate' | 'reset' = 'activate') =>
    request<{
      ok: boolean;
      message: string;
      deliveryMode?: 'gmail_sent' | 'local_preview';
      deliveryMessage?: string;
      devOtp?: string;
    }>('/api/auth/resend-otp', {
      method: 'POST',
      body: { email, purpose },
    }),

  devOtp: (email: string) => request<{ code: string }>('/api/auth/dev-otp', { method: 'POST', body: { email } }),

  forgotPassword: (email: string) =>
    request<{ message: string; deliveryMode?: 'gmail_sent' | 'local_preview'; devOtp?: string }>('/api/auth/forgot-password', { method: 'POST', body: { email } }),

  resetPassword: (email: string, code: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>('/api/auth/reset-password', { method: 'POST', body: { email, code, newPassword } }),

  activate: (email: string, code: string) =>
    request<{ status: 'active' }>('/api/auth/activate', { method: 'POST', body: { email, code } }),

  login: (identifier: string, password: string, timeoutMs?: number) =>
    request<{ user: ApiUser }>('/api/auth/login', { method: 'POST', body: { identifier, password }, timeoutMs }),

  me: (timeoutMs?: number, options?: { skipUnauthorizedHandler?: boolean }) =>
    request<{ user: ApiUser }>('/api/auth/me', {
      timeoutMs,
      skipUnauthorizedHandler: options?.skipUnauthorizedHandler,
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST', body: {} }),

  profile: () => request<ProfileResponse>('/api/profile'),

  updateProfile: (body: Record<string, unknown>) =>
    request<{ profile: Record<string, any> }>('/api/profile', { method: 'PATCH', body }),

  exportProfile: () => request<PersonalDataExport>('/api/profile/export'),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean; message: string; revokedOtherSessions?: number }>('/api/profile/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    }),

  requestDeletion: () =>
    request<{ status: string; message: string; deletionRequest?: DeletionRequestItem | null }>('/api/profile/delete-request', { method: 'POST', body: {} }),
};
