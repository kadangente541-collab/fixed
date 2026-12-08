import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthGate.tsx';
import { formatCompactIDR } from '../lib/format.ts';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Square,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';

type SubPanel = 'GENERATOR' | 'VALIDATION' | 'TESTS' | 'IMPORT';

const PRESET_RECORD_SIZES = [1000, 5000, 10000, 50000, 100000, 500000, 1000000];

export function SyntheticControlCenter({
  onSwitchToCompany,
  onRefreshWorkspace,
}: {
  onSwitchToCompany: (holdingCompanyId: string, navigateToTab?: string) => Promise<void>;
  onRefreshWorkspace: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [subPanel, setSubPanel] = useState<SubPanel>('GENERATOR');
  const [overview, setOverview] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Generation Configuration
  const [datasetName, setDatasetName] = useState('');
  const [domain, setDomain] = useState('ENTERPRISE_MIXED');
  const [moduleScope, setModuleScope] = useState('FULL_SUITE');
  const [scenario, setScenario] = useState('BASE_CASE');
  const [targetRecords, setTargetRecords] = useState<number>(1000);
  const [seed, setSeed] = useState<number>(202601);
  const [dateStart, setDateStart] = useState('2025-01-01');
  const [dateEnd, setDateEnd] = useState('2026-12-31');
  const [frequency, setFrequency] = useState('MONTHLY');
  const [storageMode, setStorageMode] = useState<'AUTO' | 'POSTGRES_FULL' | 'HYBRID_STREAM'>('AUTO');
  const [showAdvancedSliders, setShowAdvancedSliders] = useState(false);

  // Scenario Parameter Overrides
  const [capexMult, setCapexMult] = useState<number>(1.0);
  const [costSigma, setCostSigma] = useState<number>(0.72);
  const [impProb, setImpProb] = useState<number>(0.04);
  const [ibrBase, setIbrBase] = useState<number>(8.8);

  // Active Run Polling
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeRunStatus, setActiveRunStatus] = useState<any | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  // Selected Validation Report
  const [selectedDatasetId, setSelectedDatasetId] = useState<string | null>(null);
  const [validationReport, setValidationReport] = useState<any | null>(null);
  const [validatingId, setValidatingId] = useState<string | null>(null);

  // Tests 1-15 Runner
  const [runningTests, setRunningTests] = useState(false);
  const [include100kDb, setInclude100kDb] = useState(false);
  const [testSuiteResult, setTestSuiteResult] = useState<any | null>(null);

  // Import Form
  const [importName, setImportName] = useState('Imported Synthetic Portfolio');
  const [importText, setImportText] = useState(
    'assetName,acquisitionCost,usefulLifeMonths,acquisitionDate,department,method\nCNC Machining Center Syn-01,850000000,96,2026-02-01,Plant Operations,STRAIGHT_LINE\nFleet Prime Mover Syn-02,1250000000,84,2026-03-15,Logistics,UNITS_OF_PRODUCTION\nMRI 3T Synthetic Unit,18500000000,120,2026-04-10,Radiology,COMPONENT_BASED'
  );
  const [importing, setImporting] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiFetch('/api/synthetic/overview');
      setOverview(data);
      const runningRun = (data.runs || []).find(
        (r: any) => r.status === 'RUNNING' || r.status === 'PAUSED'
      );
      if (runningRun && !activeRunId) {
        setActiveRunId(runningRun.id);
        setActiveRunStatus(runningRun);
      }
      if (!selectedDatasetId && data.datasets?.length > 0) {
        setSelectedDatasetId(data.datasets[0].id);
        setValidationReport(data.datasets[0].validationJson || null);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load synthetic control center.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, activeRunId, selectedDatasetId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Sync scenario slider defaults when scenario preset changes
  useEffect(() => {
    const preset = (overview?.scenarios || []).find((s: any) => s.scenario === scenario);
    if (preset) {
      setCapexMult(preset.capexGrowthMultiplier);
      setCostSigma(preset.costSkewSigma);
      setImpProb(preset.impairmentProbability);
      setIbrBase(preset.leaseIbrAnnualBasePct);
    }
  }, [scenario, overview]);

  // Poll active background run progress
  useEffect(() => {
    if (!activeRunId) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiFetch(`/api/synthetic/jobs/${activeRunId}/status`);
        if (cancelled) return;
        setActiveRunStatus(res.run);
        if (['COMPLETED', 'CANCELLED', 'FAILED'].includes(res.run?.status)) {
          setActiveRunId(null);
          if (res.dataset) {
            setSelectedDatasetId(res.dataset.id);
            setValidationReport(res.dataset.validationJson || null);
          }
          await Promise.all([loadOverview(), onRefreshWorkspace()]);
          return;
        }
      } catch {
        // ignore transient poll errors
      }
      if (!cancelled) {
        pollTimerRef.current = window.setTimeout(poll, 700);
      }
    };
    poll();
    return () => {
      cancelled = true;
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, [activeRunId, apiFetch, loadOverview, onRefreshWorkspace]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch('/api/synthetic/generate', {
        method: 'POST',
        body: JSON.stringify({
          name: datasetName.trim() || undefined,
          industryDomain: domain,
          moduleScope,
          scenario,
          seed: Number(seed) || 202601,
          targetRecords: Number(targetRecords) || 1000,
          dateStart,
          dateEnd,
          frequency,
          storageMode,
          scenarioOverrides: showAdvancedSliders
            ? {
                capexGrowthMultiplier: capexMult,
                costSkewSigma: costSigma,
                impairmentProbability: impProb,
                leaseIbrAnnualBasePct: ibrBase,
              }
            : undefined,
        }),
      });
      setActiveRunId(res.run.id);
      setActiveRunStatus(res.run);
      setNotice(`Started background synthetic job ${res.dataset.datasetCode} (${targetRecords.toLocaleString()} target records).`);
      await loadOverview();
    } catch (err: any) {
      setError(err.message || 'Failed to start synthetic generation.');
    }
  };

  const handleJobControl = async (action: 'PAUSE' | 'RESUME' | 'CANCEL') => {
    if (!activeRunId) return;
    setError(null);
    try {
      await apiFetch(`/api/synthetic/jobs/${activeRunId}/control`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const res = await apiFetch(`/api/synthetic/jobs/${activeRunId}/status`);
      setActiveRunStatus(res.run);
    } catch (err: any) {
      setError(err.message || `Failed to ${action.toLowerCase()} job.`);
    }
  };

  const handleRegenerate = async (ds: any) => {
    setError(null);
    try {
      const res = await apiFetch(`/api/synthetic/datasets/${ds.id}/regenerate`, {
        method: 'POST',
        body: JSON.stringify({ seed: ds.seed, scenario: ds.scenario, targetRecords: ds.targetRecords }),
      });
      setActiveRunId(res.run.id);
      setActiveRunStatus(res.run);
      setNotice(`Regenerating ${ds.datasetCode} (v${ds.version + 1}) with seed ${ds.seed}...`);
    } catch (err: any) {
      setError(err.message || 'Regeneration failed.');
    }
  };

  const handleAppend = async (ds: any) => {
    setError(null);
    try {
      const res = await apiFetch(`/api/synthetic/datasets/${ds.id}/append`, {
        method: 'POST',
        body: JSON.stringify({ additionalRecords: 1000 }),
      });
      setActiveRunId(res.run.id);
      setActiveRunStatus(res.run);
      setNotice(`Appending +1,000 incremental synthetic records to ${ds.datasetCode}...`);
    } catch (err: any) {
      setError(err.message || 'Append failed.');
    }
  };

  const handleValidate = async (datasetId: string) => {
    setValidatingId(datasetId);
    setError(null);
    try {
      const report = await apiFetch(`/api/synthetic/datasets/${datasetId}/validate`, {
        method: 'POST',
      });
      setSelectedDatasetId(datasetId);
      setValidationReport(report);
      setSubPanel('VALIDATION');
      await loadOverview();
    } catch (err: any) {
      setError(err.message || 'Validation failed.');
    } finally {
      setValidatingId(null);
    }
  };

  const handleDeleteDataset = async (ds: any) => {
    setError(null);
    try {
      await apiFetch(`/api/synthetic/datasets/${ds.id}`, { method: 'DELETE' });
      if (selectedDatasetId === ds.id) {
        setSelectedDatasetId(null);
        setValidationReport(null);
      }
      setNotice(`Deleted synthetic dataset ${ds.datasetCode} safely without touching real data.`);
      await Promise.all([loadOverview(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || 'Delete failed.');
    }
  };

  const handleResetAllSynthetic = async () => {
    setError(null);
    try {
      const res = await apiFetch('/api/synthetic/reset-all', { method: 'POST' });
      setConfirmResetAll(false);
      setSelectedDatasetId(null);
      setValidationReport(null);
      setNotice(
        `Reset complete: cleared ${res.deletedDatasets} synthetic datasets & ${res.deletedAssets} synthetic assets. Real production workspaces remained 100% untouched.`
      );
      await Promise.all([loadOverview(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || 'Reset failed.');
    }
  };

  const handleRunTests = async () => {
    setRunningTests(true);
    setError(null);
    try {
      const res = await apiFetch('/api/synthetic/tests/run', {
        method: 'POST',
        body: JSON.stringify({ include100kDbTest: include100kDb }),
      });
      setTestSuiteResult(res);
      await Promise.all([loadOverview(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || 'Test suite execution failed.');
    } finally {
      setRunningTests(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    setError(null);
    try {
      let records: any[] = [];
      const trimmed = importText.trim();
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed);
        records = Array.isArray(parsed) ? parsed : parsed.assets || parsed.records || [];
      } else {
        const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0 && !l.startsWith('#'));
        const headers = lines[0].split(',').map((h) => h.trim());
        for (let i = 1; i < lines.length; i += 1) {
          const cols = lines[i].split(',').map((c) => c.trim());
          const row: Record<string, any> = {};
          headers.forEach((h, idx) => {
            row[h] = cols[idx];
          });
          records.push({
            assetName: row.assetName || `Imported Asset #${i}`,
            acquisitionCost: Number(row.acquisitionCost || 25000000),
            usefulLifeMonths: Number(row.usefulLifeMonths || 60),
            acquisitionDate: row.acquisitionDate || '2026-01-15',
            department: row.department || 'Operations',
            method: row.method || 'STRAIGHT_LINE',
          });
        }
      }

      if (records.length === 0) throw new Error('No valid records parsed from CSV/JSON input.');

      const res = await apiFetch('/api/synthetic/import', {
        method: 'POST',
        body: JSON.stringify({
          name: importName.trim() || 'Imported Synthetic Set',
          domain,
          scenario,
          records,
        }),
      });
      setSelectedDatasetId(res.dataset.id);
      setValidationReport(res.report);
      setNotice(`Imported ${records.length} synthetic records into isolated org ${res.dataset.datasetCode}.`);
      setSubPanel('GENERATOR');
      await Promise.all([loadOverview(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleExport = (datasetId: string, format: 'csv' | 'json' | 'excel') => {
    const link = document.createElement('a');
    link.href = `/api/synthetic/datasets/${datasetId}/export?format=${format}`;
    link.download = `synthetic_${datasetId}.${format === 'excel' ? 'xls' : format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const datasets: any[] = overview?.datasets || [];
  const totalGenerated = useMemo(
    () => datasets.reduce((s, d) => s + Number(d.generatedRecords || 0), 0),
    [datasets]
  );
  const completedRuns = (overview?.runs || []).filter((r: any) => r.status === 'COMPLETED');
  const avgRps = completedRuns.length
    ? Math.round(
        completedRuns.reduce((s: number, r: any) => s + parseFloat(r.recordsPerSec || '0'), 0) /
          completedRuns.length
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Mandatory Non-Production Synthetic Watermark Banner */}
      <div className="bg-amber-950/35 border border-amber-600/45 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
          <div>
            <p className="text-xs font-bold tracking-wider uppercase text-amber-300">
              SYNTHETIC DATA — NOT REAL BUSINESS DATA
            </p>
            <p className="text-[11px] text-amber-200/80">
              All synthetic datasets run inside isolated <span className="font-mono-num">SYN-*</span> organizations. Resetting or deleting simulations never alters your real company records (<span className="font-mono-num">ORG-*</span>).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!confirmResetAll ? (
            <button
              type="button"
              onClick={() => setConfirmResetAll(true)}
              disabled={datasets.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/60 disabled:opacity-40 border border-red-800/50 text-red-200 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Synthetic</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-red-950/90 border border-red-700 rounded-lg px-3 py-1.5 text-xs">
              <span className="text-red-200">Clear all SYN-* only?</span>
              <button
                type="button"
                onClick={handleResetAllSynthetic}
                className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white font-medium cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetAll(false)}
                className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Overview KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
          <p className="text-[11px] text-[#718096]">Active Synthetic Datasets</p>
          <p className="font-mono-num text-xl font-semibold text-[#F1F5F9] mt-1">{datasets.length}</p>
          <p className="text-[11px] text-[#A5B1C2] mt-1">Isolated SYN-* Environments</p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
          <p className="text-[11px] text-[#718096]">Total Synthetic Records</p>
          <p className="font-mono-num text-xl font-semibold text-[#F1F5F9] mt-1">
            {totalGenerated.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-[#A5B1C2] mt-1">Across relational + streamed cohorts</p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
          <p className="text-[11px] text-[#718096]">Avg Throughput Speed</p>
          <p className="font-mono-num text-xl font-semibold text-emerald-400 mt-1">
            {avgRps.toLocaleString('id-ID')} rec/s
          </p>
          <p className="text-[11px] text-[#A5B1C2] mt-1">Chunked Cloud SQL batch pipeline</p>
        </div>
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
          <p className="text-[11px] text-[#718096]">5-Layer Validation Pass Rate</p>
          <p className="font-mono-num text-xl font-semibold text-blue-400 mt-1">
            {datasets.length
              ? `${datasets.filter((d) => d.validationJson?.overallPassed).length}/${datasets.length}`
              : 'Ready'}
          </p>
          <p className="text-[11px] text-[#A5B1C2] mt-1">PK · FK · Dr=Cr · Temporal · Sync</p>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#273342] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'GENERATOR', label: 'Generator & Datasets', icon: Database },
              { id: 'VALIDATION', label: '5-Layer Validation & Stats', icon: CheckCircle2 },
              { id: 'TESTS', label: '15 Automated Tests & Stress', icon: FlaskConical },
              { id: 'IMPORT', label: 'Import Synthetic CSV/JSON', icon: Upload },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subPanel === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubPanel(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#398BFF] text-white'
                    : 'bg-[#121923] border border-[#273342] text-[#A5B1C2] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121923] border border-[#273342] text-xs text-slate-300 hover:text-white cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-xl p-4 text-xs text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-950/40 border border-emerald-700/50 rounded-xl p-4 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {/* Live Background Job Progress Bar */}
      {activeRunStatus && ['RUNNING', 'PAUSED'].includes(activeRunStatus.status) && (
        <div className="bg-[#121923] border border-blue-700/60 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white">
                Background Generation Job: {activeRunStatus.status} · {activeRunStatus.scenario}
              </p>
              <p className="font-mono-num text-[11px] text-slate-300 mt-0.5">
                {Number(activeRunStatus.processedRecords || 0).toLocaleString('id-ID')} /{' '}
                {Number(activeRunStatus.targetRecords || 0).toLocaleString('id-ID')} records ({activeRunStatus.progressPct}%) ·{' '}
                {activeRunStatus.recordsPerSec} rec/sec · Heap {activeRunStatus.peakMemoryMb} MB
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeRunStatus.status === 'RUNNING' ? (
                <button
                  type="button"
                  onClick={() => handleJobControl('PAUSE')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleJobControl('RESUME')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleJobControl('CANCEL')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${Math.min(100, parseFloat(activeRunStatus.progressPct || '0'))}%` }}
            />
          </div>
        </div>
      )}

      {/* PANEL 1: GENERATOR & MANAGED DATASETS */}
      {subPanel === 'GENERATOR' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerate}
            className="bg-[#121923] border border-[#273342] rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Universal Enterprise Synthetic Data Configurator
                </h2>
                <p className="text-xs text-[#718096]">
                  Generate statistically realistic, seeded, relationally consistent records (1,000 to 1,000,000+) across Valora Ledger&apos;s PostgreSQL schema.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvancedSliders((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-[#273342] text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{showAdvancedSliders ? 'Hide Distribution Sliders' : 'Scenario Sliders'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">Dataset Name (Optional)</label>
                <input
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  placeholder="Auto-generated by Domain & Seed"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">Industry Domain</label>
                <select
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {(overview?.domainCatalog || []).map((d: any) => (
                    <option key={d.code} value={d.code}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">Simulation Scenario</label>
                <select
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {(overview?.scenarios || []).map((s: any) => (
                    <option key={s.scenario} value={s.scenario}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">Module Scope</label>
                <select
                  value={moduleScope}
                  onChange={(e) => setModuleScope(e.target.value)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="FULL_SUITE">Full Suite (Assets + Leases + Ops + GL)</option>
                  <option value="ASSET_LEDGER">Asset Register &amp; Triple-Book Depr</option>
                  <option value="LEASE_PSAK116">PSAK 116 / IFRS 16 Lease Engine</option>
                  <option value="LIFECYCLE_OPS">Maintenance, QR Audit &amp; Valuation</option>
                  <option value="CAPEX_GL">CAPEX Budgets &amp; GL Journals</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">Start Date</label>
                <input
                  type="date"
                  value={dateStart}
                  onChange={(e) => setDateStart(e.target.value)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">End Date</label>
                <input
                  type="date"
                  value={dateEnd}
                  onChange={(e) => setDateEnd(e.target.value)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">Time Granularity</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                  <option value="QUARTERLY">Quarterly</option>
                  <option value="YEARLY">Yearly</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#A5B1C2] mb-1">Deterministic Seed</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value))}
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 font-mono-num text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setSeed(Math.floor(100000 + Math.random() * 899999))}
                    className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer shrink-0"
                  >
                    Random
                  </button>
                </div>
              </div>
            </div>

            {/* Dataset Size Selector */}
            <div className="pt-3 border-t border-[#273342] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <span className="text-[11px] text-[#A5B1C2] block">
                  Target Dataset Volume (Relational Rows Across Tables)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PRESET_RECORD_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setTargetRecords(sz)}
                      className={`px-3 py-1.5 rounded-lg font-mono-num text-xs cursor-pointer transition-colors ${
                        targetRecords === sz
                          ? 'bg-[#398BFF] text-white font-semibold'
                          : 'bg-[#080B10] border border-[#273342] text-slate-300 hover:text-white'
                      }`}
                    >
                      {sz >= 1000000 ? '1,000,000+' : sz.toLocaleString('en-US')}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={100}
                    max={2000000}
                    value={targetRecords}
                    onChange={(e) => setTargetRecords(Number(e.target.value))}
                    className="w-28 bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 font-mono-num text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] text-[#A5B1C2] block">Storage Execution Strategy</span>
                <select
                  value={storageMode}
                  onChange={(e) => setStorageMode(e.target.value as any)}
                  className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-1.5 text-xs text-white"
                >
                  <option value="AUTO">Auto (Full DB &le;150K, Hybrid Stream &gt;150K)</option>
                  <option value="POSTGRES_FULL">Full Cloud SQL Relational Materialization</option>
                  <option value="HYBRID_STREAM">Hybrid Stream (25K DB Cohort + Full Virtual Invariants)</option>
                </select>
              </div>
            </div>

            {showAdvancedSliders && (
              <div className="pt-4 border-t border-[#273342] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>CAPEX Multiplier</span>
                    <span className="font-mono-num">{capexMult.toFixed(2)}x</span>
                  </label>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.05}
                    value={capexMult}
                    onChange={(e) => setCapexMult(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Log-Normal Skew Sigma</span>
                    <span className="font-mono-num">{costSigma.toFixed(2)}</span>
                  </label>
                  <input
                    type="range"
                    min={0.2}
                    max={1.4}
                    step={0.05}
                    value={costSigma}
                    onChange={(e) => setCostSigma(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>PSAK 48 Impairment Prob</span>
                    <span className="font-mono-num">{(impProb * 100).toFixed(1)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={0.4}
                    step={0.01}
                    value={impProb}
                    onChange={(e) => setImpProb(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Lease Base IBR (%)</span>
                    <span className="font-mono-num">{ibrBase.toFixed(1)}%</span>
                  </label>
                  <input
                    type="range"
                    min={4}
                    max={16}
                    step={0.2}
                    value={ibrBase}
                    onChange={(e) => setIbrBase(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#273342] flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[#718096]">
                Statistical Engine: Mulberry32 Seeded PRNG · Log-Normal Cost · Beta Utilization · Weibull Life · Poisson Maintenance · Zipf Concentration
              </p>
              <button
                type="submit"
                disabled={Boolean(activeRunId)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#398BFF] hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Generate Synthetic Data ({targetRecords.toLocaleString('en-US')} Rec)</span>
              </button>
            </div>
          </form>

          {/* Managed Synthetic Datasets Table */}
          <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#273342] flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Synthetic Dataset Registry &amp; Version History
                </h3>
                <p className="text-[11px] text-[#718096]">
                  Open any dataset in the Executive Dashboard, validate 5 integrity layers, regenerate/append, or export to CSV/JSON/Excel.
                </p>
              </div>
            </div>

            {datasets.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#718096]">
                No synthetic datasets generated yet. Configure parameters above and click Generate Synthetic Data.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#080B10] text-[#718096] border-b border-[#273342]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Dataset</th>
                      <th className="py-3 px-4 font-medium">Domain &amp; Scenario</th>
                      <th className="py-3 px-4 font-medium">Seed / Ver</th>
                      <th className="py-3 px-4 font-medium text-right">Records</th>
                      <th className="py-3 px-4 font-medium text-right">Gross Cap Value</th>
                      <th className="py-3 px-4 font-medium">5-Layer Audit</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#273342]/70">
                    {datasets.map((ds) => {
                      const stats = ds.statsJson || {};
                      const val = ds.validationJson;
                      return (
                        <tr key={ds.id} className="hover:bg-[#182230]/50">
                          <td className="py-3 px-4">
                            <p className="font-medium text-white">{ds.name}</p>
                            <p className="font-mono-num text-[11px] text-blue-400">
                              {ds.datasetCode} · {ds.status}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-slate-300">
                            <p>{ds.industryDomain}</p>
                            <p className="text-[11px] text-[#718096]">{ds.scenario}</p>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-300">
                            #{ds.seed} · v{ds.version}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-right text-white">
                            {Number(ds.generatedRecords || 0).toLocaleString('id-ID')}
                            {stats.materializedDbRows &&
                            stats.materializedDbRows !== ds.generatedRecords ? (
                              <span className="block text-[10px] text-[#718096]">
                                DB: {Number(stats.materializedDbRows).toLocaleString('id-ID')}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-right text-emerald-400">
                            {formatCompactIDR(stats.totalAcquisitionCost || 0)}
                          </td>
                          <td className="py-3 px-4">
                            {val ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDatasetId(ds.id);
                                  setValidationReport(val);
                                  setSubPanel('VALIDATION');
                                }}
                                className={`text-xs font-medium cursor-pointer underline ${
                                  val.overallPassed ? 'text-emerald-400' : 'text-red-400'
                                }`}
                              >
                                {val.overallPassed ? '5/5 PASS' : 'CHECK FAIL'}
                              </button>
                            ) : (
                              <span className="text-[#718096]">Pending</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {ds.holdingCompanyId && (
                                <button
                                  type="button"
                                  onClick={() => onSwitchToCompany(ds.holdingCompanyId, 'dashboard')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium cursor-pointer"
                                  title="Open synthetic org inside Executive Dashboard"
                                >
                                  <span>Dashboard</span>
                                  <ArrowUpRight className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={validatingId === ds.id}
                                onClick={() => handleValidate(ds.id)}
                                className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                              >
                                Validate
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerate(ds)}
                                className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                                title="Regenerate with same seed"
                              >
                                Regen
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAppend(ds)}
                                className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                                title="Append +1,000 incremental records"
                              >
                                <Plus className="w-3 h-3 inline" />1K
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExport(ds.id, 'csv')}
                                className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 text-[11px] cursor-pointer"
                                title="Export CSV"
                              >
                                CSV
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExport(ds.id, 'json')}
                                className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 text-[11px] cursor-pointer"
                                title="Export JSON"
                              >
                                JSON
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExport(ds.id, 'excel')}
                                className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[11px] cursor-pointer"
                                title="Export Excel Workbook"
                              >
                                <FileSpreadsheet className="w-3 h-3 inline mr-0.5" />
                                XLS
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDataset(ds)}
                                className="px-2 py-1.5 rounded bg-red-950/60 hover:bg-red-900/60 text-red-300 text-[11px] cursor-pointer"
                                title="Delete synthetic dataset only"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL 2: 5-LAYER VALIDATION & STATISTICAL DISTRIBUTION REPORT */}
      {subPanel === 'VALIDATION' && (
        <div className="space-y-5">
          {!validationReport ? (
            <div className="bg-[#121923] border border-[#273342] rounded-xl p-10 text-center text-xs text-[#718096]">
              Select a dataset and click &ldquo;Validate&rdquo; to inspect its 5-Layer Integrity &amp; Statistical Distribution Report.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {(
                  [
                    ['Structural & FK', validationReport.structuralPassed],
                    ['Statistical Skew', validationReport.statisticalPassed],
                    ['Business & Dr=Cr', validationReport.businessLogicPassed],
                    ['Temporal Order', validationReport.temporalPassed],
                    ['Dashboard Sync', validationReport.dashboardSyncPassed],
                  ] as const
                ).map(([label, ok]) => (
                  <div
                    key={label}
                    className={`bg-[#121923] border rounded-xl p-4 ${
                      ok ? 'border-emerald-700/50' : 'border-red-700/50'
                    }`}
                  >
                    <p className="text-[11px] text-[#718096]">{label}</p>
                    <p
                      className={`text-sm font-semibold mt-1 flex items-center gap-1.5 ${
                        ok ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      <span>{ok ? 'PASSED' : 'FAILED'}</span>
                    </p>
                  </div>
                ))}
              </div>

              {validationReport.statisticalSummary?.assetCostStats && (
                <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 grid grid-cols-2 md:grid-cols-6 gap-4">
                  <div>
                    <p className="text-[11px] text-[#718096]">Sample N</p>
                    <p className="font-mono-num text-sm font-semibold text-white">
                      {validationReport.statisticalSummary.assetCostStats.count}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">Mean Cost</p>
                    <p className="font-mono-num text-sm font-semibold text-white">
                      {formatCompactIDR(validationReport.statisticalSummary.assetCostStats.mean)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">Median Cost</p>
                    <p className="font-mono-num text-sm font-semibold text-white">
                      {formatCompactIDR(validationReport.statisticalSummary.assetCostStats.median)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">P95 Tail Cost</p>
                    <p className="font-mono-num text-sm font-semibold text-blue-400">
                      {formatCompactIDR(validationReport.statisticalSummary.assetCostStats.p95)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">Skewness</p>
                    <p className="font-mono-num text-sm font-semibold text-emerald-400">
                      {validationReport.statisticalSummary.assetCostStats.skewness.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">Util Mean &plusmn; &sigma;</p>
                    <p className="font-mono-num text-sm font-semibold text-white">
                      {validationReport.statisticalSummary.utilizationStats.mean.toFixed(1)}% &plusmn;{' '}
                      {validationReport.statisticalSummary.utilizationStats.stdDev.toFixed(1)}%
                    </p>
                  </div>
                </div>
              )}

              <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#080B10] text-[#718096] border-b border-[#273342]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Layer</th>
                      <th className="py-3 px-4 font-medium">Check</th>
                      <th className="py-3 px-4 font-medium">Expected</th>
                      <th className="py-3 px-4 font-medium">Actual</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#273342]/60">
                    {(validationReport.checks || []).map((c: any, idx: number) => (
                      <tr key={idx}>
                        <td className="py-3 px-4 font-mono-num text-blue-400">{c.layer}</td>
                        <td className="py-3 px-4 text-white font-medium">
                          {c.name}
                          <p className="text-[11px] text-[#718096] font-normal">{c.details}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-300">{c.expected}</td>
                        <td className="py-3 px-4 font-mono-num text-slate-200">{c.actual}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              c.passed ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {c.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* PANEL 3: 15-TEST AUTOMATED ACCEPTANCE & STRESS BENCHMARK SUITE */}
      {subPanel === 'TESTS' && (
        <div className="space-y-5">
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-white">
                Automated Verification &amp; Stress Suite (Tests 1–15)
              </h3>
              <p className="text-xs text-[#718096]">
                Executes live 1K, 10K, 100K &amp; 1,000,000+ streaming generation, PK/FK audits, Dr=Cr accounting balance, Log-Normal skewness, Pause/Resume control, and SYN-* isolation verification.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={include100kDb}
                  onChange={(e) => setInclude100kDb(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950"
                />
                <span>Full Cloud SQL 100K Materialization (Slower)</span>
              </label>
              <button
                type="button"
                disabled={runningTests}
                onClick={handleRunTests}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#398BFF] hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <FlaskConical className={`w-4 h-4 ${runningTests ? 'animate-pulse' : ''}`} />
                <span>{runningTests ? 'Executing Live Tests 1–15...' : 'Run All 15 Live Tests'}</span>
              </button>
            </div>
          </div>

          {testSuiteResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
                  <p className="text-[11px] text-[#718096]">Suite Result</p>
                  <p
                    className={`font-mono-num text-xl font-semibold mt-1 ${
                      testSuiteResult.failedTests === 0 ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {testSuiteResult.passedTests}/{testSuiteResult.totalTests} PASS
                  </p>
                </div>
                <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
                  <p className="text-[11px] text-[#718096]">Total Suite Duration</p>
                  <p className="font-mono-num text-xl font-semibold text-white mt-1">
                    {(testSuiteResult.totalDurationMs / 1000).toFixed(2)}s
                  </p>
                </div>
                <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
                  <p className="text-[11px] text-[#718096]">Peak Node Heap</p>
                  <p className="font-mono-num text-xl font-semibold text-blue-400 mt-1">
                    {testSuiteResult.peakMemoryMb} MB
                  </p>
                </div>
                <div className="bg-[#121923] border border-[#273342] rounded-xl p-4">
                  <p className="text-[11px] text-[#718096]">Executed At</p>
                  <p className="font-mono-num text-xs text-slate-300 mt-2">
                    {new Date(testSuiteResult.executedAt).toLocaleString('id-ID')}
                  </p>
                </div>
              </div>

              <div className="bg-[#121923] border border-[#273342] rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#080B10] text-[#718096] border-b border-[#273342]">
                    <tr>
                      <th className="py-3 px-4 font-medium">#</th>
                      <th className="py-3 px-4 font-medium">Test Case</th>
                      <th className="py-3 px-4 font-medium">Measured Result</th>
                      <th className="py-3 px-4 font-medium text-right">Duration</th>
                      <th className="py-3 px-4 font-medium">Verdict</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#273342]/60">
                    {(testSuiteResult.results || []).map((t: any) => (
                      <tr key={t.testId}>
                        <td className="py-3 px-4 font-mono-num text-blue-400">{t.testId}</td>
                        <td className="py-3 px-4">
                          <p className="text-white font-medium">{t.name}</p>
                          <p className="text-[11px] text-[#718096]">{t.details}</p>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-slate-200">{t.actual}</td>
                        <td className="py-3 px-4 font-mono-num text-right text-slate-300">
                          {t.durationMs}ms
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              t.passed ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {t.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PANEL 4: SYNTHETIC CSV / JSON IMPORT */}
      {subPanel === 'IMPORT' && (
        <form
          onSubmit={handleImportSubmit}
          className="bg-[#121923] border border-[#273342] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Import External Synthetic CSV or JSON Dataset
              </h3>
              <p className="text-xs text-[#718096]">
                Imported rows are strictly isolated into a <span className="font-mono-num">SYN-IMP-*</span> organization and validated before dashboard visualization.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] text-[#A5B1C2] mb-1">Dataset Label</label>
              <input
                value={importName}
                onChange={(e) => setImportName(e.target.value)}
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-xs text-white"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#A5B1C2] mb-1">Upload CSV / JSON File</label>
              <input
                type="file"
                accept=".csv,.json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setImportText(await file.text());
                  }
                }}
                className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#A5B1C2] mb-1">CSV or JSON Payload</label>
            <textarea
              rows={7}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className="w-full bg-[#080B10] border border-[#273342] rounded-lg p-3 font-mono-num text-xs text-slate-200"
            />
          </div>

          <button
            type="submit"
            disabled={importing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#398BFF] hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{importing ? 'Importing & Validating...' : 'Import Into Isolated Synthetic Org'}</span>
          </button>
        </form>
      )}
    </div>
  );
}
