import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  RefreshCw,
  Search,
  History,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  qtndApi,
  type GradingQueueItem,
  type RegradeHistoryRow,
} from '../../services/qtndApi';
import { formatApiError } from '../../services/http/apiClient';

const ATTEMPT_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  cho_cham: {
    label: 'Chờ chấm / Phúc khảo',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  da_nop: {
    label: 'Đã nộp bài',
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  da_cham: {
    label: 'Đã chấm điểm',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
};

export const QtndGradingPanel: React.FC = () => {
  const { currentUser, examSubmissions, regradeExam } = useApp();

  const [queue, setQueue] = useState<GradingQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Selected attempt for regrading & audit history
  const [selectedAttemptId, setSelectedAttemptId] = useState('');
  const [regradeMode, setRegradeMode] = useState<'total' | 'question'>('total');
  const [questionId, setQuestionId] = useState('');
  const [newScore, setNewScore] = useState<string>('');
  const [reason, setReason] = useState('');

  const [history, setHistory] = useState<RegradeHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    qtndApi
      .listGradingQueue()
      .then((res) => {
        if (!active) return;
        const serverItems = Array.isArray(res.items) ? res.items : [];
        setQueue(serverItems);
        if (serverItems.length > 0 && !selectedAttemptId) {
          setSelectedAttemptId(serverItems[0].ma_bai_lam);
          if (serverItems[0].tong_diem !== null && serverItems[0].tong_diem !== undefined) {
            setNewScore(String(serverItems[0].tong_diem));
          }
        }
      })
      .catch(() => {
        if (!active) return;
        // Fallback to local submissions when offline
        const fallback: GradingQueueItem[] = examSubmissions.map((s) => ({
          ma_bai_lam: s.id,
          ma_tai_khoan: s.userId,
          full_name: s.userId,
          email: null,
          ma_de: s.examId,
          ten_de: s.examTitle,
          ma_bai_luyen_tap: null,
          thoi_gian_bat_dau: s.startedAt,
          thoi_gian_nop: s.submittedAt,
          tong_diem: s.score,
          trang_thai: 'da_cham',
        }));
        setQueue(fallback);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadTick]);

  useEffect(() => {
    if (!selectedAttemptId.trim()) {
      setHistory([]);
      return;
    }
    let active = true;
    setHistoryLoading(true);
    qtndApi
      .getGradingHistory(selectedAttemptId.trim())
      .then((res) => {
        if (active) setHistory(Array.isArray(res.items) ? res.items : []);
      })
      .catch(() => {
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAttemptId, reloadTick]);

  const selectedRow = queue.find((item) => item.ma_bai_lam === selectedAttemptId);

  const filteredQueue = queue.filter((item) => {
    if (statusFilter && item.trang_thai !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      item.ma_bai_lam.toLowerCase().includes(q) ||
      (item.full_name || '').toLowerCase().includes(q) ||
      (item.email || '').toLowerCase().includes(q) ||
      (item.ten_de || '').toLowerCase().includes(q) ||
      (item.ma_de || '').toLowerCase().includes(q)
    );
  });

  const handleSubmitRegrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanAttemptId = selectedAttemptId.trim();
    if (!cleanAttemptId) {
      setError('Vui lòng chọn một bài làm từ danh sách hoặc nhập mã bài làm hợp lệ.');
      return;
    }

    const parsedScore = Number(newScore);
    if (newScore.trim() === '' || Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 10) {
      setError('Điểm số chấm lại phải nằm trong khoảng từ 0.00 đến 10.00.');
      return;
    }

    if (regradeMode === 'question' && !questionId.trim()) {
      setError('Vui lòng nhập mã câu hỏi cần điều chỉnh điểm trong bài làm.');
      return;
    }

    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      setError('Vui lòng nhập lý do chấm lại tối thiểu 3 ký tự để lưu nhật ký kiểm toán.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await qtndApi.regradeAttempt(cleanAttemptId, {
        newScore: parsedScore,
        ...(regradeMode === 'question' ? { questionId: questionId.trim() } : {}),
        reason: cleanReason,
      });
      regradeExam(cleanAttemptId, res.newScore, cleanReason);
      setNotice(
        `Đã cập nhật điểm bài làm ${cleanAttemptId}: ${res.oldScore ?? '—'} → ${res.newScore} điểm.`,
      );
      setReason('');
      setReloadTick((n) => n + 1);
    } catch (err) {
      if (currentUser.id === 'guest') {
        regradeExam(cleanAttemptId, parsedScore, cleanReason);
        setNotice(`Đã ghi nhận chấm lại cục bộ cho bài làm ${cleanAttemptId} (${parsedScore} điểm).`);
        setReason('');
      } else {
        setError(formatApiError(err, 'Không thể thực hiện chấm lại bài làm.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="qtnd-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4" />
            <span>Khảo thí &amp; Phúc khảo điểm thi</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
            Hàng Đợi Chấm Lại Bài Thi &amp; Nhật Ký Kiểm Toán Điểm Số
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Tra cứu bài thi đã nộp, điều chỉnh điểm tổng hoặc điểm từng câu hỏi và lưu vết minh bạch điểm cũ / điểm mới / người thực hiện.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReloadTick((n) => n + 1)}
          disabled={loading}
          className="px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0b1120] hover:border-emerald-500/50 text-xs sm:text-sm font-semibold text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Tải lại hàng đợi</span>
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Attempts Queue Table (7 cols) */}
        <section className="xl:col-span-7 qtnd-card p-5 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo mã bài làm, tên học sinh, email hoặc đề thi…"
                aria-label="Tìm bài làm cần chấm lại"
                className="qtnd-input w-full pl-9"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Lọc trạng thái bài làm"
              className="qtnd-input"
            >
              <option value="">Mọi trạng thái</option>
              <option value="cho_cham">Chờ chấm</option>
              <option value="da_nop">Đã nộp</option>
              <option value="da_cham">Đã chấm</option>
            </select>
          </div>

          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Đang tải danh sách bài làm từ máy chủ…
            </p>
          ) : filteredQueue.length === 0 ? (
            <div className="py-10 text-center qtnd-subsurface space-y-1.5">
              <p className="text-sm font-medium text-slate-300">
                Chưa có bài làm nào khớp với bộ lọc hiện tại.
              </p>
              <p className="text-xs text-slate-400">
                Bạn vẫn có thể nhập trực tiếp Mã bài làm ở biểu mẫu bên phải để tra cứu lịch sử và chấm lại.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-[520px] overflow-y-auto">
              <table className="qtnd-table">
                <thead>
                  <tr>
                    <th>Mã bài làm &amp; Học sinh</th>
                    <th>Đề thi / Luyện tập</th>
                    <th>Điểm hiện tại</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Chọn</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredQueue.map((item) => {
                    const active = item.ma_bai_lam === selectedAttemptId;
                    const st = ATTEMPT_STATUS_LABELS[item.trang_thai] ?? {
                      label: item.trang_thai,
                      cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
                    };
                    return (
                      <tr
                        key={item.ma_bai_lam}
                        className={active ? 'bg-emerald-500/10' : undefined}
                      >
                        <td>
                          <div className="font-semibold text-white">{item.full_name || item.ma_tai_khoan}</div>
                          <div className="text-xs text-slate-400 font-mono">
                            {item.ma_bai_lam}
                            {item.email ? ` · ${item.email}` : ''}
                          </div>
                        </td>
                        <td>
                          <div className="text-xs sm:text-sm text-slate-200 line-clamp-1">
                            {item.ten_de || item.ma_de || item.ma_bai_luyen_tap || 'Bài luyện tập'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.thoi_gian_nop
                              ? new Date(item.thoi_gian_nop).toLocaleString('vi-VN')
                              : '—'}
                          </div>
                        </td>
                        <td className="font-mono font-bold text-white">
                          {item.tong_diem !== null && item.tong_diem !== undefined
                            ? `${Number(item.tong_diem).toFixed(2)}`
                            : '—'}
                        </td>
                        <td>
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAttemptId(item.ma_bai_lam);
                              setNewScore(
                                item.tong_diem !== null && item.tong_diem !== undefined
                                  ? String(item.tong_diem)
                                  : '',
                              );
                              setError('');
                              setNotice('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-emerald-500/50 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Chấm lại</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Regrade Form & Audit History (5 cols) */}
        <section className="xl:col-span-5 space-y-5">
          <form onSubmit={handleSubmitRegrade} className="qtnd-card p-5 space-y-4">
            <h3 className="text-base font-bold text-white border-b border-slate-800 pb-2.5">
              Biểu mẫu Phúc khảo &amp; Cập nhật Điểm
            </h3>

            {selectedRow && (
              <div className="qtnd-subsurface p-3 text-xs space-y-1">
                <div className="font-semibold text-white">
                  Học sinh: {selectedRow.full_name} ({selectedRow.ma_bai_lam})
                </div>
                <div className="text-slate-400">
                  Đề: {selectedRow.ten_de || selectedRow.ma_de || 'Bài luyện tập'} · Điểm hiện tại:{' '}
                  <strong className="text-emerald-300">
                    {selectedRow.tong_diem ?? 'Chưa có'}
                  </strong>
                </div>
              </div>
            )}

            <label className="grid gap-1.5 text-sm">
              <span className="text-xs font-semibold text-slate-300">Mã bài làm (Attempt ID) *</span>
              <input
                type="text"
                value={selectedAttemptId}
                onChange={(e) => setSelectedAttemptId(e.target.value)}
                placeholder="Nhập hoặc chọn mã bài làm từ bảng bên trái..."
                className="qtnd-input w-full font-mono"
                required
              />
            </label>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#0b1120] border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setRegradeMode('total')}
                className={`py-2 px-3 rounded-md font-semibold transition cursor-pointer ${
                  regradeMode === 'total'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Chấm lại tổng điểm
              </button>
              <button
                type="button"
                onClick={() => setRegradeMode('question')}
                className={`py-2 px-3 rounded-md font-semibold transition cursor-pointer ${
                  regradeMode === 'question'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Theo từng câu hỏi
              </button>
            </div>

            {regradeMode === 'question' && (
              <label className="grid gap-1.5 text-sm">
                <span className="text-xs font-semibold text-slate-300">
                  Mã câu hỏi trong bài làm *
                </span>
                <input
                  type="text"
                  value={questionId}
                  onChange={(e) => setQuestionId(e.target.value)}
                  placeholder="Ví dụ: q-toan-01"
                  className="qtnd-input w-full font-mono"
                  required
                />
              </label>
            )}

            <label className="grid gap-1.5 text-sm">
              <span className="text-xs font-semibold text-slate-300">
                {regradeMode === 'question'
                  ? 'Điểm mới cho câu hỏi này (0.00 – 10.00) *'
                  : 'Tổng điểm mới sau phúc khảo (thang 10.00) *'}
              </span>
              <input
                type="number"
                step="0.01"
                min={0}
                max={10}
                value={newScore}
                onChange={(e) => setNewScore(e.target.value)}
                placeholder="Ví dụ: 8.50"
                className="qtnd-input w-full font-mono"
                required
              />
            </label>

            <label className="grid gap-1.5 text-sm">
              <span className="text-xs font-semibold text-slate-300">
                Lý do chấm lại / biên bản phúc khảo (bắt buộc 3–1000 ký tự) *
              </span>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ghi rõ căn cứ điều chỉnh điểm (ví dụ: Cập nhật đáp án câu 14 do đính chính đề)..."
                className="qtnd-input w-full"
                required
              />
            </label>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-bold text-white transition cursor-pointer"
            >
              {submitting ? 'Đang lưu biên bản chấm lại…' : 'Xác Nhận Chấm Lại & Ghi Nhật Ký'}
            </button>
          </form>

          {/* Regrade Audit Trail */}
          <div className="qtnd-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <History className="w-4 h-4 text-cyan-400" />
                <span>Lịch sử chấm lại của bài làm</span>
              </h3>
              {selectedAttemptId && (
                <span className="text-xs font-mono text-slate-400">{selectedAttemptId}</span>
              )}
            </div>

            {historyLoading ? (
              <p className="text-xs text-slate-400">Đang tải lịch sử phúc khảo…</p>
            ) : history.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                Chưa có bản ghi chấm lại nào cho mã bài làm này.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {history.map((h) => (
                  <div key={h.id} className="qtnd-subsurface p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-white">
                        {h.diem_cu ?? '—'} →{' '}
                        <span className="text-emerald-400">{h.diem_moi} điểm</span>
                      </span>
                      <span className="text-slate-400">
                        {h.created_at
                          ? new Date(h.created_at).toLocaleString('vi-VN')
                          : ''}
                      </span>
                    </div>
                    <p className="text-slate-200">{h.ly_do}</p>
                    <div className="text-[11px] text-slate-500">
                      Người thực hiện: {h.reviewer_name || h.nguoi_thuc_hien}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
