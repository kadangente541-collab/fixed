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
