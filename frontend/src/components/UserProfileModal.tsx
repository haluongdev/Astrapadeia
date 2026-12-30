import React, { useEffect, useState } from 'react';
import { authApi } from '../services/authApi';
import {
  User,
  Target,
  Bell,
  X,
  Check,
  Plus,
  Trash2,
  Clock,
  Calendar,
  Sparkles
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getProfileUiVisibility } from '../utils/studentQtvSyncBatch3Helpers';
import {
  loadStudyReminders,
  saveStudyReminders,
  type StudyReminderConfig,
  type StudyReminderSlot,
} from '../services/studyPreferencesStore';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DAY_LABELS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'T2' },
  { value: 2, label: 'T3' },
  { value: 3, label: 'T4' },
  { value: 4, label: 'T5' },
  { value: 5, label: 'T6' },
  { value: 6, label: 'T7' },
  { value: 0, label: 'CN' },
];

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateProfile, subjects, navigateTo } = useApp();
  const profileUi = getProfileUiVisibility(currentUser.role);

  const [activeTab, setActiveTab] = useState<'profile' | 'goals' | 'reminders'>('profile');
  const [name, setName] = useState<string>(currentUser.name);
  const [className, setClassName] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [school, setSchool] = useState<string>(currentUser.school);
  const [province, setProvince] = useState<string>(currentUser.province);
  const [grade, setGrade] = useState<10 | 11 | 12>(currentUser.grade);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(currentUser.targetSubjects || ['toan', 'ly', 'anh']);
  const [targetScores, setTargetScores] = useState<Record<string, number>>(currentUser.targetScores || { toan: 8.5, ly: 8.0, anh: 8.5 });
  const [studyHoursPerDay, setStudyHoursPerDay] = useState<number>(currentUser.studyHoursPerDay || 3);
  const [examDate, setExamDate] = useState<string>(currentUser.examDate || '2027-06-25');
  const [allowAIPersonalization, setAllowAIPersonalization] = useState<boolean>(currentUser.allowAIPersonalization);
  const [reminderConfig, setReminderConfig] = useState<StudyReminderConfig>(() => loadStudyReminders(currentUser.id));

  // Form thêm khung giờ rảnh mới
  const [newSlotTime, setNewSlotTime] = useState('20:30');
  const [newSlotLabel, setNewSlotLabel] = useState('Tự học khung giờ rảnh');
  const [newSlotDays, setNewSlotDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);

  const [isBusy, setIsBusy] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(currentUser.name);
    setSchool(currentUser.school || '');
    setProvince(currentUser.province || '');
    setGrade(currentUser.grade || 12);
    setSelectedSubjects(currentUser.targetSubjects?.length ? currentUser.targetSubjects : ['toan', 'ly', 'anh']);
    setTargetScores(currentUser.targetScores || { toan: 8.5, ly: 8.0, anh: 8.5 });
    setStudyHoursPerDay(currentUser.studyHoursPerDay || 3);
    setExamDate(currentUser.examDate || '2027-06-25');
    setAllowAIPersonalization(Boolean(currentUser.allowAIPersonalization));
    setReminderConfig(loadStudyReminders(currentUser.id));
    if (!profileUi.showStudyGoalsTab) setActiveTab('profile');
    setFeedbackNotice(null);

    // Chỉ tải hồ sơ học sinh cho tài khoản có student_profiles (QTV không cần gọi student profile fields)
    if (profileUi.isQtv) return;
    let cancelled = false;
    authApi.profile().then((result: any) => {
      if (cancelled || !result?.profile) return;
      const p = result.profile;
      if (p.class_name) setClassName(p.class_name);
      if (p.avatar_url) setAvatarDataUrl(p.avatar_url);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [isOpen, currentUser, profileUi.isQtv, profileUi.showStudyGoalsTab]);

  if (!isOpen) return null;

  const handleToggleSubject = (subId: string) => {
    if (selectedSubjects.includes(subId)) {
      if (selectedSubjects.length <= 1) {
        setFeedbackNotice({ type: 'info', text: 'Cần giữ ít nhất 1 môn học mục tiêu.' });
        return;
      }
      setSelectedSubjects(prev => prev.filter(s => s !== subId));
    } else {
      setSelectedSubjects(prev => [...prev, subId]);
      if (!targetScores[subId]) {
        setTargetScores(prev => ({ ...prev, [subId]: 8.5 }));
      }
    }
  };

  const handleScoreChange = (subId: string, val: number) => {
    setTargetScores(prev => ({ ...prev, [subId]: val }));
  };

  const handleAddReminderSlot = () => {
    if (!newSlotTime) return;
    const slot: StudyReminderSlot = {
      id: `slot-${Date.now()}`,
      label: newSlotLabel.trim() || 'Khung giờ học khi rảnh',
      time: newSlotTime,
      days: newSlotDays.length > 0 ? newSlotDays : [1, 2, 3, 4, 5, 6, 0],
      enabled: true,
    };
    setReminderConfig(prev => ({
      ...prev,
      enabled: true,
      slots: [...prev.slots, slot],
    }));
    setNewSlotLabel('Tự học khung giờ rảnh');
  };

  const handleToggleSlotEnabled = (id: string) => {
    setReminderConfig(prev => ({
      ...prev,
      slots: prev.slots.map(s => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    }));
  };

  const handleToggleSlotDay = (slotId: string, day: number) => {
    setReminderConfig(prev => ({
      ...prev,
      slots: prev.slots.map(s => {
        if (s.id !== slotId) return s;
        const exists = s.days.includes(day);
        const nextDays = exists ? s.days.filter(d => d !== day) : [...s.days, day];
        return { ...s, days: nextDays.length > 0 ? nextDays : [day] };
      }),
    }));
  };

  const handleUpdateSlotTime = (slotId: string, time: string) => {
    setReminderConfig(prev => ({
      ...prev,
      slots: prev.slots.map(s => (s.id === slotId ? { ...s, time } : s)),
    }));
  };

  const handleDeleteSlot = (slotId: string) => {
    setReminderConfig(prev => ({
      ...prev,
      slots: prev.slots.filter(s => s.id !== slotId),
    }));
  };

  const handleTestReminder = () => {
    const activeCount = reminderConfig.slots.filter(s => s.enabled).length;
    if ('Notification' in window && reminderConfig.browserNotification) {
      if (Notification.permission === 'granted') {
        new Notification('Astrapeidia — Nhắc giờ học', {
          body: `Đến khung giờ học khi rảnh rồi! Bạn đang đặt ${activeCount} khung giờ nhắc học.`,
        });
      } else if (Notification.permission !== 'denied') {
        void Notification.requestPermission();
      }
    }
    setFeedbackNotice({
      type: 'success',
      text: `Thông báo nhắc học hoạt động tốt! Hiện có ${activeCount} khung giờ rảnh đang bật.`,
    });
  };

  const handleAvatarFile = (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 200 * 1024) {
      setFeedbackNotice({ type: 'info', text: 'Chỉ nhận ảnh PNG, JPEG, WebP tối đa 200 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (isBusy) return;
    const trimmedName = name.trim() || currentUser.name;
    if (trimmedName.length < 2) {
      setFeedbackNotice({ type: 'error', text: 'Họ và tên cần có tối thiểu 2 ký tự.' });
      return;
    }

    setIsBusy(true);
    setFeedbackNotice(null);

    if (profileUi.isQtv) {
      try {
        await authApi.updateProfile({ fullName: trimmedName });
        updateProfile({
          name: trimmedName,
          avatar: avatarDataUrl || currentUser.avatar,
        });
        setFeedbackNotice({
          type: 'success',
          text: 'Đã cập nhật thông tin cơ bản của tài khoản Quản trị viên thành công!',
        });
      } catch (err) {
        setFeedbackNotice({
          type: 'error',
          text: err instanceof Error ? err.message : 'Không thể lưu thông tin tài khoản lên máy chủ.',
        });
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (profileUi.isQtnd) {
      updateProfile({
        name: trimmedName,
        avatar: avatarDataUrl || currentUser.avatar,
        school: school.trim(),
        province: province.trim(),
      });
      void authApi.updateProfile({ fullName: trimmedName }).catch(() => {});
      setIsBusy(false);
      setFeedbackNotice({
        type: 'success',
        text: 'Đã cập nhật hồ sơ Biên tập viên thành công!',
      });
      return;
    }

    const savedScores = Object.fromEntries(
      selectedSubjects.map(subId => [subId, Number(targetScores[subId] ?? 8.5)])
    );

    // 1. Lưu ngay vào localStorage (< 20ms) để cập nhật toàn hệ thống tức thì
    updateProfile({
      name: trimmedName,
      avatar: avatarDataUrl || currentUser.avatar,
      grade,
      school: school.trim(),
      province: province.trim(),
      targetSubjects: selectedSubjects,
      targetScores: savedScores,
      studyHoursPerDay,
      examDate,
      allowAIPersonalization,
    });
    saveStudyReminders(currentUser.id, reminderConfig);

    // 2. Đồng bộ ngầm lên backend (nếu có PostgreSQL) mà không làm chậm UI
    void authApi.updateProfile({
      school: school.trim(),
      province: province.trim(),
      fullName: trimmedName,
      className: className.trim(),
      avatarDataUrl: avatarDataUrl || null,
      grade,
      selectedSubjects,
      targetScores: { ...savedScores, __scholyxStudyHours: studyHoursPerDay },
      targetExamDate: examDate,
      allowAiPersonalization: allowAIPersonalization,
    }).catch(() => {});

    setIsBusy(false);
    setFeedbackNotice({
      type: 'success',
      text: 'Đã lưu hồ sơ, mục tiêu học tập và lịch thông báo khung giờ rảnh thành công!',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-2xl p-6 sm:p-7 rounded-xl cosmic-card border border-indigo-500/40 relative my-auto max-h-[92vh] overflow-y-auto space-y-5">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-2 rounded-xl hover:bg-white/5 transition"
          aria-label="Đóng"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-4 border-b border-white/10 pb-4">
          <img
            src={avatarDataUrl || currentUser.avatar}
            alt={name}
            className="w-14 h-14 rounded-xl object-cover ring-2 ring-indigo-500/40"
          />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-white font-space">{name}</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-indigo-500/20 text-cyan-300">
                {profileUi.roleBadgeLabel || `Lớp ${grade}`}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{currentUser.email}</p>
          </div>
        </div>

        {/* Navigation Tabs (chỉ Học sinh có 3 tab; QTV & QTND chỉ hiển thị Hồ sơ cơ bản sạch sẽ) */}
        {profileUi.showStudyGoalsTab && profileUi.showStudyScheduleReminders && (
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[#090d20] border border-white/10 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'profile' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Hồ sơ cá nhân</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('goals')}
            className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'goals' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Mục tiêu học tập</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reminders')}
            className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'reminders' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Thông báo giờ rảnh</span>
          </button>
          </div>
        )}

        {feedbackNotice && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              feedbackNotice.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : feedbackNotice.type === 'error'
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                  : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-200'
            }`}
          >
            <span>{feedbackNotice.text}</span>
            <button onClick={() => setFeedbackNotice(null)} className="text-slate-400 hover:text-white ml-2">
              ✕
            </button>
          </div>
        )}

        {/* TAB 1: Hồ sơ cá nhân */}
        {activeTab === 'profile' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Họ và tên:</label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
              {profileUi.isQtv ? (
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Email quản trị:</label>
                  <input
                    type="email"
                    value={currentUser.email}
                    disabled
                    className="w-full p-2.5 rounded-xl bg-[#090d20]/60 border border-white/10 text-slate-400 cursor-not-allowed"
                  />
                </div>
              ) : (
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">
                    {profileUi.showQtndOrgFields ? 'Tổ chuyên môn / Bộ môn:' : 'Lớp cụ thể (ví dụ 12A1):'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={className}
                    onChange={e => setClassName(e.target.value)}
                    placeholder={profileUi.showQtndOrgFields ? 'Ví dụ: Tổ Toán - Tin THPT' : undefined}
                    className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {(profileUi.showStudentAcademicFields || profileUi.showQtndOrgFields) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">
                    {profileUi.showQtndOrgFields ? 'Đơn vị công tác / Trường:' : 'Trường THPT:'}
                  </label>
                  <input
                    type="text"
                    value={school}
                    onChange={e => setSchool(e.target.value)}
                    placeholder="Ví dụ: THPT Chu Văn An"
                    className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Tỉnh / Thành phố:</label>
                  <input
                    type="text"
                    value={province}
                    onChange={e => setProvince(e.target.value)}
                    placeholder="Ví dụ: Hà Nội"
                    className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {profileUi.showStudentAcademicFields && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Khối lớp đang học:</label>
                <div className="flex gap-2">
                  {([10, 11, 12] as const).map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGrade(g)}
                      className={`flex-1 py-2 rounded-xl font-bold border transition ${
                        grade === g
                          ? 'bg-indigo-600 text-white border-cyan-400'
                          : 'bg-[#090d20] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      Lớp {g}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {profileUi.isQtv && (
              <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-300">
                  Cần đổi mật khẩu hoặc tải thông tin tài khoản? Mở trang Cài đặt &amp; Quyền riêng tư của QTV.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigateTo('profile-settings');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition cursor-pointer"
                >
                  Đổi mật khẩu
                </button>
              </div>
            )}

            <div>
              <label className="text-slate-300 font-semibold block mb-1">Ảnh đại diện (PNG, JPEG, WebP; tối đa 200 KB):</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={e => handleAvatarFile(e.target.files?.[0])}
                className="block w-full text-slate-200 text-xs"
              />
            </div>
          </div>
        )}

        {/* TAB 2: Mục tiêu học tập đầy đủ (chỉ Học sinh) */}
        {profileUi.showStudyGoalsTab && activeTab === 'goals' && (
          <div className="space-y-4 text-xs">
            <div>
              <label className="text-slate-300 font-semibold block mb-2">
                Chọn các môn ôn thi mục tiêu ({selectedSubjects.length} môn):
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                          : 'bg-[#090d20] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="font-semibold truncate">{sub.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Điểm mục tiêu từng môn */}
            <div className="space-y-2.5 p-3.5 rounded-xl bg-[#090d20] border border-white/10">
              <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" />
                <span>Điều chỉnh điểm mục tiêu từng môn (thang 10):</span>
              </div>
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
                      onChange={e => handleScoreChange(subId, parseFloat(e.target.value))}
                      className="flex-1 accent-cyan-400"
                    />
                    <span className="w-12 text-right font-mono font-bold text-cyan-300">{val.toFixed(2)}</span>
                  </div>
                );
              })}
            </div>

            {/* Giờ học mỗi ngày & Ngày thi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#090d20] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-slate-300 font-semibold">
                  <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-cyan-400" /> Số giờ học / ngày</span>
                  <span className="text-cyan-300 font-bold">{studyHoursPerDay} giờ</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={8}
                  step={0.5}
                  value={studyHoursPerDay}
                  onChange={e => setStudyHoursPerDay(parseFloat(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-[#090d20] border border-white/10 space-y-2">
                <label className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Ngày thi THPT dự kiến:</span>
                </label>
                <input
                  type="date"
                  value={examDate}
                  onChange={e => setExamDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0d142c] border border-white/15 text-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 cursor-pointer">
              <input
                type="checkbox"
                checked={allowAIPersonalization}
                onChange={e => setAllowAIPersonalization(e.target.checked)}
                className="w-4 h-4 accent-cyan-400"
              />
              <span className="text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                Cho phép AI tự động cập nhật lộ trình theo mục tiêu & kết quả bài kiểm tra của bạn
              </span>
            </label>
          </div>
        )}

        {/* TAB 3: Thông báo khung giờ học khi rảnh tùy chọn (chỉ Học sinh) */}
        {profileUi.showStudyScheduleReminders && activeTab === 'reminders' && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#090d20] border border-white/10">
              <div>
                <div className="font-bold text-white">Bật nhắc nhở học tập theo khung giờ rảnh</div>
                <div className="text-slate-400 mt-0.5">Hệ thống tự động nhắc bạn vào học đúng giờ rảnh bạn đã chọn.</div>
              </div>
              <input
                type="checkbox"
                checked={reminderConfig.enabled}
                onChange={e => setReminderConfig(prev => ({ ...prev, enabled: e.target.checked }))}
                className="w-5 h-5 accent-cyan-400 cursor-pointer"
              />
            </div>

            {/* Danh sách khung giờ rảnh */}
            <div className="space-y-2.5">
              {reminderConfig.slots.map(slot => (
                <div key={slot.id} className="p-3 rounded-xl bg-[#090d20] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={() => handleToggleSlotEnabled(slot.id)}
                        className="w-4 h-4 accent-cyan-400"
                      />
                      <input
                        type="time"
                        value={slot.time}
                        onChange={e => handleUpdateSlotTime(slot.id, e.target.value)}
                        className="px-2 py-1 rounded-lg bg-[#0d142c] border border-white/15 text-cyan-300 font-mono font-bold"
                      />
                      <span className="text-white font-semibold truncate">{slot.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(slot.id)}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                      title="Xóa khung giờ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    {DAY_LABELS.map(d => {
                      const active = slot.days.includes(d.value);
                      return (
                        <button
                          key={d.value}
                          type="button"
                          onClick={() => handleToggleSlotDay(slot.id, d.value)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition ${
                            active
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                              : 'bg-white/5 border-white/10 text-slate-400'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Thêm khung giờ rảnh mới */}
            <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 space-y-2.5">
              <div className="font-bold text-cyan-300">Thêm khung giờ rảnh mới:</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="time"
                  value={newSlotTime}
                  onChange={e => setNewSlotTime(e.target.value)}
                  className="px-2.5 py-2 rounded-lg bg-[#090d20] border border-white/15 text-white font-mono"
                />
                <input
                  type="text"
                  value={newSlotLabel}
                  onChange={e => setNewSlotLabel(e.target.value)}
                  placeholder="Tên buổi học (vd: Ôn Toán tối)"
                  className="sm:col-span-2 px-2.5 py-2 rounded-lg bg-[#090d20] border border-white/15 text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  {DAY_LABELS.map(d => {
                    const active = newSlotDays.includes(d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() =>
                          setNewSlotDays(prev =>
                            prev.includes(d.value) ? prev.filter(x => x !== d.value) : [...prev, d.value]
                          )
                        }
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          active ? 'bg-indigo-600 border-cyan-400 text-white' : 'bg-[#090d20] border-white/10 text-slate-400'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleAddReminderSlot}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm giờ</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderConfig.browserNotification}
                  onChange={e => {
                    const checked = e.target.checked;
                    setReminderConfig(prev => ({ ...prev, browserNotification: checked }));
                    if (checked && 'Notification' in window && Notification.permission === 'default') {
                      void Notification.requestPermission();
                    }
                  }}
                  className="w-4 h-4 accent-cyan-400"
                />
                <span>Gửi cả thông báo trình duyệt (Desktop Notification)</span>
              </label>
              <button
                type="button"
                onClick={handleTestReminder}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-cyan-200 font-semibold"
              >
                Thử thông báo
              </button>
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white"
          >
            Đóng
          </button>
          <button
            onClick={() => void handleSave()}
            disabled={isBusy}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition"
          >
            {isBusy ? 'Đang lưu...' : 'Lưu Thay Đổi'}
          </button>
        </div>
      </div>
    </div>
  );
};
