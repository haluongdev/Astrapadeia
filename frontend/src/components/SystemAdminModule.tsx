import { SYSSettingsReal, SYSVipReal } from './SYSVipReal';
import { SystemRealPanel } from './SystemRealPanels';
import { RBACAdminReal } from './RBACAdminReal';
import { AdminAccountsReal } from './AdminAccountsReal';
import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface SystemAdminModuleProps {
  initialTab?: 'overview' | 'accounts' | 'roles' | 'config' | 'audit' | 'revenue';
}

export const SystemAdminModule: React.FC<SystemAdminModuleProps> = ({ initialTab = 'overview' }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'accounts' | 'roles' | 'config' | 'audit' | 'revenue'>(initialTab);

  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl cosmic-card border border-rose-500/25">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-rose-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Quản Trị Hệ Thống</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-space mt-1">
            Trung Tâm Kiểm Soát & Bảo Mật Toàn Hệ Thống
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Dành cho QTV: Quản lý người dùng, phân quyền RBAC, nhật ký kiểm toán Audit Log và kinh doanh gói VIP
          </p>
        </div>

        {/* Admin Navigation Pills */}
        <div className="scholyx-admin-tab-bar flex items-center gap-1 bg-[#0a0e22] p-1 rounded-xl border border-white/5 overflow-x-auto">
          {[
            { id: 'overview', label: 'Tổng Quan' },
            { id: 'accounts', label: 'Tài Khoản' },
            { id: 'roles', label: 'Vai Trò & Quyền' },
            { id: 'config', label: 'Cấu Hình' },
            { id: 'audit', label: 'Audit Log' },
            { id: 'revenue', label: 'Doanh Thu' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'scholyx-admin-tab-inactive text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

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
    </div>
  );
};
