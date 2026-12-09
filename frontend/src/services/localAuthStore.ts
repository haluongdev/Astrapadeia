/**
 * localAuthStore.ts — Lưu trữ tài khoản thí sinh, phiên đăng nhập, OTP Gmail và Google Auth bằng localStorage.
 *
 * Mục tiêu nghiệp vụ:
 * - Tốc độ đăng ký / đăng nhập / khôi phục phiên < 50ms (luôn < 1s), không bị lỗi 500 khi chưa bật PostgreSQL.
 * - Mọi thông tin thí sinh (họ tên, email, SĐT, khối lớp, trường, tỉnh, mục tiêu, phương thức đăng ký Google/Email)
 *   được lưu tập trung và đồng bộ ổn định theo `id` trong localStorage.
 * - Khi đăng nhập lại bằng Email hoặc Google, hệ thống truy xuất đúng 100% hồ sơ & dữ liệu học tập đã đăng ký.
 */
import type { UserProfile, UserRole, VIPTier } from '../types';
import { API_BASE_URL } from './http/apiClient';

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
const OTP_KEY = 'astrapeidia_pending_otp_v1';
const OTP_TTL_MS = 10 * 60 * 1000; // 10 phút
const OTP_RESEND_COOLDOWN_MS = 20 * 1000; // 20 giây

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s.-]/g, '').trim();
}

