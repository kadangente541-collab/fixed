import React, { useState } from 'react';
import frameworkBlueprintImg from '../assets/images/enterprise_framework_blueprint_1796562774581.jpg';
import assetWorkflowImg from '../assets/images/asset_lifecycle_workflow_1796562776204.jpg';
import leaseWorkflowImg from '../assets/images/lease_accounting_workflow_1796562775673.jpg';
import tripleBookDiagramImg from '../assets/images/triple_book_engine_diagram_1796562777149.jpg';
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Cpu,
  Database,
  FileSignature,
  GitBranch,
  Layers,
  Maximize2,
  Network,
  Server,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';

type ViewMode = 'BLUEPRINTS' | 'WORKFLOWS' | 'FRAMEWORK' | 'ERD_FLOW';

interface WorkflowStepNode {
  id: string;
  stepNum: string;
  title: string;
  role: string;
  nodeType: 'START' | 'PROCESS' | 'GATE' | 'ENGINE' | 'LEDGER';
  color: string;
  domains: string;
  apiRoutes: string;
  dbTables: string;
  journalImpact: string;
  validationRule: string;
  summary: string;
}

interface BusinessWorkflowSpec {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  standardRef: string;
  imageSrc: string;
  imageCaption: string;
  steps: WorkflowStepNode[];
}

const VISUAL_BLUEPRINTS = [
  {
    id: 'framework',
    title: '5-Layer Enterprise System Framework Blueprint',
    category: 'System Architecture',
    detail: 'React 19 Terminal · Express API & Zod · 20 Core Engines · 30 Business Domains · Cloud SQL PostgreSQL',
    src: frameworkBlueprintImg,
  },
  {
    id: 'asset-flow',
    title: 'End-to-End Fixed Asset Lifecycle Workflow',
    category: 'Business Workflow · DOM-02 to DOM-15',
    detail: 'CAPEX Gate · Procurement & CIP · Capitalization · Asset Master & QR · Maintenance & Valuation · Disposal GL',
    src: assetWorkflowImg,
  },
  {
    id: 'lease-flow',
    title: 'PSAK 116 / IFRS 16 Lease Accounting Workflow',
    category: 'Lease Workflow · DOM-18 to DOM-21',
    detail: 'Contract Intake · Gemini AI Extraction · Lease Assessment · PV Engine · ROU & Liability · Amortization & Modification',
    src: leaseWorkflowImg,
  },
  {
    id: 'triple-book',
    title: 'Triple-Book Depreciation & Centralized Journal Hub',
    category: 'Accounting Engine · DOM-07, DOM-08, DOM-22, CORE-03',
    detail: 'Single Event · Commercial PSAK 16 · Consolidated IFRS · Fiscal PMK-72/2023 · 22% Deferred Tax · Balanced GL Adapters',
    src: tripleBookDiagramImg,
  },
];

