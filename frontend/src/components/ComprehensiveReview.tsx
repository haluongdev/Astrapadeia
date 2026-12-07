import React, { useEffect, useMemo, useState } from "react";
import { RichLessonContent } from "./common/RichLessonContent";
import {
  Layers,
  Calendar,
  Sparkles,
  BookOpen,
  Target,
  Clock,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  learningApi,
  type ApiExam,
  type ApiQuestion,
  type ApiTopic,
} from "../services/learningApi";
import { CosmicCountdown } from "./CosmicCountdown";
import {
  buildPersonalMilestones,
  dbSubjectId,
  filterItemsByTargetSubjects,
  getTargetSubjectIds,
} from "../utils/comprehensiveReview";

export const ComprehensiveReview: React.FC = () => {
  const { subjects, chapters, questions, exams, currentUser, navigateTo } =
    useApp();
  const targetSubjects = useMemo(
    () => getTargetSubjectIds(subjects, currentUser.targetSubjects),
    [subjects, currentUser.targetSubjects],
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    targetSubjects[0]?.id ?? subjects[0]?.id ?? "toan",
  );
  const [serverTopics, setServerTopics] = useState<ApiTopic[]>([]);
  const [serverQuestions, setServerQuestions] = useState<ApiQuestion[]>([]);
  const [serverExams, setServerExams] = useState<ApiExam[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!targetSubjects.some((subject) => subject.id === selectedSubjectId)) {
      setSelectedSubjectId(targetSubjects[0]?.id ?? subjects[0]?.id ?? "toan");
    }
  }, [targetSubjects, selectedSubjectId, subjects]);

  useEffect(() => {
    let active = true;
    const dbIds = targetSubjects.map((subject) => dbSubjectId(subject.id));
    setIsLoading(true);
    Promise.all(
      dbIds.map(async (subjectId) => {
        const [catalog, questionRes, examRes] = await Promise.all([
          learningApi.getCatalog({ grade: currentUser.grade, subjectId }),
          learningApi.listQuestions({
            subjectId,
            limit: 8,
            includeAnswers: false,
          }),
          learningApi.listExams({ subjectId, page: 1, pageSize: 8 }),
        ]);
        return {
          topics: catalog.topics,
          questions: questionRes.items,
          exams: examRes.items,
        };
      }),
    )
      .then((results) => {
        if (!active) return;
        setServerTopics(results.flatMap((result) => result.topics));
        setServerQuestions(results.flatMap((result) => result.questions));
        setServerExams(results.flatMap((result) => result.exams));
      })
      .catch(() => {
        if (!active) return;
        setServerTopics([]);
        setServerQuestions([]);
        setServerExams([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetSubjects, currentUser.grade]);

  const targetSubjectIds = targetSubjects.map((subject) => subject.id);
  const milestones = buildPersonalMilestones(
    currentUser.examDate || "2027-06-25",
    new Date(),
  );

  const topics = serverTopics.length
    ? filterItemsByTargetSubjects(
        serverTopics,
        targetSubjectIds,
        (topic) => topic.ma_mon,
      )
    : filterItemsByTargetSubjects(chapters, targetSubjectIds, (chapter) =>
        dbSubjectId(chapter.subjectId),
      );
  const selectedTopics = topics.filter((topic) => {
    if ("ma_mon" in topic)
      return (
        dbSubjectId(topic.ma_mon) === selectedSubjectId ||
        topic.ma_mon === dbSubjectId(selectedSubjectId)
      );
    return "subjectId" in topic && topic.subjectId === selectedSubjectId;
  });

  const selectedQuestions = (() => {
    const apiQuestions = filterItemsByTargetSubjects(
      serverQuestions,
      targetSubjectIds,
      (question) => question.ma_mon,
    ).filter((question) => question.ma_mon === dbSubjectId(selectedSubjectId));
    if (apiQuestions.length) return apiQuestions;
    return filterItemsByTargetSubjects(
      questions,
      targetSubjectIds,
      (question) => dbSubjectId(question.subjectId),
    )
      .filter((question) => question.subjectId === selectedSubjectId)
      .slice(0, 6);
  })();

  const selectedExams = (() => {
    const apiExams = filterItemsByTargetSubjects(
      serverExams,
      targetSubjectIds,
      (exam) => exam.ma_mon,
    ).filter((exam) => exam.ma_mon === dbSubjectId(selectedSubjectId));
    if (apiExams.length) return apiExams;
    return filterItemsByTargetSubjects(exams, targetSubjectIds, (exam) =>
      dbSubjectId(exam.subjectId),
    )
      .filter((exam) => exam.subjectId === selectedSubjectId)
      .slice(0, 6);
  })();

  const selectedSubject = targetSubjects.find(
    (subject) => subject.id === selectedSubjectId,
  );
  const targetScore = currentUser.targetScores?.[selectedSubjectId];

  return (
    <div className="space-y-6 pb-16" data-testid="comprehensive-review">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-indigo-500/25">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-cyan-400">
            <Layers className="w-4 h-4" />
            <span>Nội dung ôn tập theo mục tiêu cá nhân</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            Ôn Tập Tổng Hợp Cho Thi Tốt Nghiệp
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {targetSubjects.length
              ? `Tổ hợp mục tiêu: ${targetSubjects.map((subject) => subject.name).join(", ")}`
              : "Chưa chọn môn mục tiêu; vui lòng cập nhật hồ sơ mục tiêu."}
          </p>
        </div>
        {targetSubjects.length > 0 && (
          <button
            onClick={() => navigateTo("onboarding")}
            className="px-4 py-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 text-xs font-bold"
          >
            Chỉnh mục tiêu
          </button>
        )}
      </div>

      <CosmicCountdown
        targetDateStr={
          currentUser.examDate ? `${currentUser.examDate}T07:30:00` : undefined
        }
        targetYear={
          currentUser.examDate
            ? Number(currentUser.examDate.slice(0, 4))
            : undefined
        }
        targetFormattedDate={
          currentUser.examDate
            ? new Intl.DateTimeFormat("vi-VN", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              }).format(new Date(`${currentUser.examDate}T07:30:00`))
            : undefined
        }
      />

      <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-cyan-400" />
            Mốc thời gian ôn thi cá nhân
          </h3>
        </div>
        {milestones.length ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {milestones.map((milestone) => (
              <div
                key={milestone.dateKey}
                className={`p-4 rounded-xl border ${
                  milestone.isGoal
                    ? "bg-gradient-to-br from-indigo-950/60 to-purple-950/60 border-indigo-500/50"
                    : "bg-[#090d20] border-white/5"
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-cyan-300">
                  {milestone.badge}
                </span>
                <div className="text-xs font-mono font-bold text-amber-300 mt-2">
                  {milestone.displayDate}
                </div>
                <h4 className="font-bold text-sm text-white mt-1">
                  {milestone.title}
                </h4>
                <p className="text-xs text-slate-400 mt-1">{milestone.desc}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">
            Ngày thi chưa hợp lệ. Vui lòng cập nhật mục tiêu.
          </p>
        )}
      </div>

      {targetSubjects.length > 0 && (
        <>
          <div
            className="flex items-center gap-2 overflow-x-auto pb-2"
            data-testid="target-subject-tabs"
          >
            {targetSubjects.map((subject) => (
              <button
                key={subject.id}
                onClick={() => setSelectedSubjectId(subject.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition border ${
                  selectedSubjectId === subject.id
                    ? "bg-indigo-600 text-white border-cyan-400/50"
                    : "bg-[#0a0e22] text-slate-300 border-white/5 hover:text-white"
                }`}
                data-testid={`subject-${subject.id}`}
              >
                {subject.name}
                {typeof currentUser.targetScores?.[subject.id] === "number"
                  ? ` • mục tiêu ${currentUser.targetScores[subject.id]}`
                  : ""}
              </button>
            ))}
          </div>

          {isLoading && (
            <div className="text-xs text-cyan-300">
              Đang tải chuyên đề, câu hỏi và đề thi từ máy chủ...
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <section
              className="p-5 rounded-2xl cosmic-card border border-white/5"
              data-testid="review-topics"
            >
              <h3 className="font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                Chuyên đề trọng tâm — {selectedSubject?.name}
              </h3>
              {typeof targetScore === "number" && (
                <p className="text-xs text-slate-400 mt-1">
                  Mục tiêu điểm: {targetScore}
                </p>
              )}
              <div className="mt-4 space-y-2">
                {selectedTopics.slice(0, 8).map((topic) => (
                  <div
                    key={"ma_chu_de" in topic ? topic.ma_chu_de : topic.id}
                    className="p-3 rounded-xl bg-[#090d20] border border-white/5"
                  >
                    <div className="text-sm font-semibold text-slate-100">
                      {"ten_chu_de" in topic ? topic.ten_chu_de : topic.title}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {"la_trong_tam" in topic && topic.la_trong_tam
                        ? "Chuyên đề trọng tâm"
                        : "Chuyên đề môn tự chọn"}
                    </div>
                  </div>
                ))}
                {!selectedTopics.length && (
                  <p className="text-xs text-slate-400">
                    Chưa có chuyên đề cho môn này.
                  </p>
                )}
              </div>
            </section>

            <section
              className="p-5 rounded-2xl cosmic-card border border-white/5"
              data-testid="review-questions"
            >
              <h3 className="font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Câu hỏi phù hợp mục tiêu
              </h3>
              <div className="mt-4 space-y-2">
                {selectedQuestions.slice(0, 6).map((question) => (
                  <button
                    key={
                      "ma_cau_hoi" in question
                        ? question.ma_cau_hoi
                        : question.id
                    }
                    onClick={() =>
                      navigateTo("practice-setup", {
                        subjectId: selectedSubjectId,
                      })
                    }
                    className="w-full text-left p-3 rounded-xl bg-[#090d20] border border-white/5 hover:border-cyan-500/30"
                  >
                    <div className="text-xs text-slate-100 line-clamp-2">
                      <RichLessonContent
                        mode="inline"
                        content={
                          "noi_dung" in question
                            ? question.noi_dung
                            : question.content
                        }
                      />
                    </div>
                    <div className="text-[10px] text-cyan-300 mt-1 uppercase">
                      {"muc_do" in question ? question.muc_do : question.level}
                    </div>
                  </button>
                ))}
                {!selectedQuestions.length && (
                  <p className="text-xs text-slate-400">
                    Chưa có câu hỏi phù hợp cho môn này.
                  </p>
                )}
              </div>
            </section>

            <section
              className="p-5 rounded-2xl cosmic-card border border-white/5"
              data-testid="review-exams"
            >
              <h3 className="font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-purple-400" />
                Đề thi theo môn mục tiêu
              </h3>
              <div className="mt-4 space-y-2">
                {selectedExams.slice(0, 6).map((exam) => (
                  <button
                    key={"ma_de" in exam ? exam.ma_de : exam.id}
                    onClick={() =>
                      navigateTo("exam-catalog", {
                        subjectId: selectedSubjectId,
                      })
                    }
                    className="w-full text-left p-3 rounded-xl bg-[#090d20] border border-white/5 hover:border-purple-500/30"
                  >
                    <div className="text-xs font-semibold text-slate-100">
                      {"tieu_de" in exam ? exam.tieu_de : exam.title}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-2">
                      <Clock className="w-3 h-3" />
                      {"thoi_gian_phut" in exam
                        ? `${exam.thoi_gian_phut} phút`
                        : `${exam.durationMinutes} phút`}
                    </div>
                  </button>
                ))}
                {!selectedExams.length && (
                  <p className="text-xs text-slate-400">
                    Chưa có đề thi cho môn này.
                  </p>
                )}
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <button
              onClick={() =>
                navigateTo("practice-setup", { subjectId: selectedSubjectId })
              }
              className="p-5 rounded-2xl cosmic-card border border-cyan-500/20 text-left"
            >
              <BookOpen className="w-5 h-5 text-cyan-400" />
              <h3 className="font-bold text-white mt-2">
                Luyện chuyên đề đã chọn
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Mở thiết lập luyện tập với môn mục tiêu hiện tại.
              </p>
            </button>
            <button
              onClick={() =>
                navigateTo("exam-catalog", { subjectId: selectedSubjectId })
              }
              className="p-5 rounded-2xl cosmic-card border border-purple-500/20 text-left"
            >
              <Target className="w-5 h-5 text-purple-400" />
              <h3 className="font-bold text-white mt-2">
                Xem đề thi môn mục tiêu
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Chuyển sang danh mục đề phù hợp tổ hợp đã chọn.
              </p>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
