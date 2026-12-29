import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  FolderOpen,
  PenTool,
  Sparkles,
  ClipboardCheck,
  Database,
  MessageSquareWarning,
  Settings,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Bell,
  ChevronRight,
  Network,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScreenId } from '../../types';
import { canAccessScreen, getScreenMetadata } from '../../routes/screenRegistry';
import { ThemeToggle } from '../common/ThemeToggle';
import { StarfieldBackground } from '../StarfieldBackground';
import { notificationsApi } from '../../services/adminApi';

interface QtndWorkspaceLayoutProps {
  children: React.ReactNode;
  onOpenProfileModal: () => void;
}

interface NavGroup {
  groupLabel: string;
  items: Array<{
    id: ScreenId;
    label: string;
    icon: React.ElementType;
    params?: Record<string, unknown>;
    badgeCount?: number;
    isItemActive: (activeScreenId: ScreenId, screenParams: Record<string, unknown>) => boolean;
  }>;
}

export const QtndWorkspaceLayout: React.FC<QtndWorkspaceLayoutProps> = ({
  children,
  onOpenProfileModal,
}) => {
  const {
    currentUser,
    activeScreenId,
    screenParams,
    navigateTo,
    switchRole,
    feedbacks,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    setUserMenuOpen(false);
    setNotifOpen(false);
  }, [activeScreenId, screenParams?.view]);

  const unresolvedFeedbackCount = feedbacks.filter((f) => f.status !== 'resolved').length;

  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      title: string;
      desc: string;
      time: string;
      unread: boolean;
      targetScreen: ScreenId;
    }>
  >([]);

  React.useEffect(() => {
    if (currentUser.id === 'guest') {
      setNotifications([]);
      return;
    }
    let active = true;
    notificationsApi
      .list()
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res?.items) ? res.items : [];
        setNotifications(
          rows.map((n) => {
            const candidate = n.actionScreen as ScreenId;
            const safeScreen: ScreenId = [
              'home',
              'cms-lessons',
              'cms-questions',
              'cms-matrix',
              'cms-grading',
              'cms-rag',
              'cms-feedback',
              'profile-settings',
            ].includes(candidate)
              ? candidate
              : 'home';
            return {
              id: String(n.id),
              title: n.title,
              desc: n.desc,
              time: n.createdAt ? new Date(n.createdAt).toLocaleDateString('vi-VN') : 'Mới',
              unread: Boolean(n.unread),
              targetScreen: safeScreen,
            };
          }),
        );
      })
      .catch(() => {
        if (active) setNotifications([]);
      });
    return () => {
      active = false;
    };
  }, [currentUser.id]);

  const unreadNotifCount = notifications.filter((n) => n.unread).length;

  const rawNavGroups: NavGroup[] = [
    {
      groupLabel: 'Tổng quan',
      items: [
        {
          id: 'home',
          label: 'Trang Chủ',
          icon: LayoutDashboard,
          isItemActive: (sid) => sid === 'home',
        },
      ],
    },
    {
      groupLabel: 'Học liệu & Tài nguyên',
      items: [
        {
          id: 'cms-lessons',
          label: 'Soạn Bài Học',
          icon: BookOpen,
          params: { view: 'lessons' },
          isItemActive: (sid, params) =>
            sid === 'cms-lessons' && params?.view !== 'assets' && params?.view !== 'topics',
        },
        {
          id: 'cms-lessons',
          label: 'Kho Tài Nguyên CMS',
          icon: FolderOpen,
          params: { view: 'assets' },
          isItemActive: (sid, params) =>
            sid === 'cms-lessons' && (params?.view === 'assets' || params?.view === 'topics'),
        },
      ],
    },
    {
      groupLabel: 'Khảo thí & Đề thi',
      items: [
        {
          id: 'cms-questions',
          label: 'Ngân Hàng Câu Hỏi',
          icon: PenTool,
          isItemActive: (sid) => sid === 'cms-questions',
        },
        {
          id: 'cms-matrix',
          label: 'Ma Trận & AI',
          icon: Sparkles,
          isItemActive: (sid) => sid === 'cms-matrix',
        },
        {
          id: 'cms-grading',
          label: 'Chấm Lại Bài Thi',
          icon: ClipboardCheck,
          isItemActive: (sid) => sid === 'cms-grading',
        },
      ],
    },
    {
      groupLabel: 'AI & Chất lượng',
      items: [
        {
          id: 'cms-rag',
          label: 'Kho Tri Thức RAG',
          icon: Database,
          isItemActive: (sid) => sid === 'cms-rag',
        },
        {
          id: 'cms-feedback',
          label: 'Phản Hồi & Báo Lỗi',
          icon: MessageSquareWarning,
          badgeCount: unresolvedFeedbackCount > 0 ? unresolvedFeedbackCount : undefined,
          isItemActive: (sid) => sid === 'cms-feedback',
        },
      ],
    },
  ];

  // Dynamic RBAC filter: hide screens whose server-side permission was revoked by QTV
  const navGroups: NavGroup[] = rawNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessScreen(currentUser, item.id).allowed),
    }))
    .filter((group) => group.items.length > 0);

  const activeMeta = getScreenMetadata(activeScreenId);
  const currentBreadcrumbTitle =
    activeScreenId === 'home'
      ? 'Bảng điều khiển Quản trị nội dung'
      : activeScreenId === 'cms-lessons' && screenParams?.view === 'assets'
        ? 'Kho tài nguyên học liệu CMS'
        : activeMeta?.title ?? 'Không gian biên tập';

  const currentGroupLabel =
    navGroups.find((g) => g.items.some((it) => it.isItemActive(activeScreenId, screenParams)))
      ?.groupLabel ?? 'Hệ thống';

  const isHomeDashboard = activeScreenId === 'home';

  const handleLogout = () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    switchRole('guest');
  };

  return (
    <div className="qtnd-shell relative cosmic-grid h-dvh flex flex-col overflow-hidden w-full">
      {/* 0. Lớp hình nền cố định đồng bộ Ngày & Đêm giống trang học sinh */}
      <div className="astr-theme-wallpaper" aria-hidden="true" />

      {/* 1. Hiệu ứng bầu trời sao lấp lánh ở chế độ Ban đêm (tự ẩn ở Ban ngày) */}
      <StarfieldBackground />

      {/* 2. Fixed Top Workspace Header */}
      <header className="qtnd-topbar relative z-30 h-14 shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {/* Mobile Hamburger Button (exact aria-label="Menu chính" for responsive E2E) */}
          <button
            type="button"
            aria-label="Menu chính"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="qtnd-topbar-btn p-2 -ml-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 lg:hidden cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Brand Header */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer shrink-0"
            title="Về Bảng điều khiển QTND"
          >
            <img
              src="/astrapeidia-logo.png"
              alt="Astrapeidia"
              className="w-8 h-8 rounded-lg object-cover shrink-0 ring-1 ring-emerald-500/30"
            />
            <div className="hidden sm:block min-w-0">
              <div className="qtnd-brand-title font-bold text-sm tracking-tight text-white truncate">
                ASTRAPEIDIA
              </div>
              <div className="qtnd-brand-subtitle text-[11px] font-semibold text-emerald-400 truncate -mt-0.5">
                CMS · Quản Trị Nội Dung
              </div>
            </div>
          </button>

          {/* Desktop Sidebar Collapse Toggle */}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="qtnd-topbar-btn qtnd-sidebar-toggle hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 transition cursor-pointer shrink-0"
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          <span
            aria-hidden="true"
            className="qtnd-topbar-divider hidden sm:block h-5 w-px bg-white/15 shrink-0"
          />

          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
            <span className="text-slate-400 font-medium hidden md:inline shrink-0">
              {currentGroupLabel}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 hidden md:inline shrink-0" />
            <span className="font-semibold text-white truncate">{currentBreadcrumbTitle}</span>
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />

          {/* Editorial Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setUserMenuOpen(false);
              }}
              className="qtnd-topbar-btn p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 transition relative cursor-pointer"
              aria-label="Thông báo biên tập"
              title="Thông báo biên tập"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-1.5 right-1.5" />
              )}
            </button>

            {notifOpen && (
              <div className="qtnd-popover absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-[#111827] border border-slate-700/80 shadow-xl p-3 z-50 text-xs space-y-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <span className="font-semibold text-white">Thông báo Ban biên tập</span>
                  {unreadNotifCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotifications((prev) => prev.map((x) => ({ ...x, unread: false })));
                        if (currentUser.id !== 'guest') {
                          notificationsApi.markAllRead().catch(() => {});
                        }
                      }}
                      className="text-[11px] text-emerald-400 hover:underline cursor-pointer"
                    >
                      Đánh dấu đã đọc
                    </button>
                  )}
                </div>
                <div className="max-h-64 overflow-y-auto space-y-1.5">
                  {notifications.length === 0 ? (
                    <p className="text-slate-400 text-center py-6">Chưa có thông báo mới.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (n.unread) {
                            setNotifications((prev) =>
                              prev.map((x) => (x.id === n.id ? { ...x, unread: false } : x)),
                            );
                            if (currentUser.id !== 'guest' && /^\d+$/.test(n.id)) {
                              notificationsApi.markRead(n.id).catch(() => {});
                            }
                          }
                          navigateTo(n.targetScreen);
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left p-2.5 rounded-lg border transition cursor-pointer ${
                          n.unread
                            ? 'bg-emerald-950/30 border-emerald-500/30'
                            : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{n.title}</span>
                          <span className="text-[11px] text-slate-400 shrink-0">{n.time}</span>
                        </div>
                        <p className="text-slate-400 mt-1 line-clamp-2">{n.desc}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* QTND User Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="qtnd-topbar-user flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-700/70 hover:border-emerald-500/50 transition cursor-pointer"
              title="Tài khoản Biên tập viên QTND"
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-7 h-7 rounded-full object-cover"
              />
              <div className="hidden md:block text-left">
                <div className="text-xs font-semibold text-white max-w-[130px] truncate">
                  {currentUser.name}
                </div>
                <div className="text-[10px] font-medium text-emerald-400 uppercase">
                  Biên tập viên (QTND)
                </div>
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
                  <User className="w-3.5 h-3.5 text-emerald-400" />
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
                  <span>Cài đặt & Quyền riêng tư</span>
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

      {/* 3. Body Below Header: Fixed Sidebar + Single Scrollable Main Workspace */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Left Sidebar */}
        <aside
          aria-label="Menu điều hướng Quản trị nội dung"
          className={`qtnd-sidebar hidden lg:flex flex-col shrink-0 h-full overflow-y-auto overscroll-y-contain z-20 transition-all duration-200 ${
            collapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          {/* Grouped Navigation */}
          <nav className="flex-1 px-2.5 py-4 space-y-5" aria-label="Điều hướng chính QTND">
            {navGroups.map((group) => (
              <div key={group.groupLabel} className="space-y-1">
                {!collapsed && (
                  <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {group.groupLabel}
                  </div>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.isItemActive(activeScreenId, screenParams);
                  return (
                    <button
                      key={item.label}
                      type="button"
                      data-active={isActive ? 'true' : 'false'}
                      aria-label={item.label}
                      title={collapsed ? item.label : undefined}
                      onClick={() => navigateTo(item.id, item.params)}
                      className={`qtnd-nav-item ${collapsed ? 'justify-center px-2' : 'justify-between'}`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && item.badgeCount !== undefined && (
                        <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                          {item.badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Sidebar Footer */}
          <div className="p-2.5 border-t border-slate-800/80 space-y-1 shrink-0">
            <button
              type="button"
              data-active={activeScreenId === 'profile-settings' ? 'true' : 'false'}
              aria-label="Cài đặt & Quyền riêng tư"
              title={collapsed ? 'Cài đặt & Quyền riêng tư' : undefined}
              onClick={() => navigateTo('profile-settings')}
              className={`qtnd-nav-item ${collapsed ? 'justify-center px-2' : ''}`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Cài đặt & Hồ sơ</span>}
            </button>
            <button
              type="button"
              data-active={activeScreenId === 'system-flow' ? 'true' : 'false'}
              aria-label="Bản đồ luồng hệ thống"
              title={collapsed ? 'Bản đồ luồng hệ thống' : undefined}
              onClick={() => navigateTo('system-flow')}
              className={`qtnd-nav-item ${collapsed ? 'justify-center px-2' : ''}`}
            >
              <Network className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Sơ đồ hệ thống</span>}
            </button>
          </div>
        </aside>

        {/* Mobile / Tablet Navigation Drawer (< 1024px) */}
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
                    const isActive = item.isItemActive(activeScreenId, screenParams);
                    return (
                      <button
                        key={item.label}
                        type="button"
                        data-active={isActive ? 'true' : 'false'}
                        onClick={() => {
                          navigateTo(item.id, item.params);
                          setMobileMenuOpen(false);
                        }}
                        className="qtnd-nav-item justify-between"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        {item.badgeCount !== undefined && (
                          <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-500/20 text-amber-300">
                            {item.badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}

              <div className="pt-2 border-t border-slate-800/80 space-y-1">
                <button
                  type="button"
                  data-active={activeScreenId === 'profile-settings' ? 'true' : 'false'}
                  onClick={() => {
                    navigateTo('profile-settings');
                    setMobileMenuOpen(false);
                  }}
                  className="qtnd-nav-item"
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>Cài đặt & Hồ sơ</span>
                </button>
                <button
                  type="button"
                  data-active={activeScreenId === 'system-flow' ? 'true' : 'false'}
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

        {/* Main Workspace Canvas (Single Vertical Scroll Container) */}
        <main
          ref={mainRef}
          className="qtnd-workspace flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain"
        >
          <div
            className={`w-full max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8 ${
              isHomeDashboard
                ? 'py-3 lg:py-3.5 lg:min-h-full lg:flex lg:flex-col'
                : 'py-6'
            }`}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
