import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  accountingBooks,
  accountingEvents,
  accountingPeriods,
  accountingPolicies,
  aiInsights,
  approvalRequests,
  assetAcquisitions,
  assetBooks,
  assetCategories,
  assetComponents,
  assetDocuments,
  assetInsurances,
  assets,
  assetTransfers,
  auditLogs,
  capexBudgets,
  cipProjects,
  companies,
  companyMemberships,
  departments,
  depreciationRuns,
  depreciationSchedules,
  disposalTransactions,
  featureRegistry,
  fiscalPolicies,
  impairmentRevaluations,
  insurancePolicies,
  integrationLogs,
  journalEntries,
  journalLines,
  leaseAmortizationSchedules,
  leaseContracts,
  leaseModifications,
  maintenanceWorkOrders,
  organizations,
  phaseGateResults,
  phaseRegistry,
  physicalVerifications,
  users,
} from './src/db/schema.ts';
import {
  enforcePermission,
  invalidateCachedWorkspaceUser,
  requireAuth,
  verifyCompanyAccess,
} from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';
import { ensureWorkspaceInitialized, resetWorkspaceToBlank } from './src/services/seed-service.ts';
import {
  calculateDisposal,
  calculateImpairment,
  calculateLeaseMeasurement,
  calculatePeriodDepreciation,
  round2,
  runStandardAccountingTests,
} from './src/services/accounting-engine.ts';
import { postBalancedJournalEvent } from './src/services/journal-engine.ts';
import {
  askGroundedFinanceCopilot,
  extractIntelligentDocument,
  extractLeaseTermsFromText,
  generateGroundedFinancialInsight,
} from './src/services/gemini-analyst.ts';
import {
  analyzePredictiveMaintenanceAndReplacement,
  buildDigitalAssetTwin,
  runDataQualityAudit,
  runFinancialScenarioSimulation,
} from './src/services/enterprise-intelligence.ts';
import {
  ALL_PERMISSIONS,
  checkApprovalAuthority,
  getRoleDefinition,
  normalizeRole,
  ROLE_MATRIX,
} from './src/services/rbac-engine.ts';
import {
  deleteIndustrySimulation,
  getIndustrySimulationCatalog,
  runIndustrySimulation,
} from './src/services/simulation-service.ts';
import type { IndustryCode } from './src/services/simulation-service.ts';
import { scanRepositoryIntelligence } from './src/services/uwsae/repo-intelligence.ts';
import {
  executeUwsaeAudit,
  getUwsaeExecutionControl,
  loadAuditHistory,
  rerunFailedFromPreviousRun,
  runUwsaeSelfAudit,
  setUwsaeExecutionControl,
} from './src/services/uwsae/audit-orchestrator.ts';
import type { AuditDimensionId, AuditEnvironment, ClientWebVitalsTelemetry } from './src/services/uwsae/types.ts';
import {
  approvePhaseGate,
  ensureDefaultFiscalPoliciesSeeded,
  getDevelopmentControlDashboardData,
  syncDevelopmentControlFromCodebase,
  toggleFeatureActivation,
} from './src/services/dev-control-engine.ts';
import {
  controlSyntheticJob,
  deleteSyntheticDataset,
  getLiveJobControlState,
  getSyntheticOverview,
  importSyntheticRecords,
  resetAllSyntheticData,
  startOrResumeSyntheticGeneration,
  streamSyntheticExport,
} from './src/services/synthetic/generator-engine.ts';
import { SCENARIO_PRESETS } from './src/services/synthetic/scenario-engine.ts';
import { validateSyntheticDataset } from './src/services/synthetic/validation-engine.ts';
import { runSyntheticAcceptanceSuite } from './src/services/synthetic/test-suite.ts';
import {
  syntheticDatasets,
  syntheticGenerationRuns,
} from './src/db/schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '5mb' }));

// Public Health Check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'valora-ledger-enterprise' });
});

// Helper to resolve authorized company IDs (single company or consolidated holding view)
async function resolveScopedCompanies(
  userId: string,
  companyIdParam: string | undefined,
  consolidated: boolean
): Promise<{ companyIds: string[]; primaryCompany: typeof companies.$inferSelect; role: string }> {
  const memberships = await db
    .select()
    .from(companyMemberships)
    .where(eq(companyMemberships.userId, userId));

  if (!memberships.length) {
    throw new Error('NO_COMPANY_MEMBERSHIP');
  }

  if (companyIdParam && !z.string().uuid().safeParse(companyIdParam).success) {
    const err = new Error('INVALID_COMPANY_UUID');
    (err as any).status = 400;
    throw err;
  }

  const targetCompanyId = companyIdParam || memberships[0].companyId;
  const access = await verifyCompanyAccess(userId, targetCompanyId);
  if (!access.allowed || !access.company) {
    const err = new Error('FORBIDDEN_COMPANY_ACCESS');
    (err as any).status = 403;
    throw err;
  }

  if (consolidated && access.company.isHolding) {
    const allGroupCompanies = await db
      .select()
      .from(companies)
      .where(eq(companies.organizationId, access.company.organizationId));
    const authorizedIds: string[] = [];
    for (const c of allGroupCompanies) {
      const check = await verifyCompanyAccess(userId, c.id);
      if (check.allowed) authorizedIds.push(c.id);
    }
    return { companyIds: authorizedIds, primaryCompany: access.company, role: access.role };
  }

  return { companyIds: [access.company.id], primaryCompany: access.company, role: access.role };
}

async function assertAccountingPeriodOpen(companyId: string, periodCode: string): Promise<void> {
  const periodRows = await db
    .select()
    .from(accountingPeriods)
    .where(and(eq(accountingPeriods.companyId, companyId), eq(accountingPeriods.periodCode, periodCode)))
    .limit(1);
  if (periodRows[0]?.status === 'LOCKED') {
    const err = new Error(`Accounting period ${periodCode} is LOCKED. Posting blocked.`);
    (err as any).status = 409;
    throw err;
  }
}

// 1. Workspace Bootstrap
app.get('/api/workspace/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    await ensureWorkspaceInitialized(user.id, user.email);

    const memberships = await db
      .select()
      .from(companyMemberships)
      .where(eq(companyMemberships.userId, user.id));

    const companyIds = memberships.map((m) => m.companyId);
    const accessibleCompanies = companyIds.length
      ? await db.select().from(companies).where(inArray(companies.id, companyIds))
      : [];

    const orgList = await db.select().from(organizations);
    const allBooks = companyIds.length
      ? await db.select().from(accountingBooks).where(inArray(accountingBooks.companyId, companyIds))
      : [];
    const allPeriods = companyIds.length
      ? await db.select().from(accountingPeriods).where(inArray(accountingPeriods.companyId, companyIds))
      : [];
    const allCategories = companyIds.length
      ? await db.select().from(assetCategories).where(inArray(assetCategories.companyId, companyIds))
      : [];
    const allPolicies = companyIds.length
      ? await db.select().from(accountingPolicies).where(inArray(accountingPolicies.companyId, companyIds))
      : [];
    const allDepartments = companyIds.length
      ? await db.select().from(departments).where(inArray(departments.companyId, companyIds))
      : [];

    res.json({
      user,
      organizations: orgList,
      companies: accessibleCompanies,
      memberships,
      books: allBooks,
      periods: allPeriods,
      categories: allCategories,
      policies: allPolicies,
      departments: allDepartments,
    });
  } catch (error: any) {
    console.error('Bootstrap failed:', error);
    res.status(500).json({ error: 'Failed to load enterprise workspace.' });
  }
});

// 2. Organization — Create Subsidiary Company
app.post('/api/organizations/companies', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      organizationId: z.string().uuid(),
      parentCompanyId: z.string().uuid().optional(),
      code: z.string().min(2).max(20),
      name: z.string().min(3),
      legalName: z.string().min(3),
      taxId: z.string().min(5),
      functionalCurrency: z.string().default('IDR'),
      capitalizationThreshold: z.number().nonnegative().default(5000000),
    });
    const parsed = schema.parse(req.body);
    const user = req.dbUser!;

    if (!enforcePermission(user.role, 'ORG_ADMIN', res)) return;

    if (parsed.parentCompanyId) {
      const parentAccess = await verifyCompanyAccess(user.id, parsed.parentCompanyId);
      if (!parentAccess.allowed || parentAccess.company?.organizationId !== parsed.organizationId) {
        return res.status(403).json({ error: 'Forbidden: unauthorized parent company or organization.' });
      }
    } else {
      const userMemberships = await db
        .select({ companyId: companyMemberships.companyId })
        .from(companyMemberships)
        .where(eq(companyMemberships.userId, user.id));
      const userCompIds = userMemberships.map((m) => m.companyId);
      const orgMatch = userCompIds.length
        ? await db
            .select()
            .from(companies)
            .where(and(eq(companies.organizationId, parsed.organizationId), inArray(companies.id, userCompIds)))
            .limit(1)
        : [];
      if (!orgMatch[0]) {
        return res.status(403).json({ error: 'Forbidden: unauthorized organization.' });
      }
    }

    const result = await db.transaction(async (tx) => {
      const [newCompany] = await tx
        .insert(companies)
        .values({
          organizationId: parsed.organizationId,
          parentCompanyId: parsed.parentCompanyId || null,
          code: parsed.code.toUpperCase(),
          name: parsed.name,
          legalName: parsed.legalName,
          taxId: parsed.taxId,
          functionalCurrency: parsed.functionalCurrency,
          reportingCurrency: parsed.functionalCurrency,
          capitalizationThreshold: parsed.capitalizationThreshold.toFixed(2),
          isHolding: false,
        })
        .returning();

      await tx.insert(companyMemberships).values({
        userId: user.id,
        companyId: newCompany.id,
        role: 'COMPANY_ADMIN',
        department: 'Finance',
        branch: 'HQ',
      });

      await tx.insert(accountingBooks).values([
        { companyId: newCompany.id, bookCode: 'PSAK', bookName: 'PSAK Commercial Ledger', standard: 'PSAK 16 / PSAK 116', isPrimary: true },
        { companyId: newCompany.id, bookCode: 'IFRS', bookName: 'IFRS Consolidated Ledger', standard: 'IAS 16 / IFRS 16', isPrimary: false },
        { companyId: newCompany.id, bookCode: 'FISCAL', bookName: 'Tax Fiscal Book', standard: 'UU PPh', isPrimary: false },
      ]);

      await tx.insert(accountingPeriods).values([
        { companyId: newCompany.id, periodCode: '2026-12', fiscalYear: 2026, periodMonth: 12, startDate: '2026-12-01', endDate: '2026-12-31', status: 'OPEN' },
      ]);

      await tx.insert(assetCategories).values([
        { companyId: newCompany.id, code: 'MACH', name: 'Production Machinery', defaultUsefulLifeMonths: 60, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '10.0000' },
        { companyId: newCompany.id, code: 'IT-EQ', name: 'IT & Equipment', defaultUsefulLifeMonths: 48, defaultMethod: 'DOUBLE_DECLINING', defaultResidualPct: '5.0000' },
      ]);

      await tx.insert(auditLogs).values({
        userId: user.id,
        userEmail: user.email,
        companyId: newCompany.id,
        action: 'COMPANY_CREATED',
        entity: 'companies',
        recordId: newCompany.id,
        afterValue: newCompany,
        reason: 'New subsidiary legal entity registered',
      });

      return newCompany;
    });

    res.status(201).json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to register company.' });
  }
});

// 2b. Reset Workspace to Blank State (No Template / No Dummy Data)
app.post('/api/workspace/reset-blank', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!enforcePermission(req.dbUser!.role, 'ORG_ADMIN', res)) return;
    const schema = z.object({
      organizationName: z.string().min(2).optional(),
      companyCode: z.string().min(2).max(20).optional(),
      companyName: z.string().min(2).optional(),
      legalName: z.string().min(2).optional(),
      taxId: z.string().min(3).optional(),
      functionalCurrency: z.string().min(3).max(6).optional(),
      capitalizationThreshold: z.number().nonnegative().optional(),
    });
    const parsed = schema.parse(req.body || {});
    const created = await resetWorkspaceToBlank(req.dbUser!.id, req.dbUser!.email, parsed);
    await ensureDefaultFiscalPoliciesSeeded();
    res.json({ status: 'RESET_COMPLETE', ...created });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to reset workspace.' });
  }
});

// 2c. Update Company Profile
app.patch('/api/organizations/companies/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const companyId = String(req.params.id);
    const access = await verifyCompanyAccess(req.dbUser!.id, companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ORG_ADMIN', res)) return;

    const schema = z.object({
      code: z.string().min(2).max(20).optional(),
      name: z.string().min(2).optional(),
      legalName: z.string().min(2).optional(),
      taxId: z.string().min(3).optional(),
      functionalCurrency: z.string().min(3).max(6).optional(),
      capitalizationThreshold: z.number().nonnegative().optional(),
    });
    const parsed = schema.parse(req.body || {});

    const [updated] = await db
      .update(companies)
      .set({
        ...(parsed.code ? { code: parsed.code.toUpperCase() } : {}),
        ...(parsed.name ? { name: parsed.name } : {}),
        ...(parsed.legalName ? { legalName: parsed.legalName } : {}),
        ...(parsed.taxId ? { taxId: parsed.taxId } : {}),
        ...(parsed.functionalCurrency
          ? { functionalCurrency: parsed.functionalCurrency, reportingCurrency: parsed.functionalCurrency }
          : {}),
        ...(parsed.capitalizationThreshold !== undefined
          ? { capitalizationThreshold: parsed.capitalizationThreshold.toFixed(2) }
          : {}),
      })
      .where(eq(companies.id, companyId))
      .returning();

    res.json(updated);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to update company profile.' });
  }
});

// 2d. Create Department / Cost Center
app.post('/api/organizations/departments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      code: z.string().min(2).max(24),
      name: z.string().min(2),
      costCenter: z.string().min(2),
      profitCenter: z.string().min(2),
      branchName: z.string().min(2),
      locationName: z.string().min(2),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ORG_ADMIN', res)) return;

    const [created] = await db
      .insert(departments)
      .values({
        companyId: parsed.companyId,
        code: parsed.code.toUpperCase(),
        name: parsed.name,
        costCenter: parsed.costCenter,
        profitCenter: parsed.profitCenter,
        branchName: parsed.branchName,
        locationName: parsed.locationName,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to create department.' });
  }
});

// 2e. Create Asset Category
app.post('/api/organizations/categories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      code: z.string().min(2).max(20),
      name: z.string().min(2),
      defaultUsefulLifeMonths: z.number().int().positive(),
      defaultMethod: z.enum([
        'STRAIGHT_LINE',
        'DECLINING_BALANCE',
        'DOUBLE_DECLINING',
        'UNITS_OF_PRODUCTION',
        'COMPONENT_BASED',
      ]),
      defaultResidualPct: z.number().min(0).max(90).default(10),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ORG_ADMIN', res)) return;

    const [created] = await db
      .insert(assetCategories)
      .values({
        companyId: parsed.companyId,
        code: parsed.code.toUpperCase(),
        name: parsed.name,
        defaultUsefulLifeMonths: parsed.defaultUsefulLifeMonths,
        defaultMethod: parsed.defaultMethod,
        defaultResidualPct: parsed.defaultResidualPct.toFixed(4),
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to create asset category.' });
  }
});

// 2f. Create Accounting Period
app.post('/api/periods', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      periodCode: z.string().regex(/^\d{4}-\d{2}$/),
      fiscalYear: z.number().int().min(2000).max(2100),
      periodMonth: z.number().int().min(1).max(12),
      startDate: z.string().min(8),
      endDate: z.string().min(8),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'PERIOD_LOCK', res)) return;

    const [created] = await db
      .insert(accountingPeriods)
      .values({
        companyId: parsed.companyId,
        periodCode: parsed.periodCode,
        fiscalYear: parsed.fiscalYear,
        periodMonth: parsed.periodMonth,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        status: 'OPEN',
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to create period.' });
  }
});

// Toggle Accounting Period Lock
app.post('/api/periods/:id/toggle-lock', requireAuth, async (req: AuthRequest, res) => {
  try {
    const periodId = String(req.params.id);
    const periodRows = await db
      .select()
      .from(accountingPeriods)
      .where(eq(accountingPeriods.id, periodId))
      .limit(1);
    if (!periodRows[0]) return res.status(404).json({ error: 'Period not found' });

    const access = await verifyCompanyAccess(req.dbUser!.id, periodRows[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'PERIOD_LOCK', res)) return;

    const nextStatus = periodRows[0].status === 'LOCKED' ? 'OPEN' : 'LOCKED';
    const [updated] = await db
      .update(accountingPeriods)
      .set({
        status: nextStatus,
        lockedAt: nextStatus === 'LOCKED' ? new Date() : null,
        lockedBy: nextStatus === 'LOCKED' ? req.dbUser!.email : null,
      })
      .where(eq(accountingPeriods.id, periodId))
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      companyId: updated.companyId,
      action: `PERIOD_${nextStatus}`,
      entity: 'accounting_periods',
      recordId: updated.id,
      beforeValue: { status: periodRows[0].status },
      afterValue: { status: nextStatus },
      reason: `Accounting period ${updated.periodCode} toggled to ${nextStatus}`,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update accounting period.' });
  }
});

