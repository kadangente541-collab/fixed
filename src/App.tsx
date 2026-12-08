import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './components/AuthGate.tsx';
import { ExecutiveDashboardView, OrganizationView } from './components/DashboardViews.tsx';
import { AcquisitionAndCipView, AssetRegisterView } from './components/AssetViews.tsx';
import {
  DepreciationAndDualBookView,
  LifecycleOperationsView,
} from './components/DepreciationAndOpsViews.tsx';
import { CapexAndLedgerView, LeaseAccountingView } from './components/LeaseAndCapexViews.tsx';
import { AiIntelligenceView, ReportsAndAuditGateView } from './components/AiAndAuditViews.tsx';
import { SimulationView } from './components/SimulationView.tsx';
import { UwsaeAuditView } from './components/UwsaeAuditView.tsx';
import { DevControlView } from './components/DevControlView.tsx';
import { ArchitectureAndWorkflowView } from './components/ArchitectureAndWorkflowView.tsx';
import { DataInputCenterView } from './components/DataInputCenterView.tsx';
import {
  LayoutDashboard,
  Building2,
  Boxes,
  ShoppingBag,
  Calculator,
  Wrench,
  FileSignature,
  BookOpen,
  Sparkles,
  ClipboardCheck,
  Database,
  ShieldCheck,
  SlidersHorizontal,
  Workflow,
  FilePlus2,
  Menu,
  X,
  RefreshCw,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard },
  { id: 'datainput', label: 'Modul Input Data', icon: FilePlus2 },
  { id: 'workflows', label: 'Workflows & Architecture', icon: Workflow },
  { id: 'simulations', label: 'Synthetic Data Engine', icon: Database },
  { id: 'organization', label: 'Organization & Periods', icon: Building2 },
  { id: 'assets', label: 'Fixed Asset Register', icon: Boxes },
  { id: 'acquisition', label: 'Acquisition & CIP', icon: ShoppingBag },
  { id: 'depreciation', label: 'Depreciation & Dual Book', icon: Calculator },
  { id: 'operations', label: 'Asset Lifecycle Ops', icon: Wrench },
  { id: 'leases', label: 'Lease Accounting', icon: FileSignature },
  { id: 'capex', label: 'CAPEX & GL Ledger', icon: BookOpen },
  { id: 'ai', label: 'AI Intelligence', icon: Sparkles },
  { id: 'reports', label: 'Reports & Audit Gate', icon: ClipboardCheck },
  { id: 'uwsae', label: 'System Audit (UWSAE)', icon: ShieldCheck },
  { id: 'devcontrol', label: 'Development Control Center', icon: SlidersHorizontal },
];

