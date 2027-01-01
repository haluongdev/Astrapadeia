import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  adminAccountsApi,
  systemSettingsApi,
  vipManagementApi,
  type AdminAccountRow,
  type PaymentRuntimeStatus,
  type VipReportFullResponse,
} from '../services/adminApi';
import { aiApi } from '../services/aiApi';
import { useApp } from '../context/AppContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatAuditActor } from '../utils/qtvPhase2Helpers';
import {
  canSearchAccountsForManualVip,
  validateManualVipGrantInput,
  validateVipRevokeInput,
} from '../utils/qtvPhase3Helpers';
import { buildRiskyActionSummary, isAbortError } from '../utils/qtvPhase4Helpers';
import {
  formatActivationSourceLabel,
  formatPaymentMethodLabel,
  resolveEffectiveSubscriptionStatus,
  resolveVipPanelPermissions,
  validateCancelPendingInput,
  validateCustomDateRange,
} from '../utils/qtvBillingHelpers';
import { DualRevenueBarChart } from './admin/DualRevenueBarChart';
import {
  CANONICAL_DEFAULT_PLAN_FEATURES,
  CANONICAL_DEFAULT_PLAN_LIMITS,
  extractPlanBenefitLabels,
  hasPlanBenefitsDraftChanged,
  parsePlanBenefitsForEditor,
  type ParsedPlanBenefitsEditorState,
} from '../utils/studentPhase2Helpers';
import './QtvSystemPanels.css';

const money = (x: unknown) => Number(x || 0).toLocaleString('vi-VN') + ' ₫';

function formatDt(val?: string | null): string {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString('vi-VN');
}

const SETTING_GROUPS: Record<string, string> = {
  registration_enabled: 'Đăng ký & Tài khoản',
  minimum_password_length: 'Bảo mật & Mật khẩu',
  session_idle_minutes: 'Bảo mật & Phiên',
  ai_enabled: 'Trí tuệ nhân tạo (AI)',
  vip_sales_enabled: 'Gói dịch vụ PRE/VIP',
  free_practice_daily_limit: 'Hạn mức Học tập & AI',
  free_mistake_book_limit: 'Hạn mức Học tập & AI',
  free_ai_daily_limit: 'Hạn mức Học tập & AI',
  vip_ai_daily_limit: 'Hạn mức Học tập & AI',
};

const SETTING_LABELS: Record<string, string> = {
  registration_enabled: 'Cho phép đăng ký tài khoản mới',
  minimum_password_length: 'Độ dài mật khẩu tối thiểu (8–128)',
  ai_enabled: 'Bật Trợ lý AI toàn hệ thống',
  vip_sales_enabled: 'Cho phép mở bán gói PRE/VIP',
  session_idle_minutes: 'Thời gian tự hết hạn phiên (5–240 phút)',
  free_practice_daily_limit: 'Hạn mức câu luyện tập/ngày (Miễn phí · 1–500)',
  free_mistake_book_limit: 'Sổ câu sai tối đa (Miễn phí · 1–1000)',
  free_ai_daily_limit: 'Hạn mức lượt hỏi AI/ngày (Miễn phí · 1–200)',
  vip_ai_daily_limit: 'Hạn mức lượt hỏi AI/ngày (PRE/VIP · 1–500)',
};

function formatActorLabel(actorName?: string | null, actorEmail?: string | null, actorId?: string | null): string {
  const name = (actorName || '').trim();
  const email = (actorEmail || '').trim();
  if (name && email) return `${name} (${email})`;
  if (name) return name;
  if (email) return email;
  return actorId || 'Hệ thống';
}

