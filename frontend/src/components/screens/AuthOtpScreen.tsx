import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  MailCheck,
  Sparkles,
  Mail,
} from 'lucide-react';
import { ScreenId, UserProfile } from '../../types';
import { useApp } from '../../context/AppContext';
import { canShowDevOtpPreview } from '../../context/session/useServerSession';

interface AuthOtpScreenProps {
  onNavigate: (screenId: ScreenId) => void;
  onAuthSuccess?: (user: UserProfile | undefined, fallbackScreen: ScreenId) => void;
}

export const AuthOtpScreen: React.FC<AuthOtpScreenProps> = ({ onNavigate, onAuthSuccess }) => {
  const { pendingRegistration, verifyRegistrationOtp, resendRegistrationOtp } = useApp();
  const [manualEmail, setManualEmail] = useState(pendingRegistration?.email || '');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [deliveryMessage, setDeliveryMessage] = useState<string | null>(
    pendingRegistration?.deliveryMessage || null
  );
  const [devOtp, setDevOtp] = useState<string | null>(pendingRegistration?.devOtp || null);
  const [timeLeft, setTimeLeft] = useState(600);
  const [errorMessage, setErrorMessage] = useState('');
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [successNeedsLogin, setSuccessNeedsLogin] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const targetEmail = (pendingRegistration?.email || manualEmail).trim().toLowerCase();
  const showLocalDevOtp = canShowDevOtpPreview(
    Boolean(import.meta.env.DEV),
    typeof window !== 'undefined' ? window.location.hostname : '',
    devOtp
  );

  useEffect(() => {
    inputsRef.current[0]?.focus();
    if (pendingRegistration?.email) {
      setManualEmail(pendingRegistration.email);
    }
    if (pendingRegistration?.deliveryMessage) {
      setDeliveryMessage(pendingRegistration.deliveryMessage);
    }
    if (pendingRegistration?.devOtp) {
      setDevOtp(pendingRegistration.devOtp);
    }
  }, [pendingRegistration?.email, pendingRegistration?.deliveryMessage, pendingRegistration?.devOtp]);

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
    if (!showLocalDevOtp || !devOtp) return;
    setOtpDigits(devOtp.split('').slice(0, 6));
    setErrorMessage('');
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const fullOtp = otpDigits.join('');
    if (!/^\d{6}$/.test(fullOtp)) {
      setErrorMessage('Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    if (!targetEmail || !targetEmail.includes('@')) {
      setErrorMessage('Vui lòng nhập địa chỉ email đã đăng ký.');
      return;
    }
    if (timeLeft <= 0) {
      setErrorMessage('Mã OTP đã hết hạn. Vui lòng nhấn "Gửi lại mã OTP mới".');
      return;
    }

    setIsVerifying(true);
    try {
      const res = await verifyRegistrationOtp(targetEmail, fullOtp);
      if (!res.success) {
        setErrorMessage(res.message);
        return;
      }
      setIsSuccess(true);
      setSuccessNeedsLogin(Boolean(res.needsLogin));
      setTimeout(() => {
        if (res.needsLogin) {
          onNavigate('auth-login');
        } else if (onAuthSuccess) {
          onAuthSuccess(res.user, 'onboarding');
        } else {
          onNavigate('onboarding');
        }
      }, 500);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!targetEmail || !targetEmail.includes('@')) {
      setErrorMessage('Vui lòng nhập địa chỉ email đã đăng ký trước khi gửi lại mã OTP.');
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
      setDeliveryMessage(res.deliveryMessage || res.message);
      if (res.devOtp) {
        setDevOtp(res.devOtp);
      }
      setTimeLeft(600);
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
          Nhập mã OTP 6 chữ số đã gửi tới{' '}
          <strong className="text-cyan-300">{targetEmail || 'email của bạn'}</strong>
        </p>
      </div>

      {isSuccess ? (
        <div className="p-6 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-center space-y-3 animate-fadeIn">
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
          <h3 className="text-base font-bold text-white">Xác Thực Thành Công!</h3>
          <p className="text-xs text-slate-300">
            {successNeedsLogin
              ? 'Tài khoản đã được kích hoạt trên máy chủ. Đang chuyển về trang Đăng nhập...'
              : 'Tài khoản đã được kích hoạt và đăng nhập an toàn. Đang mở không gian học tập Astrapeidia...'}
          </p>
        </div>
      ) : (
        <form onSubmit={handleVerify} className="space-y-5">
          {!pendingRegistration?.email && (
            <div className="text-xs">
              <label className="text-slate-300 font-semibold block mb-1">
                Email đã đăng ký:
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={manualEmail}
                  onChange={e => setManualEmail(e.target.value)}
                  placeholder="hocsinh@gmail.com"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Trạng thái gửi OTP về Email — Hộp thư OTP nhanh CHỈ hiện trên localhost DEV */}
          {(deliveryMessage || showLocalDevOtp) && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3.5 space-y-2.5 text-xs">
              {deliveryMessage && (
                <div className="flex items-start gap-2 text-cyan-200">
                  <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-cyan-400" />
                  <span>{deliveryMessage}</span>
                </div>
              )}
              {showLocalDevOtp && devOtp && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-cyan-500/20">
                  <div>
                    <div className="text-[11px] text-slate-300">Hộp thư OTP nhanh (chỉ localhost DEV):</div>
                    <div className="text-xl font-mono font-extrabold tracking-[0.25em] text-cyan-200">
                      {devOtp}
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
            <span>Tối đa 5 lần nhập sai</span>
          </div>

          <button
            type="submit"
            disabled={isVerifying}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 transition disabled:opacity-50"
          >
            <span>{isVerifying ? 'Đang xác thực...' : 'Xác Thực & Kích Hoạt Tài Khoản'}</span>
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
              Đổi Email khác
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
