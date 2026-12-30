import React, { useCallback, useEffect, useState } from 'react';
import {
  adminAccountsApi,
  systemSettingsApi,
  vipManagementApi,
  type AdminAccountRow,
} from '../services/adminApi';
import { aiApi } from '../services/aiApi';
import { useApp } from '../context/AppContext';
import { hasPermission } from '../routes/screenRegistry';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatAuditActor } from '../utils/qtvPhase2Helpers';
import {
  canManageManualVip,
  canSearchAccountsForManualVip,
  validateManualVipGrantInput,
  validateVipRevokeInput,
} from '../utils/qtvPhase3Helpers';
import { buildRiskyActionSummary, isAbortError } from '../utils/qtvPhase4Helpers';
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
  const permsHydrated = Array.isArray(currentUser.permissions);
  const canViewPlans = !permsHydrated || hasPermission(currentUser, 'vip.plans');
  const canViewTx = !permsHydrated || hasPermission(currentUser, 'vip.transactions');
  const canViewRevenue = !permsHydrated || hasPermission(currentUser, 'vip.revenue');
  const canManualVip = canManageManualVip(currentUser);
  const canSearchAccounts = canSearchAccountsForManualVip(currentUser);

  const [plans, setPlans] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [subSummary, setSubSummary] = useState<Record<string, number> | null>(null);
  const [subTotal, setSubTotal] = useState(0);
  const [subPage, setSubPage] = useState(1);
  const [subStatus, setSubStatus] = useState('');
  const [subSearch, setSubSearch] = useState('');

  const [tx, setTx] = useState<any[]>([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txPage, setTxPage] = useState(1);
  const [demoTx, setDemoTx] = useState<any[]>([]);
  const [stale, setStale] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [reportDays, setReportDays] = useState(90);

  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSubSearch = useDebouncedValue(subSearch, 280);
  const debouncedSearch = useDebouncedValue(search, 280);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [disablePlanConfirm, setDisablePlanConfirm] = useState<any | null>(null);

  const [name, setName] = useState('');
  const [days, setDays] = useState(30);
  const [price, setPrice] = useState(0);
  const [desc, setDesc] = useState('');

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

  const reload = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [p, sub, t, r, q, d] = await Promise.all([
        canViewPlans ? vipManagementApi.listPlans(signal) : Promise.resolve({ items: [] }),
        canViewPlans || canViewTx
          ? vipManagementApi.subscriptions({ status: subStatus, q: debouncedSubSearch.trim(), page: subPage, limit: 15 }, signal)
          : Promise.resolve({ items: [], total: 0, page: 1, limit: 15, summary: undefined }),
        canViewTx
          ? vipManagementApi.transactionsDetailed(
              { status, account: debouncedSearch.trim(), days: reportDays, page: txPage, limit: 20 },
              signal
            )
          : Promise.resolve({ items: [], total: 0, page: 1, limit: 20, providerConfigured: false, note: '' }),
        canViewRevenue ? vipManagementApi.reportFull(reportDays, signal) : Promise.resolve(null),
        canViewTx ? vipManagementApi.reconciliation(signal) : Promise.resolve({ items: [], requiresProviderConnection: true, note: '' }),
        canViewTx ? vipManagementApi.demoTransactions(signal) : Promise.resolve({ items: [], simulation: true }),
      ]);
      if (signal?.aborted) return;
      setPlans(p.items || []);
      setSubscriptions(sub.items || []);
      setSubSummary(sub.summary || null);
      setSubTotal(Number(sub.total ?? 0));
      setTx(t.items || []);
      setTxTotal(Number(t.total ?? t.items?.length ?? 0));
      setDemoTx(d.items || []);
      setReport(r);
      setStale(q.items || []);
      setError('');
      setHasLoadedOnce(true);
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) return;
      setError(e instanceof Error ? e.message : String(e));
      setHasLoadedOnce(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [canViewPlans, canViewTx, canViewRevenue, status, debouncedSearch, txPage, reportDays, subStatus, debouncedSubSearch, subPage]);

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

  return (
    <div className="qtv-sys-root space-y-6">
      <div className="qtv-sys-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="qtv-sys-text-primary font-bold text-base">Quản lý gói PRE, Subscriptions, Giao dịch &amp; Doanh thu</h3>
            <p className="qtv-sys-text-muted text-xs mt-0.5">Dữ liệu thật từ PostgreSQL. Chưa kết nối cổng thanh toán thu tiền thật.</p>
          </div>
          <button
            type="button"
            className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-sm font-semibold cursor-pointer"
            onClick={() => void reload()}
          >
            Tải lại dữ liệu
          </button>
        </div>

        <div className="qtv-sys-alert-warning rounded-xl p-3 text-xs font-medium">
          Cấp / gia hạn / thu hồi VIP thủ công yêu cầu quyền <code className="font-mono">vip.transactions</code>, bắt buộc nhập lý do và ghi nhật ký kiểm toán đầy đủ. Giao dịch mô phỏng được tách riêng và không cộng vào doanh thu thật.
        </div>

        {error && <p role="alert" className="qtv-sys-alert-error rounded-xl p-3 text-sm font-medium">{error}</p>}
        {msg && <p role="status" className="qtv-sys-alert-success rounded-xl p-3 text-sm font-medium">{msg}</p>}
      </div>

      {/* Initial Loading Skeleton (tránh nháy bảng rỗng & 0 ₫ lúc mới mở) */}
      {loading && !hasLoadedOnce ? (
        <div className="space-y-4" aria-busy="true" aria-label="Đang tải dữ liệu gói PRE và doanh thu">
          <div className="qtv-sys-card rounded-2xl p-5 space-y-3 animate-pulse">
            <div className="h-4 w-56 rounded bg-slate-700/50" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="h-20 rounded-xl bg-slate-700/35" />
              <div className="h-20 rounded-xl bg-slate-700/35" />
              <div className="h-20 rounded-xl bg-slate-700/35" />
            </div>
          </div>
          <div className="qtv-sys-card rounded-2xl p-5 space-y-3 animate-pulse">
            <div className="h-4 w-64 rounded bg-slate-700/50" />
            <div className="h-28 rounded-xl bg-slate-700/35" />
          </div>
          <div className="qtv-sys-card rounded-2xl p-5 space-y-3 animate-pulse">
            <div className="h-4 w-48 rounded bg-slate-700/50" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="h-16 rounded-xl bg-slate-700/35" />
              <div className="h-16 rounded-xl bg-slate-700/35" />
              <div className="h-16 rounded-xl bg-slate-700/35" />
              <div className="h-16 rounded-xl bg-slate-700/35" />
            </div>
          </div>
        </div>
      ) : (
      <>

      {/* 1. VIP/PRE Plans */}
      <section className="qtv-sys-card rounded-2xl p-5 space-y-4">
        <h4 className="qtv-sys-text-primary font-bold text-sm">1. Danh mục gói PRE ({plans.length})</h4>
        <div className="qtv-sys-card-alt rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap gap-2">
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm" placeholder="Tên gói" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm w-24" aria-label="Số ngày" type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} />
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm w-36" aria-label="Giá VND" type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            <input className="qtv-sys-input rounded-lg px-3 py-1.5 text-sm flex-1 min-w-[160px]" placeholder="Mô tả" value={desc} onChange={(e) => setDesc(e.target.value)} />
            <button
              type="button"
              className="qtv-sys-btn rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-sm font-semibold cursor-pointer"
              onClick={() =>
                void run(
                  () => vipManagementApi.createPlan({ name, durationDays: days, priceVnd: price, description: desc, benefits: [] }),
                  'Đã tạo gói mới.'
                )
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
                  <strong className="qtv-sys-text-primary text-sm">{p.name}</strong>
                  <p className="qtv-sys-text-muted text-xs">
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

      {/* 2. Subscriptions (`dang_ky_pre` + QTV Manual Grant / Revoke) */}
      <section className="qtv-sys-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <h4 className="qtv-sys-text-primary font-bold text-sm">2. Danh sách Subscriptions PRE ({subTotal})</h4>
            {subSummary && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="qtv-sys-badge-ok rounded-full px-2 py-0.5 font-semibold">Active: {subSummary.active ?? 0}</span>
                <span className="qtv-sys-badge-info rounded-full px-2 py-0.5 font-semibold">Expired: {subSummary.expired ?? 0}</span>
                <span className="qtv-sys-badge-warn rounded-full px-2 py-0.5 font-semibold">Revoked: {subSummary.revoked ?? 0}</span>
                <span className="qtv-sys-card-alt rounded-full px-2 py-0.5 font-semibold qtv-sys-text-secondary">Refunded: {subSummary.refunded ?? 0}</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManualVip && (
              <button
                type="button"
                onClick={openGrantModal}
                className="qtv-sys-btn rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold min-h-[34px] cursor-pointer"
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
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="revoked">Revoked</option>
              <option value="refunded">Refunded</option>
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
                {canManualVip && <th className="p-2 font-bold text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((s) => (
                <tr key={s.ma_dang_ky} className="qtv-sys-table-row">
                  <td className="p-2 font-semibold qtv-sys-text-primary">{s.ma_dang_ky}</td>
                  <td className="p-2 qtv-sys-text-secondary break-all">
                    {s.full_name ? `${s.full_name} (${s.email || s.account_id})` : s.email || s.account_id}
                  </td>
                  <td className="p-2 qtv-sys-text-secondary">
                    <div>{s.plan_name || s.ma_goi}</div>
                    <span className="qtv-sys-text-muted text-[10px]">Nguồn: {s.nguon_kich_hoat || '—'}</span>
                  </td>
                  <td className="p-2 whitespace-nowrap qtv-sys-text-secondary">{formatDt(s.ngay_het_han)}</td>
                  <td className="p-2">
                    <span
                      className={`${
                        s.status === 'active'
                          ? 'qtv-sys-badge-ok'
                          : s.status === 'revoked'
                          ? 'qtv-sys-badge-warn'
                          : 'qtv-sys-badge-info'
                      } rounded-full px-2 py-0.5 text-[11px] font-semibold`}
                    >
                      {s.status}
                    </span>
                  </td>
                  {canManualVip && (
                    <td className="p-2 text-right whitespace-nowrap">
                      {s.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokeTarget(s);
                            setRevokeReason('');
                            setRevokeErr('');
                          }}
                          className="qtv-sys-btn rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Thu hồi
                        </button>
                      ) : (
                        <span className="qtv-sys-text-muted text-[11px]">—</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {subscriptions.length === 0 && (
                <tr>
                  <td colSpan={canManualVip ? 6 : 5} className="p-3 text-center qtv-sys-text-muted">
                    Chưa có bản ghi đăng ký PRE phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {subTotal > 15 && (
          <div className="flex justify-end gap-2 text-xs">
            <button type="button" disabled={subPage <= 1} onClick={() => setSubPage((p) => p - 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
              Trước
            </button>
            <span className="qtv-sys-text-primary font-semibold">Trang {subPage}</span>
            <button type="button" disabled={subPage * 15 >= subTotal} onClick={() => setSubPage((p) => p + 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
              Sau
            </button>
          </div>
        )}
      </section>

      {/* 3. Transactions & Reconciliation */}
      <section className="qtv-sys-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="qtv-sys-text-primary font-bold text-sm">3. Giao dịch thật &amp; Đối soát ({txTotal})</h4>
          <div className="flex flex-wrap gap-2">
            <select className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs" value={status} onChange={(e) => { setStatus(e.target.value); setTxPage(1); }}>
              <option value="">Mọi trạng thái</option>
              {['pending', 'paid', 'failed', 'cancelled', 'refunded'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input className="qtv-sys-input rounded-lg px-2.5 py-1.5 text-xs" value={search} onChange={(e) => { setSearch(e.target.value); setTxPage(1); }} placeholder="Lọc email / mã GD" />
          </div>
        </div>
        <p className="qtv-sys-alert-warning rounded-lg p-2.5 text-xs font-medium">
          Có {stale.length} giao dịch pending quá 15 phút cần đối soát thủ công với nhà cung cấp.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="qtv-sys-table-head">
              <tr>
                <th className="p-2 font-bold">Thời gian</th>
                <th className="p-2 font-bold">Email / Gói</th>
                <th className="p-2 font-bold">Trạng thái</th>
                <th className="p-2 font-bold text-right">Số tiền</th>
                <th className="p-2 font-bold text-right">Chi tiết</th>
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
                  <td className="p-2">
                    <span className="qtv-sys-badge-neutral rounded-full px-2 py-0.5 text-[11px] font-semibold">{t.status}</span>
                  </td>
                  <td className="p-2 text-right font-semibold qtv-sys-text-primary">{money(t.amount_vnd)}</td>
                  <td className="p-2 text-right">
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
                  <td colSpan={5} className="p-3 text-center qtv-sys-text-muted">
                    Chưa có giao dịch thật trong khoảng thời gian đã chọn.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {txTotal > 20 && (
          <div className="flex justify-end gap-2 text-xs">
            <button type="button" disabled={txPage <= 1} onClick={() => setTxPage((p) => p - 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
              Trước
            </button>
            <span className="qtv-sys-text-primary font-semibold">Trang {txPage}</span>
            <button type="button" disabled={txPage * 20 >= txTotal} onClick={() => setTxPage((p) => p + 1)} className="qtv-sys-btn qtv-sys-card-alt rounded px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer">
              Sau
            </button>
          </div>
        )}

        <div className="border-t border-[var(--sys-border)] pt-3 space-y-2">
          <h5 className="qtv-sys-text-secondary font-bold text-xs">Giao dịch mô phỏng Học sinh ({demoTx.length}) — tách riêng, không tính doanh thu</h5>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="qtv-sys-table-head">
                <tr>
                  <th className="p-2 font-bold">Thời gian</th>
                  <th className="p-2 font-bold">Học sinh / Mã</th>
                  <th className="p-2 font-bold">Trạng thái</th>
                  <th className="p-2 font-bold text-right">Số tiền mô phỏng</th>
                </tr>
              </thead>
              <tbody>
                {demoTx.map((t) => (
                  <tr key={t.id} className="qtv-sys-table-row">
                    <td className="p-2 whitespace-nowrap qtv-sys-text-secondary">{formatDt(t.created_at)}</td>
                    <td className="p-2 qtv-sys-text-secondary break-all">{t.email} · {t.client_reference}</td>
                    <td className="p-2 qtv-sys-text-secondary">{t.status === 'simulated' ? 'Mô phỏng hoàn tất' : t.status}</td>
                    <td className="p-2 text-right qtv-sys-text-primary">{money(t.amount_vnd)}</td>
                  </tr>
                ))}
                {demoTx.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-3 text-center qtv-sys-text-muted">
                      Chưa có giao dịch mô phỏng nào từ học sinh.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 4. Revenue Reports */}
      <section className="qtv-sys-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="qtv-sys-text-primary font-bold text-sm">4. Báo cáo doanh thu &amp; chuyển đổi PRE</h4>
          <select
            aria-label="Khoảng ngày báo cáo"
            value={reportDays}
            onChange={(e) => setReportDays(Number(e.target.value))}
            className="qtv-sys-input rounded-lg px-3 py-1.5 text-xs"
          >
            <option value={7}>7 ngày</option>
            <option value={30}>30 ngày</option>
            <option value={90}>90 ngày</option>
            <option value={365}>365 ngày</option>
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="qtv-sys-card-alt rounded-xl p-3 border-l-4 border-l-emerald-500">
            <p className="qtv-sys-text-muted text-xs font-semibold">Doanh thu thực thu (Paid)</p>
            <strong className="qtv-sys-text-primary text-lg font-bold block">{money(report?.summary?.paid_vnd ?? 0)}</strong>
            <span className="qtv-sys-text-muted text-[11px]">{report?.summary?.paid_count ?? 0} giao dịch</span>
          </div>
          <div className="qtv-sys-card-alt rounded-xl p-3 border-l-4 border-l-amber-500">
            <p className="qtv-sys-text-muted text-xs font-semibold">Đang chờ (Pending)</p>
            <strong className="qtv-sys-text-primary text-lg font-bold block">{money(report?.summary?.pending_vnd ?? 0)}</strong>
            <span className="qtv-sys-text-muted text-[11px]">{report?.summary?.pending_count ?? 0} giao dịch</span>
          </div>
          <div className="qtv-sys-card-alt rounded-xl p-3 border-l-4 border-l-rose-500">
            <p className="qtv-sys-text-muted text-xs font-semibold">Thất bại / Hủy / Hoàn</p>
            <strong className="qtv-sys-text-primary text-lg font-bold block">
              {(report?.summary?.failed_count ?? 0) + (report?.summary?.cancelled_count ?? 0) + (report?.summary?.refunded_count ?? 0)}
            </strong>
            <span className="qtv-sys-text-muted text-[11px]">Hoàn tiền: {money(report?.summary?.refunded_vnd ?? 0)}</span>
          </div>
          <div className="qtv-sys-card-alt rounded-xl p-3 border-l-4 border-l-indigo-500">
            <p className="qtv-sys-text-muted text-xs font-semibold">Chuyển đổi PRE</p>
            <strong className="qtv-sys-text-primary text-lg font-bold block">{report?.conversion?.conversion_pct ?? 0}%</strong>
            <span className="qtv-sys-text-muted text-[11px]">
              {report?.conversion?.active_pre ?? 0}/{report?.conversion?.total_students ?? 0} học sinh
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="qtv-sys-card-alt rounded-xl p-3 space-y-1">
            <strong className="qtv-sys-text-primary block mb-1">Doanh thu theo ngày (Asia/Ho_Chi_Minh)</strong>
            {(report?.daily || []).map((r: any) => (
              <p key={r.period} className="qtv-sys-text-secondary">
                {r.period}: <strong className="qtv-sys-text-primary">{money(r.revenue_vnd)}</strong> ({r.transactions} GD)
              </p>
            ))}
            {(!report?.daily || report.daily.length === 0) && <p className="qtv-sys-text-muted">Chưa có giao dịch paid.</p>}
          </div>
          <div className="qtv-sys-card-alt rounded-xl p-3 space-y-1">
            <strong className="qtv-sys-text-primary block mb-1">Doanh thu theo tháng (Asia/Ho_Chi_Minh)</strong>
            {(report?.monthly || []).map((r: any) => (
              <p key={r.period} className="qtv-sys-text-secondary">
                {r.period}: <strong className="qtv-sys-text-primary">{money(r.revenue_vnd)}</strong> ({r.transactions} GD)
              </p>
            ))}
            {(!report?.monthly || report.monthly.length === 0) && <p className="qtv-sys-text-muted">Chưa có giao dịch paid.</p>}
          </div>
        </div>
        <p className="qtv-sys-text-muted text-xs">{report?.note}</p>
      </section>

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
