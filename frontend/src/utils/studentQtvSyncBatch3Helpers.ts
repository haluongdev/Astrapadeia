import type { Chapter, Lesson, Subject, UserRole, WeeklyStudyPlan } from '../types';
import type { PublicAuthConfig } from '../services/authApi';
import { mergeDynamicLimitsIntoSystemConfig, type DynamicQuotaSystemConfig } from './qtvPhase2Helpers';
import { toServerSubjectCode } from './loadLearningResource';

export const PUBLIC_CONFIG_VISIBILITY_COOLDOWN_MS = 15_000;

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
      showStudentDeletionRequest: false,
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

/**
 * Quyết định có gọi lại `getPublicRuntimeConfig()` khi người dùng quay lại tab (`visibilitychange`) hay không:
 * - Áp dụng cho cả Guest lẫn tài khoản đã đăng nhập (kể cả khi `vipTier` / `role` không đổi)
 *   để cập nhật tức thì 4 hạn mức động và cờ `vip_sales_enabled` / `ai_enabled` / `registration_enabled`.
 * - Bảo vệ bằng cooldown mặc định 15 giây tránh spam API khi chuyển tab liên tục.
 */
export function canRefreshPublicRuntimeConfigOnVisibility(ctx: {
  visibilityState: string;
  lastCheckAtMs: number;
  nowMs: number;
  minIntervalMs?: number;
}): boolean {
  if (ctx.visibilityState !== 'visible') return false;
  const cooldown = ctx.minIntervalMs ?? PUBLIC_CONFIG_VISIBILITY_COOLDOWN_MS;
  return ctx.nowMs - ctx.lastCheckAtMs >= cooldown;
}

export interface FullPublicRuntimeSystemConfig extends DynamicQuotaSystemConfig {
  allowRegistration: boolean;
  minPasswordLength: number;
  sessionTimeoutMinutes: number;
}

/**
 * Hợp nhất an toàn toàn bộ cấu hình runtime công khai từ `GET /api/auth/config`
 * vào `systemConfig` của Frontend.
 */
export function applyPublicRuntimeConfigToSystemConfig<T extends FullPublicRuntimeSystemConfig>(
  prev: T,
  cfg: PublicAuthConfig | null | undefined
): T {
  if (!cfg) return prev;
  const withLimits = mergeDynamicLimitsIntoSystemConfig(prev, {
    salesEnabled: cfg.vipSalesEnabled,
    aiEnabled: cfg.aiEnabled,
    limits: cfg.limits,
  });
  return {
    ...withLimits,
    allowRegistration:
      typeof cfg.registrationEnabled === 'boolean'
        ? cfg.registrationEnabled
        : withLimits.allowRegistration,
    minPasswordLength:
      typeof cfg.minPasswordLength === 'number' && cfg.minPasswordLength >= 8
        ? Math.floor(cfg.minPasswordLength)
        : withLimits.minPasswordLength,
    sessionTimeoutMinutes:
      typeof cfg.sessionIdleMinutes === 'number' && cfg.sessionIdleMinutes >= 5
        ? Math.floor(cfg.sessionIdleMinutes)
        : withLimits.sessionTimeoutMinutes,
  };
}

export interface LessonFlashcardItem {
  id: string;
  lessonId: string;
  subject: string;
  topic: string;
  frontTitle: string;
  frontContent: string;
  frontHint: string;
  backAnswer: string;
  backMethod: string;
  color: string;
}

const FLASHCARD_PALETTES = [
  'from-blue-600/30 to-indigo-600/30 border-indigo-500/40',
  'from-cyan-600/30 to-blue-600/30 border-cyan-500/40',
  'from-purple-600/30 to-pink-600/30 border-purple-500/40',
  'from-emerald-600/30 to-teal-600/30 border-emerald-500/40',
];

/**
 * Rút trích tối đa `maxCards` thẻ Flashcard học nhanh từ kiến thức trọng tâm (`keyPoints`)
 * và công thức (`formulas[]` / `keyFormulas[]`) của các bài giảng thật đã xuất bản (đã mở khóa).
 * Tuyệt đối không dùng dữ liệu mẫu tĩnh `SAMPLE_FLASHCARDS`: trả mảng rỗng nếu chưa có dữ liệu thật.
 */
