import crypto from 'crypto';
import { desc, eq, inArray, like } from 'drizzle-orm';
import type { Response } from 'express';
import { db } from '../../db/index.ts';
import {
  accountingBooks,
  accountingEvents,
  accountingPeriods,
  assetAcquisitions,
  assetBooks,
  assetCategories,
  assetComponents,
  assets,
  auditLogs,
  capexBudgets,
  cipProjects,
  companies,
  companyMemberships,
  departments,
  depreciationRuns,
  depreciationSchedules,
  disposalTransactions,
  impairmentRevaluations,
  insurancePolicies,
  journalEntries,
  journalLines,
  leaseAmortizationSchedules,
  leaseContracts,
  maintenanceWorkOrders,
  organizations,
  physicalVerifications,
  syntheticDatasets,
  syntheticGenerationRuns,
  syntheticValidationReports,
} from '../../db/schema.ts';
import {
  calculateDisposal,
  calculateImpairment,
  calculateLeaseMeasurement,
  calculatePeriodDepreciation,
  round2,
} from '../accounting-engine.ts';
import {
  buildTemporalSlots,
  computeDescriptiveStats,
  DOMAIN_TEMPLATES,
  SeededRandom,
} from './prng-distributions.ts';
import type {
  SyntheticDomainCode,
  SyntheticModuleScope,
  TimeFrequency,
} from './prng-distributions.ts';
import {
  resolveScenarioParams,
  scenarioShockMultiplier,
} from './scenario-engine.ts';
import type { ScenarioCode, ScenarioParameters } from './scenario-engine.ts';
import { validateSyntheticDataset } from './validation-engine.ts';

export type StorageMode = 'AUTO' | 'POSTGRES_FULL' | 'HYBRID_STREAM';

export interface StartGenerationInput {
  datasetId?: string;
  name?: string;
  industryDomain: SyntheticDomainCode;
  moduleScope: SyntheticModuleScope;
  scenario: ScenarioCode;
  seed: number;
  targetRecords: number;
  dateStart: string;
  dateEnd: string;
  frequency: TimeFrequency;
  storageMode?: StorageMode;
  scenarioOverrides?: Partial<ScenarioParameters>;
  userId: string;
  userEmail: string;
  runType?: 'GENERATE' | 'REGENERATE' | 'APPEND';
}

interface JobControlState {
  runId: string;
  datasetId: string;
  status: 'RUNNING' | 'PAUSED' | 'CANCELLED' | 'COMPLETED' | 'FAILED';
  pauseRequested: boolean;
  cancelRequested: boolean;
  processedRecords: number;
  targetRecords: number;
  startedAtMs: number;
  recordsPerSec: number;
  peakMemoryMb: number;
  errorMessage?: string;
}

const activeJobs = new Map<string, JobControlState>();

function yieldEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function getCurrentHeapMb(): number {
  const used = process.memoryUsage();
  return round2(used.heapUsed / (1024 * 1024));
}

async function chunkInsert<T extends Record<string, any>>(
  table: any,
  rows: T[],
  chunkSize = 300
): Promise<void> {
  if (!rows.length) return;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    await db.insert(table).values(slice);
  }
}

/**
 * Safely deletes ONLY tables owned by an isolated SYN-* organization.
 * NEVER touches real user organizations (ORG-*).
 */
export async function deleteOrganizationDataSafely(organizationId: string): Promise<{
  deletedCompanies: number;
  deletedAssets: number;
}> {
  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

  if (!org) return { deletedCompanies: 0, deletedAssets: 0 };
  if (!org.code.startsWith('SYN-')) {
    throw new Error(`SAFETY_VIOLATION: Refusing to delete non-synthetic organization ${org.code}`);
  }

  const orgCompanies = await db
    .select()
    .from(companies)
    .where(eq(companies.organizationId, organizationId));

  const compIds = orgCompanies.map((c) => c.id);
  let deletedAssets = 0;

  if (compIds.length > 0) {
    const existingAssets = await db
      .select({ id: assets.id })
      .from(assets)
      .where(inArray(assets.companyId, compIds));
    deletedAssets = existingAssets.length;

    const jEntries = await db
      .select({ id: journalEntries.id })
      .from(journalEntries)
      .where(inArray(journalEntries.companyId, compIds));
    const jIds = jEntries.map((j) => j.id);
    if (jIds.length > 0) {
      for (let i = 0; i < jIds.length; i += 400) {
        await db.delete(journalLines).where(inArray(journalLines.journalEntryId, jIds.slice(i, i + 400)));
      }
    }

    await db.delete(journalEntries).where(inArray(journalEntries.companyId, compIds));
    await db.delete(accountingEvents).where(inArray(accountingEvents.companyId, compIds));
    await db.delete(depreciationSchedules).where(inArray(depreciationSchedules.companyId, compIds));
    await db.delete(depreciationRuns).where(inArray(depreciationRuns.companyId, compIds));

    await db.delete(assetComponents).where(inArray(assetComponents.companyId, compIds));
    await db.delete(assetBooks).where(inArray(assetBooks.companyId, compIds));
    await db.delete(assetAcquisitions).where(inArray(assetAcquisitions.companyId, compIds));
    await db.delete(maintenanceWorkOrders).where(inArray(maintenanceWorkOrders.companyId, compIds));
    await db.delete(physicalVerifications).where(inArray(physicalVerifications.companyId, compIds));
    await db.delete(impairmentRevaluations).where(inArray(impairmentRevaluations.companyId, compIds));
    await db.delete(disposalTransactions).where(inArray(disposalTransactions.companyId, compIds));
    await db.delete(insurancePolicies).where(inArray(insurancePolicies.companyId, compIds));

    await db.delete(assets).where(inArray(assets.companyId, compIds));
    await db.delete(cipProjects).where(inArray(cipProjects.companyId, compIds));
    await db.delete(assetCategories).where(inArray(assetCategories.companyId, compIds));

    await db.delete(leaseAmortizationSchedules).where(inArray(leaseAmortizationSchedules.companyId, compIds));
    await db.delete(leaseContracts).where(inArray(leaseContracts.companyId, compIds));

    await db.delete(capexBudgets).where(inArray(capexBudgets.companyId, compIds));
    await db.delete(auditLogs).where(inArray(auditLogs.companyId, compIds));
    await db.delete(accountingPeriods).where(inArray(accountingPeriods.companyId, compIds));
    await db.delete(accountingBooks).where(inArray(accountingBooks.companyId, compIds));
    await db.delete(departments).where(inArray(departments.companyId, compIds));
    await db.delete(companyMemberships).where(inArray(companyMemberships.companyId, compIds));
    await db.delete(companies).where(inArray(companies.id, compIds));
  }

  await db.delete(organizations).where(eq(organizations.id, organizationId));
  return { deletedCompanies: compIds.length, deletedAssets };
}

