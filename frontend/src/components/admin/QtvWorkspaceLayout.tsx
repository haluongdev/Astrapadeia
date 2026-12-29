import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Sliders,
  FileText,
  Crown,
  Activity,
  Settings,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  Network,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScreenId } from '../../types';
import { canAccessScreen, getScreenMetadata, hasAnyPermission } from '../../routes/screenRegistry';
import { resolveQtvActiveNavKey, type QtvNavKey } from '../../utils/qtvPhase4Helpers';
import { ThemeToggle } from '../common/ThemeToggle';
import { StarfieldBackground } from '../StarfieldBackground';

interface QtvWorkspaceLayoutProps {
  children: React.ReactNode;
  onOpenProfileModal: () => void;
}

interface QtvNavItem {
  navKey: QtvNavKey;
  id: ScreenId;
  label: string;
  breadcrumbTitle: string;
  icon: React.ElementType;
  params?: Record<string, unknown>;
  requiredPermissions?: string[];
}

interface QtvNavGroup {
  groupLabel: string;
  items: QtvNavItem[];
}

export const QtvWorkspaceLayout: React.FC<QtvWorkspaceLayoutProps> = ({
  children,
  onOpenProfileModal,
}) => {
  const { currentUser, activeScreenId, screenParams, navigateTo, switchRole } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  const activeNavKey = resolveQtvActiveNavKey(activeScreenId, screenParams);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    setUserMenuOpen(false);
  }, [activeScreenId, screenParams?.tab]);

  const rawNavGroups: QtvNavGroup[] = [
    {
      groupLabel: 'Hệ thống & Giám sát',
      items: [
        {
          navKey: 'overview',
          id: 'admin-overview',
          label: 'Tổng quan Hệ thống',
          breadcrumbTitle: 'Tổng quan hệ thống & Sức khỏe vận hành',
          icon: LayoutDashboard,
          params: { tab: 'overview' },
          requiredPermissions: ['system.stats'],
        },
        {
          navKey: 'ai_observability',
          id: 'admin-overview',
          label: 'Giám sát AI & Cache',
          breadcrumbTitle: 'Giám sát AI, Token, Cache & Reindex',
          icon: Activity,
          params: { tab: 'ai_observability' },
          requiredPermissions: ['system.stats', 'system.config'],
        },
      ],
    },
    {
      groupLabel: 'Tài khoản & Bảo mật',
      items: [
        {
          navKey: 'accounts',
          id: 'admin-overview',
          label: 'Quản lý Tài khoản',
          breadcrumbTitle: 'Quản trị tài khoản & Phiên đăng nhập',
          icon: Users,
          params: { tab: 'accounts' },
          requiredPermissions: ['admin.accounts'],
        },
        {
          navKey: 'roles',
          id: 'admin-roles',
          label: 'Vai trò & Phân quyền',
          breadcrumbTitle: 'Ma trận vai trò & Phân quyền RBAC',
          icon: ShieldCheck,
          params: { tab: 'roles' },
          requiredPermissions: ['rbac.manage'],
        },
      ],
    },
    {
      groupLabel: 'Vận hành & Tài chính',
      items: [
        {
          navKey: 'config',
          id: 'admin-config-audit',
          label: 'Cấu hình Hệ thống',
          breadcrumbTitle: 'Tham số hệ thống, Hạn mức & Nhà cung cấp AI',
          icon: Sliders,
          params: { tab: 'config' },
          requiredPermissions: ['system.config'],
        },
        {
          navKey: 'audit',
          id: 'admin-config-audit',
          label: 'Nhật ký Kiểm toán',
          breadcrumbTitle: 'Nhật ký kiểm toán hệ thống (Audit Log)',
          icon: FileText,
          params: { tab: 'audit' },
          requiredPermissions: ['system.audit', 'system.deletions'],
        },
        {
          navKey: 'revenue',
          id: 'admin-config-audit',
          label: 'Gói PRE & Doanh thu',
          breadcrumbTitle: 'Quản trị gói PRE/VIP, Thuê bao & Doanh thu',
          icon: Crown,
          params: { tab: 'revenue' },
          requiredPermissions: ['vip.plans', 'vip.transactions', 'vip.revenue'],
        },
      ],
    },
  ];

  const permsHydrated = Array.isArray(currentUser.permissions);
  const navGroups: QtvNavGroup[] = rawNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!canAccessScreen(currentUser, item.id).allowed) return false;
        if (permsHydrated && item.requiredPermissions && item.requiredPermissions.length > 0) {
          return hasAnyPermission(currentUser, item.requiredPermissions);
        }
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const activeNavEntry = navGroups.flatMap((g) => g.items).find((it) => it.navKey === activeNavKey);
  const activeMeta = getScreenMetadata(activeScreenId);
  const currentBreadcrumbTitle =
    activeNavEntry?.breadcrumbTitle ?? activeMeta?.title ?? 'Quản trị hệ thống';
  const currentGroupLabel =
    navGroups.find((g) => g.items.some((it) => it.navKey === activeNavKey))?.groupLabel ?? 'Hệ thống';

  const handleLogout = () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    switchRole('guest');
  };

  return (
    <div className="qtnd-shell relative cosmic-grid h-dvh flex flex-col overflow-hidden w-full">
      {/* 0. Lớp hình nền đồng bộ Ngày & Đêm */}
      <div className="astr-theme-wallpaper" aria-hidden="true" />
      <StarfieldBackground />

      {/* 1. Fixed Top QTV Admin Header */}
      <header className="qtnd-topbar relative z-30 h-14 shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            aria-label="Menu chính"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="qtnd-topbar-btn p-2 -ml-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 lg:hidden cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => navigateTo('admin-overview', { tab: 'overview' })}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer shrink-0"
            title="Về Tổng quan Hệ thống QTV"
          >
            <img
              src="/astrapeidia-logo.png"
              alt="Astrapeidia"
              className="w-8 h-8 rounded-lg object-cover shrink-0 ring-1 ring-indigo-500/40"
            />
            <div className="hidden sm:block min-w-0">
              <div className="qtnd-brand-title font-bold text-sm tracking-tight text-white truncate">
                ASTRAPEIDIA
              </div>
              <div className="qtnd-brand-subtitle text-[11px] font-semibold text-indigo-400 truncate -mt-0.5">
                SYS · Quản Trị Hệ Thống
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="qtnd-topbar-btn qtnd-sidebar-toggle hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 transition cursor-pointer shrink-0"
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>

          <span
            aria-hidden="true"
            className="qtnd-topbar-divider hidden sm:block h-5 w-px bg-white/15 shrink-0"
          />

          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
            <span className="text-slate-400 font-medium hidden md:inline shrink-0">{currentGroupLabel}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 hidden md:inline shrink-0" />
            <span className="font-semibold text-white truncate">{currentBreadcrumbTitle}</span>
          </nav>
        </div>

        {/* Right Controls (No Student VIP / Student Feedback buttons) */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />

          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              className="qtnd-topbar-user flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-700/70 hover:border-indigo-500/50 transition cursor-pointer"
              title="Tài khoản Quản trị viên QTV"
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-7 h-7 rounded-full object-cover"
              />
              <div className="hidden md:block text-left">
                <div className="text-xs font-semibold text-white max-w-[140px] truncate">{currentUser.name}</div>
                <div className="text-[10px] font-medium text-indigo-400 uppercase">Quản trị viên (QTV)</div>
              </div>
            </button>

            {userMenuOpen && (
              <div className="qtnd-popover absolute right-0 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-[#111827] border border-slate-700/80 shadow-xl p-2 z-50 text-xs space-y-1">
                <div className="px-2.5 py-2 border-b border-slate-800">
                  <div className="font-semibold text-white truncate">{currentUser.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{currentUser.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onOpenProfileModal();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Chỉnh sửa hồ sơ cá nhân</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigateTo('profile-settings');
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" />
                  <span>Cài đặt &amp; Quyền riêng tư</span>
                </button>
                <div className="pt-1 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-rose-300 hover:bg-rose-500/10 flex items-center gap-2 font-medium cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-400" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Body: Fixed Left Sidebar + Single Scrollable Admin Workspace (Zero Student Footer) */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <aside
          aria-label="Menu điều hướng Quản trị hệ thống"
          className={`qtnd-sidebar hidden lg:flex flex-col shrink-0 h-full overflow-y-auto overscroll-y-contain z-20 transition-all duration-200 ${
            collapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          <nav className="flex-1 px-2.5 py-4 space-y-5" aria-label="Điều hướng chính QTV">
            {navGroups.map((group) => (
              <div key={group.groupLabel} className="space-y-1">
                {!collapsed && (
                  <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {group.groupLabel}
                  </div>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNavKey === item.navKey;
                  return (
                    <button
                      key={item.navKey}
                      type="button"
                      data-active={isActive ? 'true' : 'false'}
                      aria-current={isActive ? 'page' : undefined}
                      aria-label={item.label}
                      title={collapsed ? item.label : undefined}
                      onClick={() => navigateTo(item.id, item.params)}
                      className={`qtnd-nav-item ${collapsed ? 'justify-center px-2' : 'justify-start'}`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="p-2.5 border-t border-slate-800/80 space-y-1 shrink-0">
            <button
              type="button"
              data-active={activeNavKey === 'profile-settings' ? 'true' : 'false'}
              aria-label="Cài đặt & Hồ sơ"
              title={collapsed ? 'Cài đặt & Hồ sơ' : undefined}
              onClick={() => navigateTo('profile-settings')}
              className={`qtnd-nav-item ${collapsed ? 'justify-center px-2' : ''}`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Cài đặt &amp; Hồ sơ</span>}
            </button>
            <button
              type="button"
              data-active={activeNavKey === 'system-flow' ? 'true' : 'false'}
              aria-label="Sơ đồ hệ thống"
              title={collapsed ? 'Sơ đồ hệ thống' : undefined}
              onClick={() => navigateTo('system-flow')}
              className={`qtnd-nav-item ${collapsed ? 'justify-center px-2' : ''}`}
            >
              <Network className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Sơ đồ hệ thống</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <>
            <div
              className="lg:hidden absolute inset-0 z-30 bg-slate-950/60 backdrop-blur-xs"
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="qtnd-mobile-drawer lg:hidden absolute inset-x-0 top-0 z-40 max-h-full overflow-y-auto overscroll-y-contain border-b border-slate-800 bg-[#0f172a] px-4 py-3 space-y-4 shadow-2xl">
              {navGroups.map((group) => (
                <div key={group.groupLabel} className="space-y-1">
                  <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {group.groupLabel}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeNavKey === item.navKey;
                    return (
                      <button
                        key={item.navKey}
                        type="button"
                        data-active={isActive ? 'true' : 'false'}
                        onClick={() => {
                          navigateTo(item.id, item.params);
                          setMobileMenuOpen(false);
                        }}
                        className="qtnd-nav-item"
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}

              <div className="pt-2 border-t border-slate-800/80 space-y-1">
                <button
                  type="button"
                  data-active={activeNavKey === 'profile-settings' ? 'true' : 'false'}
                  onClick={() => {
                    navigateTo('profile-settings');
                    setMobileMenuOpen(false);
                  }}
                  className="qtnd-nav-item"
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>Cài đặt &amp; Hồ sơ</span>
                </button>
                <button
                  type="button"
                  data-active={activeNavKey === 'system-flow' ? 'true' : 'false'}
                  onClick={() => {
                    navigateTo('system-flow');
                    setMobileMenuOpen(false);
                  }}
                  className="qtnd-nav-item"
                >
                  <Network className="w-4 h-4 shrink-0" />
                  <span>Sơ đồ hệ thống</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* Main Workspace Canvas */}
        <main
          ref={mainRef}
          className="qtnd-workspace flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain"
        >
          <div className="w-full max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
