import { SYSSettingsReal, SYSVipReal } from './SYSVipReal';
import { SystemRealPanel } from './SystemRealPanels';
import { RBACAdminReal } from './RBACAdminReal';
import { AdminAccountsReal } from './AdminAccountsReal';
import { AiObservabilityPanel } from './admin/AiObservabilityPanel';
import React, { useState } from 'react';
import {
  ShieldCheck,
  Users,
  Key,
  Sliders,
  FileText,
  DollarSign,
  Search,
  Lock,
  Unlock,
  RotateCcw,
  Trash2,
  CheckCircle,
  XCircle,
  Download,
  AlertTriangle,
  Crown,
  Check
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface SystemAdminModuleProps {
  initialTab?: 'overview' | 'accounts' | 'roles' | 'config' | 'audit' | 'revenue' | 'ai_observability';
}

export const SystemAdminModule: React.FC<SystemAdminModuleProps> = ({ initialTab = 'overview' }) => {
  const {
    lockUnlockUser,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'overview' | 'accounts' | 'roles' | 'config' | 'audit' | 'revenue' | 'ai_observability'>(initialTab);

  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [lockReason, setLockReason] = useState<string>('');
  const [selectedUserIdForAction, setSelectedUserIdForAction] = useState<string | null>(null);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setAdminNotice(msg);
    setTimeout(() => {
      setAdminNotice(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleToggleLock = () => {
    if (!selectedUserIdForAction || !lockReason.trim()) {
      showToast('Lỗi: Vui lòng nhập lý do khóa/mở khóa bắt buộc theo quy định!');
      return;
    }
    lockUnlockUser(selectedUserIdForAction, lockReason);
    showToast(`Đã cập nhật trạng thái khóa tài khoản thành công!`);
    setSelectedUserIdForAction(null);
    setLockReason('');
  };

  return (
    <div className="space-y-5 pb-16">

      {adminNotice && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between animate-fadeIn">
          <span>{adminNotice}</span>
          <button
            onClick={() => setAdminNotice(null)}
            className="text-slate-400 hover:text-white text-xs ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* SYS real data: overview */}
      {activeTab === 'overview' && <SystemRealPanel view="overview" />}

      {/* Tab 2: Account Management (FR-ADM-01..08) */}
      {activeTab === 'accounts' && <AdminAccountsReal />}

      {/* Tab 3: Database-backed RBAC */}
      {activeTab === 'roles' && <RBACAdminReal />}

      {/* SYS real data: config */}
      {activeTab === 'config' && <SYSSettingsReal />}

      {/* SYS real data: audit */}
      {activeTab === 'audit' && <SystemRealPanel view="audit" />}

      {activeTab === 'revenue' && <SYSVipReal />}

      {activeTab === 'ai_observability' && <AiObservabilityPanel />}

      {/* Lock/Unlock Dialog */}
      {selectedUserIdForAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md p-6 rounded-2xl cosmic-card border border-rose-500/40 space-y-4">
            <h4 className="font-bold text-white text-base">Khóa / Mở Khóa Tài Khoản (Bắt Buộc Nhập Lý Do)</h4>
            <textarea
              rows={3}
              value={lockReason}
              onChange={e => setLockReason(e.target.value)}
              placeholder="Nhập lý do theo quy định an toàn hệ thống..."
              className="w-full p-3 rounded-xl bg-[#090d20] border border-white/10 text-xs text-white focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setSelectedUserIdForAction(null)}
                className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:bg-white/5"
              >
                Hủy
              </button>
              <button
                onClick={handleToggleLock}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
              >
                Xác Nhận Thực Hiện
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
