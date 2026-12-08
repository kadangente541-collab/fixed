import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCompactIDR, formatIDR } from '../lib/format.ts';
import { useAuth } from './AuthGate.tsx';
import { DeterministicQrSvg } from './Charts.tsx';
import {
  Plus,
  Search,
  X,
  Layers,
  CheckCircle2,
  ArrowRight,
  Clock,
  Wrench,
  Shield,
  FileText,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export function AssetRegisterView({
  assets,
  categories,
  selectedCompanyId,
  globalSearch = '',
  onRefresh,
}: {
  assets: any[];
  categories: any[];
  selectedCompanyId: string;
  globalSearch?: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [search, setSearch] = useState(globalSearch);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<any | null>(null);
  const [twinData, setTwinData] = useState<any | null>(null);
  const [twinLoading, setTwinLoading] = useState(false);
  const [twinTab, setTwinTab] = useState<'OVERVIEW' | 'BOOKS' | 'OPS' | 'INSURANCE'>('OVERVIEW');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (globalSearch !== undefined) {
      setSearch(globalSearch);
      setPage(1);
    }
  }, [globalSearch]);

  // Create Asset Form State
  const companyCats = categories.filter((c) => c.companyId === selectedCompanyId);
  const [assetName, setAssetName] = useState('');
  const [categoryId, setCategoryId] = useState(companyCats[0]?.id || '');
  const [acquisitionCost, setAcquisitionCost] = useState('500000000');
  const [residualValue, setResidualValue] = useState('50000000');
  const [usefulLifeMonths, setUsefulLifeMonths] = useState('60');
  const [ifrsLifeMonths, setIfrsLifeMonths] = useState('72');
  const [method, setMethod] = useState('STRAIGHT_LINE');
  const [location, setLocation] = useState('Cikarang Plant — Hall A');
  const [custodian, setCustodian] = useState('Operations Lead');

  // Component Add State
  const [compName, setCompName] = useState('');
  const [compCost, setCompCost] = useState('');
  const [compLife, setCompLife] = useState('60');

  // Insurance Add State
  const [insForm, setInsForm] = useState({
    policyNumber: '',
    providerName: 'Asuransi Jasindo',
    coverageType: 'ALL_RISK' as 'ALL_RISK' | 'WARRANTY' | 'LIABILITY' | 'MACHINERY_BREAKDOWN',
    insuredValue: '500000000',
    premiumAmount: '7500000',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: `${new Date().getFullYear() + 1}-${new Date().toISOString().slice(5, 10)}`,
    notes: '',
  });

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      const matchStatus = statusFilter === 'ALL' || a.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (a.assetCode || '').toLowerCase().includes(q) ||
        (a.assetName || '').toLowerCase().includes(q) ||
        (a.custodian || '').toLowerCase().includes(q) ||
        (a.location || '').toLowerCase().includes(q) ||
        (a.barcode || '').toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [assets, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  const loadTwin = useCallback(
    async (assetId: string) => {
      setTwinLoading(true);
      try {
        const res = await apiFetch(`/api/assets/${assetId}/twin`);
        setTwinData(res);
      } catch (err: any) {
        setError(err.message || 'Failed to load Digital Asset Twin.');
      } finally {
        setTwinLoading(false);
      }
    },
    [apiFetch]
  );

  const handleOpenTwin = (asset: any) => {
    setSelectedAsset(asset);
    setTwinData(null);
    setTwinTab('OVERVIEW');
    setInsForm((prev) => ({
      ...prev,
      insuredValue: String(Math.round(Number(asset.acquisitionCost || 500000000))),
    }));
    loadTwin(asset.id);
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const catId = categoryId || companyCats[0]?.id;
      const today = new Date().toISOString().slice(0, 10);
      await apiFetch('/api/assets', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          categoryId: catId,
          assetName,
          acquisitionDate: today,
          availableForUseDate: today,
          acquisitionCost: Number(acquisitionCost),
          residualValue: Number(residualValue),
          usefulLifeMonths: Number(usefulLifeMonths),
          ifrsUsefulLifeMonths: Number(ifrsLifeMonths),
          depreciationMethod: method,
          location,
          custodian,
        }),
      });
      setShowCreate(false);
      setAssetName('');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/assets/${selectedAsset.id}/components`, {
        method: 'POST',
        body: JSON.stringify({
          componentName: compName,
          cost: Number(compCost),
          residualValue: 0,
          usefulLifeMonths: Number(compLife),
          depreciationMethod: 'STRAIGHT_LINE',
        }),
      });
      setCompName('');
      setCompCost('');
      await Promise.all([onRefresh(), loadTwin(selectedAsset.id)]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddInsurance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/assets/${selectedAsset.id}/insurances`, {
        method: 'POST',
        body: JSON.stringify({
          policyNumber: insForm.policyNumber,
          providerName: insForm.providerName,
          coverageType: insForm.coverageType,
          insuredValue: Number(insForm.insuredValue),
          premiumAmount: Number(insForm.premiumAmount),
          startDate: insForm.startDate,
          endDate: insForm.endDate,
          notes: insForm.notes || undefined,
        }),
      });
      setInsForm((prev) => ({ ...prev, policyNumber: '', notes: '' }));
      await loadTwin(selectedAsset.id);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search code, barcode, asset, custodian..."
              className="bg-slate-900/70 border border-slate-800 rounded-lg pl-9 pr-4 py-2 text-xs text-white w-64 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
            {['ALL', 'IN_SERVICE', 'UNDER_MAINTENANCE', 'DISPOSED'].map((st) => (
              <button
                key={st}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => setShowCreate(!showCreate)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Register Fixed Asset</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-lg px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreateAsset}
          className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-semibold text-white">
            Direct Asset Registration &amp; Triple-Book Initialization
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Asset Name"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <select
              value={categoryId || companyCats[0]?.id || ''}
              onChange={(e) => setCategoryId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              {companyCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="STRAIGHT_LINE">Straight Line</option>
              <option value="DECLINING_BALANCE">Declining Balance</option>
              <option value="DOUBLE_DECLINING">Double Declining Balance</option>
              <option value="UNITS_OF_PRODUCTION">Units of Production</option>
              <option value="COMPONENT_BASED">Component-Based</option>
            </select>
            <div>
              <label className="text-[11px] text-slate-400">Acquisition Cost (IDR)</label>
              <input
                type="number"
                required
                value={acquisitionCost}
                onChange={(e) => setAcquisitionCost(e.target.value)}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Residual Value (IDR)</label>
              <input
                type="number"
                required
                value={residualValue}
                onChange={(e) => setResidualValue(e.target.value)}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-400">PSAK Life (Mo)</label>
                <input
                  type="number"
                  required
                  value={usefulLifeMonths}
                  onChange={(e) => setUsefulLifeMonths(e.target.value)}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">IFRS Life (Mo)</label>
                <input
                  type="number"
                  required
                  value={ifrsLifeMonths}
                  onChange={(e) => setIfrsLifeMonths(e.target.value)}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
                />
              </div>
            </div>
            <input
              placeholder="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <input
              placeholder="Custodian"
              value={custodian}
              onChange={(e) => setCustodian(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
              >
                {busy ? 'Posting...' : 'Capitalize & Post Journal'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Asset Register Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} assets (click any row to inspect Digital Asset Twin)
          </span>
          <div className="flex items-center gap-2">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-white font-mono-num"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded bg-slate-950 border border-slate-800 disabled:opacity-40 text-slate-300 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-num text-white">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded bg-slate-950 border border-slate-800 disabled:opacity-40 text-slate-300 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="py-3 px-4 font-medium">Asset Code</th>
                <th className="py-3 px-4 font-medium">Asset Name &amp; Metadata</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium text-right">Acquisition Cost</th>
                <th className="py-3 px-4 font-medium text-right">PSAK NBV</th>
                <th className="py-3 px-4 font-medium text-right">IFRS NBV</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {paginatedRows.map((a) => {
                const psak = a.books?.find((b: any) => b.bookCode === 'PSAK');
                const ifrs = a.books?.find((b: any) => b.bookCode === 'IFRS');
                const isSelected = selectedAsset?.id === a.id;
                return (
                  <tr
                    key={a.id}
                    onClick={() => handleOpenTwin(a)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-950/30' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3.5 px-4 font-mono-num text-blue-400 whitespace-nowrap">
                      {a.assetCode}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-white">{a.assetName}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {a.category?.name || 'Asset'} · {a.location} · {a.custodian}
                        {a.components?.length > 0 && ` · ${a.components.length} components`}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                      {a.depreciationMethod.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-right text-slate-200 whitespace-nowrap">
                      {formatCompactIDR(a.acquisitionCost)}
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-right text-white whitespace-nowrap">
                      {formatCompactIDR(psak?.netBookValue ?? a.acquisitionCost)}
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-right text-slate-300 whitespace-nowrap">
                      {formatCompactIDR(ifrs?.netBookValue ?? a.acquisitionCost)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          a.status === 'IN_SERVICE'
                            ? 'text-emerald-400'
                            : a.status === 'UNDER_MAINTENANCE'
                              ? 'text-amber-400'
                              : 'text-red-400'
                        }`}
                      >
                        {a.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {paginatedRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No assets match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Digital Asset Twin Full Drawer */}
      {selectedAsset && (
        <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-start gap-4">
              <DeterministicQrSvg code={selectedAsset.barcode || selectedAsset.assetCode} />
              <div>
                <p className="font-mono-num text-xs text-blue-400">
                  DIGITAL ASSET TWIN · {selectedAsset.assetCode} · {selectedAsset.barcode}
                </p>
                <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                  {selectedAsset.assetName}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {twinData?.company?.name || selectedAsset.branch} · {selectedAsset.department} · Cost Center {selectedAsset.costCenter} · Condition {selectedAsset.condition} · Utilization {selectedAsset.utilizationPct}%
                </p>
                {selectedAsset.vendorName && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Vendor: {selectedAsset.vendorName} · PO: {selectedAsset.poNumber || '—'} · Serial: {selectedAsset.serialNumber || '—'}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => {
                setSelectedAsset(null);
                setTwinData(null);
              }}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Twin Sub-Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg w-fit">
            {[
              { id: 'OVERVIEW', label: 'Overview & Timeline', icon: Clock },
              { id: 'BOOKS', label: 'Triple-Book & Components', icon: Layers },
              { id: 'OPS', label: 'Maintenance & Lifecycle', icon: Wrench },
              { id: 'INSURANCE', label: 'Insurance & Documents', icon: Shield },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTwinTab(t.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    twinTab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {twinLoading && (
            <p className="text-xs text-slate-400">Loading complete Digital Asset Twin graph...</p>
          )}

          {/* Tab 1: Overview & Lifecycle Timeline */}
          {twinTab === 'OVERVIEW' && (
            <div className="space-y-5">
              {/* Reliability Snapshot */}
              {twinData?.reliabilitySummary && (
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Operational Reliability &amp; Cost Telemetry
                    </span>
                    <span
                      className={`text-xs font-mono-num ${
                        twinData.reliabilitySummary.dataStatus === 'READY'
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {twinData.reliabilitySummary.dataStatus}
                    </span>
                  </div>
                  {twinData.reliabilitySummary.dataStatus === 'INSUFFICIENT_DATA' ? (
                    <div className="flex items-start gap-2 text-xs text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{twinData.reliabilitySummary.reason}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                      <div>
                        <p className="text-[11px] text-slate-400">MTBF</p>
                        <p className="font-mono-num text-white font-semibold mt-0.5">
                          {twinData.reliabilitySummary.mtbfHours} hrs
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">MTTR</p>
                        <p className="font-mono-num text-white font-semibold mt-0.5">
                          {twinData.reliabilitySummary.mttrHours} hrs
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Availability</p>
                        <p className="font-mono-num text-emerald-400 font-semibold mt-0.5">
                          {twinData.reliabilitySummary.availabilityPct}%
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Total Downtime</p>
                        <p className="font-mono-num text-amber-300 font-semibold mt-0.5">
                          {twinData.reliabilitySummary.totalDowntimeHours} hrs
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Maint. Spend</p>
                        <p className="font-mono-num text-white font-semibold mt-0.5">
                          {formatCompactIDR(twinData.reliabilitySummary.totalMaintenanceCost)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Chronological Lifecycle Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-white uppercase tracking-wide">
                  Chronological Asset Lifecycle Timeline ({twinData?.timeline?.length || 0} events)
                </h4>
                <div className="divide-y divide-slate-800/70 border border-slate-800 rounded-lg max-h-80 overflow-y-auto bg-slate-950/50">
                  {(twinData?.timeline || []).map((ev: any) => (
                    <div key={ev.id} className="p-3 flex items-start justify-between gap-4 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-blue-400">{ev.date}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-[11px] font-semibold text-cyan-400">{ev.eventType}</span>
                          <span className="text-slate-500">·</span>
                          <span className="font-medium text-white">{ev.title}</span>
                        </div>
                        <p className="text-slate-400 mt-1">{ev.detail}</p>
                      </div>
                      {ev.amountIdr !== null && (
                        <span className="font-mono-num text-slate-200 whitespace-nowrap">
                          {formatCompactIDR(ev.amountIdr)}
                        </span>
                      )}
                    </div>
                  ))}
                  {(!twinData?.timeline || twinData.timeline.length === 0) && (
                    <p className="p-4 text-xs text-slate-500">No lifecycle timeline events available.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Triple-Book & Component Accounting */}
          {twinTab === 'BOOKS' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(twinData?.books?.all || selectedAsset.books || []).map((b: any) => (
                  <div
                    key={b.id}
                    className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 space-y-1.5"
                  >
                    <p className="text-xs font-medium text-blue-400">{b.bookCode} Ledger</p>
                    <p className="font-mono-num text-base font-semibold text-white">
                      NBV {formatIDR(b.netBookValue)}
                    </p>
                    <p className="font-mono-num text-[11px] text-slate-400">
                      Accum. Depr {formatIDR(b.accumulatedDepreciation)} · Life {b.usefulLifeMonths} mo
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Method: {b.depreciationMethod.replace(/_/g, ' ')}
                    </p>
                  </div>
                ))}
              </div>

              {/* Component Accounting Section */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Layers className="w-4 h-4 text-blue-400" />
                  <span>Component Accounting Breakdown (PSAK 16 / IAS 16)</span>
                </div>
                <div className="overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3">Code</th>
                        <th className="py-2.5 px-3">Component</th>
                        <th className="py-2.5 px-3 text-right">Cost</th>
                        <th className="py-2.5 px-3 text-right">Useful Life</th>
                        <th className="py-2.5 px-3 text-right">Accum. Depr</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(twinData?.components || selectedAsset.components || []).map((c: any) => (
                        <tr key={c.id}>
                          <td className="py-2.5 px-3 font-mono-num text-blue-400">{c.componentCode}</td>
                          <td className="py-2.5 px-3 text-white">{c.componentName}</td>
                          <td className="py-2.5 px-3 font-mono-num text-right text-slate-200">
                            {formatIDR(c.cost)}
                          </td>
                          <td className="py-2.5 px-3 font-mono-num text-right text-slate-300">
                            {c.usefulLifeMonths} mo
                          </td>
                          <td className="py-2.5 px-3 font-mono-num text-right text-slate-400">
                            {formatIDR(c.accumulatedDepreciation)}
                          </td>
                          <td className="py-2.5 px-3 text-emerald-400">{c.status}</td>
                        </tr>
                      ))}
                      {(!twinData?.components && !selectedAsset.components?.length) ||
                      (twinData?.components?.length === 0) ? (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-slate-500">
                            No sub-components registered. Add components below to track independent useful lives.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>

                <form onSubmit={handleAddComponent} className="flex flex-wrap items-center gap-3 pt-2">
                  <input
                    required
                    placeholder="Component Name (e.g. Control Panel)"
                    value={compName}
                    onChange={(e) => setCompName(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white flex-1 min-w-[180px]"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Cost (IDR)"
                    value={compCost}
                    onChange={(e) => setCompCost(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num w-40"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Life (Mo)"
                    value={compLife}
                    onChange={(e) => setCompLife(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num w-28"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium cursor-pointer"
                  >
                    Add Component
                  </button>
                </form>
              </div>

              {/* Posted Depreciation Schedule History */}
              {(twinData?.depreciationSchedules || []).length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-white">
                    Posted Depreciation Schedules ({twinData.depreciationSchedules.length})
                  </h4>
                  <div className="overflow-x-auto max-h-56 border border-slate-800 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Period</th>
                          <th className="py-2 px-3">Book</th>
                          <th className="py-2 px-3 text-right">Depr. Expense</th>
                          <th className="py-2 px-3 text-right">Closing NBV</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {twinData.depreciationSchedules.map((ds: any) => (
                          <tr key={ds.id}>
                            <td className="py-2 px-3 font-mono-num text-slate-300">{ds.periodCode}</td>
                            <td className="py-2 px-3 text-blue-400">{ds.bookCode}</td>
                            <td className="py-2 px-3 font-mono-num text-right text-amber-300">
                              {formatIDR(ds.depreciationAmount)}
                            </td>
                            <td className="py-2 px-3 font-mono-num text-right text-white">
                              {formatIDR(ds.netBookValue)}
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

          {/* Tab 3: Maintenance, Transfers, Verifications & Valuations */}
          {twinTab === 'OPS' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
                <h4 className="font-semibold text-white">
                  Maintenance Work Orders ({twinData?.maintenance?.length || 0})
                </h4>
                <div className="divide-y divide-slate-800/60 max-h-52 overflow-y-auto">
                  {(twinData?.maintenance || []).map((m: any) => (
                    <div key={m.id} className="py-2 flex justify-between gap-2">
                      <div>
                        <p className="text-white font-medium">
                          {m.workOrderNumber} · {m.maintenanceType}
                        </p>
                        <p className="text-slate-400">{m.description}</p>
                      </div>
                      <div className="text-right font-mono-num">
                        <p className="text-slate-200">{formatCompactIDR(m.totalCost)}</p>
                        <p className="text-amber-400">{m.status}</p>
                      </div>
                    </div>
                  ))}
                  {(!twinData?.maintenance || twinData.maintenance.length === 0) && (
                    <p className="text-slate-500 py-2">No work orders recorded.</p>
                  )}
                </div>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 space-y-2">
                <h4 className="font-semibold text-white">
                  Transfers &amp; Physical Audits ({(twinData?.transfers?.length || 0) + (twinData?.verifications?.length || 0)})
                </h4>
                <div className="divide-y divide-slate-800/60 max-h-52 overflow-y-auto">
                  {(twinData?.transfers || []).map((t: any) => (
                    <div key={t.id} className="py-2">
                      <p className="text-blue-400 font-medium">Transfer ({t.effectiveDate})</p>
                      <p className="text-slate-300">
                        {t.fromBranch} → {t.toBranch} · PIC {t.toCustodian}
                      </p>
                    </div>
                  ))}
                  {(twinData?.verifications || []).map((v: any) => (
                    <div key={v.id} className="py-2">
                      <p className="text-emerald-400 font-medium">
                        QR Audit ({v.conditionAssessment}) · {v.discrepancyStatus}
                      </p>
                      <p className="text-slate-400">{v.actualLocation}</p>
                    </div>
                  ))}
                  {!twinData?.transfers?.length && !twinData?.verifications?.length && (
                    <p className="text-slate-500 py-2">No transfers or QR verification logs yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: Insurance, Warranty & Verified Documents */}
          {twinTab === 'INSURANCE' && (
            <div className="space-y-5 text-xs">
              <div className="space-y-3">
                <h4 className="font-semibold text-white">
                  Active Insurance &amp; Warranty Policies ({twinData?.insurances?.length || 0})
                </h4>
                <div className="overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-left">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 px-3">Policy #</th>
                        <th className="py-2 px-3">Provider &amp; Type</th>
                        <th className="py-2 px-3 text-right">Insured Value</th>
                        <th className="py-2 px-3 text-right">Premium</th>
                        <th className="py-2 px-3">Validity</th>
                        <th className="py-2 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(twinData?.insurances || []).map((ins: any) => (
                        <tr key={ins.id}>
                          <td className="py-2 px-3 font-mono-num text-blue-400">{ins.policyNumber}</td>
                          <td className="py-2 px-3 text-white">
                            {ins.providerName} · {ins.coverageType}
                          </td>
                          <td className="py-2 px-3 font-mono-num text-right text-slate-200">
                            {formatCompactIDR(ins.insuredValue)}
                          </td>
                          <td className="py-2 px-3 font-mono-num text-right text-slate-400">
                            {formatCompactIDR(ins.premiumAmount)}
                          </td>
                          <td className="py-2 px-3 font-mono-num text-slate-300">
                            {ins.startDate} → {ins.endDate}
                          </td>
                          <td className="py-2 px-3 text-emerald-400">{ins.status}</td>
                        </tr>
                      ))}
                      {(!twinData?.insurances || twinData.insurances.length === 0) && (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-slate-500">
                            No insurance or warranty policies attached to this asset.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <form
                  onSubmit={handleAddInsurance}
                  className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end"
                >
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Policy #</label>
                    <input
                      required
                      placeholder="POL-2026-001"
                      value={insForm.policyNumber}
                      onChange={(e) => setInsForm({ ...insForm, policyNumber: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Provider</label>
                    <input
                      required
                      value={insForm.providerName}
                      onChange={(e) => setInsForm({ ...insForm, providerName: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Coverage</label>
                    <select
                      value={insForm.coverageType}
                      onChange={(e) => setInsForm({ ...insForm, coverageType: e.target.value as any })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="ALL_RISK">All Risk</option>
                      <option value="WARRANTY">Warranty</option>
                      <option value="MACHINERY_BREAKDOWN">Machinery Breakdown</option>
                      <option value="LIABILITY">Liability</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Insured Value</label>
                    <input
                      type="number"
                      required
                      value={insForm.insuredValue}
                      onChange={(e) => setInsForm({ ...insForm, insuredValue: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Expiry Date</label>
                    <input
                      type="date"
                      required
                      value={insForm.endDate}
                      onChange={(e) => setInsForm({ ...insForm, endDate: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white font-mono-num"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
                  >
                    Attach Policy
                  </button>
                </form>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <FileText className="w-4 h-4 text-blue-400" />
                  <span>Linked Asset Documents ({twinData?.documents?.length || 0})</span>
                </div>
                <div className="divide-y divide-slate-800/60 border border-slate-800 rounded-lg bg-slate-950/50">
                  {(twinData?.documents || []).map((doc: any) => (
                    <div key={doc.id} className="p-3 flex items-center justify-between">
                      <div>
                        <p className="text-white font-medium">
                          {doc.fileName} ({doc.documentType})
                        </p>
                        <p className="text-slate-400">{doc.summary}</p>
                      </div>
                      <span
                        className={`font-mono-num ${
                          doc.reviewStatus === 'VERIFIED' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {doc.reviewStatus}
                      </span>
                    </div>
                  ))}
                  {(!twinData?.documents || twinData.documents.length === 0) && (
                    <p className="p-3 text-slate-500">
                      No documents linked yet. Upload &amp; verify documents via AI Intelligence → Document Intelligence.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AcquisitionAndCipView({
  acquisitions,
  cipProjects,
  categories,
  selectedCompanyId,
  onRefresh,
}: {
  acquisitions: any[];
  cipProjects: any[];
  categories: any[];
  selectedCompanyId: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [mode, setMode] = useState<'ACQ' | 'CIP'>('ACQ');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const companyCats = categories.filter((c) => c.companyId === selectedCompanyId);
  const [acqForm, setAcqForm] = useState({
    assetName: '',
    poNumber: 'PO-2026-0912',
    invoiceNumber: 'INV-2026-991',
    vendorName: 'PT Industrial Teknologi',
    purchasePrice: '250000000',
    freightCost: '10000000',
    installationCost: '15000000',
    testingCosts: '5000000',
  });

  const [cipForm, setCipForm] = useState({
    projectName: '',
    budgetAmount: '800000000',
    materialCost: '350000000',
    laborCost: '120000000',
    contractorCost: '200000000',
    progressPct: '85',
  });

  const handleCreateAcq = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/acquisitions', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          categoryId: companyCats[0]?.id,
          assetName: acqForm.assetName,
          poNumber: acqForm.poNumber,
          invoiceNumber: acqForm.invoiceNumber,
          vendorName: acqForm.vendorName,
          purchasePrice: Number(acqForm.purchasePrice),
          freightCost: Number(acqForm.freightCost),
          installationCost: Number(acqForm.installationCost),
          testingCosts: Number(acqForm.testingCosts),
        }),
      });
      setAcqForm({ ...acqForm, assetName: '' });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCapitalizeAcq = async (id: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/acquisitions/${id}/capitalize`, { method: 'POST' });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCip = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/cip', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          targetAssetCategoryId: companyCats[0]?.id,
          projectName: cipForm.projectName,
          budgetAmount: Number(cipForm.budgetAmount),
          materialCost: Number(cipForm.materialCost),
          laborCost: Number(cipForm.laborCost),
          contractorCost: Number(cipForm.contractorCost),
          progressPct: Number(cipForm.progressPct),
        }),
      });
      setCipForm({ ...cipForm, projectName: '' });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCapitalizeCip = async (id: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/cip/${id}/capitalize`, { method: 'POST' });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg w-fit">
        <button
          onClick={() => setMode('ACQ')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            mode === 'ACQ' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Acquisition &amp; Capitalization
        </button>
        <button
          onClick={() => setMode('CIP')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            mode === 'CIP' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Construction in Progress (CIP)
        </button>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {mode === 'ACQ' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateAcq}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-4"
          >
            <h3 className="font-display text-sm font-semibold text-white">
              New Acquisition Cost Allocation &amp; Threshold Assessment
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                required
                placeholder="Asset Name"
                value={acqForm.assetName}
                onChange={(e) => setAcqForm({ ...acqForm, assetName: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <input
                required
                placeholder="PO Number"
                value={acqForm.poNumber}
                onChange={(e) => setAcqForm({ ...acqForm, poNumber: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
              <input
                required
                placeholder="Invoice Number"
                value={acqForm.invoiceNumber}
                onChange={(e) => setAcqForm({ ...acqForm, invoiceNumber: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
              <input
                required
                placeholder="Vendor Name"
                value={acqForm.vendorName}
                onChange={(e) => setAcqForm({ ...acqForm, vendorName: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                required
                placeholder="Purchase Price"
                value={acqForm.purchasePrice}
                onChange={(e) => setAcqForm({ ...acqForm, purchasePrice: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
              <input
                type="number"
                placeholder="Freight Cost"
                value={acqForm.freightCost}
                onChange={(e) => setAcqForm({ ...acqForm, freightCost: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
              <input
                type="number"
                placeholder="Installation Cost"
                value={acqForm.installationCost}
                onChange={(e) => setAcqForm({ ...acqForm, installationCost: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
              >
                Assess &amp; Allocate Cost
              </button>
            </div>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800/80">
                <tr>
                  <th className="py-3 px-4">Req #</th>
                  <th className="py-3 px-4">Asset &amp; Vendor</th>
                  <th className="py-3 px-4 text-right">Purchase Price</th>
                  <th className="py-3 px-4 text-right">Attributable Costs</th>
                  <th className="py-3 px-4 text-right">Total Cost</th>
                  <th className="py-3 px-4">Assessment</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {acquisitions.map((q) => {
                  const extra =
                    parseFloat(q.freightCost) +
                    parseFloat(q.installationCost) +
                    parseFloat(q.professionalFees) +
                    parseFloat(q.testingCosts) +
                    parseFloat(q.sitePrepCosts);
                  return (
                    <tr key={q.id}>
                      <td className="py-3 px-4 font-mono-num text-blue-400">{q.requestNumber}</td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-white">{q.assetName}</p>
                        <p className="text-[11px] text-slate-400">
                          {q.vendorName} · {q.poNumber} · {q.invoiceNumber}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-right text-slate-300">
                        {formatCompactIDR(q.purchasePrice)}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-right text-slate-400">
                        {formatCompactIDR(extra)}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-right text-white font-medium">
                        {formatCompactIDR(q.totalCost)}
                      </td>
                      <td className="py-3 px-4 text-emerald-400 font-medium">
                        {q.assessmentResult}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {q.status === 'CAPITALIZED' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Capitalized
                          </span>
                        ) : (
                          <button
                            disabled={busy}
                            onClick={() => handleCapitalizeAcq(q.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
                          >
                            <span>Capitalize</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCip}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <input
              required
              placeholder="CIP Project Name"
              value={cipForm.projectName}
              onChange={(e) => setCipForm({ ...cipForm, projectName: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              required
              placeholder="Budget (IDR)"
              value={cipForm.budgetAmount}
              onChange={(e) => setCipForm({ ...cipForm, budgetAmount: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
            />
            <input
              type="number"
              required
              placeholder="Material Cost"
              value={cipForm.materialCost}
              onChange={(e) => setCipForm({ ...cipForm, materialCost: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
            />
            <input
              type="number"
              placeholder="Labor Cost"
              value={cipForm.laborCost}
              onChange={(e) => setCipForm({ ...cipForm, laborCost: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
            />
            <input
              type="number"
              placeholder="Contractor Cost"
              value={cipForm.contractorCost}
              onChange={(e) => setCipForm({ ...cipForm, contractorCost: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              Register CIP Project
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {cipProjects.map((p) => {
              const totalSpend =
                parseFloat(p.materialCost) +
                parseFloat(p.laborCost) +
                parseFloat(p.contractorCost) +
                parseFloat(p.overheadCost);
              return (
                <div
                  key={p.id}
                  className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono-num text-xs text-blue-400">{p.projectCode}</p>
                      <h4 className="font-display text-sm font-semibold text-white mt-0.5">
                        {p.projectName}
                      </h4>
                    </div>
                    <span className="text-xs font-medium text-amber-400">
                      {p.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Completion Progress</span>
                      <span className="font-mono-num text-white">{p.progressPct}%</span>
                    </div>
                    <div className="h-2 bg-slate-950 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${p.progressPct}%` }}
                        className="h-full bg-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    <div>
                      <span className="text-slate-400">Accumulated CIP:</span>
                      <p className="font-mono-num text-white font-medium">
                        {formatIDR(totalSpend)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Approved Budget:</span>
                      <p className="font-mono-num text-slate-300">{formatIDR(p.budgetAmount)}</p>
                    </div>
                  </div>

                  {p.status !== 'CAPITALIZED' && (
                    <button
                      disabled={busy}
                      onClick={() => handleCapitalizeCip(p.id)}
                      className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
                    >
                      Transfer CIP to Fixed Asset &amp; Post Journal
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