// 3. Executive, Lease, Operations & CAPEX Dashboard Metrics
app.get('/api/dashboard/summary', requireAuth, async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const consolidated = req.query.consolidated === 'true';
    const scope = await resolveScopedCompanies(req.dbUser!.id, companyId, consolidated);

    const [
      scopedCompanies,
      assetRows,
      assetBookRows,
      leaseRows,
      leaseSchedRows,
      capexRows,
      maintRows,
      cipRows,
      verifRows,
      catRows,
      compRows,
      impRows,
      journalRows,
    ] = await Promise.all([
      db.select().from(companies).where(inArray(companies.id, scope.companyIds)),
      db.select().from(assets).where(inArray(assets.companyId, scope.companyIds)),
      db.select().from(assetBooks).where(inArray(assetBooks.companyId, scope.companyIds)),
      db.select().from(leaseContracts).where(inArray(leaseContracts.companyId, scope.companyIds)),
      db.select().from(leaseAmortizationSchedules).where(inArray(leaseAmortizationSchedules.companyId, scope.companyIds)),
      db.select().from(capexBudgets).where(inArray(capexBudgets.companyId, scope.companyIds)),
      db.select().from(maintenanceWorkOrders).where(inArray(maintenanceWorkOrders.companyId, scope.companyIds)),
      db.select().from(cipProjects).where(inArray(cipProjects.companyId, scope.companyIds)),
      db.select().from(physicalVerifications).where(inArray(physicalVerifications.companyId, scope.companyIds)),
      db.select().from(assetCategories).where(inArray(assetCategories.companyId, scope.companyIds)),
      db.select().from(assetComponents).where(inArray(assetComponents.companyId, scope.companyIds)),
      db.select().from(impairmentRevaluations).where(inArray(impairmentRevaluations.companyId, scope.companyIds)),
      db.select().from(journalEntries).where(inArray(journalEntries.companyId, scope.companyIds)),
    ]);

    const totalAcquisitionCost = round2(
      assetRows.reduce((s, a) => s + parseFloat(a.acquisitionCost), 0)
    );
    const psakBooks = assetBookRows.filter((b) => b.bookCode === 'PSAK');
    const ifrsBooks = assetBookRows.filter((b) => b.bookCode === 'IFRS');
    const fiscalBooks = assetBookRows.filter((b) => b.bookCode === 'FISCAL');

    const psakNbv = round2(psakBooks.reduce((s, b) => s + parseFloat(b.netBookValue), 0));
    const psakAccumDepr = round2(
      psakBooks.reduce((s, b) => s + parseFloat(b.accumulatedDepreciation), 0)
    );
    const psakImpairment = round2(
      psakBooks.reduce((s, b) => s + parseFloat(b.accumulatedImpairment), 0)
    );
    const psakRevalReserve = round2(
      psakBooks.reduce((s, b) => s + parseFloat(b.revaluationReserve), 0)
    );
    const ifrsNbv = round2(ifrsBooks.reduce((s, b) => s + parseFloat(b.netBookValue), 0));
    const fiscalNbv = round2(fiscalBooks.reduce((s, b) => s + parseFloat(b.netBookValue), 0));

    const currentMonthlyDepr = round2(
      psakBooks.reduce((s, b) => {
        const calc = calculatePeriodDepreciation({
          cost: parseFloat(b.costBasis),
          residualValue: parseFloat(b.residualValue),
          usefulLifeMonths: b.usefulLifeMonths,
          method: b.depreciationMethod,
          accumulatedDepreciation: parseFloat(b.accumulatedDepreciation),
          accumulatedImpairment: parseFloat(b.accumulatedImpairment),
        });
        return s + calc.monthlyDepreciation;
      }, 0)
    );

    const activeLeases = leaseRows.filter((l) => l.status !== 'TERMINATED');
    const totalRouAsset = round2(
      activeLeases.reduce((s, l) => s + parseFloat(l.rouCarryingAmount), 0)
    );
    const totalLeaseLiability = round2(
      activeLeases.reduce((s, l) => s + parseFloat(l.outstandingLiability), 0)
    );
    const currentLeaseLiability = round2(
      activeLeases.reduce((s, l) => s + parseFloat(l.currentLiability), 0)
    );
    const nonCurrentLeaseLiability = round2(
      activeLeases.reduce((s, l) => s + parseFloat(l.nonCurrentLiability), 0)
    );

    const totalCapexBudget = round2(
      capexRows.reduce((s, c) => s + parseFloat(c.budgetAmount), 0)
    );
    const totalCapexCommitted = round2(
      capexRows.reduce((s, c) => s + parseFloat(c.committedAmount), 0)
    );
    const totalCapexActual = round2(
      capexRows.reduce((s, c) => s + parseFloat(c.actualAmount), 0)
    );

    const totalMaintenanceCost = round2(
      maintRows.reduce((s, m) => s + parseFloat(m.totalCost), 0)
    );
    const totalDowntimeHours = round2(
      maintRows.reduce((s, m) => s + parseFloat(m.downtimeHours), 0)
    );
    const cipTotalSpend = round2(
      cipRows.reduce(
        (s, p) =>
          s +
          parseFloat(p.materialCost) +
          parseFloat(p.laborCost) +
          parseFloat(p.contractorCost) +
          parseFloat(p.overheadCost),
        0
      )
    );

    // Category Portfolio Distribution
    const catMap = new Map(catRows.map((c) => [c.id, c.name]));
    const companyMap = new Map(scopedCompanies.map((c) => [c.id, c]));
    const categoryTotals: Record<string, number> = {};
    for (const a of assetRows) {
      const catName = catMap.get(a.categoryId) || 'Unclassified';
      categoryTotals[catName] = round2(
        (categoryTotals[catName] || 0) + parseFloat(a.acquisitionCost)
      );
    }

    // Condition & Status breakdown
    const conditionBreakdown: Record<string, number> = {};
    const statusBreakdown: Record<string, number> = {};
    const methodTotals: Record<string, { method: string; count: number; grossCost: number; psakNbv: number }> = {};
    const heatmapCells: Record<string, { condition: string; status: string; count: number; value: number }> = {};

    const assetAnalytics = assetRows.map((a) => {
      conditionBreakdown[a.condition] = (conditionBreakdown[a.condition] || 0) + 1;
      statusBreakdown[a.status] = (statusBreakdown[a.status] || 0) + 1;

      const psak = psakBooks.find((b) => b.assetId === a.id);
      const ifrs = ifrsBooks.find((b) => b.assetId === a.id);
      const fiscal = fiscalBooks.find((b) => b.assetId === a.id);
      const cost = parseFloat(a.acquisitionCost);
      const pNbv = psak ? parseFloat(psak.netBookValue) : cost;
      const iNbv = ifrs ? parseFloat(ifrs.netBookValue) : cost;
      const fNbv = fiscal ? parseFloat(fiscal.netBookValue) : cost;
      const accum = psak ? parseFloat(psak.accumulatedDepreciation) : 0;

      const deprCalc = psak
        ? calculatePeriodDepreciation({
            cost: parseFloat(psak.costBasis),
            residualValue: parseFloat(psak.residualValue),
            usefulLifeMonths: psak.usefulLifeMonths,
            method: psak.depreciationMethod,
            accumulatedDepreciation: accum,
            accumulatedImpairment: parseFloat(psak.accumulatedImpairment),
          })
        : { monthlyDepreciation: 0 };

      const depreciableSpan = Math.max(1, cost - parseFloat(a.residualValue || '0'));
      const remainingLifePct =
        a.status === 'DISPOSED'
          ? 0
          : round2(Math.max(0, Math.min(100, ((pNbv - parseFloat(a.residualValue || '0')) / depreciableSpan) * 100)));
      const remainingLifeMonths =
        deprCalc.monthlyDepreciation > 0
          ? Math.min(a.usefulLifeMonths, Math.round((pNbv - parseFloat(a.residualValue || '0')) / deprCalc.monthlyDepreciation))
          : 0;

      const compCount = compRows.filter((cm) => cm.assetId === a.id).length;
      const assetMaintCost = round2(
        maintRows
          .filter((m) => m.assetId === a.id)
          .reduce((s, m) => s + parseFloat(m.totalCost), 0)
      );

      if (!methodTotals[a.depreciationMethod]) {
        methodTotals[a.depreciationMethod] = {
          method: a.depreciationMethod,
          count: 0,
          grossCost: 0,
          psakNbv: 0,
        };
      }
      methodTotals[a.depreciationMethod].count += 1;
      methodTotals[a.depreciationMethod].grossCost = round2(
        methodTotals[a.depreciationMethod].grossCost + cost
      );
      methodTotals[a.depreciationMethod].psakNbv = round2(
        methodTotals[a.depreciationMethod].psakNbv + pNbv
      );

      const hmKey = `${a.condition}::${a.status}`;
      if (!heatmapCells[hmKey]) {
        heatmapCells[hmKey] = { condition: a.condition, status: a.status, count: 0, value: 0 };
      }
      heatmapCells[hmKey].count += 1;
      heatmapCells[hmKey].value = round2(heatmapCells[hmKey].value + cost);

      const comp = companyMap.get(a.companyId);
      return {
        id: a.id,
        assetCode: a.assetCode,
        assetName: a.assetName,
        companyId: a.companyId,
        companyCode: comp?.code || '',
        companyName: comp?.name || '',
        categoryName: catMap.get(a.categoryId) || 'Unclassified',
        branch: a.branch,
        department: a.department,
        method: a.depreciationMethod,
        status: a.status,
        condition: a.condition,
        acquisitionDate: a.acquisitionDate,
        acquisitionCost: cost,
        psakNbv: pNbv,
        ifrsNbv: iNbv,
        fiscalNbv: fNbv,
        accumulatedDepreciation: accum,
        utilizationPct: parseFloat(a.utilizationPct || '0'),
        usefulLifeMonths: a.usefulLifeMonths,
        remainingLifeMonths,
        remainingLifePct,
        monthlyDepreciation: deprCalc.monthlyDepreciation,
        componentCount: compCount,
        maintenanceCost: assetMaintCost,
      };
    });

    // Entity / Subsidiary Breakdown
    const entityBreakdown = scopedCompanies.map((c) => {
      const cAssets = assetAnalytics.filter((a) => a.companyId === c.id);
      const cLeases = activeLeases.filter((l) => l.companyId === c.id);
      const cCapex = capexRows.filter((cp) => cp.companyId === c.id);
      return {
        companyId: c.id,
        companyCode: c.code,
        companyName: c.name,
        isHolding: c.isHolding,
        assetCount: cAssets.length,
        grossCost: round2(cAssets.reduce((s, a) => s + a.acquisitionCost, 0)),
        psakNbv: round2(cAssets.reduce((s, a) => s + a.psakNbv, 0)),
        ifrsNbv: round2(cAssets.reduce((s, a) => s + a.ifrsNbv, 0)),
        fiscalNbv: round2(cAssets.reduce((s, a) => s + a.fiscalNbv, 0)),
        leaseLiability: round2(cLeases.reduce((s, l) => s + parseFloat(l.outstandingLiability), 0)),
        rouAsset: round2(cLeases.reduce((s, l) => s + parseFloat(l.rouCarryingAmount), 0)),
        capexBudget: round2(cCapex.reduce((s, cp) => s + parseFloat(cp.budgetAmount), 0)),
        capexActual: round2(cCapex.reduce((s, cp) => s + parseFloat(cp.actualAmount), 0)),
        maintenanceCost: round2(cAssets.reduce((s, a) => s + a.maintenanceCost, 0)),
      };
    });

    // Contractual Lease Timeline aggregated by YYYY-MM (sorted chronologically, next 18 periods)
    const leasePeriodMap = new Map<
      string,
      {
        period: string;
        leasePayment: number;
        interestExpense: number;
        principalReduction: number;
        closingLiability: number;
        rouDepreciation: number;
        closingRouAsset: number;
      }
    >();
    for (const s of leaseSchedRows) {
      const pKey = s.periodDate.slice(0, 7);
      const curr = leasePeriodMap.get(pKey) || {
        period: pKey,
        leasePayment: 0,
        interestExpense: 0,
        principalReduction: 0,
        closingLiability: 0,
        rouDepreciation: 0,
        closingRouAsset: 0,
      };
      curr.leasePayment = round2(curr.leasePayment + parseFloat(s.leasePayment));
      curr.interestExpense = round2(curr.interestExpense + parseFloat(s.interestExpense));
      curr.principalReduction = round2(curr.principalReduction + parseFloat(s.principalReduction));
      curr.closingLiability = round2(curr.closingLiability + parseFloat(s.closingLiability));
      curr.rouDepreciation = round2(curr.rouDepreciation + parseFloat(s.rouDepreciation));
      curr.closingRouAsset = round2(curr.closingRouAsset + parseFloat(s.closingRouAsset));
      leasePeriodMap.set(pKey, curr);
    }
    const leaseTimeline = Array.from(leasePeriodMap.values())
      .sort((a, b) => a.period.localeCompare(b.period))
      .slice(0, 18);

    // 12-Period Asset Book Depreciation Projection (PSAK vs IFRS vs Fiscal forward run-off)
    const activeAssetIdSet = new Set(
      assetRows
        .filter((a) => !['DISPOSED', 'HELD_FOR_SALE', 'DRAFT'].includes(a.status))
        .map((a) => a.id)
    );
    const simState = {
      PSAK: psakBooks
        .filter((b) => activeAssetIdSet.has(b.assetId))
        .map((b) => ({
          cost: parseFloat(b.costBasis),
          res: parseFloat(b.residualValue),
          life: b.usefulLifeMonths,
          method: b.depreciationMethod,
          accum: parseFloat(b.accumulatedDepreciation),
          imp: parseFloat(b.accumulatedImpairment),
          nbv: parseFloat(b.netBookValue),
        })),
      IFRS: ifrsBooks
        .filter((b) => activeAssetIdSet.has(b.assetId))
        .map((b) => ({
          cost: parseFloat(b.costBasis),
          res: parseFloat(b.residualValue),
          life: b.usefulLifeMonths,
          method: b.depreciationMethod,
          accum: parseFloat(b.accumulatedDepreciation),
          imp: parseFloat(b.accumulatedImpairment),
          nbv: parseFloat(b.netBookValue),
        })),
      FISCAL: fiscalBooks
        .filter((b) => activeAssetIdSet.has(b.assetId))
        .map((b) => ({
          cost: parseFloat(b.costBasis),
          res: parseFloat(b.residualValue),
          life: b.usefulLifeMonths,
          method: b.depreciationMethod,
          accum: parseFloat(b.accumulatedDepreciation),
          imp: parseFloat(b.accumulatedImpairment),
          nbv: parseFloat(b.netBookValue),
        })),
    };
    const depreciationTrajectory: {
      period: string;
      psakDepr: number;
      ifrsDepr: number;
      fiscalDepr: number;
      psakNbv: number;
      ifrsNbv: number;
      fiscalNbv: number;
    }[] = [];
    const baseYear = 2026;
    const baseMonth = 12;
    for (let stepIdx = 0; stepIdx < 12; stepIdx++) {
      const mTotal = baseMonth - 1 + stepIdx;
      const yr = baseYear + Math.floor(mTotal / 12);
      const mo = (mTotal % 12) + 1;
      const periodLabel = `${yr}-${String(mo).padStart(2, '0')}`;

      const stepBook = (arr: typeof simState.PSAK) => {
        let deprSum = 0;
        let nbvSum = 0;
        for (const item of arr) {
          const r = calculatePeriodDepreciation({
            cost: item.cost,
            residualValue: item.res,
            usefulLifeMonths: item.life,
            method: item.method,
            accumulatedDepreciation: item.accum,
            accumulatedImpairment: item.imp,
          });
          item.accum = r.newAccumulatedDepreciation;
          item.nbv = r.newNetBookValue;
          deprSum = round2(deprSum + r.monthlyDepreciation);
          nbvSum = round2(nbvSum + r.newNetBookValue);
        }
        return { deprSum, nbvSum };
      };

      const pRes = stepBook(simState.PSAK);
      const iRes = stepBook(simState.IFRS);
      const fRes = stepBook(simState.FISCAL);

      depreciationTrajectory.push({
        period: periodLabel,
        psakDepr: pRes.deprSum,
        ifrsDepr: iRes.deprSum,
        fiscalDepr: fRes.deprSum,
        psakNbv: pRes.nbvSum,
        ifrsNbv: iRes.nbvSum,
        fiscalNbv: fRes.nbvSum,
      });
    }

    const unbalancedJournalsCount = journalRows.filter(
      (j) => Math.abs(parseFloat(j.totalDebit) - parseFloat(j.totalCredit)) > 0.01
    ).length;

    res.json({
      scopedCompanyCount: scope.companyIds.length,
      primaryCompany: scope.primaryCompany,
      kpis: {
        totalAssetsCount: assetRows.length,
        activeAssetsCount: assetRows.filter((a) => a.status === 'IN_SERVICE').length,
        underMaintenanceCount: assetRows.filter((a) => a.status === 'UNDER_MAINTENANCE').length,
        idleAssetsCount: assetRows.filter((a) => a.status === 'IDLE').length,
        totalAcquisitionCost,
        psakNetBookValue: psakNbv,
        ifrsNetBookValue: ifrsNbv,
        fiscalNetBookValue: fiscalNbv,
        accumulatedDepreciation: psakAccumDepr,
        currentMonthlyDepreciation: currentMonthlyDepr,
        activeLeasesCount: activeLeases.length,
        totalRouAsset,
        totalLeaseLiability,
        currentLeaseLiability,
        nonCurrentLeaseLiability,
        totalCapexBudget,
        totalCapexCommitted,
        totalCapexActual,
        remainingCapexBudget: round2(totalCapexBudget - totalCapexActual),
        totalMaintenanceCost,
        totalDowntimeHours,
        cipTotalSpend,
        verifiedCount: verifRows.filter((v) => v.discrepancyStatus === 'MATCHED').length,
        discrepancyCount: verifRows.filter((v) => v.discrepancyStatus !== 'MATCHED').length,
      },
      charts: {
        portfolioByCategory: Object.entries(categoryTotals).map(([name, value]) => ({
          name,
          value,
        })),
        conditionBreakdown: Object.entries(conditionBreakdown).map(([name, count]) => ({
          name,
          count,
        })),
        statusBreakdown: Object.entries(statusBreakdown).map(([name, count]) => ({
          name,
          count,
        })),
        bookComparison: [
          { book: 'PSAK', nbv: psakNbv, cost: totalAcquisitionCost },
          { book: 'IFRS', nbv: ifrsNbv, cost: totalAcquisitionCost },
          { book: 'FISCAL', nbv: fiscalNbv, cost: totalAcquisitionCost },
        ],
        capexComparison: capexRows.map((c) => ({
          department: c.department,
          budget: parseFloat(c.budgetAmount),
          committed: parseFloat(c.committedAmount),
          actual: parseFloat(c.actualAmount),
        })),
      },
      analytics: {
        lastUpdatedIso: new Date().toISOString(),
        valuationBridge: {
          grossCost: totalAcquisitionCost,
          accumulatedDepreciation: psakAccumDepr,
          accumulatedImpairment: psakImpairment,
          revaluationReserve: psakRevalReserve,
          psakNbv,
          totalRouAsset,
          totalCarryingFixedAndRou: round2(psakNbv + totalRouAsset),
          totalLeaseLiability,
          valuationEventsCount: impRows.length,
        },
        entityBreakdown,
        assetAnalytics,
        leaseTimeline,
        depreciationTrajectory,
        methodBreakdown: Object.values(methodTotals),
        heatmapCells: Object.values(heatmapCells),
        dataQuality: {
          totalJournals: journalRows.length,
          unbalancedJournalsCount,
          cipReadyCount: cipRows.filter((c) => c.status === 'READY_TO_CAPITALIZE').length,
          cipInProgressCount: cipRows.filter((c) => c.status === 'IN_PROGRESS').length,
          openMaintenanceCount: maintRows.filter((m) => m.status !== 'COMPLETED').length,
          componentsTotalCount: compRows.length,
        },
      },
    });
  } catch (error: any) {
    const status = error.status || 500;
    if (status >= 500) {
      console.error('Dashboard summary error:', error);
    }
    res.status(status).json({ error: error.message || 'Dashboard query failed.' });
  }
});