/** Băm mật khẩu nhanh đồng bộ (< 1ms) kèm salt cố định của ứng dụng để không lưu mật khẩu trần. */
export function hashPasswordSync(raw: string): string {
  const salted = `astrapeidia_v1::${raw}`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `h1_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Sinh mã OTP 6 chữ số ngẫu nhiên an toàn bằng Web Crypto API. */
export function generateRandomOtp6(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return String(100000 + (buf[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

/** Sinh ID ổn định từ email để dữ liệu học tập gắn chặt với tài khoản. */
function stableAccountId(email: string, prefix = 'stu'): string {
  const clean = normalizeEmail(email);
  let hash = 5381;
  for (let i = 0; i < clean.length; i++) {
    hash = ((hash << 5) + hash + clean.charCodeAt(i)) >>> 0;
  }
  return `user-${prefix}-${hash.toString(36)}`;
}

/** Khởi tạo 4 tài khoản kiểm thử mặc định khớp với HUONG-DAN-CHAY.md. */
function buildSeedAccounts(): StoredAccountRecord[] {
  const defaultPass = hashPasswordSync('ScholyxTest2026!');
  const now = new Date().toISOString();
  return [
    {
      id: 'user-qtv-admin',
      fullName: 'Quản Trị Viên Hệ Thống',
      email: 'admin.qtv@scholyx.edu.vn',
      phone: '0900000001',
      grade: 12,
      role: 'qtv',
      vipTier: 'vip',
      status: 'active',
      provider: 'email',
      avatar: DEFAULT_AVATAR,
      passwordHash: defaultPass,
      school: 'Hệ thống Astrapeidia',
      province: 'Hà Nội',
      targetSubjects: ['toan', 'ly', 'hoa'],
      targetScores: { toan: 9.5, ly: 9.0, hoa: 9.0 },
      examDate: '2027-06-25',
      studyHoursPerDay: 4,
      allowAIPersonalization: true,
      createdAt: now,
      lastLoginAt: now,
    },
    {
      id: 'user-qtnd-editor',
      fullName: 'Quản Trị Nội Dung THPT',
      email: 'editor.qtnd@scholyx.edu.vn',
      phone: '0900000002',
      grade: 12,
      role: 'qtnd',
      vipTier: 'vip',
      status: 'active',
      provider: 'email',
      avatar: DEFAULT_AVATAR,
      passwordHash: defaultPass,
      school: 'Ban Học Thuật Astrapeidia',
      province: 'Hà Nội',
      targetSubjects: ['toan', 'ly', 'anh'],
      targetScores: { toan: 9.0, ly: 9.0, anh: 9.0 },
      examDate: '2027-06-25',
      studyHoursPerDay: 3,
      allowAIPersonalization: true,
      createdAt: now,
      lastLoginAt: now,
    },
    {
      id: 'user-student-vip',
      fullName: 'Nguyễn Minh Khôi (PRE)',
      email: 'vip1.hocsinh@scholyx.edu.vn',
      phone: '0981234568',
      grade: 12,
      role: 'student',
      vipTier: 'vip',
      status: 'active',
      provider: 'email',
      avatar: DEFAULT_AVATAR,
      passwordHash: defaultPass,
      school: 'THPT Chu Văn An',
      province: 'Hà Nội',
      targetSubjects: ['toan', 'ly', 'anh'],
      targetScores: { toan: 9.2, ly: 8.8, anh: 9.0 },
      examDate: '2027-06-25',
      studyHoursPerDay: 3.5,
      allowAIPersonalization: true,
      createdAt: now,
      lastLoginAt: now,
    },
    {
      id: 'user-student-free',
      fullName: 'Trần Bảo Ngọc',
      email: 'free1.hocsinh@scholyx.edu.vn',
      phone: '0981234567',
      grade: 12,
      role: 'student',
      vipTier: 'free',
      status: 'active',
      provider: 'email',
      avatar: DEFAULT_AVATAR,
      passwordHash: defaultPass,
      school: 'THPT Chuyên Nguyễn Huệ',
      province: 'Hà Nội',
      targetSubjects: ['toan', 'van', 'anh'],
      targetScores: { toan: 8.5, van: 8.2, anh: 8.8 },
      examDate: '2027-06-25',
      studyHoursPerDay: 2.5,
      allowAIPersonalization: true,
      createdAt: now,
      lastLoginAt: now,
    },
  ];
}

/** Đọc toàn bộ danh sách tài khoản trong localStorage (tự đảm bảo có 4 tài khoản mẫu). */
export function getStoredAccounts(): StoredAccountRecord[] {
  if (!hasStorage()) return buildSeedAccounts();
  let list: StoredAccountRecord[] = [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch {
    list = [];
  }

  const seeds = buildSeedAccounts();
  let changed = false;
  for (const seed of seeds) {
    if (!list.some((acc) => normalizeEmail(acc.email) === normalizeEmail(seed.email))) {
      list.push(seed);
      changed = true;
    }
  }
  if (changed || !localStorage.getItem(ACCOUNTS_KEY)) {
    saveStoredAccounts(list);
  }
  return list;
}

export function saveStoredAccounts(accounts: StoredAccountRecord[]): void {
  if (!hasStorage()) return;
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function findAccountByIdentifier(identifier: string): StoredAccountRecord | undefined {
  const cleanEmail = normalizeEmail(identifier);
  const cleanPhone = normalizePhone(identifier);
  return getStoredAccounts().find(
    (acc) =>
      normalizeEmail(acc.email) === cleanEmail ||
      (cleanPhone.length >= 9 && normalizePhone(acc.phone) === cleanPhone)
  );
}

export function findAccountById(id: string): StoredAccountRecord | undefined {
  return getStoredAccounts().find((acc) => acc.id === id);
}

export function toUserProfile(acc: StoredAccountRecord): UserProfile {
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

/** Ghi đè cập nhật thông tin hồ sơ thí sinh vào localStorage để đăng nhập lại giữ nguyên dữ liệu. */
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

/** Lưu & đọc phiên đăng nhập hiện tại (hỗ trợ Ghi nhớ đăng nhập). */
export function saveActiveSession(account: StoredAccountRecord, rememberMe = true): void {
  if (!hasStorage()) return;
  const payload: StoredSessionRecord = {
    accountId: account.id,
    email: account.email,
    provider: account.provider,
    rememberMe,
    issuedAt: Date.now(),
  };
  const serialized = JSON.stringify(payload);
  if (rememberMe) {
    localStorage.setItem(SESSION_KEY, serialized);
    sessionStorage.removeItem(SESSION_KEY);
  } else {
    sessionStorage.setItem(SESSION_KEY, serialized);
    localStorage.removeItem(SESSION_KEY);
  }
}

export function loadActiveSessionProfile(): UserProfile | null {
  if (!hasStorage()) return null;
  const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const sess = JSON.parse(raw) as StoredSessionRecord;
    const acc = findAccountById(sess.accountId) || findAccountByIdentifier(sess.email);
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

/** Quản lý mã OTP ngẫu nhiên lưu trong localStorage. */
export function getPendingOtp(email?: string): PendingOtpRecord | null {
  if (!hasStorage()) return null;
  try {
    const raw = localStorage.getItem(OTP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingOtpRecord;
    if (email && normalizeEmail(parsed.email) !== normalizeEmail(email)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePendingOtp(record: PendingOtpRecord | null): void {
  if (!hasStorage()) return;
  if (!record) {
    localStorage.removeItem(OTP_KEY);
    return;
  }
  localStorage.setItem(OTP_KEY, JSON.stringify(record));
}

/** Gọi Backend gửi mã OTP ngẫu nhiên tới Gmail học sinh (không chặn UI quá 800ms). */
export async function dispatchOtpToGmail(
  email: string,
  fullName: string,
  otpCode: string,
  purpose: 'activate' | 'reset'
): Promise<{ deliveryMode: 'gmail_sent' | 'local_preview'; message: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 900);
  try {
    const resp = await fetch(`${API_BASE_URL}/api/auth/send-otp-mail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ email, fullName, otpCode, purpose }),
    });
    if (resp.ok) {
      const data = await resp.json().catch(() => ({}));
      if (data.deliveryMode === 'gmail_sent') {
        return {
          deliveryMode: 'gmail_sent',
          message: data.message || `Đã gửi mã OTP 6 số tới hộp thư ${email}.`,
        };
      }
      return {
        deliveryMode: 'local_preview',
        message:
          data.message ||
          `Đã tạo mã OTP ngẫu nhiên gửi tới ${email}. Kiểm tra Gmail hoặc hộp thư OTP nhanh bên dưới.`,
      };
    }
  } catch {
    // Fallback nhanh < 1s khi backend chưa bật SMTP hoặc timeout
  } finally {
    window.clearTimeout(timer);
  }
  return {
    deliveryMode: 'local_preview',
    message: `Đã tạo mã OTP ngẫu nhiên cho ${email}. Bạn có thể xem mã ngay trong hộp thư OTP nhanh bên dưới.`,
  };
}

