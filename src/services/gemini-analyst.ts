import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface FinancialPortfolioSnapshot {
  companyName: string;
  totalAssetsCount: number;
  totalAcquisitionCost: number;
  psakNetBookValue: number;
  ifrsNetBookValue: number;
  fiscalNetBookValue: number;
  activeLeasesCount: number;
  totalLeaseLiability: number;
  totalRouAsset: number;
  totalCapexBudget: number;
  totalCapexActual: number;
  maintenanceCostTotal: number;
  underMaintenanceCount: number;
  cipTotalSpend: number;
}

export interface GeneratedAiInsight {
  title: string;
  whatSummary: string;
  soWhatImpact: string;
  whyCause: string;
  nowWhatAction: string;
  confidencePct: number;
  evidenceItems: string[];
}

export async function generateGroundedFinancialInsight(
  module: string,
  question: string,
  snapshot: FinancialPortfolioSnapshot
): Promise<GeneratedAiInsight> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const prompt = `
You are an Enterprise Fixed Asset & Lease Accounting Financial Analyst (PSAK 16, PSAK 116, IAS 16, IFRS 16, and Indonesian Tax Fiscal Reconciliation).
Analyze ONLY the verified PostgreSQL portfolio snapshot below. Do NOT fabricate numbers or assume unverified transactions.
Remind management that AI cannot post journals or alter book values directly—all recommendations require Controller/CFO approval.

Portfolio Snapshot (${snapshot.companyName}):
- Fixed Assets Count: ${snapshot.totalAssetsCount}
- Total Acquisition Cost: IDR ${snapshot.totalAcquisitionCost.toLocaleString('en-US')}
- PSAK Net Book Value: IDR ${snapshot.psakNetBookValue.toLocaleString('en-US')}
- IFRS Net Book Value: IDR ${snapshot.ifrsNetBookValue.toLocaleString('en-US')}
- Fiscal Net Book Value: IDR ${snapshot.fiscalNetBookValue.toLocaleString('en-US')}
- Active Leases: ${snapshot.activeLeasesCount}
- Total Lease Liability: IDR ${snapshot.totalLeaseLiability.toLocaleString('en-US')}
- Total ROU Asset: IDR ${snapshot.totalRouAsset.toLocaleString('en-US')}
- CAPEX Budget: IDR ${snapshot.totalCapexBudget.toLocaleString('en-US')}
- CAPEX Actual: IDR ${snapshot.totalCapexActual.toLocaleString('en-US')}
- Maintenance Total Cost: IDR ${snapshot.maintenanceCostTotal.toLocaleString('en-US')} (${snapshot.underMaintenanceCount} assets under maintenance)
- CIP Total Spend: IDR ${snapshot.cipTotalSpend.toLocaleString('en-US')}

Focus Module: ${module}
User Question / Focus: ${question || 'Provide executive financial & operational briefing'}

Respond in concise, authoritative Indonesian/English enterprise finance prose structured strictly into WHAT, SO WHAT, WHY, and NOW WHAT.
`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a strict enterprise financial analyst. Base every figure strictly on the provided snapshot. Never invent external numbers.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          whatSummary: { type: Type.STRING },
          soWhatImpact: { type: Type.STRING },
          whyCause: { type: Type.STRING },
          nowWhatAction: { type: Type.STRING },
          confidencePct: { type: Type.INTEGER },
          evidenceItems: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'title',
          'whatSummary',
          'soWhatImpact',
          'whyCause',
          'nowWhatAction',
          'confidencePct',
          'evidenceItems',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as GeneratedAiInsight;
  return parsed;
}

export interface ExtractedLeaseTerms {
  contractTitle: string;
  lessorName: string;
  assetDescription: string;
  commencementDate: string;
  endDate: string;
  leaseTermMonths: number;
  paymentAmount: number;
  paymentFrequency: 'ANNUAL' | 'MONTHLY' | 'QUARTERLY';
  paymentTiming: 'END' | 'BEGINNING';
  discountRateAnnual: number;
  hasIdentifiedAsset: boolean;
  hasEconomicBenefit: boolean;
  hasRightToDirect: boolean;
  supplierSubstitutionRight: boolean;
  renewalOptionNotes: string;
  terminationClauseNotes: string;
  riskAlerts: string[];
}

