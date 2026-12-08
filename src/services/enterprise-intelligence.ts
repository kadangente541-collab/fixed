import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  assetBooks,
  assetCategories,
  assetComponents,
  assetDocuments,
  assetInsurances,
  assets,
  assetTransfers,
  capexBudgets,
  companies,
  depreciationSchedules,
  disposalTransactions,
  impairmentRevaluations,
  insurancePolicies,
  journalEntries,
  leaseContracts,
  maintenanceWorkOrders,
  physicalVerifications,
} from '../db/schema.ts';

function conditionToScore(condition?: string | null): number {
  const c = String(condition || 'GOOD').toUpperCase();
  if (c === 'EXCELLENT') return 95;
  if (c === 'GOOD') return 80;
  if (c === 'FAIR') return 60;
  if (c === 'POOR') return 35;
  if (c === 'DAMAGED') return 15;
  return 75;
}

function monthsBetween(startIso: string, end: Date): number {
  const start = new Date(startIso);
  if (isNaN(start.getTime())) return 0;
  const diff =
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  return Math.max(0, diff);
}

function computeIrrPct(cashFlows: number[]): number | null {
  const hasPositive = cashFlows.some((v) => v > 0);
  const hasNegative = cashFlows.some((v) => v < 0);
  if (!hasPositive || !hasNegative) return null;

  const npvAt = (rate: number) =>
    cashFlows.reduce((sum, cf, idx) => sum + cf / Math.pow(1 + rate, idx), 0);

  let low = -0.5;
  let high = 2.0;
  let fLow = npvAt(low);
  let fHigh = npvAt(high);

  if (fLow * fHigh > 0) {
    high = 5.0;
    fHigh = npvAt(high);
    if (fLow * fHigh > 0) return null;
  }

  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    const fMid = npvAt(mid);
    if (Math.abs(fMid) < 1e-4) return Math.round(mid * 10000) / 100;
    if (fLow * fMid <= 0) {
      high = mid;
      fHigh = fMid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }
  return Math.round(((low + high) / 2) * 10000) / 100;
}