// 4. Asset Register, Components & Acquisition
app.get('/api/assets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || '').trim().toUpperCase();
    const paginated = req.query.paginated === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(200, Math.max(10, Number(req.query.pageSize) || 25));

    const [assetRows, bookRows, compRows, catRows] = await Promise.all([
      db.select().from(assets).where(inArray(assets.companyId, scope.companyIds)).orderBy(desc(assets.createdAt)),
      db.select().from(assetBooks).where(inArray(assetBooks.companyId, scope.companyIds)),
      db.select().from(assetComponents).where(inArray(assetComponents.companyId, scope.companyIds)),
      db.select().from(assetCategories).where(inArray(assetCategories.companyId, scope.companyIds)),
    ]);

    const catMap = new Map(catRows.map((c) => [c.id, c]));
    let enriched = assetRows.map((a) => ({
      ...a,
      category: catMap.get(a.categoryId) || null,
      books: bookRows.filter((b) => b.assetId === a.id),
      components: compRows.filter((c) => c.assetId === a.id),
    }));

    if (search) {
      enriched = enriched.filter(
        (a) =>
          a.assetCode.toLowerCase().includes(search) ||
          a.assetName.toLowerCase().includes(search) ||
          a.department.toLowerCase().includes(search) ||
          a.location.toLowerCase().includes(search)
      );
    }
    if (statusFilter && statusFilter !== 'ALL') {
      enriched = enriched.filter((a) => a.status.toUpperCase() === statusFilter);
    }

    if (paginated) {
      const total = enriched.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const safePage = Math.min(page, totalPages);
      const offset = (safePage - 1) * pageSize;
      return res.json({
        items: enriched.slice(offset, offset + pageSize),
        total,
        page: safePage,
        pageSize,
        totalPages,
      });
    }

    res.json(enriched);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to load assets.' });
  }
});

app.post('/api/assets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      categoryId: z.string().uuid(),
      assetName: z.string().min(2),
      description: z.string().optional(),
      branch: z.string().default('HQ'),
      department: z.string().default('Operations'),
      costCenter: z.string().default('CC-100'),
      location: z.string().default('Main Facility'),
      custodian: z.string().default('Asset Custodian'),
      acquisitionDate: z.string(),
      availableForUseDate: z.string(),
      acquisitionCost: z.number().positive(),
      residualValue: z.number().nonnegative().default(0),
      usefulLifeMonths: z.number().int().positive(),
      ifrsUsefulLifeMonths: z.number().int().positive().optional(),
      depreciationMethod: z.enum([
        'STRAIGHT_LINE',
        'DECLINING_BALANCE',
        'DOUBLE_DECLINING',
        'UNITS_OF_PRODUCTION',
        'COMPONENT_BASED',
      ]),
      poNumber: z.string().optional(),
      invoiceNumber: z.string().optional(),
      vendorName: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;
    await assertAccountingPeriodOpen(parsed.companyId, parsed.acquisitionDate.slice(0, 7));

    const threshold = parseFloat(access.company!.capitalizationThreshold);
    if (parsed.acquisitionCost < threshold) {
      return res.status(400).json({
        error: `Acquisition cost Rp${parsed.acquisitionCost.toLocaleString('id-ID')} is below company capitalization threshold (Rp${threshold.toLocaleString('id-ID')}). Route via Expense.`,
      });
    }

    const codeSuffix = Math.floor(1000 + Math.random() * 9000);
    const assetCode = `FA-${access.company!.code}-${codeSuffix}`;

    const createdAsset = await db.transaction(async (tx) => {
      const [asset] = await tx
        .insert(assets)
        .values({
          companyId: parsed.companyId,
          categoryId: parsed.categoryId,
          assetCode,
          assetName: parsed.assetName,
          description: parsed.description || '',
          branch: parsed.branch,
          department: parsed.department,
          costCenter: parsed.costCenter,
          location: parsed.location,
          custodian: parsed.custodian,
          barcode: `QR-${assetCode}`,
          acquisitionDate: parsed.acquisitionDate,
          availableForUseDate: parsed.availableForUseDate,
          acquisitionCost: parsed.acquisitionCost.toFixed(2),
          residualValue: parsed.residualValue.toFixed(2),
          usefulLifeMonths: parsed.usefulLifeMonths,
          depreciationMethod: parsed.depreciationMethod,
          poNumber: parsed.poNumber,
          invoiceNumber: parsed.invoiceNumber,
          vendorName: parsed.vendorName,
        })
        .returning();

      const books = await tx
        .select()
        .from(accountingBooks)
        .where(eq(accountingBooks.companyId, parsed.companyId));

      for (const b of books) {
        const life =
          b.bookCode === 'IFRS' && parsed.ifrsUsefulLifeMonths
            ? parsed.ifrsUsefulLifeMonths
            : b.bookCode === 'FISCAL'
              ? 96
              : parsed.usefulLifeMonths;
        const resVal = b.bookCode === 'FISCAL' ? 0 : parsed.residualValue;
        const method = b.bookCode === 'FISCAL' ? 'DOUBLE_DECLINING' : parsed.depreciationMethod;

        await tx.insert(assetBooks).values({
          assetId: asset.id,
          companyId: parsed.companyId,
          bookId: b.id,
          bookCode: b.bookCode,
          costBasis: parsed.acquisitionCost.toFixed(2),
          residualValue: resVal.toFixed(2),
          usefulLifeMonths: life,
          depreciationMethod: method,
          netBookValue: parsed.acquisitionCost.toFixed(2),
        });
      }

      await tx.insert(auditLogs).values({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        companyId: parsed.companyId,
        action: 'ASSET_CREATED',
        entity: 'assets',
        recordId: asset.id,
        afterValue: asset,
        reason: 'Direct fixed asset capitalization',
      });

      return asset;
    });

    await postBalancedJournalEvent({
      companyId: parsed.companyId,
      bookCode: 'PSAK',
      sourceModule: 'ASSET',
      sourceRecordId: createdAsset.id,
      eventType: 'ASSET_CAPITALIZATION',
      periodCode: parsed.acquisitionDate.slice(0, 7),
      postingDate: parsed.acquisitionDate,
      description: `Capitalize ${createdAsset.assetName} (${createdAsset.assetCode})`,
      idempotencyKey: `CAP-${createdAsset.id}-PSAK`,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      adapter: 'AP',
      lines: [
        { accountCode: '1510', accountName: 'Fixed Assets', costCenter: parsed.costCenter, debit: parsed.acquisitionCost, credit: 0 },
        { accountCode: '2110', accountName: 'Accounts Payable / Clearing', costCenter: parsed.costCenter, debit: 0, credit: parsed.acquisitionCost },
      ],
    });

    res.status(201).json(createdAsset);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
    }
    console.error('Create asset error:', error);
    res.status(400).json({ error: error.message || 'Failed to create asset.' });
  }
});

