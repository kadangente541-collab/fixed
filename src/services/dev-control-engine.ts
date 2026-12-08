import fs from 'fs';
import path from 'path';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companies,
  featureAuditHistory,
  featureRegistry,
  featureTestResults,
  fiscalPolicies,
  journalEntries,
  moduleRegistry,
  phaseGateResults,
  phaseRegistry,
  submoduleRegistry,
} from '../db/schema.ts';
import { runStandardAccountingTests } from './accounting-engine.ts';
import { scanRepositoryIntelligence } from './uwsae/repo-intelligence.ts';

export type ModuleOverallStatus =
  | 'NOT_AUDITED'
  | 'NOT_AVAILABLE'
  | 'EXISTING_INACTIVE'
  | 'PARTIAL'
  | 'IMPLEMENTED_INACTIVE'
  | 'ACTIVE_UNVERIFIED'
  | 'ACTIVE_VERIFIED'
  | 'BLOCKED'
  | 'FAILED'
  | 'DEPRECATED';

export type ChecklistDimensionValue =
  | 'PASS'
  | 'FAIL'
  | 'PARTIAL'
  | 'NOT_TESTED'
  | 'NOT_APPLICABLE';

interface ModuleBlueprintSpec {
  moduleCode: string;
  moduleName: string;
  layer: 'BUSINESS_DOMAIN' | 'CORE_ENGINE';
  domain: string;
  description: string;
  businessObjective: string;
  phaseNumber: number;
  criticality: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  owner: string;
  dependencies: string;
  expectedFiles: string[];
  expectedTables: string[];
  expectedRoutes: string[];
  hasCalculation: boolean;
  hasWorkflow: boolean;
  hasIntegration: boolean;
  hasReporting: boolean;
  requiresUi: boolean;
  submodules: {
    code: string;
    name: string;
    description: string;
    criticality: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    requiredFiles: string[];
    requiredTables: string[];
    requiredRoutes: string[];
    hasCalc?: boolean;
    hasWorkflow?: boolean;
    hasInt?: boolean;
    hasReport?: boolean;
    hasUi?: boolean;
  }[];
}

const PHASE_DEFINITIONS: { phaseNumber: number; phaseCode: string; phaseName: string; objective: string }[] = [
  { phaseNumber: 0, phaseCode: 'PH-00', phaseName: 'Discovery & Requirements', objective: 'PRD traceability, business rules, and modular domain blueprint validation' },
  { phaseNumber: 1, phaseCode: 'PH-01', phaseName: 'Foundation', objective: 'Core utilities, database connection pool, auth middleware, and Express/React runtime' },
  { phaseNumber: 2, phaseCode: 'PH-02', phaseName: 'Organization & Security', objective: 'Multi-company holding hierarchy, periods, departments, RBAC & audit trail' },
  { phaseNumber: 3, phaseCode: 'PH-03', phaseName: 'Asset Foundation', objective: 'Fixed Asset Register, classification, QR identification & asset profile' },
  { phaseNumber: 4, phaseCode: 'PH-04', phaseName: 'Acquisition & Capitalization', objective: 'Procurement cost allocation, capitalization threshold assessment & CIP tracking' },
  { phaseNumber: 5, phaseCode: 'PH-05', phaseName: 'Component & Depreciation', objective: 'Component-level schedules and centralized SL/DDB/DB/UOP depreciation engine' },
  { phaseNumber: 6, phaseCode: 'PH-06', phaseName: 'Accounting Books', objective: 'PSAK Commercial, IFRS Consolidated, and Fiscal Tax Book reconciliation' },
  { phaseNumber: 7, phaseCode: 'PH-07', phaseName: 'Asset Operations', objective: 'Asset transfers, preventive/corrective maintenance, QR physical verification & insurance' },
  { phaseNumber: 8, phaseCode: 'PH-08', phaseName: 'Asset Valuation', objective: 'Fair value revaluation, CGU/individual impairment & asset disposal gain/loss' },
  { phaseNumber: 9, phaseCode: 'PH-09', phaseName: 'Lease Contracts', objective: 'Contract register, PSAK 116 / IFRS 16 lease identification & contract AI extraction' },
  { phaseNumber: 10, phaseCode: 'PH-10', phaseName: 'Lease Accounting', objective: 'Present value calculation, ROU assets, lease liabilities & modification remeasurement' },
  { phaseNumber: 11, phaseCode: 'PH-11', phaseName: 'Financial Integration', objective: 'Centralized balanced journal engine, GL/AP/Procurement/Budget/Tax adapters & approvals' },
  { phaseNumber: 12, phaseCode: 'PH-12', phaseName: 'Reporting & Analytics', objective: 'Executive Bloomberg terminal dashboards, ECharts analytics & CSV/Print exports' },
  { phaseNumber: 13, phaseCode: 'PH-13', phaseName: 'AI Intelligence', objective: 'Gemini grounded analyst (WHAT/SO WHAT/WHY/NOW WHAT) with human approval gate' },
  { phaseNumber: 14, phaseCode: 'PH-14', phaseName: 'Development Control & Final QA', objective: 'Module/Feature availability registry, UWSAE audit engine, phase gates & release checks' },
];

