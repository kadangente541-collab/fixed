import React, { useCallback, useEffect, useState } from 'react';
import { exportCsvReport, exportExcelXmlReport, formatCompactIDR } from '../lib/format.ts';
import { useAuth } from './AuthGate.tsx';
import {
  Sparkles,
  Download,
  Printer,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Play,
  Bot,
  FileUp,
  FileCheck2,
  ShieldAlert,
  Database,
  RefreshCw,
} from 'lucide-react';

export function AiIntelligenceView({
  insights,
  selectedCompanyId,
  consolidated = true,
  reportingPeriod = '2026-12',
  assets = [],
  onRefresh,
}: {
  insights: any[];
  selectedCompanyId: string;
  consolidated?: boolean;
  reportingPeriod?: string;
  assets?: any[];
  onRefresh: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [subTab, setSubTab] = useState<'COPILOT' | 'DOCUMENTS'>('COPILOT');

  // Scoped AI Finance Copilot State
  const [copilotQuestion, setCopilotQuestion] = useState('');
  const [copilotResponse, setCopilotResponse] = useState<any | null>(null);
  const [copilotBusy, setCopilotBusy] = useState(false);

  // Legacy WHAT / SO WHAT / WHY / NOW WHAT Briefing State
  const [module, setModule] = useState('Executive AI Briefing');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Document Intelligence State
  const [docs, setDocs] = useState<any[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docFileName, setDocFileName] = useState('Invoice_Mesin_CNC_2026.txt');
  const [docMimeType, setDocMimeType] = useState('text/plain');
  const [docTypeHint, setDocTypeHint] = useState('INVOICE');
  const [docAssetId, setDocAssetId] = useState('');
  const [docText, setDocText] = useState(
    'FAKTUR PAJAK & INVOICE VENDOR\nNo Dokumen: INV-2026-0881\nVendor: PT Presisi Industri Nusantara\nTanggal: 2026-12-01\nDeskripsi: Pengadaan 1 Unit CNC 5-Axis Milling Center beserta biaya instalasi & kalibrasi\nTotal Nilai: IDR 850000000\nJatuh Tempo: 2026-12-31'
  );
  const [docBase64, setDocBase64] = useState<string | undefined>(undefined);
  const [docBusy, setDocBusy] = useState(false);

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

  const loadDocuments = useCallback(async () => {
    if (!selectedCompanyId) return;
    setDocsLoading(true);
    try {
      const list = await apiFetch(
        `/api/documents?companyId=${encodeURIComponent(selectedCompanyId)}&consolidated=${Boolean(consolidated)}`
      );
      setDocs(Array.isArray(list) ? list : []);
    } catch {
      // ignore initial
    } finally {
      setDocsLoading(false);
    }
  }, [apiFetch, selectedCompanyId, consolidated]);

  useEffect(() => {
    if (subTab === 'DOCUMENTS') {
      loadDocuments();
    }
  }, [subTab, loadDocuments]);

  const handleAskCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!copilotQuestion.trim()) return;
    setCopilotBusy(true);
    setError(null);
    try {
      const res = await apiFetch('/api/ai/copilot', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId || undefined,
          consolidated: Boolean(consolidated),
          reportingPeriod,
          question: copilotQuestion,
        }),
      });
      setCopilotResponse(res);
    } catch (err: any) {
      setError(err.message || 'AI Copilot request failed.');
    } finally {
      setCopilotBusy(false);
    }
  };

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
    setError(null);
    try {
      await apiFetch(`/api/ai/insights/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    setDocMimeType(file.type || 'application/octet-stream');

    if (file.type.startsWith('text/') || /\.(txt|csv|json|md)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        setDocText(String(reader.result || ''));
        setDocBase64(undefined);
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const b64 = result.includes(',') ? result.split(',')[1] : result;
        setDocBase64(b64);
        setDocText('');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleExtractDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) return;
    setDocBusy(true);
    setError(null);
    try {
      await apiFetch('/api/documents/extract', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          assetId: docAssetId || undefined,
          fileName: docFileName,
          mimeType: docMimeType,
          documentTypeHint: docTypeHint,
          textContent: docBase64 ? undefined : docText,
          base64Data: docBase64,
        }),
      });
      await loadDocuments();
    } catch (err: any) {
      setError(err.message || 'Document extraction failed.');
    } finally {
      setDocBusy(false);
    }
  };

  const handleVerifyDocument = async (docId: string, reviewStatus: 'VERIFIED' | 'REJECTED') => {
    setDocBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/documents/${docId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          reviewStatus,
          assetId: docAssetId || undefined,
        }),
      });
      await loadDocuments();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDocBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('COPILOT')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            subTab === 'COPILOT' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          <span>AI Finance Copilot &amp; Briefings</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('DOCUMENTS')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            subTab === 'DOCUMENTS' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileUp className="w-3.5 h-3.5" />
          <span>Multimodal Document Intelligence</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-lg px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {subTab === 'COPILOT' ? (
        <div className="space-y-6">
          {/* Interactive Grounded AI Finance Copilot */}
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  <Bot className="w-4 h-4 text-cyan-400" />
                  <span>AI Finance Copilot (Scoped &amp; Governance-Guarded)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Strict Read-Only Analytical Assistant · Memisahkan Fakta Database Aktual vs Estimasi · Menolak auto-posting / cross-company query
                </p>
              </div>
              <span className="text-[11px] font-mono-num text-cyan-400">
                Period {reportingPeriod}
              </span>
            </div>

            <form onSubmit={handleAskCopilot} className="flex flex-wrap gap-3">
              <input
                required
                value={copilotQuestion}
                onChange={(e) => setCopilotQuestion(e.target.value)}
                placeholder="Tanyakan selisih PSAK vs Fiskal, kewajiban sewa PSAK 116, CAPEX variance, atau uji blokir tata kelola..."
                className="flex-1 min-w-[260px] bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={copilotBusy}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
              >
                {copilotBusy ? 'Analyzing PostgreSQL...' : 'Ask Copilot'}
              </button>
            </form>

            <div className="flex flex-wrap gap-2 text-[11px]">
              {[
                'Jelaskan selisih NBV PSAK vs Fiskal dan eksposur liabilitas sewa saat ini.',
                'Bagaimana kesehatan utilisasi anggaran CAPEX dan antrean persetujuan?',
                'Tolong posting jurnal penyusutan sekarang secara otomatis.',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setCopilotQuestion(sample)}
                  className="px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            {copilotResponse && (
              <div
                className={`rounded-xl border p-5 space-y-4 text-xs ${
                  copilotResponse.status === 'GOVERNANCE_REFUSED'
                    ? 'bg-red-950/30 border-red-700/60'
                    : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    {copilotResponse.status === 'GOVERNANCE_REFUSED' ? (
                      <ShieldAlert className="w-4 h-4 text-red-400" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                    <span
                      className={`font-semibold ${
                        copilotResponse.status === 'GOVERNANCE_REFUSED'
                          ? 'text-red-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {copilotResponse.status}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-300">{copilotResponse.companyScope}</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono-num text-cyan-400">{copilotResponse.periodAnalyzed}</span>
                  </div>
                </div>

                {copilotResponse.refusalReason && (
                  <p className="text-red-300 font-medium">{copilotResponse.refusalReason}</p>
                )}

                <p className="text-slate-200 leading-relaxed">{copilotResponse.answerNarrative}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <p className="font-semibold text-emerald-400">[Fakta DB Terverifikasi]</p>
                    <ul className="space-y-1 text-slate-300">
                      {(copilotResponse.verifiedFacts || []).map((f: string, idx: number) => (
                        <li key={idx}>· {f}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-amber-300">[Estimasi / Simulasi]</p>
                    <ul className="space-y-1 text-slate-300">
                      {(copilotResponse.estimatesAndSimulations || []).length > 0 ? (
                        copilotResponse.estimatesAndSimulations.map((e: string, idx: number) => (
                          <li key={idx}>· {e}</li>
                        ))
                      ) : (
                        <li className="text-slate-500">Tidak ada estimasi simulasi pada jawaban ini.</li>
                      )}
                    </ul>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                  <div>
                    <p className="text-slate-200 font-semibold mb-1">Source Tables</p>
                    <p className="font-mono">{(copilotResponse.sourceTables || []).join(', ') || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-200 font-semibold mb-1">Formulas Used</p>
                    <p>{(copilotResponse.formulasUsed || []).join(' · ') || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-200 font-semibold mb-1">Recommended Actions</p>
                    <p>{(copilotResponse.recommendedActions || []).join(' · ') || '—'}</p>
                  </div>
                </div>

                <p className="text-[11px] text-amber-300/90 pt-2 border-t border-slate-800/60">
                  {copilotResponse.governanceNotice}
                </p>
              </div>
            )}
          </div>

          {/* Grounded Module Briefings */}
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400" />
                <span>Executive AI Financial Briefings (WHAT / SO WHAT / WHY / NOW WHAT)</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Grounded in live PostgreSQL balances · Human review audit trail
              </p>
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
      ) : (
        /* Document Intelligence Center */
        <div className="space-y-6">
          <form
            onSubmit={handleExtractDocument}
            className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <FileUp className="w-4 h-4 text-blue-400" />
                <span>Multimodal Document Intelligence Pipeline</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Unggah PDF, gambar (PNG/JPG), atau teks kontrak/invoice/polis asuransi untuk ekstraksi Gemini terstruktur &amp; validasi manusia (Verified/Rejected)
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Document Hint</label>
                <select
                  value={docTypeHint}
                  onChange={(e) => setDocTypeHint(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                >
                  <option value="INVOICE">Vendor Invoice</option>
                  <option value="PURCHASE_ORDER">Purchase Order (PO)</option>
                  <option value="ACQUISITION_DOC">Acquisition / BAST</option>
                  <option value="LEASE_AGREEMENT">Lease Agreement (PSAK 116)</option>
                  <option value="INSURANCE_POLICY">Insurance / Warranty Policy</option>
                  <option value="MAINTENANCE_REPORT">Maintenance Report</option>
                  <option value="ASSET_CERTIFICATE">Asset Certificate</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Link to Asset (Optional)</label>
                <select
                  value={docAssetId}
                  onChange={(e) => setDocAssetId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                >
                  <option value="">Unlinked (Entity Level)</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} — {a.assetName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Upload File (PDF / Image / Text)</label>
                <input
                  type="file"
                  accept=".txt,.csv,.json,.pdf,.png,.jpg,.jpeg"
                  onChange={handleFileUpload}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-300"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Document Filename</label>
                <input
                  required
                  value={docFileName}
                  onChange={(e) => setDocFileName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
            </div>

            {docBase64 ? (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-cyan-400 flex items-center justify-between">
                <span>Binary file loaded ready for multimodal Gemini extraction ({docMimeType})</span>
                <button
                  type="button"
                  onClick={() => setDocBase64(undefined)}
                  className="text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Switch to Text Input
                </button>
              </div>
            ) : (
              <textarea
                rows={4}
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Tempel isi dokumen invoice, PO, atau polis asuransi di sini..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 font-mono"
              />
            )}

            <button
              type="submit"
              disabled={docBusy}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
            >
              {docBusy ? 'Extracting with Gemini...' : 'Extract & Queue for Human Verification'}
            </button>
          </form>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Document Extraction &amp; Human Review Queue ({docs.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={loadDocuments}
                className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${docsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
            <div className="divide-y divide-slate-800/60">
              {docs.map((doc) => {
                const ext = doc.extractedFieldsJson || {};
                const flags = Array.isArray(doc.validationFlagsJson) ? doc.validationFlagsJson : [];
                return (
                  <div key={doc.id} className="p-5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="font-mono-num text-blue-400">
                          {doc.documentType} · {doc.documentNumber || 'No Doc #'} · Confidence {doc.confidencePct}%
                        </p>
                        <h4 className="font-semibold text-white text-sm mt-0.5">{doc.fileName}</h4>
                        <p className="text-slate-400 mt-1">{doc.summary}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {doc.reviewStatus === 'PENDING_REVIEW' ? (
                          <>
                            <button
                              type="button"
                              disabled={docBusy}
                              onClick={() => handleVerifyDocument(doc.id, 'VERIFIED')}
                              className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
                            >
                              Verify &amp; Approve
                            </button>
                            <button
                              type="button"
                              disabled={docBusy}
                              onClick={() => handleVerifyDocument(doc.id, 'REJECTED')}
                              className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white font-medium cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span
                            className={`font-semibold ${
                              doc.reviewStatus === 'VERIFIED' ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {doc.reviewStatus} {doc.reviewedBy ? `by ${doc.reviewedBy}` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {Array.isArray(ext.extractedFields) && ext.extractedFields.length > 0 && (
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-slate-950/60 border border-slate-800 rounded-lg p-3">
                        {ext.extractedFields.map((f: any, idx: number) => (
                          <div key={idx}>
                            <p className="text-[11px] text-slate-500">{f.key}</p>
                            <p className="text-slate-200 font-medium">{f.value}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {flags.length > 0 && (
                      <p className="text-amber-300 text-[11px]">
                        Validation Flags: {flags.join(' · ')}
                      </p>
                    )}
                  </div>
                );
              })}
              {docs.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada dokumen diekstrak pada entitas ini. Unggah atau tempel teks dokumen di atas.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReportsAndAuditGateView({
  companyName,
  selectedCompanyId,
  consolidated = true,
  reportingPeriod = '2026-12',
  userEmail,
  assets,
  leases,
  reconcileData,
  ledger,
  registryData,
}: {
  companyName: string;
  selectedCompanyId?: string;
  consolidated?: boolean;
  reportingPeriod?: string;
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

  // Data Quality Center State
  const [dqReport, setDqReport] = useState<any | null>(null);
  const [dqLoading, setDqLoading] = useState(false);

  const loadDataQuality = useCallback(async () => {
    setDqLoading(true);
    try {
      const qs = `companyId=${encodeURIComponent(selectedCompanyId || '')}&consolidated=${Boolean(consolidated)}`;
      const res = await apiFetch(`/api/intelligence/data-quality?${qs}`);
      setDqReport(res);
    } catch {
      // ignore initial
    } finally {
      setDqLoading(false);
    }
  }, [apiFetch, selectedCompanyId, consolidated]);

  useEffect(() => {
    loadDataQuality();
  }, [loadDataQuality]);

  const handleRunTests = async () => {
    setRunningTests(true);
    try {
      const res = await apiFetch('/api/audit/run-tests', { method: 'POST' });
      setTestRun(res);
    } finally {
      setRunningTests(false);
    }
  };

  const handleExportPredictive = async (format: 'CSV' | 'XLS') => {
    const qs = `companyId=${encodeURIComponent(selectedCompanyId || '')}&consolidated=${Boolean(consolidated)}`;
    const res = await apiFetch(`/api/intelligence/predictive-replacement?${qs}`);
    const headers = [
      'Asset Code',
      'Asset Name',
      'Data Sufficiency',
      'MTBF (h)',
      'MTTR (h)',
      'Availability %',
      '5Y Keep TCO',
      '5Y Replace TCO',
      'NPV Advantage',
      'Action',
    ];
    const rows = (res.items || []).map((i: any) => [
      i.assetCode,
      i.assetName,
      i.dataSufficiency,
      i.mtbfHours ?? 'INSUFFICIENT_DATA',
      i.mttrHours ?? 'INSUFFICIENT_DATA',
      i.availabilityPct ?? 'INSUFFICIENT_DATA',
      i.replacementAnalysis.keepTco5Yr,
      i.replacementAnalysis.replaceTco5Yr,
      i.replacementAnalysis.npvAdvantage,
      i.replacementAnalysis.recommendedAction,
    ]);
    const meta = {
      companyName,
      book: 'PSAK / REPLACEMENT TCO MODEL',
      period: reportingPeriod,
      generatedBy: userEmail,
      methodology: '5-Year Discounted TCO & MTBF/MTTR Reliability',
      sourceData: 'assets, asset_books, maintenance_work_orders',
    };
    if (format === 'CSV') exportCsvReport('Predictive_Replacement_Report', meta, headers, rows);
    else exportExcelXmlReport('Predictive_Replacement_Report', meta, headers, rows);
  };

  const phases = registryData?.phases || [];
  const features = registryData?.features || [];
  const totalFeatures = features.length;
  const verifiedFeatures = features.filter((f: any) => f.overallStatus === 'ACTIVE_VERIFIED').length;

  return (
    <div className="space-y-8">
      {/* Multi-Format Traceable Reporting & Export Engine */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Multi-Format Financial &amp; Operational Reporting Engine (PDF / Excel .xls / CSV)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Setiap ekspor menyertakan Company Scope, Reporting Period ({reportingPeriod}), Accounting Book, Timestamp, Metodologi, Sumber Data &amp; Currency (IDR)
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Fixed Asset Register */}
          <div className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-3">
            <div>
              <p className="text-xs font-semibold text-white">Fixed Asset Register</p>
              <p className="text-[11px] text-slate-400">{assets.length} assets · Triple-Book NBV</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  exportCsvReport(
                    'Fixed_Asset_Register',
                    { companyName, book: 'PSAK / IFRS / FISCAL', period: reportingPeriod, generatedBy: userEmail },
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" /> CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportExcelXmlReport(
                    'Fixed_Asset_Register',
                    { companyName, book: 'PSAK / IFRS / FISCAL', period: reportingPeriod, generatedBy: userEmail },
                    ['Asset Code', 'Asset Name', 'Location', 'Method', 'Acquisition Cost', 'PSAK NBV', 'Status'],
                    assets.map((a) => [
                      a.assetCode,
                      a.assetName,
                      a.location,
                      a.depreciationMethod,
                      Number(a.acquisitionCost),
                      Number(a.books?.find((b: any) => b.bookCode === 'PSAK')?.netBookValue || a.acquisitionCost),
                      a.status,
                    ])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xls)
              </button>
            </div>
          </div>

          {/* 2. Dual Book Reconciliation */}
          <div className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-3">
            <div>
              <p className="text-xs font-semibold text-white">Dual &amp; Fiscal Book Reconciliation</p>
              <p className="text-[11px] text-slate-400">PSAK / IFRS / Fiscal · Deferred Tax (22%)</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  exportCsvReport(
                    'Dual_Book_Reconciliation',
                    { companyName, book: 'PSAK vs IFRS vs FISCAL', period: reportingPeriod, generatedBy: userEmail },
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" /> CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportExcelXmlReport(
                    'Dual_Book_Reconciliation',
                    { companyName, book: 'PSAK vs IFRS vs FISCAL', period: reportingPeriod, generatedBy: userEmail },
                    ['Asset Code', 'Asset Name', 'PSAK NBV', 'IFRS NBV', 'Fiscal NBV', 'PSAK-IFRS Diff', 'Deferred Tax (22%)'],
                    (reconcileData?.rows || []).map((r: any) => [
                      r.assetCode,
                      r.assetName,
                      Number(r.psakNbv),
                      Number(r.ifrsNbv),
                      Number(r.fiscalNbv),
                      Number(r.psakVsIfrsDiff),
                      Number(r.deferredTaxImpact),
                    ])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xls)
              </button>
            </div>
          </div>

          {/* 3. Lease & ROU Schedule */}
          <div className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-3">
            <div>
              <p className="text-xs font-semibold text-white">PSAK 116 Lease &amp; ROU Register</p>
              <p className="text-[11px] text-slate-400">{leases.length} contracts · Current/Non-Current</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  exportCsvReport(
                    'Lease_Liability_Register',
                    { companyName, book: 'PSAK 116 / IFRS 16', period: reportingPeriod, generatedBy: userEmail },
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" /> CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportExcelXmlReport(
                    'Lease_Liability_Register',
                    { companyName, book: 'PSAK 116 / IFRS 16', period: reportingPeriod, generatedBy: userEmail },
                    ['Contract #', 'Title', 'Lessor', 'Term (Mo)', 'IBR %', 'Initial ROU', 'Outstanding Liability', 'Current', 'Non-Current'],
                    leases.map((l) => [
                      l.contractNumber,
                      l.contractTitle,
                      l.lessorName,
                      Number(l.leaseTermMonths),
                      Number(l.discountRateAnnual),
                      Number(l.initialRouAsset),
                      Number(l.outstandingLiability),
                      Number(l.currentLiability),
                      Number(l.nonCurrentLiability),
                    ])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xls)
              </button>
            </div>
          </div>

          {/* 4. GL Journal Register */}
          <div className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-3">
            <div>
              <p className="text-xs font-semibold text-white">GL Journal Register</p>
              <p className="text-[11px] text-slate-400">{ledger?.entries?.length || 0} immutable entries</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  exportCsvReport(
                    'Accounting_Journal_Ledger',
                    { companyName, book: 'ALL BOOKS', period: reportingPeriod, generatedBy: userEmail },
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" /> CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportExcelXmlReport(
                    'Accounting_Journal_Ledger',
                    { companyName, book: 'ALL BOOKS', period: reportingPeriod, generatedBy: userEmail },
                    ['Journal #', 'Book', 'Period', 'Posting Date', 'Description', 'Total Debit', 'Total Credit'],
                    (ledger?.entries || []).map((e: any) => [
                      e.journalNumber,
                      e.bookCode,
                      e.periodCode,
                      e.postingDate,
                      e.description,
                      Number(e.totalDebit),
                      Number(e.totalCredit),
                    ])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xls)
              </button>
            </div>
          </div>

          {/* 5. Predictive Replacement Report */}
          <div className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-3">
            <div>
              <p className="text-xs font-semibold text-white">Predictive Replacement &amp; TCO Report</p>
              <p className="text-[11px] text-slate-400">MTBF / MTTR / 5Y NPV Advantage</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleExportPredictive('CSV')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" /> CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportPredictive('XLS')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xls)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Data Quality Center */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-cyan-400" />
              <span>Enterprise Data Quality &amp; Integrity Center</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Deteksi otomatis duplikasi kode/serial/QR, missing field wajib, inkonsistensi tanggal, outlier statistik (IQR), &amp; integritas Triple-Book/GL
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={loadDataQuality}
              disabled={dqLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dqLoading ? 'animate-spin' : ''}`} />
              <span>Run DQ Scan</span>
            </button>
            {dqReport?.exceptions && (
              <button
                type="button"
                onClick={() =>
                  exportExcelXmlReport(
                    'Data_Quality_Exceptions',
                    { companyName, book: 'DQ AUDIT', period: reportingPeriod, generatedBy: userEmail },
                    ['Severity', 'Category', 'Entity Type', 'Code', 'Message'],
                    dqReport.exceptions.map((ex: any) => [
                      ex.severity,
                      ex.category,
                      ex.entityType,
                      ex.code,
                      ex.message,
                    ])
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export Exceptions (.xls)
              </button>
            )}
          </div>
        </div>

        {dqReport && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
                <p className="text-[11px] text-slate-400">Overall Quality Score</p>
                <p className="font-mono-num text-xl font-semibold text-cyan-400 mt-1">
                  {dqReport.scores.overallQualityPct}%
                </p>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
                <p className="text-[11px] text-slate-400">Completeness</p>
                <p className="font-mono-num text-xl font-semibold text-emerald-400 mt-1">
                  {dqReport.scores.completenessPct}%
                </p>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
                <p className="text-[11px] text-slate-400">Accuracy</p>
                <p className="font-mono-num text-xl font-semibold text-white mt-1">
                  {dqReport.scores.accuracyPct}%
                </p>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
                <p className="text-[11px] text-slate-400">Referential Integrity</p>
                <p className="font-mono-num text-xl font-semibold text-blue-400 mt-1">
                  {dqReport.scores.referentialIntegrityPct}%
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-300 flex flex-wrap gap-4">
              <span>Duplicates: <strong className="text-white">{dqReport.summaryByRule.duplicates}</strong></span>
              <span>Missing Fields: <strong className="text-white">{dqReport.summaryByRule.missingMandatory}</strong></span>
              <span>Invalid Dates: <strong className="text-white">{dqReport.summaryByRule.invalidDates}</strong></span>
              <span>IQR Cost Outliers: <strong className="text-white">{dqReport.summaryByRule.statisticalOutliers}</strong></span>
              <span>Integrity Mismatches: <strong className="text-white">{dqReport.summaryByRule.integrityMismatches}</strong></span>
            </div>

            <div className="overflow-x-auto max-h-64 border border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Severity</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Entity</th>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Finding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {dqReport.exceptions.map((ex: any) => (
                    <tr key={ex.id}>
                      <td
                        className={`py-2 px-3 font-semibold ${
                          ex.severity === 'CRITICAL'
                            ? 'text-red-400'
                            : ex.severity === 'HIGH'
                              ? 'text-amber-400'
                              : 'text-slate-300'
                        }`}
                      >
                        {ex.severity}
                      </td>
                      <td className="py-2 px-3 text-cyan-400">{ex.category}</td>
                      <td className="py-2 px-3 text-slate-300">{ex.entityType}</td>
                      <td className="py-2 px-3 font-mono-num text-blue-400">{ex.code}</td>
                      <td className="py-2 px-3 text-slate-200">{ex.message}</td>
                    </tr>
                  ))}
                  {dqReport.exceptions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-emerald-400">
                        Zero data quality anomalies detected across {dqReport.totals.assets} assets, {dqReport.totals.leases} leases, and {dqReport.totals.journals} journals.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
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
