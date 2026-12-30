import type { UserRole, WeeklyStudyPlan } from '../types';

export interface DynamicQuotaLimits {
  maxFreePracticeDaily: number;
  maxFreeMistakeBookLimit: number;
  maxFreeAIQueriesDaily: number;
  maxVIPAIQueriesDaily: number;
}

export interface VipUpgradeCtaState {
  isMaintenance: boolean;
  isPermissionDisabled: boolean;
  disabled: boolean;
  shortLabel: string;
  buttonLabel: string;
  detailMessage: string | null;
}

export interface ProfileUiVisibility {
  isQtv: boolean;
  isQtnd: boolean;
  isStudent: boolean;
  roleBadgeLabel: string;
  showStudentAcademicFields: boolean;
  showQtndOrgFields: boolean;
  showStudyGoalsTab: boolean;
  showStudyScheduleReminders: boolean;
  showAiPersonalizationToggle: boolean;
  showStudentDeletionRequest: boolean;
  showChangePassword: boolean;
  showPersonalDataExport: boolean;
}

/**
 * Quyết định có cần dọn sạch RAM học tập tạm thời (`aiMessages`, `aiSessionId`, `aiDailyUsage`,
 * `serverAiDailyLimit`, `weakTopics`, `weeklyPlan`, `transactions`) khi đổi người dùng
 * hoặc khi phiên bị đưa về `guest` sau 401 / khóa tài khoản / buộc đăng xuất hay không.
 */
export function shouldResetTransientLearningRam(
  prevUserId: string,
  nextUserId: string,
  nextRole: UserRole
): boolean {
  if (prevUserId !== nextUserId) {
    return true;
  }
  if (nextRole === 'guest' && prevUserId !== 'guest') {
    return true;
  }
  return false;
}

export function createEmptyWeeklyPlan(): WeeklyStudyPlan {
  return {
    weekNumber: 1,
    startDate: '',
    endDate: '',
    focusTopics: [],
    tasks: [],
  };
}

/**
 * Chuẩn hóa nhãn & trạng thái các nút CTA nâng cấp PRE/VIP bên ngoài `VIPPaymentModal`:
 * - Học sinh đã là VIP (`isVip === true`) luôn giữ trạng thái đang hoạt động bình thường.
 * - Nếu QTV tắt quyền `vip.self` (`hasVipPermission === false`): khóa nút & báo quyền tạm tắt.
 * - Nếu QTV tắt `vip_sales_enabled` (`enableVIPSale === false`): khóa nút mua mới & báo tạm bảo trì.
 */
export function getVipUpgradeCtaState(opts: {
  enableVIPSale: boolean;
  isVip: boolean;
  hasVipPermission?: boolean;
  defaultLabel?: string;
}): VipUpgradeCtaState {
  if (opts.isVip) {
    return {
      isMaintenance: false,
      isPermissionDisabled: false,
      disabled: false,
      shortLabel: 'PRE Đang Hoạt Động',
      buttonLabel: 'PRE Đang Hoạt Động',
      detailMessage: null,
    };
  }

  if (opts.hasVipPermission === false) {
    return {
      isMaintenance: false,
      isPermissionDisabled: true,
      disabled: true,
      shortLabel: 'Quyền PRE đang tạm tắt',
      buttonLabel: 'Quyền đăng ký PRE đang tạm tắt',
      detailMessage:
        'Quản trị viên hiện đang tạm tắt quyền đăng ký gói PRE (vip.self) trên vai trò của bạn.',
    };
  }

  if (!opts.enableVIPSale) {
    return {
      isMaintenance: true,
      isPermissionDisabled: false,
      disabled: true,
      shortLabel: 'PRE đang tạm bảo trì',
      buttonLabel: 'Đang tạm bảo trì mở bán PRE',
      detailMessage:
        'Quản trị viên hiện đang tạm ngưng mở bán gói PRE để bảo trì cấu hình. Vui lòng quay lại sau.',
    };
  }

  return {
    isMaintenance: false,
    isPermissionDisabled: false,
    disabled: false,
    shortLabel: 'Nâng cấp PRE',
    buttonLabel: opts.defaultLabel || 'Nâng Cấp PRE Ngay',
    detailMessage: null,
  };
}

