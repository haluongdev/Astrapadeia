import React, { useState, useMemo } from 'react';
import {
  Search,
  BookOpen,
  CheckCircle,
  Bookmark,
  Sparkles,
  Lock,
  ChevronRight,
  Filter,
  Video,
  FileText,
  Star,
  ExternalLink,
  PlayCircle,
  Save,
  MessageSquare,
  ArrowLeft,
  Maximize2,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Lesson, Subject } from '../types';
import { RichLessonContent } from './common/RichLessonContent';
import { learningApi, type ApiCourse, type ApiCourseEnrollment, type ApiLesson } from '../services/learningApi';
import { matchesVietnameseSearch } from '../utils/contentAccess';
import { normalizeServerSubjectId } from '../utils/loadLearningResource';
import { evaluateLessonDetailAccess } from '../utils/studentPhase2Helpers';
import { getScreenMetadata, hasActivePermission } from '../routes/screenRegistry';
import { AccessGuard } from './common/AccessGuard';
import { LessonStudyWorkspace } from './learning/LessonStudyWorkspace';
import { SubjectVisualShowcase } from './learning/SubjectVisualShowcase';

interface LearningModuleProps {
  onOpenVIPModal: () => void;
  onAskAIWithContext?: (lessonTitle: string) => void;
}