async function provisionSyntheticOrganization(input: {
  datasetCode: string;
  domain: SyntheticDomainCode;
  userId: string;
  dateStart: string;
  dateEnd: string;
}) {
  const tpl = DOMAIN_TEMPLATES[input.domain] || DOMAIN_TEMPLATES.ENTERPRISE_MIXED;
  const orgCode = `SYN-${input.datasetCode}`;

  const [org] = await db
    .insert(organizations)
    .values({
      code: orgCode,
      name: `[SYNTHETIC] ${tpl.holdingPrefix} (${input.datasetCode})`,
      holdingName: `PT ${tpl.holdingPrefix} Tbk [SYNTHETIC]`,
      reportingCurrency: 'IDR',
    })
    .returning();

  const [holding] = await db
    .insert(companies)
    .values({
      organizationId: org.id,
      code: `${input.datasetCode}-HQ`,
      name: `PT ${tpl.holdingPrefix} Tbk [SYNTHETIC]`,
      legalName: `PT ${tpl.holdingPrefix} Tbk (Synthetic Simulation Entity)`,
      taxId: `99.${String(Math.abs(input.datasetCode.charCodeAt(0) * 13) % 900 + 100)}.000.0-001.000`,
      functionalCurrency: 'IDR',
      reportingCurrency: 'IDR',
      capitalizationThreshold: '5000000.00',
      isHolding: true,
    })
    .returning();

  const createdCompanies: (typeof companies.$inferSelect)[] = [holding];
  for (const sub of tpl.subsidiaries) {
    const [child] = await db
      .insert(companies)
      .values({
        organizationId: org.id,
        parentCompanyId: holding.id,
        code: `${input.datasetCode}-${sub.suffix}`,
        name: `PT ${sub.name} [SYN]`,
        legalName: `PT ${sub.name} (Synthetic Subsidiary)`,
        taxId: `99.100.${sub.suffix.charCodeAt(0)}.0-002.000`,
        functionalCurrency: 'IDR',
        reportingCurrency: 'IDR',
        capitalizationThreshold: '5000000.00',
        isHolding: false,
      })
      .returning();
    createdCompanies.push(child);
  }

  const companyMeta = new Map<
    string,
    {
      company: typeof companies.$inferSelect;
      books: Record<string, typeof accountingBooks.$inferSelect>;
      categories: (typeof assetCategories.$inferSelect)[];
    }
  >();

  // Build open periods across date window
  const slots = buildTemporalSlots(input.dateStart, input.dateEnd, 'MONTHLY', 0.1);
  const periodCodes = Array.from(new Set(slots.map((s) => s.periodCode))).slice(0, 36);
  if (!periodCodes.includes('2026-12')) periodCodes.push('2026-12');

  for (const comp of createdCompanies) {
    await db.insert(companyMemberships).values({
      userId: input.userId,
      companyId: comp.id,
      role: comp.isHolding ? 'HOLDING_ADMIN' : 'CFO',
      department: 'Simulation Finance',
      branch: 'HQ',
    });

    await db.insert(departments).values(
      tpl.departments.map((d) => ({
        companyId: comp.id,
        code: `${comp.code}-${d.code}`,
        name: d.name,
        costCenter: d.costCenter,
        profitCenter: d.profitCenter,
        branchName: d.branch,
        locationName: d.location,
      }))
    );

    const insertedBooks = await db
      .insert(accountingBooks)
      .values([
        { companyId: comp.id, bookCode: 'PSAK', bookName: 'PSAK Commercial Ledger', standard: 'PSAK 16 / PSAK 116', isPrimary: true },
        { companyId: comp.id, bookCode: 'IFRS', bookName: 'IFRS Consolidated Ledger', standard: 'IAS 16 / IFRS 16', isPrimary: false },
        { companyId: comp.id, bookCode: 'FISCAL', bookName: 'Tax Fiscal Reconciliation', standard: 'UU HPP / PMK-72/2023', isPrimary: false },
      ])
      .returning();

    const bookMap: Record<string, typeof accountingBooks.$inferSelect> = {};
    for (const b of insertedBooks) bookMap[b.bookCode] = b;

    await db.insert(accountingPeriods).values(
      periodCodes.map((pc) => {
        const [yr, mo] = pc.split('-').map(Number);
        const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
        return {
          companyId: comp.id,
          periodCode: pc,
          fiscalYear: yr,
          periodMonth: mo,
          startDate: `${pc}-01`,
          endDate: `${pc}-${String(lastDay).padStart(2, '0')}`,
          status: 'OPEN',
        };
      })
    );

    const insertedCats = await db
      .insert(assetCategories)
      .values(
        tpl.categories.map((c) => ({
          companyId: comp.id,
          code: c.code,
          name: c.name,
          defaultUsefulLifeMonths: c.lifeMonths,
          defaultMethod: c.method,
          defaultResidualPct: c.residualPct.toFixed(4),
          glAssetAccount: `1510-${c.code}`,
          glAccumDeprAccount: `1590-${c.code}`,
          glDeprExpenseAccount: `6110-${c.code}`,
        }))
      )
      .returning();

    companyMeta.set(comp.id, {
      company: comp,
      books: bookMap,
      categories: insertedCats,
    });
  }

  return { org, holding, companies: createdCompanies, companyMeta };
}

/**
 * Computes how many asset cohort units are needed to reach targetRecords relational rows.
 * Each asset unit yields ~11.5 relational rows (asset + 3 books + depr sched + event + journal + 2 lines + ~2.5 ops/components).
 */
const ROWS_PER_ASSET_COHORT = 11.5;

