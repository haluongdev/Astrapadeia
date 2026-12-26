import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  aiApi,
  QTND_PREFILL_RAG_STORAGE_KEY,
  type AiObservabilitySummary,
  type QtndRagPrefillPayload,
} from '../../services/aiApi';
import { ApiError, formatApiError } from '../../services/http/apiClient';
import { lessonCms, type CmsCatalog } from '../../services/lessonCmsApi';
import {
  qtndApi,
  type AccessTier,
  type QtndBankRow,
  type QtndImportResponse,
  type QtndMatrixPayload,
  type QtndQuestionRow,
  type QuestionStatus,
} from '../../services/qtndApi';
import { RichLessonContent } from '../common/RichLessonContent';
import { useApp } from '../../context/AppContext';
import { MathEditorDialog } from '../math-editor/MathEditorDialog';
import { useMathEditor } from '../math-editor/useMathEditor';
import { QtndBankForm } from './qtnd/QtndBankForm';
import { QtndBulkImportPanel } from './qtnd/QtndBulkImportPanel';
import { QtndMatrixRagForm } from './qtnd/QtndMatrixRagForm';
import { QtndQuestionForm } from './qtnd/QtndQuestionForm';
import {
  asObject,
  bankDraftToPayload,
  bankRowToDraft,
  btnPrimary,
  btnSecondary,
  buildQd764MatrixCriteria,
  EMPTY_BANK_DRAFT,
  EMPTY_QUESTION_DRAFT,
  EXAM_TYPE_LABELS,
  FORMAT_LABELS,
  inputCls,
  LEVEL_LABELS,
  questionDraftToPayload,
  questionRowToDraft,
  RAG_JOB_STATE_META,
  STATUS_META,
  str,
  TIER_LABELS,
  TIER_OPTIONS,
  TIER_RANK,
  type BankDraft,
  type Mode,
  type QuestionDraft,
  type Row,
} from './qtnd/qtndTypes';

const labels: Record<Mode, string> = {
  banks: 'Ngân hàng câu hỏi',
  questions: 'Câu hỏi',
  matrices: 'Ma trận đề thi',
  rag: 'Tài liệu RAG',
};

const subtitles: Record<Mode, string> = {
  banks:
    'Quản lý danh mục ngân hàng đề theo môn học, phạm vi chủ đề và kế thừa động quyền truy cập.',
  questions:
    'Biên soạn câu hỏi chuẩn 3 dạng thức QĐ 764 (MathLive/KaTeX đầy đủ) và nhập hàng loạt từ tệp Excel / CSV.',
  matrices:
    'Thiết kế khuôn mẫu ma trận nhận thức chuẩn QĐ 764, tự động tính tổng điểm và sinh đề nháp từ kho câu hỏi.',
  rag: 'Quản lý kho tài liệu kiến thức nguồn, phê duyệt học liệu và lập chỉ mục phục vụ Trợ lý AI.',
};

const EMPTY_MATRIX: Row = {
  title: '',
  subjectId: 'TOAN',
  duration: 90,
  examType: 'thi_thu',
  passCents: 500,
  status: 'active',
  criteria: buildQd764MatrixCriteria('TOAN'),
};

const EMPTY_RAG: Row = {
  title: '',
  content: '',
  subjectId: '',
  topicId: '',
  source: '',
  license: '',
  grade: 12,
  accessTier: 'free',
  fileType: 'txt',
  filePath: '',
  fileName: '',
  sourceKind: 'manual',
  sourceLessonId: '',
  ragJobState: 'idle',
  status: 'draft',
};