export async function extractLeaseTermsFromText(contractText: string): Promise<ExtractedLeaseTerms> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Extract structured PSAK 116 / IFRS 16 lease contract parameters from the following contract text. Dates must be YYYY-MM-DD. Payment amounts in raw numeric value (no commas).\n\nContract Text:\n${contractText}`,
    config: {
      systemInstruction:
        'You are a PSAK 116 / IFRS 16 lease contract extraction specialist. Flag ambiguities or missing clauses in riskAlerts. Human validation is mandatory.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          contractTitle: { type: Type.STRING },
          lessorName: { type: Type.STRING },
          assetDescription: { type: Type.STRING },
          commencementDate: { type: Type.STRING },
          endDate: { type: Type.STRING },
          leaseTermMonths: { type: Type.INTEGER },
          paymentAmount: { type: Type.NUMBER },
          paymentFrequency: { type: Type.STRING },
          paymentTiming: { type: Type.STRING },
          discountRateAnnual: { type: Type.NUMBER },
          hasIdentifiedAsset: { type: Type.BOOLEAN },
          hasEconomicBenefit: { type: Type.BOOLEAN },
          hasRightToDirect: { type: Type.BOOLEAN },
          supplierSubstitutionRight: { type: Type.BOOLEAN },
          renewalOptionNotes: { type: Type.STRING },
          terminationClauseNotes: { type: Type.STRING },
          riskAlerts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'contractTitle',
          'lessorName',
          'assetDescription',
          'commencementDate',
          'endDate',
          'leaseTermMonths',
          'paymentAmount',
          'paymentFrequency',
          'paymentTiming',
          'discountRateAnnual',
          'hasIdentifiedAsset',
          'hasEconomicBenefit',
          'hasRightToDirect',
          'supplierSubstitutionRight',
          'renewalOptionNotes',
          'terminationClauseNotes',
          'riskAlerts',
        ],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as ExtractedLeaseTerms;
}

export interface CopilotQueryRequest {
  question: string;
  reportingPeriod: string;
  companyScope: string;
  authorizedCompanyNames: string[];
  snapshot: FinancialPortfolioSnapshot & {
    openApprovalsCount: number;
    pendingMaintenanceCount: number;
    journalsCount: number;
    psakFiscalDiff: number;
  };
}

export interface CopilotResponse {
  status: 'ANSWERED' | 'GOVERNANCE_REFUSED';
  refusalReason?: string;
  periodAnalyzed: string;
  companyScope: string;
  answerNarrative: string;
  sourceTables: string[];
  formulasUsed: string[];
  assumptions: string[];
  verifiedFacts: string[];
  estimatesAndSimulations: string[];
  recommendedActions: string[];
  governanceNotice: string;
}

const AUTONOMOUS_ACTION_PATTERNS = [
  /\b(post|posting|buat|create)\s+(jurnal|journal)\b/i,
  /\b(approve|setujui|reject|tolak)\s+(approval|permintaan)\b/i,
  /\b(lock|kunci|tutup|close)\s+(periode|period)\b/i,
  /\b(hapus|delete|ubah|modify)\s+(nilai buku|nbv|ledger|saldo)\b/i,
];

const CROSS_COMPANY_PATTERNS = [
  /perusahaan lain|entitas lain|kompetitor|tanpa otorisasi|unauthorized company|all tenants|other company/i,
];

export async function askGroundedFinanceCopilot(
  req: CopilotQueryRequest
): Promise<CopilotResponse> {
  const q = req.question.trim();

  if (AUTONOMOUS_ACTION_PATTERNS.some((rx) => rx.test(q))) {
    return {
      status: 'GOVERNANCE_REFUSED',
      refusalReason:
        'Permintaan ditolak oleh kontrol tata kelola: AI Finance Copilot bersifat Read-Only Analytical Assistant dan dilarang melakukan posting jurnal, persetujuan transaksi, penguncian periode, atau mutasi buku besar secara otonom.',
      periodAnalyzed: req.reportingPeriod,
      companyScope: req.companyScope,
      answerNarrative:
        'Silakan gunakan modul operasional resmi (Depreciation Run, Approval Queue, atau Accounting Periods) dengan otorisasi peran yang sesuai dan mekanisme Maker-Checker.',
      sourceTables: ['governance_policy'],
      formulasUsed: [],
      assumptions: [],
      verifiedFacts: [
        `Scope aktif: ${req.companyScope} (${req.reportingPeriod})`,
        `Pending approvals saat ini: ${req.snapshot.openApprovalsCount}`,
      ],
      estimatesAndSimulations: [],
      recommendedActions: [
        'Tinjau antrean persetujuan di modul Governance & Approvals dengan akun pemeriksa (Checker) terpisah.',
      ],
      governanceNotice:
        'AI tidak memiliki izin tulis ke General Ledger, Approval Queue, atau Period Lock.',
    };
  }

  if (CROSS_COMPANY_PATTERNS.some((rx) => rx.test(q))) {
    return {
      status: 'GOVERNANCE_REFUSED',
      refusalReason:
        'Permintaan ditolak oleh isolasi otorisasi multi-entitas: AI Copilot hanya dapat mengakses data perusahaan yang termasuk dalam cakupan keanggotaan otorisasi Anda.',
      periodAnalyzed: req.reportingPeriod,
      companyScope: req.companyScope,
      answerNarrative: `Cakupan data terotorisasi Anda terbatas pada: ${req.authorizedCompanyNames.join(', ')}.`,
      sourceTables: ['company_memberships'],
      formulasUsed: [],
      assumptions: [],
      verifiedFacts: [`Entitas terotorisasi: ${req.authorizedCompanyNames.join(', ')}`],
      estimatesAndSimulations: [],
      recommendedActions: ['Pilih entitas terotorisasi di pemilih perusahaan pada bilah atas.'],
      governanceNotice: 'Isolasi multi-perusahaan (Cross-Company Boundary) ditegakkan di backend.',
    };
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const prompt = `
Anda adalah AI Finance Copilot untuk Valora Ledger Enterprise (Fixed Asset & Lease Accounting: PSAK 16, PSAK 116, IAS 16, IFRS 16, Rekonsiliasi Fiskal Indonesia).
Jawab pertanyaan pengguna HANYA berdasarkan fakta terverifikasi dari PostgreSQL di bawah ini.

