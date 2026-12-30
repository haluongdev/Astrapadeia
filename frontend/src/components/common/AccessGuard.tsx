import React from 'react';
import { AlertCircle, Crown, LogIn, Play, ShieldCheck, UserPlus } from 'lucide-react';
import type { ScreenId, ScreenMetadata } from '../../types';
import type { ScreenAccessResult } from '../../routes/screenRegistry';
import { DEFAULT_SYSTEM_LIMITS } from '../../utils/studentPhase2Helpers';
import { getVipUpgradeCtaState } from '../../utils/studentQtvSyncBatch3Helpers';

export interface AccessGuardProps {
  activeScreenId: ScreenId;
  screenMeta: ScreenMetadata | undefined;
  accessResult: ScreenAccessResult;
  screenParams?: Record<string, any>;
  maxFreePracticeDaily?: number;
  enableVIPSale?: boolean;
  hasVipPermission?: boolean;
  onSaveAuthRedirect?: (target: { screenId: ScreenId; params?: Record<string, any> }) => void;
  navigateTo: (screenId: ScreenId, params?: Record<string, any>) => void;
  onOpenVIPModal: () => void;
  onOpenGuestTrial: () => void;
  onOpenNavigator: () => void;
}

/**
 * Renders the RBAC / entitlement denial page for a screen the current user cannot open.
 * Four guidance modes: not_logged_in (401), vip_required (402), role_restricted (403), not_found (404).
 * Pure presentation — the decision itself comes from `canAccessScreen` in the screen registry.
 */