/** 1. Đăng ký tài khoản bằng Email/Gmail + sinh mã OTP ngẫu nhiên 6 số (< 1s). */
export async function registerAccountLocal(params: {
  fullName: string;
  email: string;
  grade: 10 | 11 | 12;
  password: string;
  phone?: string;
}): Promise<{
  success: boolean;
  message: string;
  otpRecord?: PendingOtpRecord;
}> {
  const cleanEmail = normalizeEmail(params.email);
  const accounts = getStoredAccounts();
  const existingIdx = accounts.findIndex((a) => normalizeEmail(a.email) === cleanEmail);

  if (existingIdx !== -1 && accounts[existingIdx].status === 'active') {
    return {
      success: false,
      message: 'Email này đã được đăng ký và kích hoạt. Vui lòng chuyển sang Đăng nhập.',
    };
  }

  const now = new Date().toISOString();
  const account: StoredAccountRecord = {
    id: existingIdx !== -1 ? accounts[existingIdx].id : stableAccountId(cleanEmail),
    fullName: params.fullName.trim(),
    email: cleanEmail,
    phone: params.phone?.trim() || '',
    grade: params.grade,
    role: 'student',
    vipTier: 'free',
    status: 'pending',
    provider: 'email',
    avatar: DEFAULT_AVATAR,
    passwordHash: hashPasswordSync(params.password),
    school: '',
    province: '',
    targetSubjects: ['toan', 'ly', 'anh'],
    targetScores: { toan: 8.5, ly: 8.0, anh: 8.5 },
    examDate: '2027-06-25',
    studyHoursPerDay: 3,
    allowAIPersonalization: true,
    createdAt: existingIdx !== -1 ? accounts[existingIdx].createdAt : now,
    lastLoginAt: now,
  };

  if (existingIdx !== -1) {
    accounts[existingIdx] = account;
  } else {
    accounts.unshift(account);
  }
  saveStoredAccounts(accounts);

  const otpCode = generateRandomOtp6();
  const otpRecord: PendingOtpRecord = {
    email: cleanEmail,
    purpose: 'activate',
    code: otpCode,
    expiresAt: Date.now() + OTP_TTL_MS,
    attemptsLeft: 5,
    lastSentAt: Date.now(),
    deliveryMode: 'local_preview',
    deliveryMessage: `Đã gửi mã OTP ngẫu nhiên 6 chữ số tới ${cleanEmail}. Kiểm tra Gmail hoặc Hộp thư OTP nhanh bên dưới.`,
  };
  savePendingOtp(otpRecord);

  // Gửi email OTP tới Gmail chạy nền để thao tác đăng ký luôn hoàn tất < 50ms
  void dispatchOtpToGmail(cleanEmail, account.fullName, otpCode, 'activate').then((dispatch) => {
    const latest = getPendingOtp(cleanEmail);
    if (latest && latest.code === otpCode) {
      const updated: PendingOtpRecord = {
        ...latest,
        deliveryMode: dispatch.deliveryMode,
        deliveryMessage: dispatch.message,
      };
      savePendingOtp(updated);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('astrapeidia:otp-updated', { detail: updated }));
      }
    }
  });

  return {
    success: true,
    message: otpRecord.deliveryMessage,
    otpRecord,
  };
}

