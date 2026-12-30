import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { StarfieldBackground } from './components/StarfieldBackground';
import { Navbar } from './components/Navbar';
import { CosmicSidebar } from './components/common/CosmicSidebar';
import { ScreenNavigatorModal } from './components/common/ScreenNavigatorModal';
import { AccessGuard } from './components/common/AccessGuard';

// Screen Components
import { StudentHome } from './components/StudentHome';
import { AuthLoginScreen } from './components/screens/AuthLoginScreen';
import { AuthRegisterScreen } from './components/screens/AuthRegisterScreen';
import { AuthOtpScreen } from './components/screens/AuthOtpScreen';
import { AuthForgotPasswordScreen } from './components/screens/AuthForgotPasswordScreen';
import { OnboardingScreen } from './components/screens/OnboardingScreen';
import { PrivacySettingsPanel } from './components/PrivacySettingsPanel';
import { FreeOverviewScreen } from './components/screens/FreeOverviewScreen';
import { SystemFlowMapScreen } from './components/screens/SystemFlowMapScreen';
import { ScreenPlaceholder } from './components/common/ScreenPlaceholder';

import { LearningModule } from './components/LearningModule';
import { PracticeModule } from './components/PracticeModule';
import { MistakeNotebook } from './components/MistakeNotebook';
import { MockExamModule } from './components/MockExamModule';
import { ComprehensiveReview } from './components/ComprehensiveReview';
import { ProgressModule } from './components/ProgressModule';
import { AIAssistantModule } from './components/AIAssistantModule';
import { ContentAdminModule } from './components/ContentAdminModule';
import { SystemAdminModule } from './components/SystemAdminModule';
import { QtndWorkspaceLayout } from './components/admin/QtndWorkspaceLayout';
import { QtvWorkspaceLayout } from './components/admin/QtvWorkspaceLayout';
import { QtndDashboardPanel } from './components/admin/QtndDashboardPanel';

// Modals
import { VIPPaymentModal } from './components/VIPPaymentModal';
import { UserProfileModal } from './components/UserProfileModal';
import { GuestTrialModal } from './components/GuestTrialModal';
import { FeedbackModal } from './components/FeedbackModal';

import { Question, ScreenId, UserProfile } from './types';
import { Sparkles, Crown, MessageSquare, BarChart3, Layers } from 'lucide-react';
import { getScreenMetadata, canAccessScreen, hasActivePermission } from './routes/screenRegistry';
import { getVipUpgradeCtaState } from './utils/studentQtvSyncBatch3Helpers';

