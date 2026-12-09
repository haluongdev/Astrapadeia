import React, { useEffect, useState } from 'react';
import {
  Target,
  Sparkles,
  Check,
  Calendar,
  Clock,
  ArrowRight,
  GraduationCap,
  Bell
} from 'lucide-react';
import { ScreenId } from '../../types';
import { useApp } from '../../context/AppContext';
import { authApi } from '../../services/authApi';
import {
  loadStudyReminders,
  saveStudyReminders,
  type PlacementSubjectResult,
} from '../../services/studyPreferencesStore';
import { PlacementAssessmentPanel } from '../learning/PlacementAssessmentPanel';

interface OnboardingScreenProps {
  onNavigate: (screenId: ScreenId) => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onNavigate }) => {
  const { currentUser, updateProfile, subjects, questions } = useApp();
  const [phase, setPhase] = useState<'goals' | 'placement'>('goals');
  const [grade, setGrade] = useState<10 | 11 | 12>(currentUser.grade || 12);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    currentUser.targetSubjects?.length ? currentUser.targetSubjects : ['toan', 'ly', 'anh']
  );
  const [targetScores, setTargetScores] = useState<Record<string, number>>(
    currentUser.targetScores || { toan: 8.5, ly: 8.5, anh: 8.5 }
  );
  const [studyHours, setStudyHours] = useState<number>(currentUser.studyHoursPerDay || 3);
  const [examDate, setExamDate] = useState<string>(currentUser.examDate || '2027-06-25');
  const [freeTimeReminder, setFreeTimeReminder] = useState<string>('20:00');
  const [enableReminder, setEnableReminder] = useState<boolean>(true);

  useEffect(() => {
    setGrade(currentUser.grade || 12);
    if (currentUser.targetSubjects?.length) setSelectedSubjects(currentUser.targetSubjects);
    if (currentUser.targetScores) setTargetScores(currentUser.targetScores);
    if (currentUser.studyHoursPerDay) setStudyHours(currentUser.studyHoursPerDay);
    if (currentUser.examDate) setExamDate(currentUser.examDate);
    const rem = loadStudyReminders(currentUser.id);
    setEnableReminder(rem.enabled);
    const firstActive = rem.slots.find(s => s.enabled) || rem.slots[0];
    if (firstActive?.time) setFreeTimeReminder(firstActive.time);
  }, [currentUser.id]);

  const handleToggleSubject = (subId: string) => {
    if (selectedSubjects.includes(subId)) {
      if (selectedSubjects.length > 1) {
        setSelectedSubjects(prev => prev.filter(s => s !== subId));
      }
    } else {
      setSelectedSubjects(prev => [...prev, subId]);
      if (!targetScores[subId]) {
        setTargetScores(prev => ({ ...prev, [subId]: 8.5 }));
      }
    }
  };

  const handleSaveGoalsAndContinue = () => {
    const savedScores = Object.fromEntries(
      selectedSubjects.map(k => [k, Number(targetScores[k] ?? 8.5)])
    );

    // Lưu tức thì vào localStorage (< 20ms)
    updateProfile({
      grade,
      targetSubjects: selectedSubjects,
      targetScores: savedScores,
      studyHoursPerDay: studyHours,
      examDate,
    });

    const curRem = loadStudyReminders(currentUser.id);
    const updatedSlots = curRem.slots.length > 0
      ? curRem.slots.map((s, idx) => (idx === curRem.slots.length - 1 ? { ...s, time: freeTimeReminder, enabled: enableReminder } : s))
      : [{ id: 'slot-free-1', label: 'Khung giờ học khi rảnh', time: freeTimeReminder, days: [1, 2, 3, 4, 5, 6, 0], enabled: enableReminder }];
    saveStudyReminders(currentUser.id, { ...curRem, enabled: enableReminder, slots: updatedSlots });

    // Đồng bộ nền lên backend nếu có PostgreSQL
    void authApi.updateProfile({
      grade,
      selectedSubjects,
      targetScores: { ...savedScores, __scholyxStudyHours: studyHours },
      targetExamDate: examDate,
    }).catch(() => {});

    // Chuyển ngay sang Bước 2: Bài kiểm tra đánh giá kiến thức đầu vào 10 câu
    setPhase('placement');
  };

  const handlePlacementCompleted = (res: PlacementSubjectResult) => {
    if (!selectedSubjects.includes(res.subjectId)) {
      const nextSubs = [...selectedSubjects, res.subjectId];
      setSelectedSubjects(nextSubs);
      updateProfile({
        targetSubjects: nextSubs,
        targetScores: { ...targetScores, [res.subjectId]: Math.min(10, Math.max(8, Number((res.score10 + 1.5).toFixed(1)))) },
      });
    }
  };

  return (
    <div className="max-w-3xl mx-auto my-6 p-6 sm:p-8 rounded-xl cosmic-card border border-indigo-500/30 relative shadow-2xl space-y-6">
      {/* Progress step header */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10 text-xs">
        <div className={`flex items-center gap-2 font-bold ${phase === 'goals' ? 'text-cyan-300' : 'text-emerald-300'}`}>
          <span className="w-6 h-6 rounded-full bg-indigo-600/40 border border-cyan-400/50 flex items-center justify-center">1</span>
          <span>Mục tiêu & Khung giờ rảnh</span>
        </div>
        <div className="flex-1 h-px bg-white/10 mx-2" />
        <div className={`flex items-center gap-2 font-bold ${phase === 'placement' ? 'text-cyan-300' : 'text-slate-400'}`}>
          <span className="w-6 h-6 rounded-full bg-indigo-600/40 border border-white/20 flex items-center justify-center">2</span>
          <span>Kiểm tra đầu vào 10 câu (AI lộ trình)</span>
        </div>
      </div>

      {phase === 'goals' ? (
        <div className="space-y-5 text-xs">
          <div className="text-center space-y-1.5">
            <div className="inline-flex p-2.5 rounded-xl bg-indigo-600/20 border border-cyan-500/35 text-cyan-300">
              <Target className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-extrabold text-white font-space">
              Thiết Lập Mục Tiêu & Giờ Học Khi Rảnh
            </h2>
            <p className="text-slate-400">
              Bạn có thể điều chỉnh lại toàn bộ mục tiêu và khung giờ thông báo bất cứ lúc nào trong Hồ sơ cá nhân.
            </p>
          </div>

          {/* Khối lớp */}
          <div>
            <label className="text-slate-300 font-semibold block mb-1.5">Khối lớp hiện tại:</label>
            <div className="grid grid-cols-3 gap-2">
              {([10, 11, 12] as const).map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  className={`py-2.5 rounded-xl font-bold border flex items-center justify-center gap-1.5 transition ${
                    grade === g
                      ? 'bg-indigo-600 border-cyan-400 text-white'
                      : 'bg-[#0a0e22] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Lớp {g}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Chọn môn & Điểm mục tiêu */}
          <div className="space-y-2.5">
            <label className="text-slate-300 font-semibold block">
              Chọn các môn ôn thi mục tiêu ({selectedSubjects.length} môn):
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {subjects.map(sub => {
                const active = selectedSubjects.includes(sub.id);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleToggleSubject(sub.id)}
                    className={`p-2.5 rounded-xl border text-left transition flex items-center justify-between ${
                      active
                        ? 'bg-indigo-600/25 border-cyan-400 text-white'
                        : 'bg-[#0a0e22] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="font-semibold truncate">{sub.name}</span>
                    {active && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="p-3.5 rounded-xl bg-[#0a0e22] border border-white/10 space-y-2">
              {selectedSubjects.map(subId => {
                const sub = subjects.find(s => s.id === subId);
                const val = Number(targetScores[subId] ?? 8.5);
                return (
                  <div key={subId} className="flex items-center gap-3">
                    <span className="w-24 text-slate-200 font-semibold truncate">{sub?.name || subId}</span>
                    <input
                      type="range"
                      min={5}
                      max={10}
                      step={0.25}
                      value={val}
                      onChange={e => setTargetScores(prev => ({ ...prev, [subId]: parseFloat(e.target.value) }))}
                      className="flex-1 accent-cyan-400"
                    />
                    <span className="w-12 text-right font-mono font-bold text-cyan-300">{val.toFixed(2)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Giờ học, Ngày thi, Thông báo khung giờ rảnh */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-[#0a0e22] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-cyan-400" /> Giờ/ngày</span>
                <span className="text-cyan-300">{studyHours}h</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={8}
                step={0.5}
                value={studyHours}
                onChange={e => setStudyHours(parseFloat(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#0a0e22] border border-white/10 space-y-1.5">
              <label className="flex items-center gap-1 text-slate-300 font-semibold">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" /> Ngày thi dự kiến
              </label>
              <input
                type="date"
                value={examDate}
                onChange={e => setExamDate(e.target.value)}
                className="w-full px-2 py-1 rounded-lg bg-[#0f1630] border border-white/15 text-white"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#0a0e22] border border-white/10 space-y-1.5">
              <label className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1"><Bell className="w-3.5 h-3.5 text-cyan-400" /> Nhắc giờ rảnh</span>
                <input
                  type="checkbox"
                  checked={enableReminder}
                  onChange={e => setEnableReminder(e.target.checked)}
                  className="accent-cyan-400"
                />
              </label>
              <input
                type="time"
                value={freeTimeReminder}
                onChange={e => setFreeTimeReminder(e.target.value)}
                className="w-full px-2 py-1 rounded-lg bg-[#0f1630] border border-white/15 text-cyan-300 font-mono"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveGoalsAndContinue}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>Lưu Mục Tiêu & Làm Bài Kiểm Tra 10 Câu Tạo Lộ Trình AI</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <PlacementAssessmentPanel
          userId={currentUser.id}
          subjects={subjects}
          allQuestions={questions}
          onCompleted={handlePlacementCompleted}
          onClose={() => onNavigate('home')}
        />
      )}
    </div>
  );
};
