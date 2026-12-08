import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthGate.tsx';
import { exportCsvReport, exportExcelXmlReport, formatCompactIDR, formatIDR } from '../lib/format.ts';
import { SyntheticControlCenter } from './SyntheticControlCenter.tsx';
import { EChartBox, BASE_TOOLTIP_STYLE, TERMINAL_COLORS } from './EChartEngine.tsx';
import {
  ArrowUpRight,
  Cpu,
  Database,
  Download,
  Layers,
  Play,
  RefreshCw,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';

interface ActiveDeployment {
  organizationId: string;
  organizationCode: string;
  holdingCompanyId: string;
  holdingName: string;
  companyCount: number;
  assetCount: number;
}

interface IndustryCatalogItem {
  code: 'MINING' | 'AVIATION' | 'HEALTHCARE' | 'TELECOM' | 'AGRI_PALM' | 'RENEWABLE';
  shortPrefix: string;
  name: string;
  sectorLabel: string;
  holdingName: string;
  subsidiaries: { codeSuffix: string; name: string; focus: string; capThreshold: number }[];
  headlineDescription: string;
  assetHighlights: string[];
  leaseHighlights: string[];
  accountingFocus: string;
  estimatedPortfolioIdr: number;
  baseRecordProfile: {
    assets: number;
    components: number;
    leases: number;
    cipProjects: number;
  };
  activeDeployment: ActiveDeployment | null;
}

export function SimulationView({
  selectedCompanyId,
  consolidated = true,
  companyName = 'Enterprise Group',
  userEmail = 'controller',
  onSwitchToCompany,
  onRefreshWorkspace,
}: {
  selectedCompanyId?: string;
  consolidated?: boolean;
  companyName?: string;
  userEmail?: string;
  onSwitchToCompany: (holdingCompanyId: string, navigateToTab?: string) => Promise<void>;
  onRefreshWorkspace: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [viewMode, setViewMode] = useState<'UNIVERSAL_ENGINE' | 'INDUSTRY_BLUEPRINTS' | 'FINANCIAL_SCENARIO'>('UNIVERSAL_ENGINE');

  // Interactive Financial Scenario Simulator State
  const [simParams, setSimParams] = useState({
    scenarioPreset: 'BASE' as 'BULL' | 'BASE' | 'BEAR' | 'CUSTOM',
    horizonYears: 5,
    discountRatePct: 10,
    capexGrowthPct: 8,
    revenueYieldOnAssetsPct: 24,
    maintenanceInflationPct: 6,
    leaseRateBpsDelta: 0,
    replacementTimingYear: 3,
  });
  const [simResult, setSimResult] = useState<any | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  const applyPreset = (preset: 'BULL' | 'BASE' | 'BEAR') => {
    if (preset === 'BULL') {
      setSimParams((prev) => ({
        ...prev,
        scenarioPreset: 'BULL',
        discountRatePct: 9,
        capexGrowthPct: 14,
        revenueYieldOnAssetsPct: 30,
        maintenanceInflationPct: 4,
        leaseRateBpsDelta: -50,
        replacementTimingYear: 2,
      }));
    } else if (preset === 'BEAR') {
      setSimParams((prev) => ({
        ...prev,
        scenarioPreset: 'BEAR',
        discountRatePct: 13,
        capexGrowthPct: 3,
        revenueYieldOnAssetsPct: 17,
        maintenanceInflationPct: 11,
        leaseRateBpsDelta: 150,
        replacementTimingYear: 4,
      }));
    } else {
      setSimParams((prev) => ({
        ...prev,
        scenarioPreset: 'BASE',
        discountRatePct: 10,
        capexGrowthPct: 8,
        revenueYieldOnAssetsPct: 24,
        maintenanceInflationPct: 6,
        leaseRateBpsDelta: 0,
        replacementTimingYear: 3,
      }));
    }
  };

  const runScenarioSim = useCallback(async () => {
    setSimBusy(true);
    setError(null);
    try {
      const res = await apiFetch('/api/intelligence/scenario-sim', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId || undefined,
          consolidated: Boolean(consolidated),
          ...simParams,
        }),
      });
      setSimResult(res);
    } catch (err: any) {
      setError(err.message || 'Scenario simulation failed.');
    } finally {
      setSimBusy(false);
    }
  }, [apiFetch, selectedCompanyId, consolidated, simParams]);

  useEffect(() => {
    if (viewMode === 'FINANCIAL_SCENARIO') {
      runScenarioSim();
    }
  }, [viewMode, runScenarioSim]);

  const simChartOption = useMemo(() => {
    const projs = simResult?.projections || [];
    return {
      tooltip: {
        trigger: 'axis' as const,
        ...BASE_TOOLTIP_STYLE,
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
      },
      grid: { top: 20, left: 60, right: 20, bottom: 38 },
      xAxis: {
        type: 'category' as const,
        data: projs.map((p: any) => p.label),
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 11 },
      },
      yAxis: {
        type: 'value' as const,
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed' as const, opacity: 0.4 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          formatter: (v: number) => (Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(1)}M` : `${Math.round(v / 1e6)}Jt`),
        },
      },
      series: [
        {
          name: 'EBITDA Impact',
          type: 'bar' as const,
          barMaxWidth: 24,
          data: projs.map((p: any) => p.ebitdaImpact),
          itemStyle: { color: TERMINAL_COLORS.blue },
        },
        {
          name: 'Free Cash Flow',
          type: 'line' as const,
          smooth: true,
          data: projs.map((p: any) => p.freeCashFlow),
          lineStyle: { color: TERMINAL_COLORS.green, width: 2.5 },
          itemStyle: { color: TERMINAL_COLORS.green },
        },
        {
          name: 'Ending NBV',
          type: 'line' as const,
          smooth: true,
          data: projs.map((p: any) => p.endingNbv),
          lineStyle: { color: TERMINAL_COLORS.cyan, width: 2, type: 'dashed' as const },
          itemStyle: { color: TERMINAL_COLORS.cyan },
        },
      ],
    };
  }, [simResult]);
  const [industries, setIndustries] = useState<IndustryCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    industryName: string;
    holdingCompanyId: string;
    holdingName: string;
    stats: {
      companies: number;
      assets: number;
      components: number;
      leases: number;
      cips: number;
      maintenance: number;
      journals: number;
    };
  } | null>(null);

  const [scaleMode, setScaleMode] = useState<'STANDARD' | 'ENTERPRISE_SCALE'>('STANDARD');
  const [includeDecDepr, setIncludeDecDepr] = useState(true);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadCatalog = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch('/api/simulations/catalog');
      setIndustries(data.industries || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load industry simulation catalog.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleDeploySimulation = async (item: IndustryCatalogItem) => {
    setBusyCode(item.code);
    setError(null);
    try {
      const res = await apiFetch('/api/simulations/generate', {
        method: 'POST',
        body: JSON.stringify({
          industryCode: item.code,
          scaleMode,
          includeDecDepreciationRun: includeDecDepr,
          replaceExisting,
        }),
      });
      setLastResult({
        industryName: item.name,
        holdingCompanyId: res.holdingCompany.id,
        holdingName: res.holdingCompany.name,
        stats: res.stats,
      });
      await Promise.all([loadCatalog(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || `Failed to deploy ${item.name} simulation.`);
    } finally {
      setBusyCode(null);
    }
  };

  const handleClearSimulation = async (item: IndustryCatalogItem) => {
    setBusyCode(item.code);
    setError(null);
    try {
      await apiFetch(`/api/simulations/${item.code}`, { method: 'DELETE' });
      if (lastResult?.holdingName === item.activeDeployment?.holdingName) {
        setLastResult(null);
      }
      await Promise.all([loadCatalog(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || `Failed to clear ${item.name} dataset.`);
    } finally {
      setBusyCode(null);
    }
  };

  const filteredIndustries = useMemo(() => {
    return industries.filter((ind) => {
      if (filterStatus === 'ACTIVE' && !ind.activeDeployment) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ind.name.toLowerCase().includes(q) ||
          ind.sectorLabel.toLowerCase().includes(q) ||
          ind.holdingName.toLowerCase().includes(q) ||
          ind.accountingFocus.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [industries, filterStatus, searchQuery]);

  const activeDeployments = industries.filter((i) => i.activeDeployment);

  return (
    <div className="space-y-6">
      {/* Top Engine Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121923] border border-[#273342] rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('UNIVERSAL_ENGINE')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              viewMode === 'UNIVERSAL_ENGINE'
                ? 'bg-[#398BFF] text-white'
                : 'text-[#A5B1C2] hover:text-white hover:bg-[#182230]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Universal Synthetic Data Engine (1K–1M+ Records)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('INDUSTRY_BLUEPRINTS')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              viewMode === 'INDUSTRY_BLUEPRINTS'
                ? 'bg-[#398BFF] text-white'
                : 'text-[#A5B1C2] hover:text-white hover:bg-[#182230]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>6 Preset Industry Blueprints</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('FINANCIAL_SCENARIO')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              viewMode === 'FINANCIAL_SCENARIO'
                ? 'bg-[#398BFF] text-white'
                : 'text-[#A5B1C2] hover:text-white hover:bg-[#182230]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Interactive Financial Scenario Simulator</span>
          </button>
        </div>
        <span className="text-[11px] text-[#718096]">
          Seeded PRNG · Bull/Base/Bear DCF · NPV/IRR/Payback · Sensitivity
        </span>
      </div>

      {viewMode === 'UNIVERSAL_ENGINE' ? (
        <SyntheticControlCenter
          onSwitchToCompany={onSwitchToCompany}
          onRefreshWorkspace={onRefreshWorkspace}
        />
      ) : viewMode === 'FINANCIAL_SCENARIO' ? (
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Financial Scenario Simulator ({simResult?.companyScope || companyName})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Proyeksi CAPEX, Depresiasi, NBV, EBITDA/EBIT &amp; Free Cash Flow berbasis portofolio PostgreSQL aktual
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['BULL', 'BASE', 'BEAR'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      simParams.scenarioPreset === preset
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {preset} CASE
                  </button>
                ))}
                <button
                  type="button"
                  onClick={runScenarioSim}
                  disabled={simBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{simBusy ? 'Simulating...' : 'Run DCF Simulation'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Horizon (Yrs)</label>
                <input
                  type="number"
                  min={3}
                  max={10}
                  value={simParams.horizonYears}
                  onChange={(e) =>
                    setSimParams({ ...simParams, scenarioPreset: 'CUSTOM', horizonYears: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">WACC (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={simParams.discountRatePct}
                  onChange={(e) =>
                    setSimParams({ ...simParams, scenarioPreset: 'CUSTOM', discountRatePct: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">CAPEX Growth (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={simParams.capexGrowthPct}
                  onChange={(e) =>
                    setSimParams({ ...simParams, scenarioPreset: 'CUSTOM', capexGrowthPct: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Rev Yield (%)</label>
                <input
                  type="number"
                  step="1"
                  value={simParams.revenueYieldOnAssetsPct}
                  onChange={(e) =>
                    setSimParams({
                      ...simParams,
                      scenarioPreset: 'CUSTOM',
                      revenueYieldOnAssetsPct: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Maint. Infl. (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={simParams.maintenanceInflationPct}
                  onChange={(e) =>
                    setSimParams({
                      ...simParams,
                      scenarioPreset: 'CUSTOM',
                      maintenanceInflationPct: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Lease Rate (bps)</label>
                <input
                  type="number"
                  step="25"
                  value={simParams.leaseRateBpsDelta}
                  onChange={(e) =>
                    setSimParams({
                      ...simParams,
                      scenarioPreset: 'CUSTOM',
                      leaseRateBpsDelta: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Replace Year</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={simParams.replacementTimingYear}
                  onChange={(e) =>
                    setSimParams({
                      ...simParams,
                      scenarioPreset: 'CUSTOM',
                      replacementTimingYear: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="bg-red-950/40 border border-red-800/60 rounded-xl p-4 text-xs text-red-300">
              {error}
            </div>
          )}

          {simResult && (
            <>
              {!simResult.hasRealPortfolio && (
                <div className="bg-amber-950/30 border border-amber-700/40 rounded-xl p-4 text-xs text-amber-200">
                  Workspace entitas saat ini belum memiliki aset/sewa terdaftar (Rp 0 baseline). Tambahkan aset melalui Modul Input Data atau jalankan Synthetic Data Engine untuk melihat proyeksi portofolio nyata.
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Net Present Value (NPV)</p>
                  <p
                    className={`font-mono-num text-lg font-semibold mt-1 ${
                      simResult.summary.npv >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {formatCompactIDR(simResult.summary.npv)}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Internal Rate of Return</p>
                  <p className="font-mono-num text-lg font-semibold text-cyan-400 mt-1">
                    {simResult.summary.irrPct !== null ? `${simResult.summary.irrPct}%` : 'N/A'}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Payback Period</p>
                  <p className="font-mono-num text-lg font-semibold text-white mt-1">
                    {simResult.summary.paybackYears !== null ? `${simResult.summary.paybackYears} yrs` : 'N/A'}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Cumulative EBITDA</p>
                  <p className="font-mono-num text-lg font-semibold text-blue-400 mt-1">
                    {formatCompactIDR(simResult.summary.totalEbitda)}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Total TCO (CAPEX+Maint)</p>
                  <p className="font-mono-num text-lg font-semibold text-amber-300 mt-1">
                    {formatCompactIDR(simResult.summary.totalTco)}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Ending PSAK NBV</p>
                  <p className="font-mono-num text-lg font-semibold text-white mt-1">
                    {formatCompactIDR(simResult.summary.endingNbv)}
                  </p>
                </div>
              </div>

              <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Multi-Year Financial Projection ({simParams.scenarioPreset} Case)
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        exportCsvReport(
                          `Scenario_${simParams.scenarioPreset}`,
                          {
                            companyName: simResult.companyScope,
                            book: 'PSAK / DCF PROJECTION',
                            period: `${simParams.horizonYears}Y`,
                            generatedBy: userEmail,
                          },
                          ['Year', 'Gross Assets', 'CAPEX', 'Depreciation', 'Ending NBV', 'EBITDA', 'EBIT', 'FCF'],
                          simResult.projections.map((p: any) => [
                            p.label,
                            p.grossAssetBase,
                            p.annualCapex,
                            p.annualDepreciation,
                            p.endingNbv,
                            p.ebitdaImpact,
                            p.ebitImpact,
                            p.freeCashFlow,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportExcelXmlReport(
                          `Scenario_${simParams.scenarioPreset}`,
                          {
                            companyName: simResult.companyScope,
                            book: 'PSAK / DCF PROJECTION',
                            period: `${simParams.horizonYears}Y`,
                            generatedBy: userEmail,
                          },
                          ['Year', 'Gross Assets', 'CAPEX', 'Depreciation', 'Ending NBV', 'EBITDA', 'EBIT', 'FCF'],
                          simResult.projections.map((p: any) => [
                            p.label,
                            p.grossAssetBase,
                            p.annualCapex,
                            p.annualDepreciation,
                            p.endingNbv,
                            p.ebitdaImpact,
                            p.ebitImpact,
                            p.freeCashFlow,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Excel (.xls)
                    </button>
                  </div>
                </div>

                <EChartBox
                  option={simChartOption as any}
                  height={265}
                  hasData={(simResult.projections || []).length > 0}
                  exportFileName="financial_scenario_projection"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-slate-800">
                    <h4 className="font-display text-xs font-semibold text-white">
                      Year-by-Year Financial Projection Statement
                    </h4>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2.5 px-3">Year</th>
                          <th className="py-2.5 px-3 text-right">CAPEX</th>
                          <th className="py-2.5 px-3 text-right">Depr</th>
                          <th className="py-2.5 px-3 text-right">Maint</th>
                          <th className="py-2.5 px-3 text-right">EBITDA</th>
                          <th className="py-2.5 px-3 text-right">FCF</th>
                          <th className="py-2.5 px-3 text-right">End NBV</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {simResult.projections.map((p: any) => (
                          <tr key={p.year}>
                            <td className="py-2.5 px-3 text-white font-medium">{p.label}</td>
                            <td className="py-2.5 px-3 font-mono-num text-right text-amber-300">
                              {formatCompactIDR(p.annualCapex)}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-right text-slate-300">
                              {formatCompactIDR(p.annualDepreciation)}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-right text-slate-400">
                              {formatCompactIDR(p.maintenanceOpex)}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-right text-blue-400">
                              {formatCompactIDR(p.ebitdaImpact)}
                            </td>
                            <td
                              className={`py-2.5 px-3 font-mono-num text-right font-medium ${
                                p.freeCashFlow >= 0 ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {formatCompactIDR(p.freeCashFlow)}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-right text-cyan-300">
                              {formatCompactIDR(p.endingNbv)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-slate-800">
                    <h4 className="font-display text-xs font-semibold text-white">
                      1-Way NPV Sensitivity Analysis
                    </h4>
                  </div>
                  <div className="divide-y divide-slate-800/60 text-xs">
                    {simResult.sensitivity.map((s: any) => (
                      <div key={s.variable} className="p-3.5 space-y-1.5">
                        <p className="font-medium text-white">{s.variable}</p>
                        <div className="flex justify-between font-mono-num">
                          <span className="text-slate-400">Low ({s.lowLabel}):</span>
                          <span className="text-amber-300">{formatCompactIDR(s.lowNpv)}</span>
                        </div>
                        <div className="flex justify-between font-mono-num">
                          <span className="text-slate-400">High ({s.highLabel}):</span>
                          <span className="text-emerald-400">{formatCompactIDR(s.highNpv)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-8">
      {/* Header & Simulation Configuration Controls */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-1.5">
            <h1 className="font-display text-xl font-semibold text-white">
              Enterprise Multi-Industry Data Simulation
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Generate complete, mathematically balanced datasets directly into Cloud SQL PostgreSQL across
              holding structures, subsidiaries, triple-book PSAK/IFRS/Fiscal ledgers, component assets,
              CIP projects, PSAK 116 leases, lifecycle events, CAPEX budgets, and immutable journals.
            </p>
          </div>
          <button
            onClick={loadCatalog}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Reload Catalog</span>
          </button>
        </div>

        {/* Controls Bar */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Scale Mode Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setScaleMode('STANDARD')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  scaleMode === 'STANDARD'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Standard Dataset
              </button>
              <button
                type="button"
                onClick={() => setScaleMode('ENTERPRISE_SCALE')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  scaleMode === 'ENTERPRISE_SCALE'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Enterprise Fleet Scale
              </button>
            </div>

            {/* Option Checkboxes */}
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer px-2 py-1.5">
              <input
                type="checkbox"
                checked={includeDecDepr}
                onChange={(e) => setIncludeDecDepr(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-blue-600"
              />
              <span>Post Dec-2026 PSAK &amp; IFRS Depreciation Run</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer px-2 py-1.5">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-blue-600"
              />
              <span>Reset Existing Industry Dataset Before Seed</span>
            </label>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search industry or asset..."
                className="bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white w-56"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setFilterStatus('ALL')}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterStatus === 'ALL'
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({industries.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('ACTIVE')}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterStatus === 'ACTIVE'
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Deployed ({activeDeployments.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-xl p-4 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Recent Deployment Confirmation Banner */}
      {lastResult && (
        <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-400">
              PostgreSQL Simulation Deployed · {lastResult.industryName}
            </p>
            <p className="font-display text-base font-semibold text-white">
              {lastResult.holdingName}
            </p>
            <p className="font-mono-num text-xs text-slate-300">
              {lastResult.stats.companies} Entities · {lastResult.stats.assets} Assets ·{' '}
              {lastResult.stats.components} Components · {lastResult.stats.leases} PSAK 116 Leases ·{' '}
              {lastResult.stats.cips} CIP Projects · {lastResult.stats.journals} Balanced GL Journals
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onSwitchToCompany(lastResult.holdingCompanyId, 'dashboard')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <span>Open Consolidated Dashboard</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSwitchToCompany(lastResult.holdingCompanyId, 'assets')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <span>Inspect Asset Register</span>
            </button>
          </div>
        </div>
      )}

      {/* Industry Catalog Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-80 rounded-xl bg-slate-900/60 border border-slate-800/80 animate-pulse"
            />
          ))}
        </div>
      ) : filteredIndustries.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-white">No matching industry templates</p>
          <p className="text-xs text-slate-400">
            Reset search filters or switch back to All Industries to deploy a simulation.
          </p>
          <button
            onClick={() => {
              setFilterStatus('ALL');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
          >
            Show All Industries
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredIndustries.map((item) => {
            const isBusy = busyCode === item.code;
            const multiplier = scaleMode === 'ENTERPRISE_SCALE' ? 1.85 : 1;
            const estimatedAssets =
              scaleMode === 'ENTERPRISE_SCALE'
                ? item.baseRecordProfile.assets + 8
                : item.baseRecordProfile.assets;

            return (
              <div
                key={item.code}
                className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Unboxed Metadata Line + Title */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        {item.shortPrefix} · {item.sectorLabel} · {item.subsidiaries.length + 1} Entities
                      </span>
                      <span
                        className={`font-medium ${
                          item.activeDeployment ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {item.activeDeployment
                          ? `Deployed (${item.activeDeployment.assetCount} Assets)`
                          : 'Ready to Deploy'}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-semibold text-white">
                      {item.name}
                    </h2>
                    <p className="text-xs text-blue-400 font-medium">{item.holdingName}</p>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {item.headlineDescription}
                  </p>

                  {/* Metrics Row (hairline divider, no nested cards) */}
                  <div className="grid grid-cols-4 gap-3 pt-3 border-t border-slate-800/70">
                    <div>
                      <p className="text-[11px] text-slate-400">Est. Gross Cap</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {formatCompactIDR(item.estimatedPortfolioIdr * multiplier)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Assets</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {estimatedAssets} Units
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Components</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {item.baseRecordProfile.components} Parts
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">PSAK 116</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {item.baseRecordProfile.leases} Leases
                      </p>
                    </div>
                  </div>

                  {/* Subsidiary & Asset Highlights */}
                  <div className="pt-3 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-medium text-slate-300">Subsidiaries &amp; Focus</p>
                      <ul className="space-y-1 text-slate-400">
                        {item.subsidiaries.map((sub) => (
                          <li key={sub.codeSuffix} className="leading-snug">
                            <span className="text-slate-200 font-medium">{sub.name}</span> —{' '}
                            {sub.focus}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-medium text-slate-300">Key Assets &amp; Leases</p>
                      <ul className="space-y-1 text-slate-400">
                        {item.assetHighlights.slice(0, 3).map((assetName) => (
                          <li key={assetName} className="truncate" title={assetName}>
                            · {assetName}
                          </li>
                        ))}
                        {item.leaseHighlights.slice(0, 1).map((leaseName) => (
                          <li key={leaseName} className="truncate text-slate-300" title={leaseName}>
                            · Lease: {leaseName}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-800/60">
                    Accounting Scope: {item.accountingFocus}
                  </p>
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      disabled={busyCode !== null}
                      onClick={() => handleDeploySimulation(item)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? 'Seeding PostgreSQL...'
                          : item.activeDeployment && replaceExisting
                            ? 'Regenerate Simulation'
                            : 'Deploy Simulation'}
                      </span>
                    </button>

                    {item.activeDeployment && (
                      <button
                        disabled={busyCode !== null}
                        onClick={() =>
                          onSwitchToCompany(item.activeDeployment!.holdingCompanyId, 'dashboard')
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        <span>Switch Workspace</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {item.activeDeployment && (
                    <button
                      disabled={busyCode !== null}
                      onClick={() => handleClearSimulation(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-950/40 hover:bg-red-900/50 border border-red-800/40 text-red-300 text-xs cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Simulated Organizations Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Active Simulated Industry Environments in PostgreSQL
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Switch directly into any deployed holding group to inspect consolidated dashboards,
              reconciliation books, leases, and GL journals.
            </p>
          </div>
          <Layers className="w-4 h-4 text-slate-500" />
        </div>

        {activeDeployments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No industry simulations deployed yet. Click &ldquo;Deploy Simulation&rdquo; on any
            industry above (such as Pertambangan &amp; Smelter Mineral) to populate Cloud SQL.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800/80">
                <tr>
                  <th className="py-3 px-4 font-medium">Org Code</th>
                  <th className="py-3 px-4 font-medium">Industry</th>
                  <th className="py-3 px-4 font-medium">Holding Entity</th>
                  <th className="py-3 px-4 font-medium text-right">Entities</th>
                  <th className="py-3 px-4 font-medium text-right">Registered Assets</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {activeDeployments.map((item) => (
                  <tr key={item.code} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono-num text-blue-400">
                      {item.activeDeployment!.organizationCode}
                    </td>
                    <td className="py-3 px-4 text-white font-medium">{item.name}</td>
                    <td className="py-3 px-4 text-slate-300">
                      {item.activeDeployment!.holdingName}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-slate-200">
                      {item.activeDeployment!.companyCount}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-emerald-400 font-medium">
                      {item.activeDeployment!.assetCount}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() =>
                          onSwitchToCompany(item.activeDeployment!.holdingCompanyId, 'dashboard')
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs cursor-pointer"
                      >
                        <Database className="w-3 h-3" />
                        <span>Open Entity</span>
                      </button>
                      <button
                        disabled={busyCode !== null}
                        onClick={() => handleClearSimulation(item)}
                        className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-red-900/60 text-slate-300 hover:text-red-200 text-xs cursor-pointer"
                      >
                        Clear
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
