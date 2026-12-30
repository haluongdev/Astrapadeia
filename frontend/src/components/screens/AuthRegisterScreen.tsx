import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  Mail,
  Lock,
  User,
  GraduationCap,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { ScreenId } from '../../types';
import { useApp } from '../../context/AppContext';
import { authApi } from '../../services/authApi';
import { GoogleLogoSvg } from '../common/GoogleAuthModal';

interface AuthRegisterScreenProps {
  onNavigate: (screenId: ScreenId) => void;
}

export const AuthRegisterScreen: React.FC<AuthRegisterScreenProps> = ({ onNavigate }) => {
  const { registerWithEmailOtp, systemConfig } = useApp();
  const [registrationEnabled, setRegistrationEnabled] = useState<boolean>(systemConfig.allowRegistration !== false);
  const [minPasswordLength, setMinPasswordLength] = useState<number>(Math.max(8, systemConfig.minPasswordLength || 8));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [grade, setGrade] = useState<'10' | '11' | '12'>('12');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [agreePrivacy, setAgreePrivacy] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void authApi
      .publicConfig()
      .then((cfg) => {
        if (!active || !cfg) return;
        setRegistrationEnabled(cfg.registrationEnabled !== false);
        if (typeof cfg.minPasswordLength === 'number' && cfg.minPasswordLength >= 8) {
          setMinPasswordLength(cfg.minPasswordLength);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    if (!registrationEnabled) {
      setErrorMessage('Hệ thống đang tạm dừng đăng ký tài khoản mới. Vui lòng quay lại sau.');
      return;
    }
    if (!name.trim() || !email.trim() || !password || !confirmPassword) {
      setErrorMessage('Vui lòng nhập đầy đủ thông tin bắt buộc.');
      return;
    }
    if (!email.includes('@') || !email.includes('.')) {
      setErrorMessage('Địa chỉ Gmail/Email không hợp lệ.');
      return;
    }
    if (password.length < minPasswordLength) {
      setErrorMessage(`Mật khẩu phải có ít nhất ${minPasswordLength} ký tự.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!agreeTerms || !agreePrivacy) {
      setErrorMessage('Bạn cần đồng ý với Điều khoản và Chính sách bảo vệ dữ liệu.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await registerWithEmailOtp({
        fullName: name.trim(),
        email: email.trim().toLowerCase(),
        grade: Number(grade) as 10 | 11 | 12,
        password,
      });
      if (!res.success) {
        setErrorMessage(res.message);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onNavigate('auth-otp');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể đăng ký. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-6 p-6 sm:p-8 rounded-xl cosmic-card border border-indigo-500/30 relative shadow-2xl">
      <div className="absolute -top-12 -right-12 w-48 h-48 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-44 h-44 bg-cyan-500/15 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10 space-y-5">
        {/* Header */}
        <div className="text-center space-y-2">
          <img
            src="/astrapeidia-logo.png"
            alt="Logo Astrapeidia"
            className="w-12 h-12 mx-auto rounded-2xl object-cover shadow-md ring-1 ring-indigo-500/30"
          />
          <div className="text-xs uppercase font-bold text-cyan-400">
            Đăng ký Học sinh Astrapeidia
          </div>
          <h2 className="text-2xl font-extrabold text-white font-space">
            Tạo Tài Khoản Mới
          </h2>
          <p className="text-xs text-slate-400">
            Bắt đầu hành trình chinh phục kỳ thi THPT cùng Astrapeidia
          </p>
        </div>

        {/* Google OAuth — Sắp ra mắt (không tạo tài khoản ảo localStorage) */}
        <button
          type="button"
          disabled
          title="Tính năng đăng ký qua Google OAuth đang được phát triển"
          className="w-full py-2.5 px-4 rounded-xl bg-white/10 text-slate-300 border border-white/10 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-not-allowed opacity-75"
        >
          <GoogleLogoSvg className="w-4 h-4 opacity-75" />
          <span>Đăng ký nhanh với Google</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
            Sắp ra mắt
          </span>
        </button>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <div className="flex-1 h-px bg-white/10" />
          <span>hoặc đăng ký bằng Gmail + OTP</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        {!registrationEnabled && (
          <div role="alert" className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2.5 animate-fadeIn">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <div>
              <div className="font-bold text-amber-300">Tạm dừng đăng ký tài khoản mới</div>
              <p className="mt-0.5 leading-relaxed">
                Quản trị viên hiện đang tạm đóng chức năng đăng ký mới. Nếu bạn đã có tài khoản, vui lòng đăng nhập như bình thường.
              </p>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 animate-fadeIn">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleRegister} className="space-y-3.5 text-xs">
          <div>
            <label className="text-slate-300 font-semibold block mb-1">
              Họ và tên học sinh: <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Văn An"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="text-slate-300 font-semibold block mb-1">
              Gmail nhận mã OTP xác thực: <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="hocsinh@gmail.com"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="text-slate-300 font-semibold block mb-1">
              Khối lớp đang học: <span className="text-rose-400">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['10', '11', '12'] as const).map(g => (
                <button
                  type="button"
                  key={g}
                  onClick={() => setGrade(g)}
                  className={`py-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                    grade === g
                      ? 'bg-indigo-600 border-cyan-400 text-white shadow-md shadow-indigo-600/30'
                      : 'bg-[#0a0e22] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Lớp {g}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-slate-300 font-semibold block mb-1">
              Mật khẩu: <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                disabled={!registrationEnabled}
                onChange={e => setPassword(e.target.value)}
                placeholder={`Tối thiểu ${minPasswordLength} ký tự, chữ & số`}
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none transition disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="text-slate-300 font-semibold block mb-1">
              Xác nhận mật khẩu: <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại chính xác mật khẩu"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none transition"
              />
            </div>
          </div>

          {/* Legal Compliance */}
          <div className="space-y-2 pt-1 border-t border-white/5">
            <label className="flex items-start gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={e => setAgreeTerms(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-cyan-400"
              />
              <span className="leading-snug">
                Tôi đồng ý với <strong className="text-cyan-300">Điều khoản sử dụng</strong> của hệ thống học tập Astrapeidia.
              </span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={agreePrivacy}
                onChange={e => setAgreePrivacy(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-cyan-400"
              />
              <span className="leading-snug">
                Đồng ý với <strong className="text-cyan-300">Chính sách bảo vệ dữ liệu cá nhân</strong> theo Luật số 91/2025/QH15.
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isLoading || !registrationEnabled}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 via-indigo-500 to-purple-600 text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 hover:brightness-110 transition interactive-bounce disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {!registrationEnabled ? (
              <span>Đăng ký mới đang tạm đóng</span>
            ) : isLoading ? (
              <span>Đang gửi mã OTP về Gmail...</span>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Đăng Ký & Nhận Mã OTP</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400 pt-2 border-t border-white/5">
          Đã có tài khoản?{' '}
          <button
            onClick={() => onNavigate('auth-login')}
            className="text-cyan-300 font-bold hover:underline"
          >
            Đăng nhập ngay
          </button>
        </div>
      </div>
    </div>
  );
};
