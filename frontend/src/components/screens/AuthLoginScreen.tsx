import React, { useState } from 'react';
import {
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { ScreenId } from '../../types';
import { useApp } from '../../context/AppContext';
import { GoogleAuthModal, GoogleLogoSvg } from '../common/GoogleAuthModal';
import type { GoogleAccountInput } from '../../services/localAuthStore';

interface AuthLoginScreenProps {
  onNavigate: (screenId: ScreenId) => void;
}

export const AuthLoginScreen: React.FC<AuthLoginScreenProps> = ({ onNavigate }) => {
  const { loginWithCredentials, loginWithGoogle } = useApp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Google Quick Login state
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleError, setGoogleError] = useState('');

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
      onNavigate(res.targetScreen || 'home');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLoginSelect = (account: GoogleAccountInput) => {
    setGoogleError('');
    setErrorMessage('');
    const res = loginWithGoogle(account);
    if (!res.success) {
      setGoogleError(res.message);
      return;
    }
    setGoogleModalOpen(false);
    onNavigate(res.targetScreen || 'home');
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
            Học tập, luyện thi THPT và kết nối Trợ lý AI theo chương trình lớp 12
          </p>
        </div>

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

        {/* Google Quick Login Button */}
        <button
          type="button"
          onClick={() => {
            setGoogleError('');
            setGoogleModalOpen(true);
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md transition"
        >
          <GoogleLogoSvg className="w-4 h-4" />
          <span>Đăng nhập nhanh với Google</span>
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

      <GoogleAuthModal
        open={googleModalOpen}
        mode="login"
        externalError={googleError}
        onClose={() => setGoogleModalOpen(false)}
        onSelectAccount={handleGoogleLoginSelect}
      />
    </div>
  );
};
