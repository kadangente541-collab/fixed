import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { useAuth } from './AuthGate.tsx';
import { EChartBox, TERMINAL_COLORS, BASE_TOOLTIP_STYLE } from './EChartEngine.tsx';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  FileText,
  Filter,
  GitBranch,
  History,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  ToggleLeft,
  ToggleRight,
  X,
  XCircle,
} from 'lucide-react';

type SubmenuId =
  | 'MODULE_REGISTRY'
  | 'SUBMODULE_REGISTRY'
  | 'FEATURE_AVAILABILITY'
  | 'FEATURE_ACTIVATION'
  | 'TESTING_STATUS'
  | 'PHASE_PROGRESS'
  | 'DEPENDENCY_MAP'
  | 'FAILED_FEATURES'
  | 'BLOCKED_FEATURES'
  | 'AUDIT_HISTORY'
  | 'PHASE_GATE_APPROVAL';

type AvailabilityFilter =
  | 'ALL'
  | 'AVAILABLE'
  | 'NOT_AVAILABLE'
  | 'INACTIVE'
  | 'PARTIAL'
  | 'ACTIVE'
  | 'VERIFIED'
  | 'FAILED'
  | 'BLOCKED';

const SUBMENUS: { id: SubmenuId; label: string; icon: any }[] = [
  { id: 'MODULE_REGISTRY', label: 'Module Registry', icon: Layers },
  { id: 'SUBMODULE_REGISTRY', label: 'Submodule Registry', icon: Database },
  { id: 'FEATURE_AVAILABILITY', label: 'Feature Availability', icon: Activity },
  { id: 'FEATURE_ACTIVATION', label: 'Feature Activation', icon: SlidersHorizontal },
  { id: 'TESTING_STATUS', label: 'Testing Status', icon: Play },
  { id: 'PHASE_PROGRESS', label: 'Phase Progress', icon: CheckCircle2 },
  { id: 'DEPENDENCY_MAP', label: 'Dependency Map', icon: GitBranch },
  { id: 'FAILED_FEATURES', label: 'Failed Features', icon: XCircle },
  { id: 'BLOCKED_FEATURES', label: 'Blocked Features', icon: AlertTriangle },
  { id: 'AUDIT_HISTORY', label: 'Audit History', icon: History },
  { id: 'PHASE_GATE_APPROVAL', label: 'Phase Gate Approval', icon: ShieldCheck },
];

const AVAILABILITY_FILTERS: { id: AvailabilityFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'AVAILABLE', label: 'Available' },
  { id: 'NOT_AVAILABLE', label: 'Not Available' },
  { id: 'INACTIVE', label: 'Inactive' },
  { id: 'PARTIAL', label: 'Partial' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'VERIFIED', label: 'Verified' },
  { id: 'FAILED', label: 'Failed' },
  { id: 'BLOCKED', label: 'Blocked' },
];

