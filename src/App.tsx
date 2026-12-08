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
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Search,
  Bell,
  Calendar,
  Shield,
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined' && localStorage.getItem('valora_theme') === 'light') {
      return 'light';
    }
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('valora_theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  const [globalSearch, setGlobalSearch] = useState('');
  const [reportingPeriod, setReportingPeriod] = useState('2026-12');
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [bootstrap, setBootstrap] = useState<any | null>(null);
  const [governanceOverview, setGovernanceOverview] = useState<any | null>(null);
  const [roleSwitching, setRoleSwitching] = useState(false);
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
    const [boot, gov] = await Promise.all([
      apiFetch('/api/workspace/bootstrap'),
      apiFetch('/api/governance/overview').catch(() => null),
    ]);
    setBootstrap(boot);
    if (gov) setGovernanceOverview(gov);
    if (boot.periods?.length > 0 && !boot.periods.some((p: any) => p.periodCode === reportingPeriod)) {
      const openP = boot.periods.find((p: any) => p.status === 'OPEN');
      if (openP?.periodCode) setReportingPeriod(openP.periodCode);
    }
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
  }, [apiFetch, selectedCompanyId, consolidated, reportingPeriod]);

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

  const handleRoleSwitch = async (nextRole: string) => {
    setRoleSwitching(true);
    setError(null);
    try {
      await apiFetch('/api/governance/active-role', {
        method: 'POST',
        body: JSON.stringify({ role: nextRole }),
      });
      await refreshAll();
    } catch (err: any) {
      setError(err.message || 'Failed to switch active governance role.');
    } finally {
      setRoleSwitching(false);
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

  const periodOptions = Array.from(
    new Set([
      ...(bootstrap?.periods || []).map((p: any) => p.periodCode),
      '2026-12',
      '2026-11',
      '2026-10',
      '2027-01',
    ])
  ).sort();

  const availableRoles: string[] = governanceOverview?.roles?.map((r: any) => r.role) || [
    'FINANCE_DIRECTOR',
    'GROUP_CONTROLLER',
    'SENIOR_ACCOUNTANT',
    'JUNIOR_ACCOUNTANT',
    'LEASE_MANAGER',
    'ASSET_CUSTODIAN',
    'TAX_SPECIALIST',
    'INTERNAL_AUDITOR',
    'EXTERNAL_AUDITOR',
    'READ_ONLY_EXECUTIVE',
  ];
  const activeRole = governanceOverview?.activeRole || bootstrap?.user?.role || 'FINANCE_DIRECTOR';

  const pendingApprovals = (ledger?.approvals || []).filter((a: any) => a.status === 'PENDING');
  const pendingInsights = (insights || []).filter((i: any) => i.humanApprovalStatus === 'PENDING_REVIEW');
  const totalNotifications = pendingApprovals.length + pendingInsights.length;

  return (
    <div className="min-h-screen bg-[#080B10] text-[#F1F5F9] flex">
      {/* Enterprise Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 ${
          sidebarCollapsed ? 'lg:w-16 w-64' : 'w-64'
        } bg-[#0D1118] border-r border-[#273342] flex flex-col justify-between transition-all duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="overflow-y-auto">
          <div className="h-14 px-3.5 border-b border-[#273342] flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <span className="font-display text-base font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap truncate">
                Valora Ledger
              </span>
            )}
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={() => setSidebarCollapsed((v) => !v)}
                className="hidden lg:inline-flex p-1.5 rounded-md text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230] cursor-pointer"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="lg:hidden text-[#A5B1C2] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <nav className="p-2.5 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'lg:justify-center lg:px-2' : 'gap-3 px-3'
                  } py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#398BFF] text-white'
                      : 'text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-[#273342] space-y-2">
          {!sidebarCollapsed && (
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-[#718096] flex items-center gap-1 font-semibold">
                <Shield className="w-3 h-3 text-[#398BFF]" /> Active Governance Role
              </label>
              <select
                aria-label="Active Governance Role"
                value={activeRole}
                disabled={roleSwitching}
                onChange={(e) => handleRoleSwitch(e.target.value)}
                className="w-full bg-[#121923] border border-[#273342] rounded-md px-2 py-1 text-[11px] text-[#F1F5F9]"
              >
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={`text-xs ${sidebarCollapsed ? 'lg:text-center' : ''}`}>
            <p className="text-[#F1F5F9] font-medium truncate">
              {sidebarCollapsed
                ? (bootstrap?.user?.displayName || firebaseUser.displayName || 'VL').slice(0, 2)
                : bootstrap?.user?.displayName || firebaseUser.displayName}
            </p>
            {!sidebarCollapsed && (
              <p className="text-[11px] text-[#718096] truncate">
                {bootstrap?.user?.email || firebaseUser.email}
              </p>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-14 px-3 md:px-5 border-b border-[#273342] bg-[#0D1118]/95 flex items-center justify-between gap-2.5 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#121923] border border-[#273342] text-[#A5B1C2] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-[#718096] truncate hidden xl:block">
              <span className="text-[#A5B1C2] font-medium">
                {currentCompany?.name || 'Loading...'}
              </span>
              <span className="mx-2">/</span>
              <span className="text-[#F1F5F9] font-semibold">{currentNav?.label}</span>
            </div>

            {/* Global Search */}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#718096] absolute left-2.5 pointer-events-none" />
              <input
                type="search"
                aria-label="Global asset and ledger search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalSearch.trim()) {
                    setActiveTab('assets');
                  }
                }}
                placeholder="Search asset code, name, location..."
                className="bg-[#121923] border border-[#273342] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#F1F5F9] w-36 sm:w-52 md:w-64 focus:outline-none focus:border-[#398BFF]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Period Selector */}
            <div className="hidden md:flex items-center gap-1 bg-[#121923] border border-[#273342] rounded-lg px-2 py-1">
              <Calendar className="w-3.5 h-3.5 text-[#718096]" />
              <select
                aria-label="Reporting period"
                value={reportingPeriod}
                onChange={(e) => setReportingPeriod(e.target.value)}
                className="bg-transparent text-xs text-[#F1F5F9] font-mono-num focus:outline-none"
              >
                {periodOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* Company Selector */}
            <select
              aria-label="Active subsidiary or holding company"
              value={selectedCompanyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-[#121923] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9] max-w-[160px] sm:max-w-[220px]"
            >
              {(bootstrap?.companies || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} {c.isHolding ? '(Consolidated)' : ''}
                </option>
              ))}
            </select>

            {/* Notifications / Pending Approvals Popover */}
            <div className="relative">
              <button
                type="button"
                aria-label="Pending approvals and alerts"
                title="Pending approvals & briefings"
                onClick={() => setNotificationsOpen((v) => !v)}
                className="relative p-1.5 rounded-lg bg-[#121923] hover:bg-[#182230] border border-[#273342] text-[#A5B1C2] hover:text-[#F1F5F9] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {totalNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-md bg-amber-600 text-[10px] font-bold text-white flex items-center justify-center">
                    {totalNotifications}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#121923] border border-[#273342] rounded-xl shadow-2xl p-3 z-50 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-[#273342] pb-2">
                    <span className="text-xs font-semibold text-[#F1F5F9]">
                      Governance Queue ({totalNotifications})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[#718096] hover:text-[#F1F5F9] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {totalNotifications === 0 ? (
                    <p className="text-xs text-[#718096] py-2">
                      No pending Maker-Checker approvals or AI briefings awaiting review.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {pendingApprovals.slice(0, 4).map((a: any) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setActiveTab('capex');
                            setNotificationsOpen(false);
                          }}
                          className="w-full text-left p-2 rounded-lg bg-[#182230] border border-[#273342] hover:border-[#398BFF] text-xs cursor-pointer"
                        >
                          <div className="font-semibold text-[#F1F5F9]">
                            Approval: {a.actionType}
                          </div>
                          <div className="text-[11px] text-[#718096] truncate">
                            Requested by {a.requestedBy}
                          </div>
                        </button>
                      ))}
                      {pendingInsights.slice(0, 4).map((i: any) => (
                        <button
                          key={i.id}
                          type="button"
                          onClick={() => {
                            setActiveTab('ai');
                            setNotificationsOpen(false);
                          }}
                          className="w-full text-left p-2 rounded-lg bg-[#182230] border border-[#273342] hover:border-[#398BFF] text-xs cursor-pointer"
                        >
                          <div className="font-semibold text-[#F1F5F9]">
                            AI Review: {i.moduleName}
                          </div>
                          <div className="text-[11px] text-[#718096] truncate">
                            {i.headline || 'Executive intelligence pending approval'}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light Mode' : 'Dark Terminal Mode'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="p-1.5 rounded-lg bg-[#121923] hover:bg-[#182230] border border-[#273342] text-[#A5B1C2] hover:text-[#F1F5F9] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={refreshAll}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#121923] hover:bg-[#182230] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer whitespace-nowrap"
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
              selectedCompanyId={selectedCompanyId}
              consolidated={consolidated}
              companyName={currentCompany?.name || 'Enterprise Group'}
              userEmail={firebaseUser?.email || 'controller'}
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
              globalSearch={globalSearch}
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
              selectedCompanyId={selectedCompanyId}
              consolidated={consolidated}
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
              consolidated={consolidated}
              companyName={currentCompany?.name || 'Enterprise Group'}
              userEmail={firebaseUser?.email || 'controller'}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'ai' && (
            <AiIntelligenceView
              insights={insights}
              selectedCompanyId={selectedCompanyId}
              consolidated={consolidated}
              reportingPeriod={reportingPeriod}
              assets={assets}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'reports' && (
            <ReportsAndAuditGateView
              companyName={currentCompany?.name || 'Enterprise Group'}
              selectedCompanyId={selectedCompanyId}
              consolidated={consolidated}
              reportingPeriod={reportingPeriod}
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
