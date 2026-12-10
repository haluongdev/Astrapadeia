/**
 * studyPreferencesStore.ts — Lưu trữ lịch thông báo khung giờ học khi rảnh
 * và kết quả bài kiểm tra năng lực đầu vào (10 câu tự chọn môn) theo từng userId trên localStorage.
 */

export interface StudyReminderSlot {
  id: string;
  label: string;
  time: string; // "HH:MM"
  days: number[]; // 1=T2, 2=T3, ..., 6=T7, 0=CN
  enabled: boolean;
}

export interface StudyReminderConfig {
  enabled: boolean;
  slots: StudyReminderSlot[];
  browserNotification: boolean;
}

export interface PlacementLevelBreakdown {
  nhan_biet: { total: number; correct: number };
  thong_hieu: { total: number; correct: number };
  van_dung: { total: number; correct: number };
  van_dung_cao: { total: number; correct: number };
}

export interface PlacementSubjectResult {
  subjectId: string;
  subjectName: string;
  completedAt: string;
  totalQuestions: number;
  correctCount: number;
  score10: number;
  abilityLevel: 'co_ban' | 'trung_binh' | 'kha' | 'gioi';
  levelBreakdown: PlacementLevelBreakdown;
  weakTopics: string[];
  strongTopics: string[];
  aiRoadmapSummary: string;
  recommendedSteps: string[];
}

export interface UserPlacementState {
  needsInitialPlacement: boolean;
  completedInitial: boolean;
  subjects: Record<string, PlacementSubjectResult>;
}

const REMINDER_PREFIX = 'astrapeidia_study_reminders_v1_';
const PLACEMENT_PREFIX = 'astrapeidia_placement_v1_';

export const DEFAULT_REMINDER_CONFIG: StudyReminderConfig = {
  enabled: true,
  browserNotification: false,
  slots: [
    { id: 'slot-morning', label: 'Ôn lý thuyết sáng', time: '06:30', days: [1, 2, 3, 4, 5, 6], enabled: false },
    { id: 'slot-evening', label: 'Luyện đề tối khi rảnh', time: '20:00', days: [1, 2, 3, 4, 5, 6, 0], enabled: true },
  ],
};

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadStudyReminders(userId: string): StudyReminderConfig {
  if (!hasStorage() || !userId || userId === 'guest') return DEFAULT_REMINDER_CONFIG;
  try {
    const raw = localStorage.getItem(`${REMINDER_PREFIX}${userId}`);
    if (!raw) return DEFAULT_REMINDER_CONFIG;
    const parsed = JSON.parse(raw) as StudyReminderConfig;
    if (!parsed || !Array.isArray(parsed.slots)) return DEFAULT_REMINDER_CONFIG;
    return parsed;
  } catch {
    return DEFAULT_REMINDER_CONFIG;
  }
}

export function saveStudyReminders(userId: string, config: StudyReminderConfig): void {
  if (!hasStorage() || !userId || userId === 'guest') return;
  localStorage.setItem(`${REMINDER_PREFIX}${userId}`, JSON.stringify(config));
  window.dispatchEvent(new CustomEvent('astrapeidia:reminders-updated', { detail: { userId, config } }));
}

export function loadUserPlacement(userId: string): UserPlacementState {
  if (!hasStorage() || !userId || userId === 'guest') {
    return { needsInitialPlacement: false, completedInitial: true, subjects: {} };
  }
  try {
    const raw = localStorage.getItem(`${PLACEMENT_PREFIX}${userId}`);
    if (!raw) {
      return { needsInitialPlacement: false, completedInitial: false, subjects: {} };
    }
    const parsed = JSON.parse(raw) as UserPlacementState;
    return {
      needsInitialPlacement: Boolean(parsed.needsInitialPlacement),
      completedInitial: Boolean(parsed.completedInitial),
      subjects: parsed.subjects && typeof parsed.subjects === 'object' ? parsed.subjects : {},
    };
  } catch {
    return { needsInitialPlacement: false, completedInitial: false, subjects: {} };
  }
}

export function markUserNeedsInitialPlacement(userId: string): void {
  if (!hasStorage() || !userId || userId === 'guest') return;
  const cur = loadUserPlacement(userId);
  if (cur.completedInitial) return;
  const next: UserPlacementState = {
    ...cur,
    needsInitialPlacement: true,
    completedInitial: false,
  };
  localStorage.setItem(`${PLACEMENT_PREFIX}${userId}`, JSON.stringify(next));
}

export function savePlacementResult(userId: string, result: PlacementSubjectResult): UserPlacementState {
  const cur = loadUserPlacement(userId);
  const next: UserPlacementState = {
    needsInitialPlacement: false,
    completedInitial: true,
    subjects: {
      ...cur.subjects,
      [result.subjectId]: result,
    },
  };
  if (hasStorage() && userId && userId !== 'guest') {
    localStorage.setItem(`${PLACEMENT_PREFIX}${userId}`, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('astrapeidia:placement-updated', { detail: { userId, state: next } }));
  }
  return next;
}
