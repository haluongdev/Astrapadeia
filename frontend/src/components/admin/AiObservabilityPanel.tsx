import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Coins,
  Cpu,
  Database,
  Flag,
  Gauge,
  Layers,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  aiApi,
  type AiObservabilitySummary,
  type RagHealthResponse,
  type RagQueryLogItem,
} from '../../services/aiApi';
import { formatApiError } from '../../services/http/apiClient';
import { AiFeedbackLoopPanel } from './AiFeedbackLoopPanel';
import { AiCacheAndReindexPanel } from './AiCacheAndReindexPanel';

const SUBJECT_OPTIONS = [
  { id: '', label: 'Toàn hệ thống' },
  { id: 'TOAN', label: 'Toán học' },
  { id: 'VAT_LI', label: 'Vật lí' },
  { id: 'HOA_HOC', label: 'Hóa học' },
  { id: 'SINH_HOC', label: 'Sinh học' },
  { id: 'LICH_SU', label: 'Lịch sử' },
  { id: 'DIA_LI', label: 'Địa lí' },
  { id: 'TIENG_ANH', label: 'Tiếng Anh' },
];

const pct = (rate: number): string => `${(rate * 100).toFixed(1)}%`;
const fmtNum = (n: number): string => n.toLocaleString('vi-VN');

interface AiObservabilityPanelProps {
  mode?: 'qtv' | 'qtnd';
}