const BUSINESS_WORKFLOWS: BusinessWorkflowSpec[] = [
  {
    id: 'wf-capex',
    code: 'WF-01',
    title: 'Capex-to-Asset Acquisition & CIP Capitalization',
    subtitle: 'Controls capital budget eligibility, procurement cost allocation, Construction In Progress accumulation, and atomic fixed asset capitalization.',
    standardRef: 'PSAK 16 / IAS 16 Initial Recognition',
    imageSrc: assetWorkflowImg,
    imageCaption: 'Asset Lifecycle Visual Pipeline',
    steps: [
      {
        id: 'cap-1',
        stepNum: '01',
        title: 'CAPEX Budget Check',
        role: 'Capex Controller',
        nodeType: 'GATE',
        color: '#398BFF',
        domains: 'DOM-17 · CORE-07',
        apiRoutes: 'GET /api/capex · POST /api/capex',
        dbTables: 'capex_budgets, approval_requests',
        journalImpact: 'Commitment reservation only (no GL posting yet)',
        validationRule: 'Budget utilization checked against department fiscal year allocation',
        summary: 'Validates capital request against approved department budget and routes threshold overrides to approval workflow.',
      },
      {
        id: 'cap-2',
        stepNum: '02',
        title: 'Procurement Cost Capture',
        role: 'Procurement Finance',
        nodeType: 'PROCESS',
        color: '#19C7D9',
        domains: 'DOM-03 · DOM-25',
        apiRoutes: 'POST /api/acquisitions',
        dbTables: 'asset_acquisitions, integration_logs',
        journalImpact: 'Pending capitalization suspense / AP voucher trace',
        validationRule: 'Total Cost = Purchase + Freight + Installation + Fees + Testing + Site Prep',
        summary: 'Aggregates PO, Goods Receipt, vendor invoice, and all directly attributable costs required to bring asset to working condition.',
      },
      {
        id: 'cap-3',
        stepNum: '03',
        title: 'CIP Accumulation',
        role: 'Project Engineer',
        nodeType: 'PROCESS',
        color: '#F59E0B',
        domains: 'DOM-05',
        apiRoutes: 'POST /api/cip',
        dbTables: 'cip_projects',
        journalImpact: 'Dr Construction In Progress (1590) / Cr AP-Accrued Capex (2110)',
        validationRule: 'Multi-stage cost tracking across material, labor, contractor & overhead',
        summary: 'Holds assets still under construction separately without starting depreciation until ready for intended use.',
      },
      {
        id: 'cap-4',
        stepNum: '04',
        title: 'Threshold & Period Gate',
        role: 'Fixed Asset Accountant',
        nodeType: 'GATE',
        color: '#FACC15',
        domains: 'DOM-04 · DOM-01.3',
        apiRoutes: 'POST /api/acquisitions/:id/capitalize',
        dbTables: 'accounting_periods, asset_categories',
        journalImpact: 'Blocks posting if period is LOCKED or below threshold',
        validationRule: 'Enforces company capitalization_threshold & open accounting period lock',
        summary: 'Determines CAPITALIZE vs EXPENSE eligibility and verifies that the target posting period is currently OPEN.',
      },
      {
        id: 'cap-5',
        stepNum: '05',
        title: 'Multi-Book Master Creation',
        role: 'System Engine',
        nodeType: 'ENGINE',
        color: '#22C55E',
        domains: 'DOM-02 · CORE-05',
        apiRoutes: 'POST /api/acquisitions/:id/capitalize · POST /api/cip/:id/capitalize',
        dbTables: 'assets, asset_books, asset_components',
        journalImpact: 'Seeds PSAK, IFRS, and Fiscal asset_books concurrently',
        validationRule: 'Generates unique asset_code, QR tag, and distinct book lives/salvage',
        summary: 'Atomically creates the Asset Master record and initializes parallel Commercial PSAK, Consolidated IFRS, and Tax Fiscal books.',
      },
      {
        id: 'cap-6',
        stepNum: '06',
        title: 'Balanced GL Capitalization',
        role: 'Journal Engine',
        nodeType: 'LEDGER',
        color: '#A855F7',
        domains: 'DOM-23 · CORE-03',
        apiRoutes: 'POST /api/accounting/ledger',
        dbTables: 'accounting_events, journal_entries, journal_lines',
        journalImpact: 'Dr Fixed Assets (1510) = Cr CIP / AP Clearing (1590 / 2110)',
        validationRule: 'Immutable journal enforced: totalDebit === totalCredit & idempotency key',
        summary: 'Posts balanced double-entry capitalization journal into the immutable General Ledger and writes ERP integration log.',
      },
    ],
  },
  {
    id: 'wf-depreciation',
    code: 'WF-02',
    title: 'Triple-Book Depreciation & Fiscal Tax Reconciliation',
    subtitle: 'Runs parallel monthly depreciation across Commercial PSAK, Consolidated IFRS, and Indonesian Fiscal Tax (UU HPP / PMK-72/2023) books with automated 22% deferred tax computation.',
    standardRef: 'PSAK 16 · IAS 16 · PSAK 46 · UU HPP / PMK-72/2023',
    imageSrc: tripleBookDiagramImg,
    imageCaption: 'Triple-Book & Deferred Tax Engine Schematic',
    steps: [
      {
        id: 'dep-1',
        stepNum: '01',
        title: 'Period Lock & Policy Check',
        role: 'Corporate Controller',
        nodeType: 'GATE',
        color: '#398BFF',
        domains: 'DOM-01.3 · DOM-22',
        apiRoutes: 'GET /api/fiscal/policies · POST /api/depreciation/run',
        dbTables: 'accounting_periods, fiscal_policies',
        journalImpact: 'Aborts run if period is LOCKED or duplicate batch exists',
        validationRule: 'Verifies open period and active versioned fiscal policy rates (Gol 1–4 & BLDG)',
        summary: 'Confirms the target YYYY-MM period is open and resolves applicable PSAK, IFRS, and Fiscal statutory depreciation rules.',
      },
      {
        id: 'dep-2',
        stepNum: '02',
        title: 'Asset & Component Engine',
        role: 'Depreciation Engine',
        nodeType: 'ENGINE',
        color: '#19C7D9',
        domains: 'DOM-06 · DOM-07 · CORE-04',
        apiRoutes: 'POST /api/depreciation/run',
        dbTables: 'assets, asset_books, asset_components',
        journalImpact: 'Computes monthly SL, Declining, DDB, or Units-of-Production charge',
        validationRule: 'NBV never drops below salvageValue; respects usefulLifeMonths',
        summary: 'Evaluates every active asset and registered sub-component using its assigned method and remaining useful life.',
      },
      {
        id: 'dep-3',
        stepNum: '03',
        title: 'Triple-Book Carrying Value',
        role: 'Accounting Engine',
        nodeType: 'PROCESS',
        color: '#14B8A6',
        domains: 'DOM-08 · CORE-05',
        apiRoutes: 'GET /api/depreciation/reconcile',
        dbTables: 'depreciation_runs, depreciation_schedules, asset_books',
        journalImpact: 'Updates accumulatedDepreciation and netBookValue per book',
        validationRule: 'PSAK, IFRS, and FISCAL balances tracked independently per asset',
        summary: 'Maintains synchronized Commercial PSAK, IFRS Consolidated, and Fiscal Tax carrying values side by side.',
      },
      {
        id: 'dep-4',
        stepNum: '04',
        title: '22% Deferred Tax Variance',
        role: 'Tax Accountant',
        nodeType: 'ENGINE',
        color: '#F59E0B',
        domains: 'DOM-22 · DOM-25',
        apiRoutes: 'GET /api/depreciation/reconcile',
        dbTables: 'asset_books, fiscal_policies',
        journalImpact: 'Deferred Tax Impact = (PSAK NBV - Fiscal NBV) × 22%',
        validationRule: 'Tracks temporary timing differences for PSAK 46 / IAS 12 tax reconciliation',
        summary: 'Quantifies commercial-vs-fiscal temporary differences per asset and surfaces total Deferred Tax Asset/Liability exposure.',
      },
      {
        id: 'dep-5',
        stepNum: '05',
        title: 'Immutable Depreciation GL',
        role: 'Journal Engine',
        nodeType: 'LEDGER',
        color: '#22C55E',
        domains: 'DOM-23 · CORE-03',
        apiRoutes: 'GET /api/accounting/ledger',
        dbTables: 'accounting_events, journal_entries, journal_lines',
        journalImpact: 'Dr Depreciation Expense (6100) = Cr Accumulated Depreciation (1591)',
        validationRule: 'Batch idempotency key prevents double depreciation in same period & book',
        summary: 'Commits balanced double-entry journal lines and records batch status as POSTED in depreciation_runs.',
      },
    ],
  },
  {
    id: 'wf-ops',
    code: 'WF-03',
    title: 'Asset Lifecycle Operations, Valuation & Disposal',
    subtitle: 'Tracks inter-branch transfers, preventive/corrective maintenance, QR physical verification, fair value revaluation/impairment, and derecognition gain/loss settlement.',
    standardRef: 'PSAK 16 · PSAK 48 / IAS 36 Impairment',
    imageSrc: assetWorkflowImg,
    imageCaption: 'Operations, Maintenance, Valuation & Disposal Pipeline',
    steps: [
      {
        id: 'ops-1',
        stepNum: '01',
        title: 'Custody & Branch Transfer',
        role: 'Asset Custodian',
        nodeType: 'PROCESS',
        color: '#398BFF',
        domains: 'DOM-09',
        apiRoutes: 'POST /api/operations/transfer',
        dbTables: 'asset_transfers, assets',
        journalImpact: 'Cost center reclassification memo / custodian audit trail',
        validationRule: 'Prevents transfer of DISPOSED assets; updates branch/dept/custodian',
        summary: 'Reassigns physical location, department, and custodian accountability while preserving historical asset lineage.',
      },
      {
        id: 'ops-2',
        stepNum: '02',
        title: 'Maintenance & Insurance',
        role: 'Facility Manager',
        nodeType: 'PROCESS',
        color: '#19C7D9',
        domains: 'DOM-10 · DOM-15',
        apiRoutes: 'POST /api/operations/maintenance',
        dbTables: 'maintenance_records, insurance_policies',
        journalImpact: 'Dr Repairs & Maintenance Expense (6200) / Cr Cash-AP (2110)',
        validationRule: 'Classifies PREVENTIVE, CORRECTIVE, or PREDICTIVE service & coverage status',
        summary: 'Logs servicing costs, downtime, vendor work orders, and links active industrial insurance policies.',
      },
      {
        id: 'ops-3',
        stepNum: '03',
        title: 'QR Physical Audit Scan',
        role: 'Field Auditor',
        nodeType: 'GATE',
        color: '#22C55E',
        domains: 'DOM-11',
        apiRoutes: 'POST /api/operations/verify',
        dbTables: 'physical_verifications, assets',
        journalImpact: 'Flags DAMAGED or MISSING assets for impairment review',
        validationRule: 'Captures physical condition (EXCELLENT/GOOD/FAIR/DAMAGED) & actual location',
        summary: 'Validates physical existence of fixed assets against book records using QR/barcode scan results.',
      },
      {
        id: 'ops-4',
        stepNum: '04',
        title: 'Impairment & Revaluation',
        role: 'Valuation Specialist',
        nodeType: 'ENGINE',
        color: '#F59E0B',
        domains: 'DOM-12 · DOM-13',
        apiRoutes: 'POST /api/operations/valuation',
        dbTables: 'asset_impairments, asset_books',
        journalImpact: 'Dr Impairment Loss (6400) / Cr Accum. Impairment (1592) or OCI Surplus',
        validationRule: 'Computes Carrying Amount vs Recoverable / Fair Value across active books',
        summary: 'Records PSAK 48 impairment losses or revaluation fair value adjustments and recalculates future carrying value.',
      },
      {
        id: 'ops-5',
        stepNum: '05',
        title: 'Disposal & Gain/Loss GL',
        role: 'Fixed Asset Accountant',
        nodeType: 'LEDGER',
        color: '#EF4444',
        domains: 'DOM-14 · CORE-03',
        apiRoutes: 'POST /api/operations/dispose',
        dbTables: 'asset_disposals, assets, asset_books, journal_entries',
        journalImpact: 'Derecognizes Cost & Accum. Depr., books Proceeds & Gain/(Loss) on Disposal',
        validationRule: 'Marks asset DISPOSED (NBV -> 0) and blocks any future depreciation runs',
        summary: 'Executes sale, scrapping, or retirement derecognition with automatic balanced gain/loss journal posting.',
      },
    ],
  },
  {
    id: 'wf-lease',
    code: 'WF-04',
    title: 'PSAK 116 / IFRS 16 Lease Accounting & Modification',
    subtitle: 'Transforms lease agreements into discounted Present Value lease liabilities and Right-of-Use assets with automated amortization schedules and modification remeasurement.',
    standardRef: 'PSAK 116 / IFRS 16 Leases',
    imageSrc: leaseWorkflowImg,
    imageCaption: 'PSAK 116 / IFRS 16 Lease Workflow Blueprint',
    steps: [
      {
        id: 'ls-1',
        stepNum: '01',
        title: 'Contract & AI Extraction',
        role: 'Lease Analyst / AI',
        nodeType: 'PROCESS',
        color: '#A855F7',
        domains: 'DOM-18 · DOM-28',
        apiRoutes: 'POST /api/ai/extract-lease',
        dbTables: 'lease_contracts',
        journalImpact: 'Draft clause extraction only (no financial impact prior to validation)',
        validationRule: 'Gemini extracts lessor, payment, term, discount rate, renewal & termination clauses',
        summary: 'Ingests raw lease agreements and converts unstructured commercial clauses into structured financial contract inputs.',
      },
      {
        id: 'ls-2',
        stepNum: '02',
        title: 'Lease Identification Gate',
        role: 'Controller (Human Gate)',
        nodeType: 'GATE',
        color: '#FACC15',
        domains: 'DOM-19 · CORE-10',
        apiRoutes: 'POST /api/leases',
        dbTables: 'lease_contracts',
        journalImpact: 'Routes CONTAINS_LEASE to balance sheet; NON_LEASE to service expense',
        validationRule: 'Checks Identified Asset + Economic Benefit + Right to Direct Use + No Substitution',
        summary: 'Applies PSAK 116 contract evaluation criteria with mandatory human validation before asset recognition.',
      },
      {
        id: 'ls-3',
        stepNum: '03',
        title: 'PV, ROU & Liability Engine',
        role: 'Lease Math Engine',
        nodeType: 'ENGINE',
        color: '#19C7D9',
        domains: 'DOM-20 · CORE-06',
        apiRoutes: 'POST /api/leases',
        dbTables: 'lease_contracts, lease_amortization_schedules',
        journalImpact: 'Dr ROU Asset (1550) = Cr Lease Liability (2410) + IDC / Restoration / Prepaid',
        validationRule: 'Supports MONTHLY / QUARTERLY / ANNUAL & BEGINNING / END payment timing',
        summary: 'Discounts future lease cash flows at IBR/discount rate, splits Current vs Non-Current liability, and builds full amortization schedule.',
      },
      {
        id: 'ls-4',
        stepNum: '04',
        title: 'Monthly Lease Posting',
        role: 'Journal Engine',
        nodeType: 'LEDGER',
        color: '#398BFF',
        domains: 'DOM-20.3 · CORE-03',
        apiRoutes: 'POST /api/leases/:id/pay-next',
        dbTables: 'lease_amortization_schedules, journal_entries, journal_lines',
        journalImpact: 'Dr Interest (6300) + Dr Lease Liability (2410) = Cr Cash (1110); Dr ROU Depr.',
        validationRule: 'Updates outstandingLiability and marks schedule period PAID atomically',
        summary: 'Posts periodic effective-interest reduction, cash settlement, and straight-line ROU depreciation journals.',
      },
      {
        id: 'ls-5',
        stepNum: '05',
        title: 'Modification Remeasurement',
        role: 'Lease Controller',
        nodeType: 'ENGINE',
        color: '#22C55E',
        domains: 'DOM-21',
        apiRoutes: 'POST /api/leases/:id/modify',
        dbTables: 'lease_modifications, lease_contracts, lease_amortization_schedules',
        journalImpact: 'Adjusts ROU Asset & Lease Liability by PV Delta (+/- Gain/Loss on scope cut)',
        validationRule: 'Recalculates remaining schedules using revised payment, term, and discount rate',
        summary: 'Handles term extensions, rent escalations, or scope reductions with full audit trace in lease_modifications.',
      },
    ],
  },
  {
    id: 'wf-ledger',
    code: 'WF-05',
    title: 'Centralized Accounting Engine & Multi-Adapter ERP Bus',
    subtitle: 'Ensures every financial event across assets, depreciation, valuations, disposals, and leases passes through a single idempotent, balanced double-entry journal hub.',
    standardRef: 'Double-Entry Ledger · Subledger Integrity · ERP Sync',
    imageSrc: tripleBookDiagramImg,
    imageCaption: 'Centralized Journal Hub & ERP Integration Bus',
    steps: [
      {
        id: 'gl-1',
        stepNum: '01',
        title: 'Domain Event Trigger',
        role: 'Source Modules',
        nodeType: 'PROCESS',
        color: '#398BFF',
        domains: 'DOM-04 · DOM-07 · DOM-14 · DOM-20',
        apiRoutes: 'Capitalize / Depreciate / Dispose / Lease endpoints',
        dbTables: 'accounting_events',
        journalImpact: 'Creates standardized event with sourceModule, bookCode & idempotencyKey',
        validationRule: 'Unique idempotencyKey blocks duplicate accounting events',
        summary: 'Normalizes operational triggers into immutable accounting events before touching the ledger.',
      },
      {
        id: 'gl-2',
        stepNum: '02',
        title: 'Account Rule Mapping',
        role: 'Accounting Rule Engine',
        nodeType: 'ENGINE',
        color: '#19C7D9',
        domains: 'CORE-02 · DOM-23',
        apiRoutes: 'src/services/journal-engine.ts',
        dbTables: 'accounting_events',
        journalImpact: 'Maps eventType -> CoA accountCode, accountName & costCenter',
        validationRule: 'Supports PSAK, IFRS, and FISCAL book-specific posting profiles',
        summary: 'Translates business event semantics into structured Chart of Accounts debit and credit line instructions.',
      },
      {
        id: 'gl-3',
        stepNum: '03',
        title: 'Balance & Immutability Gate',
        role: 'Centralized Journal Engine',
        nodeType: 'GATE',
        color: '#22C55E',
        domains: 'CORE-03 · DOM-24',
        apiRoutes: 'GET /api/accounting/ledger',
        dbTables: 'journal_entries, journal_lines',
        journalImpact: 'Enforces SUM(debit) === SUM(credit) & isImmutable = true',
        validationRule: 'Rejects any unbalanced journal; changes require reversal entry, never mutation',
        summary: 'Guarantees zero-tolerance double-entry mathematical integrity on every ledger write.',
      },
      {
        id: 'gl-4',
        stepNum: '04',
        title: '6-Adapter ERP Integration',
        role: 'Integration Hub',
        nodeType: 'LEDGER',
        color: '#A855F7',
        domains: 'DOM-25 · CORE-08',
        apiRoutes: 'GET /api/accounting/ledger',
        dbTables: 'integration_logs',
        journalImpact: 'Dispatches GL, AP, Procurement, Cost Accounting, Budget & Tax payloads',
        validationRule: 'Logs direction, referenceNumber, status & payloadSummary per sync',
        summary: 'Keeps external ERP General Ledger, AP, Budget, and Indonesian Tax reporting channels synchronized.',
      },
    ],
  },
  {
    id: 'wf-governance',
    code: 'WF-06',
    title: 'AI Grounded Intelligence, UWSAE Audit & Governance Control',
    subtitle: 'Combines live PostgreSQL-grounded Gemini advisory insights (with human approval gates), automated 7-pillar UWSAE system auditing, and Domain 30 Development Control tracking.',
    standardRef: 'Human-in-the-Loop AI · UWSAE 7-Pillar Audit · Phase Gates',
    imageSrc: frameworkBlueprintImg,
    imageCaption: 'AI Grounded Governance & System Control Architecture',
    steps: [
      {
        id: 'gov-1',
        stepNum: '01',
        title: 'Live SQL Evidence Extraction',
        role: 'AI Data Grounder',
        nodeType: 'ENGINE',
        color: '#19C7D9',
        domains: 'DOM-28 · CORE-09',
        apiRoutes: 'POST /api/ai/analyze',
        dbTables: 'assets, asset_books, lease_contracts, depreciation_runs',
        journalImpact: 'Read-only analytical snapshot (zero unapproved ledger mutations)',
        validationRule: 'AI sees real PostgreSQL aggregates only — never fabricated estimates',
        summary: 'Queries live asset NBV, depreciation variances, and lease exposures from PostgreSQL before invoking Gemini.',
      },
      {
        id: 'gov-2',
        stepNum: '02',
        title: 'WHAT / SO WHAT / WHY / NOW WHAT',
        role: 'Gemini 2.5 Flash',
        nodeType: 'PROCESS',
        color: '#A855F7',
        domains: 'DOM-28.1',
        apiRoutes: 'POST /api/ai/analyze',
        dbTables: 'ai_insights',
        journalImpact: 'Stores confidencePct, modelUsed, and structured evidenceJson',
        validationRule: 'Falls back to deterministic financial summary if Gemini key absent',
        summary: 'Generates structured executive advisory insights anchored in verifiable database records.',
      },
      {
        id: 'gov-3',
        stepNum: '03',
        title: 'Human AI Approval Gate',
        role: 'Financial Controller',
        nodeType: 'GATE',
        color: '#FACC15',
        domains: 'DOM-26 · CORE-10',
        apiRoutes: 'POST /api/ai/insights/:id/decision',
        dbTables: 'ai_insights',
        journalImpact: 'No recommendation executes without APPROVED controller sign-off',
        validationRule: 'Tracks PENDING_REVIEW -> APPROVED / REJECTED with feedbackNote',
        summary: 'Enforces human-in-the-loop accountability over AI recommendations and lease extraction outputs.',
      },
      {
        id: 'gov-4',
        stepNum: '04',
        title: 'UWSAE & Dev Control Gate',
        role: 'System Architect / QA',
        nodeType: 'LEDGER',
        color: '#22C55E',
        domains: 'DOM-30 · CORE-13 · CORE-15',
        apiRoutes: 'POST /api/uwsae/run · POST /api/dev-control/sync · POST /api/dev-control/phases/:n/approve',
        dbTables: 'module_registry, feature_registry, phase_registry, phase_gate_results',
        journalImpact: 'Verifies live debit===credit ledger & 14-dimension module readiness',
        validationRule: 'Blocks Phase Gate approval if failedFeatures > 0 or blockedFeatures > 0',
        summary: 'Continuously audits codebase, DB schema, accounting equations, and runtime endpoints before sign-off.',
      },
    ],
  },
];