export async function buildDigitalAssetTwin(assetId: string, authorizedCompanyIds: string[]) {
  const assetRows = await db
    .select()
    .from(assets)
    .where(and(eq(assets.id, assetId), inArray(assets.companyId, authorizedCompanyIds)))
    .limit(1);

  const asset = assetRows[0];
  if (!asset) return null;

  const [
    companyRows,
    categoryRows,
    books,
    components,
    schedules,
    transfers,
    maintenance,
    verifications,
    valuations,
    disposals,
    policies,
    extraInsurances,
    documents,
  ] = await Promise.all([
    db.select().from(companies).where(eq(companies.id, asset.companyId)).limit(1),
    db.select().from(assetCategories).where(eq(assetCategories.id, asset.categoryId)).limit(1),
    db.select().from(assetBooks).where(eq(assetBooks.assetId, asset.id)),
    db.select().from(assetComponents).where(eq(assetComponents.assetId, asset.id)),
    db
      .select()
      .from(depreciationSchedules)
      .where(eq(depreciationSchedules.assetId, asset.id))
      .orderBy(desc(depreciationSchedules.periodCode))
      .limit(36),
    db
      .select()
      .from(assetTransfers)
      .where(eq(assetTransfers.assetId, asset.id))
      .orderBy(desc(assetTransfers.createdAt)),
    db
      .select()
      .from(maintenanceWorkOrders)
      .where(eq(maintenanceWorkOrders.assetId, asset.id))
      .orderBy(desc(maintenanceWorkOrders.createdAt)),
    db
      .select()
      .from(physicalVerifications)
      .where(eq(physicalVerifications.assetId, asset.id))
      .orderBy(desc(physicalVerifications.verifiedAt)),
    db
      .select()
      .from(impairmentRevaluations)
      .where(eq(impairmentRevaluations.assetId, asset.id))
      .orderBy(desc(impairmentRevaluations.createdAt)),
    db
      .select()
      .from(disposalTransactions)
      .where(eq(disposalTransactions.assetId, asset.id))
      .orderBy(desc(disposalTransactions.createdAt)),
    db
      .select()
      .from(insurancePolicies)
      .where(eq(insurancePolicies.assetId, asset.id))
      .orderBy(desc(insurancePolicies.createdAt)),
    db
      .select()
      .from(assetInsurances)
      .where(eq(assetInsurances.assetId, asset.id))
      .orderBy(desc(assetInsurances.createdAt)),
    db
      .select()
      .from(assetDocuments)
      .where(eq(assetDocuments.assetId, asset.id))
      .orderBy(desc(assetDocuments.createdAt)),
  ]);

  const insurances = [
    ...policies.map((p) => ({
      id: p.id,
      policyNumber: p.policyNumber,
      providerName: p.provider,
      coverageType: 'ALL_RISK',
      insuredValue: p.coverageAmount,
      premiumAmount: p.premiumAmount,
      startDate: p.effectiveDate,
      endDate: p.expiryDate,
      status: p.status,
    })),
    ...extraInsurances.map((p) => ({
      id: p.id,
      policyNumber: p.policyNumber,
      providerName: p.providerName,
      coverageType: p.coverageType,
      insuredValue: p.insuredValue,
      premiumAmount: p.premiumAmount,
      startDate: p.startDate,
      endDate: p.endDate,
      status: p.status,
    })),
  ];

  const psakBook = books.find((b) => b.bookCode === 'PSAK') || books[0] || null;
  const ifrsBook = books.find((b) => b.bookCode === 'IFRS') || null;
  const fiscalBook = books.find((b) => b.bookCode === 'FISCAL') || null;

  const totalMaintenanceCost = maintenance.reduce((s, m) => s + Number(m.totalCost || 0), 0);
  const totalDowntimeHours = maintenance.reduce((s, m) => s + Number(m.downtimeHours || 0), 0);

  let reliabilitySummary: {
    dataStatus: 'READY' | 'INSUFFICIENT_DATA';
    reason: string;
    mtbfHours: number | null;
    mttrHours: number | null;
    availabilityPct: number | null;
    totalMaintenanceCost: number;
    totalDowntimeHours: number;
    workOrderCount: number;
  };

  if (maintenance.length < 2) {
    reliabilitySummary = {
      dataStatus: 'INSUFFICIENT_DATA',
      reason:
        maintenance.length === 0
          ? 'Belum ada catatan work order pemeliharaan pada aset ini.'
          : 'Hanya tersedia 1 work order; minimal 2 catatan pemeliharaan historis diperlukan untuk kalkulasi MTBF/MTTR yang valid.',
      mtbfHours: null,
      mttrHours: null,
      availabilityPct: null,
      totalMaintenanceCost,
      totalDowntimeHours,
      workOrderCount: maintenance.length,
    };
  } else {
    const acqDate = new Date(asset.acquisitionDate);
    const now = new Date();
    const spanDays = Math.max(
      30,
      Math.round((now.getTime() - (isNaN(acqDate.getTime()) ? now.getTime() : acqDate.getTime())) / 86_400_000)
    );
    const operatingHours = Math.max(160, spanDays * 16 - totalDowntimeHours);
    const mtbfHours = Math.round((operatingHours / maintenance.length) * 10) / 10;
    const mttrHours =
      totalDowntimeHours > 0
        ? Math.round((totalDowntimeHours / maintenance.length) * 10) / 10
        : 0;
    const availabilityPct =
      mtbfHours + mttrHours > 0
        ? Math.round((mtbfHours / (mtbfHours + mttrHours)) * 10000) / 100
        : 100;
    reliabilitySummary = {
      dataStatus: 'READY',
      reason: `Dihitung dari ${maintenance.length} catatan work order historis selama ${spanDays} hari operasional.`,
      mtbfHours,
      mttrHours,
      availabilityPct,
      totalMaintenanceCost,
      totalDowntimeHours,
      workOrderCount: maintenance.length,
    };
  }

  const timeline: Array<{
    id: string;
    eventType: string;
    date: string;
    title: string;
    detail: string;
    amountIdr: number | null;
  }> = [
    {
      id: `acq-${asset.id}`,
      eventType: 'ACQUISITION',
      date: asset.acquisitionDate,
      title: `Kapitalisasi Aset (${asset.assetCode})`,
      detail: `Perolehan dari ${asset.vendorName || 'Vendor'} · PO: ${asset.poNumber || '-'} · Lokasi: ${asset.location}`,
      amountIdr: Number(asset.acquisitionCost),
    },
  ];

  for (const s of schedules) {
    timeline.push({
      id: `dep-${s.id}`,
      eventType: 'DEPRECIATION',
      date: `${s.periodCode}-28`,
      title: `Penyusutan ${s.bookCode} Periode ${s.periodCode}`,
      detail: `Beban penyusutan ${Number(s.depreciationAmount).toLocaleString('id-ID')} · NBV akhir ${Number(s.netBookValue).toLocaleString('id-ID')}`,
      amountIdr: Number(s.depreciationAmount),
    });
  }

  for (const t of transfers) {
    timeline.push({
      id: `trf-${t.id}`,
      eventType: 'TRANSFER',
      date: t.effectiveDate,
      title: `Mutasi / Transfer (${t.status})`,
      detail: `${t.fromBranch} (${t.fromDepartment}) → ${t.toBranch} (${t.toDepartment}) · PIC: ${t.toCustodian}`,
      amountIdr: Number(t.transferValue || 0) || null,
    });
  }

  for (const m of maintenance) {
    timeline.push({
      id: `mnt-${m.id}`,
      eventType: 'MAINTENANCE',
      date: m.completedDate || m.scheduledDate,
      title: `${m.maintenanceType} WO ${m.workOrderNumber} (${m.status})`,
      detail: `${m.description} · Downtime ${m.downtimeHours} jam · Vendor: ${m.vendorName}`,
      amountIdr: Number(m.totalCost || 0),
    });
  }

  for (const v of verifications) {
    timeline.push({
      id: `ver-${v.id}`,
      eventType: 'PHYSICAL_VERIFICATION',
      date: new Date(v.verifiedAt).toISOString().slice(0, 10),
      title: `Verifikasi Fisik (${v.conditionAssessment})`,
      detail: `Lokasi aktual: ${v.actualLocation} · Status: ${v.discrepancyStatus} · Auditor: ${v.verifiedBy}`,
      amountIdr: null,
    });
  }

  for (const val of valuations) {
    timeline.push({
      id: `val-${val.id}`,
      eventType: val.eventType,
      date: val.assessmentDate,
      title: `${val.eventType} (${val.bookCode})`,
      detail: `Valuer/CGU: ${val.valuerOrCgu} · Penyesuaian: ${Number(val.adjustmentAmount).toLocaleString('id-ID')}`,
      amountIdr: Number(val.adjustmentAmount),
    });
  }

  for (const d of disposals) {
    timeline.push({
      id: `dsp-${d.id}`,
      eventType: 'DISPOSAL',
      date: d.disposalDate,
      title: `Pelepasan Aset (${d.disposalType})`,
      detail: `NBV saat pelepasan: ${Number(d.nbvAtDisposal).toLocaleString('id-ID')} · Gain/Loss: ${Number(d.gainLoss).toLocaleString('id-ID')}`,
      amountIdr: Number(d.saleProceeds),
    });
  }

  for (const ins of insurances) {
    timeline.push({
      id: `ins-${ins.id}`,
      eventType: 'INSURANCE',
      date: ins.startDate,
      title: `Polis ${ins.coverageType} (${ins.policyNumber})`,
      detail: `${ins.providerName} · Berlaku s/d ${ins.endDate} · Status: ${ins.status}`,
      amountIdr: Number(ins.insuredValue),
    });
  }

  for (const doc of documents) {
    timeline.push({
      id: `doc-${doc.id}`,
      eventType: 'DOCUMENT',
      date: new Date(doc.createdAt).toISOString().slice(0, 10),
      title: `Dokumen ${doc.documentType}: ${doc.fileName}`,
      detail: `No: ${doc.documentNumber || '-'} · Review: ${doc.reviewStatus} (${doc.confidencePct}%)`,
      amountIdr: null,
    });
  }

  timeline.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return {
    asset,
    company: companyRows[0] || null,
    category: categoryRows[0] || null,
    books: {
      psak: psakBook,
      ifrs: ifrsBook,
      fiscal: fiscalBook,
      all: books,
    },
    components,
    depreciationSchedules: schedules,
    transfers,
    maintenance,
    verifications,
    valuations,
    disposals,
    insurances,
    documents,
    reliabilitySummary,
    timeline,
  };
}

