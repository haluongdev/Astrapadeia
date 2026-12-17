import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { authApi, type ApiUser } from '../../services/authApi';
import { isUnauthorized } from '../../services/http/apiClient';
import { preApi } from '../../services/preApi';
import { clearActiveSession, loadActiveSessionProfile } from '../../services/localAuthStore';
import type { UserProfile } from '../../types';

export interface ServerSessionHandlers {
  makeGuest: () => UserProfile;
  fromApiUser: (user: ApiUser) => UserProfile;
}

/**
 * Giữ `currentUser` đồng bộ chính xác với phiên cookie `sx_session` của Backend:
 *  1. Khôi phục tạm phiên localStorage (nếu có) để tránh chớp UI, nhưng LUÔN xác thực lại với `/api/auth/me`.
 *  2. Nếu `/api/auth/me` trả về user hợp lệ → đồng bộ `currentUser` theo server (UUID & role thật).
 *  3. Nếu `/api/auth/me` trả về 401 (chưa có cookie hoặc phiên hết hạn) và phiên local là QTND/QTV →
 *     xóa phiên local bị lệch cookie để tránh lỗi "Vui lòng đăng nhập để tiếp tục" trên các màn CMS/Admin.
 *  4. Nếu backend chưa bật (lỗi mạng) → giữ phiên local hoạt động offline mượt mà.
 */
export function useServerSession(
  currentUser: UserProfile,
  setCurrentUser: Dispatch<SetStateAction<UserProfile>>,
  { makeGuest, fromApiUser }: ServerSessionHandlers
): void {
  // 1. Khôi phục nhanh & luôn xác thực lại phiên cookie với Backend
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
        if (
          isUnauthorized(err) &&
          localProfile &&
          (localProfile.role === 'qtnd' || localProfile.role === 'qtv')
        ) {
          clearActiveSession();
          setCurrentUser(makeGuest());
        }
        // Giữ nguyên khi backend/DB offline (lỗi mạng) hoặc tài khoản học sinh cục bộ
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Đồng bộ quyền PRE mô phỏng (chỉ cập nhật khi server trả về hợp lệ, không ghi đè lỗi)
  useEffect(() => {
    if (currentUser.id === 'guest' || currentUser.role !== 'student') return;
    const accountId = currentUser.id;
    let alive = true;
    void preApi
      .demoEntitlement()
      .then((data) => {
        if (!alive || !data?.simulation) return;
        setCurrentUser((prev) => {
          if (prev.id !== accountId) return prev;
          if (data.active && data.expiresAt && Date.parse(data.expiresAt) > Date.now()) {
            return { ...prev, vipTier: 'vip', vipExpiresAt: data.expiresAt };
          }
          return prev;
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id, currentUser.role]);
}
