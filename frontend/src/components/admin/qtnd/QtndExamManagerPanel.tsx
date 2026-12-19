import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatApiError } from '../../../services/http/apiClient';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import {
  qtndApi,
  type AccessTier,
  type QtndExamDetailResponse,
  type QtndExamRow,
  type QtndExamStatus,
} from '../../../services/qtndApi';
import { RichLessonContent } from '../../common/RichLessonContent';
import {
  btnPrimary,
  btnSecondary,
  EXAM_TYPE_LABELS,
  inputCls,
  LEVEL_LABELS,
  parseDecimalInput,
  STATUS_META,
  TIER_LABELS,
  TIER_OPTIONS,
} from './qtndTypes';

interface QtndExamManagerPanelProps {
  catalog: CmsCatalog | null;
  refreshSignal: number;
  highlightExamId?: string | null;
  onHighlightCleared?: () => void;
  onNotify?: (msg: string) => void;
}

const PART_TITLES: Record<string, string> = {
  phan_I: 'Phần I · Câu trắc nghiệm nhiều phương án lựa chọn',
  phan_II: 'Phần II · Câu trắc nghiệm Đúng / Sai (4 ý)',
  phan_III: 'Phần III · Câu trắc nghiệm trả lời ngắn',
};

export const QtndExamManagerPanel: React.FC<QtndExamManagerPanelProps> = ({
  catalog,
  refreshSignal,
  highlightExamId,
  onHighlightCleared,
  onNotify,
}) => {
  const [exams, setExams] = useState<QtndExamRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Filters
  const [subjectFilter, setSubjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [search, setSearch] = useState('');
  const [localRev, setLocalRev] = useState(0);

  // Selected Exam Detail Drawer/Panel
  const [selectedDetail, setSelectedDetail] = useState<QtndExamDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Metadata edit state
  const [editingMeta, setEditingMeta] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDuration, setEditDuration] = useState(50);
  const [editType, setEditType] = useState<'luyen_de' | 'thi_thu' | 'chuyen_de' | 'kiem_tra_dau_vao'>('thi_thu');
  const [editTier, setEditTier] = useState<AccessTier>('free');
  const [editPassText, setEditPassText] = useState('5.00');

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setError('');
    qtndApi
      .listExams(
        {
          subjectId: subjectFilter || undefined,
          status: statusFilter || undefined,
          tier: tierFilter || undefined,
          q: search.trim() || undefined,
          limit: 60,
        },
        ctl.signal,
      )
      .then((res) => {
        if (!ctl.signal.aborted) {
          setExams(res.items ?? []);
        }
      })
      .catch((err) => {
        if (!ctl.signal.aborted) {
          setError(formatApiError(err, 'Không tải được danh sách đề thi.'));
        }
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });

    return () => ctl.abort();
  }, [subjectFilter, statusFilter, tierFilter, search, refreshSignal, localRev]);

  const openExamDetail = async (examId: string) => {
    setDetailLoading(true);
    setActionError('');
    setEditingMeta(false);
    try {
      const detail = await qtndApi.getExam(examId);
      setSelectedDetail(detail);
      setEditTitle(detail.item.tieu_de);
      setEditDuration(detail.item.thoi_gian_phut);
      setEditType(detail.item.loai_de);
      setEditTier(detail.item.muc_truy_cap);
      setEditPassText(Number(detail.item.nguong_dat).toFixed(2));
    } catch (err) {
      setError(formatApiError(err, 'Không tải được chi tiết đề thi.'));
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (highlightExamId) {
      void openExamDetail(highlightExamId);
      onHighlightCleared?.();
    }
  }, [highlightExamId, onHighlightCleared]);

  const handleSaveMeta = async () => {
    if (!selectedDetail) return;
    const parsedPass = parseDecimalInput(editPassText);
    if (parsedPass === null || parsedPass < 0) {
      setActionError('Ngưỡng điểm đạt không hợp lệ (hỗ trợ cả dấu phẩy và dấu chấm).');
      return;
    }
    setActionBusy(true);
    setActionError('');
    try {
      const updated = await qtndApi.updateExam(selectedDetail.item.ma_de, {
        title: editTitle.trim(),
        duration: Math.max(1, editDuration),
        examType: editType,
        tier: editTier,
        passCents: Math.round(parsedPass * 100),
        expectedVersion: selectedDetail.item.phien_ban,
      });
      setSelectedDetail(updated);
      setEditingMeta(false);
      setLocalRev((v) => v + 1);
      onNotify?.(`Đã cập nhật thông tin đề thi "${updated.item.tieu_de}".`);
    } catch (err) {
      setActionError(formatApiError(err, 'Không thể cập nhật thông tin đề thi.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleStatusChange = async (exam: QtndExamRow, nextStatus: QtndExamStatus) => {
    setActionBusy(true);
    setActionError('');
    try {
      const updated = await qtndApi.updateExamStatus(exam.ma_de, {
        status: nextStatus,
        expectedVersion: exam.phien_ban,
      });
      if (selectedDetail?.item.ma_de === exam.ma_de) {
        setSelectedDetail(updated);
      }
      setLocalRev((v) => v + 1);
      const label = STATUS_META[nextStatus]?.label ?? nextStatus;
      onNotify?.(`Đã chuyển đề thi "${updated.item.tieu_de}" sang trạng thái ${label}.`);
    } catch (err) {
      const msg = formatApiError(err, 'Không thể thay đổi trạng thái đề thi.');
      if (selectedDetail?.item.ma_de === exam.ma_de) {
        setActionError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const groupedParts = selectedDetail
    ? (['phan_I', 'phan_II', 'phan_III'] as const)
        .map((partKey) => ({
          key: partKey,
          title: PART_TITLES[partKey],
          questions: selectedDetail.questions.filter((q) => q.phan_thi === partKey),
        }))
        .filter((g) => g.questions.length > 0)
    : [];

  return (
    <section aria-label="Quản lý đề thi đã tạo" className="qtnd-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            <span>Quản Lý Đề Thi (Bản Nháp · Đã Xuất Bản · Lưu Trữ)</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Xem chi tiết câu hỏi theo 3 phần QĐ 764, chỉnh sửa thông tin, kiểm tra điều kiện gói truy cập và xuất bản đề cho học sinh.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLocalRev((v) => v + 1)}
          disabled={loading}
          className={`${btnSecondary} inline-flex items-center gap-1.5 self-start sm:self-auto`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Tải lại danh sách</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tên đề thi..."
          aria-label="Tìm đề thi"
          className="qtnd-input flex-1 min-w-[200px] max-w-sm"
        />
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Lọc đề theo môn học"
          className="qtnd-input"
        >
          <option value="">Tất cả môn học</option>
          {(catalog?.subjects ?? []).map((s) => (
            <option key={s.ma_mon} value={s.ma_mon}>
              {s.ten_mon}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Lọc đề theo trạng thái"
          className="qtnd-input"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="draft">Bản nháp</option>
          <option value="published">Đã xuất bản</option>
          <option value="archived">Lưu trữ</option>
        </select>
        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          aria-label="Lọc đề theo gói truy cập"
          className="qtnd-input"
        >
          <option value="">Tất cả gói truy cập</option>
          {TIER_OPTIONS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.shortLabel}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-xs sm:text-sm text-rose-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Exam List Table */}
      {!loading && exams.length === 0 ? (
        <div className="py-8 text-center qtnd-subsurface text-sm text-slate-400">
          Chưa có đề thi nào khớp bộ lọc. Hãy sinh đề mới từ Ma trận chuẩn hoặc Ráp đề nhanh QĐ 764 ở trên.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-96 overflow-y-auto">
          <table className="qtnd-table">
            <thead>
              <tr>
                <th>Đề thi</th>
                <th>Môn &amp; Gói</th>
                <th>Cấu trúc 3 phần</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam) => {
                const stMeta = STATUS_META[exam.trang_thai] ?? STATUS_META.draft;
                const isSelected = selectedDetail?.item.ma_de === exam.ma_de;
                return (
                  <tr key={exam.ma_de} className={isSelected ? 'bg-emerald-500/10' : undefined}>
                    <td className="max-w-md">
                      <button
                        type="button"
                        onClick={() => void openExamDetail(exam.ma_de)}
                        className="text-left group cursor-pointer max-w-full"
                      >
                        <div className="font-semibold text-white group-hover:text-emerald-300 transition line-clamp-2">
                          {exam.tieu_de}
                        </div>
                        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {exam.thoi_gian_phut} phút
                          </span>
                          <span>·</span>
                          <span>{EXAM_TYPE_LABELS[exam.loai_de] || exam.loai_de}</span>
                          {exam.so_luot_lam > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-cyan-300">{exam.so_luot_lam} lượt thi</span>
                            </>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="text-xs">
                      <div className="font-medium text-slate-200">{exam.ten_mon}</div>
                      <div className="text-slate-400">
                        {TIER_LABELS[exam.muc_truy_cap] || exam.muc_truy_cap}
                      </div>
                    </td>
                    <td className="text-xs">
                      <div className="text-slate-200 font-medium">
                        {exam.so_cau_thuc_te} câu · {Number(exam.tong_diem_toi_da).toFixed(2)}đ
                      </div>
                      <div className="text-slate-400">
                        I: {exam.so_cau_phan_1} · II: {exam.so_cau_phan_2} · III: {exam.so_cau_phan_3}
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
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openExamDetail(exam.ma_de)}
                          className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-emerald-500/60 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Xem</span>
                        </button>
                        {exam.trang_thai !== 'published' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleStatusChange(exam, 'published')}
                            className="px-2.5 py-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Xuất bản</span>
                          </button>
                        )}
                        {exam.trang_thai !== 'archived' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleStatusChange(exam, 'archived')}
                            className="px-2.5 py-1 rounded-md border border-slate-700 bg-[#0b1120] hover:border-amber-500/50 text-xs font-semibold text-slate-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Archive className="w-3 h-3" />
                            <span>Lưu trữ</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Selected Exam Detail Inspector & Editor */}
      {detailLoading && (
        <div className="p-4 text-xs text-cyan-300 qtnd-subsurface">Đang tải chi tiết đề thi...</div>
      )}

      {selectedDetail && !detailLoading && (
        <div className="qtnd-subsurface p-4 sm:p-5 border border-emerald-500/30 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-bold text-white">{selectedDetail.item.tieu_de}</h4>
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                    (STATUS_META[selectedDetail.item.trang_thai] ?? STATUS_META.draft).cls
                  }`}
                >
                  {(STATUS_META[selectedDetail.item.trang_thai] ?? STATUS_META.draft).label}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                <span>{selectedDetail.item.ten_mon}</span>
                <span>·</span>
                <span>{selectedDetail.item.thoi_gian_phut} phút</span>
                <span>·</span>
                <span>
                  {selectedDetail.validation.questionCount} câu ({selectedDetail.validation.totalScore.toFixed(2)} điểm)
                </span>
                <span>·</span>
                <span>Gói: {TIER_LABELS[selectedDetail.item.muc_truy_cap]}</span>
                {selectedDetail.item.ten_khuon && (
                  <>
                    <span>·</span>
                    <span>Từ ma trận: {selectedDetail.item.ten_khuon}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditingMeta((v) => !v)}
                className={`${btnSecondary} inline-flex items-center gap-1`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{editingMeta ? 'Đóng sửa' : 'Sửa thông tin'}</span>
              </button>
              {selectedDetail.item.trang_thai !== 'published' && (
                <button
                  type="button"
                  disabled={actionBusy || !selectedDetail.validation.canPublish}
                  onClick={() => void handleStatusChange(selectedDetail.item, 'published')}
                  className={`${btnPrimary} inline-flex items-center gap-1`}
                  title={
                    selectedDetail.validation.canPublish
                      ? 'Xuất bản đề thi cho học sinh'
                      : 'Cần khắc phục các điều kiện chưa đạt trước khi xuất bản'
                  }
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Xuất bản đề</span>
                </button>
              )}
              {selectedDetail.item.trang_thai !== 'draft' &&
                selectedDetail.validation.attemptCount === 0 && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleStatusChange(selectedDetail.item, 'draft')}
                    className={`${btnSecondary} inline-flex items-center gap-1`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Đưa về nháp</span>
                  </button>
                )}
              {selectedDetail.item.trang_thai !== 'archived' && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleStatusChange(selectedDetail.item, 'archived')}
                  className={`${btnSecondary} inline-flex items-center gap-1`}
                >
                  <Archive className="w-3.5 h-3.5 text-amber-300" />
                  <span>Lưu trữ</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white border border-slate-700 cursor-pointer"
                title="Đóng chi tiết đề"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {actionError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-200 flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Publish Readiness & Attempt Guard Banners */}
          {!selectedDetail.validation.canPublish && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/35 p-3 text-xs text-amber-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>Chưa đủ điều kiện xuất bản đề thi:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {selectedDetail.validation.issues.map((iss, i) => (
                  <li key={i}>{iss}</li>
                ))}
              </ul>
            </div>
          )}

          {selectedDetail.validation.canPublish && selectedDetail.item.trang_thai === 'draft' && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Đề thi đạt đủ điều kiện toàn vẹn (câu hỏi đã xuất bản, ngân hàng đang hoạt động, không rò rỉ câu VIP). Sẵn sàng xuất bản!
              </span>
            </div>
          )}

          {selectedDetail.validation.attemptCount > 0 && (
            <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/30 p-2.5 text-xs text-cyan-200">
              Đề thi đã có <strong>{selectedDetail.validation.attemptCount} lượt học sinh làm bài</strong>. Để bảo toàn lịch sử điểm số, hệ thống chỉ cho phép chuyển sang Lưu trữ (không cho hạ về Bản nháp).
            </div>
          )}

          {/* Edit Exam Metadata Form */}
          {editingMeta && (
            <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <label className="grid gap-1 lg:col-span-2">
                <span className="text-xs font-semibold text-slate-300">Tiêu đề đề thi</span>
                <input
                  type="text"
                  className={inputCls}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Gói truy cập</span>
                <select
                  className={inputCls}
                  value={editTier}
                  onChange={(e) => setEditTier(e.target.value as AccessTier)}
                >
                  {TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Loại đề</span>
                <select
                  className={inputCls}
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as typeof editType)}
                >
                  {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Thời gian làm bài (phút)</span>
                <input
                  type="number"
                  min={1}
                  max={600}
                  className={inputCls}
                  value={editDuration}
                  onChange={(e) => setEditDuration(Math.max(1, Number(e.target.value) || 50))}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-semibold text-slate-300">Ngưỡng điểm đạt</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className={inputCls}
                  value={editPassText}
                  onChange={(e) => setEditPassText(e.target.value)}
                />
              </label>
              <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={actionBusy || !editTitle.trim()}
                  onClick={() => void handleSaveMeta()}
                  className={btnPrimary}
                >
                  Lưu thay đổi đề thi
                </button>
                <button
                  type="button"
                  onClick={() => setEditingMeta(false)}
                  className={btnSecondary}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {/* Questions Grouped by 3 Parts */}
          <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
            {groupedParts.length === 0 ? (
              <p className="text-xs text-slate-400">Đề thi hiện chưa có câu hỏi nào.</p>
            ) : (
              groupedParts.map((part) => (
                <div key={part.key} className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 border-b border-slate-800 pb-1">
                    {part.title} ({part.questions.length} câu)
                  </div>
                  {part.questions.map((q) => {
                    const opts = Array.isArray(q.du_lieu_cau_hoi?.phuong_an)
                      ? q.du_lieu_cau_hoi.phuong_an
                      : [];
                    const props = Array.isArray(q.du_lieu_cau_hoi?.menh_de)
                      ? q.du_lieu_cau_hoi.menh_de
                      : [];
                    const correctIdx =
                      typeof q.dap_an_dung?.index === 'number' ? q.dap_an_dung.index : -1;
                    return (
                      <div
                        key={`${q.thu_tu}-${q.ma_cau_hoi}`}
                        className="p-3 rounded-lg bg-[#0b1120] border border-slate-800 text-xs space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white">Câu {q.thu_tu}</span>
                            <span className="text-emerald-300 font-semibold">
                              ({Number(q.diem_toi_da).toFixed(2)} điểm)
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                              {LEVEL_LABELS[q.muc_do] || q.muc_do}
                            </span>
                            {q.ten_chu_de && (
                              <span className="text-slate-400">{q.ten_chu_de}</span>
                            )}
                          </div>
                          <span className="px-2 py-0.5 rounded border border-slate-700 text-slate-300">
                            Gói hiệu lực: {TIER_LABELS[q.effective_tier] || q.effective_tier}
                          </span>
                        </div>

                        <div className="text-slate-100 text-sm">
                          <RichLessonContent content={q.noi_dung} />
                        </div>

                        {opts.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {opts.map((opt, idx) => (
                              <div
                                key={idx}
                                className={`px-2.5 py-1 rounded border ${
                                  idx === correctIdx
                                    ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200 font-semibold'
                                    : 'border-slate-800 text-slate-300'
                                }`}
                              >
                                {['A', 'B', 'C', 'D'][idx]}.{' '}
                                <RichLessonContent content={opt} mode="inline" />
                              </div>
                            ))}
                          </div>
                        )}

                        {props.length > 0 && (
                          <div className="space-y-1">
                            {props.map((m) => {
                              const isTrue = Boolean(q.dap_an_dung?.menh_de?.[m.id]);
                              return (
                                <div
                                  key={m.id}
                                  className="px-2.5 py-1 rounded border border-slate-800 flex items-center justify-between gap-2"
                                >
                                  <span>
                                    <strong>{m.id})</strong>{' '}
                                    <RichLessonContent content={m.text} mode="inline" />
                                  </span>
                                  <span
                                    className={`font-bold shrink-0 ${
                                      isTrue ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {isTrue ? 'ĐÚNG' : 'SAI'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {q.dinh_dang_cau === 'tra_loi_ngan' && (
                          <div className="text-emerald-300 font-semibold">
                            Đáp án: {String(q.dap_an_dung?.gia_tri ?? '—')}
                            {q.du_lieu_cau_hoi?.don_vi ? ` ${q.du_lieu_cau_hoi.don_vi}` : ''}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
};
