import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  canAccessScreen,
  hasActivePermission,
  getScreenMetadata,
} from '../routes/screenRegistry';
import { evaluateVipCheckoutGate } from './qtvPhase2Helpers';
import {
  createEmptyWeeklyPlan,
  formatDynamicQuotaCopy,
  getProfileUiVisibility,
  getVipUpgradeCtaState,
  shouldResetTransientLearningRam,
} from './studentQtvSyncBatch3Helpers';
import type { ScreenId, UserRole, VIPTier } from '../types';

const FULL_STUDENT_PERMS = [
  'public.view',
  'public.try',
  'content.published.view',
  'auth.access',
  'profile.self',
  'study.practice',
  'study.review',
  'study.progress',
  'ai.self',
  'feedback.send',
  'vip.self',
];

test('BUG-02 Frontend: Guest with empty permissions[] is NEVER blocked on public screens (#01-#05, #07-#09, #19, #30)', () => {
  const guest = {
    role: 'guest' as UserRole,
    vipTier: 'free' as VIPTier,
    permissions: [] as string[],
  };

  const guestAllowedScreens: ScreenId[] = [
    'home',
    'auth-login',
    'auth-register',
    'auth-otp',
    'auth-forgot',
    'overview-free',
    'lessons',
    'lesson-detail',
    'vip-pricing',
    'system-flow',
  ];

  for (const screenId of guestAllowedScreens) {
    const res = canAccessScreen(guest, screenId);
    assert.equal(
      res.allowed,
      true,
      `Guest must stay allowed on public screen ${screenId}, got reason=${res.reason}`
    );
  }

  // Guest still requires login on student-only screens
  const gatedForGuest: ScreenId[] = [
    'onboarding',
    'practice-setup',
    'practice-room',
    'practice-result',
    'exam-catalog',
    'exam-room',
    'exam-result',
    'review-progress',
    'vip-roadmap',
    'ai',
    'profile-settings',
  ];
  for (const screenId of gatedForGuest) {
    const res = canAccessScreen(guest, screenId);
    assert.equal(res.allowed, false);
    assert.equal(res.reason, 'not_logged_in');
  }
});

