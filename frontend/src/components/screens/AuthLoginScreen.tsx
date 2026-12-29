import React, { useState } from 'react';
import {
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { ScreenId, UserProfile } from '../../types';
import { useApp } from '../../context/AppContext';
import { GoogleLogoSvg } from '../common/GoogleAuthModal';

interface AuthLoginScreenProps {
  onNavigate: (screenId: ScreenId) => void;
  onAuthSuccess?: (user: UserProfile | undefined, fallbackScreen: ScreenId) => void;
}

export const AuthLoginScreen: React.FC<AuthLoginScreenProps> = ({ onNavigate, onAuthSuccess }) => {
  const { loginWithCredentials, screenParams } = useApp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const sessionExpiredMessage =
    typeof screenParams?.sessionExpiredMessage === 'string' && screenParams.sessionExpiredMessage.trim()
      ? screenParams.sessionExpiredMessage.trim()
      : '';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);
    try {
      const res = await loginWithCredentials(identifier, password, rememberMe);
      if (!res.success) {
        if (res.needsOtp) {
          onNavigate('auth-otp');
          return;
        }
        setErrorMessage(res.message);
        return;
      }
      setPassword('');
      const fallbackScreen = res.targetScreen || 'home';
      if (onAuthSuccess) {
        onAuthSuccess(res.user, fallbackScreen);
      } else {
        onNavigate(fallbackScreen);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-6 p-6 sm:p-8 rounded-xl cosmic-card border border-indigo-500/30 relative shadow-2xl">
      {/* Decorative gradient glow */}
      <div className="absolute -top-12 -left-12 w-48 h-48 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -right-10 w-44 h-44 bg-cyan-500/15 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10 space-y-5">
        {/* Header */}
        <div className="text-center space-y-2">
          <img
            src="/astrapeidia-logo.png"
            alt="Logo Astrapeidia"
            className="w-14 h-14 mx-auto rounded-2xl object-cover shadow-lg shadow-indigo-500/20 ring-1 ring-indigo-500/30"
          />
          <div className="text-xs uppercase font-bold text-cyan-400">
            Xác thực Astrapeidia
          </div>
          <h2 className="text-2xl font-extrabold text-white font-space">
            Đăng Nhập Tài Khoản
          </h2>
          <p className="text-xs text-slate-400">
            Học tập, luyện thi THPT và kết nối Trợ lý AI thông minh
          </p>
        </div>

        {!errorMessage && sessionExpiredMessage && (
          <div
            role="status"
            className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs flex items-center gap-2 animate-fadeIn"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{sessionExpiredMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 animate-fadeIn">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleLogin} className="space-y-4 text-xs">
          <div>
            <label className="text-slate-300 font-semibold block mb-1">
              Email hoặc Số điện thoại:
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                placeholder="tenban@gmail.com hoặc vip1.hocsinh@scholyx.edu.vn"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-slate-300 font-semibold">Mật khẩu:</label>
              <button
                type="button"
                onClick={() => onNavigate('auth-forgot')}
                className="text-[11px] text-cyan-400 hover:underline"
              >
                Quên mật khẩu?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Tối thiểu 8 ký tự"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#0a0e22] border border-white/10 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={e => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded accent-cyan-400"
              />
              <span>Ghi nhớ đăng nhập trên thiết bị này</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 transition interactive-bounce disabled:opacity-50"
          >
            {isLoading ? (
              <span>Đang xác thực thông tin...</span>
            ) : (
              <>
                <span>Đăng Nhập Vào Astrapeidia</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <div className="flex-1 h-px bg-white/10" />
          <span>hoặc đăng nhập nhanh</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        {/* Google OAuth — Sắp ra mắt (không tạo tài khoản ảo localStorage) */}
        <button
          type="button"
          disabled
          title="Tính năng đăng nhập qua Google OAuth đang được phát triển"
          className="w-full py-2.5 px-4 rounded-xl bg-white/10 text-slate-300 border border-white/10 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-not-allowed opacity-75"
        >
          <GoogleLogoSvg className="w-4 h-4 opacity-75" />
          <span>Đăng nhập nhanh với Google</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
            Sắp ra mắt
          </span>
        </button>

        {/* Links to Register & OTP */}
        <div className="text-center space-y-2 pt-2 border-t border-white/5 text-xs text-slate-400">
          <div>
            Chưa có tài khoản?{' '}
            <button
              onClick={() => onNavigate('auth-register')}
              className="text-cyan-300 font-bold hover:underline"
            >
              Đăng ký tài khoản mới ngay
            </button>
          </div>
          <div>
            Có mã kích hoạt?{' '}
            <button
              onClick={() => onNavigate('auth-otp')}
              className="text-indigo-300 hover:underline"
            >
              Nhập mã OTP kích hoạt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
