import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// 1. SECURITY, USERS & MULTI-COMPANY ORGANIZATION
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('CFO'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  holdingName: text('holding_name').notNull(),
  reportingCurrency: text('reporting_currency').notNull().default('IDR'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const companies = pgTable(
  'companies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id)
      .notNull(),
    parentCompanyId: uuid('parent_company_id'),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    legalName: text('legal_name').notNull(),
    taxId: text('tax_id').notNull(),
    functionalCurrency: text('functional_currency').notNull().default('IDR'),
    reportingCurrency: text('reporting_currency').notNull().default('IDR'),
    fiscalYearStartMonth: integer('fiscal_year_start_month').notNull().default(1),
    capitalizationThreshold: numeric('capitalization_threshold', { precision: 20, scale: 2 })
      .notNull()
      .default('5000000.00'),
    isHolding: boolean('is_holding').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_companies_org').on(table.organizationId)]
);

export const companyMemberships = pgTable(
  'company_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id)
      .notNull(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    role: text('role').notNull().default('ASSET_ACCOUNTANT'),
    department: text('department'),
    branch: text('branch'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_company_membership').on(table.userId, table.companyId),
  ]
);

export const departments = pgTable('departments', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  costCenter: text('cost_center').notNull(),
  profitCenter: text('profit_center').notNull(),
  branchName: text('branch_name').notNull(),
  locationName: text('location_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id),
    userEmail: text('user_email').notNull(),
    companyId: uuid('company_id').references(() => companies.id),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    recordId: text('record_id').notNull(),
    beforeValue: jsonb('before_value'),
    afterValue: jsonb('after_value'),
    reason: text('reason'),
    approvalReference: text('approval_reference'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_company_entity').on(table.companyId, table.entity)]
);

// 2. DUAL ACCOUNTING BOOKS, PERIODS & POLICIES
export const accountingBooks = pgTable(
  'accounting_books',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    bookCode: text('book_code').notNull(), // PSAK | IFRS | FISCAL
    bookName: text('book_name').notNull(),
    standard: text('standard').notNull(),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_company_book').on(table.companyId, table.bookCode)]
);

export const accountingPeriods = pgTable(
  'accounting_periods',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    periodCode: text('period_code').notNull(), // YYYY-MM
    fiscalYear: integer('fiscal_year').notNull(),
    periodMonth: integer('period_month').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    status: text('status').notNull().default('OPEN'), // OPEN | LOCKED
    lockedAt: timestamp('locked_at'),
    lockedBy: text('locked_by'),
  },
  (table) => [uniqueIndex('uq_company_period').on(table.companyId, table.periodCode)]
);

export const accountingPolicies = pgTable('accounting_policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  bookCode: text('book_code').notNull(),
  policyName: text('policy_name').notNull(),
  version: text('version').notNull().default('1.0'),
  effectiveDate: text('effective_date').notNull(),
  assetCategory: text('asset_category').notNull(),
  depreciationMethod: text('depreciation_method').notNull(),
  usefulLifeMonths: integer('useful_life_months').notNull(),
  residualPct: numeric('residual_pct', { precision: 8, scale: 4 }).notNull().default('10.0000'),
  convention: text('convention').notNull().default('FULL_MONTH'),
  impairmentRule: text('impairment_rule').notNull().default('RECOVERABLE_AMOUNT'),
  revaluationModel: boolean('revaluation_model').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. ASSET MASTER, ACQUISITION, CAPITALIZATION, CIP & COMPONENT ACCOUNTING
export const assetCategories = pgTable('asset_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  defaultUsefulLifeMonths: integer('default_useful_life_months').notNull().default(60),
  defaultMethod: text('default_method').notNull().default('STRAIGHT_LINE'),
  defaultResidualPct: numeric('default_residual_pct', { precision: 8, scale: 4 })
    .notNull()
    .default('10.0000'),
  glAssetAccount: text('gl_asset_account').notNull().default('1510-Fixed Assets'),
  glAccumDeprAccount: text('gl_accum_depr_account').notNull().default('1590-Accumulated Depreciation'),
  glDeprExpenseAccount: text('gl_depr_expense_account').notNull().default('6110-Depreciation Expense'),
});

export const cipProjects = pgTable('cip_projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  projectCode: text('project_code').notNull().unique(),
  projectName: text('project_name').notNull(),
  budgetAmount: numeric('budget_amount', { precision: 20, scale: 2 }).notNull(),
  materialCost: numeric('material_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  laborCost: numeric('labor_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  contractorCost: numeric('contractor_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  overheadCost: numeric('overhead_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  progressPct: integer('progress_pct').notNull().default(0),
  status: text('status').notNull().default('IN_PROGRESS'), // BUDGETED | IN_PROGRESS | READY_TO_CAPITALIZE | CAPITALIZED
  targetAssetCategoryId: uuid('target_asset_category_id').references(() => assetCategories.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    categoryId: uuid('category_id')
      .references(() => assetCategories.id)
      .notNull(),
    assetCode: text('asset_code').notNull().unique(),
    assetName: text('asset_name').notNull(),
    description: text('description'),
    branch: text('branch').notNull().default('HQ'),
    department: text('department').notNull().default('Operations'),
    costCenter: text('cost_center').notNull().default('CC-100'),
    profitCenter: text('profit_center').notNull().default('PC-100'),
    location: text('location').notNull().default('Main Facility'),
    custodian: text('custodian').notNull().default('Operations Lead'),
    manufacturer: text('manufacturer'),
    brand: text('brand'),
    model: text('model'),
    serialNumber: text('serial_number'),
    barcode: text('barcode'),
    acquisitionDate: text('acquisition_date').notNull(),
    availableForUseDate: text('available_for_use_date').notNull(),
    acquisitionCost: numeric('acquisition_cost', { precision: 20, scale: 2 }).notNull(),
    residualValue: numeric('residual_value', { precision: 20, scale: 2 }).notNull().default('0.00'),
    usefulLifeMonths: integer('useful_life_months').notNull(),
    depreciationMethod: text('depreciation_method').notNull().default('STRAIGHT_LINE'),
    condition: text('condition').notNull().default('GOOD'),
    status: text('status').notNull().default('IN_SERVICE'),
    poNumber: text('po_number'),
    invoiceNumber: text('invoice_number'),
    vendorName: text('vendor_name'),
    cipProjectId: uuid('cip_project_id').references(() => cipProjects.id),
    utilizationPct: numeric('utilization_pct', { precision: 6, scale: 2 }).notNull().default('85.00'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_assets_company').on(table.companyId),
    index('idx_assets_status').on(table.status),
  ]
);

export const assetComponents = pgTable('asset_components', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  componentCode: text('component_code').notNull(),
  componentName: text('component_name').notNull(),
  cost: numeric('cost', { precision: 20, scale: 2 }).notNull(),
  residualValue: numeric('residual_value', { precision: 20, scale: 2 }).notNull().default('0.00'),
  usefulLifeMonths: integer('useful_life_months').notNull(),
  depreciationMethod: text('depreciation_method').notNull().default('STRAIGHT_LINE'),
  accumulatedDepreciation: numeric('accumulated_depreciation', { precision: 20, scale: 2 })
    .notNull()
    .default('0.00'),
  status: text('status').notNull().default('ACTIVE'), // ACTIVE | REPLACED | DISPOSED
  replacedByComponentId: uuid('replaced_by_component_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assetBooks = pgTable(
  'asset_books',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id)
      .notNull(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    bookId: uuid('book_id')
      .references(() => accountingBooks.id)
      .notNull(),
    bookCode: text('book_code').notNull(), // PSAK | IFRS | FISCAL
    costBasis: numeric('cost_basis', { precision: 20, scale: 2 }).notNull(),
    residualValue: numeric('residual_value', { precision: 20, scale: 2 }).notNull().default('0.00'),
    usefulLifeMonths: integer('useful_life_months').notNull(),
    depreciationMethod: text('depreciation_method').notNull().default('STRAIGHT_LINE'),
    accumulatedDepreciation: numeric('accumulated_depreciation', { precision: 20, scale: 2 })
      .notNull()
      .default('0.00'),
    accumulatedImpairment: numeric('accumulated_impairment', { precision: 20, scale: 2 })
      .notNull()
      .default('0.00'),
    revaluationReserve: numeric('revaluation_reserve', { precision: 20, scale: 2 })
      .notNull()
      .default('0.00'),
    netBookValue: numeric('net_book_value', { precision: 20, scale: 2 }).notNull(),
    lastDepreciatedPeriod: text('last_depreciated_period'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_asset_book').on(table.assetId, table.bookCode)]
);

export const assetAcquisitions = pgTable('asset_acquisitions', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  requestNumber: text('request_number').notNull().unique(),
  assetName: text('asset_name').notNull(),
  categoryId: uuid('category_id')
    .references(() => assetCategories.id)
    .notNull(),
  poNumber: text('po_number').notNull(),
  grNumber: text('gr_number'),
  invoiceNumber: text('invoice_number').notNull(),
  vendorName: text('vendor_name').notNull(),
  purchasePrice: numeric('purchase_price', { precision: 20, scale: 2 }).notNull(),
  freightCost: numeric('freight_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  installationCost: numeric('installation_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  professionalFees: numeric('professional_fees', { precision: 20, scale: 2 }).notNull().default('0.00'),
  testingCosts: numeric('testing_costs', { precision: 20, scale: 2 }).notNull().default('0.00'),
  sitePrepCosts: numeric('site_prep_costs', { precision: 20, scale: 2 }).notNull().default('0.00'),
  totalCost: numeric('total_cost', { precision: 20, scale: 2 }).notNull(),
  assessmentResult: text('assessment_result').notNull().default('PENDING'), // PENDING | CAPITALIZE | EXPENSE
  status: text('status').notNull().default('DRAFT'), // DRAFT | APPROVED | CAPITALIZED | EXPENSED
  assetId: uuid('asset_id').references(() => assets.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. DEPRECIATION & ASSET LIFECYCLE OPERATIONS
export const depreciationRuns = pgTable('depreciation_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  bookCode: text('book_code').notNull(),
  periodCode: text('period_code').notNull(),
  totalAssets: integer('total_assets').notNull(),
  totalDepreciation: numeric('total_depreciation', { precision: 20, scale: 2 }).notNull(),
  status: text('status').notNull().default('POSTED'),
  approvedBy: text('approved_by'),
  postedAt: timestamp('posted_at').defaultNow(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const depreciationSchedules = pgTable('depreciation_schedules', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  bookCode: text('book_code').notNull(),
  periodCode: text('period_code').notNull(),
  depreciationAmount: numeric('depreciation_amount', { precision: 20, scale: 2 }).notNull(),
  accumulatedAmount: numeric('accumulated_amount', { precision: 20, scale: 2 }).notNull(),
  netBookValue: numeric('net_book_value', { precision: 20, scale: 2 }).notNull(),
  runId: uuid('run_id').references(() => depreciationRuns.id),
  status: text('status').notNull().default('POSTED'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assetTransfers = pgTable('asset_transfers', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  transferType: text('transfer_type').notNull(), // INTERDEPARTMENT | INTERBRANCH | INTERCOMPANY
  fromBranch: text('from_branch').notNull(),
  toBranch: text('to_branch').notNull(),
  fromDepartment: text('from_department').notNull(),
  toDepartment: text('to_department').notNull(),
  fromCustodian: text('from_custodian').notNull(),
  toCustodian: text('to_custodian').notNull(),
  toCompanyId: uuid('to_company_id').references(() => companies.id),
  effectiveDate: text('effective_date').notNull(),
  transferValue: numeric('transfer_value', { precision: 20, scale: 2 }).notNull().default('0.00'),
  status: text('status').notNull().default('APPROVED'),
  approvedBy: text('approved_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const maintenanceWorkOrders = pgTable('maintenance_work_orders', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  workOrderNumber: text('work_order_number').notNull().unique(),
  maintenanceType: text('maintenance_type').notNull(), // PREVENTIVE | CORRECTIVE | PREDICTIVE
  description: text('description').notNull(),
  vendorName: text('vendor_name').notNull(),
  partsCost: numeric('parts_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  laborCost: numeric('labor_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  totalCost: numeric('total_cost', { precision: 20, scale: 2 }).notNull().default('0.00'),
  downtimeHours: numeric('downtime_hours', { precision: 10, scale: 2 }).notNull().default('0.00'),
  isCapitalizable: boolean('is_capitalizable').notNull().default(false),
  scheduledDate: text('scheduled_date').notNull(),
  completedDate: text('completed_date'),
  status: text('status').notNull().default('OPEN'), // OPEN | IN_PROGRESS | COMPLETED
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const physicalVerifications = pgTable('physical_verifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  verificationBatch: text('verification_batch').notNull(),
  scannedCode: text('scanned_code').notNull(),
  expectedLocation: text('expected_location').notNull(),
  actualLocation: text('actual_location').notNull(),
  conditionAssessment: text('condition_assessment').notNull(),
  custodianConfirmed: boolean('custodian_confirmed').notNull().default(true),
  discrepancyStatus: text('discrepancy_status').notNull().default('MATCHED'),
  verifiedBy: text('verified_by').notNull(),
  verifiedAt: timestamp('verified_at').defaultNow().notNull(),
});

export const impairmentRevaluations = pgTable('impairment_revaluations', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  eventType: text('event_type').notNull(), // IMPAIRMENT | REVALUATION
  bookCode: text('book_code').notNull(),
  assessmentDate: text('assessment_date').notNull(),
  carryingAmountBefore: numeric('carrying_amount_before', { precision: 20, scale: 2 }).notNull(),
  recoverableOrFairValue: numeric('recoverable_or_fair_value', { precision: 20, scale: 2 }).notNull(),
  adjustmentAmount: numeric('adjustment_amount', { precision: 20, scale: 2 }).notNull(),
  reserveDelta: numeric('reserve_delta', { precision: 20, scale: 2 }).notNull().default('0.00'),
  valuerOrCgu: text('valuer_or_cgu').notNull(),
  status: text('status').notNull().default('POSTED'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const disposalTransactions = pgTable('disposal_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  disposalType: text('disposal_type').notNull(), // SALE | RETIREMENT | WRITE_OFF | DONATION | SCRAPPING
  disposalDate: text('disposal_date').notNull(),
  saleProceeds: numeric('sale_proceeds', { precision: 20, scale: 2 }).notNull().default('0.00'),
  disposalCosts: numeric('disposal_costs', { precision: 20, scale: 2 }).notNull().default('0.00'),
  nbvAtDisposal: numeric('nbv_at_disposal', { precision: 20, scale: 2 }).notNull(),
  gainLoss: numeric('gain_loss', { precision: 20, scale: 2 }).notNull(),
  status: text('status').notNull().default('POSTED'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const insurancePolicies = pgTable('insurance_policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  policyNumber: text('policy_number').notNull().unique(),
  provider: text('provider').notNull(),
  coverageAmount: numeric('coverage_amount', { precision: 20, scale: 2 }).notNull(),
  premiumAmount: numeric('premium_amount', { precision: 20, scale: 2 }).notNull(),
  effectiveDate: text('effective_date').notNull(),
  expiryDate: text('expiry_date').notNull(),
  status: text('status').notNull().default('ACTIVE'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. LEASE & CONTRACT INTELLIGENCE (PSAK 116 / IFRS 16)
export const leaseContracts = pgTable(
  'lease_contracts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    contractNumber: text('contract_number').notNull().unique(),
    contractTitle: text('contract_title').notNull(),
    lessorName: text('lessor_name').notNull(),
    assetDescription: text('asset_description').notNull(),
    commencementDate: text('commencement_date').notNull(),
    endDate: text('end_date').notNull(),
    leaseTermMonths: integer('lease_term_months').notNull(),
    paymentAmount: numeric('payment_amount', { precision: 20, scale: 2 }).notNull(),
    paymentFrequency: text('payment_frequency').notNull().default('ANNUAL'), // ANNUAL | MONTHLY | QUARTERLY
    paymentTiming: text('payment_timing').notNull().default('END'), // END | BEGINNING
    discountRateAnnual: numeric('discount_rate_annual', { precision: 8, scale: 4 }).notNull(),
    initialDirectCosts: numeric('initial_direct_costs', { precision: 20, scale: 2 }).notNull().default('0.00'),
    prepaidLease: numeric('prepaid_lease', { precision: 20, scale: 2 }).notNull().default('0.00'),
    leaseIncentives: numeric('lease_incentives', { precision: 20, scale: 2 }).notNull().default('0.00'),
    restorationObligation: numeric('restoration_obligation', { precision: 20, scale: 2 })
      .notNull()
      .default('0.00'),
    hasIdentifiedAsset: boolean('has_identified_asset').notNull().default(true),
    hasEconomicBenefit: boolean('has_economic_benefit').notNull().default(true),
    hasRightToDirect: boolean('has_right_to_direct').notNull().default(true),
    supplierSubstitutionRight: boolean('supplier_substitution_right').notNull().default(false),
    assessmentResult: text('assessment_result').notNull().default('CONTAINS_LEASE'),
    initialLiability: numeric('initial_liability', { precision: 20, scale: 2 }).notNull(),
    initialRouAsset: numeric('initial_rou_asset', { precision: 20, scale: 2 }).notNull(),
    outstandingLiability: numeric('outstanding_liability', { precision: 20, scale: 2 }).notNull(),
    rouCarryingAmount: numeric('rou_carrying_amount', { precision: 20, scale: 2 }).notNull(),
    currentLiability: numeric('current_liability', { precision: 20, scale: 2 }).notNull().default('0.00'),
    nonCurrentLiability: numeric('non_current_liability', { precision: 20, scale: 2 })
      .notNull()
      .default('0.00'),
    renewalOptionNotes: text('renewal_option_notes'),
    terminationClauseNotes: text('termination_clause_notes'),
    status: text('status').notNull().default('ACTIVE'), // DRAFT | ACTIVE | MODIFIED | TERMINATED
    humanValidated: boolean('human_validated').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_leases_company').on(table.companyId)]
);

export const leaseAmortizationSchedules = pgTable('lease_amortization_schedules', {
  id: uuid('id').defaultRandom().primaryKey(),
  leaseId: uuid('lease_id')
    .references(() => leaseContracts.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  bookCode: text('book_code').notNull().default('PSAK'),
  periodNumber: integer('period_number').notNull(),
  periodDate: text('period_date').notNull(),
  openingLiability: numeric('opening_liability', { precision: 20, scale: 2 }).notNull(),
  leasePayment: numeric('lease_payment', { precision: 20, scale: 2 }).notNull(),
  interestExpense: numeric('interest_expense', { precision: 20, scale: 2 }).notNull(),
  principalReduction: numeric('principal_reduction', { precision: 20, scale: 2 }).notNull(),
  closingLiability: numeric('closing_liability', { precision: 20, scale: 2 }).notNull(),
  rouDepreciation: numeric('rou_depreciation', { precision: 20, scale: 2 }).notNull(),
  closingRouAsset: numeric('closing_rou_asset', { precision: 20, scale: 2 }).notNull(),
  paymentStatus: text('payment_status').notNull().default('SCHEDULED'), // SCHEDULED | PAID
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const leaseModifications = pgTable('lease_modifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  leaseId: uuid('lease_id')
    .references(() => leaseContracts.id)
    .notNull(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  modificationDate: text('modification_date').notNull(),
  modificationType: text('modification_type').notNull(),
  newPaymentAmount: numeric('new_payment_amount', { precision: 20, scale: 2 }).notNull(),
  newRemainingMonths: integer('new_remaining_months').notNull(),
  newDiscountRate: numeric('new_discount_rate', { precision: 8, scale: 4 }).notNull(),
  liabilityDelta: numeric('liability_delta', { precision: 20, scale: 2 }).notNull(),
  rouDelta: numeric('rou_delta', { precision: 20, scale: 2 }).notNull(),
  gainLoss: numeric('gain_loss', { precision: 20, scale: 2 }).notNull().default('0.00'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. CAPEX & CENTRALIZED ACCOUNTING ENGINE
export const capexBudgets = pgTable('capex_budgets', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  fiscalYear: integer('fiscal_year').notNull(),
  department: text('department').notNull(),
  categoryName: text('category_name').notNull(),
  budgetAmount: numeric('budget_amount', { precision: 20, scale: 2 }).notNull(),
  committedAmount: numeric('committed_amount', { precision: 20, scale: 2 }).notNull().default('0.00'),
  actualAmount: numeric('actual_amount', { precision: 20, scale: 2 }).notNull().default('0.00'),
  status: text('status').notNull().default('APPROVED'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const accountingEvents = pgTable('accounting_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  bookCode: text('book_code').notNull(),
  sourceModule: text('source_module').notNull(),
  sourceRecordId: text('source_record_id').notNull(),
  eventType: text('event_type').notNull(),
  periodCode: text('period_code').notNull(),
  postingDate: text('posting_date').notNull(),
  currency: text('currency').notNull().default('IDR'),
  exchangeRate: numeric('exchange_rate', { precision: 12, scale: 6 }).notNull().default('1.000000'),
  approvalStatus: text('approval_status').notNull().default('APPROVED'),
  postingStatus: text('posting_status').notNull().default('POSTED'),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .references(() => accountingEvents.id)
      .notNull(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    journalNumber: text('journal_number').notNull().unique(),
    bookCode: text('book_code').notNull(),
    periodCode: text('period_code').notNull(),
    postingDate: text('posting_date').notNull(),
    description: text('description').notNull(),
    totalDebit: numeric('total_debit', { precision: 20, scale: 2 }).notNull(),
    totalCredit: numeric('total_credit', { precision: 20, scale: 2 }).notNull(),
    isImmutable: boolean('is_immutable').notNull().default(true),
    reversedByEntryId: uuid('reversed_by_entry_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_journals_company_book').on(table.companyId, table.bookCode)]
);

export const journalLines = pgTable('journal_lines', {
  id: uuid('id').defaultRandom().primaryKey(),
  journalEntryId: uuid('journal_entry_id')
    .references(() => journalEntries.id)
    .notNull(),
  lineNumber: integer('line_number').notNull(),
  accountCode: text('account_code').notNull(),
  accountName: text('account_name').notNull(),
  costCenter: text('cost_center').notNull().default('CC-100'),
  debit: numeric('debit', { precision: 20, scale: 2 }).notNull().default('0.00'),
  credit: numeric('credit', { precision: 20, scale: 2 }).notNull().default('0.00'),
  memo: text('memo'),
});

export const approvalRequests = pgTable('approval_requests', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  transactionType: text('transaction_type').notNull(),
  sourceRecordId: text('source_record_id').notNull(),
  title: text('title').notNull(),
  amount: numeric('amount', { precision: 20, scale: 2 }).notNull(),
  requestedBy: text('requested_by').notNull(),
  requiredRole: text('required_role').notNull(),
  status: text('status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED
  reviewedBy: text('reviewed_by'),
  reviewNotes: text('review_notes'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const integrationLogs = pgTable('integration_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  adapter: text('adapter').notNull(), // GL | AP | PROCUREMENT | COST_ACCOUNTING | BUDGET | TAX
  direction: text('direction').notNull(),
  referenceNumber: text('reference_number').notNull(),
  status: text('status').notNull().default('SYNCED'),
  payloadSummary: text('payload_summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. AI INTELLIGENCE & FEATURE AVAILABILITY AUDIT SYSTEM (PART 14 & PART 20)
export const aiInsights = pgTable('ai_insights', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  module: text('module').notNull(),
  title: text('title').notNull(),
  whatSummary: text('what_summary').notNull(),
  soWhatImpact: text('so_what_impact').notNull(),
  whyCause: text('why_cause').notNull(),
  nowWhatAction: text('now_what_action').notNull(),
  evidenceJson: jsonb('evidence_json').notNull(),
  confidencePct: integer('confidence_pct').notNull(),
  modelUsed: text('model_used').notNull(),
  humanApprovalStatus: text('human_approval_status').notNull().default('PENDING_REVIEW'),
  feedbackNote: text('feedback_note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const fiscalPolicies = pgTable('fiscal_policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id')
    .references(() => companies.id)
    .notNull(),
  fiscalGroup: text('fiscal_group').notNull(), // GOL_1 | GOL_2 | GOL_3 | GOL_4 | BLDG_PERMANENT | BLDG_NON_PERM
  groupName: text('group_name').notNull(),
  usefulLifeYears: integer('useful_life_years').notNull(),
  straightLineRatePct: numeric('straight_line_rate_pct', { precision: 6, scale: 2 }).notNull(),
  decliningRatePct: numeric('declining_rate_pct', { precision: 6, scale: 2 }).notNull(),
  effectiveDate: text('effective_date').notNull().default('2026-01-01'),
  regulationRef: text('regulation_ref').notNull().default('UU HPP / PMK-72/2023'),
  version: text('version').notNull().default('2026.1'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const moduleRegistry = pgTable('module_registry', {
  id: uuid('id').defaultRandom().primaryKey(),
  moduleCode: text('module_code').notNull().unique(),
  moduleName: text('module_name').notNull(),
  layer: text('layer').notNull().default('BUSINESS_DOMAIN'), // BUSINESS_DOMAIN | CORE_ENGINE | INTELLIGENCE
  domain: text('domain').notNull(),
  description: text('description').notNull(),
  businessObjective: text('business_objective').notNull(),
  phaseNumber: integer('phase_number').notNull(),
  criticality: text('criticality').notNull().default('HIGH'), // CRITICAL | HIGH | MEDIUM | LOW
  moduleStatus: text('module_status').notNull().default('NOT_AUDITED'),
  owner: text('owner').notNull().default('Enterprise Architecture'),
  dependencies: text('dependencies').notNull().default('None'),
  evidenceJson: jsonb('evidence_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const submoduleRegistry = pgTable('submodule_registry', {
  id: uuid('id').defaultRandom().primaryKey(),
  submoduleCode: text('submodule_code').notNull().unique(),
  moduleCode: text('module_code').notNull(),
  submoduleName: text('submodule_name').notNull(),
  description: text('description').notNull(),
  phaseNumber: integer('phase_number').notNull(),
  criticality: text('criticality').notNull().default('MEDIUM'),
  dependencyStatus: text('dependency_status').notNull().default('READY'),
  overallStatus: text('overall_status').notNull().default('NOT_AUDITED'),
  evidenceReference: text('evidence_reference'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const phaseRegistry = pgTable('phase_registry', {
  id: uuid('id').defaultRandom().primaryKey(),
  phaseNumber: integer('phase_number').notNull().unique(),
  phaseCode: text('phase_code').notNull().default('PH-00'),
  phaseName: text('phase_name').notNull(),
  objective: text('objective').notNull(),
  phaseStatus: text('phase_status').notNull().default('IN_PROGRESS'),
  completionPercentage: numeric('completion_percentage', { precision: 5, scale: 2 })
    .notNull()
    .default('0.00'),
  totalModules: integer('total_modules').notNull().default(0),
  totalSubmodules: integer('total_submodules').notNull().default(0),
  totalFeatures: integer('total_features').notNull().default(0),
  activeFeatures: integer('active_features').notNull().default(0),
  verifiedFeatures: integer('verified_features').notNull().default(0),
  blockedFeatures: integer('blocked_features').notNull().default(0),
  failedFeatures: integer('failed_features').notNull().default(0),
  approvalStatus: text('approval_status').notNull().default('PENDING'),
  checklistJson: jsonb('checklist_json'),
  lastAuditDate: timestamp('last_audit_date').defaultNow(),
});

export const featureRegistry = pgTable('feature_registry', {
  id: uuid('id').defaultRandom().primaryKey(),
  featureCode: text('feature_code').notNull().unique(),
  moduleCode: text('module_code').notNull().default('DOM-01'),
  submoduleCode: text('submodule_code').notNull().default('SUB-01'),
  featureName: text('feature_name').notNull(),
  moduleName: text('module_name').notNull(),
  phaseNumber: integer('phase_number').notNull(),
  criticality: text('criticality').notNull().default('HIGH'),
  description: text('description').notNull(),
  uiStatus: text('ui_status').notNull().default('NOT_TESTED'),
  databaseStatus: text('database_status').notNull().default('NOT_TESTED'),
  migrationStatus: text('migration_status').notNull().default('NOT_TESTED'),
  apiStatus: text('api_status').notNull().default('NOT_TESTED'),
  businessLogicStatus: text('business_logic_status').notNull().default('NOT_TESTED'),
  calculationStatus: text('calculation_status').notNull().default('NOT_APPLICABLE'),
  validationStatus: text('validation_status').notNull().default('NOT_TESTED'),
  workflowStatus: text('workflow_status').notNull().default('NOT_APPLICABLE'),
  securityStatus: text('security_status').notNull().default('NOT_TESTED'),
  integrationStatus: text('integration_status').notNull().default('NOT_APPLICABLE'),
  reportingStatus: text('reporting_status').notNull().default('NOT_APPLICABLE'),
  testStatus: text('test_status').notNull().default('NOT_TESTED'),
  activationStatus: boolean('activation_status').notNull().default(false),
  documentationStatus: text('documentation_status').notNull().default('NOT_TESTED'),
  overallStatus: text('overall_status').notNull().default('NOT_AUDITED'),
  dependencies: text('dependencies').notNull().default('None'),
  implementationVersion: text('implementation_version').notNull().default('1.0.0'),
  responsibleRole: text('responsible_role').notNull().default('Controller'),
  evidenceReference: text('evidence_reference'),
  lastAuditDate: timestamp('last_audit_date').defaultNow(),
  lastTestDate: timestamp('last_test_date'),
  notes: text('notes'),
});

export const featureAuditHistory = pgTable('feature_audit_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  featureId: uuid('feature_id')
    .references(() => featureRegistry.id)
    .notNull(),
  auditDate: timestamp('audit_date').defaultNow().notNull(),
  previousStatus: text('previous_status').notNull(),
  newStatus: text('new_status').notNull(),
  findings: text('findings').notNull(),
  evidence: text('evidence').notNull(),
  auditorEmail: text('auditor_email').notNull(),
  actionTaken: text('action_taken').notNull(),
});

export const featureTestResults = pgTable('feature_test_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  featureCode: text('feature_code').notNull(),
  testType: text('test_type').notNull(), // UNIT | INTEGRATION | ACCOUNTING | SECURITY | REGRESSION | E2E
  testCase: text('test_case').notNull(),
  expectedResult: text('expected_result').notNull(),
  actualResult: text('actual_result').notNull(),
  testStatus: text('test_status').notNull().default('NOT_TESTED'), // PASS | FAIL | NOT_TESTED
  testerEmail: text('tester_email').notNull(),
  evidence: text('evidence').notNull(),
  testedAt: timestamp('tested_at').defaultNow().notNull(),
});

export const phaseGateResults = pgTable('phase_gate_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  phaseId: uuid('phase_id')
    .references(() => phaseRegistry.id)
    .notNull(),
  gateName: text('gate_name').notNull(),
  requirement: text('requirement').notNull(),
  result: text('result').notNull().default('NOT_TESTED'), // PASS | FAIL | NOT_TESTED
  evidence: text('evidence').notNull(),
  blocker: text('blocker'),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at'),
});

// 8. UNIVERSAL ENTERPRISE SYNTHETIC DATA GENERATOR & SIMULATION ENGINE
export const syntheticDatasets = pgTable(
  'synthetic_datasets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    datasetCode: text('dataset_code').notNull().unique(),
    name: text('name').notNull(),
    industryDomain: text('industry_domain').notNull().default('ENTERPRISE_MIXED'),
    moduleScope: text('module_scope').notNull().default('FULL_SUITE'),
    scenario: text('scenario').notNull().default('BASE_CASE'),
    seed: integer('seed').notNull().default(202601),
    targetRecords: integer('target_records').notNull().default(1000),
    generatedRecords: integer('generated_records').notNull().default(0),
    dateStart: text('date_start').notNull().default('2025-01-01'),
    dateEnd: text('date_end').notNull().default('2026-12-31'),
    frequency: text('frequency').notNull().default('MONTHLY'),
    organizationId: uuid('organization_id').references(() => organizations.id),
    holdingCompanyId: uuid('holding_company_id'),
    scenarioParamsJson: jsonb('scenario_params_json').notNull(),
    statsJson: jsonb('stats_json').notNull(),
    validationJson: jsonb('validation_json'),
    status: text('status').notNull().default('DRAFT'), // DRAFT | RUNNING | PAUSED | ACTIVE | CANCELLED | FAILED
    version: integer('version').notNull().default(1),
    isSynthetic: boolean('is_synthetic').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_synthetic_datasets_org').on(table.organizationId)]
);

export const syntheticGenerationRuns = pgTable(
  'synthetic_generation_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    datasetId: uuid('dataset_id')
      .references(() => syntheticDatasets.id)
      .notNull(),
    runType: text('run_type').notNull().default('GENERATE'), // GENERATE | REGENERATE | APPEND | IMPORT | BENCHMARK
    seed: integer('seed').notNull(),
    scenario: text('scenario').notNull(),
    targetRecords: integer('target_records').notNull(),
    processedRecords: integer('processed_records').notNull().default(0),
    progressPct: numeric('progress_pct', { precision: 6, scale: 2 }).notNull().default('0.00'),
    recordsPerSec: numeric('records_per_sec', { precision: 12, scale: 2 }).notNull().default('0.00'),
    durationMs: integer('duration_ms').notNull().default(0),
    peakMemoryMb: numeric('peak_memory_mb', { precision: 10, scale: 2 }).notNull().default('0.00'),
    status: text('status').notNull().default('QUEUED'), // QUEUED | RUNNING | PAUSED | COMPLETED | CANCELLED | FAILED
    checkpointJson: jsonb('checkpoint_json'),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('idx_synthetic_runs_dataset').on(table.datasetId)]
);

export const syntheticValidationReports = pgTable('synthetic_validation_reports', {
  id: uuid('id').defaultRandom().primaryKey(),
  datasetId: uuid('dataset_id')
    .references(() => syntheticDatasets.id)
    .notNull(),
  overallPassed: boolean('overall_passed').notNull().default(false),
  structuralPassed: boolean('structural_passed').notNull().default(false),
  statisticalPassed: boolean('statistical_passed').notNull().default(false),
  businessLogicPassed: boolean('business_logic_passed').notNull().default(false),
  temporalPassed: boolean('temporal_passed').notNull().default(false),
  dashboardSyncPassed: boolean('dashboard_sync_passed').notNull().default(false),
  checksJson: jsonb('checks_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. DOCUMENT INTELLIGENCE & ASSET INSURANCE / WARRANTY POLICIES
export const assetDocuments = pgTable(
  'asset_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    assetId: uuid('asset_id').references(() => assets.id),
    leaseId: uuid('lease_id').references(() => leaseContracts.id),
    documentType: text('document_type').notNull(), // INVOICE | PURCHASE_ORDER | ACQUISITION_DOC | LEASE_AGREEMENT | INSURANCE_POLICY | MAINTENANCE_REPORT | ASSET_CERTIFICATE
    documentNumber: text('document_number'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull().default('text/plain'),
    summary: text('summary'),
    extractedFieldsJson: jsonb('extracted_fields_json').notNull(),
    validationFlagsJson: jsonb('validation_flags_json').notNull(),
    confidencePct: integer('confidence_pct').notNull().default(85),
    reviewStatus: text('review_status').notNull().default('PENDING_REVIEW'), // PENDING_REVIEW | VERIFIED | REJECTED
    linkedEntityType: text('linked_entity_type'),
    linkedEntityId: text('linked_entity_id'),
    uploadedBy: text('uploaded_by').notNull(),
    reviewedBy: text('reviewed_by'),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_asset_documents_company').on(table.companyId)]
);

export const assetInsurances = pgTable(
  'asset_insurances',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .references(() => companies.id)
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id)
      .notNull(),
    policyNumber: text('policy_number').notNull(),
    providerName: text('provider_name').notNull(),
    coverageType: text('coverage_type').notNull().default('ALL_RISK'), // ALL_RISK | WARRANTY | LIABILITY | MACHINERY_BREAKDOWN
    insuredValue: numeric('insured_value', { precision: 20, scale: 2 }).notNull(),
    premiumAmount: numeric('premium_amount', { precision: 20, scale: 2 }).notNull().default('0.00'),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | EXPIRING_SOON | EXPIRED
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_asset_insurances_asset').on(table.assetId)]
);

// RELATIONS
export const journalEntriesRelations = relations(journalEntries, ({ many }) => ({
  lines: many(journalLines),
}));

export const journalLinesRelations = relations(journalLines, ({ one }) => ({
  entry: one(journalEntries, {
    fields: [journalLines.journalEntryId],
    references: [journalEntries.id],
  }),
}));

export const assetsRelations = relations(assets, ({ many, one }) => ({
  category: one(assetCategories, {
    fields: [assets.categoryId],
    references: [assetCategories.id],
  }),
  books: many(assetBooks),
  components: many(assetComponents),
}));

export const assetBooksRelations = relations(assetBooks, ({ one }) => ({
  asset: one(assets, {
    fields: [assetBooks.assetId],
    references: [assets.id],
  }),
}));

export const leaseContractsRelations = relations(leaseContracts, ({ many }) => ({
  schedules: many(leaseAmortizationSchedules),
  modifications: many(leaseModifications),
}));

export const leaseAmortizationRelations = relations(leaseAmortizationSchedules, ({ one }) => ({
  lease: one(leaseContracts, {
    fields: [leaseAmortizationSchedules.leaseId],
    references: [leaseContracts.id],
  }),
}));