function EnterpriseWorkspace() {
  const { firebaseUser, apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const hasAutoRoutedRef = useRef(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [bootstrap, setBootstrap] = useState<any | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [consolidated, setConsolidated] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Module Data
  const [summary, setSummary] = useState<any | null>(null);
  const [assets, setAssets] = useState<any[]>([]);
  const [acquisitions, setAcquisitions] = useState<any[]>([]);
  const [cipProjects, setCipProjects] = useState<any[]>([]);
  const [reconcileData, setReconcileData] = useState<any | null>(null);
  const [operations, setOperations] = useState<any | null>(null);
  const [leases, setLeases] = useState<any[]>([]);
  const [capex, setCapex] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any | null>(null);
  const [insights, setInsights] = useState<any[]>([]);
  const [registryData, setRegistryData] = useState<any | null>(null);

  const loadBootstrap = useCallback(async () => {
    const boot = await apiFetch('/api/workspace/bootstrap');
    setBootstrap(boot);
    const defaultComp =
      boot.companies?.find((c: any) => !c.isHolding) || boot.companies?.[0];
    const currentValid = boot.companies?.find((c: any) => c.id === selectedCompanyId);
    if ((!selectedCompanyId || !currentValid) && defaultComp) {
      const nextConsolidated = Boolean(defaultComp.isHolding);
      setSelectedCompanyId(defaultComp.id);
      setConsolidated(nextConsolidated);
      return { compId: defaultComp.id, isConsolidated: nextConsolidated };
    }
    return {
      compId: selectedCompanyId || defaultComp?.id || '',
      isConsolidated: currentValid ? Boolean(currentValid.isHolding) : consolidated,
    };
  }, [apiFetch, selectedCompanyId, consolidated]);

  const loadScopedData = useCallback(
    async (compId: string, isConsolidated: boolean) => {
      if (!compId) return;
      const qs = `companyId=${encodeURIComponent(compId)}&consolidated=${isConsolidated}`;
      const [
        sumRes,
        assetRes,
        acqRes,
        cipRes,
        recRes,
        opsRes,
        leaseRes,
        capexRes,
        ledgerRes,
        aiRes,
        regRes,
      ] = await Promise.all([
        apiFetch(`/api/dashboard/summary?${qs}`),
        apiFetch(`/api/assets?${qs}`),
        apiFetch(`/api/acquisitions?${qs}`),
        apiFetch(`/api/cip?${qs}`),
        apiFetch(`/api/depreciation/reconcile?${qs}`),
        apiFetch(`/api/operations?${qs}`),
        apiFetch(`/api/leases?${qs}`),
        apiFetch(`/api/capex?${qs}`),
        apiFetch(`/api/accounting/ledger?${qs}`),
        apiFetch(`/api/ai/insights?${qs}`),
        apiFetch(`/api/audit/feature-registry`),
      ]);
      setSummary(sumRes);
      setAssets(assetRes);
      setAcquisitions(acqRes);
      setCipProjects(cipRes);
      setReconcileData(recRes);
      setOperations(opsRes);
      setLeases(leaseRes);
      setCapex(capexRes);
      setLedger(ledgerRes);
      setInsights(aiRes);
      setRegistryData(regRes);

      if (!hasAutoRoutedRef.current) {
        hasAutoRoutedRef.current = true;
        if (
          assetRes.length === 0 &&
          acqRes.length === 0 &&
          cipRes.length === 0 &&
          leaseRes.length === 0
        ) {
          setActiveTab('datainput');
        }
      }
    },
    [apiFetch]
  );

  const refreshAll = useCallback(async () => {
    setError(null);
    try {
      const { compId, isConsolidated } = await loadBootstrap();
      if (compId) {
        await loadScopedData(compId, isConsolidated);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, [loadBootstrap, loadScopedData]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleCompanyChange = async (newCompId: string) => {
    setSelectedCompanyId(newCompId);
    setLoading(true);
    try {
      const comp = bootstrap?.companies?.find((c: any) => c.id === newCompId);
      const nextConsolidated = Boolean(comp?.isHolding);
      setConsolidated(nextConsolidated);
      await loadScopedData(newCompId, nextConsolidated);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchFromSimulation = async (holdingCompanyId: string, navigateToTab = 'dashboard') => {
    setLoading(true);
    setError(null);
    try {
      const boot = await apiFetch('/api/workspace/bootstrap');
      setBootstrap(boot);
      const targetComp =
        boot.companies?.find((c: any) => c.id === holdingCompanyId) || boot.companies?.[0];
      if (targetComp) {
        setSelectedCompanyId(targetComp.id);
        const isHolding = Boolean(targetComp.isHolding);
        setConsolidated(isHolding);
        await loadScopedData(targetComp.id, isHolding);
      }
      setActiveTab(navigateToTab);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const currentCompany = bootstrap?.companies?.find((c: any) => c.id === selectedCompanyId);
  const currentOrg = bootstrap?.organizations?.find(
    (o: any) => o.id === currentCompany?.organizationId
  );
  const isViewingSyntheticOrg = Boolean(
    currentOrg?.code?.startsWith('SYN-') || currentCompany?.name?.includes('[SYN')
  );
  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#080B10] text-[#F1F5F9] flex">
      {/* Enterprise Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0D1118] border-r border-[#273342] flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-14 px-5 border-b border-[#273342] flex items-center justify-between">
            <span className="font-display text-base font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap">
              Valora Ledger
            </span>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-[#A5B1C2] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#398BFF] text-white'
                      : 'text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#273342]">
          <div className="text-xs">
            <p className="text-[#F1F5F9] font-medium truncate">
              {bootstrap?.user?.displayName || firebaseUser.displayName}
            </p>
            <p className="text-[11px] text-[#718096] truncate">
              {bootstrap?.user?.email || firebaseUser.email}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-14 px-4 md:px-6 border-b border-[#273342] bg-[#0D1118]/95 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#121923] border border-[#273342] text-[#A5B1C2] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-[#718096] truncate">
              <span className="text-[#A5B1C2] font-medium">
                {currentCompany?.name || 'Loading...'}
              </span>
              <span className="mx-2">/</span>
              <span className="text-[#F1F5F9] font-semibold">{currentNav?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label="Active subsidiary or holding company"
              value={selectedCompanyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-[#121923] border border-[#273342] rounded-lg px-3 py-1.5 text-xs text-[#F1F5F9] max-w-[240px]"
            >
              {(bootstrap?.companies || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} {c.isHolding ? '(Consolidated)' : ''}
                </option>
              ))}
            </select>

            <button
              onClick={refreshAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121923] hover:bg-[#182230] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {isViewingSyntheticOrg && (
            <div className="bg-amber-950/40 border border-amber-600/50 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-300">
              <span className="font-bold tracking-wide uppercase">
                SYNTHETIC DATA — NOT REAL BUSINESS DATA
              </span>
              <span className="text-[11px] text-amber-200/80">
                Active entity ({currentCompany?.code}) belongs to isolated simulation org {currentOrg?.code}.
              </span>
            </div>
          )}

          {error && (
            <div className="bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-xl p-4 text-xs text-[#EF4444]">
              {error}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <ExecutiveDashboardView summary={summary} onNavigate={setActiveTab} />
          )}
          {activeTab === 'datainput' && (
            <DataInputCenterView
              bootstrap={bootstrap}
              selectedCompanyId={selectedCompanyId}
              assets={assets}
              acquisitions={acquisitions}
              cipProjects={cipProjects}
              leases={leases}
              capex={capex}
              onRefresh={refreshAll}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'simulations' && (
            <SimulationView
              onSwitchToCompany={handleSwitchFromSimulation}
              onRefreshWorkspace={refreshAll}
            />
          )}
          {activeTab === 'organization' && (
            <OrganizationView
              bootstrap={bootstrap}
              selectedCompanyId={selectedCompanyId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'assets' && (
            <AssetRegisterView
              assets={assets}
              categories={bootstrap?.categories || []}
              selectedCompanyId={selectedCompanyId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'acquisition' && (
            <AcquisitionAndCipView
              acquisitions={acquisitions}
              cipProjects={cipProjects}
              categories={bootstrap?.categories || []}
              selectedCompanyId={selectedCompanyId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'depreciation' && (
            <DepreciationAndDualBookView
              reconcileData={reconcileData}
              selectedCompanyId={selectedCompanyId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'operations' && (
            <LifecycleOperationsView
              operations={operations}
              assets={assets}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'leases' && (
            <LeaseAccountingView
              leases={leases}
              selectedCompanyId={selectedCompanyId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'capex' && (
            <CapexAndLedgerView
              capex={capex}
              ledger={ledger}
              selectedCompanyId={selectedCompanyId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'ai' && (
            <AiIntelligenceView
              insights={insights}
              selectedCompanyId={selectedCompanyId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'reports' && (
            <ReportsAndAuditGateView
              companyName={currentCompany?.name || 'Enterprise Group'}
              userEmail={firebaseUser?.email || 'controller'}
              assets={assets}
              leases={leases}
              reconcileData={reconcileData}
              ledger={ledger}
              registryData={registryData}
            />
          )}
          {activeTab === 'uwsae' && (
            <UwsaeAuditView selectedCompanyId={selectedCompanyId} />
          )}
          {activeTab === 'workflows' && <ArchitectureAndWorkflowView />}
          {activeTab === 'devcontrol' && (
            <DevControlView selectedCompanyId={selectedCompanyId} />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <EnterpriseWorkspace />
    </AuthProvider>
  );
}