export function QtndDomainPanel({
  section,
  onMutated,
  onExamGenerated,
  onOpenAiGenerateFromDoc,
}: {
  section: 'questions' | 'matrices' | 'rag';
  onMutated?: () => void;
  onExamGenerated?: (examId: string) => void;
  onOpenAiGenerateFromDoc?: (docId: string) => void;
}) {
  const { screenParams } = useApp();
  const [mode, setMode] = useState<Mode>(section === 'questions' ? 'banks' : section);
  const lastFocusedQuestionRef = useRef<string>('');

  // Server lists + pagination metadata
  const [bankRows, setBankRows] = useState<QtndBankRow[]>([]);
  const [questionRows, setQuestionRows] = useState<QtndQuestionRow[]>([]);
  const [otherRows, setOtherRows] = useState<Row[]>([]);
  const [allBanks, setAllBanks] = useState<QtndBankRow[]>([]);
  const [catalog, setCatalog] = useState<CmsCatalog | null>(null);

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const [revision, setRevision] = useState(0);

  // Server-side filters
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [bankFilter, setBankFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');

  // Editor state (strictly typed & separated from raw JSON!)
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [expectedVersion, setExpectedVersion] = useState<number | undefined>(undefined);
  const [selectedBankRow, setSelectedBankRow] = useState<QtndBankRow | null>(null);
  const [selectedQuestionRow, setSelectedQuestionRow] = useState<QtndQuestionRow | null>(null);

  const [bankDraft, setBankDraft] = useState<BankDraft>(EMPTY_BANK_DRAFT);
  const [questionDraft, setQuestionDraft] = useState<QuestionDraft>(EMPTY_QUESTION_DRAFT);
  const [otherDraft, setOtherDraft] = useState<Row>({});
  const [pendingRagFile, setPendingRagFile] = useState<File | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // Matrix generation
  const [generateTitle, setGenerateTitle] = useState('');
  const [generateTier, setGenerateTier] = useState<AccessTier>('free');
  const [generationToken, setGenerationToken] = useState('');

  // Feedback & conflict handling
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [versionConflict, setVersionConflict] = useState<{
    currentVersion?: number;
    message: string;
  } | null>(null);
  const [shortageItems, setShortageItems] = useState<Row[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [ragObsSummary, setRagObsSummary] = useState<AiObservabilitySummary | null>(null);

  const mathEditor = useMathEditor();

  // Debounce search input for smooth server-side filtering
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 260);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Load curriculum catalog (subjects & topics)
  useEffect(() => {
    let active = true;
    lessonCms
      .catalog()
      .then((c) => {
        if (active) setCatalog(c);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Load unfiltered banks for dropdowns
  useEffect(() => {
    if (section !== 'questions') return;
    let active = true;
    qtndApi
      .listBanks()
      .then((res) => {
        if (active && Array.isArray(res.items)) setAllBanks(res.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [section, mode, revision]);

  // Main data loader (server-side filters for banks & questions)
  useEffect(() => {
    const ctl = new AbortController();
    setBusy(true);
    setError('');

    const run = async () => {
      if (mode === 'banks') {
        const res = await qtndApi.listBanks(
          {
            subjectId: subjectFilter || undefined,
            tier: tierFilter || undefined,
            status: statusFilter || undefined,
            search: debouncedSearch || undefined,
          },
          ctl.signal,
        );
        if (!ctl.signal.aborted) {
          setBankRows(res.items ?? []);
          setTotalItems(res.total ?? res.items?.length ?? 0);
          setHasMore(false);
        }
      } else if (mode === 'questions') {
        const res = await qtndApi.listQuestions(
          {
            page,
            bank: bankFilter || undefined,
            subjectId: subjectFilter || undefined,
            topicId: topicFilter || undefined,
            format: formatFilter || undefined,
            level: levelFilter || undefined,
            tier: tierFilter || undefined,
            status: statusFilter || undefined,
            search: debouncedSearch || undefined,
          },
          ctl.signal,
        );
        if (!ctl.signal.aborted) {
          setQuestionRows(res.items ?? []);
          setHasMore(Boolean(res.hasMore));
          setTotalItems(res.total ?? res.items?.length ?? 0);
        }
      } else if (mode === 'matrices') {
        const res = await qtndApi.listMatrices(
          {
            subjectId: subjectFilter || undefined,
            status: statusFilter || undefined,
            q: debouncedSearch || undefined,
          },
          ctl.signal,
        );
        if (!ctl.signal.aborted) {
          setOtherRows((res.items ?? []) as unknown as Row[]);
          setTotalItems(res.items?.length ?? 0);
          setHasMore(false);
        }
      } else {
        const res = await aiApi.listRagDocuments({
          page,
          limit: 25,
          q: debouncedSearch || undefined,
          subjectId: subjectFilter || undefined,
          status: statusFilter || undefined,
        });
        if (!ctl.signal.aborted) {
          const items = (res.items ?? []) as unknown as Row[];
          setOtherRows(items);
          setTotalItems(res.total ?? items.length);
          setHasMore(Boolean(res.hasMore));
        }
      }
    };

    void run()
      .catch((err) => {
        if (!ctl.signal.aborted) setError(formatApiError(err));
      })
      .finally(() => {
        if (!ctl.signal.aborted) setBusy(false);
      });

    return () => ctl.abort();
  }, [
    mode,
    page,
    revision,
    debouncedSearch,
    statusFilter,
    subjectFilter,
    tierFilter,
    bankFilter,
    topicFilter,
    formatFilter,
    levelFilter,
  ]);

  // Tự động poll nhẹ mỗi 3s khi tab RAG có tài liệu đang chạy lập chỉ mục bất đồng bộ (`running`)
  const hasRunningRagJob =
    mode === 'rag' && otherRows.some((r) => str(r.rag_job_state) === 'running');
  useEffect(() => {
    if (!hasRunningRagJob) return;
    let active = true;
    const timer = window.setInterval(() => {
      void aiApi
        .listRagDocuments({
          page,
          limit: 25,
          q: debouncedSearch || undefined,
          subjectId: subjectFilter || undefined,
          status: statusFilter || undefined,
        })
        .then((res) => {
          if (!active) return;
          const items = (res.items ?? []) as unknown as Row[];
          setOtherRows(items);
          setTotalItems(res.total ?? items.length);
          setHasMore(Boolean(res.hasMore));
          if (selectedId) {
            const fresh = items.find((r) => str(r.ma_tai_lieu) === selectedId);
            if (fresh) {
              setOtherDraft((prev) => ({
                ...prev,
                ragJobState: str(fresh.rag_job_state) || prev.ragJobState,
                filePath: str(fresh.duong_dan_tep) || prev.filePath,
                fileName: str(fresh.ten_tep_goc) || prev.fileName,
              }));
            }
          }
        })
        .catch(() => {});
    }, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hasRunningRagJob, selectedId]);

  // Nạp thống kê Observability gọn & xử lý prefill từ Feedback Loop AI khi ở màn Quản lý RAG
  useEffect(() => {
    if (mode !== 'rag') return;
    let active = true;
    aiApi
      .getObservabilitySummary({ days: 7 })
      .then((res) => {
        if (active) setRagObsSummary(res);
      })
      .catch(() => {});

    try {
      const raw = window.sessionStorage.getItem(QTND_PREFILL_RAG_STORAGE_KEY);
      if (raw) {
        window.sessionStorage.removeItem(QTND_PREFILL_RAG_STORAGE_KEY);
        const parsed = JSON.parse(raw) as Partial<QtndRagPrefillPayload>;
        setSelectedId('');
        setExpectedVersion(undefined);
        setPendingRagFile(null);
        setOtherDraft({
          ...EMPTY_RAG,
          title: typeof parsed.title === 'string' ? parsed.title : '',
          subjectId: typeof parsed.subjectId === 'string' ? parsed.subjectId : '',
          topicId: typeof parsed.topicId === 'string' ? parsed.topicId : '',
          status: 'draft',
        });
        setEditorOpen(true);
        const detailHint = parsed.reportReason
          ? ` — Lý do báo sai: "${parsed.reportReason}"`
          : '';
        setNotice(
          `Đang tạo tài liệu bổ sung từ phản hồi AI #${parsed.messageId ?? ''}: "${parsed.question ?? ''}"${detailHint}. Hãy nhập nội dung hoặc tải tệp PDF/DOCX rồi duyệt & lập chỉ mục.`,
        );
      }
    } catch {
      // ignore invalid sessionStorage payload
    }

    return () => {
      active = false;
    };
  }, [mode, revision]);

  const act = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setError('');
    setVersionConflict(null);
    setShortageItems([]);
    setNotice(null);
    setBusy(true);
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'VERSION_CONFLICT') {
          const det = asObject(err.details);
          setVersionConflict({
            currentVersion:
              typeof det.currentVersion === 'number' ? det.currentVersion : undefined,
            message:
              'Bản ghi trên máy chủ đã được cập nhật bởi phiên làm việc khác. Hãy tải bản mới nhất trước khi lưu để tránh ghi đè.',
          });
          return undefined;
        }
        if (err.code === 'MATRIX_SHORTAGE' && err.details) {
          const det = asObject(err.details);
          if (Array.isArray(det.criteria)) {
            setShortageItems(det.criteria.map((x) => asObject(x)));
          }
        }
      }
      setError(formatApiError(err, err instanceof Error ? err.message : undefined));
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const resetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setStatusFilter('');
    setSubjectFilter('');
    setTierFilter('');
    setBankFilter('');
    setTopicFilter('');
    setFormatFilter('');
    setLevelFilter('');
    setPage(1);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setSelectedId('');
    setExpectedVersion(undefined);
    setSelectedBankRow(null);
    setSelectedQuestionRow(null);
    setPendingRagFile(null);
    setShowPreview(false);
    setVersionConflict(null);
    setGenerationToken('');
  };

  const selectMode = (nextMode: Mode, initialBankId?: string) => {
    setMode(nextMode);
    resetFilters();
    if (nextMode === 'questions' && initialBankId) {
      setBankFilter(initialBankId);
    }
    closeEditor();
    setError('');
    setNotice(null);
    setShortageItems([]);
  };

  // Open Create Form
  const startCreate = () => {
    setVersionConflict(null);
    setError('');
    setNotice(null);
    setSelectedId('');
    setExpectedVersion(undefined);
    setSelectedBankRow(null);
    setSelectedQuestionRow(null);
    setShowPreview(false);

    if (mode === 'banks') {
      setBankDraft({ ...EMPTY_BANK_DRAFT, subjectId: subjectFilter || '' });
    } else if (mode === 'questions') {
      const preferredBank =
        allBanks.find((b) => b.ma_ngan_hang === bankFilter && b.trang_thai === 'active') ||
        allBanks.find((b) => b.trang_thai === 'active') ||
        allBanks[0];
      setQuestionDraft({
        ...EMPTY_QUESTION_DRAFT,
        bankId: preferredBank?.ma_ngan_hang ?? '',
        topicId: preferredBank?.ma_chu_de ?? topicFilter ?? '',
        tier: preferredBank?.muc_truy_cap ?? 'free',
      });
    } else if (mode === 'matrices') {
      setOtherDraft({ ...EMPTY_MATRIX });
    } else {
      setPendingRagFile(null);
      setOtherDraft({ ...EMPTY_RAG, subjectId: subjectFilter || '' });
    }
    setEditorOpen(true);
  };

  // Open Edit Form (fetches latest version from server)
  const openEditById = (targetMode: Mode, id: string, ragFallback?: Row) =>
    void act(async () => {
      if (targetMode === 'banks') {
        const res = await qtndApi.getBank(id);
        setSelectedId(res.item.ma_ngan_hang);
        setSelectedBankRow(res.item);
        setExpectedVersion(Number(res.item.phien_ban));
        setBankDraft(bankRowToDraft(res.item));
        setEditorOpen(true);
      } else if (targetMode === 'questions') {
        const res = await qtndApi.getQuestion(id);
        setSelectedId(res.item.ma_cau_hoi);
        setSelectedQuestionRow(res.item);
        setExpectedVersion(Number(res.item.phien_ban));
        setQuestionDraft(questionRowToDraft(res.item));
        setShowPreview(false);
        setEditorOpen(true);
      } else if (targetMode === 'matrices') {
        const res = await qtndApi.getMatrix(id);
        setSelectedId(res.item.ma_khuon);
        setExpectedVersion(Number(res.item.phien_ban));
        setOtherDraft({
          title: res.item.ten_khuon,
          subjectId: res.item.ma_mon,
          duration: res.item.thoi_luong_phut,
          examType: res.item.loai_de,
          passCents: Math.round(Number(res.item.nguong_dat) * 100),
          status: res.item.trang_thai,
          criteria: (res.criteria ?? []).map((c) => ({
            topicId: c.ma_chu_de ?? null,
            format: c.dinh_dang_cau,
            level: c.muc_do,
            count: c.so_cau,
            pointCents: Math.round(Number(c.diem_moi_cau) * 100),
          })),
        });
        setGenerateTitle(`Đề thi — ${res.item.ten_khuon}`);
        setGenerationToken('');
        setEditorOpen(true);
      } else {
        let r: Row = ragFallback ?? {};
        try {
          const detailRes = await aiApi.getRagDocument(id);
          if (detailRes?.document) {
            r = detailRes.document as unknown as Row;
          }
        } catch {
          // Fallback to row metadata if detail call fails transiently
        }
        setSelectedId(id);
        setExpectedVersion(undefined);
        setPendingRagFile(null);
        setOtherDraft({
          id: r.ma_tai_lieu,
          title: r.ten_tai_lieu,
          content: r.noi_dung ?? r.noi_dung_excerpt ?? '',
          subjectId: r.ma_mon,
          topicId: r.ma_chu_de,
          grade: r.khoi_lop,
          accessTier: r.muc_truy_cap ?? 'free',
          source: r.nguon,
          license: r.giay_phep,
          fileType: r.loai_tep,
          filePath: r.duong_dan_tep,
          fileName: r.ten_tep_goc,
          sourceKind: r.nguon_loai ?? 'manual',
          sourceLessonId: r.ma_bai_giang_nguon,
          ragJobState: r.rag_job_state ?? 'idle',
          status: r.trang_thai,
        });
        setEditorOpen(true);
      }
    });

  // Deep-link từ màn Phản hồi: nạp trực tiếp câu hỏi theo ID qua API (độc lập với phân trang trang 1)
  useEffect(() => {
    const focusQid =
      typeof screenParams?.focusQuestionId === 'string'
        ? screenParams.focusQuestionId.trim()
        : '';
    if (section !== 'questions' || !focusQid || lastFocusedQuestionRef.current === focusQid) {
      return;
    }
    lastFocusedQuestionRef.current = focusQid;
    setMode('questions');
    setSearchTerm(focusQid);
    setPage(1);
    openEditById('questions', focusQid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, screenParams?.focusQuestionId]);

  // Save handlers
  const handleSaveBank = () =>
    void act(async () => {
      const payload = bankDraftToPayload(bankDraft, selectedId ? expectedVersion : undefined);
      const res = selectedId
        ? await qtndApi.updateBank(selectedId, payload)
        : await qtndApi.createBank(payload);
      setSelectedId(res.item.ma_ngan_hang);
      setSelectedBankRow(res.item);
      setExpectedVersion(Number(res.item.phien_ban));
      setBankDraft(bankRowToDraft(res.item));
      setNotice('Đã lưu ngân hàng câu hỏi trên máy chủ.');
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleToggleBankStatus = (row: QtndBankRow) =>
    void act(async () => {
      const nextStatus = row.trang_thai === 'active' ? 'archived' : 'active';
      const res = await qtndApi.updateBankStatus(row.ma_ngan_hang, {
        status: nextStatus,
        expectedVersion: Number(row.phien_ban),
      });
      if (selectedId === row.ma_ngan_hang) {
        setSelectedBankRow(res.item);
        setExpectedVersion(Number(res.item.phien_ban));
        setBankDraft(bankRowToDraft(res.item));
      }
      setNotice(
        nextStatus === 'archived'
          ? `Đã lưu trữ mềm ngân hàng ${row.ma_ngan_hang} (các câu hỏi bên trong được ẩn động khỏi học sinh).`
          : `Đã kích hoạt lại ngân hàng ${row.ma_ngan_hang}.`,
      );
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleSaveQuestion = () =>
    void act(async () => {
      const payload = questionDraftToPayload(
        questionDraft,
        selectedId ? expectedVersion : undefined,
      );
      const res = selectedId
        ? await qtndApi.updateQuestion(selectedId, payload)
        : await qtndApi.createQuestion(payload);
      setSelectedId(res.item.ma_cau_hoi);
      setSelectedQuestionRow(res.item);
      setExpectedVersion(Number(res.item.phien_ban));
      setQuestionDraft(questionRowToDraft(res.item));
      setNotice('Đã lưu câu hỏi trên máy chủ.');
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleQuickQuestionStatus = (row: QtndQuestionRow, nextStatus: QuestionStatus) =>
    void act(async () => {
      const res = await qtndApi.updateQuestionStatus(row.ma_cau_hoi, {
        status: nextStatus,
        expectedVersion: Number(row.phien_ban),
      });
      if (selectedId === row.ma_cau_hoi) {
        setSelectedQuestionRow(res.item);
        setExpectedVersion(Number(res.item.phien_ban));
        setQuestionDraft(questionRowToDraft(res.item));
      }
      setNotice(
        `Đã chuyển trạng thái câu hỏi ${row.ma_cau_hoi} sang "${STATUS_META[nextStatus]?.label ?? nextStatus}".`,
      );
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleCloneQuestion = (row: QtndQuestionRow, archiveOriginal: boolean) =>
    void act(async () => {
      const res = await qtndApi.cloneQuestion(row.ma_cau_hoi, {
        archiveOriginal,
        expectedVersion: Number(row.phien_ban),
      });
      setSelectedId(res.item.ma_cau_hoi);
      setSelectedQuestionRow(res.item);
      setExpectedVersion(Number(res.item.phien_ban));
      setQuestionDraft(questionRowToDraft(res.item));
      setShowPreview(false);
      setEditorOpen(true);
      setNotice(
        archiveOriginal
          ? `Đã nhân bản thành bản nháp mới (${res.item.ma_cau_hoi}) và lưu trữ câu gốc ${row.ma_cau_hoi}.`
          : `Đã nhân bản thành bản nháp mới (${res.item.ma_cau_hoi}).`,
      );
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleBulkImport = async (
    rows: unknown[],
    apply: boolean,
    allowPartial: boolean,
  ): Promise<QtndImportResponse | void> => {
    return act(async () => {
      const res = apply
        ? await qtndApi.importQuestions(rows, allowPartial)
        : await qtndApi.previewImportQuestions(rows, allowPartial);
      if (apply && !res.rolledBack && (res.importedCount ?? 0) > 0) {
        setRevision((v) => v + 1);
        onMutated?.();
      }
      return res;
    });
  };

  const handleSaveMatrixOrRag = () =>
    void act(async () => {
      if (mode === 'matrices') {
        const payload = {
          ...(otherDraft as unknown as QtndMatrixPayload),
          ...(selectedId ? { expectedVersion } : {}),
        };
        const res = selectedId
          ? await qtndApi.updateMatrix(selectedId, payload)
          : await qtndApi.createMatrix(payload);
        setSelectedId(res.item.ma_khuon);
        setExpectedVersion(Number(res.item.phien_ban));
        setGenerateTitle(`Đề thi — ${res.item.ten_khuon}`);
        setNotice('Đã lưu khuôn mẫu ma trận đề thi thành công.');
      } else {
        const res = await aiApi.saveRagDocument({
          id: str(otherDraft.id) || undefined,
          title: str(otherDraft.title),
          subjectId: str(otherDraft.subjectId) || undefined,
          topicId: str(otherDraft.topicId) || undefined,
          grade: Number(otherDraft.grade) || 12,
          accessTier: ((str(otherDraft.accessTier) || 'free') as AccessTier),
          source: str(otherDraft.source) || undefined,
          license: str(otherDraft.license) || undefined,
          content: str(otherDraft.content) || undefined,
          status: str(otherDraft.status) || 'draft',
        });
        const savedDocId = str(res.document?.ma_tai_lieu);
        setSelectedId(savedDocId);
        let finalDoc = res.document;
        let finalIdx = res.index;

        if (pendingRagFile && savedDocId) {
          const uploadRes = await aiApi.uploadRagDocumentFile(savedDocId, pendingRagFile);
          finalDoc = uploadRes.document;
          finalIdx = uploadRes.index;
          setPendingRagFile(null);
        }

        if (finalDoc) {
          setOtherDraft((prev) => ({
            ...prev,
            id: finalDoc.ma_tai_lieu,
            fileType: finalDoc.loai_tep ?? prev.fileType,
            filePath: finalDoc.duong_dan_tep ?? prev.filePath,
            fileName: finalDoc.ten_tep_goc ?? prev.fileName,
            ragJobState: finalDoc.rag_job_state ?? finalIdx?.rag_job_state ?? prev.ragJobState,
            accessTier: finalDoc.muc_truy_cap ?? prev.accessTier,
            status: finalDoc.trang_thai ?? prev.status,
          }));
        }

        setNotice(
          finalIdx?.queued
            ? 'Đã lưu tài liệu RAG và đưa vào hàng đợi lập chỉ mục bất đồng bộ.'
            : 'Đã lưu tài liệu tri thức RAG thành công.',
        );
      }
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleUploadRagFile = (file: File) =>
    void act(async () => {
      if (!selectedId) return;
      const res = await aiApi.uploadRagDocumentFile(selectedId, file);
      setOtherDraft((prev) => ({
        ...prev,
        fileType: res.document.loai_tep ?? res.file.loai_tep,
        filePath: res.document.duong_dan_tep ?? res.file.duong_dan_tep,
        fileName: res.document.ten_tep_goc ?? res.file.ten_tep_goc,
        ragJobState: res.document.rag_job_state ?? res.index?.rag_job_state ?? 'stale',
      }));
      if (res.index?.queued) {
        setNotice(`Đã tải lên "${res.file.ten_tep_goc}" và đưa vào hàng đợi lập chỉ mục.`);
      } else if (res.index?.warning) {
        setNotice(`Đã lưu tệp "${res.file.ten_tep_goc}". Lưu ý lập chỉ mục: ${res.index.warning}`);
      } else {
        setNotice(
          `Đã tải lên "${res.file.ten_tep_goc}" (${res.index?.so_doan ?? res.document.so_doan ?? 0} đoạn sẵn sàng).`,
        );
      }
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleQuickReindexRag = (docId: string) =>
    void act(async () => {
      const res = await aiApi.indexRagDocument(docId);
      if (selectedId === docId) {
        setOtherDraft((prev) => ({
          ...prev,
          ragJobState: res.rag_job_state ?? (res.queued ? 'running' : 'ready'),
        }));
      }
      setNotice(
        res.queued
          ? `Đã đưa tài liệu ${docId} vào hàng đợi lập chỉ mục bất đồng bộ.`
          : `Đã lập chỉ mục xong tài liệu ${docId} (${res.so_doan} đoạn nội dung sẵn sàng tra cứu).`,
      );
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleToggleMatrixStatus = (
    matrixId: string,
    currentStatus: string,
    currentVersion: number,
  ) =>
    void act(async () => {
      const nextStatus: 'active' | 'archived' =
        currentStatus === 'active' ? 'archived' : 'active';
      const res = await qtndApi.updateMatrixStatus(matrixId, {
        status: nextStatus,
        expectedVersion: currentVersion,
      });
      if (selectedId === matrixId) {
        setExpectedVersion(Number(res.item.phien_ban));
        setOtherDraft((prev) => ({ ...prev, status: res.item.trang_thai }));
      }
      setNotice(
        nextStatus === 'archived'
          ? `Đã lưu trữ khuôn mẫu ma trận "${res.item.ten_khuon}".`
          : `Đã khôi phục hoạt động khuôn mẫu ma trận "${res.item.ten_khuon}".`,
      );
      setRevision((v) => v + 1);
      onMutated?.();
    });

  const handleGenerateMatrix = () =>
    void act(async () => {
      if (!selectedId || expectedVersion === undefined) return;
      const token = generationToken || crypto.randomUUID();
      setGenerationToken(token);
      const res = await qtndApi.generateStrictExam(selectedId, {
        title: generateTitle,
        expectedVersion,
        requestId: token,
        tier: generateTier,
      });
      setGenerationToken('');
      setNotice(
        `Đã sinh đề thi nháp mới (${res.questionCount} câu hỏi). Bạn có thể xem chi tiết và xuất bản ở mục Quản lý Đề thi bên dưới.`,
      );
      setRevision((v) => v + 1);
      onExamGenerated?.(res.examId);
      onMutated?.();
    });

  const handleRagAction = (action: 'approved' | 'draft' | 'revoked' | 'archived' | 'index') =>
    void act(async () => {
      if (!selectedId) return;
      if (action === 'index') {
        const res = await aiApi.indexRagDocument(selectedId);
        setOtherDraft((prev) => ({
          ...prev,
          ragJobState: res.rag_job_state ?? (res.queued ? 'running' : 'ready'),
        }));
        setNotice(
          res.queued
            ? 'Đã đưa tài liệu vào hàng đợi lập chỉ mục bất đồng bộ.'
            : `Đã lập chỉ mục xong tài liệu (${res.so_doan} đoạn nội dung sẵn sàng tra cứu).`,
        );
      } else {
        const res = await aiApi.updateRagStatus(selectedId, action);
        setOtherDraft((prev) => ({
          ...prev,
          status: res.document.trang_thai,
          ragJobState: res.document.rag_job_state ?? prev.ragJobState,
        }));
        setNotice(
          `Đã cập nhật trạng thái tài liệu sang "${STATUS_META[action]?.label ?? action}".`,
        );
      }
      setRevision((v) => v + 1);
      onMutated?.();
    });

  // Lookup helpers
  const subjectMap = new Map(
    (catalog?.subjects ?? []).map((s) => [s.ma_mon.toLowerCase(), s.ten_mon]),
  );
  const topicMap = new Map((catalog?.topics ?? []).map((t) => [t.ma_chu_de, t.ten_chu_de]));
  const resolveSubjectName = (code: unknown) => {
    const c = str(code);
    return c ? subjectMap.get(c.toLowerCase()) || c : '—';
  };
  const resolveTopicName = (code: unknown) => {
    const c = str(code);
    return c ? topicMap.get(c) || c : 'Toàn bộ môn';
  };

  // Filtered topics for question toolbar
  const filterTopics = (catalog?.topics ?? []).filter((t) => {
    if (subjectFilter && t.ma_mon !== subjectFilter) return false;
    if (bankFilter) {
      const b = allBanks.find((x) => x.ma_ngan_hang === bankFilter);
      if (b?.ma_mon && t.ma_mon !== b.ma_mon) return false;
      if (b?.ma_chu_de && t.ma_chu_de !== b.ma_chu_de) return false;
    }
    return true;
  });

  // Client-side filter fallback for rag (banks, questions & matrices are server-filtered)
  const filteredOtherRows = otherRows.filter((r) => {
    const st = str(r.trang_thai);
    if (statusFilter && st !== statusFilter) return false;
    if (subjectFilter && str(r.ma_mon) !== subjectFilter) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    const idKey = mode === 'matrices' ? 'ma_khuon' : 'ma_tai_lieu';
    const titleKey = mode === 'matrices' ? 'ten_khuon' : 'ten_tai_lieu';
    return str(r[titleKey]).toLowerCase().includes(q) || str(r[idKey]).toLowerCase().includes(q);
  });

  const totalPages = Math.max(1, Math.ceil(totalItems / 50));

  return (
    <section aria-label={labels[mode]} className="qtnd-card p-5 sm:p-6 space-y-5 text-slate-200">
      {/* Top Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-white">{labels[mode]}</h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{subtitles[mode]}</p>
        </div>

        {mode === 'rag' && ragObsSummary && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-200">
              7 ngày: <strong>{ragObsSummary.totals.queries}</strong> truy vấn
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
              Grounded: <strong>{(ragObsSummary.totals.groundedRate * 100).toFixed(1)}%</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300">
              Tier 2/3 &amp; IDK: <strong>{(ragObsSummary.totals.fallbackOrIdkRate * 100).toFixed(1)}%</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300">
              Báo sai chờ xử lý: <strong>{ragObsSummary.feedback.openIssues}</strong>
            </span>
          </div>
        )}

        {section === 'questions' && (
          <div className="flex flex-wrap items-center gap-2">
            {(['banks', 'questions'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={mode === m ? btnPrimary : btnSecondary}
                disabled={busy}
                aria-pressed={mode === m}
                onClick={() => selectMode(m)}
              >
                {labels[m]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Action & Server-side Filter Toolbar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={`Tìm nhanh ${labels[mode].toLowerCase()}…`}
                aria-label={`Tìm nhanh ${labels[mode]}`}
                className={`${inputCls} qtnd-input-search pl-9`}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc trạng thái bản ghi"
              className="qtnd-input"
            >
              <option value="">Tất cả trạng thái</option>
              {mode === 'banks' || mode === 'matrices' ? (
                <>
                  <option value="active">Đang hoạt động</option>
                  <option value="archived">Lưu trữ</option>
                </>
              ) : mode === 'rag' ? (
                <>
                  <option value="approved">Đã duyệt</option>
                  <option value="draft">Bản nháp</option>
                  <option value="processing">Đang xử lý</option>
                  <option value="revoked">Đã thu hồi</option>
                  <option value="archived">Lưu trữ</option>
                </>
              ) : (
                <>
                  <option value="published">Đã xuất bản</option>
                  <option value="draft">Bản nháp</option>
                  <option value="archived">Lưu trữ</option>
                </>
              )}
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setTopicFilter('');
                setPage(1);
              }}
              aria-label="Lọc theo môn học"
              className="qtnd-input"
            >
              <option value="">Tất cả môn học</option>
              {(catalog?.subjects ?? []).map((s) => (
                <option key={s.ma_mon} value={s.ma_mon}>
                  {s.ten_mon}
                </option>
              ))}
            </select>

            {(mode === 'banks' || mode === 'questions') && (
              <select
                value={tierFilter}
                onChange={(e) => {
                  setTierFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Lọc theo gói truy cập"
                className="qtnd-input"
              >
                <option value="">Tất cả gói truy cập</option>
                {TIER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`${btnPrimary} inline-flex items-center gap-1.5`}
              disabled={busy}
              onClick={startCreate}
            >
              <Plus className="w-4 h-4" />
              <span>Tạo mới</span>
            </button>

            <button
              type="button"
              className={`${btnSecondary} inline-flex items-center gap-1.5`}
              disabled={busy}
              onClick={() => setRevision((v) => v + 1)}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Tải lại</span>
            </button>
          </div>
        </div>

        {/* Extra Question Filters Row */}
        {mode === 'questions' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <select
              value={bankFilter}
              onChange={(e) => {
                setBankFilter(e.target.value);
                setTopicFilter('');
                setPage(1);
              }}
              aria-label="Lọc theo ngân hàng câu hỏi"
              className="qtnd-input max-w-xs"
            >
              <option value="">Tất cả ngân hàng</option>
              {allBanks.map((b) => (
                <option key={b.ma_ngan_hang} value={b.ma_ngan_hang}>
                  {b.ten_ngan_hang} ({b.ma_ngan_hang})
                </option>
              ))}
            </select>

            <select
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo chủ đề"
              className="qtnd-input max-w-xs"
            >
              <option value="">Tất cả chủ đề</option>
              {filterTopics.map((t) => (
                <option key={t.ma_chu_de} value={t.ma_chu_de}>
                  {t.ten_chu_de}
                </option>
              ))}
            </select>

            <select
              value={formatFilter}
              onChange={(e) => {
                setFormatFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo dạng thức"
              className="qtnd-input"
            >
              <option value="">Tất cả dạng thức</option>
              <option value="nhieu_lua_chon">Phần I · Nhiều lựa chọn</option>
              <option value="dung_sai">Phần II · Đúng / Sai</option>
              <option value="tra_loi_ngan">Phần III · Trả lời ngắn</option>
            </select>

            <select
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo mức độ"
              className="qtnd-input"
            >
              <option value="">Tất cả mức độ</option>
              <option value="biet">Nhận biết</option>
              <option value="hieu">Thông hiểu</option>
              <option value="van_dung">Vận dụng</option>
            </select>

            {(bankFilter || subjectFilter || topicFilter || formatFilter || levelFilter || tierFilter || statusFilter || searchTerm) && (
              <button type="button" className={btnSecondary} onClick={resetFilters}>
                Xóa bộ lọc
              </button>
            )}
          </div>
        )}
      </div>

      {/* Busy, Version Conflict, Error, & Success Alerts */}
      {busy && (
        <p role="status" className="text-sm text-cyan-300">
          Đang đồng bộ dữ liệu…
        </p>
      )}

      {versionConflict && (
        <div
          role="alert"
          className="rounded-xl bg-amber-500/15 border border-amber-500/45 p-3.5 text-sm text-amber-100 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-amber-200">
                Dữ liệu đã được cập nhật từ phiên làm việc khác
                {versionConflict.currentVersion !== undefined
                  ? ` (lần cập nhật #${versionConflict.currentVersion})`
                  : ''}
              </div>
              <p className="text-xs text-amber-200/90 mt-0.5">{versionConflict.message}</p>
            </div>
          </div>
          {selectedId && (
            <button
              type="button"
              className={`${btnPrimary} inline-flex items-center gap-1.5`}
              onClick={() => openEditById(mode, selectedId)}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Tải bản mới nhất từ máy chủ</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3.5 text-sm text-rose-200 space-y-2"
        >
          <div className="flex items-start gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>

          {shortageItems.length > 0 && (
            <div className="overflow-x-auto pt-2">
              <div className="text-xs font-semibold text-amber-300 mb-1.5">
                Chi tiết tiêu chí thiếu câu hỏi đã xuất bản trong ngân hàng:
              </div>
              <table className="qtnd-table text-xs">
                <thead>
                  <tr>
                    <th>Chủ đề</th>
                    <th>Dạng câu</th>
                    <th>Mức độ</th>
                    <th>Cần lấy</th>
                    <th>Hiện có</th>
                  </tr>
                </thead>
                <tbody>
                  {shortageItems.map((sh, idx) => (
                    <tr key={idx}>
                      <td>{resolveTopicName(sh.topicId)}</td>
                      <td>{FORMAT_LABELS[str(sh.format)] || str(sh.format)}</td>
                      <td>{LEVEL_LABELS[str(sh.level)] || str(sh.level)}</td>
                      <td className="font-bold text-white">{String(sh.required ?? 0)}</td>
                      <td className="font-bold text-rose-300">{String(sh.available ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-4 py-2.5 text-sm text-emerald-200 flex items-center gap-2 font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* DATA TABLE: BANKS */}
      {mode === 'banks' && (
        <>
          {!busy && bankRows.length === 0 ? (
            <div className="py-8 text-center qtnd-subsurface">
              <p className="text-sm text-slate-400">Không có ngân hàng câu hỏi phù hợp.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-96 overflow-y-auto">
              <table className="qtnd-table">
                <thead>
                  <tr>
                    <th>Ngân hàng câu hỏi</th>
                    <th>Phân loại &amp; Gói</th>
                    <th>Số câu hỏi</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {bankRows.map((b) => {
                    const stMeta = STATUS_META[b.trang_thai] ?? STATUS_META.active;
                    const qTotal = Number(b.question_count ?? 0);
                    const qPub = Number(b.published_count ?? 0);
                    const qDraft = Number(b.draft_count ?? 0);
                    return (
                      <tr
                        key={b.ma_ngan_hang}
                        className={selectedId === b.ma_ngan_hang ? 'bg-emerald-500/10' : undefined}
                      >
                        <td className="max-w-md">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditById('banks', b.ma_ngan_hang)}
                            className="text-left group cursor-pointer max-w-full"
                          >
                            <div className="font-semibold text-white group-hover:text-emerald-300 transition line-clamp-2">
                              {b.ten_ngan_hang}
                            </div>
                            <div className="text-xs text-slate-500 font-mono mt-0.5">
                              {b.ma_ngan_hang} · v{b.phien_ban}
                            </div>
                          </button>
                        </td>
                        <td className="text-xs">
                          <div className="font-medium text-slate-200">
                            {resolveSubjectName(b.ma_mon)}
                          </div>
                          <div className="text-slate-400">
                            {resolveTopicName(b.ma_chu_de)} ·{' '}
                            <span
                              className={`font-semibold ${
                                b.muc_truy_cap === 'vip' ? 'text-amber-300' : 'text-cyan-300'
                              }`}
                            >
                              {TIER_LABELS[b.muc_truy_cap] || b.muc_truy_cap}
                            </span>
                          </div>
                        </td>
                        <td className="text-xs whitespace-nowrap">
                          <div className="font-bold text-white">{qTotal} câu</div>
                          <div className="text-slate-400">
                            {qPub} xuất bản · {qDraft} nháp
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${stMeta.cls}`}
                          >
                            {stMeta.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => selectMode('questions', b.ma_ngan_hang)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Xem câu hỏi ({qTotal})</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              title={b.trang_thai === 'active' ? 'Lưu trữ mềm ngân hàng' : 'Kích hoạt lại ngân hàng'}
                              onClick={() => handleToggleBankStatus(b)}
                              className="p-1.5 rounded-lg border border-slate-700 hover:border-amber-500/60 text-slate-300 hover:text-amber-300 cursor-pointer"
                            >
                              {b.trang_thai === 'active' ? (
                                <Archive className="w-3.5 h-3.5" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* DATA TABLE: QUESTIONS */}
      {mode === 'questions' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div>
              Hiển thị <strong className="text-white">{questionRows.length}</strong> / Tổng{' '}
              <strong className="text-emerald-300">{totalItems}</strong> câu hỏi · Trang{' '}
              <strong className="text-white">
                {page}/{totalPages}
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={btnSecondary}
                disabled={busy || page <= 1}
                onClick={() => setPage((v) => Math.max(1, v - 1))}
              >
                Trang trước
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={busy || !hasMore}
                onClick={() => setPage((v) => v + 1)}
              >
                Trang sau
              </button>
            </div>
          </div>

          {!busy && questionRows.length === 0 ? (
            <div className="py-8 text-center qtnd-subsurface">
              <p className="text-sm text-slate-400">Không có câu hỏi nào khớp bộ lọc hiện tại.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-96 overflow-y-auto">
              <table className="qtnd-table">
                <thead>
                  <tr>
                    <th>Câu hỏi</th>
                    <th>Phân loại &amp; Quyền hiệu lực</th>
                    <th>Dạng thức &amp; Mức độ</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {questionRows.map((q) => {
                    const stMeta = STATUS_META[q.trang_thai] ?? STATUS_META.draft;
                    const effTier = q.effective_tier ?? q.muc_truy_cap;
                    const elevatedByBank =
                      Boolean(q.bank_tier) && TIER_RANK[effTier] > TIER_RANK[q.muc_truy_cap];
                    const hiddenByBank = Boolean(q.is_hidden_by_bank);

                    return (
                      <tr
                        key={q.ma_cau_hoi}
                        className={selectedId === q.ma_cau_hoi ? 'bg-emerald-500/10' : undefined}
                      >
                        <td className="max-w-md">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditById('questions', q.ma_cau_hoi)}
                            className="text-left group cursor-pointer max-w-full"
                          >
                            <div className="font-semibold text-white group-hover:text-emerald-300 transition line-clamp-2 break-words">
                              <RichLessonContent content={q.noi_dung} mode="inline" />
                            </div>
                            <div className="text-xs text-slate-500 font-mono mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>
                                {q.ma_cau_hoi} · v{q.phien_ban}
                              </span>
                              {q.in_use && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 text-[10px]">
                                  <Lock className="w-2.5 h-2.5" />
                                  Đang tham chiếu
                                </span>
                              )}
                            </div>
                          </button>
                        </td>

                        <td className="text-xs space-y-1">
                          <div className="font-medium text-slate-200">
                            {q.ten_chu_de || resolveTopicName(q.ma_chu_de)}
                          </div>
                          <div className="text-slate-400 font-mono">
                            {q.ma_ngan_hang || '—'} ·{' '}
                            <span className="uppercase">{q.muc_truy_cap}</span>
                          </div>
                          {elevatedByBank && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35 text-[11px] font-semibold">
                              <ShieldAlert className="w-3 h-3" />
                              <span>Hiệu lực: {effTier.toUpperCase()} theo Ngân hàng</span>
                            </div>
                          )}
                          {hiddenByBank && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/35 text-[11px] font-semibold">
                              <ShieldAlert className="w-3 h-3" />
                              <span>Đang ẩn do Ngân hàng lưu trữ</span>
                            </div>
                          )}
                        </td>

                        <td className="text-xs">
                          <div className="text-slate-200 font-medium">
                            {FORMAT_LABELS[q.dinh_dang_cau] || q.dinh_dang_cau}
                          </div>
                          <div className="text-slate-400">
                            {LEVEL_LABELS[q.muc_do] || q.muc_do}
                          </div>
                        </td>

                        <td className="whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${stMeta.cls}`}
                          >
                            {stMeta.label}
                          </span>
                        </td>

                        <td className="whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            {q.trang_thai !== 'archived' ? (
                              <button
                                type="button"
                                disabled={busy}
                                title="Lưu trữ câu hỏi"
                                onClick={() => handleQuickQuestionStatus(q, 'archived')}
                                className="p-1.5 rounded-lg border border-slate-700 hover:border-amber-500/60 text-slate-300 hover:text-amber-300 cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                title="Khôi phục xuất bản"
                                onClick={() => handleQuickQuestionStatus(q, 'published')}
                                className="p-1.5 rounded-lg border border-slate-700 hover:border-emerald-500/60 text-slate-300 hover:text-emerald-300 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              title="Nhân bản thành bản nháp mới"
                              onClick={() => handleCloneQuestion(q, false)}
                              className="p-1.5 rounded-lg border border-slate-700 hover:border-cyan-500/60 text-slate-300 hover:text-cyan-300 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* DATA TABLE: MATRICES / RAG */}
      {(mode === 'matrices' || mode === 'rag') && (
        <>
          {!busy && filteredOtherRows.length === 0 ? (
            <div className="py-8 text-center qtnd-subsurface">
              <p className="text-sm text-slate-400">Không có bản ghi.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-96 overflow-y-auto">
              <table className="qtnd-table">
                <thead>
                  <tr>
                    <th>{labels[mode]}</th>
                    <th>Phân loại</th>
                    <th>{mode === 'matrices' ? 'Cấu hình đề' : 'Lập chỉ mục AI'}</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOtherRows.map((r) => {
                    const rowId = str(r[mode === 'matrices' ? 'ma_khuon' : 'ma_tai_lieu']);
                    const rowTitle = str(r[mode === 'matrices' ? 'ten_khuon' : 'ten_tai_lieu']);
                    const rowStatus = str(r.trang_thai);
                    const rowVersion = Number(r.phien_ban ?? 1);
                    const stMeta = STATUS_META[rowStatus] ?? STATUS_META.draft;
                    const ragState = str(r.rag_job_state) || 'idle';
                    const ragJobMeta = RAG_JOB_STATE_META[ragState] ?? RAG_JOB_STATE_META.idle;
                    const isLessonSyncedRow = mode === 'rag' && str(r.nguon_loai) === 'lesson_sync';
                    const rowTier = str(r.muc_truy_cap) || 'free';
                    const rowFileName = str(r.ten_tep_goc) || str(r.duong_dan_tep);
                    return (
                      <tr
                        key={rowId}
                        className={selectedId === rowId ? 'bg-emerald-500/10' : undefined}
                      >
                        <td className="max-w-md">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditById(mode, rowId, r)}
                            className="text-left group cursor-pointer max-w-full"
                          >
                            <div className="font-semibold text-white group-hover:text-emerald-300 transition line-clamp-2">
                              {rowTitle || rowId}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                              {mode === 'matrices' ? (
                                <span>
                                  {Number(r.tong_so_cau ?? 0)} câu · {Number(r.so_de_da_sinh ?? 0)} đề đã sinh
                                </span>
                              ) : (
                                <>
                                  {isLessonSyncedRow ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-200 border border-indigo-400/35 text-[10px] font-semibold">
                                      <BookMarked className="w-2.5 h-2.5" />
                                      <span>Bài giảng đồng bộ</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300 text-[10px] font-medium">
                                      QTND nạp tay
                                    </span>
                                  )}
                                  {rowFileName && (
                                    <span className="inline-flex items-center gap-1 text-[11px] text-cyan-300 truncate max-w-[190px]">
                                      <FileText className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{rowFileName}</span>
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </button>
                        </td>
                        <td className="text-xs">
                          <div className="font-medium text-slate-200">
                            {resolveSubjectName(r.ma_mon)}
                            {mode === 'rag' && r.khoi_lop ? ` · Lớp ${String(r.khoi_lop)}` : ''}
                          </div>
                          <div className="text-slate-400">
                            {mode === 'matrices' ? (
                              EXAM_TYPE_LABELS[str(r.loai_de)] || str(r.loai_de)
                            ) : (
                              <>
                                {r.ma_chu_de ? `${resolveTopicName(r.ma_chu_de)} · ` : ''}
                                <span
                                  className={`font-semibold uppercase ${
                                    rowTier === 'vip' ? 'text-amber-300' : 'text-cyan-300'
                                  }`}
                                >
                                  {rowTier}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="text-xs">
                          {mode === 'matrices' ? (
                            <>
                              <div className="text-slate-200 font-medium">
                                {String(r.thoi_luong_phut ?? 50)} phút · Thang{' '}
                                {str(r.thang_diem) || '10.00'}đ
                              </div>
                              <div className="text-slate-400">
                                Điểm đạt: {str(r.nguong_dat) || '5.00'}đ
                              </div>
                            </>
                          ) : (
                            <div className="space-y-1">
                              <div className="text-slate-200 font-medium">
                                {String(r.so_doan ?? 0)} đoạn
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ragJobMeta.cls}`}
                              >
                                {ragState === 'running' && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                <span>{ragJobMeta.label}</span>
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${stMeta.cls}`}
                          >
                            {stMeta.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-right">
                          {mode === 'matrices' ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEditById('matrices', rowId, r)}
                                className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-emerald-500/60 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Sửa</span>
                              </button>
                              {rowStatus === 'active' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => openEditById('matrices', rowId, r)}
                                  className="px-2.5 py-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                                  title="Mở ma trận để sinh đề nháp mới"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>Sinh đề</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleToggleMatrixStatus(rowId, rowStatus, rowVersion)}
                                className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-amber-500/50 text-xs font-semibold text-slate-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                {rowStatus === 'active' ? (
                                  <>
                                    <Archive className="w-3 h-3" />
                                    <span>Lưu trữ</span>
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Khôi phục</span>
                                  </>
                                )}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEditById('rag', rowId, r)}
                                className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-emerald-500/60 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                title={
                                  isLessonSyncedRow
                                    ? 'Xem chi tiết (chỉnh sửa tại Quản lý Bài giảng)'
                                    : 'Chỉnh sửa tài liệu RAG'
                                }
                              >
                                {isLessonSyncedRow ? (
                                  <>
                                    <Eye className="w-3 h-3 text-indigo-300" />
                                    <span>Xem</span>
                                  </>
                                ) : (
                                  <>
                                    <Pencil className="w-3 h-3" />
                                    <span>Sửa</span>
                                  </>
                                )}
                              </button>
                              {rowStatus !== 'revoked' && rowStatus !== 'archived' && (
                                <button
                                  type="button"
                                  disabled={busy || ragState === 'running'}
                                  onClick={() => handleQuickReindexRag(rowId)}
                                  className="px-2.5 py-1 rounded-md border border-emerald-500/40 bg-emerald-600/15 hover:bg-emerald-600/30 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                                  title="Lập chỉ mục lại tài liệu RAG"
                                >
                                  <RefreshCw
                                    className={`w-3 h-3 ${ragState === 'running' ? 'animate-spin' : ''}`}
                                  />
                                  <span>Chỉ mục</span>
                                </button>
                              )}
                              {rowStatus === 'approved' && onOpenAiGenerateFromDoc && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => onOpenAiGenerateFromDoc(rowId)}
                                  className="px-2.5 py-1 rounded-md bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-xs font-semibold text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>Sinh câu AI</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* MODULAR VISUAL FORMS */}
      {editorOpen && mode === 'banks' && (
        <QtndBankForm
          selectedId={selectedId}
          selectedRow={selectedBankRow}
          expectedVersion={expectedVersion}
          draft={bankDraft}
          catalog={catalog}
          busy={busy}
          onChange={setBankDraft}
          onSave={handleSaveBank}
          onClose={closeEditor}
        />
      )}

      {editorOpen && mode === 'questions' && (
        <QtndQuestionForm
          selectedId={selectedId}
          selectedRow={selectedQuestionRow}
          expectedVersion={expectedVersion}
          draft={questionDraft}
          allBanks={allBanks}
          catalog={catalog}
          busy={busy}
          showPreview={showPreview}
          onTogglePreview={() => setShowPreview((v) => !v)}
          onChange={setQuestionDraft}
          onOpenMath={mathEditor.openForTextarea}
          onSave={handleSaveQuestion}
          onQuickStatus={(st) => {
            if (selectedQuestionRow) handleQuickQuestionStatus(selectedQuestionRow, st);
          }}
          onClone={(archiveOrig) => {
            if (selectedQuestionRow) handleCloneQuestion(selectedQuestionRow, archiveOrig);
          }}
          onClose={closeEditor}
        />
      )}

      {editorOpen && (mode === 'matrices' || mode === 'rag') && (
        <QtndMatrixRagForm
          mode={mode}
          selectedId={selectedId}
          draft={otherDraft}
          expectedVersion={expectedVersion}
          catalog={catalog}
          busy={busy}
          generateTitle={generateTitle}
          generateTier={generateTier}
          onGenerateTitleChange={setGenerateTitle}
          onGenerateTierChange={setGenerateTier}
          onResetToken={() => setGenerationToken('')}
          onChange={setOtherDraft}
          onSave={handleSaveMatrixOrRag}
          onToggleMatrixStatus={
            mode === 'matrices' && selectedId && expectedVersion !== undefined
              ? () => handleToggleMatrixStatus(selectedId, str(otherDraft.status) || 'active', expectedVersion)
              : undefined
          }
          onGenerate={handleGenerateMatrix}
          onRagAction={handleRagAction}
          pendingRagFile={pendingRagFile}
          onPendingRagFileChange={setPendingRagFile}
          onUploadRagFile={handleUploadRagFile}
          onOpenAiGenerateFromDoc={onOpenAiGenerateFromDoc}
          onClose={closeEditor}
        />
      )}

      {/* BULK IMPORT PANEL */}
      {mode === 'questions' && (
        <QtndBulkImportPanel
          allBanks={allBanks}
          catalog={catalog}
          activeBankFilter={bankFilter}
          busy={busy}
          onRunImport={handleBulkImport}
        />
      )}

      <MathEditorDialog {...mathEditor.dialogProps} />
    </section>
  );
}