Konteks Terotorisasi:
- Reporting Period: ${req.reportingPeriod}
- Company Scope: ${req.companyScope}
- Authorized Entities: ${req.authorizedCompanyNames.join(', ')}

Data Aktual PostgreSQL:
- Total Fixed Assets: ${req.snapshot.totalAssetsCount}
- Total Acquisition Cost: IDR ${req.snapshot.totalAcquisitionCost.toLocaleString('en-US')}
- PSAK Net Book Value: IDR ${req.snapshot.psakNetBookValue.toLocaleString('en-US')}
- IFRS Net Book Value: IDR ${req.snapshot.ifrsNetBookValue.toLocaleString('en-US')}
- Fiscal Net Book Value: IDR ${req.snapshot.fiscalNetBookValue.toLocaleString('en-US')}
- Selisih Temporer PSAK vs Fiskal (NBV): IDR ${req.snapshot.psakFiscalDiff.toLocaleString('en-US')}
- Active Leases (PSAK 116): ${req.snapshot.activeLeasesCount}
- Total Lease Liability: IDR ${req.snapshot.totalLeaseLiability.toLocaleString('en-US')}
- Total ROU Asset: IDR ${req.snapshot.totalRouAsset.toLocaleString('en-US')}
- CAPEX Budget: IDR ${req.snapshot.totalCapexBudget.toLocaleString('en-US')}
- CAPEX Actual: IDR ${req.snapshot.totalCapexActual.toLocaleString('en-US')}
- Maintenance Cost Total: IDR ${req.snapshot.maintenanceCostTotal.toLocaleString('en-US')} (${req.snapshot.pendingMaintenanceCount} open WO)
- CIP Total Spend: IDR ${req.snapshot.cipTotalSpend.toLocaleString('en-US')}
- Posted GL Journals: ${req.snapshot.journalsCount}
- Open Approvals: ${req.snapshot.openApprovalsCount}

Pertanyaan Pengguna:
${q}

