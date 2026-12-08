import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  Download,
  FileCode2,
  FileText,
  Gauge,
  GitCompare,
  Layers,
  Pause,
  Play,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Square,
  Terminal,
} from 'lucide-react';
import { useAuth } from './AuthGate.tsx';
import { BASE_TOOLTIP_STYLE, EChartBox, TERMINAL_COLORS } from './EChartEngine.tsx';
import {
  collectLiveBrowserTelemetry,
  exportUwsaeCsvFindings,
  exportUwsaeHtmlReport,
  exportUwsaeJsonReport,
} from '../services/uwsae-browser-audit.ts';
import type {
  AuditDimensionId,
  AuditEnvironment,
  AuditSeverity,
  AuditStatus,
  RepoDiscoveryReport,
  UwsaeAuditRun,
} from '../services/uwsae/types.ts';

type SubViewId =
  | 'overview'
  | 'discovery'
  | 'execution'
  | 'findings'
  | 'performance'
  | 'compatibility'
  | 'reports18'
  | 'history';

const ALL_MODULES: { id: AuditDimensionId; label: string; weight: number }[] = [
  { id: 'functional', label: 'Functional & Accounting', weight: 25 },
  { id: 'security', label: 'Security & OWASP', weight: 20 },
  { id: 'performance', label: 'Performance & Load', weight: 15 },
  { id: 'code_quality', label: 'Code Quality & Graph', weight: 10 },
  { id: 'reliability', label: 'Reliability & Resilience', weight: 10 },
  { id: 'accessibility', label: 'Accessibility WCAG 2.2', weight: 8 },
  { id: 'compatibility', label: 'Viewport & Compatibility', weight: 7 },
  { id: 'deployment', label: 'Deployment Readiness', weight: 5 },
];