/** 2. Gửi lại mã OTP ngẫu nhiên mới về Gmail. */
export async function resendOtpLocal(
  email: string,
  purpose: 'activate' | 'reset' = 'activate'
): Promise<{ success: boolean; message: string; otpRecord?: PendingOtpRecord }> {
  const cleanEmail = normalizeEmail(email);
  const acc = findAccountByIdentifier(cleanEmail);
  if (!acc) {
    return { success: false, message: 'Không tìm thấy tài khoản với email này.' };
  }

  const current = getPendingOtp(cleanEmail);
  if (current && Date.now() - current.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - current.lastSentAt)) / 1000);
    return { success: false, message: `Vui lòng đợi ${waitSec} giây trước khi gửi lại mã OTP.` };
  }

  const otpCode = generateRandomOtp6();
  const otpRecord: PendingOtpRecord = {
    email: cleanEmail,
    purpose,
    code: otpCode,
    expiresAt: Date.now() + OTP_TTL_MS,
    attemptsLeft: 5,
    lastSentAt: Date.now(),
    deliveryMode: 'local_preview',
    deliveryMessage: `Đã gửi mã OTP ngẫu nhiên mới tới ${cleanEmail}.`,
  };
  savePendingOtp(otpRecord);

  void dispatchOtpToGmail(cleanEmail, acc.fullName, otpCode, purpose).then((dispatch) => {
    const latest = getPendingOtp(cleanEmail);
    if (latest && latest.code === otpCode) {
      const updated: PendingOtpRecord = {
        ...latest,
        deliveryMode: dispatch.deliveryMode,
        deliveryMessage: dispatch.message,
      };
      savePendingOtp(updated);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('astrapeidia:otp-updated', { detail: updated }));
      }
    }
  });

  return { success: true, message: otpRecord.deliveryMessage, otpRecord };
}

/** 3. Xác thực mã OTP kích hoạt tài khoản & tự động đăng nhập luôn (< 10ms). */
export function verifyActivationOtpLocal(
  email: string,
  inputCode: string
): { success: boolean; message: string; user?: UserProfile } {
  const cleanEmail = normalizeEmail(email);
  const record = getPendingOtp(cleanEmail);
  if (!record || record.purpose !== 'activate') {
    return {
      success: false,
      message: 'Không tìm thấy mã OTP đang chờ xác thực. Vui lòng nhấn "Gửi lại mã OTP".',
    };
  }
  if (Date.now() > record.expiresAt) {
    return { success: false, message: 'Mã OTP đã hết hạn (quá 10 phút). Vui lòng gửi lại mã mới.' };
  }
  if (record.attemptsLeft <= 0) {
    return { success: false, message: 'Bạn đã nhập sai quá 5 lần. Vui lòng yêu cầu mã OTP mới.' };
  }
  if (record.code !== inputCode.trim()) {
    const nextAttempts = Math.max(0, record.attemptsLeft - 1);
    savePendingOtp({ ...record, attemptsLeft: nextAttempts });
    return {
      success: false,
      message: `Mã OTP không đúng. Bạn còn ${nextAttempts} lần thử.`,
    };
  }

  const accounts = getStoredAccounts();
  const idx = accounts.findIndex((a) => normalizeEmail(a.email) === cleanEmail);
  if (idx === -1) {
    return { success: false, message: 'Không tìm thấy hồ sơ đăng ký tương ứng.' };
  }

  accounts[idx] = {
    ...accounts[idx],
    status: 'active',
    lastLoginAt: new Date().toISOString(),
  };
  saveStoredAccounts(accounts);
  savePendingOtp(null);
  saveActiveSession(accounts[idx], true);

  return {
    success: true,
    message: 'Xác thực OTP thành công! Đang đưa bạn vào không gian học tập Astrapeidia...',
    user: toUserProfile(accounts[idx]),
  };
}

