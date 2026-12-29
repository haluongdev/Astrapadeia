import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { SYSSettingsReal, SYSVipReal } from './SYSVipReal';
import { SystemRealPanel } from './SystemRealPanels';
import { RBACAdminReal } from './RBACAdminReal';
import { AdminAccountsReal } from './AdminAccountsReal';
import { AiObservabilityPanel } from './admin/AiObservabilityPanel';
import { useApp } from '../context/AppContext';
import { hasAnyPermission } from '../routes/screenRegistry';
import type { QtvSubTab } from '../utils/qtvPhase4Helpers';

export type SystemAdminTab = QtvSubTab;

const TAB_REQUIRED_PERMISSIONS: Record<SystemAdminTab, string[]> = {
  overview: ['system.stats'],
  accounts: ['admin.accounts'],
  roles: ['rbac.manage'],
  config: ['system.config'],
  audit: ['system.audit', 'system.deletions'],
  revenue: ['vip.plans', 'vip.transactions', 'vip.revenue'],
  ai_observability: ['system.stats', 'system.config'],
};

interface SystemAdminModuleProps {
  initialTab?: SystemAdminTab;
}

export const SystemAdminModule: React.FC<SystemAdminModuleProps> = ({ initialTab = 'overview' }) => {
  const { currentUser } = useApp();
  const [activeTab, setActiveTab] = useState<SystemAdminTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const tabRequiredPerms = TAB_REQUIRED_PERMISSIONS[activeTab];
  const hasTabPermission =
    !Array.isArray(currentUser.permissions) || hasAnyPermission(currentUser, tabRequiredPerms);

  return (
    <div className="space-y-5 pb-10">
      {!hasTabPermission ? (
        <div
          role="alert"
          className="p-8 rounded-2xl cosmic-card border border-rose-500/30 text-center space-y-3 max-w-xl mx-auto my-8"
        >
          <ShieldCheck className="w-8 h-8 text-rose-400 mx-auto" />
          <h3 className="text-lg font-bold text-white">Không đủ quyền truy cập phân mục này</h3>
          <p className="text-xs text-slate-300">
            Mục này yêu cầu quyền{' '}
            <code className="font-mono text-amber-300">{tabRequiredPerms.join(' hoặc ')}</code> theo phân quyền RBAC động.
          </p>
        </div>
      ) : (
        <>
          {activeTab === 'overview' && <SystemRealPanel view="overview" />}
          {activeTab === 'accounts' && <AdminAccountsReal />}
          {activeTab === 'roles' && <RBACAdminReal />}
          {activeTab === 'config' && <SYSSettingsReal />}
          {activeTab === 'audit' && <SystemRealPanel view="audit" />}
          {activeTab === 'revenue' && <SYSVipReal />}
          {activeTab === 'ai_observability' && <AiObservabilityPanel />}
        </>
      )}
    </div>
  );
};