// Component Accounting
app.post('/api/assets/:id/components', requireAuth, async (req: AuthRequest, res) => {
  try {
    const assetId = String(req.params.id);
    const schema = z.object({
      componentName: z.string().min(2),
      cost: z.number().positive(),
      residualValue: z.number().nonnegative().default(0),
      usefulLifeMonths: z.number().int().positive(),
      depreciationMethod: z.string().default('STRAIGHT_LINE'),
    });
    const parsed = schema.parse(req.body);
    const assetRows = await db.select().from(assets).where(eq(assets.id, assetId)).limit(1);
    if (!assetRows[0]) return res.status(404).json({ error: 'Parent asset not found' });

    const access = await verifyCompanyAccess(req.dbUser!.id, assetRows[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;

    const [comp] = await db
      .insert(assetComponents)
      .values({
        assetId,
        companyId: assetRows[0].companyId,
        componentCode: `CMP-${Math.floor(100 + Math.random() * 899)}`,
        componentName: parsed.componentName,
        cost: parsed.cost.toFixed(2),
        residualValue: parsed.residualValue.toFixed(2),
        usefulLifeMonths: parsed.usefulLifeMonths,
        depreciationMethod: parsed.depreciationMethod,
      })
      .returning();

    res.status(201).json(comp);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to add component.' });
  }
});

// Acquisitions & Capitalization Assessment
app.get('/api/acquisitions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const rows = await db
      .select()
      .from(assetAcquisitions)
      .where(inArray(assetAcquisitions.companyId, scope.companyIds))
      .orderBy(desc(assetAcquisitions.createdAt));
    res.json(rows);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.post('/api/acquisitions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      assetName: z.string().min(2),
      categoryId: z.string().uuid(),
      poNumber: z.string().min(2),
      grNumber: z.string().optional(),
      invoiceNumber: z.string().min(2),
      vendorName: z.string().min(2),
      purchasePrice: z.number().positive(),
      freightCost: z.number().nonnegative().default(0),
      installationCost: z.number().nonnegative().default(0),
      professionalFees: z.number().nonnegative().default(0),
      testingCosts: z.number().nonnegative().default(0),
      sitePrepCosts: z.number().nonnegative().default(0),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ACQUISITION_WRITE', res)) return;

    const totalCost = round2(
      parsed.purchasePrice +
        parsed.freightCost +
        parsed.installationCost +
        parsed.professionalFees +
        parsed.testingCosts +
        parsed.sitePrepCosts
    );
    const threshold = parseFloat(access.company!.capitalizationThreshold);
    const assessmentResult = totalCost >= threshold ? 'CAPITALIZE' : 'EXPENSE';

    const [created] = await db
      .insert(assetAcquisitions)
      .values({
        companyId: parsed.companyId,
        requestNumber: `ACQ-${Date.now().toString().slice(-6)}`,
        assetName: parsed.assetName,
        categoryId: parsed.categoryId,
        poNumber: parsed.poNumber,
        grNumber: parsed.grNumber || 'GR-PENDING',
        invoiceNumber: parsed.invoiceNumber,
        vendorName: parsed.vendorName,
        purchasePrice: parsed.purchasePrice.toFixed(2),
        freightCost: parsed.freightCost.toFixed(2),
        installationCost: parsed.installationCost.toFixed(2),
        professionalFees: parsed.professionalFees.toFixed(2),
        testingCosts: parsed.testingCosts.toFixed(2),
        sitePrepCosts: parsed.sitePrepCosts.toFixed(2),
        totalCost: totalCost.toFixed(2),
        assessmentResult,
        status: 'APPROVED',
      })
      .returning();

    await db.insert(integrationLogs).values({
      companyId: parsed.companyId,
      adapter: 'PROCUREMENT',
      direction: 'INBOUND',
      referenceNumber: parsed.poNumber,
      status: 'SYNCED',
      payloadSummary: `PO/GR/Invoice allocated for ${parsed.assetName}: Rp${totalCost.toLocaleString('id-ID')}`,
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/acquisitions/:id/capitalize', requireAuth, async (req: AuthRequest, res) => {
  try {
    const acqId = String(req.params.id);
    const acqRows = await db
      .select()
      .from(assetAcquisitions)
      .where(eq(assetAcquisitions.id, acqId))
      .limit(1);
    if (!acqRows[0]) return res.status(404).json({ error: 'Acquisition not found' });
    const acq = acqRows[0];
    if (acq.status === 'CAPITALIZED') {
      return res.status(400).json({ error: 'Acquisition already capitalized' });
    }

    const access = await verifyCompanyAccess(req.dbUser!.id, acq.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;

    const catRows = await db
      .select()
      .from(assetCategories)
      .where(eq(assetCategories.id, acq.categoryId))
      .limit(1);
    const cat = catRows[0];
    const cost = parseFloat(acq.totalCost);
    const residual = round2(cost * (parseFloat(cat?.defaultResidualPct || '10') / 100));
    const today = new Date().toISOString().slice(0, 10);
    const periodCode = today.slice(0, 7);
    await assertAccountingPeriodOpen(acq.companyId, periodCode);
    const assetCode = `FA-${access.company!.code}-${Math.floor(1000 + Math.random() * 9000)}`;

    const asset = await db.transaction(async (tx) => {
      const [newAsset] = await tx
        .insert(assets)
        .values({
          companyId: acq.companyId,
          categoryId: acq.categoryId,
          assetCode,
          assetName: acq.assetName,
          barcode: `QR-${assetCode}`,
          acquisitionDate: today,
          availableForUseDate: today,
          acquisitionCost: cost.toFixed(2),
          residualValue: residual.toFixed(2),
          usefulLifeMonths: cat?.defaultUsefulLifeMonths || 60,
          depreciationMethod: cat?.defaultMethod || 'STRAIGHT_LINE',
          poNumber: acq.poNumber,
          invoiceNumber: acq.invoiceNumber,
          vendorName: acq.vendorName,
        })
        .returning();

      const books = await tx
        .select()
        .from(accountingBooks)
        .where(eq(accountingBooks.companyId, acq.companyId));
      for (const b of books) {
        await tx.insert(assetBooks).values({
          assetId: newAsset.id,
          companyId: acq.companyId,
          bookId: b.id,
          bookCode: b.bookCode,
          costBasis: cost.toFixed(2),
          residualValue: b.bookCode === 'FISCAL' ? '0.00' : residual.toFixed(2),
          usefulLifeMonths: b.bookCode === 'FISCAL' ? 96 : cat?.defaultUsefulLifeMonths || 60,
          depreciationMethod: b.bookCode === 'FISCAL' ? 'DOUBLE_DECLINING' : cat?.defaultMethod || 'STRAIGHT_LINE',
          netBookValue: cost.toFixed(2),
        });
      }

      await tx
        .update(assetAcquisitions)
        .set({ status: 'CAPITALIZED', assetId: newAsset.id })
        .where(eq(assetAcquisitions.id, acq.id));

      return newAsset;
    });

    await postBalancedJournalEvent({
      companyId: acq.companyId,
      bookCode: 'PSAK',
      sourceModule: 'ACQUISITION',
      sourceRecordId: acq.id,
      eventType: 'ASSET_CAPITALIZATION',
      periodCode,
      postingDate: today,
      description: `Capitalize acquisition ${acq.requestNumber} -> ${asset.assetCode}`,
      idempotencyKey: `ACQ-CAP-${acq.id}`,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      adapter: 'AP',
      lines: [
        { accountCode: '1510', accountName: 'Fixed Asset', debit: cost, credit: 0 },
        { accountCode: '2110', accountName: 'Accounts Payable — Capex', debit: 0, credit: cost },
      ],
    });

    res.json({ asset, acquisitionId: acq.id });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 5. CIP Projects
app.get('/api/cip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const rows = await db
      .select()
      .from(cipProjects)
      .where(inArray(cipProjects.companyId, scope.companyIds))
      .orderBy(desc(cipProjects.createdAt));
    res.json(rows);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.post('/api/cip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      projectName: z.string().min(3),
      budgetAmount: z.number().positive(),
      materialCost: z.number().nonnegative().default(0),
      laborCost: z.number().nonnegative().default(0),
      contractorCost: z.number().nonnegative().default(0),
      overheadCost: z.number().nonnegative().default(0),
      progressPct: z.number().int().min(0).max(100).default(10),
      targetAssetCategoryId: z.string().uuid(),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'CAPEX_WRITE', res)) return;

    const [created] = await db
      .insert(cipProjects)
      .values({
        companyId: parsed.companyId,
        projectCode: `CIP-2026-${Math.floor(100 + Math.random() * 899)}`,
        projectName: parsed.projectName,
        budgetAmount: parsed.budgetAmount.toFixed(2),
        materialCost: parsed.materialCost.toFixed(2),
        laborCost: parsed.laborCost.toFixed(2),
        contractorCost: parsed.contractorCost.toFixed(2),
        overheadCost: parsed.overheadCost.toFixed(2),
        progressPct: parsed.progressPct,
        status: parsed.progressPct >= 90 ? 'READY_TO_CAPITALIZE' : 'IN_PROGRESS',
        targetAssetCategoryId: parsed.targetAssetCategoryId,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/cip/:id/capitalize', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cipId = String(req.params.id);
    const cipRows = await db.select().from(cipProjects).where(eq(cipProjects.id, cipId)).limit(1);
    if (!cipRows[0]) return res.status(404).json({ error: 'CIP project not found' });
    const cip = cipRows[0];
    if (cip.status === 'CAPITALIZED') return res.status(400).json({ error: 'Already capitalized' });

    const access = await verifyCompanyAccess(req.dbUser!.id, cip.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;

    const totalCipCost = round2(
      parseFloat(cip.materialCost) +
        parseFloat(cip.laborCost) +
        parseFloat(cip.contractorCost) +
        parseFloat(cip.overheadCost)
    );
    const today = new Date().toISOString().slice(0, 10);
    const periodCode = today.slice(0, 7);
    await assertAccountingPeriodOpen(cip.companyId, periodCode);
    const assetCode = `FA-${access.company!.code}-${Math.floor(1000 + Math.random() * 9000)}`;
    const catId = cip.targetAssetCategoryId!;

    const newAsset = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(assets)
        .values({
          companyId: cip.companyId,
          categoryId: catId,
          assetCode,
          assetName: cip.projectName,
          barcode: `QR-${assetCode}`,
          acquisitionDate: today,
          availableForUseDate: today,
          acquisitionCost: totalCipCost.toFixed(2),
          residualValue: round2(totalCipCost * 0.1).toFixed(2),
          usefulLifeMonths: 120,
          depreciationMethod: 'STRAIGHT_LINE',
          cipProjectId: cip.id,
        })
        .returning();

      const books = await tx
        .select()
        .from(accountingBooks)
        .where(eq(accountingBooks.companyId, cip.companyId));
      for (const b of books) {
        await tx.insert(assetBooks).values({
          assetId: created.id,
          companyId: cip.companyId,
          bookId: b.id,
          bookCode: b.bookCode,
          costBasis: totalCipCost.toFixed(2),
          residualValue: b.bookCode === 'FISCAL' ? '0.00' : round2(totalCipCost * 0.1).toFixed(2),
          usefulLifeMonths: b.bookCode === 'FISCAL' ? 96 : 120,
          depreciationMethod: b.bookCode === 'FISCAL' ? 'DOUBLE_DECLINING' : 'STRAIGHT_LINE',
          netBookValue: totalCipCost.toFixed(2),
        });
      }

      await tx
        .update(cipProjects)
        .set({ status: 'CAPITALIZED', progressPct: 100 })
        .where(eq(cipProjects.id, cip.id));

      return created;
    });

    await postBalancedJournalEvent({
      companyId: cip.companyId,
      bookCode: 'PSAK',
      sourceModule: 'CIP',
      sourceRecordId: cip.id,
      eventType: 'CIP_CAPITALIZATION',
      periodCode,
      postingDate: today,
      description: `Transfer CIP ${cip.projectCode} to Fixed Asset ${newAsset.assetCode}`,
      idempotencyKey: `CIP-CAP-${cip.id}`,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      adapter: 'GL',
      lines: [
        { accountCode: '1510', accountName: 'Fixed Asset — Machinery', debit: totalCipCost, credit: 0 },
        { accountCode: '1580', accountName: 'Construction in Progress (CIP)', debit: 0, credit: totalCipCost },
      ],
    });

    res.json({ asset: newAsset });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 6. Depreciation Engine & Dual Book Reconciliation
app.post('/api/depreciation/run', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      bookCode: z.enum(['PSAK', 'IFRS', 'FISCAL']),
      periodCode: z.string().regex(/^\d{4}-\d{2}$/),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'DEPRECIATION_RUN', res)) return;

    const idempotencyKey = `DEPR-${parsed.companyId}-${parsed.bookCode}-${parsed.periodCode}`;

    // Check period lock first
    const periodRows = await db
      .select()
      .from(accountingPeriods)
      .where(
        and(
          eq(accountingPeriods.companyId, parsed.companyId),
          eq(accountingPeriods.periodCode, parsed.periodCode)
        )
      )
      .limit(1);

    if (periodRows[0]?.status === 'LOCKED') {
      return res.status(409).json({
        error: `Accounting period ${parsed.periodCode} is LOCKED. Depreciation run rejected.`,
      });
    }

    const existingRun = await db
      .select()
      .from(depreciationRuns)
      .where(eq(depreciationRuns.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existingRun[0]) {
      return res.status(409).json({
        error: `Depreciation already posted for ${parsed.bookCode} in period ${parsed.periodCode} (duplicate posting blocked).`,
        run: existingRun[0],
      });
    }

    const books = await db
      .select()
      .from(assetBooks)
      .where(and(eq(assetBooks.companyId, parsed.companyId), eq(assetBooks.bookCode, parsed.bookCode)));

    const activeAssetIds = new Set(
      (
        await db
          .select({ id: assets.id, status: assets.status })
          .from(assets)
          .where(eq(assets.companyId, parsed.companyId))
      )
        .filter((a) => !['DISPOSED', 'HELD_FOR_SALE', 'DRAFT'].includes(a.status))
        .map((a) => a.id)
    );

    const eligibleBooks = books.filter((b) => activeAssetIds.has(b.assetId));

    let totalDepr = 0;
    const runResult = await db.transaction(async (tx) => {
      const [run] = await tx
        .insert(depreciationRuns)
        .values({
          companyId: parsed.companyId,
          bookCode: parsed.bookCode,
          periodCode: parsed.periodCode,
          totalAssets: eligibleBooks.length,
          totalDepreciation: '0.00',
          status: 'POSTED',
          approvedBy: req.dbUser!.email,
          idempotencyKey,
        })
        .returning();

      for (const b of eligibleBooks) {
        const calc = calculatePeriodDepreciation({
          cost: parseFloat(b.costBasis),
          residualValue: parseFloat(b.residualValue),
          usefulLifeMonths: b.usefulLifeMonths,
          method: b.depreciationMethod,
          accumulatedDepreciation: parseFloat(b.accumulatedDepreciation),
          accumulatedImpairment: parseFloat(b.accumulatedImpairment),
        });

        if (calc.monthlyDepreciation > 0) {
          totalDepr = round2(totalDepr + calc.monthlyDepreciation);
          await tx
            .update(assetBooks)
            .set({
              accumulatedDepreciation: calc.newAccumulatedDepreciation.toFixed(2),
              netBookValue: calc.newNetBookValue.toFixed(2),
              lastDepreciatedPeriod: parsed.periodCode,
            })
            .where(eq(assetBooks.id, b.id));

          await tx.insert(depreciationSchedules).values({
            assetId: b.assetId,
            companyId: parsed.companyId,
            bookCode: parsed.bookCode,
            periodCode: parsed.periodCode,
            depreciationAmount: calc.monthlyDepreciation.toFixed(2),
            accumulatedAmount: calc.newAccumulatedDepreciation.toFixed(2),
            netBookValue: calc.newNetBookValue.toFixed(2),
            runId: run.id,
            status: 'POSTED',
          });
        }
      }

      const [updatedRun] = await tx
        .update(depreciationRuns)
        .set({ totalDepreciation: totalDepr.toFixed(2) })
        .where(eq(depreciationRuns.id, run.id))
        .returning();

      return updatedRun;
    });

    if (totalDepr > 0) {
      await postBalancedJournalEvent({
        companyId: parsed.companyId,
        bookCode: parsed.bookCode,
        sourceModule: 'DEPRECIATION',
        sourceRecordId: runResult.id,
        eventType: 'DEPRECIATION_RUN',
        periodCode: parsed.periodCode,
        postingDate: new Date().toISOString().slice(0, 10),
        description: `Monthly depreciation run ${parsed.bookCode} (${parsed.periodCode}) — ${eligibleBooks.length} assets`,
        idempotencyKey: `JRN-${idempotencyKey}`,
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        adapter: 'COST_ACCOUNTING',
        lines: [
          { accountCode: '6110', accountName: 'Depreciation Expense', debit: totalDepr, credit: 0 },
          { accountCode: '1590', accountName: 'Accumulated Depreciation', debit: 0, credit: totalDepr },
        ],
      });
    }

    res.status(201).json(runResult);
  } catch (error: any) {
    console.error('Depreciation run error:', error);
    res.status(400).json({ error: error.message || 'Depreciation run failed.' });
  }
});

app.get('/api/depreciation/reconcile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const [assetRows, bookRows, runRows] = await Promise.all([
      db.select().from(assets).where(inArray(assets.companyId, scope.companyIds)),
      db.select().from(assetBooks).where(inArray(assetBooks.companyId, scope.companyIds)),
      db.select().from(depreciationRuns).where(inArray(depreciationRuns.companyId, scope.companyIds)).orderBy(desc(depreciationRuns.createdAt)),
    ]);

    const rows = assetRows.map((a) => {
      const psak = bookRows.find((b) => b.assetId === a.id && b.bookCode === 'PSAK');
      const ifrs = bookRows.find((b) => b.assetId === a.id && b.bookCode === 'IFRS');
      const fiscal = bookRows.find((b) => b.assetId === a.id && b.bookCode === 'FISCAL');

      const psakNbv = psak ? parseFloat(psak.netBookValue) : 0;
      const ifrsNbv = ifrs ? parseFloat(ifrs.netBookValue) : 0;
      const fiscalNbv = fiscal ? parseFloat(fiscal.netBookValue) : 0;
      const psakVsIfrsDiff = round2(psakNbv - ifrsNbv);
      const commercialVsFiscalDiff = round2(psakNbv - fiscalNbv);
      const deferredTaxImpact = round2(commercialVsFiscalDiff * 0.22);

      return {
        assetId: a.id,
        assetCode: a.assetCode,
        assetName: a.assetName,
        cost: parseFloat(a.acquisitionCost),
        psakNbv,
        ifrsNbv,
        fiscalNbv,
        psakLifeMonths: psak?.usefulLifeMonths || a.usefulLifeMonths,
        ifrsLifeMonths: ifrs?.usefulLifeMonths || a.usefulLifeMonths,
        psakVsIfrsDiff,
        commercialVsFiscalDiff,
        deferredTaxImpact,
        reconciliationStatus: Math.abs(psakVsIfrsDiff) < 1 ? 'ALIGNED' : 'STANDARD_VARIANCE',
      };
    });

    res.json({ rows, runs: runRows });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

// 7. Lifecycle Operations (Transfers, Maintenance, Verifications, Impairment/Reval, Disposals, Insurance)
app.get('/api/operations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const [transfers, maintenance, verifications, valuations, disposals, insurance] = await Promise.all([
      db.select().from(assetTransfers).where(inArray(assetTransfers.companyId, scope.companyIds)).orderBy(desc(assetTransfers.createdAt)),
      db.select().from(maintenanceWorkOrders).where(inArray(maintenanceWorkOrders.companyId, scope.companyIds)).orderBy(desc(maintenanceWorkOrders.createdAt)),
      db.select().from(physicalVerifications).where(inArray(physicalVerifications.companyId, scope.companyIds)).orderBy(desc(physicalVerifications.verifiedAt)),
      db.select().from(impairmentRevaluations).where(inArray(impairmentRevaluations.companyId, scope.companyIds)).orderBy(desc(impairmentRevaluations.createdAt)),
      db.select().from(disposalTransactions).where(inArray(disposalTransactions.companyId, scope.companyIds)).orderBy(desc(disposalTransactions.createdAt)),
      db.select().from(insurancePolicies).where(inArray(insurancePolicies.companyId, scope.companyIds)).orderBy(desc(insurancePolicies.createdAt)),
    ]);

    res.json({ transfers, maintenance, verifications, valuations, disposals, insurance });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.post('/api/transfers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      assetId: z.string().uuid(),
      transferType: z.enum(['INTERDEPARTMENT', 'INTERBRANCH', 'INTERCOMPANY']),
      toBranch: z.string().min(2),
      toDepartment: z.string().min(2),
      toCustodian: z.string().min(2),
      effectiveDate: z.string(),
    });
    const parsed = schema.parse(req.body);
    const assetRows = await db.select().from(assets).where(eq(assets.id, parsed.assetId)).limit(1);
    if (!assetRows[0]) return res.status(404).json({ error: 'Asset not found' });
    const asset = assetRows[0];

    const access = await verifyCompanyAccess(req.dbUser!.id, asset.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;

    const transfer = await db.transaction(async (tx) => {
      const [rec] = await tx
        .insert(assetTransfers)
        .values({
          assetId: asset.id,
          companyId: asset.companyId,
          transferType: parsed.transferType,
          fromBranch: asset.branch,
          toBranch: parsed.toBranch,
          fromDepartment: asset.department,
          toDepartment: parsed.toDepartment,
          fromCustodian: asset.custodian,
          toCustodian: parsed.toCustodian,
          effectiveDate: parsed.effectiveDate,
          transferValue: asset.acquisitionCost,
          status: 'APPROVED',
          approvedBy: req.dbUser!.email,
        })
        .returning();

      await tx
        .update(assets)
        .set({
          branch: parsed.toBranch,
          department: parsed.toDepartment,
          custodian: parsed.toCustodian,
        })
        .where(eq(assets.id, asset.id));

      await tx.insert(auditLogs).values({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        companyId: asset.companyId,
        action: 'ASSET_TRANSFERRED',
        entity: 'assets',
        recordId: asset.id,
        beforeValue: { branch: asset.branch, department: asset.department, custodian: asset.custodian },
        afterValue: { branch: parsed.toBranch, department: parsed.toDepartment, custodian: parsed.toCustodian },
        reason: `${parsed.transferType} transfer effective ${parsed.effectiveDate}`,
      });

      return rec;
    });

    res.status(201).json(transfer);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/maintenance', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      assetId: z.string().uuid(),
      maintenanceType: z.enum(['PREVENTIVE', 'CORRECTIVE', 'PREDICTIVE']),
      description: z.string().min(3),
      vendorName: z.string().min(2),
      partsCost: z.number().nonnegative(),
      laborCost: z.number().nonnegative(),
      downtimeHours: z.number().nonnegative().default(0),
      isCapitalizable: z.boolean().default(false),
      scheduledDate: z.string(),
    });
    const parsed = schema.parse(req.body);
    const assetRows = await db.select().from(assets).where(eq(assets.id, parsed.assetId)).limit(1);
    if (!assetRows[0]) return res.status(404).json({ error: 'Asset not found' });
    const access = await verifyCompanyAccess(req.dbUser!.id, assetRows[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'MAINTENANCE_WRITE', res)) return;

    const totalCost = round2(parsed.partsCost + parsed.laborCost);
    const [wo] = await db
      .insert(maintenanceWorkOrders)
      .values({
        assetId: assetRows[0].id,
        companyId: assetRows[0].companyId,
        workOrderNumber: `WO-2026-${Math.floor(100 + Math.random() * 899)}`,
        maintenanceType: parsed.maintenanceType,
        description: parsed.description,
        vendorName: parsed.vendorName,
        partsCost: parsed.partsCost.toFixed(2),
        laborCost: parsed.laborCost.toFixed(2),
        totalCost: totalCost.toFixed(2),
        downtimeHours: parsed.downtimeHours.toFixed(2),
        isCapitalizable: parsed.isCapitalizable,
        scheduledDate: parsed.scheduledDate,
        status: 'OPEN',
      })
      .returning();

    res.status(201).json(wo);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/verifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      assetId: z.string().uuid(),
      scannedCode: z.string().min(2),
      actualLocation: z.string().min(2),
      conditionAssessment: z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'DAMAGED']),
      custodianConfirmed: z.boolean(),
    });
    const parsed = schema.parse(req.body);
    const assetRows = await db.select().from(assets).where(eq(assets.id, parsed.assetId)).limit(1);
    if (!assetRows[0]) return res.status(404).json({ error: 'Asset not found' });
    const asset = assetRows[0];
    const access = await verifyCompanyAccess(req.dbUser!.id, asset.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;

    const discrepancyStatus =
      parsed.conditionAssessment === 'DAMAGED'
        ? 'DAMAGED'
        : parsed.actualLocation.trim().toLowerCase() !== asset.location.trim().toLowerCase()
          ? 'LOCATION_DISCREPANCY'
          : 'MATCHED';

    const [verif] = await db
      .insert(physicalVerifications)
      .values({
        assetId: asset.id,
        companyId: asset.companyId,
        verificationBatch: `VERIFY-${new Date().toISOString().slice(0, 7)}`,
        scannedCode: parsed.scannedCode,
        expectedLocation: asset.location,
        actualLocation: parsed.actualLocation,
        conditionAssessment: parsed.conditionAssessment,
        custodianConfirmed: parsed.custodianConfirmed,
        discrepancyStatus,
        verifiedBy: req.dbUser!.email,
      })
      .returning();

    await db
      .update(assets)
      .set({ condition: parsed.conditionAssessment })
      .where(eq(assets.id, asset.id));

    res.status(201).json(verif);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/impairment-revaluation', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      assetId: z.string().uuid(),
      eventType: z.enum(['IMPAIRMENT', 'REVALUATION']),
      bookCode: z.enum(['PSAK', 'IFRS']),
      valueInUse: z.number().nonnegative().optional(),
      fairValueLessCosts: z.number().nonnegative(),
      valuerOrCgu: z.string().min(2),
    });
    const parsed = schema.parse(req.body);
    const assetBookRows = await db
      .select()
      .from(assetBooks)
      .where(and(eq(assetBooks.assetId, parsed.assetId), eq(assetBooks.bookCode, parsed.bookCode)))
      .limit(1);
    if (!assetBookRows[0]) return res.status(404).json({ error: 'Asset book record not found' });
    const ab = assetBookRows[0];
    const access = await verifyCompanyAccess(req.dbUser!.id, ab.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'VALUATION_POST', res)) return;

    const carryingBefore = parseFloat(ab.netBookValue);
    const today = new Date().toISOString().slice(0, 10);
    const periodCode = today.slice(0, 7);
    await assertAccountingPeriodOpen(ab.companyId, periodCode);

    if (parsed.eventType === 'IMPAIRMENT') {
      const imp = calculateImpairment(
        carryingBefore,
        parsed.valueInUse ?? parsed.fairValueLessCosts,
        parsed.fairValueLessCosts
      );
      if (imp.impairmentLoss <= 0) {
        return res.status(400).json({
          error: `No impairment loss: recoverable amount (Rp${imp.recoverableAmount.toLocaleString('id-ID')}) >= carrying amount (Rp${carryingBefore.toLocaleString('id-ID')}).`,
        });
      }

      const [rec] = await db
        .insert(impairmentRevaluations)
        .values({
          assetId: ab.assetId,
          companyId: ab.companyId,
          eventType: 'IMPAIRMENT',
          bookCode: parsed.bookCode,
          assessmentDate: today,
          carryingAmountBefore: carryingBefore.toFixed(2),
          recoverableOrFairValue: imp.recoverableAmount.toFixed(2),
          adjustmentAmount: (-imp.impairmentLoss).toFixed(2),
          valuerOrCgu: parsed.valuerOrCgu,
        })
        .returning();

      await db
        .update(assetBooks)
        .set({
          accumulatedImpairment: round2(
            parseFloat(ab.accumulatedImpairment) + imp.impairmentLoss
          ).toFixed(2),
          netBookValue: imp.newCarryingAmount.toFixed(2),
        })
        .where(eq(assetBooks.id, ab.id));

      await postBalancedJournalEvent({
        companyId: ab.companyId,
        bookCode: parsed.bookCode,
        sourceModule: 'IMPAIRMENT',
        sourceRecordId: rec.id,
        eventType: 'ASSET_IMPAIRMENT',
        periodCode,
        postingDate: today,
        description: `Impairment Loss recognition (${parsed.valuerOrCgu})`,
        idempotencyKey: `IMP-${rec.id}`,
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        lines: [
          { accountCode: '6310', accountName: 'Impairment Loss', debit: imp.impairmentLoss, credit: 0 },
          { accountCode: '1595', accountName: 'Accumulated Impairment', debit: 0, credit: imp.impairmentLoss },
        ],
      });

      return res.status(201).json(rec);
    } else {
      const delta = round2(parsed.fairValueLessCosts - carryingBefore);
      const [rec] = await db
        .insert(impairmentRevaluations)
        .values({
          assetId: ab.assetId,
          companyId: ab.companyId,
          eventType: 'REVALUATION',
          bookCode: parsed.bookCode,
          assessmentDate: today,
          carryingAmountBefore: carryingBefore.toFixed(2),
          recoverableOrFairValue: parsed.fairValueLessCosts.toFixed(2),
          adjustmentAmount: delta.toFixed(2),
          reserveDelta: Math.max(0, delta).toFixed(2),
          valuerOrCgu: parsed.valuerOrCgu,
        })
        .returning();

      await db
        .update(assetBooks)
        .set({
          costBasis: round2(parseFloat(ab.costBasis) + delta).toFixed(2),
          revaluationReserve: round2(
            parseFloat(ab.revaluationReserve) + Math.max(0, delta)
          ).toFixed(2),
          netBookValue: parsed.fairValueLessCosts.toFixed(2),
        })
        .where(eq(assetBooks.id, ab.id));

      if (delta !== 0) {
        const absDelta = Math.abs(delta);
        await postBalancedJournalEvent({
          companyId: ab.companyId,
          bookCode: parsed.bookCode,
          sourceModule: 'REVALUATION',
          sourceRecordId: rec.id,
          eventType: 'ASSET_REVALUATION',
          periodCode,
          postingDate: today,
          description: `Revaluation adjustment (${parsed.valuerOrCgu})`,
          idempotencyKey: `REV-${rec.id}`,
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          lines:
            delta > 0
              ? [
                  { accountCode: '1510', accountName: 'Fixed Asset — Revaluation', debit: absDelta, credit: 0 },
                  { accountCode: '3410', accountName: 'Revaluation Reserve (OCI)', debit: 0, credit: absDelta },
                ]
              : [
                  { accountCode: '6320', accountName: 'Revaluation Deficit', debit: absDelta, credit: 0 },
                  { accountCode: '1510', accountName: 'Fixed Asset — Revaluation', debit: 0, credit: absDelta },
                ],
        });
      }

      return res.status(201).json(rec);
    }
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/disposals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      assetId: z.string().uuid(),
      disposalType: z.enum(['SALE', 'RETIREMENT', 'WRITE_OFF', 'DONATION', 'SCRAPPING']),
      disposalDate: z.string(),
      saleProceeds: z.number().nonnegative().default(0),
      disposalCosts: z.number().nonnegative().default(0),
    });
    const parsed = schema.parse(req.body);
    const assetRows = await db.select().from(assets).where(eq(assets.id, parsed.assetId)).limit(1);
    if (!assetRows[0]) return res.status(404).json({ error: 'Asset not found' });
    const asset = assetRows[0];
    if (asset.status === 'DISPOSED') return res.status(400).json({ error: 'Asset already disposed' });
    const access = await verifyCompanyAccess(req.dbUser!.id, asset.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'DISPOSAL_POST', res)) return;
    const disposalPeriodCode = parsed.disposalDate.slice(0, 7);
    await assertAccountingPeriodOpen(asset.companyId, disposalPeriodCode);

    const psakBookRows = await db
      .select()
      .from(assetBooks)
      .where(and(eq(assetBooks.assetId, asset.id), eq(assetBooks.bookCode, 'PSAK')))
      .limit(1);
    const ab = psakBookRows[0];
    const cost = ab ? parseFloat(ab.costBasis) : parseFloat(asset.acquisitionCost);
    const accum = ab ? parseFloat(ab.accumulatedDepreciation) : 0;
    const nbv = ab ? parseFloat(ab.netBookValue) : cost;

    const dispCalc = calculateDisposal(nbv, parsed.saleProceeds, parsed.disposalCosts);

    const [disp] = await db
      .insert(disposalTransactions)
      .values({
        assetId: asset.id,
        companyId: asset.companyId,
        disposalType: parsed.disposalType,
        disposalDate: parsed.disposalDate,
        saleProceeds: parsed.saleProceeds.toFixed(2),
        disposalCosts: parsed.disposalCosts.toFixed(2),
        nbvAtDisposal: nbv.toFixed(2),
        gainLoss: dispCalc.gainLoss.toFixed(2),
      })
      .returning();

    await db.update(assets).set({ status: 'DISPOSED' }).where(eq(assets.id, asset.id));
    await db
      .update(assetBooks)
      .set({ netBookValue: '0.00' })
      .where(eq(assetBooks.assetId, asset.id));

    // Dynamic balance-aware disposal journal (Dr Cash/Proceeds, Dr Accum Depr, Cr Asset Cost, Dr/Cr Loss/Gain)
    const lines: any[] = [];
    if (dispCalc.netProceeds > 0) {
      lines.push({ accountCode: '1110', accountName: 'Cash / Bank Proceeds', debit: dispCalc.netProceeds, credit: 0 });
    }
    if (accum > 0) {
      lines.push({ accountCode: '1590', accountName: 'Accumulated Depreciation', debit: accum, credit: 0 });
    }
    lines.push({ accountCode: '1510', accountName: 'Fixed Asset Derecognition', debit: 0, credit: cost });
    if (dispCalc.gainLoss > 0) {
      lines.push({ accountCode: '4210', accountName: 'Gain on Asset Disposal', debit: 0, credit: dispCalc.gainLoss });
    } else if (dispCalc.gainLoss < 0) {
      lines.push({ accountCode: '6410', accountName: 'Loss on Asset Disposal', debit: Math.abs(dispCalc.gainLoss), credit: 0 });
    }

    await postBalancedJournalEvent({
      companyId: asset.companyId,
      bookCode: 'PSAK',
      sourceModule: 'DISPOSAL',
      sourceRecordId: disp.id,
      eventType: 'ASSET_DISPOSAL',
      periodCode: disposalPeriodCode,
      postingDate: parsed.disposalDate,
      description: `Derecognition of ${asset.assetCode} (${parsed.disposalType})`,
      idempotencyKey: `DISP-${disp.id}`,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      lines,
    });

    res.status(201).json(disp);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 8. Lease Management & PSAK 116 / IFRS 16 Engine