/** 4. Đăng nhập bằng Email / SĐT + Mật khẩu từ localStorage (< 10ms). */
export function loginWithPasswordLocal(
  identifier: string,
  password: string,
  rememberMe = true
): { success: boolean; message: string; user?: UserProfile; needsOtp?: boolean; pendingEmail?: string } {
  const acc = findAccountByIdentifier(identifier);
  if (!acc) {
    return {
      success: false,
      message: 'Tài khoản chưa tồn tại trên hệ thống. Vui lòng kiểm tra lại email hoặc đăng ký mới.',
    };
  }
  if (acc.status === 'locked') {
    return {
      success: false,
      message: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Quản trị viên.',
    };
  }
  if (acc.provider === 'google' && !acc.passwordHash) {
    return {
      success: false,
      message: 'Tài khoản này được đăng ký bằng Google. Vui lòng nhấn "Đăng nhập nhanh với Google".',
    };
  }
  if (acc.passwordHash !== hashPasswordSync(password)) {
    return {
      success: false,
      message: 'Mật khẩu không chính xác. Vui lòng kiểm tra lại.',
    };
  }
  if (acc.status === 'pending') {
    return {
      success: false,
      needsOtp: true,
      pendingEmail: acc.email,
      message: 'Tài khoản chưa xác thực OTP Gmail. Vui lòng nhập mã OTP để kích hoạt.',
    };
  }

  const accounts = getStoredAccounts();
  const idx = accounts.findIndex((a) => a.id === acc.id);
  if (idx !== -1) {
    accounts[idx] = { ...accounts[idx], lastLoginAt: new Date().toISOString() };
    saveStoredAccounts(accounts);
    saveActiveSession(accounts[idx], rememberMe);
    return {
      success: true,
      message: 'Đăng nhập thành công!',
      user: toUserProfile(accounts[idx]),
    };
  }

  saveActiveSession(acc, rememberMe);
  return { success: true, message: 'Đăng nhập thành công!', user: toUserProfile(acc) };
}

/** 5. Đăng ký nhanh bằng tài khoản Google (< 20ms). */
export function registerWithGoogleLocal(input: GoogleAccountInput): {
  success: boolean;
  message: string;
  user?: UserProfile;
  isExisting?: boolean;
} {
  const cleanEmail = normalizeEmail(input.email);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, message: 'Vui lòng nhập hoặc chọn địa chỉ Gmail hợp lệ.' };
  }

  const accounts = getStoredAccounts();
  const existingIdx = accounts.findIndex((a) => normalizeEmail(a.email) === cleanEmail);
  const now = new Date().toISOString();

  if (existingIdx !== -1) {
    const existing = accounts[existingIdx];
    if (existing.status === 'locked') {
      return { success: false, message: 'Tài khoản Google này đang bị khóa.' };
    }
    const updated: StoredAccountRecord = {
      ...existing,
      status: 'active',
      googleSub: input.googleSub || existing.googleSub || `gg_${Date.now()}`,
      avatar: input.avatar || existing.avatar || DEFAULT_AVATAR,
      fullName: existing.fullName || input.fullName?.trim() || cleanEmail.split('@')[0],
      lastLoginAt: now,
    };
    accounts[existingIdx] = updated;
    saveStoredAccounts(accounts);
    saveActiveSession(updated, true);
    return {
      success: true,
      isExisting: true,
      message: 'Tài khoản Google này đã tồn tại — đã đăng nhập và khôi phục dữ liệu của bạn!',
      user: toUserProfile(updated),
    };
  }

  const displayName =
    input.fullName?.trim() ||
    cleanEmail
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const newAccount: StoredAccountRecord = {
    id: stableAccountId(cleanEmail, 'gg'),
    fullName: displayName,
    email: cleanEmail,
    phone: '',
    grade: input.grade || 12,
    role: 'student',
    vipTier: 'free',
    status: 'active',
    provider: 'google',
    googleSub: input.googleSub || `gg_${Date.now()}`,
    avatar: input.avatar || DEFAULT_AVATAR,
    passwordHash: '',
    school: '',
    province: '',
    targetSubjects: ['toan', 'ly', 'anh'],
    targetScores: { toan: 8.5, ly: 8.0, anh: 8.5 },
    examDate: '2027-06-25',
    studyHoursPerDay: 3,
    allowAIPersonalization: true,
    createdAt: now,
    lastLoginAt: now,
  };

  accounts.unshift(newAccount);
  saveStoredAccounts(accounts);
  saveActiveSession(newAccount, true);

  return {
    success: true,
    isExisting: false,
    message: 'Đăng ký nhanh bằng Google thành công!',
    user: toUserProfile(newAccount),
  };
}