export async function startOrResumeSyntheticGeneration(
  input: StartGenerationInput
): Promise<{
  dataset: typeof syntheticDatasets.$inferSelect;
  run: typeof syntheticGenerationRuns.$inferSelect;
  awaitCompletion?: Promise<void>;
}> {
  const scenarioParams = resolveScenarioParams(input.scenario, input.scenarioOverrides);
  const runType = input.runType || 'GENERATE';
  let dataset: typeof syntheticDatasets.$inferSelect;
  let existingOrgId: string | null = null;
  let existingHoldingId: string | null = null;
  let existingOffsetAssets = 0;

  if (input.datasetId) {
    const [found] = await db
      .select()
      .from(syntheticDatasets)
      .where(eq(syntheticDatasets.id, input.datasetId))
      .limit(1);
    if (!found) throw new Error('Target synthetic dataset not found.');
    dataset = found;

    if (runType === 'REGENERATE') {
      if (dataset.organizationId) {
        await deleteOrganizationDataSafely(dataset.organizationId);
      }
      const provisioned = await provisionSyntheticOrganization({
        datasetCode: dataset.datasetCode,
        domain: input.industryDomain,
        userId: input.userId,
        dateStart: input.dateStart,
        dateEnd: input.dateEnd,
      });
      existingOrgId = provisioned.org.id;
      existingHoldingId = provisioned.holding.id;
      const [updated] = await db
        .update(syntheticDatasets)
        .set({
          name: input.name || dataset.name,
          industryDomain: input.industryDomain,
          moduleScope: input.moduleScope,
          scenario: input.scenario,
          seed: input.seed,
          targetRecords: input.targetRecords,
          generatedRecords: 0,
          dateStart: input.dateStart,
          dateEnd: input.dateEnd,
          frequency: input.frequency,
          organizationId: existingOrgId,
          holdingCompanyId: existingHoldingId,
          scenarioParamsJson: scenarioParams,
          status: 'RUNNING',
          version: dataset.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(syntheticDatasets.id, dataset.id))
        .returning();
      dataset = updated;
    } else {
      // APPEND
      existingOrgId = dataset.organizationId;
      existingHoldingId = dataset.holdingCompanyId;
      if (!existingOrgId) {
        const provisioned = await provisionSyntheticOrganization({
          datasetCode: dataset.datasetCode,
          domain: input.industryDomain,
          userId: input.userId,
          dateStart: input.dateStart,
          dateEnd: input.dateEnd,
        });
        existingOrgId = provisioned.org.id;
        existingHoldingId = provisioned.holding.id;
      } else {
        const orgComps = await db
          .select({ id: companies.id })
          .from(companies)
          .where(eq(companies.organizationId, existingOrgId));
        if (orgComps.length) {
          const curAssets = await db
            .select({ id: assets.id })
            .from(assets)
            .where(inArray(assets.companyId, orgComps.map((c) => c.id)));
          existingOffsetAssets = curAssets.length;
        }
      }
      const [updated] = await db
        .update(syntheticDatasets)
        .set({
          status: 'RUNNING',
          targetRecords: dataset.generatedRecords + input.targetRecords,
          version: dataset.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(syntheticDatasets.id, dataset.id))
        .returning();
      dataset = updated;
    }
  } else {
    const uniqueSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const datasetCode = `S${Date.now().toString().slice(-5)}${uniqueSuffix}`;
    const tpl = DOMAIN_TEMPLATES[input.industryDomain] || DOMAIN_TEMPLATES.ENTERPRISE_MIXED;
    const datasetName =
      input.name?.trim() || `${tpl.holdingPrefix} — ${input.scenario} (${input.targetRecords.toLocaleString()} rec)`;

    const provisioned = await provisionSyntheticOrganization({
      datasetCode,
      domain: input.industryDomain,
      userId: input.userId,
      dateStart: input.dateStart,
      dateEnd: input.dateEnd,
    });
    existingOrgId = provisioned.org.id;
    existingHoldingId = provisioned.holding.id;

    const [created] = await db
      .insert(syntheticDatasets)
      .values({
        datasetCode,
        name: datasetName,
        industryDomain: input.industryDomain,
        moduleScope: input.moduleScope,
        scenario: input.scenario,
        seed: input.seed,
        targetRecords: input.targetRecords,
        generatedRecords: 0,
        dateStart: input.dateStart,
        dateEnd: input.dateEnd,
        frequency: input.frequency,
        organizationId: existingOrgId,
        holdingCompanyId: existingHoldingId,
        scenarioParamsJson: scenarioParams,
        statsJson: { totalAcquisitionCost: 0, tableCounts: {} },
        status: 'RUNNING',
        version: 1,
        isSynthetic: true,
      })
      .returning();
    dataset = created;
  }

  const [run] = await db
    .insert(syntheticGenerationRuns)
    .values({
      datasetId: dataset.id,
      runType,
      seed: input.seed,
      scenario: input.scenario,
      targetRecords: input.targetRecords,
      processedRecords: 0,
      progressPct: '0.00',
      recordsPerSec: '0.00',
      durationMs: 0,
      peakMemoryMb: getCurrentHeapMb().toFixed(2),
      status: 'RUNNING',
    })
    .returning();

  const controlState: JobControlState = {
    runId: run.id,
    datasetId: dataset.id,
    status: 'RUNNING',
    pauseRequested: false,
    cancelRequested: false,
    processedRecords: 0,
    targetRecords: input.targetRecords,
    startedAtMs: Date.now(),
    recordsPerSec: 0,
    peakMemoryMb: getCurrentHeapMb(),
  };
  activeJobs.set(run.id, controlState);

  const jobPromise = executeGenerationWorker({
    dataset,
    run,
    control: controlState,
    organizationId: existingOrgId!,
    scenarioParams,
    storageMode: input.storageMode || 'AUTO',
    startAssetOffset: existingOffsetAssets,
    userId: input.userId,
    userEmail: input.userEmail,
  });

  return { dataset, run, awaitCompletion: jobPromise };
}

async function executeGenerationWorker(params: {
  dataset: typeof syntheticDatasets.$inferSelect;
  run: typeof syntheticGenerationRuns.$inferSelect;
  control: JobControlState;
  organizationId: string;
  scenarioParams: ScenarioParameters;
  storageMode: StorageMode;
  startAssetOffset: number;
  userId: string;
  userEmail: string;
}) {
  const { dataset, run, control, organizationId, scenarioParams, storageMode, startAssetOffset } = params;
  const domain = (dataset.industryDomain as SyntheticDomainCode) || 'ENTERPRISE_MIXED';
  const tpl = DOMAIN_TEMPLATES[domain] || DOMAIN_TEMPLATES.ENTERPRISE_MIXED;
  const rng = new SeededRandom(run.seed + startAssetOffset * 31);
  const slots = buildTemporalSlots(
    dataset.dateStart,
    dataset.dateEnd,
    dataset.frequency as TimeFrequency,
    scenarioParams.seasonalityAmplitude
  );

  // Determine how many relational rows go into PostgreSQL vs streaming benchmark
  const effectiveStorageMode: 'POSTGRES_FULL' | 'HYBRID_STREAM' =
    storageMode === 'POSTGRES_FULL'
      ? 'POSTGRES_FULL'
      : storageMode === 'HYBRID_STREAM'
        ? 'HYBRID_STREAM'
        : run.targetRecords > 150_000
          ? 'HYBRID_STREAM'
          : 'POSTGRES_FULL';

  const dbMaterializeCapRows =
    effectiveStorageMode === 'POSTGRES_FULL' ? run.targetRecords : Math.min(run.targetRecords, 25_000);

  const totalAssetsNeeded = Math.max(8, Math.ceil(run.targetRecords / ROWS_PER_ASSET_COHORT));
  const dbAssetsCap = Math.max(8, Math.ceil(dbMaterializeCapRows / ROWS_PER_ASSET_COHORT));

  const tableCounts: Record<string, number> = {
    assets: 0,
    assetBooks: 0,
    assetComponents: 0,
    depreciationSchedules: 0,
    maintenanceWorkOrders: 0,
    physicalVerifications: 0,
    impairmentRevaluations: 0,
    disposalTransactions: 0,
    insurancePolicies: 0,
    leaseContracts: 0,
    leaseAmortizationSchedules: 0,
    cipProjects: 0,
    assetAcquisitions: 0,
    capexBudgets: 0,
    accountingEvents: 0,
    journalEntries: 0,
    journalLines: 0,
    auditLogs: 0,
  };

  let totalAcquisitionCost = 0;
  let totalPsakNbv = 0;
  let totalLeaseLiability = 0;
  let totalJournalVolume = 0;
  const sampledCosts: number[] = [];

  try {
    const orgCompanies = await db
      .select()
      .from(companies)
      .where(eq(companies.organizationId, organizationId));
    const compIds = orgCompanies.map((c) => c.id);
    const [allBooks, allCats] = await Promise.all([
      db.select().from(accountingBooks).where(inArray(accountingBooks.companyId, compIds)),
      db.select().from(assetCategories).where(inArray(assetCategories.companyId, compIds)),
    ]);

    const companyContextList = orgCompanies.map((c) => ({
      company: c,
      books: allBooks.filter((b) => b.companyId === c.id),
      categories: allCats.filter((cat) => cat.companyId === c.id),
    }));

    // 1. Seed Lease Contracts, CIP Projects, Acquisitions & CAPEX Budgets first (proportional to scale)
    const leaseCount = Math.min(80, Math.max(2, Math.round(Math.sqrt(totalAssetsNeeded) * 0.6)));
    const leaseContractRows: (typeof leaseContracts.$inferInsert)[] = [];
    const leaseScheduleRows: (typeof leaseAmortizationSchedules.$inferInsert)[] = [];

    for (let li = 0; li < leaseCount; li += 1) {
      const ctx = companyContextList[rng.zipfIndex(companyContextList.length, 1.1)];
      const slot = slots[Math.floor((li / leaseCount) * Math.max(1, slots.length - 1))];
      const freq = rng.categorical<'MONTHLY' | 'QUARTERLY' | 'ANNUAL'>([
        { item: 'MONTHLY', weight: 0.6 },
        { item: 'QUARTERLY', weight: 0.25 },
        { item: 'ANNUAL', weight: 0.15 },
      ]);
      const termMonths = rng.pick([24, 36, 48, 60]);
      const baseMonthly = round2(
        rng.logNormal(17.7, scenarioParams.costSkewSigma * 0.6) * scenarioParams.capexGrowthMultiplier
      );
      const pmt = freq === 'ANNUAL' ? round2(baseMonthly * 12) : freq === 'QUARTERLY' ? round2(baseMonthly * 3) : baseMonthly;
      const ibr = round2(Math.max(4.5, rng.normal(scenarioParams.leaseIbrAnnualBasePct, 0.85)));

      const leaseCalc = calculateLeaseMeasurement({
        paymentAmount: pmt,
        leaseTermMonths: termMonths,
        paymentFrequency: freq,
        paymentTiming: rng.next() < 0.45 ? 'BEGINNING' : 'END',
        discountRateAnnualPct: ibr,
        initialDirectCosts: round2(pmt * 0.08),
        commencementDate: slot.dateIso,
      });

      const endDt = new Date(`${slot.dateIso}T00:00:00Z`);
      endDt.setUTCMonth(endDt.getUTCMonth() + termMonths);
      const leaseId = crypto.randomUUID();
      const contractNumber = `SYN-LSE-${dataset.datasetCode}-${String(startAssetOffset + li + 1).padStart(4, '0')}`;
      const delayed = rng.next() < scenarioParams.paymentDelayProbability;

      leaseContractRows.push({
        id: leaseId,
        companyId: ctx.company.id,
        contractNumber,
        contractTitle: `${rng.pick(tpl.leaseTitles)} #${li + 1}`,
        lessorName: rng.pick(tpl.vendors),
        assetDescription: `Synthetic PSAK 116 right-of-use contract (${dataset.scenario})`,
        commencementDate: slot.dateIso,
        endDate: endDt.toISOString().slice(0, 10),
        leaseTermMonths: termMonths,
        paymentAmount: pmt.toFixed(2),
        paymentFrequency: freq,
        paymentTiming: 'END',
        discountRateAnnual: ibr.toFixed(4),
        initialDirectCosts: round2(pmt * 0.08).toFixed(2),
        initialLiability: leaseCalc.initialLiability.toFixed(2),
        initialRouAsset: leaseCalc.initialRouAsset.toFixed(2),
        outstandingLiability: leaseCalc.initialLiability.toFixed(2),
        rouCarryingAmount: leaseCalc.initialRouAsset.toFixed(2),
        currentLiability: leaseCalc.currentLiability.toFixed(2),
        nonCurrentLiability: leaseCalc.nonCurrentLiability.toFixed(2),
        renewalOptionNotes: delayed ? 'Scenario stress: payment schedule watch flagged' : 'Standard PSAK 116 contract',
        status: 'ACTIVE',
        humanValidated: true,
      });
      totalLeaseLiability = round2(totalLeaseLiability + leaseCalc.initialLiability);

      for (const s of leaseCalc.schedule) {
        leaseScheduleRows.push({
          leaseId,
          companyId: ctx.company.id,
          bookCode: 'PSAK',
          periodNumber: s.periodNumber,
          periodDate: s.periodDate,
          openingLiability: s.openingLiability.toFixed(2),
          leasePayment: s.leasePayment.toFixed(2),
          interestExpense: s.interestExpense.toFixed(2),
          principalReduction: s.principalReduction.toFixed(2),
          closingLiability: s.closingLiability.toFixed(2),
          rouDepreciation: s.rouDepreciation.toFixed(2),
          closingRouAsset: s.closingRouAsset.toFixed(2),
          paymentStatus: s.periodNumber <= 3 ? 'PAID' : 'SCHEDULED',
        });
      }
    }

    await chunkInsert(leaseContracts, leaseContractRows, 200);
    await chunkInsert(leaseAmortizationSchedules, leaseScheduleRows, 300);
    tableCounts.leaseContracts += leaseContractRows.length;
    tableCounts.leaseAmortizationSchedules += leaseScheduleRows.length;

    // CIP Projects & CAPEX Budgets
    const cipRows: (typeof cipProjects.$inferInsert)[] = [];
    const capexRows: (typeof capexBudgets.$inferInsert)[] = [];
    const acqRows: (typeof assetAcquisitions.$inferInsert)[] = [];
    const cipCount = Math.min(20, Math.max(2, Math.round(leaseCount * 0.5)));

    for (let ci = 0; ci < cipCount; ci += 1) {
      const ctx = companyContextList[ci % companyContextList.length];
      const cat = ctx.categories[ci % ctx.categories.length];
      const budget = round2(rng.logNormal(21.1, 0.5) * scenarioParams.capexGrowthMultiplier);
      const prog = rng.int(45, 96);
      const mat = round2(budget * (prog / 100) * 0.58);
      const lab = round2(budget * (prog / 100) * 0.16);
      const con = round2(budget * (prog / 100) * 0.20);
      const ovh = round2(budget * (prog / 100) * 0.06);

      cipRows.push({
        companyId: ctx.company.id,
        projectCode: `SYN-CIP-${dataset.datasetCode}-${String(startAssetOffset + ci + 1).padStart(3, '0')}`,
        projectName: `${tpl.holdingPrefix} Expansion Phase ${ci + 1} [SYN]`,
        budgetAmount: budget.toFixed(2),
        materialCost: mat.toFixed(2),
        laborCost: lab.toFixed(2),
        contractorCost: con.toFixed(2),
        overheadCost: ovh.toFixed(2),
        progressPct: prog,
        status: prog >= 90 ? 'READY_TO_CAPITALIZE' : 'IN_PROGRESS',
        targetAssetCategoryId: cat.id,
      });

      const purchasePrice = round2(rng.logNormal(19.6, 0.55) * scenarioParams.capexGrowthMultiplier);
      const freight = round2(purchasePrice * 0.03);
      const install = round2(purchasePrice * 0.05);
      acqRows.push({
        companyId: ctx.company.id,
        requestNumber: `SYN-ACQ-${dataset.datasetCode}-${String(startAssetOffset + ci + 1).padStart(3, '0')}`,
        assetName: `${rng.pick(tpl.assetNouns)} (Pending Intake #${ci + 1})`,
        categoryId: cat.id,
        poNumber: `SYN-PO-${rng.int(10000, 99999)}`,
        invoiceNumber: `SYN-INV-${rng.int(10000, 99999)}`,
        vendorName: rng.pick(tpl.vendors),
        purchasePrice: purchasePrice.toFixed(2),
        freightCost: freight.toFixed(2),
        installationCost: install.toFixed(2),
        totalCost: round2(purchasePrice + freight + install).toFixed(2),
        assessmentResult: prog >= 70 ? 'CAPITALIZE' : 'PENDING',
        status: prog >= 70 ? 'APPROVED' : 'DRAFT',
      });
    }

    for (const ctx of companyContextList) {
      for (const d of tpl.departments) {
        const bgt = round2(rng.logNormal(22.4, 0.4) * scenarioParams.capexGrowthMultiplier);
        const actual = round2(bgt * rng.beta(4.2, 2.1));
        const committed = round2(Math.max(0, (bgt - actual) * 0.45));
        capexRows.push({
          companyId: ctx.company.id,
          fiscalYear: 2026,
          department: d.name,
          categoryName: tpl.categories[0].name,
          budgetAmount: bgt.toFixed(2),
          committedAmount: committed.toFixed(2),
          actualAmount: actual.toFixed(2),
          status: 'APPROVED',
        });
      }
    }

    await chunkInsert(cipProjects, cipRows, 200);
    await chunkInsert(assetAcquisitions, acqRows, 200);
    await chunkInsert(capexBudgets, capexRows, 200);
    tableCounts.cipProjects += cipRows.length;
    tableCounts.assetAcquisitions += acqRows.length;
    tableCounts.capexBudgets += capexRows.length;

    let rowsSoFar =
      leaseContractRows.length +
      leaseScheduleRows.length +
      cipRows.length +
      acqRows.length +
      capexRows.length;

    // 2. Process Assets & Relational Ledger Rows in Streaming Batches until rowsSoFar >= targetRecords
    const ASSET_BATCH_SIZE = 150;
    let batchStart = 0;

    while (rowsSoFar < run.targetRecords) {
      // Cooperative Pause / Cancel check
      if (control.cancelRequested) {
        control.status = 'CANCELLED';
        await db
          .update(syntheticGenerationRuns)
          .set({ status: 'CANCELLED', completedAt: new Date(), processedRecords: rowsSoFar })
          .where(eq(syntheticGenerationRuns.id, run.id));
        await db
          .update(syntheticDatasets)
          .set({ status: 'CANCELLED', generatedRecords: rowsSoFar, updatedAt: new Date() })
          .where(eq(syntheticDatasets.id, dataset.id));
        return;
      }

      while (control.pauseRequested) {
        control.status = 'PAUSED';
        await db
          .update(syntheticGenerationRuns)
          .set({
            status: 'PAUSED',
            processedRecords: rowsSoFar,
            progressPct: Math.min(99.9, (rowsSoFar / Math.max(1, run.targetRecords)) * 100).toFixed(2),
            checkpointJson: { batchStart, rowsSoFar },
          })
          .where(eq(syntheticGenerationRuns.id, run.id));
        await db
          .update(syntheticDatasets)
          .set({ status: 'PAUSED', generatedRecords: rowsSoFar, updatedAt: new Date() })
          .where(eq(syntheticDatasets.id, dataset.id));

        await new Promise((r) => setTimeout(r, 250));
        if (control.cancelRequested) break;
      }
      if (control.cancelRequested) continue;
      control.status = 'RUNNING';

      const estRemainingAssets = Math.max(1, Math.ceil((run.targetRecords - rowsSoFar) / 10));
      const batchCount = Math.min(ASSET_BATCH_SIZE, estRemainingAssets);
      const batchEnd = batchStart + batchCount;
      const materializeBatch = rowsSoFar < dbMaterializeCapRows;

      const batchAssets: (typeof assets.$inferInsert)[] = [];
      const batchAssetBooks: (typeof assetBooks.$inferInsert)[] = [];
      const batchComponents: (typeof assetComponents.$inferInsert)[] = [];
      const batchDeprSchedules: (typeof depreciationSchedules.$inferInsert)[] = [];
      const batchMaint: (typeof maintenanceWorkOrders.$inferInsert)[] = [];
      const batchVerif: (typeof physicalVerifications.$inferInsert)[] = [];
      const batchImpRev: (typeof impairmentRevaluations.$inferInsert)[] = [];
      const batchDisposals: (typeof disposalTransactions.$inferInsert)[] = [];
      const batchInsurance: (typeof insurancePolicies.$inferInsert)[] = [];
      const batchEvents: (typeof accountingEvents.$inferInsert)[] = [];
      const batchJournals: (typeof journalEntries.$inferInsert)[] = [];
      const batchJournalLines: (typeof journalLines.$inferInsert)[] = [];
      let virtualBatchRows = 0;

      for (let i = batchStart; i < batchEnd; i += 1) {
        const globalIdx = startAssetOffset + i + 1;
        // Pareto/Zipf company & category concentration (realistic 80/20 enterprise distribution)
        const ctx = companyContextList[rng.zipfIndex(companyContextList.length, 1.15)];
        const catIdx = rng.zipfIndex(ctx.categories.length, 1.1);
        const catRow = ctx.categories[catIdx];
        const catMeta = tpl.categories[catIdx] || tpl.categories[0];
        const deptMeta = tpl.departments[rng.zipfIndex(tpl.departments.length, 1.05)];

        const slotIdx = Math.min(slots.length - 1, Math.floor((i / Math.max(1, totalAssetsNeeded)) * slots.length));
        const slot = slots[slotIdx];
        const shockMult = scenarioShockMultiplier(scenarioParams, slot.progressRatio);

        // Log-Normal right-skewed acquisition cost adjusted by temporal seasonality & scenario multiplier
        const rawCost =
          rng.logNormal(catMeta.baseMu, scenarioParams.costSkewSigma) *
          slot.combinedMultiplier *
          scenarioParams.capexGrowthMultiplier *
          shockMult;
        const cost = round2(Math.max(12_000_000, Math.min(85_000_000_000, rawCost)));
        const residualPct = parseFloat(catRow.defaultResidualPct) / 100;
        const residualValue = round2(cost * residualPct);

        // Weibull reliability lifetime perturbation + Beta utilization
        const lifeMultiplier = Math.max(0.65, Math.min(1.4, rng.weibull(1.0, 4.2)));
        const usefulLifeMonths = Math.max(24, Math.round((catRow.defaultUsefulLifeMonths * lifeMultiplier) / 6) * 6);
        const method = catRow.defaultMethod;

        const utilSample = Math.max(
          0.12,
          Math.min(0.995, rng.beta(scenarioParams.utilizationAlpha, scenarioParams.utilizationBeta) * shockMult)
        );
        const utilizationPct = round2(utilSample * 100);

        const isDisposed = rng.next() < scenarioParams.disposalProbability;
        const status = isDisposed
          ? 'DISPOSED'
          : utilizationPct < 55
            ? 'UNDER_MAINTENANCE'
            : utilizationPct < 68
              ? 'IDLE'
              : 'IN_SERVICE';
        const condition =
          status === 'DISPOSED'
            ? 'FAIR'
            : utilizationPct > 85
              ? 'EXCELLENT'
              : utilizationPct > 65
                ? 'GOOD'
                : 'FAIR';

        const acqDate = slot.dateIso;
        const availDateObj = new Date(`${acqDate}T00:00:00Z`);
        availDateObj.setUTCDate(availDateObj.getUTCDate() + rng.int(1, 14));
        const availDate = availDateObj.toISOString().slice(0, 10);

        const assetId = crypto.randomUUID();
        const assetCode = `SYN-${dataset.datasetCode}-${String(globalIdx).padStart(6, '0')}`;
        const vendor = tpl.vendors[rng.zipfIndex(tpl.vendors.length, 1.2)];
        const noun = tpl.assetNouns[rng.int(0, tpl.assetNouns.length - 1)];

        // Accumulate descriptive stats (reservoir sample capped at 4000 for memory safety)
        totalAcquisitionCost = round2(totalAcquisitionCost + cost);
        if (sampledCosts.length < 4000) {
          sampledCosts.push(cost);
        }

        // Months elapsed up to end of horizon
        const monthsElapsed = Math.max(1, Math.min(Math.floor(usefulLifeMonths * 0.75), rng.int(1, 24)));

        // Compute Triple-Book values using centralized accounting engine
        let psakAccum = 0;
        let psakNbv = cost;
        let psakMonthly = 0;
        let psakImp = 0;
        let psakReval = 0;

        const bookPrepared: (typeof assetBooks.$inferInsert)[] = [];
        for (const book of ctx.books) {
          const bRes = book.bookCode === 'FISCAL' ? 0 : residualValue;
          const bLife =
            book.bookCode === 'IFRS'
              ? Math.round(usefulLifeMonths * 1.15)
              : book.bookCode === 'FISCAL'
                ? 96
                : usefulLifeMonths;
          const bMethod = book.bookCode === 'FISCAL' ? 'DOUBLE_DECLINING' : method;

          let accum = 0;
          let lastMonthDepr = 0;
          for (let m = 0; m < monthsElapsed; m += 1) {
            const step = calculatePeriodDepreciation({
              cost,
              residualValue: bRes,
              usefulLifeMonths: bLife,
              method: bMethod,
              accumulatedDepreciation: accum,
            });
            accum = step.newAccumulatedDepreciation;
            lastMonthDepr = step.monthlyDepreciation;
          }

          let imp = 0;
          let reval = 0;
          if (book.bookCode === 'PSAK' && status !== 'DISPOSED') {
            if (rng.next() < scenarioParams.impairmentProbability) {
              const carrying = round2(cost - accum);
              const recoverable = round2(Math.max(bRes, carrying * rng.uniform(0.72, 0.88)));
              const impRes = calculateImpairment(carrying, recoverable, round2(recoverable * 0.96));
              imp = impRes.impairmentLoss;
            } else if (rng.next() < scenarioParams.revaluationProbability) {
              const carrying = round2(cost - accum);
              reval = round2(carrying * rng.uniform(0.08, 0.18));
            }
          }

          const nbv = round2(Math.max(bRes, cost + reval - accum - imp));
          if (book.bookCode === 'PSAK') {
            psakAccum = accum;
            psakNbv = nbv;
            psakMonthly = lastMonthDepr;
            psakImp = imp;
            psakReval = reval;
            totalPsakNbv = round2(totalPsakNbv + nbv);
          }

          bookPrepared.push({
            assetId,
            companyId: ctx.company.id,
            bookId: book.id,
            bookCode: book.bookCode,
            costBasis: cost.toFixed(2),
            residualValue: bRes.toFixed(2),
            usefulLifeMonths: bLife,
            depreciationMethod: bMethod,
            accumulatedDepreciation: accum.toFixed(2),
            accumulatedImpairment: imp.toFixed(2),
            revaluationReserve: reval.toFixed(2),
            netBookValue: nbv.toFixed(2),
            lastDepreciatedPeriod: slot.periodCode,
          });
        }

        const eventId = crypto.randomUUID();
        const journalId = crypto.randomUUID();
        totalJournalVolume = round2(totalJournalVolume + cost);

        if (materializeBatch) {
          batchAssets.push({
            id: assetId,
            companyId: ctx.company.id,
            categoryId: catRow.id,
            assetCode,
            assetName: `${noun} #${globalIdx}`,
            description: `Synthetic ${domain} asset (${scenarioParams.label})`,
            branch: deptMeta.branch,
            department: deptMeta.name,
            costCenter: deptMeta.costCenter,
            profitCenter: deptMeta.profitCenter,
            location: deptMeta.location,
            custodian: `Operator Unit ${(globalIdx % 18) + 1}`,
            manufacturer: vendor.replace('PT ', ''),
            brand: vendor.split(' ')[1] || 'Industrial',
            model: `MDL-${catMeta.code}-${(globalIdx % 50) + 100}`,
            serialNumber: `SN-${dataset.datasetCode}-${globalIdx}`,
            barcode: `QR-${assetCode}`,
            acquisitionDate: acqDate,
            availableForUseDate: availDate,
            acquisitionCost: cost.toFixed(2),
            residualValue: residualValue.toFixed(2),
            usefulLifeMonths,
            depreciationMethod: method,
            condition,
            status,
            poNumber: `SYN-PO-${globalIdx}`,
            invoiceNumber: `SYN-INV-${globalIdx}`,
            vendorName: vendor,
            utilizationPct: utilizationPct.toFixed(2),
          });
          tableCounts.assets += 1;

          batchAssetBooks.push(...bookPrepared);
          tableCounts.assetBooks += bookPrepared.length;

          batchDeprSchedules.push({
            assetId,
            companyId: ctx.company.id,
            bookCode: 'PSAK',
            periodCode: slot.periodCode,
            depreciationAmount: psakMonthly.toFixed(2),
            accumulatedAmount: psakAccum.toFixed(2),
            netBookValue: psakNbv.toFixed(2),
            status: 'POSTED',
          });
          tableCounts.depreciationSchedules += 1;

          if (method === 'COMPONENT_BASED') {
            const c1 = round2(cost * 0.55);
            const c2 = round2(cost - c1);
            batchComponents.push(
              {
                assetId,
                companyId: ctx.company.id,
                componentCode: `${assetCode}-C1`,
                componentName: 'Primary Core Module',
                cost: c1.toFixed(2),
                residualValue: round2(residualValue * 0.55).toFixed(2),
                usefulLifeMonths,
                depreciationMethod: 'STRAIGHT_LINE',
                accumulatedDepreciation: round2(psakAccum * 0.55).toFixed(2),
              },
              {
                assetId,
                companyId: ctx.company.id,
                componentCode: `${assetCode}-C2`,
                componentName: 'Control & Auxiliary Subassembly',
                cost: c2.toFixed(2),
                residualValue: round2(residualValue * 0.45).toFixed(2),
                usefulLifeMonths: Math.max(24, Math.round(usefulLifeMonths * 0.6)),
                depreciationMethod: 'STRAIGHT_LINE',
                accumulatedDepreciation: round2(psakAccum * 0.45).toFixed(2),
              }
            );
            tableCounts.assetComponents += 2;
          }

          // Poisson Maintenance Work Order arrival
          const woCount = Math.min(2, rng.poisson(scenarioParams.maintenancePoissonLambda));
          for (let w = 0; w < woCount; w += 1) {
            const parts = round2(cost * rng.uniform(0.004, 0.022));
            const labor = round2(parts * 0.28);
            const downtime = round2(rng.exponential(0.12) * scenarioParams.downtimeRateMultiplier);
            batchMaint.push({
              assetId,
              companyId: ctx.company.id,
              workOrderNumber: `SYN-WO-${dataset.datasetCode}-${globalIdx}-${w + 1}`,
              maintenanceType: status === 'UNDER_MAINTENANCE' ? 'CORRECTIVE' : 'PREVENTIVE',
              description: `Scheduled reliability service (${scenarioParams.scenario})`,
              vendorName: vendor,
              partsCost: parts.toFixed(2),
              laborCost: labor.toFixed(2),
              totalCost: round2(parts + labor).toFixed(2),
              downtimeHours: Math.min(180, downtime).toFixed(2),
              isCapitalizable: false,
              scheduledDate: availDate,
              status: status === 'UNDER_MAINTENANCE' ? 'IN_PROGRESS' : 'COMPLETED',
            });
            tableCounts.maintenanceWorkOrders += 1;
          }

          if (i % 3 === 0) {
            const disc = rng.next() < 0.08 ? 'LOCATION_DISCREPANCY' : 'MATCHED';
            batchVerif.push({
              assetId,
              companyId: ctx.company.id,
              verificationBatch: `SYN-AUDIT-${slot.periodCode}`,
              scannedCode: `QR-${assetCode}`,
              expectedLocation: deptMeta.location,
              actualLocation: disc === 'MATCHED' ? deptMeta.location : `${deptMeta.branch} Maintenance Bay`,
              conditionAssessment: condition,
              custodianConfirmed: disc === 'MATCHED',
              discrepancyStatus: disc,
              verifiedBy: params.userEmail,
            });
            tableCounts.physicalVerifications += 1;
          }

          if (psakImp > 0 || psakReval > 0) {
            batchImpRev.push({
              assetId,
              companyId: ctx.company.id,
              eventType: psakImp > 0 ? 'IMPAIRMENT' : 'REVALUATION',
              bookCode: 'PSAK',
              assessmentDate: availDate,
              carryingAmountBefore: round2(cost - psakAccum).toFixed(2),
              recoverableOrFairValue: psakNbv.toFixed(2),
              adjustmentAmount: (psakImp > 0 ? psakImp : psakReval).toFixed(2),
              reserveDelta: psakReval.toFixed(2),
              valuerOrCgu: psakImp > 0 ? `CGU-${deptMeta.code}` : 'KJPP Synthetic Appraiser',
              status: 'POSTED',
            });
            tableCounts.impairmentRevaluations += 1;
          }

          if (isDisposed) {
            const dispCalc = calculateDisposal(psakNbv, round2(psakNbv * rng.uniform(0.85, 1.25)), round2(psakNbv * 0.02));
            batchDisposals.push({
              assetId,
              companyId: ctx.company.id,
              disposalType: 'SALE',
              disposalDate: availDate,
              saleProceeds: round2(dispCalc.netProceeds + psakNbv * 0.02).toFixed(2),
              disposalCosts: round2(psakNbv * 0.02).toFixed(2),
              nbvAtDisposal: psakNbv.toFixed(2),
              gainLoss: dispCalc.gainLoss.toFixed(2),
              status: 'POSTED',
            });
            tableCounts.disposalTransactions += 1;
          }

          if (i % 5 === 0) {
            batchInsurance.push({
              assetId,
              companyId: ctx.company.id,
              policyNumber: `SYN-POL-${dataset.datasetCode}-${globalIdx}`,
              provider: 'Asuransi Industri Simulasi Tbk',
              coverageAmount: cost.toFixed(2),
              premiumAmount: round2(cost * 0.011).toFixed(2),
              effectiveDate: acqDate,
              expiryDate: `${Number(acqDate.slice(0, 4)) + 1}${acqDate.slice(4)}`,
              status: 'ACTIVE',
            });
            tableCounts.insurancePolicies += 1;
          }

          // Balanced GL Event + Entry + 2 Lines (strict Dr === Cr)
          batchEvents.push({
            id: eventId,
            companyId: ctx.company.id,
            bookCode: 'PSAK',
            sourceModule: 'SYNTHETIC_ASSET',
            sourceRecordId: assetId,
            eventType: 'ASSET_CAPITALIZATION',
            periodCode: slot.periodCode,
            postingDate: acqDate,
            approvalStatus: 'APPROVED',
            postingStatus: 'POSTED',
            idempotencyKey: `SYN-CAP-${assetId}`,
          });
          tableCounts.accountingEvents += 1;

          batchJournals.push({
            id: journalId,
            eventId,
            companyId: ctx.company.id,
            journalNumber: `SYN-JRN-${dataset.datasetCode}-${String(globalIdx).padStart(6, '0')}`,
            bookCode: 'PSAK',
            periodCode: slot.periodCode,
            postingDate: acqDate,
            description: `[SYNTHETIC] Capitalize ${noun} (${assetCode})`,
            totalDebit: cost.toFixed(2),
            totalCredit: cost.toFixed(2),
            isImmutable: true,
          });
          tableCounts.journalEntries += 1;

          batchJournalLines.push(
            {
              journalEntryId: journalId,
              lineNumber: 1,
              accountCode: '1510',
              accountName: 'Fixed Assets [SYN]',
              costCenter: deptMeta.costCenter,
              debit: cost.toFixed(2),
              credit: '0.00',
              memo: assetCode,
            },
            {
              journalEntryId: journalId,
              lineNumber: 2,
              accountCode: '2110',
              accountName: 'Accounts Payable Clearing [SYN]',
              costCenter: deptMeta.costCenter,
              debit: '0.00',
              credit: cost.toFixed(2),
              memo: assetCode,
            }
          );
          tableCounts.journalLines += 2;
        } else {
          // Streaming high-volume virtual accounting rows (above DB cap in HYBRID_STREAM mode)
          virtualBatchRows += 11;
        }
      }

      if (materializeBatch) {
        await chunkInsert(assets, batchAssets, 200);
        await chunkInsert(assetBooks, batchAssetBooks, 250);
        await chunkInsert(depreciationSchedules, batchDeprSchedules, 300);
        await chunkInsert(assetComponents, batchComponents, 250);
        await chunkInsert(maintenanceWorkOrders, batchMaint, 250);
        await chunkInsert(physicalVerifications, batchVerif, 250);
        await chunkInsert(impairmentRevaluations, batchImpRev, 250);
        await chunkInsert(disposalTransactions, batchDisposals, 250);
        await chunkInsert(insurancePolicies, batchInsurance, 250);
        await chunkInsert(accountingEvents, batchEvents, 250);
        await chunkInsert(journalEntries, batchJournals, 250);
        await chunkInsert(journalLines, batchJournalLines, 300);

        rowsSoFar +=
          batchAssets.length +
          batchAssetBooks.length +
          batchDeprSchedules.length +
          batchComponents.length +
          batchMaint.length +
          batchVerif.length +
          batchImpRev.length +
          batchDisposals.length +
          batchInsurance.length +
          batchEvents.length +
          batchJournals.length +
          batchJournalLines.length;
      } else {
        rowsSoFar += virtualBatchRows;
      }

      const elapsedSec = Math.max(0.05, (Date.now() - control.startedAtMs) / 1000);
      const rps = round2(rowsSoFar / elapsedSec);
      const heapMb = Math.max(control.peakMemoryMb, getCurrentHeapMb());
      control.processedRecords = rowsSoFar;
      control.recordsPerSec = rps;
      control.peakMemoryMb = heapMb;

      await db
        .update(syntheticGenerationRuns)
        .set({
          processedRecords: rowsSoFar,
          progressPct: Math.min(99.5, (rowsSoFar / Math.max(1, run.targetRecords)) * 100).toFixed(2),
          recordsPerSec: rps.toFixed(2),
          durationMs: Date.now() - control.startedAtMs,
          peakMemoryMb: heapMb.toFixed(2),
        })
        .where(eq(syntheticGenerationRuns.id, run.id));

      batchStart = batchEnd;
      await yieldEventLoop();
    }

    // 3. Finalize stats & mark run COMPLETED
    const costStats = computeDescriptiveStats(sampledCosts);
    const totalMaterializedRows = Object.values(tableCounts).reduce((a, b) => a + b, 0);
    const durationMs = Date.now() - control.startedAtMs;
    const finalRps = round2(rowsSoFar / Math.max(0.05, durationMs / 1000));

    const statsPayload = {
      storageModeUsed: effectiveStorageMode,
      materializedDbRows: totalMaterializedRows,
      totalSyntheticRecords: Math.max(rowsSoFar, totalMaterializedRows),
      totalAcquisitionCost,
      totalPsakNbv,
      totalLeaseLiability,
      totalJournalVolume,
      tableCounts,
      costDistributionSample: costStats,
    };

    await db
      .update(syntheticDatasets)
      .set({
        generatedRecords: Math.max(rowsSoFar, totalMaterializedRows),
        statsJson: statsPayload,
        status: 'ACTIVE',
        updatedAt: new Date(),
      })
      .where(eq(syntheticDatasets.id, dataset.id));

    // Run 5-layer validation automatically after generation
    await validateSyntheticDataset(dataset.id);

    control.status = 'COMPLETED';
    control.processedRecords = Math.max(rowsSoFar, totalMaterializedRows);
    control.recordsPerSec = finalRps;

    await db
      .update(syntheticGenerationRuns)
      .set({
        status: 'COMPLETED',
        processedRecords: Math.max(rowsSoFar, totalMaterializedRows),
        progressPct: '100.00',
        recordsPerSec: finalRps.toFixed(2),
        durationMs,
        peakMemoryMb: control.peakMemoryMb.toFixed(2),
        completedAt: new Date(),
      })
      .where(eq(syntheticGenerationRuns.id, run.id));
  } catch (err: any) {
    control.status = 'FAILED';
    control.errorMessage = err.message || 'Synthetic generation failed.';
    await db
      .update(syntheticGenerationRuns)
      .set({
        status: 'FAILED',
        errorMessage: control.errorMessage,
        durationMs: Date.now() - control.startedAtMs,
        completedAt: new Date(),
      })
      .where(eq(syntheticGenerationRuns.id, run.id));
    await db
      .update(syntheticDatasets)
      .set({ status: 'FAILED', updatedAt: new Date() })
      .where(eq(syntheticDatasets.id, dataset.id));
  }
}

export function controlSyntheticJob(
  runId: string,
  action: 'PAUSE' | 'RESUME' | 'CANCEL'
): JobControlState | null {
  const job = activeJobs.get(runId);
  if (!job) return null;
  if (action === 'PAUSE') {
    job.pauseRequested = true;
  } else if (action === 'RESUME') {
    job.pauseRequested = false;
  } else if (action === 'CANCEL') {
    job.cancelRequested = true;
    job.pauseRequested = false;
  }
  return job;
}

export function getLiveJobControlState(runId: string): JobControlState | null {
  return activeJobs.get(runId) || null;
}

export async function getSyntheticOverview() {
  const [datasets, runs, reports, synOrgs] = await Promise.all([
    db.select().from(syntheticDatasets).orderBy(desc(syntheticDatasets.createdAt)),
    db.select().from(syntheticGenerationRuns).orderBy(desc(syntheticGenerationRuns.startedAt)).limit(30),
    db.select().from(syntheticValidationReports).orderBy(desc(syntheticValidationReports.createdAt)).limit(20),
    db.select().from(organizations).where(like(organizations.code, 'SYN-%')),
  ]);

  const enrichedRuns = runs.map((r) => {
    const live = activeJobs.get(r.id);
    return live
      ? {
          ...r,
          status: live.status,
          processedRecords: live.processedRecords,
          recordsPerSec: live.recordsPerSec.toFixed(2),
          peakMemoryMb: live.peakMemoryMb.toFixed(2),
        }
      : r;
  });

  return {
    datasets,
    runs: enrichedRuns,
    reports,
    isolatedSyntheticOrgCount: synOrgs.length,
    domainCatalog: Object.values(DOMAIN_TEMPLATES).map((d) => ({
      code: d.code,
      label: d.label,
      holdingPrefix: d.holdingPrefix,
      categoriesCount: d.categories.length,
    })),
  };
}

export async function deleteSyntheticDataset(datasetId: string): Promise<{ deletedAssets: number }> {
  const [dataset] = await db
    .select()
    .from(syntheticDatasets)
    .where(eq(syntheticDatasets.id, datasetId))
    .limit(1);
  if (!dataset) throw new Error('Synthetic dataset not found.');

  // Cancel active run if running
  for (const job of activeJobs.values()) {
    if (job.datasetId === datasetId) {
      job.cancelRequested = true;
      job.pauseRequested = false;
    }
  }

  let deletedAssets = 0;
  if (dataset.organizationId) {
    const res = await deleteOrganizationDataSafely(dataset.organizationId);
    deletedAssets = res.deletedAssets;
  }

  await db.delete(syntheticValidationReports).where(eq(syntheticValidationReports.datasetId, datasetId));
  await db.delete(syntheticGenerationRuns).where(eq(syntheticGenerationRuns.datasetId, datasetId));
  await db.delete(syntheticDatasets).where(eq(syntheticDatasets.id, datasetId));
  return { deletedAssets };
}

/**
 * Deletes ONLY synthetic datasets & SYN-* organizations.
 * Guarantees 0 mutations on user's real ORG-* organizations!
 */
export async function resetAllSyntheticData(): Promise<{
  deletedDatasets: number;
  deletedOrganizations: number;
  deletedAssets: number;
}> {
  for (const job of activeJobs.values()) {
    job.cancelRequested = true;
    job.pauseRequested = false;
  }

  const allDatasets = await db.select().from(syntheticDatasets);
  const synOrgs = await db.select().from(organizations).where(like(organizations.code, 'SYN-%'));

  let deletedAssets = 0;
  await db.delete(syntheticValidationReports);
  await db.delete(syntheticGenerationRuns);
  await db.delete(syntheticDatasets);

  for (const org of synOrgs) {
    const res = await deleteOrganizationDataSafely(org.id);
    deletedAssets += res.deletedAssets;
  }

  return {
    deletedDatasets: allDatasets.length,
    deletedOrganizations: synOrgs.length,
    deletedAssets,
  };
}

/**
 * Streaming CSV / JSON / SpreadsheetML Excel Export for Synthetic Datasets.
 */
export async function streamSyntheticExport(
  datasetId: string,
  format: 'csv' | 'json' | 'excel',
  res: Response
): Promise<void> {
  const [dataset] = await db
    .select()
    .from(syntheticDatasets)
    .where(eq(syntheticDatasets.id, datasetId))
    .limit(1);

  if (!dataset || !dataset.organizationId) {
    res.status(404).json({ error: 'Synthetic dataset not found.' });
    return;
  }

  const orgComps = await db
    .select()
    .from(companies)
    .where(eq(companies.organizationId, dataset.organizationId));
  const compIds = orgComps.map((c) => c.id);
  const compMap = new Map(orgComps.map((c) => [c.id, c]));

  const [assetRows, bookRows, leaseRows, catRows] = await Promise.all([
    db.select().from(assets).where(inArray(assets.companyId, compIds)),
    db.select().from(assetBooks).where(inArray(assetBooks.companyId, compIds)),
    db.select().from(leaseContracts).where(inArray(leaseContracts.companyId, compIds)),
    db.select().from(assetCategories).where(inArray(assetCategories.companyId, compIds)),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c.name]));
  const psakMap = new Map(bookRows.filter((b) => b.bookCode === 'PSAK').map((b) => [b.assetId, b]));
  const ifrsMap = new Map(bookRows.filter((b) => b.bookCode === 'IFRS').map((b) => [b.assetId, b]));

  const escCsv = (val: string | number | null | undefined) => {
    const s = String(val ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const escXml = (val: string | number | null | undefined) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="synthetic_${dataset.datasetCode}.json"`);
    res.write(
      JSON.stringify(
        {
          syntheticWatermark: 'SYNTHETIC DATA — NOT REAL BUSINESS DATA',
          dataset: {
            datasetCode: dataset.datasetCode,
            name: dataset.name,
            domain: dataset.industryDomain,
            scenario: dataset.scenario,
            seed: dataset.seed,
            version: dataset.version,
          },
          assetsCount: assetRows.length,
          leasesCount: leaseRows.length,
          assets: assetRows.map((a) => ({
            assetCode: a.assetCode,
            assetName: a.assetName,
            companyCode: compMap.get(a.companyId)?.code || '',
            category: catMap.get(a.categoryId) || '',
            acquisitionDate: a.acquisitionDate,
            acquisitionCost: Number(a.acquisitionCost),
            residualValue: Number(a.residualValue),
            psakNbv: Number(psakMap.get(a.id)?.netBookValue || a.acquisitionCost),
            ifrsNbv: Number(ifrsMap.get(a.id)?.netBookValue || a.acquisitionCost),
            utilizationPct: Number(a.utilizationPct),
            status: a.status,
            method: a.depreciationMethod,
          })),
          leases: leaseRows.map((l) => ({
            contractNumber: l.contractNumber,
            contractTitle: l.contractTitle,
            commencementDate: l.commencementDate,
            leaseTermMonths: l.leaseTermMonths,
            paymentAmount: Number(l.paymentAmount),
            discountRateAnnual: Number(l.discountRateAnnual),
            initialLiability: Number(l.initialLiability),
            initialRouAsset: Number(l.initialRouAsset),
          })),
        },
        null,
        2
      )
    );
    res.end();
    return;
  }

  if (format === 'excel') {
    // SpreadsheetML multi-sheet XML (.xls) opening natively in Excel / LibreOffice / Google Sheets
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="synthetic_${dataset.datasetCode}.xls"`);
    res.write(`<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Synthetic_Assets">
  <Table>
   <Row>
    <Cell><Data ss:Type="String">WATERMARK</Data></Cell>
    <Cell><Data ss:Type="String">SYNTHETIC DATA - NOT REAL BUSINESS DATA</Data></Cell>
    <Cell><Data ss:Type="String">Scenario: ${escXml(dataset.scenario)}</Data></Cell>
    <Cell><Data ss:Type="String">Seed: ${dataset.seed}</Data></Cell>
   </Row>
   <Row>
    <Cell><Data ss:Type="String">Asset Code</Data></Cell>
    <Cell><Data ss:Type="String">Asset Name</Data></Cell>
    <Cell><Data ss:Type="String">Entity</Data></Cell>
    <Cell><Data ss:Type="String">Category</Data></Cell>
    <Cell><Data ss:Type="String">Acq Date</Data></Cell>
    <Cell><Data ss:Type="String">Acquisition Cost</Data></Cell>
    <Cell><Data ss:Type="String">PSAK NBV</Data></Cell>
    <Cell><Data ss:Type="String">IFRS NBV</Data></Cell>
    <Cell><Data ss:Type="String">Utilization %</Data></Cell>
    <Cell><Data ss:Type="String">Status</Data></Cell>
   </Row>
`);
    for (const a of assetRows) {
      const pNbv = Number(psakMap.get(a.id)?.netBookValue || a.acquisitionCost);
      const iNbv = Number(ifrsMap.get(a.id)?.netBookValue || a.acquisitionCost);
      res.write(`   <Row>
    <Cell><Data ss:Type="String">${escXml(a.assetCode)}</Data></Cell>
    <Cell><Data ss:Type="String">${escXml(a.assetName)}</Data></Cell>
    <Cell><Data ss:Type="String">${escXml(compMap.get(a.companyId)?.code)}</Data></Cell>
    <Cell><Data ss:Type="String">${escXml(catMap.get(a.categoryId))}</Data></Cell>
    <Cell><Data ss:Type="String">${escXml(a.acquisitionDate)}</Data></Cell>
    <Cell><Data ss:Type="Number">${Number(a.acquisitionCost)}</Data></Cell>
    <Cell><Data ss:Type="Number">${pNbv}</Data></Cell>
    <Cell><Data ss:Type="Number">${iNbv}</Data></Cell>
    <Cell><Data ss:Type="Number">${Number(a.utilizationPct)}</Data></Cell>
    <Cell><Data ss:Type="String">${escXml(a.status)}</Data></Cell>
   </Row>\n`);
    }
    res.write(`  </Table>
 </Worksheet>
 <Worksheet ss:Name="PSAK116_Leases">
  <Table>
   <Row>
    <Cell><Data ss:Type="String">Contract Number</Data></Cell>
    <Cell><Data ss:Type="String">Title</Data></Cell>
    <Cell><Data ss:Type="String">Commencement</Data></Cell>
    <Cell><Data ss:Type="String">Term Months</Data></Cell>
    <Cell><Data ss:Type="String">Payment</Data></Cell>
    <Cell><Data ss:Type="String">IBR %</Data></Cell>
    <Cell><Data ss:Type="String">Initial Liability</Data></Cell>
    <Cell><Data ss:Type="String">Initial ROU Asset</Data></Cell>
   </Row>\n`);
    for (const l of leaseRows) {
      res.write(`   <Row>
    <Cell><Data ss:Type="String">${escXml(l.contractNumber)}</Data></Cell>
    <Cell><Data ss:Type="String">${escXml(l.contractTitle)}</Data></Cell>
    <Cell><Data ss:Type="String">${escXml(l.commencementDate)}</Data></Cell>
    <Cell><Data ss:Type="Number">${l.leaseTermMonths}</Data></Cell>
    <Cell><Data ss:Type="Number">${Number(l.paymentAmount)}</Data></Cell>
    <Cell><Data ss:Type="Number">${Number(l.discountRateAnnual)}</Data></Cell>
    <Cell><Data ss:Type="Number">${Number(l.initialLiability)}</Data></Cell>
    <Cell><Data ss:Type="Number">${Number(l.initialRouAsset)}</Data></Cell>
   </Row>\n`);
    }
    res.write(`  </Table>
 </Worksheet>
</Workbook>`);
    res.end();
    return;
  }

  // Streaming CSV
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="synthetic_${dataset.datasetCode}.csv"`);
  res.write(`# SYNTHETIC DATA — NOT REAL BUSINESS DATA | Dataset ${dataset.datasetCode} | Scenario ${dataset.scenario} | Seed ${dataset.seed}\n`);
  res.write('assetCode,assetName,companyCode,category,acquisitionDate,acquisitionCost,residualValue,psakNbv,ifrsNbv,utilizationPct,status,method\n');

  for (let i = 0; i < assetRows.length; i += 1) {
    const a = assetRows[i];
    const pNbv = psakMap.get(a.id)?.netBookValue || a.acquisitionCost;
    const iNbv = ifrsMap.get(a.id)?.netBookValue || a.acquisitionCost;
    res.write(
      [
        escCsv(a.assetCode),
        escCsv(a.assetName),
        escCsv(compMap.get(a.companyId)?.code || ''),
        escCsv(catMap.get(a.categoryId) || ''),
        escCsv(a.acquisitionDate),
        a.acquisitionCost,
        a.residualValue,
        pNbv,
        iNbv,
        a.utilizationPct,
        escCsv(a.status),
        escCsv(a.depreciationMethod),
      ].join(',') + '\n'
    );
  }
  res.end();
}

/**
 * Imports user-supplied synthetic JSON/CSV rows into an isolated SYN-IMP-* organization.
 */
export async function importSyntheticRecords(input: {
  name: string;
  domain: SyntheticDomainCode;
  scenario: ScenarioCode;
  records: {
    assetName: string;
    acquisitionCost: number;
    residualValue?: number;
    usefulLifeMonths?: number;
    acquisitionDate?: string;
    department?: string;
    method?: string;
  }[];
  userId: string;
  userEmail: string;
}) {
  const uniqueSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const datasetCode = `IMP${uniqueSuffix}`;
  const provisioned = await provisionSyntheticOrganization({
    datasetCode,
    domain: input.domain,
    userId: input.userId,
    dateStart: '2025-01-01',
    dateEnd: '2026-12-31',
  });

  const holding = provisioned.holding;
  const meta = provisioned.companyMeta.get(holding.id)!;
  const cat = meta.categories[0];

  const assetBatch: (typeof assets.$inferInsert)[] = [];
  const bookBatch: (typeof assetBooks.$inferInsert)[] = [];
  const eventBatch: (typeof accountingEvents.$inferInsert)[] = [];
  const journalBatch: (typeof journalEntries.$inferInsert)[] = [];
  const lineBatch: (typeof journalLines.$inferInsert)[] = [];
  let totalCost = 0;

  for (let i = 0; i < input.records.length; i += 1) {
    const rec = input.records[i];
    const assetId = crypto.randomUUID();
    const assetCode = `SYN-${datasetCode}-${String(i + 1).padStart(5, '0')}`;
    const cost = round2(Math.max(5_000_000, rec.acquisitionCost));
    const resVal = round2(rec.residualValue ?? cost * 0.1);
    const life = rec.usefulLifeMonths ?? 60;
    const acqDate = rec.acquisitionDate || '2026-01-15';
    const method = rec.method || 'STRAIGHT_LINE';
    totalCost = round2(totalCost + cost);

    assetBatch.push({
      id: assetId,
      companyId: holding.id,
      categoryId: cat.id,
      assetCode,
      assetName: rec.assetName,
      description: 'Imported synthetic dataset record',
      branch: 'HQ',
      department: rec.department || 'Operations',
      costCenter: 'CC-100',
      profitCenter: 'PC-100',
      location: 'Main Facility',
      custodian: 'Synthetic Import',
      acquisitionDate: acqDate,
      availableForUseDate: acqDate,
      acquisitionCost: cost.toFixed(2),
      residualValue: resVal.toFixed(2),
      usefulLifeMonths: life,
      depreciationMethod: method,
      utilizationPct: '85.00',
    });

    for (const book of Object.values(meta.books)) {
      bookBatch.push({
        assetId,
        companyId: holding.id,
        bookId: book.id,
        bookCode: book.bookCode,
        costBasis: cost.toFixed(2),
        residualValue: (book.bookCode === 'FISCAL' ? 0 : resVal).toFixed(2),
        usefulLifeMonths: book.bookCode === 'FISCAL' ? 96 : life,
        depreciationMethod: book.bookCode === 'FISCAL' ? 'DOUBLE_DECLINING' : method,
        netBookValue: cost.toFixed(2),
      });
    }

    const eventId = crypto.randomUUID();
    const journalId = crypto.randomUUID();
    eventBatch.push({
      id: eventId,
      companyId: holding.id,
      bookCode: 'PSAK',
      sourceModule: 'SYNTHETIC_IMPORT',
      sourceRecordId: assetId,
      eventType: 'ASSET_CAPITALIZATION',
      periodCode: acqDate.slice(0, 7),
      postingDate: acqDate,
      idempotencyKey: `SYN-IMP-${assetId}`,
    });
    journalBatch.push({
      id: journalId,
      eventId,
      companyId: holding.id,
      journalNumber: `SYN-JRN-${datasetCode}-${String(i + 1).padStart(5, '0')}`,
      bookCode: 'PSAK',
      periodCode: acqDate.slice(0, 7),
      postingDate: acqDate,
      description: `[SYNTHETIC IMPORT] ${rec.assetName}`,
      totalDebit: cost.toFixed(2),
      totalCredit: cost.toFixed(2),
      isImmutable: true,
    });
    lineBatch.push(
      { journalEntryId: journalId, lineNumber: 1, accountCode: '1510', accountName: 'Fixed Assets [SYN]', costCenter: 'CC-100', debit: cost.toFixed(2), credit: '0.00' },
      { journalEntryId: journalId, lineNumber: 2, accountCode: '2110', accountName: 'Accounts Payable [SYN]', costCenter: 'CC-100', debit: '0.00', credit: cost.toFixed(2) }
    );
  }

  await chunkInsert(assets, assetBatch, 200);
  await chunkInsert(assetBooks, bookBatch, 250);
  await chunkInsert(accountingEvents, eventBatch, 250);
  await chunkInsert(journalEntries, journalBatch, 250);
  await chunkInsert(journalLines, lineBatch, 300);

  const totalInserted = assetBatch.length + bookBatch.length + eventBatch.length + journalBatch.length + lineBatch.length;
  const [dataset] = await db
    .insert(syntheticDatasets)
    .values({
      datasetCode,
      name: input.name,
      industryDomain: input.domain,
      moduleScope: 'FULL_SUITE',
      scenario: input.scenario,
      seed: 9999,
      targetRecords: totalInserted,
      generatedRecords: totalInserted,
      dateStart: '2026-01-01',
      dateEnd: '2026-12-31',
      frequency: 'MONTHLY',
      organizationId: provisioned.org.id,
      holdingCompanyId: holding.id,
      scenarioParamsJson: resolveScenarioParams(input.scenario),
      statsJson: {
        storageModeUsed: 'POSTGRES_FULL',
        materializedDbRows: totalInserted,
        totalSyntheticRecords: totalInserted,
        totalAcquisitionCost: totalCost,
        tableCounts: {
          assets: assetBatch.length,
          assetBooks: bookBatch.length,
          journalEntries: journalBatch.length,
        },
      },
      status: 'ACTIVE',
      version: 1,
      isSynthetic: true,
    })
    .returning();

  const report = await validateSyntheticDataset(dataset.id);
  return { dataset, report };
}