test('BUG-02 Frontend: Student screens #06-#20 enforce dynamic RBAC requiredPermissions per Appendix A', () => {
  const makeStudent = (revoked: string[], vipTier: VIPTier = 'free') => ({
    role: 'student' as UserRole,
    vipTier,
    vipExpiresAt: vipTier === 'vip' ? '2029-12-31T23:59:59Z' : undefined,
    permissions: FULL_STUDENT_PERMS.filter((p) => !revoked.includes(p)),
  });

  // Full permissions -> all non-VIP student screens allowed; VIP student also enters #17
  const fullFree = makeStudent([]);
  const fullVip = makeStudent([], 'vip');
  for (const id of [
    'onboarding',
    'overview-free',
    'lessons',
    'lesson-detail',
    'practice-setup',
    'practice-room',
    'practice-result',
    'exam-catalog',
    'exam-room',
    'exam-result',
    'review-progress',
    'ai',
    'vip-pricing',
    'profile-settings',
  ] as ScreenId[]) {
    assert.equal(canAccessScreen(fullFree, id).allowed, true, `Full student should access ${id}`);
  }
  assert.equal(canAccessScreen(fullVip, 'vip-roadmap').allowed, true);

  // Revoke `ai.self` -> #18 blocked, others unaffected
  const noAi = makeStudent(['ai.self']);
  assert.equal(canAccessScreen(noAi, 'ai').reason, 'permission_restricted');
  assert.equal(hasActivePermission(noAi, 'ai.self'), false);
  assert.equal(canAccessScreen(noAi, 'practice-setup').allowed, true);

  // Revoke `study.practice` -> all 6 Practice + Mock Exam screens (#10-#15) blocked
  const noPractice = makeStudent(['study.practice']);
  for (const id of [
    'practice-setup',
    'practice-room',
    'practice-result',
    'exam-catalog',
    'exam-room',
    'exam-result',
  ] as ScreenId[]) {
    const res = canAccessScreen(noPractice, id);
    assert.equal(res.allowed, false);
    assert.equal(res.reason, 'permission_restricted');
    assert.deepEqual(res.requiredPermissions, ['study.practice']);
  }

  // Revoke `content.published.view` -> #08 & #09 blocked for logged-in student
  const noLessons = makeStudent(['content.published.view']);
  assert.equal(canAccessScreen(noLessons, 'lessons').reason, 'permission_restricted');
  assert.equal(canAccessScreen(noLessons, 'lesson-detail').reason, 'permission_restricted');

  // Revoke `vip.self` -> #19 blocked AND VIP checkout gate returns `permission_restricted`
  const noVipSelf = makeStudent(['vip.self']);
  assert.equal(canAccessScreen(noVipSelf, 'vip-pricing').reason, 'permission_restricted');
  const gate = evaluateVipCheckoutGate({
    salesEnabled: true,
    isGuestOrNonStudent: false,
    hasSelectedPlan: true,
    hasVipPermission: hasActivePermission(noVipSelf, 'vip.self'),
  });
  assert.equal(gate.allowed, false);
  assert.equal(gate.reason, 'permission_restricted');

  // Revoke `study.progress` -> #17 blocked even for active VIP student; #16 stays open via `study.review`
  const noProgressVip = makeStudent(['study.progress'], 'vip');
  assert.equal(canAccessScreen(noProgressVip, 'vip-roadmap').reason, 'permission_restricted');
  assert.equal(canAccessScreen(noProgressVip, 'review-progress').allowed, true);
  // Revoke BOTH `study.progress` & `study.review` -> #16 blocked
  const noProgressOrReview = makeStudent(['study.progress', 'study.review'], 'vip');
  assert.equal(canAccessScreen(noProgressOrReview, 'review-progress').reason, 'permission_restricted');

  // Revoke `profile.self` -> #06 & #20 blocked for student, qtnd, and qtv
  const noProfileStudent = makeStudent(['profile.self']);
  assert.equal(canAccessScreen(noProfileStudent, 'onboarding').reason, 'permission_restricted');
  assert.equal(canAccessScreen(noProfileStudent, 'profile-settings').reason, 'permission_restricted');
  assert.equal(
    canAccessScreen(
      { role: 'qtv', vipTier: 'free', permissions: ['system.stats'] },
      'profile-settings'
    ).reason,
    'permission_restricted'
  );
  assert.equal(
    canAccessScreen(
      { role: 'qtv', vipTier: 'free', permissions: ['profile.self'] },
      'profile-settings'
    ).allowed,
    true
  );

  // Revoke `feedback.send` -> `hasActivePermission` returns false (used by Navbar, FeedbackModal, AppContext)
  const noFeedback = makeStudent(['feedback.send']);
  assert.equal(hasActivePermission(noFeedback, 'feedback.send'), false);

  // Unhydrated logged-in user (permissions undefined) stays unblocked to avoid pre-hydration flicker
  assert.equal(hasActivePermission({ role: 'student' }, 'feedback.send'), true);
  assert.equal(hasActivePermission({ role: 'guest', permissions: [] }, 'feedback.send'), false);

  // Verify every screen #06-#20 declares requiredPermissions
  for (const id of [
    'onboarding',
    'overview-free',
    'lessons',
    'lesson-detail',
    'practice-setup',
    'practice-room',
    'practice-result',
    'exam-catalog',
    'exam-room',
    'exam-result',
    'review-progress',
    'vip-roadmap',
    'ai',
    'vip-pricing',
    'profile-settings',
  ] as ScreenId[]) {
    const meta = getScreenMetadata(id);
    assert.ok(meta?.requiredPermissions && meta.requiredPermissions.length > 0, `Missing requiredPermissions on ${id}`);
  }
});