app.get('/api/leases', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const [contracts, schedules, modifications] = await Promise.all([
      db.select().from(leaseContracts).where(inArray(leaseContracts.companyId, scope.companyIds)).orderBy(desc(leaseContracts.createdAt)),
      db.select().from(leaseAmortizationSchedules).where(inArray(leaseAmortizationSchedules.companyId, scope.companyIds)),
      db.select().from(leaseModifications).where(inArray(leaseModifications.companyId, scope.companyIds)),
    ]);

    const enriched = contracts.map((c) => ({
      ...c,
      schedules: schedules
        .filter((s) => s.leaseId === c.id)
        .sort((a, b) => a.periodNumber - b.periodNumber),
      modifications: modifications.filter((m) => m.leaseId === c.id),
    }));

    res.json(enriched);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.post('/api/leases', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      contractTitle: z.string().min(3),
      lessorName: z.string().min(2),
      assetDescription: z.string().min(3),
      commencementDate: z.string(),
      endDate: z.string(),
      leaseTermMonths: z.number().int().positive(),
      paymentAmount: z.number().positive(),
      paymentFrequency: z.enum(['ANNUAL', 'MONTHLY', 'QUARTERLY']),
      paymentTiming: z.enum(['END', 'BEGINNING']),
      discountRateAnnual: z.number().nonnegative(),
      initialDirectCosts: z.number().nonnegative().default(0),
      prepaidLease: z.number().nonnegative().default(0),
      leaseIncentives: z.number().nonnegative().default(0),
      restorationObligation: z.number().nonnegative().default(0),
      hasIdentifiedAsset: z.boolean().default(true),
      hasEconomicBenefit: z.boolean().default(true),
      hasRightToDirect: z.boolean().default(true),
      supplierSubstitutionRight: z.boolean().default(false),
      renewalOptionNotes: z.string().optional(),
      terminationClauseNotes: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'LEASE_WRITE', res)) return;
    const leasePeriodCode = parsed.commencementDate.slice(0, 7);
    await assertAccountingPeriodOpen(parsed.companyId, leasePeriodCode);

    const containsLease =
      parsed.hasIdentifiedAsset &&
      parsed.hasEconomicBenefit &&
      parsed.hasRightToDirect &&
      !parsed.supplierSubstitutionRight;

    const assessmentResult = containsLease ? 'CONTAINS_LEASE' : 'SERVICE_CONTRACT';

    const measurement = calculateLeaseMeasurement({
      paymentAmount: parsed.paymentAmount,
      leaseTermMonths: parsed.leaseTermMonths,
      paymentFrequency: parsed.paymentFrequency,
      paymentTiming: parsed.paymentTiming,
      discountRateAnnualPct: parsed.discountRateAnnual,
      initialDirectCosts: parsed.initialDirectCosts,
      prepaidLease: parsed.prepaidLease,
      leaseIncentives: parsed.leaseIncentives,
      restorationObligation: parsed.restorationObligation,
      commencementDate: parsed.commencementDate,
    });

    const contractNumber = `LSE-${access.company!.code}-${Math.floor(100 + Math.random() * 899)}`;

    const createdLease = await db.transaction(async (tx) => {
      const [lease] = await tx
        .insert(leaseContracts)
        .values({
          companyId: parsed.companyId,
          contractNumber,
          contractTitle: parsed.contractTitle,
          lessorName: parsed.lessorName,
          assetDescription: parsed.assetDescription,
          commencementDate: parsed.commencementDate,
          endDate: parsed.endDate,
          leaseTermMonths: parsed.leaseTermMonths,
          paymentAmount: parsed.paymentAmount.toFixed(2),
          paymentFrequency: parsed.paymentFrequency,
          paymentTiming: parsed.paymentTiming,
          discountRateAnnual: parsed.discountRateAnnual.toFixed(4),
          initialDirectCosts: parsed.initialDirectCosts.toFixed(2),
          prepaidLease: parsed.prepaidLease.toFixed(2),
          leaseIncentives: parsed.leaseIncentives.toFixed(2),
          restorationObligation: parsed.restorationObligation.toFixed(2),
          hasIdentifiedAsset: parsed.hasIdentifiedAsset,
          hasEconomicBenefit: parsed.hasEconomicBenefit,
          hasRightToDirect: parsed.hasRightToDirect,
          supplierSubstitutionRight: parsed.supplierSubstitutionRight,
          assessmentResult,
          initialLiability: containsLease ? measurement.initialLiability.toFixed(2) : '0.00',
          initialRouAsset: containsLease ? measurement.initialRouAsset.toFixed(2) : '0.00',
          outstandingLiability: containsLease ? measurement.initialLiability.toFixed(2) : '0.00',
          rouCarryingAmount: containsLease ? measurement.initialRouAsset.toFixed(2) : '0.00',
          currentLiability: containsLease ? measurement.currentLiability.toFixed(2) : '0.00',
          nonCurrentLiability: containsLease ? measurement.nonCurrentLiability.toFixed(2) : '0.00',
          renewalOptionNotes: parsed.renewalOptionNotes,
          terminationClauseNotes: parsed.terminationClauseNotes,
          status: containsLease ? 'ACTIVE' : 'SERVICE_EXEMPT',
          humanValidated: true,
        })
        .returning();

      if (containsLease) {
        await tx.insert(leaseAmortizationSchedules).values(
          measurement.schedule.map((row) => ({
            leaseId: lease.id,
            companyId: parsed.companyId,
            bookCode: 'PSAK',
            periodNumber: row.periodNumber,
            periodDate: row.periodDate,
            openingLiability: row.openingLiability.toFixed(2),
            leasePayment: row.leasePayment.toFixed(2),
            interestExpense: row.interestExpense.toFixed(2),
            principalReduction: row.principalReduction.toFixed(2),
            closingLiability: row.closingLiability.toFixed(2),
            rouDepreciation: row.rouDepreciation.toFixed(2),
            closingRouAsset: row.closingRouAsset.toFixed(2),
            paymentStatus: 'SCHEDULED',
          }))
        );
      }

      return lease;
    });

    if (containsLease && measurement.initialLiability > 0) {
      await postBalancedJournalEvent({
        companyId: parsed.companyId,
        bookCode: 'PSAK',
        sourceModule: 'LEASE',
        sourceRecordId: createdLease.id,
        eventType: 'LEASE_INITIAL_RECOGNITION',
        periodCode: leasePeriodCode,
        postingDate: parsed.commencementDate,
        description: `Initial recognition ROU & Lease Liability (${contractNumber})`,
        idempotencyKey: `LEASE-INIT-${createdLease.id}`,
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        adapter: 'GL',
        lines: [
          { accountCode: '1610', accountName: 'Right-of-Use Asset', debit: measurement.initialRouAsset, credit: 0 },
          { accountCode: '2410', accountName: 'Lease Liability', debit: 0, credit: measurement.initialLiability },
          ...(parsed.initialDirectCosts + parsed.prepaidLease > 0
            ? [
                {
                  accountCode: '1110',
                  accountName: 'Cash / Prepaid Direct Costs',
                  debit: 0,
                  credit: round2(parsed.initialDirectCosts + parsed.prepaidLease),
                },
              ]
            : []),
        ],
      });
    }

    res.status(201).json(createdLease);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/leases/:id/pay-period', requireAuth, async (req: AuthRequest, res) => {
  try {
    const leaseId = String(req.params.id);
    const scheduleId = req.body.scheduleId as string;

    const schedRows = await db
      .select()
      .from(leaseAmortizationSchedules)
      .where(and(eq(leaseAmortizationSchedules.id, scheduleId), eq(leaseAmortizationSchedules.leaseId, leaseId)))
      .limit(1);

    if (!schedRows[0]) return res.status(404).json({ error: 'Schedule row not found' });
    const row = schedRows[0];
    if (row.paymentStatus === 'PAID') return res.status(400).json({ error: 'Period already paid' });

    const access = await verifyCompanyAccess(req.dbUser!.id, row.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'LEASE_WRITE', res)) return;
    const payPeriodCode = row.periodDate.slice(0, 7);
    await assertAccountingPeriodOpen(row.companyId, payPeriodCode);

    await db
      .update(leaseAmortizationSchedules)
      .set({ paymentStatus: 'PAID' })
      .where(eq(leaseAmortizationSchedules.id, row.id));

    await db
      .update(leaseContracts)
      .set({
        outstandingLiability: row.closingLiability,
        rouCarryingAmount: row.closingRouAsset,
      })
      .where(eq(leaseContracts.id, leaseId));

    const interest = parseFloat(row.interestExpense);
    const principal = parseFloat(row.principalReduction);
    const payment = parseFloat(row.leasePayment);
    const rouDepr = parseFloat(row.rouDepreciation);

    await postBalancedJournalEvent({
      companyId: row.companyId,
      bookCode: 'PSAK',
      sourceModule: 'LEASE',
      sourceRecordId: row.id,
      eventType: 'LEASE_PAYMENT_AND_ROU_DEPR',
      periodCode: payPeriodCode,
      postingDate: row.periodDate,
      description: `Lease payment Period #${row.periodNumber}, Interest & ROU Depreciation`,
      idempotencyKey: `LEASE-PAY-${row.id}`,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      adapter: 'AP',
      lines: [
        { accountCode: '6510', accountName: 'Lease Interest Expense', debit: interest, credit: 0 },
        { accountCode: '2410', accountName: 'Lease Liability Principal Reduction', debit: principal, credit: 0 },
        { accountCode: '1110', accountName: 'Cash / AP Lease Payment', debit: 0, credit: payment },
        { accountCode: '6120', accountName: 'ROU Asset Depreciation Expense', debit: rouDepr, credit: 0 },
        { accountCode: '1690', accountName: 'Accumulated Depreciation — ROU Asset', debit: 0, credit: rouDepr },
      ],
    });

    res.json({ success: true, scheduleId: row.id });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 9. CAPEX Budgets
