import React, { useEffect, useState } from 'react';
import { CmsDatabasePanel } from './CmsDatabasePanel';
import { KeyPointsManagerPanel } from './admin/KeyPointsManagerPanel';
import {
  Settings,
  BookOpen,
  HelpCircle,
  Award,
  Upload,
  CheckCircle,
  XCircle,
  Sparkles,
  Plus,
  Trash2,
  Edit3,
  FileSpreadsheet,
  Check,
  FileText,
  Eye,
  RefreshCw,
  Search,
  Filter
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { aiApi, AIDraftQuestion, ServerRagDocument } from '../services/aiApi';
import { Question, Lesson, Exam, RAGDocument, QuestionType, CognitiveLevel, ContentAccessTier } from '../types';

interface ContentAdminModuleProps {
  initialTab?: 'questions' | 'lessons' | 'exam_matrix' | 'rag';
}

export const ContentAdminModule: React.FC<ContentAdminModuleProps> = ({ initialTab = 'questions' }) => {
  const {
    currentUser,
    subjects,
    lessons,
    questions,
    exams,
    ragDocs,
    examSubmissions,
    addOrUpdateLesson,
    addOrUpdateQuestion,
    deleteQuestion,
    addOrUpdateExam,
    uploadRAGDoc,
    toggleRAGDocStatus
  } = useApp();

  const [activeTab, setActiveTab] = useState<'questions' | 'lessons' | 'exam_matrix' | 'rag'>(initialTab);

  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Question bank filters & state
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [showQuestionModal, setShowQuestionModal] = useState<boolean>(false);

  // New question form state
  const [editingQuestion, setEditingQuestion] = useState<Partial<Question>>({
    subjectId: 'toan',
    grade: 12,
    chapterId: 'TOAN_KSHS',
    topic: 'Ứng dụng đạo hàm',
    type: 'choice',
    level: 'nhan_biet',
    content: '',
    options: ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'],
    correctOptionIndex: 0,
    explanation: '',
    accessTier: 'free',
    status: 'published',
    points: 0.25
  });

  // AI Exam Matrix Generator state
  const [matrixSubject, setMatrixSubject] = useState<string>('toan');
  const [matrixTitle, setMatrixTitle] = useState<string>('Đề Thi Thử Tự Động Sinh Bằng AI - 2026');
  const [isGeneratingExam, setIsGeneratingExam] = useState<boolean>(false);

  // RAG upload state
  const [ragTitle, setRagTitle] = useState<string>('');
  const [ragSource, setRagSource] = useState<string>('');
  const [ragContent, setRagContent] = useState<string>('');
  const [serverRagDocs, setServerRagDocs] = useState<ServerRagDocument[]>([]);
  const [indexingDocId, setIndexingDocId] = useState<string | null>(null);

  // AI Draft Question Generation state (Quy trình 7: sinh nháp -> QTND duyệt)
  const [aiGenDocId, setAiGenDocId] = useState<string>('');
  const [aiGenFormat, setAiGenFormat] = useState<'nhieu_lua_chon' | 'dung_sai' | 'tra_loi_ngan' | 'mixed'>('mixed');
  const [aiGenLevel, setAiGenLevel] = useState<'biet' | 'hieu' | 'van_dung'>('hieu');
  const [aiGenCount, setAiGenCount] = useState<number>(3);
  const [isGeneratingDrafts, setIsGeneratingDrafts] = useState<boolean>(false);
  const [draftQuestions, setDraftQuestions] = useState<AIDraftQuestion[]>([]);

  // Essay grading state
  const [cmsNotice, setCmsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser.id === 'guest') return;
    let active = true;
    void aiApi.listRagDocuments().then((res) => {
      if (!active) return;
      const items = Array.isArray(res.items) ? res.items : [];
      setServerRagDocs(items);
      const firstApproved = items.find(d => d.da_duyet && d.trang_thai === 'approved') || items[0];
      if (firstApproved) setAiGenDocId(prev => prev || firstApproved.ma_tai_lieu);
    }).catch(() => {});
    void aiApi.listDraftQuestions().then((res) => {
      if (active && Array.isArray(res.items)) setDraftQuestions(res.items);
    }).catch(() => {});
    return () => { active = false; };
  }, [currentUser.id]);

  const handleIndexRagDoc = async (docId: string) => {
    if (currentUser.id === 'guest') {
      showToast('Chế độ demo: cần đăng nhập QTND để lập chỉ mục vector trên PostgreSQL.');
      return;
    }
    setIndexingDocId(docId);
    try {
      const res = await aiApi.indexRagDocument(docId);
      setServerRagDocs(prev => prev.map(d => d.ma_tai_lieu === docId ? { ...d, so_doan: res.so_doan } : d));
      showToast(`Đã lập chỉ mục ${res.so_doan} đoạn cho tài liệu ${docId} (${res.engine}).`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Lỗi lập chỉ mục tài liệu RAG');
    } finally {
      setIndexingDocId(null);
    }
  };

  const handleGenerateDraftQuestions = async () => {
    const targetDocId = aiGenDocId || serverRagDocs[0]?.ma_tai_lieu || ragDocs[0]?.id || '';
    if (!targetDocId) {
      showToast('Chưa có tài liệu RAG nguồn. Hãy tải lên hoặc duyệt một tài liệu trước.');
      return;
    }
    if (currentUser.id === 'guest') {
      showToast('Chức năng AI sinh câu hỏi nháp cần đăng nhập tài khoản QTND và kết nối máy chủ.');
      return;
    }
    setIsGeneratingDrafts(true);
    try {
      const res = await aiApi.generateDraftQuestions({
        ma_tai_lieu: targetDocId,
        so_cau: aiGenCount,
        dinh_dang_cau: aiGenFormat,
        muc_do: aiGenLevel,
      });
      setDraftQuestions(prev => [...res.questions, ...prev]);
      showToast(`AI đã sinh ${res.generatedCount} câu hỏi NHÁP (${res.engine}). Vui lòng kiểm duyệt trước khi xuất bản!`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Không thể sinh câu hỏi nháp từ AI');
    } finally {
      setIsGeneratingDrafts(false);
    }
  };

  const handleApproveDraft = async (draft: AIDraftQuestion) => {
    try {
      await aiApi.approveDraftQuestion(draft.ma_cau_hoi);
      setDraftQuestions(prev => prev.filter(d => d.ma_cau_hoi !== draft.ma_cau_hoi));
      const mappedType: QuestionType =
        draft.dinh_dang_cau === 'dung_sai' ? 'true_false'
          : draft.dinh_dang_cau === 'tra_loi_ngan' ? 'short_answer'
            : 'choice';
      const mappedLevel: CognitiveLevel =
        draft.muc_do === 'biet' ? 'nhan_biet'
          : draft.muc_do === 'van_dung' ? 'van_dung'
            : 'thong_hieu';
      addOrUpdateQuestion({
        id: draft.ma_cau_hoi,
        subjectId: (draft.ma_mon || 'toan').toLowerCase(),
        grade: 12,
        chapterId: draft.ma_chu_de,
        topic: draft.ten_chu_de || draft.ma_chu_de,
        type: mappedType,
        level: mappedLevel,
        content: draft.noi_dung,
        options: Array.isArray(draft.du_lieu_cau_hoi?.phuong_an) ? draft.du_lieu_cau_hoi.phuong_an : undefined,
        correctOptionIndex: typeof draft.dap_an_dung?.index === 'number' ? draft.dap_an_dung.index : undefined,
        propositions: Array.isArray(draft.du_lieu_cau_hoi?.menh_de)
          ? draft.du_lieu_cau_hoi.menh_de.map((m: any) => ({
              id: String(m.id || ''),
              text: String(m.text || ''),
              isCorrect: Boolean(draft.dap_an_dung?.menh_de?.[m.id]),
            }))
          : undefined,
        shortAnswerKey: draft.dap_an_dung?.gia_tri ? String(draft.dap_an_dung.gia_tri) : undefined,
        explanation: draft.loi_giai || 'Đã duyệt bởi QTND.',
        accessTier: 'free',
        status: 'published',
        points: mappedType === 'true_false' ? 1.0 : mappedType === 'short_answer' ? 0.5 : 0.25,
      });
      showToast(`Đã phê duyệt câu hỏi ${draft.ma_cau_hoi} vào ngân hàng chính thức!`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Lỗi phê duyệt câu hỏi nháp');
    }
  };

  const handleRejectDraft = async (questionId: string) => {
    try {
      await aiApi.rejectDraftQuestion(questionId);
      setDraftQuestions(prev => prev.filter(d => d.ma_cau_hoi !== questionId));
      showToast(`Đã từ chối và xóa câu hỏi nháp ${questionId}.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Lỗi xóa câu hỏi nháp');
    }
  };

  const showToast = (msg: string) => {
    setCmsNotice(msg);
    setTimeout(() => {
      setCmsNotice(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  // Question save handler
  const handleSaveQuestion = () => {
    if (!editingQuestion.content?.trim() || !editingQuestion.topic?.trim()) {
      showToast('Lỗi: Vui lòng nhập đầy đủ nội dung câu hỏi và chủ đề!');
      return;
    }

    const newQ: Question = {
      id: editingQuestion.id || `q-${editingQuestion.subjectId}-${Date.now()}`,
      subjectId: editingQuestion.subjectId || 'toan',
      grade: editingQuestion.grade || 12,
      chapterId: editingQuestion.chapterId || 'TOAN_KSHS',
      topic: editingQuestion.topic || 'Chủ đề',
      type: editingQuestion.type || 'choice',
      level: editingQuestion.level || 'nhan_biet',
      content: editingQuestion.content || '',
      options: editingQuestion.options,
      correctOptionIndex: editingQuestion.correctOptionIndex,
      propositions: editingQuestion.propositions,
      shortAnswerKey: editingQuestion.shortAnswerKey,
      explanation: editingQuestion.explanation || 'Lời giải chi tiết...',
      accessTier: editingQuestion.accessTier || 'free',
      status: 'published',
      points: editingQuestion.points || 0.25
    };

    addOrUpdateQuestion(newQ);
    setShowQuestionModal(false);
    showToast('Đã lưu câu hỏi thành công vào ngân hàng đề!');
  };

  // AI Exam Matrix Generator handler
  const handleGenerateExamByAI = async () => {
    setIsGeneratingExam(true);
    if (currentUser.id !== 'guest') {
      try {
        const res = await aiApi.generateExamMatrix({
          subjectId: matrixSubject,
          title: matrixTitle,
          loai_de: 'thi_thu',
          mcqCount: 12,
          trueFalseCount: 4,
          shortAnswerCount: 6,
        });
        const createdExam: Exam = {
          id: res.exam.ma_de,
          title: res.exam.tieu_de,
          code: res.exam.ma_de,
          subjectId: matrixSubject,
          grade: 12,
          year: 2026,
          durationMinutes: res.exam.thoi_gian_phut,
          maxScore: 10,
          accessTier: 'free',
          status: 'draft',
          isStandardTHPT: true,
          description: `Đề nháp AI ráp theo ma trận QĐ 764 (${res.matchedTotal}/${res.requestedTotal} câu từ ngân hàng đã duyệt).`,
          totalSubmissions: 0,
          parts: [],
        };
        addOrUpdateExam(createdExam);
        showToast(`Đã tạo đề NHÁP ${res.exam.ma_de} (${res.matchedTotal} câu) trong PostgreSQL. Vui lòng duyệt trước khi xuất bản!`);
        setIsGeneratingExam(false);
        return;
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Không tạo được đề theo ma trận từ máy chủ.');
        setIsGeneratingExam(false);
        return;
      }
    }

    setTimeout(() => {
      const subQuestions = questions.filter(q => q.subjectId === matrixSubject);
      const newExam: Exam = {
        id: `exam-ai-${Date.now()}`,
        title: matrixTitle,
        code: `AI-${Math.floor(100 + Math.random() * 900)}`,
        subjectId: matrixSubject,
        grade: 12,
        year: 2026,
        durationMinutes: 90,
        maxScore: 10,
        accessTier: 'free',
        status: 'published',
        isStandardTHPT: true,
        description: 'Đề thi được tạo tự động bởi AI dựa trên ma trận nhận thức 4:3:3 và cấu trúc QĐ 764 Bộ GD&ĐT.',
        totalSubmissions: 0,
        parts: [
          {
            id: 'p1',
            title: 'Phần I: Trắc nghiệm 4 lựa chọn (12 câu)',
            description: 'Đúng 0.25đ/câu',
            questionIds: subQuestions.filter(q => q.type === 'choice').map(q => q.id),
            maxScore: 3.0
          },
          {
            id: 'p2',
            title: 'Phần II: Đúng / Sai 4 ý (4 câu)',
            description: 'Điểm lũy tiến 0.1 - 0.25 - 0.5 - 1.0',
            questionIds: subQuestions.filter(q => q.type === 'true_false').map(q => q.id),
            maxScore: 4.0
          },
          {
            id: 'p3',
            title: 'Phần III: Trả lời ngắn (6 câu)',
            description: 'Đúng 0.5đ/câu',
            questionIds: subQuestions.filter(q => q.type === 'short_answer').map(q => q.id),
            maxScore: 3.0
          }
        ]
      };
      addOrUpdateExam(newExam);
      setIsGeneratingExam(false);
      showToast('AI đã tổng hợp câu hỏi từ ngân hàng và tạo đề thi mới thành công!');
    }, 600);
  };

  // RAG upload handler
  const handleUploadRAG = () => {
    if (!ragTitle.trim() || !ragSource.trim()) {
      showToast('Lỗi: Vui lòng nhập tên tài liệu và nguồn trích dẫn hợp lệ!');
      return;
    }
    uploadRAGDoc({
      title: ragTitle,
      source: ragSource,
      contentSnippet: ragContent || 'Trích đoạn kiến thức thẩm định...'
    });
    setRagTitle('');
    setRagSource('');
    setRagContent('');
    showToast('Tài liệu đã được tải lên và lưu vào kho tri thức kiểm duyệt RAG!');
  };

  const filteredQuestions = questions.filter(q => {
    const matchSub = filterSubject === 'all' || q.subjectId === filterSubject;
    const matchType = filterType === 'all' || q.type === filterType;
    return matchSub && matchType;
  });

  return (
    <div className="space-y-6 pb-16">
      <CmsDatabasePanel initialTab={initialTab} />
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-emerald-500/25">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-emerald-400">
            <Settings className="w-4 h-4" />
            <span>Quản Trị Nội Dung Học Tập (CMS - QTND)</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            Không Gian Biên Soạn & Quản Lý Tri Thức
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Dành cho giáo viên/biên tập viên: Quản lý ngân hàng câu hỏi, ma trận đề thi bằng AI, tài liệu RAG và chấm tự luận
          </p>
        </div>

        {/* CMS Tabs */}
        <div className="flex items-center gap-1.5 bg-[#0a0e22] p-1 rounded-xl border border-white/5 overflow-x-auto">
          {[
            { id: 'questions', label: 'Ngân Hàng Câu Hỏi' },
            { id: 'key_points', label: 'Kiến Thức Trọng Tâm' },
            { id: 'exam_matrix', label: 'Tạo Đề Bằng AI' },
            { id: 'rag', label: 'Kho Tri Thức RAG' },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {cmsNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-xs flex items-center justify-between animate-fadeIn">
          <span>{cmsNotice}</span>
          <button
            onClick={() => setCmsNotice(null)}
            className="text-slate-400 hover:text-white text-xs ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Tab 1.5: Quản lý Kiến thức trọng tâm & Hình ảnh minh họa (QTND -> đồng bộ Học sinh) */}
      {(activeTab as string) === 'key_points' && (
        <KeyPointsManagerPanel subjects={subjects} lessons={lessons} />
      )}

      {/* Tab 1: Question Bank Management (FR-CMS-04, 05) */}
      {activeTab === 'questions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={filterSubject}
                onChange={e => setFilterSubject(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#0c1126] border border-white/10 text-xs text-slate-300 focus:outline-none"
              >
                <option value="all">Tất cả môn</option>
                {subjects.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#0c1126] border border-white/10 text-xs text-slate-300 focus:outline-none"
              >
                <option value="all">Tất cả định dạng</option>
                <option value="choice">Trắc nghiệm 4 lựa chọn</option>
                <option value="true_false">Đúng / Sai 4 ý</option>
                <option value="short_answer">Trả lời ngắn</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  showToast('Mô phỏng nhập hàng loạt 50 câu hỏi từ tệp Excel/CSV mẫu thành công! Báo cáo kiểm tra 0 lỗi cú pháp.')
                }
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Nhập Excel Hàng Loạt</span>
              </button>

              <button
                onClick={() => {
                  setEditingQuestion({
                    subjectId: 'toan',
                    grade: 12,
                    topic: 'Chương mới',
                    type: 'choice',
                    level: 'nhan_biet',
                    content: '',
                    options: ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'],
                    correctOptionIndex: 0,
                    explanation: '',
                    accessTier: 'free',
                    status: 'published',
                    points: 0.25
                  });
                  setShowQuestionModal(true);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/30 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm Câu Hỏi Mới</span>
              </button>
            </div>
          </div>

          {/* Question table */}
          <div className="rounded-2xl cosmic-card border border-white/5 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#090d20] border-b border-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="py-3 px-4">Môn & Chủ Đề</th>
                    <th className="py-3 px-4">Nội Dung Đề Bài</th>
                    <th className="py-3 px-4">Định Dạng</th>
                    <th className="py-3 px-4">Mức Độ</th>
                    <th className="py-3 px-4">Gói Quyền Lợi</th>
                    <th className="py-3 px-4 text-right">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredQuestions.map(q => (
                    <tr key={q.id} className="hover:bg-white/5 transition">
                      <td className="py-3.5 px-4 font-bold text-white whitespace-nowrap">
                        <div>{subjects.find(s => s.id === q.subjectId)?.name}</div>
                        <div className="text-[10px] text-cyan-400 font-normal">{q.topic}</div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs truncate">{q.content}</td>
                      <td className="py-3.5 px-4 capitalize whitespace-nowrap">
                        {q.type.replace('_', ' ')}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          {q.level.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 uppercase text-[10px] font-bold">
                        {q.accessTier}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => {
                            setEditingQuestion(q);
                            setShowQuestionModal(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-cyan-300 mr-1"
                          title="Sửa câu hỏi"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm('Bạn có chắc chắn muốn xóa câu hỏi này?')) {
                              deleteQuestion(q.id);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-400"
                          title="Xóa câu hỏi"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: AI Exam Matrix Generator */}
      {activeTab === 'exam_matrix' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
            <h3 className="font-bold text-base text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300" />
              Tạo Đề Thi Tự Động Bằng AI Theo Ma Trận
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Hệ thống dựa trên cấu hình ma trận đề (môn, mức độ nhận biết 40% - thông hiểu 30% - vận dụng 30%) và ngân hàng câu hỏi để tự động bốc và ráp đề chuẩn quy chuẩn QĐ 764.
            </p>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-300 font-semibold block mb-1">Tên Đề Thi:</label>
                <input
                  type="text"
                  value={matrixTitle}
                  onChange={e => setMatrixTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300 font-semibold block mb-1">Môn Thi:</label>
                <select
                  value={matrixSubject}
                  onChange={e => setMatrixSubject(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-xs text-white focus:outline-none"
                >
                  {subjects.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#080c1d] border border-white/5 text-xs space-y-2">
                <div className="font-bold text-cyan-300">Tỷ lệ phân bổ ma trận đề thi:</div>
                <div className="flex justify-between text-slate-300">
                  <span>Phần I: 12 câu nhiều lựa chọn</span>
                  <strong className="text-white">3.0 điểm</strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Phần II: 4 câu Đúng / Sai (4 ý)</span>
                  <strong className="text-white">4.0 điểm</strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Phần III: 6 câu trả lời ngắn</span>
                  <strong className="text-white">3.0 điểm</strong>
                </div>
              </div>

              <button
                onClick={handleGenerateExamByAI}
                disabled={isGeneratingExam}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition"
              >
                <Sparkles className="w-4 h-4 animate-spin" />
                <span>{isGeneratingExam ? 'AI Đang Ráp Đề...' : 'Kích Hoạt Sinh Đề Bằng AI'}</span>
              </button>
            </div>
          </div>

          {/* List of generated exams + AI Draft Question Generator */}
          <div className="space-y-6">
            <div className="p-6 rounded-2xl cosmic-card border border-cyan-500/25 space-y-4">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                AI Sinh Câu Hỏi 3 Dạng Thức Từ Tài Liệu RAG (Chờ Duyệt)
              </h3>
              <p className="text-xs text-slate-400">
                Câu hỏi do AI sinh ra luôn ở trạng thái <strong>Nháp (chưa duyệt)</strong>. QTND kiểm tra đáp án và nhấn Phê duyệt để đưa vào ngân hàng chính thức.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-300 block mb-1">Tài liệu RAG nguồn:</label>
                  <select
                    value={aiGenDocId}
                    onChange={e => setAiGenDocId(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white"
                  >
                    {(serverRagDocs.length > 0 ? serverRagDocs.map(d => ({ id: d.ma_tai_lieu, title: d.ten_tai_lieu })) : ragDocs.map(d => ({ id: d.id, title: d.title }))).map(doc => (
                      <option key={doc.id} value={doc.id}>{doc.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 block mb-1">Dạng thức câu hỏi (QĐ 764):</label>
                  <select
                    value={aiGenFormat}
                    onChange={e => setAiGenFormat(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white"
                  >
                    <option value="mixed">Hỗn hợp 3 dạng thức</option>
                    <option value="nhieu_lua_chon">Phần I: Nhiều lựa chọn</option>
                    <option value="dung_sai">Phần II: Đúng / Sai 4 ý</option>
                    <option value="tra_loi_ngan">Phần III: Trả lời ngắn</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 block mb-1">Mức độ tư duy:</label>
                  <select
                    value={aiGenLevel}
                    onChange={e => setAiGenLevel(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white"
                  >
                    <option value="biet">Nhận biết</option>
                    <option value="hieu">Thông hiểu</option>
                    <option value="van_dung">Vận dụng / Vận dụng cao</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 block mb-1">Số câu sinh nháp (1-20):</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={aiGenCount}
                    onChange={e => setAiGenCount(Math.max(1, Math.min(20, Number(e.target.value) || 3)))}
                    className="w-full p-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white"
                  />
                </div>
              </div>
              <button
                onClick={handleGenerateDraftQuestions}
                disabled={isGeneratingDrafts}
                className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isGeneratingDrafts ? 'AI Đang Sinh Câu Hỏi Nháp...' : 'Sinh Câu Hỏi Nháp Bằng AI'}</span>
              </button>

              {draftQuestions.length > 0 && (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pt-2 border-t border-white/10">
                  <div className="text-[11px] font-bold text-amber-300 uppercase">
                    Hàng chờ kiểm duyệt ({draftQuestions.length} câu nháp)
                  </div>
                  {draftQuestions.map(dq => (
                    <div key={dq.ma_cau_hoi} className="p-3 rounded-xl bg-[#090d20] border border-amber-500/20 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-cyan-300">
                          {dq.dinh_dang_cau} • {dq.muc_do}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleApproveDraft(dq)}
                            className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 font-semibold text-[11px]"
                          >
                            Phê duyệt
                          </button>
                          <button
                            onClick={() => handleRejectDraft(dq.ma_cau_hoi)}
                            className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 font-semibold text-[11px]"
                          >
                            Từ chối
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-200">{dq.noi_dung}</p>
                      {dq.loi_giai && <p className="text-[11px] text-slate-400">Lời giải: {dq.loi_giai}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
              <h3 className="font-bold text-base text-white">Danh Sách Đề Đã Xuất Bản ({exams.length})</h3>
              <div className="space-y-3">
                {exams.map(e => (
                  <div key={e.id} className="p-3.5 rounded-xl bg-[#090d20] border border-white/5 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>{e.title}</span>
                      <span className="font-mono text-cyan-400">{e.code}</span>
                    </div>
                    <p className="text-slate-400 text-[11px] line-clamp-1">{e.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: RAG Knowledge Base Manager (FR-CMS-16, 17) */}
      {activeTab === 'rag' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl cosmic-card border border-white/5 space-y-4">
            <h3 className="font-bold text-base text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-cyan-400" />
              Tải Lên Tài Liệu Nguồn Cho Trợ Lý AI RAG
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-300 block mb-1">Tên tài liệu:</label>
                <input
                  type="text"
                  value={ragTitle}
                  onChange={e => setRagTitle(e.target.value)}
                  placeholder="Ví dụ: SGK Toán 12 Tập 2 - NXB Giáo Dục"
                  className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 block mb-1">Nguồn & Giấy phép sử dụng:</label>
                <input
                  type="text"
                  value={ragSource}
                  onChange={e => setRagSource(e.target.value)}
                  placeholder="Ví dụ: Bản quyền tài liệu THPT NXB GDVN"
                  className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Trích đoạn kiến thức lập chỉ mục vector:</label>
              <textarea
                rows={3}
                value={ragContent}
                onChange={e => setRagContent(e.target.value)}
                placeholder="Dán nội dung kiến thức cốt lõi tại đây..."
                className="w-full p-3 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:outline-none"
              />
            </div>

            <button
              onClick={handleUploadRAG}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Tải Lên & Chờ Duyệt Lập Chỉ Mục</span>
            </button>
          </div>

          {/* RAG Documents Table */}
          <div className="rounded-2xl cosmic-card border border-white/5 overflow-hidden">
            <div className="p-4 border-b border-white/5 font-bold text-xs uppercase tracking-wider text-slate-400">
              Danh Mục Tài Liệu Kho Tri Thức RAG (Chỉ tài liệu 'Đã Duyệt' mới cung cấp cho AI)
            </div>
            <div className="divide-y divide-white/5">
              {ragDocs.map(doc => (
                <div key={doc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{doc.title}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          doc.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {doc.status === 'approved' ? 'Đã duyệt' : 'Thu hồi'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Nguồn: {doc.source} • {doc.snippetCount} đoạn văn bản
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleIndexRagDoc(doc.id)}
                      disabled={indexingDocId === doc.id}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 font-semibold flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${indexingDocId === doc.id ? 'animate-spin' : ''}`} />
                      <span>{indexingDocId === doc.id ? 'Đang lập...' : 'Lập chỉ mục'}</span>
                    </button>
                    {doc.status === 'approved' ? (
                      <button
                        onClick={() => toggleRAGDocStatus(doc.id, 'revoked')}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 font-semibold"
                      >
                        Thu Hồi Quyền
                      </button>
                    ) : (
                      <button
                        onClick={() => toggleRAGDocStatus(doc.id, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 font-semibold"
                      >
                        Phê Duyệt
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}


      {/* Modal: Create/Edit Question */}
      {showQuestionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl p-6 sm:p-8 rounded-xl cosmic-card border border-emerald-500/40 space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-bold text-white text-base">Biên Soạn Câu Hỏi Mới</h3>
              <button onClick={() => setShowQuestionModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Môn học:</label>
                <select
                  value={editingQuestion.subjectId}
                  onChange={e => setEditingQuestion({ ...editingQuestion, subjectId: e.target.value })}
                  className="w-full p-2 rounded-xl bg-[#090d20] border border-white/10 text-white"
                >
                  {subjects.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Định dạng câu:</label>
                <select
                  value={editingQuestion.type}
                  onChange={e => setEditingQuestion({ ...editingQuestion, type: e.target.value as any })}
                  className="w-full p-2 rounded-xl bg-[#090d20] border border-white/10 text-white"
                >
                  <option value="choice">Nhiều lựa chọn (A, B, C, D)</option>
                  <option value="true_false">Đúng / Sai 4 ý</option>
                  <option value="short_answer">Trả lời ngắn</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Mức độ tư duy:</label>
                <select
                  value={editingQuestion.level}
                  onChange={e => setEditingQuestion({ ...editingQuestion, level: e.target.value as any })}
                  className="w-full p-2 rounded-xl bg-[#090d20] border border-white/10 text-white"
                >
                  <option value="nhan_biet">Nhận biết</option>
                  <option value="thong_hieu">Thông hiểu</option>
                  <option value="van_dung">Vận dụng</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Chủ đề kiến thức:</label>
              <input
                type="text"
                value={editingQuestion.topic}
                onChange={e => setEditingQuestion({ ...editingQuestion, topic: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Nội dung đề bài (Hỗ trợ công thức):</label>
              <textarea
                rows={3}
                value={editingQuestion.content}
                onChange={e => setEditingQuestion({ ...editingQuestion, content: e.target.value })}
                placeholder="Nhập đề bài..."
                className="w-full p-3 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Lời giải chi tiết:</label>
              <textarea
                rows={3}
                value={editingQuestion.explanation}
                onChange={e => setEditingQuestion({ ...editingQuestion, explanation: e.target.value })}
                placeholder="Nhập lời giải..."
                className="w-full p-3 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowQuestionModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:bg-white/5"
              >
                Hủy
              </button>
              <button
                onClick={handleSaveQuestion}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
              >
                Lưu Câu Hỏi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
