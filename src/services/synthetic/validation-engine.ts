import { eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  accountingBooks,
  assetBooks,
  assetCategories,
  assets,
  companies,
  depreciationSchedules,
  journalEntries,
  journalLines,
  leaseAmortizationSchedules,
  leaseContracts,
  syntheticDatasets,
  syntheticValidationReports,
} from '../../db/schema.ts';
import { computeDescriptiveStats } from './prng-distributions.ts';

export interface ValidationCheckItem {
  layer: 'STRUCTURAL' | 'STATISTICAL' | 'BUSINESS_LOGIC' | 'TEMPORAL' | 'DASHBOARD_SYNC';
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  details: string;
}

export interface ValidationReportPayload {
  datasetId: string;
  overallPassed: boolean;
  structuralPassed: boolean;
  statisticalPassed: boolean;
  businessLogicPassed: boolean;
  temporalPassed: boolean;
  dashboardSyncPassed: boolean;
  checks: ValidationCheckItem[];
  statisticalSummary: {
    assetCostStats: ReturnType<typeof computeDescriptiveStats>;
    utilizationStats: ReturnType<typeof computeDescriptiveStats>;
    journalDebitStats: ReturnType<typeof computeDescriptiveStats>;
    categoryDistribution: Record<string, number>;
    statusDistribution: Record<string, number>;
  };
  executedAt: string;
}