app.get('/api/capex', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const rows = await db
      .select()
      .from(capexBudgets)
      .where(inArray(capexBudgets.companyId, scope.companyIds));
    res.json(rows);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.post('/api/capex', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      fiscalYear: z.number().int().default(2026),
      department: z.string().min(2),
      categoryName: z.string().min(2),
      budgetAmount: z.number().positive(),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'CAPEX_WRITE', res)) return;

    const [created] = await db
      .insert(capexBudgets)
      .values({
        companyId: parsed.companyId,
        fiscalYear: parsed.fiscalYear,
        department: parsed.department,
        categoryName: parsed.categoryName,
        budgetAmount: parsed.budgetAmount.toFixed(2),
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 10. Centralized Accounting Ledger, Journals, Approvals, Integration Logs & Audit Logs
app.get('/api/accounting/ledger', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );

    const [events, entries, approvals, integrations, audits] = await Promise.all([
      db.select().from(accountingEvents).where(inArray(accountingEvents.companyId, scope.companyIds)).orderBy(desc(accountingEvents.createdAt)),
      db.query.journalEntries.findMany({
        where: inArray(journalEntries.companyId, scope.companyIds),
        orderBy: desc(journalEntries.createdAt),
        with: { lines: true },
      }),
      db.select().from(approvalRequests).where(inArray(approvalRequests.companyId, scope.companyIds)).orderBy(desc(approvalRequests.createdAt)),
      db.select().from(integrationLogs).where(inArray(integrationLogs.companyId, scope.companyIds)).orderBy(desc(integrationLogs.createdAt)),
      db.select().from(auditLogs).where(inArray(auditLogs.companyId, scope.companyIds)).orderBy(desc(auditLogs.createdAt)).limit(50),
    ]);

    res.json({ events, entries, approvals, integrations, audits });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.post('/api/approvals/:id/decide', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const decision = z.enum(['APPROVED', 'REJECTED']).parse(req.body.decision);
    const notes = (req.body.notes as string) || '';

    if (!z.string().uuid().safeParse(id).success) {
      return res.status(400).json({ error: 'INVALID_APPROVAL_UUID' });
    }

    const rows = await db.select().from(approvalRequests).where(eq(approvalRequests.id, id)).limit(1);
    if (!rows[0]) return res.status(404).json({ error: 'Approval request not found' });
    const access = await verifyCompanyAccess(req.dbUser!.id, rows[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });

    if (rows[0].status !== 'PENDING') {
      return res.status(409).json({ error: `Approval request already finalized (${rows[0].status}).` });
    }

    const authority = checkApprovalAuthority({
      actorRole: access.role,
      actorEmail: req.dbUser!.email,
      requestedBy: rows[0].requestedBy,
      requiredRole: rows[0].requiredRole,
      amount: Number(rows[0].amount),
    });
    if (!authority.allowed) {
      return res.status(403).json({
        error: authority.reason || 'Approval denied by governance policy.',
        code: 'GOVERNANCE_FORBIDDEN',
      });
    }

    const [updated] = await db
      .update(approvalRequests)
      .set({
        status: decision,
        reviewedBy: req.dbUser!.email,
        reviewNotes: notes,
        reviewedAt: new Date(),
      })
      .where(eq(approvalRequests.id, id))
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      companyId: updated.companyId,
      action: `APPROVAL_${decision}`,
      entity: 'approval_requests',
      recordId: updated.id,
      beforeValue: { status: rows[0].status },
      afterValue: { status: decision, notes },
      reason: notes || `Workflow ${decision} by ${req.dbUser!.email}`,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 11. AI Financial Intelligence & Lease Contract Extraction (Gemini API)
app.get('/api/ai/insights', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const rows = await db
      .select()
      .from(aiInsights)
      .where(inArray(aiInsights.companyId, scope.companyIds))
      .orderBy(desc(aiInsights.createdAt));
    res.json(rows);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.post('/api/ai/analyze', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      module: z.string().default('Executive AI Briefing'),
      question: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed || !access.company) return res.status(403).json({ error: 'Forbidden' });

    const [assetRows, bookRows, leaseRows, capexRows, maintRows, cipRows] = await Promise.all([
      db.select().from(assets).where(eq(assets.companyId, parsed.companyId)),
      db.select().from(assetBooks).where(eq(assetBooks.companyId, parsed.companyId)),
      db.select().from(leaseContracts).where(eq(leaseContracts.companyId, parsed.companyId)),
      db.select().from(capexBudgets).where(eq(capexBudgets.companyId, parsed.companyId)),
      db.select().from(maintenanceWorkOrders).where(eq(maintenanceWorkOrders.companyId, parsed.companyId)),
      db.select().from(cipProjects).where(eq(cipProjects.companyId, parsed.companyId)),
    ]);

    const snapshot = {
      companyName: access.company.name,
      totalAssetsCount: assetRows.length,
      totalAcquisitionCost: round2(assetRows.reduce((s, a) => s + parseFloat(a.acquisitionCost), 0)),
      psakNetBookValue: round2(bookRows.filter((b) => b.bookCode === 'PSAK').reduce((s, b) => s + parseFloat(b.netBookValue), 0)),
      ifrsNetBookValue: round2(bookRows.filter((b) => b.bookCode === 'IFRS').reduce((s, b) => s + parseFloat(b.netBookValue), 0)),
      fiscalNetBookValue: round2(bookRows.filter((b) => b.bookCode === 'FISCAL').reduce((s, b) => s + parseFloat(b.netBookValue), 0)),
      activeLeasesCount: leaseRows.filter((l) => l.status === 'ACTIVE').length,
      totalLeaseLiability: round2(leaseRows.reduce((s, l) => s + parseFloat(l.outstandingLiability), 0)),
      totalRouAsset: round2(leaseRows.reduce((s, l) => s + parseFloat(l.rouCarryingAmount), 0)),
      totalCapexBudget: round2(capexRows.reduce((s, c) => s + parseFloat(c.budgetAmount), 0)),
      totalCapexActual: round2(capexRows.reduce((s, c) => s + parseFloat(c.actualAmount), 0)),
      maintenanceCostTotal: round2(maintRows.reduce((s, m) => s + parseFloat(m.totalCost), 0)),
      underMaintenanceCount: assetRows.filter((a) => a.status === 'UNDER_MAINTENANCE').length,
      cipTotalSpend: round2(
        cipRows.reduce(
          (s, p) =>
            s + parseFloat(p.materialCost) + parseFloat(p.laborCost) + parseFloat(p.contractorCost) + parseFloat(p.overheadCost),
          0
        )
      ),
    };

    const insight = await generateGroundedFinancialInsight(
      parsed.module,
      parsed.question || '',
      snapshot
    );

    const [saved] = await db
      .insert(aiInsights)
      .values({
        companyId: parsed.companyId,
        module: parsed.module,
        title: insight.title,
        whatSummary: insight.whatSummary,
        soWhatImpact: insight.soWhatImpact,
        whyCause: insight.whyCause,
        nowWhatAction: insight.nowWhatAction,
        evidenceJson: { snapshot, evidenceItems: insight.evidenceItems },
        confidencePct: Math.min(99, Math.max(50, insight.confidencePct || 85)),
        modelUsed: 'gemini-4-hydrogen',
        humanApprovalStatus: 'PENDING_REVIEW',
      })
      .returning();

    res.status(201).json(saved);
  } catch (error: any) {
    console.error('AI analysis failed:', error);
    res.status(500).json({ error: error.message || 'AI analysis failed.' });
  }
});

app.post('/api/ai/extract-lease', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ contractText: z.string().min(20) });
    const { contractText } = schema.parse(req.body);
    const extracted = await extractLeaseTermsFromText(contractText);
    res.json({ extracted, requiresHumanValidation: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Lease contract extraction failed.' });
  }
});

app.post('/api/ai/insights/:id/review', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    if (!z.string().uuid().safeParse(id).success) {
      return res.status(400).json({ error: 'INVALID_INSIGHT_UUID' });
    }
    const status = z.enum(['ACKNOWLEDGED', 'DISMISSED']).parse(req.body.status);

    const existing = await db.select().from(aiInsights).where(eq(aiInsights.id, id)).limit(1);
    if (!existing[0]) return res.status(404).json({ error: 'AI insight not found' });

    const access = await verifyCompanyAccess(req.dbUser!.id, existing[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'AI_INSIGHT_REVIEW', res)) return;

    const [updated] = await db
      .update(aiInsights)
      .set({ humanApprovalStatus: status, feedbackNote: `Reviewed by ${req.dbUser!.email}` })
      .where(eq(aiInsights.id, id))
      .returning();
    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 12. PART 20 Feature Availability Audit Registry & PART 18.5 Live Test Suite
app.get('/api/audit/feature-registry', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const [phases, features, gates] = await Promise.all([
      db.select().from(phaseRegistry).orderBy(phaseRegistry.phaseNumber),
      db.select().from(featureRegistry).orderBy(featureRegistry.phaseNumber, featureRegistry.featureCode),
      db.select().from(phaseGateResults),
    ]);
    res.json({ phases, features, gates });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to load feature registry.' });
  }
});

app.post('/api/audit/run-tests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const testResults = runStandardAccountingTests();

    // Also verify Multi-Company Isolation & Database Connectivity Live
    const dbCheck = await db.select().from(companies);
    const unbalancedJournals = (await db.select().from(journalEntries)).filter(
      (j) => Math.abs(parseFloat(j.totalDebit) - parseFloat(j.totalCredit)) > 0.01
    );

    testResults.push({
      testId: 'SEC-TEST-01',
      name: 'Database Journal Balance Integrity & Multi-Company Entities',
      passed: unbalancedJournals.length === 0 && dbCheck.length >= 1,
      expected: '0 unbalanced journals in PostgreSQL; >= 1 company registered',
      actual: `${unbalancedJournals.length} unbalanced journals | ${dbCheck.length} active companies`,
      details: 'Live PostgreSQL audit across all posted journal_entries.',
    });

    res.json({
      executedAt: new Date().toISOString(),
      executedBy: req.dbUser!.email,
      totalTests: testResults.length,
      passedTests: testResults.filter((t) => t.passed).length,
      results: testResults,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Verification suite failed.' });
  }
});

// 13. Enterprise Multi-Industry Data Simulation Engine
const IndustryCodeSchema = z.enum([
  'MINING',
  'AVIATION',
  'HEALTHCARE',
  'TELECOM',
  'AGRI_PALM',
  'RENEWABLE',
]);

app.get('/api/simulations/catalog', requireAuth, async (req: AuthRequest, res) => {
  try {
    const catalog = await getIndustrySimulationCatalog(req.dbUser!.id);
    res.json(catalog);
  } catch (error: any) {
    console.error('Simulation catalog error:', error);
    res.status(500).json({ error: 'Failed to load industry simulation catalog.' });
  }
});

app.post('/api/simulations/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      industryCode: IndustryCodeSchema,
      scaleMode: z.enum(['STANDARD', 'ENTERPRISE_SCALE']).default('STANDARD'),
      includeDecDepreciationRun: z.boolean().default(true),
      replaceExisting: z.boolean().default(true),
    });
    const parsed = schema.parse(req.body);

    const result = await runIndustrySimulation({
      industryCode: parsed.industryCode as IndustryCode,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      scaleMode: parsed.scaleMode,
      includeDecDepreciationRun: parsed.includeDecDepreciationRun,
      replaceExisting: parsed.replaceExisting,
    });

    res.status(201).json(result);
  } catch (error: any) {
    console.error('Simulation generation failed:', error);
    res.status(400).json({ error: error.message || 'Failed to generate industry simulation.' });
  }
});

app.delete('/api/simulations/:industryCode', requireAuth, async (req: AuthRequest, res) => {
  try {
    const industryCode = IndustryCodeSchema.parse(String(req.params.industryCode));
    const result = await deleteIndustrySimulation(
      industryCode as IndustryCode,
      req.dbUser!.id,
      req.dbUser!.email
    );
    res.json(result);
  } catch (error: any) {
    console.error('Simulation cleanup failed:', error);
    res.status(400).json({ error: error.message || 'Failed to clear industry simulation.' });
  }
});

// 14. Universal Web System Audit Engine (UWSAE)
const UwsaeDimensionEnum = z.enum([
  'functional',
  'security',
  'performance',
  'code_quality',
  'reliability',
  'accessibility',
  'compatibility',
  'deployment',
]);

app.get('/api/uwsae/discovery', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const discovery = scanRepositoryIntelligence(process.cwd());
    res.json(discovery);
  } catch (error: any) {
    console.error('UWSAE discovery failed:', error);
    res.status(500).json({ error: error.message || 'UWSAE discovery scan failed.' });
  }
});

app.get('/api/uwsae/history', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const history = await loadAuditHistory(20);
    res.json({ runs: history, control: getUwsaeExecutionControl() });
  } catch (error: any) {
    console.error('UWSAE history load failed:', error);
    res.status(500).json({ error: error.message || 'Failed to load audit history.' });
  }
});

app.post('/api/uwsae/run', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      environment: z.enum(['development', 'staging', 'production-like']).default('development'),
      modules: z.array(UwsaeDimensionEnum).optional(),
      concurrency: z.number().int().min(1).max(25).default(10),
      companyId: z.string().uuid().optional().nullable(),
      clientVitals: z.any().optional().nullable(),
    });
    const parsed = schema.parse(req.body || {});
    const activePort = Number(process.env.PORT) || 3000;

    const run = await executeUwsaeAudit({
      port: activePort,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      companyId: parsed.companyId ?? null,
      environment: parsed.environment as AuditEnvironment,
      modules: parsed.modules as AuditDimensionId[] | undefined,
      concurrency: parsed.concurrency,
      clientVitals: (parsed.clientVitals as ClientWebVitalsTelemetry | null) ?? null,
    });

    res.status(201).json(run);
  } catch (error: any) {
    console.error('UWSAE execution failed:', error);
    res.status(400).json({ error: error.message || 'UWSAE audit execution failed.' });
  }
});

app.post('/api/uwsae/runs/:id/rerun-failed', requireAuth, async (req: AuthRequest, res) => {
  try {
    const previousRunId = String(req.params.id);
    const activePort = Number(process.env.PORT) || 3000;
    const run = await rerunFailedFromPreviousRun({
      previousRunId,
      port: activePort,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      companyId: (req.body?.companyId as string) || null,
      clientVitals: (req.body?.clientVitals as ClientWebVitalsTelemetry | null) ?? null,
    });
    res.status(201).json(run);
  } catch (error: any) {
    console.error('UWSAE rerun-failed error:', error);
    res.status(400).json({ error: error.message || 'Failed to rerun failed UWSAE modules.' });
  }
});

app.post('/api/uwsae/control', requireAuth, async (req: AuthRequest, res) => {
  try {
    const action = z.enum(['PAUSE', 'RESUME', 'STOP']).parse(req.body?.action);
    res.json(setUwsaeExecutionControl(action));
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Invalid control action.' });
  }
});

app.get('/api/uwsae/self-audit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const activePort = Number(process.env.PORT) || 3000;
    const selfAudit = await runUwsaeSelfAudit({
      port: activePort,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      companyId: null,
    });
    res.json(selfAudit);
  } catch (error: any) {
    console.error('UWSAE self-audit failed:', error);
    res.status(500).json({ error: error.message || 'UWSAE self-audit failed.' });
  }
});

// 15. Enterprise Development Control Center & Versioned Fiscal Policies (Section 6 & Domain 22)
app.get('/api/dev-control/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    let data = await getDevelopmentControlDashboardData();
    if (data.modules.length === 0) {
      data = await syncDevelopmentControlFromCodebase({
        auditorEmail: req.dbUser!.email,
        runAccountingVerification: true,
      });
    }
    res.json(data);
  } catch (error: any) {
    console.error('Dev control dashboard error:', error);
    res.status(500).json({ error: error.message || 'Failed to load Development Control Center.' });
  }
});

app.post('/api/dev-control/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const runAccountingVerification = req.body?.runAccountingVerification !== false;
    const data = await syncDevelopmentControlFromCodebase({
      auditorEmail: req.dbUser!.email,
      runAccountingVerification,
    });
    res.json(data);
  } catch (error: any) {
    console.error('Dev control sync error:', error);
    res.status(500).json({ error: error.message || 'Failed to sync Development Control registry.' });
  }
});

app.post('/api/dev-control/features/:code/activate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const featureCode = decodeURIComponent(String(req.params.code));
    const schema = z.object({
      activationStatus: z.boolean(),
      reason: z.string().optional(),
    });
    const parsed = schema.parse(req.body || {});
    const updated = await toggleFeatureActivation({
      featureCode,
      activationStatus: parsed.activationStatus,
      auditorEmail: req.dbUser!.email,
      reason: parsed.reason,
    });
    res.json(updated);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => i.message).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to update feature activation.' });
  }
});

app.post('/api/dev-control/phases/:phaseNumber/approve', requireAuth, async (req: AuthRequest, res) => {
  try {
    const phaseNumber = Number(req.params.phaseNumber);
    if (!Number.isInteger(phaseNumber) || phaseNumber < 0 || phaseNumber > 14) {
      return res.status(400).json({ error: 'Invalid phase number (0–14).' });
    }
    const schema = z.object({
      decision: z.enum(['APPROVED', 'REJECTED']),
      notes: z.string().optional(),
    });
    const parsed = schema.parse(req.body || {});
    const updated = await approvePhaseGate({
      phaseNumber,
      decision: parsed.decision,
      reviewerEmail: req.dbUser!.email,
      notes: parsed.notes,
    });
    res.json(updated);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => i.message).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Phase gate approval failed.' });
  }
});

app.get('/api/fiscal/policies', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDefaultFiscalPoliciesSeeded();
    const memberships = await db
      .select({ companyId: companyMemberships.companyId })
      .from(companyMemberships)
      .where(eq(companyMemberships.userId, req.dbUser!.id));
    const authorizedCompanyIds = memberships.map((m) => m.companyId);
    if (authorizedCompanyIds.length === 0) return res.json([]);

    const rows = await db
      .select()
      .from(fiscalPolicies)
      .where(inArray(fiscalPolicies.companyId, authorizedCompanyIds))
      .orderBy(fiscalPolicies.fiscalGroup);
    res.json(rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load fiscal policies.' });
  }
});

app.post('/api/fiscal/policies', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      fiscalGroup: z.string().min(2),
      groupName: z.string().min(3),
      usefulLifeYears: z.number().int().positive(),
      straightLineRatePct: z.number().nonnegative(),
      decliningRatePct: z.number().nonnegative(),
      effectiveDate: z.string().min(8),
      regulationRef: z.string().min(3),
      version: z.string().min(2),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ORG_ADMIN', res)) return;

    const [created] = await db
      .insert(fiscalPolicies)
      .values({
        companyId: parsed.companyId,
        fiscalGroup: parsed.fiscalGroup.toUpperCase(),
        groupName: parsed.groupName,
        usefulLifeYears: parsed.usefulLifeYears,
        straightLineRatePct: parsed.straightLineRatePct.toFixed(2),
        decliningRatePct: parsed.decliningRatePct.toFixed(2),
        effectiveDate: parsed.effectiveDate,
        regulationRef: parsed.regulationRef,
        version: parsed.version,
        isActive: true,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => i.message).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Failed to create fiscal policy.' });
  }
});

// 16. Batch Fixed Asset Importer (Data Input Module)
app.post('/api/assets/batch', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemSchema = z.object({
      categoryId: z.string().uuid(),
      assetName: z.string().min(2),
      description: z.string().optional(),
      branch: z.string().default('HQ'),
      department: z.string().default('Operations'),
      costCenter: z.string().default('CC-100'),
      location: z.string().default('Main Facility'),
      custodian: z.string().default('Asset Custodian'),
      acquisitionDate: z.string(),
      availableForUseDate: z.string().optional(),
      acquisitionCost: z.number().positive(),
      residualValue: z.number().nonnegative().default(0),
      usefulLifeMonths: z.number().int().positive(),
      depreciationMethod: z
        .enum([
          'STRAIGHT_LINE',
          'DECLINING_BALANCE',
          'DOUBLE_DECLINING',
          'UNITS_OF_PRODUCTION',
          'COMPONENT_BASED',
        ])
        .default('STRAIGHT_LINE'),
    });
    const schema = z.object({
      companyId: z.string().uuid(),
      items: z.array(itemSchema).min(1).max(100),
    });
    const parsed = schema.parse(req.body);
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;

    const threshold = parseFloat(access.company!.capitalizationThreshold);
    for (const item of parsed.items) {
      if (item.acquisitionCost < threshold) {
        return res.status(400).json({
          error: `Asset "${item.assetName}" cost Rp${item.acquisitionCost.toLocaleString('id-ID')} is below company threshold (Rp${threshold.toLocaleString('id-ID')}).`,
        });
      }
    }

    const books = await db
      .select()
      .from(accountingBooks)
      .where(eq(accountingBooks.companyId, parsed.companyId));

    const insertedAssets = await db.transaction(async (tx) => {
      const results = [];
      for (let i = 0; i < parsed.items.length; i += 1) {
        const item = parsed.items[i];
        const codeSuffix = `${Date.now().toString().slice(-4)}${String(i + 1).padStart(2, '0')}`;
        const assetCode = `FA-${access.company!.code}-${codeSuffix}`;
        const availDate = item.availableForUseDate || item.acquisitionDate;

        const [asset] = await tx
          .insert(assets)
          .values({
            companyId: parsed.companyId,
            categoryId: item.categoryId,
            assetCode,
            assetName: item.assetName,
            description: item.description || '',
            branch: item.branch,
            department: item.department,
            costCenter: item.costCenter,
            location: item.location,
            custodian: item.custodian,
            barcode: `QR-${assetCode}`,
            acquisitionDate: item.acquisitionDate,
            availableForUseDate: availDate,
            acquisitionCost: item.acquisitionCost.toFixed(2),
            residualValue: item.residualValue.toFixed(2),
            usefulLifeMonths: item.usefulLifeMonths,
            depreciationMethod: item.depreciationMethod,
          })
          .returning();

        for (const b of books) {
          const life = b.bookCode === 'FISCAL' ? 96 : item.usefulLifeMonths;
          const resVal = b.bookCode === 'FISCAL' ? 0 : item.residualValue;
          const method = b.bookCode === 'FISCAL' ? 'DOUBLE_DECLINING' : item.depreciationMethod;

          await tx.insert(assetBooks).values({
            assetId: asset.id,
            companyId: parsed.companyId,
            bookId: b.id,
            bookCode: b.bookCode,
            costBasis: item.acquisitionCost.toFixed(2),
            residualValue: resVal.toFixed(2),
            usefulLifeMonths: life,
            depreciationMethod: method,
            netBookValue: item.acquisitionCost.toFixed(2),
          });
        }

        results.push(asset);
      }
      return results;
    });

    for (const a of insertedAssets) {
      const cost = parseFloat(a.acquisitionCost);
      await postBalancedJournalEvent({
        companyId: parsed.companyId,
        bookCode: 'PSAK',
        sourceModule: 'ASSET',
        sourceRecordId: a.id,
        eventType: 'ASSET_CAPITALIZATION',
        periodCode: a.acquisitionDate.slice(0, 7),
        postingDate: a.acquisitionDate,
        description: `Batch capitalize ${a.assetName} (${a.assetCode})`,
        idempotencyKey: `CAP-BATCH-${a.id}-PSAK`,
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        adapter: 'AP',
        lines: [
          { accountCode: '1510', accountName: 'Fixed Assets', costCenter: a.costCenter, debit: cost, credit: 0 },
          { accountCode: '2110', accountName: 'Accounts Payable / Clearing', costCenter: a.costCenter, debit: 0, credit: cost },
        ],
      });
    }

    res.status(201).json({ count: insertedAssets.length, assets: insertedAssets });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Batch asset import failed.' });
  }
});

