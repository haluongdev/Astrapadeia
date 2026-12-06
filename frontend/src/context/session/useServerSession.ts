import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { authApi, type ApiUser } from '../../services/authApi';
import { preApi } from '../../services/preApi';
import { learningApi } from '../../services/learningApi';
import { isUnauthorized } from '../../services/http/apiClient';
import { saveUserScopedData } from '../persistence/localStore';
import type { UserProfile } from '../../types';

/** Interval between background session re-validations (ms). */
const SESSION_VERIFY_INTERVAL_MS = 15_000;

export interface ServerSessionHandlers {
  makeGuest: () => UserProfile;
  fromApiUser: (user: ApiUser) => UserProfile;
}

/**
 * Keeps `currentUser` in sync with the backend session:
 *
 *  1. On mount — resolve the real identity from /auth/me (never trust localStorage for auth).
 *  2. While signed in — poll /auth/me so a server-side revocation (QTV force-logout, role change)
 *     logs the tab out even when idle.
 *  3. For students — hydrate the PostgreSQL profile and the simulated PRE entitlement after login / F5.
 */
export function useServerSession(
  currentUser: UserProfile,
  setCurrentUser: Dispatch<SetStateAction<UserProfile>>,
  { makeGuest, fromApiUser }: ServerSessionHandlers
): void {
  // 1. Initial identity resolution.
  useEffect(() => {
    let alive = true;
    authApi
      .me()
      .then(({ user }) => {
        if (alive) setCurrentUser(fromApiUser(user));
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setCurrentUser(makeGuest());
        if (!isUnauthorized(error)) {
          console.error('Session check failed:', error);
          window.alert('Khong the kiem tra phien dang nhap. Vui long kiem tra ket noi va tai lai trang.');
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Background revocation detection.
  useEffect(() => {
    if (currentUser.id === 'guest') return;
    let alive = true;
    let pending = false;
    const verify = async () => {
      if (!alive || pending) return;
      pending = true;
      try {
        await authApi.me();
      } catch (error: unknown) {
        if (alive && isUnauthorized(error)) {
          setCurrentUser(makeGuest());
          window.alert('Phiên đăng nhập đã kết thúc hoặc bị quản trị viên thu hồi. Vui lòng đăng nhập lại.');
        }
      } finally {
        pending = false;
      }
    };
    const interval = window.setInterval(() => void verify(), SESSION_VERIFY_INTERVAL_MS);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id]);

  // 3a. Student profile hydration (PostgreSQL is the source of truth after /auth/me).
  useEffect(() => {
    if (currentUser.id === 'guest' || currentUser.role !== 'student') return;
    let alive = true;
    const requestedId = currentUser.id;
    authApi
      .profile()
      .then((result) => {
        if (!alive || result.user?.id !== requestedId || !result.profile) return;
        const p = result.profile;
        const serverScores = p.target_scores && typeof p.target_scores === 'object' ? p.target_scores : {};
        const { __scholyxStudyHours, ...subjectScores } = serverScores as Record<string, any>;
        setCurrentUser((prev) =>
          prev.id !== requestedId
            ? prev
            : {
                ...prev,
                school: p.school ?? '',
                province: p.province ?? '',
                targetSubjects: Array.isArray(p.selected_subjects) ? p.selected_subjects : [],
                targetScores: subjectScores,
                studyHoursPerDay: typeof __scholyxStudyHours === 'number' ? __scholyxStudyHours : prev.studyHoursPerDay,
                examDate: p.target_exam_date ? String(p.target_exam_date).slice(0, 10) : prev.examDate,
                allowAIPersonalization: Boolean(p.ai_personalization),
              }
        );
      })
      .catch((error: unknown) => {
        if (alive) console.warn('Student profile rehydration failed:', error);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id]);

  // 3b. Simulated PRE entitlement (owned exclusively by the demo endpoint; never persisted locally).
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
          return prev; // do not overwrite other legitimate entitlements
        });
      })
      .catch((error) => {
        if (alive) console.warn('Không xác minh được quyền PRE mô phỏng:', error);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id, currentUser.role]);

  // 3c. Hydrate server-side lesson progress & mistakes across devices so two devices share progress.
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