export function SYSSettingsReal() {
  const [items, setItems] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai'>('gemini');
  const [savedAiProvider, setSavedAiProvider] = useState<string>('');
  const [aiModel, setAiModel] = useState('gemini-2.5-flash');
  const [aiKey, setAiKey] = useState('');
  const [aiInfo, setAiInfo] = useState<{ configured: boolean; maskedKey: string; source: string; pythonAiReachable: boolean } | null>(null);
  const [aiTestMsg, setAiTestMsg] = useState('');
  const [aiTesting, setAiTesting] = useState(false);
  const [aiConfirmOpen, setAiConfirmOpen] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);

  const refresh = useCallback(() => {
    setBusy(true);
    systemSettingsApi
      .list()
      .then((d) => {
        setItems(d.items || []);
        setHistory(Array.isArray(d.history) ? d.history : []);
        setError('');
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));

    aiApi
      .getConfig()
      .then((c) => {
        const provider = c.provider === 'openai' ? 'openai' : 'gemini';
        setAiProvider(provider);
        setSavedAiProvider(provider);
        setAiModel(c.model || 'gemini-2.5-flash');
        setAiInfo({
          configured: c.configured,
          maskedKey: c.maskedKey,
          source: c.source,
          pythonAiReachable: c.pythonAiReachable,
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function saveSetting(row: any) {
    const label = SETTING_LABELS[row.key] || row.key;
    if (!window.confirm(`Xác nhận lưu cấu hình "${label}" = ${String(row.value)}?`)) return;
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const d = await systemSettingsApi.update(row.key, row.value);
      setMessage(d.applied ? `Đã lưu và áp dụng "${label}" trên máy chủ.` : `Đã lưu cấu hình "${label}" (chưa tự động enforce trên luồng ngoài QTV).`);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const filteredItems = items.filter((r) => {
    const kw = search.trim().toLowerCase();
    if (!kw) return true;
    const label = (SETTING_LABELS[r.key] || r.key).toLowerCase();
    const grp = (SETTING_GROUPS[r.key] || r.group || '').toLowerCase();
    return r.key.toLowerCase().includes(kw) || label.includes(kw) || grp.includes(kw);
  });

  return (
    <div className="qtv-sys-root space-y-5">
      <div className="qtv-sys-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="qtv-sys-text-primary font-bold text-base">Cấu hình tham số hệ thống</h3>
            <p className="qtv-sys-text-muted text-xs mt-0.5">
              Toàn bộ cấu hình đăng ký, mở bán PRE/VIP, bảo mật phiên và hạn mức luyện tập/AI được áp dụng trực tiếp trên máy chủ.
            </p>
          </div>
          <input
            aria-label="Tìm tham số cấu hình"
            placeholder="Tìm tham số..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm min-h-[36px]"
          />
        </div>

        {error && <p role="alert" className="qtv-sys-alert-error rounded-xl p-3 text-sm font-medium">{error}</p>}
        {message && <p role="status" className="qtv-sys-alert-success rounded-xl p-3 text-sm font-medium">{message}</p>}

        <div className="space-y-3">
          {filteredItems.map((row) => (
            <div key={row.key} className="qtv-sys-card-alt rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="qtv-sys-text-primary font-bold text-sm">{SETTING_LABELS[row.key] || row.key}</span>
                  <span className={`${row.applied ? 'qtv-sys-badge-ok' : 'qtv-sys-badge-warn'} rounded-full px-2 py-0.5 text-[11px] font-semibold`}>
                    {row.applied ? 'Đang áp dụng' : 'Chỉ lưu cấu hình'}
                  </span>
                </div>
                <p className="qtv-sys-text-muted text-xs">
                  Nhóm: {SETTING_GROUPS[row.key] || row.group || 'Chung'} · Key: <code>{row.key}</code>
                  {row.updated_at ? ` · Cập nhật: ${formatDt(row.updated_at)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {typeof row.value === 'boolean' ? (
                  <select
                    aria-label={SETTING_LABELS[row.key] || row.key}
                    className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm min-h-[36px]"
                    value={String(row.value)}
                    onChange={(e) =>
                      setItems((v) => v.map((i) => (i.key === row.key ? { ...i, value: e.target.value === 'true' } : i)))
                    }
                  >
                    <option value="true">Bật</option>
                    <option value="false">Tắt</option>
                  </select>
                ) : (
                  <input
                    aria-label={SETTING_LABELS[row.key] || row.key}
                    className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm w-28 min-h-[36px]"
                    type="number"
                    value={row.value}
                    onChange={(e) =>
                      setItems((v) => v.map((i) => (i.key === row.key ? { ...i, value: Number(e.target.value) } : i)))
                    }
                  />
                )}
                <button
                  type="button"
                  disabled={busy}
                  className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-sm font-semibold min-h-[36px] disabled:opacity-50 cursor-pointer"
                  onClick={() => void saveSetting(row)}
                >
                  Lưu
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* AI Provider Config Panel (preserves existing /api/ai/config contract) */}
      <div className="qtv-sys-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="qtv-sys-text-primary font-bold text-sm">Cấu hình Nhà cung cấp AI (LLM &amp; RAG)</h4>
          <span className={`${aiInfo?.configured ? 'qtv-sys-badge-ok' : 'qtv-sys-badge-warn'} text-xs px-2.5 py-0.5 rounded-full font-semibold`}>
            {aiInfo?.configured ? `Đã cấu hình (${aiInfo.maskedKey} • ${aiInfo.source})` : 'Chưa có API Key'}
          </span>
        </div>
        <p className="qtv-sys-text-muted text-xs">
          Python Vector RAG (:8001):{' '}
          <strong className="qtv-sys-text-primary">
            {aiInfo?.pythonAiReachable ? 'Đang hoạt động' : 'Chưa bật (dùng LLM API trực tiếp + RAG PostgreSQL)'}
          </strong>
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select
            aria-label="Nhà cung cấp AI"
            className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            value={aiProvider}
            onChange={(e) => {
              const p = e.target.value === 'openai' ? 'openai' : 'gemini';
              setAiProvider(p);
              setAiModel(p === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');
            }}
          >
            <option value="gemini">Google Gemini API</option>
            <option value="openai">OpenAI / Tương thích OpenAI</option>
          </select>
          <input
            aria-label="Model AI"
            className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            placeholder="Model (vd: gemini-2.5-flash)"
            value={aiModel}
            onChange={(e) => setAiModel(e.target.value)}
          />
          <input
            aria-label="API Key mới"
            className="qtv-sys-input rounded-lg px-3 py-2 text-sm min-h-[38px]"
            type="password"
            placeholder="Dán API Key mới (không hiển thị lại)"
            value={aiKey}
            onChange={(e) => setAiKey(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={aiSaving}
            className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            onClick={() => setAiConfirmOpen(true)}
          >
            {aiSaving ? 'Đang lưu...' : 'Lưu API Key AI'}
          </button>
          <button
            type="button"
            className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
            disabled={aiTesting}
            onClick={async () => {
              setAiTesting(true);
              setAiTestMsg('');
              try {
                const r = await aiApi.testConfig({ provider: aiProvider, model: aiModel, apiKey: aiKey || undefined });
                setAiTestMsg(r.ok ? `[PASS] ${r.message} Phản hồi: "${r.reply}"` : `[FAIL] ${r.message}`);
              } catch (e) {
                setAiTestMsg(String(e));
              } finally {
                setAiTesting(false);
              }
            }}
          >
            {aiTesting ? 'Đang kiểm tra...' : 'Kiểm tra kết nối AI thật'}
          </button>
        </div>
        {aiTestMsg && <p className="qtv-sys-text-secondary text-xs font-medium">{aiTestMsg}</p>}
      </div>

      {/* Confirmation Modal #3: AI Provider & API Key Update */}
      {aiConfirmOpen && (() => {
        const summaryCopy = buildRiskyActionSummary({
          type: 'ai_provider',
          currentProvider: savedAiProvider,
          nextProvider: aiProvider,
          nextModel: aiModel.trim() || (aiProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'),
          hasNewApiKey: Boolean(aiKey.trim()),
        });
        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="qtv-sys-card rounded-2xl w-full max-w-md p-5 space-y-4">
              <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
                <h5 className="qtv-sys-text-primary font-bold text-sm">{summaryCopy.title}</h5>
                <button
                  type="button"
                  onClick={() => setAiConfirmOpen(false)}
                  className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="qtv-sys-alert-warning rounded-xl p-3 text-xs leading-relaxed">{summaryCopy.warning}</div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sys-border)]">
                <button
                  type="button"
                  disabled={aiSaving}
                  onClick={() => setAiConfirmOpen(false)}
                  className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={aiSaving}
                  onClick={async () => {
                    setAiConfirmOpen(false);
                    setAiSaving(true);
                    setError('');
                    try {
                      await aiApi.updateConfig({
                        provider: aiProvider,
                        model: aiModel,
                        apiKey: aiKey.trim() || undefined,
                      });
                      setAiKey('');
                      setAiTestMsg('Đã lưu cấu hình Nhà cung cấp AI thành công.');
                      refresh();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : String(e));
                    } finally {
                      setAiSaving(false);
                    }
                  }}
                  className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {summaryCopy.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Settings Audit History */}
      {history.length > 0 && (
        <div className="qtv-sys-card rounded-2xl p-5 space-y-3">
          <h4 className="qtv-sys-text-primary font-bold text-sm">Lịch sử thay đổi cấu hình gần đây</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {history.map((h) => (
              <div key={h.id} className="qtv-sys-card-alt rounded-lg p-2.5 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <strong className="qtv-sys-text-primary">{h.key}</strong>:{' '}
                  <span className="qtv-sys-text-secondary">
                    {String(h.details?.old ?? '—')} → {String(h.details?.new ?? '—')}
                  </span>
                </div>
                <div className="qtv-sys-text-muted">
                  {formatActorLabel(h.actor_name, h.actor_email, h.actor_id)} · {formatDt(h.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function SYSVipReal() {
  const { currentUser } = useApp();
  const perms = useMemo(() => resolveVipPanelPermissions(currentUser), [currentUser]);
  const canSearchAccounts = canSearchAccountsForManualVip(currentUser);

  const [paymentRuntime, setPaymentRuntime] = useState<PaymentRuntimeStatus | null>(null);
  const [salesToggleConfirm, setSalesToggleConfirm] = useState<boolean | null>(null);
  const [salesToggleBusy, setSalesToggleBusy] = useState(false);

  const [plans, setPlans] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [subSummary, setSubSummary] = useState<Record<string, any> | null>(null);
  const [subTotal, setSubTotal] = useState(0);
  const [subPage, setSubPage] = useState(1);
  const [subStatus, setSubStatus] = useState('');
  const [subSearch, setSubSearch] = useState('');

  // Real transactions
  const [tx, setTx] = useState<any[]>([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txPage, setTxPage] = useState(1);
  const [status, setStatus] = useState('');
  const [txMethod, setTxMethod] = useState('');
  const [search, setSearch] = useState('');

  // Demo transactions (paginated + filtered)
  const [demoTx, setDemoTx] = useState<any[]>([]);
  const [demoTotal, setDemoTotal] = useState(0);
  const [demoPage, setDemoPage] = useState(1);
  const [demoSummaryCounts, setDemoSummaryCounts] = useState<Record<string, number> | null>(null);
  const [demoStatus, setDemoStatus] = useState('');
  const [demoMethod, setDemoMethod] = useState('');
  const [demoSearch, setDemoSearch] = useState('');

  // Stale pending & reconciliation
  const [stale, setStale] = useState<any[]>([]);
  const [demoStale, setDemoStale] = useState<any[]>([]);
  const [reconcileBusy, setReconcileBusy] = useState(false);

  // Revenue report & dual chart
  const [report, setReport] = useState<VipReportFullResponse | null>(null);
  const [reportDays, setReportDays] = useState(30);
  const [customStartInput, setCustomStartInput] = useState('');
  const [customEndInput, setCustomEndInput] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ start: string; end: string } | null>(null);
  const [chartChannel, setChartChannel] = useState<'demo' | 'real'>('demo');
  const chartChannelTouchedRef = useRef(false);
  const [exportingCsv, setExportingCsv] = useState<string | null>(null);

  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const debouncedSubSearch = useDebouncedValue(subSearch, 280);
  const debouncedSearch = useDebouncedValue(search, 280);
  const debouncedDemoSearch = useDebouncedValue(demoSearch, 280);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [disablePlanConfirm, setDisablePlanConfirm] = useState<any | null>(null);

  // Create plan form
  const [planCodeInput, setPlanCodeInput] = useState('');
  const [name, setName] = useState('');
  const [days, setDays] = useState(30);
  const [price, setPrice] = useState(0);
  const [desc, setDesc] = useState('');

  // Edit plan form
  const [editing, setEditing] = useState('');
  const [editName, setEditName] = useState('');
  const [editDays, setEditDays] = useState(30);
  const [editPrice, setEditPrice] = useState(0);
  const [editDesc, setEditDesc] = useState('');
  const [editBenefitsMode, setEditBenefitsMode] = useState<'list' | 'structured'>('list');
  const [editBenefitsListText, setEditBenefitsListText] = useState('');
  const [benefits, setBenefits] = useState(JSON.stringify(CANONICAL_DEFAULT_PLAN_FEATURES, null, 2));
  const [limits, setLimits] = useState(JSON.stringify(CANONICAL_DEFAULT_PLAN_LIMITS, null, 2));
  const [initialBenefitsDraft, setInitialBenefitsDraft] = useState<Pick<
    ParsedPlanBenefitsEditorState,
    'mode' | 'listText' | 'featuresJson' | 'limitsJson'
  > | null>(null);

  const [planHistoryModal, setPlanHistoryModal] = useState<{ plan: any; items: any[] } | null>(null);
  const [txDetailModal, setTxDetailModal] = useState<any | null>(null);

  // Cancel stale pending transaction modal
  const [cancelPendingTarget, setCancelPendingTarget] = useState<any | null>(null);
  const [cancelPendingReason, setCancelPendingReason] = useState('');
  const [cancelPendingStatus, setCancelPendingStatus] = useState<'cancelled' | 'expired'>('cancelled');
  const [cancelPendingBusy, setCancelPendingBusy] = useState(false);
  const [cancelPendingErr, setCancelPendingErr] = useState('');

  // Manual VIP Grant / Extend Modal state
  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [grantTarget, setGrantTarget] = useState('');
  const [grantPlanCode, setGrantPlanCode] = useState('');
  const [grantDurationDays, setGrantDurationDays] = useState('');
  const [grantReason, setGrantReason] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantErr, setGrantErr] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [studentResults, setStudentResults] = useState<AdminAccountRow[]>([]);
  const [studentSearching, setStudentSearching] = useState(false);

  // Revoke VIP Modal state
  const [revokeTarget, setRevokeTarget] = useState<any | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeErr, setRevokeErr] = useState('');

  const rangeQuery = useMemo(
    () =>
      appliedRange
        ? { start: appliedRange.start, end: appliedRange.end || undefined }
        : { days: reportDays },
    [appliedRange, reportDays]
  );

  const reload = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [ov, p, sub, t, r, q, d] = await Promise.all([
        perms.canViewPlans || perms.canViewTransactions || perms.canViewRevenue
          ? vipManagementApi.overview(undefined, signal).catch(() => null)
          : Promise.resolve(null),
        perms.canViewPlans ? vipManagementApi.listPlans(signal) : Promise.resolve({ items: [] }),
        perms.canViewSubscriptions
          ? vipManagementApi.subscriptions({ status: subStatus, q: debouncedSubSearch.trim(), page: subPage, limit: 15 }, signal)
          : Promise.resolve({ items: [], total: 0, page: 1, limit: 15, summary: undefined }),
        perms.canViewTransactions
          ? vipManagementApi.transactionsDetailed(
              {
                status,
                method: txMethod,
                account: debouncedSearch.trim(),
                ...rangeQuery,
                page: txPage,
                limit: 15,
              },
              signal
            )
          : Promise.resolve({ items: [], total: 0, page: 1, limit: 15, providerConfigured: false, note: '' }),
        perms.canViewRevenue ? vipManagementApi.reportFull(rangeQuery, signal) : Promise.resolve(null),
        perms.canViewTransactions
          ? vipManagementApi.reconciliation(signal)
          : Promise.resolve({ items: [], demoStalePending: [], requiresProviderConnection: true, note: '' }),
        perms.canViewTransactions
          ? vipManagementApi.demoTransactions(
              {
                status: demoStatus,
                method: demoMethod,
                q: debouncedDemoSearch.trim(),
                page: demoPage,
                limit: 15,
              },
              signal
            )
          : Promise.resolve({ items: [], total: 0, page: 1, limit: 15, summary: undefined, simulation: true }),
      ]);
      if (signal?.aborted) return;
      const runtime = r?.paymentRuntime || ov?.paymentRuntime || null;
      if (runtime) setPaymentRuntime(runtime);
      setPlans(p.items || []);
      setSubscriptions(sub.items || []);
      setSubSummary(sub.summary || null);
      setSubTotal(Number(sub.total ?? 0));
      setTx(t.items || []);
      setTxTotal(Number(t.total ?? t.items?.length ?? 0));
      setDemoTx(d.items || []);
      setDemoTotal(Number(d.total ?? d.items?.length ?? 0));
      setDemoSummaryCounts(d.summary || null);
      setReport(r);
      setStale(q.items || []);
      setDemoStale(q.demoStalePending || []);
      if (r && !chartChannelTouchedRef.current) {
        const realCount = Number(r.summary?.paid_count ?? 0);
        const isSim = runtime ? runtime.simulationEnabled : true;
        setChartChannel(realCount > 0 && !isSim ? 'real' : realCount > 0 && Number(r.demoSummary?.completed_count ?? 0) === 0 ? 'real' : 'demo');
      }
      setError('');
      setHasLoadedOnce(true);
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) return;
      setError(e instanceof Error ? e.message : String(e));
      setHasLoadedOnce(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [
    perms.canViewPlans,
    perms.canViewSubscriptions,
    perms.canViewTransactions,
    perms.canViewRevenue,
    status,
    txMethod,
    debouncedSearch,
    txPage,
    demoStatus,
    demoMethod,
    debouncedDemoSearch,
    demoPage,
    rangeQuery,
    subStatus,
    debouncedSubSearch,
    subPage,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  // Gợi ý chọn nhanh học sinh chỉ gọi `/api/admin/accounts` khi người dùng có quyền `admin.accounts`
  useEffect(() => {
    if (!grantModalOpen || !canSearchAccounts) {
      setStudentResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setStudentSearching(true);
      void adminAccountsApi
        .list({ q: studentQuery.trim(), role: 'student', status: 'active', page: 1, limit: 8 }, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setStudentResults(Array.isArray(res.items) ? res.items : []);
        })
        .catch((e) => {
          if (!isAbortError(e) && !controller.signal.aborted) setStudentResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setStudentSearching(false);
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [grantModalOpen, canSearchAccounts, studentQuery]);

  const openGrantModal = () => {
    const defaultPlan = plans.find((pl) => pl.active) || plans[0];
    setGrantTarget('');
    setGrantPlanCode(defaultPlan ? String(defaultPlan.code || defaultPlan.id) : 'PRE_30');
    setGrantDurationDays(defaultPlan ? String(defaultPlan.duration_days ?? 30) : '30');
    setGrantReason('');
    setGrantErr('');
    setStudentQuery('');
    setGrantModalOpen(true);
  };

  const submitManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setGrantErr('');
    const check = validateManualVipGrantInput({
      target: grantTarget,
      planCode: grantPlanCode,
      durationDays: grantDurationDays,
      reason: grantReason,
    });
    if (!check.valid || !check.payload) {
      setGrantErr(check.error || 'Dữ liệu cấp/gia hạn VIP không hợp lệ.');
      return;
    }
    setGrantBusy(true);
    try {
      const res = await vipManagementApi.manualGrantSubscription(check.payload);
      const actionText = res.subscription?.isRenewal ? 'Đã gia hạn VIP thành công' : 'Đã cấp gói VIP thành công';
      setMsg(
        `${actionText} cho ${res.account?.email || res.account?.fullName || check.payload.email || check.payload.accountId} (hạn tới ${formatDt(res.subscription?.expiresAt || res.subscription?.ngay_het_han)}).`
      );
      setGrantModalOpen(false);
      await reload();
    } catch (err) {
      setGrantErr(err instanceof Error ? err.message : 'Không thể cấp/gia hạn VIP thủ công.');
    } finally {
      setGrantBusy(false);
    }
  };

  const submitRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setRevokeErr('');
    const check = validateVipRevokeInput({
      subscriptionId: String(revokeTarget.ma_dang_ky || ''),
      reason: revokeReason,
    });
    if (!check.valid || !check.subscriptionId || !check.reason) {
      setRevokeErr(check.error || 'Vui lòng nhập lý do thu hồi hợp lệ.');
      return;
    }
    setRevokeBusy(true);
    try {
      await vipManagementApi.revokeSubscription(check.subscriptionId, check.reason);
      setMsg(
        `Đã thu hồi thuê bao ${check.subscriptionId} (${revokeTarget.email || revokeTarget.full_name}). Tài khoản học sinh đã chuyển về Free ngay lập tức và vẫn giữ nguyên lịch sử học tập.`
      );
      setRevokeTarget(null);
      setRevokeReason('');
      await reload();
    } catch (err) {
      setRevokeErr(err instanceof Error ? err.message : 'Không thể thu hồi gói VIP.');
    } finally {
      setRevokeBusy(false);
    }
  };

  const submitCancelPending = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelPendingTarget) return;
    setCancelPendingErr('');
    const check = validateCancelPendingInput({
      transactionId: String(cancelPendingTarget.id || ''),
      reason: cancelPendingReason,
      status: cancelPendingStatus,
    });
    if (!check.valid || !check.payload) {
      setCancelPendingErr(check.error || 'Vui lòng nhập lý do hợp lệ.');
      return;
    }
    setCancelPendingBusy(true);
    try {
      await vipManagementApi.cancelPendingTransaction(check.payload.id, check.payload.reason, check.payload.status);
      setMsg(
        `Đã đóng giao dịch treo ${cancelPendingTarget.client_reference || cancelPendingTarget.ma_giao_dich || check.payload.id} sang trạng thái "${check.payload.status}" và ghi Audit Log.`
      );
      setCancelPendingTarget(null);
      setCancelPendingReason('');
      await reload();
    } catch (err) {
      setCancelPendingErr(err instanceof Error ? err.message : 'Không thể đóng giao dịch treo.');
    } finally {
      setCancelPendingBusy(false);
    }
  };

  const handleConfirmSalesToggle = async () => {
    if (salesToggleConfirm === null) return;
    setSalesToggleBusy(true);
    setError('');
    setMsg('');
    try {
      await systemSettingsApi.update('vip_sales_enabled', salesToggleConfirm);
      setMsg(
        salesToggleConfirm
          ? 'Đã BẬT mở bán gói PRE/VIP trên toàn hệ thống.'
          : 'Đã TẠM NGƯNG mở bán gói PRE/VIP. Các thuê bao đang hoạt động vẫn giữ nguyên quyền lợi.'
      );
      setSalesToggleConfirm(null);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSalesToggleConfirm(null);
    } finally {
      setSalesToggleBusy(false);
    }
  };

  const handleDownloadCsv = async (kind: 'revenue' | 'real_tx' | 'demo_tx') => {
    setExportingCsv(kind);
    setError('');
    try {
      const blob =
        kind === 'revenue'
          ? await vipManagementApi.reportCsv(rangeQuery)
          : kind === 'real_tx'
            ? await vipManagementApi.transactionsCsv({
                scope: 'real',
                status,
                method: txMethod,
                account: debouncedSearch.trim(),
                ...rangeQuery,
              })
            : await vipManagementApi.transactionsCsv({
                scope: 'demo',
                status: demoStatus === 'overdue_pending' ? 'pending' : demoStatus,
                method: demoMethod,
                account: debouncedDemoSearch.trim(),
                ...rangeQuery,
              });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        kind === 'revenue'
          ? 'astrapeidia-vip-revenue.csv'
          : kind === 'real_tx'
            ? 'astrapeidia-vip-transactions-real.csv'
            : 'astrapeidia-vip-transactions-demo.csv';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xuất được tệp CSV');
    } finally {
      setExportingCsv(null);
    }
  };

  const handleApplyCustomRange = () => {
    const check = validateCustomDateRange(customStartInput, customEndInput);
    if (!check.valid) {
      setError(check.error || 'Khoảng ngày không hợp lệ.');
      return;
    }
    setError('');
    if (!customStartInput.trim()) {
      setAppliedRange(null);
    } else {
      setAppliedRange({ start: customStartInput.trim(), end: customEndInput.trim() });
    }
    setTxPage(1);
  };

  const run = async (action: () => Promise<any>, success: string) => {
    setError('');
    setMsg('');
    try {
      await action();
      setMsg(success);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const edit = (p: any) => {
    const parsed = parsePlanBenefitsForEditor(p.benefits);
    setEditing(p.id);
    setEditName(p.name);
    setEditDays(p.duration_days);
    setEditPrice(Number(p.price_vnd));
    setEditDesc(p.description || '');
    setEditBenefitsMode(parsed.mode);
    setEditBenefitsListText(parsed.listText);
    setBenefits(parsed.featuresJson);
    setLimits(parsed.limitsJson);
    setInitialBenefitsDraft({
      mode: parsed.mode,
      listText: parsed.listText,
      featuresJson: parsed.featuresJson,
      limitsJson: parsed.limitsJson,
    });
  };

  const saveEdit = () =>
    run(async () => {
      await vipManagementApi.updatePlan(editing, {
        name: editName,
        durationDays: Number(editDays),
        priceVnd: Number(editPrice),
        description: editDesc,
      });

      const currentDraft = {
        mode: editBenefitsMode,
        listText: editBenefitsListText,
        featuresJson: benefits,
        limitsJson: limits,
      };
      const benefitsChanged =
        initialBenefitsDraft === null || hasPlanBenefitsDraftChanged(initialBenefitsDraft, currentDraft);

      if (benefitsChanged) {
        if (editBenefitsMode === 'list') {
          const lines = editBenefitsListText
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
          await vipManagementApi.updatePlanBenefits(editing, lines);
        } else {
          await vipManagementApi.updatePlanBenefits(editing, JSON.parse(benefits), JSON.parse(limits));
        }
      }
      setEditing('');
      setInitialBenefitsDraft(null);
    }, 'Đã lưu gói và quyền lợi.');

  const allStalePending = useMemo(
    () => [
      ...stale.map((item) => ({ ...item, _channel: 'real' as const })),
      ...demoStale.map((item) => ({ ...item, _channel: 'demo' as const })),
    ],
    [stale, demoStale]
  );

  const planTotalDemoVnd = useMemo(
    () => (report?.planBreakdown || []).reduce((acc, r) => acc + Number(r.demo_amount_vnd || 0), 0),
    [report]
  );
  const planTotalRealVnd = useMemo(
    () => (report?.planBreakdown || []).reduce((acc, r) => acc + Number(r.real_revenue_vnd || 0), 0),
    [report]
  );
  const methodTotalVnd = useMemo(
    () =>
      (report?.methodBreakdown || []).reduce(
        (acc, r) => acc + Number(r.real_revenue_vnd || 0) + Number(r.demo_amount_vnd || 0),
        0
      ),
    [report]
  );

  return (
    <div className="qtv-sys-root space-y-6">
      {/* Header + Quick Payment Control Bar */}
      <div className="qtv-sys-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="qtv-sys-text-primary font-bold text-base">
              Quản trị Gói PRE/VIP, Thuê bao, Giao dịch &amp; Bảng điều khiển Doanh thu
            </h3>
            <p className="qtv-sys-text-muted text-xs mt-0.5">
              Dữ liệu trực tiếp từ PostgreSQL (múi giờ <code className="font-mono">Asia/Ho_Chi_Minh</code>). Tách bạch hoàn toàn Doanh thu Thực và Giao dịch Mô phỏng.
            </p>
          </div>
          <button
            type="button"
            className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-sm font-semibold cursor-pointer"
            onClick={() => void reload()}
          >
            Tải lại dữ liệu
          </button>
        </div>

        {/* Quick Control Bar: Runtime Mode + Sales Toggle */}
        <div className="qtv-sys-card-alt rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`${
                paymentRuntime?.simulationEnabled !== false ? 'qtv-sys-badge-warn' : 'qtv-sys-badge-ok'
              } rounded-full px-2.5 py-1 font-bold`}
            >
              {paymentRuntime?.simulationEnabled !== false
                ? 'CHẾ ĐỘ MÔ PHỎNG (SANDBOX DEMO)'
                : 'CHẾ ĐỘ THU TIỀN THẬT (PRODUCTION)'}
            </span>
            <span
              className={`${
                paymentRuntime?.salesEnabled !== false ? 'qtv-sys-badge-ok' : 'qtv-sys-badge-err'
              } rounded-full px-2.5 py-1 font-semibold`}
            >
              {paymentRuntime?.salesEnabled !== false ? 'Mở bán PRE/VIP: Đang BẬT' : 'Mở bán PRE/VIP: Đang TẠM NGƯNG'}
            </span>
            <span className="qtv-sys-badge-neutral rounded-full px-2.5 py-1 font-semibold">
              Cổng thanh toán thật: {paymentRuntime?.providerConfigured ? 'Đã cấu hình khóa' : 'Chưa kết nối'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {perms.canToggleSales && paymentRuntime ? (
              <button
                type="button"
                disabled={salesToggleBusy}
                onClick={() => setSalesToggleConfirm(!paymentRuntime.salesEnabled)}
                className={`qtv-sys-btn rounded-lg px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                  paymentRuntime.salesEnabled ? 'bg-rose-700 hover:bg-rose-800' : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {paymentRuntime.salesEnabled ? 'Tạm ngưng mở bán PRE' : 'Bật lại mở bán PRE'}
              </button>
            ) : (
              <span className="qtv-sys-text-muted text-[11px]">
                Công tắc <code className="font-mono">vip_sales_enabled</code> (chỉ đọc · cần quyền <code className="font-mono">system.config</code>)
              </span>
            )}
          </div>
        </div>

        {/* Permission scope indicator when viewing with partial RBAC permissions */}
        {(!perms.canViewPlans || !perms.canViewTransactions || !perms.canViewRevenue) && (
          <div className="qtv-sys-alert-warning rounded-xl p-3 text-xs font-medium">
            Phiên làm việc hiện tại đang hiển thị theo quyền RBAC được cấp:{' '}
            {[
              perms.canViewPlans ? 'vip.plans' : null,
              perms.canViewTransactions ? 'vip.transactions' : null,
              perms.canViewRevenue ? 'vip.revenue' : null,
            ]
              .filter(Boolean)
              .join(', ')}
            . Các phân mục không thuộc quyền của bạn đã được ẩn để bảo đảm tách bạch dữ liệu.
          </div>
        )}

        {error && <p role="alert" className="qtv-sys-alert-error rounded-xl p-3 text-sm font-medium">{error}</p>}
        {msg && <p role="status" className="qtv-sys-alert-success rounded-xl p-3 text-sm font-medium">{msg}</p>}
      </div>

      {/* Initial Loading Skeleton */}
      {loading && !hasLoadedOnce ? (
        <div className="space-y-4" aria-busy="true" aria-label="Đang tải dữ liệu gói PRE và doanh thu">
          <div className="qtv-sys-card rounded-2xl p-5 space-y-3 animate-pulse">
            <div className="h-4 w-56 rounded bg-slate-700/50" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="h-20 rounded-xl bg-slate-700/35" />
              <div className="h-20 rounded-xl bg-slate-700/35" />
              <div className="h-20 rounded-xl bg-slate-700/35" />
              <div className="h-20 rounded-xl bg-slate-700/35" />
            </div>
          </div>
          <div className="qtv-sys-card rounded-2xl p-5 space-y-3 animate-pulse">
            <div className="h-4 w-64 rounded bg-slate-700/50" />
            <div className="h-40 rounded-xl bg-slate-700/35" />
          </div>
        </div>
      ) : (
      <>

      {/* 1. DUAL-MODE REVENUE & DEMO ANALYTICS (RBAC: vip.revenue) */}
      {perms.canViewRevenue && (
        <section className="qtv-sys-card rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="qtv-sys-text-primary font-bold text-sm">
                1. Bảng điều khiển Doanh thu Thực &amp; Hoạt động Nâng cấp Demo
              </h4>
              <p className="qtv-sys-text-muted text-xs mt-0.5">
                Kỳ báo cáo: <strong className="qtv-sys-text-primary">{report?.range?.start || '—'}</strong> →{' '}
                <strong className="qtv-sys-text-primary">{report?.range?.end || '—'}</strong> ({report?.range?.days ?? reportDays} ngày · Asia/Ho_Chi_Minh)
              </p>
            </div>

            {/* Date range & CSV Export Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Khoảng ngày báo cáo nhanh"
                value={appliedRange ? 'custom' : String(reportDays)}
                onChange={(e) => {
                  if (e.target.value === 'custom') return;
                  setAppliedRange(null);
                  setCustomStartInput('');
                  setCustomEndInput('');
                  setReportDays(Number(e.target.value));
                  setTxPage(1);
                }}
                className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs min-h-[34px]"
              >
                <option value="7">7 ngày</option>
                <option value="30">30 ngày</option>
                <option value="90">90 ngày</option>
                <option value="365">365 ngày</option>
                {appliedRange && <option value="custom">Tùy chọn</option>}
              </select>
              <input
                aria-label="Từ ngày"
                type="date"
                value={customStartInput}
                onChange={(e) => setCustomStartInput(e.target.value)}
                className="qtv-sys-input rounded-lg px-2 py-1 text-xs min-h-[34px]"
              />
              <input
                aria-label="Đến ngày"
                type="date"
                value={customEndInput}
                onChange={(e) => setCustomEndInput(e.target.value)}
                className="qtv-sys-input rounded-lg px-2 py-1 text-xs min-h-[34px]"
              />
              <button
                type="button"
                onClick={handleApplyCustomRange}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-2.5 py-1.5 text-xs font-semibold min-h-[34px] cursor-pointer"
              >
                Lọc ngày
              </button>
              <button
                type="button"
                disabled={exportingCsv === 'revenue'}
                onClick={() => void handleDownloadCsv('revenue')}
                className="qtv-sys-btn rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold min-h-[34px] cursor-pointer disabled:opacity-50"
              >
                {exportingCsv === 'revenue' ? 'Đang xuất...' : 'Xuất CSV Doanh thu'}
              </button>
            </div>
          </div>

          {/* Khối A: Doanh thu Thực (NOT la_demo) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h5 className="qtv-sys-text-secondary font-bold text-xs uppercase tracking-wide">
                A. Doanh thu Thực thu (Chỉ tính giao dịch thật · NOT la_demo)
              </h5>
              <span className="qtv-sys-badge-ok rounded-full px-2 py-0.5 text-[10px] font-semibold">
                Không trộn Demo
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-emerald-500">
                <p className="qtv-sys-text-muted text-xs font-semibold">Doanh thu thực thu (Paid)</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {money(report?.summary?.paid_vnd ?? 0)}
                </strong>
                <span className="qtv-sys-text-muted text-[11px]">{report?.summary?.paid_count ?? 0} giao dịch đã thu</span>
              </div>
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-teal-500">
                <p className="qtv-sys-text-muted text-xs font-semibold">Doanh thu thuần (Net) / ARPU</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {money(report?.summary?.net_vnd ?? report?.summary?.paid_vnd ?? 0)}
                </strong>
                <span className="qtv-sys-text-muted text-[11px]">TB/giao dịch: {money(report?.summary?.arpu_vnd ?? 0)}</span>
              </div>
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-amber-500">
                <p className="qtv-sys-text-muted text-xs font-semibold">Đang chờ thanh toán (Pending)</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {money(report?.summary?.pending_vnd ?? 0)}
                </strong>
                <span className="qtv-sys-text-muted text-[11px]">{report?.summary?.pending_count ?? 0} giao dịch chờ</span>
              </div>
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-rose-500">
                <p className="qtv-sys-text-muted text-xs font-semibold">Hoàn tiền / Hủy / Thất bại</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {(report?.summary?.failed_count ?? 0) + (report?.summary?.cancelled_count ?? 0) + (report?.summary?.refunded_count ?? 0)}
                </strong>
                <span className="qtv-sys-text-muted text-[11px]">Hoàn trong kỳ: {money(report?.summary?.refunded_vnd ?? 0)}</span>
              </div>
            </div>
          </div>

          {/* Khối B: Hoạt động Thanh toán Demo (la_demo = true) & Chuyển đổi PRE */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h5 className="qtv-sys-text-secondary font-bold text-xs uppercase tracking-wide">
                B. Thống kê Nâng cấp Mô phỏng (Sandbox Demo · la_demo = true) &amp; Chuyển đổi PRE
              </h5>
              <span className="qtv-sys-badge-info rounded-full px-2 py-0.5 text-[10px] font-semibold">
                Tách riêng theo dõi vận hành
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-cyan-500">
                <p className="qtv-sys-text-muted text-xs font-semibold">Giá trị nâng cấp Demo</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {money(report?.demoSummary?.completed_vnd ?? 0)}
                </strong>
                <span className="qtv-sys-text-muted text-[11px]">
                  {report?.demoSummary?.completed_count ?? 0} lượt hoàn tất · {report?.demoSummary?.unique_students ?? 0} học sinh
                </span>
              </div>
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-sky-500">
                <p className="qtv-sys-text-muted text-xs font-semibold">Tỷ lệ hoàn tất QR Demo</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {report?.demoSummary?.completion_rate_pct ?? 0}%
                </strong>
                <span className="qtv-sys-text-muted text-[11px]">
                  {report?.demoSummary?.completed_count ?? 0} / {report?.demoSummary?.total_attempts ?? 0} phiên tạo QR
                </span>
              </div>
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-amber-400">
                <p className="qtv-sys-text-muted text-xs font-semibold">QR Demo đang chờ / Quá hạn</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {report?.demoSummary?.pending_count ?? 0}
                  <span className="qtv-sys-text-muted text-xs font-normal"> chờ · </span>
                  <span className={(report?.demoSummary?.overdue_pending_count ?? 0) > 0 ? 'text-amber-400' : ''}>
                    {report?.demoSummary?.overdue_pending_count ?? 0}
                  </span>
                  <span className="qtv-sys-text-muted text-xs font-normal"> quá 15p</span>
                </strong>
                <span className="qtv-sys-text-muted text-[11px]">
                  Đã đóng/hết hạn: {report?.demoSummary?.expired_cancelled_count ?? 0}
                </span>
              </div>
              <div className="qtv-sys-card-alt rounded-xl p-3.5 border-l-4 border-l-indigo-500">
                <p className="qtv-sys-text-muted text-xs font-semibold">Tỷ lệ chuyển đổi PRE</p>
                <strong className="qtv-sys-text-primary text-lg font-bold block mt-0.5">
                  {report?.conversion?.conversion_pct ?? 0}%
                </strong>
                <span className="qtv-sys-text-muted text-[11px] block">
                  {report?.conversion?.active_pre ?? 0}/{report?.conversion?.total_students ?? 0} HS · Sắp hết hạn: {report?.conversion?.expiring_soon ?? 0}
                </span>
                {report?.conversion?.by_source && (
                  <span className="qtv-sys-text-muted text-[10px] block mt-0.5">
                    Demo: {report.conversion.by_source.dung_thu ?? 0} · Cấp tay: {report.conversion.by_source.cap_tay ?? 0} · Thật: {report.conversion.by_source.thanh_toan ?? 0}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Interactive SVG Dual Bar Chart */}
          <DualRevenueBarChart
            series={report?.dailySeries || []}
            channel={chartChannel}
            onChannelChange={(next) => {
              chartChannelTouchedRef.current = true;
              setChartChannel(next);
            }}
          />

          {/* Phân bổ theo Gói PRE & Phương thức thanh toán */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="qtv-sys-card-alt rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="qtv-sys-text-primary">Phân bổ theo từng Gói PRE</strong>
                <span className="qtv-sys-text-muted text-[11px]">
                  {chartChannel === 'real' ? 'Tỷ trọng theo Doanh thu thực' : 'Tỷ trọng theo Giá trị Demo'}
                </span>
              </div>
              <div className="space-y-2.5">
                {(report?.planBreakdown || []).map((row) => {
                  const val = chartChannel === 'real' ? row.real_revenue_vnd : row.demo_amount_vnd;
                  const denom = chartChannel === 'real' ? planTotalRealVnd : planTotalDemoVnd;
                  const pct = denom > 0 ? Math.round((val / denom) * 100) : 0;
                  return (
                    <div key={row.ma_goi} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="qtv-sys-text-primary font-semibold">{row.plan_name}</span>
                          <code className="qtv-sys-text-muted text-[10px]">({row.ma_goi})</code>
                          <span className="qtv-sys-badge-info rounded-full px-1.5 py-0.5 text-[10px]">
                            {row.active_subscriptions} active
                          </span>
                        </div>
                        <span className="qtv-sys-text-secondary font-mono text-[11px]">
                          Demo: <strong className="qtv-sys-text-primary">{money(row.demo_amount_vnd)}</strong> ({row.demo_count}) · Thực: <strong>{money(row.real_revenue_vnd)}</strong> ({row.real_count})
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-700/35 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${chartChannel === 'real' ? 'bg-emerald-500' : 'bg-cyan-500'}`}
                          style={{ width: `${val > 0 ? Math.max(4, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {(!report?.planBreakdown || report.planBreakdown.length === 0) && (
                  <p className="qtv-sys-text-muted">Chưa có dữ liệu phân bổ gói PRE.</p>
                )}
              </div>
            </div>

            <div className="qtv-sys-card-alt rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="qtv-sys-text-primary">Phân bổ theo Phương thức thanh toán</strong>
                <span className="qtv-sys-text-muted text-[11px]">VietQR · MoMo · ZaloPay · VNPay</span>
              </div>
              <div className="space-y-2.5">
                {(report?.methodBreakdown || []).map((row) => {
                  const combined = Number(row.real_revenue_vnd || 0) + Number(row.demo_amount_vnd || 0);
                  const pct = methodTotalVnd > 0 ? Math.round((combined / methodTotalVnd) * 100) : 0;
                  return (
                    <div key={row.method} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="qtv-sys-text-primary font-semibold">
                          {formatPaymentMethodLabel(row.method)}
                        </span>
                        <span className="qtv-sys-text-secondary font-mono text-[11px]">
                          Demo: <strong className="qtv-sys-text-primary">{money(row.demo_amount_vnd)}</strong> ({row.demo_count}) · Thực: <strong>{money(row.real_revenue_vnd)}</strong> ({row.real_count}) · {pct}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-700/35 overflow-hidden">
                        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${combined > 0 ? Math.max(4, pct) : 0}%` }} />
                      </div>
                    </div>
                  );
                })}
                {(!report?.methodBreakdown || report.methodBreakdown.length === 0) && (
                  <p className="qtv-sys-text-muted">Chưa có giao dịch hoàn tất nào trong kỳ để thống kê phương thức.</p>
                )}
              </div>
            </div>
          </div>

          <p className="qtv-sys-text-muted text-xs">{report?.note}</p>
        </section>
      )}

      {/* 2. VIP/PRE Plans (RBAC: vip.plans) */}
      {perms.canViewPlans && (
      <section className="qtv-sys-card rounded-2xl p-5 space-y-4">
        <h4 className="qtv-sys-text-primary font-bold text-sm">2. Danh mục gói PRE ({plans.length})</h4>
        <div className="qtv-sys-card-alt rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm w-32 font-mono uppercase"
              placeholder="Mã gói (vd: PRE_180)"
              aria-label="Mã gói tùy chọn"
              value={planCodeInput}
              onChange={(e) => setPlanCodeInput(e.target.value)}
            />
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm" placeholder="Tên gói" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm w-24" aria-label="Số ngày" type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} />
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm w-36" aria-label="Giá VND" type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm flex-1 min-w-[160px]" placeholder="Mô tả" value={desc} onChange={(e) => setDesc(e.target.value)} />
            <button
              type="button"
              className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-sm font-semibold cursor-pointer"
              onClick={() =>
                void run(async () => {
                  await vipManagementApi.createPlan({
                    ...(planCodeInput.trim() ? { code: planCodeInput.trim().toUpperCase() } : {}),
                    name,
                    durationDays: days,
                    priceVnd: price,
                    description: desc,
                    benefits: [],
                  });
                  setPlanCodeInput('');
                  setName('');
                  setDesc('');
                }, 'Đã tạo gói mới.')
              }
            >
              Tạo gói
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {plans.map((p) => (
            <div key={p.id} className="qtv-sys-card-alt rounded-xl p-3.5 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="qtv-sys-text-primary text-sm">{p.name}</strong>
                    {p.code && <code className="qtv-sys-badge-neutral rounded px-1.5 py-0.5 text-[10px] font-mono">{p.code}</code>}
                  </div>
                  <p className="qtv-sys-text-muted text-xs mt-0.5">
                    {p.duration_days} ngày · {money(p.price_vnd)} · {p.active ? 'Đang mở bán' : 'Đang tắt'}
                  </p>
                  {(() => {
                    const labels = extractPlanBenefitLabels(p.benefits);
                    if (labels.length === 0) return null;
                    return (
                      <p className="qtv-sys-text-secondary text-[11px] mt-1">
                        Quyền lợi ({labels.length}): {labels.slice(0, 3).join(' · ')}
                        {labels.length > 3 ? ` (+${labels.length - 3})` : ''}
                      </p>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="qtv-sys-btn qtv-sys-card rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
                    onClick={async () => {
                      try {
                        const h = await vipManagementApi.planHistory(p.id);
                        setPlanHistoryModal(h);
                      } catch (e) {
                        setError(e instanceof Error ? e.message : String(e));
                      }
                    }}
                  >
                    Lịch sử gói
                  </button>
                  <button type="button" className="qtv-sys-btn qtv-sys-card rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer" onClick={() => edit(p)}>
                    Sửa gói
                  </button>
                  <button
                    type="button"
                    className={`qtv-sys-btn rounded-lg text-white px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      p.active ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'
                    }`}
                    onClick={() => {
                      if (p.active) {
                        setDisablePlanConfirm(p);
                      } else {
                        void run(() => vipManagementApi.updatePlan(p.id, { active: true }), `Đã bật mở bán gói "${p.name}".`);
                      }
                    }}
                  >
                    {p.active ? 'Tắt' : 'Bật'}
                  </button>
                </div>
              </div>
              {editing === p.id && (
                <div className="space-y-2 border-t border-[var(--sys-border)] pt-2">
                  <div className="flex flex-wrap gap-2">
                    <input className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs" value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="Sửa tên" />
                    <input className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs w-24" type="number" value={editDays} onChange={(e) => setEditDays(Number(e.target.value))} aria-label="Sửa ngày" />
                    <input className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs w-32" type="number" value={editPrice} onChange={(e) => setEditPrice(Number(e.target.value))} aria-label="Sửa giá" />
                    <input className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs flex-1" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} aria-label="Sửa mô tả" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="qtv-sys-text-secondary font-semibold">Định dạng quyền lợi:</span>
                      <button
                        type="button"
                        onClick={() => setEditBenefitsMode('list')}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                          editBenefitsMode === 'list'
                            ? 'bg-indigo-600 text-white'
                            : 'qtv-sys-card qtv-sys-text-secondary'
                        }`}
                      >
                        Danh sách dòng (quyen_loi[])
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditBenefitsMode('structured')}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                          editBenefitsMode === 'structured'
                            ? 'bg-indigo-600 text-white'
                            : 'qtv-sys-card qtv-sys-text-secondary'
                        }`}
                      >
                        Cấu trúc JSON (features + limits)
                      </button>
                    </div>

                    {editBenefitsMode === 'list' ? (
                      <label className="text-xs qtv-sys-text-secondary block">
                        Mỗi dòng là một quyền lợi hiển thị trên thẻ gói PRE của Học sinh (để nguyên nếu chỉ sửa giá/số ngày)
                        <textarea
                          rows={4}
                          className="qtv-sys-input rounded-lg p-2 block w-full mt-1"
                          value={editBenefitsListText}
                          onChange={(e) => setEditBenefitsListText(e.target.value)}
                          placeholder="Ví dụ:&#10;Luyện tập không giới hạn&#10;Mở khóa toàn bộ đề thi VIP&#10;Trợ lý AI Cosmos 50 lượt/ngày"
                        />
                      </label>
                    ) : (
                      <div className="flex flex-wrap gap-3">
                        <label className="text-xs qtv-sys-text-secondary">
                          Quyền lợi JSON (features: unlimitedPractice, fullMockExams, ai, personalizedRoadmap, scoreDistribution)
                          <textarea
                            rows={5}
                            className="qtv-sys-input rounded-lg p-2 block w-72 mt-1 font-mono"
                            value={benefits}
                            onChange={(e) => setBenefits(e.target.value)}
                          />
                        </label>
                        <label className="text-xs qtv-sys-text-secondary">
                          Hạn mức JSON (limits: aiQuestionsPerDay)
                          <textarea
                            rows={5}
                            className="qtv-sys-input rounded-lg p-2 block w-64 mt-1 font-mono"
                            value={limits}
                            onChange={(e) => setLimits(e.target.value)}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className="qtv-sys-btn rounded-lg bg-indigo-600 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer" onClick={() => void saveEdit()}>
                      Lưu
                    </button>
                    <button
                      type="button"
                      className="qtv-sys-btn qtv-sys-card rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      onClick={() => {
                        setEditing('');
                        setInitialBenefitsDraft(null);
                      }}
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
      )}

      {/* 3. Subscriptions (`dang_ky_pre` + Instant Expired + Expiring Soon Filter + Manual Grant/Revoke) */}
      {perms.canViewSubscriptions && (
      <section className="qtv-sys-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1.5">
            <h4 className="qtv-sys-text-primary font-bold text-sm">3. Quản lý Thuê bao PRE ({subTotal})</h4>
            {subSummary && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => { setSubStatus(subStatus === 'active' ? '' : 'active'); setSubPage(1); }}
                  className="qtv-sys-badge-ok rounded-full px-2.5 py-0.5 font-semibold cursor-pointer"
                >
                  Active: {subSummary.active ?? 0}
                </button>
                <button
                  type="button"
                  onClick={() => { setSubStatus(subStatus === 'expiring_soon' ? '' : 'expiring_soon'); setSubPage(1); }}
                  className="qtv-sys-badge-warn rounded-full px-2.5 py-0.5 font-semibold cursor-pointer"
                >
                  Sắp hết hạn (≤7 ngày): {subSummary.expiringSoon ?? 0}
                </button>
                <button
                  type="button"
                  onClick={() => { setSubStatus(subStatus === 'expired' ? '' : 'expired'); setSubPage(1); }}
                  className="qtv-sys-badge-info rounded-full px-2.5 py-0.5 font-semibold cursor-pointer"
                >
                  Expired: {subSummary.expired ?? 0}
                </button>
                <button
                  type="button"
                  onClick={() => { setSubStatus(subStatus === 'revoked' ? '' : 'revoked'); setSubPage(1); }}
                  className="qtv-sys-badge-err rounded-full px-2.5 py-0.5 font-semibold cursor-pointer"
                >
                  Revoked: {subSummary.revoked ?? 0}
                </button>
                <button
                  type="button"
                  onClick={() => { setSubStatus(subStatus === 'refunded' ? '' : 'refunded'); setSubPage(1); }}
                  className="qtv-sys-badge-neutral rounded-full px-2.5 py-0.5 font-semibold cursor-pointer"
                >
                  Refunded: {subSummary.refunded ?? 0}
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {perms.canManageManualVip && (
              <button
                type="button"
                onClick={openGrantModal}
                className="qtv-sys-btn rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold min-h-[34px] cursor-pointer"
              >
                + Cấp / Gia hạn VIP thủ công
              </button>
            )}
            <input
              aria-label="Tìm subscription"
              placeholder="Tìm email, tên, mã đăng ký..."
              value={subSearch}
              onChange={(e) => {
                setSubSearch(e.target.value);
                setSubPage(1);
              }}
              className="qtv-sys-input rounded-lg px-3 py-1.5 text-xs min-h-[34px]"
            />
            <select
              aria-label="Lọc trạng thái subscription"
              value={subStatus}
              onChange={(e) => {
                setSubStatus(e.target.value);
                setSubPage(1);
              }}
              className="qtv-sys-input rounded-lg px-3 py-1.5 text-xs min-h-[34px]"
            >
              <option value="">Mọi trạng thái</option>
              <option value="active">Active (còn hạn)</option>
              <option value="expiring_soon">Sắp hết hạn (≤ 7 ngày)</option>
              <option value="expired">Expired (đã hết hạn)</option>
              <option value="revoked">Revoked (đã thu hồi)</option>
              <option value="refunded">Refunded (đã hoàn tiền)</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="qtv-sys-table-head">
              <tr>
                <th className="p-2 font-bold">Mã đăng ký</th>
                <th className="p-2 font-bold">Tài khoản</th>
                <th className="p-2 font-bold">Gói / Nguồn</th>
                <th className="p-2 font-bold">Hết hạn</th>
                <th className="p-2 font-bold">Trạng thái</th>
                {perms.canManageManualVip && <th className="p-2 font-bold text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((s) => {
                const effectiveStatus = resolveEffectiveSubscriptionStatus(s);
                const isActiveSub = effectiveStatus === 'active';
                return (
                  <tr key={s.ma_dang_ky} className="qtv-sys-table-row">
                    <td className="p-2 font-semibold qtv-sys-text-primary font-mono">{s.ma_dang_ky}</td>
                    <td className="p-2 qtv-sys-text-secondary break-all">
                      {s.full_name ? `${s.full_name} (${s.email || s.account_id})` : s.email || s.account_id}
                    </td>
                    <td className="p-2 qtv-sys-text-secondary">
                      <div className="font-semibold qtv-sys-text-primary">{s.plan_name || s.ma_goi}</div>
                      <span className="qtv-sys-text-muted text-[10px]">
                        Nguồn: {formatActivationSourceLabel(s.nguon_kich_hoat)}
                      </span>
                    </td>
                    <td className="p-2 whitespace-nowrap qtv-sys-text-secondary">
                      <div>{formatDt(s.ngay_het_han)}</div>
                      {isActiveSub && Number(s.days_remaining) > 0 && (
                        <span
                          className={`text-[10px] font-semibold ${
                            s.expiring_soon ? 'text-amber-400' : 'qtv-sys-text-muted'
                          }`}
                        >
                          Còn {s.days_remaining} ngày{s.expiring_soon ? ' (Sắp hết hạn)' : ''}
                        </span>
                      )}
                    </td>
                    <td className="p-2">
                      <span
                        className={`${
                          effectiveStatus === 'active'
                            ? s.expiring_soon
                              ? 'qtv-sys-badge-warn'
                              : 'qtv-sys-badge-ok'
                            : effectiveStatus === 'revoked'
                              ? 'qtv-sys-badge-err'
                              : 'qtv-sys-badge-info'
                        } rounded-full px-2 py-0.5 text-[11px] font-semibold`}
                      >
                        {effectiveStatus}
                      </span>
                    </td>
                    {perms.canManageManualVip && (
                      <td className="p-2 text-right whitespace-nowrap">
                        {isActiveSub ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeTarget(s);
                              setRevokeReason('');
                              setRevokeErr('');
                            }}
                            className="qtv-sys-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                          >
                            Thu hồi
                          </button>
                        ) : (
                          <span className="qtv-sys-text-muted text-[11px]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {subscriptions.length === 0 && (
                <tr>
                  <td colSpan={perms.canManageManualVip ? 6 : 5} className="p-3 text-center qtv-sys-text-muted">
                    Chưa có bản ghi đăng ký PRE phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {subTotal > 15 && (
          <div className="flex justify-end items-center gap-2 text-xs">
            <button type="button" disabled={subPage <= 1} onClick={() => setSubPage((p) => p - 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
              Trước
            </button>
            <span className="qtv-sys-text-primary font-semibold">
              Trang {subPage} / {Math.max(1, Math.ceil(subTotal / 15))}
            </span>
            <button type="button" disabled={subPage * 15 >= subTotal} onClick={() => setSubPage((p) => p + 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
              Sau
            </button>
          </div>
        )}
      </section>
      )}

      {/* 4. Transactions, Stale Pending Reconciliation & Demo Transactions (RBAC: vip.transactions) */}
      {perms.canViewTransactions && (
      <section className="qtv-sys-card rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="qtv-sys-text-primary font-bold text-sm">
              4. Quản lý Giao dịch, Đối soát treo &amp; Giao dịch Mô phỏng
            </h4>
            <p className="qtv-sys-text-muted text-xs mt-0.5">
              Xử lý giao dịch pending quá hạn (&gt; 15 phút) bắt buộc nhập lý do và ghi Nhật ký Kiểm toán.
            </p>
          </div>
          <button
            type="button"
            disabled={reconcileBusy}
            onClick={async () => {
              setReconcileBusy(true);
              setError('');
              try {
                const res = await vipManagementApi.reconcileAction();
                setStale(res.items || []);
                setDemoStale(res.demoStalePending || []);
                setMsg(
                  `Đã ghi nhận đối soát: ${res.items?.length ?? 0} giao dịch thật treo + ${res.demoStalePending?.length ?? 0} QR Demo quá hạn.`
                );
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setReconcileBusy(false);
              }
            }}
            className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {reconcileBusy ? 'Đang đối soát...' : 'Ghi nhận kiểm tra đối soát'}
          </button>
        </div>

        {/* Stale Pending Alert & Quick Close List */}
        <div className="qtv-sys-alert-warning rounded-xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span>
              Cảnh báo giao dịch treo quá 15 phút: <strong>{stale.length}</strong> giao dịch thật ·{' '}
              <strong>{demoStale.length}</strong> giao dịch QR Demo quá hạn.
            </span>
          </div>
          {allStalePending.length > 0 && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pt-1">
              {allStalePending.slice(0, 12).map((item) => (
                <div
                  key={`${item._channel}-${item.id}`}
                  className="qtv-sys-card rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span
                      className={`${
                        item._channel === 'real' ? 'qtv-sys-badge-err' : 'qtv-sys-badge-warn'
                      } rounded px-1.5 py-0.5 text-[10px] font-bold mr-2`}
                    >
                      {item._channel === 'real' ? 'THẬT' : 'DEMO'}
                    </span>
                    <strong className="qtv-sys-text-primary font-mono">
                      {item.client_reference || item.ma_giao_dich || item.id}
                    </strong>{' '}
                    <span className="qtv-sys-text-secondary">
                      · {item.email || item.account_id} · {money(item.amount_vnd)} · treo ~{Math.round(Number(item.pending_minutes || 0))} phút
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCancelPendingTarget(item);
                      setCancelPendingReason('');
                      setCancelPendingStatus(item._channel === 'demo' ? 'expired' : 'cancelled');
                      setCancelPendingErr('');
                    }}
                    className="qtv-sys-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Đóng giao dịch treo
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4A. Real Transactions Table */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h5 className="qtv-sys-text-primary font-bold text-xs uppercase tracking-wide">
              4A. Giao dịch Thu tiền thật ({txTotal})
            </h5>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Lọc trạng thái giao dịch thật"
                className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs"
                value={status}
                onChange={(e) => { setStatus(e.target.value); setTxPage(1); }}
              >
                <option value="">Mọi trạng thái</option>
                {['pending', 'paid', 'failed', 'cancelled', 'expired', 'refunded'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                aria-label="Lọc phương thức giao dịch thật"
                className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs"
                value={txMethod}
                onChange={(e) => { setTxMethod(e.target.value); setTxPage(1); }}
              >
                <option value="">Mọi phương thức</option>
                <option value="vietqr">VietQR</option>
                <option value="payos">PayOS</option>
                <option value="vnpay">VNPAY</option>
                <option value="momo">MoMo</option>
                <option value="zalopay">ZaloPay</option>
              </select>
              <input
                aria-label="Tìm giao dịch thật"
                className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setTxPage(1); }}
                placeholder="Lọc email / mã GD"
              />
              <button
                type="button"
                disabled={exportingCsv === 'real_tx'}
                onClick={() => void handleDownloadCsv('real_tx')}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {exportingCsv === 'real_tx' ? 'Đang xuất...' : 'Xuất CSV'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="qtv-sys-table-head">
                <tr>
                  <th className="p-2 font-bold">Thời gian</th>
                  <th className="p-2 font-bold">Email / Gói</th>
                  <th className="p-2 font-bold">Phương thức</th>
                  <th className="p-2 font-bold">Trạng thái</th>
                  <th className="p-2 font-bold text-right">Số tiền</th>
                  <th className="p-2 font-bold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {tx.map((t) => (
                  <tr key={t.id} className="qtv-sys-table-row">
                    <td className="p-2 whitespace-nowrap qtv-sys-text-secondary">{formatDt(t.created_at)}</td>
                    <td className="p-2">
                      <div className="qtv-sys-text-primary font-semibold break-all">{t.email}</div>
                      <div className="qtv-sys-text-muted">{t.plan_name}</div>
                    </td>
                    <td className="p-2 qtv-sys-text-secondary">{formatPaymentMethodLabel(t.phuong_thuc || t.provider)}</td>
                    <td className="p-2">
                      <span
                        className={`${
                          t.status === 'paid'
                            ? 'qtv-sys-badge-ok'
                            : t.is_overdue
                              ? 'qtv-sys-badge-err'
                              : t.status === 'pending'
                                ? 'qtv-sys-badge-warn'
                                : 'qtv-sys-badge-neutral'
                        } rounded-full px-2 py-0.5 text-[11px] font-semibold`}
                      >
                        {t.status}{t.is_overdue ? ' (quá 15p)' : ''}
                      </span>
                    </td>
                    <td className="p-2 text-right font-semibold qtv-sys-text-primary">{money(t.amount_vnd)}</td>
                    <td className="p-2 text-right whitespace-nowrap space-x-1.5">
                      {t.is_overdue && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelPendingTarget(t);
                            setCancelPendingReason('');
                            setCancelPendingStatus('cancelled');
                            setCancelPendingErr('');
                          }}
                          className="qtv-sys-btn rounded bg-rose-700 hover:bg-rose-800 text-white px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Đóng treo
                        </button>
                      )}
                      <button
                        type="button"
                        className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        onClick={async () => {
                          try {
                            const d = await vipManagementApi.transactionDetail(t.id);
                            setTxDetailModal(d.item);
                          } catch (e) {
                            setError(e instanceof Error ? e.message : String(e));
                          }
                        }}
                      >
                        Xem
                      </button>
                    </td>
                  </tr>
                ))}
                {tx.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-3 text-center qtv-sys-text-muted">
                      Chưa có giao dịch thật trong khoảng thời gian đã chọn.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {txTotal > 15 && (
            <div className="flex justify-end items-center gap-2 text-xs">
              <button type="button" disabled={txPage <= 1} onClick={() => setTxPage((p) => p - 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
                Trước
              </button>
              <span className="qtv-sys-text-primary font-semibold">
                Trang {txPage} / {Math.max(1, Math.ceil(txTotal / 15))}
              </span>
              <button type="button" disabled={txPage * 15 >= txTotal} onClick={() => setTxPage((p) => p + 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
                Sau
              </button>
            </div>
          )}
        </div>

        {/* 4B. Demo Transactions Table (Paginated, Filtered, Exportable, Overdue-Closeable) */}
        <div className="border-t border-[var(--sys-border)] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <h5 className="qtv-sys-text-primary font-bold text-xs uppercase tracking-wide">
                4B. Giao dịch Mô phỏng Học sinh ({demoTotal}) — tách riêng, không tính doanh thu thật
              </h5>
              {demoSummaryCounts && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="qtv-sys-badge-ok rounded-full px-2 py-0.5 font-semibold">
                    Hoàn tất: {demoSummaryCounts.simulated ?? 0}
                  </span>
                  <span className="qtv-sys-badge-info rounded-full px-2 py-0.5 font-semibold">
                    Đang chờ: {demoSummaryCounts.pending ?? 0}
                  </span>
                  <span className="qtv-sys-badge-warn rounded-full px-2 py-0.5 font-semibold">
                    Quá hạn &gt;15p: {demoSummaryCounts.overduePending ?? 0}
                  </span>
                  <span className="qtv-sys-badge-neutral rounded-full px-2 py-0.5 font-semibold">
                    Đã đóng/hết hạn: {demoSummaryCounts.closed ?? 0}
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Lọc trạng thái giao dịch demo"
                className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs"
                value={demoStatus}
                onChange={(e) => { setDemoStatus(e.target.value); setDemoPage(1); }}
              >
                <option value="">Mọi trạng thái</option>
                <option value="simulated">Mô phỏng hoàn tất</option>
                <option value="pending">Đang chờ (pending)</option>
                <option value="overdue_pending">Treo quá 15 phút</option>
                <option value="expired">Hết hạn (expired)</option>
                <option value="cancelled">Đã hủy (cancelled)</option>
              </select>
              <select
                aria-label="Lọc phương thức giao dịch demo"
                className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs"
                value={demoMethod}
                onChange={(e) => { setDemoMethod(e.target.value); setDemoPage(1); }}
              >
                <option value="">Mọi phương thức</option>
                <option value="vietqr">VietQR</option>
                <option value="momo">Ví MoMo</option>
                <option value="zalopay">Ví ZaloPay</option>
                <option value="vnpay">VNPAY-QR</option>
              </select>
              <input
                aria-label="Tìm giao dịch demo"
                className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs"
                value={demoSearch}
                onChange={(e) => { setDemoSearch(e.target.value); setDemoPage(1); }}
                placeholder="Tìm email, mã TXN-..."
              />
              <button
                type="button"
                disabled={exportingCsv === 'demo_tx'}
                onClick={() => void handleDownloadCsv('demo_tx')}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {exportingCsv === 'demo_tx' ? 'Đang xuất...' : 'Xuất CSV Demo'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="qtv-sys-table-head">
                <tr>
                  <th className="p-2 font-bold">Thời gian</th>
                  <th className="p-2 font-bold">Học sinh / Mã QR</th>
                  <th className="p-2 font-bold">Gói / Phương thức</th>
                  <th className="p-2 font-bold">Trạng thái</th>
                  <th className="p-2 font-bold text-right">Giá trị mô phỏng</th>
                  <th className="p-2 font-bold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {demoTx.map((t) => (
                  <tr key={t.id} className="qtv-sys-table-row">
                    <td className="p-2 whitespace-nowrap qtv-sys-text-secondary">{formatDt(t.created_at)}</td>
                    <td className="p-2 qtv-sys-text-secondary break-all">
                      <div className="qtv-sys-text-primary font-semibold">{t.email}</div>
                      <div className="font-mono text-[11px] qtv-sys-text-muted">{t.client_reference}</div>
                    </td>
                    <td className="p-2 qtv-sys-text-secondary">
                      <div>{t.plan_name || '—'}</div>
                      <span className="text-[10px] qtv-sys-text-muted">{formatPaymentMethodLabel(t.payment_method)}</span>
                    </td>
                    <td className="p-2">
                      <span
                        className={`${
                          t.status === 'simulated'
                            ? 'qtv-sys-badge-ok'
                            : t.is_overdue
                              ? 'qtv-sys-badge-err'
                              : t.status === 'pending'
                                ? 'qtv-sys-badge-warn'
                                : 'qtv-sys-badge-neutral'
                        } rounded-full px-2 py-0.5 text-[11px] font-semibold`}
                      >
                        {t.status === 'simulated'
                          ? 'Hoàn tất Demo'
                          : t.is_overdue
                            ? 'Quá hạn >15p'
                            : t.status}
                      </span>
                    </td>
                    <td className="p-2 text-right font-semibold qtv-sys-text-primary">{money(t.amount_vnd)}</td>
                    <td className="p-2 text-right whitespace-nowrap space-x-1.5">
                      {t.is_overdue && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelPendingTarget(t);
                            setCancelPendingReason('');
                            setCancelPendingStatus('expired');
                            setCancelPendingErr('');
                          }}
                          className="qtv-sys-btn rounded bg-rose-700 hover:bg-rose-800 text-white px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Đóng treo
                        </button>
                      )}
                      <button
                        type="button"
                        className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        onClick={async () => {
                          try {
                            const d = await vipManagementApi.transactionDetail(t.id);
                            setTxDetailModal(d.item);
                          } catch (e) {
                            setError(e instanceof Error ? e.message : String(e));
                          }
                        }}
                      >
                        Xem
                      </button>
                    </td>
                  </tr>
                ))}
                {demoTx.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-3 text-center qtv-sys-text-muted">
                      Chưa có giao dịch mô phỏng phù hợp bộ lọc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {demoTotal > 15 && (
            <div className="flex justify-end items-center gap-2 text-xs">
              <button type="button" disabled={demoPage <= 1} onClick={() => setDemoPage((p) => p - 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
                Trước
              </button>
              <span className="qtv-sys-text-primary font-semibold">
                Trang {demoPage} / {Math.max(1, Math.ceil(demoTotal / 15))}
              </span>
              <button type="button" disabled={demoPage * 15 >= demoTotal} onClick={() => setDemoPage((p) => p + 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
                Sau
              </button>
            </div>
          )}
        </div>
      </section>
      )}

      {/* Confirmation Modal: Quick Toggle vip_sales_enabled */}
      {salesToggleConfirm !== null && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="qtv-sys-card rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
              <h5 className="qtv-sys-text-primary font-bold text-sm">
                {salesToggleConfirm ? 'Xác nhận bật mở bán gói PRE/VIP' : 'Xác nhận tạm ngưng mở bán gói PRE/VIP'}
              </h5>
              <button
                type="button"
                onClick={() => setSalesToggleConfirm(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="qtv-sys-alert-warning rounded-xl p-3 text-xs leading-relaxed">
              {salesToggleConfirm
                ? 'Học sinh sẽ có thể khởi tạo giao dịch nâng cấp và gia hạn gói PRE/VIP trở lại ngay lập tức.'
                : 'Hệ thống sẽ tạm khóa mọi giao dịch mua/gia hạn PRE/VIP mới (`403 VIP_SALES_DISABLED`). Các thuê bao đang hoạt động vẫn giữ nguyên quyền lợi đến hết kỳ hạn.'}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sys-border)]">
              <button
                type="button"
                disabled={salesToggleBusy}
                onClick={() => setSalesToggleConfirm(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={salesToggleBusy}
                onClick={() => void handleConfirmSalesToggle()}
                className={`qtv-sys-btn rounded-lg text-white px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  salesToggleConfirm ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-rose-700 hover:bg-rose-800'
                }`}
              >
                {salesToggleBusy ? 'Đang lưu...' : 'Xác nhận áp dụng'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Stale Pending Transaction Modal */}
      {cancelPendingTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={submitCancelPending} className="qtv-sys-card rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
              <h5 className="qtv-sys-text-primary font-bold text-sm">Đóng giao dịch Pending treo quá hạn</h5>
              <button
                type="button"
                onClick={() => setCancelPendingTarget(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {cancelPendingErr && (
              <div role="alert" className="qtv-sys-alert-error rounded-xl p-2.5 text-xs font-medium">
                {cancelPendingErr}
              </div>
            )}

            <div className="qtv-sys-card-alt rounded-xl p-3 text-xs space-y-1">
              <div>
                <span className="qtv-sys-text-muted font-semibold">Mã giao dịch: </span>
                <strong className="qtv-sys-text-primary font-mono">
                  {cancelPendingTarget.client_reference || cancelPendingTarget.ma_giao_dich || cancelPendingTarget.id}
                </strong>
              </div>
              <div>
                <span className="qtv-sys-text-muted font-semibold">Học sinh / Số tiền: </span>
                <span className="qtv-sys-text-primary">
                  {cancelPendingTarget.email || cancelPendingTarget.account_id} · {money(cancelPendingTarget.amount_vnd)}
                </span>
              </div>
              <div>
                <span className="qtv-sys-text-muted font-semibold">Thời gian treo: </span>
                <span className="qtv-sys-text-secondary">
                  ~{Math.round(Number(cancelPendingTarget.pending_minutes || 0))} phút (tạo lúc {formatDt(cancelPendingTarget.created_at)})
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold qtv-sys-text-primary block">Trạng thái đóng</label>
              <select
                value={cancelPendingStatus}
                onChange={(e) => setCancelPendingStatus(e.target.value === 'expired' ? 'expired' : 'cancelled')}
                className="qtv-sys-input w-full rounded-lg px-3 py-2 text-xs"
              >
                <option value="cancelled">Đã hủy bởi QTV (cancelled)</option>
                <option value="expired">Quá hạn thanh toán (expired)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold qtv-sys-text-primary block">
                Lý do đóng giao dịch (bắt buộc, tối thiểu 5 ký tự) *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={500}
                placeholder="Ví dụ: Giao dịch quá hạn 15 phút không nhận được tiền từ cổng thanh toán / người học bỏ dở mã QR..."
                value={cancelPendingReason}
                onChange={(e) => setCancelPendingReason(e.target.value)}
                className="qtv-sys-input w-full rounded-lg p-2.5 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sys-border)]">
              <button
                type="button"
                disabled={cancelPendingBusy}
                onClick={() => setCancelPendingTarget(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={cancelPendingBusy}
                className="qtv-sys-btn rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {cancelPendingBusy ? 'Đang đóng...' : 'Xác nhận đóng giao dịch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Plan History Modal */}
      {planHistoryModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="qtv-sys-card rounded-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-5 space-y-3">
            <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
              <h5 className="qtv-sys-text-primary font-bold text-sm">Lịch sử thay đổi gói: {planHistoryModal.plan?.name}</h5>
              <button type="button" onClick={() => setPlanHistoryModal(null)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer">
                ✕
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {planHistoryModal.items.map((h: any) => (
                <div key={h.id} className="qtv-sys-card-alt rounded-lg p-2.5 space-y-1">
                  <div className="flex justify-between">
                    <strong className="qtv-sys-text-primary">{h.action}</strong>
                    <span className="qtv-sys-text-muted">{formatDt(h.created_at)}</span>
                  </div>
                  <div className="qtv-sys-text-secondary">Người thực hiện: {formatAuditActor(h)}</div>
                </div>
              ))}
              {planHistoryModal.items.length === 0 && <p className="qtv-sys-text-muted">Chưa có lịch sử thay đổi trong Audit Log.</p>}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal #4: Disable Active PRE Plan */}
      {disablePlanConfirm && (() => {
        const summaryCopy = buildRiskyActionSummary({
          type: 'disable_vip_plan',
          planName: String(disablePlanConfirm.name || disablePlanConfirm.code || ''),
          priceVnd: Number(disablePlanConfirm.price_vnd ?? 0),
          durationDays: Number(disablePlanConfirm.duration_days ?? 30),
        });
        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="qtv-sys-card rounded-2xl w-full max-w-md p-5 space-y-4">
              <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
                <h5 className="qtv-sys-text-primary font-bold text-sm">{summaryCopy.title}</h5>
                <button
                  type="button"
                  onClick={() => setDisablePlanConfirm(null)}
                  className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="qtv-sys-alert-warning rounded-xl p-3 text-xs leading-relaxed">{summaryCopy.warning}</div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sys-border)]">
                <button
                  type="button"
                  onClick={() => setDisablePlanConfirm(null)}
                  className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetPlan = disablePlanConfirm;
                    setDisablePlanConfirm(null);
                    void run(
                      () => vipManagementApi.updatePlan(targetPlan.id, { active: false }),
                      `Đã tắt mở bán gói "${targetPlan.name}".`
                    );
                  }}
                  className="qtv-sys-btn rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  {summaryCopy.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Manual VIP Grant / Extend Modal */}
      {grantModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={submitManualGrant} className="qtv-sys-card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
              <h5 className="qtv-sys-text-primary font-bold text-sm">Cấp / Gia hạn gói PRE/VIP thủ công</h5>
              <button
                type="button"
                onClick={() => setGrantModalOpen(false)}
                className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {grantErr && (
              <div role="alert" className="qtv-sys-alert-error rounded-xl p-2.5 text-xs font-medium">
                {grantErr}
              </div>
            )}

            {canSearchAccounts && (
              <div className="qtv-sys-card-alt rounded-xl p-3 space-y-2">
                <label className="text-xs font-semibold qtv-sys-text-primary block">
                  Tìm nhanh tài khoản học sinh đang hoạt động
                </label>
                <input
                  type="text"
                  placeholder="Gõ họ tên hoặc email học sinh để chọn nhanh..."
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  className="qtv-sys-input w-full rounded-lg px-3 py-1.5 text-xs"
                />
                {studentSearching ? (
                  <p className="qtv-sys-text-muted text-[11px]">Đang tìm học sinh...</p>
                ) : studentResults.length > 0 ? (
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {studentResults.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setGrantTarget(acc.email || acc.id)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/15 transition flex items-center justify-between gap-2 text-xs cursor-pointer"
                      >
                        <span className="qtv-sys-text-primary font-medium truncate">
                          {acc.full_name} ({acc.email || acc.id})
                        </span>
                        <span className="qtv-sys-badge-info rounded px-1.5 py-0.5 text-[10px] shrink-0">Chọn</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="qtv-sys-text-muted text-[11px]">Không tìm thấy học sinh phù hợp.</p>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold qtv-sys-text-primary block">
                Email hoặc UUID tài khoản học sinh *
              </label>
              <input
                type="text"
                required
                placeholder="vd: hocsinh@astrapeidia.vn hoặc UUID tài khoản"
                value={grantTarget}
                onChange={(e) => setGrantTarget(e.target.value)}
                className="qtv-sys-input w-full rounded-lg px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold qtv-sys-text-primary block">Gói PRE áp dụng *</label>
                {plans.length > 0 ? (
                  <select
                    aria-label="Chọn gói PRE"
                    value={grantPlanCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setGrantPlanCode(code);
                      const found = plans.find((p) => String(p.code || p.id) === code);
                      if (found) setGrantDurationDays(String(found.duration_days ?? 30));
                    }}
                    className="qtv-sys-input w-full rounded-lg px-3 py-2 text-xs"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={String(p.code || p.id)}>
                        {p.name} ({p.duration_days} ngày)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Mã gói (vd: PRE_30)"
                    value={grantPlanCode}
                    onChange={(e) => setGrantPlanCode(e.target.value)}
                    className="qtv-sys-input w-full rounded-lg px-3 py-2 text-xs"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold qtv-sys-text-primary block">
                  Số ngày cấp / cộng thêm (1–3650)
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={grantDurationDays}
                  onChange={(e) => setGrantDurationDays(e.target.value)}
                  className="qtv-sys-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold qtv-sys-text-primary block">
                Lý do cấp / gia hạn (bắt buộc, tối thiểu 5 ký tự) *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={500}
                placeholder="Ghi rõ căn cứ cấp/gia hạn VIP (học bổng, hỗ trợ kỹ thuật, khuyến mãi...)"
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                className="qtv-sys-input w-full rounded-lg p-2.5 text-xs"
              />
            </div>

            <p className="qtv-sys-text-muted text-[11px]">
              Nếu học sinh đang có gói PRE còn hạn, hệ thống sẽ tự cộng dồn thêm ngày vào kỳ hạn hiện tại (không tạo dòng trùng).
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sys-border)]">
              <button
                type="button"
                disabled={grantBusy}
                onClick={() => setGrantModalOpen(false)}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={grantBusy}
                className="qtv-sys-btn rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {grantBusy ? 'Đang xử lý...' : 'Xác nhận cấp / gia hạn VIP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Revoke VIP Confirmation Modal */}
      {revokeTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={submitRevoke} className="qtv-sys-card rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
              <h5 className="qtv-sys-text-primary font-bold text-sm">Xác nhận thu hồi gói PRE/VIP</h5>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {revokeErr && (
              <div role="alert" className="qtv-sys-alert-error rounded-xl p-2.5 text-xs font-medium">
                {revokeErr}
              </div>
            )}

            <div className="qtv-sys-card-alt rounded-xl p-3 text-xs space-y-1">
              <div>
                <span className="qtv-sys-text-muted font-semibold">Mã thuê bao: </span>
                <strong className="qtv-sys-text-primary">{revokeTarget.ma_dang_ky}</strong>
              </div>
              <div>
                <span className="qtv-sys-text-muted font-semibold">Học sinh: </span>
                <span className="qtv-sys-text-primary">{revokeTarget.full_name || revokeTarget.email}</span>
              </div>
              <div>
                <span className="qtv-sys-text-muted font-semibold">Gói / Hạn hiện tại: </span>
                <span className="qtv-sys-text-secondary">
                  {revokeTarget.plan_name || revokeTarget.ma_goi} · đến {formatDt(revokeTarget.ngay_het_han)}
                </span>
              </div>
            </div>

            <div className="qtv-sys-alert-warning rounded-xl p-2.5 text-[11px] font-medium">
              Tài khoản học sinh sẽ hạ về hạng Miễn phí (Free) ngay lập tức. Toàn bộ lịch sử bài làm, điểm thi và Sổ câu sai cũ vẫn được giữ nguyên.
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold qtv-sys-text-primary block">
                Lý do thu hồi (bắt buộc, tối thiểu 5 ký tự) *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={500}
                placeholder="Nhập lý do thu hồi gói PRE/VIP..."
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                className="qtv-sys-input w-full rounded-lg p-2.5 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sys-border)]">
              <button
                type="button"
                disabled={revokeBusy}
                onClick={() => setRevokeTarget(null)}
                className="qtv-sys-btn qtv-sys-card-alt rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={revokeBusy}
                className="qtv-sys-btn rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {revokeBusy ? 'Đang thu hồi...' : 'Xác nhận thu hồi VIP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transaction Detail Modal */}
      {txDetailModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="qtv-sys-card rounded-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-5 space-y-3">
            <div className="flex justify-between items-center border-b border-[var(--sys-border)] pb-2">
              <h5 className="qtv-sys-text-primary font-bold text-sm">Chi tiết giao dịch {txDetailModal.ma_giao_dich}</h5>
              <button type="button" onClick={() => setTxDetailModal(null)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2 py-1 text-xs font-bold cursor-pointer">
                ✕
              </button>
            </div>
            <div className="qtv-sys-card-alt rounded-xl p-3 text-xs space-y-1.5">
              <div><span className="qtv-sys-text-muted font-semibold">ID: </span><span className="qtv-sys-text-primary break-all">{txDetailModal.id}</span></div>
              <div><span className="qtv-sys-text-muted font-semibold">Tài khoản: </span><span className="qtv-sys-text-primary">{txDetailModal.email || txDetailModal.full_name}</span></div>
              <div><span className="qtv-sys-text-muted font-semibold">Gói: </span><span className="qtv-sys-text-primary">{txDetailModal.plan_name || txDetailModal.ma_goi}</span></div>
              <div><span className="qtv-sys-text-muted font-semibold">Số tiền: </span><span className="qtv-sys-text-primary font-bold">{money(txDetailModal.amount_vnd)}</span></div>
              <div><span className="qtv-sys-text-muted font-semibold">Trạng thái: </span><span className="qtv-sys-text-primary font-semibold">{txDetailModal.status}</span></div>
              <div><span className="qtv-sys-text-muted font-semibold">Nhà cung cấp / Ref: </span><span className="qtv-sys-text-secondary">{txDetailModal.provider} / {txDetailModal.provider_transaction_id || '—'}</span></div>
              <div><span className="qtv-sys-text-muted font-semibold">Thanh toán lúc: </span><span className="qtv-sys-text-secondary">{formatDt(txDetailModal.paid_at)}</span></div>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