// 17. Universal Enterprise Synthetic Data Generator & Simulation Engine
const SyntheticDomainSchema = z.enum([
  'ENTERPRISE_MIXED',
  'MINING',
  'MANUFACTURING',
  'LOGISTICS',
  'HEALTHCARE',
  'ENERGY',
  'TELECOM',
  'AVIATION',
]);
const SyntheticModuleSchema = z.enum([
  'FULL_SUITE',
  'ASSET_LEDGER',
  'LEASE_PSAK116',
  'LIFECYCLE_OPS',
  'CAPEX_GL',
]);
const SyntheticScenarioSchema = z.enum([
  'BASE_CASE',
  'BULL_CASE',
  'BEAR_CASE',
  'STRESS_TEST',
  'RECOVERY_CASE',
]);
const SyntheticFreqSchema = z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY']);

app.get('/api/synthetic/overview', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const overview = await getSyntheticOverview();
    res.json({
      ...overview,
      scenarios: Object.values(SCENARIO_PRESETS),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load synthetic overview.' });
  }
});

app.post('/api/synthetic/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(120).optional(),
      industryDomain: SyntheticDomainSchema.default('ENTERPRISE_MIXED'),
      moduleScope: SyntheticModuleSchema.default('FULL_SUITE'),
      scenario: SyntheticScenarioSchema.default('BASE_CASE'),
      seed: z.number().int().min(1).max(2147483647).default(202601),
      targetRecords: z.number().int().min(100).max(2000000).default(1000),
      dateStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2025-01-01'),
      dateEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('2026-12-31'),
      frequency: SyntheticFreqSchema.default('MONTHLY'),
      storageMode: z.enum(['AUTO', 'POSTGRES_FULL', 'HYBRID_STREAM']).default('AUTO'),
      scenarioOverrides: z.record(z.string(), z.number()).optional(),
      waitForCompletion: z.boolean().default(false),
    });
    const parsed = schema.parse(req.body || {});

    const started = await startOrResumeSyntheticGeneration({
      name: parsed.name,
      industryDomain: parsed.industryDomain,
      moduleScope: parsed.moduleScope,
      scenario: parsed.scenario,
      seed: parsed.seed,
      targetRecords: parsed.targetRecords,
      dateStart: parsed.dateStart,
      dateEnd: parsed.dateEnd,
      frequency: parsed.frequency,
      storageMode: parsed.storageMode,
      scenarioOverrides: parsed.scenarioOverrides as any,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      runType: 'GENERATE',
    });

    if (parsed.waitForCompletion && started.awaitCompletion) {
      await started.awaitCompletion;
    }

    const [latestDataset] = await db
      .select()
      .from(syntheticDatasets)
      .where(eq(syntheticDatasets.id, started.dataset.id))
      .limit(1);
    const [latestRun] = await db
      .select()
      .from(syntheticGenerationRuns)
      .where(eq(syntheticGenerationRuns.id, started.run.id))
      .limit(1);

    res.status(201).json({
      dataset: latestDataset || started.dataset,
      run: latestRun || started.run,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Synthetic generation failed.' });
  }
});

app.get('/api/synthetic/jobs/:id/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const runId = String(req.params.id);
    if (!z.string().uuid().safeParse(runId).success) {
      return res.status(400).json({ error: 'Invalid run UUID.' });
    }
    const [run] = await db
      .select()
      .from(syntheticGenerationRuns)
      .where(eq(syntheticGenerationRuns.id, runId))
      .limit(1);
    if (!run) return res.status(404).json({ error: 'Run not found.' });

    const live = getLiveJobControlState(runId);
    const [dataset] = await db
      .select()
      .from(syntheticDatasets)
      .where(eq(syntheticDatasets.id, run.datasetId))
      .limit(1);

    res.json({
      run: live
        ? {
            ...run,
            status: live.status,
            processedRecords: live.processedRecords,
            progressPct: Math.min(100, (live.processedRecords / Math.max(1, run.targetRecords)) * 100).toFixed(2),
            recordsPerSec: live.recordsPerSec.toFixed(2),
            peakMemoryMb: live.peakMemoryMb.toFixed(2),
          }
        : run,
      dataset,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to read job status.' });
  }
});

app.post('/api/synthetic/jobs/:id/control', requireAuth, async (req: AuthRequest, res) => {
  try {
    const runId = String(req.params.id);
    const action = z.enum(['PAUSE', 'RESUME', 'CANCEL']).parse(req.body?.action);
    const state = controlSyntheticJob(runId, action);
    if (!state) {
      return res.status(404).json({ error: 'Active background job not found or already finished.' });
    }
    res.json({ status: 'OK', action, job: state });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Invalid control action.' });
  }
});

app.post('/api/synthetic/datasets/:id/regenerate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const datasetId = String(req.params.id);
    const [ds] = await db
      .select()
      .from(syntheticDatasets)
      .where(eq(syntheticDatasets.id, datasetId))
      .limit(1);
    if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

    const schema = z.object({
      seed: z.number().int().min(1).max(2147483647).optional(),
      scenario: SyntheticScenarioSchema.optional(),
      targetRecords: z.number().int().min(100).max(2000000).optional(),
    });
    const parsed = schema.parse(req.body || {});

    const started = await startOrResumeSyntheticGeneration({
      datasetId: ds.id,
      industryDomain: ds.industryDomain as any,
      moduleScope: ds.moduleScope as any,
      scenario: (parsed.scenario || ds.scenario) as any,
      seed: parsed.seed ?? ds.seed,
      targetRecords: parsed.targetRecords ?? ds.targetRecords,
      dateStart: ds.dateStart,
      dateEnd: ds.dateEnd,
      frequency: ds.frequency as any,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      runType: 'REGENERATE',
    });

    res.json({ dataset: started.dataset, run: started.run });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Regeneration failed.' });
  }
});

app.post('/api/synthetic/datasets/:id/append', requireAuth, async (req: AuthRequest, res) => {
  try {
    const datasetId = String(req.params.id);
    const [ds] = await db
      .select()
      .from(syntheticDatasets)
      .where(eq(syntheticDatasets.id, datasetId))
      .limit(1);
    if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

    const additionalRecords = z.number().int().min(100).max(500000).default(1000).parse(req.body?.additionalRecords);

    const started = await startOrResumeSyntheticGeneration({
      datasetId: ds.id,
      industryDomain: ds.industryDomain as any,
      moduleScope: ds.moduleScope as any,
      scenario: ds.scenario as any,
      seed: ds.seed + ds.version * 101,
      targetRecords: additionalRecords,
      dateStart: ds.dateStart,
      dateEnd: ds.dateEnd,
      frequency: ds.frequency as any,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      runType: 'APPEND',
    });

    res.json({ dataset: started.dataset, run: started.run });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Append failed.' });
  }
});

app.post('/api/synthetic/datasets/:id/validate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const datasetId = String(req.params.id);
    const report = await validateSyntheticDataset(datasetId);
    res.json(report);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Validation failed.' });
  }
});

app.delete('/api/synthetic/datasets/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const datasetId = String(req.params.id);
    const result = await deleteSyntheticDataset(datasetId);
    res.json({ status: 'DELETED', ...result });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to delete synthetic dataset.' });
  }
});

app.post('/api/synthetic/reset-all', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const result = await resetAllSyntheticData();
    res.json({ status: 'SYNTHETIC_RESET_COMPLETE', ...result });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to reset synthetic datasets.' });
  }
});

app.get('/api/synthetic/datasets/:id/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const datasetId = String(req.params.id);
    const format = z.enum(['csv', 'json', 'excel']).default('csv').parse(req.query.format || 'csv');
    await streamSyntheticExport(datasetId, format, res);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Export failed.' });
  }
});

app.post('/api/synthetic/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(120),
      domain: SyntheticDomainSchema.default('ENTERPRISE_MIXED'),
      scenario: SyntheticScenarioSchema.default('BASE_CASE'),
      records: z
        .array(
          z.object({
            assetName: z.string().min(2),
            acquisitionCost: z.number().positive(),
            residualValue: z.number().nonnegative().optional(),
            usefulLifeMonths: z.number().int().positive().optional(),
            acquisitionDate: z.string().optional(),
            department: z.string().optional(),
            method: z.string().optional(),
          })
        )
        .min(1)
        .max(2000),
    });
    const parsed = schema.parse(req.body);
    const result = await importSyntheticRecords({
      ...parsed,
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
    });
    res.status(201).json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    }
    res.status(400).json({ error: error.message || 'Synthetic import failed.' });
  }
});

app.post('/api/synthetic/tests/run', requireAuth, async (req: AuthRequest, res) => {
  try {
    const include100kDbTest = Boolean(req.body?.include100kDbTest);
    const suite = await runSyntheticAcceptanceSuite({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      include100kDbTest,
    });
    res.json(suite);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Synthetic acceptance test suite failed.' });
  }
});

// 18. DIGITAL ASSET TWIN, PREDICTIVE MAINTENANCE, REPLACEMENT OPTIMIZER, SCENARIO SIM, DATA QUALITY, COPILOT, DOCUMENTS & GOVERNANCE

// 18a. Digital Asset Twin Detail
app.get('/api/assets/:id/twin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const assetId = String(req.params.id);
    if (!z.string().uuid().safeParse(assetId).success) {
      return res.status(400).json({ error: 'INVALID_ASSET_UUID' });
    }
    const memberships = await db
      .select({ companyId: companyMemberships.companyId })
      .from(companyMemberships)
      .where(eq(companyMemberships.userId, req.dbUser!.id));
    const authorizedCompanyIds = memberships.map((m) => m.companyId);
    if (authorizedCompanyIds.length === 0) return res.status(403).json({ error: 'Forbidden' });

    const assetLookup = await db.select().from(assets).where(eq(assets.id, assetId)).limit(1);
    if (!assetLookup[0]) return res.status(404).json({ error: 'Asset not found' });
    const access = await verifyCompanyAccess(req.dbUser!.id, assetLookup[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden: cross-company access denied.' });

    const twin = await buildDigitalAssetTwin(assetId, [...new Set([...authorizedCompanyIds, assetLookup[0].companyId])]);
    if (!twin) return res.status(404).json({ error: 'Asset not found' });
    res.json(twin);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to build Digital Asset Twin.' });
  }
});

// 18b. Attach Asset Insurance / Warranty Policy
app.post('/api/assets/:id/insurances', requireAuth, async (req: AuthRequest, res) => {
  try {
    const assetId = String(req.params.id);
    if (!z.string().uuid().safeParse(assetId).success) {
      return res.status(400).json({ error: 'INVALID_ASSET_UUID' });
    }
    const schema = z.object({
      policyNumber: z.string().min(2),
      providerName: z.string().min(2),
      coverageType: z.enum(['ALL_RISK', 'WARRANTY', 'LIABILITY', 'MACHINERY_BREAKDOWN']).default('ALL_RISK'),
      insuredValue: z.number().positive(),
      premiumAmount: z.number().nonnegative().default(0),
      startDate: z.string().min(8),
      endDate: z.string().min(8),
      notes: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    const assetRows = await db.select().from(assets).where(eq(assets.id, assetId)).limit(1);
    if (!assetRows[0]) return res.status(404).json({ error: 'Asset not found' });
    const access = await verifyCompanyAccess(req.dbUser!.id, assetRows[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'ASSET_WRITE', res)) return;

    const [created] = await db
      .insert(assetInsurances)
      .values({
        companyId: assetRows[0].companyId,
        assetId,
        policyNumber: parsed.policyNumber,
        providerName: parsed.providerName,
        coverageType: parsed.coverageType,
        insuredValue: parsed.insuredValue.toFixed(2),
        premiumAmount: parsed.premiumAmount.toFixed(2),
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        status: parsed.endDate < new Date().toISOString().slice(0, 10) ? 'EXPIRED' : 'ACTIVE',
        notes: parsed.notes,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to add insurance policy.' });
  }
});

// 18c. Complete Maintenance Work Order
app.post('/api/maintenance/:id/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const woId = String(req.params.id);
    if (!z.string().uuid().safeParse(woId).success) {
      return res.status(400).json({ error: 'INVALID_WORK_ORDER_UUID' });
    }
    const schema = z.object({
      completedDate: z.string().optional(),
      partsCost: z.number().nonnegative().optional(),
      laborCost: z.number().nonnegative().optional(),
      downtimeHours: z.number().nonnegative().optional(),
    });
    const parsed = schema.parse(req.body || {});
    const rows = await db
      .select()
      .from(maintenanceWorkOrders)
      .where(eq(maintenanceWorkOrders.id, woId))
      .limit(1);
    if (!rows[0]) return res.status(404).json({ error: 'Work order not found' });
    const wo = rows[0];
    const access = await verifyCompanyAccess(req.dbUser!.id, wo.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'MAINTENANCE_WRITE', res)) return;

    const parts = parsed.partsCost !== undefined ? parsed.partsCost : parseFloat(wo.partsCost);
    const labor = parsed.laborCost !== undefined ? parsed.laborCost : parseFloat(wo.laborCost);
    const total = round2(parts + labor);
    const downtime =
      parsed.downtimeHours !== undefined ? parsed.downtimeHours : parseFloat(wo.downtimeHours);

    const [updated] = await db
      .update(maintenanceWorkOrders)
      .set({
        partsCost: parts.toFixed(2),
        laborCost: labor.toFixed(2),
        totalCost: total.toFixed(2),
        downtimeHours: downtime.toFixed(2),
        completedDate: parsed.completedDate || new Date().toISOString().slice(0, 10),
        status: 'COMPLETED',
      })
      .where(eq(maintenanceWorkOrders.id, woId))
      .returning();

    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to complete maintenance work order.' });
  }
});

// 18d. PSAK 116 / IFRS 16 Lease Modification & Early Termination
app.post('/api/leases/:id/modify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const leaseId = String(req.params.id);
    if (!z.string().uuid().safeParse(leaseId).success) {
      return res.status(400).json({ error: 'INVALID_LEASE_UUID' });
    }
    const schema = z.object({
      modificationType: z.enum(['REMEASUREMENT', 'REMESAUREMENT', 'SCOPE_EXPANSION', 'EARLY_TERMINATION']),
      modificationDate: z.string().min(8),
      newPaymentAmount: z.number().nonnegative().default(0),
      newRemainingMonths: z.number().int().nonnegative().default(0),
      newDiscountRate: z.number().nonnegative().default(8.5),
      notes: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    const normalizedModType =
      parsed.modificationType === 'REMESAUREMENT' ? 'REMEASUREMENT' : parsed.modificationType;
    const rows = await db.select().from(leaseContracts).where(eq(leaseContracts.id, leaseId)).limit(1);
    if (!rows[0]) return res.status(404).json({ error: 'Lease contract not found' });
    const lease = rows[0];
    if (lease.status === 'TERMINATED') {
      return res.status(400).json({ error: 'Lease contract is already terminated.' });
    }
    const access = await verifyCompanyAccess(req.dbUser!.id, lease.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'LEASE_WRITE', res)) return;

    const periodCode = parsed.modificationDate.slice(0, 7);
    await assertAccountingPeriodOpen(lease.companyId, periodCode);

    const oldLiability = parseFloat(lease.outstandingLiability);
    const oldRou = parseFloat(lease.rouCarryingAmount);

    if (normalizedModType === 'EARLY_TERMINATION') {
      const gainLoss = round2(oldLiability - oldRou); // Dr Liability, Cr ROU -> net P&L gain if liability > ROU
      const [mod] = await db
        .insert(leaseModifications)
        .values({
          leaseId: lease.id,
          companyId: lease.companyId,
          modificationDate: parsed.modificationDate,
          modificationType: 'EARLY_TERMINATION',
          newPaymentAmount: '0.00',
          newRemainingMonths: 0,
          newDiscountRate: parsed.newDiscountRate.toFixed(4),
          liabilityDelta: (-oldLiability).toFixed(2),
          rouDelta: (-oldRou).toFixed(2),
          gainLoss: gainLoss.toFixed(2),
          notes: parsed.notes || 'Early lease termination under PSAK 116',
        })
        .returning();

      await db
        .update(leaseContracts)
        .set({
          outstandingLiability: '0.00',
          rouCarryingAmount: '0.00',
          currentLiability: '0.00',
          nonCurrentLiability: '0.00',
          status: 'TERMINATED',
          terminationClauseNotes: parsed.notes || lease.terminationClauseNotes,
        })
        .where(eq(leaseContracts.id, lease.id));

      if (oldLiability > 0 || oldRou > 0) {
        const lines: any[] = [];
        if (oldLiability > 0) {
          lines.push({ accountCode: '2410', accountName: 'Lease Liability Derecognition', debit: oldLiability, credit: 0 });
        }
        if (oldRou > 0) {
          lines.push({ accountCode: '1610', accountName: 'Right-of-Use Asset Derecognition', debit: 0, credit: oldRou });
        }
        if (gainLoss > 0) {
          lines.push({ accountCode: '4220', accountName: 'Gain on Lease Termination', debit: 0, credit: gainLoss });
        } else if (gainLoss < 0) {
          lines.push({ accountCode: '6420', accountName: 'Loss on Lease Termination', debit: Math.abs(gainLoss), credit: 0 });
        }
        await postBalancedJournalEvent({
          companyId: lease.companyId,
          bookCode: 'PSAK',
          sourceModule: 'LEASE',
          sourceRecordId: mod.id,
          eventType: 'LEASE_TERMINATION',
          periodCode,
          postingDate: parsed.modificationDate,
          description: `Early termination of lease ${lease.contractNumber}`,
          idempotencyKey: `LEASE-TERM-${mod.id}`,
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          lines,
        });
      }
      return res.status(201).json(mod);
    }

    const termMonths = Math.max(1, parsed.newRemainingMonths);
    const measurement = calculateLeaseMeasurement({
      paymentAmount: Math.max(1, parsed.newPaymentAmount),
      leaseTermMonths: termMonths,
      paymentFrequency: lease.paymentFrequency as 'ANNUAL' | 'MONTHLY' | 'QUARTERLY',
      paymentTiming: lease.paymentTiming as 'END' | 'BEGINNING',
      discountRateAnnualPct: parsed.newDiscountRate,
      initialDirectCosts: 0,
      prepaidLease: 0,
      leaseIncentives: 0,
      restorationObligation: 0,
      commencementDate: parsed.modificationDate,
    });

    const liabilityDelta = round2(measurement.initialLiability - oldLiability);
    const newRou = round2(Math.max(0, oldRou + liabilityDelta));

    const [mod] = await db
      .insert(leaseModifications)
      .values({
        leaseId: lease.id,
        companyId: lease.companyId,
        modificationDate: parsed.modificationDate,
        modificationType: normalizedModType,
        newPaymentAmount: parsed.newPaymentAmount.toFixed(2),
        newRemainingMonths: termMonths,
        newDiscountRate: parsed.newDiscountRate.toFixed(4),
        liabilityDelta: liabilityDelta.toFixed(2),
        rouDelta: liabilityDelta.toFixed(2),
        gainLoss: '0.00',
        notes: parsed.notes || 'PSAK 116 remeasurement',
      })
      .returning();

    await db
      .update(leaseContracts)
      .set({
        paymentAmount: parsed.newPaymentAmount.toFixed(2),
        discountRateAnnual: parsed.newDiscountRate.toFixed(4),
        outstandingLiability: measurement.initialLiability.toFixed(2),
        rouCarryingAmount: newRou.toFixed(2),
        currentLiability: measurement.currentLiability.toFixed(2),
        nonCurrentLiability: measurement.nonCurrentLiability.toFixed(2),
        status: 'MODIFIED',
      })
      .where(eq(leaseContracts.id, lease.id));

    if (Math.abs(liabilityDelta) >= 1) {
      const absDelta = Math.abs(liabilityDelta);
      await postBalancedJournalEvent({
        companyId: lease.companyId,
        bookCode: 'PSAK',
        sourceModule: 'LEASE',
        sourceRecordId: mod.id,
        eventType: 'LEASE_MODIFICATION',
        periodCode,
        postingDate: parsed.modificationDate,
        description: `Lease modification ${lease.contractNumber} (${parsed.modificationType})`,
        idempotencyKey: `LEASE-MOD-${mod.id}`,
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        lines:
          liabilityDelta > 0
            ? [
                { accountCode: '1610', accountName: 'Right-of-Use Asset Adjustment', debit: absDelta, credit: 0 },
                { accountCode: '2410', accountName: 'Lease Liability Remeasurement', debit: 0, credit: absDelta },
              ]
            : [
                { accountCode: '2410', accountName: 'Lease Liability Remeasurement', debit: absDelta, credit: 0 },
                { accountCode: '1610', accountName: 'Right-of-Use Asset Adjustment', debit: 0, credit: absDelta },
              ],
      });
    }

    res.status(201).json(mod);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to modify lease contract.' });
  }
});

