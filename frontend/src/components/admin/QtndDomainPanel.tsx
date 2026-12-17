import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Eye,
  Trash2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Search,
  Code2,
} from 'lucide-react';
import { ApiError, formatApiError, request } from '../../services/http/apiClient';
import { lessonCms, type CmsCatalog } from '../../services/lessonCmsApi';
import { RichLessonContent } from '../common/RichLessonContent';
import { MathEditorDialog } from '../math-editor/MathEditorDialog';
import { useMathEditor } from '../math-editor/useMathEditor';

type Row = Record<string, unknown>;
type Mode = 'banks' | 'questions' | 'matrices' | 'rag';

const endpoints: Record<Mode, string> = {
  banks: '/api/cms/qtnd/banks',
  questions: '/api/cms/qtnd/questions',
  matrices: '/api/cms/qtnd/matrices',
  rag: '/api/ai/rag/documents',
};

const labels: Record<Mode, string> = {
  banks: 'Ngân hàng câu hỏi',
  questions: 'Câu hỏi',
  matrices: 'Ma trận đề thi',
  rag: 'Tài liệu RAG',
};

const subtitles: Record<Mode, string> = {
  banks: 'Quản lý danh mục ngân hàng đề theo môn học, chủ đề và phân tầng quyền truy cập.',
  questions: 'Biên soạn câu hỏi chuẩn 3 dạng thức QĐ 764 (hỗ trợ công thức MathLive/KaTeX) và nhập liệu hàng loạt.',
  matrices: 'Thiết kế khuôn mẫu ma trận nhận thức, tự động tính thang điểm và sinh đề nháp nghiêm ngặt.',
  rag: 'Quản lý kho văn bản tri thức nguồn, kiểm duyệt bản quyền và lập chỉ mục vector cho Trợ lý AI.',
};

const identificator: Record<Mode, string> = {
  banks: 'ma_ngan_hang',
  questions: 'ma_cau_hoi',
  matrices: 'ma_khuon',
  rag: 'ma_tai_lieu',
};

const titleField: Record<Mode, string> = {
  banks: 'ten_ngan_hang',
  questions: 'noi_dung',
  matrices: 'ten_khuon',
  rag: 'ten_tai_lieu',
};

const empty: Record<Mode, Row> = {
  banks: { title: '', subjectId: '', topicId: null, tier: 'free', status: 'active' },
  questions: {
    bankId: '',
    topicId: '',
    content: '',
    format: 'nhieu_lua_chon',
    level: 'biet',
    options: ['', '', '', ''],
    answer: 0,
    explanation: '',
    tier: 'free',
    status: 'draft',
    tags: [],
  },
  matrices: {
    title: '',
    subjectId: '',
    duration: 45,
    examType: 'thi_thu',
    passCents: 500,
    status: 'active',
    criteria: [
      { topicId: null, format: 'nhieu_lua_chon', level: 'biet', count: 1, pointCents: 25 },
    ],
  },
  rag: {
    title: '',
    content: '',
    source: '',
    license: '',
    grade: 12,
    fileType: 'txt',
    status: 'draft',
  },
};

const FORMAT_LABELS: Record<string, string> = {
  nhieu_lua_chon: 'Phần I · Nhiều lựa chọn',
  dung_sai: 'Phần II · Đúng / Sai 4 ý',
  tra_loi_ngan: 'Phần III · Trả lời ngắn',
};

const LEVEL_LABELS: Record<string, string> = {
  biet: 'Nhận biết',
  hieu: 'Thông hiểu',
  van_dung: 'Vận dụng',
};