export async function analyzePredictiveMaintenanceAndReplacement(
  companyIds: string[],
  discountRatePct = 10
) {
  if (companyIds.length === 0) {
    return {
      summary: {
        totalAssetsAnalyzed: 0,
        assetsWithSufficientHistory: 0,
        assetsInsufficientData: 0,
        avgAvailabilityPct: null as number | null,
        avgMtbfHours: null as number | null,
        avgMttrHours: null as number | null,
        replacementCandidatesCount: 0,
        totalEstimatedNpvAdvantage: 0,
      },
      items: [] as any[],
    };
  }

  const [assetRows, bookRows, woRows] = await Promise.all([
    db.select().from(assets).where(inArray(assets.companyId, companyIds)),
    db.select().from(assetBooks).where(inArray(assetBooks.companyId, companyIds)),
    db.select().from(maintenanceWorkOrders).where(inArray(maintenanceWorkOrders.companyId, companyIds)),
  ]);

  const booksByAsset = new Map<string, typeof bookRows>();
  for (const b of bookRows) {
    const arr = booksByAsset.get(b.assetId) || [];
    arr.push(b);
    booksByAsset.set(b.assetId, arr);
  }

  const woByAsset = new Map<string, typeof woRows>();
  for (const w of woRows) {
    const arr = woByAsset.get(w.assetId) || [];
    arr.push(w);
    woByAsset.set(w.assetId, arr);
  }

  const discountRate = Math.max(0.01, discountRatePct / 100);
  const now = new Date();

  const items = assetRows
    .filter((a) => a.status !== 'DISPOSED' && a.status !== 'WRITTEN_OFF')
    .map((asset) => {
      const aBooks = booksByAsset.get(asset.id) || [];
      const psak = aBooks.find((b) => b.bookCode === 'PSAK') || aBooks[0];
      const wos = (woByAsset.get(asset.id) || []).sort((a, b) =>
        a.scheduledDate > b.scheduledDate ? -1 : 1
      );

      const acqCost = Number(asset.acquisitionCost || 0);
      const nbv = Number(psak?.netBookValue ?? acqCost);
      const lifeMonths = Math.max(1, Number(psak?.usefulLifeMonths || asset.usefulLifeMonths || 60));
      const elapsedMonths = monthsBetween(asset.acquisitionDate, now);
      const remainingUsefulLifeMonths = Math.max(0, lifeMonths - elapsedMonths);
      const ageRatio = Math.min(1.5, elapsedMonths / lifeMonths);
      const condScore = conditionToScore(asset.condition);

      const totalWoCost = wos.reduce((s, w) => s + Number(w.totalCost || 0), 0);
      const totalDowntimeHours = wos.reduce((s, w) => s + Number(w.downtimeHours || 0), 0);

      const acqDate = new Date(asset.acquisitionDate);
      const spanDays = Math.max(
        30,
        Math.round((now.getTime() - (isNaN(acqDate.getTime()) ? now.getTime() : acqDate.getTime())) / 86_400_000)
      );

      const hasSufficientData = wos.length >= 2;
      let mtbfHours: number | null = null;
      let mttrHours: number | null = null;
      let availabilityPct: number | null = null;
      let failureProbabilityPct: number | null = null;
      let predictedNextMaintenanceDate: string | null = null;
      let riskLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA' = 'INSUFFICIENT_DATA';
      let dataNotice = '';

      if (!hasSufficientData) {
        dataNotice =
          wos.length === 0
            ? 'INSUFFICIENT_DATA: Tidak ada riwayat work order pemeliharaan.'
            : 'INSUFFICIENT_DATA: Baru 1 work order tercatat (minimal 2 catatan historis diperlukan untuk MTBF/MTTR).';
      } else {
        const opHours = Math.max(160, spanDays * 16 - totalDowntimeHours);
        mtbfHours = Math.round((opHours / wos.length) * 10) / 10;
        mttrHours = Math.round((totalDowntimeHours / wos.length) * 10) / 10;
        availabilityPct =
          mtbfHours + mttrHours > 0
            ? Math.round((mtbfHours / (mtbfHours + mttrHours)) * 10000) / 100
            : 100;

        const correctiveCount = wos.filter((w) => w.maintenanceType === 'CORRECTIVE').length;
        const openCount = wos.filter((w) => w.status !== 'COMPLETED').length;
        const rawProb =
          12 +
          ageRatio * 34 +
          (correctiveCount / wos.length) * 24 +
          (openCount > 0 ? 12 : 0) +
          Math.min(20, (totalWoCost / Math.max(1, acqCost)) * 100);
        failureProbabilityPct = Math.round(Math.min(96, Math.max(4, rawProb)) * 10) / 10;

        const daysUntilNext = Math.max(7, Math.round((mtbfHours / 16) * (1 - failureProbabilityPct / 140)));
        const nextDate = new Date(now.getTime() + daysUntilNext * 86_400_000);
        predictedNextMaintenanceDate = nextDate.toISOString().slice(0, 10);

        riskLevel =
          failureProbabilityPct >= 75
            ? 'CRITICAL'
            : failureProbabilityPct >= 55
              ? 'HIGH'
              : failureProbabilityPct >= 30
                ? 'MEDIUM'
                : 'LOW';
        dataNotice = `Analisis reliabilitas terverifikasi dari ${wos.length} work order historis.`;
      }

      const annualMaintenanceEstimate =
        wos.length > 0
          ? Math.max(totalWoCost * (365 / spanDays), acqCost * 0.03)
          : acqCost * 0.04;
      const replacementCapex = Math.round(acqCost * 1.12);
      const tradeInProceeds = Math.round(Math.min(nbv * 0.75, acqCost * 0.35));
      const netInitialOutlay = Math.max(1, replacementCapex - tradeInProceeds);

      let keepTco5Yr = 0;
      let replaceTco5Yr = netInitialOutlay;
      const incrementalCashFlows: number[] = [-netInitialOutlay];

      for (let yr = 1; yr <= 5; yr += 1) {
        const keepMaintYr = annualMaintenanceEstimate * Math.pow(1.12, yr - 1) * (1 + ageRatio * 0.25);
        const keepDowntimePenalty =
          totalDowntimeHours > 0
            ? totalDowntimeHours * (365 / spanDays) * (acqCost * 0.0005) * Math.pow(1.08, yr - 1)
            : acqCost * 0.015 * yr;
        const keepCostYr = keepMaintYr + keepDowntimePenalty;

        const replaceMaintYr = acqCost * 0.025 * Math.pow(1.04, yr - 1);
        const replaceCostYr = replaceMaintYr;

        keepTco5Yr += keepCostYr;
        replaceTco5Yr += replaceCostYr;

        const annualSavings = keepCostYr - replaceCostYr + (yr === 5 ? replacementCapex * 0.15 : 0);
        incrementalCashFlows.push(Math.round(annualSavings));
      }

      const npvAdvantage = Math.round(
        incrementalCashFlows.reduce((sum, cf, yr) => sum + cf / Math.pow(1 + discountRate, yr), 0)
      );
      const irrPct = computeIrrPct(incrementalCashFlows);

      let cumulative = -netInitialOutlay;
      let paybackMonths: number | null = null;
      for (let yr = 1; yr <= 5; yr += 1) {
        const cf = incrementalCashFlows[yr];
        if (cumulative + cf >= 0 && cf > 0) {
          const frac = Math.max(0, Math.min(1, -cumulative / cf));
          paybackMonths = Math.round(((yr - 1) + frac) * 12);
          break;
        }
        cumulative += cf;
      }

      const maintToNbvRatio = nbv > 0 ? totalWoCost / nbv : totalWoCost > 0 ? 1 : 0;
      let recommendedAction: 'KEEP' | 'REPAIR' | 'REFURBISH' | 'REPLACE' | 'DISPOSE' = 'KEEP';
      let rationale = 'Biaya pemeliharaan masih di bawah batas ekonomis dan sisa umur manfaat masih memadai.';

      if (condScore <= 25 && remainingUsefulLifeMonths <= 6 && nbv <= acqCost * 0.1) {
        recommendedAction = 'DISPOSE';
        rationale = 'Kondisi aset rusak/buruk dengan nilai buku tersisa rendah dan umur manfaat hampir habis.';
      } else if (
        (npvAdvantage > 0 && remainingUsefulLifeMonths <= 18) ||
        maintToNbvRatio > 0.45 ||
        (failureProbabilityPct !== null && failureProbabilityPct >= 75 && npvAdvantage > -acqCost * 0.05)
      ) {
        recommendedAction = 'REPLACE';
        rationale = `Biaya pemeliharaan/risiko kegagalan tinggi; penggantian menghasilkan keunggulan NPV estimasi ${npvAdvantage.toLocaleString('id-ID')} IDR.`;
      } else if (ageRatio >= 0.65 && acqCost >= 100_000_000 && condScore < 65) {
        recommendedAction = 'REFURBISH';
        rationale = 'Aset bernilai tinggi memasuki fase paruh akhir; overhaul/komponen ulang lebih ekonomis daripada penggantian penuh.';
      } else if (wos.some((w) => w.status !== 'COMPLETED')) {
        recommendedAction = 'REPAIR';
        rationale = 'Terdapat work order pemeliharaan terbuka yang perlu diselesaikan segera.';
      }

      return {
        assetId: asset.id,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        companyId: asset.companyId,
        department: asset.department,
        location: asset.location,
        status: asset.status,
        condition: asset.condition,
        conditionScore: condScore,
        acquisitionCost: acqCost,
        netBookValue: nbv,
        remainingUsefulLifeMonths,
        workOrderCount: wos.length,
        totalMaintenanceCost: Math.round(totalWoCost),
        totalDowntimeHours: Math.round(totalDowntimeHours * 10) / 10,
        dataSufficiency: hasSufficientData ? 'READY' : 'INSUFFICIENT_DATA',
        dataNotice,
        mtbfHours,
        mttrHours,
        availabilityPct,
        failureProbabilityPct,
        predictedNextMaintenanceDate,
        riskLevel,
        replacementAnalysis: {
          isEstimate: true,
          keepTco5Yr: Math.round(keepTco5Yr),
          replaceTco5Yr: Math.round(replaceTco5Yr),
          npvAdvantage,
          irrPct,
          paybackMonths,
          recommendedAction,
          rationale,
        },
      };
    });

  const actionRank: Record<string, number> = {
    REPLACE: 5,
    DISPOSE: 4,
    REFURBISH: 3,
    REPAIR: 2,
    KEEP: 1,
  };
  items.sort(
    (a, b) =>
      (actionRank[b.replacementAnalysis.recommendedAction] || 0) -
        (actionRank[a.replacementAnalysis.recommendedAction] || 0) ||
      b.replacementAnalysis.npvAdvantage - a.replacementAnalysis.npvAdvantage
  );

  const readyItems = items.filter((i) => i.dataSufficiency === 'READY');
  const avgAvailabilityPct =
    readyItems.length > 0
      ? Math.round(
          (readyItems.reduce((s, i) => s + (i.availabilityPct || 0), 0) / readyItems.length) * 100
        ) / 100
      : null;
  const avgMtbfHours =
    readyItems.length > 0
      ? Math.round(
          (readyItems.reduce((s, i) => s + (i.mtbfHours || 0), 0) / readyItems.length) * 10
        ) / 10
      : null;
  const avgMttrHours =
    readyItems.length > 0
      ? Math.round(
          (readyItems.reduce((s, i) => s + (i.mttrHours || 0), 0) / readyItems.length) * 10
        ) / 10
      : null;

  const replacementCandidatesCount = items.filter(
    (i) =>
      i.replacementAnalysis.recommendedAction === 'REPLACE' ||
      i.replacementAnalysis.recommendedAction === 'DISPOSE'
  ).length;
  const totalEstimatedNpvAdvantage = items
    .filter((i) => i.replacementAnalysis.npvAdvantage > 0)
    .reduce((s, i) => s + i.replacementAnalysis.npvAdvantage, 0);

  return {
    summary: {
      totalAssetsAnalyzed: items.length,
      assetsWithSufficientHistory: readyItems.length,
      assetsInsufficientData: items.length - readyItems.length,
      avgAvailabilityPct,
      avgMtbfHours,
      avgMttrHours,
      replacementCandidatesCount,
      totalEstimatedNpvAdvantage,
    },
    items,
  };
}

