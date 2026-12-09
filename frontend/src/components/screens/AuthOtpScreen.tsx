import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  MailCheck,
  Sparkles
} from 'lucide-react';
import { ScreenId } from '../../types';
import { useApp } from '../../context/AppContext';
import { getPendingOtp, type PendingOtpRecord } from '../../services/localAuthStore';

interface AuthOtpScreenProps {
  onNavigate: (screenId: ScreenId) => void;
}

export const AuthOtpScreen: React.FC<AuthOtpScreenProps> = ({ onNavigate }) => {
  const { pendingRegistration, verifyRegistrationOtp, resendRegistrationOtp } = useApp();
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpInfo, setOtpInfo] = useState<PendingOtpRecord | null>(() =>
    getPendingOtp(pendingRegistration?.email)
  );
  const [timeLeft, setTimeLeft] = useState(() => {
    const rec = getPendingOtp(pendingRegistration?.email);
    if (!rec) return 600;
    return Math.max(0, Math.floor((rec.expiresAt - Date.now()) / 1000));
  });
  const [attemptsLeft, setAttemptsLeft] = useState(() => otpInfo?.attemptsLeft ?? 5);
  const [errorMessage, setErrorMessage] = useState('');
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const targetEmail = pendingRegistration?.email || otpInfo?.email || '';

  useEffect(() => {
    inputsRef.current[0]?.focus();
    const rec = getPendingOtp(pendingRegistration?.email);
    if (rec) {
      setOtpInfo(rec);
      setAttemptsLeft(rec.attemptsLeft);
      setTimeLeft(Math.max(0, Math.floor((rec.expiresAt - Date.now()) / 1000)));
    }
    const onOtpUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<PendingOtpRecord>).detail;
      if (detail && (!pendingRegistration?.email || detail.email === pendingRegistration.email.toLowerCase())) {
        setOtpInfo(detail);
      }
    };
    window.addEventListener('astrapeidia:otp-updated', onOtpUpdated);
    return () => window.removeEventListener('astrapeidia:otp-updated', onOtpUpdated);
  }, [pendingRegistration?.email]);

  useEffect(() => {
    if (timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [timeLeft]);

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (cleaned.length > 1) {
      const digits = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      digits.forEach((d, i) => {
        next[i] = d;
      });
      setOtpDigits(next);
      inputsRef.current[Math.min(5, digits.length)]?.focus();
      return;
    }

    const copy = [...otpDigits];
    copy[index] = cleaned;
    setOtpDigits(copy);

    if (cleaned && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handleAutoFillOtp = () => {
    if (!otpInfo?.code) return;
    setOtpDigits(otpInfo.code.split('').slice(0, 6));
    setErrorMessage('');
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const fullOtp = otpDigits.join('');
    if (!/^\d{6}$/.test(fullOtp)) {
      setErrorMessage('Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    if (!targetEmail) {
      setErrorMessage('Thiếu email đăng ký. Vui lòng quay lại trang Đăng ký.');
      return;
    }
    if (timeLeft <= 0) {
      setErrorMessage('Mã OTP đã hết hạn. Vui lòng nhấn "Gửi lại mã OTP".');
      return;
    }

    setIsVerifying(true);
    try {
      const res = verifyRegistrationOtp(targetEmail, fullOtp);
      if (!res.success) {
        const refreshed = getPendingOtp(targetEmail);
        setAttemptsLeft(refreshed?.attemptsLeft ?? Math.max(0, attemptsLeft - 1));
        setErrorMessage(res.message);
        return;
      }
      setIsSuccess(true);
      setTimeout(() => onNavigate('onboarding'), 450);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!targetEmail) {
      setErrorMessage('Thiếu email đăng ký. Vui lòng quay lại trang Đăng ký.');
      return;
    }
    setErrorMessage('');
    setResendNotice(null);
    setIsResending(true);
    try {
      const res = await resendRegistrationOtp(targetEmail);
      if (!res.success) {
        setErrorMessage(res.message);
        return;
      }
      if (res.otpRecord) {
        setOtpInfo(res.otpRecord);
        setTimeLeft(600);
        setAttemptsLeft(res.otpRecord.attemptsLeft);
      }
      setOtpDigits(['', '', '', '', '', '']);
      setResendNotice(res.message);
      setTimeout(() => setResendNotice(null), 6000);
    } finally {
      setIsResending(false);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="max-w-md mx-auto my-6 p-6 sm:p-8 rounded-xl cosmic-card border border-indigo-500/30 relative shadow-2xl">
      <div className="text-center space-y-2 mb-6">
        <img
          src="/astrapeidia-logo.png"
          alt="Logo Astrapeidia"
          className="w-12 h-12 mx-auto rounded-2xl object-cover shadow-md ring-1 ring-indigo-500/30"
        />
        <div className="text-xs uppercase font-bold text-cyan-400">
          Xác thực OTP Astrapeidia
        </div>
        <h2 className="text-2xl font-extrabold text-white font-space">
          Kích Hoạt Tài Khoản
        </h2>
        <p className="text-xs text-slate-300">
          Nhập mã OTP ngẫu nhiên 6 chữ số đã gửi tới{' '}
          <strong className="text-cyan-300">{targetEmail || 'Gmail của bạn'}</strong>
        </p>
      </div>

      {isSuccess ? (
        <div className="p-6 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-center space-y-3 animate-fadeIn">
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
          <h3 className="text-base font-bold text-white">Xác Thực Thành Công!</h3>
          <p className="text-xs text-slate-300">
            Tài khoản đã được kích hoạt và lưu trữ an toàn. Đang mở không gian học tập Astrapeidia...
          </p>
        </div>
      ) : (
        <form onSubmit={handleVerify} className="space-y-5">
          {/* Trạng thái gửi OTP về Gmail */}
          {otpInfo && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start gap-2 text-cyan-200">
                <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-cyan-400" />
                <span>{otpInfo.deliveryMessage}</span>
              </div>
              {otpInfo.deliveryMode === 'local_preview' && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-cyan-500/20">
                  <div>
                    <div className="text-[11px] text-slate-300">Hộp thư OTP nhanh (chế độ Local):</div>
                    <div className="text-xl font-mono font-extrabold tracking-[0.25em] text-cyan-200">
                      {otpInfo.code}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoFillOtp}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-1 transition shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Điền mã</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {resendNotice && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{resendNotice}</span>
            </div>
          )}

          {/* 6 ô nhập OTP */}
          <div className="flex items-center justify-center gap-2 sm:gap-2.5">
            {otpDigits.map((digit, index) => (
              <input
                key={index}
                ref={el => {
                  inputsRef.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={digit}
                onChange={e => handleDigitChange(index, e.target.value)}
                onKeyDown={e => handleKeyDown(index, e)}
                className="w-11 h-12 sm:w-12 sm:h-14 text-center text-xl font-bold font-mono rounded-xl bg-[#0a0e22] border border-white/15 text-white focus:border-cyan-400 focus:outline-none transition"
              />
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              Hiệu lực: <strong className="text-white">{formatTime(timeLeft)}</strong>
            </span>
            <span>
              Còn <strong className="text-amber-300">{attemptsLeft}</strong> lần thử
            </span>
          </div>

          <button
            type="submit"
            disabled={isVerifying}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 transition disabled:opacity-50"
          >
            <span>{isVerifying ? 'Đang xác thực...' : 'Xác Thực & Vào Học Ngay'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs">
            <button
              type="button"
              disabled={isResending}
              onClick={handleResend}
              className="text-cyan-300 hover:underline flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isResending ? 'Đang gửi lại...' : 'Gửi lại mã OTP mới'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('auth-register')}
              className="text-slate-400 hover:text-white"
            >
              Đổi Gmail khác
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
