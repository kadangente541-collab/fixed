import React, { useState } from 'react';
import { formatCompactIDR, formatIDR } from '../lib/format.ts';
import { useAuth } from './AuthGate.tsx';
import { LeaseMaturityChart } from './Charts.tsx';
import { Sparkles, CheckCircle2, FileText, Plus, Check, XCircle } from 'lucide-react';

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            PSAK 116 / IFRS 16 Lease Portfolio &amp; Contract Intelligence
          </h2>
          <p className="text-xs text-slate-400">
            ROU Assets, Present Value Lease Liabilities, and Effective Interest Schedules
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

      {error && <p className="text-xs text-red-400">{error}</p>}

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

            {/* PSAK 116 Identification Assessment Checkboxes */}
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
              <th className="py-3 px-4">Assessment</th>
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
                <td className="py-3 px-4 text-emerald-400">{l.assessmentResult.replace(/_/g, ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Active Lease Amortization Schedule & Maturity Chart */}
      {activeLease && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Lease Amortization Schedule — {activeLease.contractNumber}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Current Liability {formatCompactIDR(activeLease.currentLiability)} · Non-Current {formatCompactIDR(activeLease.nonCurrentLiability)}
                </p>
              </div>
              <FileText className="w-4 h-4 text-slate-400" />
            </div>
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
      )}
    </div>
  );
}

export function CapexAndLedgerView({
  capex,
  ledger,
  selectedCompanyId,
  onRefresh,
}: {
  capex: any[];
  ledger: any;
  selectedCompanyId: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [tab, setTab] = useState<'JOURNALS' | 'CAPEX' | 'APPROVALS' | 'AUDIT'>('JOURNALS');
  const [dept, setDept] = useState('');
  const [catName, setCatName] = useState('Production Machinery');
  const [budgetAmt, setBudgetAmt] = useState('1000000000');
  const [busy, setBusy] = useState(false);

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  };

  const handleDecideApproval = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(true);
    try {
      await apiFetch(`/api/approvals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: `Decision via Enterprise Finance Terminal` }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg w-fit">
        {[
          { id: 'JOURNALS', label: 'Immutable GL Journals' },
          { id: 'CAPEX', label: 'CAPEX Budgets' },
          { id: 'APPROVALS', label: 'Workflow Approvals' },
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

      {tab === 'JOURNALS' && (
        <div className="space-y-4">
          {(ledger?.entries || []).map((entry: any) => (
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
