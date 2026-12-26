import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  aiApi,
  type RagHealthResponse,
  type RagReindexRunItem,
} from '../../services/aiApi';
import { formatApiError } from '../../services/http/apiClient';

interface AiCacheAndReindexPanelProps {
  onHealthUpdate?: (health: RagHealthResponse) => void;
  readOnly?: boolean;
}

const fmtNum = (n: number): string => n.toLocaleString('vi-VN');
const pct = (rate: number): string => `${(rate * 100).toFixed(1)}%`;

const formatDateTime = (raw: string | null | undefined): string => {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const statusBadge = (status: RagReindexRunItem['status']): { label: string; cls: string } => {
  switch (status) {
    case 'queued':
      return { label: 'Đang chờ hàng đợi', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' };
    case 'running':
      return { label: 'Đang lập chỉ mục', cls: 'bg-amber-500/20 text-amber-200 border-amber-500/30' };
    case 'completed':
      return { label: 'Hoàn tất', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
    case 'failed':
      return { label: 'Thất bại', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' };
    default:
      return { label: 'Đã hủy', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
  }
};

export const AiCacheAndReindexPanel: React.FC<AiCacheAndReindexPanelProps> = ({
  onHealthUpdate,
  readOnly = false,
}) => {
  const [health, setHealth] = useState<RagHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Cache clear states
  const [confirmClearScope, setConfirmClearScope] = useState<'all' | 'mismatched_model' | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  // Reindex states
  const [reindexMode, setReindexMode] = useState<'mismatched_only' | 'all'>('mismatched_only');
  const [confirmReindexOpen, setConfirmReindexOpen] = useState(false);
  const [triggeringReindex, setTriggeringReindex] = useState(false);
  const [trackedRun, setTrackedRun] = useState<RagReindexRunItem | null>(null);

  const onHealthUpdateRef = useRef(onHealthUpdate);
  onHealthUpdateRef.current = onHealthUpdate;

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await aiApi.getRagHealth();
      setHealth(res);
      onHealthUpdateRef.current?.(res);
      if (res.reindex.activeRun) {
        setTrackedRun(res.reindex.activeRun);
      }
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải trạng thái Semantic Cache & Embedding Model.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  // Poll tiến độ reindex realtime mỗi 2 giây khi đang queued / running
  const activeRunUuid = trackedRun?.runUuid;
  const activeRunStatus = trackedRun?.status;

  useEffect(() => {
    if (!activeRunUuid || (activeRunStatus !== 'queued' && activeRunStatus !== 'running')) {
      return;
    }
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const res = await aiApi.getReindexRun(activeRunUuid);
        if (cancelled) return;
        setTrackedRun(res.run);
        if (res.run.status !== 'queued' && res.run.status !== 'running') {
          void loadHealth();
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời trong lúc polling
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeRunUuid, activeRunStatus, loadHealth]);

  const canManageCache = !readOnly && Boolean(health?.permissions?.canManageCache);
  const canTriggerReindex = !readOnly && Boolean(health?.permissions?.canTriggerReindex);
  const isReindexActive =
    trackedRun !== null && (trackedRun.status === 'queued' || trackedRun.status === 'running');

  const handleClearCache = async (scope: 'all' | 'mismatched_model') => {
    if (!canManageCache) return;
    setClearingCache(true);
    setError('');
    setNotice('');
    try {
      const res = await aiApi.clearSemanticCache(scope);
      setConfirmClearScope(null);
      setNotice(
        scope === 'all'
          ? `Đã xóa toàn bộ ${fmtNum(res.deletedEntries)} bản ghi Semantic Cache (đã ghi Audit Log).`
          : `Đã dọn ${fmtNum(res.deletedEntries)} bản ghi cache hết hạn hoặc lệch embedding model.`,
      );
      await loadHealth();
    } catch (err) {
      setError(formatApiError(err, 'Không thể xóa Semantic Cache.'));
    } finally {
      setClearingCache(false);
    }
  };

  const handleTriggerReindex = async () => {
    if (!canTriggerReindex || isReindexActive) return;
    setTriggeringReindex(true);
    setError('');
    setNotice('');
    try {
      const res = await aiApi.triggerRagReindex(reindexMode);
      setConfirmReindexOpen(false);
      setTrackedRun(res.run);
      setNotice(res.message);
      if (!res.queued) {
        await loadHealth();
      }
    } catch (err) {
      setError(formatApiError(err, 'Không thể kích hoạt tiến trình lập chỉ mục lại RAG.'));
    } finally {
      setTriggeringReindex(false);
    }
  };

  if (loading && !health) {
    return (
      <div className="cosmic-card border border-white/10 rounded-2xl p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
        <span>Đang kiểm tra trạng thái Semantic Cache &amp; Embedding Model…</span>
      </div>
    );
  }

  const emb = health?.embedding;
  const cache = health?.semanticCache;
  const recentRuns = health?.reindex.recentRuns ?? [];

  return (
    <div className="space-y-5">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            <span>Semantic Cache dùng chung &amp; Auto-Reindex Embedding Model</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Bộ đệm ngữ nghĩa PostgreSQL Dual-Mode (`rag_semantic_cache`) kèm bảo vệ số liệu Toán/Lí/Hóa &amp; lập chỉ mục cuốn chiếu không gián đoạn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadHealth()}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg border border-white/10 bg-[#090d20] hover:border-cyan-500/40 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-rose-300 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-300 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Model Drift / Dim Mismatch Warning Banners */}
      {emb?.hasModelDrift && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-100 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-amber-200">
              Phát hiện lệch Embedding Model (Model Drift) trên {fmtNum(emb.mismatchedDocsCount)} tài liệu đã duyệt
            </div>
            <p className="text-amber-100/85">
              Mô hình đang cấu hình là <code className="px-1.5 py-0.5 rounded bg-black/30 font-mono">{emb.configuredModel}</code>, nhưng trong kho vẫn còn các đoạn văn bản được lập chỉ mục bằng mô hình khác. Hãy chạy <strong>Lập chỉ mục lại cuốn chiếu (Chỉ tài liệu lệch model)</strong> để đồng bộ lại không gian vector mà không làm gián đoạn học sinh.
            </p>
          </div>
        </div>
      )}

      {emb?.dimMismatchWarning && (
        <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-100 flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-sky-200">Cảnh báo khác kích thước vector pgvector (Dual-Mode Fallback đang bảo vệ)</div>
            <p className="mt-1 text-sky-100/85">{emb.dimMismatchWarning}</p>
          </div>
        </div>
      )}

      {/* Top 2-column grid: Semantic Cache Card + Embedding Model Card */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Card 1: Shared Semantic Cache */}
        <div className="cosmic-card border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <span>Semantic Cache dùng chung (PostgreSQL)</span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Phân vùng theo môn/chủ đề/tier/phòng thi/model · Numeric Guard bật · Kiểm chứng `rag_version` realtime
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                cache?.enabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-slate-500/15 text-slate-300 border-slate-500/30'
              }`}
            >
              {cache?.enabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#090d20] border border-white/5">
              <div className="text-[10px] text-slate-400">Entry hoạt động</div>
              <div className="text-lg font-bold text-white mt-0.5">
                {cache ? fmtNum(cache.activeEntries) : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                Hết hạn: {cache ? fmtNum(cache.expiredEntries) : 0}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#090d20] border border-white/5">
              <div className="text-[10px] text-slate-400">Tổng lượt Hit</div>
              <div className="text-lg font-bold text-cyan-300 mt-0.5">
                {cache ? fmtNum(cache.totalHits) : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                7 ngày: {cache ? pct(cache.hitRate7d) : '0.0%'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#090d20] border border-white/5">
              <div className="text-[10px] text-slate-400">Ngưỡng Cosine</div>
              <div className="text-lg font-bold text-emerald-300 mt-0.5">
                {cache ? `≥ ${cache.threshold.toFixed(2)}` : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                TTL: {cache ? `${Math.round(cache.ttlSeconds / 3600)}h` : '24h'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#090d20] border border-white/5">
              <div className="text-[10px] text-slate-400">Lệch model</div>
              <div
                className={`text-lg font-bold mt-0.5 ${
                  (cache?.mismatchedModelEntries ?? 0) > 0 ? 'text-amber-300' : 'text-slate-200'
                }`}
              >
                {cache ? fmtNum(cache.mismatchedModelEntries) : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                {cache?.pgvectorActive ? 'pgvector HNSW' : 'JSONB NumPy'}
              </div>
            </div>
          </div>

          {canManageCache ? (
            <div className="pt-2 border-t border-white/10 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={clearingCache}
                  onClick={() => setConfirmClearScope('mismatched_model')}
                  className="px-3 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Dọn cache hết hạn / lệch model</span>
                </button>
                <button
                  type="button"
                  disabled={clearingCache}
                  onClick={() => setConfirmClearScope('all')}
                  className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa toàn bộ Semantic Cache</span>
                </button>
              </div>

              {confirmClearScope && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>
                    {confirmClearScope === 'all'
                      ? 'Xác nhận xóa toàn bộ Semantic Cache dùng chung? Thao tác sẽ được ghi vào Audit Log.'
                      : 'Xác nhận dọn các bản ghi Semantic Cache đã hết hạn hoặc thuộc mô hình embedding cũ?'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmClearScope(null)}
                      disabled={clearingCache}
                      className="px-2.5 py-1 rounded-lg border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleClearCache(confirmClearScope)}
                      disabled={clearingCache}
                      className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      {clearingCache && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>Xác nhận xóa</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-2 border-t border-white/10 text-[11px] text-slate-400">
              Chỉ Quản trị viên có quyền <code className="font-mono text-slate-300">system.config</code> mới có thể xóa Semantic Cache thủ công.
            </div>
          )}
        </div>

        {/* Card 2: Embedding Model & Drift Distribution */}
        <div className="cosmic-card border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-violet-400" />
                <span>Trạng thái Embedding Model &amp; Model Drift</span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                So khớp mô hình hiện hành với phân bố thực tế trong `tai_lieu_tri_thuc_doan`
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                emb?.hasModelDrift
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              }`}
            >
              {emb?.hasModelDrift ? 'CÓ LỆCH MODEL' : 'ĐỒNG BỘ'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#090d20] border border-white/5 space-y-1">
              <div className="text-[10px] text-slate-400">Model hiện hành</div>
              <div className="font-mono font-bold text-cyan-300 break-all">
                {emb?.configuredModel || '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                Provider: {emb?.embedProvider || '—'} · Chiều: {emb?.configuredDim ?? 0}d
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#090d20] border border-white/5 space-y-1">
              <div className="text-[10px] text-slate-400">Hạ tầng Vector &amp; Tài liệu</div>
              <div className="font-semibold text-white">
                {emb ? `${fmtNum(emb.syncedDocsCount)} / ${fmtNum(emb.approvedDocsTotal)} tài liệu đồng bộ` : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                {emb?.pgvectorInstalled
                  ? `pgvector ${emb.pgvectorColumnType}(${emb.pgvectorColumnDim ?? '?'})`
                  : 'Chế độ JSONB NumPy'}
                {' · '}
                Python: {emb?.pythonReachable ? 'Online' : 'Offline'}
              </div>
            </div>
          </div>

          {/* Model distribution table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-1.5 pr-3">Embedding Model trong DB</th>
                  <th className="py-1.5 pr-3 text-right">Tài liệu</th>
                  <th className="py-1.5 pr-3 text-right">Số đoạn</th>
                  <th className="py-1.5 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-200">
                {emb && emb.modelDistribution.length > 0 ? (
                  emb.modelDistribution.map((row) => (
                    <tr key={row.embeddingModel}>
                      <td className="py-1.5 pr-3 font-mono text-[11px]">{row.embeddingModel}</td>
                      <td className="py-1.5 pr-3 text-right">{fmtNum(row.docCount)}</td>
                      <td className="py-1.5 pr-3 text-right">{fmtNum(row.chunkCount)}</td>
                      <td className="py-1.5 text-right">
                        {row.isCurrent ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Khớp</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-semibold">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Lệch model</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-3 text-center text-slate-500">
                      Chưa có đoạn tài liệu đã duyệt nào trong `tai_lieu_tri_thuc_doan`.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Card 3: Rolling Auto-Reindex Control & Realtime Progress */}
      <div className="cosmic-card border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-rose-400" />
              <span>Lập chỉ mục lại toàn bộ an toàn (Rolling Auto-Reindex)</span>
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Chạy cuốn chiếu từng tài liệu qua hàng đợi bất đồng bộ với khóa chống chạy trùng PostgreSQL. Học sinh vẫn tra cứu liên tục trong lúc reindex; Semantic Cache cũ tự động xóa sau khi hoàn tất.
            </p>
          </div>

          {canTriggerReindex && (
            <button
              type="button"
              disabled={isReindexActive || triggeringReindex}
              onClick={() => setConfirmReindexOpen(true)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-md shadow-rose-600/25 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isReindexActive || triggeringReindex ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>
                {isReindexActive ? 'Đang chạy Reindex…' : 'Lập chỉ mục lại toàn bộ'}
              </span>
            </button>
          )}
        </div>

        {/* Mode selector (only interactive when QTV can trigger) */}
        {canTriggerReindex ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label
              className={`p-3.5 rounded-xl border text-xs cursor-pointer transition flex items-start gap-3 ${
                reindexMode === 'mismatched_only'
                  ? 'border-cyan-500/50 bg-cyan-500/10 text-white'
                  : 'border-white/10 bg-[#090d20] text-slate-300 hover:border-white/20'
              }`}
            >
              <input
                type="radio"
                name="rag-reindex-mode"
                value="mismatched_only"
                checked={reindexMode === 'mismatched_only'}
                disabled={isReindexActive}
                onChange={() => setReindexMode('mismatched_only')}
                className="mt-0.5 accent-cyan-500"
              />
              <div>
                <div className="font-bold">
                  Chỉ tài liệu lệch model / chưa lập chỉ mục (Khuyến nghị)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Dự kiến xử lý <strong className="text-cyan-300">{fmtNum(emb?.needsReindexCount ?? 0)}</strong> tài liệu (lệch model: {fmtNum(emb?.mismatchedDocsCount ?? 0)}, chưa index/stale: {fmtNum(emb?.unindexedOrStaleDocsCount ?? 0)}).
                </div>
              </div>
            </label>

            <label
              className={`p-3.5 rounded-xl border text-xs cursor-pointer transition flex items-start gap-3 ${
                reindexMode === 'all'
                  ? 'border-rose-500/50 bg-rose-500/10 text-white'
                  : 'border-white/10 bg-[#090d20] text-slate-300 hover:border-white/20'
              }`}
            >
              <input
                type="radio"
                name="rag-reindex-mode"
                value="all"
                checked={reindexMode === 'all'}
                disabled={isReindexActive}
                onChange={() => setReindexMode('all')}
                className="mt-0.5 accent-rose-500"
              />
              <div>
                <div className="font-bold">Lập chỉ mục lại toàn bộ tài liệu đã duyệt</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Tái tạo lại toàn bộ vector &amp; chunk cho <strong className="text-rose-300">{fmtNum(emb?.approvedDocsTotal ?? 0)}</strong> tài liệu đã duyệt và xóa toàn bộ Semantic Cache sau khi xong.
                </div>
              </div>
            </label>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-[#090d20] border border-white/10 text-xs text-slate-400">
            Bạn đang xem ở chế độ chỉ đọc. Thao tác kích hoạt <strong>Lập chỉ mục lại toàn bộ</strong> chỉ dành cho Quản trị viên có quyền <code className="font-mono text-slate-300">system.config</code>.
          </div>
        )}

        {/* Confirmation Panel */}
        {confirmReindexOpen && canTriggerReindex && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-slate-200 space-y-3">
            <div className="font-bold text-rose-200">
              Xác nhận kích hoạt Rolling Auto-Reindex ({reindexMode === 'mismatched_only' ? 'Chỉ tài liệu lệch model / stale' : 'Toàn bộ kho đã duyệt'})
            </div>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                Model đích: <code className="font-mono text-cyan-300">{emb?.configuredModel}</code>
              </li>
              <li>
                Số tài liệu dự kiến:{' '}
                <strong>
                  {fmtNum(
                    reindexMode === 'mismatched_only'
                      ? emb?.needsReindexCount ?? 0
                      : emb?.approvedDocsTotal ?? 0,
                  )}
                </strong>{' '}
                (thay thế cuốn chiếu từng tài liệu, không xóa kho trước khi chạy).
              </li>
              <li>Thao tác sẽ được ghi vào Audit Log (`AI_RAG_REINDEX_TRIGGERED`) và tự động dọn Semantic Cache khi hoàn tất.</li>
            </ul>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReindexOpen(false)}
                disabled={triggeringReindex}
                className="px-3 py-1.5 rounded-lg border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleTriggerReindex()}
                disabled={triggeringReindex}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {triggeringReindex && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xác nhận chạy Reindex</span>
              </button>
            </div>
          </div>
        )}

        {/* Active / Tracked Run Live Progress */}
        {trackedRun && (
          <div className="p-4 rounded-xl bg-[#090d20] border border-cyan-500/25 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white">Tiến trình gần nhất</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {trackedRun.runUuid.slice(0, 8)}…
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadge(trackedRun.status).cls}`}
                >
                  {statusBadge(trackedRun.status).label}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                {fmtNum(trackedRun.processedDocs)} / {fmtNum(trackedRun.totalDocs)} tài liệu ({trackedRun.progressPercent}%)
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-800">
              <div
                className={`h-full transition-all duration-300 ${
                  trackedRun.status === 'failed'
                    ? 'bg-rose-500'
                    : trackedRun.status === 'completed'
                      ? 'bg-emerald-500'
                      : 'bg-cyan-500'
                }`}
                style={{ width: `${trackedRun.progressPercent}%` }}
              />
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
              <span>
                Thành công: <strong className="text-emerald-300">{fmtNum(trackedRun.succeededDocs)}</strong>
              </span>
              <span>
                Thất bại: <strong className="text-rose-300">{fmtNum(trackedRun.failedDocs)}</strong>
              </span>
              <span>
                Bỏ qua: <strong className="text-slate-200">{fmtNum(trackedRun.skippedDocs)}</strong>
              </span>
              <span>
                Cache đã dọn: <strong className="text-cyan-300">{trackedRun.cacheCleared ? 'Có' : 'Chưa'}</strong>
              </span>
            </div>

            {trackedRun.errors.length > 0 && (
              <details className="text-[11px] text-rose-200">
                <summary className="cursor-pointer font-semibold text-rose-300">
                  Xem {trackedRun.errors.length} lỗi tài liệu
                </summary>
                <ul className="mt-2 space-y-1 pl-4 list-disc">
                  {trackedRun.errors.slice(0, 10).map((e, i) => (
                    <li key={`${e.docId}-${i}`}>
                      <code className="font-mono">{e.docId}</code> ({e.title}): {e.error}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {/* Recent Reindex Runs History */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-300">Lịch sử các lượt Reindex gần đây</div>
          {recentRuns.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              Chưa có lượt lập chỉ mục lại toàn bộ nào được thực hiện.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2 pr-3">Thời điểm</th>
                    <th className="py-2 pr-3">Chế độ</th>
                    <th className="py-2 pr-3">Model đích</th>
                    <th className="py-2 pr-3 text-right">Tiến độ</th>
                    <th className="py-2 pr-3">Trạng thái</th>
                    <th className="py-2 text-right">Người kích hoạt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-200">
                  {recentRuns.map((r) => {
                    const badge = statusBadge(r.status);
                    return (
                      <tr key={r.runUuid} className="hover:bg-white/[0.02]">
                        <td className="py-2 pr-3 whitespace-nowrap text-[11px] text-slate-300">
                          {formatDateTime(r.createdAt)}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          {r.mode === 'all' ? 'Toàn bộ kho' : 'Chỉ lệch model / stale'}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-cyan-300">
                          {r.targetEmbeddingModel}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono whitespace-nowrap">
                          {fmtNum(r.succeededDocs)}/{fmtNum(r.totalDocs)}
                          {r.failedDocs > 0 && (
                            <span className="text-rose-300 ml-1">({r.failedDocs} lỗi)</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2 text-right text-[11px] text-slate-400 whitespace-nowrap">
                          {r.triggeredByName || r.triggeredByEmail || 'Hệ thống'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