const MainAppContent: React.FC = () => {
  const {
    activeScreenId,
    navigateTo,

    currentUser,
    systemConfig,
    isSidebarOpen,
    setSidebarOpen,
    isSearchPaletteOpen,
    setSearchPaletteOpen,
    screenParams,
    setAuthRedirectTarget,
    consumeAuthRedirectTarget,
    feedbackModalOpen,
    feedbackModalContext,
    openFeedbackModal,
    closeFeedbackModal,
  } = useApp();

  const isGuestUser = currentUser.role === 'guest';
  const canSendFeedback = isGuestUser || hasActivePermission(currentUser, 'feedback.send');
  const hasVipSelfPermission = isGuestUser || hasActivePermission(currentUser, 'vip.self');
  const canViewStudyProgress = isGuestUser || hasActivePermission(currentUser, 'study.progress');
  const canViewStudyReview = isGuestUser || hasActivePermission(currentUser, 'study.review');
  const roadmapVipCta = getVipUpgradeCtaState({
    enableVIPSale: systemConfig.enableVIPSale,
    isVip: currentUser.vipTier === 'vip',
    hasVipPermission: hasVipSelfPermission,
    defaultLabel: 'Mở Khóa Toàn Bộ Lộ Trình PRE',
  });
  const pricingVipCta = getVipUpgradeCtaState({
    enableVIPSale: systemConfig.enableVIPSale,
    isVip: currentUser.vipTier === 'vip',
    hasVipPermission: hasVipSelfPermission,
    defaultLabel: 'Mở Cổng Thanh Toán VietQR Tự Động',
  });

  // Modals state
  const [showVIPModal, setShowVIPModal] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showTrialModal, setShowTrialModal] = useState<boolean>(false);

  // Injected context for AI assistant
  const [aiContextQuestion, setAiContextQuestion] = useState<Question | null>(null);

  const handleAskAIWithQuestion = (q: Question) => {
    setAiContextQuestion(q);
    navigateTo('ai');
  };

  const handleStartPracticeWithSubject = (subjectId?: string) => {
    navigateTo('practice-setup', { subjectId: subjectId || 'toan' });
  };

  const handlePostAuthSuccess = (
    authenticatedUser: UserProfile | undefined,
    fallbackScreen: ScreenId
  ) => {
    const savedTarget = consumeAuthRedirectTarget();
    if (authenticatedUser && authenticatedUser.role === 'student' && savedTarget) {
      const check = canAccessScreen(authenticatedUser, savedTarget.screenId);
      if (check.allowed || check.reason === 'vip_required') {
        navigateTo(savedTarget.screenId, savedTarget.params);
        if (savedTarget.openVipAfterLogin) {
          setShowVIPModal(true);
        }
        return;
      }
    }
    navigateTo(fallbackScreen);
    if (authenticatedUser?.role === 'student' && savedTarget?.openVipAfterLogin) {
      setShowVIPModal(true);
    }
  };

  const screenMeta = getScreenMetadata(activeScreenId);
  const accessResult = canAccessScreen(currentUser, activeScreenId);
  const isRoleAuthorized = accessResult.allowed;
  const isQtndRole = currentUser.role === 'qtnd';
  const isQtvRole = currentUser.role === 'qtv';

  const resolveAdminTab = (
    fallback: 'overview' | 'accounts' | 'roles' | 'config' | 'audit' | 'revenue' | 'ai_observability'
  ) => {
    const requested = screenParams?.tab;
    if (
      requested === 'overview' ||
      requested === 'accounts' ||
      requested === 'roles' ||
      requested === 'config' ||
      requested === 'audit' ||
      requested === 'revenue' ||
      requested === 'ai_observability'
    ) {
      return requested;
    }
    return fallback;
  };

  const viewportContent = !isRoleAuthorized ? (
    <AccessGuard
      activeScreenId={activeScreenId}
      screenMeta={screenMeta}
      accessResult={accessResult}
      screenParams={screenParams}
      maxFreePracticeDaily={systemConfig.maxFreePracticeDaily}
      enableVIPSale={systemConfig.enableVIPSale}
      hasVipPermission={hasVipSelfPermission}
      onSaveAuthRedirect={setAuthRedirectTarget}
      navigateTo={navigateTo}
      onOpenVIPModal={() => setShowVIPModal(true)}
      onOpenGuestTrial={() => setShowTrialModal(true)}
      onOpenNavigator={() => setSearchPaletteOpen(true)}
    />
  ) : (
    <>
      {/* Screen Routing Resolution (30 Screens per Figma & SRS) */}

      {/* 01 · Trang chủ Astrapeidia / Dashboard QTND / Tổng quan QTV */}
      {activeScreenId === 'home' &&
        (isQtvRole ? (
          <SystemAdminModule initialTab="overview" />
        ) : isQtndRole ? (
          <QtndDashboardPanel />
        ) : (
          <StudentHome
            onStartPractice={handleStartPracticeWithSubject}
            onOpenExam={() => navigateTo('exam-catalog')}
            onOpenGuestTrial={() => setShowTrialModal(true)}
            onOpenVIPModal={() => setShowVIPModal(true)}
          />
        ))}

        {/* 02 · Đăng nhập */}
        {activeScreenId === 'auth-login' && (
          <AuthLoginScreen
            onNavigate={navigateTo}
            onAuthSuccess={handlePostAuthSuccess}
          />
        )}

        {/* 03 · Đăng ký */}
        {activeScreenId === 'auth-register' && (
          <AuthRegisterScreen onNavigate={navigateTo} />
        )}

        {/* 04 · Kích hoạt OTP */}
        {activeScreenId === 'auth-otp' && (
          <AuthOtpScreen
            onNavigate={navigateTo}
            onAuthSuccess={handlePostAuthSuccess}
          />
        )}

        {/* 05 · Khôi phục & đặt lại mật khẩu */}
        {activeScreenId === 'auth-forgot' && (
          <AuthForgotPasswordScreen onNavigate={navigateTo} />
        )}

        {/* 06 · Hồ sơ & mục tiêu ban đầu */}
        {activeScreenId === 'onboarding' && (
          <OnboardingScreen onNavigate={navigateTo} />
        )}

        {/* 07 · Tổng quan FREE */}
        {activeScreenId === 'overview-free' && (
          <FreeOverviewScreen
            onNavigate={navigateTo}
            onOpenVIPModal={() => setShowVIPModal(true)}
          />
        )}

        {/* 08 · Thư viện học tập & 09 · Chi tiết bài học */}
        {(activeScreenId === 'lessons' || activeScreenId === 'lesson-detail') && (
          <LearningModule
            onOpenVIPModal={() => setShowVIPModal(true)}
            onAskAIWithContext={() => navigateTo('ai')}
          />
        )}

        {/* 10 · Thiết lập luyện tập & 11 · Không gian luyện tập */}
        {(activeScreenId === 'practice-setup' || activeScreenId === 'practice-room') && (
          <PracticeModule
            onOpenVIPModal={() => setShowVIPModal(true)}
            onAskAIQuestion={handleAskAIWithQuestion}
          />
        )}

        {/* 12 · Kết quả luyện & sổ lỗi */}
        {activeScreenId === 'practice-result' && (
          <MistakeNotebook
            onAskAIQuestion={handleAskAIWithQuestion}
            onOpenPracticeWithMistakes={() => navigateTo('practice-setup')}
          />
        )}

        {/* 13 · Danh mục đề & 14 · Phiên thi đang làm & 15 · Kết quả đề thi */}
        {(activeScreenId === 'exam-catalog' ||
          activeScreenId === 'exam-room' ||
          activeScreenId === 'exam-result') && (
          <MockExamModule
            onOpenVIPModal={() => setShowVIPModal(true)}
            onAskAIQuestion={handleAskAIWithQuestion}
          />
        )}

        {/* 16 · Tiến độ học tập & Ôn tập tổng hợp (Phân biệt rõ ràng theo yêu cầu Ưu tiên 2.2) */}
        {activeScreenId === 'review-progress' && (() => {
          const requestedTab = screenParams?.tab === 'review' ? 'review' : 'progress';
          const effectiveTab =
            requestedTab === 'progress' && !canViewStudyProgress && canViewStudyReview
              ? 'review'
              : requestedTab === 'review' && !canViewStudyReview && canViewStudyProgress
                ? 'progress'
                : requestedTab;
          return (
            <div className="space-y-6">
              {/* Tab Switcher between Tiến Độ Học Tập & Ôn Tập Tổng Hợp */}
              <div className="p-2 rounded-2xl cosmic-card border border-white/10 flex items-center gap-2 max-w-md mx-auto">
                <button
                  type="button"
                  disabled={!canViewStudyProgress}
                  onClick={() => navigateTo('review-progress', { tab: 'progress' })}
                  title={!canViewStudyProgress ? 'Quyền study.progress hiện đang bị Quản trị viên tạm tắt' : undefined}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed ${
                    effectiveTab === 'progress'
                      ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-500/20'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Tiến Độ Học Tập</span>
                </button>

                <button
                  type="button"
                  disabled={!canViewStudyReview}
                  onClick={() => navigateTo('review-progress', { tab: 'review' })}
                  title={!canViewStudyReview ? 'Quyền study.review hiện đang bị Quản trị viên tạm tắt' : undefined}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed ${
                    effectiveTab === 'review'
                      ? 'bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow-md shadow-purple-500/20'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>Ôn Tập Tổng Hợp</span>
                </button>
              </div>

              {/* Render appropriate module based on active sub-tab */}
              {effectiveTab === 'progress' ? (
                <ProgressModule
                  focusRoadmapOnly={false}
                  onOpenVIPModal={() => setShowVIPModal(true)}
                />
              ) : (
                <ComprehensiveReview />
              )}
            </div>
          );
        })()}

        {/* 17 · Lộ trình cá nhân hóa tuần VIP */}
        {activeScreenId === 'vip-roadmap' && (
          <div className="space-y-6">
            <div className="p-5 sm:p-6 rounded-xl cosmic-card border border-amber-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs uppercase font-bold text-amber-400">
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span>Lộ Trình Tuần Cá Nhân Hóa</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white font-space">
                  Kế Hoạch Ôn Luyện Thích Ứng Theo Năng Lực
                </h2>
                <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                  Thuật toán cá nhân hóa tự động tính toán thời gian đến ngày thi THPT 2026, phân bổ khối lượng bài tập theo số giờ học mỗi ngày và ưu tiên cải thiện các chuyên đề yếu.
                </p>
              </div>

              {currentUser.vipTier !== 'vip' && (
                <button
                  type="button"
                  disabled={roadmapVipCta.disabled}
                  onClick={() => setShowVIPModal(true)}
                  title={roadmapVipCta.detailMessage || undefined}
                  className={`px-5 py-2.5 rounded-xl font-bold text-xs shrink-0 transition ${
                    roadmapVipCta.disabled
                      ? 'bg-slate-800/80 text-slate-400 border border-white/10 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-lg shadow-amber-400/25 interactive-bounce'
                  }`}
                >
                  {roadmapVipCta.buttonLabel}
                </button>
              )}
            </div>

            <ProgressModule
              focusRoadmapOnly={true}
              onOpenVIPModal={() => setShowVIPModal(true)}
            />
          </div>
        )}

        {/* 18 · Trợ lý AI */}
        {activeScreenId === 'ai' && (
          <AIAssistantModule
            onOpenVIPModal={() => setShowVIPModal(true)}
            injectedQuestion={aiContextQuestion}
            onClearInjectedQuestion={() => setAiContextQuestion(null)}
          />
        )}

        {/* 19 · So sánh PRE & thanh toán */}
        {activeScreenId === 'vip-pricing' && (
          <div className="space-y-6">
            <div className="p-6 rounded-2xl cosmic-card border border-amber-500/30 text-center space-y-3">
              <span className="text-xs uppercase font-bold text-amber-400">
                Bảng Giá Gói PRE & Cổng Thanh Toán
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white font-space">
                Gói Thuê Bao PRE Astrapeidia
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
                Mở toàn bộ ngân hàng câu hỏi nâng cao, đề thi thử chuẩn 2026 và {systemConfig.maxVIPAIQueriesDaily} lượt hỏi Trợ lý AI Cosmos mỗi ngày.
              </p>
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  disabled={pricingVipCta.disabled}
                  onClick={() => setShowVIPModal(true)}
                  title={pricingVipCta.detailMessage || undefined}
                  className={`px-6 py-3 rounded-2xl font-extrabold text-sm inline-flex items-center gap-2 transition ${
                    pricingVipCta.disabled
                      ? 'bg-slate-800/80 text-slate-400 border border-white/10 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-400 text-slate-950 shadow-xl shadow-amber-400/20 hover:brightness-110 interactive-bounce'
                  }`}
                >
                  <Crown className={`w-4 h-4 ${pricingVipCta.disabled ? 'text-slate-400' : 'text-slate-950'}`} />
                  <span>
                    {currentUser.vipTier === 'vip'
                      ? 'Xem Lịch Sử Giao Dịch & Gói PRE'
                      : pricingVipCta.buttonLabel}
                  </span>
                </button>
                {pricingVipCta.detailMessage && (
                  <p className="text-xs text-amber-300/90 max-w-lg mx-auto">{pricingVipCta.detailMessage}</p>
                )}
              </div>
            </div>
            {/* Embed the plans grid for instant viewing */}
            <FreeOverviewScreen
              onNavigate={navigateTo}
              onOpenVIPModal={() => setShowVIPModal(true)}
            />
          </div>
        )}

        {/* 20 · Cài đặt & Quyền riêng tư — không lồng Hồ sơ hoặc Mục tiêu */}
        {activeScreenId === 'profile-settings' && <PrivacySettingsPanel />}
        {/* 21 · Không gian nội dung & bài học (QTND) */}
        {activeScreenId === 'cms-lessons' && (
          <ContentAdminModule initialTab="lessons" />
        )}

        {/* 22 · Ngân hàng câu hỏi, soạn & nhập (QTND) */}
        {activeScreenId === 'cms-questions' && (
          <ContentAdminModule initialTab="questions" />
        )}

        {/* 23 · Ma trận & cấu trúc đề thi (QTND) */}
        {activeScreenId === 'cms-matrix' && (
          <ContentAdminModule initialTab="exam_matrix" />
        )}

        {/* 24 · Chấm tự luận & chấm lại (QTND) */}
        {activeScreenId === 'cms-grading' && (
          <ContentAdminModule initialTab="grading" />
        )}

        {/* 25 · Tài liệu tri thức RAG (QTND) */}
        {activeScreenId === 'cms-rag' && (
          <ContentAdminModule initialTab="rag" />
        )}

        {/* 26 · Phản hồi & chất lượng nội dung (QTND) */}
        {activeScreenId === 'cms-feedback' && (
          <ContentAdminModule initialTab="feedback" />
        )}

        {/* 27 · Tổng quan & tài khoản (QTV) */}
        {activeScreenId === 'admin-overview' && (
          <SystemAdminModule
            key={`admin-overview-${resolveAdminTab('overview')}`}
            initialTab={resolveAdminTab('overview')}
          />
        )}

        {/* 28 · Vai trò & phân quyền (QTV) */}
        {activeScreenId === 'admin-roles' && (
          <SystemAdminModule key="admin-roles" initialTab="roles" />
        )}

        {/* 29 · Cấu hình, nhật ký & quyền riêng tư (QTV) */}
        {activeScreenId === 'admin-config-audit' && (
          <SystemAdminModule
            key={`admin-config-audit-${resolveAdminTab('config')}`}
            initialTab={resolveAdminTab('config')}
          />
        )}

        {/* 30 · 00 · Tổng quan hệ thống & bản đồ luồng */}
        {activeScreenId === 'system-flow' && (
          <SystemFlowMapScreen onNavigate={navigateTo} />
        )}

        {/* Fallback Screen Placeholder */}
        {![
          'home', 'auth-login', 'auth-register', 'auth-otp', 'auth-forgot',
          'onboarding', 'overview-free', 'lessons', 'lesson-detail',
          'practice-setup', 'practice-room', 'practice-result',
          'exam-catalog', 'exam-room', 'exam-result', 'review-progress',
          'vip-roadmap', 'ai', 'vip-pricing', 'profile-settings',
          'cms-lessons', 'cms-questions', 'cms-matrix', 'cms-grading',
          'cms-rag', 'cms-feedback', 'admin-overview', 'admin-roles',
          'admin-config-audit', 'system-flow'
        ].includes(activeScreenId) && (
          <ScreenPlaceholder screenId={activeScreenId} onNavigate={navigateTo} />
        )}
    </>
  );

  if (isQtndRole) {
    return (
      <>
        <QtndWorkspaceLayout onOpenProfileModal={() => setShowProfileModal(true)}>
          {viewportContent}
        </QtndWorkspaceLayout>
        <UserProfileModal isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} />
        <FeedbackModal isOpen={feedbackModalOpen} onClose={closeFeedbackModal} context={feedbackModalContext} />
        <ScreenNavigatorModal
          isOpen={isSearchPaletteOpen}
          onClose={() => setSearchPaletteOpen(false)}
          onSelectScreen={navigateTo}
        />
      </>
    );
  }

  if (isQtvRole) {
    return (
      <>
        <QtvWorkspaceLayout onOpenProfileModal={() => setShowProfileModal(true)}>
          {viewportContent}
        </QtvWorkspaceLayout>
        <UserProfileModal isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} />
        <ScreenNavigatorModal
          isOpen={isSearchPaletteOpen}
          onClose={() => setSearchPaletteOpen(false)}
          onSelectScreen={navigateTo}
        />
      </>
    );
  }

  return (
    <div className="relative min-h-screen text-slate-100 flex flex-col justify-between cosmic-grid selection:bg-indigo-500/30 selection:text-indigo-200">
      {/* 0. Lớp hình nền cố định đồng bộ Ngày & Đêm (luôn nằm dưới cùng, phía sau toàn bộ nội dung) */}
      <div className="astr-theme-wallpaper" aria-hidden="true" />

      {/* 1. Twinkling Astronomical Starfield and Shooting Stars Canvas */}
      <StarfieldBackground />

      {/* 3. Persistent Unified Header/Navbar */}
      <Navbar
        onOpenVIPModal={() => setShowVIPModal(true)}
        onOpenProfileModal={() => setShowProfileModal(true)}
        onOpenFeedbackModal={() => openFeedbackModal()}
      />

      {/* 5. Main Dynamic Viewport */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12">
        {viewportContent}
      </main>

      {/* 6. Cosmic Footer */}
      <footer className="relative z-10 border-t border-indigo-950/60 bg-[#060814]/90 backdrop-blur-md py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2.5">
            <img
              src="/astrapeidia-logo.png"
              alt="Logo Astrapeidia"
              className="w-6 h-6 rounded-md object-cover shadow-sm"
            />
            <span className="font-extrabold text-slate-200 tracking-wider">ASTRAPEIDIA</span>
            <span className="text-slate-500">•</span>
            <span>Hệ thống Học Tập, Ôn Luyện & Thi Thử THPT</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            {canSendFeedback && (
              <>
                <button
                  onClick={() => openFeedbackModal()}
                  className="hover:text-cyan-300 transition interactive-bounce"
                >
                  Góp ý &amp; Báo lỗi
                </button>
                <span>•</span>
              </>
            )}
            {hasVipSelfPermission && (
              <>
                <button
                  onClick={() => setShowVIPModal(true)}
                  className={`font-semibold hover:underline interactive-bounce ${
                    !systemConfig.enableVIPSale && currentUser.vipTier !== 'vip'
                      ? 'text-slate-400'
                      : 'text-amber-300'
                  }`}
                >
                  {currentUser.vipTier === 'vip'
                    ? 'Gói PRE & Lịch Sử Giao Dịch'
                    : !systemConfig.enableVIPSale
                      ? 'Gói PRE (Tạm bảo trì mở bán)'
                      : 'Gói PRE Trả Phí'}
                </button>
                <span>•</span>
              </>
            )}
            <span className="text-slate-500">Bản quyền © 2025–2026 Astrapeidia</span>
          </div>
        </div>
      </footer>

      {/* 7. Reusable Cosmic Modals */}
      <VIPPaymentModal isOpen={showVIPModal} onClose={() => setShowVIPModal(false)} />
      <UserProfileModal isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} />
      <GuestTrialModal
        isOpen={showTrialModal}
        onClose={() => setShowTrialModal(false)}
        onSignUpAsStudent={() => {
          setShowTrialModal(false);
          navigateTo('auth-register');
        }}
      />
      <FeedbackModal isOpen={feedbackModalOpen} onClose={closeFeedbackModal} context={feedbackModalContext} />
      <ScreenNavigatorModal
        isOpen={isSearchPaletteOpen}
        onClose={() => setSearchPaletteOpen(false)}
        onSelectScreen={navigateTo}
      />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}