export function buildFlashcardsFromPublishedLessons(
  lessons: readonly Lesson[],
  subjects: readonly Subject[],
  chapters: readonly Chapter[],
  maxCards = 8
): LessonFlashcardItem[] {
  if (!Array.isArray(lessons) || lessons.length === 0 || maxCards <= 0) {
    return [];
  }

  const subjectById = new Map(subjects.map((s) => [s.id, s.name]));
  const chapterById = new Map(chapters.map((c) => [c.id, c.title]));
  const cards: LessonFlashcardItem[] = [];
  const seen = new Set<string>();

  for (const lesson of lessons) {
    if (cards.length >= maxCards) break;
    if (lesson.status !== 'published') continue;
    // Chỉ tạo thẻ từ bài giảng đã mở khóa (có nội dung hoặc trọng tâm thật, không rò bài bị khóa)
    const keyPoints = Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [];
    const lessonFormulas = Array.isArray(lesson.keyFormulas)
      ? lesson.keyFormulas.filter((f: string) => Boolean(f && f.trim()))
      : [];
    if (keyPoints.length === 0 && lessonFormulas.length === 0) continue;

    const subjectName = subjectById.get(lesson.subjectId) || lesson.subjectId.toUpperCase();
    const topicName = chapterById.get(lesson.chapterId) || lesson.title;

    for (const kp of keyPoints) {
      if (cards.length >= maxCards) break;
      const kpTitle = String(kp?.title ?? '').trim();
      const kpContent = String(kp?.content ?? '').trim();
      const kpFormulas = Array.isArray(kp?.formulas)
        ? kp.formulas.map((f: unknown) => String(f ?? '').trim()).filter(Boolean)
        : [];
      if (!kpTitle || (!kpContent && kpFormulas.length === 0)) continue;

      const dedupKey = `${lesson.id}::${kp.id || kpTitle}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const primaryFormula = kpFormulas[0] || '';
      const backAnswer = primaryFormula || kpContent.slice(0, 260);
      const backMethod = primaryFormula
        ? (kpContent || `Thuộc bài giảng: ${lesson.title}`).slice(0, 260)
        : `Thuộc bài giảng: ${lesson.title}`;

      cards.push({
        id: `fc-${lesson.id}-${kp.id || cards.length + 1}`,
        lessonId: lesson.id,
        subject: subjectName,
        topic: topicName,
        frontTitle: kpTitle,
        frontContent: `Ôn tập trọng tâm bài "${lesson.title}": bạn hãy nhắc lại công thức / quy tắc cốt lõi của mục "${kpTitle}"?`,
        frontHint: primaryFormula
          ? 'Chạm để lật xem công thức & cách vận dụng chuẩn...'
          : 'Chạm để lật xem nội dung trọng tâm đã xuất bản...',
        backAnswer,
        backMethod,
        color: FLASHCARD_PALETTES[cards.length % FLASHCARD_PALETTES.length],
      });
    }

    if (cards.length < maxCards && keyPoints.length === 0 && lessonFormulas.length > 0) {
      const dedupKey = `${lesson.id}::formula-0`;
      if (!seen.has(dedupKey)) {
        seen.add(dedupKey);
        cards.push({
          id: `fc-${lesson.id}-formula`,
          lessonId: lesson.id,
          subject: subjectName,
          topic: topicName,
          frontTitle: lesson.title,
          frontContent: `Nhắc lại công thức trọng tâm quan trọng nhất trong bài "${lesson.title}"?`,
          frontHint: 'Chạm để lật xem công thức chuẩn...',
          backAnswer: lessonFormulas[0],
          backMethod: lesson.summary || `Bài giảng thuộc chuyên đề ${topicName}.`,
          color: FLASHCARD_PALETTES[cards.length % FLASHCARD_PALETTES.length],
        });
      }
    }
  }

  return cards;
}

export const FALLBACK_EXAM_SUBJECT_LABELS: Readonly<Record<string, string>> = {
  TOAN: 'Toán học',
  TIENG_ANH: 'Tiếng Anh',
  VAT_LI: 'Vật lí',
  HOA_HOC: 'Hóa học',
  SINH_HOC: 'Sinh học',
  LICH_SU: 'Lịch sử',
  DIA_LI: 'Địa lí',
  NGU_VAN: 'Ngữ văn',
  TIN_HOC: 'Tin học',
  GDKTPL: 'GD Kinh tế & Pháp luật',
  CONG_NGHE: 'Công nghệ',
};

/**
 * Tra cứu tên hiển thị của môn học trong Kho Đề Thi (ưu tiên dữ liệu động từ `mon_hoc` / `dbExams`,
 * hỗ trợ 100% môn mới do QTND tạo thay vì giới hạn 7 môn cố định).
 */
export function resolveExamSubjectLabel(
  rawCode: string,
  contextSubjects: readonly Pick<Subject, 'id' | 'code' | 'name'>[],
  exams: ReadonlyArray<{ ma_mon?: string | null; ten_mon?: string | null }>,
  explicitName?: string | null
): string {
  const cleanExplicit = typeof explicitName === 'string' ? explicitName.trim() : '';
  if (cleanExplicit) return cleanExplicit;

  const canonical = toServerSubjectCode(rawCode);
  if (!canonical) return rawCode;

  for (const s of contextSubjects) {
    if (toServerSubjectCode(s.code || s.id) === canonical && s.name?.trim()) {
      return s.name.trim();
    }
  }
  for (const ex of exams) {
    if (ex.ma_mon && toServerSubjectCode(ex.ma_mon) === canonical && ex.ten_mon?.trim()) {
      return ex.ten_mon.trim();
    }
  }
  return FALLBACK_EXAM_SUBJECT_LABELS[canonical] || rawCode;
}

/**
 * Dựng danh sách nút lọc môn học động cho `MockExamModule`:
 * hợp nhất danh mục `contextSubjects` từ PostgreSQL với mọi môn xuất hiện trong `dbExams`.
 */
export function buildExamSubjectFilterOptions(
  contextSubjects: readonly Pick<Subject, 'id' | 'code' | 'name'>[],
  exams: ReadonlyArray<{ ma_mon?: string | null; ten_mon?: string | null }>
): Array<[string, string]> {
  const map = new Map<string, string>();
  for (const s of contextSubjects) {
    const code = toServerSubjectCode(s.code || s.id);
    if (code && !map.has(code)) {
      map.set(code, s.name?.trim() || FALLBACK_EXAM_SUBJECT_LABELS[code] || code);
    }
  }
  for (const ex of exams) {
    const code = toServerSubjectCode(ex.ma_mon);
    if (code && !map.has(code)) {
      map.set(code, ex.ten_mon?.trim() || FALLBACK_EXAM_SUBJECT_LABELS[code] || code);
    }
  }
  if (map.size === 0) {
    return Object.entries(FALLBACK_EXAM_SUBJECT_LABELS);
  }
  return Array.from(map.entries());
}
