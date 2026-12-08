import React, { useMemo, useState } from 'react';
import { exportCsvReport, formatCompactIDR, formatIDR } from '../lib/format.ts';
import {
  ActionStatus,
  KpiId,
  KpiIntelligenceProfile,
  buildKpiIntelligence,
  generateChartStoryInsights,
  generateExecutiveDecisionBrief,
} from '../services/kpi-intelligence-engine.ts';
import {
  ChartStoryFooter,
  DecisionBriefAndRoadmapView,
  KpiInspectorModal,
} from './KpiIntelligenceView.tsx';
import {
  AssetRiskBubbleChart,
  BookComparisonBarChart,
  CapexComparisonChart,
  CapexGaugeChart,
  ConditionStatusHeatmapChart,
  EntityComparisonGroupedChart,
  LeaseTimelineComboChart,
  MethodAndCostDistributionChart,
  PortfolioDonutChart,
  PortfolioHealthRadarChart,
  PortfolioTreemapChart,
  TripleBookTrajectoryChart,
  ValuationWaterfallChart,
} from './Charts.tsx';
import { MiniSparkline } from './EChartEngine.tsx';
import {
  ArrowUpRight,
  Building2,
  Download,
  FilePlus2,
  FilterX,
  Lock,
  Plus,
  Search,
  Unlock,
} from 'lucide-react';
import { useAuth } from './AuthGate.tsx';

type AnalyticsTab = 'OVERVIEW' | 'RISK_OPS' | 'BOOKS_LEASE' | 'DECISION' | 'INTEGRITY';

function TerminalKpiCard({
  profile,
  onInspect,
}: {
  profile: KpiIntelligenceProfile;
  onInspect: () => void;
}) {
  const { card } = profile;
  const statusTone =
    card.status === 'OPTIMAL'
      ? 'text-[#22C55E]'
      : card.status === 'KRITIS'
        ? 'text-[#EF4444]'
        : card.status === 'PERHATIAN'
          ? 'text-[#F59E0B]'
          : 'text-[#A5B1C2]';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onInspect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onInspect();
        }
      }}
      className="text-left bg-[#121923] hover:bg-[#182230] border border-[#273342] hover:border-[#398BFF]/60 rounded-xl p-4 flex flex-col justify-between gap-2.5 transition-colors cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#398BFF]"
    >
      <div className="flex items-start justify-between gap-2 w-full">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="font-medium text-[#718096] truncate">{card.label}</span>
            <span aria-hidden="true" className="text-[#536174]">·</span>
            <span className={`font-medium shrink-0 ${statusTone}`}>{card.status}</span>
          </div>
          <p className="font-mono-num text-xl font-semibold text-[#F1F5F9] mt-1 truncate">
            {card.actualFormatted}
          </p>
        </div>
        <span className={`font-mono-num text-[11px] font-medium whitespace-nowrap shrink-0 ${statusTone}`}>
          {card.varianceText}
        </span>
      </div>

      <MiniSparkline values={card.sparkValues} color={card.sparkColor} height={34} />

      <div className="w-full space-y-1.5 pt-1.5 border-t border-[#273342]/60">
        <p className="text-[11px] text-[#A5B1C2] line-clamp-2 leading-snug">
          {card.oneLineInsight}
        </p>
        <div className="flex items-center justify-between text-[10px] text-[#718096] gap-2">
          <span className="truncate">{card.comparisonLabel}</span>
          <span className="text-[#398BFF] group-hover:underline shrink-0 whitespace-nowrap">
            5-Level Analisis
          </span>
        </div>
      </div>
    </div>
  );
}

