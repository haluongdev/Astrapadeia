import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { authApi, type ApiUser } from '../../services/authApi';
import { isUnauthorized, setUnauthorizedHandler } from '../../services/http/apiClient';
import { clearActiveSession, loadActiveSessionProfile } from '../../services/localAuthStore';
import type { ScreenId, UserProfile, VIPTier } from '../../types';

export interface ServerSessionHandlers {
  makeGuest: () => UserProfile;
  fromApiUser: (user: ApiUser) => UserProfile;
  activeScreenId?: ScreenId;
  onSessionExpired?: (message: string) => void;
}

export const AUTH_SCREENS: ReadonlySet<ScreenId> = new Set<ScreenId>([
  'auth-login',
  'auth-register',
  'auth-otp',
  'auth-forgot',
]);

export const VISIBILITY_REVALIDATE_COOLDOWN_MS = 15_000;

/**
 * Pure decision guard for global 401 responses to guarantee zero redirect loops:
 * - Guest users never trigger session cleanup or redirect (even if a background endpoint returns 401).
 * - Concurrent 401 bursts are deduplicated via `alreadyHandling`.
 * - Logged-in users already standing on an auth screen clear local state without re-navigating.
 */
export function shouldHandleSessionUnauthorized(ctx: {
  user: Pick<UserProfile, 'id' | 'role'>;
  activeScreenId: ScreenId;
  alreadyHandling: boolean;
}): { clearSession: boolean; redirectToLogin: boolean } {
  if (ctx.alreadyHandling) {
    return { clearSession: false, redirectToLogin: false };
  }
  if (ctx.user.id === 'guest' || ctx.user.role === 'guest') {
    return { clearSession: false, redirectToLogin: false };
  }
  return {
    clearSession: true,
    redirectToLogin: !AUTH_SCREENS.has(ctx.activeScreenId),
  };
}

/**
 * Only an explicit HTTP 401 Unauthorized from the server invalidates the active session.
 * Transient network errors, timeouts (408), 5xx outages, or 403 Forbidden must NEVER log the user out.
 */
export function shouldClearSessionOnRevalidateError(error: unknown): boolean {
  return isUnauthorized(error);
}

/**
 * Determines whether a tab `visibilitychange` event should revalidate `/api/auth/me`
 * (to refresh live RBAC permissions or detect force-logout/lockout).
 */