/** 6. Đăng nhập nhanh bằng tài khoản Google — truy xuất chính xác dữ liệu tài khoản đã đăng ký (< 20ms). */
export function loginWithGoogleLocal(input: GoogleAccountInput): {
  success: boolean;
  message: string;
  user?: UserProfile;
  notRegistered?: boolean;
} {
  const cleanEmail = normalizeEmail(input.email);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, message: 'Vui lòng chọn hoặc nhập địa chỉ Gmail hợp lệ.' };
  }

  const accounts = getStoredAccounts();
  const idx = accounts.findIndex((a) => normalizeEmail(a.email) === cleanEmail);
  if (idx === -1) {
    return {
      success: false,
      notRegistered: true,
      message: `Tài khoản Google (${cleanEmail}) chưa được đăng ký trên Astrapeidia. Bạn có thể đăng ký nhanh ngay bên dưới.`,
    };
  }

  const existing = accounts[idx];
  if (existing.status === 'locked') {
    return { success: false, message: 'Tài khoản này đang bị tạm khóa.' };
  }

  const updated: StoredAccountRecord = {
    ...existing,
    status: 'active',
    googleSub: input.googleSub || existing.googleSub || `gg_${Date.now()}`,
    avatar: input.avatar || existing.avatar || DEFAULT_AVATAR,
    lastLoginAt: new Date().toISOString(),
  };
  accounts[idx] = updated;
  saveStoredAccounts(accounts);
  saveActiveSession(updated, true);

  return {
    success: true,
    message: `Chào mừng ${updated.fullName} quay trở lại Astrapeidia!`,
    user: toUserProfile(updated),
  };
}

/** 7. Quên mật khẩu & Đặt lại mật khẩu bằng OTP ngẫu nhiên gửi về Gmail. */
export async function requestPasswordResetOtpLocal(email: string): Promise<{
  success: boolean;
  message: string;
  otpRecord?: PendingOtpRecord;
}> {
  const cleanEmail = normalizeEmail(email);
  const acc = findAccountByIdentifier(cleanEmail);
  if (!acc) {
    return { success: false, message: 'Email này chưa được đăng ký trong hệ thống.' };
  }
  const otpCode = generateRandomOtp6();
  const dispatch = await dispatchOtpToGmail(cleanEmail, acc.fullName, otpCode, 'reset');
  const otpRecord: PendingOtpRecord = {
    email: cleanEmail,
    purpose: 'reset',
    code: otpCode,
    expiresAt: Date.now() + OTP_TTL_MS,
    attemptsLeft: 5,
    lastSentAt: Date.now(),
    deliveryMode: dispatch.deliveryMode,
    deliveryMessage: dispatch.message,
  };
  savePendingOtp(otpRecord);
  return { success: true, message: dispatch.message, otpRecord };
}

export function resetPasswordWithOtpLocal(
  email: string,
  code: string,
  newPassword: string
): { success: boolean; message: string } {
  const cleanEmail = normalizeEmail(email);
  const record = getPendingOtp(cleanEmail);
  if (!record || record.purpose !== 'reset') {
    return { success: false, message: 'Không tìm thấy yêu cầu đặt lại mật khẩu hợp lệ.' };
  }
  if (Date.now() > record.expiresAt) {
    return { success: false, message: 'Mã OTP đã hết hạn. Vui lòng gửi lại yêu cầu mới.' };
  }
  if (record.code !== code.trim()) {
    return { success: false, message: 'Mã OTP xác nhận không chính xác.' };
  }

  const accounts = getStoredAccounts();
  const idx = accounts.findIndex((a) => normalizeEmail(a.email) === cleanEmail);
  if (idx === -1) {
    return { success: false, message: 'Không tìm thấy tài khoản.' };
  }
  accounts[idx] = {
    ...accounts[idx],
    passwordHash: hashPasswordSync(newPassword),
    status: 'active',
  };
  saveStoredAccounts(accounts);
  savePendingOtp(null);
  return { success: true, message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.' };
}

/** Danh sách các tài khoản Gmail đã đăng ký trên thiết bị để chọn nhanh khi dùng Google Auth. */
export function getRegisteredGoogleCandidates(): StoredAccountRecord[] {
  return getStoredAccounts().filter(
    (acc) => acc.provider === 'google' || normalizeEmail(acc.email).endsWith('@gmail.com')
  );
}
