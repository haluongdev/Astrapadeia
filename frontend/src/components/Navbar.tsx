import { authApi } from "../services/authApi";
import { notificationsApi } from "../services/adminApi";
import { normalizeNotificationScreenId } from "../utils/studentPhase4Helpers";
import React, { useEffect, useState } from "react";
import {
  Sparkles,
  BookOpen,
  PenTool,
  Award,
  BarChart3,
  Bot,
  Crown,
  Layers,
  ShieldCheck,
  User,
  ChevronDown,
  Compass,
  AlertOctagon,
  LogOut,
  Settings,
  Bell,
  Menu,
  X,
  Search,
  Network,
  PanelLeft,
  GraduationCap,
  ExternalLink,
  Shield,
  MoreHorizontal,
  Calendar,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  Users,
  FileText,
  Sliders,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { UserRole, ScreenId } from "../types";
import {
  getScreenMetadata,
  SCREEN_REGISTRY,
  canAccessScreen,
  hasActivePermission,
  hasAnyPermission,
} from "../routes/screenRegistry";
import { ThemeToggle } from "./common/ThemeToggle";

interface NavbarProps {
  onOpenVIPModal: () => void;
  onOpenProfileModal: () => void;
  onOpenFeedbackModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenVIPModal,
  onOpenProfileModal,
  onOpenFeedbackModal,
}) => {
  const {
    currentUser,
    systemConfig,
    activeScreenId,
    screenParams,
    navigateTo,
    switchRole,
    mistakeItems,
    subjects,
    openFeedbackModal,
    setSearchPaletteOpen,
  } = useApp();

  const canSendFeedback =
    currentUser.role === "guest" || hasActivePermission(currentUser, "feedback.send");
  const canEditProfileSelf =
    (currentUser.role === "student" || currentUser.role === "qtnd") &&
    hasActivePermission(currentUser, "profile.self");
  const isVipMaintenanceForVisitor =
    !systemConfig.enableVIPSale && currentUser.vipTier !== "vip";

  // Đăng xuất tức thì < 50ms: xóa phiên ngay, reset toàn bộ state người dùng, không chờ backend
  const handleRealLogout = () => {
    setShowUserMenu(false);
    setShowMobileMenu(false);
    switchRole("guest");
  };

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const defaultSubjectDescriptions: Record<string, string> = {
    toan: "Đạo hàm, Nguyên hàm, Oxyz, Xác suất",
    ly: "Vật lí nhiệt, Khí lí tưởng, Từ trường, Hạt nhân",
    hoa: "Ester-Lipid, Carbohydrate, Amine, Pin điện",
    anh: "Ngữ pháp, Từ vựng, Đọc hiểu & Luyện nói AI",
    sinh: "Di truyền phân tử, Quy luật, Tiến hóa",
    su: "Thế giới, ASEAN, Cách mạng VN, Đổi mới",
    dia: "Địa lí tự nhiên, Dân cư, Kinh tế & Vùng",
  };

  const vietjackSubjects =
    subjects.length > 0
      ? subjects.map((subject) => ({
          id: subject.id,
          label: subject.name,
          desc:
            defaultSubjectDescriptions[subject.id] ||
            subject.description ||
            `Chương trình ôn thi THPT môn ${subject.name}`,
        }))
      : [
          {
            id: "toan",
            label: "Toán Học",
            desc: defaultSubjectDescriptions.toan,
          },
          {
            id: "ly",
            label: "Vật Lí",
            desc: defaultSubjectDescriptions.ly,
          },
          {
            id: "hoa",
            label: "Hóa Học",
            desc: defaultSubjectDescriptions.hoa,
          },
          {
            id: "anh",
            label: "Tiếng Anh",
            desc: defaultSubjectDescriptions.anh,
          },
          {
            id: "sinh",
            label: "Sinh Học",
            desc: defaultSubjectDescriptions.sinh,
          },
          {
            id: "su",
            label: "Lịch Sử",
            desc: defaultSubjectDescriptions.su,
          },
          {
            id: "dia",
            label: "Địa Lí",
            desc: defaultSubjectDescriptions.dia,
          },
        ];

  const practiceMenuItems: Array<{
    label: string;
    desc: string;
    screen: ScreenId;
    params?: Record<string, any>;
  }> = [
    {
      label: "Tạo Bộ Đề Luyện Tập",
      desc: "Tỷ lệ 70% bài giảng + 30% mở rộng đa mức độ",
      screen: "practice-setup" as ScreenId,
    },
    {
      label: "Sổ Câu Sai Tự Động",
      desc: "Ôn lại toàn bộ câu đã làm sai theo từng môn",
      screen: "practice-result" as ScreenId,
    },
    {
      label: "Ôn Tập & Công Thức Cốt Lõi",
      desc: "Tổng hợp lý thuyết trọng tâm các môn THPT",
      screen: "review-progress" as ScreenId,
      params: { tab: "review" },
    },
  ];

  const examMenuItems: Array<{
    label: string;
    desc: string;
    screen: ScreenId;
    params?: Record<string, any>;
  }> = [
    {
      label: "Kho Đề Thi Thử THPT",
      desc: "Đề chuẩn cấu trúc 3 phần & đề các năm gần đây",
      screen: "exam-catalog" as ScreenId,
    },
    {
      label: "Tiến Độ & Phân Tích Điểm",
      desc: "Theo dõi kết quả thi thử và mục tiêu điểm số",
      screen: "review-progress" as ScreenId,
      params: { tab: "progress" },
    },
  ];

  const progressMenuItems = [
    {
      label: "Tiến Độ Học Tập",
      desc: "Radar điểm yếu, chuỗi ngày học & lộ trình cá nhân",
      screen: "review-progress" as ScreenId,
      params: { tab: "progress" },
    },
    {
      label: "Kiểm Tra Đầu Vào Lộ Trình",
      desc: "Làm bài 10 câu theo môn để AI tạo & cập nhật lộ trình học",
      screen: "review-progress" as ScreenId,
      params: { tab: "progress", openPlacement: true },
    },
    {
      label: "Ôn Tập Tổng Hợp",
      desc: "Sổ tay công thức cốt lõi & mốc thời gian thi THPT",
      screen: "review-progress" as ScreenId,
      params: { tab: "review" },
    },
    {
      label: "Lộ Trình Tuần PRE",
      desc: "Kế hoạch học tập thích ứng theo mục tiêu điểm số",
      screen: "vip-roadmap" as ScreenId,
    },
  ];

  const qtvConfigAuditSubmenu = [
    {
      label: "Cấu Hình",
      desc: "Tham số hệ thống và cấu hình mô hình AI",
      screen: "admin-config-audit" as ScreenId,
      params: { tab: "config" },
      icon: Sliders,
      requiredPermissions: ["system.config"],
    },
    {
      label: "Audit Log",
      desc: "Nhật ký kiểm toán bảo mật và thao tác quản trị",
      screen: "admin-config-audit" as ScreenId,
      params: { tab: "audit" },
      icon: FileText,
      requiredPermissions: ["system.audit", "system.deletions"],
    },
  ].filter(
    (sub) =>
      !Array.isArray(currentUser.permissions) ||
      hasAnyPermission(currentUser, sub.requiredPermissions),
  );

  const unresolvedMistakesCount = mistakeItems.filter(
    (m) => !m.resolved,
  ).length;

  // Dynamic role-based navigation items (Yêu cầu 6, 7, 8)
  const getRoleBasedNavItems = (): {
    primary: Array<{
      id: ScreenId;
      label: string;
      icon: React.ElementType;
      isAura?: boolean;
      params?: Record<string, any>;
      requiredPermissions?: string[];
    }>;
    more: Array<{
      id: ScreenId;
      label: string;
      icon: React.ElementType;
      badge?: string;
      desc: string;
      params?: Record<string, any>;
      requiredPermissions?: string[];
    }>;
  } => {
    // 1. Quản trị viên (QTV)
    if (currentUser.role === "qtv") {
      return {
        primary: [
          {
            id: "home",
            label: "Tổng Quan",
            icon: LayoutDashboard,
          },
          {
            id: "admin-overview",
            label: "Tài Khoản",
            icon: Users,
            params: { tab: "accounts" },
            requiredPermissions: ["admin.accounts"],
          },
          {
            id: "admin-roles",
            label: "Phân Quyền RBAC",
            icon: ShieldCheck,
            requiredPermissions: ["rbac.manage"],
          },
          {
            id: "admin-config-audit",
            label: "Audit Log & Cấu Hình",
            icon: Sliders,
            params: { tab: "config" },
            requiredPermissions: ["system.config", "system.audit", "system.deletions"],
          },
          {
            id: "admin-overview",
            label: "AI & RAG",
            icon: Bot,
            params: { tab: "ai_observability" },
            requiredPermissions: ["system.stats", "system.config"],
          },
          {
            id: "admin-overview",
            label: "Gói PRE & Giao dịch",
            icon: Crown,
            params: { tab: "revenue" },
            requiredPermissions: ["vip.plans", "vip.transactions", "vip.revenue"],
          },
        ],
        more: [],
      };
    }

    // 2. Quản trị nội dung (QTND - Giáo viên)
    if (currentUser.role === "qtnd") {
      return {
        primary: [
          { id: "home", label: "Trang Chủ", icon: Compass },
          { id: "cms-lessons", label: "Soạn Bài Học", icon: BookOpen },
          { id: "cms-questions", label: "Ngân Hàng Câu Hỏi", icon: PenTool },
          { id: "cms-matrix", label: "Ma Trận & AI", icon: Sparkles },
          { id: "cms-grading", label: "Chấm Lại Bài Thi", icon: Award },
          { id: "cms-rag", label: "Kho Tri Thức RAG", icon: Settings },
        ],
        more: [
          {
            id: "cms-feedback",
            label: "Phản Hồi & Báo Lỗi",
            icon: AlertOctagon,
            desc: "Xử lý báo lỗi câu hỏi từ học sinh",
          },
          {
            id: "profile-settings",
            label: "Cài Đặt & Quyền Riêng Tư",
            icon: Settings,
            desc: "Quản lý hồ sơ biên tập viên & xuất dữ liệu cá nhân",
          },
          {
            id: "system-flow",
            label: "Bản Đồ Luồng Hệ Thống",
            icon: Network,
            desc: "Sơ đồ kiến trúc và phân quyền toàn hệ thống",
          },
        ],
      };
    }

    // 3. Khách tham quan (Guest)
    if (currentUser.role === "guest") {
      return {
        primary: [
          { id: "home", label: "Trang Chủ", icon: Compass },
          { id: "lessons", label: "Khóa Ôn Luyện", icon: BookOpen },
          { id: "practice-setup", label: "Luyện Tập", icon: PenTool },
          { id: "exam-catalog", label: "Thi Thử", icon: Award },
          {
            id: "vip-pricing",
            label: isVipMaintenanceForVisitor ? "Bảng Giá PRE (Bảo trì)" : "Bảng Giá PRE",
            icon: Crown,
          },
          { id: "auth-login", label: "Đăng Nhập", icon: User },
          { id: "auth-register", label: "Đăng Ký", icon: Sparkles },
        ],
        more: [
          {
            id: "auth-forgot",
            label: "Khôi Phục Mật Khẩu",
            icon: Settings,
            desc: "Đặt lại mật khẩu an toàn qua email/OTP",
          },
          {
            id: "overview-free",
            label: "Giới Thiệu Gói Free",
            icon: LayoutDashboard,
            desc: "Xem quyền lợi và radar điểm yếu mẫu",
          },
        ],
      };
    }

    // 4. Học sinh (Student - Free & VIP)
    return {
      primary: [
        { id: "home", label: "Trang Chủ", icon: Compass },
        { id: "lessons", label: "Khóa Ôn Luyện", icon: BookOpen },
        { id: "practice-setup", label: "Luyện Tập", icon: PenTool },
        { id: "exam-catalog", label: "Thi Thử", icon: Award },
        { id: "ai", label: "Trợ Lý AI", icon: Bot, isAura: true },
        {
          id: "review-progress",
          label: "Tiến Độ Học Tập",
          icon: BarChart3,
          params: { tab: "progress" },
        },
      ],
      more: [
        {
          id: "overview-free",
          label: "Tổng Quan Gói FREE",
          icon: LayoutDashboard,
          desc: `Theo dõi hạn mức ${systemConfig.maxFreePracticeDaily} câu/ngày và radar điểm yếu`,
        },
        {
          id: "vip-pricing",
          label: "Gói PRE & Thanh Toán",
          icon: Crown,
          badge: isVipMaintenanceForVisitor ? "Tạm bảo trì" : undefined,
          desc: isVipMaintenanceForVisitor
            ? "Mở bán gói PRE đang tạm bảo trì theo cấu hình QTV"
            : "Bảng giá và thanh toán VietQR tự động",
        },
      ],
    };
  };

  const { primary: rawPrimaryNavItems, more: rawMoreNavItems } =
    getRoleBasedNavItems();

  const isMenuEntryAllowed = (screenId: ScreenId, requiredPermissions?: string[]) => {
    if (!canAccessScreen(currentUser, screenId).allowed) return false;
    if (
      requiredPermissions &&
      requiredPermissions.length > 0 &&
      Array.isArray(currentUser.permissions) &&
      !hasAnyPermission(currentUser, requiredPermissions)
    ) {
      return false;
    }
    // Học sinh VIP không cần hiển thị mục "Tổng Quan Gói FREE"
    if (
      currentUser.role === "student" &&
      currentUser.vipTier === "vip" &&
      screenId === "overview-free"
    ) {
      return false;
    }
    return true;
  };

  const primaryNavItems = rawPrimaryNavItems.filter((item) =>
    isMenuEntryAllowed(item.id, item.requiredPermissions),
  );
  const moreNavItems = rawMoreNavItems.filter((item) =>
    isMenuEntryAllowed(item.id, item.requiredPermissions),
  );
  const visiblePracticeItems = practiceMenuItems.filter((entry) =>
    canAccessScreen(currentUser, entry.screen).allowed,
  );
  const visibleExamItems = examMenuItems.filter((entry) =>
    canAccessScreen(currentUser, entry.screen).allowed,
  );
  const visibleProgressItems = progressMenuItems.filter((entry) =>
    canAccessScreen(currentUser, entry.screen).allowed,
  );

  const defaultNotifications = [
    {
      id: "notif-1",
      title: "Bộ GD&ĐT công bố định dạng đề thi 2026",
      desc: "Cấu trúc 3 phần chuẩn QĐ 764 đã được tích hợp đầy đủ vào hệ thống Astrapeidia.",
      time: "10 phút trước",
      unread: true,
      actionScreen: "exam-catalog" as ScreenId,
    },
    {
      id: "notif-2",
      title: "Nhắc nhở lộ trình học tập cá nhân hóa",
      desc: "Kiểm tra tiến độ và các nhiệm vụ trọng tâm hôm nay để duy trì chuỗi học tập!",
      time: "2 giờ trước",
      unread: true,
      actionScreen: "review-progress" as ScreenId,
    },
    {
      id: "notif-3",
      title: "Trợ lý AI Cosmos cập nhật kho tri thức RAG",
      desc: "Đã bổ sung bộ công thức Giải tích, Vật lí và Hóa học chương trình THPT.",
      time: "Hôm qua",
      unread: false,
      actionScreen: "ai" as ScreenId,
    },
  ];

  const [notifications, setNotifications] = useState(defaultNotifications);

  useEffect(() => {
    if (currentUser.id === "guest") {
      setNotifications(defaultNotifications);
      return;
    }
    notificationsApi
      .list()
      .then((res) => {
        if (res && Array.isArray(res.items) && res.items.length > 0) {
          setNotifications(
            res.items.map((n) => ({
              id: String(n.id),
              title: n.title,
              desc: n.desc,
              time: n.createdAt
                ? new Date(n.createdAt).toLocaleDateString("vi-VN")
                : "Mới",
              unread: Boolean(n.unread),
              rawActionLink: String(n.actionScreen || ""),
              actionScreen: (() => {
                const normalized = normalizeNotificationScreenId(n.actionScreen);
                return getScreenMetadata(normalized) ? normalized : ("home" as ScreenId);
              })(),
            })),
          );
        } else {
          setNotifications(defaultNotifications);
        }
      })
      .catch(() => {});
  }, [currentUser.id]);

  const unreadNotificationsCount = notifications.filter((n) => n.unread).length;

  return (
    <header className="sticky top-0 z-30 mx-2 sm:mx-4 xl:mx-auto max-w-7xl rounded-b-2xl rounded-t-none border-x border-b border-cyan-400/30 cosmic-glass backdrop-blur-xl shadow-xl">
      <div className="px-3 sm:px-4 xl:px-5 h-16 flex items-center justify-between gap-2 xl:gap-3">
        {/* Left Section: Brand Logo — tách rõ ràng khỏi thanh menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 lg:pr-3.5 lg:mr-1.5 xl:pr-5 xl:mr-3 lg:border-r lg:border-cyan-300/20 shrink-0">
          {/* Brand Logo - Click quay về Trang chủ */}
          <button
            onClick={() => navigateTo("home")}
            className="flex items-center gap-2.5 text-left group transition shrink-0"
            title="Quay về Trang chủ Astrapeidia"
          >
            <img
              src="/astrapeidia-logo.png"
              alt="Logo Astrapeidia"
              className="w-10 h-10 rounded-xl object-cover shadow-md shadow-indigo-500/20 ring-1 ring-indigo-500/30 group-hover:scale-105 transition"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-xl font-space tracking-tight text-white transition">
                  ASTRAPEIDIA
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium hidden md:block -mt-0.5">
                Ôn Luyện & Thi Thử THPT
              </p>
            </div>
          </button>
        </div>

        {/* Center Section: Desktop Navigation Links (Nền trùng khối cha, không viền, menu thả mượt) */}
        <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const itemTab = item.params?.tab;
            const currentTab = screenParams?.tab;
            const isActive = itemTab
              ? activeScreenId === item.id &&
                (currentTab
                  ? currentTab === itemTab
                  : item.id === "admin-config-audit" && itemTab === "config")
              : activeScreenId === item.id ||
                (item.id === "lessons" && activeScreenId === "lesson-detail") ||
                (item.id === "practice-setup" &&
                  activeScreenId === "practice-room") ||
                (item.id === "exam-catalog" &&
                  (activeScreenId === "exam-room" ||
                    activeScreenId === "exam-result"));

            const isStudentOrGuest =
              currentUser.role === "student" || currentUser.role === "guest";

            // Menu thả cho QTV: Audit Log & Cấu Hình (Cấu Hình + Audit Log)
            if (item.id === "admin-config-audit" && currentUser.role === "qtv") {
              const isConfigAuditOpen = openDropdownId === "qtv-config-audit";
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdownId("qtv-config-audit")}
                  onMouseLeave={() => setOpenDropdownId(null)}
                >
                  <button
                    type="button"
                    data-active={activeScreenId === "admin-config-audit" ? "true" : "false"}
                    onClick={() =>
                      setOpenDropdownId(isConfigAuditOpen ? null : "qtv-config-audit")
                    }
                    className="astr-header-btn relative px-2.5 xl:px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-80 transition-transform ${isConfigAuditOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isConfigAuditOpen && (
                    <div className="absolute left-0 top-full pt-1.5 z-50 w-72 animate-fadeIn">
                      <div className="rounded-2xl cosmic-card p-2 border border-indigo-500/30 shadow-2xl space-y-1">
                        <div className="px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-cyan-400 border border-white/10 bg-white/[0.04] mb-1">
                          Audit Log &amp; Cấu Hình
                        </div>
                        {qtvConfigAuditSubmenu.map((sub) => {
                          const SubIcon = sub.icon;
                          const isSubActive =
                            activeScreenId === sub.screen &&
                            (screenParams?.tab || "config") === sub.params.tab;
                          return (
                            <button
                              key={sub.params.tab}
                              type="button"
                              data-active={isSubActive ? "true" : "false"}
                              onClick={() => {
                                navigateTo(sub.screen, sub.params);
                                setOpenDropdownId(null);
                              }}
                              className={`astr-subject-dropdown-item w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 ${
                                isSubActive
                                  ? "border-indigo-400/50 bg-indigo-500/20"
                                  : "border-transparent"
                              }`}
                            >
                              <SubIcon className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                              <div className="min-w-0 flex flex-col">
                                <span className="text-xs font-bold text-white">
                                  {sub.label}
                                </span>
                                <span className="text-[11px] text-slate-400 truncate">
                                  {sub.desc}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            // Menu thả chọn môn học cho mục Khóa Ôn Luyện
            if (item.id === "lessons" && isStudentOrGuest) {
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdownId("lessons")}
                  onMouseLeave={() => setOpenDropdownId(null)}
                >
                  <button
                    type="button"
                    data-active={isActive ? "true" : "false"}
                    onClick={() => navigateTo("lessons")}
                    className="astr-header-btn relative px-2.5 xl:px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-80 transition-transform ${openDropdownId === "lessons" ? "rotate-180" : ""}`}
                    />
                  </button>

                  {openDropdownId === "lessons" && (
                    <div className="absolute left-0 top-full pt-1.5 z-50 w-72 animate-fadeIn">
                      <div className="rounded-2xl cosmic-card p-2 border border-indigo-500/30 shadow-2xl space-y-1">
                        <div className="px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-cyan-400 border border-white/10 bg-white/[0.04] mb-1">
                          Chọn Môn Học THPT
                        </div>
                        {vietjackSubjects.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              navigateTo("lessons", { subjectId: sub.id });
                              setOpenDropdownId(null);
                            }}
                            className="astr-subject-dropdown-item w-full text-left px-3 py-2 rounded-xl border border-transparent transition flex flex-col"
                          >
                            <span className="text-xs font-bold text-white">
                              {sub.label}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {sub.desc}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            // Menu thả cho mục Luyện Tập
            if (item.id === "practice-setup" && isStudentOrGuest) {
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdownId("practice")}
                  onMouseLeave={() => setOpenDropdownId(null)}
                >
                  <button
                    type="button"
                    data-active={isActive ? "true" : "false"}
                    onClick={() => navigateTo("practice-setup")}
                    className="astr-header-btn relative px-2.5 xl:px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-80 transition-transform ${openDropdownId === "practice" ? "rotate-180" : ""}`}
                    />
                  </button>

                  {openDropdownId === "practice" && (
                    <div className="absolute left-0 top-full pt-1.5 z-50 w-72 animate-fadeIn">
                      <div className="rounded-2xl cosmic-card p-2 border border-indigo-500/30 shadow-2xl space-y-1">
                        <div className="px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-cyan-400 border border-white/10 bg-white/[0.04] mb-1">
                          Luyện Tập &amp; Củng Cố
                        </div>
                        {visiblePracticeItems.map((entry) => (
                          <button
                            key={entry.label}
                            type="button"
                            onClick={() => {
                              const nextParams = entry.params?.openPlacement
                                ? { ...entry.params, openPlacement: Date.now() }
                                : entry.params;
                              navigateTo(entry.screen, nextParams);
                              setOpenDropdownId(null);
                            }}
                            className="astr-subject-dropdown-item w-full text-left px-3 py-2 rounded-xl border border-transparent transition flex flex-col"
                          >
                            <span className="text-xs font-bold text-white">
                              {entry.label}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {entry.desc}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            // Menu thả cho mục Thi Thử
            if (item.id === "exam-catalog" && isStudentOrGuest) {
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdownId("exam")}
                  onMouseLeave={() => setOpenDropdownId(null)}
                >
                  <button
                    type="button"
                    data-active={isActive ? "true" : "false"}
                    onClick={() => navigateTo("exam-catalog")}
                    className="astr-header-btn relative px-2.5 xl:px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-80 transition-transform ${openDropdownId === "exam" ? "rotate-180" : ""}`}
                    />
                  </button>

                  {openDropdownId === "exam" && (
                    <div className="absolute left-0 top-full pt-1.5 z-50 w-72 animate-fadeIn">
                      <div className="rounded-2xl cosmic-card p-2 border border-indigo-500/30 shadow-2xl space-y-1">
                        <div className="px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-cyan-400 border border-white/10 bg-white/[0.04] mb-1">
                          Phòng Thi Thử THPT
                        </div>
                        {visibleExamItems.map((entry) => (
                          <button
                            key={entry.label}
                            type="button"
                            onClick={() => {
                              const nextParams = entry.params?.openPlacement
                                ? { ...entry.params, openPlacement: Date.now() }
                                : entry.params;
                              navigateTo(entry.screen, nextParams);
                              setOpenDropdownId(null);
                            }}
                            className="astr-subject-dropdown-item w-full text-left px-3 py-2 rounded-xl border border-transparent transition flex flex-col"
                          >
                            <span className="text-xs font-bold text-white">
                              {entry.label}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {entry.desc}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            // Menu thả cho mục Tiến Độ Học Tập (gồm luôn Ôn Tập Tổng Hợp & Lộ Trình Tuần VIP)
            if (item.id === "review-progress" && isStudentOrGuest) {
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdownId("progress")}
                  onMouseLeave={() => setOpenDropdownId(null)}
                >
                  <button
                    type="button"
                    data-active={
                      isActive || activeScreenId === "vip-roadmap"
                        ? "true"
                        : "false"
                    }
                    onClick={() =>
                      navigateTo("review-progress", { tab: "progress" })
                    }
                    className="astr-header-btn relative px-2.5 xl:px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-80 transition-transform ${openDropdownId === "progress" ? "rotate-180" : ""}`}
                    />
                  </button>

                  {openDropdownId === "progress" && (
                    <div className="absolute left-0 top-full pt-1.5 z-50 w-72 animate-fadeIn">
                      <div className="rounded-2xl cosmic-card p-2 border border-indigo-500/30 shadow-2xl space-y-1">
                        <div className="px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-cyan-400 border border-white/10 bg-white/[0.04] mb-1">
                          Tiến Độ &amp; Ôn Tập Tổng Hợp
                        </div>
                        {visibleProgressItems.map((entry) => (
                          <button
                            key={entry.label}
                            type="button"
                            onClick={() => {
                              const nextParams = entry.params?.openPlacement
                                ? { ...entry.params, openPlacement: Date.now() }
                                : entry.params;
                              navigateTo(entry.screen, nextParams);
                              setOpenDropdownId(null);
                            }}
                            className="astr-subject-dropdown-item w-full text-left px-3 py-2 rounded-xl border border-transparent transition flex flex-col"
                          >
                            <span className="text-xs font-bold text-white">
                              {entry.label}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {entry.desc}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <button
                key={item.id + (item.params?.tab || "")}
                type="button"
                data-active={isActive ? "true" : "false"}
                onClick={() => navigateTo(item.id, item.params)}
                className="astr-header-btn relative px-2.5 xl:px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Menu mở rộng (chỉ hiển thị khi còn ít nhất 1 mục được phép) */}
          {moreNavItems.length > 0 && (
          <div
            className="relative"
            onMouseEnter={() => setShowMoreMenu(true)}
            onMouseLeave={() => setShowMoreMenu(false)}
          >
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(!showMoreMenu);
                setShowNotifications(false);
                setShowUserMenu(false);
              }}
              className="astr-header-btn px-2.5 xl:px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1"
              title="Menu mở rộng cho các chức năng khác"
            >
              <MoreHorizontal className="w-4 h-4" />
              <span>Khám Phá</span>
              <ChevronDown
                className={`w-3 h-3 opacity-80 transition-transform ${showMoreMenu ? "rotate-180" : ""}`}
              />
            </button>

            {showMoreMenu && (
              <div className="absolute left-0 top-full pt-1.5 z-50 w-72 animate-fadeIn">
                <div className="rounded-2xl cosmic-card p-2 border border-indigo-500/40 shadow-2xl text-xs">
                  <div className="px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-slate-400 border border-white/10 mb-1">
                    Chức Năng Mở Rộng
                  </div>

                  <div className="space-y-1">
                    {moreNavItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id + (item.params?.tab || "")}
                          onClick={() => {
                            navigateTo(item.id, item.params);
                            setShowMoreMenu(false);
                          }}
                          className="w-full text-left p-2 rounded-xl hover:bg-white/5 transition flex items-start gap-2.5 group"
                        >
                          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 flex items-center justify-center text-cyan-400 shrink-0 group-hover:scale-105 transition">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-white group-hover:text-cyan-300 transition truncate">
                                {item.label}
                              </span>
                              {item.badge && (
                                <span className="text-[9px] uppercase px-1.5 py-0.2 rounded font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 truncate mt-0.5">
                              {item.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
          )}
        </nav>

        {/* Right Section: Notification, Role Switcher, VIP Pill & User Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Nút chuyển đổi giao diện Sáng / Tối */}
          <ThemeToggle />

          {/* Biểu tượng thông báo (Notification Bell) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifications(!showNotifications);
                setShowMoreMenu(false);
                setShowUserMenu(false);
              }}
              className="astr-header-btn p-2 rounded-xl transition relative"
              title="Thông báo học tập & đề thi mới"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-cyan-400 absolute top-1.5 right-1.5" />
              )}
            </button>

            {showNotifications && (
              <div
                onMouseLeave={() => setShowNotifications(false)}
                className="absolute right-0 mt-2 w-80 rounded-2xl cosmic-card p-3 border border-indigo-500/40 shadow-2xl z-50 text-xs animate-fadeIn"
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-2">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Thông Báo Mới</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-cyan-300 bg-cyan-500/20 px-1.5 py-0.5 rounded font-mono">
                      {unreadNotificationsCount} Chưa đọc
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <button
                        onClick={() => {
                          setNotifications((prev) =>
                            prev.map((x) => ({ ...x, unread: false })),
                          );
                          if (currentUser.id !== "guest") {
                            notificationsApi.markAllRead().catch(() => {});
                          }
                        }}
                        className="text-[10px] text-slate-400 hover:text-white underline"
                      >
                        Đọc hết
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        setNotifications((prev) =>
                          prev.map((x) =>
                            x.id === n.id ? { ...x, unread: false } : x,
                          ),
                        );
                        if (currentUser.id !== "guest" && /^\d+$/.test(n.id)) {
                          notificationsApi.markRead(n.id).catch(() => {});
                        }
                        const rawLink = (n as { rawActionLink?: string }).rawActionLink || "";
                        if (rawLink.startsWith("feedback-inbox")) {
                          const focusId = rawLink.includes(":") ? rawLink.split(":")[1] : undefined;
                          openFeedbackModal({ initialTab: "history", focusFeedbackId: focusId });
                        } else {
                          navigateTo(n.actionScreen);
                        }
                        setShowNotifications(false);
                      }}
                      className={`p-2.5 rounded-xl cursor-pointer transition border ${
                        n.unread
                          ? "bg-indigo-950/40 border-indigo-500/30 hover:border-cyan-400"
                          : "bg-white/5 border-transparent hover:border-white/10"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span
                          className={`font-bold text-[11px] ${n.unread ? "text-cyan-200" : "text-slate-300"}`}
                        >
                          {n.title}
                        </span>
                        <span className="text-[9px] text-slate-500 font-mono shrink-0">
                          {n.time}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 line-clamp-2">
                        {n.desc}
                      </p>
                    </div>
                  ))}
                </div>

                {canSendFeedback && (
                  <div className="pt-2 mt-2 border-t border-white/10 text-center">
                    <button
                      onClick={() => {
                        onOpenFeedbackModal();
                        setShowNotifications(false);
                      }}
                      className="text-[11px] text-indigo-300 hover:text-white font-medium"
                    >
                      Báo lỗi hoặc góp ý cho ban biên tập
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* User profile avatar & menu */}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="w-9 h-9 rounded-full ring-2 ring-indigo-500/40 overflow-hidden hover:ring-cyan-400 transition"
              title="Menu tài khoản cá nhân"
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-full h-full object-cover"
              />
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl cosmic-card p-2 border border-white/10 shadow-2xl z-50 text-xs animate-fadeIn">
                <div className="p-2 border-b border-white/10 mb-1">
                  <div className="font-bold text-white truncate">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {currentUser.email}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-[10px] text-cyan-300">
                    <span className="capitalize">{currentUser.role}</span>
                    <span>•</span>
                    <span>{currentUser.vipTier === "vip" ? "PRE" : "Free"}</span>
                  </div>
                </div>

                {canEditProfileSelf && (
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onOpenProfileModal();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 transition flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Hồ sơ cá nhân</span>
                  </button>
                )}

                {currentUser.role === "student" &&
                  canAccessScreen(currentUser, "onboarding").allowed && (
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        navigateTo("onboarding");
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 transition flex items-center gap-2"
                    >
                      <GraduationCap className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Mục tiêu học tập</span>
                    </button>
                  )}

                {canAccessScreen(currentUser, "profile-settings").allowed && (
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      navigateTo("profile-settings");
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 transition flex items-center gap-2"
                  >
                    <Settings className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Cài đặt &amp; Quyền riêng tư</span>
                  </button>
                )}

                <div className="border-t border-white/10 my-1 pt-1">
                  <button
                    onClick={
                      currentUser.role === "guest"
                        ? () => {
                            setShowUserMenu(false);
                            navigateTo("auth-login");
                          }
                        : handleRealLogout
                    }
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-rose-300 hover:bg-rose-500/10 transition flex items-center gap-2 font-medium"
                  >
                    {currentUser.role === "guest" ? (
                      <User className="w-3.5 h-3.5 text-cyan-400" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5 text-rose-400" />
                    )}
                    <span>
                      {currentUser.role === "guest" ? "Đăng nhập" : "Đăng xuất"}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile hamburger menu button */}
          <button
            aria-label="Menu chính"
            aria-expanded={showMobileMenu}
            onClick={() => setShowMobileMenu(!showMobileMenu)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white lg:hidden"
          >
            {showMobileMenu ? (
              <X className="w-6 h-6" />
            ) : (
              <Menu className="w-6 h-6" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {showMobileMenu && (
        <div className="lg:hidden px-4 pt-2 pb-4 space-y-1 bg-[#090d1f] border-b border-indigo-900/40 animate-fadeIn">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const itemTab = item.params?.tab;
            const isActive = itemTab
              ? activeScreenId === item.id &&
                (screenParams?.tab
                  ? screenParams.tab === itemTab
                  : item.id === "admin-config-audit" && itemTab === "config")
              : activeScreenId === item.id;

            if (item.id === "admin-config-audit" && currentUser.role === "qtv") {
              return (
                <div key={item.id} className="space-y-1">
                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                    {item.label}
                  </div>
                  <div className="pl-3 space-y-1">
                    {qtvConfigAuditSubmenu.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive =
                        activeScreenId === sub.screen &&
                        (screenParams?.tab || "config") === sub.params.tab;
                      return (
                        <button
                          key={sub.params.tab}
                          data-active={isSubActive ? "true" : "false"}
                          onClick={() => {
                            navigateTo(sub.screen, sub.params);
                            setShowMobileMenu(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium ${
                            isSubActive
                              ? "bg-indigo-600/30 text-cyan-300 font-bold"
                              : "text-slate-300 hover:bg-white/5"
                          }`}
                        >
                          <SubIcon className="w-4 h-4 text-cyan-400" />
                          <span>{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }

            return (
              <button
                key={item.id + (item.params?.tab || "")}
                data-active={isActive ? "true" : "false"}
                onClick={() => {
                  navigateTo(item.id, item.params);
                  setShowMobileMenu(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium ${
                  isActive
                    ? "bg-indigo-600/30 text-cyan-300 font-bold"
                    : "text-slate-300 hover:bg-white/5"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 text-slate-400" />
                  <span>{item.label}</span>
                </div>
              </button>
            );
          })}

          {moreNavItems.length > 0 && (
          <div className="pt-2 border-t border-white/5 mt-2 space-y-1">
            <div className="text-[10px] uppercase font-bold text-slate-500 px-3 py-1">
              Khám phá thêm
            </div>
            {moreNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id + (item.params?.tab || "")}
                  onClick={() => {
                    navigateTo(item.id, item.params);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/5"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="text-[9px] uppercase px-1.5 py-0.2 rounded font-bold bg-amber-500/20 text-amber-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          )}
        </div>
      )}
    </header>
  );
};