test('BUG-06: Transient learning RAM resets cleanly on 401 -> guest transition and account switch', () => {
  // Student forced to guest after 401 / lock / force-logout -> MUST reset RAM
  assert.equal(shouldResetTransientLearningRam('acc-student-1', 'guest', 'guest'), true);
  // Switching directly from student A to student B -> MUST reset RAM
  assert.equal(shouldResetTransientLearningRam('acc-student-1', 'acc-student-2', 'student'), true);
  // Same logged-in user (e.g. VIP tier upgrade via visibilitychange) -> keep active chat/plan RAM
  assert.equal(shouldResetTransientLearningRam('acc-student-1', 'acc-student-1', 'student'), false);
  // Guest staying guest -> no repeated reset
  assert.equal(shouldResetTransientLearningRam('guest', 'guest', 'guest'), false);

  const emptyPlan = createEmptyWeeklyPlan();
  assert.deepEqual(emptyPlan, {
    weekNumber: 1,
    startDate: '',
    endDate: '',
    focusTopics: [],
    tasks: [],
  });
});

test('BUG-12 & BUG-13: Dynamic quota copy has zero hardcoded 30/50 and VIP CTA reflects maintenance & permissions', () => {
  const copy = formatDynamicQuotaCopy({
    maxFreePracticeDaily: 45,
    maxFreeMistakeBookLimit: 75,
    maxFreeAIQueriesDaily: 15,
    maxVIPAIQueriesDaily: 80,
  });

  assert.ok(copy.accessGuardRegisterCta.includes('45 câu/ngày'));
  assert.ok(copy.navbarOverviewFreeDesc.includes('45 câu/ngày'));
  assert.ok(copy.studentHomeGuestPitch.includes('45 câu/ngày'));
  assert.ok(copy.studentHomeGuestPitch.includes('15 lượt/ngày'));
  assert.ok(copy.freeOverviewUnlimitedPractice.includes('45 câu/ngày'));
  assert.ok(copy.freeOverviewVipAiDaily.includes('80 lượt hỏi'));
  assert.ok(copy.vipPricingHeroCopy.includes('80 lượt hỏi'));
  assert.ok(copy.practiceFreeMistakeLimitLabel.includes('75 câu'));
  assert.ok(copy.guestTrialEmptyPrompt.includes('45 câu'));
  assert.ok(copy.guestTrialCompletePitch.includes('45 câu'));

  for (const text of Object.values(copy)) {
    assert.ok(!text.includes('30'), `Unexpected hardcoded 30 in "${text}"`);
    assert.ok(!text.includes('50'), `Unexpected hardcoded 50 in "${text}"`);
  }

  // Maintenance mode (vip_sales_enabled = false) disables upgrade CTAs for Free/Guest
  const maintFree = getVipUpgradeCtaState({
    enableVIPSale: false,
    isVip: false,
    hasVipPermission: true,
    defaultLabel: 'Nâng cấp PRE',
  });
  assert.equal(maintFree.isMaintenance, true);
  assert.equal(maintFree.disabled, true);
  assert.match(maintFree.buttonLabel, /tạm bảo trì/i);
  assert.ok(maintFree.detailMessage && maintFree.detailMessage.includes('bảo trì'));

  // Active VIP student is NOT locked by maintenance mode
  const maintVip = getVipUpgradeCtaState({
    enableVIPSale: false,
    isVip: true,
    hasVipPermission: true,
  });
  assert.equal(maintVip.isMaintenance, false);
  assert.equal(maintVip.disabled, false);

  // Revoked `vip.self` locks CTA with clear RBAC reason even when sales are enabled
  const revokedVip = getVipUpgradeCtaState({
    enableVIPSale: true,
    isVip: false,
    hasVipPermission: false,
  });
  assert.equal(revokedVip.isPermissionDisabled, true);
  assert.equal(revokedVip.disabled, true);
  assert.ok(revokedVip.detailMessage?.includes('vip.self'));

  // Normal enabled state uses defaultLabel
  const normal = getVipUpgradeCtaState({
    enableVIPSale: true,
    isVip: false,
    hasVipPermission: true,
    defaultLabel: 'Mở Cổng Thanh Toán VietQR Tự Động',
  });
  assert.equal(normal.disabled, false);
  assert.equal(normal.buttonLabel, 'Mở Cổng Thanh Toán VietQR Tự Động');
});

