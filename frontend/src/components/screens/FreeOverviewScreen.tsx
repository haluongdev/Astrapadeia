import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Sparkles,
  Zap,
  Bot,
  AlertOctagon,
  Award,
  Crown,
  Clock,
  ArrowRight,
  TrendingUp,
  BookOpen,
  CheckCircle2,
  Lock
} from 'lucide-react';
import { ScreenId } from '../../types';
import { useApp } from '../../context/AppContext';
import { canAccessScreen, hasActivePermission } from '../../routes/screenRegistry';
import { getVipUpgradeCtaState } from '../../utils/studentQtvSyncBatch3Helpers';
import { CosmicCountdown } from '../CosmicCountdown';
import { learningApi, type ApiPracticeQuota } from '../../services/learningApi';

interface FreeOverviewScreenProps {
  onNavigate: (screenId: ScreenId) => void;
  onOpenVIPModal: () => void;
}

export const FreeOverviewScreen: React.FC<FreeOverviewScreenProps> = ({
  onNavigate,
  onOpenVIPModal
}) => {
  const { currentUser, systemConfig, aiDailyUsage, maxAIDailyUsage, mistakeItems, weakTopics, completedLessonIds, subjects, examSubmissions } = useApp();

  const [quotaInfo, setQuotaInfo] = useState<ApiPracticeQuota | null>(null);

  useEffect(() => {
    if (currentUser.id === 'guest' || currentUser.role !== 'student') {
      setQuotaInfo(null);
      return;
    }
    let alive = true;
    void learningApi
      .getPracticeQuota()
      .then((res) => {
        if (alive) setQuotaInfo(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentUser.id, currentUser.role, currentUser.vipTier]);

  const isFree = currentUser.vipTier === 'free';
  const isVip = currentUser.vipTier === 'vip';
  const isGuest = currentUser.role === 'guest';
  const canUseVipSelf = isGuest || hasActivePermission(currentUser, 'vip.self');
  const canPractice = isGuest || canAccessScreen(currentUser, 'practice-setup').allowed;
  const canViewProgress = isGuest || canAccessScreen(currentUser, 'review-progress').allowed;
  const headerVipCta = getVipUpgradeCtaState({
    enableVIPSale: systemConfig.enableVIPSale,
    isVip,
    hasVipPermission: canUseVipSelf,
    defaultLabel: 'Nâng Cấp PRE Không Giới Hạn',
  });
  const cardVipCta = getVipUpgradeCtaState({
    enableVIPSale: systemConfig.enableVIPSale,
    isVip,
    hasVipPermission: canUseVipSelf,
    defaultLabel: 'Xem Bảng Giá & Nâng Cấp PRE',
  });
  const practiceUsedToday = quotaInfo ? quotaInfo.usedToday : 0;
  const practiceMaxDaily = quotaInfo ? quotaInfo.dailyLimit : (isVip ? null : systemConfig.maxFreePracticeDaily);
  const mistakeBookMax = quotaInfo ? quotaInfo.mistakeBookLimit : (isVip ? null : systemConfig.maxFreeMistakeBookLimit);
  const practicePct =
    practiceMaxDaily && practiceMaxDaily > 0
      ? Math.min(100, Math.round((practiceUsedToday / practiceMaxDaily) * 100))
      : 0;
  const safeMaxAI = Math.max(1, maxAIDailyUsage || (isVip ? systemConfig.maxVIPAIQueriesDaily : systemConfig.maxFreeAIQueriesDaily));
  const aiPct = Math.min(100, Math.round((aiDailyUsage / safeMaxAI) * 100));
  const unresolvedMistakes = mistakeItems.filter(m => !m.resolved);
  const mistakePct =
    mistakeBookMax && mistakeBookMax > 0
      ? Math.min(100, Math.round((unresolvedMistakes.length / mistakeBookMax) * 100))
      : 0;
  const completedMockExamsCount = examSubmissions.filter(
    (s) => s.examId && !String(s.examId).startsWith('practice') && !String(s.examId).startsWith('BLT_')
  ).length;

  return (
    <div className="space-y-6 pb-16">
      {/* Screen Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-indigo-500/20">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-cyan-400">
            <LayoutDashboard className="w-4 h-4" />
            <span>Bảng Điều Khiển Học Sinh</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            Tổng Quan Gói Miễn Phí (FREE Tier)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Theo dõi định mức luyện tập hằng ngày, câu hỏi còn lại và chẩn đoán kiến thức trọng tâm
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          {isFree ? (
            <button
              type="button"
              disabled={headerVipCta.disabled}
              onClick={onOpenVIPModal}
              title={headerVipCta.detailMessage || undefined}
              className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                headerVipCta.disabled
                  ? 'bg-slate-800/80 text-slate-400 border border-white/10 cursor-not-allowed'
                  : 'bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 shadow-lg shadow-amber-400/20 hover:brightness-110 interactive-bounce'
              }`}
            >
              <Crown className={`w-4 h-4 ${headerVipCta.disabled ? 'text-slate-400' : 'text-slate-950'}`} />
              <span>{headerVipCta.buttonLabel}</span>
            </button>
          ) : (
            <span className="px-3.5 py-1.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" />
              <span>PRE Đang Hoạt Động</span>
            </span>
          )}
        </div>
      </div>

      {/* Countdown strip */}
      <CosmicCountdown />

      {/* Quota Tracking Grid (BR-VIP-02) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Practice Quota */}
        <div className="p-5 rounded-2xl cosmic-card border border-white/5 space-y-3 box-lift">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Luyện tập hôm nay</span>
            <span className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
              <Zap className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-white font-space">
              {practiceMaxDaily === null ? (
                <span>{practiceUsedToday} <span className="text-sm font-normal text-emerald-300">/ Không giới hạn</span></span>
              ) : (
                <span>{practiceUsedToday} <span className="text-sm font-normal text-slate-400">/ {practiceMaxDaily} câu</span></span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {practiceMaxDaily === null
                ? 'Đặc quyền gói PRE không giới hạn'
                : currentUser.id === 'guest'
                ? `Đăng nhập để sử dụng ${systemConfig.maxFreePracticeDaily} câu/ngày miễn phí`
                : `Còn lại ${Math.max(0, practiceMaxDaily - practiceUsedToday)} câu hôm nay`}
            </p>
          </div>
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-indigo-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${practicePct}%` }}
            />
          </div>
        </div>

        {/* AI Queries Quota */}
        <div className="p-5 rounded-2xl cosmic-card border border-white/5 space-y-3 box-lift">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Trợ lý AI Cosmos</span>
            <span className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400">
              <Bot className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-cyan-300 font-space">
              {aiDailyUsage} <span className="text-sm font-normal text-slate-400">/ {maxAIDailyUsage} lượt</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Hỏi đáp kiến thức THPT</p>
          </div>
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-cyan-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${aiPct}%` }}
            />
          </div>
        </div>

        {/* Mistake Notebook Quota */}
        <div className="p-5 rounded-2xl cosmic-card border border-white/5 space-y-3 box-lift">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Sổ câu sai tự động</span>
            <span className="p-2 rounded-xl bg-rose-500/15 text-rose-400">
              <AlertOctagon className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-rose-400 font-space">
              {mistakeBookMax === null ? (
                <span>{unresolvedMistakes.length} <span className="text-sm font-normal text-emerald-300">/ Không giới hạn</span></span>
              ) : (
                <span>{unresolvedMistakes.length} <span className="text-sm font-normal text-slate-400">/ {mistakeBookMax} câu</span></span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {mistakeBookMax === null
                ? 'Đặc quyền gói PRE không giới hạn sổ câu sai'
                : `Tối đa ${mistakeBookMax} câu (PRE không giới hạn)`}
            </p>
          </div>
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-rose-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${mistakePct}%` }}
            />
          </div>
        </div>

        {/* Mock Exams Completed (dữ liệu thực tế từ PostgreSQL) */}
        <div className="p-5 rounded-2xl cosmic-card border border-white/5 space-y-3 box-lift">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Đề thi thử đã làm</span>
            <span className="p-2 rounded-xl bg-amber-500/15 text-amber-400">
              <Award className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-amber-300 font-space">
              {completedMockExamsCount} <span className="text-sm font-normal text-slate-400">lượt thi</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isVip ? 'Mở toàn bộ đề chuẩn QĐ 764 (gồm đề VIP)' : 'Mở toàn bộ đề công khai & miễn phí QĐ 764'}
            </p>
          </div>
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-amber-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, completedMockExamsCount * 20)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Grid: Diagnosis & Action shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Weak Topics Diagnosis (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-base text-white font-space">
                  Chẩn Đoán Điểm Yếu & Khuyến Nghị Khắc Phục
                </h3>
              </div>
              {canViewProgress && (
                <button
                  onClick={() => onNavigate('review-progress')}
                  className="text-xs text-cyan-400 hover:underline flex items-center gap-1"
                >
                  <span>Xem chi tiết</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-3">
              {weakTopics.map((wt, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl bg-[#090d20] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 box-lift-subtle"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-white">{wt.topic}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          wt.status === 'Yếu'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {wt.status} ({wt.masteryPercentage}%)
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Môn: {subjects.find(s => s.id === wt.subjectId)?.name || wt.subjectId.toUpperCase()} • Đã làm {wt.sampleCount} câu
                    </div>
                  </div>

                  {canPractice && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onNavigate('practice-setup')}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition flex items-center gap-1"
                      >
                        <span>Luyện Ngay</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Quick learning actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              onClick={() => onNavigate('lessons')}
              className="p-5 rounded-2xl cosmic-card border border-white/5 hover:border-cyan-500/40 cursor-pointer transition space-y-2 box-lift group"
            >
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition">
                <BookOpen className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-sm text-white group-hover:text-cyan-300 transition">
                Thư Viện Bài Học THPT
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Đã hoàn thành {completedLessonIds.length} bài học. Tiếp tục học lý thuyết trọng tâm và công thức.
              </p>
            </div>

            <div
              onClick={() => onNavigate('exam-catalog')}
              className="p-5 rounded-2xl cosmic-card border border-white/5 hover:border-indigo-500/40 cursor-pointer transition space-y-2 box-lift group"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 group-hover:scale-110 transition">
                <Award className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-sm text-white group-hover:text-cyan-300 transition">
                Đề Thi Thử Tốt Nghiệp THPT
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Làm đề thi thử định dạng 3 phần: Trắc nghiệm 4 lựa chọn, Đúng/Sai 4 ý, Trả lời ngắn.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: PRE Comparison Banner (1 col) */}
        <div className="space-y-6">
          <div className="astr-pre-promo-banner p-6 rounded-2xl cosmic-card border border-amber-400/35 border-tracing-box space-y-4 box-lift">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-xs uppercase">
              <Crown className="w-4 h-4 text-amber-400 animate-pulse" />
              <span>Đặc Quyền Astrapeidia PRE</span>
            </div>
            <h4 className="font-extrabold text-base text-white leading-snug">
              Bứt Phá Điểm 9+ Không Còn Giới Hạn Hằng Ngày
            </h4>
            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Luyện tập không giới hạn (không bị chặn ở {systemConfig.maxFreePracticeDaily} câu/ngày)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{systemConfig.maxVIPAIQueriesDaily} lượt hỏi Trợ lý AI Cosmos mỗi ngày</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Mở toàn bộ đề thi thử độc quyền 2025–2026</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Lộ trình tuần cá nhân hóa thích ứng theo ngày</span>
              </div>
            </div>

            <button
              type="button"
              disabled={cardVipCta.disabled}
              onClick={onOpenVIPModal}
              title={cardVipCta.detailMessage || undefined}
              className={`w-full py-3 rounded-xl font-extrabold text-xs transition ${
                cardVipCta.disabled
                  ? 'bg-slate-800/80 text-slate-400 border border-white/10 cursor-not-allowed'
                  : 'bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-300 text-slate-950 shadow-lg shadow-amber-400/20 hover:brightness-105 interactive-bounce cursor-pointer'
              }`}
            >
              {cardVipCta.buttonLabel}
            </button>
            {cardVipCta.detailMessage && (
              <p className="text-[11px] text-amber-300/90 leading-snug">{cardVipCta.detailMessage}</p>
            )}
          </div>

          {/* Quick tips */}
          <div className="p-5 rounded-2xl bg-[#090d20] border border-white/5 space-y-2 text-xs text-slate-300">
            <div className="font-bold text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>Mẹo học tập thông minh:</span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Hãy duy trì chuỗi học tập mỗi ngày ít nhất 30 phút để kích hoạt thuật toán lặp lại ngắt quãng (Spaced Repetition), giúp ghi nhớ kiến thức công thức đến tận ngày thi 25/06/2026.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
