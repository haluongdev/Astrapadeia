export const SUBJECT_FRONTEND_TO_DB: Record<string, string> = {
  toan: 'TOAN',
  ly: 'VAT_LI',
  hoa: 'HOA_HOC',
  sinh: 'SINH_HOC',
  su: 'LICH_SU',
  dia: 'DIA_LI',
  anh: 'TIENG_ANH',
};

export const SUBJECT_DB_TO_FRONTEND: Record<string, string> = Object.fromEntries(
  Object.entries(SUBJECT_FRONTEND_TO_DB).map(([frontendId, dbId]) => [dbId, frontendId])
);

export function normalizeSubjectId(subjectId: string): string {
  return SUBJECT_DB_TO_FRONTEND[subjectId] ?? subjectId;
}

export function dbSubjectId(subjectId: string): string {
  return SUBJECT_FRONTEND_TO_DB[subjectId] ?? subjectId;
}

export function getTargetSubjectIds<T extends { id: string }>(
  allSubjects: T[],
  targetSubjectIds: string[]
): T[] {
  const targetSet = new Set(
    (targetSubjectIds ?? []).flatMap((id) => [id, normalizeSubjectId(id)])
  );
  if (targetSet.size === 0) return allSubjects;
  return allSubjects.filter((subject) =>
    targetSet.has(subject.id) || targetSet.has(dbSubjectId(subject.id))
  );
}

export function filterItemsByTargetSubjects<T>(
  items: T[],
  targetSubjectIds: string[],
  getSubjectId: (item: T) => string | null | undefined
): T[] {
  if (!targetSubjectIds.length) return items;
  const targetSet = new Set(targetSubjectIds.map((id) => dbSubjectId(normalizeSubjectId(id))));
  return items.filter((item) => {
    const subjectId = getSubjectId(item);
    return subjectId ? targetSet.has(dbSubjectId(normalizeSubjectId(subjectId))) : false;
  });
}

export function buildPersonalMilestones(examDate: string, now = new Date()) {
  const parsedExamDate = new Date(`${examDate}T07:30:00`);
  if (Number.isNaN(parsedExamDate.getTime())) return [];

  const addDays = (days: number) => {
    const date = new Date(parsedExamDate);
    date.setDate(date.getDate() + days);
    return date;
  };
  const formatDate = (date: Date) =>
    new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);

  const milestones = [
    {
      date: addDays(-70),
      title: 'Đăng ký dự thi tốt nghiệp THPT',
      desc: 'Hoàn tất hồ sơ và kiểm tra thông tin đăng ký.',
      badge: 'Thủ tục',
      isGoal: false,
    },
    {
      date: addDays(-45),
      title: 'Khảo sát năng lực toàn diện',
      desc: 'Hoàn thành đề thi thử theo đúng cấu trúc 3 phần.',
      badge: 'Thi thử',
      isGoal: false,
    },
    {
      date: addDays(-10),
      title: 'Nhận giấy báo dự thi',
      desc: 'Kiểm tra điểm thi, phòng thi và số báo danh.',
      badge: 'Thông báo',
      isGoal: false,
    },
    {
      date: parsedExamDate,
      title: 'Kỳ thi tốt nghiệp THPT',
      desc: 'Ngày thi mục tiêu của học sinh.',
      badge: 'Kỳ thi',
      isGoal: true,
    },
  ];

  return milestones
    .filter((milestone) => milestone.date >= new Date(now.getFullYear(), now.getMonth(), now.getDate()))
    .map((milestone) => ({ ...milestone, displayDate: formatDate(milestone.date), dateKey: milestone.date.toISOString().slice(0, 10) }));
}