export const LearningModule: React.FC<LearningModuleProps> = ({
  onOpenVIPModal,
  onAskAIWithContext
}) => {
  const {
    subjects,
    chapters,
    lessons,
    questions,
    currentUser,
    systemConfig,
    completedLessonIds,
    favoriteLessonIds,
    lessonNotes,
    toggleLessonCompleted,
    toggleLessonFavorite,
    saveLessonNote,
    activeScreenId,
    navigateTo,
    screenParams,
    setAuthRedirectTarget,
    activeLessonId,
    setActiveLessonId
  } = useApp();

  const hasVipPermission =
    currentUser.role === 'guest' || hasActivePermission(currentUser, 'vip.self');

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => screenParams?.subjectId || 'toan');
  const [selectedGrade, setSelectedGrade] = useState<number>(12);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [activeTab, setActiveTab] = useState<'content' | 'formulas' | 'video' | 'notes'>('content');
  const [currentNote, setCurrentNote] = useState<string>('');
  const [lightboxFormula, setLightboxFormula] = useState<string | null>(null);
  const [serverCourses, setServerCourses] = useState<ApiCourse[]>([]);
  const [courseEnrollments, setCourseEnrollments] = useState<ApiCourseEnrollment[]>([]);
  const [courseNotice, setCourseNotice] = useState<string | null>(null);
  const [continueLesson, setContinueLesson] = useState<ApiLesson | null>(null);

  React.useEffect(() => {
    let active = true;
    const isGuest = currentUser.id === 'guest' || currentUser.role === 'guest';
    if (isGuest) {
      void learningApi
        .getCatalog({ grade: currentUser.grade })
        .then((catalog) => {
          if (!active) return;
          setServerCourses(catalog.courses);
          setCourseEnrollments([]);
          setContinueLesson(null);
        })
        .catch(() => {});
      return () => { active = false; };
    }
    void Promise.all([
      learningApi.getCatalog({ grade: currentUser.grade }),
      learningApi.getContinueLearning(),
    ])
      .then(([catalog, continued]) => {
        if (!active) return;
        setServerCourses(catalog.courses);
        setCourseEnrollments(catalog.enrollments);
        setContinueLesson(continued.lesson);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [currentUser.id, currentUser.role, currentUser.grade]);

  const handleEnrollCourse = async (courseId: string) => {
    if (currentUser.id === 'guest') {
      setCourseNotice('Vui lòng đăng nhập để đăng ký khóa học.');
      return;
    }
    try {
      await learningApi.enrollCourse(courseId);
      const catalog = await learningApi.getCatalog({ grade: currentUser.grade });
      setCourseEnrollments(catalog.enrollments);
      setCourseNotice('Đã đăng ký khóa học thành công.');
    } catch (error) {
      setCourseNotice(error instanceof Error ? error.message : 'Không thể đăng ký khóa học.');
    }
  };

  // Sync selectedSubjectId if screenParams.subjectId changes
  React.useEffect(() => {
    if (screenParams?.subjectId && screenParams.subjectId !== selectedSubjectId) {
      setSelectedSubjectId(screenParams.subjectId);
    }
  }, [screenParams?.subjectId]);

  React.useEffect(() => {
    if (!activeLesson || currentUser.id === 'guest') return;
    void learningApi.saveLessonProgress(activeLesson.id, { progressPercent: 10 }).catch(() => {});
  }, [activeLesson?.id, currentUser.id]);

  // Auto-load exact lesson if specified (hỗ trợ cả ma_bai_giang lẫn SEO slug; không tự trượt sang candidates[0] khi đã truyền mã/slug tường minh)
  React.useEffect(() => {
    if (activeScreenId === 'lesson-detail') {
      const targetKey = String(screenParams?.lessonId || screenParams?.slug || activeLessonId || '').trim();
      if (targetKey) {
        const lowerKey = targetKey.toLowerCase();
        const found = lessons.find(
          (l) => l.id === targetKey || (l.slug && l.slug.toLowerCase() === lowerKey)
        );
        if (found) {
          setActiveLesson(found);
          setSelectedSubjectId(found.subjectId);
          setCurrentNote(lessonNotes[found.id] || '');
          setActiveTab('content');
          return;
        }
        // Fallback gọi API theo mã hoặc slug trực tiếp thay vì trượt sang bài đầu tiên
        let active = true;
        void learningApi
          .getLessonDetail(targetKey, { includeKeyPoints: true })
          .then((res) => {
            if (!active || !res.lesson) return;
            const srv = res.lesson;
            const hydrated: Lesson = {
              id: srv.ma_bai_giang,
              chapterId: srv.ma_chu_de,
              subjectId: normalizeServerSubjectId(srv.ma_mon),
              grade: (srv.khoi_lop as 10 | 11 | 12) || selectedGrade,
              title: srv.tieu_de,
              content: String(srv.noi_dung ?? ''),
              accessTier: srv.muc_truy_cap === 'vip' ? 'vip' : srv.muc_truy_cap === 'public' ? 'public' : 'free',
              status: 'published',
              order: Number(srv.thu_tu ?? 0),
              summary: String(srv.noi_dung ?? '').replace(/[#*`$]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180),
              keyFormulas: srv.key_formulas,
              videoUrl: srv.video_url || undefined,
              videoWatchUrl: srv.video_watch_url || undefined,
              playlistUrl: srv.playlist_url || undefined,
              videoChannel: srv.video_channel || undefined,
              videoTitle: srv.video_title || undefined,
              sourceDocument: srv.source_document || undefined,
              slug: srv.slug || undefined,
              metaTitle: srv.meta_title || undefined,
              metaDescription: srv.meta_description || undefined,
              ogImage: srv.og_image || undefined,
              createdAt: String(srv.created_at ?? ''),
            };
            setActiveLesson(hydrated);
            setSelectedSubjectId(hydrated.subjectId);
            setCurrentNote(lessonNotes[hydrated.id] || '');
            setActiveTab('content');
          })
          .catch(() => {});
        return () => {
          active = false;
        };
      }
      if (!activeLesson && lessons.length > 0) {
        const isGuest = currentUser.id === 'guest' || currentUser.role === 'guest';
        const candidates = isGuest
          ? lessons.filter((l) => l.accessTier === 'public')
          : lessons;
        const target =
          candidates.find(l => l.subjectId === selectedSubjectId && l.grade === selectedGrade) ||
          candidates[0];
        if (target) {
          setActiveLesson(target);
          setCurrentNote(lessonNotes[target.id] || '');
        }
      }
    } else if (activeScreenId === 'lessons') {
      setActiveLesson(null);
    }
  }, [activeScreenId, lessons, selectedSubjectId, selectedGrade, screenParams?.lessonId, screenParams?.slug, activeLessonId]);

  // Handle note loading when selecting lesson
  const handleSelectLesson = (lesson: Lesson) => {
    if (currentUser.id === 'guest' && lesson.accessTier !== 'public') {
      setAuthRedirectTarget({
        screenId: 'lesson-detail',
        params: { lessonId: lesson.id },
      });
      navigateTo('auth-login');
      return;
    }
    if (lesson.accessTier === 'vip' && currentUser.vipTier !== 'vip') {
      onOpenVIPModal();
      return;
    }
    setActiveLesson(lesson);
    setCurrentNote(lessonNotes[lesson.id] || '');
    setActiveTab('content');
    setActiveLessonId(lesson.id);
    navigateTo('lesson-detail', { lessonId: lesson.id });
  };

  const handleBackToCatalog = () => {
    setActiveLesson(null);
    navigateTo('lessons');
  };

  const handleSaveNote = () => {
    if (!activeLesson) return;
    saveLessonNote(activeLesson.id, currentNote);
  };

  // Filter lessons
  const filteredLessons = useMemo(() => {
    return lessons.filter(l => {
      const matchSubject = l.subjectId === selectedSubjectId;
      const matchGrade = l.grade === selectedGrade;
      const query = searchQuery.trim().toLowerCase();
      if (!query) return matchSubject && matchGrade;

      return matchSubject && matchGrade &&
        matchesVietnameseSearch(l.title, `${l.summary} ${l.content}`, query);
    });
  }, [lessons, selectedSubjectId, selectedGrade, searchQuery]);

  const currentSubject = subjects.find(s => s.id === selectedSubjectId);
  const subjectChapters = useMemo(() => {
    const raw = chapters
      .filter(c => c.subjectId === selectedSubjectId && c.grade === selectedGrade)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const idSet = new Set(raw.map(c => c.id));
    const roots = raw.filter(c => !c.parentId || !idSet.has(c.parentId));
    const childrenByParent = new Map<string, typeof raw>();
    for (const c of raw) {
      if (c.parentId && idSet.has(c.parentId)) {
        const list = childrenByParent.get(c.parentId) ?? [];
        list.push(c);
        childrenByParent.set(c.parentId, list);
      }
    }
    const ordered: Array<typeof raw[number] & { depth: number; parentTitle?: string }> = [];
    const visited = new Set<string>();
    const visit = (node: typeof raw[number], depth: number, parentTitle?: string) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      ordered.push({ ...node, depth, parentTitle });
      const kids = childrenByParent.get(node.id) ?? [];
      for (const kid of kids) {
        visit(kid, depth + 1, node.title);
      }
    };
    for (const root of roots) {
      visit(root, 0);
    }
    for (const node of raw) {
      if (!visited.has(node.id)) {
        visit(node, 0);
      }
    }
    return ordered;
  }, [chapters, selectedSubjectId, selectedGrade]);
  const lessonsInSelectedSubject = lessons.filter(l => l.subjectId === selectedSubjectId && l.grade === selectedGrade);

  // Chế độ học chi tiết bài giảng: kiểm tra phân tầng Guest (chỉ bài public) / Free / VIP trước khi hiển thị
  if (activeLesson) {
    const detailAccess = evaluateLessonDetailAccess(currentUser, activeLesson);
    if (!detailAccess.allowed) {
      return (
        <AccessGuard
          activeScreenId="lesson-detail"
          screenMeta={(() => {
            const base = getScreenMetadata('lesson-detail');
            return base
              ? { ...base, title: activeLesson.title, isVIPOnly: activeLesson.accessTier === 'vip' }
              : undefined;
          })()}
          accessResult={{
            allowed: false,
            reason: detailAccess.reason || 'not_logged_in',
            message: detailAccess.reason === 'vip_required'
              ? 'Bài giảng chuyên sâu này chỉ dành cho tài khoản VIP.'
              : 'Vui lòng đăng nhập tài khoản học sinh để mở bài giảng này.',
          }}
          screenParams={{ lessonId: activeLesson.id }}
          maxFreePracticeDaily={systemConfig.maxFreePracticeDaily}
          enableVIPSale={systemConfig.enableVIPSale}
          hasVipPermission={hasVipPermission}
          onSaveAuthRedirect={setAuthRedirectTarget}
          navigateTo={navigateTo}
          onOpenVIPModal={onOpenVIPModal}
          onOpenGuestTrial={() => {
            const publicLesson = lessons.find(l => l.accessTier === 'public');
            if (publicLesson) {
              setSelectedSubjectId(publicLesson.subjectId);
              setSelectedGrade(publicLesson.grade);
              handleSelectLesson(publicLesson);
            } else {
              handleBackToCatalog();
            }
          }}
          onOpenNavigator={handleBackToCatalog}
        />
      );
    }
    return (
      <LessonStudyWorkspace
        lesson={activeLesson}
        subject={currentSubject}
        chapters={subjectChapters}
        lessonsInSubject={lessonsInSelectedSubject}
        qtndQuestions={questions}
        currentUser={currentUser}
        isCompleted={completedLessonIds.includes(activeLesson.id)}
        isFavorite={favoriteLessonIds.includes(activeLesson.id)}
        noteValue={lessonNotes[activeLesson.id] || ''}
        onBack={handleBackToCatalog}
        onSelectLesson={handleSelectLesson}
        onToggleCompleted={() => toggleLessonCompleted(activeLesson.id)}
        onToggleFavorite={() => toggleLessonFavorite(activeLesson.id)}
        onSaveNote={(text) => saveLessonNote(activeLesson.id, text)}
        onAskAI={onAskAIWithContext}
      />
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Subject Header & Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-indigo-500/20">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-cyan-400">
            <BookOpen className="w-4 h-4" />
            <span>Kho Học Liệu THPT</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            Chương Trình Học Tập & Khám Phá Kiến Thức
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Môn học bám sát nội dung kỳ thi tốt nghiệp THPT mới nhất
          </p>
        </div>

        {/* Grade Selector Pills */}
        <div className="flex items-center gap-1.5 bg-[#0a0e22] p-1 rounded-xl border border-white/5 self-start md:self-auto">
          {[10, 11, 12].map(g => (
            <button
              key={g}
              onClick={() => setSelectedGrade(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                selectedGrade === g
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Lớp {g}
            </button>
          ))}
        </div>
      </div>

      {courseNotice && (
        <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-200">
          {courseNotice}
        </div>
      )}

      {continueLesson && (
        <button
          onClick={() => {
            setSelectedSubjectId(normalizeServerSubjectId(continueLesson.ma_mon));
            navigateTo('lesson-detail', { lessonId: continueLesson.ma_bai_giang });
          }}
          className="w-full p-4 rounded-2xl cosmic-card border border-cyan-500/30 flex items-center justify-between text-left"
        >
          <div>
            <div className="text-[10px] uppercase font-bold text-cyan-300">Tiếp tục học</div>
            <div className="text-sm font-bold text-white mt-1">{continueLesson.tieu_de}</div>
            <div className="text-xs text-slate-400 mt-1">
              Đang học dở • {continueLesson.ten_chu_de || continueLesson.ma_chu_de}
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-cyan-300" />
        </button>
      )}

      {serverCourses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {serverCourses.map((course) => {
            const enrolled = courseEnrollments.some((item) => item.ma_khoa === course.ma_khoa);
            return (
              <div key={course.ma_khoa} className="p-4 rounded-2xl cosmic-card border border-indigo-500/20">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">{course.ten_khoa}</h3>
                    <p className="text-xs text-slate-400 mt-1">{course.mo_ta || 'Khóa ôn luyện THPT'}</p>
                  </div>
                  <button
                    onClick={() => void handleEnrollCourse(course.ma_khoa)}
                    disabled={enrolled}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border ${
                      enrolled
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-indigo-600/30 border-indigo-500/40 text-indigo-200'
                    }`}
                  >
                    {enrolled ? 'Đã đăng ký' : 'Đăng ký khóa'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Subject Carousel Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {subjects.map(s => {
          const isSelected = s.id === selectedSubjectId;
          return (
            <button
              key={s.id}
              onClick={() => {
                setSelectedSubjectId(s.id);
                setActiveLesson(null);
              }}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm whitespace-nowrap transition flex items-center gap-2 border ${
                isSelected
                  ? 'bg-gradient-to-r from-indigo-600/80 to-cyan-600/70 text-white border-cyan-400/50 shadow-lg shadow-indigo-500/20'
                  : 'bg-[#0d1229] text-slate-300 border-white/5 hover:border-indigo-500/30 hover:text-white'
              }`}
            >
              <span>{s.name}</span>
              {s.isCompulsory && (
                <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-semibold">
                  Bắt buộc
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Mô hình 3D trực quan theo môn học (gọn gàng, không chèn sang khối khác) */}
      <SubjectVisualShowcase
        subjectId={selectedSubjectId}
        subjectName={currentSubject?.name}
      />

      {/* Danh sách bài học theo môn & chương */}
        
        <div className="space-y-6">
          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm bài học, chủ đề (tiếng Việt có dấu hoặc không dấu)..."
              className="w-full pl-11 pr-4 py-3 rounded-xl bg-[#0c1126] border border-white/10 text-slate-200 placeholder-slate-500 text-sm focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {/* Chapters and Lessons */}
          <div className="space-y-6">
            {subjectChapters.map(chap => {
              const chapLessons = filteredLessons.filter(l => l.chapterId === chap.id);
              if (chapLessons.length === 0) return null;
              const chapterPlaylistUrl = chap.playlistUrl || chapLessons.find(l => l.playlistUrl)?.playlistUrl;
              const chapterChannel = chap.videoChannel || chapLessons.find(l => l.videoChannel)?.videoChannel;

              return (
                <div
                  key={chap.id}
                  className={`space-y-3.5 ${chap.depth > 0 ? 'pl-4 sm:pl-6 border-l-2 border-cyan-500/30' : ''}`}
                >
                  <div className="px-4 py-3 rounded-2xl cosmic-card border border-indigo-400/30 shadow-md flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)] shrink-0" />
                      {chap.parentTitle && (
                        <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                          {chap.parentTitle} ›
                        </span>
                      )}
                      <h3 className="font-bold text-white text-base sm:text-lg leading-snug">{chap.title}</h3>
                      {chap.isKeyTopic && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[11px] font-bold text-amber-300 shrink-0">
                          <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                          <span>Trọng tâm</span>
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-[11px] font-bold text-cyan-300 shrink-0">
                        {chapLessons.length} bài
                      </span>
                    </div>
                    {chapterPlaylistUrl && (
                      <a
                        href={chapterPlaylistUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold transition shrink-0"
                        title={chapterChannel ? `Kênh: ${chapterChannel}` : 'Xem playlist video của chương'}
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Video Chương{chapterChannel ? ` • ${chapterChannel}` : ''}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {chapLessons.map(lesson => {
                      const isCompleted = completedLessonIds.includes(lesson.id);
                      const isVIP = lesson.accessTier === 'vip';
                      const isLocked = isVIP && currentUser.vipTier !== 'vip';

                      return (
                        <div
                          key={lesson.id}
                          onClick={() => handleSelectLesson(lesson)}
                          className={`group p-4 rounded-2xl cosmic-card cursor-pointer border transition flex flex-col justify-between box-lift ${
                            isLocked
                              ? 'border-amber-500/20 hover:border-amber-500/40 bg-gradient-to-br from-[#0c1024] to-[#120f21]'
                              : 'border-white/5 hover:border-indigo-500/40'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                  lesson.accessTier === 'public'
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                    : lesson.accessTier === 'free'
                                    ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {lesson.accessTier === 'public'
                                  ? 'Công khai'
                                  : lesson.accessTier === 'free'
                                  ? 'Miễn phí'
                                  : 'Gói PRE'}
                              </span>

                              {isCompleted && (
                                <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  <span>Đã xong</span>
                                </span>
                              )}
                              {isLocked && (
                                <Lock className="w-4 h-4 text-amber-400" />
                              )}
                            </div>

                            <h4 className="font-bold text-sm text-slate-100 group-hover:text-cyan-300 transition line-clamp-2 mb-1.5">
                              {lesson.title}
                            </h4>
                            <p className="text-xs text-slate-400 line-clamp-2 mb-4">
                              {lesson.summary}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-white/5 flex items-center justify-between gap-2 text-xs text-slate-400">
                            <span className="flex items-center gap-1.5">
                              <span>Bài {lesson.order}</span>
                              {lesson.videoUrl && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25">
                                  <Video className="w-3 h-3" />
                                  <span>Video</span>
                                </span>
                              )}
                            </span>
                            <span className="group-hover:translate-x-1 transition text-cyan-400 font-semibold flex items-center gap-1">
                              {isLocked ? 'Mở khóa VIP' : 'Học ngay'}
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      {/* Lightbox Modal (Lightbox effect phóng to) */}
      {lightboxFormula && (
        <div
          onClick={() => setLightboxFormula(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-fadeIn"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-xl p-6 sm:p-8 rounded-xl cosmic-glass border border-cyan-400/50 shadow-2xl relative space-y-4"
          >
            <button
              onClick={() => setLightboxFormula(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded-xl hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs uppercase font-bold text-cyan-400">
              <Sparkles className="w-4 h-4" />
              <span>Phóng To Công Thức Cốt Lõi</span>
            </div>

            <div className="p-6 rounded-2xl bg-black/70 border border-cyan-500/30 text-cyan-200 font-mono text-base sm:text-lg text-center leading-relaxed shadow-inner">
              {lightboxFormula}
            </div>

            <p className="text-xs text-slate-300 text-center">
              Nhấp ra ngoài hoặc bấm dấu nhân để đóng chế độ phóng to.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
