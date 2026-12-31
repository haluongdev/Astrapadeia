/**
 * localAuthStore.ts — Bộ nhớ đệm hồ sơ cục bộ nhẹ cho phiên đang mở và gợi ý tài khoản Google.
 *
 * Lưu ý kiến trúc:
 * - Xác thực thật 100% chạy qua Backend PostgreSQL (`/api/auth/login`, `/api/auth/register`, `/api/auth/me`).
 * - Tệp này không còn chứa tài khoản/mật khẩu mẫu cứng hay các hàm đăng nhập/OTP giả lập phía client.
 */
import type { UserProfile, UserRole, VIPTier } from '../types';

export type AuthProviderType = 'email' | 'google';

export interface StoredAccountRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  grade: 10 | 11 | 12;
  role: UserRole;
  vipTier: VIPTier;
  status: 'pending' | 'active' | 'locked';
  provider: AuthProviderType;
  googleSub?: string;
  avatar: string;
  passwordHash: string;
  school: string;
  province: string;
  targetSubjects: string[];
  targetScores: Record<string, number>;
  examDate: string;
  studyHoursPerDay: number;
  allowAIPersonalization: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface PendingOtpRecord {
  email: string;
  purpose: 'activate' | 'reset';
  code: string;
  expiresAt: number;
  attemptsLeft: number;
  lastSentAt: number;
  deliveryMode: 'gmail_sent' | 'local_preview';
  deliveryMessage: string;
}

export interface StoredSessionRecord {
  accountId: string;
  email: string;
  provider: AuthProviderType;
  rememberMe: boolean;
  issuedAt: number;
}

export interface GoogleAccountInput {
  email: string;
  fullName?: string;
  avatar?: string;
  googleSub?: string;
  grade?: 10 | 11 | 12;
}

const ACCOUNTS_KEY = 'astrapeidia_accounts_v1';
const SESSION_KEY = 'astrapeidia_session_v1';

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getStoredAccounts(): StoredAccountRecord[] {
  if (!hasStorage()) return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredAccountRecord[]) : [];
  } catch {
    return [];
  }
}

function saveStoredAccounts(accounts: StoredAccountRecord[]): void {
  if (!hasStorage()) return;
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function toUserProfile(acc: StoredAccountRecord): UserProfile {
  return {
    id: acc.id,
    name: acc.fullName,
    email: acc.email,
    phone: acc.phone,
    avatar: acc.avatar || DEFAULT_AVATAR,
    grade: acc.grade,
    school: acc.school,
    province: acc.province,
    role: acc.role,
    vipTier: acc.vipTier,
    targetSubjects: acc.targetSubjects,
    targetScores: acc.targetScores,
    examDate: acc.examDate,
    allowAIPersonalization: acc.allowAIPersonalization,
    studyHoursPerDay: acc.studyHoursPerDay,
    streakDays: 1,
    lastActive: 'Vừa xong',
    status: acc.status === 'locked' ? 'locked' : 'active',
  };
}

/** Ghi đè cập nhật thông tin hồ sơ vào cache cục bộ (nếu tồn tại bản ghi tương ứng). */
export function syncProfileToLocalStore(userId: string, updates: Partial<UserProfile>): void {
  if (!hasStorage() || !userId || userId === 'guest') return;
  const accounts = getStoredAccounts();
  const idx = accounts.findIndex((a) => a.id === userId);
  if (idx === -1) return;
  const cur = accounts[idx];
  accounts[idx] = {
    ...cur,
    fullName: updates.name ?? cur.fullName,
    phone: updates.phone ?? cur.phone,
    grade: updates.grade ?? cur.grade,
    avatar: updates.avatar ?? cur.avatar,
    vipTier: updates.vipTier ?? cur.vipTier,
    school: updates.school ?? cur.school,
    province: updates.province ?? cur.province,
    targetSubjects: updates.targetSubjects ?? cur.targetSubjects,
    targetScores: updates.targetScores ?? cur.targetScores,
    examDate: updates.examDate ?? cur.examDate,
    studyHoursPerDay: updates.studyHoursPerDay ?? cur.studyHoursPerDay,
    allowAIPersonalization: updates.allowAIPersonalization ?? cur.allowAIPersonalization,
  };
  saveStoredAccounts(accounts);
}

/** Khôi phục tạm hồ sơ từ bộ nhớ phiên cục bộ trước khi `/api/auth/me` xác thực lại. */
export function loadActiveSessionProfile(): UserProfile | null {
  if (!hasStorage()) return null;
  const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const sess = JSON.parse(raw) as StoredSessionRecord;
    const cleanEmail = normalizeEmail(sess.email || '');
    const acc = getStoredAccounts().find(
      (a) => a.id === sess.accountId || (cleanEmail !== '' && normalizeEmail(a.email) === cleanEmail)
    );
    if (!acc || acc.status !== 'active') return null;
    return toUserProfile(acc);
  } catch {
    return null;
  }
}

export function clearActiveSession(): void {
  if (!hasStorage()) return;
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

/** Danh sách các tài khoản Gmail đã lưu trên thiết bị để gợi ý trong hộp thoại Google Auth. */
export function getRegisteredGoogleCandidates(): StoredAccountRecord[] {
  return getStoredAccounts().filter(
    (acc) => acc.provider === 'google' || normalizeEmail(acc.email).endsWith('@gmail.com')
  );
}
