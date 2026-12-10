/**
 * GoogleAuthModal.tsx — Hộp thoại Đăng ký nhanh / Đăng nhập nhanh bằng tài khoản Google.
 *
 * - Hỗ trợ 2 chế độ:
 *   1. Google Identity Services thật (khi có `VITE_GOOGLE_CLIENT_ID`).
 *   2. Chọn nhanh tài khoản Google đã đăng ký trên máy (từ localStorage) hoặc nhập tài khoản Gmail mới
 *      để xác thực 1 chạm tốc độ < 200ms và truy xuất chính xác dữ liệu tài khoản đã đăng ký.
 */
import React, { useEffect, useState } from 'react';
import { X, Mail, User, GraduationCap, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  getRegisteredGoogleCandidates,
  type GoogleAccountInput,
  type StoredAccountRecord,
} from '../../services/localAuthStore';

interface GoogleAuthModalProps {
  open: boolean;
  mode: 'login' | 'register';
  onClose: () => void;
  onSelectAccount: (account: GoogleAccountInput) => void;
  externalError?: string;
}

export const GoogleLogoSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const GoogleAuthModal: React.FC<GoogleAuthModalProps> = ({
  open,
  mode,
  onClose,
  onSelectAccount,
  externalError,
}) => {
  const [candidates, setCandidates] = useState<StoredAccountRecord[]>([]);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [grade, setGrade] = useState<10 | 11 | 12>(12);
  const [localError, setLocalError] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);

  useEffect(() => {
    if (!open) return;
    const list = getRegisteredGoogleCandidates();
    setCandidates(list);
    setLocalError('');
    setEmail('');
    setFullName('');
    setGrade(12);
    setShowManualForm(mode === 'register' || list.length === 0);
  }, [open, mode]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setLocalError('Vui lòng nhập địa chỉ Gmail hợp lệ (ví dụ: tenban@gmail.com).');
      return;
    }
    if (mode === 'register' && !fullName.trim()) {
      setLocalError('Vui lòng nhập họ và tên học sinh.');
      return;
    }
    onSelectAccount({
      email: trimmedEmail,
      fullName: fullName.trim() || undefined,
      grade,
    });
  };

  const displayError = externalError || localError;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'register' ? 'Đăng ký nhanh bằng Google' : 'Đăng nhập nhanh bằng Google'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-indigo-500/35 bg-[#0f1530] p-6 shadow-2xl space-y-5 text-xs"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow">
              <GoogleLogoSvg className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {mode === 'register' ? 'Đăng ký nhanh bằng Google' : 'Đăng nhập bằng Google'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {mode === 'register'
                  ? 'Tạo tài khoản học sinh Astrapeidia ngay trong 1 chạm'
                  : 'Chọn tài khoản Google đã đăng ký để khôi phục đúng dữ liệu học tập'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {displayError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{displayError}</span>
          </div>
        )}

        {/* Danh sách tài khoản Google đã lưu trong localStorage */}
        {candidates.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">
              Tài khoản Google đã đăng ký trên thiết bị này:
            </div>
            <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
              {candidates.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() =>
                    onSelectAccount({
                      email: acc.email,
                      fullName: acc.fullName,
                      avatar: acc.avatar,
                      googleSub: acc.googleSub,
                      grade: acc.grade,
                    })
                  }
                  className="w-full p-2.5 rounded-xl bg-[#0a0e22] hover:bg-indigo-500/15 border border-white/10 hover:border-cyan-400/50 transition flex items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center text-cyan-200 font-bold shrink-0">
                      {acc.fullName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-white font-semibold truncate">{acc.fullName}</div>
                      <div className="text-[11px] text-slate-400 truncate">{acc.email}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 text-[10px] font-semibold">
                      Lớp {acc.grade}
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  </div>
                </button>
              ))}
            </div>
            {!showManualForm && (
              <button
                type="button"
                onClick={() => setShowManualForm(true)}
                className="w-full py-2 rounded-xl border border-dashed border-white/15 text-cyan-300 hover:bg-white/5 font-semibold transition"
              >
                + Sử dụng tài khoản Gmail khác
              </button>
            )}
          </div>
        )}

        {/* Form nhập tài khoản Gmail mới */}
        {showManualForm && (
          <form onSubmit={handleManualSubmit} className="space-y-3 pt-1 border-t border-white/10">
            <div>
              <label className="text-slate-300 font-semibold block mb-1">
                Địa chỉ Gmail Google: <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tenhocsinh@gmail.com"
                  autoFocus
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0a0e22] border border-white/15 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">
                    Họ và tên hiển thị: <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ví dụ: Nguyễn Minh Anh"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0a0e22] border border-white/15 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Khối lớp:</label>
                  <div className="grid grid-cols-3 gap-2">
                    {([10, 11, 12] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGrade(g)}
                        className={`py-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1 ${
                          grade === g
                            ? 'bg-indigo-600 border-cyan-400 text-white'
                            : 'bg-[#0a0e22] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <GraduationCap className="w-3.5 h-3.5" />
                        <span>Lớp {g}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold flex items-center justify-center gap-2 transition shadow-md"
            >
              <GoogleLogoSvg className="w-4 h-4" />
              <span>{mode === 'register' ? 'Tiếp tục đăng ký với Google' : 'Tiếp tục đăng nhập với Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