export const AiObservabilityPanel: React.FC<AiObservabilityPanelProps> = ({ mode = 'qtv' }) => {
  const isQtndReadOnly = mode === 'qtnd';
  const [subTab, setSubTab] = useState<'overview' | 'feedback' | 'cache_reindex'>('overview');
  const [ragHealthBadge, setRagHealthBadge] = useState<{ hasDrift: boolean; needsReindex: number; active: boolean }>({
    hasDrift: false,
    needsReindex: 0,
    active: false,
  });
  const [days, setDays] = useState<number>(7);
  const [subjectId, setSubjectId] = useState<string>('');
  const [reloadTick, setReloadTick] = useState(0);

  const [summary, setSummary] = useState<AiObservabilitySummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  // Query logs state
  const [logs, setLogs] = useState<RagQueryLogItem[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [logTotalPages, setLogTotalPages] = useState(1);
  const [logTotal, setLogTotal] = useState(0);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [sourceTierFilter, setSourceTierFilter] = useState('');
  const [groundedFilter, setGroundedFilter] = useState('');
  const [idkFilter, setIdkFilter] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [debouncedLogSearch, setDebouncedLogSearch] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedLogSearch(logSearch.trim());
      setLogPage(1);
    }, 260);
    return () => window.clearTimeout(t);
  }, [logSearch]);

  useEffect(() => {
    let active = true;
    setLoadingSummary(true);
    setSummaryError('');
    aiApi
      .getObservabilitySummary({ days, subjectId: subjectId || undefined })
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch((err) => {
        if (active) setSummaryError(formatApiError(err, 'Không thể tải thống kê AI Observability.'));
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, [days, subjectId, reloadTick]);

  useEffect(() => {
    if (subTab !== 'overview') return;
    let active = true;
    setLoadingLogs(true);
    aiApi
      .listQueryLogs({
        days,
        subjectId: subjectId || undefined,
        sourceTier: sourceTierFilter || undefined,
        grounded: groundedFilter || undefined,
        isIdk: idkFilter || undefined,
        search: debouncedLogSearch || undefined,
        page: logPage,
        limit: 15,
      })
      .then((res) => {
        if (!active) return;
        setLogs(res.items ?? []);
        setLogTotal(res.pagination?.total ?? 0);
        setLogTotalPages(res.pagination?.totalPages ?? 1);
      })
      .catch(() => {
        if (active) setLogs([]);
      })
      .finally(() => {
        if (active) setLoadingLogs(false);
      });
    return () => {
      active = false;
    };
  }, [subTab, days, subjectId, sourceTierFilter, groundedFilter, idkFilter, debouncedLogSearch, logPage, reloadTick]);

  useEffect(() => {
    let active = true;
    aiApi
      .getRagHealth()
      .then((res) => {
        if (!active) return;
        setRagHealthBadge({
          hasDrift: Boolean(res.embedding?.hasModelDrift),
          needsReindex: Number(res.embedding?.needsReindexCount ?? 0),
          active: Boolean(res.reindex?.activeRun),
        });
      })
      .catch(() => {
        // Non-fatal badge fetch
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleRagHealthUpdate = useCallback((h: RagHealthResponse) => {
    setRagHealthBadge({
      hasDrift: Boolean(h.embedding?.hasModelDrift),
      needsReindex: Number(h.embedding?.needsReindexCount ?? 0),
      active: Boolean(h.reindex?.activeRun),
    });
  }, []);

  const openIssues = summary?.feedback.openIssues ?? 0;
  const lb = summary?.latency.breakdownAvgMs ?? {
    rewrite_ms: 0,
    retrieve_ms: 0,
    rerank_ms: 0,
    llm_ms: 0,
  };
  const lbSum = Math.max(1, lb.rewrite_ms + lb.retrieve_ms + lb.rerank_ms + lb.llm_ms);

  return (
    <div className="space-y-5">
      {/* Top Bar: Sub-tabs + Period/Subject Filters */}
      <div className="cosmic-card border border-white/10 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#090d20] p-1 rounded-xl border border-white/10 w-fit">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'overview'
                ? 'bg-rose-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{isQtndReadOnly ? 'Chẩn đoán truy vấn RAG' : 'Observability & Token Accounting'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('feedback')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'feedback'
                ? 'bg-violet-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Feedback Loop AI</span>
            {openIssues > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white">
                {openIssues}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cache_reindex')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'cache_reindex'
                ? 'bg-cyan-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isQtndReadOnly ? 'Sức khỏe Chunking & Embedding (Chỉ đọc)' : 'Semantic Cache & Auto-Reindex'}</span>
            {(ragHealthBadge.active || ragHealthBadge.hasDrift || ragHealthBadge.needsReindex > 0) && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  ragHealthBadge.active
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-amber-500 text-slate-950 font-bold'
                }`}
              >
                {ragHealthBadge.active ? 'RUN' : ragHealthBadge.needsReindex}
              </span>
            )}
          </button>
        </div>

        {subTab === 'overview' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={days}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setLogPage(1);
              }}
              aria-label="Khoảng thời gian thống kê"
              className="px-3 py-1.5 rounded-lg bg-[#090d20] border border-white/10 text-xs text-white"
            >
              <option value={7}>7 ngày gần nhất</option>
              <option value={30}>30 ngày gần nhất</option>
              <option value={90}>90 ngày gần nhất</option>
            </select>

            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setLogPage(1);
              }}
              aria-label="Lọc theo môn học"
              className="px-3 py-1.5 rounded-lg bg-[#090d20] border border-white/10 text-xs text-white"
            >
              {SUBJECT_OPTIONS.map((s) => (
                <option key={s.id || 'all'} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              disabled={loadingSummary}
              className="px-3 py-1.5 rounded-lg border border-white/10 bg-[#090d20] hover:border-rose-500/40 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        )}
      </div>

      {subTab === 'feedback' ? (
        <AiFeedbackLoopPanel variant={isQtndReadOnly ? 'qtnd' : 'qtv'} />
      ) : subTab === 'cache_reindex' ? (
        <AiCacheAndReindexPanel
          onHealthUpdate={handleRagHealthUpdate}
          readOnly={isQtndReadOnly}
        />
      ) : (
        <>
          {summaryError && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
              {summaryError}
            </div>
          )}

          {/* 6 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <div className="cosmic-card border border-white/10 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Tổng truy vấn RAG ({days} ngày)</span>
                <Database className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-2xl font-bold text-white">
                {summary ? fmtNum(summary.totals.queries) : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                Cache hit: <strong className="text-cyan-300">{summary ? pct(summary.totals.cacheHitRate) : '—'}</strong>
                {' · '}Phòng thi: <strong className="text-amber-300">{summary ? fmtNum(summary.totals.examModeCount) : '—'}</strong>
              </div>
            </div>

            <div className="cosmic-card border border-white/10 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Token tiêu thụ &amp; Chi phí ước tính</span>
                <Coins className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white">
                {summary ? fmtNum(summary.tokens.totalTokens) : '—'}
                <span className="text-xs font-semibold text-amber-300 ml-2">
                  (~${summary ? summary.tokens.estimatedCostUsd.toFixed(4) : '0.0000'})
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Prompt: <strong className="text-slate-200">{summary ? fmtNum(summary.tokens.promptTokens) : '—'}</strong>
                {' · '}Completion: <strong className="text-slate-200">{summary ? fmtNum(summary.tokens.completionTokens) : '—'}</strong>
              </div>
            </div>

            <div className="cosmic-card border border-white/10 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Tỷ lệ bám kho nội bộ (Grounded)</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-emerald-300">
                {summary ? pct(summary.totals.groundedRate) : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                Grounded: <strong className="text-slate-200">{summary ? fmtNum(summary.totals.groundedCount) : '—'}</strong>
                {' / '}Tầng 1: <strong className="text-slate-200">{summary ? fmtNum(summary.totals.tier1Count) : '—'}</strong>
              </div>
            </div>

            <div className="cosmic-card border border-white/10 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Rơi sang Tầng 2/3 &amp; IDK</span>
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-2xl font-bold text-rose-300">
                {summary ? pct(summary.totals.fallbackOrIdkRate) : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                Tầng 2: <strong className="text-cyan-300">{summary ? fmtNum(summary.totals.tier2Count) : '—'}</strong>
                {' · '}Tầng 3: <strong className="text-amber-300">{summary ? fmtNum(summary.totals.tier3Count) : '—'}</strong>
                {' · '}IDK: <strong className="text-rose-300">{summary ? fmtNum(summary.totals.idkCount) : '—'}</strong>
              </div>
            </div>

            <div className="cosmic-card border border-white/10 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Độ trễ trung bình / P95</span>
                <Gauge className="w-4 h-4 text-violet-400" />
              </div>
              <div className="text-2xl font-bold text-white">
                {summary ? `${Math.round(summary.latency.avgMs)} ms` : '—'}
                <span className="text-xs font-semibold text-violet-300 ml-2">
                  P95: {summary ? `${Math.round(summary.latency.p95Ms)} ms` : '—'}
                </span>
              </div>
              {/* 4-stage Latency Breakdown Bar */}
              <div className="space-y-1">
                <div className="h-2 w-full rounded-full overflow-hidden bg-slate-800 flex">
                  <div
                    className="bg-sky-400"
                    style={{ width: `${(lb.rewrite_ms / lbSum) * 100}%` }}
                    title={`Rewrite: ${lb.rewrite_ms}ms`}
                  />
                  <div
                    className="bg-emerald-400"
                    style={{ width: `${(lb.retrieve_ms / lbSum) * 100}%` }}
                    title={`Retrieve: ${lb.retrieve_ms}ms`}
                  />
                  <div
                    className="bg-amber-400"
                    style={{ width: `${(lb.rerank_ms / lbSum) * 100}%` }}
                    title={`Rerank: ${lb.rerank_ms}ms`}
                  />
                  <div
                    className="bg-violet-500"
                    style={{ width: `${(lb.llm_ms / lbSum) * 100}%` }}
                    title={`LLM: ${lb.llm_ms}ms`}
                  />
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-slate-400">
                  <span>RW {Math.round(lb.rewrite_ms)}ms</span>
                  <span>RET {Math.round(lb.retrieve_ms)}ms</span>
                  <span>RR {Math.round(lb.rerank_ms)}ms</span>
                  <span>LLM {Math.round(lb.llm_ms)}ms</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubTab('feedback')}
              className="cosmic-card border border-white/10 hover:border-violet-500/40 rounded-2xl p-4 space-y-1.5 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Phản hồi AI cần QTND xử lý</span>
                <Cpu className="w-4 h-4 text-violet-400" />
              </div>
              <div className="text-2xl font-bold text-white">
                {summary ? fmtNum(summary.feedback.openIssues) : '—'}
                <span className="text-xs font-semibold text-emerald-300 ml-2">
                  ({summary ? fmtNum(summary.feedback.resolvedIssues) : 0} đã xử lý)
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Hữu ích: <strong className="text-emerald-300">{summary ? fmtNum(summary.feedback.helpfulCount) : 0}</strong>
                {' · '}Chưa hữu ích: <strong className="text-amber-300">{summary ? fmtNum(summary.feedback.notHelpfulCount) : 0}</strong>
                {' · '}Báo sai: <strong className="text-rose-300">{summary ? fmtNum(summary.feedback.reportedCount) : 0}</strong>
              </div>
            </button>
          </div>

          {/* Breakdown by Subject */}
          {summary && summary.bySubject.length > 0 && (
            <div className="cosmic-card border border-white/10 rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-bold text-white">Hiệu năng RAG theo môn học</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-2 pr-3">Môn</th>
                      <th className="py-2 pr-3 text-right">Truy vấn</th>
                      <th className="py-2 pr-3 text-right">Grounded</th>
                      <th className="py-2 pr-3 text-right">Tầng 2/3</th>
                      <th className="py-2 pr-3 text-right">IDK</th>
                      <th className="py-2 pr-3 text-right">Tokens</th>
                      <th className="py-2 text-right">Trễ TB</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {summary.bySubject.map((row) => (
                      <tr key={row.subjectId}>
                        <td className="py-2 pr-3 font-mono font-semibold text-cyan-300">
                          {row.subjectId}
                        </td>
                        <td className="py-2 pr-3 text-right">{fmtNum(row.queries)}</td>
                        <td className="py-2 pr-3 text-right text-emerald-300">
                          {pct(row.groundedRate)}
                        </td>
                        <td className="py-2 pr-3 text-right text-amber-300">{fmtNum(row.externalCount)}</td>
                        <td className="py-2 pr-3 text-right text-rose-300">{fmtNum(row.idkCount)}</td>
                        <td className="py-2 pr-3 text-right font-mono">{fmtNum(row.totalTokens)}</td>
                        <td className="py-2 text-right font-mono">{Math.round(row.avgLatencyMs)}ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Query Logs Table */}
          <div className="cosmic-card border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-white">
                  Nhật ký truy vấn RAG (`rag_query_logs`)
                </h4>
                <p className="text-xs text-slate-400">
                  Hiển thị {fmtNum(logTotal)} lượt truy vấn khớp bộ lọc trong {days} ngày gần nhất.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Tìm câu hỏi…"
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-[#090d20] border border-white/10 text-xs text-white w-48"
                  />
                </div>
                <select
                  value={sourceTierFilter}
                  onChange={(e) => {
                    setSourceTierFilter(e.target.value);
                    setLogPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#090d20] border border-white/10 text-xs text-white"
                >
                  <option value="">Mọi tầng nguồn</option>
                  <option value="internal_rag">Tầng 1 (internal_rag)</option>
                  <option value="official_edu">Tầng 2 (official_edu)</option>
                  <option value="external_general">Tầng 3 (external_general)</option>
                </select>
                <select
                  value={groundedFilter}
                  onChange={(e) => {
                    setGroundedFilter(e.target.value);
                    setLogPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#090d20] border border-white/10 text-xs text-white"
                >
                  <option value="">Mọi Grounded</option>
                  <option value="true">Grounded</option>
                  <option value="false">Chưa Grounded</option>
                </select>
                <select
                  value={idkFilter}
                  onChange={(e) => {
                    setIdkFilter(e.target.value);
                    setLogPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#090d20] border border-white/10 text-xs text-white"
                >
                  <option value="">IDK: Tất cả</option>
                  <option value="true">Chỉ IDK</option>
                  <option value="false">Không IDK</option>
                </select>
              </div>
            </div>

            {loadingLogs ? (
              <p className="text-xs text-slate-400 py-6 text-center">Đang tải nhật ký truy vấn…</p>
            ) : logs.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Chưa có bản ghi `rag_query_logs` nào trong khoảng thời gian này.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-2 pr-3">Câu hỏi &amp; Viết lại</th>
                      <th className="py-2 pr-3">Môn / Tầng</th>
                      <th className="py-2 pr-3">Top Scores &amp; Docs</th>
                      <th className="py-2 pr-3 text-right">Tokens</th>
                      <th className="py-2 pr-3 text-right">Độ trễ</th>
                      <th className="py-2 text-right">Feedback</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {logs.map((row) => (
                      <tr key={row.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 max-w-sm">
                          <div className="font-medium text-white line-clamp-2">{row.query}</div>
                          {row.rewrittenQuery && row.rewrittenQuery !== row.query && (
                            <div className="text-[11px] text-cyan-300/80 line-clamp-1 mt-0.5">
                              ↳ {row.rewrittenQuery}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {row.modelUsed || row.mode}
                            {row.cacheHit ? ' · CACHE' : ''}
                            {row.isExamMode ? ' · PHÒNG THI' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <div className="font-mono text-[11px] text-slate-300">
                            {row.subjectId || 'CHUNG'}
                          </div>
                          <span
                            className={`inline-flex mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              row.sourceTier === 'internal_rag'
                                ? row.grounded
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                                : row.sourceTier === 'official_edu'
                                  ? 'bg-cyan-500/15 text-cyan-300'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {row.isIdk ? 'IDK' : row.sourceTier}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">
                          <div className="text-slate-300">
                            {row.topScores.length > 0 ? row.topScores.slice(0, 3).join(', ') : '—'}
                          </div>
                          {row.retrievedDocIds.length > 0 && (
                            <div className="text-[10px] text-emerald-300/90 truncate max-w-[160px]">
                              {row.retrievedDocIds.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono whitespace-nowrap">
                          {row.totalTokens != null ? (
                            <div>
                              <div className="text-white">{fmtNum(row.totalTokens)}</div>
                              <div className="text-[10px] text-slate-500">
                                {row.promptTokens ?? 0}/{row.completionTokens ?? 0}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono whitespace-nowrap">
                          <div>{row.latencyMs != null ? `${row.latencyMs}ms` : '—'}</div>
                          {row.latencyBreakdown && typeof row.latencyBreakdown.llm_ms === 'number' && (
                            <div className="text-[10px] text-slate-500">
                              R:{row.latencyBreakdown.retrieve_ms ?? 0} L:{row.latencyBreakdown.llm_ms}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {row.reportReason ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-semibold">
                              Báo sai
                            </span>
                          ) : row.helpful === false ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                              Chưa hữu ích
                            </span>
                          ) : row.helpful === true ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                              Hữu ích
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {logTotalPages > 1 && (
              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs text-slate-400">
                <span>
                  Trang {logPage} / {logTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={logPage <= 1}
                    onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={logPage >= logTotalPages}
                    onClick={() => setLogPage((p) => Math.min(logTotalPages, p + 1))}
                    className="px-2.5 py-1 rounded border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