/**
 * Ma trận cô lập giao diện Hồ sơ (`UserProfileModal`) & Quyền riêng tư (`PrivacySettingsPanel`) theo vai trò:
 * - `qtv`: ẩn tuyệt đối thành phần học sinh (Lớp 12, Trường THPT, Khối lớp, Mục tiêu học tập,
 *   Thông báo giờ rảnh, Cá nhân hóa AI, Yêu cầu xóa dữ liệu học sinh); giữ thông tin cơ bản & Đổi mật khẩu.
 * - `qtnd`: hiển thị thông tin biên tập viên, đổi mật khẩu, trích xuất dữ liệu; ẩn thành phần học sinh.
 * - `student`: hiển thị đầy đủ hồ sơ học tập, mục tiêu, nhắc giờ rảnh, cá nhân hóa AI & quyền riêng tư.
 */
export function getProfileUiVisibility(role: UserRole): ProfileUiVisibility {
  if (role === 'qtv') {
    return {
      isQtv: true,
      isQtnd: false,
      isStudent: false,
      roleBadgeLabel: 'QTV · Quản trị hệ thống',
      showStudentAcademicFields: false,
      showQtndOrgFields: false,
      showStudyGoalsTab: false,
      showStudyScheduleReminders: false,
      showAiPersonalizationToggle: false,
      showStudentDeletionRequest: false,
      showChangePassword: true,
      showPersonalDataExport: true,
    };
  }

  if (role === 'qtnd') {
    return {
      isQtv: false,
      isQtnd: true,
      isStudent: false,
      roleBadgeLabel: 'QTND · Biên tập viên',
      showStudentAcademicFields: false,
      showQtndOrgFields: true,
      showStudyGoalsTab: false,
      showStudyScheduleReminders: false,
      showAiPersonalizationToggle: false,
      showStudentDeletionRequest: true,
      showChangePassword: true,
      showPersonalDataExport: true,
    };
  }

  return {
    isQtv: false,
    isQtnd: false,
    isStudent: true,
    roleBadgeLabel: '',
    showStudentAcademicFields: true,
    showQtndOrgFields: false,
    showStudyGoalsTab: true,
    showStudyScheduleReminders: true,
    showAiPersonalizationToggle: true,
    showStudentDeletionRequest: true,
    showChangePassword: true,
    showPersonalDataExport: true,
  };
}

/**
 * Tạo các chuỗi hiển thị hạn mức động từ `systemConfig` (tuyệt đối không hardcode 30 / 50).
 */
export function formatDynamicQuotaCopy(limits: DynamicQuotaLimits) {
  const practiceDaily = Math.max(1, Math.floor(limits.maxFreePracticeDaily));
  const mistakeLimit = Math.max(1, Math.floor(limits.maxFreeMistakeBookLimit));
  const freeAiDaily = Math.max(1, Math.floor(limits.maxFreeAIQueriesDaily));
  const vipAiDaily = Math.max(1, Math.floor(limits.maxVIPAIQueriesDaily));

  return {
    accessGuardRegisterCta: `Đăng Ký Miễn Phí (${practiceDaily} câu/ngày)`,
    navbarOverviewFreeDesc: `Theo dõi hạn mức ${practiceDaily} câu/ngày và radar điểm yếu`,
    studentHomeGuestPitch: `Khách có thể làm thử 10 câu trắc nghiệm miễn phí. Đăng ký tài khoản chính thức để mở rộng hạn mức luyện tập ${practiceDaily} câu/ngày và kết nối Trợ lý AI (${freeAiDaily} lượt/ngày).`,
    freeOverviewUnlimitedPractice: `Luyện tập không giới hạn (không bị chặn ở ${practiceDaily} câu/ngày)`,
    freeOverviewVipAiDaily: `${vipAiDaily} lượt hỏi Trợ lý AI Cosmos mỗi ngày`,
    vipPricingHeroCopy: `Mở toàn bộ ngân hàng câu hỏi nâng cao, đề thi thử chuẩn 2026 và ${vipAiDaily} lượt hỏi Trợ lý AI Cosmos mỗi ngày.`,
    practiceFreeMistakeLimitLabel: `Lưu tối đa ${mistakeLimit} câu`,
    guestTrialEmptyPrompt: `Hãy đăng ký tài khoản Học sinh miễn phí (${practiceDaily} câu luyện tập/ngày + kho bài giảng công khai) để truy cập đầy đủ ngân hàng câu hỏi THPT.`,
    guestTrialCompletePitch: `Đăng ký tài khoản Học Sinh chính thức để mở khóa ${practiceDaily} câu luyện tập miễn phí/ngày, sổ tay lỗi sai lặp lại ngắt quãng và Trợ lý AI Cosmos.`,
  };
}