const FRAMEWORK_LAYERS = [
  {
    layerNum: 'Layer 01',
    title: 'Presentation & Financial Terminal Interface',
    tech: 'React 19 · Vite 8 · Tailwind CSS v4 · Apache ECharts 6 · Lucide Icons',
    color: '#19C7D9',
    files: 'src/App.tsx · src/components/*.tsx (13 modular views)',
    modules: [
      'Executive Bloomberg Terminal & Industry KPIs',
      'Fixed Asset, Acquisition & CIP Workbenches',
      'Triple-Book Depreciation & Fiscal Policy UI',
      'PSAK 116 Lease, CAPEX & Immutable GL Views',
      'UWSAE Audit Console & Dev Control Center',
      'Architecture & Business Workflow Diagrams',
    ],
  },
  {
    layerNum: 'Layer 02',
    title: 'API Gateway, Input Validation & Access Guard',
    tech: 'Express 4 · Zod Strict Request Schemas · Open-Workspace / Company Scope Guard',
    color: '#398BFF',
    files: 'server.ts (50+ REST Endpoints) · src/middleware/auth.ts',
    modules: [
      'UUID Scope Validation (resolveScopedCompanies)',
      'Structured HTTP 400 Zod Error Handling',
      'Period Lock Enforcement Middleware',
      'Production Static Dist + Vite Dev Middleware',
      'Health Check & Cloud Run PORT=3000 Ready',
    ],
  },
  {
    layerNum: 'Layer 03',
    title: '20 Core Accounting, Valuation, AI & Governance Engines',
    tech: 'TypeScript Node v22 Strip-Types Compatible Services',
    color: '#22C55E',
    files: 'src/services/accounting-engine.ts · journal-engine.ts · gemini-service.ts · dev-control-engine.ts · uwsae/*',
    modules: [
      'CORE-01..05: Period, Accounting Rules, Journal, Depr, Multi-Book',
      'CORE-06..10: Lease PV, Budget, ERP Integration, AI, Workflow Gate',
      'CORE-11..15: Auth/Company Guard, Audit Log, UWSAE, Export, Health',
      'CORE-16..20: QR Tagging, Threshold, Reversal, Tax Sync, Dev Control',
    ],
  },
  {
    layerNum: 'Layer 04',
    title: '30 Business Domains (DOM-01 to DOM-30)',
    tech: '57 Submodules & 14-Dimension Feature Availability Registry',
    color: '#A855F7',
    files: 'Tracked live in module_registry & feature_registry',
    modules: [
      'DOM-01..08: Org, Asset Master, Acq, Cap, CIP, Component, Depr, Books',
      'DOM-09..16: Transfer, Maint, QR Audit, Impair, Reval, Disposal, Ins, Reporting',
      'DOM-17..24: CAPEX, Lease Reg, Lease Assess, Lease Acct, Mod, Fiscal, GL, Ledger',
      'DOM-25..30: ERP Integration, Approvals, Analytics, AI, RBAC, Dev Control',
    ],
  },
  {
    layerNum: 'Layer 05',
    title: 'Cloud SQL PostgreSQL Database & Drizzle ORM Layer',
    tech: 'PostgreSQL (asia-southeast1) · Drizzle ORM · Transactional Ledger Integrity',
    color: '#F59E0B',
    files: 'src/db/schema.ts (40+ Tables) · src/db/index.ts · src/services/seed-service.ts',
    modules: [
      'Organization, Companies, Departments, Accounting Periods',
      'Assets, Categories, Asset Books, Components, CIP, Acquisitions',
      'Transfers, Maintenance, Physical Audits, Impairments, Disposals, Insurance',
      'Lease Contracts, Amortization Schedules, Modifications, CAPEX Budgets',
      'Accounting Events, Immutable Journals/Lines, Approvals, ERP Logs, Fiscal Policies',
      'AI Insights, UWSAE Runs/Findings, Module/Submodule/Feature/Phase Registries',
    ],
  },
];