export async function runDataQualityAudit(companyIds: string[]) {
  if (companyIds.length === 0) {
    return {
      scannedAt: new Date().toISOString(),
      totals: { assets: 0, books: 0, leases: 0, journals: 0, insurances: 0 },
      scores: {
        completenessPct: 100,
        accuracyPct: 100,
        referentialIntegrityPct: 100,
        overallQualityPct: 100,
      },
      summaryByRule: {
        duplicates: 0,
        missingMandatory: 0,
        invalidDates: 0,
        statisticalOutliers: 0,
        integrityMismatches: 0,
      },
      exceptions: [] as any[],
    };
  }

  const [assetRows, bookRows, leaseRows, journalRows, insuranceRows] = await Promise.all([
    db.select().from(assets).where(inArray(assets.companyId, companyIds)),
    db.select().from(assetBooks).where(inArray(assetBooks.companyId, companyIds)),
    db.select().from(leaseContracts).where(inArray(leaseContracts.companyId, companyIds)),
    db.select().from(journalEntries).where(inArray(journalEntries.companyId, companyIds)),
    db.select().from(assetInsurances).where(inArray(assetInsurances.companyId, companyIds)),
  ]);

  const exceptions: Array<{
    id: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    category: 'DUPLICATE' | 'MISSING_FIELD' | 'INVALID_DATE' | 'OUTLIER' | 'INTEGRITY';
    entityType: string;
    entityId: string;
    code: string;
    message: string;
  }> = [];

  const codeMap = new Map<string, string[]>();
  const serialMap = new Map<string, string[]>();
  const barcodeMap = new Map<string, string[]>();

  for (const a of assetRows) {
    const cKey = `${a.companyId}:${a.assetCode.trim().toUpperCase()}`;
    codeMap.set(cKey, [...(codeMap.get(cKey) || []), a.id]);

    if (a.serialNumber && a.serialNumber.trim()) {
      const sKey = `${a.companyId}:${a.serialNumber.trim().toUpperCase()}`;
      serialMap.set(sKey, [...(serialMap.get(sKey) || []), a.id]);
    }
    if (a.barcode && a.barcode.trim()) {
      const bKey = `${a.companyId}:${a.barcode.trim().toUpperCase()}`;
      barcodeMap.set(bKey, [...(barcodeMap.get(bKey) || []), a.id]);
    }
  }

  for (const [k, ids] of codeMap.entries()) {
    if (ids.length > 1) {
      exceptions.push({
        id: `dup-code-${k}`,
        severity: 'CRITICAL',
        category: 'DUPLICATE',
        entityType: 'ASSET',
        entityId: ids[0],
        code: k.split(':')[1],
        message: `Duplikasi assetCode ditemukan pada ${ids.length} record.`,
      });
    }
  }
  for (const [k, ids] of serialMap.entries()) {
    if (ids.length > 1) {
      exceptions.push({
        id: `dup-sn-${k}`,
        severity: 'HIGH',
        category: 'DUPLICATE',
        entityType: 'ASSET',
        entityId: ids[0],
        code: k.split(':')[1],
        message: `Duplikasi nomor seri (${k.split(':')[1]}) tercatat pada ${ids.length} aset.`,
      });
    }
  }
  for (const [k, ids] of barcodeMap.entries()) {
    if (ids.length > 1) {
      exceptions.push({
        id: `dup-bc-${k}`,
        severity: 'MEDIUM',
        category: 'DUPLICATE',
        entityType: 'ASSET',
        entityId: ids[0],
        code: k.split(':')[1],
        message: `Duplikasi barcode QR (${k.split(':')[1]}) pada ${ids.length} aset.`,
      });
    }
  }

  let totalMandatorySlots = 0;
  let filledMandatorySlots = 0;
  const booksByAsset = new Map<string, typeof bookRows>();
  for (const b of bookRows) {
    booksByAsset.set(b.assetId, [...(booksByAsset.get(b.assetId) || []), b]);
  }

  for (const a of assetRows) {
    const slots = [
      Boolean(a.assetName && a.assetName.trim()),
      Boolean(a.categoryId),
      Boolean(a.department && a.department.trim()),
      Boolean(a.location && a.location.trim()),
      Boolean(a.custodian && a.custodian.trim()),
      Boolean(a.acquisitionDate),
      Number(a.acquisitionCost) > 0,
    ];
    totalMandatorySlots += slots.length;
    filledMandatorySlots += slots.filter(Boolean).length;

    const missingLabels: string[] = [];
    if (!slots[3]) missingLabels.push('location');
    if (!slots[4]) missingLabels.push('custodian');
    if (!slots[6]) missingLabels.push('acquisitionCost <= 0');
    if (missingLabels.length > 0) {
      exceptions.push({
        id: `miss-${a.id}`,
        severity: !slots[6] ? 'CRITICAL' : 'MEDIUM',
        category: 'MISSING_FIELD',
        entityType: 'ASSET',
        entityId: a.id,
        code: a.assetCode,
        message: `Field wajib kosong/tidak valid: ${missingLabels.join(', ')}.`,
      });
    }

    if (a.availableForUseDate && a.acquisitionDate && a.availableForUseDate < a.acquisitionDate) {
      exceptions.push({
        id: `date-asset-${a.id}`,
        severity: 'HIGH',
        category: 'INVALID_DATE',
        entityType: 'ASSET',
        entityId: a.id,
        code: a.assetCode,
        message: `availableForUseDate (${a.availableForUseDate}) lebih awal daripada acquisitionDate (${a.acquisitionDate}).`,
      });
    }

    const aBooks = booksByAsset.get(a.id) || [];
    if (aBooks.length < 3) {
      exceptions.push({
        id: `books-${a.id}`,
        severity: 'CRITICAL',
        category: 'INTEGRITY',
        entityType: 'ASSET_BOOK',
        entityId: a.id,
        code: a.assetCode,
        message: `Aset hanya memiliki ${aBooks.length} dari 3 buku akuntansi wajib (PSAK, IFRS, FISCAL).`,
      });
    }
    for (const b of aBooks) {
      if (Number(b.netBookValue) < -0.01) {
        exceptions.push({
          id: `neg-nbv-${b.id}`,
          severity: 'CRITICAL',
          category: 'INTEGRITY',
          entityType: 'ASSET_BOOK',
          entityId: a.id,
          code: a.assetCode,
          message: `Nilai buku bersih (NBV) negatif pada buku ${b.bookCode}: ${Number(b.netBookValue).toLocaleString('id-ID')}.`,
        });
      }
    }
  }

  for (const l of leaseRows) {
    totalMandatorySlots += 3;
    filledMandatorySlots +=
      (l.contractTitle ? 1 : 0) + (l.lessorName ? 1 : 0) + (Number(l.paymentAmount) > 0 ? 1 : 0);

    if (l.endDate <= l.commencementDate) {
      exceptions.push({
        id: `date-lease-${l.id}`,
        severity: 'HIGH',
        category: 'INVALID_DATE',
        entityType: 'LEASE',
        entityId: l.id,
        code: l.contractNumber,
        message: `Tanggal berakhir sewa (${l.endDate}) <= tanggal mulai (${l.commencementDate}).`,
      });
    }
  }

  for (const ins of insuranceRows) {
    if (ins.endDate <= ins.startDate) {
      exceptions.push({
        id: `date-ins-${ins.id}`,
        severity: 'MEDIUM',
        category: 'INVALID_DATE',
        entityType: 'INSURANCE',
        entityId: ins.id,
        code: ins.policyNumber,
        message: `Polis asuransi berakhir (${ins.endDate}) <= tanggal mulai (${ins.startDate}).`,
      });
    }
  }

  if (assetRows.length >= 4) {
    const sortedCosts = assetRows
      .map((a) => Number(a.acquisitionCost))
      .filter((v) => v > 0)
      .sort((a, b) => a - b);
    if (sortedCosts.length >= 4) {
      const q1 = sortedCosts[Math.floor(sortedCosts.length * 0.25)];
      const q3 = sortedCosts[Math.floor(sortedCosts.length * 0.75)];
      const iqr = q3 - q1;
      const upperFence = q3 + 3.0 * iqr;
      for (const a of assetRows) {
        const c = Number(a.acquisitionCost);
        if (iqr > 0 && c > upperFence) {
          exceptions.push({
            id: `outlier-${a.id}`,
            severity: 'LOW',
            category: 'OUTLIER',
            entityType: 'ASSET',
            entityId: a.id,
            code: a.assetCode,
            message: `Harga perolehan (${c.toLocaleString('id-ID')}) melampaui batas ekstrem IQR (${Math.round(upperFence).toLocaleString('id-ID')}); perlu verifikasi.`,
          });
        }
      }
    }
  }

  for (const j of journalRows) {
    if (Math.abs(Number(j.totalDebit) - Number(j.totalCredit)) > 0.01) {
      exceptions.push({
        id: `unbal-${j.id}`,
        severity: 'CRITICAL',
        category: 'INTEGRITY',
        entityType: 'JOURNAL',
        entityId: j.id,
        code: j.journalNumber,
        message: `Jurnal tidak seimbang: Debit ${j.totalDebit} vs Kredit ${j.totalCredit}.`,
      });
    }
  }

  const summaryByRule = {
    duplicates: exceptions.filter((e) => e.category === 'DUPLICATE').length,
    missingMandatory: exceptions.filter((e) => e.category === 'MISSING_FIELD').length,
    invalidDates: exceptions.filter((e) => e.category === 'INVALID_DATE').length,
    statisticalOutliers: exceptions.filter((e) => e.category === 'OUTLIER').length,
    integrityMismatches: exceptions.filter((e) => e.category === 'INTEGRITY').length,
  };

  const completenessPct =
    totalMandatorySlots > 0
      ? Math.round((filledMandatorySlots / totalMandatorySlots) * 10000) / 100
      : 100;

  const totalEntities = Math.max(1, assetRows.length + leaseRows.length + journalRows.length);
  const criticalAndHigh = exceptions.filter(
    (e) => e.severity === 'CRITICAL' || e.severity === 'HIGH'
  ).length;
  const accuracyPct = Math.max(
    0,
    Math.round((1 - Math.min(1, criticalAndHigh / totalEntities)) * 10000) / 100
  );
  const integrityIssues = summaryByRule.integrityMismatches + summaryByRule.duplicates;
  const referentialIntegrityPct = Math.max(
    0,
    Math.round((1 - Math.min(1, integrityIssues / totalEntities)) * 10000) / 100
  );
  const overallQualityPct =
    Math.round(((completenessPct + accuracyPct + referentialIntegrityPct) / 3) * 100) / 100;

  return {
    scannedAt: new Date().toISOString(),
    totals: {
      assets: assetRows.length,
      books: bookRows.length,
      leases: leaseRows.length,
      journals: journalRows.length,
      insurances: insuranceRows.length,
    },
    scores: {
      completenessPct,
      accuracyPct,
      referentialIntegrityPct,
      overallQualityPct,
    },
    summaryByRule,
    exceptions,
  };
}