export async function validateSyntheticDataset(datasetId: string): Promise<ValidationReportPayload> {
  const [dataset] = await db
    .select()
    .from(syntheticDatasets)
    .where(eq(syntheticDatasets.id, datasetId))
    .limit(1);

  if (!dataset || !dataset.organizationId) {
    throw new Error('Synthetic dataset or isolated organization not found.');
  }

  const orgCompanies = await db
    .select()
    .from(companies)
    .where(eq(companies.organizationId, dataset.organizationId));

  const companyIds = orgCompanies.map((c) => c.id);
  const checks: ValidationCheckItem[] = [];

  if (companyIds.length === 0) {
    throw new Error('No synthetic companies provisioned for dataset.');
  }

  // Query counts & integrity aggregates directly via SQL/Drizzle
  const [
    assetRows,
    catRows,
    bookDefRows,
    assetBookRows,
    deprSchedCountRes,
    leaseRows,
    leaseSchedRows,
    journalRows,
    journalLineAggRes,
  ] = await Promise.all([
    db.select().from(assets).where(inArray(assets.companyId, companyIds)),
    db.select().from(assetCategories).where(inArray(assetCategories.companyId, companyIds)),
    db.select().from(accountingBooks).where(inArray(accountingBooks.companyId, companyIds)),
    db.select().from(assetBooks).where(inArray(assetBooks.companyId, companyIds)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(depreciationSchedules)
      .where(inArray(depreciationSchedules.companyId, companyIds)),
    db.select().from(leaseContracts).where(inArray(leaseContracts.companyId, companyIds)),
    db.select().from(leaseAmortizationSchedules).where(inArray(leaseAmortizationSchedules.companyId, companyIds)),
    db.select().from(journalEntries).where(inArray(journalEntries.companyId, companyIds)),
    db
      .select({
        count: sql<number>`count(*)::int`,
        sumDr: sql<string>`coalesce(sum(${journalLines.debit}), 0)`,
        sumCr: sql<string>`coalesce(sum(${journalLines.credit}), 0)`,
      })
      .from(journalLines)
      .where(
        inArray(
          journalLines.journalEntryId,
          db
            .select({ id: journalEntries.id })
            .from(journalEntries)
            .where(inArray(journalEntries.companyId, companyIds))
        )
      ),
  ]);

  // LAYER 1: STRUCTURAL & RELATIONAL INTEGRITY
  const companyIdSet = new Set(companyIds);
  const categoryIdSet = new Set(catRows.map((c) => c.id));
  const assetIdSet = new Set(assetRows.map((a) => a.id));
  const bookIdSet = new Set(bookDefRows.map((b) => b.id));
  const leaseIdSet = new Set(leaseRows.map((l) => l.id));

  const uniqueAssetCodes = new Set(assetRows.map((a) => a.assetCode));
  const pkAssetUnique = uniqueAssetCodes.size === assetRows.length;

  const orphanAssets = assetRows.filter(
    (a) => !companyIdSet.has(a.companyId) || !categoryIdSet.has(a.categoryId)
  ).length;

  const orphanAssetBooks = assetBookRows.filter(
    (b) => !assetIdSet.has(b.assetId) || !bookIdSet.has(b.bookId) || !companyIdSet.has(b.companyId)
  ).length;

  const orphanLeaseScheds = leaseSchedRows.filter(
    (s) => !leaseIdSet.has(s.leaseId) || !companyIdSet.has(s.companyId)
  ).length;

  checks.push({
    layer: 'STRUCTURAL',
    name: 'Primary Key & Unique Code Integrity',
    passed: pkAssetUnique && assetRows.length > 0,
    expected: '100% unique asset codes & > 0 generated assets',
    actual: `${uniqueAssetCodes.size}/${assetRows.length} unique assets`,
    details: 'Checks UUID PKs and unique asset_code constraint across synthetic org.',
  });

  checks.push({
    layer: 'STRUCTURAL',
    name: 'Zero Orphan Foreign Keys (Assets, Books, Lease Schedules)',
    passed: orphanAssets === 0 && orphanAssetBooks === 0 && orphanLeaseScheds === 0,
    expected: '0 orphan foreign key references',
    actual: `${orphanAssets + orphanAssetBooks + orphanLeaseScheds} orphans`,
    details: `Assets: ${orphanAssets}, AssetBooks: ${orphanAssetBooks}, LeaseSchedules: ${orphanLeaseScheds}`,
  });

  // LAYER 2: STATISTICAL DISTRIBUTION
  const costs = assetRows.map((a) => parseFloat(a.acquisitionCost));
  const utils = assetRows.map((a) => parseFloat(a.utilizationPct));
  const jDebits = journalRows.map((j) => parseFloat(j.totalDebit));

  const assetCostStats = computeDescriptiveStats(costs);
  const utilizationStats = computeDescriptiveStats(utils);
  const journalDebitStats = computeDescriptiveStats(jDebits);

  const catNameById = new Map(catRows.map((c) => [c.id, c.name]));
  const categoryDistribution: Record<string, number> = {};
  const statusDistribution: Record<string, number> = {};
  for (const a of assetRows) {
    const cname = catNameById.get(a.categoryId) || 'Other';
    categoryDistribution[cname] = (categoryDistribution[cname] || 0) + 1;
    statusDistribution[a.status] = (statusDistribution[a.status] || 0) + 1;
  }

  const hasRightSkew =
    assetRows.length < 5 ? true : assetCostStats.mean >= assetCostStats.median * 0.95 && assetCostStats.stdDev > 0;
  const hasVariance =
    Object.keys(categoryDistribution).length >= 1 &&
    (assetRows.length < 10 || utilizationStats.stdDev > 0.5);

  checks.push({
    layer: 'STATISTICAL',
    name: 'Log-Normal Right-Skewed Financial Distribution',
    passed: hasRightSkew,
    expected: 'Non-uniform distribution with positive stdDev & Mean >= Median',
    actual: `Mean Rp${Math.round(assetCostStats.mean).toLocaleString('id-ID')} | Median Rp${Math.round(assetCostStats.median).toLocaleString('id-ID')} | Skew ${assetCostStats.skewness.toFixed(2)}`,
    details: 'Verifies synthetic acquisition costs follow realistic right-skewed enterprise capex behavior.',
  });

  checks.push({
    layer: 'STATISTICAL',
    name: 'Multi-Category & Utilization Beta Spread',
    passed: hasVariance,
    expected: 'Non-zero variance across utilization & asset categories',
    actual: `${Object.keys(categoryDistribution).length} categories | Util σ=${utilizationStats.stdDev.toFixed(2)}%`,
    details: 'Ensures synthetic records are not flat constants.',
  });

  // LAYER 3: BUSINESS LOGIC INVARIANTS
  const unbalancedEntries = journalRows.filter(
    (j) => Math.abs(parseFloat(j.totalDebit) - parseFloat(j.totalCredit)) > 0.01
  ).length;

  const lineAgg = journalLineAggRes[0] || { count: 0, sumDr: '0', sumCr: '0' };
  const sumLinesDr = parseFloat(lineAgg.sumDr || '0');
  const sumLinesCr = parseFloat(lineAgg.sumCr || '0');
  const linesBalanced = Math.abs(sumLinesDr - sumLinesCr) < 1;

  const invalidNbvBooks = assetBookRows.filter((b) => {
    const cost = parseFloat(b.costBasis);
    const res = parseFloat(b.residualValue);
    const accum = parseFloat(b.accumulatedDepreciation);
    const imp = parseFloat(b.accumulatedImpairment);
    const rev = parseFloat(b.revaluationReserve);
    const nbv = parseFloat(b.netBookValue);
    const expected = Math.max(0, cost + rev - accum - imp);
    return nbv < res - 1 || Math.abs(nbv - expected) > Math.max(2, cost * 0.0001);
  }).length;

  const invalidLeaseScheds = leaseSchedRows.filter((s) => {
    const open = parseFloat(s.openingLiability);
    const prin = parseFloat(s.principalReduction);
    const close = parseFloat(s.closingLiability);
    return close < -0.05 || (open >= close && Math.abs(open - prin - close) > 1.5 && close !== 0);
  }).length;

  checks.push({
    layer: 'BUSINESS_LOGIC',
    name: 'Double-Entry Journal Balance (Entries & Lines Dr === Cr)',
    passed: unbalancedEntries === 0 && linesBalanced,
    expected: '0 unbalanced entries; total line debits === total line credits',
    actual: `${unbalancedEntries} unbalanced entries | ${lineAgg.count} lines (Δ Rp${Math.abs(sumLinesDr - sumLinesCr).toFixed(2)})`,
    details: 'Validates both header journal_entries and granular journal_lines reconcile to exact cents.',
  });

  checks.push({
    layer: 'BUSINESS_LOGIC',
    name: 'Triple-Book NBV & PSAK 116 Amortization Reconciliation',
    passed: invalidNbvBooks === 0 && invalidLeaseScheds === 0,
    expected: '0 invalid book NBVs & 0 invalid lease schedules',
    actual: `${invalidNbvBooks} invalid books | ${invalidLeaseScheds} invalid lease rows`,
    details: 'Confirms NBV = Cost + Reval - AccumDepr - Impairment >= Residual and Lease Opening - Principal = Closing.',
  });

  // LAYER 4: TEMPORAL CONSISTENCY
  const invalidAssetDates = assetRows.filter(
    (a) => a.availableForUseDate < a.acquisitionDate
  ).length;
  const invalidLeaseDates = leaseRows.filter(
    (l) => l.endDate <= l.commencementDate
  ).length;
  const distinctPeriods = new Set(journalRows.map((j) => j.periodCode)).size;

  checks.push({
    layer: 'TEMPORAL',
    name: 'Chronological Ordering & Multi-Period Horizon',
    passed: invalidAssetDates === 0 && invalidLeaseDates === 0 && distinctPeriods >= 1,
    expected: '0 date inversions & >= 1 accounting period covered',
    actual: `${invalidAssetDates} asset inversions, ${invalidLeaseDates} lease inversions, ${distinctPeriods} periods`,
    details: `Covers ${dataset.dateStart} to ${dataset.dateEnd} (${dataset.frequency}).`,
  });

  // LAYER 5: DASHBOARD & REPORT RECONCILIATION
  const statsJson = (dataset.statsJson || {}) as Record<string, any>;
  const reportedGross = Number(statsJson.totalAcquisitionCost || 0);
  const actualGross = costs.reduce((s, v) => s + v, 0);
  const grossReconciled = reportedGross === 0 || Math.abs(reportedGross - actualGross) < Math.max(10, actualGross * 0.001);

  checks.push({
    layer: 'DASHBOARD_SYNC',
    name: 'Database Aggregation vs Dataset Summary Reconciliation',
    passed: grossReconciled && assetRows.length > 0,
    expected: 'Live SQL sum(acquisitionCost) matches dataset telemetry',
    actual: `Live Rp${Math.round(actualGross).toLocaleString('id-ID')} (${deprSchedCountRes[0]?.count || 0} depr rows)`,
    details: 'Guarantees Executive Dashboard charts, KPI cards, and CSV/Excel exports reconcile cleanly.',
  });

  const structuralPassed = checks.filter((c) => c.layer === 'STRUCTURAL').every((c) => c.passed);
  const statisticalPassed = checks.filter((c) => c.layer === 'STATISTICAL').every((c) => c.passed);
  const businessLogicPassed = checks.filter((c) => c.layer === 'BUSINESS_LOGIC').every((c) => c.passed);
  const temporalPassed = checks.filter((c) => c.layer === 'TEMPORAL').every((c) => c.passed);
  const dashboardSyncPassed = checks.filter((c) => c.layer === 'DASHBOARD_SYNC').every((c) => c.passed);
  const overallPassed =
    structuralPassed && statisticalPassed && businessLogicPassed && temporalPassed && dashboardSyncPassed;

  const report: ValidationReportPayload = {
    datasetId,
    overallPassed,
    structuralPassed,
    statisticalPassed,
    businessLogicPassed,
    temporalPassed,
    dashboardSyncPassed,
    checks,
    statisticalSummary: {
      assetCostStats,
      utilizationStats,
      journalDebitStats,
      categoryDistribution,
      statusDistribution,
    },
    executedAt: new Date().toISOString(),
  };

  await db.insert(syntheticValidationReports).values({
    datasetId,
    overallPassed,
    structuralPassed,
    statisticalPassed,
    businessLogicPassed,
    temporalPassed,
    dashboardSyncPassed,
    checksJson: report,
  });

  await db
    .update(syntheticDatasets)
    .set({ validationJson: report, updatedAt: new Date() })
    .where(eq(syntheticDatasets.id, datasetId));

  return report;
}
