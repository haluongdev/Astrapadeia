import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  FolderTree,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import {
  curriculumTreeApi,
  type CmsCourseNode,
  type CmsSubjectNode,
  type CmsTopicNode,
  type CurriculumNodeStatus,
} from '../../services/curriculumTreeApi';
import { formatApiError } from '../../services/http/apiClient';

interface CurriculumTreePanelProps {
  onMutated?: () => void;
}

const STATUS_BADGE: Record<CurriculumNodeStatus, { label: string; cls: string }> = {
  published: {
    label: 'Đã xuất bản',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  draft: {
    label: 'Bản nháp',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  archived: {
    label: 'Đã lưu trữ',
    cls: 'bg-slate-600/25 text-slate-300 border-slate-600/50',
  },
};

const inputCls =
  'rounded-lg bg-[#0b1120] border border-slate-700 px-3 py-2 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500';
const btnPrimary =
  'rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-bold text-xs px-3.5 py-2 transition cursor-pointer inline-flex items-center gap-1.5';
const btnSecondary =
  'rounded-lg bg-[#0b1120] border border-slate-700 hover:border-emerald-500/60 disabled:opacity-45 text-slate-200 font-semibold text-xs px-3 py-1.5 transition cursor-pointer inline-flex items-center gap-1.5';

export const CurriculumTreePanel: React.FC<CurriculumTreePanelProps> = ({ onMutated }) => {
  const [courses, setCourses] = useState<CmsCourseNode[]>([]);
  const [subjects, setSubjects] = useState<CmsSubjectNode[]>([]);
  const [topics, setTopics] = useState<CmsTopicNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

  // Modal / Inline form states
  const [courseForm, setCourseForm] = useState<{
    mode: 'create' | 'edit';
    ma_khoa: string;
    ten_khoa: string;
    khoi_lop: string;
    mo_ta: string;
    thu_tu: number;
    trang_thai: CurriculumNodeStatus;
  } | null>(null);

  const [subjectForm, setSubjectForm] = useState<{
    mode: 'create' | 'edit';
    ma_mon: string;
    ma_khoa: string;
    ten_mon: string;
    thu_tu: number;
    he_so_diem: string;
    la_mon_bat_buoc: boolean;
    trang_thai: CurriculumNodeStatus;
  } | null>(null);

  const [topicForm, setTopicForm] = useState<{
    mode: 'create' | 'edit';
    ma_chu_de: string;
    ma_mon: string;
    ten_chu_de: string;
    ma_chu_de_cha: string;
    la_trong_tam: boolean;
    khoi_lop: string;
    thu_tu: number;
    trang_thai: CurriculumNodeStatus;
  } | null>(null);

  const loadTree = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await curriculumTreeApi.getTree();
      setCourses(res.courses ?? []);
      setSubjects(res.subjects ?? []);
      setTopics(res.topics ?? []);
      setSelectedCourseId((prev) =>
        prev && (res.courses ?? []).some((c) => c.ma_khoa === prev)
          ? prev
          : res.courses?.[0]?.ma_khoa ?? '',
      );
      setSelectedSubjectId((prev) =>
        prev && (res.subjects ?? []).some((s) => s.ma_mon === prev)
          ? prev
          : res.subjects?.[0]?.ma_mon ?? '',
      );
    } catch (err) {
      setError(formatApiError(err, 'Không tải được cây chương trình học.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  const filteredSubjects = useMemo(
    () =>
      selectedCourseId
        ? subjects.filter((s) => s.ma_khoa === selectedCourseId)
        : subjects,
    [subjects, selectedCourseId],
  );

  const filteredTopics = useMemo(() => {
    const list = selectedSubjectId
      ? topics.filter((t) => t.ma_mon === selectedSubjectId)
      : [];
    return [...list].sort((a, b) => a.thu_tu - b.thu_tu || a.ma_chu_de.localeCompare(b.ma_chu_de));
  }, [topics, selectedSubjectId]);

  const topicMap = useMemo(() => {
    const m = new Map<string, CmsTopicNode>();
    for (const t of topics) m.set(t.ma_chu_de, t);
    return m;
  }, [topics]);

  const runMutation = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(successMessage);
      await loadTree();
      onMutated?.();
    } catch (err) {
      setError(formatApiError(err, 'Thao tác cây chương trình thất bại.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseForm) return;
    await runMutation(async () => {
      const payload = {
        ten_khoa: courseForm.ten_khoa.trim(),
        khoi_lop: courseForm.khoi_lop ? Number(courseForm.khoi_lop) : null,
        mo_ta: courseForm.mo_ta.trim(),
        thu_tu: Number(courseForm.thu_tu) || 0,
      };
      if (courseForm.mode === 'create') {
        await curriculumTreeApi.createCourse({
          ma_khoa: courseForm.ma_khoa.trim().toUpperCase(),
          ...payload,
          trang_thai: courseForm.trang_thai,
        });
      } else {
        await curriculumTreeApi.updateCourse(courseForm.ma_khoa, payload);
      }
      setCourseForm(null);
    }, courseForm.mode === 'create' ? 'Đã tạo khóa ôn luyện mới.' : 'Đã cập nhật khóa ôn luyện.');
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectForm) return;
    await runMutation(async () => {
      const heSo = Number(subjectForm.he_so_diem) || 1;
      if (subjectForm.mode === 'create') {
        await curriculumTreeApi.createSubject({
          ma_mon: subjectForm.ma_mon.trim().toUpperCase(),
          ma_khoa: subjectForm.ma_khoa,
          ten_mon: subjectForm.ten_mon.trim(),
          thu_tu: Number(subjectForm.thu_tu) || 0,
          he_so_diem: heSo,
          la_mon_bat_buoc: subjectForm.la_mon_bat_buoc,
          trang_thai: subjectForm.trang_thai,
        });
      } else {
        await curriculumTreeApi.updateSubject(subjectForm.ma_mon, {
          ma_khoa: subjectForm.ma_khoa,
          ten_mon: subjectForm.ten_mon.trim(),
          thu_tu: Number(subjectForm.thu_tu) || 0,
          he_so_diem: heSo,
          la_mon_bat_buoc: subjectForm.la_mon_bat_buoc,
        });
      }
      setSubjectForm(null);
    }, subjectForm.mode === 'create' ? 'Đã tạo môn học mới.' : 'Đã cập nhật môn học.');
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicForm) return;
    await runMutation(async () => {
      const parentVal = topicForm.ma_chu_de_cha.trim() || null;
      const gradeVal = topicForm.khoi_lop ? Number(topicForm.khoi_lop) : null;
      if (topicForm.mode === 'create') {
        await curriculumTreeApi.createTopic({
          ma_chu_de: topicForm.ma_chu_de.trim().toUpperCase(),
          ma_mon: topicForm.ma_mon,
          ten_chu_de: topicForm.ten_chu_de.trim(),
          ma_chu_de_cha: parentVal,
          la_trong_tam: topicForm.la_trong_tam,
          khoi_lop: gradeVal,
          thu_tu: Number(topicForm.thu_tu) || 0,
          trang_thai: topicForm.trang_thai,
        });
      } else {
        await curriculumTreeApi.updateTopic(topicForm.ma_chu_de, {
          ten_chu_de: topicForm.ten_chu_de.trim(),
          ma_chu_de_cha: parentVal,
          la_trong_tam: topicForm.la_trong_tam,
          khoi_lop: gradeVal,
          thu_tu: Number(topicForm.thu_tu) || 0,
        });
      }
      setTopicForm(null);
    }, topicForm.mode === 'create' ? 'Đã tạo chủ đề mới.' : 'Đã cập nhật chủ đề.');
  };

  const handleMoveTopic = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= filteredTopics.length || !selectedSubjectId) return;
    const reordered = [...filteredTopics];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const items = reordered.map((t, idx) => ({
      ma_chu_de: t.ma_chu_de,
      thu_tu: idx + 1,
    }));
    await runMutation(async () => {
      await curriculumTreeApi.reorderTopics(selectedSubjectId, items);
    }, 'Đã cập nhật thứ tự chủ đề.');
  };

  return (
    <div className="space-y-4">
      <div className="cosmic-card qtnd-card rounded-xl border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-white flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-emerald-400" />
            <span>Quản Trị Cây Chương Trình Học (Khóa → Môn → Chủ đề)</span>
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Tạo, chỉnh sửa, phân cấp chủ đề cha-con, đánh dấu trọng tâm, sắp xếp thứ tự và lưu trữ mềm an toàn (không xóa cứng dữ liệu học sinh).
          </p>
        </div>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => void loadTree()}
          className={btnSecondary}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Tải lại cây</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* 3-column cascading workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Column 1: Courses */}
        <div className="xl:col-span-3 cosmic-card qtnd-card rounded-xl border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Khóa học ({courses.length})
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setCourseForm({
                  mode: 'create',
                  ma_khoa: '',
                  ten_khoa: '',
                  khoi_lop: '12',
                  mo_ta: '',
                  thu_tu: courses.length + 1,
                  trang_thai: 'published',
                })
              }
              className={btnSecondary}
            >
              <Plus className="w-3 h-3" /> Thêm
            </button>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {courses.map((c) => {
              const badge = STATUS_BADGE[c.trang_thai] ?? STATUS_BADGE.published;
              const active = selectedCourseId === c.ma_khoa;
              return (
                <div
                  key={c.ma_khoa}
                  onClick={() => {
                    setSelectedCourseId(c.ma_khoa);
                    const firstSub = subjects.find((s) => s.ma_khoa === c.ma_khoa);
                    if (firstSub) setSelectedSubjectId(firstSub.ma_mon);
                  }}
                  className={`p-3 rounded-lg border transition cursor-pointer space-y-1.5 ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-500/10'
                      : 'border-slate-800 bg-[#0b1120] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{c.ten_khoa}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {c.ma_khoa} · TT #{c.thu_tu}
                        {c.khoi_lop ? ` · Lớp ${c.khoi_lop}` : ''}
                      </div>
                    </div>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400">{c.subject_count ?? 0} môn học</span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setCourseForm({
                            mode: 'edit',
                            ma_khoa: c.ma_khoa,
                            ten_khoa: c.ten_khoa,
                            khoi_lop: c.khoi_lop ? String(c.khoi_lop) : '',
                            mo_ta: c.mo_ta ?? '',
                            thu_tu: c.thu_tu,
                            trang_thai: c.trang_thai,
                          })
                        }
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title="Sửa khóa học"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runMutation(
                            () =>
                              curriculumTreeApi
                                .updateCourseStatus(
                                  c.ma_khoa,
                                  c.trang_thai === 'archived' ? 'published' : 'archived',
                                )
                                .then(() => {}),
                            c.trang_thai === 'archived'
                              ? `Đã khôi phục xuất bản khóa "${c.ten_khoa}".`
                              : `Đã lưu trữ mềm khóa "${c.ten_khoa}".`,
                          )
                        }
                        className="p-1 rounded bg-slate-800 hover:bg-amber-500/20 text-amber-300 cursor-pointer"
                        title={c.trang_thai === 'archived' ? 'Xuất bản lại' : 'Lưu trữ mềm'}
                      >
                        {c.trang_thai === 'archived' ? (
                          <RotateCcw className="w-3 h-3" />
                        ) : (
                          <Archive className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 2: Subjects */}
        <div className="xl:col-span-3 cosmic-card qtnd-card rounded-xl border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              Môn học ({filteredSubjects.length})
            </span>
            <button
              type="button"
              disabled={busy || !selectedCourseId}
              onClick={() =>
                setSubjectForm({
                  mode: 'create',
                  ma_mon: '',
                  ma_khoa: selectedCourseId,
                  ten_mon: '',
                  thu_tu: filteredSubjects.length + 1,
                  he_so_diem: '1',
                  la_mon_bat_buoc: false,
                  trang_thai: 'published',
                })
              }
              className={btnSecondary}
            >
              <Plus className="w-3 h-3" /> Thêm
            </button>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {filteredSubjects.map((s) => {
              const badge = STATUS_BADGE[s.trang_thai] ?? STATUS_BADGE.published;
              const active = selectedSubjectId === s.ma_mon;
              return (
                <div
                  key={s.ma_mon}
                  onClick={() => setSelectedSubjectId(s.ma_mon)}
                  className={`p-3 rounded-lg border transition cursor-pointer space-y-1.5 ${
                    active
                      ? 'border-cyan-500/70 bg-cyan-500/10'
                      : 'border-slate-800 bg-[#0b1120] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{s.ten_mon}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {s.ma_mon} · TT #{s.thu_tu}
                        {s.la_mon_bat_buoc ? ' · Bắt buộc' : ''}
                      </div>
                    </div>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400">{s.topic_count ?? 0} chủ đề</span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setSubjectForm({
                            mode: 'edit',
                            ma_mon: s.ma_mon,
                            ma_khoa: s.ma_khoa,
                            ten_mon: s.ten_mon,
                            thu_tu: s.thu_tu,
                            he_so_diem: String(s.he_so_diem),
                            la_mon_bat_buoc: s.la_mon_bat_buoc,
                            trang_thai: s.trang_thai,
                          })
                        }
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title="Sửa môn học"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runMutation(
                            () =>
                              curriculumTreeApi
                                .updateSubjectStatus(
                                  s.ma_mon,
                                  s.trang_thai === 'archived' ? 'published' : 'archived',
                                )
                                .then(() => {}),
                            s.trang_thai === 'archived'
                              ? `Đã xuất bản lại môn "${s.ten_mon}".`
                              : `Đã lưu trữ mềm môn "${s.ten_mon}".`,
                          )
                        }
                        className="p-1 rounded bg-slate-800 hover:bg-amber-500/20 text-amber-300 cursor-pointer"
                        title={s.trang_thai === 'archived' ? 'Xuất bản lại' : 'Lưu trữ mềm'}
                      >
                        {s.trang_thai === 'archived' ? (
                          <RotateCcw className="w-3 h-3" />
                        ) : (
                          <Archive className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredSubjects.length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">Chưa có môn học trong khóa này.</p>
            )}
          </div>
        </div>

        {/* Column 3: Topics (with hierarchy, la_trong_tam, reorder) */}
        <div className="xl:col-span-6 cosmic-card qtnd-card rounded-xl border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
              Chủ đề / Chương mục ({filteredTopics.length})
              {selectedSubjectId ? ` · ${selectedSubjectId}` : ''}
            </span>
            <button
              type="button"
              disabled={busy || !selectedSubjectId}
              onClick={() =>
                setTopicForm({
                  mode: 'create',
                  ma_chu_de: '',
                  ma_mon: selectedSubjectId,
                  ten_chu_de: '',
                  ma_chu_de_cha: '',
                  la_trong_tam: false,
                  khoi_lop: '12',
                  thu_tu: filteredTopics.length + 1,
                  trang_thai: 'published',
                })
              }
              className={btnPrimary}
            >
              <Plus className="w-3.5 h-3.5" /> Thêm chủ đề
            </button>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {filteredTopics.map((t, idx) => {
              const badge = STATUS_BADGE[t.trang_thai] ?? STATUS_BADGE.published;
              const parentTopic = t.ma_chu_de_cha ? topicMap.get(t.ma_chu_de_cha) : null;
              return (
                <div
                  key={t.ma_chu_de}
                  className={`p-3 rounded-lg border border-slate-800 bg-[#0b1120] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    t.ma_chu_de_cha ? 'ml-4 border-l-2 border-l-violet-500/60' : ''
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-mono text-slate-400">#{t.thu_tu}</span>
                      <span className="text-xs sm:text-sm font-bold text-white">{t.ten_chu_de}</span>
                      {t.la_trong_tam && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold inline-flex items-center gap-0.5">
                          <Star className="w-2.5 h-2.5 fill-amber-300" /> Trọng tâm
                        </span>
                      )}
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                      <span className="font-mono">{t.ma_chu_de}</span>
                      {parentTopic && (
                        <span className="text-violet-300">
                          ↳ Thuộc: {parentTopic.ten_chu_de}
                        </span>
                      )}
                      <span>{t.lesson_count ?? 0} bài giảng</span>
                      <span>{t.question_count ?? 0} câu hỏi</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={busy || idx === 0}
                      onClick={() => void handleMoveTopic(idx, -1)}
                      className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 cursor-pointer"
                      title="Đưa lên"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy || idx === filteredTopics.length - 1}
                      onClick={() => void handleMoveTopic(idx, 1)}
                      className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 cursor-pointer"
                      title="Đưa xuống"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setTopicForm({
                          mode: 'edit',
                          ma_chu_de: t.ma_chu_de,
                          ma_mon: t.ma_mon,
                          ten_chu_de: t.ten_chu_de,
                          ma_chu_de_cha: t.ma_chu_de_cha ?? '',
                          la_trong_tam: t.la_trong_tam,
                          khoi_lop: t.khoi_lop ? String(t.khoi_lop) : '',
                          thu_tu: t.thu_tu,
                          trang_thai: t.trang_thai,
                        })
                      }
                      className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      title="Chỉnh sửa chủ đề"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runMutation(
                          () =>
                            curriculumTreeApi
                              .updateTopicStatus(
                                t.ma_chu_de,
                                t.trang_thai === 'archived' ? 'published' : 'archived',
                              )
                              .then(() => {}),
                          t.trang_thai === 'archived'
                            ? `Đã xuất bản lại chủ đề "${t.ten_chu_de}".`
                            : `Đã lưu trữ mềm chủ đề "${t.ten_chu_de}".`,
                        )
                      }
                      className="p-1.5 rounded bg-slate-800 hover:bg-amber-500/20 text-amber-300 cursor-pointer"
                      title={t.trang_thai === 'archived' ? 'Xuất bản lại' : 'Lưu trữ mềm'}
                    >
                      {t.trang_thai === 'archived' ? (
                        <RotateCcw className="w-3.5 h-3.5" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredTopics.length === 0 && (
              <p className="text-xs text-slate-500 py-8 text-center">
                Chưa có chủ đề nào trong môn học đã chọn.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Course Modal */}
      {courseForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCourse}
            className="w-full max-w-md rounded-2xl bg-[#0d1428] border border-slate-700 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                {courseForm.mode === 'create' ? 'Tạo khóa ôn luyện mới' : `Sửa khóa ${courseForm.ma_khoa}`}
              </h4>
              <button type="button" onClick={() => setCourseForm(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {courseForm.mode === 'create' && (
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Mã khóa * (VD: THPT_2026)</span>
                <input
                  required
                  className={inputCls}
                  value={courseForm.ma_khoa}
                  onChange={(e) => setCourseForm({ ...courseForm, ma_khoa: e.target.value })}
                />
              </label>
            )}
            <label className="grid gap-1">
              <span className="text-xs text-slate-300">Tên khóa học *</span>
              <input
                required
                className={inputCls}
                value={courseForm.ten_khoa}
                onChange={(e) => setCourseForm({ ...courseForm, ten_khoa: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Khối lớp</span>
                <select
                  className={inputCls}
                  value={courseForm.khoi_lop}
                  onChange={(e) => setCourseForm({ ...courseForm, khoi_lop: e.target.value })}
                >
                  <option value="">Tất cả khối</option>
                  <option value="10">Lớp 10</option>
                  <option value="11">Lớp 11</option>
                  <option value="12">Lớp 12</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Thứ tự</span>
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={courseForm.thu_tu}
                  onChange={(e) => setCourseForm({ ...courseForm, thu_tu: Number(e.target.value) || 0 })}
                />
              </label>
            </div>
            <label className="grid gap-1">
              <span className="text-xs text-slate-300">Mô tả</span>
              <textarea
                rows={2}
                className={inputCls}
                value={courseForm.mo_ta}
                onChange={(e) => setCourseForm({ ...courseForm, mo_ta: e.target.value })}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCourseForm(null)} className={btnSecondary}>Hủy</button>
              <button type="submit" disabled={busy} className={btnPrimary}>Lưu khóa học</button>
            </div>
          </form>
        </div>
      )}

      {/* Subject Modal */}
      {subjectForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSubject}
            className="w-full max-w-md rounded-2xl bg-[#0d1428] border border-slate-700 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                {subjectForm.mode === 'create' ? 'Tạo môn học mới' : `Sửa môn ${subjectForm.ma_mon}`}
              </h4>
              <button type="button" onClick={() => setSubjectForm(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {subjectForm.mode === 'create' && (
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Mã môn * (VD: TIN_HOC)</span>
                <input
                  required
                  className={inputCls}
                  value={subjectForm.ma_mon}
                  onChange={(e) => setSubjectForm({ ...subjectForm, ma_mon: e.target.value })}
                />
              </label>
            )}
            <label className="grid gap-1">
              <span className="text-xs text-slate-300">Thuộc khóa ôn luyện *</span>
              <select
                className={inputCls}
                value={subjectForm.ma_khoa}
                onChange={(e) => setSubjectForm({ ...subjectForm, ma_khoa: e.target.value })}
              >
                {courses.map((c) => (
                  <option key={c.ma_khoa} value={c.ma_khoa}>
                    {c.ten_khoa} ({c.ma_khoa})
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs text-slate-300">Tên môn học *</span>
              <input
                required
                className={inputCls}
                value={subjectForm.ten_mon}
                onChange={(e) => setSubjectForm({ ...subjectForm, ten_mon: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Thứ tự</span>
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={subjectForm.thu_tu}
                  onChange={(e) => setSubjectForm({ ...subjectForm, thu_tu: Number(e.target.value) || 0 })}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Hệ số điểm</span>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={5}
                  className={inputCls}
                  value={subjectForm.he_so_diem}
                  onChange={(e) => setSubjectForm({ ...subjectForm, he_so_diem: e.target.value })}
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={subjectForm.la_mon_bat_buoc}
                onChange={(e) => setSubjectForm({ ...subjectForm, la_mon_bat_buoc: e.target.checked })}
              />
              <span>Môn thi bắt buộc</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSubjectForm(null)} className={btnSecondary}>Hủy</button>
              <button type="submit" disabled={busy} className={btnPrimary}>Lưu môn học</button>
            </div>
          </form>
        </div>
      )}

      {/* Topic Modal */}
      {topicForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTopic}
            className="w-full max-w-md rounded-2xl bg-[#0d1428] border border-slate-700 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                {topicForm.mode === 'create' ? 'Tạo chủ đề / chương mục mới' : `Sửa chủ đề ${topicForm.ma_chu_de}`}
              </h4>
              <button type="button" onClick={() => setTopicForm(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {topicForm.mode === 'create' && (
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Mã chủ đề * (VD: TOAN_KSHS_01)</span>
                <input
                  required
                  className={inputCls}
                  value={topicForm.ma_chu_de}
                  onChange={(e) => setTopicForm({ ...topicForm, ma_chu_de: e.target.value })}
                />
              </label>
            )}
            <label className="grid gap-1">
              <span className="text-xs text-slate-300">Tên chủ đề *</span>
              <input
                required
                className={inputCls}
                value={topicForm.ten_chu_de}
                onChange={(e) => setTopicForm({ ...topicForm, ten_chu_de: e.target.value })}
              />
            </label>
            <label className="grid gap-1">
              <span className="text-xs text-slate-300">Chủ đề cha (tùy chọn, phân cấp cha-con)</span>
              <select
                className={inputCls}
                value={topicForm.ma_chu_de_cha}
                onChange={(e) => setTopicForm({ ...topicForm, ma_chu_de_cha: e.target.value })}
              >
                <option value="">— Cấp gốc (không có chủ đề cha) —</option>
                {topics
                  .filter(
                    (t) =>
                      t.ma_mon === topicForm.ma_mon &&
                      t.ma_chu_de !== topicForm.ma_chu_de,
                  )
                  .map((t) => (
                    <option key={t.ma_chu_de} value={t.ma_chu_de}>
                      {t.ten_chu_de} ({t.ma_chu_de})
                    </option>
                  ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Khối lớp</span>
                <select
                  className={inputCls}
                  value={topicForm.khoi_lop}
                  onChange={(e) => setTopicForm({ ...topicForm, khoi_lop: e.target.value })}
                >
                  <option value="">Tất cả khối</option>
                  <option value="10">Lớp 10</option>
                  <option value="11">Lớp 11</option>
                  <option value="12">Lớp 12</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-slate-300">Thứ tự</span>
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={topicForm.thu_tu}
                  onChange={(e) => setTopicForm({ ...topicForm, thu_tu: Number(e.target.value) || 0 })}
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={topicForm.la_trong_tam}
                onChange={(e) => setTopicForm({ ...topicForm, la_trong_tam: e.target.checked })}
              />
              <span>Đánh dấu chủ đề trọng tâm thi THPT (`la_trong_tam`)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTopicForm(null)} className={btnSecondary}>Hủy</button>
              <button type="submit" disabled={busy} className={btnPrimary}>Lưu chủ đề</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