function StatusTag({ status }: { status: string }) {
  const s = (status || '').toUpperCase();
  let cls = 'bg-[#182230] text-[#A5B1C2] border-[#273342]';
  if (s === 'ACTIVE_VERIFIED' || s === 'PASS' || s === 'APPROVED' || s === 'COMPLETE' || s === 'READY') {
    cls = 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35';
  } else if (s === 'ACTIVE_UNVERIFIED' || s === 'READY FOR REVIEW' || s === 'IN PROGRESS') {
    cls = 'bg-[#398BFF]/15 text-[#398BFF] border-[#398BFF]/35';
  } else if (s === 'PARTIAL' || s === 'NOT_TESTED' || s === 'PENDING') {
    cls = 'bg-[#F59E0B]/15 text-[#FACC15] border-[#F59E0B]/35';
  } else if (s === 'FAILED' || s === 'FAIL' || s === 'REJECTED' || s === 'NOT_AVAILABLE') {
    cls = 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35';
  } else if (s === 'BLOCKED' || s === 'IMPLEMENTED_INACTIVE' || s === 'EXISTING_INACTIVE') {
    cls = 'bg-[#A855F7]/15 text-[#A855F7] border-[#A855F7]/35';
  }
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-mono font-medium whitespace-nowrap ${cls}`}
    >
      {s.replace(/_/g, ' ')}
    </span>
  );
}

function DimBadge({ value }: { value: string }) {
  const v = (value || 'NOT_TESTED').toUpperCase();
  if (v === 'PASS') {
    return (
      <span className="inline-block px-1.5 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30 font-mono text-[10px]">
        PASS
      </span>
    );
  }
  if (v === 'PARTIAL') {
    return (
      <span className="inline-block px-1.5 py-0.5 rounded bg-[#F59E0B]/15 text-[#FACC15] border border-[#F59E0B]/30 font-mono text-[10px]">
        PART
      </span>
    );
  }
  if (v === 'FAIL') {
    return (
      <span className="inline-block px-1.5 py-0.5 rounded bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 font-mono text-[10px]">
        FAIL
      </span>
    );
  }
  if (v === 'NOT_APPLICABLE') {
    return (
      <span className="inline-block px-1.5 py-0.5 rounded bg-[#182230] text-[#536174] border border-[#273342] font-mono text-[10px]">
        N/A
      </span>
    );
  }
  return (
    <span className="inline-block px-1.5 py-0.5 rounded bg-[#182230] text-[#718096] border border-[#273342] font-mono text-[10px]">
      NONE
    </span>
  );
}

function matchesAvailabilityFilter(f: any, filter: AvailabilityFilter): boolean {
  const s = (f.overallStatus || '').toUpperCase();
  switch (filter) {
    case 'ALL':
      return true;
    case 'AVAILABLE':
      return s !== 'NOT_AVAILABLE';
    case 'NOT_AVAILABLE':
      return s === 'NOT_AVAILABLE';
    case 'INACTIVE':
      return s === 'IMPLEMENTED_INACTIVE' || s === 'EXISTING_INACTIVE' || !f.activationStatus;
    case 'PARTIAL':
      return s === 'PARTIAL';
    case 'ACTIVE':
      return Boolean(f.activationStatus);
    case 'VERIFIED':
      return s === 'ACTIVE_VERIFIED';
    case 'FAILED':
      return s === 'FAILED';
    case 'BLOCKED':
      return s === 'BLOCKED';
    default:
      return true;
  }
}

export function DevControlView({ selectedCompanyId }: { selectedCompanyId: string }) {
  const { apiFetch } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [submenu, setSubmenu] = useState<SubmenuId>('MODULE_REGISTRY');
  const [layerFilter, setLayerFilter] = useState<'ALL' | 'BUSINESS_DOMAIN' | 'CORE_ENGINE'>('ALL');
  const [phaseFilter, setPhaseFilter] = useState<string>('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal & Expandable States
  const [selectedModuleCode, setSelectedModuleCode] = useState<string | null>(null);
  const [expandedPhase, setExpandedPhase] = useState<number | null>(14);
  const [activationReason, setActivationReason] = useState('');
  const [gateNotes, setGateNotes] = useState<Record<number, string>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch('/api/dev-control/dashboard');
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load Development Control Center');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, selectedCompanyId]);

  const handleSync = async (runAccountingVerification = true) => {
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch('/api/dev-control/sync', {
        method: 'POST',
        body: JSON.stringify({ runAccountingVerification }),
      });
      setData(res);
      setNotice(
        `Live codebase & PostgreSQL evidence audit completed: ${res.kpis?.verifiedFeatures}/${res.kpis?.totalFeatures} verified (${res.kpis?.completionPct}%).`
      );
    } catch (err: any) {
      setError(err.message || 'Live audit sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleActivation = async (featureCode: string, nextActive: boolean) => {
    setBusyAction(featureCode);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/dev-control/features/${encodeURIComponent(featureCode)}/activate`, {
        method: 'POST',
        body: JSON.stringify({
          activationStatus: nextActive,
          reason:
            activationReason.trim() ||
            `Controller ${nextActive ? 'activated' : 'deactivated'} ${featureCode} via Development Control Center`,
        }),
      });
      await loadDashboard();
      setNotice(`Feature ${featureCode} ${nextActive ? 'activated' : 'deactivated'}.`);
    } catch (err: any) {
      setError(err.message || 'Activation toggle failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveGate = async (phaseNumber: number, decision: 'APPROVED' | 'REJECTED') => {
    setBusyAction(`gate-${phaseNumber}`);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/dev-control/phases/${phaseNumber}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          notes: gateNotes[phaseNumber] || `Phase ${phaseNumber} gate ${decision.toLowerCase()} from Control Center`,
        }),
      });
      await loadDashboard();
      setNotice(`Phase ${phaseNumber} Gate marked ${decision}.`);
    } catch (err: any) {
      setError(err.message || 'Phase gate update failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const modules = data?.modules || [];
  const submodules = data?.submodules || [];
  const features = data?.features || [];
  const phases = data?.phases || [];
  const gates = data?.gates || [];
  const testResults = data?.testResults || [];
  const auditHistory = data?.auditHistory || [];
  const kpis = data?.kpis || {
    totalModules: 0,
    totalSubmodules: 0,
    totalFeatures: 0,
    availableFeatures: 0,
    activeFeatures: 0,
    verifiedFeatures: 0,
    inactiveFeatures: 0,
    partialFeatures: 0,
    failedFeatures: 0,
    blockedFeatures: 0,
    completionPct: 0,
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    return modules.filter((m: any) => {
      if (layerFilter !== 'ALL' && m.layer !== layerFilter) return false;
      if (phaseFilter !== 'ALL' && String(m.phaseNumber) !== phaseFilter) return false;
      if (q) {
        const hay = `${m.moduleCode} ${m.moduleName} ${m.domain} ${m.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [modules, layerFilter, phaseFilter, q]);

  const filteredSubmodules = useMemo(() => {
    return submodules.filter((s: any) => {
      if (phaseFilter !== 'ALL' && String(s.phaseNumber) !== phaseFilter) return false;
      if (q) {
        const hay = `${s.submoduleCode} ${s.moduleCode} ${s.submoduleName} ${s.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [submodules, phaseFilter, q]);

  const filteredFeatures = useMemo(() => {
    return features.filter((f: any) => {
      if (!matchesAvailabilityFilter(f, availabilityFilter)) return false;
      if (phaseFilter !== 'ALL' && String(f.phaseNumber) !== phaseFilter) return false;
      if (q) {
        const hay = `${f.featureCode} ${f.moduleCode} ${f.featureName} ${f.moduleName} ${f.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [features, availabilityFilter, phaseFilter, q]);

  const failedList = useMemo(
    () => features.filter((f: any) => f.overallStatus === 'FAILED' || f.testStatus === 'FAIL'),
    [features]
  );

  const blockedList = useMemo(
    () =>
      features.filter(
        (f: any) =>
          f.overallStatus === 'BLOCKED' ||
          f.overallStatus === 'PARTIAL' ||
          f.overallStatus === 'NOT_AVAILABLE'
      ),
    [features]
  );

  const moduleMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const m of modules) map.set(m.moduleCode, m);
    return map;
  }, [modules]);

  const selectedModule = selectedModuleCode ? moduleMap.get(selectedModuleCode) : null;
  const selectedModuleSubs = useMemo(
    () => submodules.filter((s: any) => s.moduleCode === selectedModuleCode),
    [submodules, selectedModuleCode]
  );
  const selectedModuleFeatures = useMemo(
    () => features.filter((f: any) => f.moduleCode === selectedModuleCode),
    [features, selectedModuleCode]
  );
  const selectedModuleAudits = useMemo(() => {
    const featureIds = new Set(selectedModuleFeatures.map((f: any) => f.id));
    return auditHistory.filter((a: any) => featureIds.has(a.featureId));
  }, [auditHistory, selectedModuleFeatures]);

  const phaseChartOption = useMemo<EChartsOption>(() => {
    const sorted = [...phases].sort((a: any, b: any) => a.phaseNumber - b.phaseNumber);
    return {
      tooltip: {
        ...BASE_TOOLTIP_STYLE,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      grid: { left: 42, right: 18, top: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: sorted.map((p: any) => p.phaseCode || `PH-${p.phaseNumber}`),
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed' } },
      },
      series: [
        {
          name: 'Verified Completion %',
          type: 'bar',
          barWidth: '52%',
          data: sorted.map((p: any) => {
            const val = Number(p.completionPercentage || 0);
            return {
              value: val,
              itemStyle: {
                color:
                  val >= 100
                    ? TERMINAL_COLORS.green
                    : val >= 60
                      ? TERMINAL_COLORS.blue
                      : TERMINAL_COLORS.orange,
                borderRadius: [3, 3, 0, 0],
              },
            };
          }),
        },
      ],
    };
  }, [phases]);

  if (loading && !data) {
    return (
      <div className="bg-[#121923] border border-[#273342] rounded-xl p-8 text-center text-xs text-[#A5B1C2]">
        Running live evidence discovery across Valora Ledger modules, PostgreSQL tables, and routes...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Section 6.4 Top Command Header */}
      <div className="bg-[#0D1118] border border-[#273342] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-[#19C7D9]" />
            <h2 className="font-display text-base font-bold text-[#F1F5F9]">
              Domain 30 — Enterprise Development Control &amp; Feature Registry
            </h2>
          </div>
          <p className="text-xs text-[#A5B1C2] mt-1">
            Live evidence-verified tracker across 30 Business Domains, 20 Core Engines, 14 verification dimensions &amp; Phases 0–14.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => handleSync(true)}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#398BFF] hover:bg-[#398BFF]/90 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Auditing Codebase & DB...' : 'Run Live Evidence Audit & Sync'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-lg px-4 py-2.5 text-xs text-[#EF4444]">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-[#22C55E]/10 border border-[#22C55E]/40 rounded-lg px-4 py-2.5 text-xs text-[#22C55E]">
          {notice}
        </div>
      )}

      {/* Section 6.4 Executive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-[#718096]">Total Modules</p>
          <p className="text-xl font-bold text-[#F1F5F9] font-mono-num mt-1">{kpis.totalModules}</p>
          <p className="text-[11px] text-[#A5B1C2] font-mono-num">
            {modules.filter((m: any) => m.layer === 'BUSINESS_DOMAIN').length} Dom ·{' '}
            {modules.filter((m: any) => m.layer === 'CORE_ENGINE').length} Core
          </p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-[#718096]">Submodules / Features</p>
          <p className="text-xl font-bold text-[#19C7D9] font-mono-num mt-1">
            {kpis.totalSubmodules} / {kpis.totalFeatures}
          </p>
          <p className="text-[11px] text-[#A5B1C2] font-mono-num">
            Available: {kpis.availableFeatures}
          </p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-[#718096]">Verified Active</p>
          <p className="text-xl font-bold text-[#22C55E] font-mono-num mt-1">
            {kpis.verifiedFeatures}
          </p>
          <p className="text-[11px] text-[#A5B1C2] font-mono-num">
            Active Total: {kpis.activeFeatures}
          </p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-[#718096]">Partial / Inactive</p>
          <p className="text-xl font-bold text-[#FACC15] font-mono-num mt-1">
            {kpis.partialFeatures} / {kpis.inactiveFeatures}
          </p>
          <p className="text-[11px] text-[#A5B1C2]">Missing layers or disabled</p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-[#718096]">Failed / Blocked</p>
          <p
            className={`text-xl font-bold font-mono-num mt-1 ${
              kpis.failedFeatures + kpis.blockedFeatures > 0 ? 'text-[#EF4444]' : 'text-[#22C55E]'
            }`}
          >
            {kpis.failedFeatures} / {kpis.blockedFeatures}
          </p>
          <p className="text-[11px] text-[#A5B1C2]">Gate blockers tracked</p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-[#718096]">Verified Completion</p>
          <p className="text-xl font-bold text-[#398BFF] font-mono-num mt-1">
            {kpis.completionPct}%
          </p>
          <div className="w-full h-1.5 bg-[#080B10] rounded overflow-hidden mt-1.5">
            <div
              className="h-full bg-[#398BFF]"
              style={{ width: `${Math.min(100, Number(kpis.completionPct || 0))}%` }}
            />
          </div>
        </div>
      </div>

      {/* 11 Mandatory Submenus Navigation */}
      <div className="bg-[#0D1118] border border-[#273342] rounded-xl p-2 flex flex-wrap gap-1.5">
        {SUBMENUS.map((item) => {
          const Icon = item.icon;
          const active = submenu === item.id;
          let badgeCount: number | null = null;
          if (item.id === 'FAILED_FEATURES') badgeCount = failedList.length;
          if (item.id === 'BLOCKED_FEATURES') badgeCount = blockedList.length;
          return (
            <button
              key={item.id}
              onClick={() => setSubmenu(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#398BFF] text-white'
                  : 'text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {badgeCount !== null && badgeCount > 0 && (
                <span
                  className={`ml-1 px-1.5 py-0.2 rounded text-[10px] font-mono ${
                    active
                      ? 'bg-white/20 text-white'
                      : item.id === 'FAILED_FEATURES'
                        ? 'bg-[#EF4444]/20 text-[#EF4444]'
                        : 'bg-[#F59E0B]/20 text-[#FACC15]'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Shared Search & Layer/Phase Filter Bar */}
      {(submenu === 'MODULE_REGISTRY' ||
        submenu === 'SUBMODULE_REGISTRY' ||
        submenu === 'FEATURE_AVAILABILITY' ||
        submenu === 'FEATURE_ACTIVATION') && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#718096] absolute left-2.5 top-2.5" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code, module, feature..."
                className="bg-[#080B10] border border-[#273342] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#F1F5F9] w-60"
              />
            </div>

            {submenu === 'MODULE_REGISTRY' && (
              <select
                aria-label="Filter module layer"
                value={layerFilter}
                onChange={(e) => setLayerFilter(e.target.value as any)}
                className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
              >
                <option value="ALL">All Layers (50)</option>
                <option value="BUSINESS_DOMAIN">30 Business Domains</option>
                <option value="CORE_ENGINE">20 Core Engines</option>
              </select>
            )}

            <select
              aria-label="Filter phase"
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value)}
              className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
            >
              <option value="ALL">All Phases (0–14)</option>
              {phases.map((p: any) => (
                <option key={p.phaseNumber} value={String(p.phaseNumber)}>
                  {p.phaseCode} — {p.phaseName}
                </option>
              ))}
            </select>
          </div>

          {submenu === 'FEATURE_AVAILABILITY' && (
            <div className="flex flex-wrap items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-[#718096] mr-1" />
              {AVAILABILITY_FILTERS.map((af) => (
                <button
                  key={af.id}
                  onClick={() => setAvailabilityFilter(af.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    availabilityFilter === af.id
                      ? 'bg-[#19C7D9]/20 text-[#19C7D9] border border-[#19C7D9]/40'
                      : 'bg-[#080B10] text-[#A5B1C2] border border-[#273342] hover:text-white'
                  }`}
                >
                  {af.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBMENU 1: MODULE REGISTRY */}
      {submenu === 'MODULE_REGISTRY' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Enterprise Module Blueprint ({filteredModules.length} shown)
              </h3>
              <p className="text-[11px] text-[#718096]">
                Click any module row to inspect business objective, submodules, 14-dimension matrix, dependencies, and evidence.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                <tr>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Module Name</th>
                  <th className="py-2.5 px-3">Layer</th>
                  <th className="py-2.5 px-3">Phase</th>
                  <th className="py-2.5 px-3">Criticality</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Evidence (Files / Tables / Routes)</th>
                  <th className="py-2.5 px-3">Dependencies</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#273342]/60">
                {filteredModules.map((m: any) => {
                  const ev = m.evidenceJson || {};
                  return (
                    <tr
                      key={m.id}
                      tabIndex={0}
                      onClick={() => setSelectedModuleCode(m.moduleCode)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedModuleCode(m.moduleCode);
                        }
                      }}
                      className="hover:bg-[#182230] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#19C7D9] whitespace-nowrap">
                        {m.moduleCode}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-[#F1F5F9]">{m.moduleName}</p>
                        <p className="text-[11px] text-[#718096] line-clamp-1">{m.description}</p>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#A5B1C2] whitespace-nowrap">
                        {m.layer === 'CORE_ENGINE' ? 'CORE ENGINE' : 'DOMAIN'}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-[#A5B1C2] whitespace-nowrap">
                        PH-{String(m.phaseNumber).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#A5B1C2]">
                        {m.criticality}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusTag status={m.moduleStatus} />
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-[11px] text-[#A5B1C2] whitespace-nowrap">
                        {ev.filesMatched?.length ?? 0}/{ev.filesExpected ?? 0}F ·{' '}
                        {ev.tablesMatched?.length ?? 0}/{ev.tablesExpected ?? 0}T ·{' '}
                        {ev.routesMatched?.length ?? 0}/{ev.routesExpected ?? 0}R
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#718096]">
                        {m.dependencies}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMENU 2: SUBMODULE REGISTRY */}
      {submenu === 'SUBMODULE_REGISTRY' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342]">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Submodule Registry ({filteredSubmodules.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                <tr>
                  <th className="py-2.5 px-3">Submodule</th>
                  <th className="py-2.5 px-3">Module</th>
                  <th className="py-2.5 px-3">Name &amp; Scope</th>
                  <th className="py-2.5 px-3">Phase</th>
                  <th className="py-2.5 px-3">Dep Status</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Evidence Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#273342]/60">
                {filteredSubmodules.map((s: any) => (
                  <tr
                    key={s.id}
                    onClick={() => setSelectedModuleCode(s.moduleCode)}
                    className="hover:bg-[#182230] cursor-pointer"
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#19C7D9] whitespace-nowrap">
                      {s.submoduleCode}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#398BFF] whitespace-nowrap">
                      {s.moduleCode}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-medium text-[#F1F5F9]">{s.submoduleName}</p>
                      <p className="text-[11px] text-[#718096]">{s.description}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[#A5B1C2]">
                      PH-{String(s.phaseNumber).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusTag status={s.dependencyStatus} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusTag status={s.overallStatus} />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10px] text-[#718096] max-w-xs truncate">
                      {s.evidenceReference || 'None'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMENU 3: FEATURE AVAILABILITY (14-DIMENSION MATRIX) */}
      {submenu === 'FEATURE_AVAILABILITY' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                14-Dimension Feature Availability Matrix ({filteredFeatures.length} features)
              </h3>
              <p className="text-[11px] text-[#718096]">
                Dimensions: UI · Database · Migration · API · Logic · Calc · Valid · Workflow · Security · Integration · Reporting · Test · Activation · Docs
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                <tr>
                  <th className="py-2.5 px-2.5">Code</th>
                  <th className="py-2.5 px-2.5">Feature</th>
                  <th className="py-2.5 px-1.5 text-center">UI</th>
                  <th className="py-2.5 px-1.5 text-center">DB</th>
                  <th className="py-2.5 px-1.5 text-center">MIG</th>
                  <th className="py-2.5 px-1.5 text-center">API</th>
                  <th className="py-2.5 px-1.5 text-center">LOG</th>
                  <th className="py-2.5 px-1.5 text-center">CLC</th>
                  <th className="py-2.5 px-1.5 text-center">VAL</th>
                  <th className="py-2.5 px-1.5 text-center">WFL</th>
                  <th className="py-2.5 px-1.5 text-center">SEC</th>
                  <th className="py-2.5 px-1.5 text-center">INT</th>
                  <th className="py-2.5 px-1.5 text-center">RPT</th>
                  <th className="py-2.5 px-1.5 text-center">TST</th>
                  <th className="py-2.5 px-1.5 text-center">ACT</th>
                  <th className="py-2.5 px-1.5 text-center">DOC</th>
                  <th className="py-2.5 px-2.5">Overall</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#273342]/60">
                {filteredFeatures.map((f: any) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelectedModuleCode(f.moduleCode)}
                    className="hover:bg-[#182230] cursor-pointer"
                  >
                    <td className="py-2 px-2.5 font-mono text-[#19C7D9] whitespace-nowrap">
                      {f.featureCode}
                    </td>
                    <td className="py-2 px-2.5 min-w-[180px]">
                      <p className="font-medium text-[#F1F5F9]">{f.featureName}</p>
                      <p className="text-[10px] text-[#718096]">{f.moduleName}</p>
                    </td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.uiStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.databaseStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.migrationStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.apiStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.businessLogicStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.calculationStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.validationStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.workflowStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.securityStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.integrationStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.reportingStatus} /></td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.testStatus} /></td>
                    <td className="py-2 px-1 text-center">
                      <DimBadge value={f.activationStatus ? 'PASS' : 'NOT_TESTED'} />
                    </td>
                    <td className="py-2 px-1 text-center"><DimBadge value={f.documentationStatus} /></td>
                    <td className="py-2 px-2.5">
                      <StatusTag status={f.overallStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMENU 4: FEATURE ACTIVATION CONTROL */}
      {submenu === 'FEATURE_ACTIVATION' && (
        <div className="space-y-4">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Feature Activation &amp; Rollout Flags</h3>
              <p className="text-[11px] text-[#718096]">
                Every toggle logs an immutable entry to feature_audit_history and blocks activating NOT_AVAILABLE features.
              </p>
            </div>
            <input
              value={activationReason}
              onChange={(e) => setActivationReason(e.target.value)}
              placeholder="Optional change justification (recorded in audit trail)..."
              className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-1.5 text-xs text-[#F1F5F9] w-80"
            />
          </div>

          <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                  <tr>
                    <th className="py-2.5 px-3">Feature</th>
                    <th className="py-2.5 px-3">Module</th>
                    <th className="py-2.5 px-3">Overall Status</th>
                    <th className="py-2.5 px-3">Test Status</th>
                    <th className="py-2.5 px-3 text-right">Activation Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#273342]/60">
                  {filteredFeatures.map((f: any) => (
                    <tr key={f.id}>
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-[#19C7D9] mr-2">{f.featureCode}</span>
                        <span className="font-medium text-[#F1F5F9]">{f.featureName}</span>
                      </td>
                      <td className="py-2.5 px-3 text-[#A5B1C2]">{f.moduleName}</td>
                      <td className="py-2.5 px-3">
                        <StatusTag status={f.overallStatus} />
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusTag status={f.testStatus} />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          disabled={busyAction === f.featureCode || f.overallStatus === 'NOT_AVAILABLE'}
                          onClick={() => handleToggleActivation(f.featureCode, !f.activationStatus)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded border text-[11px] font-medium cursor-pointer disabled:opacity-40 ${
                            f.activationStatus
                              ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E] hover:bg-[#EF4444]/15 hover:border-[#EF4444]/40 hover:text-[#EF4444]'
                              : 'bg-[#182230] border-[#273342] text-[#A5B1C2] hover:bg-[#398BFF]/20 hover:text-[#398BFF]'
                          }`}
                        >
                          {f.activationStatus ? (
                            <>
                              <ToggleRight className="w-4 h-4" />
                              <span>Active (Click to Disable)</span>
                            </>
                          ) : (
                            <>
                              <ToggleLeft className="w-4 h-4" />
                              <span>Inactive (Click to Enable)</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBMENU 5: TESTING STATUS */}
      {submenu === 'TESTING_STATUS' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                PostgreSQL Accounting &amp; Verification Test Results ({testResults.length})
              </h3>
              <p className="text-[11px] text-[#718096]">
                Executed live against accounting engine &amp; balanced journal entries. Click &quot;Run Live Evidence Audit &amp; Sync&quot; to re-run.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                <tr>
                  <th className="py-2.5 px-3">Feature</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Test Case</th>
                  <th className="py-2.5 px-3">Expected</th>
                  <th className="py-2.5 px-3">Actual</th>
                  <th className="py-2.5 px-3">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#273342]/60">
                {testResults.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[#718096]">
                      No verification tests recorded yet. Run Live Evidence Audit &amp; Sync to execute accounting checks.
                    </td>
                  </tr>
                ) : (
                  testResults.map((t: any) => (
                    <tr key={t.id}>
                      <td className="py-2.5 px-3 font-mono text-[#19C7D9]">{t.featureCode}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#A5B1C2]">{t.testType}</td>
                      <td className="py-2.5 px-3 font-medium text-[#F1F5F9]">
                        <p>{t.testCase}</p>
                        <p className="text-[10px] text-[#718096]">{t.evidence}</p>
                      </td>
                      <td className="py-2.5 px-3 text-[#A5B1C2]">{t.expectedResult}</td>
                      <td className="py-2.5 px-3 text-[#F1F5F9]">{t.actualResult}</td>
                      <td className="py-2.5 px-3">
                        <StatusTag status={t.testStatus} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMENU 6: PHASE PROGRESS (PHASES 0-14 + 17-ITEM CHECKLIST) */}
      {submenu === 'PHASE_PROGRESS' && (
        <div className="space-y-4">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
            <h3 className="text-sm font-semibold text-[#F1F5F9] mb-2">
              Phases 0–14 Verified Completion Curve
            </h3>
            <EChartBox option={phaseChartOption} height={220} hasData={phases.length > 0} />
          </div>

          <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#273342]">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Phase Execution &amp; 17-Item Section 9 Acceptance Checklist
              </h3>
              <p className="text-[11px] text-[#718096]">
                Click any phase row to expand its mandatory 17-item verification checklist.
              </p>
            </div>
            <div className="divide-y divide-[#273342]/60">
              {phases.map((ph: any) => {
                const isOpen = expandedPhase === ph.phaseNumber;
                const checklist: { item: string; status: string }[] = Array.isArray(ph.checklistJson)
                  ? ph.checklistJson
                  : [];
                return (
                  <div key={ph.id}>
                    <div
                      tabIndex={0}
                      onClick={() => setExpandedPhase(isOpen ? null : ph.phaseNumber)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedPhase(isOpen ? null : ph.phaseNumber);
                        }
                      }}
                      className="px-4 py-3 hover:bg-[#182230] cursor-pointer flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-[#19C7D9] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#718096] shrink-0" />
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#19C7D9]">
                              {ph.phaseCode}
                            </span>
                            <span className="text-xs font-semibold text-[#F1F5F9]">
                              {ph.phaseName}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#718096]">{ph.objective}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-xs shrink-0">
                        <span className="font-mono-num text-[#A5B1C2]">
                          {ph.verifiedFeatures}/{ph.totalFeatures} features
                        </span>
                        <span className="font-mono-num font-bold text-[#398BFF] w-14 text-right">
                          {ph.completionPercentage}%
                        </span>
                        <StatusTag status={ph.phaseStatus} />
                        <StatusTag status={ph.approvalStatus} />
                      </div>
                    </div>

                    {isOpen && checklist.length > 0 && (
                      <div className="px-6 py-4 bg-[#0D1118] border-t border-[#273342]/60">
                        <p className="text-[11px] font-semibold text-[#A5B1C2] uppercase tracking-wider mb-2.5">
                          Section 9 Mandatory 17-Item Verification Checklist ({ph.phaseCode})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {checklist.map((c, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between bg-[#121923] border border-[#273342] rounded px-2.5 py-1.5 text-xs"
                            >
                              <span className="text-[#F1F5F9]">
                                {idx + 1}. {c.item}
                              </span>
                              <StatusTag status={c.status} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUBMENU 7: DEPENDENCY MAP */}
      {submenu === 'DEPENDENCY_MAP' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342]">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Module &amp; Engine Dependency Graph ({modules.length} nodes)
            </h3>
            <p className="text-[11px] text-[#718096]">
              Highlights upstream dependency readiness for every Business Domain and Core Engine.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                <tr>
                  <th className="py-2.5 px-3">Module</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Upstream Dependencies</th>
                  <th className="py-2.5 px-3">Dependency Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#273342]/60">
                {modules.map((m: any) => {
                  const deps = String(m.dependencies || 'None')
                    .split(',')
                    .map((d) => d.trim())
                    .filter((d) => d && d !== 'None');
                  const allDepsHealthy = deps.every((code) => {
                    const depMod = moduleMap.get(code);
                    return depMod && depMod.moduleStatus === 'ACTIVE_VERIFIED';
                  });
                  return (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedModuleCode(m.moduleCode)}
                      className="hover:bg-[#182230] cursor-pointer"
                    >
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-[#19C7D9] mr-2">{m.moduleCode}</span>
                        <span className="font-medium text-[#F1F5F9]">{m.moduleName}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusTag status={m.moduleStatus} />
                      </td>
                      <td className="py-2.5 px-3">
                        {deps.length === 0 ? (
                          <span className="text-[#718096]">Root / No upstream dependency</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {deps.map((code) => {
                              const target = moduleMap.get(code);
                              return (
                                <span
                                  key={code}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#080B10] border border-[#273342] text-[10px] font-mono text-[#A5B1C2]"
                                >
                                  <span>{code}</span>
                                  {target && (
                                    <span
                                      className={
                                        target.moduleStatus === 'ACTIVE_VERIFIED'
                                          ? 'text-[#22C55E]'
                                          : 'text-[#FACC15]'
                                      }
                                    >
                                      ({target.moduleStatus})
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusTag status={deps.length === 0 || allDepsHealthy ? 'READY' : 'PARTIAL'} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMENU 8: FAILED FEATURES */}
      {submenu === 'FAILED_FEATURES' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342]">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Failed Features ({failedList.length})
            </h3>
          </div>
          {failedList.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#22C55E]">
              Zero failed features detected in latest live audit.
            </div>
          ) : (
            <div className="divide-y divide-[#273342]/60">
              {failedList.map((f: any) => (
                <div key={f.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#EF4444]">{f.featureCode}</span>
                      <span className="font-semibold text-[#F1F5F9]">{f.featureName}</span>
                    </div>
                    <p className="text-[#A5B1C2] mt-1">{f.notes || f.evidenceReference}</p>
                  </div>
                  <StatusTag status={f.overallStatus} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBMENU 9: BLOCKED & PARTIAL FEATURES */}
      {submenu === 'BLOCKED_FEATURES' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342]">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Blocked, Partial &amp; Missing Features ({blockedList.length})
            </h3>
            <p className="text-[11px] text-[#718096]">
              Honest gap disclosure — items here have partial/missing tables, routes, or dedicated UI panels and must be completed before phase sign-off.
            </p>
          </div>
          {blockedList.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#22C55E]">
              Zero blocked or partial features detected.
            </div>
          ) : (
            <div className="divide-y divide-[#273342]/60">
              {blockedList.map((f: any) => (
                <div
                  key={f.id}
                  onClick={() => setSelectedModuleCode(f.moduleCode)}
                  className="p-4 hover:bg-[#182230] cursor-pointer flex items-start justify-between gap-4 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#FACC15]">{f.featureCode}</span>
                      <span className="font-semibold text-[#F1F5F9]">{f.featureName}</span>
                      <span className="text-[11px] text-[#718096]">({f.moduleName})</span>
                    </div>
                    <p className="text-[#A5B1C2] mt-1">{f.notes || f.description}</p>
                    <p className="font-mono text-[10px] text-[#718096] mt-1">
                      Evidence: {f.evidenceReference}
                    </p>
                  </div>
                  <StatusTag status={f.overallStatus} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBMENU 10: AUDIT HISTORY */}
      {submenu === 'AUDIT_HISTORY' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#273342]">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Immutable Development Audit History ({auditHistory.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                <tr>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Transition</th>
                  <th className="py-2.5 px-3">Findings</th>
                  <th className="py-2.5 px-3">Auditor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#273342]/60">
                {auditHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#718096]">
                      No audit transitions logged yet.
                    </td>
                  </tr>
                ) : (
                  auditHistory.map((h: any) => (
                    <tr key={h.id}>
                      <td className="py-2.5 px-3 font-mono-num text-[11px] text-[#A5B1C2] whitespace-nowrap">
                        {h.auditDate ? new Date(h.auditDate).toLocaleString() : '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#19C7D9]">
                        {h.actionTaken}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusTag status={h.previousStatus} />
                        <span className="mx-1.5 text-[#718096]">→</span>
                        <StatusTag status={h.newStatus} />
                      </td>
                      <td className="py-2.5 px-3 text-[#F1F5F9]">
                        <p>{h.findings}</p>
                        <p className="font-mono text-[10px] text-[#718096]">{h.evidence}</p>
                      </td>
                      <td className="py-2.5 px-3 text-[#A5B1C2]">{h.auditorEmail}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBMENU 11: PHASE GATE APPROVAL */}
      {submenu === 'PHASE_GATE_APPROVAL' && (
        <div className="space-y-4">
          <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#273342]">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Phase Gate Acceptance &amp; Reviewer Sign-off
              </h3>
              <p className="text-[11px] text-[#718096]">
                Phases with failed or blocked features are enforced blocked from gate approval until remediated.
              </p>
            </div>
            <div className="divide-y divide-[#273342]/60">
              {phases.map((ph: any) => {
                const phGates = gates.filter((g: any) => g.phaseId === ph.id);
                const latestGate = phGates[phGates.length - 1];
                return (
                  <div key={ph.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-[260px] flex-1">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-[#19C7D9]">
                          {ph.phaseCode}
                        </span>
                        <span className="text-xs font-semibold text-[#F1F5F9]">{ph.phaseName}</span>
                        <StatusTag status={ph.approvalStatus} />
                        <span className="font-mono-num text-[11px] text-[#398BFF]">
                          {ph.completionPercentage}% ({ph.verifiedFeatures}/{ph.totalFeatures})
                        </span>
                      </div>
                      <p className="text-[11px] text-[#718096] mt-1">{ph.objective}</p>
                      {latestGate && (
                        <p className="text-[11px] text-[#A5B1C2] mt-1">
                          Latest Gate: <span className="font-mono">{latestGate.gateName}</span> —{' '}
                          {latestGate.evidence}
                          {latestGate.approvedBy ? ` (Reviewed by ${latestGate.approvedBy})` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={gateNotes[ph.phaseNumber] || ''}
                        onChange={(e) =>
                          setGateNotes((prev) => ({ ...prev, [ph.phaseNumber]: e.target.value }))
                        }
                        placeholder="Reviewer sign-off note..."
                        className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9] w-48"
                      />
                      <button
                        disabled={
                          busyAction === `gate-${ph.phaseNumber}` ||
                          ph.failedFeatures > 0 ||
                          ph.blockedFeatures > 0
                        }
                        onClick={() => handleApproveGate(ph.phaseNumber, 'APPROVED')}
                        className="px-3 py-1.5 rounded-lg bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/40 text-[#22C55E] text-xs font-medium cursor-pointer disabled:opacity-40"
                      >
                        Approve Gate
                      </button>
                      <button
                        disabled={busyAction === `gate-${ph.phaseNumber}`}
                        onClick={() => handleApproveGate(ph.phaseNumber, 'REJECTED')}
                        className="px-3 py-1.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/40 text-[#EF4444] text-xs font-medium cursor-pointer disabled:opacity-40"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODULE DETAIL MODAL (SECTION 6.4 MANDATORY SPEC) */}
      {selectedModule && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#0D1118] border border-[#273342] rounded-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#273342] flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-[#19C7D9]">
                    {selectedModule.moduleCode}
                  </span>
                  <h3 className="font-display text-base font-bold text-[#F1F5F9]">
                    {selectedModule.moduleName}
                  </h3>
                  <StatusTag status={selectedModule.moduleStatus} />
                </div>
                <p className="text-xs text-[#A5B1C2] mt-0.5">
                  Phase {selectedModule.phaseNumber} · Owner: {selectedModule.owner} · Dependencies:{' '}
                  {selectedModule.dependencies}
                </p>
              </div>
              <button
                aria-label="Close module detail modal"
                onClick={() => setSelectedModuleCode(null)}
                className="p-1.5 rounded-lg bg-[#121923] border border-[#273342] text-[#A5B1C2] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#121923] border border-[#273342] rounded-lg p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#718096]">
                    Module Description
                  </p>
                  <p className="text-[#F1F5F9] mt-1">{selectedModule.description}</p>
                </div>
                <div className="bg-[#121923] border border-[#273342] rounded-lg p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#718096]">
                    Business Objective
                  </p>
                  <p className="text-[#F1F5F9] mt-1">{selectedModule.businessObjective}</p>
                </div>
              </div>

              {/* Code & Schema Evidence Breakdown */}
              <div className="bg-[#121923] border border-[#273342] rounded-lg p-3.5 space-y-2">
                <p className="text-[10px] uppercase tracking-wider text-[#718096]">
                  Live Codebase &amp; Database Evidence
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-[11px]">
                  <div>
                    <span className="text-[#A5B1C2]">Matched Files:</span>
                    <p className="text-[#22C55E] mt-0.5 break-all">
                      {(selectedModule.evidenceJson?.filesMatched || []).join(', ') || 'None'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#A5B1C2]">Matched DB Tables:</span>
                    <p className="text-[#398BFF] mt-0.5 break-all">
                      {(selectedModule.evidenceJson?.tablesMatched || []).join(', ') || 'None'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#A5B1C2]">Matched API Routes:</span>
                    <p className="text-[#19C7D9] mt-0.5 break-all">
                      {(selectedModule.evidenceJson?.routesMatched || []).join(', ') || 'None'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Submodules & 14-Dimension Feature Checklists */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A5B1C2]">
                  Submodules &amp; Feature Checklists ({selectedModuleFeatures.length})
                </p>
                {selectedModuleFeatures.map((f: any) => (
                  <div
                    key={f.id}
                    className="bg-[#121923] border border-[#273342] rounded-lg p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#19C7D9] mr-2">
                          {f.featureCode}
                        </span>
                        <span className="font-semibold text-[#F1F5F9]">{f.featureName}</span>
                      </div>
                      <StatusTag status={f.overallStatus} />
                    </div>
                    <p className="text-[11px] text-[#A5B1C2]">{f.description}</p>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 pt-1">
                      <div><span className="text-[10px] text-[#718096] block">UI</span><DimBadge value={f.uiStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Database</span><DimBadge value={f.databaseStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Migration</span><DimBadge value={f.migrationStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">API</span><DimBadge value={f.apiStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Logic</span><DimBadge value={f.businessLogicStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Calc</span><DimBadge value={f.calculationStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Validation</span><DimBadge value={f.validationStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Workflow</span><DimBadge value={f.workflowStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Security</span><DimBadge value={f.securityStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Integration</span><DimBadge value={f.integrationStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Reporting</span><DimBadge value={f.reportingStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Testing</span><DimBadge value={f.testStatus} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Activation</span><DimBadge value={f.activationStatus ? 'PASS' : 'NOT_TESTED'} /></div>
                      <div><span className="text-[10px] text-[#718096] block">Docs</span><DimBadge value={f.documentationStatus} /></div>
                    </div>
                    {f.notes && (
                      <p className="text-[11px] text-[#FACC15] pt-1">Open Issue / Notes: {f.notes}</p>
                    )}
                  </div>
                ))}
              </div>

              {/* Submodule Dependency Summary */}
              {selectedModuleSubs.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A5B1C2]">
                    Registered Submodules ({selectedModuleSubs.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedModuleSubs.map((s: any) => (
                      <div
                        key={s.id}
                        className="bg-[#121923] border border-[#273342] rounded p-2.5 flex items-center justify-between"
                      >
                        <div>
                          <span className="font-mono text-[#19C7D9] mr-1.5">{s.submoduleCode}</span>
                          <span className="text-[#F1F5F9]">{s.submoduleName}</span>
                        </div>
                        <StatusTag status={s.overallStatus} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Audit History for Module */}
              {selectedModuleAudits.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A5B1C2]">
                    Module Audit Trail
                  </p>
                  <div className="bg-[#121923] border border-[#273342] rounded-lg divide-y divide-[#273342]/60">
                    {selectedModuleAudits.slice(0, 6).map((a: any) => (
                      <div key={a.id} className="p-2.5 flex items-center justify-between gap-3">
                        <div>
                          <span className="font-mono text-[#19C7D9] mr-2">{a.actionTaken}</span>
                          <span className="text-[#F1F5F9]">{a.findings}</span>
                        </div>
                        <span className="font-mono text-[10px] text-[#718096] shrink-0">
                          {new Date(a.auditDate).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
