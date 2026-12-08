import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCompactIDR, formatIDR } from '../lib/format.ts';
import { useAuth } from './AuthGate.tsx';
import { EChartBox, BASE_TOOLTIP_STYLE, TERMINAL_COLORS } from './EChartEngine.tsx';
import {
  Play,
  ArrowRightLeft,
  Wrench,
  QrCode,
  Scale,
  Trash2,
  Shield,
  Landmark,
  Plus,
  Activity,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

export function DepreciationAndDualBookView({
  reconcileData,
  selectedCompanyId,
  onRefresh,
}: {
  reconcileData: any;
  selectedCompanyId: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [bookCode, setBookCode] = useState<'PSAK' | 'IFRS' | 'FISCAL'>('PSAK');
  const [periodCode, setPeriodCode] = useState('2026-12');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Versioned Fiscal Policies (DOM-22.1)
  const [fiscalPolicies, setFiscalPolicies] = useState<any[]>([]);
  const [policyGroup, setPolicyGroup] = useState('GOL_1');
  const [policyName, setPolicyName] = useState('Golongan 1 — Mining & Fleet Electronics');
  const [policyLife, setPolicyLife] = useState('4');
  const [policySlRate, setPolicySlRate] = useState('25');
  const [policyDbRate, setPolicyDbRate] = useState('50');
  const [policyEffDate, setPolicyEffDate] = useState('2026-01-01');
  const [policyRef, setPolicyRef] = useState('UU HPP / PMK-72/2023');
  const [policyVersion, setPolicyVersion] = useState('2026.2');

  const loadFiscalPolicies = useCallback(async () => {
    try {
      const list = await apiFetch('/api/fiscal/policies');
      setFiscalPolicies(Array.isArray(list) ? list : []);
    } catch {
      // ignore initial load hiccup
    }
  }, [apiFetch]);

  useEffect(() => {
    loadFiscalPolicies();
  }, [loadFiscalPolicies, selectedCompanyId]);

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch('/api/fiscal/policies', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          fiscalGroup: policyGroup,
          groupName: policyName,
          usefulLifeYears: Number(policyLife),
          straightLineRatePct: Number(policySlRate),
          decliningRatePct: Number(policyDbRate),
          effectiveDate: policyEffDate,
          regulationRef: policyRef,
          version: policyVersion,
        }),
      });
      await loadFiscalPolicies();
      setMessage({ type: 'ok', text: `Versioned fiscal policy ${policyGroup} (${policyVersion}) saved.` });
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message || 'Failed to save fiscal policy.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRunDepreciation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const run = await apiFetch('/api/depreciation/run', {
        method: 'POST',
        body: JSON.stringify({ companyId: selectedCompanyId, bookCode, periodCode }),
      });
      setMessage({
        type: 'ok',
        text: `Depreciation posted for ${bookCode} (${periodCode}): ${run.totalAssets} assets · Total ${formatIDR(run.totalDepreciation)}`,
      });
      await onRefresh();
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const rows = reconcileData?.rows || [];
  const runs = reconcileData?.runs || [];

  return (
    <div className="space-y-6">
      {/* Run Depreciation Control */}
      <form
        onSubmit={handleRunDepreciation}
        className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 flex flex-wrap items-end gap-4"
      >
        <div>
          <label className="text-xs text-slate-400 block mb-1">Accounting Book</label>
          <select
            value={bookCode}
            onChange={(e) => setBookCode(e.target.value as any)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
          >
            <option value="PSAK">PSAK Commercial Book</option>
            <option value="IFRS">IFRS Consolidated Book</option>
            <option value="FISCAL">Fiscal Tax Book</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-400 block mb-1">Accounting Period</label>
          <input
            value={periodCode}
            onChange={(e) => setPeriodCode(e.target.value)}
            placeholder="YYYY-MM"
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num w-32"
          />
        </div>
        <button
          disabled={busy}
          type="submit"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{busy ? 'Executing Run...' : 'Execute & Post Depreciation'}</span>
        </button>

        {message && (
          <p
            className={`text-xs w-full pt-1 ${
              message.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {message.text}
          </p>
        )}
      </form>

      {/* Dual & Triple Book Reconciliation Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h3 className="font-display text-sm font-semibold text-white">
            Triple-Book Carrying Value &amp; Deferred Tax Reconciliation
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            PSAK vs IFRS vs Fiscal Net Book Value with 22% Temporary Tax Difference
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="py-3 px-4">Asset</th>
                <th className="py-3 px-4 text-right">PSAK NBV</th>
                <th className="py-3 px-4 text-right">IFRS NBV</th>
                <th className="py-3 px-4 text-right">Fiscal NBV</th>
                <th className="py-3 px-4 text-right">PSAK–IFRS Diff</th>
                <th className="py-3 px-4 text-right">Deferred Tax (22%)</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {rows.map((r: any) => (
                <tr key={r.assetId}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-white">{r.assetName}</p>
                    <p className="font-mono-num text-[11px] text-slate-400">
                      {r.assetCode} · PSAK {r.psakLifeMonths}m / IFRS {r.ifrsLifeMonths}m
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono-num text-right text-white">
                    {formatCompactIDR(r.psakNbv)}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-right text-slate-200">
                    {formatCompactIDR(r.ifrsNbv)}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-right text-slate-300">
                    {formatCompactIDR(r.fiscalNbv)}
                  </td>
                  <td
                    className={`py-3 px-4 font-mono-num text-right ${
                      r.psakVsIfrsDiff === 0 ? 'text-slate-400' : 'text-amber-400'
                    }`}
                  >
                    {formatCompactIDR(r.psakVsIfrsDiff)}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-right text-blue-400">
                    {formatCompactIDR(r.deferredTaxImpact)}
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    {r.reconciliationStatus.replace(/_/g, ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Posted Depreciation Runs */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-3">
        <h3 className="font-display text-sm font-semibold text-white">
          Depreciation Posting Batches
        </h3>
        {runs.length === 0 ? (
          <p className="text-xs text-slate-500">
            No batch runs posted for 2026-12 yet. Execute a depreciation run above to generate balanced GL journals.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/60 text-xs">
            {runs.map((run: any) => (
              <div key={run.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-medium text-white">{run.bookCode} Book</span>
                  <span className="font-mono-num text-slate-400 ml-3">
                    Period {run.periodCode} · {run.totalAssets} assets
                  </span>
                </div>
                <span className="font-mono-num text-emerald-400 font-medium">
                  {formatIDR(run.totalDepreciation)} · {run.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Domain 22: Versioned Indonesian Fiscal Depreciation Policies */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#19C7D9]" />
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Versioned Fiscal Tax Depreciation Policies (UU HPP / PMK-72/2023)
              </h3>
              <p className="text-xs text-slate-400">
                Indonesian statutory fiscal asset groups governing tax-book useful lives and declining/straight-line rates.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="py-2.5 px-3">Group Code</th>
                <th className="py-2.5 px-3">Classification</th>
                <th className="py-2.5 px-3 text-right">Tax Life</th>
                <th className="py-2.5 px-3 text-right">SL Rate</th>
                <th className="py-2.5 px-3 text-right">DB Rate</th>
                <th className="py-2.5 px-3">Effective Date</th>
                <th className="py-2.5 px-3">Regulation &amp; Version</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {fiscalPolicies.map((fp: any) => (
                <tr key={fp.id}>
                  <td className="py-2.5 px-3 font-mono text-[#19C7D9]">{fp.fiscalGroup}</td>
                  <td className="py-2.5 px-3 text-white">{fp.groupName}</td>
                  <td className="py-2.5 px-3 font-mono-num text-right text-slate-200">
                    {fp.usefulLifeYears} yrs
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-right text-slate-200">
                    {fp.straightLineRatePct}%
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-right text-slate-200">
                    {fp.decliningRatePct}%
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-300">{fp.effectiveDate}</td>
                  <td className="py-2.5 px-3 text-slate-300">
                    {fp.regulationRef} <span className="font-mono text-[#398BFF]">v{fp.version}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleCreatePolicy} className="pt-3 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Group</label>
            <input
              value={policyGroup}
              onChange={(e) => setPolicyGroup(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white font-mono"
            />
          </div>
          <div className="col-span-2">
            <label className="text-[11px] text-slate-400 block mb-1">Group Description</label>
            <input
              value={policyName}
              onChange={(e) => setPolicyName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Life (Yrs)</label>
            <input
              type="number"
              value={policyLife}
              onChange={(e) => setPolicyLife(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white font-mono-num"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">SL / DB %</label>
            <div className="flex gap-1">
              <input
                type="number"
                value={policySlRate}
                onChange={(e) => setPolicySlRate(e.target.value)}
                className="w-1/2 bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-white font-mono-num"
              />
              <input
                type="number"
                value={policyDbRate}
                onChange={(e) => setPolicyDbRate(e.target.value)}
                className="w-1/2 bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-white font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Effective Date</label>
            <input
              value={policyEffDate}
              onChange={(e) => setPolicyEffDate(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white font-mono-num"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Regulation / Ver</label>
            <div className="flex gap-1">
              <input
                value={policyRef}
                onChange={(e) => setPolicyRef(e.target.value)}
                className="w-2/3 bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-white"
              />
              <input
                value={policyVersion}
                onChange={(e) => setPolicyVersion(e.target.value)}
                className="w-1/3 bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-white font-mono"
              />
            </div>
          </div>
          <button
            disabled={busy || !selectedCompanyId}
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-xs text-white font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Version</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export function LifecycleOperationsView({
  operations,
  assets,
  selectedCompanyId,
  consolidated = true,
  onRefresh,
}: {
  operations: any;
  assets: any[];
  selectedCompanyId?: string;
  consolidated?: boolean;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [subTab, setSubTab] = useState<'TRANSFER' | 'MAINT' | 'PREDICTIVE' | 'VERIFY' | 'VALUATION' | 'DISPOSAL' | 'INSURANCE'>('TRANSFER');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeAssets = assets.filter((a) => a.status !== 'DISPOSED');
  const [assetId, setAssetId] = useState(activeAssets[0]?.id || '');

  // Transfer state
  const [toBranch, setToBranch] = useState('Surabaya Hub');
  const [toDept, setToDept] = useState('Logistics Ops');
  const [toCustodian, setToCustodian] = useState('Dian Permata');

  // Maintenance state
  const [maintDesc, setMaintDesc] = useState('');
  const [maintVendor, setMaintVendor] = useState('PT Technical Services');
  const [maintCost, setMaintCost] = useState('5500000');
  const [maintLabor, setMaintLabor] = useState('1500000');
  const [maintDowntime, setMaintDowntime] = useState('4');
  const [maintType, setMaintType] = useState<'PREVENTIVE' | 'CORRECTIVE' | 'PREDICTIVE'>('PREVENTIVE');

  // Predictive & Replacement Optimizer state
  const [discountRatePct, setDiscountRatePct] = useState(10);
  const [predictiveData, setPredictiveData] = useState<any | null>(null);
  const [predictiveLoading, setPredictiveLoading] = useState(false);

  // Verification state
  const [actualLoc, setActualLoc] = useState('Cikarang Hall A - Bay 01');
  const [cond, setCond] = useState<'EXCELLENT' | 'GOOD' | 'FAIR' | 'DAMAGED'>('GOOD');

  // Valuation state
  const [valType, setValType] = useState<'IMPAIRMENT' | 'REVALUATION'>('IMPAIRMENT');
  const [fairVal, setFairVal] = useState('350000000');
  const [valuer, setValuer] = useState('CGU Plant Line A');

  // Disposal state
  const [dispType, setDispType] = useState<'SALE' | 'RETIREMENT' | 'SCRAPPING'>('SALE');
  const [proceeds, setProceeds] = useState('250000000');

  const currentAssetId = assetId || activeAssets[0]?.id || '';

  const loadPredictive = useCallback(async () => {
    setPredictiveLoading(true);
    setError(null);
    try {
      const qs = `companyId=${encodeURIComponent(selectedCompanyId || '')}&consolidated=${Boolean(consolidated)}&discountRatePct=${discountRatePct}`;
      const res = await apiFetch(`/api/intelligence/predictive-replacement?${qs}`);
      setPredictiveData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to compute predictive replacement analytics.');
    } finally {
      setPredictiveLoading(false);
    }
  }, [apiFetch, selectedCompanyId, consolidated, discountRatePct]);

  useEffect(() => {
    if (subTab === 'PREDICTIVE') {
      loadPredictive();
    }
  }, [subTab, loadPredictive]);

  const submitAction = async (url: string, body: any) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(url, { method: 'POST', body: JSON.stringify(body) });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteWo = async (woId: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/maintenance/${woId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ completedDate: new Date().toISOString().slice(0, 10) }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const optimizerChartOption = useMemo(() => {
    const top = (predictiveData?.items || []).slice(0, 10);
    return {
      tooltip: {
        trigger: 'axis' as const,
        axisPointer: { type: 'shadow' as const },
        ...BASE_TOOLTIP_STYLE,
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
      },
      grid: { top: 18, left: 60, right: 20, bottom: 38 },
      xAxis: {
        type: 'category' as const,
        data: top.map((i: any) => i.assetCode),
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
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
          name: '5Y Keep TCO',
          type: 'bar' as const,
          barMaxWidth: 20,
          data: top.map((i: any) => i.replacementAnalysis?.keepTco5Yr || 0),
          itemStyle: { color: TERMINAL_COLORS.orange },
        },
        {
          name: '5Y Replace TCO',
          type: 'bar' as const,
          barMaxWidth: 20,
          data: top.map((i: any) => i.replacementAnalysis?.replaceTco5Yr || 0),
          itemStyle: { color: TERMINAL_COLORS.cyan },
        },
      ],
    };
  }, [predictiveData]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg w-fit">
        {[
          { id: 'TRANSFER', label: 'Transfers', icon: ArrowRightLeft },
          { id: 'MAINT', label: 'Maintenance', icon: Wrench },
          { id: 'PREDICTIVE', label: 'Predictive & Replacement', icon: Activity },
          { id: 'VERIFY', label: 'QR Verification', icon: QrCode },
          { id: 'VALUATION', label: 'Impairment & Reval', icon: Scale },
          { id: 'DISPOSAL', label: 'Disposal', icon: Trash2 },
          { id: 'INSURANCE', label: 'Insurance', icon: Shield },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                subTab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-lg px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {subTab === 'TRANSFER' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitAction('/api/transfers', {
                assetId: currentAssetId,
                transferType: 'INTERBRANCH',
                toBranch,
                toDepartment: toDept,
                toCustodian,
                effectiveDate: new Date().toISOString().slice(0, 10),
              });
            }}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 md:grid-cols-5 gap-3"
          >
            <select
              value={currentAssetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              {activeAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName}
                </option>
              ))}
            </select>
            <input
              value={toBranch}
              onChange={(e) => setToBranch(e.target.value)}
              placeholder="To Branch"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <input
              value={toDept}
              onChange={(e) => setToDept(e.target.value)}
              placeholder="To Department"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <input
              value={toCustodian}
              onChange={(e) => setToCustodian(e.target.value)}
              placeholder="New Custodian"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <button
              disabled={busy}
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              Execute Transfer
            </button>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">From</th>
                  <th className="py-3 px-4">To</th>
                  <th className="py-3 px-4">Effective Date</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(operations?.transfers || []).map((t: any) => (
                  <tr key={t.id}>
                    <td className="py-3 px-4 text-blue-400">{t.transferType}</td>
                    <td className="py-3 px-4 text-slate-300">
                      {t.fromBranch} · {t.fromCustodian}
                    </td>
                    <td className="py-3 px-4 text-white">
                      {t.toBranch} · {t.toCustodian}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-400">{t.effectiveDate}</td>
                    <td className="py-3 px-4 text-emerald-400">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'MAINT' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitAction('/api/maintenance', {
                assetId: currentAssetId,
                maintenanceType: maintType,
                description: maintDesc,
                vendorName: maintVendor,
                partsCost: Number(maintCost),
                laborCost: Number(maintLabor),
                downtimeHours: Number(maintDowntime),
                scheduledDate: new Date().toISOString().slice(0, 10),
              });
              setMaintDesc('');
            }}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <select
              value={currentAssetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              {activeAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName}
                </option>
              ))}
            </select>
            <select
              value={maintType}
              onChange={(e) => setMaintType(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="PREVENTIVE">Preventive</option>
              <option value="CORRECTIVE">Corrective</option>
              <option value="PREDICTIVE">Predictive</option>
            </select>
            <input
              required
              value={maintDesc}
              onChange={(e) => setMaintDesc(e.target.value)}
              placeholder="Work Order Scope"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <input
              required
              value={maintVendor}
              onChange={(e) => setMaintVendor(e.target.value)}
              placeholder="Vendor Name"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <div>
              <label className="text-[11px] text-slate-400">Parts Cost (IDR)</label>
              <input
                type="number"
                value={maintCost}
                onChange={(e) => setMaintCost(e.target.value)}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Labor Cost (IDR)</label>
              <input
                type="number"
                value={maintLabor}
                onChange={(e) => setMaintLabor(e.target.value)}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Downtime (Hours)</label>
              <input
                type="number"
                step="0.5"
                value={maintDowntime}
                onChange={(e) => setMaintDowntime(e.target.value)}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
            </div>
            <div className="flex items-end">
              <button
                disabled={busy}
                type="submit"
                className="w-full px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
              >
                Create Work Order
              </button>
            </div>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">WO #</th>
                  <th className="py-3 px-4">Type &amp; Scope</th>
                  <th className="py-3 px-4 text-right">Total Cost</th>
                  <th className="py-3 px-4 text-right">Downtime</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(operations?.maintenance || []).map((m: any) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4 font-mono-num text-blue-400">{m.workOrderNumber}</td>
                    <td className="py-3 px-4">
                      <p className="text-white">{m.description}</p>
                      <p className="text-[11px] text-slate-400">
                        {m.maintenanceType} · {m.vendorName} · Scheduled {m.scheduledDate}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-white">
                      {formatIDR(m.totalCost)}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-slate-300">
                      {m.downtimeHours}h
                    </td>
                    <td
                      className={`py-3 px-4 font-medium ${
                        m.status === 'COMPLETED' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {m.status}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {m.status === 'COMPLETED' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {m.completedDate || 'Closed'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCompleteWo(m.id)}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] cursor-pointer"
                        >
                          Complete WO
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'PREDICTIVE' && (
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Predictive Maintenance &amp; Asset Replacement Optimizer (5-Year TCO / NPV / IRR)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Deterministic MTBF/MTTR reliability model with explicit INSUFFICIENT_DATA guard (&lt; 2 work orders) and Keep vs Replace NPV comparison
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <label className="text-slate-400">WACC Discount Rate:</label>
              <select
                value={discountRatePct}
                onChange={(e) => setDiscountRatePct(Number(e.target.value))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono-num"
              >
                <option value={8}>8%</option>
                <option value={10}>10%</option>
                <option value={12}>12%</option>
                <option value={15}>15%</option>
              </select>
              <button
                type="button"
                onClick={loadPredictive}
                disabled={predictiveLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${predictiveLoading ? 'animate-spin' : ''}`} />
                <span>Recalculate</span>
              </button>
            </div>
          </div>

          {predictiveData?.summary && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Assets Analyzed</p>
                  <p className="font-mono-num text-lg font-semibold text-white mt-1">
                    {predictiveData.summary.totalAssetsAnalyzed}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Sufficient / Insufficient</p>
                  <p className="font-mono-num text-lg font-semibold text-white mt-1">
                    {predictiveData.summary.assetsWithSufficientHistory} /{' '}
                    <span className="text-amber-400">{predictiveData.summary.assetsInsufficientData}</span>
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Avg Availability</p>
                  <p className="font-mono-num text-lg font-semibold text-emerald-400 mt-1">
                    {predictiveData.summary.avgAvailabilityPct !== null
                      ? `${predictiveData.summary.avgAvailabilityPct}%`
                      : 'INSUFFICIENT_DATA'}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Avg MTBF</p>
                  <p className="font-mono-num text-lg font-semibold text-white mt-1">
                    {predictiveData.summary.avgMtbfHours !== null
                      ? `${predictiveData.summary.avgMtbfHours} h`
                      : 'N/A'}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Replace / Dispose Flag</p>
                  <p className="font-mono-num text-lg font-semibold text-amber-400 mt-1">
                    {predictiveData.summary.replacementCandidatesCount}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4">
                  <p className="text-[11px] text-slate-400">Est. NPV Advantage</p>
                  <p className="font-mono-num text-lg font-semibold text-cyan-400 mt-1">
                    {formatCompactIDR(predictiveData.summary.totalEstimatedNpvAdvantage)}
                  </p>
                </div>
              </div>

              {predictiveData.summary.assetsInsufficientData > 0 && (
                <div className="bg-amber-950/30 border border-amber-700/40 rounded-xl p-4 flex items-start gap-2.5 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {predictiveData.summary.assetsInsufficientData} aset berstatus INSUFFICIENT_DATA karena memiliki kurang dari 2 catatan work order historis. Sistem tidak memfabrikasi angka MTBF/MTTR tanpa bukti work order nyata.
                  </span>
                </div>
              )}

              {(predictiveData.items || []).length > 0 && (
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-2">
                  <h4 className="font-display text-xs font-semibold text-white">
                    5-Year TCO Comparison: Keep Existing vs Replace Asset (Top 10 Priority)
                  </h4>
                  <EChartBox
                    option={optimizerChartOption as any}
                    height={250}
                    hasData={(predictiveData.items || []).length > 0}
                    exportFileName="replacement_tco_comparison"
                  />
                </div>
              )}

              <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-4">Asset</th>
                        <th className="py-3 px-4">Reliability (MTBF / Avail)</th>
                        <th className="py-3 px-4">Fail Prob / Next Maint</th>
                        <th className="py-3 px-4 text-right">5Y Keep TCO</th>
                        <th className="py-3 px-4 text-right">5Y Replace TCO</th>
                        <th className="py-3 px-4 text-right">NPV Adv / IRR</th>
                        <th className="py-3 px-4">Recommendation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(predictiveData.items || []).map((item: any) => {
                        const act = item.replacementAnalysis.recommendedAction;
                        return (
                          <tr key={item.assetId} className="align-top">
                            <td className="py-3 px-4">
                              <p className="font-mono-num text-blue-400">{item.assetCode}</p>
                              <p className="font-medium text-white">{item.assetName}</p>
                              <p className="text-[11px] text-slate-400">
                                NBV {formatCompactIDR(item.netBookValue)} · Rem. Life {item.remainingUsefulLifeMonths}m · WOs {item.workOrderCount}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              {item.dataSufficiency === 'READY' ? (
                                <div className="font-mono-num">
                                  <p className="text-white">{item.mtbfHours}h MTBF / {item.mttrHours}h MTTR</p>
                                  <p className="text-emerald-400">{item.availabilityPct}% Availability</p>
                                </div>
                              ) : (
                                <span className="text-amber-400 font-medium">INSUFFICIENT_DATA</span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono-num">
                              {item.failureProbabilityPct !== null ? (
                                <>
                                  <p
                                    className={
                                      item.failureProbabilityPct >= 75
                                        ? 'text-red-400'
                                        : item.failureProbabilityPct >= 55
                                          ? 'text-amber-400'
                                          : 'text-slate-200'
                                    }
                                  >
                                    {item.failureProbabilityPct}% ({item.riskLevel})
                                  </p>
                                  <p className="text-[11px] text-slate-400">{item.predictedNextMaintenanceDate}</p>
                                </>
                              ) : (
                                <span className="text-slate-500">Need ≥ 2 WOs</span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-right text-slate-200">
                              {formatCompactIDR(item.replacementAnalysis.keepTco5Yr)}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-right text-cyan-300">
                              {formatCompactIDR(item.replacementAnalysis.replaceTco5Yr)}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-right">
                              <p
                                className={
                                  item.replacementAnalysis.npvAdvantage >= 0 ? 'text-emerald-400' : 'text-slate-400'
                                }
                              >
                                {formatCompactIDR(item.replacementAnalysis.npvAdvantage)}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {item.replacementAnalysis.irrPct !== null ? `IRR ${item.replacementAnalysis.irrPct}%` : 'IRR N/A'}
                                {item.replacementAnalysis.paybackMonths ? ` · ${item.replacementAnalysis.paybackMonths}m` : ''}
                              </p>
                            </td>
                            <td className="py-3 px-4 max-w-xs">
                              <p
                                className={`font-semibold ${
                                  act === 'REPLACE' || act === 'DISPOSE'
                                    ? 'text-red-400'
                                    : act === 'REFURBISH' || act === 'REPAIR'
                                      ? 'text-amber-400'
                                      : 'text-emerald-400'
                                }`}
                              >
                                {act}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                                {item.replacementAnalysis.rationale}
                              </p>
                            </td>
                          </tr>
                        );
                      })}
                      {(predictiveData.items || []).length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500">
                            No active assets found in selected scope.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'VERIFY' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const a = activeAssets.find((x) => x.id === currentAssetId);
              submitAction('/api/verifications', {
                assetId: currentAssetId,
                scannedCode: a?.barcode || a?.assetCode || 'QR-SCAN',
                actualLocation: actualLoc,
                conditionAssessment: cond,
                custodianConfirmed: true,
              });
            }}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <select
              value={currentAssetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              {activeAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.barcode || a.assetCode} — {a.assetName}
                </option>
              ))}
            </select>
            <input
              value={actualLoc}
              onChange={(e) => setActualLoc(e.target.value)}
              placeholder="Observed Location"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <select
              value={cond}
              onChange={(e) => setCond(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="EXCELLENT">Excellent</option>
              <option value="GOOD">Good</option>
              <option value="FAIR">Fair</option>
              <option value="DAMAGED">Damaged</option>
            </select>
            <button
              disabled={busy}
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              Log QR Verification
            </button>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">QR / Barcode</th>
                  <th className="py-3 px-4">Expected Location</th>
                  <th className="py-3 px-4">Actual Location</th>
                  <th className="py-3 px-4">Condition</th>
                  <th className="py-3 px-4">Audit Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(operations?.verifications || []).map((v: any) => (
                  <tr key={v.id}>
                    <td className="py-3 px-4 font-mono-num text-blue-400">{v.scannedCode}</td>
                    <td className="py-3 px-4 text-slate-300">{v.expectedLocation}</td>
                    <td className="py-3 px-4 text-white">{v.actualLocation}</td>
                    <td className="py-3 px-4 text-slate-300">{v.conditionAssessment}</td>
                    <td
                      className={`py-3 px-4 font-medium ${
                        v.discrepancyStatus === 'MATCHED' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {v.discrepancyStatus.replace(/_/g, ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'VALUATION' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitAction('/api/impairment-revaluation', {
                assetId: currentAssetId,
                eventType: valType,
                bookCode: 'PSAK',
                fairValueLessCosts: Number(fairVal),
                valuerOrCgu: valuer,
              });
            }}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 md:grid-cols-5 gap-3"
          >
            <select
              value={currentAssetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              {activeAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName}
                </option>
              ))}
            </select>
            <select
              value={valType}
              onChange={(e) => setValType(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="IMPAIRMENT">Impairment (PSAK 48 / IAS 36)</option>
              <option value="REVALUATION">Revaluation (PSAK 16)</option>
            </select>
            <input
              type="number"
              required
              value={fairVal}
              onChange={(e) => setFairVal(e.target.value)}
              placeholder="Recoverable / Fair Value"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
            />
            <input
              required
              value={valuer}
              onChange={(e) => setValuer(e.target.value)}
              placeholder="Valuer / CGU"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <button
              disabled={busy}
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              Assess &amp; Post Journal
            </button>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Book &amp; Valuer</th>
                  <th className="py-3 px-4 text-right">Before</th>
                  <th className="py-3 px-4 text-right">Recoverable / Fair</th>
                  <th className="py-3 px-4 text-right">Adjustment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(operations?.valuations || []).map((v: any) => (
                  <tr key={v.id}>
                    <td className="py-3 px-4 text-blue-400">{v.eventType}</td>
                    <td className="py-3 px-4 text-slate-200">
                      {v.bookCode} · {v.valuerOrCgu}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-slate-300">
                      {formatCompactIDR(v.carryingAmountBefore)}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-white">
                      {formatCompactIDR(v.recoverableOrFairValue)}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono-num text-right font-medium ${
                        parseFloat(v.adjustmentAmount) >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {formatCompactIDR(v.adjustmentAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'DISPOSAL' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitAction('/api/disposals', {
                assetId: currentAssetId,
                disposalType: dispType,
                disposalDate: new Date().toISOString().slice(0, 10),
                saleProceeds: Number(proceeds),
                disposalCosts: 0,
              });
            }}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <select
              value={currentAssetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              {activeAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName}
                </option>
              ))}
            </select>
            <select
              value={dispType}
              onChange={(e) => setDispType(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="SALE">Sale</option>
              <option value="RETIREMENT">Retirement</option>
              <option value="SCRAPPING">Scrapping</option>
            </select>
            <input
              type="number"
              value={proceeds}
              onChange={(e) => setProceeds(e.target.value)}
              placeholder="Sale Proceeds (IDR)"
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
            />
            <button
              disabled={busy}
              type="submit"
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
            >
              Derecognize &amp; Post Disposal
            </button>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Sale Proceeds</th>
                  <th className="py-3 px-4 text-right">NBV at Disposal</th>
                  <th className="py-3 px-4 text-right">Gain / Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(operations?.disposals || []).map((d: any) => (
                  <tr key={d.id}>
                    <td className="py-3 px-4 text-white">{d.disposalType}</td>
                    <td className="py-3 px-4 font-mono-num text-slate-400">{d.disposalDate}</td>
                    <td className="py-3 px-4 font-mono-num text-right text-slate-200">
                      {formatIDR(d.saleProceeds)}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-slate-300">
                      {formatIDR(d.nbvAtDisposal)}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono-num text-right font-medium ${
                        parseFloat(d.gainLoss) >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {formatIDR(d.gainLoss)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'INSURANCE' && (
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Policy #</th>
                <th className="py-3 px-4">Insurer</th>
                <th className="py-3 px-4 text-right">Coverage</th>
                <th className="py-3 px-4 text-right">Annual Premium</th>
                <th className="py-3 px-4">Validity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(operations?.insurance || []).map((ins: any) => (
                <tr key={ins.id}>
                  <td className="py-3 px-4 font-mono-num text-blue-400">{ins.policyNumber}</td>
                  <td className="py-3 px-4 text-white">{ins.provider}</td>
                  <td className="py-3 px-4 font-mono-num text-right text-white">
                    {formatIDR(ins.coverageAmount)}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-right text-slate-300">
                    {formatIDR(ins.premiumAmount)}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-slate-400">
                    {ins.effectiveDate} → {ins.expiryDate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