export interface ScenarioSimulationInput {
  scenarioPreset: 'BULL' | 'BASE' | 'BEAR' | 'CUSTOM';
  horizonYears: number;
  discountRatePct: number;
  capexGrowthPct: number;
  revenueYieldOnAssetsPct: number;
  maintenanceInflationPct: number;
  leaseRateBpsDelta: number;
  replacementTimingYear: number;
}

export async function runFinancialScenarioSimulation(
  companyIds: string[],
  input: ScenarioSimulationInput
) {
  const [assetRows, bookRows, leaseRows, capexRows, woRows] =
    companyIds.length === 0
      ? [[], [], [], [], []]
      : await Promise.all([
          db.select().from(assets).where(inArray(assets.companyId, companyIds)),
          db.select().from(assetBooks).where(inArray(assetBooks.companyId, companyIds)),
          db.select().from(leaseContracts).where(inArray(leaseContracts.companyId, companyIds)),
          db.select().from(capexBudgets).where(inArray(capexBudgets.companyId, companyIds)),
          db.select().from(maintenanceWorkOrders).where(inArray(maintenanceWorkOrders.companyId, companyIds)),
        ]);

  const activeAssets = assetRows.filter((a) => a.status !== 'DISPOSED' && a.status !== 'WRITTEN_OFF');
  const grossCost = activeAssets.reduce((s, a) => s + Number(a.acquisitionCost || 0), 0);
  const psakBooks = bookRows.filter((b) => b.bookCode === 'PSAK');
  const currentNbv = psakBooks.reduce((s, b) => s + Number(b.netBookValue || 0), 0) || grossCost;
  const currentAnnualDepr = psakBooks.reduce((s, b) => {
    const life = Math.max(1, Number(b.usefulLifeMonths || 60));
    const depBase = Math.max(0, Number(b.costBasis || 0) - Number(b.residualValue || 0));
    return s + (depBase / life) * 12;
  }, 0);
  const currentLeaseLiability = leaseRows
    .filter((l) => l.status !== 'TERMINATED')
    .reduce((s, l) => s + Number(l.outstandingLiability || 0), 0);
  const totalCapexBudget = capexRows.reduce((s, c) => s + Number(c.budgetAmount || 0), 0);
  const historicalMaintenance = woRows.reduce((s, w) => s + Number(w.totalCost || 0), 0);

  const hasRealPortfolio = grossCost > 0 || currentLeaseLiability > 0;
  const baseGross = grossCost;
  const baseNbv = currentNbv;
  const baseDeprRate = baseGross > 0 ? currentAnnualDepr / baseGross : 0.14;
  const baseAnnualCapex = totalCapexBudget > 0 ? totalCapexBudget : baseGross * 0.12;
  const baseAnnualMaintenance =
    historicalMaintenance > 0 ? historicalMaintenance : baseGross * 0.035;

  const horizon = Math.max(3, Math.min(10, Math.round(input.horizonYears || 5)));
  const r = Math.max(0.01, (input.discountRatePct || 10) / 100);
  const capexG = (input.capexGrowthPct ?? 8) / 100;
  const revYield = Math.max(0, (input.revenueYieldOnAssetsPct ?? 24) / 100);
  const maintInfl = (input.maintenanceInflationPct ?? 6) / 100;
  const leaseRateAdj = (input.leaseRateBpsDelta ?? 0) / 10000;
  const replaceYr = Math.max(1, Math.min(horizon, Math.round(input.replacementTimingYear || 3)));

  const initialInvestment = hasRealPortfolio ? Math.round(baseAnnualCapex) : 0;
  const cashFlows: number[] = [-initialInvestment];
  const projections: Array<{
    year: number;
    label: string;
    grossAssetBase: number;
    annualCapex: number;
    annualDepreciation: number;
    endingNbv: number;
    estimatedRevenue: number;
    maintenanceOpex: number;
    leaseInterestExpense: number;
    ebitdaImpact: number;
    ebitImpact: number;
    freeCashFlow: number;
    discountedCashFlow: number;
  }> = [];

  let runningGross = baseGross;
  let runningNbv = baseNbv;
  let totalMaintenance = 0;
  let totalCapexOutflow = initialInvestment;

  for (let yr = 1; yr <= horizon; yr += 1) {
    const replacementBoost = yr === replaceYr ? baseGross * 0.15 : 0;
    const annualCapex = Math.round(baseAnnualCapex * Math.pow(1 + capexG, yr - 1) + replacementBoost);
    runningGross += annualCapex;

    const annualDepr = Math.round(Math.min(runningNbv + annualCapex, runningGross * baseDeprRate));
    runningNbv = Math.max(0, runningNbv + annualCapex - annualDepr);

    const estimatedRevenue = Math.round(runningGross * revYield);
    const efficiencyAfterReplace = yr >= replaceYr ? 0.88 : 1.0;
    const maintenanceOpex = Math.round(
      baseAnnualMaintenance * Math.pow(1 + maintInfl, yr - 1) * efficiencyAfterReplace
    );
    const remainingLeaseFactor = Math.max(0, 1 - (yr - 1) / horizon);
    const effectiveLeaseRate = Math.max(0.02, 0.085 + leaseRateAdj);
    const leaseInterestExpense = Math.round(
      currentLeaseLiability * remainingLeaseFactor * effectiveLeaseRate
    );

    const ebitdaImpact = estimatedRevenue - maintenanceOpex;
    const ebitImpact = ebitdaImpact - annualDepr;
    const freeCashFlow = ebitdaImpact - annualCapex - leaseInterestExpense;
    const discountedCashFlow = Math.round(freeCashFlow / Math.pow(1 + r, yr));

    cashFlows.push(freeCashFlow);
    totalMaintenance += maintenanceOpex;
    totalCapexOutflow += annualCapex;

    projections.push({
      year: yr,
      label: `Tahun ${yr}`,
      grossAssetBase: Math.round(runningGross),
      annualCapex,
      annualDepreciation: annualDepr,
      endingNbv: Math.round(runningNbv),
      estimatedRevenue,
      maintenanceOpex,
      leaseInterestExpense,
      ebitdaImpact,
      ebitImpact,
      freeCashFlow,
      discountedCashFlow,
    });
  }

  const npv = Math.round(
    cashFlows.reduce((sum, cf, idx) => sum + cf / Math.pow(1 + r, idx), 0)
  );
  const irrPct = computeIrrPct(cashFlows);

  let cumulativeCf = -initialInvestment;
  let paybackYears: number | null = null;
  for (const p of projections) {
    if (cumulativeCf + p.freeCashFlow >= 0 && p.freeCashFlow > 0) {
      const frac = Math.max(0, Math.min(1, -cumulativeCf / p.freeCashFlow));
      paybackYears = Math.round(((p.year - 1) + frac) * 10) / 10;
      break;
    }
    cumulativeCf += p.freeCashFlow;
  }

  const computeNpvForParams = (override: Partial<ScenarioSimulationInput>) => {
    const rate = Math.max(0.01, (override.discountRatePct ?? input.discountRatePct) / 100);
    const g = (override.capexGrowthPct ?? input.capexGrowthPct) / 100;
    const yld = Math.max(0, (override.revenueYieldOnAssetsPct ?? input.revenueYieldOnAssetsPct) / 100);
    const mInf = (override.maintenanceInflationPct ?? input.maintenanceInflationPct) / 100;
    let gross = baseGross;
    const cfs = [-initialInvestment];
    for (let yr = 1; yr <= horizon; yr += 1) {
      const rep = yr === replaceYr ? baseGross * 0.15 : 0;
      const cap = baseAnnualCapex * Math.pow(1 + g, yr - 1) + rep;
      gross += cap;
      const rev = gross * yld;
      const eff = yr >= replaceYr ? 0.88 : 1.0;
      const mnt = baseAnnualMaintenance * Math.pow(1 + mInf, yr - 1) * eff;
      const lInt =
        currentLeaseLiability *
        Math.max(0, 1 - (yr - 1) / horizon) *
        Math.max(0.02, 0.085 + leaseRateAdj);
      cfs.push(rev - mnt - cap - lInt);
    }
    return Math.round(cfs.reduce((s, c, idx) => s + c / Math.pow(1 + rate, idx), 0));
  };

  const sensitivity = [
    {
      variable: 'Discount Rate (WACC ±2%)',
      lowLabel: `${(input.discountRatePct - 2).toFixed(1)}%`,
      lowNpv: computeNpvForParams({ discountRatePct: input.discountRatePct - 2 }),
      highLabel: `${(input.discountRatePct + 2).toFixed(1)}%`,
      highNpv: computeNpvForParams({ discountRatePct: input.discountRatePct + 2 }),
    },
    {
      variable: 'Revenue Yield on Assets (±4%)',
      lowLabel: `${Math.max(0, input.revenueYieldOnAssetsPct - 4).toFixed(1)}%`,
      lowNpv: computeNpvForParams({
        revenueYieldOnAssetsPct: Math.max(0, input.revenueYieldOnAssetsPct - 4),
      }),
      highLabel: `${(input.revenueYieldOnAssetsPct + 4).toFixed(1)}%`,
      highNpv: computeNpvForParams({ revenueYieldOnAssetsPct: input.revenueYieldOnAssetsPct + 4 }),
    },
    {
      variable: 'Maintenance Inflation (±3%)',
      lowLabel: `${Math.max(0, input.maintenanceInflationPct - 3).toFixed(1)}%`,
      lowNpv: computeNpvForParams({
        maintenanceInflationPct: Math.max(0, input.maintenanceInflationPct - 3),
      }),
      highLabel: `${(input.maintenanceInflationPct + 3).toFixed(1)}%`,
      highNpv: computeNpvForParams({ maintenanceInflationPct: input.maintenanceInflationPct + 3 }),
    },
    {
      variable: 'CAPEX Growth Rate (±5%)',
      lowLabel: `${(input.capexGrowthPct - 5).toFixed(1)}%`,
      lowNpv: computeNpvForParams({ capexGrowthPct: input.capexGrowthPct - 5 }),
      highLabel: `${(input.capexGrowthPct + 5).toFixed(1)}%`,
      highNpv: computeNpvForParams({ capexGrowthPct: input.capexGrowthPct + 5 }),
    },
  ];

  return {
    hasRealPortfolio,
    baseline: {
      activeAssetsCount: activeAssets.length,
      grossAssetCost: Math.round(baseGross),
      psakNetBookValue: Math.round(baseNbv),
      annualDepreciation: Math.round(currentAnnualDepr),
      leaseLiability: Math.round(currentLeaseLiability),
      annualCapexBudget: Math.round(baseAnnualCapex),
      annualMaintenanceBase: Math.round(baseAnnualMaintenance),
    },
    parameters: input,
    summary: {
      npv,
      irrPct,
      paybackYears,
      totalTco: Math.round(totalMaintenance + totalCapexOutflow),
      totalEbitda: projections.reduce((s, p) => s + p.ebitdaImpact, 0),
      totalEbit: projections.reduce((s, p) => s + p.ebitImpact, 0),
      endingNbv: projections[projections.length - 1]?.endingNbv || 0,
    },
    projections,
    sensitivity,
  };
}