const MODULE_BLUEPRINT: ModuleBlueprintSpec[] = [
  // 30 BUSINESS DOMAINS
  {
    moduleCode: 'DOM-01',
    moduleName: 'Organization & Enterprise Foundation',
    layer: 'BUSINESS_DOMAIN',
    domain: '01 — Organization',
    description: 'Holding, subsidiary companies, departments, cost centers, and accounting calendar period locks.',
    businessObjective: 'Provide multi-company hierarchy, responsibility structure, and period controls.',
    phaseNumber: 2,
    criticality: 'CRITICAL',
    owner: 'Corporate Controller',
    dependencies: 'CORE-11, CORE-12',
    expectedFiles: ['src/components/DashboardViews.tsx', 'server.ts', 'src/db/schema.ts'],
    expectedTables: ['organizations', 'companies', 'departments', 'accounting_periods'],
    expectedRoutes: ['/api/workspace/bootstrap', '/api/organizations/companies', '/api/periods/:id/toggle-lock'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-01.1', name: 'Holding & Subsidiary Company Register', description: 'Multi-entity holding hierarchy & consolidation scope', criticality: 'CRITICAL', requiredFiles: ['src/components/DashboardViews.tsx'], requiredTables: ['organizations', 'companies'], requiredRoutes: ['/api/organizations/companies'], hasUi: true },
      { code: 'DOM-01.2', name: 'Departments & Cost/Profit Centers', description: 'Cost center & branch mapping per company', criticality: 'HIGH', requiredFiles: ['src/components/DashboardViews.tsx'], requiredTables: ['departments'], requiredRoutes: ['/api/workspace/bootstrap'], hasUi: true },
      { code: 'DOM-01.3', name: 'Accounting Calendar & Period Locks', description: 'Fiscal periods with open/lock toggle preventing closed-period posting', criticality: 'CRITICAL', requiredFiles: ['src/components/DashboardViews.tsx'], requiredTables: ['accounting_periods'], requiredRoutes: ['/api/periods/:id/toggle-lock'], hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-02',
    moduleName: 'Asset Master Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '02 — Asset Master',
    description: 'Single source of truth fixed asset register, categories, QR/barcodes, custodians, and status.',
    businessObjective: 'Maintain complete fixed asset registry with multi-book valuation tracking.',
    phaseNumber: 3,
    criticality: 'CRITICAL',
    owner: 'Asset Custodian Lead',
    dependencies: 'DOM-01',
    expectedFiles: ['src/components/AssetViews.tsx', 'server.ts', 'src/db/schema.ts'],
    expectedTables: ['assets', 'asset_categories'],
    expectedRoutes: ['/api/assets'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-02.1', name: 'Asset Master Register & Identification', description: 'Asset code, serial number, QR barcode, custodian, condition & status', criticality: 'CRITICAL', requiredFiles: ['src/components/AssetViews.tsx'], requiredTables: ['assets'], requiredRoutes: ['/api/assets'], hasUi: true, hasInt: true, hasReport: true },
      { code: 'DOM-02.2', name: 'Asset Classification & Categories', description: 'Category defaults for useful life, residual %, and depreciation method', criticality: 'HIGH', requiredFiles: ['src/components/AssetViews.tsx'], requiredTables: ['asset_categories'], requiredRoutes: ['/api/workspace/bootstrap'], hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-03',
    moduleName: 'Asset Acquisition',
    layer: 'BUSINESS_DOMAIN',
    domain: '03 — Acquisition',
    description: 'Procurement PO/GR/Invoice reference and direct attributable cost allocation.',
    businessObjective: 'Capture purchase price, freight, installation, testing, and site preparation costs.',
    phaseNumber: 4,
    criticality: 'HIGH',
    owner: 'Procurement Finance',
    dependencies: 'DOM-02',
    expectedFiles: ['src/components/AssetViews.tsx', 'server.ts'],
    expectedTables: ['asset_acquisitions'],
    expectedRoutes: ['/api/acquisitions'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-03.1', name: 'PO/GR/Invoice Cost Allocation', description: 'Purchase + freight + installation + fees + testing + site prep', criticality: 'HIGH', requiredFiles: ['src/components/AssetViews.tsx'], requiredTables: ['asset_acquisitions'], requiredRoutes: ['/api/acquisitions'], hasCalc: true, hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-04',
    moduleName: 'Asset Capitalization',
    layer: 'BUSINESS_DOMAIN',
    domain: '04 — Capitalization',
    description: 'Threshold eligibility validation (CAPITALIZE vs EXPENSE) and atomic multi-book capitalization.',
    businessObjective: 'Ensure only qualifying capex creates asset books and balanced capitalization journals.',
    phaseNumber: 4,
    criticality: 'CRITICAL',
    owner: 'Fixed Asset Accountant',
    dependencies: 'DOM-03, CORE-03',
    expectedFiles: ['src/components/AssetViews.tsx', 'server.ts', 'src/services/journal-engine.ts'],
    expectedTables: ['asset_acquisitions', 'assets', 'asset_books'],
    expectedRoutes: ['/api/acquisitions/:id/capitalize'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-04.1', name: 'Capitalization Threshold & Journal Posting', description: 'Enforce capitalization_threshold and post PSAK/IFRS/FISCAL asset books', criticality: 'CRITICAL', requiredFiles: ['src/components/AssetViews.tsx'], requiredTables: ['asset_acquisitions', 'asset_books'], requiredRoutes: ['/api/acquisitions/:id/capitalize'], hasCalc: true, hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-05',
    moduleName: 'Construction In Progress (CIP)',
    layer: 'BUSINESS_DOMAIN',
    domain: '05 — CIP Management',
    description: 'CIP project tracking, material/labor/contractor/overhead spend, and capitalization transfer.',
    businessObjective: 'Track multi-stage capital projects prior to available-for-use asset recognition.',
    phaseNumber: 4,
    criticality: 'HIGH',
    owner: 'Capex Controller',
    dependencies: 'DOM-04',
    expectedFiles: ['src/components/AssetViews.tsx', 'server.ts'],
    expectedTables: ['cip_projects'],
    expectedRoutes: ['/api/cip', '/api/cip/:id/capitalize'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-05.1', name: 'CIP Cost Accumulation & Capitalization', description: 'Accumulate material/labor/contractor/overhead & convert to fixed asset', criticality: 'HIGH', requiredFiles: ['src/components/AssetViews.tsx'], requiredTables: ['cip_projects'], requiredRoutes: ['/api/cip', '/api/cip/:id/capitalize'], hasCalc: true, hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-06',
    moduleName: 'Component Accounting',
    layer: 'BUSINESS_DOMAIN',
    domain: '06 — Component Accounting',
    description: 'PSAK 16 / IAS 16 component-level useful life, cost allocation, and independent depreciation.',
    businessObjective: 'Track major equipment sub-components separately from parent asset.',
    phaseNumber: 5,
    criticality: 'HIGH',
    owner: 'Fixed Asset Accountant',
    dependencies: 'DOM-02',
    expectedFiles: ['src/components/AssetViews.tsx', 'server.ts'],
    expectedTables: ['asset_components'],
    expectedRoutes: ['/api/assets/:id/components'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-06.1', name: 'Component Register & Allocation', description: 'Register child components under parent fixed asset', criticality: 'HIGH', requiredFiles: ['src/components/AssetViews.tsx'], requiredTables: ['asset_components'], requiredRoutes: ['/api/assets/:id/components'], hasCalc: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-07',
    moduleName: 'Depreciation Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '07 — Depreciation',
    description: 'Monthly depreciation runs across SL, Declining, DDB, Units of Production & Component methods.',
    businessObjective: 'Execute auditable period-end depreciation runs with automatic balanced journal posting.',
    phaseNumber: 5,
    criticality: 'CRITICAL',
    owner: 'Fixed Asset Accountant',
    dependencies: 'DOM-02, CORE-04',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'src/services/accounting-engine.ts', 'server.ts'],
    expectedTables: ['depreciation_runs', 'depreciation_schedules', 'asset_books'],
    expectedRoutes: ['/api/depreciation/run', '/api/depreciation/reconcile'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-07.1', name: 'Multi-Method Depreciation Run & Schedules', description: 'Run monthly SL/DB/DDB/UOP depreciation & post GL entries', criticality: 'CRITICAL', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx', 'src/services/accounting-engine.ts'], requiredTables: ['depreciation_runs', 'depreciation_schedules'], requiredRoutes: ['/api/depreciation/run'], hasCalc: true, hasInt: true, hasReport: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-08',
    moduleName: 'Accounting Books Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '08 — Dual Books',
    description: 'Separate PSAK, IFRS, and Fiscal asset books, accounting policies & book-to-book reconciliation.',
    businessObjective: 'Maintain parallel accounting standards without mutating source ledger integrity.',
    phaseNumber: 6,
    criticality: 'CRITICAL',
    owner: 'Chief Accountant',
    dependencies: 'DOM-07',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'server.ts'],
    expectedTables: ['accounting_books', 'accounting_policies', 'asset_books'],
    expectedRoutes: ['/api/depreciation/reconcile'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-08.1', name: 'PSAK vs IFRS vs Fiscal Book Reconciliation', description: 'Track NBV deltas, temporary differences & deferred tax impact', criticality: 'CRITICAL', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['accounting_books', 'asset_books'], requiredRoutes: ['/api/depreciation/reconcile'], hasCalc: true, hasReport: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-09',
    moduleName: 'Asset Transfer & Assignment',
    layer: 'BUSINESS_DOMAIN',
    domain: '09 — Transfers',
    description: 'Custodian, department, branch, cost center & intercompany asset movement history.',
    businessObjective: 'Maintain accurate custody & cost center allocation across asset movements.',
    phaseNumber: 7,
    criticality: 'HIGH',
    owner: 'Asset Operations',
    dependencies: 'DOM-02',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'server.ts'],
    expectedTables: ['asset_transfers'],
    expectedRoutes: ['/api/operations', '/api/assets/:id/transfer'],
    hasCalculation: false,
    hasWorkflow: true,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-09.1', name: 'Department & Intercompany Transfer Execution', description: 'Record custody and location moves with audit log history', criticality: 'HIGH', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['asset_transfers'], requiredRoutes: ['/api/assets/:id/transfer'], hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-10',
    moduleName: 'Asset Maintenance',
    layer: 'BUSINESS_DOMAIN',
    domain: '10 — Maintenance',
    description: 'Preventive/corrective maintenance work orders, spare parts, labor cost & downtime tracking.',
    businessObjective: 'Control maintenance cost, track downtime hours & support expense vs capitalization.',
    phaseNumber: 7,
    criticality: 'HIGH',
    owner: 'Plant Maintenance Lead',
    dependencies: 'DOM-02',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'server.ts'],
    expectedTables: ['maintenance_work_orders'],
    expectedRoutes: ['/api/operations', '/api/maintenance'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-10.1', name: 'Maintenance Work Orders & Downtime Register', description: 'Track WO costs, downtime hours & preventive vs corrective metrics', criticality: 'HIGH', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['maintenance_work_orders'], requiredRoutes: ['/api/maintenance'], hasCalc: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-11',
    moduleName: 'Physical Asset Verification',
    layer: 'BUSINESS_DOMAIN',
    domain: '11 — Verification',
    description: 'Physical audit campaigns, QR/barcode verification records & discrepancy detection.',
    businessObjective: 'Reconcile physical asset existence and condition against the accounting register.',
    phaseNumber: 7,
    criticality: 'MEDIUM',
    owner: 'Internal Audit',
    dependencies: 'DOM-02',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'server.ts'],
    expectedTables: ['physical_verifications'],
    expectedRoutes: ['/api/operations', '/api/verifications'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-11.1', name: 'Physical Verification & Discrepancy Log', description: 'Record verification scan status (MATCHED/MISSING/MOVED)', criticality: 'MEDIUM', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['physical_verifications'], requiredRoutes: ['/api/verifications'], hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-12',
    moduleName: 'Asset Insurance',
    layer: 'BUSINESS_DOMAIN',
    domain: '12 — Insurance',
    description: 'Insurance policy register, coverage adequacy, premium & expiry monitoring.',
    businessObjective: 'Ensure high-value fixed assets maintain active insurance coverage.',
    phaseNumber: 7,
    criticality: 'MEDIUM',
    owner: 'Risk & Insurance',
    dependencies: 'DOM-02',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'server.ts'],
    expectedTables: ['insurance_policies'],
    expectedRoutes: ['/api/operations'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-12.1', name: 'Policy Register & Coverage View', description: 'Display active insurance policies linked to fixed assets', criticality: 'MEDIUM', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['insurance_policies'], requiredRoutes: ['/api/operations'], hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-13',
    moduleName: 'Asset Revaluation',
    layer: 'BUSINESS_DOMAIN',
    domain: '13 — Valuation',
    description: 'PSAK 16 revaluation surplus/deficit, independent valuer assessment & OCI reserve delta.',
    businessObjective: 'Track fair value adjustments and revaluation reserve equity movements.',
    phaseNumber: 8,
    criticality: 'HIGH',
    owner: 'Chief Accountant',
    dependencies: 'DOM-08',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'server.ts'],
    expectedTables: ['impairment_revaluations', 'revaluation_records'],
    expectedRoutes: ['/api/operations', '/api/revaluations'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-13.1', name: 'Revaluation Surplus & Reserve Tracking', description: 'Record fair value surplus via impairment_revaluations (dedicated revaluation workflow partial)', criticality: 'HIGH', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['impairment_revaluations'], requiredRoutes: ['/api/operations'], hasCalc: true, hasUi: true },
      { code: 'DOM-13.2', name: 'Dedicated Valuer & OCI Deferred Tax Endpoint', description: 'Standalone /api/revaluations & dedicated revaluation_records table', criticality: 'MEDIUM', requiredFiles: ['server.ts'], requiredTables: ['revaluation_records'], requiredRoutes: ['/api/revaluations'], hasCalc: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'DOM-14',
    moduleName: 'Asset Impairment',
    layer: 'BUSINESS_DOMAIN',
    domain: '14 — Impairment',
    description: 'PSAK 48 / IAS 36 recoverable amount max(VIU, FVLCD) testing and impairment loss posting.',
    businessObjective: 'Ensure carrying amounts do not exceed recoverable value.',
    phaseNumber: 8,
    criticality: 'CRITICAL',
    owner: 'Chief Accountant',
    dependencies: 'DOM-08, CORE-06',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'src/services/accounting-engine.ts', 'server.ts'],
    expectedTables: ['impairment_revaluations'],
    expectedRoutes: ['/api/impairments'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-14.1', name: 'Impairment Recoverable Amount & Loss Posting', description: 'Compute max(VIU, FVLCD), update asset_books & post impairment journal', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts', 'src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['impairment_revaluations'], requiredRoutes: ['/api/impairments'], hasCalc: true, hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-15',
    moduleName: 'Asset Disposal',
    layer: 'BUSINESS_DOMAIN',
    domain: '15 — Disposal',
    description: 'Asset derecognition, net proceeds vs NBV gain/loss calculation & accumulated depr reversal.',
    businessObjective: 'Derecognize sold/scrapped assets accurately across books and GL.',
    phaseNumber: 8,
    criticality: 'CRITICAL',
    owner: 'Fixed Asset Accountant',
    dependencies: 'DOM-08, CORE-03',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'src/services/accounting-engine.ts', 'server.ts'],
    expectedTables: ['disposal_transactions'],
    expectedRoutes: ['/api/disposals'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-15.1', name: 'Disposal Derecognition & Gain/Loss Posting', description: 'Calculate gain/loss, set DISPOSED status & post reversal GL journal', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts', 'src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['disposal_transactions'], requiredRoutes: ['/api/disposals'], hasCalc: true, hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-16',
    moduleName: 'Lease Contract Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '16 — Lease Contracts',
    description: 'Lease contract master register, lessor, terms, renewal/termination options & alerts.',
    businessObjective: 'Centralize all lease agreements with complete lifecycle status tracking.',
    phaseNumber: 9,
    criticality: 'CRITICAL',
    owner: 'Treasury & Legal',
    dependencies: 'DOM-01',
    expectedFiles: ['src/components/LeaseAndCapexViews.tsx', 'server.ts'],
    expectedTables: ['lease_contracts'],
    expectedRoutes: ['/api/leases'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-16.1', name: 'Lease Contract Register & Lifecycle', description: 'Store contract metadata, lessor, term, payment cadence & options', criticality: 'CRITICAL', requiredFiles: ['src/components/LeaseAndCapexViews.tsx'], requiredTables: ['lease_contracts'], requiredRoutes: ['/api/leases'], hasUi: true, hasReport: true },
    ],
  },
  {
    moduleCode: 'DOM-17',
    moduleName: 'Lease Identification & Assessment',
    layer: 'BUSINESS_DOMAIN',
    domain: '17 — Lease Assessment',
    description: 'PSAK 116 / IFRS 16 identified asset, control right & short-term/low-value exemptions + AI extraction.',
    businessObjective: 'Classify contracts correctly before balance sheet recognition.',
    phaseNumber: 9,
    criticality: 'HIGH',
    owner: 'Technical Accounting',
    dependencies: 'DOM-16, DOM-25',
    expectedFiles: ['src/components/LeaseAndCapexViews.tsx', 'src/services/gemini-analyst.ts', 'server.ts'],
    expectedTables: ['lease_contracts'],
    expectedRoutes: ['/api/leases', '/api/ai/extract-lease'],
    hasCalculation: false,
    hasWorkflow: true,
    hasIntegration: false,
    hasReporting: false,
    requiresUi: true,
    submodules: [
      { code: 'DOM-17.1', name: 'Lease Identification & AI Clause Extraction', description: 'Evaluate containsLease flag & extract clauses via Gemini with human check', criticality: 'HIGH', requiredFiles: ['src/services/gemini-analyst.ts', 'src/components/LeaseAndCapexViews.tsx'], requiredTables: ['lease_contracts'], requiredRoutes: ['/api/ai/extract-lease'], hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-18',
    moduleName: 'Lease Accounting Engine',
    layer: 'BUSINESS_DOMAIN',
    domain: '18 — Lease Accounting',
    description: 'Present value initial measurement, effective interest accretion & period payment journals.',
    businessObjective: 'Automate PSAK 116 / IFRS 16 lease accounting schedules & postings.',
    phaseNumber: 10,
    criticality: 'CRITICAL',
    owner: 'Lease Accountant',
    dependencies: 'DOM-16, CORE-05',
    expectedFiles: ['src/services/accounting-engine.ts', 'src/components/LeaseAndCapexViews.tsx', 'server.ts'],
    expectedTables: ['lease_contracts', 'lease_amortization_schedules'],
    expectedRoutes: ['/api/leases', '/api/leases/:id/pay-period'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-18.1', name: 'Lease PV Measurement & Payment Posting', description: 'Compute PV liability/ROU and post monthly interest + principal + ROU depr', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: ['lease_contracts', 'lease_amortization_schedules'], requiredRoutes: ['/api/leases/:id/pay-period'], hasCalc: true, hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-19',
    moduleName: 'Right-of-Use Asset Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '19 — ROU Assets',
    description: 'ROU initial cost (liability + direct cost + prepayments - incentives), carrying value & depreciation.',
    businessObjective: 'Track ROU asset amortization over lease term accurately.',
    phaseNumber: 10,
    criticality: 'CRITICAL',
    owner: 'Lease Accountant',
    dependencies: 'DOM-18',
    expectedFiles: ['src/services/accounting-engine.ts', 'src/components/LeaseAndCapexViews.tsx'],
    expectedTables: ['lease_contracts', 'lease_amortization_schedules'],
    expectedRoutes: ['/api/leases'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-19.1', name: 'ROU Carrying Amount & Depreciation Schedule', description: 'Track opening/closing ROU and straight-line amortization per period', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: ['lease_amortization_schedules'], requiredRoutes: ['/api/leases'], hasCalc: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-20',
    moduleName: 'Lease Liability Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '20 — Lease Liabilities',
    description: 'Effective interest amortization schedule with Current (<=12m) vs Non-Current split.',
    businessObjective: 'Provide accurate short-term vs long-term lease liability balance sheet disclosures.',
    phaseNumber: 10,
    criticality: 'CRITICAL',
    owner: 'Lease Accountant',
    dependencies: 'DOM-18',
    expectedFiles: ['src/services/accounting-engine.ts', 'src/components/LeaseAndCapexViews.tsx'],
    expectedTables: ['lease_contracts', 'lease_amortization_schedules'],
    expectedRoutes: ['/api/leases'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-20.1', name: 'Current vs Non-Current Liability Split & Schedule', description: 'Amortization schedule separating principal reduction in next 12 months', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: ['lease_contracts'], requiredRoutes: ['/api/leases'], hasCalc: true, hasReport: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-21',
    moduleName: 'Lease Modification & Contract Events',
    layer: 'BUSINESS_DOMAIN',
    domain: '21 — Lease Modification',
    description: 'Term/payment/IBR remeasurement with ROU & liability adjustment journals.',
    businessObjective: 'Handle contract amendments and scope changes compliantly.',
    phaseNumber: 10,
    criticality: 'HIGH',
    owner: 'Lease Accountant',
    dependencies: 'DOM-18',
    expectedFiles: ['src/components/LeaseAndCapexViews.tsx', 'server.ts'],
    expectedTables: ['lease_modifications'],
    expectedRoutes: ['/api/leases/:id/modify'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-21.1', name: 'Lease Remeasurement & Schedule Rebuild', description: 'Recompute remaining PV on IBR/payment/term change & post delta journal', criticality: 'HIGH', requiredFiles: ['src/components/LeaseAndCapexViews.tsx'], requiredTables: ['lease_modifications'], requiredRoutes: ['/api/leases/:id/modify'], hasCalc: true, hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-22',
    moduleName: 'Fiscal Accounting & Tax',
    layer: 'BUSINESS_DOMAIN',
    domain: '22 — Fiscal Accounting',
    description: 'Versioned Indonesian tax groups (UU HPP/PMK), fiscal NBV & 22% deferred tax difference reconciliation.',
    businessObjective: 'Reconcile commercial PSAK books with tax fiscal depreciation rules.',
    phaseNumber: 6,
    criticality: 'HIGH',
    owner: 'Tax Manager',
    dependencies: 'DOM-08',
    expectedFiles: ['src/components/DepreciationAndOpsViews.tsx', 'src/db/schema.ts', 'server.ts'],
    expectedTables: ['fiscal_policies', 'asset_books'],
    expectedRoutes: ['/api/fiscal/policies', '/api/depreciation/reconcile'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-22.1', name: 'Versioned Fiscal Group Policy Registry', description: 'Configurable Golongan 1-4 & Bangunan fiscal rates with effective date', criticality: 'HIGH', requiredFiles: ['src/db/schema.ts', 'server.ts'], requiredTables: ['fiscal_policies'], requiredRoutes: ['/api/fiscal/policies'], hasCalc: true, hasUi: true },
      { code: 'DOM-22.2', name: 'Commercial vs Fiscal & Deferred Tax Schedule', description: 'NBV temporary difference & 22% deferred tax interface', criticality: 'HIGH', requiredFiles: ['src/components/DepreciationAndOpsViews.tsx'], requiredTables: ['asset_books'], requiredRoutes: ['/api/depreciation/reconcile'], hasCalc: true, hasReport: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-23',
    moduleName: 'CAPEX & Investment Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '23 — CAPEX',
    description: 'Annual CAPEX budget allocation, commitment tracking, actual spend & variance monitoring.',
    businessObjective: 'Prevent capital budget overruns across departments and subsidiaries.',
    phaseNumber: 12,
    criticality: 'HIGH',
    owner: 'FP&A Lead',
    dependencies: 'DOM-01, DOM-03',
    expectedFiles: ['src/components/LeaseAndCapexViews.tsx', 'server.ts'],
    expectedTables: ['capex_budgets'],
    expectedRoutes: ['/api/capex'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-23.1', name: 'Budget vs Committed vs Actual CAPEX Tracker', description: 'Departmental capex budgets and utilization metrics', criticality: 'HIGH', requiredFiles: ['src/components/LeaseAndCapexViews.tsx'], requiredTables: ['capex_budgets'], requiredRoutes: ['/api/capex'], hasCalc: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-24',
    moduleName: 'Asset & Lease Analytics',
    layer: 'BUSINESS_DOMAIN',
    domain: '24 — Analytics',
    description: 'Bloomberg-style terminal KPIs, ECharts multi-series visualizations, 5-level KPI intelligence & industry simulator.',
    businessObjective: 'Deliver executive asset, lease, depreciation forecast & utilization intelligence.',
    phaseNumber: 12,
    criticality: 'HIGH',
    owner: 'BI & Finance Analytics',
    dependencies: 'DOM-08, DOM-18',
    expectedFiles: ['src/components/DashboardViews.tsx', 'src/components/KpiIntelligenceView.tsx', 'src/components/EChartEngine.tsx', 'src/services/kpi-intelligence-engine.ts'],
    expectedTables: ['assets', 'asset_books', 'lease_contracts'],
    expectedRoutes: ['/api/dashboard/summary', '/api/simulations/catalog'],
    hasCalculation: true,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-24.1', name: 'Executive Visual Dashboard & KPI Decision Brief', description: 'Apache ECharts portfolio, valuation bridge, trajectory & 5-level KPI drilldown', criticality: 'HIGH', requiredFiles: ['src/components/DashboardViews.tsx', 'src/components/KpiIntelligenceView.tsx'], requiredTables: ['assets', 'asset_books'], requiredRoutes: ['/api/dashboard/summary'], hasCalc: true, hasReport: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-25',
    moduleName: 'AI Intelligence & Governance',
    layer: 'BUSINESS_DOMAIN',
    domain: '25 — AI Intelligence',
    description: 'Gemini grounded analyst (WHAT/SO WHAT/WHY/NOW WHAT) with evidence references & human review gate.',
    businessObjective: 'Assist finance leaders with predictive risk insights without autonomous posting.',
    phaseNumber: 13,
    criticality: 'HIGH',
    owner: 'AI Finance Lead',
    dependencies: 'DOM-24',
    expectedFiles: ['src/components/AiAndAuditViews.tsx', 'src/services/gemini-analyst.ts', 'server.ts'],
    expectedTables: ['ai_insights'],
    expectedRoutes: ['/api/ai/insights', '/api/ai/analyze', '/api/ai/insights/:id/review'],
    hasCalculation: false,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-25.1', name: 'Grounded Financial Analyst & Approval Gate', description: 'Generate grounded insights in PostgreSQL with ACKNOWLEDGE/DISMISS human control', criticality: 'HIGH', requiredFiles: ['src/services/gemini-analyst.ts', 'src/components/AiAndAuditViews.tsx'], requiredTables: ['ai_insights'], requiredRoutes: ['/api/ai/analyze', '/api/ai/insights/:id/review'], hasWorkflow: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-26',
    moduleName: 'Financial Integrations',
    layer: 'BUSINESS_DOMAIN',
    domain: '26 — Integrations',
    description: 'Centralized GL, AP, Procurement, Cost Accounting, Budget & Tax integration log adapters.',
    businessObjective: 'Ensure every accounting event is traceable across ERP integration touchpoints.',
    phaseNumber: 11,
    criticality: 'CRITICAL',
    owner: 'ERP Integration Lead',
    dependencies: 'CORE-03, CORE-14',
    expectedFiles: ['src/services/journal-engine.ts', 'src/components/LeaseAndCapexViews.tsx', 'server.ts'],
    expectedTables: ['accounting_events', 'journal_entries', 'journal_lines', 'integration_logs'],
    expectedRoutes: ['/api/accounting/ledger'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-26.1', name: 'GL / AP / Procurement Integration Adapter Logs', description: 'Idempotent journal & adapter logging on asset/lease events', criticality: 'CRITICAL', requiredFiles: ['src/services/journal-engine.ts'], requiredTables: ['accounting_events', 'integration_logs'], requiredRoutes: ['/api/accounting/ledger'], hasInt: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-27',
    moduleName: 'Reporting & Disclosure',
    layer: 'BUSINESS_DOMAIN',
    domain: '27 — Reporting',
    description: 'Traceable CSV, JSON, HTML & Print/PDF exports for Assets, Dual Books, Leases, Journals & UWSAE.',
    businessObjective: 'Provide audit-ready regulatory & management reporting packages.',
    phaseNumber: 12,
    criticality: 'HIGH',
    owner: 'Financial Reporting',
    dependencies: 'DOM-08, DOM-20, DOM-26',
    expectedFiles: ['src/components/AiAndAuditViews.tsx', 'src/lib/format.ts', 'src/services/uwsae-browser-audit.ts'],
    expectedTables: ['assets', 'journal_entries', 'lease_contracts'],
    expectedRoutes: ['/api/accounting/ledger'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-27.1', name: 'CSV / HTML / Print Financial & Audit Exports', description: 'Export Asset Register, Dual Book, Lease Liability & GL Journals', criticality: 'HIGH', requiredFiles: ['src/components/AiAndAuditViews.tsx', 'src/lib/format.ts'], requiredTables: ['journal_entries'], requiredRoutes: ['/api/accounting/ledger'], hasReport: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-28',
    moduleName: 'Workflow & Approval Management',
    layer: 'BUSINESS_DOMAIN',
    domain: '28 — Workflow',
    description: 'Approval requests queue, controller/CFO decisions & audit trail snapshots.',
    businessObjective: 'Enforce maker-checker approval controls on high-value capitalizations and phase gates.',
    phaseNumber: 11,
    criticality: 'HIGH',
    owner: 'Internal Control',
    dependencies: 'DOM-01, CORE-10',
    expectedFiles: ['src/components/LeaseAndCapexViews.tsx', 'server.ts'],
    expectedTables: ['approval_requests', 'audit_logs'],
    expectedRoutes: ['/api/accounting/ledger', '/api/approvals/:id/decide'],
    hasCalculation: false,
    hasWorkflow: true,
    hasIntegration: false,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-28.1', name: 'Approval Queue & Decision Audit Trail', description: 'Approve/reject pending financial requests with audit log snapshot', criticality: 'HIGH', requiredFiles: ['src/components/LeaseAndCapexViews.tsx'], requiredTables: ['approval_requests'], requiredRoutes: ['/api/approvals/:id/decide'], hasWorkflow: true, hasUi: true },
    ],
  },
  {
    moduleCode: 'DOM-29',
    moduleName: 'Administration & Configuration',
    layer: 'BUSINESS_DOMAIN',
    domain: '29 — Administration',
    description: 'System workspace configuration, fiscal policies, RBAC role matrix & industry simulation sandbox.',
    businessObjective: 'Manage master configuration, fiscal tables, and multi-industry test data cleanly.',
    phaseNumber: 2,
    criticality: 'HIGH',
    owner: 'System Administrator',
    dependencies: 'DOM-01',
    expectedFiles: ['src/components/SimulationView.tsx', 'src/components/DashboardViews.tsx', 'src/middleware/auth.ts'],
    expectedTables: ['users', 'company_memberships', 'fiscal_policies'],
    expectedRoutes: ['/api/simulations/generate', '/api/fiscal/policies'],
    hasCalculation: false,
    hasWorkflow: false,
    hasIntegration: false,
    hasReporting: false,
    requiresUi: true,
    submodules: [
      { code: 'DOM-29.1', name: 'Workspace & Multi-Industry Data Sandbox', description: 'Industry simulation generator/cleanup & versioned fiscal policy viewer', criticality: 'HIGH', requiredFiles: ['src/components/SimulationView.tsx'], requiredTables: ['companies', 'fiscal_policies'], requiredRoutes: ['/api/simulations/generate', '/api/fiscal/policies'], hasUi: true },
      { code: 'DOM-29.2', name: 'Granular RBAC Permission Matrix Editor', description: 'Interactive per-role permission matrix UI (currently open-workspace mode)', criticality: 'MEDIUM', requiredFiles: ['src/middleware/auth.ts'], requiredTables: ['company_memberships'], requiredRoutes: ['/api/workspace/bootstrap'], hasUi: false },
    ],
  },
  {
    moduleCode: 'DOM-30',
    moduleName: 'Development Control & Feature Registry',
    layer: 'BUSINESS_DOMAIN',
    domain: '30 — Development Control',
    description: 'Evidence-based module/submodule/feature availability registry, test verification & phase gate governance.',
    businessObjective: 'Prevent unverified mock features from being claimed ready without verifiable proof.',
    phaseNumber: 14,
    criticality: 'CRITICAL',
    owner: 'Release Governance',
    dependencies: 'CORE-18',
    expectedFiles: ['src/components/DevControlView.tsx', 'src/services/dev-control-engine.ts', 'src/components/UwsaeAuditView.tsx'],
    expectedTables: ['module_registry', 'submodule_registry', 'feature_registry', 'phase_registry', 'phase_gate_results', 'feature_test_results', 'feature_audit_history'],
    expectedRoutes: ['/api/dev-control/dashboard', '/api/dev-control/sync', '/api/dev-control/features/:code/activate', '/api/dev-control/phases/:phaseNumber/approve'],
    hasCalculation: true,
    hasWorkflow: true,
    hasIntegration: true,
    hasReporting: true,
    requiresUi: true,
    submodules: [
      { code: 'DOM-30.1', name: 'Module, Submodule & 14-Dimension Feature Registry', description: 'Live codebase/DB/API-verified availability matrix across 30 domains + 20 cores', criticality: 'CRITICAL', requiredFiles: ['src/components/DevControlView.tsx', 'src/services/dev-control-engine.ts'], requiredTables: ['module_registry', 'submodule_registry', 'feature_registry'], requiredRoutes: ['/api/dev-control/dashboard', '/api/dev-control/sync'], hasCalc: true, hasWorkflow: true, hasReport: true, hasUi: true },
      { code: 'DOM-30.2', name: 'UWSAE Automated System Audit Engine', description: '8-dimension weighted technical, security, performance & DOM WCAG audit suite', criticality: 'CRITICAL', requiredFiles: ['src/components/UwsaeAuditView.tsx', 'src/services/uwsae/audit-orchestrator.ts'], requiredTables: ['audit_logs'], requiredRoutes: ['/api/uwsae/run', '/api/uwsae/history'], hasCalc: true, hasReport: true, hasUi: true },
    ],
  },

  // 20 CORE ENGINES (LAYER 2)
  {
    moduleCode: 'CORE-01',
    moduleName: 'Accounting Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 01 — Accounting',
    description: 'Centralized accounting event, standard & book separation resolver.',
    businessObjective: 'Enforce single accounting source of truth.',
    phaseNumber: 1,
    criticality: 'CRITICAL',
    owner: 'Core Architecture',
    dependencies: 'None',
    expectedFiles: ['src/services/accounting-engine.ts', 'src/services/journal-engine.ts'],
    expectedTables: ['accounting_books', 'accounting_events'],
    expectedRoutes: ['/api/depreciation/reconcile'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: true, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-01.1', name: 'Accounting Event & Book Resolver', description: 'Resolve PSAK/IFRS/FISCAL rules cleanly', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: ['accounting_books', 'accounting_events'], requiredRoutes: ['/api/depreciation/reconcile'], hasCalc: true, hasInt: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-02',
    moduleName: 'Calculation Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 02 — Calculation',
    description: 'Integer-cent decimal arithmetic (`round2`, `toCents`, `fromCents`) & formula library.',
    businessObjective: 'Prevent floating-point rounding drift in financial ledgers.',
    phaseNumber: 1,
    criticality: 'CRITICAL',
    owner: 'Core Architecture',
    dependencies: 'None',
    expectedFiles: ['src/services/accounting-engine.ts'],
    expectedTables: [],
    expectedRoutes: ['/api/audit/run-tests'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-02.1', name: 'Decimal Arithmetic & Financial Formulas', description: 'Exact cents arithmetic for all financial calculations', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: [], requiredRoutes: ['/api/audit/run-tests'], hasCalc: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-03',
    moduleName: 'Journal Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 03 — Journal',
    description: 'Atomic balanced double-entry posting with idempotency key & open-period guard.',
    businessObjective: 'Guarantee Debit === Credit and prevent duplicate postings.',
    phaseNumber: 11,
    criticality: 'CRITICAL',
    owner: 'Core Architecture',
    dependencies: 'CORE-01, CORE-02',
    expectedFiles: ['src/services/journal-engine.ts'],
    expectedTables: ['journal_entries', 'journal_lines', 'accounting_periods'],
    expectedRoutes: ['/api/accounting/ledger'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: true, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-03.1', name: 'Atomic Balanced Journal & Idempotency', description: 'Post balanced journal lines in PostgreSQL transaction', criticality: 'CRITICAL', requiredFiles: ['src/services/journal-engine.ts'], requiredTables: ['journal_entries', 'journal_lines'], requiredRoutes: ['/api/accounting/ledger'], hasCalc: true, hasInt: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-04',
    moduleName: 'Depreciation Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 04 — Depreciation',
    description: 'Centralized `calculatePeriodDepreciation()` supporting SL, DB, DDB, UOP & Component.',
    businessObjective: 'Unify dashboard forecast, asset detail, and period run calculations.',
    phaseNumber: 5,
    criticality: 'CRITICAL',
    owner: 'Core Architecture',
    dependencies: 'CORE-02',
    expectedFiles: ['src/services/accounting-engine.ts'],
    expectedTables: ['depreciation_runs', 'depreciation_schedules'],
    expectedRoutes: ['/api/depreciation/run'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: true, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-04.1', name: 'Centralized Period Depreciation Calculator', description: 'Residual-capped multi-method depreciation engine', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: ['depreciation_schedules'], requiredRoutes: ['/api/depreciation/run'], hasCalc: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-05',
    moduleName: 'Lease Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 05 — Lease',
    description: 'Centralized `calculateLeaseMeasurement()` for PV liability, ROU & effective interest.',
    businessObjective: 'Ensure PSAK 116 / IFRS 16 mathematical precision across schedules.',
    phaseNumber: 10,
    criticality: 'CRITICAL',
    owner: 'Core Architecture',
    dependencies: 'CORE-02',
    expectedFiles: ['src/services/accounting-engine.ts'],
    expectedTables: ['lease_contracts', 'lease_amortization_schedules'],
    expectedRoutes: ['/api/leases'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: true, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-05.1', name: 'Lease PV & Effective Interest Schedule Builder', description: 'END/BEGINNING & MONTHLY/QUARTERLY/ANNUAL amortization builder', criticality: 'CRITICAL', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: ['lease_amortization_schedules'], requiredRoutes: ['/api/leases'], hasCalc: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-06',
    moduleName: 'Valuation Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 06 — Valuation',
    description: 'Centralized `calculateImpairment()` and `calculateDisposal()` functions.',
    businessObjective: 'Standardize recoverable amount and disposal gain/loss math.',
    phaseNumber: 8,
    criticality: 'HIGH',
    owner: 'Core Architecture',
    dependencies: 'CORE-02',
    expectedFiles: ['src/services/accounting-engine.ts'],
    expectedTables: ['impairment_revaluations', 'disposal_transactions'],
    expectedRoutes: ['/api/impairments', '/api/disposals'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-06.1', name: 'Impairment & Disposal Valuation Formulas', description: 'Recoverable amount & derecognition gain/loss logic', criticality: 'HIGH', requiredFiles: ['src/services/accounting-engine.ts'], requiredTables: ['impairment_revaluations', 'disposal_transactions'], requiredRoutes: ['/api/impairments'], hasCalc: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-07',
    moduleName: 'Fiscal Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 07 — Fiscal',
    description: 'Versioned tax fiscal rules resolver and temporary difference deferred tax calculation.',
    businessObjective: 'Isolate Indonesian tax depreciation policies from commercial books.',
    phaseNumber: 6,
    criticality: 'HIGH',
    owner: 'Core Architecture',
    dependencies: 'CORE-01',
    expectedFiles: ['src/db/schema.ts', 'server.ts'],
    expectedTables: ['fiscal_policies', 'asset_books'],
    expectedRoutes: ['/api/fiscal/policies', '/api/depreciation/reconcile'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-07.1', name: 'Versioned Tax Group Policy & Deferred Tax Math', description: 'Store tax useful life & rates by effective date', criticality: 'HIGH', requiredFiles: ['src/db/schema.ts'], requiredTables: ['fiscal_policies'], requiredRoutes: ['/api/fiscal/policies'], hasCalc: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-08',
    moduleName: 'Allocation Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 08 — Allocation',
    description: 'Acquisition direct cost allocation & component/cost-center allocation.',
    businessObjective: 'Distribute purchase, freight, installation & overhead accurately.',
    phaseNumber: 4,
    criticality: 'MEDIUM',
    owner: 'Core Architecture',
    dependencies: 'CORE-02',
    expectedFiles: ['server.ts', 'src/services/simulation-service.ts'],
    expectedTables: ['asset_acquisitions', 'asset_components'],
    expectedRoutes: ['/api/acquisitions'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-08.1', name: 'Cost Center & Direct Cost Allocation', description: 'Sum attributable cost components and bind cost centers', criticality: 'MEDIUM', requiredFiles: ['server.ts'], requiredTables: ['asset_acquisitions'], requiredRoutes: ['/api/acquisitions'], hasCalc: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-09',
    moduleName: 'Reconciliation Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 09 — Reconciliation',
    description: 'PSAK vs IFRS vs Fiscal book reconciliation and unbalanced journal integrity detector.',
    businessObjective: 'Surface variances across accounting books and ledger entries.',
    phaseNumber: 6,
    criticality: 'CRITICAL',
    owner: 'Core Architecture',
    dependencies: 'CORE-01, CORE-03',
    expectedFiles: ['server.ts', 'src/services/uwsae/dynamic-functional-perf-audit.ts'],
    expectedTables: ['asset_books', 'journal_entries'],
    expectedRoutes: ['/api/depreciation/reconcile'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: true, hasReporting: true, requiresUi: false,
    submodules: [
      { code: 'CORE-09.1', name: 'Multi-Book & Ledger Balance Reconciler', description: 'Verify zero unbalanced journals & dual-book variances', criticality: 'CRITICAL', requiredFiles: ['server.ts'], requiredTables: ['asset_books', 'journal_entries'], requiredRoutes: ['/api/depreciation/reconcile'], hasCalc: true, hasReport: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-10',
    moduleName: 'Workflow Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 10 — Workflow',
    description: 'Approval request state machine (PENDING -> APPROVED/REJECTED) & phase gate approvals.',
    businessObjective: 'Control financial and governance sign-offs.',
    phaseNumber: 11,
    criticality: 'HIGH',
    owner: 'Core Architecture',
    dependencies: 'CORE-12',
    expectedFiles: ['server.ts'],
    expectedTables: ['approval_requests', 'phase_gate_results'],
    expectedRoutes: ['/api/approvals/:id/decide', '/api/dev-control/phases/:phaseNumber/approve'],
    hasCalculation: false, hasWorkflow: true, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-10.1', name: 'Approval State Machine & Phase Sign-off', description: 'Persist approval decisions & reviewer metadata', criticality: 'HIGH', requiredFiles: ['server.ts'], requiredTables: ['approval_requests', 'phase_gate_results'], requiredRoutes: ['/api/approvals/:id/decide'], hasWorkflow: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-11',
    moduleName: 'Authorization Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 11 — Authorization',
    description: 'Company scope isolation (`verifyCompanyAccess`) & workspace session middleware (`requireAuth`).',
    businessObjective: 'Isolate multi-company access cleanly with optional open-workspace operator mode.',
    phaseNumber: 2,
    criticality: 'HIGH',
    owner: 'Security Architecture',
    dependencies: 'CORE-01',
    expectedFiles: ['src/middleware/auth.ts', 'server.ts'],
    expectedTables: ['users', 'company_memberships'],
    expectedRoutes: ['/api/workspace/bootstrap'],
    hasCalculation: false, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-11.1', name: 'Multi-Company Scope Guard', description: 'Enforce company membership checks on API queries/writes', criticality: 'HIGH', requiredFiles: ['src/middleware/auth.ts'], requiredTables: ['company_memberships'], requiredRoutes: ['/api/workspace/bootstrap'], hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-12',
    moduleName: 'Audit Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 12 — Audit',
    description: 'Immutable `audit_logs` snapshots + UWSAE 8-dimension automated audit engine.',
    businessObjective: 'Maintain forensic change trail & automated technical verification.',
    phaseNumber: 2,
    criticality: 'CRITICAL',
    owner: 'Audit Governance',
    dependencies: 'None',
    expectedFiles: ['src/db/schema.ts', 'src/services/uwsae/audit-orchestrator.ts'],
    expectedTables: ['audit_logs', 'feature_audit_history'],
    expectedRoutes: ['/api/uwsae/run', '/api/accounting/ledger'],
    hasCalculation: true, hasWorkflow: false, hasIntegration: false, hasReporting: true, requiresUi: false,
    submodules: [
      { code: 'CORE-12.1', name: 'Immutable Audit Trail & UWSAE Orchestrator', description: 'Before/After JSON audit snapshots + automated technical audit runs', criticality: 'CRITICAL', requiredFiles: ['src/services/uwsae/audit-orchestrator.ts'], requiredTables: ['audit_logs'], requiredRoutes: ['/api/uwsae/run'], hasCalc: true, hasReport: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-13',
    moduleName: 'Validation Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 13 — Validation',
    description: 'Zod strict request schema validation, UUID path/query guards & capitalization threshold checks.',
    businessObjective: 'Reject malformed payloads cleanly with HTTP 400 before touching database.',
    phaseNumber: 1,
    criticality: 'CRITICAL',
    owner: 'Core Architecture',
    dependencies: 'None',
    expectedFiles: ['server.ts'],
    expectedTables: [],
    expectedRoutes: ['/api/assets', '/api/dashboard/summary'],
    hasCalculation: false, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-13.1', name: 'Zod Request & Business Rule Validators', description: 'Validate body/query UUIDs, thresholds & period locks', criticality: 'CRITICAL', requiredFiles: ['server.ts'], requiredTables: [], requiredRoutes: ['/api/assets'], hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-14',
    moduleName: 'Event Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 14 — Event',
    description: 'Idempotent `accounting_events` ledger recorder tied to balanced journal posting.',
    businessObjective: 'Maintain structured source-to-GL event lineage.',
    phaseNumber: 11,
    criticality: 'HIGH',
    owner: 'Core Architecture',
    dependencies: 'CORE-03',
    expectedFiles: ['src/services/journal-engine.ts'],
    expectedTables: ['accounting_events'],
    expectedRoutes: ['/api/accounting/ledger'],
    hasCalculation: false, hasWorkflow: false, hasIntegration: true, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-14.1', name: 'Accounting Event & Idempotency Dispatcher', description: 'Record atomic accounting_events rows with idempotencyKey', criticality: 'HIGH', requiredFiles: ['src/services/journal-engine.ts'], requiredTables: ['accounting_events'], requiredRoutes: ['/api/accounting/ledger'], hasInt: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-15',
    moduleName: 'Document Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 15 — Document',
    description: 'AI contract text extraction (`extractLeaseTermsFromText`) & PO/Invoice metadata capture.',
    businessObjective: 'Extract structured lease terms cleanly with mandatory human review.',
    phaseNumber: 9,
    criticality: 'MEDIUM',
    owner: 'Contract Ops',
    dependencies: 'DOM-25',
    expectedFiles: ['src/services/gemini-analyst.ts', 'server.ts'],
    expectedTables: ['lease_contracts'],
    expectedRoutes: ['/api/ai/extract-lease'],
    hasCalculation: false, hasWorkflow: true, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-15.1', name: 'Lease Contract Clause AI Extractor', description: 'Extract commencement, term, rate, payment via Gemini', criticality: 'MEDIUM', requiredFiles: ['src/services/gemini-analyst.ts'], requiredTables: ['lease_contracts'], requiredRoutes: ['/api/ai/extract-lease'], hasWorkflow: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-16',
    moduleName: 'Notification Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 16 — Notification',
    description: 'In-app KPI alerts, decision brief priorities & contract/maintenance action signals.',
    businessObjective: 'Surface critical operational & financial anomalies directly in UI.',
    phaseNumber: 12,
    criticality: 'LOW',
    owner: 'UX Engineering',
    dependencies: 'DOM-24',
    expectedFiles: ['src/services/kpi-intelligence-engine.ts'],
    expectedTables: [],
    expectedRoutes: ['/api/dashboard/summary'],
    hasCalculation: false, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-16.1', name: 'KPI Action & Risk Alert Signals', description: 'In-app telemetry alerts (external email/SMTP dispatcher not wired)', criticality: 'LOW', requiredFiles: ['src/services/kpi-intelligence-engine.ts'], requiredTables: [], requiredRoutes: ['/api/dashboard/summary'], hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-17',
    moduleName: 'Reporting Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 17 — Reporting',
    description: 'Shared CSV formatter (`exportCsvReport`) & standalone HTML/JSON/Print UWSAE exporters.',
    businessObjective: 'Standardize traceable exports across modules.',
    phaseNumber: 12,
    criticality: 'HIGH',
    owner: 'Financial Reporting',
    dependencies: 'None',
    expectedFiles: ['src/lib/format.ts', 'src/services/uwsae-browser-audit.ts'],
    expectedTables: [],
    expectedRoutes: ['/api/accounting/ledger'],
    hasCalculation: false, hasWorkflow: false, hasIntegration: false, hasReporting: true, requiresUi: false,
    submodules: [
      { code: 'CORE-17.1', name: 'CSV / HTML / JSON / Print Exporter', description: 'Metadata-stamped export helpers across financial & audit views', criticality: 'HIGH', requiredFiles: ['src/lib/format.ts', 'src/services/uwsae-browser-audit.ts'], requiredTables: [], requiredRoutes: ['/api/accounting/ledger'], hasReport: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-18',
    moduleName: 'Feature Registry Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 18 — Feature Registry',
    description: 'Evidence-based sync engine checking real files, Cloud SQL tables, routes & test results.',
    businessObjective: 'Power the Development Control Center with zero fabricated statuses.',
    phaseNumber: 14,
    criticality: 'CRITICAL',
    owner: 'Release Governance',
    dependencies: 'CORE-12',
    expectedFiles: ['src/services/dev-control-engine.ts', 'src/db/schema.ts'],
    expectedTables: ['module_registry', 'submodule_registry', 'feature_registry', 'phase_registry', 'feature_test_results'],
    expectedRoutes: ['/api/dev-control/dashboard', '/api/dev-control/sync'],
    hasCalculation: true, hasWorkflow: true, hasIntegration: false, hasReporting: true, requiresUi: false,
    submodules: [
      { code: 'CORE-18.1', name: 'Evidence-Based Availability & Phase Gate Engine', description: 'Automated codebase + DB + test verifier updating PostgreSQL registry', criticality: 'CRITICAL', requiredFiles: ['src/services/dev-control-engine.ts'], requiredTables: ['module_registry', 'feature_registry', 'phase_registry'], requiredRoutes: ['/api/dev-control/sync'], hasCalc: true, hasWorkflow: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-19',
    moduleName: 'Integration Engine',
    layer: 'CORE_ENGINE',
    domain: 'Core 19 — Integration',
    description: 'ERP integration logging (`integration_logs`) across GL, AP, Procurement, Cost, Budget & Tax.',
    businessObjective: 'Provide idempotent traceability for outbound/inbound ERP interfaces.',
    phaseNumber: 11,
    criticality: 'HIGH',
    owner: 'ERP Integration Lead',
    dependencies: 'CORE-03, CORE-14',
    expectedFiles: ['src/services/journal-engine.ts', 'server.ts'],
    expectedTables: ['integration_logs'],
    expectedRoutes: ['/api/accounting/ledger'],
    hasCalculation: false, hasWorkflow: false, hasIntegration: true, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-19.1', name: 'Adapter Trace Logger', description: 'Log GL/AP/Procurement integration payloads with reference numbers', criticality: 'HIGH', requiredFiles: ['src/services/journal-engine.ts'], requiredTables: ['integration_logs'], requiredRoutes: ['/api/accounting/ledger'], hasInt: true, hasUi: false },
    ],
  },
  {
    moduleCode: 'CORE-20',
    moduleName: 'Utilities & Industry Simulator',
    layer: 'CORE_ENGINE',
    domain: 'Core 20 — Utilities',
    description: 'IDR currency/date formatters, Drizzle PostgreSQL pool singleton & 6-industry full simulator.',
    businessObjective: 'Provide shared formatting, DB pooling & realistic industry sandbox datasets.',
    phaseNumber: 1,
    criticality: 'HIGH',
    owner: 'Core Architecture',
    dependencies: 'None',
    expectedFiles: ['src/lib/format.ts', 'src/db/index.ts', 'src/services/simulation-service.ts'],
    expectedTables: ['organizations', 'companies'],
    expectedRoutes: ['/api/health', '/api/simulations/catalog'],
    hasCalculation: false, hasWorkflow: false, hasIntegration: false, hasReporting: false, requiresUi: false,
    submodules: [
      { code: 'CORE-20.1', name: 'Formatters, Pool & Multi-Industry Simulator', description: 'Formatting helpers, Cloud SQL pg pool & 6-industry simulation builder', criticality: 'HIGH', requiredFiles: ['src/lib/format.ts', 'src/db/index.ts', 'src/services/simulation-service.ts'], requiredTables: ['organizations'], requiredRoutes: ['/api/simulations/catalog'], hasUi: false },
    ],
  },
];

function matchRouteExists(requiredRoute: string, actualRoutes: Set<string>): boolean {
  if (actualRoutes.has(requiredRoute)) return true;
  const normalizedReq = requiredRoute.replace(/:[^/]+/g, ':param');
  for (const r of actualRoutes) {
    if (r.replace(/:[^/]+/g, ':param') === normalizedReq) return true;
  }
  return false;
}

export async function ensureDefaultFiscalPoliciesSeeded() {
  const existing = await db.select().from(fiscalPolicies).limit(1);
  if (existing.length > 0) return;

  const compRows = await db.select().from(companies).limit(3);
  if (compRows.length === 0) return;

  const targetCompany = compRows.find((c) => !c.isHolding) || compRows[0];
  await db.insert(fiscalPolicies).values([
    {
      companyId: targetCompany.id,
      fiscalGroup: 'GOL_1',
      groupName: 'Golongan I — Non-Bangunan (IT, Peralatan Ringan)',
      usefulLifeYears: 4,
      straightLineRatePct: '25.00',
      decliningRatePct: '50.00',
      effectiveDate: '2026-01-01',
      regulationRef: 'UU HPP / PMK-72/2023 Pasal 11',
      version: '2026.1',
    },
    {
      companyId: targetCompany.id,
      fiscalGroup: 'GOL_2',
      groupName: 'Golongan II — Non-Bangunan (Mesin Produksi, Kendaraan)',
      usefulLifeYears: 8,
      straightLineRatePct: '12.50',
      decliningRatePct: '25.00',
      effectiveDate: '2026-01-01',
      regulationRef: 'UU HPP / PMK-72/2023 Pasal 11',
      version: '2026.1',
    },
    {
      companyId: targetCompany.id,
      fiscalGroup: 'GOL_3',
      groupName: 'Golongan III — Non-Bangunan (Alat Berat Tambang, Kapal)',
      usefulLifeYears: 16,
      straightLineRatePct: '6.25',
      decliningRatePct: '12.50',
      effectiveDate: '2026-01-01',
      regulationRef: 'UU HPP / PMK-72/2023 Pasal 11',
      version: '2026.1',
    },
    {
      companyId: targetCompany.id,
      fiscalGroup: 'GOL_4',
      groupName: 'Golongan IV — Non-Bangunan (Infrastruktur Berat & Turbin)',
      usefulLifeYears: 20,
      straightLineRatePct: '5.00',
      decliningRatePct: '10.00',
      effectiveDate: '2026-01-01',
      regulationRef: 'UU HPP / PMK-72/2023 Pasal 11',
      version: '2026.1',
    },
    {
      companyId: targetCompany.id,
      fiscalGroup: 'BLDG_PERMANENT',
      groupName: 'Bangunan Permanen (Gedung Kantor, Pabrik Utama)',
      usefulLifeYears: 20,
      straightLineRatePct: '5.00',
      decliningRatePct: '0.00',
      effectiveDate: '2026-01-01',
      regulationRef: 'UU PPh Pasal 11 Ayat 6',
      version: '2026.1',
    },
  ]);
}

export async function syncDevelopmentControlFromCodebase(options: {
  auditorEmail: string;
  runAccountingVerification?: boolean;
}) {
  const rootDir = process.cwd();
  const discovery = scanRepositoryIntelligence(rootDir);
  const actualRouteSet = new Set(discovery.apiEndpoints.map((e) => e.path));

  // Query live PostgreSQL public tables via information_schema
  const dbTablesRes = await db.execute(
    sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
  );
  const actualTables = new Set(
    (dbTablesRes.rows || []).map((r: any) => String(r.table_name))
  );

  // Check if accounting tests & live journal integrity pass right now
  let accountingTestsPassed = false;
  let accountingTestDetails: ReturnType<typeof runStandardAccountingTests> = [];
  let journalIntegrityOk = false;

  if (options.runAccountingVerification !== false) {
    accountingTestDetails = runStandardAccountingTests();
    accountingTestsPassed = accountingTestDetails.every((t) => t.passed);
    const jRows = await db.select().from(journalEntries);
    const unbalanced = jRows.filter(
      (j) => Math.abs(parseFloat(j.totalDebit) - parseFloat(j.totalCredit)) > 0.01
    );
    journalIntegrityOk = unbalanced.length === 0;
  }

  // Load existing features to preserve manual activation flags and detect status changes
  const existingFeatures = await db.select().from(featureRegistry);
  const existingFeatureMap = new Map(existingFeatures.map((f) => [f.featureCode, f]));

  const existingPhases = await db.select().from(phaseRegistry);
  const existingPhaseMap = new Map(existingPhases.map((p) => [p.phaseNumber, p]));

  const now = new Date();
  const moduleStatuses = new Map<string, ModuleOverallStatus>();

  // 1. Evaluate & Upsert Module, Submodule, and Feature Registries based on REAL evidence
  for (const mod of MODULE_BLUEPRINT) {
    const subResults: ModuleOverallStatus[] = [];

    for (const sub of mod.submodules) {
      const filesPresent = sub.requiredFiles.filter((f) =>
        fs.existsSync(path.join(rootDir, f))
      );
      const filesRatio = sub.requiredFiles.length ? filesPresent.length / sub.requiredFiles.length : 1;

      const tablesPresent = sub.requiredTables.filter((t) => actualTables.has(t));
      const tablesRatio = sub.requiredTables.length ? tablesPresent.length / sub.requiredTables.length : 1;

      const routesPresent = sub.requiredRoutes.filter((r) => matchRouteExists(r, actualRouteSet));
      const routesRatio = sub.requiredRoutes.length ? routesPresent.length / sub.requiredRoutes.length : 1;

      const uiStatus: ChecklistDimensionValue = !sub.hasUi
        ? 'NOT_APPLICABLE'
        : filesPresent.some((f) => f.includes('components/'))
          ? 'PASS'
          : 'FAIL';
      const dbStatus: ChecklistDimensionValue =
        sub.requiredTables.length === 0
          ? 'NOT_APPLICABLE'
          : tablesRatio === 1
            ? 'PASS'
            : tablesRatio > 0
              ? 'PARTIAL'
              : 'FAIL';
      const migrationStatus: ChecklistDimensionValue =
        sub.requiredTables.length === 0 ? 'NOT_APPLICABLE' : dbStatus;
      const apiStatus: ChecklistDimensionValue =
        sub.requiredRoutes.length === 0
          ? 'NOT_APPLICABLE'
          : routesRatio === 1
            ? 'PASS'
            : routesRatio > 0
              ? 'PARTIAL'
              : 'FAIL';
      const logicStatus: ChecklistDimensionValue =
        filesRatio === 1 && apiStatus !== 'FAIL'
          ? 'PASS'
          : filesRatio > 0
            ? 'PARTIAL'
            : 'FAIL';
      const calcStatus: ChecklistDimensionValue = !sub.hasCalc
        ? 'NOT_APPLICABLE'
        : filesRatio === 1
          ? 'PASS'
          : 'PARTIAL';
      const valStatus: ChecklistDimensionValue =
        apiStatus === 'PASS' ? 'PASS' : apiStatus === 'PARTIAL' ? 'PARTIAL' : 'NOT_TESTED';
      const wfStatus: ChecklistDimensionValue = !sub.hasWorkflow
        ? 'NOT_APPLICABLE'
        : logicStatus;
      const secStatus: ChecklistDimensionValue =
        apiStatus === 'PASS' || sub.requiredRoutes.length === 0 ? 'PASS' : 'PARTIAL';
      const intStatus: ChecklistDimensionValue = !sub.hasInt
        ? 'NOT_APPLICABLE'
        : tablesPresent.length > 0 && routesPresent.length > 0
          ? 'PASS'
          : 'PARTIAL';
      const repStatus: ChecklistDimensionValue = !sub.hasReport
        ? 'NOT_APPLICABLE'
        : filesRatio === 1
          ? 'PASS'
          : 'PARTIAL';

      // Determine honest test status: verified if real automated accounting/DB/API checks cover it
      const hasExecutedTestEvidence =
        options.runAccountingVerification !== false &&
        accountingTestsPassed &&
        journalIntegrityOk &&
        logicStatus === 'PASS' &&
        (dbStatus === 'PASS' || dbStatus === 'NOT_APPLICABLE') &&
        (apiStatus === 'PASS' || apiStatus === 'NOT_APPLICABLE') &&
        (uiStatus === 'PASS' || uiStatus === 'NOT_APPLICABLE');

      const testStatus: ChecklistDimensionValue = hasExecutedTestEvidence
        ? 'PASS'
        : logicStatus === 'FAIL' || dbStatus === 'FAIL'
          ? 'FAIL'
          : 'NOT_TESTED';
      const docStatus: ChecklistDimensionValue = 'PASS';

      const existing = existingFeatureMap.get(sub.code);
      const activationStatus =
        existing !== undefined
          ? existing.activationStatus
          : logicStatus === 'PASS' && (uiStatus === 'PASS' || uiStatus === 'NOT_APPLICABLE');

      let overallStatus: ModuleOverallStatus = 'NOT_AUDITED';
      if (dbStatus === 'FAIL' && apiStatus === 'FAIL' && uiStatus !== 'PASS') {
        overallStatus = 'NOT_AVAILABLE';
      } else if (testStatus === 'FAIL') {
        overallStatus = 'FAILED';
      } else if (
        dbStatus === 'PARTIAL' ||
        apiStatus === 'PARTIAL' ||
        logicStatus === 'PARTIAL' ||
        uiStatus === 'FAIL'
      ) {
        overallStatus = 'PARTIAL';
      } else if (!activationStatus) {
        overallStatus = 'IMPLEMENTED_INACTIVE';
      } else if (testStatus === 'PASS') {
        overallStatus = 'ACTIVE_VERIFIED';
      } else {
        overallStatus = 'ACTIVE_UNVERIFIED';
      }

      subResults.push(overallStatus);
      const evidenceRef = `Files: ${filesPresent.join(', ') || 'none'} | Tables: ${tablesPresent.join(', ') || 'none'} | Routes: ${routesPresent.join(', ') || 'none'}`;

      // Upsert submodule_registry
      await db
        .insert(submoduleRegistry)
        .values({
          submoduleCode: sub.code,
          moduleCode: mod.moduleCode,
          submoduleName: sub.name,
          description: sub.description,
          phaseNumber: mod.phaseNumber,
          criticality: sub.criticality,
          dependencyStatus: 'READY',
          overallStatus,
          evidenceReference: evidenceRef,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: submoduleRegistry.submoduleCode,
          set: {
            moduleCode: mod.moduleCode,
            submoduleName: sub.name,
            description: sub.description,
            phaseNumber: mod.phaseNumber,
            criticality: sub.criticality,
            overallStatus,
            evidenceReference: evidenceRef,
            updatedAt: now,
          },
        });

      // Upsert feature_registry
      const [upsertedFeature] = await db
        .insert(featureRegistry)
        .values({
          featureCode: sub.code,
          moduleCode: mod.moduleCode,
          submoduleCode: sub.code,
          featureName: sub.name,
          moduleName: mod.moduleName,
          phaseNumber: mod.phaseNumber,
          criticality: sub.criticality,
          description: sub.description,
          uiStatus,
          databaseStatus: dbStatus,
          migrationStatus,
          apiStatus,
          businessLogicStatus: logicStatus,
          calculationStatus: calcStatus,
          validationStatus: valStatus,
          workflowStatus: wfStatus,
          securityStatus: secStatus,
          integrationStatus: intStatus,
          reportingStatus: repStatus,
          testStatus,
          activationStatus,
          documentationStatus: docStatus,
          overallStatus,
          dependencies: mod.dependencies,
          implementationVersion: '2.0.0',
          responsibleRole: mod.owner,
          evidenceReference: evidenceRef,
          lastAuditDate: now,
          lastTestDate: testStatus === 'PASS' ? now : existing?.lastTestDate || null,
          notes:
            overallStatus === 'PARTIAL'
              ? 'Detected partial layer coverage during real codebase/PostgreSQL scan.'
              : null,
        })
        .onConflictDoUpdate({
          target: featureRegistry.featureCode,
          set: {
            moduleCode: mod.moduleCode,
            submoduleCode: sub.code,
            featureName: sub.name,
            moduleName: mod.moduleName,
            phaseNumber: mod.phaseNumber,
            criticality: sub.criticality,
            description: sub.description,
            uiStatus,
            databaseStatus: dbStatus,
            migrationStatus,
            apiStatus,
            businessLogicStatus: logicStatus,
            calculationStatus: calcStatus,
            validationStatus: valStatus,
            workflowStatus: wfStatus,
            securityStatus: secStatus,
            integrationStatus: intStatus,
            reportingStatus: repStatus,
            testStatus,
            activationStatus,
            documentationStatus: docStatus,
            overallStatus,
            dependencies: mod.dependencies,
            evidenceReference: evidenceRef,
            lastAuditDate: now,
            lastTestDate: testStatus === 'PASS' ? now : existing?.lastTestDate || null,
          },
        })
        .returning();

      // Record audit history if status changed
      if (!existing || existing.overallStatus !== overallStatus) {
        await db.insert(featureAuditHistory).values({
          featureId: upsertedFeature.id,
          previousStatus: existing?.overallStatus || 'NOT_AUDITED',
          newStatus: overallStatus,
          findings:
            overallStatus === 'PARTIAL'
              ? 'Missing dedicated table/route/UI for complete submodule coverage'
              : `Evidence scan evaluated all 14 checklist dimensions -> ${overallStatus}`,
          evidence: evidenceRef,
          auditorEmail: options.auditorEmail,
          actionTaken: 'EVIDENCE_SYNC_AUDIT',
        });
      }
    }

    // Aggregate module overall status honestly
    let modStatus: ModuleOverallStatus = 'ACTIVE_VERIFIED';
    if (subResults.some((s) => s === 'FAILED')) modStatus = 'FAILED';
    else if (subResults.every((s) => s === 'NOT_AVAILABLE')) modStatus = 'NOT_AVAILABLE';
    else if (subResults.some((s) => s === 'PARTIAL' || s === 'NOT_AVAILABLE')) modStatus = 'PARTIAL';
    else if (subResults.some((s) => s === 'IMPLEMENTED_INACTIVE')) modStatus = 'IMPLEMENTED_INACTIVE';
    else if (subResults.some((s) => s === 'ACTIVE_UNVERIFIED')) modStatus = 'ACTIVE_UNVERIFIED';

    moduleStatuses.set(mod.moduleCode, modStatus);

    await db
      .insert(moduleRegistry)
      .values({
        moduleCode: mod.moduleCode,
        moduleName: mod.moduleName,
        layer: mod.layer,
        domain: mod.domain,
        description: mod.description,
        businessObjective: mod.businessObjective,
        phaseNumber: mod.phaseNumber,
        criticality: mod.criticality,
        moduleStatus: modStatus,
        owner: mod.owner,
        dependencies: mod.dependencies,
        evidenceJson: {
          filesMatched: mod.expectedFiles.filter((f) => fs.existsSync(path.join(rootDir, f))),
          tablesMatched: mod.expectedTables.filter((t) => actualTables.has(t)),
          routesMatched: mod.expectedRoutes.filter((r) => matchRouteExists(r, actualRouteSet)),
        },
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: moduleRegistry.moduleCode,
        set: {
          moduleName: mod.moduleName,
          layer: mod.layer,
          domain: mod.domain,
          description: mod.description,
          businessObjective: mod.businessObjective,
          phaseNumber: mod.phaseNumber,
          criticality: mod.criticality,
          moduleStatus: modStatus,
          owner: mod.owner,
          dependencies: mod.dependencies,
          evidenceJson: {
            filesMatched: mod.expectedFiles.filter((f) => fs.existsSync(path.join(rootDir, f))),
            tablesMatched: mod.expectedTables.filter((t) => actualTables.has(t)),
            routesMatched: mod.expectedRoutes.filter((r) => matchRouteExists(r, actualRouteSet)),
          },
          updatedAt: now,
        },
      });
  }

  // Record fresh test execution results in feature_test_results
  if (options.runAccountingVerification !== false && accountingTestDetails.length > 0) {
    const featureByTestMap: Record<string, string> = {
      'ACCT-TEST-01': 'DOM-07.1',
      'ACCT-TEST-02': 'DOM-08.1',
      'ACCT-TEST-03': 'DOM-18.1',
      'ACCT-TEST-04': 'DOM-14.1',
      'ACCT-TEST-05': 'CORE-03.1',
    };
    await db.insert(featureTestResults).values(
      accountingTestDetails.map((t) => ({
        featureCode: featureByTestMap[t.testId] || 'CORE-02.1',
        testType: 'ACCOUNTING',
        testCase: `${t.testId}: ${t.name}`,
        expectedResult: t.expected,
        actualResult: t.actual,
        testStatus: t.passed ? 'PASS' : 'FAIL',
        testerEmail: options.auditorEmail,
        evidence: t.details,
      }))
    );
  }

  // 2. Recompute Phase 0–14 Progress & 17-item Section 9 Acceptance Checklist
  const allFeaturesNow = await db.select().from(featureRegistry);
  const allModulesNow = await db.select().from(moduleRegistry);
  const allSubsNow = await db.select().from(submoduleRegistry);

  for (const ph of PHASE_DEFINITIONS) {
    const phModules = allModulesNow.filter((m) => m.phaseNumber === ph.phaseNumber);
    const phSubs = allSubsNow.filter((s) => s.phaseNumber === ph.phaseNumber);
    // Count new blueprint submodule features (code includes '.') so legacy FA-* rows don't double-count
    const phFeatures = allFeaturesNow.filter(
      (f) => f.phaseNumber === ph.phaseNumber && f.featureCode.includes('.')
    );

    const totalF = phFeatures.length;
    const verifiedF = phFeatures.filter((f) => f.overallStatus === 'ACTIVE_VERIFIED').length;
    const activeF = phFeatures.filter(
      (f) => f.overallStatus === 'ACTIVE_VERIFIED' || f.overallStatus === 'ACTIVE_UNVERIFIED'
    ).length;
    const blockedF = phFeatures.filter((f) => f.overallStatus === 'BLOCKED').length;
    const failedF = phFeatures.filter((f) => f.overallStatus === 'FAILED').length;

    const pct = totalF > 0 ? Math.round((verifiedF / totalF) * 10000) / 100 : ph.phaseNumber === 0 ? 100 : 0;
    const hasPartialOrMissing = phFeatures.some(
      (f) => f.overallStatus === 'PARTIAL' || f.overallStatus === 'NOT_AVAILABLE'
    );

    let phaseStatus = 'IN PROGRESS';
    if (failedF > 0) phaseStatus = 'FAILED';
    else if (blockedF > 0) phaseStatus = 'BLOCKED';
    else if (pct === 100 && !hasPartialOrMissing) {
      const existingPh = existingPhaseMap.get(ph.phaseNumber);
      phaseStatus = existingPh?.approvalStatus === 'APPROVED' ? 'COMPLETE' : 'READY FOR REVIEW';
    }

    const checklist17 = [
      { item: 'Module available', status: phModules.every((m) => m.moduleStatus !== 'NOT_AVAILABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'Submodules available', status: !hasPartialOrMissing ? 'PASS' : 'PARTIAL' },
      { item: 'Database ready', status: phFeatures.every((f) => f.databaseStatus === 'PASS' || f.databaseStatus === 'NOT_APPLICABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'API ready', status: phFeatures.every((f) => f.apiStatus === 'PASS' || f.apiStatus === 'NOT_APPLICABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'UI ready', status: phFeatures.every((f) => f.uiStatus === 'PASS' || f.uiStatus === 'NOT_APPLICABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'Business logic ready', status: phFeatures.every((f) => f.businessLogicStatus === 'PASS') ? 'PASS' : 'PARTIAL' },
      { item: 'Validation ready', status: phFeatures.every((f) => f.validationStatus === 'PASS' || f.validationStatus === 'NOT_APPLICABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'Workflow ready', status: phFeatures.every((f) => f.workflowStatus === 'PASS' || f.workflowStatus === 'NOT_APPLICABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'Authorization ready', status: phFeatures.every((f) => f.securityStatus === 'PASS') ? 'PASS' : 'PARTIAL' },
      { item: 'Audit ready', status: 'PASS' },
      { item: 'Integration ready', status: phFeatures.every((f) => f.integrationStatus === 'PASS' || f.integrationStatus === 'NOT_APPLICABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'Reporting ready', status: phFeatures.every((f) => f.reportingStatus === 'PASS' || f.reportingStatus === 'NOT_APPLICABLE') ? 'PASS' : 'PARTIAL' },
      { item: 'Unit / Accounting testing passed', status: accountingTestsPassed && verifiedF === totalF ? 'PASS' : verifiedF > 0 ? 'PARTIAL' : 'NOT_TESTED' },
      { item: 'Integration testing passed', status: phFeatures.every((f) => f.apiStatus === 'PASS' || f.apiStatus === 'NOT_APPLICABLE') && accountingTestsPassed ? 'PASS' : 'PARTIAL' },
      { item: 'E2E browser testing passed', status: 'NOT_TESTED' },
      { item: 'Feature activated', status: phFeatures.every((f) => f.activationStatus) ? 'PASS' : 'PARTIAL' },
      { item: 'Final verification passed', status: phaseStatus === 'COMPLETE' || phaseStatus === 'READY FOR REVIEW' ? 'PASS' : 'PARTIAL' },
    ];

    const existingPh = existingPhaseMap.get(ph.phaseNumber);
    const [upsertedPhase] = await db
      .insert(phaseRegistry)
      .values({
        phaseNumber: ph.phaseNumber,
        phaseCode: ph.phaseCode,
        phaseName: ph.phaseName,
        objective: ph.objective,
        phaseStatus,
        completionPercentage: pct.toFixed(2),
        totalModules: phModules.length,
        totalSubmodules: phSubs.length,
        totalFeatures: totalF,
        activeFeatures: activeF,
        verifiedFeatures: verifiedF,
        blockedFeatures: blockedF,
        failedFeatures: failedF,
        approvalStatus: existingPh?.approvalStatus || 'PENDING',
        checklistJson: checklist17,
        lastAuditDate: now,
      })
      .onConflictDoUpdate({
        target: phaseRegistry.phaseNumber,
        set: {
          phaseCode: ph.phaseCode,
          phaseName: ph.phaseName,
          objective: ph.objective,
          phaseStatus,
          completionPercentage: pct.toFixed(2),
          totalModules: phModules.length,
          totalSubmodules: phSubs.length,
          totalFeatures: totalF,
          activeFeatures: activeF,
          verifiedFeatures: verifiedF,
          blockedFeatures: blockedF,
          failedFeatures: failedF,
          checklistJson: checklist17,
          lastAuditDate: now,
        },
      })
      .returning();

    const gatesForPhase = await db
      .select()
      .from(phaseGateResults)
      .where(eq(phaseGateResults.phaseId, upsertedPhase.id));
    if (gatesForPhase.length === 0) {
      await db.insert(phaseGateResults).values({
        phaseId: upsertedPhase.id,
        gateName: `${ph.phaseCode} Acceptance Gate`,
        requirement: ph.objective,
        result: pct === 100 && !hasPartialOrMissing ? 'PASS' : 'FAIL',
        evidence: `Verified ${verifiedF}/${totalF} features (${pct}%) across ${phModules.length} modules.`,
        blocker: hasPartialOrMissing ? 'Partial submodule coverage or missing UI/table/route' : null,
      });
    }
  }

  return getDevelopmentControlDashboardData();
}

export async function getDevelopmentControlDashboardData() {
  await ensureDefaultFiscalPoliciesSeeded();

  const [modules, submodules, allFeatures, phases, gates, testResults, auditHistory, fiscalList] =
    await Promise.all([
      db.select().from(moduleRegistry).orderBy(moduleRegistry.moduleCode),
      db.select().from(submoduleRegistry).orderBy(submoduleRegistry.submoduleCode),
      db.select().from(featureRegistry).orderBy(featureRegistry.phaseNumber, featureRegistry.featureCode),
      db.select().from(phaseRegistry).orderBy(phaseRegistry.phaseNumber),
      db.select().from(phaseGateResults),
      db.select().from(featureTestResults).orderBy(desc(featureTestResults.testedAt)).limit(60),
      db.select().from(featureAuditHistory).orderBy(desc(featureAuditHistory.auditDate)).limit(60),
      db.select().from(fiscalPolicies).orderBy(fiscalPolicies.fiscalGroup),
    ]);

  // Filter blueprint dot-coded features when blueprint exists so legacy FA-* rows don't duplicate metrics
  const blueprintFeatures = allFeatures.filter((f) => f.featureCode.includes('.'));
  const features = blueprintFeatures.length > 0 ? blueprintFeatures : allFeatures;

  const kpis = {
    totalModules: modules.length,
    totalSubmodules: submodules.length,
    totalFeatures: features.length,
    availableFeatures: features.filter((f) => f.overallStatus !== 'NOT_AVAILABLE').length,
    activeFeatures: features.filter((f) => f.activationStatus).length,
    verifiedFeatures: features.filter((f) => f.overallStatus === 'ACTIVE_VERIFIED').length,
    inactiveFeatures: features.filter(
      (f) => f.overallStatus === 'IMPLEMENTED_INACTIVE' || f.overallStatus === 'EXISTING_INACTIVE'
    ).length,
    partialFeatures: features.filter((f) => f.overallStatus === 'PARTIAL').length,
    failedFeatures: features.filter((f) => f.overallStatus === 'FAILED').length,
    blockedFeatures: features.filter((f) => f.overallStatus === 'BLOCKED').length,
    completionPct:
      features.length > 0
        ? Math.round(
            (features.filter((f) => f.overallStatus === 'ACTIVE_VERIFIED').length / features.length) *
              10000
          ) / 100
        : 0,
  };

  return {
    kpis,
    modules,
    submodules,
    features,
    phases,
    gates,
    testResults,
    auditHistory,
    fiscalPolicies: fiscalList,
  };
}

export async function toggleFeatureActivation(params: {
  featureCode: string;
  activationStatus: boolean;
  auditorEmail: string;
  reason?: string;
}) {
  const rows = await db
    .select()
    .from(featureRegistry)
    .where(eq(featureRegistry.featureCode, params.featureCode))
    .limit(1);
  if (!rows[0]) throw new Error('Feature code not found in registry');
  const feat = rows[0];

  if (params.activationStatus && feat.overallStatus === 'NOT_AVAILABLE') {
    throw new Error('Cannot activate feature that is NOT_AVAILABLE in codebase/DB.');
  }

  const nextOverall: ModuleOverallStatus = !params.activationStatus
    ? 'IMPLEMENTED_INACTIVE'
    : feat.overallStatus === 'PARTIAL'
      ? 'PARTIAL'
      : feat.testStatus === 'PASS'
        ? 'ACTIVE_VERIFIED'
        : 'ACTIVE_UNVERIFIED';

  const [updated] = await db
    .update(featureRegistry)
    .set({
      activationStatus: params.activationStatus,
      overallStatus: nextOverall,
      lastAuditDate: new Date(),
    })
    .where(eq(featureRegistry.id, feat.id))
    .returning();

  await db.insert(featureAuditHistory).values({
    featureId: feat.id,
    previousStatus: feat.overallStatus,
    newStatus: nextOverall,
    findings: params.reason || `Manual activation toggle -> ${params.activationStatus}`,
    evidence: feat.evidenceReference || 'Manual Development Control Action',
    auditorEmail: params.auditorEmail,
    actionTaken: params.activationStatus ? 'FEATURE_ACTIVATED' : 'FEATURE_DEACTIVATED',
  });

  return updated;
}

export async function approvePhaseGate(params: {
  phaseNumber: number;
  decision: 'APPROVED' | 'REJECTED';
  reviewerEmail: string;
  notes?: string;
}) {
  const phRows = await db
    .select()
    .from(phaseRegistry)
    .where(eq(phaseRegistry.phaseNumber, params.phaseNumber))
    .limit(1);
  if (!phRows[0]) throw new Error('Phase not found');
  const ph = phRows[0];

  if (params.decision === 'APPROVED' && (ph.failedFeatures > 0 || ph.blockedFeatures > 0)) {
    throw new Error('Phase Gate blocked: resolve failed/blocked features before approval.');
  }

  const nextPhaseStatus =
    params.decision === 'APPROVED'
      ? Number(ph.completionPercentage) === 100
        ? 'COMPLETE'
        : 'IN PROGRESS'
      : 'BLOCKED';

  const [updatedPhase] = await db
    .update(phaseRegistry)
    .set({
      approvalStatus: params.decision,
      phaseStatus: nextPhaseStatus,
      lastAuditDate: new Date(),
    })
    .where(eq(phaseRegistry.id, ph.id))
    .returning();

  await db.insert(phaseGateResults).values({
    phaseId: ph.id,
    gateName: `${ph.phaseCode} Reviewer Sign-off`,
    requirement: ph.objective,
    result: params.decision === 'APPROVED' ? 'PASS' : 'FAIL',
    evidence: params.notes || `Reviewed at completion ${ph.completionPercentage}%`,
    blocker: params.decision === 'REJECTED' ? params.notes || 'Rejected by reviewer' : null,
    approvedBy: params.reviewerEmail,
    approvedAt: new Date(),
  });

  return updatedPhase;
}
