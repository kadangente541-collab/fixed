import React, { useState } from 'react';
import { exportCsvReport, formatCompactIDR, formatIDR } from '../lib/format.ts';
import { useAuth } from './AuthGate.tsx';
import { Sparkles, Download, Printer, ShieldCheck, CheckCircle2, AlertCircle, Play } from 'lucide-react';

export function AiIntelligenceView({
  insights,
  selectedCompanyId,
  onRefresh,
}: {
  insights: any[];
  selectedCompanyId: string;
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [module, setModule] = useState('Executive AI Briefing');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modules = [
    'Executive AI Briefing',
    'Asset Financial Analyst',
    'Depreciation Analyst',
    'Lease Financial Analyst',
    'Maintenance Predictor',
    'Cost Detective',
    'CAPEX Intelligence',
    'Replacement Intelligence',
  ];

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ companyId: selectedCompanyId, module, question }),
      });
      setQuestion('');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (id: string, status: 'ACKNOWLEDGED' | 'DISMISSED') => {
    await apiFetch(`/api/ai/insights/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-400" />
              <span>AI Financial Analyst &amp; Predictive Intelligence</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Grounded in live PostgreSQL balances · Governance: AI cannot post journals or alter book values
            </p>
          </div>
        </div>

        <form onSubmit={handleAnalyze} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={module}
            onChange={(e) => setModule(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
          >
            {modules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about depreciation variance, lease maturity, CAPEX risk..."
            className="md:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
          >
            {busy ? 'Generating Briefing...' : 'Run Grounded Analysis'}
          </button>
        </form>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>

      {/* WHAT / SO WHAT / WHY / NOW WHAT Insight Cards */}
      <div className="space-y-4">
        {insights.map((ins) => (
          <div
            key={ins.id}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-3">
              <div>
                <p className="text-xs text-blue-400 font-medium">
                  {ins.module} · Confidence {ins.confidencePct}% · Model {ins.modelUsed}
                </p>
                <h3 className="font-display text-base font-semibold text-white mt-0.5">
                  {ins.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {ins.humanApprovalStatus === 'PENDING_REVIEW' ? (
                  <>
                    <button
                      onClick={() => handleReview(ins.id, 'ACKNOWLEDGED')}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    >
                      Acknowledge
                    </button>
                    <button
                      onClick={() => handleReview(ins.id, 'DISMISSED')}
                      className="px-3 py-1.5 rounded bg-slate-800 text-slate-300 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </>
                ) : (
                  <span className="text-slate-400">{ins.humanApprovalStatus}</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-slate-200">WHAT (Observation)</p>
                <p className="text-slate-400 leading-relaxed">{ins.whatSummary}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-amber-300">SO WHAT (Financial Impact)</p>
                <p className="text-slate-400 leading-relaxed">{ins.soWhatImpact}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-blue-300">WHY (Root Cause)</p>
                <p className="text-slate-400 leading-relaxed">{ins.whyCause}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-emerald-300">NOW WHAT (Recommended Action)</p>
                <p className="text-slate-400 leading-relaxed">{ins.nowWhatAction}</p>
              </div>
            </div>

            {ins.evidenceJson?.evidenceItems?.length > 0 && (
              <div className="pt-2 border-t border-slate-800/60 text-[11px] text-slate-400">
                Evidence: {ins.evidenceJson.evidenceItems.join(' · ')}
              </div>
            )}
          </div>
        ))}
        {insights.length === 0 && (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-8 text-center text-xs text-slate-500">
            Select an AI analyst module above to generate a live WHAT / SO WHAT / WHY / NOW WHAT briefing grounded in your PostgreSQL balances.
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportsAndAuditGateView({
  companyName,
  userEmail,
  assets,
  leases,
  reconcileData,
  ledger,
  registryData,
}: {
  companyName: string;
  userEmail: string;
  assets: any[];
  leases: any[];
  reconcileData: any;
  ledger: any;
  registryData: any;
}) {
  const { apiFetch } = useAuth();
  const [testRun, setTestRun] = useState<any | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  const handleRunTests = async () => {
    setRunningTests(true);
    try {
      const res = await apiFetch('/api/audit/run-tests', { method: 'POST' });
      setTestRun(res);
    } finally {
      setRunningTests(false);
    }
  };

  const phases = registryData?.phases || [];
  const features = registryData?.features || [];

  const totalFeatures = features.length;
  const verifiedFeatures = features.filter((f: any) => f.overallStatus === 'ACTIVE_VERIFIED').length;

  return (
    <div className="space-y-8">
      {/* Traceable Reporting & Export Engine */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Financial &amp; Operational Reporting Engine
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              All exports include company metadata, accounting book, period, timestamp, and source traceability
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer no-print"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            onClick={() =>
              exportCsvReport(
                'Fixed_Asset_Register',
                { companyName, book: 'PSAK / IFRS / FISCAL', period: '2026-12', generatedBy: userEmail },
                ['Asset Code', 'Asset Name', 'Location', 'Method', 'Acquisition Cost', 'PSAK NBV', 'Status'],
                assets.map((a) => [
                  a.assetCode,
                  a.assetName,
                  a.location,
                  a.depreciationMethod,
                  a.acquisitionCost,
                  a.books?.find((b: any) => b.bookCode === 'PSAK')?.netBookValue || a.acquisitionCost,
                  a.status,
                ])
              )
            }
            className="flex items-center justify-between p-4 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-blue-500/50 text-left cursor-pointer"
          >
            <div>
              <p className="text-xs font-medium text-white">Fixed Asset Register</p>
              <p className="text-[11px] text-slate-400">{assets.length} assets · CSV</p>
            </div>
            <Download className="w-4 h-4 text-blue-400" />
          </button>

          <button
            onClick={() =>
              exportCsvReport(
                'Dual_Book_Reconciliation',
                { companyName, book: 'PSAK vs IFRS vs FISCAL', period: '2026-12', generatedBy: userEmail },
                ['Asset Code', 'Asset Name', 'PSAK NBV', 'IFRS NBV', 'Fiscal NBV', 'PSAK-IFRS Diff', 'Deferred Tax (22%)'],
                (reconcileData?.rows || []).map((r: any) => [
                  r.assetCode,
                  r.assetName,
                  r.psakNbv,
                  r.ifrsNbv,
                  r.fiscalNbv,
                  r.psakVsIfrsDiff,
                  r.deferredTaxImpact,
                ])
              )
            }
            className="flex items-center justify-between p-4 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-blue-500/50 text-left cursor-pointer"
          >
            <div>
              <p className="text-xs font-medium text-white">Dual Book Reconciliation</p>
              <p className="text-[11px] text-slate-400">PSAK / IFRS / Fiscal · CSV</p>
            </div>
            <Download className="w-4 h-4 text-blue-400" />
          </button>

          <button
            onClick={() =>
              exportCsvReport(
                'Lease_Liability_Register',
                { companyName, book: 'PSAK 116 / IFRS 16', period: '2026-12', generatedBy: userEmail },
                ['Contract #', 'Title', 'Lessor', 'Term (Mo)', 'IBR %', 'Initial ROU', 'Outstanding Liability', 'Current', 'Non-Current'],
                leases.map((l) => [
                  l.contractNumber,
                  l.contractTitle,
                  l.lessorName,
                  l.leaseTermMonths,
                  l.discountRateAnnual,
                  l.initialRouAsset,
                  l.outstandingLiability,
                  l.currentLiability,
                  l.nonCurrentLiability,
                ])
              )
            }
            className="flex items-center justify-between p-4 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-blue-500/50 text-left cursor-pointer"
          >
            <div>
              <p className="text-xs font-medium text-white">Lease &amp; ROU Schedule</p>
              <p className="text-[11px] text-slate-400">{leases.length} contracts · CSV</p>
            </div>
            <Download className="w-4 h-4 text-blue-400" />
          </button>

          <button
            onClick={() =>
              exportCsvReport(
                'Accounting_Journal_Ledger',
                { companyName, book: 'ALL BOOKS', period: '2026-12', generatedBy: userEmail },
                ['Journal #', 'Book', 'Period', 'Posting Date', 'Description', 'Total Debit', 'Total Credit'],
                (ledger?.entries || []).map((e: any) => [
                  e.journalNumber,
                  e.bookCode,
                  e.periodCode,
                  e.postingDate,
                  e.description,
                  e.totalDebit,
                  e.totalCredit,
                ])
              )
            }
            className="flex items-center justify-between p-4 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-blue-500/50 text-left cursor-pointer"
          >
            <div>
              <p className="text-xs font-medium text-white">GL Journal Register</p>
              <p className="text-[11px] text-slate-400">{ledger?.entries?.length || 0} entries · CSV</p>
            </div>
            <Download className="w-4 h-4 text-blue-400" />
          </button>
        </div>
      </div>

      {/* PART 18.5 Automated Accounting & Security Test Suite */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Accounting &amp; Security Verification Suite (Part 18.5)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live validation of Straight Line, Dual Book, PSAK 116 Lease PV, Disposal/Impairment &amp; Balanced Journals
            </p>
          </div>
          <button
            disabled={runningTests}
            onClick={handleRunTests}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{runningTests ? 'Running Suite...' : 'Run Verification Suite'}</span>
          </button>
        </div>

        {testRun && (
          <div className="space-y-3">
            <p className="text-xs text-emerald-400 font-medium">
              Passed {testRun.passedTests} / {testRun.totalTests} verification cases · Executed at {new Date(testRun.executedAt).toLocaleTimeString('id-ID')}
            </p>
            <div className="divide-y divide-slate-800/60 border border-slate-800 rounded-lg">
              {testRun.results.map((r: any) => (
                <div key={r.testId} className="p-3.5 flex items-start justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {r.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      )}
                      <span className="font-mono-num text-blue-400">{r.testId}</span>
                      <span className="font-medium text-white">{r.name}</span>
                    </div>
                    <p className="text-slate-400">Expected: {r.expected}</p>
                    <p className="font-mono-num text-slate-200">Actual: {r.actual}</p>
                  </div>
                  <span className={r.passed ? 'text-emerald-400 font-medium' : 'text-red-400 font-medium'}>
                    {r.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* PART 20 Development Progress & Feature Availability Registry */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Development Progress &amp; Feature Availability Registry (Part 20)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Read directly from PostgreSQL phase_registry &amp; feature_registry · {verifiedFeatures}/{totalFeatures} features ACTIVE_VERIFIED
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Phase</th>
                <th className="py-3 px-4">Milestone</th>
                <th className="py-3 px-4 text-right">Verified</th>
                <th className="py-3 px-4 text-right">Progress</th>
                <th className="py-3 px-4">Gate Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {phases.map((p: any) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 font-mono-num text-blue-400">Phase {p.phaseNumber}</td>
                  <td className="py-2.5 px-4">
                    <p className="font-medium text-white">{p.phaseName}</p>
                    <p className="text-[11px] text-slate-400">{p.objective}</p>
                  </td>
                  <td className="py-2.5 px-4 font-mono-num text-right text-slate-200">
                    {p.verifiedFeatures} / {p.totalFeatures}
                  </td>
                  <td className="py-2.5 px-4 font-mono-num text-right text-emerald-400">
                    {p.completionPercentage}%
                  </td>
                  <td className="py-2.5 px-4 text-emerald-400">{p.phaseStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-t border-slate-800/80">
          <h3 className="font-display text-sm font-semibold text-white mb-3">
            Feature Inventory Matrix
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 px-3">ID</th>
                  <th className="py-2 px-3">Feature</th>
                  <th className="py-2 px-3">Phase</th>
                  <th className="py-2 px-3">UI</th>
                  <th className="py-2 px-3">DB</th>
                  <th className="py-2 px-3">API</th>
                  <th className="py-2 px-3">Logic</th>
                  <th className="py-2 px-3">Sec</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {features.map((f: any) => (
                  <tr key={f.id}>
                    <td className="py-2 px-3 font-mono-num text-blue-400">{f.featureCode}</td>
                    <td className="py-2 px-3 text-white">{f.featureName}</td>
                    <td className="py-2 px-3 font-mono-num text-slate-400">P{f.phaseNumber}</td>
                    <td className="py-2 px-3 text-emerald-400">{f.uiStatus}</td>
                    <td className="py-2 px-3 text-emerald-400">{f.databaseStatus}</td>
                    <td className="py-2 px-3 text-emerald-400">{f.apiStatus}</td>
                    <td className="py-2 px-3 text-emerald-400">{f.businessLogicStatus}</td>
                    <td className="py-2 px-3 text-emerald-400">{f.securityStatus}</td>
                    <td className="py-2 px-3 text-emerald-400 font-medium">{f.overallStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
