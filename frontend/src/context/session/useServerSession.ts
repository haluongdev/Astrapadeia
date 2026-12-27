import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { authApi, type ApiUser } from '../../services/authApi';
import { isUnauthorized } from '../../services/http/apiClient';
import { clearActiveSession, loadActiveSessionProfile } from '../../services/localAuthStore';
import type { UserProfile, VIPTier } from '../../types';

export interface ServerSessionHandlers {
  makeGuest: () => UserProfile;
  fromApiUser: (user: ApiUser) => UserProfile;
}

/**
 * Chuẩn hóa trạng thái VIP duy nhất từ payload Backend (`dang_ky_pre`).
 * Không tin cờ VIP lưu trong `localStorage`; tự động hạ về `free` khi hết hạn hoặc bị thu hồi.
 */
export function resolveServerVipStatus(
  user: Pick<ApiUser, 'role' | 'vipTier' | 'vipExpiresAt'>,
  nowMs: number = Date.now()
): { vipTier: VIPTier; vipExpiresAt?: string } {
  if (user.role !== 'student') {
    return { vipTier: 'free', vipExpiresAt: undefined };
  }
  if (user.vipTier === 'vip') {
    if (!user.vipExpiresAt) {
      return { vipTier: 'vip', vipExpiresAt: undefined };
    }
    const expiresMs = Date.parse(user.vipExpiresAt);
    if (!Number.isNaN(expiresMs) && expiresMs > nowMs) {
      return { vipTier: 'vip', vipExpiresAt: user.vipExpiresAt };
    }
  }
  return { vipTier: 'free', vipExpiresAt: undefined };
}

/**
 * Chỉ hiển thị khung Hộp thư OTP nhanh trong môi trường local development.
 */
export function canShowDevOtpPreview(
  isDev: boolean,
  hostname: string,
  devOtp?: string | null
): boolean {
  return (
    isDev &&
    (hostname === 'localhost' || hostname === '127.0.0.1') &&
    typeof devOtp === 'string' &&
    /^\d{6}$/.test(devOtp)
  );
}

/**
 * Chỉ cho phép học sinh đã đăng nhập thật (không phải Guest / QTND / QTV) khởi tạo thanh toán VIP.
 */
export function canInitiateStudentVipCheckout(user: Pick<UserProfile, 'id' | 'role'>): boolean {
  return user.id !== 'guest' && user.role === 'student';
}

/**
 * Giữ `currentUser` đồng bộ chính xác với phiên cookie `sx_session` & bảng `dang_ky_pre` của Backend:
 *  1. Khôi phục tạm phiên localStorage (nếu có) để tránh chớp UI, nhưng LUÔN xác thực lại với `/api/auth/me`.
 *  2. `/api/auth/me` là nguồn sự thật duy nhất về danh tính, role và trạng thái VIP (`vipTier`, `vipExpiresAt`).
 *  3. Nếu `/api/auth/me` trả về 401 (chưa có cookie hoặc phiên hết hạn/bị thu hồi) →
 *     xóa phiên local bị lệch cho TẤT CẢ các vai trò (`student`, `qtnd`, `qtv`) để loại bỏ phiên "zombie".
 *  4. Tự động kiểm tra hạn `vipExpiresAt` và hạ về `free` sạch sẽ khi gói hết hạn (không xóa lịch sử học tập).
 */
export function useServerSession(
  currentUser: UserProfile,
  setCurrentUser: Dispatch<SetStateAction<UserProfile>>,
  { makeGuest, fromApiUser }: ServerSessionHandlers
): void {
  // 1. Khôi phục nhanh & luôn xác thực lại phiên cookie + VIP với Backend
  useEffect(() => {
    let alive = true;
    const localProfile = loadActiveSessionProfile();
    if (localProfile) {
      setCurrentUser(localProfile);
    }

    authApi
      .me(5000)
      .then(({ user }) => {
        if (alive && user) {
          setCurrentUser(fromApiUser(user));
        }
      })
      .catch((err) => {
        if (!alive) return;
        if (isUnauthorized(err)) {
          clearActiveSession();
          setCurrentUser(makeGuest());
        }
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Tự động đồng bộ lại trạng thái VIP từ server khi phiên chuyển sang học sinh hoặc khi sắp hết hạn
  useEffect(() => {
    if (currentUser.id === 'guest' || currentUser.role !== 'student') return;
    if (currentUser.vipTier !== 'vip' || !currentUser.vipExpiresAt) return;

    const expiresMs = Date.parse(currentUser.vipExpiresAt);
    if (Number.isNaN(expiresMs)) return;

    const remainingMs = expiresMs - Date.now();
    if (remainingMs <= 0) {
      setCurrentUser((prev) =>
        prev.id === currentUser.id ? { ...prev, vipTier: 'free', vipExpiresAt: undefined } : prev
      );
      return;
    }

    // Hẹn lịch tự động hạ cấp ngay thời điểm gói VIP hết hạn (tối đa giới hạn setTimeout 24h)
    const timer = window.setTimeout(() => {
      void authApi
        .me(5000)
        .then(({ user }) => {
          if (user) {
            setCurrentUser(fromApiUser(user));
          }
        })
        .catch(() => {
          setCurrentUser((prev) =>
            prev.id === currentUser.id ? { ...prev, vipTier: 'free', vipExpiresAt: undefined } : prev
          );
        });
    }, Math.min(remainingMs + 500, 86_400_000));

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id, currentUser.role, currentUser.vipTier, currentUser.vipExpiresAt]);
}