const EXAM_TYPE_LABELS: Record<string, string> = {
  thi_thu: 'Đề thi thử THPT',
  luyen_de: 'Đề luyện tập',
  chuyen_de: 'Đề theo chuyên đề',
  kiem_tra_dau_vao: 'Kiểm tra đầu vào',
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
  active: { label: 'Đang hoạt động', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  published: { label: 'Đã xuất bản', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  approved: { label: 'Đã duyệt (AI RAG)', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  draft: { label: 'Bản nháp', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  processing: { label: 'Đang lập chỉ mục', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
  revoked: { label: 'Đã thu hồi', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  archived: { label: 'Lưu trữ', cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
};

const pretty = (value: unknown) => JSON.stringify(value, null, 2);
const str = (value: unknown) => (typeof value === 'string' ? value : '');
const object = (v: unknown): Row =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : {};

const inputCls = 'qtnd-input w-full';
const btnSecondary =
  'rounded-lg border border-slate-700 bg-[#0b1120] hover:border-emerald-500/60 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer';
const btnPrimary =
  'rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-bold text-white disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer';

function fromRow(mode: Mode, r: Row, criteria: Row[] = []): Row {
  const expectedVersion = Number(r.phien_ban);
  if (mode === 'banks') {
    return {
      title: r.ten_ngan_hang,
      subjectId: r.ma_mon,
      topicId: r.ma_chu_de,
      tier: r.muc_truy_cap,
      status: r.trang_thai,
      expectedVersion,
    };
  }
  if (mode === 'matrices') {
    return {
      title: r.ten_khuon,
      subjectId: r.ma_mon,
      duration: r.thoi_luong_phut,
      examType: r.loai_de,
      passCents: Math.round(Number(r.nguong_dat) * 100),
      status: r.trang_thai,
      expectedVersion,
      criteria: criteria.map((c) => ({
        topicId: c.ma_chu_de,
        format: c.dinh_dang_cau,
        level: c.muc_do,
        count: c.so_cau,
        pointCents: Math.round(Number(c.diem_moi_cau) * 100),
      })),
    };
  }
  if (mode === 'rag') {
    return {
      id: r.ma_tai_lieu,
      title: r.ten_tai_lieu,
      content: r.noi_dung,
      subjectId: r.ma_mon,
      topicId: r.ma_chu_de,
      grade: r.khoi_lop,
      source: r.nguon,
      license: r.giay_phep,
      fileType: r.loai_tep,
      status: r.trang_thai,
    };
  }
  const p = object(r.du_lieu_cau_hoi);
  const a = object(r.dap_an_dung);
  const fmt = r.dinh_dang_cau;
  const options =
    fmt === 'dung_sai'
      ? Array.isArray(p.menh_de)
        ? p.menh_de.map((v) => object(v).text)
        : undefined
      : p.phuong_an;
  const answer =
    fmt === 'dung_sai'
      ? ['a', 'b', 'c', 'd'].map((k) => Boolean(object(a.menh_de)[k]))
      : fmt === 'tra_loi_ngan'
        ? (a.gia_tri ?? a.shortAnswerKey ?? a.dap_an ?? '')
        : (a.index ?? a.correctOptionIndex ?? 0);
  return {
    bankId: r.ma_ngan_hang,
    topicId: r.ma_chu_de,
    content: r.noi_dung,
    format: fmt,
    level: r.muc_do,
    options,
    answer,
    explanation: r.loi_giai,
    tier: r.muc_truy_cap,
    status: r.trang_thai,
    tags: r.the,
    imageUrl: p.imageUrl,
    tolerance: r.sai_so_cho_phep,
    expectedVersion,
  };
}

export function QtndDomainPanel({
  section,
  onMutated,
}: {
  section: 'questions' | 'matrices' | 'rag';
  onMutated?: () => void;
}) {
  const [mode, setMode] = useState<Mode>(section === 'questions' ? 'banks' : section);
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [shortageItems, setShortageItems] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<unknown>();
  const [view, setView] = useState(false);
  const [importText, setImportText] = useState('[]');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [generateTitle, setGenerateTitle] = useState('');
  const [generationToken, setGenerationToken] = useState('');
  const [revision, setRevision] = useState(0);

  // Reference catalogs for rich dropdowns & human-readable names
  const [catalog, setCatalog] = useState<CmsCatalog | null>(null);
  const [allBanks, setAllBanks] = useState<Row[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const explanationTextareaRef = useRef<HTMLTextAreaElement>(null);
  const mathEditor = useMathEditor();

  const url = endpoints[mode];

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

  useEffect(() => {
    if (section !== 'questions') return;
    let active = true;
    request<{ items: Row[] }>('/api/cms/qtnd/banks', { cache: 'no-store' })
      .then((res) => {
        if (active && Array.isArray(res.items)) setAllBanks(res.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [section, mode, revision]);

  useEffect(() => {
    const ctl = new AbortController();
    setRows([]);
    setBusy(true);
    setError('');
    void request<{ items: Row[]; hasMore?: boolean }>(
      url + (mode === 'questions' ? `?page=${page}` : ''),
      { signal: ctl.signal, cache: 'no-store' },
    )
      .then((v) => {
        if (!ctl.signal.aborted) {
          setRows(v.items);
          setHasMore(!!v.hasMore);
        }
      })
      .catch((err) => {
        if (!ctl.signal.aborted) setError(formatApiError(err));
      })
      .finally(() => {
        if (!ctl.signal.aborted) setBusy(false);
      });
    return () => ctl.abort();
  }, [url, mode, page, revision]);

  const act = async (fn: () => Promise<void>) => {
    setError('');
    setShortageItems([]);
    setResult(undefined);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MATRIX_SHORTAGE' && err.details) {
        const detailsObj = object(err.details);
        if (Array.isArray(detailsObj.criteria)) {
          setShortageItems(detailsObj.criteria.map((x) => object(x)));
        }
      }
      setError(formatApiError(err, err instanceof Error ? err.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  const selectMode = (m: Mode) => {
    setMode(m);
    setPage(1);
    setText('');
    setSelected('');
    setView(false);
    setResult(undefined);
    setGenerationToken('');
    setSearchTerm('');
    setStatusFilter('');
    setError('');
    setShortageItems([]);
  };

  const edit = (row: Row) =>
    void act(async () => {
      const id = str(row[identificator[mode]]);
      const data =
        mode === 'rag'
          ? { item: row }
          : await request<{ item: Row; criteria?: Row[] }>(
              `${url}/${encodeURIComponent(id)}`,
              { cache: 'no-store' },
            );
      setSelected(id);
      setText(pretty(fromRow(mode, data.item, data.criteria)));
      setView(false);
      setGenerationToken('');
    });

  const send = (path: string, method: 'POST' | 'PUT' | 'PATCH', body: unknown) =>
    request<unknown>(path, { method, body, cache: 'no-store' });

  const save = () =>
    void act(async () => {
      const body = JSON.parse(text) as unknown;
      const answer = await send(
        selected && mode !== 'rag' ? `${url}/${encodeURIComponent(selected)}` : url,
        selected && mode !== 'rag' ? 'PUT' : 'POST',
        body,
      );
      const data = object(answer);
      const row = object(data.item ?? data.document);
      setSelected(str(row[identificator[mode]]));
      setText(pretty(fromRow(mode, row, data.criteria as Row[] | undefined)));
      setResult('Đã lưu trên máy chủ.');
      setRevision((v) => v + 1);
      onMutated?.();
    });

  let preview: Row = {};
  let jsonValid = true;
  try {
    if (text.trim()) {
      preview = object(JSON.parse(text));
    }
  } catch {
    jsonValid = false;
  }

  const patchDraft = (patchOrFn: Row | ((curr: Row) => Row)) => {
    let curr: Row = {};
    try {
      curr = text.trim() ? object(JSON.parse(text)) : { ...empty[mode] };
    } catch {
      curr = { ...empty[mode] };
    }
    const next = typeof patchOrFn === 'function' ? patchOrFn(curr) : { ...curr, ...patchOrFn };
    setText(pretty(next));
  };

  const subjectMap = new Map(
    (catalog?.subjects ?? []).map((s) => [s.ma_mon.toLowerCase(), s.ten_mon]),
  );
  const topicMap = new Map(
    (catalog?.topics ?? []).map((t) => [t.ma_chu_de, t.ten_chu_de]),
  );

  const resolveSubjectName = (code: unknown) => {
    const c = str(code);
    if (!c) return '—';
    return subjectMap.get(c.toLowerCase()) || c;
  };

  const resolveTopicName = (code: unknown) => {
    const c = str(code);
    if (!c) return 'Toàn bộ môn';
    return topicMap.get(c) || c;
  };

  const filteredRows = rows.filter((r) => {
    const st = str(r.trang_thai);
    if (statusFilter && st !== statusFilter) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    const title = str(r[titleField[mode]]).toLowerCase();
    const id = str(r[identificator[mode]]).toLowerCase();
    return title.includes(q) || id.includes(q);
  });

  const img = str(preview.imageUrl);

  // Compute live matrix totals when in matrix mode
  const matrixCriteriaList: Row[] = Array.isArray(preview.criteria)
    ? preview.criteria.map((c) => object(c))
    : [];
  const matrixTotalQuestions = matrixCriteriaList.reduce(
    (acc, c) => acc + (Number(c.count) || 0),
    0,
  );
  const matrixTotalCents = matrixCriteriaList.reduce(
    (acc, c) => acc + (Number(c.count) || 0) * (Number(c.pointCents) || 0),
    0,
  );

  // Question options / answer helpers
  const qFormat = str(preview.format) || 'nhieu_lua_chon';
  const qOptions: string[] =
    Array.isArray(preview.options) && preview.options.length === 4
      ? preview.options.map((o) => String(o ?? ''))
      : ['', '', '', ''];
  const qBoolAnswers: boolean[] =
    Array.isArray(preview.answer) && preview.answer.length === 4
      ? preview.answer.map(Boolean)
      : [true, false, true, false];

  // Parse import result rows if available
  const importResultItems: Row[] =
    result && typeof result === 'object' && Array.isArray((result as Row).items)
      ? ((result as Row).items as unknown[]).map((x) => object(x))
      : [];

  return (
    <section aria-label={labels[mode]} className="qtnd-card p-5 sm:p-6 space-y-5 text-slate-200">
      {/* Top Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-white">
            {labels[mode]} — PostgreSQL
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{subtitles[mode]}</p>
        </div>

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

      {/* Action & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Tìm nhanh ${labels[mode].toLowerCase()}…`}
              aria-label={`Tìm nhanh ${labels[mode]}`}
              className={`${inputCls} pl-9`}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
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
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`${btnPrimary} inline-flex items-center gap-1.5`}
            disabled={busy}
            onClick={() => {
              const defaultPayload = { ...empty[mode] };
              if (mode === 'questions' && allBanks.length > 0) {
                const firstBank = allBanks[0];
                defaultPayload.bankId = str(firstBank.ma_ngan_hang);
                if (str(firstBank.ma_chu_de)) {
                  defaultPayload.topicId = str(firstBank.ma_chu_de);
                }
              }
              setSelected('');
              setText(pretty(defaultPayload));
              setView(false);
              setResult(undefined);
            }}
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
            <span>Tải lại danh sách</span>
          </button>

          {mode === 'questions' && (
            <>
              <button
                type="button"
                className={btnSecondary}
                disabled={busy || page <= 1}
                onClick={() => setPage((v) => v - 1)}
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
            </>
          )}
        </div>
      </div>

      {/* Busy & Error Alerts */}
      {busy && (
        <p role="status" className="text-sm text-cyan-300">
          Đang xử lý…
        </p>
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

      {/* Records Data Table */}
      {!busy && !error && !rows.length && (
        <div className="py-8 text-center qtnd-subsurface">
          <p className="text-sm text-slate-400">Không có bản ghi.</p>
        </div>
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-96 overflow-y-auto">
          <table className="qtnd-table">
            <thead>
              <tr>
                <th>{labels[mode]}</th>
                <th>Phân loại</th>
                {mode === 'questions' && <th>Dạng thức &amp; Mức độ</th>}
                {mode === 'matrices' && <th>Cấu hình đề</th>}
                {mode === 'rag' && <th>Chỉ mục Vector</th>}
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r) => {
                const rowId = str(r[identificator[mode]]);
                const rowTitle = str(r[titleField[mode]]);
                const rowStatus = str(r.trang_thai);
                const stMeta = STATUS_META[rowStatus] ?? {
                  label: rowStatus,
                  cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
                };
                const isRowSelected = selected === rowId;
                const exactAccessibleName = `${rowTitle} — ${rowStatus}`;

                return (
                  <tr
                    key={rowId}
                    className={isRowSelected ? 'bg-emerald-500/10' : undefined}
                  >
                    <td className="max-w-md">
                      <button
                        type="button"
                        aria-label={exactAccessibleName}
                        disabled={busy}
                        onClick={() => edit(r)}
                        className="text-left group cursor-pointer disabled:opacity-50 max-w-full"
                      >
                        <div className="font-semibold text-white group-hover:text-emerald-300 transition line-clamp-2 break-words">
                          {mode === 'questions' ? (
                            <RichLessonContent content={rowTitle} mode="inline" />
                          ) : (
                            rowTitle || rowId
                          )}
                        </div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5">
                          {rowId}
                          {r.phien_ban !== undefined ? ` · v${String(r.phien_ban)}` : ''}
                        </div>
                      </button>
                    </td>

                    <td className="text-xs">
                      {mode === 'banks' && (
                        <div>
                          <div className="font-medium text-slate-200">
                            {resolveSubjectName(r.ma_mon)}
                          </div>
                          <div className="text-slate-400">
                            {resolveTopicName(r.ma_chu_de)} ·{' '}
                            <span className="uppercase">{str(r.muc_truy_cap)}</span>
                          </div>
                        </div>
                      )}
                      {mode === 'questions' && (
                        <div>
                          <div className="font-medium text-slate-200">
                            {resolveTopicName(r.ma_chu_de)}
                          </div>
                          <div className="text-slate-400 font-mono">
                            {str(r.ma_ngan_hang) || '—'} ·{' '}
                            <span className="uppercase">{str(r.muc_truy_cap)}</span>
                          </div>
                        </div>
                      )}
                      {mode === 'matrices' && (
                        <div>
                          <div className="font-medium text-slate-200">
                            {resolveSubjectName(r.ma_mon)}
                          </div>
                          <div className="text-slate-400">
                            {EXAM_TYPE_LABELS[str(r.loai_de)] || str(r.loai_de)}
                          </div>
                        </div>
                      )}
                      {mode === 'rag' && (
                        <div>
                          <div className="font-medium text-slate-200">
                            {resolveSubjectName(r.ma_mon)}
                            {r.khoi_lop ? ` · Lớp ${String(r.khoi_lop)}` : ''}
                          </div>
                          <div className="text-slate-400 line-clamp-1">
                            {str(r.nguon) || 'Nội bộ'}
                          </div>
                        </div>
                      )}
                    </td>

                    {mode === 'questions' && (
                      <td className="text-xs">
                        <div className="text-slate-200 font-medium">
                          {FORMAT_LABELS[str(r.dinh_dang_cau)] || str(r.dinh_dang_cau)}
                        </div>
                        <div className="text-slate-400">
                          {LEVEL_LABELS[str(r.muc_do)] || str(r.muc_do)}
                        </div>
                      </td>
                    )}

                    {mode === 'matrices' && (
                      <td className="text-xs">
                        <div className="text-slate-200 font-medium">
                          {String(r.thoi_luong_phut ?? 45)} phút · Thang {str(r.thang_diem) || '10.00'}
                        </div>
                        <div className="text-slate-400">
                          Điểm đạt: {str(r.nguong_dat) || '5.00'}
                        </div>
                      </td>
                    )}

                    {mode === 'rag' && (
                      <td className="text-xs font-mono text-slate-300">
                        v{String(r.rag_version ?? '1')} · {String(r.so_doan ?? 0)} đoạn
                        <div className="text-[11px] text-slate-400">
                          {str(r.rag_job_state) || 'ready'}
                        </div>
                      </td>
                    )}

                    <td className="whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${stMeta.cls}`}
                      >
                        {stMeta.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Visual Form + Synced JSON Editor */}
      {text && (
        <div className="qtnd-subsurface p-4 sm:p-5 space-y-5 border border-emerald-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h4 className="text-base font-bold text-white">
                {selected ? `Chỉnh sửa ${labels[mode].toLowerCase()} (${selected})` : `Tạo ${labels[mode].toLowerCase()} mới`}
              </h4>
              {preview.expectedVersion !== undefined && (
                <span className="text-xs text-slate-400 font-mono">
                  Phiên bản đồng bộ máy chủ: v{String(preview.expectedVersion)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setText('');
                setSelected('');
                setView(false);
              }}
              className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg border border-slate-700 cursor-pointer"
            >
              Đóng biểu mẫu
            </button>
          </div>

          {/* 1. VISUAL FORM: QUESTION BANKS */}
          {mode === 'banks' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <label className="grid gap-1.5 md:col-span-2">
                <span className="text-xs font-semibold text-slate-300">Tên ngân hàng câu hỏi *</span>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Ví dụ: Ngân hàng Toán 12 — Khảo sát hàm số"
                  value={str(preview.title)}
                  onChange={(e) => patchDraft({ title: e.target.value })}
                />
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Môn học *</span>
                <select
                  className={inputCls}
                  value={str(preview.subjectId)}
                  onChange={(e) => patchDraft({ subjectId: e.target.value, topicId: null })}
                >
                  <option value="">-- Chọn môn học --</option>
                  {(catalog?.subjects ?? []).map((s) => (
                    <option key={s.ma_mon} value={s.ma_mon}>
                      {s.ten_mon} ({s.ma_mon})
                    </option>
                  ))}
                  {str(preview.subjectId) &&
                    !(catalog?.subjects ?? []).some((s) => s.ma_mon === str(preview.subjectId)) && (
                      <option value={str(preview.subjectId)}>{str(preview.subjectId)}</option>
                    )}
                </select>
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Phạm vi chủ đề (tùy chọn)</span>
                <select
                  className={inputCls}
                  value={str(preview.topicId)}
                  onChange={(e) =>
                    patchDraft({ topicId: e.target.value ? e.target.value : null })
                  }
                >
                  <option value="">Toàn bộ môn học (không giới hạn chủ đề)</option>
                  {(catalog?.topics ?? [])
                    .filter((t) => !str(preview.subjectId) || t.ma_mon === str(preview.subjectId))
                    .map((t) => (
                      <option key={t.ma_chu_de} value={t.ma_chu_de}>
                        {t.ten_chu_de} ({t.ma_chu_de})
                      </option>
                    ))}
                </select>
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Gói quyền truy cập</span>
                <select
                  className={inputCls}
                  value={str(preview.tier) || 'free'}
                  onChange={(e) => patchDraft({ tier: e.target.value })}
                >
                  <option value="public">Công khai (Public)</option>
                  <option value="free">Học sinh đăng nhập (Free)</option>
                  <option value="vip">Đặc quyền hội viên (VIP)</option>
                </select>
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Trạng thái vận hành</span>
                <select
                  className={inputCls}
                  value={str(preview.status) || 'active'}
                  onChange={(e) => patchDraft({ status: e.target.value })}
                >
                  <option value="active">Đang hoạt động (Active)</option>
                  <option value="archived">Lưu trữ mềm (Archived)</option>
                </select>
              </label>
            </div>
          )}

          {/* 2. VISUAL FORM: QUESTIONS (3 QĐ 764 FORMATS + MATHLIVE) */}
          {mode === 'questions' && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Ngân hàng câu hỏi *</span>
                  <select
                    className={inputCls}
                    value={str(preview.bankId)}
                    onChange={(e) => {
                      const pickedBank = allBanks.find(
                        (b) => str(b.ma_ngan_hang) === e.target.value,
                      );
                      patchDraft((curr) => ({
                        ...curr,
                        bankId: e.target.value,
                        ...(pickedBank && str(pickedBank.ma_chu_de)
                          ? { topicId: str(pickedBank.ma_chu_de) }
                          : {}),
                      }));
                    }}
                  >
                    <option value="">-- Chọn ngân hàng đề --</option>
                    {allBanks.map((b) => (
                      <option key={str(b.ma_ngan_hang)} value={str(b.ma_ngan_hang)}>
                        {str(b.ten_ngan_hang)} ({str(b.ma_ngan_hang)})
                      </option>
                    ))}
                    {str(preview.bankId) &&
                      !allBanks.some((b) => str(b.ma_ngan_hang) === str(preview.bankId)) && (
                        <option value={str(preview.bankId)}>{str(preview.bankId)}</option>
                      )}
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Chủ đề kiến thức *</span>
                  <select
                    className={inputCls}
                    value={str(preview.topicId)}
                    onChange={(e) => patchDraft({ topicId: e.target.value })}
                  >
                    <option value="">-- Chọn chủ đề --</option>
                    {(catalog?.topics ?? []).map((t) => (
                      <option key={t.ma_chu_de} value={t.ma_chu_de}>
                        {t.ten_chu_de} ({t.ma_chu_de})
                      </option>
                    ))}
                    {str(preview.topicId) &&
                      !(catalog?.topics ?? []).some((t) => t.ma_chu_de === str(preview.topicId)) && (
                        <option value={str(preview.topicId)}>{str(preview.topicId)}</option>
                      )}
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Dạng thức câu hỏi (QĐ 764) *</span>
                  <select
                    className={inputCls}
                    value={qFormat}
                    onChange={(e) => {
                      const nextFmt = e.target.value;
                      patchDraft((curr) => {
                        const next: Row = { ...curr, format: nextFmt };
                        if (nextFmt === 'nhieu_lua_chon') {
                          next.options = Array.isArray(curr.options) && curr.options.length === 4
                            ? curr.options
                            : ['', '', '', ''];
                          next.answer = typeof curr.answer === 'number' ? curr.answer : 0;
                          delete next.tolerance;
                        } else if (nextFmt === 'dung_sai') {
                          next.options = Array.isArray(curr.options) && curr.options.length === 4
                            ? curr.options
                            : ['', '', '', ''];
                          next.answer = Array.isArray(curr.answer) && curr.answer.length === 4
                            ? curr.answer
                            : [true, false, true, false];
                          delete next.tolerance;
                        } else {
                          delete next.options;
                          next.answer =
                            typeof curr.answer === 'string' || typeof curr.answer === 'number'
                              ? String(curr.answer)
                              : '';
                        }
                        return next;
                      });
                    }}
                  >
                    <option value="nhieu_lua_chon">Phần I: Trắc nghiệm 4 lựa chọn</option>
                    <option value="dung_sai">Phần II: Trắc nghiệm Đúng / Sai 4 ý</option>
                    <option value="tra_loi_ngan">Phần III: Trả lời ngắn (điền kết quả)</option>
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Mức độ nhận thức *</span>
                  <select
                    className={inputCls}
                    value={str(preview.level) || 'biet'}
                    onChange={(e) => patchDraft({ level: e.target.value })}
                  >
                    <option value="biet">Nhận biết</option>
                    <option value="hieu">Thông hiểu</option>
                    <option value="van_dung">Vận dụng / Vận dụng cao</option>
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Gói quyền truy cập</span>
                  <select
                    className={inputCls}
                    value={str(preview.tier) || 'free'}
                    onChange={(e) => patchDraft({ tier: e.target.value })}
                  >
                    <option value="public">Công khai (Public)</option>
                    <option value="free">Miễn phí (Free)</option>
                    <option value="vip">Hội viên VIP</option>
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Trạng thái câu hỏi</span>
                  <select
                    className={inputCls}
                    value={str(preview.status) || 'draft'}
                    onChange={(e) => patchDraft({ status: e.target.value })}
                  >
                    <option value="draft">Bản nháp (Draft)</option>
                    <option value="published">Xuất bản (Yêu cầu có lời giải)</option>
                    <option value="archived">Lưu trữ (Archived)</option>
                  </select>
                </label>
              </div>

              {/* Question Stem + MathLive */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Nội dung đề bài (Markdown &amp; Công thức LaTeX) *
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mathEditor.openForTextarea(contentTextareaRef.current, (next) =>
                        patchDraft({ content: next }),
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-bold text-emerald-300 cursor-pointer"
                  >
                    ∑ Chèn công thức (MathLive)
                  </button>
                </div>
                <textarea
                  ref={contentTextareaRef}
                  rows={3}
                  className={inputCls}
                  placeholder="Nhập nội dung câu hỏi..."
                  value={str(preview.content)}
                  onChange={(e) => patchDraft({ content: e.target.value })}
                />
                {str(preview.content).trim() && (
                  <div className="p-3 rounded-lg bg-[#0b1120] border border-slate-800 text-sm">
                    <div className="text-xs text-slate-400 mb-1">Xem trước hiển thị KaTeX:</div>
                    <RichLessonContent content={str(preview.content)} />
                  </div>
                )}
              </div>

              {/* Dynamic Answer Input Block per QĐ 764 Format */}
              {qFormat === 'nhieu_lua_chon' && (
                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
                  <div className="text-xs font-semibold text-emerald-400">
                    4 Phương án lựa chọn (Chọn tròn vào đáp án đúng duy nhất; các phương án không được trùng nhau)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(['A', 'B', 'C', 'D'] as const).map((letter, idx) => {
                      const isCorrect = Number(preview.answer ?? 0) === idx;
                      return (
                        <div
                          key={letter}
                          className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${
                            isCorrect
                              ? 'border-emerald-500/60 bg-emerald-950/20'
                              : 'border-slate-800 bg-[#111827]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="qtnd-mcq-correct"
                            checked={isCorrect}
                            onChange={() => patchDraft({ answer: idx })}
                            className="accent-emerald-500 w-4 h-4 cursor-pointer shrink-0"
                            title={`Chọn ${letter} là đáp án đúng`}
                          />
                          <span className="font-bold text-xs text-slate-300 w-5">{letter}.</span>
                          <input
                            type="text"
                            className={inputCls}
                            placeholder={`Nhập phương án ${letter}...`}
                            value={qOptions[idx]}
                            onChange={(e) => {
                              const nextOpts = [...qOptions];
                              nextOpts[idx] = e.target.value;
                              patchDraft({ options: nextOpts });
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {qFormat === 'dung_sai' && (
                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
                  <div className="text-xs font-semibold text-cyan-400">
                    4 Mệnh đề Đúng / Sai (Phần II QĐ 764 — thang điểm lũy tiến 0.1 / 0.25 / 0.5 / 1.0)
                  </div>
                  <div className="space-y-2.5">
                    {(['a', 'b', 'c', 'd'] as const).map((letter, idx) => {
                      const val = qBoolAnswers[idx];
                      return (
                        <div
                          key={letter}
                          className="p-2.5 rounded-lg border border-slate-800 bg-[#111827] flex flex-wrap sm:flex-nowrap items-center gap-2.5"
                        >
                          <span className="font-bold text-xs text-cyan-300 w-6 shrink-0">
                            {letter})
                          </span>
                          <input
                            type="text"
                            className={`${inputCls} flex-1`}
                            placeholder={`Nội dung mệnh đề ${letter})...`}
                            value={qOptions[idx]}
                            onChange={(e) => {
                              const nextOpts = [...qOptions];
                              nextOpts[idx] = e.target.value;
                              patchDraft({ options: nextOpts, answer: qBoolAnswers });
                            }}
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const nextAns = [...qBoolAnswers];
                                nextAns[idx] = true;
                                patchDraft({ options: qOptions, answer: nextAns });
                              }}
                              className={`px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer ${
                                val
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              Đúng
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextAns = [...qBoolAnswers];
                                nextAns[idx] = false;
                                patchDraft({ options: qOptions, answer: nextAns });
                              }}
                              className={`px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer ${
                                !val
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              Sai
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {qFormat === 'tra_loi_ngan' && (
                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="grid gap-1.5">
                    <span className="text-xs font-semibold text-amber-300">
                      Đáp án trả lời ngắn chuẩn *
                    </span>
                    <input
                      type="text"
                      className={inputCls}
                      placeholder="Ví dụ: 3.14 hoặc -2.5"
                      value={
                        typeof preview.answer === 'string' || typeof preview.answer === 'number'
                          ? String(preview.answer)
                          : ''
                      }
                      onChange={(e) => patchDraft({ answer: e.target.value })}
                    />
                  </label>
                  <label className="grid gap-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      Sai số cho phép (tolerance — tùy chọn)
                    </span>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      className={inputCls}
                      placeholder="Ví dụ: 0.01"
                      value={preview.tolerance !== undefined && preview.tolerance !== null ? String(preview.tolerance) : ''}
                      onChange={(e) =>
                        patchDraft({
                          tolerance: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </div>
              )}

              {/* Image URL & Explanation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">
                    Link ảnh minh họa (chỉ nhận HTTPS)
                  </span>
                  <input
                    type="url"
                    className={inputCls}
                    placeholder="https://..."
                    value={str(preview.imageUrl)}
                    onChange={(e) => {
                      const val = e.target.value;
                      patchDraft((curr) => {
                        const next = { ...curr };
                        if (val.trim()) next.imageUrl = val;
                        else delete next.imageUrl;
                        return next;
                      });
                    }}
                  />
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">
                    Thẻ phân loại (Tags, cách nhau bởi dấu phẩy)
                  </span>
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="dao-ham, cuc-tri, de-minh-hoa"
                    value={Array.isArray(preview.tags) ? preview.tags.join(', ') : ''}
                    onChange={(e) =>
                      patchDraft({
                        tags: e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Lời giải chi tiết {str(preview.status) === 'published' ? '(Bắt buộc khi Xuất bản) *' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mathEditor.openForTextarea(explanationTextareaRef.current, (next) =>
                        patchDraft({ explanation: next }),
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-bold text-emerald-300 cursor-pointer"
                  >
                    ∑ Chèn công thức
                  </button>
                </div>
                <textarea
                  ref={explanationTextareaRef}
                  rows={3}
                  className={inputCls}
                  placeholder="Trình bày phương pháp giải và công thức áp dụng..."
                  value={str(preview.explanation)}
                  onChange={(e) => patchDraft({ explanation: e.target.value })}
                />
              </div>
            </div>
          )}

          {/* 3. VISUAL FORM: EXAM MATRIX BUILDER */}
          {mode === 'matrices' && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <label className="grid gap-1.5 lg:col-span-2">
                  <span className="text-xs font-semibold text-slate-300">Tên khuôn mẫu ma trận đề *</span>
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="Ví dụ: Ma trận Đề thi thử THPT Quốc gia 2026 — Môn Toán"
                    value={str(preview.title)}
                    onChange={(e) => patchDraft({ title: e.target.value })}
                  />
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Môn thi *</span>
                  <select
                    className={inputCls}
                    value={str(preview.subjectId)}
                    onChange={(e) => patchDraft({ subjectId: e.target.value })}
                  >
                    <option value="">-- Chọn môn thi --</option>
                    {(catalog?.subjects ?? []).map((s) => (
                      <option key={s.ma_mon} value={s.ma_mon}>
                        {s.ten_mon} ({s.ma_mon})
                      </option>
                    ))}
                    {str(preview.subjectId) &&
                      !(catalog?.subjects ?? []).some((s) => s.ma_mon === str(preview.subjectId)) && (
                        <option value={str(preview.subjectId)}>{str(preview.subjectId)}</option>
                      )}
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Loại đề thi</span>
                  <select
                    className={inputCls}
                    value={str(preview.examType) || 'thi_thu'}
                    onChange={(e) => patchDraft({ examType: e.target.value })}
                  >
                    {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">Thời gian làm bài (phút)</span>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    className={inputCls}
                    value={Number(preview.duration ?? 45)}
                    onChange={(e) =>
                      patchDraft({ duration: Math.max(1, Number(e.target.value) || 45) })
                    }
                  />
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-semibold text-slate-300">
                    Ngưỡng điểm đạt (ví dụ 5.00 điểm)
                  </span>
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    className={inputCls}
                    value={((Number(preview.passCents) || 0) / 100).toString()}
                    onChange={(e) =>
                      patchDraft({
                        passCents: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)),
                      })
                    }
                  />
                </label>
              </div>

              {/* Interactive Criteria Table */}
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Bảng tiêu chí phân bổ câu hỏi ({matrixCriteriaList.length} dòng)
                    </div>
                    <div className="text-xs text-slate-400">
                      Tổng hợp tự động:{' '}
                      <strong className="text-white">{matrixTotalQuestions} câu</strong> · Thang điểm:{' '}
                      <strong className="text-emerald-300">
                        {(matrixTotalCents / 100).toFixed(2)} điểm
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      patchDraft({
                        criteria: [
                          ...matrixCriteriaList,
                          {
                            topicId: null,
                            format: 'nhieu_lua_chon',
                            level: 'biet',
                            count: 1,
                            pointCents: 25,
                          },
                        ],
                      })
                    }
                    className={btnSecondary}
                  >
                    + Thêm dòng tiêu chí
                  </button>
                </div>

                <div className="space-y-2">
                  {matrixCriteriaList.map((crit, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-lg border border-slate-800 bg-[#111827] items-center"
                    >
                      <select
                        aria-label={`Chủ đề tiêu chí ${idx + 1}`}
                        className={`${inputCls} sm:col-span-4`}
                        value={str(crit.topicId)}
                        onChange={(e) => {
                          const copy = [...matrixCriteriaList];
                          copy[idx] = { ...crit, topicId: e.target.value || null };
                          patchDraft({ criteria: copy });
                        }}
                      >
                        <option value="">Mọi chủ đề thuộc môn</option>
                        {(catalog?.topics ?? [])
                          .filter(
                            (t) =>
                              !str(preview.subjectId) || t.ma_mon === str(preview.subjectId),
                          )
                          .map((t) => (
                            <option key={t.ma_chu_de} value={t.ma_chu_de}>
                              {t.ten_chu_de}
                            </option>
                          ))}
                      </select>

                      <select
                        aria-label={`Dạng câu tiêu chí ${idx + 1}`}
                        className={`${inputCls} sm:col-span-3`}
                        value={str(crit.format) || 'nhieu_lua_chon'}
                        onChange={(e) => {
                          const copy = [...matrixCriteriaList];
                          copy[idx] = { ...crit, format: e.target.value };
                          patchDraft({ criteria: copy });
                        }}
                      >
                        <option value="nhieu_lua_chon">Phần I · Nhiều lựa chọn</option>
                        <option value="dung_sai">Phần II · Đúng / Sai</option>
                        <option value="tra_loi_ngan">Phần III · Trả lời ngắn</option>
                      </select>

                      <select
                        aria-label={`Mức độ tiêu chí ${idx + 1}`}
                        className={`${inputCls} sm:col-span-2`}
                        value={str(crit.level) || 'biet'}
                        onChange={(e) => {
                          const copy = [...matrixCriteriaList];
                          copy[idx] = { ...crit, level: e.target.value };
                          patchDraft({ criteria: copy });
                        }}
                      >
                        <option value="biet">Nhận biết</option>
                        <option value="hieu">Thông hiểu</option>
                        <option value="van_dung">Vận dụng</option>
                      </select>

                      <input
                        type="number"
                        min={1}
                        max={100}
                        aria-label={`Số câu tiêu chí ${idx + 1}`}
                        title="Số lượng câu hỏi"
                        className={`${inputCls} sm:col-span-1`}
                        value={Number(crit.count ?? 1)}
                        onChange={(e) => {
                          const copy = [...matrixCriteriaList];
                          copy[idx] = { ...crit, count: Number(e.target.value) || 0 };
                          patchDraft({ criteria: copy });
                        }}
                      />

                      <input
                        type="number"
                        step="0.05"
                        min={0.05}
                        aria-label={`Điểm mỗi câu tiêu chí ${idx + 1}`}
                        title="Điểm cho mỗi câu (ví dụ 0.25)"
                        className={`${inputCls} sm:col-span-1`}
                        value={((Number(crit.pointCents) || 25) / 100).toString()}
                        onChange={(e) => {
                          const copy = [...matrixCriteriaList];
                          copy[idx] = {
                            ...crit,
                            pointCents: Math.max(
                              1,
                              Math.round((Number(e.target.value) || 0.25) * 100),
                            ),
                          };
                          patchDraft({ criteria: copy });
                        }}
                      />

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={matrixCriteriaList.length <= 1}
                          onClick={() =>
                            patchDraft({
                              criteria: matrixCriteriaList.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                          title="Xóa dòng tiêu chí"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. VISUAL FORM: RAG DOCUMENTS */}
          {mode === 'rag' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Tên tài liệu tri thức *</span>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Ví dụ: SGK Toán 12 Tập 1 — Kết nối tri thức"
                  value={str(preview.title)}
                  onChange={(e) => patchDraft({ title: e.target.value })}
                />
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Mã định danh tài liệu (tùy chọn)</span>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Tự động sinh nếu để trống"
                  value={str(preview.id)}
                  onChange={(e) => {
                    const v = e.target.value;
                    patchDraft((curr) => {
                      const next = { ...curr };
                      if (v.trim()) next.id = v;
                      else delete next.id;
                      return next;
                    });
                  }}
                />
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Môn học</span>
                <select
                  className={inputCls}
                  value={str(preview.subjectId)}
                  onChange={(e) => patchDraft({ subjectId: e.target.value })}
                >
                  <option value="">-- Chọn môn học --</option>
                  {(catalog?.subjects ?? []).map((s) => (
                    <option key={s.ma_mon} value={s.ma_mon}>
                      {s.ten_mon}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Khối lớp</span>
                <select
                  className={inputCls}
                  value={String(preview.grade ?? 12)}
                  onChange={(e) => patchDraft({ grade: Number(e.target.value) || 12 })}
                >
                  <option value="10">Lớp 10</option>
                  <option value="11">Lớp 11</option>
                  <option value="12">Lớp 12</option>
                </select>
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Nguồn trích dẫn</span>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Ví dụ: NXB Giáo dục Việt Nam"
                  value={str(preview.source)}
                  onChange={(e) => patchDraft({ source: e.target.value })}
                />
              </label>

              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-slate-300">Giấy phép bản quyền</span>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Ví dụ: Tài liệu học tập nội bộ THPT"
                  value={str(preview.license)}
                  onChange={(e) => patchDraft({ license: e.target.value })}
                />
              </label>

              <label className="grid gap-1.5 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-300">
                  Nội dung văn bản nguồn phục vụ cắt đoạn &amp; lập chỉ mục Vector
                </span>
                <textarea
                  rows={5}
                  className={inputCls}
                  placeholder="Dán nội dung lý thuyết, định lý, công thức chuẩn sách giáo khoa tại đây..."
                  value={str(preview.content)}
                  onChange={(e) => patchDraft({ content: e.target.value })}
                />
              </label>
            </div>
          )}

          {/* Synced JSON Payload Inspector (Maintains 100% E2E & Power-User Compatibility) */}
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <label className="block text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300 mb-1">
                <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                {selected ? 'Chỉnh sửa bản ghi' : 'Tạo bản ghi'} — dữ liệu JSON
              </span>
              <textarea
                rows={6}
                className={`${inputCls} block font-mono text-xs mt-1`}
                value={text}
                spellCheck={false}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            {!jsonValid && (
              <p className="text-xs text-amber-300">
                Cú pháp JSON chưa hợp lệ — vui lòng kiểm tra dấu ngoặc hoặc chỉnh trực tiếp trên biểu mẫu bên trên.
              </p>
            )}
          </div>

          {/* Primary Save & Domain Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" className={btnPrimary} disabled={busy} onClick={save}>
              Lưu trên máy chủ
            </button>

            {mode === 'questions' && (
              <button
                type="button"
                className={`${btnSecondary} inline-flex items-center gap-1.5`}
                onClick={() => setView((v) => !v)}
                aria-expanded={view}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Xem trước câu hỏi</span>
              </button>
            )}

            {mode === 'rag' &&
              selected &&
              (['approved', 'draft', 'revoked', 'archived', 'index'] as const).map(
                (action, i) => (
                  <button
                    key={action}
                    type="button"
                    className={btnSecondary}
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        const path =
                          action === 'index'
                            ? `/api/ai/rag/index/${encodeURIComponent(selected)}`
                            : `${url}/${encodeURIComponent(selected)}/status`;
                        setResult(
                          await send(
                            path,
                            action === 'index' ? 'POST' : 'PATCH',
                            action === 'index' ? {} : { status: action },
                          ),
                        );
                        setRevision((v) => v + 1);
                        onMutated?.();
                      })
                    }
                  >
                    {['Duyệt', 'Trả về nháp', 'Thu hồi', 'Lưu trữ', 'Lập chỉ mục lại'][i]}
                  </button>
                ),
              )}
          </div>

          {/* Question Formatted Preview */}
          {mode === 'questions' && view && (
            <article className="rounded-xl border border-slate-700 bg-[#0b1120] p-4 space-y-2.5 text-sm">
              <div className="text-xs font-bold uppercase text-emerald-400">
                Bản xem trước câu hỏi hiển thị cho học sinh
              </div>
              <RichLessonContent content={str(preview.content)} />
              {/^https:\/\//i.test(img) && (
                <img
                  className="max-h-56 rounded-lg border border-slate-700 bg-white/95 p-1"
                  src={img}
                  alt="Ảnh minh họa từ nguồn đã nhập"
                  referrerPolicy="no-referrer"
                />
              )}
              <p className="text-xs text-cyan-300 font-mono">
                Đáp án: {pretty(preview.answer)}
              </p>
              <div className="pt-2 border-t border-slate-800 text-slate-300">
                <p>{str(preview.explanation)}</p>
              </div>
            </article>
          )}

          {/* Strict Matrix Exam Generation Box */}
          {mode === 'matrices' && selected && (
            <div className="p-4 rounded-xl bg-[#0b1120] border border-emerald-500/30 space-y-2.5">
              <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sinh đề thi nháp nghiêm ngặt từ khuôn mẫu đã lưu (Idempotent Strict Assembly)</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className={`${inputCls} flex-1 min-w-[220px]`}
                  aria-label="Tên đề sinh"
                  placeholder="Nhập tiêu đề đề thi cần sinh..."
                  value={generateTitle}
                  onChange={(e) => {
                    setGenerateTitle(e.target.value);
                    setGenerationToken('');
                  }}
                />
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={busy || !generateTitle.trim()}
                  onClick={() =>
                    void act(async () => {
                      const token = generationToken || crypto.randomUUID();
                      setGenerationToken(token);
                      setResult(
                        await send(`${url}/${encodeURIComponent(selected)}/generate`, 'POST', {
                          title: generateTitle,
                          expectedVersion: preview.expectedVersion,
                          requestId: token,
                        }),
                      );
                      onMutated?.();
                    })
                  }
                >
                  Sinh đề nháp nghiêm ngặt / thử lại
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={busy}
                  onClick={() => setGenerationToken('')}
                >
                  Bắt đầu lượt sinh mới
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bulk Import Section for Questions */}
      {mode === 'questions' && (
        <div className="qtnd-subsurface p-4 sm:p-5 space-y-3 border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>Nhập câu hỏi hàng loạt có kiểm tra trùng lặp &amp; cú pháp</span>
              </h4>
              <p className="text-xs text-slate-400">
                Tải tệp JSON danh sách câu hỏi hoặc dùng mẫu chuẩn để kiểm tra từng dòng trước khi lưu nháp vào PostgreSQL.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className={`${btnSecondary} inline-flex items-center gap-1.5`}>
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>Nạp từ tệp .JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    file.text().then((content) => setImportText(content)).catch(() => {});
                  }}
                />
              </label>

              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  const defaultBankId = str(allBanks[0]?.ma_ngan_hang) || 'MA_NGAN_HANG';
                  const defaultTopicId =
                    str(allBanks[0]?.ma_chu_de) ||
                    catalog?.topics[0]?.ma_chu_de ||
                    'TOAN_KSHS';
                  setImportText(
                    pretty([
                      {
                        bankId: defaultBankId,
                        topicId: defaultTopicId,
                        format: 'nhieu_lua_chon',
                        level: 'biet',
                        content: 'Đạo hàm của hàm số $y = x^3 - 3x$ là:',
                        options: ['$3x^2 - 3$', '$x^2 - 3$', '$3x^2$', '$3x - 3$'],
                        answer: 0,
                        explanation: 'Áp dụng công thức $(x^n)\' = n x^{n-1}$.',
                        tier: 'free',
                        status: 'draft',
                      },
                    ]),
                  );
                }}
              >
                Chèn mẫu chuẩn QĐ 764
              </button>
            </div>
          </div>

          <label className="block text-xs text-slate-300 font-semibold">
            Import JSON (mảng tối đa 100 câu)
            <textarea
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className={`${inputCls} block font-mono text-xs mt-1.5`}
              spellCheck={false}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {[true, false].map((check) => (
              <button
                key={String(check)}
                type="button"
                className={check ? btnSecondary : btnPrimary}
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    setResult(
                      await send(`${url}/import${check ? '/preview' : ''}`, 'POST', {
                        rows: JSON.parse(importText) as unknown,
                      }),
                    );
                    if (!check) {
                      setRevision((v) => v + 1);
                      onMutated?.();
                    }
                  })
                }
              >
                {check ? 'Kiểm tra từng dòng' : 'Import nháp'}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Server Result Feedback (Structured Table when Import Result, Clean Status Otherwise) */}
      {result !== undefined && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-4 space-y-2.5 text-sm"
        >
          {typeof result === 'string' ? (
            <div className="flex items-center gap-2 text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{result}</span>
            </div>
          ) : importResultItems.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-emerald-300">
                Kết quả kiểm tra / nhập dữ liệu ({importResultItems.length} dòng)
              </div>
              <div className="overflow-x-auto">
                <table className="qtnd-table text-xs">
                  <thead>
                    <tr>
                      <th>Dòng</th>
                      <th>Trạng thái</th>
                      <th>Mã bản ghi / Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResultItems.map((it, idx) => {
                      const st = str(it.state);
                      const ok = st === 'ready' || st === 'imported';
                      const dup = st === 'duplicate';
                      return (
                        <tr key={idx}>
                          <td>#{idx + 1}</td>
                          <td>
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold ${
                                ok
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : dup
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {st === 'ready'
                                ? 'Hợp lệ (Sẵn sàng)'
                                : st === 'imported'
                                  ? 'Đã lưu nháp'
                                  : dup
                                    ? 'Trùng lặp'
                                    : 'Dữ liệu lỗi'}
                            </span>
                          </td>
                          <td className="font-mono text-slate-300">
                            {str(it.id) || str(it.message) || (it.errors ? JSON.stringify(it.errors) : '—')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-emerald-200">
              {pretty(result)}
            </pre>
          )}
        </div>
      )}

      <MathEditorDialog {...mathEditor.dialogProps} />
    </section>
  );
}