function ResilientDiagramImage({
  src,
  alt,
  title,
  onZoom,
}: {
  src: string;
  alt: string;
  title: string;
  onZoom?: () => void;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full aspect-video bg-[#080B10] border border-[#273342] rounded-lg flex flex-col items-center justify-center p-6 text-center">
        <Network className="w-10 h-10 text-[#19C7D9] mb-2" />
        <p className="text-xs font-semibold text-[#F1F5F9]">{title}</p>
        <p className="text-[11px] text-[#718096] mt-1">
          Diagram visual container ready — interactive SVG diagram remains active below.
        </p>
      </div>
    );
  }

  return (
    <div className="relative group rounded-lg overflow-hidden border border-[#273342] bg-[#080B10]">
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full aspect-video object-cover block"
      />
      {onZoom && (
        <button
          type="button"
          onClick={onZoom}
          className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#080B10]/85 hover:bg-[#182230] border border-[#273342] text-[11px] font-medium text-[#F1F5F9] cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5 text-[#19C7D9]" />
          <span>Full View</span>
        </button>
      )}
    </div>
  );
}

export function ArchitectureAndWorkflowView() {
  const [viewMode, setViewMode] = useState<ViewMode>('WORKFLOWS');
  const [activeWorkflowId, setActiveWorkflowId] = useState<string>(BUSINESS_WORKFLOWS[0].id);
  const [selectedStepId, setSelectedStepId] = useState<string>(BUSINESS_WORKFLOWS[0].steps[0].id);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string; detail: string } | null>(null);

  const activeWorkflow =
    BUSINESS_WORKFLOWS.find((w) => w.id === activeWorkflowId) || BUSINESS_WORKFLOWS[0];
  const selectedStep =
    activeWorkflow.steps.find((s) => s.id === selectedStepId) || activeWorkflow.steps[0];

  const handleSelectWorkflow = (wf: BusinessWorkflowSpec) => {
    setActiveWorkflowId(wf.id);
    setSelectedStepId(wf.steps[0].id);
  };

  return (
    <div className="space-y-6">
      {/* Top Section Header & Mode Switcher */}
      <div className="bg-[#0D1118] border border-[#273342] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Workflow className="w-5 h-5 text-[#19C7D9]" />
            <h2 className="font-display text-base font-bold text-[#F1F5F9]">
              Enterprise Business Workflows &amp; System Framework Architecture
            </h2>
          </div>
          <p className="text-xs text-[#A5B1C2] mt-1">
            Visual engineering diagrams covering all 6 core financial lifecycles, 5-layer system framework, 30 Business Domains, 20 Core Engines &amp; PostgreSQL ERD.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#080B10] border border-[#273342] rounded-lg p-1">
          {[
            { id: 'WORKFLOWS' as const, label: 'Business Workflows (6)', icon: GitBranch },
            { id: 'FRAMEWORK' as const, label: '5-Layer Framework', icon: Layers },
            { id: 'BLUEPRINTS' as const, label: 'Visual Blueprint Gallery', icon: Network },
            { id: 'ERD_FLOW' as const, label: 'Database ERD & Ledger Flow', icon: Database },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#398BFF] text-white'
                    : 'text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MODE 1: INTERACTIVE BUSINESS WORKFLOWS (6 END-TO-END FLOWS + VISUAL BLUEPRINT) */}
      {viewMode === 'WORKFLOWS' && (
        <div className="space-y-5">
          {/* Workflow Selector Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {BUSINESS_WORKFLOWS.map((wf) => {
              const active = wf.id === activeWorkflow.id;
              return (
                <button
                  key={wf.id}
                  onClick={() => handleSelectWorkflow(wf)}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#182230] border-[#398BFF]'
                      : 'bg-[#121923] border-[#273342] hover:bg-[#182230]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#19C7D9]">{wf.code}</span>
                    <span className="font-mono text-[11px] text-[#718096]">
                      {wf.steps.length} Stages
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#F1F5F9] mt-1">{wf.title}</p>
                  <p className="text-[11px] text-[#A5B1C2] mt-1 line-clamp-2">{wf.standardRef}</p>
                </button>
              );
            })}
          </div>

          {/* Interactive SVG Flowchart Canvas + Step Inspector */}
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#273342] pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#718096]">
                  <span className="font-mono font-bold text-[#19C7D9]">{activeWorkflow.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeWorkflow.standardRef}</span>
                </div>
                <h3 className="font-display text-base font-bold text-[#F1F5F9] mt-1">
                  {activeWorkflow.title}
                </h3>
                <p className="text-xs text-[#A5B1C2] mt-0.5 max-w-3xl">
                  {activeWorkflow.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    src: activeWorkflow.imageSrc,
                    title: activeWorkflow.title,
                    detail: activeWorkflow.standardRef,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080B10] hover:bg-[#182230] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#19C7D9]" />
                <span>Open High-Res Diagram</span>
              </button>
            </div>

            {/* Precision Interactive Flowchart SVG */}
            <div className="bg-[#080B10] border border-[#273342] rounded-xl p-4 overflow-x-auto">
              <svg
                viewBox={`0 0 ${activeWorkflow.steps.length * 220} 210`}
                className="w-full min-w-[780px] h-auto"
                role="img"
                aria-label={`${activeWorkflow.title} interactive flowchart`}
              >
                <defs>
                  <marker
                    id="flow-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#398BFF" />
                  </marker>
                </defs>

                {/* Subtle Engineering Grid */}
                <line x1="0" y1="30" x2={activeWorkflow.steps.length * 220} y2="30" stroke="#182230" strokeWidth="1" />
                <line x1="0" y1="185" x2={activeWorkflow.steps.length * 220} y2="185" stroke="#182230" strokeWidth="1" />

                {activeWorkflow.steps.map((step, idx) => {
                  const x = idx * 220 + 14;
                  const y = 44;
                  const w = 178;
                  const h = 118;
                  const isSelected = step.id === selectedStep.id;
                  const hasNext = idx < activeWorkflow.steps.length - 1;
                  return (
                    <g
                      key={step.id}
                      onClick={() => setSelectedStepId(step.id)}
                      className="cursor-pointer"
                    >
                      {hasNext && (
                        <line
                          x1={x + w + 2}
                          y1={y + h / 2}
                          x2={x + w + 38}
                          y2={y + h / 2}
                          stroke="#398BFF"
                          strokeWidth="2"
                          markerEnd="url(#flow-arrow)"
                        />
                      )}

                      <rect
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        rx="8"
                        fill={isSelected ? '#182230' : '#121923'}
                        stroke={isSelected ? step.color : '#273342'}
                        strokeWidth={isSelected ? '2' : '1.2'}
                      />
                      {/* Top Color Strip */}
                      <rect
                        x={x}
                        y={y}
                        width={w}
                        height="4"
                        rx="2"
                        fill={step.color}
                      />

                      <text
                        x={x + 12}
                        y={y + 24}
                        fill={step.color}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="700"
                      >
                        STEP {step.stepNum} · {step.nodeType}
                      </text>

                      <text
                        x={x + 12}
                        y={y + 46}
                        fill="#F1F5F9"
                        fontSize="12"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                        fontWeight="700"
                      >
                        {step.title.length > 23 ? step.title.slice(0, 22) + '…' : step.title}
                      </text>

                      <text
                        x={x + 12}
                        y={y + 68}
                        fill="#A5B1C2"
                        fontSize="10"
                        fontFamily="DM Sans, sans-serif"
                      >
                        Role: {step.role.length > 22 ? step.role.slice(0, 21) + '…' : step.role}
                      </text>

                      <text
                        x={x + 12}
                        y={y + 88}
                        fill="#718096"
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {step.domains}
                      </text>

                      <text
                        x={x + 12}
                        y={y + 106}
                        fill={isSelected ? '#19C7D9' : '#536174'}
                        fontSize="9.5"
                        fontFamily="DM Sans, sans-serif"
                      >
                        {isSelected ? 'Inspecting details below' : 'Click node to inspect'}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Selected Node Technical & Accounting Detail Panel + Visual Blueprint Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-7 bg-[#0D1118] border border-[#273342] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#273342] pb-2.5">
                  <div>
                    <span
                      className="font-mono text-xs font-bold mr-2"
                      style={{ color: selectedStep.color }}
                    >
                      STAGE {selectedStep.stepNum} ({selectedStep.nodeType})
                    </span>
                    <span className="text-sm font-bold text-[#F1F5F9]">{selectedStep.title}</span>
                  </div>
                  <span className="text-xs text-[#A5B1C2]">Owner: {selectedStep.role}</span>
                </div>

                <p className="text-xs text-[#F1F5F9] leading-relaxed">{selectedStep.summary}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                  <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
                    <p className="text-[11px] text-[#718096]">Double-Entry / Accounting Impact</p>
                    <p className="font-mono text-[11px] text-[#22C55E] mt-1">
                      {selectedStep.journalImpact}
                    </p>
                  </div>
                  <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
                    <p className="text-[11px] text-[#718096]">Control &amp; Validation Gate</p>
                    <p className="text-[11px] text-[#FACC15] mt-1">{selectedStep.validationRule}</p>
                  </div>
                  <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
                    <p className="text-[11px] text-[#718096]">API Endpoints</p>
                    <p className="font-mono text-[11px] text-[#19C7D9] mt-1">
                      {selectedStep.apiRoutes}
                    </p>
                  </div>
                  <div className="bg-[#121923] border border-[#273342] rounded-lg p-3">
                    <p className="text-[11px] text-[#718096]">PostgreSQL Tables &amp; Domains</p>
                    <p className="font-mono text-[11px] text-[#398BFF] mt-1">
                      {selectedStep.dbTables}
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between bg-[#0D1118] border border-[#273342] rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#F1F5F9]">
                    {activeWorkflow.imageCaption}
                  </p>
                  <span className="font-mono text-[11px] text-[#718096]">16:9 Diagram</span>
                </div>
                <ResilientDiagramImage
                  src={activeWorkflow.imageSrc}
                  alt={activeWorkflow.imageCaption}
                  title={activeWorkflow.imageCaption}
                  onZoom={() =>
                    setLightboxImage({
                      src: activeWorkflow.imageSrc,
                      title: activeWorkflow.imageCaption,
                      detail: activeWorkflow.standardRef,
                    })
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: 5-LAYER SYSTEM FRAMEWORK & TECHNICAL ARCHITECTURE */}
      {viewMode === 'FRAMEWORK' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-6 bg-[#121923] border border-[#273342] rounded-xl p-4 flex flex-col justify-between space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Enterprise 5-Layer Architecture Blueprint
                </h3>
                <p className="text-xs text-[#A5B1C2] mt-0.5">
                  Isometric schematic illustrating separation between Financial Terminal UI, Express/Zod Gateway, 20 Core Engines, 30 Business Domains, and Cloud SQL PostgreSQL.
                </p>
              </div>
              <ResilientDiagramImage
                src={frameworkBlueprintImg}
                alt="Enterprise 5-Layer System Framework Blueprint"
                title="Enterprise 5-Layer System Framework"
                onZoom={() =>
                  setLightboxImage({
                    src: frameworkBlueprintImg,
                    title: 'Enterprise 5-Layer System Framework Blueprint',
                    detail: 'React 19 · Express 4 · 20 Core Engines · 30 Domains · Cloud SQL PostgreSQL',
                  })
                }
              />
            </div>

            <div className="lg:col-span-6 bg-[#121923] border border-[#273342] rounded-xl p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Interactive Architecture Stack Diagram
              </h3>
              <div className="space-y-2.5">
                {FRAMEWORK_LAYERS.map((layer, index) => (
                  <div
                    key={layer.layerNum}
                    className="bg-[#0D1118] border border-[#273342] rounded-lg p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono text-[11px] font-bold"
                          style={{ color: layer.color }}
                        >
                          {layer.layerNum}
                        </span>
                        <span className="text-xs font-semibold text-[#F1F5F9]">{layer.title}</span>
                      </div>
                      <span className="font-mono text-[10px] text-[#718096]">{layer.files}</span>
                    </div>
                    <p className="text-[11px] text-[#A5B1C2] mt-1">{layer.tech}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                      {layer.modules.map((mod) => (
                        <div
                          key={mod}
                          className="text-[11px] text-[#F1F5F9] bg-[#121923] border border-[#273342]/80 rounded px-2 py-1"
                        >
                          {mod}
                        </div>
                      ))}
                    </div>
                    {index < FRAMEWORK_LAYERS.length - 1 && (
                      <div className="flex justify-center pt-1.5">
                        <ArrowRight className="w-3.5 h-3.5 text-[#398BFF] rotate-90" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: HIGH-RES VISUAL BLUEPRINT GALLERY (ALL 4 GENERATED DIAGRAMS) */}
      {viewMode === 'BLUEPRINTS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {VISUAL_BLUEPRINTS.map((bp) => (
            <div
              key={bp.id}
              className="bg-[#121923] border border-[#273342] rounded-xl p-4 space-y-3"
            >
              <div>
                <p className="text-[11px] font-mono text-[#19C7D9]">{bp.category}</p>
                <h3 className="font-display text-sm font-bold text-[#F1F5F9] mt-0.5">
                  {bp.title}
                </h3>
                <p className="text-xs text-[#A5B1C2] mt-0.5">{bp.detail}</p>
              </div>
              <ResilientDiagramImage
                src={bp.src}
                alt={bp.title}
                title={bp.title}
                onZoom={() =>
                  setLightboxImage({
                    src: bp.src,
                    title: bp.title,
                    detail: bp.detail,
                  })
                }
              />
            </div>
          ))}
        </div>
      )}

      {/* MODE 4: POSTGRESQL DATABASE ERD & DATA FLOW SVG */}
      {viewMode === 'ERD_FLOW' && (
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
              Cloud SQL PostgreSQL Relational Schema &amp; Double-Entry Data Flow (40+ Tables)
            </h3>
            <p className="text-xs text-[#A5B1C2] mt-0.5">
              Foreign-key hierarchy from Organization &amp; Holding Entities down to Multi-Book Assets, Lease Schedules, Immutable Journals, and Development Governance Registries.
            </p>
          </div>

          <div className="bg-[#080B10] border border-[#273342] rounded-xl p-4 overflow-x-auto">
            <svg
              viewBox="0 0 1160 540"
              className="w-full min-w-[960px] h-auto"
              role="img"
              aria-label="PostgreSQL Entity Relationship Architecture Diagram"
            >
              <defs>
                <marker
                  id="erd-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#19C7D9" />
                </marker>
              </defs>

              {/* Cluster 1: Enterprise Org */}
              <g>
                <rect x="20" y="20" width="240" height="145" rx="8" fill="#121923" stroke="#398BFF" strokeWidth="1.5" />
                <rect x="20" y="20" width="240" height="28" rx="6" fill="#182230" />
                <text x="32" y="38" fill="#398BFF" fontSize="11" fontFamily="JetBrains Mono" fontWeight="700">
                  1. ORGANIZATION &amp; PERIODS
                </text>
                <text x="32" y="66" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">organizations (PK id)</text>
                <text x="32" y="88" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">companies (FK organization_id)</text>
                <text x="32" y="110" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">departments (FK company_id)</text>
                <text x="32" y="132" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">accounting_periods (is_locked)</text>
                <text x="32" y="152" fill="#718096" fontSize="10" fontFamily="JetBrains Mono">users &amp; role_assignments</text>
              </g>

              {/* Cluster 2: Asset Master & Valuation */}
              <g>
                <rect x="320" y="20" width="260" height="185" rx="8" fill="#121923" stroke="#19C7D9" strokeWidth="1.5" />
                <rect x="320" y="20" width="260" height="28" rx="6" fill="#182230" />
                <text x="332" y="38" fill="#19C7D9" fontSize="11" fontFamily="JetBrains Mono" fontWeight="700">
                  2. FIXED ASSET &amp; MULTI-BOOK
                </text>
                <text x="332" y="66" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">asset_categories (thresholds)</text>
                <text x="332" y="88" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">assets (FK company_id, qr_code)</text>
                <text x="332" y="110" fill="#22C55E" fontSize="11" fontFamily="JetBrains Mono">asset_books (PSAK | IFRS | FISCAL)</text>
                <text x="332" y="132" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">asset_components (FK asset_id)</text>
                <text x="332" y="154" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">asset_acquisitions &amp; cip_projects</text>
                <text x="332" y="176" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">depreciation_runs &amp; schedules</text>
                <text x="332" y="196" fill="#718096" fontSize="10" fontFamily="JetBrains Mono">fiscal_policies (PMK-72/2023)</text>
              </g>

              {/* Cluster 3: Lifecycle Ops */}
              <g>
                <rect x="320" y="230" width="260" height="145" rx="8" fill="#121923" stroke="#14B8A6" strokeWidth="1.5" />
                <rect x="320" y="230" width="260" height="28" rx="6" fill="#182230" />
                <text x="332" y="248" fill="#14B8A6" fontSize="11" fontFamily="JetBrains Mono" fontWeight="700">
                  3. OPERATIONS &amp; VALUATION
                </text>
                <text x="332" y="276" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">asset_transfers</text>
                <text x="332" y="298" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">maintenance_records</text>
                <text x="332" y="320" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">physical_verifications (QR)</text>
                <text x="332" y="342" fill="#F59E0B" fontSize="11" fontFamily="JetBrains Mono">asset_impairments / revaluations</text>
                <text x="332" y="364" fill="#EF4444" fontSize="11" fontFamily="JetBrains Mono">asset_disposals &amp; insurance_policies</text>
              </g>

              {/* Cluster 4: Lease Accounting */}
              <g>
                <rect x="20" y="230" width="240" height="145" rx="8" fill="#121923" stroke="#A855F7" strokeWidth="1.5" />
                <rect x="20" y="230" width="240" height="28" rx="6" fill="#182230" />
                <text x="32" y="248" fill="#A855F7" fontSize="11" fontFamily="JetBrains Mono" fontWeight="700">
                  4. LEASE (PSAK 116 / IFRS 16)
                </text>
                <text x="32" y="276" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">lease_contracts (ROU, Liab PV)</text>
                <text x="32" y="298" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">lease_amortization_schedules</text>
                <text x="32" y="320" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">lease_modifications</text>
                <text x="32" y="348" fill="#718096" fontSize="10" fontFamily="JetBrains Mono">capex_budgets &amp; approval_requests</text>
              </g>

              {/* Cluster 5: Centralized Accounting Ledger */}
              <g>
                <rect x="640" y="20" width="260" height="225" rx="8" fill="#121923" stroke="#22C55E" strokeWidth="1.8" />
                <rect x="640" y="20" width="260" height="28" rx="6" fill="#182230" />
                <text x="652" y="38" fill="#22C55E" fontSize="11" fontFamily="JetBrains Mono" fontWeight="700">
                  5. IMMUTABLE DOUBLE-ENTRY GL
                </text>
                <text x="652" y="68" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">accounting_events (idempotent)</text>
                <text x="652" y="92" fill="#22C55E" fontSize="11" fontFamily="JetBrains Mono">journal_entries (Dr == Cr)</text>
                <text x="652" y="116" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">journal_lines (account_code)</text>
                <text x="652" y="142" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">integration_logs (6 Adapters)</text>
                <text x="652" y="168" fill="#718096" fontSize="10" fontFamily="JetBrains Mono">GL · AP · PROC · COST · BUDG · TAX</text>
                <text x="652" y="198" fill="#A855F7" fontSize="11" fontFamily="JetBrains Mono">ai_insights (Human Gate)</text>
              </g>

              {/* Cluster 6: Governance, UWSAE & Dev Control */}
              <g>
                <rect x="640" y="275" width="490" height="235" rx="8" fill="#121923" stroke="#F59E0B" strokeWidth="1.5" />
                <rect x="640" y="275" width="490" height="28" rx="6" fill="#182230" />
                <text x="652" y="293" fill="#F59E0B" fontSize="11" fontFamily="JetBrains Mono" fontWeight="700">
                  6. GOVERNANCE, UWSAE AUDIT &amp; DEVELOPMENT CONTROL (DOMAIN 30)
                </text>
                <text x="652" y="324" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">module_registry (50 Modules: 30 Business + 20 Core)</text>
                <text x="652" y="348" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">submodule_registry (57 Submodules + Dependency Health)</text>
                <text x="652" y="372" fill="#19C7D9" fontSize="11" fontFamily="JetBrains Mono">feature_registry (14 Verification Dimensions per Feature)</text>
                <text x="652" y="396" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">phase_registry (Phases 0–14 + 17-Item Checklist) &amp; phase_gate_results</text>
                <text x="652" y="420" fill="#A5B1C2" fontSize="11" fontFamily="JetBrains Mono">feature_test_results &amp; feature_audit_history (Immutable)</text>
                <text x="652" y="446" fill="#22C55E" fontSize="11" fontFamily="JetBrains Mono">uwsae_audit_runs · uwsae_audit_findings · uwsae_audit_remediations</text>
                <text x="652" y="476" fill="#718096" fontSize="10" fontFamily="JetBrains Mono">Verified live against information_schema.tables &amp; Drizzle schema</text>
              </g>

              {/* Cluster 7: Industry Simulation Engine */}
              <g>
                <rect x="940" y="20" width="190" height="225" rx="8" fill="#121923" stroke="#398BFF" strokeWidth="1.5" />
                <rect x="940" y="20" width="190" height="28" rx="6" fill="#182230" />
                <text x="952" y="38" fill="#398BFF" fontSize="11" fontFamily="JetBrains Mono" fontWeight="700">
                  7. SIMULATIONS
                </text>
                <text x="952" y="68" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">MINING (Heavy Fleet)</text>
                <text x="952" y="92" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">ENERGY &amp; UTILITIES</text>
                <text x="952" y="116" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">MANUFACTURING</text>
                <text x="952" y="140" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">AVIATION &amp; LOGISTICS</text>
                <text x="952" y="164" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">HEALTHCARE</text>
                <text x="952" y="188" fill="#F1F5F9" fontSize="11" fontFamily="JetBrains Mono">TELCO &amp; DATA CENTER</text>
                <text x="952" y="218" fill="#718096" fontSize="10" fontFamily="JetBrains Mono">Seeds full live PG datasets</text>
              </g>

              {/* Connecting Relationship Arrows */}
              <line x1="260" y1="88" x2="316" y2="88" stroke="#19C7D9" strokeWidth="2" markerEnd="url(#erd-arrow)" />
              <line x1="140" y1="165" x2="140" y2="226" stroke="#19C7D9" strokeWidth="2" markerEnd="url(#erd-arrow)" />
              <line x1="450" y1="205" x2="450" y2="226" stroke="#19C7D9" strokeWidth="2" markerEnd="url(#erd-arrow)" />
              <line x1="580" y1="100" x2="636" y2="100" stroke="#19C7D9" strokeWidth="2" markerEnd="url(#erd-arrow)" />
              <line x1="580" y1="300" x2="636" y2="140" stroke="#19C7D9" strokeWidth="1.6" strokeDasharray="4 4" markerEnd="url(#erd-arrow)" />
              <line x1="260" y1="290" x2="636" y2="110" stroke="#A855F7" strokeWidth="1.6" strokeDasharray="4 4" markerEnd="url(#erd-arrow)" />
              <line x1="940" y1="110" x2="904" y2="110" stroke="#398BFF" strokeWidth="1.8" markerEnd="url(#erd-arrow)" />
              <line x1="770" y1="245" x2="770" y2="271" stroke="#F59E0B" strokeWidth="1.8" markerEnd="url(#erd-arrow)" />
            </svg>
          </div>
        </div>
      )}

      {/* Lightbox Fullscreen Zoom Modal */}
      {lightboxImage && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-[#0D1118] border border-[#273342] rounded-xl max-w-6xl w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#273342] flex items-center justify-between gap-4">
              <div>
                <h4 className="font-display text-sm font-bold text-[#F1F5F9]">
                  {lightboxImage.title}
                </h4>
                <p className="text-[11px] text-[#A5B1C2]">{lightboxImage.detail}</p>
              </div>
              <button
                type="button"
                aria-label="Close diagram preview"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg bg-[#121923] border border-[#273342] text-[#A5B1C2] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#080B10]">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[78vh] object-contain mx-auto rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
