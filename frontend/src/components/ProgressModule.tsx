import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  TrendingUp,
  Target,
  CheckCircle2,
  Download,
  Calendar,
  Sparkles,
  Sliders,
  Loader2,
  AlertOctagon,
  BookOpen
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { learningApi } from '../services/learningApi';
import { loadUserPlacement, type PlacementSubjectResult } from '../services/studyPreferencesStore';
import { PlacementAssessmentPanel } from './learning/PlacementAssessmentPanel';

interface ProgressModuleProps {
  focusRoadmapOnly?: boolean;
  onOpenVIPModal?: () => void;
}

const SUBJECT_CODE_TO_UI: Record<string, string> = {
  TOAN: 'toan',
  VAT_LI: 'ly',
  HOA_HOC: 'hoa',
  SINH_HOC: 'sinh',
  LICH_SU: 'su',
  DIA_LI: 'dia',
  TIENG_ANH: 'anh',
};

const CAP_DO_LABEL: Record<string, 'Yếu' | 'Trung bình' | 'Khá' | 'Tốt'> = {
  yeu: 'Yếu',
  trung_binh: 'Trung bình',
  kha: 'Khá',
  tot: 'Tốt',
  chua_du_du_lieu: 'Trung bình',
};

export const ProgressModule: React.FC<ProgressModuleProps> = ({
  focusRoadmapOnly = false,
}) => {
  const {
    currentUser,
    screenParams,
    completedLessonIds,
    examSubmissions,
    weakTopics,
    weeklyPlan,
    subjects,
    questions,
    updateProfile,
    toggleTaskCompletion,
    updateStudyHours,
  } = useApp();

  const [placementState, setPlacementState] = useState(() => loadUserPlacement(currentUser.id));
  const [showPlacementModal, setShowPlacementModal] = useState(() => Boolean(screenParams?.openPlacement));

  useEffect(() => {
    setPlacementState(loadUserPlacement(currentUser.id));
  }, [currentUser.id]);

  useEffect(() => {
    if (screenParams?.openPlacement) {
      setShowPlacementModal(true);
    }
  }, [screenParams?.openPlacement]);

  const [hoursInput, setHoursInput] = useState<number>(currentUser.studyHoursPerDay);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dashboardData, setDashboardData] = useState<any | null>(null);
  const [analyticsData, setAnalyticsData] = useState<any | null>(null);
  const [serverRoadmap, setServerRoadmap] = useState<{
    profile: any;
    roadmap: any;
    stages: any[];
    tasks: any[];
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [generatingRoadmap, setGeneratingRoadmap] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadProgressFromServer = useCallback(async () => {
    if (currentUser.id === 'guest') {
      setDashboardData(null);
      setAnalyticsData(null);
      setServerRoadmap(null);
      return;
    }
    setLoading(true);
    try {
      const [dash, ana, rm] = await Promise.all([
        learningApi.getProgressDashboard(),
        learningApi.getAnalytics(),
        learningApi.getRoadmap().catch(() => null),
      ]);
      setDashboardData(dash);
      setAnalyticsData(ana);
      if (rm) {
        setServerRoadmap(rm);
        const mins = Number(rm.profile?.so_phut_hoc_moi_ngay ?? 0);
        if (mins > 0) {
          setHoursInput(Math.round((mins / 60) * 2) / 2);
        }
      }
    } catch (err) {
      console.warn('Could not load progress dashboard from server:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUser.id]);

  useEffect(() => {
    void loadProgressFromServer();
  }, [loadProgressFromServer, examSubmissions.length]);

  // Use PostgreSQL server data when available, fallback to local state for guests
  const overview = dashboardData?.overview;
  const totalSubmissions = overview ? overview.totalAttempts : examSubmissions.length;
  const practiceAttempts = overview ? overview.practiceAttempts : 0;
  const examAttempts = overview ? overview.examAttempts : totalSubmissions;
  const avgScore =
    overview && overview.averageScore !== null
      ? Number(overview.averageScore).toFixed(1)
      : examSubmissions.length > 0
      ? (examSubmissions.reduce((acc, cur) => acc + cur.score, 0) / examSubmissions.length).toFixed(1)
      : '0.0';

  const totalCorrect = overview
    ? overview.totalCorrectAnswers
    : examSubmissions.reduce((acc, cur) => acc + cur.correctCount, 0);
  const totalWrong = overview
    ? overview.totalWrongAnswers
    : examSubmissions.reduce((acc, cur) => acc + cur.wrongCount, 0);
  const totalQuestionsDone = overview
    ? overview.totalQuestionsAnswered ?? totalCorrect + totalWrong
    : examSubmissions.reduce(
        (acc, cur) => acc + cur.correctCount + cur.wrongCount + cur.unansweredCount,
        0
      );
  const accuracyRate =
    totalQuestionsDone > 0 ? Math.round((totalCorrect / totalQuestionsDone) * 100) : 0;

  const openMistakes = overview ? overview.openMistakes : 0;
  const resolvedMistakes = overview ? overview.resolvedMistakes : 0;
  const lessonsCompletedCount = overview ? overview.lessonsCompleted : completedLessonIds.length;
  const totalStudySeconds = overview ? Number(overview.totalStudySeconds ?? 0) : 0;
  const totalStudyMinutes = Math.round(totalStudySeconds / 60);
  const aiActivities = overview ? Number(overview.aiActivities ?? 0) : 0;

  const serverTopics = Array.isArray(dashboardData?.topics)
    ? dashboardData.topics.filter((t: any) => t.total_questions_answered > 0)
    : [];

  const displayTopics =
    serverTopics.length > 0
      ? serverTopics.map((t: any) => ({
          topic: `${t.ten_chu_de} (${t.ten_mon})`,
          subjectId: SUBJECT_CODE_TO_UI[t.ma_mon] ?? t.ma_mon.toLowerCase(),
          masteryPercentage: Math.round((t.mastery_ratio ?? 0) * 100),
          status:
            t.total_questions_answered < 10
              ? ('Chưa đủ dữ liệu' as const)
              : CAP_DO_LABEL[t.cap_do] ?? 'Trung bình',
          sampleCount: t.total_questions_answered,
          correctCount: t.correct_questions_answered,
        }))
      : weakTopics;

  const subjectBreakdown = Array.isArray(overview?.subjectBreakdown)
    ? overview.subjectBreakdown
    : [];

  const handleGenerateRoadmap = async (customHours?: number) => {
    const hrs = customHours ?? hoursInput;
    updateStudyHours(hrs);
    showToast(`Đã cập nhật lộ trình mới theo ${hrs} giờ học/ngày (< 1s)!`);
    if (currentUser.id !== 'guest') {
      void learningApi.generateRoadmap({ dailyStudyMinutes: Math.max(30, Math.round(hrs * 60)), allowAiPersonalization: true }).then((rm) => { if (rm) setServerRoadmap(rm); }).catch(() => {});
    }
  };

  const handleSaveHours = () => {
    void handleGenerateRoadmap(hoursInput);
  };

  const handleToggleServerTask = async (task: any) => {
    const nextStatus = task.trang_thai === 'hoan_thanh' ? 'chua_lam' : 'hoan_thanh';
    try {
      await learningApi.updateRoadmapTaskStatus(task.ma_nhiem_vu, nextStatus);
      setServerRoadmap(prev =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t: any) =>
                t.ma_nhiem_vu === task.ma_nhiem_vu ? { ...t, trang_thai: nextStatus } : t
              ),
            }
          : prev
      );
    } catch (err) {
      console.warn('Failed to update roadmap task status:', err);
      showToast('Không thể cập nhật trạng thái nhiệm vụ lúc này.');
    }
  };

  const handleExportPDF = () => {
    showToast('Tính năng Mô phỏng: Báo cáo tiến độ học tập Astrapeidia PDF đã được tạo.');
  };

  return (
    <div className="space-y-6 pb-16">
      {toastMessage && (
        <div className="p-3.5 rounded-2xl bg-indigo-950/80 border border-cyan-400/40 text-cyan-200 text-xs flex items-center gap-2 animate-fadeIn shadow-lg shadow-cyan-950/40">
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-indigo-500/25">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-cyan-400">
            <BarChart3 className="w-4 h-4" />
            <span>Phân Tích Tiến Độ & Lộ Trình (PROG & PERS)</span>
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            Bản Đồ Năng Lực & Quỹ Đạo Học Tập Thích Ứng
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Đánh giá mức thành thạo trực tiếp từ dữ liệu bài làm PostgreSQL và tự động đề xuất lộ trình tuần
          </p>
        </div>

        <button
          onClick={handleExportPDF}
          className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-xs font-bold flex items-center gap-2 transition self-start md:self-auto"
        >
          <Download className="w-4 h-4 text-cyan-400" />
          <span>Xuất Báo Cáo PDF</span>
        </button>
      </div>

      {/* KPI Cards */}
      {!focusRoadmapOnly && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-4">
          <div className="p-4 rounded-2xl cosmic-card border border-white/5">
            <div className="text-xs text-slate-400 mb-1">Điểm Trung Bình</div>
            <div className="text-2xl sm:text-3xl font-black text-cyan-400 font-space">{avgScore}</div>
            <div className="text-[10px] text-slate-500 mt-1">
              {totalSubmissions} lượt ({practiceAttempts} luyện tập, {examAttempts} đề thi)
            </div>
          </div>

          <div className="p-4 rounded-2xl cosmic-card border border-white/5">
            <div className="text-xs text-slate-400 mb-1">Tỷ Lệ Chính Xác</div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-space">{accuracyRate}%</div>
            <div className="text-[10px] text-slate-500 mt-1">
              Đúng {totalCorrect} / {totalQuestionsDone} câu đã làm
            </div>
          </div>

          <div className="p-4 rounded-2xl cosmic-card border border-white/5">
            <div className="text-xs text-slate-400 mb-1">Đúng / Sai Thực Tế</div>
            <div className="text-2xl sm:text-3xl font-black text-white font-space">
              <span className="text-emerald-400">{totalCorrect}</span>
              <span className="text-slate-500 text-lg mx-1">/</span>
              <span className="text-rose-400">{totalWrong}</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-1">Câu đúng / Câu trả lời sai</div>
          </div>

          <div className="p-4 rounded-2xl cosmic-card border border-white/5">
            <div className="text-xs text-slate-400 mb-1">Sổ Câu Sai</div>
            <div className="text-2xl sm:text-3xl font-black text-rose-400 font-space">{openMistakes}</div>
            <div className="text-[10px] text-slate-500 mt-1">
              Chưa khắc phục • {resolvedMistakes} đã khắc phục
            </div>
          </div>

          <div className="p-4 rounded-2xl cosmic-card border border-white/5">
            <div className="text-xs text-slate-400 mb-1">Bài Học Đã Hoàn Thành</div>
            <div className="text-2xl sm:text-3xl font-black text-indigo-400 font-space">{lessonsCompletedCount}</div>
            <div className="text-[10px] text-slate-500 mt-1">Chương trình THPT</div>
          </div>

          <div className="p-4 rounded-2xl cosmic-card border border-white/5">
            <div className="text-xs text-slate-400 mb-1">Chuỗi Học Liên Tiếp</div>
            <div className="text-2xl sm:text-3xl font-black text-amber-400 font-space">{currentUser.streakDays}</div>
            <div className="text-[10px] text-slate-500 mt-1">Ngày học đều đặn</div>
          </div>

          <div className="p-4 rounded-2xl cosmic-card border border-white/5">
            <div className="text-xs text-slate-400 mb-1">Thời Gian Học</div>
            <div className="text-2xl sm:text-3xl font-black text-cyan-300 font-space">
              {Math.floor(totalStudyMinutes / 60)}h {totalStudyMinutes % 60}m
            </div>
            <div className="text-[10px] text-slate-500 mt-1">{aiActivities} hoạt động hỏi AI đã ghi nhận</div>
          </div>
        </div>
      )}

      {/* Results by Subject from PostgreSQL */}
      {!focusRoadmapOnly && subjectBreakdown.some((s: any) => s.attemptCount > 0) && (
        <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            Thống Kê Kết Quả Luyện Tập & Thi Theo Môn Học
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjectBreakdown
              .filter((s: any) => s.attemptCount > 0)
              .map((s: any) => {
                const totalQ = s.totalCorrect + s.totalWrong + s.totalUnanswered;
                const acc = totalQ > 0 ? Math.round((s.totalCorrect / totalQ) * 100) : 0;
                return (
                  <div key={s.subjectId} className="p-4 rounded-xl bg-[#090d20] border border-white/5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{s.subjectName}</span>
                      <span className="text-cyan-300 font-mono font-bold">{s.attemptCount} lượt làm</span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-black text-cyan-400 font-space">
                        {s.averageScore !== null ? Number(s.averageScore).toFixed(1) : '0.0'}đ
                      </span>
                      <span className="text-xs text-emerald-400 font-semibold">
                        Đúng {s.totalCorrect}/{totalQ} câu ({acc}%)
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Target Scores Radar / Comparison (FR-PROG-06) */}
      {!focusRoadmapOnly && (
        <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <Target className="w-4 h-4 text-cyan-400" />
            Khoảng Cách So Với Điểm Mục Tiêu Đại Học
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Object.entries(currentUser.targetScores).map(([subId, targetScore]) => {
              const sub = subjects.find(s => s.id === subId);
              const serverSub = subjectBreakdown.find(
                (s: any) => (SUBJECT_CODE_TO_UI[s.subjectId] ?? s.subjectId.toLowerCase()) === subId
              );
              const subSubmissions = examSubmissions.filter(s => s.subjectId === subId);
              const currentSubAvg =
                serverSub && serverSub.averageScore !== null
                  ? Number(Number(serverSub.averageScore).toFixed(1))
                  : subSubmissions.length > 0
                  ? Number((subSubmissions.reduce((a, b) => a + b.score, 0) / subSubmissions.length).toFixed(1))
                  : 0.0;

              const diff = Number((targetScore - currentSubAvg).toFixed(1));
              const progressPct = targetScore > 0 ? Math.min(100, Math.round((currentSubAvg / targetScore) * 100)) : 0;

              return (
                <div key={subId} className="p-4 rounded-xl bg-[#090d20] border border-white/5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{sub?.name || subId.toUpperCase()}</span>
                    <span className="text-cyan-300 font-bold font-mono">Mục tiêu: {targetScore}</span>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-black text-slate-200 font-space">{currentSubAvg}</span>
                    <span className={`text-xs font-semibold ${diff > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {diff > 0 ? `Còn thiếu ${diff}đ` : 'Đạt mục tiêu 🎉'}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-cyan-400 to-indigo-500 h-full rounded-full"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!focusRoadmapOnly && Array.isArray(analyticsData?.timeline) && analyticsData.timeline.length > 0 && (
        <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4" data-testid="progress-score-timeline">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            Điểm Theo Thời Gian
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {analyticsData.timeline.slice(-12).map((entry: any, index: number) => {
              const score = entry.tong_diem === null ? 0 : Number(entry.tong_diem);
              const date = entry.ngay_lam
                ? new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(new Date(entry.ngay_lam))
                : `Bài ${index + 1}`;
              return (
                <div key={entry.ma_bai_lam || index} className="p-3 rounded-xl bg-[#090d20] border border-white/5">
                  <div className="text-[10px] text-slate-500">{date}</div>
                  <div className="mt-2 text-xl font-black text-cyan-300 font-space">{score.toFixed(1)}</div>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-500"
                      style={{ width: `${Math.min(100, Math.max(0, score * 10))}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[9px] text-slate-400 truncate">{entry.tieu_de || entry.ma_bai_lam}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Cognitive Level Breakdown from Analytics API */}
      {!focusRoadmapOnly && Array.isArray(analyticsData?.cognitiveBreakdown) && analyticsData.cognitiveBreakdown.length > 0 && (
        <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-indigo-400" />
            Độ Chính Xác Theo Cấp Độ Tư Duy (Nhận Biết • Thông Hiểu • Vận Dụng)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {analyticsData.cognitiveBreakdown.map((cb: any) => {
              const label =
                cb.level === 'biet'
                  ? 'Nhận Biết'
                  : cb.level === 'hieu'
                  ? 'Thông Hiểu'
                  : 'Vận Dụng';
              return (
                <div key={cb.level} className="p-4 rounded-xl bg-[#090d20] border border-white/5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">{label}</span>
                    <span className="text-cyan-300 font-mono">
                      {cb.correctAnswered}/{cb.totalAnswered} câu đúng
                    </span>
                  </div>
                  <div className="text-xl font-black text-emerald-400 font-space">{cb.accuracyPercent}%</div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-400 h-full rounded-full"
                      style={{ width: `${Math.min(100, cb.accuracyPercent)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Row: Mức Thành Thạo Chủ Đề (BR-PERS-01) + Lộ Trình Cá Nhân Hóa (FR-PERS-04) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Mastery Levels by Topic */}
        <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Mức Độ Thành Thạo Chủ Đề
            </h3>
            <span className="text-xs text-slate-400">Đo lường thời gian thực</span>
          </div>

          <div className="space-y-3">
            {displayTopics.map((wt: any, idx: number) => (
              <div key={idx} className="p-3.5 rounded-xl bg-[#090d20] border border-white/5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-200">{wt.topic}</span>
                    <span className="text-[10px] text-slate-400">({wt.sampleCount} câu đã làm)</span>
                  </div>
                  <span
                    className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                      wt.status === 'Yếu'
                        ? 'bg-rose-500/20 text-rose-300'
                        : wt.status === 'Trung bình' || wt.status === 'Chưa đủ dữ liệu'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {wt.status} ({wt.masteryPercentage}%)
                  </span>
                </div>

                {/* Meter */}
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      wt.status === 'Yếu'
                        ? 'bg-rose-500'
                        : wt.status === 'Trung bình' || wt.status === 'Chưa đủ dữ liệu'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${wt.masteryPercentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Personalized Adaptive Roadmap (FR-PERS-04, 06) */}
        <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-purple-400" />
                {serverRoadmap?.roadmap
                  ? `Lộ Trình Cá Nhân Hóa (Phiên bản v${serverRoadmap.roadmap.phien_ban})`
                  : `Lộ Trình Tuần Cá Nhân Hóa (Tuần ${weeklyPlan.weekNumber})`}
              </h3>
              <span className="text-[11px] text-cyan-300 font-semibold">
                {serverRoadmap?.roadmap
                  ? `${serverRoadmap.roadmap.ngay_bat_dau} - ${serverRoadmap.roadmap.ngay_ket_thuc}`
                  : weeklyPlan.startDate && weeklyPlan.endDate
                  ? `${weeklyPlan.startDate} - ${weeklyPlan.endDate}`
                  : 'Chưa có lịch trình tuần'}
              </span>
            </div>
            <button
              onClick={() => void handleGenerateRoadmap()}
              disabled={generatingRoadmap}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white font-bold text-[11px] flex items-center gap-1.5 transition disabled:opacity-50"
            >
              {generatingRoadmap ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{serverRoadmap?.roadmap ? 'AI Làm Mới Lộ Trình' : 'Tạo Lộ Trình AI'}</span>
            </button>
          </div>

          {/* AI Roadmap Diagnosis & Summary */}
          {serverRoadmap?.roadmap && (
            <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  Phân Tích & Nhận Xét Lộ Trình AI
                </span>
                {serverRoadmap.roadmap.canh_bao_thieu_thoi_gian && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                    Quỹ thời gian eo hẹp — nên tăng giờ/ngày
                  </span>
                )}
              </div>
              <p className="text-slate-200 leading-relaxed whitespace-pre-line">
                {serverRoadmap.roadmap.danh_gia_diem_yeu?.aiSummary || serverRoadmap.roadmap.ghi_chu}
              </p>
              {Array.isArray(serverRoadmap.stages) && serverRoadmap.stages.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {serverRoadmap.stages.map((st: any) => (
                    <span
                      key={st.ma_chang}
                      className={`px-2 py-0.5 rounded-lg text-[10px] border ${
                        st.trang_thai === 'dang_hoc'
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200 font-semibold'
                          : 'bg-white/5 border-white/10 text-slate-400'
                      }`}
                    >
                      Chặng {st.thu_tu}: {st.muc_tieu_can_dat}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Daily Study Hours Slider (FR-PERS-06) */}
          <div className="p-3.5 rounded-xl bg-[#090d20] border border-white/5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Điều chỉnh giờ học/ngày:
              </span>
              <strong className="text-cyan-300 font-mono">{hoursInput} giờ/ngày</strong>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={8}
                step={0.5}
                value={hoursInput}
                onChange={e => setHoursInput(parseFloat(e.target.value))}
                className="w-full accent-cyan-400"
              />
              <button
                onClick={handleSaveHours}
                disabled={generatingRoadmap}
                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-lg whitespace-nowrap transition disabled:opacity-50"
              >
                Cập nhật
              </button>
            </div>
          </div>

          {/* Task list with checkboxes */}
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {currentUser.id !== 'guest' &&
            Array.isArray(serverRoadmap?.tasks) &&
            serverRoadmap.tasks.length > 0 ? (
              serverRoadmap.tasks.map((task: any) => {
                const isDone = task.trang_thai === 'hoan_thanh';
                return (
                  <div
                    key={task.ma_nhiem_vu}
                    onClick={() => void handleToggleServerTask(task)}
                    className={`p-3 rounded-xl cursor-pointer border transition flex items-start gap-3 ${
                      isDone
                        ? 'bg-emerald-950/20 border-emerald-500/30 opacity-70'
                        : 'bg-[#090d20] border-white/5 hover:border-indigo-500/30'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 mt-0.5 transition ${
                        isDone ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-bold uppercase text-cyan-400">
                          Tuần {task.tuan} ({task.ngay_hoc}) · {task.ma_mon}
                        </span>
                        <span>{task.so_phut_du_kien} phút</span>
                      </div>
                      <p
                        className={`text-xs mt-0.5 leading-snug font-medium ${
                          isDone ? 'line-through text-slate-400' : 'text-slate-200'
                        }`}
                      >
                        {task.ten_chu_de}
                      </p>
                      {task.ly_do_de_xuat && (
                        <p className="text-[10px] text-slate-400 mt-0.5">{task.ly_do_de_xuat}</p>
                      )}
                    </div>
                  </div>
                );
              })
            ) : weeklyPlan.tasks.length === 0 ? (
              <div className="p-5 rounded-xl bg-[#090d20] border border-white/5 text-center space-y-2">
                <p className="text-xs text-slate-300 font-semibold">Chưa có lộ trình học tuần nào</p>
                <p className="text-[11px] text-slate-400">
                  Nhấn nút "Tạo Lộ Trình AI" ở phía trên để hệ thống xây dựng kế hoạch ôn thi cá nhân hóa dựa trên dữ liệu làm bài thật của bạn.
                </p>
              </div>
            ) : (
              weeklyPlan.tasks.map(task => (
                <div
                  key={task.id}
                  onClick={() => toggleTaskCompletion(task.id)}
                  className={`p-3 rounded-xl cursor-pointer border transition flex items-start gap-3 ${
                    task.completed
                      ? 'bg-emerald-950/20 border-emerald-500/30 opacity-70'
                      : 'bg-[#090d20] border-white/5 hover:border-indigo-500/30'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 mt-0.5 transition ${
                      task.completed ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span className="font-bold uppercase text-cyan-400">{task.dayOfWeek} ({task.dateStr})</span>
                      <span>{task.durationMinutes} phút</span>
                    </div>
                    <p
                      className={`text-xs mt-0.5 leading-snug ${
                        task.completed ? 'line-through text-slate-400' : 'text-slate-200'
                      }`}
                    >
                      {task.title}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Khối Đánh giá năng lực 10 câu & Lộ trình AI theo từng môn (thêm môn mới bất kỳ lúc nào) */}
      <div className="p-5 rounded-xl cosmic-card border border-indigo-500/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase text-cyan-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>Lộ trình AI theo bài kiểm tra năng lực 10 câu</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
              Đánh Giá Đầu Vào & Mở Rộng Môn Học Mới
            </h3>
            <p className="text-xs text-slate-400">
              Mỗi môn học đều có bài kiểm tra 10 câu (Dễ → Khó) làm dữ liệu để AI xây dựng lộ trình riêng cho bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPlacementModal(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            <span>+ Thêm môn / Làm bài kiểm tra 10 câu</span>
          </button>
        </div>

        {Object.keys(placementState.subjects).length === 0 ? (
          <div className="p-4 rounded-xl bg-[#090d20] border border-dashed border-white/15 text-xs text-slate-300">
            Bạn chưa làm bài kiểm tra đầu vào môn nào. Hãy bấm <strong>"+ Thêm môn / Làm bài kiểm tra 10 câu"</strong> để AI phân tích trình độ và sinh lộ trình học tập cá nhân hóa!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.values(placementState.subjects).map((item: PlacementSubjectResult) => (
              <div key={item.subjectId} className="p-4 rounded-xl bg-[#090d20] border border-white/10 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-white text-sm">{item.subjectName}</div>
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 font-mono font-bold">
                    {item.score10}/10 ({item.correctCount}/{item.totalQuestions})
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{item.aiRoadmapSummary}</p>
                <ul className="space-y-1.5 pt-1 border-t border-white/5">
                  {item.recommendedSteps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 text-slate-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{st}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {showPlacementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-3xl my-auto p-6 rounded-xl cosmic-card border border-indigo-500/40 max-h-[92vh] overflow-y-auto">
            <PlacementAssessmentPanel
              userId={currentUser.id}
              subjects={subjects}
              allQuestions={questions}
              onCompleted={(res) => {
                setPlacementState(loadUserPlacement(currentUser.id));
                if (!currentUser.targetSubjects?.includes(res.subjectId)) {
                  updateProfile({
                    targetSubjects: [...(currentUser.targetSubjects || []), res.subjectId],
                    targetScores: {
                      ...(currentUser.targetScores || {}),
                      [res.subjectId]: Math.min(10, Math.max(8, Number((res.score10 + 1.5).toFixed(1)))),
                    },
                  });
                }
                showToast(`AI đã cập nhật lộ trình mới cho môn ${res.subjectName}!`);
              }}
              onClose={() => setShowPlacementModal(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
