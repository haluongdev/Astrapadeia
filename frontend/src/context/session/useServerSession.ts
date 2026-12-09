import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { authApi, type ApiUser } from '../../services/authApi';
import { preApi } from '../../services/preApi';
import { learningApi } from '../../services/learningApi';
import { loadActiveSessionProfile } from '../../services/localAuthStore';
import { saveUserScopedData } from '../persistence/localStore';
import type { UserProfile } from '../../types';

export interface ServerSessionHandlers {
  makeGuest: () => UserProfile;
  fromApiUser: (user: ApiUser) => UserProfile;
}

/**
 * Giữ `currentUser` đồng bộ siêu nhanh (< 10ms):
 *  1. Ưu tiên khôi phục ngay phiên đã lưu trong localStorage / sessionStorage (không chờ DB timeout, không bật alert lỗi).
 *  2. Nếu chưa có phiên local, thử kiểm tra phiên cookie `/api/auth/me` trong im lặng (không block UI).
 *  3. Nếu backend PostgreSQL đang hoạt động, âm thầm nạp thêm hồ sơ & tiến độ học tập.
 */
export function useServerSession(
  currentUser: UserProfile,
  setCurrentUser: Dispatch<SetStateAction<UserProfile>>,
  { fromApiUser }: ServerSessionHandlers
): void {
  // 1. Khôi phục phiên đăng nhập ngay khi mở trang (< 10ms)
  useEffect(() => {
    let alive = true;
    const localProfile = loadActiveSessionProfile();
    if (localProfile) {
      setCurrentUser(localProfile);
      return () => {
        alive = false;
      };
    }

    // Chỉ thử đồng bộ cookie backend âm thầm khi chưa có phiên local
    authApi
      .me()
      .then(({ user }) => {
        if (alive && user) setCurrentUser(fromApiUser(user));
      })
      .catch(() => {
        // Im lặng khi backend/DB chưa bật — giữ trạng thái khách mượt mà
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

  // 3. Đồng bộ tiến độ học tập từ server nếu có
  useEffect(() => {
    if (currentUser.id === 'guest' || currentUser.role !== 'student') return;
    const accountId = currentUser.id;
    let alive = true;
    void learningApi
      .listLessons()
      .then((res) => {
        if (!alive || !Array.isArray(res.progress)) return;
        const completed = res.progress.filter((p) => p.da_hoan_thanh).map((p) => p.ma_bai_giang);
        const favs = res.progress.filter((p) => p.la_yeu_thich).map((p) => p.ma_bai_giang);
        if (completed.length > 0) saveUserScopedData(accountId, 'completed_lessons', completed);
        if (favs.length > 0) saveUserScopedData(accountId, 'fav_lessons', favs);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentUser.id, currentUser.role]);
}
