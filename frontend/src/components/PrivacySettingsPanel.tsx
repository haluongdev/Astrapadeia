import React, { useEffect, useState } from 'react';
import { authApi, type DeletionRequestItem } from '../services/authApi';
import { useApp } from '../context/AppContext';

const DELETION_STATUS_META: Record<DeletionRequestItem['status'], { label: string; badgeClass: string }> = {
  new: { label: 'Đã tiếp nhận · Chờ QTV xử lý', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/30' },
  in_review: { label: 'QTV đang xem xét', badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30' },
  rejected: { label: 'Đã bị từ chối', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/30' },
  done: { label: 'Đã hoàn tất xử lý', badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' },
};

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('vi-VN');
};

export const PrivacySettingsPanel: React.FC = () => {
  const { updateProfile, currentUser } = useApp();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [latestDeletion, setLatestDeletion] = useState<DeletionRequestItem | null>(null);

  useEffect(() => {
    let active = true;
    authApi.profile().then((data) => {
      if (!active) return;
      setEnabled(Boolean(data.profile?.ai_personalization));
      setLatestDeletion(data.deletionRequest ?? data.deletionRequests?.[0] ?? null);
      if (currentUser.role === 'student') updateProfile({ allowAIPersonalization: Boolean(data.profile?.ai_personalization) });
    }).catch((e: unknown) => {
      if (active) setNotice(e instanceof Error ? e.message : 'Không thể tải cài đặt');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const saveAi = async () => {
    if (busy || loading) return;
    setBusy(true); setNotice('');
    try {
      await authApi.updateProfile({ allowAiPersonalization: !enabled });
      const confirmed: any = await authApi.profile();
      if (Boolean(confirmed.profile?.ai_personalization) !== !enabled) {
        throw new Error('Máy chủ chưa xác nhận lựa chọn Trợ lý AI.');
      }
      setEnabled(!enabled);
      updateProfile({ allowAIPersonalization: !enabled });
      setNotice('Đã lưu lựa chọn Trợ lý AI vào PostgreSQL.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Không thể lưu lựa chọn');
    } finally { setBusy(false); }
  };

  const download = async () => {
    setBusy(true); setNotice('');
    try {
      const data = await authApi.exportProfile();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'astrapeidia-du-lieu-ca-nhan.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice('Đã yêu cầu tải dữ liệu JSON. Tệp này có thể chứa thông tin cá nhân; hãy giữ an toàn.');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Không thể tải dữ liệu'); }
    finally { setBusy(false); }
  };

  const hasOpenDeletion = latestDeletion?.status === 'new' || latestDeletion?.status === 'in_review';

  const requestDelete = async () => {
    if (busy || hasOpenDeletion || !window.confirm('Bạn muốn GỬI YÊU CẦU xóa dữ liệu? Yêu cầu này KHÔNG xóa tài khoản ngay lập tức.')) return;
    setBusy(true); setNotice('');
    try {
      const res = await authApi.requestDeletion();
      if (res.deletionRequest) {
        setLatestDeletion(res.deletionRequest);
      } else {
        const refreshed = await authApi.profile();
        setLatestDeletion(refreshed.deletionRequest ?? refreshed.deletionRequests?.[0] ?? null);
      }
      setNotice(res.message || 'Đã gửi yêu cầu xóa dữ liệu. Tài khoản chưa bị xóa.');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Không thể gửi yêu cầu'); }
    finally { setBusy(false); }
  };

  const isQtnd = currentUser.role === 'qtnd';

  return (
    <section className={`max-w-3xl mx-auto p-5 sm:p-8 cosmic-card rounded-xl border ${isQtnd ? 'border-slate-800' : 'border-indigo-500/30'} space-y-6 text-white`}>
      <header className="space-y-2 text-center">
        <p className={`text-xs font-bold uppercase ${isQtnd ? 'text-emerald-400' : 'text-cyan-400'}`}>
          {isQtnd ? 'Tài khoản Biên tập viên (QTND)' : 'Cài đặt & Quyền riêng tư'}
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold">Cài Đặt & Quyền Riêng Tư</h2>
        <p className="text-sm text-slate-300">
          {isQtnd
            ? 'Quản lý thông tin tài khoản biên tập viên, tùy chọn quyền riêng tư và trích xuất dữ liệu cá nhân.'
            : 'Quản lý lựa chọn về dữ liệu cá nhân. Hồ sơ và mục tiêu học tập có mục riêng trong menu tài khoản.'}
        </p>
      </header>
      {isQtnd && (
        <div className="rounded-xl border border-slate-800 bg-black/20 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-12 h-12 rounded-xl object-cover ring-1 ring-emerald-500/40"
            />
            <div>
              <div className="font-bold text-white">{currentUser.name}</div>
              <div className="text-xs text-slate-400">{currentUser.email}</div>
              <div className="text-xs text-emerald-400 font-semibold mt-0.5">
                Vai trò: Quản trị nội dung (QTND)
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
        <h3 className="font-semibold">Bật / tắt Trợ lý AI Cosmos (mô phỏng)</h3>
        <p className="text-sm text-slate-300">Tắt sẽ chặn gửi câu hỏi mới đến Cosmos mô phỏng. Các tích hợp AI khác cần được kiểm tra riêng trước khi triển khai thật.</p>
        <button type="button" disabled={loading || busy} onClick={saveAi}
          className="px-4 py-2 rounded-lg bg-indigo-600 disabled:opacity-50 font-semibold">
          {loading ? 'Đang tải…' : enabled ? 'Đang bật · Nhấn để tắt' : 'Đang tắt · Nhấn để bật'}
        </button>
      </div>
      <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
        <h3 className="font-semibold">Tải dữ liệu cá nhân</h3>
        <p className="text-sm text-slate-300">Tải bản JSON mà API hiện hỗ trợ: thông tin tài khoản, hồ sơ và yêu cầu xóa. Chưa bao gồm toàn bộ lịch sử học tập.</p>
        <button type="button" disabled={busy || loading} onClick={download}
          className="px-4 py-2 rounded-lg bg-indigo-600 disabled:opacity-50 font-semibold">Tải dữ liệu JSON</button>
      </div>
      <div className="rounded-xl border border-rose-500/30 bg-black/20 p-4 space-y-3">
        <h3 className="font-semibold">Yêu cầu xóa tài khoản và dữ liệu</h3>
        <p className="text-sm text-slate-300">Chỉ ghi nhận yêu cầu để xử lý, không tự động xóa tài khoản hoặc dữ liệu.</p>
        {latestDeletion && (
          <div className="rounded-lg border border-white/10 bg-slate-900/60 p-3 space-y-1.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-400">Trạng thái yêu cầu gần nhất</span>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${DELETION_STATUS_META[latestDeletion.status]?.badgeClass ?? 'bg-slate-700 text-slate-200 border-slate-500/40'}`}>
                {DELETION_STATUS_META[latestDeletion.status]?.label ?? latestDeletion.status}
              </span>
            </div>
            <div className="text-xs text-slate-400">
              Gửi lúc: <span className="text-slate-200">{formatDateTime(latestDeletion.created_at)}</span>
              {latestDeletion.handled_at && (
                <> · Cập nhật: <span className="text-slate-200">{formatDateTime(latestDeletion.handled_at)}</span></>
              )}
            </div>
            {latestDeletion.review_note && (
              <div className="text-xs text-slate-200 bg-white/5 border border-white/10 rounded-md p-2">
                <span className="font-semibold text-amber-300">Phản hồi từ QTV:</span> {latestDeletion.review_note}
              </div>
            )}
          </div>
        )}
        <button type="button" disabled={busy || loading || hasOpenDeletion} onClick={requestDelete}
          className="px-4 py-2 rounded-lg bg-rose-700 disabled:opacity-50 font-semibold">
          {latestDeletion?.status === 'in_review'
            ? 'Yêu cầu đang được QTV xem xét'
            : latestDeletion?.status === 'new'
              ? 'Đã gửi yêu cầu · Chờ xử lý'
              : latestDeletion?.status === 'rejected'
                ? 'Gửi lại yêu cầu xóa dữ liệu'
                : 'Gửi yêu cầu xóa dữ liệu'}
        </button>
      </div>
      {notice && <p role="status" className="rounded-lg bg-indigo-500/15 border border-indigo-400/30 p-3 text-sm">{notice}</p>}
    </section>
  );
};