// 18e. Predictive Maintenance & Asset Replacement Optimizer
app.get('/api/intelligence/predictive-replacement', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const discountRatePct = Number(req.query.discountRatePct) || 10;
    const result = await analyzePredictiveMaintenanceAndReplacement(scope.companyIds, discountRatePct);
    res.json({
      companyScope: scope.primaryCompany.name,
      discountRatePct,
      ...result,
    });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Predictive intelligence failed.' });
  }
});

// 18f. Data Quality Center Audit
app.get('/api/intelligence/data-quality', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const report = await runDataQualityAudit(scope.companyIds);
    res.json({
      companyScope: scope.primaryCompany.name,
      ...report,
    });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Data quality audit failed.' });
  }
});

// 18g. Financial Scenario Simulator (Bull / Base / Bear / Custom)
app.post('/api/intelligence/scenario-sim', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid().optional(),
      consolidated: z.boolean().default(true),
      scenarioPreset: z.enum(['BULL', 'BASE', 'BEAR', 'CUSTOM']).default('BASE'),
      horizonYears: z.number().int().min(3).max(10).default(5),
      discountRatePct: z.number().min(1).max(35).default(10),
      capexGrowthPct: z.number().min(-50).max(100).default(8),
      revenueYieldOnAssetsPct: z.number().min(0).max(150).default(24),
      maintenanceInflationPct: z.number().min(-20).max(50).default(6),
      leaseRateBpsDelta: z.number().min(-500).max(1000).default(0),
      replacementTimingYear: z.number().int().min(1).max(10).default(3),
    });
    const parsed = schema.parse(req.body || {});
    const scope = await resolveScopedCompanies(req.dbUser!.id, parsed.companyId, parsed.consolidated);
    const result = await runFinancialScenarioSimulation(scope.companyIds, parsed);
    res.json({
      companyScope: scope.primaryCompany.name,
      ...result,
    });
  } catch (error: any) {
    res.status(error.status || 400).json({ error: error.message || 'Scenario simulation failed.' });
  }
});

// 18h. Grounded AI Finance Copilot (Scoped + Governance Guarded)
app.post('/api/ai/copilot', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid().optional(),
      consolidated: z.boolean().default(true),
      reportingPeriod: z.string().default('2026-12'),
      question: z.string().min(3).max(2000),
    });
    const parsed = schema.parse(req.body || {});
    const scope = await resolveScopedCompanies(req.dbUser!.id, parsed.companyId, parsed.consolidated);
    if (!enforcePermission(scope.role, 'AI_COPILOT_USE', res)) return;

    const [compRows, assetRows, bookRows, leaseRows, capexRows, maintRows, cipRows, journalRows, approvalRows] =
      await Promise.all([
        db.select().from(companies).where(inArray(companies.id, scope.companyIds)),
        db.select().from(assets).where(inArray(assets.companyId, scope.companyIds)),
        db.select().from(assetBooks).where(inArray(assetBooks.companyId, scope.companyIds)),
        db.select().from(leaseContracts).where(inArray(leaseContracts.companyId, scope.companyIds)),
        db.select().from(capexBudgets).where(inArray(capexBudgets.companyId, scope.companyIds)),
        db.select().from(maintenanceWorkOrders).where(inArray(maintenanceWorkOrders.companyId, scope.companyIds)),
        db.select().from(cipProjects).where(inArray(cipProjects.companyId, scope.companyIds)),
        db.select().from(journalEntries).where(inArray(journalEntries.companyId, scope.companyIds)),
        db.select().from(approvalRequests).where(inArray(approvalRequests.companyId, scope.companyIds)),
      ]);

    const psakNetBookValue = round2(
      bookRows.filter((b) => b.bookCode === 'PSAK').reduce((s, b) => s + parseFloat(b.netBookValue), 0)
    );
    const fiscalNetBookValue = round2(
      bookRows.filter((b) => b.bookCode === 'FISCAL').reduce((s, b) => s + parseFloat(b.netBookValue), 0)
    );

    const response = await askGroundedFinanceCopilot({
      question: parsed.question,
      reportingPeriod: parsed.reportingPeriod,
      companyScope:
        compRows.length > 1
          ? `${scope.primaryCompany.name} (Consolidated ${compRows.length} Entities)`
          : scope.primaryCompany.name,
      authorizedCompanyNames: compRows.map((c) => c.name),
      snapshot: {
        companyName: scope.primaryCompany.name,
        totalAssetsCount: assetRows.length,
        totalAcquisitionCost: round2(assetRows.reduce((s, a) => s + parseFloat(a.acquisitionCost), 0)),
        psakNetBookValue,
        ifrsNetBookValue: round2(
          bookRows.filter((b) => b.bookCode === 'IFRS').reduce((s, b) => s + parseFloat(b.netBookValue), 0)
        ),
        fiscalNetBookValue,
        psakFiscalDiff: round2(psakNetBookValue - fiscalNetBookValue),
        activeLeasesCount: leaseRows.filter((l) => l.status === 'ACTIVE' || l.status === 'MODIFIED').length,
        totalLeaseLiability: round2(leaseRows.reduce((s, l) => s + parseFloat(l.outstandingLiability), 0)),
        totalRouAsset: round2(leaseRows.reduce((s, l) => s + parseFloat(l.rouCarryingAmount), 0)),
        totalCapexBudget: round2(capexRows.reduce((s, c) => s + parseFloat(c.budgetAmount), 0)),
        totalCapexActual: round2(capexRows.reduce((s, c) => s + parseFloat(c.actualAmount), 0)),
        maintenanceCostTotal: round2(maintRows.reduce((s, m) => s + parseFloat(m.totalCost), 0)),
        underMaintenanceCount: assetRows.filter((a) => a.status === 'UNDER_MAINTENANCE').length,
        pendingMaintenanceCount: maintRows.filter((m) => m.status !== 'COMPLETED').length,
        cipTotalSpend: round2(
          cipRows.reduce(
            (s, p) =>
              s + parseFloat(p.materialCost) + parseFloat(p.laborCost) + parseFloat(p.contractorCost) + parseFloat(p.overheadCost),
            0
          )
        ),
        journalsCount: journalRows.length,
        openApprovalsCount: approvalRows.filter((a) => a.status === 'PENDING').length,
      },
    });

    res.json(response);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'AI Copilot request failed.' });
  }
});

// 18i. Document Intelligence Pipeline (Extract, List, Review/Approve & Audit Trail)
app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const rows = await db
      .select()
      .from(assetDocuments)
      .where(inArray(assetDocuments.companyId, scope.companyIds))
      .orderBy(desc(assetDocuments.createdAt));
    res.json(rows);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to load documents.' });
  }
});

app.post('/api/documents/extract', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      companyId: z.string().uuid(),
      assetId: z.string().uuid().optional(),
      leaseId: z.string().uuid().optional(),
      fileName: z.string().min(1),
      mimeType: z.string().default('text/plain'),
      documentTypeHint: z.string().optional(),
      textContent: z.string().optional(),
      base64Data: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    if (!parsed.textContent && !parsed.base64Data) {
      return res.status(400).json({ error: 'Provide either document textContent or base64Data.' });
    }
    const access = await verifyCompanyAccess(req.dbUser!.id, parsed.companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'DOCUMENT_UPLOAD', res)) return;

    const extracted = await extractIntelligentDocument({
      fileName: parsed.fileName,
      mimeType: parsed.mimeType,
      textContent: parsed.textContent,
      base64Data: parsed.base64Data,
      documentTypeHint: parsed.documentTypeHint,
    });

    const [saved] = await db
      .insert(assetDocuments)
      .values({
        companyId: parsed.companyId,
        assetId: parsed.assetId || null,
        leaseId: parsed.leaseId || null,
        documentType: extracted.documentType || 'INVOICE',
        documentNumber: extracted.documentNumber || null,
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        summary: extracted.summary,
        extractedFieldsJson: extracted,
        validationFlagsJson: extracted.validationFlags || [],
        confidencePct: Math.min(99, Math.max(40, extracted.confidencePct || 85)),
        reviewStatus: 'PENDING_REVIEW',
        uploadedBy: req.dbUser!.email,
      })
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      companyId: parsed.companyId,
      action: 'DOCUMENT_EXTRACTED',
      entity: 'asset_documents',
      recordId: saved.id,
      afterValue: {
        fileName: saved.fileName,
        documentType: saved.documentType,
        confidencePct: saved.confidencePct,
      },
      reason: 'AI Document Intelligence extraction awaiting human review',
    });

    res.status(201).json(saved);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Document extraction failed.' });
  }
});

app.post('/api/documents/:id/review', requireAuth, async (req: AuthRequest, res) => {
  try {
    const docId = String(req.params.id);
    if (!z.string().uuid().safeParse(docId).success) {
      return res.status(400).json({ error: 'INVALID_DOCUMENT_UUID' });
    }
    const schema = z.object({
      reviewStatus: z.enum(['VERIFIED', 'REJECTED']),
      assetId: z.string().uuid().optional(),
      leaseId: z.string().uuid().optional(),
    });
    const parsed = schema.parse(req.body);
    const existing = await db.select().from(assetDocuments).where(eq(assetDocuments.id, docId)).limit(1);
    if (!existing[0]) return res.status(404).json({ error: 'Document not found' });

    const access = await verifyCompanyAccess(req.dbUser!.id, existing[0].companyId);
    if (!access.allowed) return res.status(403).json({ error: 'Forbidden' });
    if (!enforcePermission(access.role, 'DOCUMENT_VERIFY', res)) return;

    const [updated] = await db
      .update(assetDocuments)
      .set({
        reviewStatus: parsed.reviewStatus,
        assetId: parsed.assetId !== undefined ? parsed.assetId : existing[0].assetId,
        leaseId: parsed.leaseId !== undefined ? parsed.leaseId : existing[0].leaseId,
        reviewedBy: req.dbUser!.email,
        reviewedAt: new Date(),
      })
      .where(eq(assetDocuments.id, docId))
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      companyId: updated.companyId,
      action: `DOCUMENT_${parsed.reviewStatus}`,
      entity: 'asset_documents',
      recordId: updated.id,
      beforeValue: { reviewStatus: existing[0].reviewStatus },
      afterValue: { reviewStatus: parsed.reviewStatus },
      reason: `Human validation by ${req.dbUser!.email}`,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Document review failed.' });
  }
});

// 18j. Governance Overview, Active Role Switcher & Trial Balance
app.get('/api/governance/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const activeRole = normalizeRole(req.dbUser!.role);
    const roleDefinition = getRoleDefinition(activeRole);
    res.json({
      activeOperator: {
        id: req.dbUser!.id,
        email: req.dbUser!.email,
        displayName: req.dbUser!.displayName,
        rawRole: req.dbUser!.role,
        activeRole,
        roleDefinition,
      },
      allPermissions: ALL_PERMISSIONS,
      roles: ROLE_MATRIX,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load governance overview.' });
  }
});

app.post('/api/governance/active-role', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      role: z.enum([
        'SUPER_ADMIN',
        'ORGANIZATION_ADMIN',
        'FINANCE_DIRECTOR',
        'FINANCE_MANAGER',
        'FINANCIAL_CONTROLLER',
        'ASSET_MANAGER',
        'PROCUREMENT',
        'MAINTENANCE_MANAGER',
        'AUDITOR',
        'READ_ONLY_EXECUTIVE',
      ]),
    });
    const parsed = schema.parse(req.body);
    const prevRole = normalizeRole(req.dbUser!.role);

    const [updatedUser] = await db
      .update(users)
      .set({ role: parsed.role })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    invalidateCachedWorkspaceUser();

    const memberships = await db
      .select({ companyId: companyMemberships.companyId })
      .from(companyMemberships)
      .where(eq(companyMemberships.userId, req.dbUser!.id))
      .limit(1);

    if (memberships[0]) {
      await db.insert(auditLogs).values({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        companyId: memberships[0].companyId,
        action: 'GOVERNANCE_ROLE_SWITCHED',
        entity: 'users',
        recordId: req.dbUser!.id,
        beforeValue: { role: prevRole },
        afterValue: { role: parsed.role },
        reason: `Active workspace operator role switched to ${parsed.role}`,
      });
    }

    res.json({
      activeRole: parsed.role,
      roleDefinition: getRoleDefinition(parsed.role),
      user: updatedUser,
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to switch active role.' });
  }
});

app.get('/api/governance/trial-balance', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scope = await resolveScopedCompanies(
      req.dbUser!.id,
      req.query.companyId as string | undefined,
      req.query.consolidated === 'true'
    );
    const bookCode = String(req.query.bookCode || 'PSAK').toUpperCase();
    const entries = await db
      .select()
      .from(journalEntries)
      .where(
        and(
          inArray(journalEntries.companyId, scope.companyIds),
          bookCode === 'ALL' ? undefined : eq(journalEntries.bookCode, bookCode)
        )
      );
    const entryIds = entries.map((e) => e.id);
    const lines = entryIds.length
      ? await db.select().from(journalLines).where(inArray(journalLines.journalEntryId, entryIds))
      : [];

    const accountMap = new Map<
      string,
      { accountCode: string; accountName: string; totalDebit: number; totalCredit: number; netBalance: number }
    >();

    for (const l of lines) {
      const existing = accountMap.get(l.accountCode) || {
        accountCode: l.accountCode,
        accountName: l.accountName,
        totalDebit: 0,
        totalCredit: 0,
        netBalance: 0,
      };
      existing.totalDebit = round2(existing.totalDebit + parseFloat(l.debit));
      existing.totalCredit = round2(existing.totalCredit + parseFloat(l.credit));
      existing.netBalance = round2(existing.totalDebit - existing.totalCredit);
      accountMap.set(l.accountCode, existing);
    }

    const accounts = Array.from(accountMap.values()).sort((a, b) =>
      a.accountCode.localeCompare(b.accountCode)
    );
    const grandDebit = round2(accounts.reduce((s, a) => s + a.totalDebit, 0));
    const grandCredit = round2(accounts.reduce((s, a) => s + a.totalCredit, 0));

    res.json({
      bookCode,
      companyScope: scope.primaryCompany.name,
      entryCount: entries.length,
      grandDebit,
      grandCredit,
      isBalanced: Math.abs(grandDebit - grandCredit) < 0.01,
      accounts,
    });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to compute trial balance.' });
  }
});

// Vite / Static Server Setup
async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Valora Ledger Enterprise Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
