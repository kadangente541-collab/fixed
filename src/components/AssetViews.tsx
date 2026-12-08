import React, { useState } from 'react';
import { formatCompactIDR, formatIDR } from '../lib/format.ts';
import { useAuth } from './AuthGate.tsx';
import { DeterministicQrSvg } from './Charts.tsx';
import { Plus, Search, X, Layers, CheckCircle2, ArrowRight } from 'lucide-react';

export function AssetRegisterView({
  assets,
  categories,
  selectedCompanyId,
  onRefresh,
}: {
  assets: any[];
  categories: any[];
  selectedCompanyId: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const filtered = assets.filter((a) => {
    const matchStatus = statusFilter === 'ALL' || a.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      a.assetCode.toLowerCase().includes(q) ||
      a.assetName.toLowerCase().includes(q) ||
      a.custodian.toLowerCase().includes(q) ||
      a.location.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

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
      await onRefresh();
      setSelectedAsset(null);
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, asset, custodian..."
              className="bg-slate-900/70 border border-slate-800 rounded-lg pl-9 pr-4 py-2 text-xs text-white w-64 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
            {['ALL', 'IN_SERVICE', 'UNDER_MAINTENANCE', 'DISPOSED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st.replace('_', ' ')}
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
          {error && <p className="text-xs text-red-400">{error}</p>}
        </form>
      )}

      {/* Asset Register Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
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
              {filtered.map((a) => {
                const psak = a.books?.find((b: any) => b.bookCode === 'PSAK');
                const ifrs = a.books?.find((b: any) => b.bookCode === 'IFRS');
                return (
                  <tr
                    key={a.id}
                    onClick={() => setSelectedAsset(a)}
                    className="hover:bg-slate-800/40 cursor-pointer transition-colors"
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
              {filtered.length === 0 && (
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

      {/* Asset Detail & Component Accounting Drawer */}
      {selectedAsset && (
        <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-start gap-4">
              <DeterministicQrSvg code={selectedAsset.barcode || selectedAsset.assetCode} />
              <div>
                <p className="font-mono-num text-xs text-blue-400">
                  {selectedAsset.assetCode} · {selectedAsset.barcode}
                </p>
                <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                  {selectedAsset.assetName}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {selectedAsset.branch} · {selectedAsset.department} · Cost Center {selectedAsset.costCenter} · Utilization {selectedAsset.utilizationPct}%
                </p>
              </div>
            </div>
            <button
              onClick={() => setSelectedAsset(null)}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Dual / Triple Book Values */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {selectedAsset.books?.map((b: any) => (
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
                  {selectedAsset.components?.map((c: any) => (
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
                  {(!selectedAsset.components || selectedAsset.components.length === 0) && (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-500">
                        No sub-components registered. Add components below to track independent useful lives.
                      </td>
                    </tr>
                  )}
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