export function ExecutiveDashboardView({
  summary,
  onNavigate,
}: {
  summary: any;
  onNavigate: (tab: string) => void;
}) {
  const [subTab, setSubTab] = useState<AnalyticsTab>('OVERVIEW');
  const [portfolioChartMode, setPortfolioChartMode] = useState<'DONUT' | 'TREEMAP'>('DONUT');
  const [horizonMonths, setHorizonMonths] = useState<number>(12);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedEntityCode, setSelectedEntityCode] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inspectedKpiId, setInspectedKpiId] = useState<KpiId | null>(null);
  const [actionStatuses, setActionStatuses] = useState<Record<string, ActionStatus>>({});

  const kpis = summary?.kpis;
  const charts = summary?.charts;
  const analytics = summary?.analytics;

  const assetAnalytics: any[] = analytics?.assetAnalytics || [];
  const entityBreakdown: any[] = analytics?.entityBreakdown || [];
  const leaseTimeline: any[] = analytics?.leaseTimeline || [];
  const depreciationTrajectory: any[] = analytics?.depreciationTrajectory || [];
  const methodBreakdown: any[] = analytics?.methodBreakdown || [];
  const heatmapCells: any[] = analytics?.heatmapCells || [];
  const dataQuality = analytics?.dataQuality;

  // Unique Filter Options derived strictly from real database records
  const categoryOptions = useMemo(
    () => Array.from(new Set(assetAnalytics.map((a) => a.categoryName))).sort(),
    [assetAnalytics]
  );

  // Live Cross-Filtered Asset List
  const filteredAssets = useMemo(() => {
    return assetAnalytics.filter((a) => {
      if (selectedCategory && a.categoryName !== selectedCategory) return false;
      if (selectedEntityCode && a.companyCode !== selectedEntityCode) return false;
      if (selectedStatus !== 'ALL' && a.status !== selectedStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          a.assetCode.toLowerCase().includes(q) ||
          a.assetName.toLowerCase().includes(q) ||
          a.categoryName.toLowerCase().includes(q) ||
          a.branch.toLowerCase().includes(q) ||
          a.department.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assetAnalytics, selectedCategory, selectedEntityCode, selectedStatus, searchQuery]);

  const hasActiveFilters =
    Boolean(selectedCategory) ||
    Boolean(selectedEntityCode) ||
    selectedStatus !== 'ALL' ||
    Boolean(searchQuery.trim());

  const clearFilters = () => {
    setSelectedCategory('');
    setSelectedEntityCode('');
    setSelectedStatus('ALL');
    setSearchQuery('');
  };

  // Cross-filtered Aggregates (automatically update KPIs & charts when user filters!)
  const scopedMetrics = useMemo(() => {
    if (!hasActiveFilters || !kpis) {
      const gross = kpis?.totalAcquisitionCost || 0;
      const psakNbv = kpis?.psakNetBookValue || 0;
      const ifrsNbv = kpis?.ifrsNetBookValue || 0;
      const fiscalNbv = kpis?.fiscalNetBookValue || 0;
      const monthlyDepr = kpis?.currentMonthlyDepreciation || 0;
      const activeCount = kpis?.activeAssetsCount || 0;
      const totalCount = kpis?.totalAssetsCount || 0;
      const avgUtil =
        assetAnalytics.length > 0
          ? assetAnalytics.reduce((s, a) => s + a.utilizationPct, 0) / assetAnalytics.length
          : 0;
      const avgRemLife =
        assetAnalytics.length > 0
          ? assetAnalytics.reduce((s, a) => s + a.remainingLifePct, 0) / assetAnalytics.length
          : 0;

      return {
        grossCost: gross,
        psakNbv,
        ifrsNbv,
        fiscalNbv,
        accumDepr: kpis?.accumulatedDepreciation || 0,
        monthlyDepr,
        assetCount: totalCount,
        activeCount,
        avgUtilizationPct: Math.round(avgUtil * 10) / 10,
        avgRemainingLifePct: Math.round(avgRemLife * 10) / 10,
        maintCost: kpis?.totalMaintenanceCost || 0,
      };
    }

    const grossCost = filteredAssets.reduce((s, a) => s + a.acquisitionCost, 0);
    const psakNbv = filteredAssets.reduce((s, a) => s + a.psakNbv, 0);
    const ifrsNbv = filteredAssets.reduce((s, a) => s + a.ifrsNbv, 0);
    const fiscalNbv = filteredAssets.reduce((s, a) => s + a.fiscalNbv, 0);
    const accumDepr = filteredAssets.reduce((s, a) => s + a.accumulatedDepreciation, 0);
    const monthlyDepr = filteredAssets.reduce((s, a) => s + a.monthlyDepreciation, 0);
    const maintCost = filteredAssets.reduce((s, a) => s + a.maintenanceCost, 0);
    const activeCount = filteredAssets.filter((a) => a.status === 'IN_SERVICE').length;
    const avgUtil =
      filteredAssets.length > 0
        ? filteredAssets.reduce((s, a) => s + a.utilizationPct, 0) / filteredAssets.length
        : 0;
    const avgRemLife =
      filteredAssets.length > 0
        ? filteredAssets.reduce((s, a) => s + a.remainingLifePct, 0) / filteredAssets.length
        : 0;

    return {
      grossCost,
      psakNbv,
      ifrsNbv,
      fiscalNbv,
      accumDepr,
      monthlyDepr,
      assetCount: filteredAssets.length,
      activeCount,
      avgUtilizationPct: Math.round(avgUtil * 10) / 10,
      avgRemainingLifePct: Math.round(avgRemLife * 10) / 10,
      maintCost,
    };
  }, [hasActiveFilters, kpis, filteredAssets, assetAnalytics]);

  // Radar health dimensions (real ratios with division-by-zero protection)
  const radarMetrics = useMemo(() => {
    const totalCount = Math.max(0, scopedMetrics.assetCount);
    const availabilityPct =
      totalCount > 0 ? Math.round((scopedMetrics.activeCount / totalCount) * 1000) / 10 : 0;
    const capexBudget = kpis?.totalCapexBudget || 0;
    const capexExecPct =
      capexBudget > 0
        ? Math.min(100, Math.round(((kpis?.totalCapexActual || 0) / capexBudget) * 1000) / 10)
        : 0;
    const totalVerif = (kpis?.verifiedCount || 0) + (kpis?.discrepancyCount || 0);
    const verifPct =
      totalVerif > 0 ? Math.round(((kpis?.verifiedCount || 0) / totalVerif) * 1000) / 10 : 0;
    const bookAlignPct =
      scopedMetrics.psakNbv > 0
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round(
                (1 - Math.abs(scopedMetrics.psakNbv - scopedMetrics.ifrsNbv) / scopedMetrics.psakNbv) *
                  1000
              ) / 10
            )
          )
        : 100;

    return {
      availabilityPct,
      avgUtilizationPct: scopedMetrics.avgUtilizationPct,
      capexExecutionPct: capexExecPct,
      verificationCoveragePct: verifPct,
      remainingLifeAvgPct: scopedMetrics.avgRemainingLifePct,
      bookAlignmentPct: bookAlignPct,
    };
  }, [scopedMetrics, kpis]);

  const horizonTrajectory = useMemo(
    () => depreciationTrajectory.slice(0, horizonMonths),
    [depreciationTrajectory, horizonMonths]
  );

  const horizonLeaseTimeline = useMemo(
    () => leaseTimeline.slice(0, horizonMonths === 18 ? 18 : horizonMonths),
    [leaseTimeline, horizonMonths]
  );

  const kpiProfiles = useMemo(
    () =>
      summary
        ? buildKpiIntelligence(summary, scopedMetrics, filteredAssets, horizonMonths, hasActiveFilters)
        : [],
    [summary, scopedMetrics, filteredAssets, horizonMonths, hasActiveFilters]
  );

  const chartStories = useMemo(
    () =>
      summary
        ? generateChartStoryInsights(summary, scopedMetrics, filteredAssets, horizonMonths)
        : {},
    [summary, scopedMetrics, filteredAssets, horizonMonths]
  );

  const executiveBrief = useMemo(
    () =>
      summary
        ? generateExecutiveDecisionBrief(summary, scopedMetrics, kpiProfiles, filteredAssets)
        : null,
    [summary, scopedMetrics, kpiProfiles, filteredAssets]
  );

  const inspectedProfile = useMemo(
    () => kpiProfiles.find((p) => p.id === inspectedKpiId) || null,
    [kpiProfiles, inspectedKpiId]
  );

  const handleActionStatusChange = (recId: string, status: ActionStatus) => {
    setActionStatuses((prev) => ({ ...prev, [recId]: status }));
  };

  if (!summary) {
    return (
      <div className="space-y-4">
        <div className="h-16 rounded-xl bg-[#121923] border border-[#273342] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-[#121923] border border-[#273342] animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-72 rounded-xl bg-[#121923] border border-[#273342] animate-pulse" />
          <div className="h-72 rounded-xl bg-[#121923] border border-[#273342] animate-pulse" />
        </div>
      </div>
    );
  }

  const lastUpdatedText = analytics?.lastUpdatedIso
    ? new Date(analytics.lastUpdatedIso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Live';

  const handleExportDashboardCsv = () => {
    exportCsvReport(
      'Executive_Asset_Analytics',
      {
        companyName: summary.primaryCompany?.name || 'Enterprise Group',
        book: 'PSAK / IFRS / FISCAL',
        period: '2026-12',
        generatedBy: 'Executive Terminal',
      },
      [
        'Asset Code',
        'Asset Name',
        'Entity',
        'Category',
        'Method',
        'Status',
        'Condition',
        'Acquisition Cost',
        'PSAK NBV',
        'IFRS NBV',
        'Fiscal NBV',
        'Utilization %',
        'Rem Life %',
      ],
      filteredAssets.map((a) => [
        a.assetCode,
        a.assetName,
        a.companyCode,
        a.categoryName,
        a.method,
        a.status,
        a.condition,
        a.acquisitionCost,
        a.psakNbv,
        a.ifrsNbv,
        a.fiscalNbv,
        a.utilizationPct,
        a.remainingLifePct,
      ])
    );
  };

  if (
    (kpis?.totalAssetsCount || 0) === 0 &&
    (kpis?.activeLeasesCount || 0) === 0 &&
    (dataQuality?.totalJournals || 0) === 0
  ) {
    return (
      <div className="bg-[#121923] border border-[#273342] rounded-xl p-8 text-center space-y-4 max-w-2xl mx-auto mt-6">
        <div className="w-12 h-12 rounded-xl bg-[#0D1118] border border-[#273342] flex items-center justify-center mx-auto">
          <FilePlus2 className="w-6 h-6 text-[#19C7D9]" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
            Workspace Aktif Bersih — Belum Ada Data Transaksi
          </h2>
          <p className="text-xs text-[#A5B1C2] leading-relaxed">
            Template dan data dummy otomatis telah dinonaktifkan agar Anda dapat langsung memasukkan data aset tetap, akuisisi, kontrak sewa PSAK 116, dan anggaran CAPEX perusahaan Anda sendiri.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('datainput')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#398BFF] hover:bg-[#398BFF]/90 text-white text-xs font-semibold cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Buka Modul Input Data</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('simulations')}
            className="px-4 py-2.5 rounded-lg bg-[#080B10] hover:bg-[#182230] border border-[#273342] text-xs text-[#A5B1C2] hover:text-[#F1F5F9] cursor-pointer"
          >
            Opsional: Muat Simulasi Industri
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* A. Global Analytical Header & Cross-Filter Toolbar */}
      <div className="bg-[#121923] border border-[#273342] rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#718096]">
              <span>Period 2026-12</span>
              <span aria-hidden="true">·</span>
              <span>{summary.scopedCompanyCount} Scoped Entities</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Synced {lastUpdatedText}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  (dataQuality?.unbalancedJournalsCount || 0) === 0
                    ? 'text-[#22C55E] font-medium'
                    : 'text-[#EF4444] font-medium'
                }
              >
                {(dataQuality?.unbalancedJournalsCount || 0) === 0
                  ? `${dataQuality?.totalJournals || 0} Balanced GL`
                  : `${dataQuality?.unbalancedJournalsCount} Unbalanced GL`}
              </span>
            </div>
            <h1 className="font-display text-lg font-semibold text-[#F1F5F9] mt-0.5 truncate">
              {summary.primaryCompany?.name || 'Enterprise Asset & Lease Intelligence'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Analytical Sub-View Segmented Tabs */}
            <div className="flex items-center gap-1 p-1 bg-[#080B10] border border-[#273342] rounded-lg overflow-x-auto max-w-full">
              {[
                { id: 'OVERVIEW', label: 'Overview & Valuation' },
                { id: 'RISK_OPS', label: 'Risk & Utilization' },
                { id: 'BOOKS_LEASE', label: 'Books, CAPEX & Leases' },
                { id: 'DECISION', label: 'Decision Brief & Roadmap' },
                { id: 'INTEGRITY', label: 'Control & Ops' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSubTab(t.id as AnalyticsTab)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    subTab === t.id
                      ? 'bg-[#398BFF] text-white'
                      : 'text-[#A5B1C2] hover:text-[#F1F5F9]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              onClick={handleExportDashboardCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#182230] hover:bg-[#273342] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Cross-Filter & Horizon Controls */}
        <div className="pt-3 border-t border-[#273342]/70 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#718096] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode, aset, cabang..."
              className="w-full bg-[#080B10] border border-[#273342] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#536174]"
            />
          </div>

          <select
            value={horizonMonths}
            onChange={(e) => setHorizonMonths(Number(e.target.value))}
            aria-label="Horizon proyeksi periode"
            className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
          >
            <option value={6}>Horizon 6 Periode</option>
            <option value={12}>Horizon 12 Periode</option>
            <option value={18}>Horizon 18 Periode</option>
          </select>

          {entityBreakdown.length > 1 && (
            <select
              value={selectedEntityCode}
              onChange={(e) => setSelectedEntityCode(e.target.value)}
              className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
            >
              <option value="">All Entities ({entityBreakdown.length})</option>
              {entityBreakdown.map((e) => (
                <option key={e.companyCode} value={e.companyCode}>
                  {e.companyCode} — {e.companyName}
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
          >
            <option value="">All Categories ({categoryOptions.length})</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
          >
            <option value="ALL">All Statuses</option>
            <option value="IN_SERVICE">In Service</option>
            <option value="UNDER_MAINTENANCE">Under Maintenance</option>
            <option value="IDLE">Idle</option>
            <option value="DISPOSED">Disposed</option>
          </select>

          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#EF4444] cursor-pointer whitespace-nowrap"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>Reset ({filteredAssets.length}/{assetAnalytics.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* B. Executive KPI Intelligence Section — Click Any Card for 5-Level Analytics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpiProfiles.map((profile) => (
          <TerminalKpiCard
            key={profile.id}
            profile={profile}
            onInspect={() => setInspectedKpiId(profile.id)}
          />
        ))}
      </div>

      {/* C. Tabbed Analytical Grid */}
      {subTab === 'OVERVIEW' && (
        <div className="space-y-5">
          {/* Primary Analytical Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                    Carrying Value Valuation Waterfall (PSAK 16 &amp; PSAK 116)
                  </h2>
                  <p className="text-[11px] text-[#718096]">
                    Gross Cost bridge through Accumulated Depreciation, Impairment, Revaluation OCI &amp; ROU Lease Assets
                  </p>
                </div>
              </div>
              <ValuationWaterfallChart
                bridge={
                  analytics?.valuationBridge || {
                    grossCost: scopedMetrics.grossCost,
                    accumulatedDepreciation: scopedMetrics.accumDepr,
                    accumulatedImpairment: 0,
                    revaluationReserve: 0,
                    psakNbv: scopedMetrics.psakNbv,
                    totalRouAsset: kpis.totalRouAsset,
                    totalCarryingFixedAndRou: scopedMetrics.psakNbv + kpis.totalRouAsset,
                  }
                }
              />
              <ChartStoryFooter story={chartStories.waterfall} />
            </div>

            <div className="xl:col-span-5 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                    Portfolio Composition by Category
                  </h2>
                  <p className="text-[11px] text-[#718096]">
                    Klik segmen untuk cross-filter KPI &amp; aset secara langsung
                  </p>
                </div>
                <div className="flex items-center gap-1 p-0.5 bg-[#080B10] border border-[#273342] rounded-md">
                  <button
                    onClick={() => setPortfolioChartMode('DONUT')}
                    className={`px-2 py-1 text-[11px] rounded cursor-pointer ${
                      portfolioChartMode === 'DONUT'
                        ? 'bg-[#182230] text-[#F1F5F9] font-medium'
                        : 'text-[#718096]'
                    }`}
                  >
                    Donut
                  </button>
                  <button
                    onClick={() => setPortfolioChartMode('TREEMAP')}
                    className={`px-2 py-1 text-[11px] rounded cursor-pointer ${
                      portfolioChartMode === 'TREEMAP'
                        ? 'bg-[#182230] text-[#F1F5F9] font-medium'
                        : 'text-[#718096]'
                    }`}
                  >
                    Treemap
                  </button>
                </div>
              </div>

              {portfolioChartMode === 'DONUT' ? (
                <PortfolioDonutChart
                  data={charts.portfolioByCategory || []}
                  selectedCategory={selectedCategory}
                  onSelectCategory={(cat) =>
                    setSelectedCategory((prev) => (prev === cat ? '' : cat))
                  }
                />
              ) : (
                <PortfolioTreemapChart
                  data={charts.portfolioByCategory || []}
                  onSelectCategory={(cat) =>
                    setSelectedCategory((prev) => (prev === cat ? '' : cat))
                  }
                />
              )}
              <ChartStoryFooter story={chartStories.portfolio} />
            </div>
          </div>

          {/* Secondary Trajectory & Entity Comparison Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Triple-Book NBV Trajectory &amp; Monthly Depreciation ({horizonTrajectory.length} Periode)
                </h2>
                <p className="text-[11px] text-[#718096]">
                  Dual-axis run-off across PSAK, IFRS, and Fiscal Tax ledgers (scroll/pinch untuk DataZoom)
                </p>
              </div>
              <TripleBookTrajectoryChart data={horizonTrajectory} />
              <ChartStoryFooter story={chartStories.trajectory} />
            </div>

            <div className="xl:col-span-5 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Entity &amp; Subsidiary Exposure Comparison
                </h2>
                <p className="text-[11px] text-[#718096]">
                  Gross Asset Cost, PSAK NBV &amp; Lease Liability per entity (klik bar untuk filter)
                </p>
              </div>
              <EntityComparisonGroupedChart
                entities={entityBreakdown}
                onSelectEntity={(code) =>
                  setSelectedEntityCode((prev) => (prev === code ? '' : code))
                }
              />
              <ChartStoryFooter story={chartStories.entity} />
            </div>
          </div>

          {/* Four Management Decision Anchors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <button
              onClick={() => onNavigate('assets')}
              className="text-left bg-[#121923] hover:bg-[#182230] border border-[#273342] rounded-xl p-4 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-[#398BFF] font-medium">
                <span>1. What Do We Own?</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
              <p className="font-mono-num text-base font-semibold text-[#F1F5F9] mt-1.5">
                {kpis.totalAssetsCount} Assets · {dataQuality?.componentsTotalCount || 0} Components
              </p>
              <p className="text-[11px] text-[#718096] mt-1">
                {kpis.verifiedCount} QR verified · {kpis.discrepancyCount} discrepancies
              </p>
            </button>

            <button
              onClick={() => onNavigate('depreciation')}
              className="text-left bg-[#121923] hover:bg-[#182230] border border-[#273342] rounded-xl p-4 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-[#22C55E] font-medium">
                <span>2. What Is Financial Value?</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
              <p className="font-mono-num text-base font-semibold text-[#F1F5F9] mt-1.5">
                {formatCompactIDR(kpis.psakNetBookValue + kpis.totalRouAsset)}
              </p>
              <p className="text-[11px] text-[#718096] mt-1">
                Monthly Depr {formatCompactIDR(kpis.currentMonthlyDepreciation)}
              </p>
            </button>

            <button
              onClick={() => onNavigate('operations')}
              className="text-left bg-[#121923] hover:bg-[#182230] border border-[#273342] rounded-xl p-4 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-[#F59E0B] font-medium">
                <span>3. How Efficiently Used?</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
              <p className="font-mono-num text-base font-semibold text-[#F1F5F9] mt-1.5">
                {scopedMetrics.avgUtilizationPct}% Avg Utilization
              </p>
              <p className="text-[11px] text-[#718096] mt-1">
                {kpis.underMaintenanceCount} under maintenance · {kpis.totalDowntimeHours}h downtime
              </p>
            </button>

            <button
              onClick={() => onNavigate('ai')}
              className="text-left bg-[#121923] hover:bg-[#182230] border border-[#273342] rounded-xl p-4 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-[#19C7D9] font-medium">
                <span>4. What Should Management Do?</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
              <p className="font-mono-num text-base font-semibold text-[#F1F5F9] mt-1.5">
                {formatCompactIDR(kpis.cipTotalSpend)} in CIP
              </p>
              <p className="text-[11px] text-[#718096] mt-1">
                {dataQuality?.cipReadyCount || 0} CIP ready to capitalize · Open AI Briefing
              </p>
            </button>
          </div>
        </div>
      )}

      {subTab === 'RISK_OPS' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Asset Utilization vs Remaining Useful Life (Bubble = Acquisition Cost)
                </h2>
                <p className="text-[11px] text-[#718096]">
                  Identify aging high-value assets or underutilized equipment; click a bubble to filter
                </p>
              </div>
              <AssetRiskBubbleChart
                assets={filteredAssets}
                onSelectAsset={(code) => setSearchQuery((prev) => (prev === code ? '' : code))}
              />
              <ChartStoryFooter story={chartStories.riskBubble} />
            </div>

            <div className="xl:col-span-5 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Condition × Operational Status Matrix
                </h2>
                <p className="text-[11px] text-[#718096]">
                  Live PostgreSQL asset count concentration across physical health &amp; service state
                </p>
              </div>
              <ConditionStatusHeatmapChart cells={heatmapCells} />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-5 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Depreciation Method Allocation
                </h2>
                <p className="text-[11px] text-[#718096]">
                  Gross Cost vs PSAK Net Book Value grouped by accounting policy method
                </p>
              </div>
              <MethodAndCostDistributionChart methods={methodBreakdown} />
            </div>

            {/* Interactive Cross-Filtered Asset Drill-Down Table */}
            <div className="xl:col-span-7 bg-[#121923] border border-[#273342] rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-[#273342] flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                    Asset Analytical Drill-Down ({filteredAssets.length} Records)
                  </h2>
                  <p className="text-[11px] text-[#718096]">
                    Synced with category, entity, status &amp; chart selections
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('assets')}
                  className="text-xs text-[#398BFF] hover:text-white cursor-pointer whitespace-nowrap"
                >
                  Open Full Register
                </button>
              </div>
              <div className="overflow-x-auto max-h-[270px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0D1118] text-[#718096] border-b border-[#273342] sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Asset</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Acq. Cost</th>
                      <th className="py-2.5 px-3 font-medium text-right">PSAK NBV</th>
                      <th className="py-2.5 px-3 font-medium text-right">Util %</th>
                      <th className="py-2.5 px-3 font-medium text-right">Rem Life</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#273342]/60">
                    {filteredAssets.map((a) => (
                      <tr key={a.id} className="hover:bg-[#182230]/70">
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-[#F1F5F9] truncate max-w-[200px]">
                            {a.assetName}
                          </p>
                          <p className="font-mono-num text-[10px] text-[#718096]">
                            {a.assetCode} · {a.companyCode} · {a.categoryName}
                          </p>
                        </td>
                        <td
                          className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                            a.status === 'IN_SERVICE'
                              ? 'text-[#22C55E]'
                              : a.status === 'UNDER_MAINTENANCE'
                                ? 'text-[#F59E0B]'
                                : 'text-[#718096]'
                          }`}
                        >
                          {a.status.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-[#A5B1C2]">
                          {formatCompactIDR(a.acquisitionCost)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-[#F1F5F9] font-medium">
                          {formatCompactIDR(a.psakNbv)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-[#19C7D9]">
                          {a.utilizationPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-[#A5B1C2]">
                          {a.remainingLifeMonths}m ({a.remainingLifePct.toFixed(0)}%)
                        </td>
                      </tr>
                    ))}
                    {filteredAssets.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-[#718096]">
                          No assets match the current cross-filter criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'BOOKS_LEASE' && (
        <div className="space-y-5">
          {/* Triple Book + CAPEX Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-4 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Triple-Book Carrying Comparison
                </h2>
                <p className="text-[11px] text-[#718096]">
                  PSAK 16 vs IFRS (IAS 16) vs Fiscal Tax NBV &amp; Accumulated Depreciation
                </p>
              </div>
              <BookComparisonBarChart data={charts.bookComparison || []} />
            </div>

            <div className="xl:col-span-3 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  CAPEX Budget Execution
                </h2>
                <p className="text-[11px] text-[#718096]">
                  FY 2026 Actual vs Committed ceiling
                </p>
              </div>
              <CapexGaugeChart
                actual={kpis.totalCapexActual}
                committed={kpis.totalCapexCommitted}
                budget={kpis.totalCapexBudget}
              />
              <div className="pt-2 border-t border-[#273342]/70 flex justify-between text-[11px] text-[#A5B1C2]">
                <span>Total Budget</span>
                <span className="font-mono-num text-[#F1F5F9]">
                  {formatCompactIDR(kpis.totalCapexBudget)}
                </span>
              </div>
            </div>

            <div className="xl:col-span-5 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                    Departmental CAPEX Allocation
                  </h2>
                  <p className="text-[11px] text-[#718096]">
                    Actual + Committed vs Approved Budget
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('capex')}
                  className="text-xs text-[#398BFF] hover:text-white cursor-pointer"
                >
                  Open CAPEX
                </button>
              </div>
              <CapexComparisonChart data={charts.capexComparison || []} />
            </div>
          </div>

          {/* PSAK 116 Lease Timeline + Portfolio Health Radar */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                    PSAK 116 Lease Amortization &amp; ROU Run-Off Timeline
                  </h2>
                  <p className="text-[11px] text-[#718096]">
                    Principal &amp; Interest cashflows vs Remaining Lease Liability &amp; ROU Carrying Amount
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('leases')}
                  className="text-xs text-[#398BFF] hover:text-white cursor-pointer"
                >
                  Open Leases
                </button>
              </div>
              <LeaseTimelineComboChart timeline={horizonLeaseTimeline} />
              <ChartStoryFooter story={chartStories.leaseCombo} />
            </div>

            <div className="xl:col-span-5 bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Multi-Dimension Portfolio Health Radar
                </h2>
                <p className="text-[11px] text-[#718096]">
                  Balanced index derived from availability, utilization, QR audit, CAPEX &amp; book alignment
                </p>
              </div>
              <PortfolioHealthRadarChart metrics={radarMetrics} />
            </div>
          </div>
        </div>
      )}

      {subTab === 'DECISION' && executiveBrief && (
        <DecisionBriefAndRoadmapView
          brief={executiveBrief}
          actionStatuses={actionStatuses}
          onChangeActionStatus={handleActionStatusChange}
        />
      )}

      {subTab === 'INTEGRITY' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Ledger &amp; Accounting Data Quality Monitor
            </h2>
            <div className="divide-y divide-[#273342]/70 text-xs">
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#A5B1C2]">Immutable GL Journals Posted</span>
                <span className="font-mono-num text-[#F1F5F9] font-semibold">
                  {dataQuality?.totalJournals || 0} Entries
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#A5B1C2]">Double-Entry Balance Exceptions</span>
                <span
                  className={`font-mono-num font-semibold ${
                    (dataQuality?.unbalancedJournalsCount || 0) === 0
                      ? 'text-[#22C55E]'
                      : 'text-[#EF4444]'
                  }`}
                >
                  {dataQuality?.unbalancedJournalsCount || 0} Exceptions
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#A5B1C2]">CIP Projects Ready for Capitalization</span>
                <span className="font-mono-num text-[#19C7D9] font-semibold">
                  {dataQuality?.cipReadyCount || 0} Ready · {dataQuality?.cipInProgressCount || 0} Active
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#A5B1C2]">Open / In-Progress Maintenance Work Orders</span>
                <span className="font-mono-num text-[#F59E0B] font-semibold">
                  {dataQuality?.openMaintenanceCount || 0} Work Orders
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#A5B1C2]">Physical QR Verification Discrepancies</span>
                <span
                  className={`font-mono-num font-semibold ${
                    kpis.discrepancyCount === 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                  }`}
                >
                  {kpis.discrepancyCount} Flagged / {kpis.verifiedCount} Matched
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Subsidiary Financial Summary
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0D1118] text-[#718096] border-b border-[#273342]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Entity</th>
                    <th className="py-2.5 px-3 font-medium text-right">Assets</th>
                    <th className="py-2.5 px-3 font-medium text-right">PSAK NBV</th>
                    <th className="py-2.5 px-3 font-medium text-right">Lease Liab.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#273342]/60">
                  {entityBreakdown.map((ent) => (
                    <tr key={ent.companyId} className="hover:bg-[#182230]/60">
                      <td className="py-2.5 px-3">
                        <p className="text-[#F1F5F9] font-medium">{ent.companyName}</p>
                        <p className="font-mono-num text-[10px] text-[#718096]">
                          {ent.companyCode} {ent.isHolding ? '· Holding' : '· Subsidiary'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right text-[#A5B1C2]">
                        {ent.assetCount}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right text-[#F1F5F9]">
                        {formatCompactIDR(ent.psakNbv)}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right text-[#A855F7]">
                        {formatCompactIDR(ent.leaseLiability)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {inspectedProfile && (
        <KpiInspectorModal
          profile={inspectedProfile}
          actionStatuses={actionStatuses}
          onChangeActionStatus={handleActionStatusChange}
          onClose={() => setInspectedKpiId(null)}
        />
      )}
    </div>
  );
}

export function OrganizationView({
  bootstrap,
  selectedCompanyId,
  onRefresh,
}: {
  bootstrap: any;
  selectedCompanyId: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [showAdd, setShowAdd] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [threshold, setThreshold] = useState('5000000');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const allCompanies = bootstrap?.companies || [];
  const selectedComp = allCompanies.find((c: any) => c.id === selectedCompanyId);
  const org =
    (bootstrap?.organizations || []).find((o: any) => o.id === selectedComp?.organizationId) ||
    bootstrap?.organizations?.[0];
  const companies = org
    ? allCompanies.filter((c: any) => c.organizationId === org.id)
    : allCompanies;
  const holding = companies.find((c: any) => c.isHolding);
  const periods = (bootstrap?.periods || []).filter(
    (p: any) => p.companyId === selectedCompanyId
  );
  const books = (bootstrap?.books || []).filter((b: any) => b.companyId === selectedCompanyId);
  const depts = (bootstrap?.departments || []).filter(
    (d: any) => d.companyId === selectedCompanyId
  );

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/organizations/companies', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: org.id,
          parentCompanyId: holding?.id,
          code,
          name,
          legalName: legalName || name,
          taxId,
          functionalCurrency: 'IDR',
          capitalizationThreshold: Number(threshold) || 5000000,
        }),
      });
      setShowAdd(false);
      setCode('');
      setName('');
      setLegalName('');
      setTaxId('');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePeriod = async (periodId: string) => {
    await apiFetch(`/api/periods/${periodId}/toggle-lock`, { method: 'POST' });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
            {org?.holdingName || 'Holding Structure'}
          </h2>
          <p className="text-xs text-[#718096]">
            Group Code {org?.code} · Reporting Currency {org?.reportingCurrency}
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#398BFF] hover:bg-[#2563EB] text-white text-xs font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Register Subsidiary</span>
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreateCompany}
          className="bg-[#121923] border border-[#273342] rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <input
            required
            placeholder="Company Code (e.g. NTE-04)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-sm text-[#F1F5F9]"
          />
          <input
            required
            placeholder="Company Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-sm text-[#F1F5F9]"
          />
          <input
            required
            placeholder="NPWP / Tax ID"
            value={taxId}
            onChange={(e) => setTaxId(e.target.value)}
            className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-sm text-[#F1F5F9]"
          />
          <input
            placeholder="Legal Name"
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-sm text-[#F1F5F9]"
          />
          <input
            type="number"
            placeholder="Capitalization Threshold (IDR)"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-sm text-[#F1F5F9] font-mono-num"
          />
          <div className="flex items-center gap-2">
            <button
              disabled={busy}
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#398BFF] hover:bg-[#2563EB] text-white text-xs font-medium cursor-pointer"
            >
              {busy ? 'Saving...' : 'Create Entity'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-2 rounded-lg bg-[#182230] text-[#A5B1C2] text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
          {error && <p className="text-xs text-[#EF4444] md:col-span-3">{error}</p>}
        </form>
      )}

      {/* Companies Table */}
      <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#273342]">
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            Registered Legal Entities
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1118] text-[#718096] border-b border-[#273342]">
              <tr>
                <th className="py-3 px-4 font-medium">Code</th>
                <th className="py-3 px-4 font-medium">Legal Entity</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Tax ID</th>
                <th className="py-3 px-4 font-medium text-right">Cap. Threshold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#273342]/60">
              {companies.map((c: any) => (
                <tr key={c.id} className="hover:bg-[#182230]/50">
                  <td className="py-3 px-4 font-mono-num text-[#398BFF]">{c.code}</td>
                  <td className="py-3 px-4 text-[#F1F5F9] font-medium flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-[#718096]" />
                    {c.name}
                  </td>
                  <td className="py-3 px-4 text-[#A5B1C2]">
                    {c.isHolding ? 'Holding Parent' : 'Subsidiary'}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-[#718096]">{c.taxId}</td>
                  <td className="py-3 px-4 font-mono-num text-right text-[#F1F5F9]">
                    {formatIDR(c.capitalizationThreshold)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Books, Periods & Cost Centers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            Accounting Period Control
          </h3>
          <div className="divide-y divide-[#273342]/60">
            {periods.map((p: any) => (
              <div key={p.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono-num font-medium text-[#F1F5F9]">{p.periodCode}</span>
                  <span className="text-[#718096] ml-3">
                    {p.startDate} to {p.endDate}
                  </span>
                </div>
                <button
                  onClick={() => handleTogglePeriod(p.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                    p.status === 'LOCKED'
                      ? 'bg-[#F59E0B]/10 text-[#F59E0B] border border-[#F59E0B]/30'
                      : 'bg-[#22C55E]/10 text-[#22C55E] border border-[#22C55E]/30'
                  }`}
                >
                  {p.status === 'LOCKED' ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  {p.status}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            Configured Accounting Books &amp; Cost Centers
          </h3>
          <div className="space-y-2.5">
            {books.map((b: any) => (
              <div
                key={b.id}
                className="flex items-center justify-between text-xs py-2 border-b border-[#273342]/60"
              >
                <div>
                  <span className="font-medium text-[#F1F5F9]">{b.bookCode}</span>
                  <span className="text-[#718096] ml-2">· {b.bookName}</span>
                </div>
                <span className="text-[#A5B1C2]">{b.standard}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 space-y-2">
            {depts.map((d: any) => (
              <div key={d.id} className="text-xs text-[#718096] flex justify-between">
                <span>
                  {d.name} · {d.branchName}
                </span>
                <span className="font-mono-num text-[#A5B1C2]">
                  {d.costCenter} / {d.profitCenter}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