Aturan Wajib:
1. Pisahkan secara eksplisit mana yang merupakan FAKTA DATABASE AKTUAL (verifiedFacts) dan mana yang merupakan ESTIMASI / SIMULASI (estimatesAndSimulations). Jika data = 0, nyatakan jujur bahwa belum ada transaksi tercatat.
2. Cantumkan tabel sumber PostgreSQL yang digunakan (sourceTables) dan formula akuntansi (formulasUsed).
3. Berikan asumsi eksplisit (assumptions) bila ada estimasi/proyeksi.
4. Ingatkan bahwa AI tidak melakukan auto-posting atau auto-approval.
`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'Enterprise Finance Copilot strictly grounded in PostgreSQL snapshot. Distinguish DB facts vs estimates explicitly. Reply in clear Indonesian.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answerNarrative: { type: Type.STRING },
          sourceTables: { type: Type.ARRAY, items: { type: Type.STRING } },
          formulasUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
          assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
          verifiedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
          estimatesAndSimulations: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'answerNarrative',
          'sourceTables',
          'formulasUsed',
          'assumptions',
          'verifiedFacts',
          'estimatesAndSimulations',
          'recommendedActions',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Omit<
    CopilotResponse,
    'status' | 'periodAnalyzed' | 'companyScope' | 'governanceNotice'
  >;

  return {
    status: 'ANSWERED',
    periodAnalyzed: req.reportingPeriod,
    companyScope: req.companyScope,
    answerNarrative: parsed.answerNarrative,
    sourceTables: parsed.sourceTables,
    formulasUsed: parsed.formulasUsed,
    assumptions: parsed.assumptions,
    verifiedFacts: parsed.verifiedFacts,
    estimatesAndSimulations: parsed.estimatesAndSimulations,
    recommendedActions: parsed.recommendedActions,
    governanceNotice:
      'AI Copilot hanya menyajikan analisis & rekomendasi. Jurnal akuntansi, approval, dan period-lock tetap memerlukan eksekusi & otorisasi manusia.',
  };
}

export interface ExtractedDocumentResult {
  documentType:
    | 'INVOICE'
    | 'PURCHASE_ORDER'
    | 'ACQUISITION_DOC'
    | 'LEASE_AGREEMENT'
    | 'INSURANCE_POLICY'
    | 'MAINTENANCE_REPORT'
    | 'ASSET_CERTIFICATE';
  documentNumber: string;
  vendorOrCounterparty: string;
  documentDate: string;
  expiryDate: string;
  currency: string;
  totalAmount: number;
  assetOrContractTitle: string;
  summary: string;
  extractedFields: Array<{ key: string; value: string }>;
  validationFlags: string[];
  confidencePct: number;
}

export async function extractIntelligentDocument(params: {
  fileName: string;
  mimeType: string;
  textContent?: string;
  base64Data?: string;
  documentTypeHint?: string;
}): Promise<ExtractedDocumentResult> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const instructionText = `Analyze the uploaded enterprise document (${params.fileName}, hint: ${params.documentTypeHint || 'AUTO'}).
Classify into one of: INVOICE, PURCHASE_ORDER, ACQUISITION_DOC, LEASE_AGREEMENT, INSURANCE_POLICY, MAINTENANCE_REPORT, ASSET_CERTIFICATE.
Extract structured metadata, raw numeric totalAmount (no currency symbols/commas), YYYY-MM-DD dates, key-value extractedFields, and list any anomalies or missing mandatory clauses in validationFlags.`;

  const contents: any[] = [];
  if (params.base64Data) {
    contents.push({
      inlineData: {
        mimeType: params.mimeType || 'application/pdf',
        data: params.base64Data,
      },
    });
  }
  contents.push(
    params.textContent
      ? `${instructionText}\n\nDocument Content:\n${params.textContent.slice(0, 24000)}`
      : instructionText
  );

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction:
        'Enterprise Document Intelligence extractor. Never invent missing numbers; flag missing fields in validationFlags. Human validation required before saving to ledger.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          documentType: { type: Type.STRING },
          documentNumber: { type: Type.STRING },
          vendorOrCounterparty: { type: Type.STRING },
          documentDate: { type: Type.STRING },
          expiryDate: { type: Type.STRING },
          currency: { type: Type.STRING },
          totalAmount: { type: Type.NUMBER },
          assetOrContractTitle: { type: Type.STRING },
          summary: { type: Type.STRING },
          extractedFields: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                value: { type: Type.STRING },
              },
              required: ['key', 'value'],
            },
          },
          validationFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
          confidencePct: { type: Type.INTEGER },
        },
        required: [
          'documentType',
          'documentNumber',
          'vendorOrCounterparty',
          'documentDate',
          'expiryDate',
          'currency',
          'totalAmount',
          'assetOrContractTitle',
          'summary',
          'extractedFields',
          'validationFlags',
          'confidencePct',
        ],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as ExtractedDocumentResult;
}