export function canRunVisibilityRevalidate(ctx: {
  visibilityState: string;
  user: Pick<UserProfile, 'id' | 'role'>;
  lastCheckAtMs: number;
  nowMs: number;
  minIntervalMs?: number;
}): boolean {
  if (ctx.visibilityState !== 'visible') return false;
  if (ctx.user.id === 'guest' || ctx.user.role === 'guest') return false;
  const minInterval = ctx.minIntervalMs ?? VISIBILITY_REVALIDATE_COOLDOWN_MS;
  return ctx.nowMs - ctx.lastCheckAtMs >= minInterval;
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
 * Giữ `currentUser` đồng bộ chính xác với phiên cookie `sx_session`, RBAC động & bảng `dang_ky_pre` của Backend:
 *  1. Khôi phục tạm phiên localStorage (nếu có) để tránh chớp UI, nhưng LUÔN xác thực lại với `/api/auth/me`.
 *  2. `/api/auth/me` là nguồn sự thật duy nhất về danh tính, role, `roles`, `permissions` và trạng thái VIP.
 *  3. Bắt 401 toàn cục an toàn: chỉ dọn phiên & chuyển `#02 auth-login` khi người dùng ĐÃ đăng nhập nhận `401`
 *     (tuyệt đối không gây vòng lặp redirect đối với Guest hoặc khi đã ở màn đăng nhập/đăng ký).
 *  4. Khi quay lại tab (`visibilitychange`), đồng bộ lại quyền RBAC theo thời gian thực và phát hiện khóa tài khoản;
 *     KHÔNG đăng xuất nếu gặp lỗi mạng tạm thời / timeout / 5xx.
 *  5. Tự động kiểm tra hạn `vipExpiresAt` và hạ về `free` sạch sẽ khi gói hết hạn.
 */
export function useServerSession(
  currentUser: UserProfile,
  setCurrentUser: Dispatch<SetStateAction<UserProfile>>,
  { makeGuest, fromApiUser, activeScreenId = 'home', onSessionExpired }: ServerSessionHandlers
): void {
  const currentUserRef = useRef<UserProfile>(currentUser);
  const activeScreenIdRef = useRef<ScreenId>(activeScreenId);
  const onSessionExpiredRef = useRef(onSessionExpired);
  const isHandlingUnauthorizedRef = useRef(false);
  const lastVisibilityCheckRef = useRef<number>(Date.now());

  currentUserRef.current = currentUser;
  activeScreenIdRef.current = activeScreenId;
  onSessionExpiredRef.current = onSessionExpired;

  // Reset single-flight lock once user state settles to a new identity or guest
  useEffect(() => {
    if (currentUser.id === 'guest' || currentUser.role === 'guest') {
      isHandlingUnauthorizedRef.current = false;
    }
  }, [currentUser.id, currentUser.role]);

  const handleSessionUnauthorized = (message?: string) => {
    const decision = shouldHandleSessionUnauthorized({
      user: currentUserRef.current,
      activeScreenId: activeScreenIdRef.current,
      alreadyHandling: isHandlingUnauthorizedRef.current,
    });
    if (!decision.clearSession) return;

    isHandlingUnauthorizedRef.current = true;
    clearActiveSession();
    setCurrentUser(makeGuest());

    if (decision.redirectToLogin) {
      onSessionExpiredRef.current?.(
        message || 'Phiên đăng nhập đã hết hạn hoặc bị Quản trị viên thu hồi. Vui lòng đăng nhập lại.'
      );
    }
  };

  // 1. Khôi phục nhanh & luôn xác thực lại phiên cookie + RBAC permissions + VIP với Backend
  useEffect(() => {
    let alive = true;
    const localProfile = loadActiveSessionProfile();
    if (localProfile) {
      setCurrentUser(localProfile);
    }

    authApi
      .me(5000, { skipUnauthorizedHandler: true })
      .then(({ user }) => {
        if (alive && user) {
          lastVisibilityCheckRef.current = Date.now();
          setCurrentUser(fromApiUser(user));
        }
      })
      .catch((err) => {
        if (!alive) return;
        if (shouldClearSessionOnRevalidateError(err)) {
          clearActiveSession();
          setCurrentUser(makeGuest());
        }
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Bắt 401 toàn cục an toàn từ apiClient (ngăn Zombie Session, tuyệt đối không lặp vòng Guest)
  useEffect(() => {
    return setUnauthorizedHandler((event) => {
      handleSessionUnauthorized(event.message);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 3. Revalidate phiên & đồng bộ quyền RBAC động khi quay lại tab (chỉ đăng xuất khi 401 rõ ràng)
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handleVisibilityChange = () => {
      const now = Date.now();
      if (
        !canRunVisibilityRevalidate({
          visibilityState: document.visibilityState,
          user: currentUserRef.current,
          lastCheckAtMs: lastVisibilityCheckRef.current,
          nowMs: now,
        })
      ) {
        return;
      }

      lastVisibilityCheckRef.current = now;
      void authApi
        .me(5000, { skipUnauthorizedHandler: true })
        .then(({ user }) => {
          if (user && currentUserRef.current.id !== 'guest') {
            setCurrentUser(fromApiUser(user));
          }
        })
        .catch((err) => {
          // Tuyệt đối chỉ dọn phiên khi server trả đúng 401 Unauthorized;
          // lỗi mạng tạm thời / timeout (408) / 5xx không làm đăng xuất người dùng.
          if (shouldClearSessionOnRevalidateError(err)) {
            handleSessionUnauthorized(
              err instanceof Error ? err.message : 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi.'
            );
          }
        });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 4. Tự động đồng bộ lại trạng thái VIP từ server khi phiên chuyển sang học sinh hoặc khi sắp hết hạn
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
        .me(5000, { skipUnauthorizedHandler: true })
        .then(({ user }) => {
          if (user) {
            setCurrentUser(fromApiUser(user));
          }
        })
        .catch((err) => {
          if (shouldClearSessionOnRevalidateError(err)) {
            handleSessionUnauthorized();
            return;
          }
          setCurrentUser((prev) =>
            prev.id === currentUser.id ? { ...prev, vipTier: 'free', vipExpiresAt: undefined } : prev
          );
        });
    }, Math.min(remainingMs + 500, 86_400_000));

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id, currentUser.role, currentUser.vipTier, currentUser.vipExpiresAt]);
}