test('BUG-11: QTV profile & privacy UI strictly hides all Student-only fields while preserving Change Password', () => {
  const qtvUi = getProfileUiVisibility('qtv');
  assert.equal(qtvUi.isQtv, true);
  assert.equal(qtvUi.roleBadgeLabel, 'QTV · Quản trị hệ thống');
  assert.equal(qtvUi.showStudentAcademicFields, false);
  assert.equal(qtvUi.showQtndOrgFields, false);
  assert.equal(qtvUi.showStudyGoalsTab, false);
  assert.equal(qtvUi.showStudyScheduleReminders, false);
  assert.equal(qtvUi.showAiPersonalizationToggle, false);
  assert.equal(qtvUi.showStudentDeletionRequest, false);
  assert.equal(qtvUi.showChangePassword, true);
  assert.equal(qtvUi.showPersonalDataExport, true);

  const studentUi = getProfileUiVisibility('student');
  assert.equal(studentUi.isStudent, true);
  assert.equal(studentUi.showStudentAcademicFields, true);
  assert.equal(studentUi.showStudyGoalsTab, true);
  assert.equal(studentUi.showStudyScheduleReminders, true);
  assert.equal(studentUi.showAiPersonalizationToggle, true);
  assert.equal(studentUi.showStudentDeletionRequest, true);
  assert.equal(studentUi.showChangePassword, true);

  const qtndUi = getProfileUiVisibility('qtnd');
  assert.equal(qtndUi.isQtnd, true);
  assert.equal(qtndUi.showStudentAcademicFields, false);
  assert.equal(qtndUi.showQtndOrgFields, true);
  assert.equal(qtndUi.showStudyGoalsTab, false);
  assert.equal(qtndUi.showAiPersonalizationToggle, false);
  assert.equal(qtndUi.showStudentDeletionRequest, false);
  assert.equal(qtndUi.showChangePassword, true);
});

test('BUG-12 & BUG-14 static guard: zero hardcoded 30/50 quota literals or outdated simulated AI copy in Student UI', () => {
  const readSrc = (rel: string) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

  const privacy = readSrc('../components/PrivacySettingsPanel.tsx');
  assert.ok(!privacy.includes('Cosmos mô phỏng'), 'Outdated simulated Cosmos copy must be removed');
  assert.ok(!privacy.includes('(mô phỏng)'), 'Outdated (mô phỏng) copy must be removed');
  assert.ok(
    !privacy.includes('Chưa bao gồm toàn bộ lịch sử học tập'),
    'Outdated export disclaimer must be removed'
  );

  const practice = readSrc('../components/PracticeModule.tsx');
  assert.ok(!practice.includes("'Lưu tối đa 50 câu'"), 'PracticeModule must not hardcode 50 mistake limit');
  assert.ok(!practice.includes('isFree ? 30 : null'), 'PracticeModule must not hardcode 30 daily limit');

  const freeOverview = readSrc('../components/screens/FreeOverviewScreen.tsx');
  assert.ok(!freeOverview.includes('không bị chặn ở 30 câu'), 'FreeOverviewScreen must not hardcode 30 câu');
  assert.ok(!freeOverview.includes('50 lượt hỏi Trợ lý AI'), 'FreeOverviewScreen must not hardcode 50 lượt AI');

  const appTsx = readSrc('../App.tsx');
  assert.ok(!appTsx.includes('và 50 lượt hỏi Trợ lý AI'), 'App.tsx must not hardcode 50 lượt AI');

  const accessGuard = readSrc('../components/common/AccessGuard.tsx');
  assert.ok(!accessGuard.includes('(30 câu/ngày)'), 'AccessGuard must not hardcode 30 câu/ngày');

  const navbar = readSrc('../components/Navbar.tsx');
  assert.ok(!navbar.includes('hạn mức 30 câu/ngày'), 'Navbar must not hardcode 30 câu/ngày');

  const studentHome = readSrc('../components/StudentHome.tsx');
  assert.ok(!studentHome.includes('luyện tập 30 câu/ngày'), 'StudentHome must not hardcode 30 câu/ngày');

  const guestTrial = readSrc('../components/GuestTrialModal.tsx');
  assert.ok(!guestTrial.includes('30 câu luyện tập'), 'GuestTrialModal must not hardcode 30 câu');
});