export const AccessGuard: React.FC<AccessGuardProps> = ({
  activeScreenId,
  screenMeta,
  accessResult,
  screenParams,
  maxFreePracticeDaily = DEFAULT_SYSTEM_LIMITS.maxFreePracticeDaily,
  enableVIPSale = true,
  hasVipPermission = true,
  onSaveAuthRedirect,
  navigateTo,
  onOpenVIPModal,
  onOpenGuestTrial,
  onOpenNavigator,
}) => {
  const vipCta = getVipUpgradeCtaState({
    enableVIPSale,
    isVip: false,
    hasVipPermission,
    defaultLabel: 'Nâng Cấp PRE Ngay',
  });
  const handleGuestAuthNav = (targetAuthScreen: 'auth-login' | 'auth-register') => {
    onSaveAuthRedirect?.({ screenId: activeScreenId, params: screenParams });
    navigateTo(targetAuthScreen);
  };
  return (
    <div className="p-8 sm:p-12 rounded-xl cosmic-card border text-center space-y-4 max-w-2xl mx-auto my-12 animate-fadeIn shadow-2xl">
      {/* Case A: Guest needs to Login or Register */}
      {accessResult.reason === 'not_logged_in' && (
        <>
          <div className="text-xs uppercase font-bold text-cyan-400 tracking-wider">
            Yêu Cầu Xác Thực • Khách Tham Quan
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white font-space">
            Vui Lòng Đăng Nhập Để Tiếp Tục
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
            Màn hình <span className="font-bold text-white">[{screenMeta?.title || activeScreenId}]</span> yêu cầu tài khoản học sinh Astrapeidia để lưu trữ tiến trình học, điểm số và dữ liệu câu sai cá nhân.
          </p>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => handleGuestAuthNav('auth-login')}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 transition interactive-bounce shadow-lg shadow-indigo-500/25"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng Nhập Tài Khoản</span>
            </button>
            <button
              onClick={() => handleGuestAuthNav('auth-register')}
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition interactive-bounce"
            >
              <UserPlus className="w-4 h-4 text-cyan-300" />
              <span>Đăng Ký Miễn Phí ({maxFreePracticeDaily} câu/ngày)</span>
            </button>
            <button
              onClick={() => onOpenGuestTrial()}
              className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-bold text-xs flex items-center gap-1.5 transition interactive-bounce"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Làm Thử Miễn Phí (Khách)</span>
            </button>
            <button
              onClick={() => navigateTo('home')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs transition interactive-bounce"
            >
              <span>Về Trang Chủ</span>
            </button>
          </div>
        </>
      )}

      {/* Case B: PRE Required */}
      {accessResult.reason === 'vip_required' && (
        <>
          <div className="text-xs uppercase font-bold text-amber-400 tracking-wider">
            Đặc Quyền Hội Viên • Yêu Cầu Gói PRE
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white font-space">
            Nâng Cấp Gói PRE Để Mở Khóa Màn Hình Này
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
            Màn hình <span className="font-bold text-white">[{screenMeta?.title || activeScreenId}]</span> bao gồm các tính năng nâng cao: lộ trình thích ứng tuần, ngân hàng câu hỏi mở rộng và Trợ lý AI Cosmos chuyên sâu.
          </p>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={vipCta.disabled}
              onClick={() => onOpenVIPModal()}
              title={vipCta.detailMessage || undefined}
              className={`px-6 py-2.5 rounded-xl font-extrabold text-xs flex items-center gap-1.5 transition shadow-xl ${
                vipCta.disabled
                  ? 'bg-slate-800/80 text-slate-400 border border-white/10 cursor-not-allowed shadow-none'
                  : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 interactive-bounce shadow-amber-400/25'
              }`}
            >
              <Crown className={`w-4 h-4 ${vipCta.disabled ? 'text-slate-400' : 'text-slate-950'}`} />
              <span>{vipCta.buttonLabel}</span>
            </button>
            {hasVipPermission && (
              <button
                onClick={() => navigateTo('vip-pricing')}
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition interactive-bounce"
              >
                <span>Xem Bảng Giá &amp; So Sánh Quyền Lợi</span>
              </button>
            )}
            <button
              onClick={() => navigateTo('home')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs transition interactive-bounce"
            >
              <span>Về Trang Chủ</span>
            </button>
          </div>
          {vipCta.detailMessage && (
            <p className="text-xs text-amber-300/90 max-w-md mx-auto pt-1">{vipCta.detailMessage}</p>
          )}
        </>
      )}

      {/* Case C: Role or Dynamic Permission Restricted (RBAC 403) */}
      {(accessResult.reason === 'role_restricted' || accessResult.reason === 'permission_restricted') && (
        <>
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-400 border border-rose-500/35 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div className="text-xs uppercase font-bold text-rose-400 tracking-wider">
            {accessResult.reason === 'permission_restricted'
              ? 'Phân Quyền RBAC Động • Quyền Chưa Được Cấp Hoặc Đã Thu Hồi'
              : 'Phân Quyền RBAC • Giới Hạn Quyền Truy Cập'}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white font-space">
            Không Có Quyền Truy Cập Màn Hình Này
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
            {accessResult.reason === 'permission_restricted' ? (
              <>
                Màn hình <span className="font-bold text-white">[{screenMeta?.title || activeScreenId}]</span> yêu cầu quyền{' '}
                <span className="font-mono font-bold text-amber-300">
                  [{(accessResult.requiredPermissions ?? screenMeta?.requiredPermissions ?? []).join(' hoặc ')}]
                </span>
                .
              </>
            ) : (
              <>
                Màn hình <span className="font-bold text-white">[{screenMeta?.title || activeScreenId}]</span> yêu cầu vai trò{' '}
                <span className="font-bold text-cyan-300">[{screenMeta?.allowedRoles.join(', ')}]</span> theo quy định phân quyền.
              </>
            )}
          </p>
          <div className="p-3 bg-white/5 rounded-xl text-xs text-slate-400 max-w-md mx-auto">
            {accessResult.message || 'Vui lòng liên hệ Quản trị viên hệ thống (QTV) nếu bạn cần được cấp lại quyền này.'}
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => navigateTo('home')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition interactive-bounce"
            >
              <span>Quay Về Trang Chủ</span>
            </button>
          </div>
        </>
      )}

      {/* Case D: Screen Not Found (HTTP 404) */}
      {accessResult.reason === 'not_found' && (
        <>
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <div className="text-xs uppercase font-bold text-rose-400 tracking-wider">
            HTTP 404 • Màn Hình Không Tồn Tại
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white font-space">
            Không Tìm Thấy Màn Hình Yêu Cầu
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
            Mã màn hình <span className="font-mono text-cyan-300 font-bold bg-white/5 px-2 py-0.5 rounded">[{activeScreenId}]</span> không hợp lệ hoặc không có trong hệ thống 30 màn hình của Astrapeidia.
          </p>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => navigateTo('home')}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 transition interactive-bounce shadow-lg shadow-indigo-500/25"
            >
              <span>Quay Về Trang Chủ (01)</span>
            </button>
            <button
              onClick={() => onOpenNavigator()}
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition interactive-bounce"
            >
              <span>Mở Sơ Đồ Điều Hướng (⌘K)</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
