import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { exportCsvReport, exportExcelXmlReport, formatCompactIDR, formatIDR } from '../lib/format.ts';
import { useAuth } from './AuthGate.tsx';
import { LeaseMaturityChart } from './Charts.tsx';
import {
  Sparkles,
  CheckCircle2,
  FileText,
  Plus,
  Check,
  XCircle,
  GitBranch,
  Shield,
  Scale,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
} from 'lucide-react';

export function LeaseAccountingView({
  leases,
  selectedCompanyId,
  onRefresh,
}: {
  leases: any[];
  selectedCompanyId: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [selectedLeaseId, setSelectedLeaseId] = useState<string>(leases[0]?.id || '');
  const [showNew, setShowNew] = useState(false);
  const [showModify, setShowModify] = useState(false);
  const [contractText, setContractText] = useState(
    'Perjanjian Sewa Gudang Pendingin Blok D antara PT Kawasan Logistik Tbk (Lessor) dan PT Nusantara Logistik Maritim (Lessee), periode sewa 60 bulan mulai 2026-01-01 sampai 2030-12-31. Pembayaran sewa tahunan sebesar Rp 100.000.000 dibayar setiap akhir tahun dengan Incremental Borrowing Rate 10% per tahun. Aset teridentifikasi spesifik tanpa hak substitusi pemasok.'
  );
  const [extracting, setExtracting] = useState(false);
  const [riskAlerts, setRiskAlerts] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    contractTitle: '',
    lessorName: '',
    assetDescription: '',
    commencementDate: '2026-01-01',
    endDate: '2030-12-31',
    leaseTermMonths: '60',
    paymentAmount: '100000000',
    paymentFrequency: 'ANNUAL',
    paymentTiming: 'END',
    discountRateAnnual: '10',
    hasIdentifiedAsset: true,
    hasEconomicBenefit: true,
    hasRightToDirect: true,
    supplierSubstitutionRight: false,
    humanValidated: false,
  });

  const activeLease = leases.find((l) => l.id === selectedLeaseId) || leases[0];

  const [modForm, setModForm] = useState({
    modificationType: 'REMESAUREMENT' as 'REMESAUREMENT' | 'SCOPE_EXPANSION' | 'EARLY_TERMINATION',
    modificationDate: new Date().toISOString().slice(0, 10),
    newPaymentAmount: '110000000',
    newRemainingMonths: '48',
    newDiscountRate: '9.5',
    notes: 'Rent escalation / scope adjustment under PSAK 116',
  });

  useEffect(() => {
    if (activeLease) {
      setModForm((prev) => ({
        ...prev,
        newPaymentAmount: String(Math.round(Number(activeLease.paymentAmount || 100000000))),
        newRemainingMonths: String(Math.max(12, Number(activeLease.leaseTermMonths || 48))),
        newDiscountRate: String(Number(activeLease.discountRateAnnual || 10)),
      }));
    }
  }, [activeLease]);

  const handleExtractContract = async () => {
    setExtracting(true);
    setError(null);
    try {
      const res = await apiFetch('/api/ai/extract-lease', {
        method: 'POST',
        body: JSON.stringify({ contractText }),
      });
      const e = res.extracted;
      setForm((prev) => ({
        ...prev,
        contractTitle: e.contractTitle || prev.contractTitle,
        lessorName: e.lessorName || prev.lessorName,
        assetDescription: e.assetDescription || prev.assetDescription,
        commencementDate: e.commencementDate || prev.commencementDate,
        endDate: e.endDate || prev.endDate,
        leaseTermMonths: String(e.leaseTermMonths || 60),
        paymentAmount: String(e.paymentAmount || 100000000),
        paymentFrequency: ['ANNUAL', 'MONTHLY', 'QUARTERLY'].includes(e.paymentFrequency)
          ? e.paymentFrequency
          : 'ANNUAL',
        paymentTiming: ['END', 'BEGINNING'].includes(e.paymentTiming) ? e.paymentTiming : 'END',
        discountRateAnnual: String(e.discountRateAnnual || 10),
        hasIdentifiedAsset: Boolean(e.hasIdentifiedAsset),
        hasEconomicBenefit: Boolean(e.hasEconomicBenefit),
        hasRightToDirect: Boolean(e.hasRightToDirect),
        supplierSubstitutionRight: Boolean(e.supplierSubstitutionRight),
        humanValidated: false,
      }));
      setRiskAlerts(e.riskAlerts || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setExtracting(false);
    }
  };

  const handleCreateLease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.humanValidated) {
      setError('Human controller validation is mandatory before initial recognition.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/leases', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          contractTitle: form.contractTitle,
          lessorName: form.lessorName,
          assetDescription: form.assetDescription,
          commencementDate: form.commencementDate,
          endDate: form.endDate,
          leaseTermMonths: Number(form.leaseTermMonths),
          paymentAmount: Number(form.paymentAmount),
          paymentFrequency: form.paymentFrequency,
          paymentTiming: form.paymentTiming,
          discountRateAnnual: Number(form.discountRateAnnual),
          hasIdentifiedAsset: form.hasIdentifiedAsset,
          hasEconomicBenefit: form.hasEconomicBenefit,
          hasRightToDirect: form.hasRightToDirect,
          supplierSubstitutionRight: form.supplierSubstitutionRight,
        }),
      });
      setShowNew(false);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePayPeriod = async (leaseId: string, scheduleId: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/leases/${leaseId}/pay-period`, {
        method: 'POST',
        body: JSON.stringify({ scheduleId }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleModifyLease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLease) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/leases/${activeLease.id}/modify`, {
        method: 'POST',
        body: JSON.stringify({
          modificationType: modForm.modificationType,
          modificationDate: modForm.modificationDate,
          newPaymentAmount: Number(modForm.newPaymentAmount),
          newRemainingMonths: Number(modForm.newRemainingMonths),
          newDiscountRate: Number(modForm.newDiscountRate),
          notes: modForm.notes,
        }),
      });
      setShowModify(false);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            PSAK 116 / IFRS 16 Lease Portfolio &amp; Contract Intelligence
          </h2>
          <p className="text-xs text-slate-400">
            ROU Assets, Present Value Lease Liabilities, Modifications/Terminations, and Effective Interest Schedules
          </p>
        </div>
        <button
          onClick={() => setShowNew(!showNew)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Lease &amp; AI Extraction</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-lg px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {showNew && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-6 space-y-5">
          {/* AI Contract Clause Extractor */}
          <div className="space-y-2 pb-5 border-b border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400" />
                <span>AI Lease Contract Clause Extraction (Requires Human Validation)</span>
              </h3>
              <button
                type="button"
                disabled={extracting}
                onClick={handleExtractContract}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 text-xs font-medium cursor-pointer"
              >
                {extracting ? 'Extracting Clauses...' : 'Extract Terms with Gemini'}
              </button>
            </div>
            <textarea
              rows={3}
              value={contractText}
              onChange={(e) => setContractText(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200"
            />
            {riskAlerts.length > 0 && (
              <div className="text-xs text-amber-400 space-y-1">
                {riskAlerts.map((r, i) => (
                  <p key={i}>Risk Alert: {r}</p>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleCreateLease} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                placeholder="Contract Title"
                value={form.contractTitle}
                onChange={(e) => setForm({ ...form, contractTitle: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <input
                required
                placeholder="Lessor Name"
                value={form.lessorName}
                onChange={(e) => setForm({ ...form, lessorName: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <input
                required
                placeholder="Identified Asset Description"
                value={form.assetDescription}
                onChange={(e) => setForm({ ...form, assetDescription: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
              <div>
                <label className="text-[11px] text-slate-400">Lease Term (Months)</label>
                <input
                  type="number"
                  required
                  value={form.leaseTermMonths}
                  onChange={(e) => setForm({ ...form, leaseTermMonths: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">Periodic Payment (IDR)</label>
                <input
                  type="number"
                  required
                  value={form.paymentAmount}
                  onChange={(e) => setForm({ ...form, paymentAmount: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">Discount Rate (% Annual)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.discountRateAnnual}
                  onChange={(e) => setForm({ ...form, discountRateAnnual: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
                />
              </div>
              <select
                value={form.paymentFrequency}
                onChange={(e) => setForm({ ...form, paymentFrequency: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="ANNUAL">Annual</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="MONTHLY">Monthly</option>
              </select>
              <select
                value={form.paymentTiming}
                onChange={(e) => setForm({ ...form, paymentTiming: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="END">End of Period (Arrears)</option>
                <option value="BEGINNING">Beginning of Period (Advance)</option>
              </select>
              <input
                type="date"
                value={form.commencementDate}
                onChange={(e) => setForm({ ...form, commencementDate: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-300 pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasIdentifiedAsset}
                  onChange={(e) => setForm({ ...form, hasIdentifiedAsset: e.target.checked })}
                />
                <span>Identified Asset</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasEconomicBenefit}
                  onChange={(e) => setForm({ ...form, hasEconomicBenefit: e.target.checked })}
                />
                <span>Right to Economic Benefits</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasRightToDirect}
                  onChange={(e) => setForm({ ...form, hasRightToDirect: e.target.checked })}
                />
                <span>Right to Direct Use</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-amber-300">
                <input
                  type="checkbox"
                  checked={form.humanValidated}
                  onChange={(e) => setForm({ ...form, humanValidated: e.target.checked })}
                />
                <span>Controller Validated Contract Terms (Required)</span>
              </label>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
              >
                {busy ? 'Calculating PV & Posting...' : 'Recognize ROU & Lease Liability'}
              </button>
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lease Contract Selector Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-3 px-4">Contract #</th>
              <th className="py-3 px-4">Title &amp; Lessor</th>
              <th className="py-3 px-4">Terms</th>
              <th className="py-3 px-4 text-right">ROU Carrying</th>
              <th className="py-3 px-4 text-right">Lease Liability</th>
              <th className="py-3 px-4">Assessment / Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {leases.map((l) => (
              <tr
                key={l.id}
                onClick={() => setSelectedLeaseId(l.id)}
                className={`cursor-pointer transition-colors ${
                  activeLease?.id === l.id ? 'bg-blue-950/30' : 'hover:bg-slate-800/30'
                }`}
              >
                <td className="py-3 px-4 font-mono-num text-blue-400">{l.contractNumber}</td>
                <td className="py-3 px-4">
                  <p className="font-medium text-white">{l.contractTitle}</p>
                  <p className="text-[11px] text-slate-400">
                    {l.lessorName} · {l.commencementDate} to {l.endDate}
                  </p>
                </td>
                <td className="py-3 px-4 text-slate-300">
                  {formatCompactIDR(l.paymentAmount)} / {l.paymentFrequency} · {l.discountRateAnnual}% IBR
                </td>
                <td className="py-3 px-4 font-mono-num text-right text-white">
                  {formatCompactIDR(l.rouCarryingAmount)}
                </td>
                <td className="py-3 px-4 font-mono-num text-right text-amber-300">
                  {formatCompactIDR(l.outstandingLiability)}
                </td>
                <td className="py-3 px-4">
                  <span className={l.status === 'TERMINATED' ? 'text-red-400' : 'text-emerald-400'}>
                    {l.status} · {l.assessmentResult.replace(/_/g, ' ')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Active Lease Amortization Schedule, Modification Engine & Maturity Chart */}
      {activeLease && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Lease Amortization Schedule — {activeLease.contractNumber}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Current Liability {formatCompactIDR(activeLease.currentLiability)} · Non-Current {formatCompactIDR(activeLease.nonCurrentLiability)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {activeLease.status !== 'TERMINATED' && (
                    <button
                      type="button"
                      onClick={() => setShowModify(!showModify)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-medium cursor-pointer"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>Modify / Terminate (PSAK 116)</span>
                    </button>
                  )}
                  <FileText className="w-4 h-4 text-slate-400" />
                </div>
              </div>

              {showModify && activeLease.status !== 'TERMINATED' && (
                <form
                  onSubmit={handleModifyLease}
                  className="p-4 bg-slate-950/80 border-b border-slate-800 grid grid-cols-1 md:grid-cols-6 gap-3 items-end text-xs"
                >
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Modification Type</label>
                    <select
                      value={modForm.modificationType}
                      onChange={(e) => setModForm({ ...modForm, modificationType: e.target.value as any })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-white"
                    >
                      <option value="REMESAUREMENT">Remeasurement</option>
                      <option value="SCOPE_EXPANSION">Scope Expansion</option>
                      <option value="EARLY_TERMINATION">Early Termination</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Effective Date</label>
                    <input
                      type="date"
                      value={modForm.modificationDate}
                      onChange={(e) => setModForm({ ...modForm, modificationDate: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">New Payment</label>
                    <input
                      type="number"
                      disabled={modForm.modificationType === 'EARLY_TERMINATION'}
                      value={modForm.newPaymentAmount}
                      onChange={(e) => setModForm({ ...modForm, newPaymentAmount: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Rem. Months</label>
                    <input
                      type="number"
                      disabled={modForm.modificationType === 'EARLY_TERMINATION'}
                      value={modForm.newRemainingMonths}
                      onChange={(e) => setModForm({ ...modForm, newRemainingMonths: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Revised IBR %</label>
                    <input
                      type="number"
                      step="0.01"
                      value={modForm.newDiscountRate}
                      onChange={(e) => setModForm({ ...modForm, newDiscountRate: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-white font-mono-num"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className={`px-3 py-1.5 rounded text-white font-medium cursor-pointer ${
                      modForm.modificationType === 'EARLY_TERMINATION'
                        ? 'bg-red-600 hover:bg-red-500'
                        : 'bg-blue-600 hover:bg-blue-500'
                    }`}
                  >
                    Post Remeasurement
                  </button>
                </form>
              )}

              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">Payment</th>
                      <th className="py-2.5 px-3 text-right">Interest</th>
                      <th className="py-2.5 px-3 text-right">Principal</th>
                      <th className="py-2.5 px-3 text-right">Closing Liab.</th>
                      <th className="py-2.5 px-3 text-right">ROU Closing</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(activeLease.schedules || []).map((row: any) => (
                      <tr key={row.id}>
                        <td className="py-2.5 px-3 font-mono-num text-slate-400">{row.periodNumber}</td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-300">{row.periodDate}</td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-slate-200">
                          {formatCompactIDR(row.leasePayment)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-amber-400">
                          {formatCompactIDR(row.interestExpense)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-blue-400">
                          {formatCompactIDR(row.principalReduction)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-white">
                          {formatCompactIDR(row.closingLiability)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-right text-slate-300">
                          {formatCompactIDR(row.closingRouAsset)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {row.paymentStatus === 'PAID' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" /> Paid
                            </span>
                          ) : activeLease.status === 'TERMINATED' ? (
                            <span className="text-slate-500">Terminated</span>
                          ) : (
                            <button
                              disabled={busy}
                              onClick={() => handlePayPeriod(activeLease.id, row.id)}
                              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] cursor-pointer"
                            >
                              Post Payment
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-white">
                Lease Payment Maturity Profile
              </h3>
              <LeaseMaturityChart schedules={activeLease.schedules || []} />
            </div>
          </div>

          {(activeLease.modifications || []).length > 0 && (
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-800/80">
                <h4 className="font-display text-xs font-semibold text-white">
                  Lease Modification &amp; Remeasurement History (PSAK 116)
                </h4>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4 text-right">New Payment</th>
                    <th className="py-2.5 px-4 text-right">Liability Delta</th>
                    <th className="py-2.5 px-4 text-right">ROU Delta</th>
                    <th className="py-2.5 px-4 text-right">Gain/Loss</th>
                    <th className="py-2.5 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {activeLease.modifications.map((m: any) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-4 font-mono-num text-slate-300">{m.modificationDate}</td>
                      <td className="py-2.5 px-4 text-amber-300">{m.modificationType}</td>
                      <td className="py-2.5 px-4 font-mono-num text-right text-slate-200">
                        {formatCompactIDR(m.newPaymentAmount)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-right text-blue-400">
                        {formatCompactIDR(m.liabilityDelta)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-right text-cyan-400">
                        {formatCompactIDR(m.rouDelta)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-right text-emerald-400">
                        {formatCompactIDR(m.gainLoss)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-400">{m.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CapexAndLedgerView({
  capex,
  ledger,
  selectedCompanyId,
  consolidated = true,
  companyName = 'Enterprise Group',
  userEmail = 'controller',
  onRefresh,
}: {
  capex: any[];
  ledger: any;
  selectedCompanyId: string;
  consolidated?: boolean;
  companyName?: string;
  userEmail?: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [tab, setTab] = useState<'JOURNALS' | 'TRIAL_BALANCE' | 'CAPEX' | 'APPROVALS' | 'GOVERNANCE' | 'AUDIT'>('JOURNALS');
  const [dept, setDept] = useState('');
  const [catName, setCatName] = useState('Production Machinery');
  const [budgetAmt, setBudgetAmt] = useState('1000000000');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Journals pagination
  const [jPage, setJPage] = useState(1);
  const jPageSize = 15;
  const entries = ledger?.entries || [];
  const jTotalPages = Math.max(1, Math.ceil(entries.length / jPageSize));
  const pagedJournals = useMemo(
    () => entries.slice((jPage - 1) * jPageSize, jPage * jPageSize),
    [entries, jPage]
  );

  // Trial Balance state
  const [tbBook, setTbBook] = useState<'PSAK' | 'IFRS' | 'FISCAL' | 'ALL'>('PSAK');
  const [trialBalance, setTrialBalance] = useState<any | null>(null);
  const [tbLoading, setTbLoading] = useState(false);

  // Governance & RBAC state
  const [govData, setGovData] = useState<any | null>(null);
  const [govLoading, setGovLoading] = useState(false);

  const loadTrialBalance = useCallback(async () => {
    if (!selectedCompanyId) return;
    setTbLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/governance/trial-balance?companyId=${encodeURIComponent(selectedCompanyId)}&consolidated=${Boolean(consolidated)}&bookCode=${tbBook}`
      );
      setTrialBalance(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load trial balance.');
    } finally {
      setTbLoading(false);
    }
  }, [apiFetch, selectedCompanyId, consolidated, tbBook]);

  const loadGovernance = useCallback(async () => {
    setGovLoading(true);
    try {
      const res = await apiFetch('/api/governance/overview');
      setGovData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load RBAC matrix.');
    } finally {
      setGovLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (tab === 'TRIAL_BALANCE') loadTrialBalance();
    if (tab === 'GOVERNANCE') loadGovernance();
  }, [tab, loadTrialBalance, loadGovernance]);

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/capex', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          fiscalYear: 2026,
          department: dept,
          categoryName: catName,
          budgetAmount: Number(budgetAmt),
        }),
      });
      setDept('');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDecideApproval = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/approvals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: `Decision via Enterprise Finance Terminal` }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Approval decision blocked by governance/RBAC rule.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchRole = async (newRole: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/governance/active-role', {
        method: 'POST',
        body: JSON.stringify({ role: newRole }),
      });
      await Promise.all([loadGovernance(), onRefresh()]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg w-fit">
        {[
          { id: 'JOURNALS', label: 'Immutable GL Journals' },
          { id: 'TRIAL_BALANCE', label: 'Trial Balance' },
          { id: 'CAPEX', label: 'CAPEX Budgets' },
          { id: 'APPROVALS', label: 'Workflow Approvals' },
          { id: 'GOVERNANCE', label: 'RBAC & Governance Matrix' },
          { id: 'AUDIT', label: 'Integration & Audit Trail' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-lg px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {tab === 'JOURNALS' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 bg-slate-900/60 border border-slate-800/80 rounded-xl px-4 py-2.5">
            <span>
              Showing {entries.length === 0 ? 0 : (jPage - 1) * jPageSize + 1}–
              {Math.min(jPage * jPageSize, entries.length)} of {entries.length} balanced journals
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={jPage <= 1}
                onClick={() => setJPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded bg-slate-950 border border-slate-800 disabled:opacity-40 text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-white">
                {jPage} / {jTotalPages}
              </span>
              <button
                type="button"
                disabled={jPage >= jTotalPages}
                onClick={() => setJPage((p) => Math.min(jTotalPages, p + 1))}
                className="p-1 rounded bg-slate-950 border border-slate-800 disabled:opacity-40 text-slate-300 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {pagedJournals.map((entry: any) => (
            <div
              key={entry.id}
              className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div>
                  <span className="font-mono-num text-xs font-semibold text-blue-400">
                    {entry.journalNumber}
                  </span>
                  <span className="text-xs text-slate-400 ml-3">
                    {entry.bookCode} Book · Period {entry.periodCode} · {entry.postingDate}
                  </span>
                  <p className="text-sm font-medium text-white mt-0.5">{entry.description}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono-num text-xs text-emerald-400">
                    Dr {formatIDR(entry.totalDebit)} = Cr {formatIDR(entry.totalCredit)}
                  </p>
                  <p className="text-[11px] text-slate-500">Immutable Posted Entry</p>
                </div>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="py-1.5">Account</th>
                    <th className="py-1.5">Cost Center</th>
                    <th className="py-1.5 text-right">Debit</th>
                    <th className="py-1.5 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {(entry.lines || []).map((line: any) => (
                    <tr key={line.id}>
                      <td className="py-1.5 text-slate-200">
                        <span className="font-mono-num text-slate-400 mr-2">{line.accountCode}</span>
                        {line.accountName}
                      </td>
                      <td className="py-1.5 font-mono-num text-slate-400">{line.costCenter}</td>
                      <td className="py-1.5 font-mono-num text-right text-slate-200">
                        {parseFloat(line.debit) > 0 ? formatIDR(line.debit) : '—'}
                      </td>
                      <td className="py-1.5 font-mono-num text-right text-slate-200">
                        {parseFloat(line.credit) > 0 ? formatIDR(line.credit) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {tab === 'TRIAL_BALANCE' && (
        <div className="space-y-4">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                <Scale className="w-4 h-4 text-blue-400" />
                <span>General Ledger Trial Balance ({trialBalance?.companyScope || companyName})</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Aggregated directly from posted journal lines across {trialBalance?.entryCount || 0} immutable entries
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={tbBook}
                onChange={(e) => setTbBook(e.target.value as any)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white"
              >
                <option value="PSAK">PSAK Book</option>
                <option value="IFRS">IFRS Book</option>
                <option value="FISCAL">Fiscal Book</option>
                <option value="ALL">All Books</option>
              </select>
              <button
                type="button"
                onClick={loadTrialBalance}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${tbLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              {trialBalance?.accounts && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      exportCsvReport(
                        `Trial_Balance_${tbBook}`,
                        { companyName, book: tbBook, period: '2026-12', generatedBy: userEmail },
                        ['Account Code', 'Account Name', 'Total Debit', 'Total Credit', 'Net Balance'],
                        trialBalance.accounts.map((a: any) => [
                          a.accountCode,
                          a.accountName,
                          a.totalDebit,
                          a.totalCredit,
                          a.netBalance,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportExcelXmlReport(
                        `Trial_Balance_${tbBook}`,
                        { companyName, book: tbBook, period: '2026-12', generatedBy: userEmail },
                        ['Account Code', 'Account Name', 'Total Debit', 'Total Credit', 'Net Balance'],
                        trialBalance.accounts.map((a: any) => [
                          a.accountCode,
                          a.accountName,
                          a.totalDebit,
                          a.totalCredit,
                          a.netBalance,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Excel (.xls)
                  </button>
                </>
              )}
            </div>
          </div>

          {trialBalance && (
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono-num text-slate-300">
                  Total Debit: <strong className="text-white">{formatIDR(trialBalance.grandDebit)}</strong> · Total Credit:{' '}
                  <strong className="text-white">{formatIDR(trialBalance.grandCredit)}</strong>
                </span>
                <span className={trialBalance.isBalanced ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                  {trialBalance.isBalanced ? 'TRIAL BALANCE VERIFIED (Dr = Cr)' : 'OUT OF BALANCE'}
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Account Code</th>
                    <th className="py-3 px-4">Account Name</th>
                    <th className="py-3 px-4 text-right">Debit</th>
                    <th className="py-3 px-4 text-right">Credit</th>
                    <th className="py-3 px-4 text-right">Net Balance (Dr - Cr)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {trialBalance.accounts.map((acc: any) => (
                    <tr key={acc.accountCode}>
                      <td className="py-2.5 px-4 font-mono-num text-blue-400">{acc.accountCode}</td>
                      <td className="py-2.5 px-4 text-white">{acc.accountName}</td>
                      <td className="py-2.5 px-4 font-mono-num text-right text-slate-200">
                        {formatIDR(acc.totalDebit)}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-right text-slate-200">
                        {formatIDR(acc.totalCredit)}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-mono-num text-right font-medium ${
                          acc.netBalance >= 0 ? 'text-cyan-300' : 'text-amber-300'
                        }`}
                      >
                        {formatIDR(acc.netBalance)}
                      </td>
                    </tr>
                  ))}
                  {trialBalance.accounts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No posted journal lines found for {tbBook} book.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'CAPEX' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddBudget}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <input
              required
              placeholder="Department"
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <input
              required
              placeholder="Asset Category"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              required
              value={budgetAmt}
              onChange={(e) => setBudgetAmt(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono-num"
            />
            <button
              disabled={busy}
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              Allocate CAPEX Budget
            </button>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Budget</th>
                  <th className="py-3 px-4 text-right">Committed</th>
                  <th className="py-3 px-4 text-right">Actual</th>
                  <th className="py-3 px-4 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {capex.map((c) => {
                  const variance = parseFloat(c.budgetAmount) - parseFloat(c.actualAmount);
                  return (
                    <tr key={c.id}>
                      <td className="py-3 px-4 font-medium text-white">{c.department}</td>
                      <td className="py-3 px-4 text-slate-300">{c.categoryName}</td>
                      <td className="py-3 px-4 font-mono-num text-right text-slate-200">
                        {formatCompactIDR(c.budgetAmount)}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-right text-amber-400">
                        {formatCompactIDR(c.committedAmount)}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-right text-emerald-400">
                        {formatCompactIDR(c.actualAmount)}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-right text-blue-400">
                        {formatCompactIDR(variance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'APPROVALS' && (
        <div className="space-y-3">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl px-4 py-3 text-xs text-slate-300">
            <strong>Maker-Checker Control Active:</strong> Transaksi bernilai di atas batas otorisasi membutuhkan persetujuan oleh operator dengan role yang sesuai dan email yang berbeda dari pembuat transaksi (self-approval diblokir oleh backend).
          </div>
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Transaction</th>
                  <th className="py-3 px-4">Requested By</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(ledger?.approvals || []).map((app: any) => (
                  <tr key={app.id}>
                    <td className="py-3 px-4">
                      <p className="font-medium text-white">{app.title}</p>
                      <p className="text-[11px] text-slate-400">
                        {app.transactionType} · Required Role: {app.requiredRole}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{app.requestedBy}</td>
                    <td className="py-3 px-4 font-mono-num text-right text-white">
                      {formatCompactIDR(app.amount)}
                    </td>
                    <td className="py-3 px-4 text-amber-400">{app.status}</td>
                    <td className="py-3 px-4 text-right">
                      {app.status === 'PENDING' ? (
                        <div className="inline-flex gap-2">
                          <button
                            disabled={busy}
                            onClick={() => handleDecideApproval(app.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Approve
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => handleDecideApproval(app.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">By {app.reviewedBy}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'GOVERNANCE' && (
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-400" />
                  <span>Enterprise RBAC &amp; Segregation of Duties Control Center</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Switch active operator role in real time to verify server-side permission enforcement and monetary approval limits.
                </p>
              </div>
              {govData?.activeOperator && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Active Role:</span>
                  <select
                    disabled={busy || govLoading}
                    value={govData.activeOperator.activeRole}
                    onChange={(e) => handleSwitchRole(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white font-semibold"
                  >
                    {(govData.roles || []).map((r: any) => (
                      <option key={r.role} value={r.role}>
                        {r.role} — {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {govData?.activeOperator?.roleDefinition && (
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 text-xs space-y-1.5">
                <p className="text-white font-semibold">
                  {govData.activeOperator.roleDefinition.role} ({govData.activeOperator.roleDefinition.label})
                </p>
                <p className="text-slate-400">{govData.activeOperator.roleDefinition.description}</p>
                <p className="font-mono-num text-cyan-400">
                  Approval Limit:{' '}
                  {govData.activeOperator.roleDefinition.approvalLimitIdr > 0
                    ? formatIDR(govData.activeOperator.roleDefinition.approvalLimitIdr)
                    : 'No Monetary Approval Authority'}
                </p>
                <p className="text-[11px] text-slate-400">
                  Granted Permissions: {govData.activeOperator.roleDefinition.permissions.join(' · ')}
                </p>
              </div>
            )}
          </div>

          {govData?.roles && (
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Role Code</th>
                      <th className="py-3 px-4">Title &amp; Scope</th>
                      <th className="py-3 px-4 text-right">Approval Limit</th>
                      <th className="py-3 px-4">Key Permissions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {govData.roles.map((r: any) => {
                      const isCurrent = govData.activeOperator?.activeRole === r.role;
                      return (
                        <tr key={r.role} className={isCurrent ? 'bg-blue-950/30' : ''}>
                          <td className="py-3 px-4 font-mono-num text-blue-400 font-semibold whitespace-nowrap">
                            {r.role}
                            {isCurrent && <span className="text-emerald-400 ml-2">(ACTIVE)</span>}
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-white font-medium">{r.label}</p>
                            <p className="text-[11px] text-slate-400">{r.description}</p>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-right text-slate-200 whitespace-nowrap">
                            {r.approvalLimitIdr > 0 ? formatCompactIDR(r.approvalLimitIdr) : '—'}
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-300">
                            {r.permissions.join(' · ')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'AUDIT' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white">
              Financial System Integration Logs
            </h3>
            <div className="divide-y divide-slate-800/60 text-xs max-h-96 overflow-y-auto">
              {(ledger?.integrations || []).map((log: any) => (
                <div key={log.id} className="py-2.5 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="font-medium text-blue-400">
                      {log.adapter} · {log.direction}
                    </span>
                    <span className="font-mono-num text-emerald-400">{log.status}</span>
                  </div>
                  <p className="text-slate-300">{log.payloadSummary}</p>
                  <p className="font-mono-num text-[11px] text-slate-500">{log.referenceNumber}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white">
              Immutable Audit Trail
            </h3>
            <div className="divide-y divide-slate-800/60 text-xs max-h-96 overflow-y-auto">
              {(ledger?.audits || []).map((a: any) => (
                <div key={a.id} className="py-2.5 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="font-medium text-white">{a.action}</span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      {new Date(a.createdAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-slate-400">{a.reason}</p>
                  <p className="text-[11px] text-slate-500">
                    Actor: {a.userEmail} · Entity: {a.entity}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