function StatusTag({ status }: { status: AuditStatus | string }) {
  const styles: Record<string, string> = {
    PASS: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30',
    READY: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30',
    WARNING: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
    CONDITIONAL: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
    FAIL: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
    BLOCKED: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
    CRITICAL: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
    HIGH: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
    MEDIUM: 'bg-[#398BFF]/15 text-[#398BFF] border-[#398BFF]/30',
    LOW: 'bg-[#14B8A6]/15 text-[#14B8A6] border-[#14B8A6]/30',
    NOT_TESTED: 'bg-[#182230] text-[#A5B1C2] border-[#273342]',
    NOT_APPLICABLE: 'bg-[#182230] text-[#718096] border-[#273342]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold border whitespace-nowrap ${
        styles[status] || styles.NOT_TESTED
      }`}
    >
      {status}
    </span>
  );
}

export function UwsaeAuditView({ selectedCompanyId }: { selectedCompanyId?: string }) {
  const { apiFetch } = useAuth();
  const [subView, setSubView] = useState<SubViewId>('overview');
  const [discovery, setDiscovery] = useState<RepoDiscoveryReport | null>(null);
  const [history, setHistory] = useState<UwsaeAuditRun[]>([]);
  const [activeRunId, setActiveRunId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Execution Controls
  const [environment, setEnvironment] = useState<AuditEnvironment>('development');
  const [concurrency, setConcurrency] = useState<number>(10);
  const [selectedModules, setSelectedModules] = useState<AuditDimensionId[]>(
    ALL_MODULES.map((m) => m.id)
  );
  const [selfAuditBanner, setSelfAuditBanner] = useState<any | null>(null);

  // Findings filters
  const [sevFilter, setSevFilter] = useState<'ALL' | AuditSeverity>('ALL');
  const [dimFilter, setDimFilter] = useState<'ALL' | AuditDimensionId>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFindingId, setExpandedFindingId] = useState<string | null>(null);
  const [expandedDimId, setExpandedDimId] = useState<AuditDimensionId | null>('functional');

  const loadInitialData = useCallback(async () => {
    setError(null);
    try {
      const [discRes, histRes] = await Promise.all([
        apiFetch('/api/uwsae/discovery'),
        apiFetch('/api/uwsae/history'),
      ]);
      setDiscovery(discRes);
      const runs: UwsaeAuditRun[] = histRes.runs || [];
      setHistory(runs);
      if (runs.length > 0 && !activeRunId) {
        setActiveRunId(runs[0].runId);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data discovery/history UWSAE.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, activeRunId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const activeRun = useMemo(
    () => history.find((r) => r.runId === activeRunId) || history[0] || null,
    [history, activeRunId]
  );

  const handleRunAudit = async (modulesOverride?: AuditDimensionId[]) => {
    setRunning(true);
    setPaused(false);
    setError(null);
    try {
      const clientVitals = collectLiveBrowserTelemetry();
      const targetModules = modulesOverride || selectedModules;
      const run: UwsaeAuditRun = await apiFetch('/api/uwsae/run', {
        method: 'POST',
        body: JSON.stringify({
          environment,
          modules: targetModules.length > 0 ? targetModules : ALL_MODULES.map((m) => m.id),
          concurrency,
          companyId: selectedCompanyId || null,
          clientVitals,
        }),
      });
      setHistory((prev) => [run, ...prev.filter((r) => r.runId !== run.runId)]);
      setActiveRunId(run.runId);
    } catch (err: any) {
      setError(err.message || 'Eksekusi audit UWSAE gagal.');
    } finally {
      setRunning(false);
      setPaused(false);
    }
  };

  const handleRerunFailed = async () => {
    if (!activeRun) return;
    setRunning(true);
    setError(null);
    try {
      const clientVitals = collectLiveBrowserTelemetry();
      const run: UwsaeAuditRun = await apiFetch(
        `/api/uwsae/runs/${encodeURIComponent(activeRun.runId)}/rerun-failed`,
        {
          method: 'POST',
          body: JSON.stringify({
            companyId: selectedCompanyId || null,
            clientVitals,
          }),
        }
      );
      setHistory((prev) => [run, ...prev.filter((r) => r.runId !== run.runId)]);
      setActiveRunId(run.runId);
    } catch (err: any) {
      setError(err.message || 'Gagal menjalankan ulang modul yang gagal.');
    } finally {
      setRunning(false);
    }
  };

  const handleControl = async (action: 'PAUSE' | 'RESUME' | 'STOP') => {
    try {
      await apiFetch('/api/uwsae/control', {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      if (action === 'PAUSE') setPaused(true);
      if (action === 'RESUME') setPaused(false);
      if (action === 'STOP') {
        setPaused(false);
        setRunning(false);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSelfAudit = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await apiFetch('/api/uwsae/self-audit');
      setSelfAuditBanner(res);
      await loadInitialData();
    } catch (err: any) {
      setError(err.message || 'Self-audit gagal dijalankan.');
    } finally {
      setRunning(false);
    }
  };

  const toggleModuleSelection = (id: AuditDimensionId) => {
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const filteredFindings = useMemo(() => {
    if (!activeRun) return [];
    return activeRun.findings.filter((f) => {
      if (sevFilter !== 'ALL' && f.severity !== sevFilter) return false;
      if (dimFilter !== 'ALL' && f.dimensionId !== dimFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          f.title.toLowerCase().includes(q) ||
          f.location.toLowerCase().includes(q) ||
          f.rootCause.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeRun, sevFilter, dimFilter, searchQuery]);

  // ECharts Options
  const radarOption: EChartsOption = useMemo(() => {
    if (!activeRun) return {};
    return {
      tooltip: { ...BASE_TOOLTIP_STYLE },
      radar: {
        indicator: activeRun.dimensions.map((d) => ({
          name: `${d.id.replace('_', ' ').toUpperCase()} (${d.weightPct}%)`,
          max: 100,
        })),
        splitArea: { areaStyle: { color: ['#0D1118', '#121923'] } },
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisName: { color: TERMINAL_COLORS.textSecondary, fontSize: 10 },
      },
      series: [
        {
          type: 'radar',
          data: [
            {
              value: activeRun.dimensions.map((d) => d.score),
              name: 'Skor Dimensi',
              areaStyle: { color: 'rgba(57, 139, 255, 0.25)' },
              lineStyle: { color: TERMINAL_COLORS.blue, width: 2 },
              itemStyle: { color: TERMINAL_COLORS.cyan },
            },
          ],
        },
      ],
    };
  }, [activeRun]);

  const checkStatusBarOption: EChartsOption = useMemo(() => {
    if (!activeRun) return {};
    return {
      tooltip: { trigger: 'axis', ...BASE_TOOLTIP_STYLE },
      legend: {
        top: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
      },
      grid: { left: 44, right: 16, top: 36, bottom: 52 },
      xAxis: {
        type: 'category',
        data: activeRun.dimensions.map((d) => d.id.toUpperCase()),
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, rotate: 20 },
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
        splitLine: { lineStyle: { color: '#1B2534' } },
      },
      series: [
        {
          name: 'PASS',
          type: 'bar',
          stack: 'total',
          itemStyle: { color: TERMINAL_COLORS.green },
          data: activeRun.dimensions.map((d) => d.passedChecks),
        },
        {
          name: 'WARNING',
          type: 'bar',
          stack: 'total',
          itemStyle: { color: TERMINAL_COLORS.orange },
          data: activeRun.dimensions.map((d) => d.warningChecks),
        },
        {
          name: 'FAIL',
          type: 'bar',
          stack: 'total',
          itemStyle: { color: TERMINAL_COLORS.red },
          data: activeRun.dimensions.map((d) => d.failedChecks),
        },
        {
          name: 'NOT_TESTED / BLOCKED',
          type: 'bar',
          stack: 'total',
          itemStyle: { color: '#475569' },
          data: activeRun.dimensions.map((d) => d.notTestedChecks + d.blockedChecks),
        },
      ],
    };
  }, [activeRun]);

  const perfLatencyOption: EChartsOption = useMemo(() => {
    const benches = activeRun?.performance.benchmarks || [];
    return {
      tooltip: { trigger: 'axis', ...BASE_TOOLTIP_STYLE },
      legend: {
        top: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
      },
      grid: { left: 48, right: 48, top: 36, bottom: 48 },
      xAxis: {
        type: 'category',
        data: benches.map((b) => b.endpoint.replace('/api/', '')),
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
      },
      yAxis: [
        {
          type: 'value',
          name: 'ms',
          axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
          splitLine: { lineStyle: { color: '#1B2534' } },
        },
        {
          type: 'value',
          name: 'RPS',
          axisLabel: { color: TERMINAL_COLORS.cyan, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'P50 (ms)',
          type: 'bar',
          itemStyle: { color: TERMINAL_COLORS.blue },
          data: benches.map((b) => b.p50Ms),
        },
        {
          name: 'P95 (ms)',
          type: 'bar',
          itemStyle: { color: TERMINAL_COLORS.orange },
          data: benches.map((b) => b.p95Ms),
        },
        {
          name: 'P99 (ms)',
          type: 'bar',
          itemStyle: { color: TERMINAL_COLORS.red },
          data: benches.map((b) => b.p99Ms),
        },
        {
          name: 'Throughput (RPS)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          itemStyle: { color: TERMINAL_COLORS.cyan },
          data: benches.map((b) => b.rps),
        },
      ],
    };
  }, [activeRun]);

  const historyTrendOption: EChartsOption = useMemo(() => {
    const ordered = [...history].reverse();
    return {
      tooltip: { trigger: 'axis', ...BASE_TOOLTIP_STYLE },
      grid: { left: 40, right: 20, top: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: ordered.map((r) => r.runId.slice(-8)),
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
        splitLine: { lineStyle: { color: '#1B2534' } },
      },
      series: [
        {
          name: 'Overall Score',
          type: 'line',
          smooth: true,
          symbolSize: 8,
          itemStyle: { color: TERMINAL_COLORS.cyan },
          lineStyle: { color: TERMINAL_COLORS.blue, width: 2.5 },
          data: ordered.map((r) => r.overallScore),
        },
      ],
    };
  }, [history]);

  const tabs: { id: SubViewId; label: string; icon: any }[] = [
    { id: 'overview', label: 'Executive Overview', icon: ShieldCheck },
    { id: 'execution', label: 'Test Execution Center', icon: Play },
    { id: 'discovery', label: 'Architecture & Discovery', icon: Layers },
    { id: 'findings', label: `Findings (${activeRun?.findings.length ?? 0})`, icon: ShieldAlert },
    { id: 'performance', label: 'Performance Observatory', icon: Gauge },
    { id: 'compatibility', label: 'Accessibility & Matrix', icon: Sliders },
    { id: 'reports18', label: '18-Section Report & Export', icon: FileText },
    { id: 'history', label: `History & Diff (${history.length})`, icon: GitCompare },
  ];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-[#19C7D9]" />
            <h1 className="font-display text-lg font-bold text-[#F1F5F9]">
              Universal Web System Audit Engine (UWSAE)
            </h1>
            {activeRun && <StatusTag status={activeRun.productionGate} />}
          </div>
          <p className="text-xs text-[#A5B1C2] mt-1">
            Audit teknis berbasis bukti riil: Repository Intelligence, TypeScript & OWASP Static Scan, Live API & PostgreSQL Integrity, Concurrency Benchmark, serta Browser DOM WCAG 2.2 AA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Environment target audit"
            value={environment}
            onChange={(e) => setEnvironment(e.target.value as AuditEnvironment)}
            className="bg-[#0D1118] border border-[#273342] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
          >
            <option value="development">Env: Development</option>
            <option value="staging">Env: Staging</option>
            <option value="production-like">Env: Production-Like</option>
          </select>

          <button
            type="button"
            onClick={() => handleRunAudit(ALL_MODULES.map((m) => m.id))}
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#398BFF] hover:bg-[#2B78EA] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
          >
            {running ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Auditing System...' : 'Run Full Audit'}
          </button>

          {activeRun && (activeRun.counts.failed > 0 || activeRun.counts.warning > 0) && (
            <button
              type="button"
              onClick={handleRerunFailed}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#182230] hover:bg-[#273342] border border-[#273342] text-xs font-medium text-[#F1F5F9] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#F59E0B]" />
              Rerun Failed/Warn
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-xl p-3 text-xs text-[#EF4444]">
          {error}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[#0D1118] border border-[#273342] rounded-xl p-1.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subView === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubView(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#398BFF] text-white'
                  : 'text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Empty prompt if no audit run executed yet */}
      {!loading && !activeRun && subView !== 'discovery' && subView !== 'execution' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-8 text-center space-y-3">
          <Activity className="w-8 h-8 text-[#19C7D9] mx-auto" />
          <h2 className="font-display text-base font-semibold text-[#F1F5F9]">
            Belum Ada Sesi Audit UWSAE Tersimpan
          </h2>
          <p className="text-xs text-[#A5B1C2] max-w-xl mx-auto">
            UWSAE tidak pernah membuat skor atau hasil pengujian fiktif. Klik tombol <strong>Run Full Audit</strong> untuk menjalankan pemindaian repositori, test akuntansi & database PostgreSQL, benchmark API concurrency, serta inspeksi DOM browser secara langsung.
          </p>
          <button
            type="button"
            onClick={() => handleRunAudit(ALL_MODULES.map((m) => m.id))}
            disabled={running}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#398BFF] hover:bg-[#2B78EA] text-xs font-semibold text-white cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Jalankan Audit Lengkap Sekarang
          </button>
        </div>
      )}

      {/* VIEW 1: EXECUTIVE OVERVIEW */}
      {subView === 'overview' && activeRun && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#718096]">Overall Score</div>
              <div className="font-mono text-2xl font-bold text-[#F1F5F9] mt-1 tabular-nums">
                {activeRun.overallScore}
                <span className="text-xs text-[#718096]">/100</span>
              </div>
              <div className="text-[11px] text-[#A5B1C2] mt-1">
                {activeRun.diffFromPrevious
                  ? `Delta: ${activeRun.diffFromPrevious.overallScoreDelta >= 0 ? '+' : ''}${activeRun.diffFromPrevious.overallScoreDelta}`
                  : 'Baseline Run'}
              </div>
            </div>

            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#718096]">Test Coverage</div>
              <div className="font-mono text-2xl font-bold text-[#19C7D9] mt-1 tabular-nums">
                {activeRun.testCoveragePct}%
              </div>
              <div className="text-[11px] text-[#A5B1C2] mt-1">
                Confidence {activeRun.confidencePct}%
              </div>
            </div>

            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#718096]">Passed Checks</div>
              <div className="font-mono text-2xl font-bold text-[#22C55E] mt-1 tabular-nums">
                {activeRun.counts.passed}
              </div>
              <div className="text-[11px] text-[#A5B1C2] mt-1">
                Dari {activeRun.counts.totalChecks} total checks
              </div>
            </div>

            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#718096]">Failed / Critical</div>
              <div className="font-mono text-2xl font-bold text-[#EF4444] mt-1 tabular-nums">
                {activeRun.counts.failed} / {activeRun.counts.criticalFindings}
              </div>
              <div className="text-[11px] text-[#A5B1C2] mt-1">
                Blocker rule aktif
              </div>
            </div>

            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#718096]">Warnings</div>
              <div className="font-mono text-2xl font-bold text-[#F59E0B] mt-1 tabular-nums">
                {activeRun.counts.warning}
              </div>
              <div className="text-[11px] text-[#A5B1C2] mt-1">
                High {activeRun.counts.highFindings} / Med {activeRun.counts.mediumFindings}
              </div>
            </div>

            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#718096]">Not Tested / Blocked</div>
              <div className="font-mono text-2xl font-bold text-[#A5B1C2] mt-1 tabular-nums">
                {activeRun.counts.notTested} / {activeRun.counts.blocked}
              </div>
              <div className="text-[11px] text-[#718096] mt-1">
                Jujur tanpa fabrikasi
              </div>
            </div>
          </div>

          {/* Executive Narrative & Gate */}
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#273342] pb-3">
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Ringkasan Eksekutif & Keputusan Kesiapan Production
              </h2>
              <div className="flex items-center gap-2 text-xs text-[#A5B1C2] font-mono">
                <span>{activeRun.runId}</span>
                <span>•</span>
                <span>{activeRun.durationMs}ms</span>
                <StatusTag status={activeRun.productionGate} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold text-[#19C7D9]">Descriptive (Kondisi Terukur)</div>
                <p className="text-[#CBD5E1] leading-relaxed">{activeRun.executiveNarrative.descriptive}</p>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-[#F59E0B]">Diagnostic (Akar Masalah)</div>
                <p className="text-[#CBD5E1] leading-relaxed">{activeRun.executiveNarrative.diagnostic}</p>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-[#EF4444]">Impact (Dampak & Gate)</div>
                <p className="text-[#CBD5E1] leading-relaxed">{activeRun.executiveNarrative.impact}</p>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-[#22C55E]">Prescriptive (Tindakan Prioritas)</div>
                <p className="text-[#CBD5E1] leading-relaxed">{activeRun.executiveNarrative.prescriptive}</p>
              </div>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#A5B1C2] mb-2">
                Weighted Quality Radar (8 Dimensi)
              </h3>
              <EChartBox option={radarOption} height={300} exportFileName="uwsae_radar" />
            </div>
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#A5B1C2] mb-2">
                Distribusi Status Check per Dimensi
              </h3>
              <EChartBox option={checkStatusBarOption} height={300} exportFileName="uwsae_checks_dist" />
            </div>
          </div>

          {/* 8-Dimension Accordion Explorer */}
          <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#273342] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Audit Module Explorer (8 Dimensi Terbobot = 100%)
              </h3>
              <span className="text-[11px] text-[#718096]">Klik baris dimensi untuk inspeksi bukti check</span>
            </div>
            <div className="divide-y divide-[#273342]">
              {activeRun.dimensions.map((d) => {
                const isOpen = expandedDimId === d.id;
                return (
                  <div key={d.id}>
                    <button
                      type="button"
                      onClick={() => setExpandedDimId(isOpen ? null : d.id)}
                      className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#182230]/60 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-[#A5B1C2] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#A5B1C2] shrink-0" />
                        )}
                        <div>
                          <div className="text-xs font-semibold text-[#F1F5F9]">
                            {d.name}{' '}
                            <span className="font-mono text-[#718096]">({d.weightPct}%)</span>
                          </div>
                          <div className="text-[11px] text-[#A5B1C2] mt-0.5 line-clamp-1">
                            {d.summary}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs text-[#A5B1C2] tabular-nums">
                          {d.passedChecks}P / {d.warningChecks}W / {d.failedChecks}F / {d.notTestedChecks + d.blockedChecks}NT
                        </span>
                        <span className="font-mono text-sm font-bold text-[#F1F5F9] tabular-nums w-14 text-right">
                          {d.score}/100
                        </span>
                        <StatusTag status={d.status} />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-5 pb-4 pt-2 bg-[#0D1118]/70 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-[#A5B1C2]">
                          <div><strong className="text-[#F1F5F9]">Diagnostic:</strong> {d.intelligence.diagnostic}</div>
                          <div><strong className="text-[#F1F5F9]">Prescriptive:</strong> {d.intelligence.prescriptive}</div>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-[#273342] text-[10px] uppercase text-[#718096]">
                                <th className="py-2 pr-3 text-left">Check ID</th>
                                <th className="py-2 pr-3 text-left">Verification Item</th>
                                <th className="py-2 pr-3 text-left">Status</th>
                                <th className="py-2 pr-3 text-left">Mode</th>
                                <th className="py-2 pr-3 text-left">Actual Result & Evidence</th>
                                <th className="py-2 text-right">Time</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1B2534]">
                              {d.checks.map((c) => (
                                <tr key={c.id}>
                                  <td className="py-2 pr-3 font-mono text-[11px] text-[#19C7D9] whitespace-nowrap">{c.id}</td>
                                  <td className="py-2 pr-3 text-[#F1F5F9] font-medium">
                                    <div>{c.name}</div>
                                    <div className="text-[11px] text-[#718096]">{c.location || c.category}</div>
                                  </td>
                                  <td className="py-2 pr-3"><StatusTag status={c.status} /></td>
                                  <td className="py-2 pr-3 font-mono text-[10px] text-[#A5B1C2]">{c.executionMode}</td>
                                  <td className="py-2 pr-3 text-[#CBD5E1]">
                                    <div>{c.actual}</div>
                                    <div className="text-[11px] text-[#718096] mt-0.5">{c.evidence}</div>
                                  </td>
                                  <td className="py-2 text-right font-mono text-[11px] text-[#A5B1C2] whitespace-nowrap">
                                    {c.durationMs}ms
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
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

      {/* VIEW 2: TEST EXECUTION CENTER */}
      {subView === 'execution' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Konfigurasi & Kontrol Eksekusi Audit
            </h2>

            <div className="space-y-2">
              <label className="block text-[11px] uppercase tracking-wider text-[#718096]">
                Target Concurrency Benchmark
              </label>
              <select
                value={concurrency}
                onChange={(e) => setConcurrency(Number(e.target.value))}
                className="w-full bg-[#0D1118] border border-[#273342] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
              >
                <option value={1}>1 Concurrent Worker (Baseline)</option>
                <option value={5}>5 Concurrent Workers (Light Load)</option>
                <option value={10}>10 Concurrent Workers (Standard)</option>
                <option value={25}>25 Concurrent Workers (Stress Probe)</option>
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-[#718096]">
                  Selective Audit Modules
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedModules(
                      selectedModules.length === ALL_MODULES.length ? [] : ALL_MODULES.map((m) => m.id)
                    )
                  }
                  className="text-[11px] text-[#398BFF] hover:underline cursor-pointer"
                >
                  {selectedModules.length === ALL_MODULES.length ? 'Clear' : 'Select All'}
                </button>
              </div>
              <div className="space-y-1.5">
                {ALL_MODULES.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0D1118] border border-[#273342] text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-[#F1F5F9]">
                      <input
                        type="checkbox"
                        checked={selectedModules.includes(m.id)}
                        onChange={() => toggleModuleSelection(m.id)}
                        className="accent-[#398BFF]"
                      />
                      {m.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#718096]">{m.weight}%</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleRunAudit()}
                disabled={running || selectedModules.length === 0}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#398BFF] hover:bg-[#2B78EA] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run Selected
              </button>
              {running && !paused && (
                <button
                  type="button"
                  onClick={() => handleControl('PAUSE')}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#182230] border border-[#273342] text-xs text-[#F59E0B] cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </button>
              )}
              {running && paused && (
                <button
                  type="button"
                  onClick={() => handleControl('RESUME')}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#182230] border border-[#273342] text-xs text-[#22C55E] cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </button>
              )}
              {running && (
                <button
                  type="button"
                  onClick={() => handleControl('STOP')}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#EF4444] cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleSelfAudit}
              disabled={running}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#0D1118] hover:bg-[#182230] border border-[#273342] text-xs text-[#19C7D9] cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verify UWSAE Self-Audit Integrity
            </button>

            {selfAuditBanner && (
              <div className="bg-[#0D1118] border border-[#22C55E]/40 rounded-lg p-3 text-[11px] space-y-1">
                <div className="font-semibold text-[#22C55E]">
                  UWSAE Self-Audit Verified ({selfAuditBanner.auditRunId})
                </div>
                <div className="text-[#CBD5E1]">
                  Modules: {selfAuditBanner.uwsaeFilesDetected?.length} | Endpoints:{' '}
                  {selfAuditBanner.uwsaeEndpointsDetected?.length} | Score:{' '}
                  {selfAuditBanner.overallScore}/100
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-2 bg-[#121923] border border-[#273342] rounded-xl p-5 flex flex-col">
            <div className="flex items-center justify-between border-b border-[#273342] pb-3 mb-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#19C7D9]" />
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Execution Telemetry & Evidence Logs
                </h2>
              </div>
              {activeRun && (
                <span className="font-mono text-[11px] text-[#718096]">
                  State: {activeRun.controlState} • {activeRun.durationMs}ms
                </span>
              )}
            </div>
            <div className="flex-1 bg-[#080B10] border border-[#273342] rounded-lg p-4 font-mono text-xs space-y-2 max-h-[460px] overflow-y-auto">
              {(activeRun?.executionLogs || []).length === 0 ? (
                <div className="text-[#718096]">
                  Menunggu eksekusi audit. Klik &quot;Run Selected&quot; atau &quot;Run Full Audit&quot; untuk melihat log fase secara riil.
                </div>
              ) : (
                activeRun!.executionLogs.map((l, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <span className="text-[#718096] shrink-0">
                      {l.timestamp.slice(11, 19)}
                    </span>
                    <span
                      className={`shrink-0 font-semibold ${
                        l.level === 'PASS'
                          ? 'text-[#22C55E]'
                          : l.level === 'WARN'
                            ? 'text-[#F59E0B]'
                            : l.level === 'ERROR'
                              ? 'text-[#EF4444]'
                              : 'text-[#398BFF]'
                      }`}
                    >
                      [{l.phase}]
                    </span>
                    <span className="text-[#CBD5E1]">{l.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: REPOSITORY DISCOVERY & ARCHITECTURE MAP */}
      {subView === 'discovery' && discovery && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">Source Files / LOC</div>
              <div className="font-mono text-xl font-bold text-[#F1F5F9] mt-1 tabular-nums">
                {discovery.totalSourceFiles} <span className="text-xs text-[#718096]">({discovery.totalLoc.toLocaleString('id-ID')} LOC)</span>
              </div>
            </div>
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">Express Endpoints</div>
              <div className="font-mono text-xl font-bold text-[#19C7D9] mt-1 tabular-nums">
                {discovery.apiEndpoints.length}
              </div>
            </div>
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">PostgreSQL Tables</div>
              <div className="font-mono text-xl font-bold text-[#22C55E] mt-1 tabular-nums">
                {discovery.dbTables.length}
              </div>
            </div>
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">Cycles / Broken Imports</div>
              <div className="font-mono text-xl font-bold text-[#F59E0B] mt-1 tabular-nums">
                {discovery.circularDependencies.length} / {discovery.brokenRelativeImports.length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#398BFF]" />
                <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Detected Tech Stack & Module Dependency Nodes
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {discovery.frameworks.map((fw) => (
                  <span
                    key={fw}
                    className="px-2.5 py-1 rounded bg-[#0D1118] border border-[#273342] font-mono text-[11px] text-[#CBD5E1]"
                  >
                    {fw}
                  </span>
                ))}
              </div>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#273342] text-[10px] uppercase text-[#718096]">
                      <th className="py-2 text-left">Module</th>
                      <th className="py-2 text-left">Layer</th>
                      <th className="py-2 text-right">LOC</th>
                      <th className="py-2 text-right">In / Out</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1B2534]">
                    {discovery.graphNodes
                      .slice()
                      .sort((a, b) => b.loc - a.loc)
                      .map((n) => (
                        <tr key={n.id}>
                          <td className="py-1.5 font-mono text-[11px] text-[#F1F5F9]">{n.id}</td>
                          <td className="py-1.5 font-mono text-[10px] text-[#19C7D9]">{n.layer}</td>
                          <td className="py-1.5 text-right font-mono text-[#A5B1C2]">{n.loc}</td>
                          <td className="py-1.5 text-right font-mono text-[#718096]">
                            {n.importedByCount} / {n.importsCount}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#22C55E]" />
                <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  API Route Inventory & Environment Key Presence
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {discovery.envPresence.map((ev) => (
                  <div
                    key={ev.key}
                    className="px-3 py-2 rounded bg-[#0D1118] border border-[#273342] flex items-center justify-between text-[11px]"
                  >
                    <span className="font-mono text-[#F1F5F9]">{ev.key}</span>
                    <StatusTag status={ev.configuredInRuntime ? 'PASS' : 'WARNING'} />
                  </div>
                ))}
              </div>
              <div className="max-h-60 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#273342] text-[10px] uppercase text-[#718096]">
                      <th className="py-2 text-left">Method</th>
                      <th className="py-2 text-left">Endpoint Path</th>
                      <th className="py-2 text-left">Middleware</th>
                      <th className="py-2 text-right">Line</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1B2534]">
                    {discovery.apiEndpoints.map((ep, i) => (
                      <tr key={i}>
                        <td className="py-1.5 font-mono text-[10px] text-[#398BFF] font-bold">{ep.method}</td>
                        <td className="py-1.5 font-mono text-[11px] text-[#F1F5F9]">{ep.path}</td>
                        <td className="py-1.5 font-mono text-[10px] text-[#A5B1C2]">
                          {ep.hasAuthMiddleware ? 'requireAuth' : 'public'}
                        </td>
                        <td className="py-1.5 text-right font-mono text-[10px] text-[#718096]">L{ep.line}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: FINDINGS & VULNERABILITY CENTER */}
      {subView === 'findings' && activeRun && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Findings, Root Cause & Strategic Remediation Center
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari temuan, file, atau akar masalah..."
                className="bg-[#0D1118] border border-[#273342] rounded-lg px-3 py-1.5 text-xs text-[#F1F5F9] w-60"
              />
              <select
                value={sevFilter}
                onChange={(e) => setSevFilter(e.target.value as any)}
                className="bg-[#0D1118] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
              >
                <option value="ALL">All Severities</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
              <select
                value={dimFilter}
                onChange={(e) => setDimFilter(e.target.value as any)}
                className="bg-[#0D1118] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
              >
                <option value="ALL">All Dimensions</option>
                {ALL_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredFindings.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#22C55E] bg-[#0D1118] border border-[#273342] rounded-lg">
              Tidak ada temuan terbuka untuk filter aktif.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFindings.map((f) => {
                const open = expandedFindingId === f.id;
                return (
                  <div key={f.id} className="bg-[#0D1118] border border-[#273342] rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedFindingId(open ? null : f.id)}
                      className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#182230]/50 cursor-pointer"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusTag status={f.severity} />
                          <span className="font-mono text-[11px] text-[#19C7D9]">{f.id}</span>
                          <span className="font-mono text-[11px] text-[#A5B1C2]">
                            Risk {f.riskScore}/25 ({f.riskLevel})
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#F1F5F9]">{f.title}</div>
                        <div className="text-[11px] font-mono text-[#718096]">{f.location}</div>
                      </div>
                      <span className="text-xs text-[#398BFF] shrink-0">
                        {open ? 'Sembunyikan Detail' : 'Root Cause & Solusi'}
                      </span>
                    </button>

                    {open && (
                      <div className="px-4 pb-4 pt-2 border-t border-[#273342] space-y-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#F59E0B] mb-1">Root Cause Analysis</div>
                          <p className="text-[#CBD5E1]">{f.rootCause}</p>
                          <div className="mt-1.5 p-2 rounded bg-[#080B10] border border-[#273342] font-mono text-[11px] text-[#A5B1C2]">
                            {f.technicalEvidence}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-3 rounded bg-[#121923] border border-[#273342] space-y-1">
                            <div className="font-semibold text-[#19C7D9]">Analisis Dampak (L={f.likelihood}, I={f.impact})</div>
                            <div><strong>User:</strong> {f.impactAnalysis.userImpact}</div>
                            <div><strong>Business:</strong> {f.impactAnalysis.businessImpact}</div>
                            <div><strong>Security:</strong> {f.impactAnalysis.securityImpact}</div>
                          </div>
                          <div className="p-3 rounded bg-[#121923] border border-[#273342] space-y-1">
                            <div className="font-semibold text-[#22C55E]">Strategi Perbaikan (Effort: {f.effort})</div>
                            <div><strong>Quick Fix:</strong> {f.recommendations.quickFix}</div>
                            <div><strong>Standard Fix:</strong> {f.recommendations.standardFix}</div>
                            <div><strong>Structural:</strong> {f.recommendations.structuralRefactoring}</div>
                            <div><strong>Long-Term:</strong> {f.recommendations.longTermImprovement}</div>
                            <div><strong>Validation:</strong> {f.validationMethod}</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 5: PERFORMANCE OBSERVATORY */}
      {subView === 'performance' && activeRun && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">PostgreSQL SELECT 1</div>
              <div className="font-mono text-2xl font-bold text-[#22C55E] mt-1 tabular-nums">
                {activeRun.performance.dbQueryLatencyMs}ms
              </div>
            </div>
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">Node RSS / Heap</div>
              <div className="font-mono text-2xl font-bold text-[#19C7D9] mt-1 tabular-nums">
                {activeRun.performance.serverMemoryMb.rssMb} / {activeRun.performance.serverMemoryMb.heapUsedMb}MB
              </div>
            </div>
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">Browser FCP / TTFB</div>
              <div className="font-mono text-2xl font-bold text-[#398BFF] mt-1 tabular-nums">
                {activeRun.performance.clientVitals?.navigationMetrics.fcpMs ?? 'N/A'} /{' '}
                {activeRun.performance.clientVitals?.navigationMetrics.ttfbMs ?? 'N/A'}ms
              </div>
            </div>
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
              <div className="text-[11px] uppercase text-[#718096]">SPA Transfer Size</div>
              <div className="font-mono text-2xl font-bold text-[#F1F5F9] mt-1 tabular-nums">
                {activeRun.performance.clientVitals?.navigationMetrics.totalTransferKb ?? 'N/A'} KB
              </div>
            </div>
          </div>

          <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#A5B1C2] mb-2">
              Real Endpoint Latency Percentiles (P50 / P95 / P99) & Throughput ({activeRun.performance.concurrencyTested} Concurrent Workers)
            </h3>
            <EChartBox
              option={perfLatencyOption}
              height={320}
              hasData={activeRun.performance.benchmarks.length > 0}
              exportFileName="uwsae_perf_percentiles"
            />
          </div>

          <div className="bg-[#121923] border border-[#273342] rounded-xl p-4 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#273342] text-[10px] uppercase text-[#718096]">
                  <th className="py-2 text-left">Endpoint</th>
                  <th className="py-2 text-right">Workers</th>
                  <th className="py-2 text-right">Req</th>
                  <th className="py-2 text-right">Avg ms</th>
                  <th className="py-2 text-right">P50 ms</th>
                  <th className="py-2 text-right">P95 ms</th>
                  <th className="py-2 text-right">P99 ms</th>
                  <th className="py-2 text-right">RPS</th>
                  <th className="py-2 text-right">Err %</th>
                  <th className="py-2 text-right">Payload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2534] font-mono tabular-nums">
                {activeRun.performance.benchmarks.map((b) => (
                  <tr key={b.endpoint}>
                    <td className="py-2 text-[#F1F5F9]">{b.endpoint}</td>
                    <td className="py-2 text-right text-[#A5B1C2]">{b.concurrency}</td>
                    <td className="py-2 text-right text-[#A5B1C2]">{b.totalRequests}</td>
                    <td className="py-2 text-right text-[#F1F5F9]">{b.avgMs}</td>
                    <td className="py-2 text-right text-[#398BFF]">{b.p50Ms}</td>
                    <td className="py-2 text-right text-[#F59E0B]">{b.p95Ms}</td>
                    <td className="py-2 text-right text-[#EF4444]">{b.p99Ms}</td>
                    <td className="py-2 text-right text-[#19C7D9]">{b.rps}/s</td>
                    <td className="py-2 text-right text-[#22C55E]">{b.errorRatePct}%</td>
                    <td className="py-2 text-right text-[#718096]">{(b.avgPayloadBytes / 1024).toFixed(1)}KB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 6: ACCESSIBILITY & COMPATIBILITY MATRIX */}
      {subView === 'compatibility' && activeRun && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              WCAG 2.2 AA Live DOM Inspection
            </h3>
            {activeRun.performance.clientVitals ? (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">Interactive Elements</div>
                  <div className="font-mono text-lg font-bold text-[#F1F5F9] mt-0.5">
                    {activeRun.performance.clientVitals.accessibilityDomScan.totalInteractiveElements}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">Unlabeled Controls</div>
                  <div className="font-mono text-lg font-bold text-[#F59E0B] mt-0.5">
                    {activeRun.performance.clientVitals.accessibilityDomScan.missingAriaOrTextButtons +
                      activeRun.performance.clientVitals.accessibilityDomScan.inputsWithoutLabels}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">Duplicate IDs / Missing Alt</div>
                  <div className="font-mono text-lg font-bold text-[#22C55E] mt-0.5">
                    {activeRun.performance.clientVitals.accessibilityDomScan.duplicateIdsCount} /{' '}
                    {activeRun.performance.clientVitals.accessibilityDomScan.imagesWithoutAlt}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">Low Contrast Samples</div>
                  <div className="font-mono text-lg font-bold text-[#19C7D9] mt-0.5">
                    {activeRun.performance.clientVitals.accessibilityDomScan.lowContrastSamplesCount} /{' '}
                    {activeRun.performance.clientVitals.accessibilityDomScan.contrastSamplesChecked}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#A5B1C2]">
                Telemetry DOM browser tidak dilampirkan pada run ini. Jalankan audit dari UI untuk hasil WCAG DOM riil.
              </div>
            )}
          </div>

          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Viewport & Cross-Browser Compatibility Matrix
            </h3>
            <div className="space-y-2">
              {(activeRun.performance.clientVitals?.responsiveDomScan.viewportMatrix || []).map((vp, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded bg-[#0D1118] border border-[#273342] flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#F1F5F9]">{vp.label}</div>
                    <div className="text-[11px] text-[#718096]">{vp.note}</div>
                  </div>
                  <StatusTag status={vp.status} />
                </div>
              ))}
              <div className="p-3 rounded bg-[#0D1118] border border-[#273342] flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[#F1F5F9]">Firefox / Safari / Screen Reader Manual</div>
                  <div className="text-[11px] text-[#718096]">
                    Tidak ada binary Playwright/WebKit di runtime container — ditandai jujur NOT_TESTED.
                  </div>
                </div>
                <StatusTag status="NOT_TESTED" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 7: 18-SECTION REPORT & EXPORT */}
      {subView === 'reports18' && activeRun && (
        <div className="space-y-4">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Enterprise 18-Section Audit Report & Export Center
              </h2>
              <p className="text-xs text-[#718096]">
                Run {activeRun.runId} • Semua data hasil pengujian otomatis riil tanpa modifikasi manual.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportUwsaeJsonReport(activeRun)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#182230] hover:bg-[#273342] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#398BFF]" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => exportUwsaeCsvFindings(activeRun)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#182230] hover:bg-[#273342] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#22C55E]" />
                Export CSV Matrix
              </button>
              <button
                type="button"
                onClick={() => exportUwsaeHtmlReport(activeRun)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#182230] hover:bg-[#273342] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#19C7D9]" />
                Export HTML Report
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#398BFF] hover:bg-[#2B78EA] text-xs font-medium text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeRun.sections18.map((sec) => (
              <div key={sec.sectionNumber} className="bg-[#121923] border border-[#273342] rounded-xl p-4 space-y-2">
                <h3 className="font-display text-xs font-bold text-[#19C7D9]">{sec.title}</h3>
                <pre className="whitespace-pre-wrap font-sans text-xs text-[#CBD5E1] leading-relaxed">
                  {sec.content}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 8: AUDIT HISTORY & BEFORE/AFTER DIFF */}
      {subView === 'history' && (
        <div className="space-y-5">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#A5B1C2] mb-2">
              Tren Skor Kesehatan Sistem Antar Sesi Audit (PostgreSQL Persisted)
            </h3>
            <EChartBox
              option={historyTrendOption}
              height={240}
              hasData={history.length > 0}
              exportFileName="uwsae_score_history"
            />
          </div>

          {activeRun?.diffFromPrevious && (
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Before vs After Comparison ({activeRun.diffFromPrevious.previousRunId} → {activeRun.runId})
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">Overall Score Delta</div>
                  <div
                    className={`font-mono text-xl font-bold mt-1 ${
                      activeRun.diffFromPrevious.overallScoreDelta >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                    }`}
                  >
                    {activeRun.diffFromPrevious.overallScoreDelta >= 0 ? '+' : ''}
                    {activeRun.diffFromPrevious.overallScoreDelta}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">Resolved Findings</div>
                  <div className="font-mono text-xl font-bold text-[#22C55E] mt-1">
                    {activeRun.diffFromPrevious.resolvedFindingTitles.length}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">New Regressions</div>
                  <div className="font-mono text-xl font-bold text-[#EF4444] mt-1">
                    {activeRun.diffFromPrevious.newFindingTitles.length}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#0D1118] border border-[#273342]">
                  <div className="text-[#718096]">Persisting Issues</div>
                  <div className="font-mono text-xl font-bold text-[#F59E0B] mt-1">
                    {activeRun.diffFromPrevious.persistingFindingTitles.length}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="bg-[#121923] border border-[#273342] rounded-xl p-4 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#273342] text-[10px] uppercase text-[#718096]">
                  <th className="py-2 text-left">Run ID</th>
                  <th className="py-2 text-left">Executed At</th>
                  <th className="py-2 text-left">Type / Env</th>
                  <th className="py-2 text-right">Score</th>
                  <th className="py-2 text-right">Coverage</th>
                  <th className="py-2 text-left">Gate</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2534]">
                {history.map((r) => (
                  <tr
                    key={r.runId}
                    className={r.runId === activeRun?.runId ? 'bg-[#182230]/70' : ''}
                  >
                    <td className="py-2 font-mono text-[#19C7D9]">{r.runId}</td>
                    <td className="py-2 font-mono text-[11px] text-[#A5B1C2]">
                      {new Date(r.executedAt).toLocaleString('id-ID')}
                    </td>
                    <td className="py-2 text-[#CBD5E1]">
                      {r.triggerType} ({r.environment})
                    </td>
                    <td className="py-2 text-right font-mono font-bold text-[#F1F5F9]">
                      {r.overallScore}/100
                    </td>
                    <td className="py-2 text-right font-mono text-[#A5B1C2]">{r.testCoveragePct}%</td>
                    <td className="py-2"><StatusTag status={r.productionGate} /></td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRunId(r.runId);
                          setSubView('overview');
                        }}
                        className="text-xs text-[#398BFF] hover:underline cursor-pointer"
                      >
                        Inspect Run
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
