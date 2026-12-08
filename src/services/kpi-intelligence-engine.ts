import { formatCompactIDR, formatIDR } from '../lib/format.ts';

export type KpiId =
  | 'gross_cost'
  | 'psak_nbv'
  | 'carrying_rou'
  | 'lease_liability'
  | 'capex_utilization'
  | 'ops_verification';

export type KpiDirection = 'HIGHER_BETTER' | 'LOWER_BETTER' | 'OPTIMAL_RANGE';
export type KpiStatus = 'OPTIMAL' | 'PERHATIAN' | 'KRITIS' | 'NETRAL';
export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type ActionPriority = 'Critical' | 'High' | 'Medium' | 'Low';
export type ActionHorizon = 'Immediate (0-30 Hari)' | 'Short-Term (1-3 Bulan)' | 'Medium-Term (3-6 Bulan)' | 'Long-Term (6-12+ Bulan)';
export type ActionStatus = 'Not Started' | 'In Progress' | 'On Track' | 'At Risk' | 'Completed';

export interface ScopedMetricsInput {
  grossCost: number;
  psakNbv: number;
  ifrsNbv: number;
  fiscalNbv: number;
  accumDepr: number;
  monthlyDepr: number;
  assetCount: number;
  activeCount: number;
  avgUtilizationPct: number;
  avgRemainingLifePct: number;
  maintCost: number;
}

export interface KpiIdentity {
  id: KpiId;
  name: string;
  category: string;
  objective: string;
  definition: string;
  measuredObject: string;
  formula: string;
  unit: string;
  frequency: string;
  dataSource: string;
  proposedOwner: string;
  period: string;
  targetOrBenchmark: string;
  direction: KpiDirection;
}

export interface KpiDescription {
  whatIsMeasured: string;
  whyImportant: string;
  howCalculated: string;
  howToRead: string;
  relationToOtherKpis: string;
  decisionsSupported: string;
  limitations: string;
}

export interface DriverNode {
  label: string;
  valueText: string;
  role: 'Outcome KPI' | 'Driver KPI' | 'Leading Indicator' | 'Lagging Indicator' | 'Supporting KPI';
  impactNote: string;
}

export interface ScenarioSeriesPoint {
  period: string;
  base: number;
  bull: number;
  bear: number;
}

export interface KpiRecommendationItem {
  id: string;
  issue: string;
  evidence: string;
  rootCause: string;
  strategy: string;
  actionSteps: string[];
  priority: ActionPriority;
  timeline: ActionHorizon;
  proposedOwner: string;
  targetKpi: string;
  expectedImpact: string;
  risk: string;
  mitigation: string;
  status: ActionStatus;
  impactScore: number; // 1-10 derived from financial/operational weight
  effortScore: number; // 1-10
}

export interface KpiIntelligenceProfile {
  id: KpiId;
  identity: KpiIdentity;
  description: KpiDescription;
  card: {
    label: string;
    actualFormatted: string;
    unit: string;
    comparisonLabel: string;
    varianceText: string;
    status: KpiStatus;
    trendDirection: 'UP' | 'DOWN' | 'STABLE';
    sparkValues: number[];
    sparkColor: string;
    oneLineInsight: string;
  };
  confidence: {
    level: ConfidenceLevel;
    reason: string;
  };
  levels: {
    descriptive: {
      headline: string;
      narrative: string;
      metrics: { label: string; value: string }[];
    };
    diagnostic: {
      verifiedCauses: string[];
      indicatedFactors: string[];
      hypothesesToTest: string[];
      paretoDrivers: { name: string; sharePct: number; valueText: string }[];
    };
    impact: {
      directImpact: string;
      indirectImpact: string;
      dimensions: { area: string; effect: string }[];
    };
    predictive: {
      canForecast: boolean;
      method: string;
      horizonLabel: string;
      assumptions: string[];
      limitations: string[];
      uncertaintyNote: string;
      series: ScenarioSeriesPoint[];
      summaryNarrative: string;
    };
    prescriptive: {
      recommendations: KpiRecommendationItem[];
    };
  };
  driverTree: {
    root: DriverNode;
    children: DriverNode[];
    tradeOffNote: string;
  };
}

export interface ChartStoryInsight {
  headline: string;
  keyFinding: string;
  whatDrivesIt: string;
  whyItMatters: string;
  whatHappensNext: string;
  whatShouldBeDone: string;
  expectedOutcome: string;
  confidence: ConfidenceLevel;
}

export interface ExecutiveDecisionBrief {
  confidence: { level: ConfidenceLevel; reason: string };
  whatIsHappening: string;
  whyIsItHappening: string;
  whatIsAtStake: string;
  whatShouldManagementDo: string;
  overallPerformance: string;
  positiveDrivers: string[];
  negativeDrivers: string[];
  criticalIssues: string[];
  strategicOpportunities: string[];
  riskOutlook: string;
  forecastSummary: string;
  topRecommendations: KpiRecommendationItem[];
  allRecommendations: KpiRecommendationItem[];
}

function pct(part: number, whole: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

function computeConfidence(
  summary: any,
  assetCount: number
): { level: ConfidenceLevel; reason: string } {
  const dq = summary?.analytics?.dataQuality;
  const kpis = summary?.kpis;
  const hasAssets = assetCount > 0;
  const hasVerif = (kpis?.verifiedCount || 0) + (kpis?.discrepancyCount || 0) > 0;
  const hasCapex = (kpis?.totalCapexBudget || 0) > 0;
  const unbalanced = dq?.unbalancedJournalsCount || 0;

  if (!hasAssets) {
    return {
      level: 'LOW',
      reason: 'Belum ada catatan aset tetap pada entitas/filter terpilih sehingga metrik tidak dapat digeneralisasi.',
    };
  }
  if (unbalanced > 0) {
    return {
      level: 'LOW',
      reason: `Terdapat ${unbalanced} jurnal General Ledger belum seimbang yang memengaruhi keandalan nilai buku.`,
    };
  }
  if (hasAssets && hasVerif && hasCapex && assetCount >= 3) {
    return {
      level: 'HIGH',
      reason: `Didukung ${assetCount} aset tetap aktif, buku ganda PSAK/IFRS/Fiskal, data verifikasi QR, dan anggaran CAPEX lengkap tanpa selisih GL.`,
    };
  }
  return {
    level: 'MEDIUM',
    reason: 'Data aset utama tersedia, namun beberapa modul pendukung (verifikasi QR atau CAPEX budget) masih terbatas pada cakupan filter saat ini.',
  };
}

export function buildKpiIntelligence(
  summary: any,
  scopedMetrics: ScopedMetricsInput,
  filteredAssets: any[],
  horizonMonths: number,
  hasActiveFilters: boolean
): KpiIntelligenceProfile[] {
  const kpis = summary?.kpis || {};
  const analytics = summary?.analytics || {};
  const trajectory: any[] = (analytics.depreciationTrajectory || []).slice(0, horizonMonths);
  const leaseTimeline: any[] = (analytics.leaseTimeline || []).slice(0, horizonMonths);
  const capexList: any[] = summary?.charts?.capexComparison || [];
  const entityList: any[] = analytics.entityBreakdown || [];
  const catList: any[] = summary?.charts?.portfolioByCategory || [];
  const dataQuality = analytics.dataQuality || {};
  const confidence = computeConfidence(summary, scopedMetrics.assetCount);

  const sortedCategories = [...catList].sort((a, b) => b.value - a.value);
  const topCategory = sortedCategories[0];
  const topCatShare = pct(topCategory?.value || 0, kpis.totalAcquisitionCost || scopedMetrics.grossCost);

  const sortedEntities = [...entityList].sort((a, b) => b.grossCost - a.grossCost);
  const topEntity = sortedEntities[0];

  const idleAssets = filteredAssets.filter((a) => a.status === 'IDLE');
  const maintAssets = filteredAssets.filter((a) => a.status === 'UNDER_MAINTENANCE');
  const damagedAssets = filteredAssets.filter((a) => a.condition === 'DAMAGED' || a.condition === 'FAIR');
  const agingAssets = filteredAssets.filter((a) => a.remainingLifePct > 0 && a.remainingLifePct < 25);

  const nbvRetention = pct(scopedMetrics.psakNbv, scopedMetrics.grossCost);
  const psakIfrsSpread = scopedMetrics.psakNbv - scopedMetrics.ifrsNbv;
  const totalCarryingRou = scopedMetrics.psakNbv + (kpis.totalRouAsset || 0);
  const rouSharePct = pct(kpis.totalRouAsset || 0, totalCarryingRou);

  const capexBudget = kpis.totalCapexBudget || 0;
  const capexActual = kpis.totalCapexActual || 0;
  const capexCommitted = kpis.totalCapexCommitted || 0;
  const capexAbsorbPct = pct(capexActual, capexBudget);
  const capexTotalUsedPct = pct(capexActual + capexCommitted, capexBudget);

  const totalVerif = (kpis.verifiedCount || 0) + (kpis.discrepancyCount || 0);
  const verifPct = pct(kpis.verifiedCount || 0, totalVerif);
  const maintToCostPct = pct(scopedMetrics.maintCost, scopedMetrics.grossCost);

  const firstTraj = trajectory[0];
  const lastTraj = trajectory[trajectory.length - 1];
  const trajNbvDrop =
    firstTraj && lastTraj && firstTraj.psakNbv > 0
      ? Math.round(((lastTraj.psakNbv - firstTraj.psakNbv) / firstTraj.psakNbv) * 1000) / 10
      : 0;

  // Build deterministic scenario series for PSAK NBV forecast
  const nbvForecastSeries: ScenarioSeriesPoint[] = trajectory.map((t, idx) => {
    const stepFactor = (idx + 1) / Math.max(1, trajectory.length);
    // Bull: slower run-off / value preservation via component life extension (+2.5% to +5% buffer)
    // Bear: accelerated impairment / write-off stress (-4% to -8% sensitivity)
    const bull = Math.round(t.psakNbv * (1 + 0.045 * stepFactor));
    const bear = Math.max(0, Math.round(t.psakNbv * (1 - 0.075 * stepFactor)));
    return { period: t.period, base: t.psakNbv, bull, bear };
  });

  // Lease liability scenario series
  const leaseForecastSeries: ScenarioSeriesPoint[] = leaseTimeline.map((l, idx) => {
    const stepFactor = (idx + 1) / Math.max(1, leaseTimeline.length);
    // Bull = faster lease buy-out / early reduction (-8% liability); Bear = contract extension/escalation (+12% liability)
    const bull = Math.max(0, Math.round(l.closingLiability * (1 - 0.08 * stepFactor)));
    const bear = Math.round(l.closingLiability * (1 + 0.12 * stepFactor));
    return { period: l.period, base: l.closingLiability, bull, bear };
  });

  // 1. GROSS ACQUISITION COST
  const grossProfile: KpiIntelligenceProfile = {
    id: 'gross_cost',
    identity: {
      id: 'gross_cost',
      name: 'Gross Acquisition Cost (Nilai Perolehan Bruto)',
      category: 'Asset Portfolio & Capital Base',
      objective: 'Mengukur skala total modal tetap historis yang terpasang untuk menopang kapasitas operasional entitas.',
      definition: 'Akumulasi harga perolehan historis seluruh aset tetap dalam cakupan filter sebelum dikurangi akumulasi penyusutan dan penurunan nilai.',
      measuredObject: `${scopedMetrics.assetCount} unit aset tetap lintas kategori & entitas`,
      formula: 'SUM(assets.acquisition_cost)',
      unit: 'IDR (Rupiah)',
      frequency: 'Real-time per transaksi akuisisi & kapitalisasi CIP',
      dataSource: 'PostgreSQL · Tabel assets & cip_projects',
      proposedOwner: 'Usulan: Head of Fixed Asset Accounting / Corporate Controller',
      period: 'Periode 2026-12',
      targetOrBenchmark: hasActiveFilters
        ? `Proporsi ${pct(scopedMetrics.grossCost, kpis.totalAcquisitionCost || scopedMetrics.grossCost)}% terhadap total grup`
        : 'Basis modal historis (target eksternal belum dikonfigurasi pada skema)',
      direction: 'OPTIMAL_RANGE',
    },
    description: {
      whatIsMeasured: 'Total investasi historis pada aset produktif seperti alat berat, mesin pabrik, gedung, atau infrastruktur jaringan sebelum penyusutan.',
      whyImportant: 'Menjadi penyebut utama dalam mengukur Capital Intensity, efisiensi pemanfaatan aset, serta rasio biaya pemeliharaan terhadap nilai perolehan.',
      howCalculated: 'Menjumlahkan seluruh nilai acquisition_cost dari aset yang aktif, idle, maupun dalam pemeliharaan sesuai cakupan entitas.',
      howToRead: 'Nilai besar tidak selalu lebih baik jika tidak diimbangi tingkat utilisasi tinggi; nilai perlu dibaca bersama Utilization % dan Net Book Value.',
      relationToOtherKpis: 'Menjadi basis perhitungan Depreciation Expense, NBV Retention Ratio, serta Maintenance-to-Asset Cost Ratio.',
      decisionsSupported: 'Keputusan ekspansi kapasitas, pelepasan aset idle, dan alokasi ulang aset antar anak perusahaan.',
      limitations: 'Menggunakan nilai historis perolehan (belum mencerminkan nilai pasar wajar terkini kecuali dilakukan revaluasi pada buku PSAK/IFRS).',
    },
    card: {
      label: hasActiveFilters ? 'Filtered Gross Cost' : 'Gross Acquisition Cost',
      actualFormatted: formatCompactIDR(scopedMetrics.grossCost),
      unit: 'IDR',
      comparisonLabel: `${scopedMetrics.assetCount} aset · ${scopedMetrics.activeCount} aktif`,
      varianceText: `${scopedMetrics.avgUtilizationPct}% avg util`,
      status: scopedMetrics.avgUtilizationPct >= 70 ? 'OPTIMAL' : scopedMetrics.assetCount === 0 ? 'NETRAL' : 'PERHATIAN',
      trendDirection: 'STABLE',
      sparkValues: trajectory.map((d) => d.psakNbv),
      sparkColor: '#398BFF',
      oneLineInsight:
        scopedMetrics.assetCount === 0
          ? 'Belum ada aset pada cakupan filter saat ini.'
          : topCategory
            ? `${topCategory.name} mendominasi ${topCatShare}% modal aset dengan rata-rata utilisasi ${scopedMetrics.avgUtilizationPct}%.`
            : `Basis modal ${scopedMetrics.assetCount} aset beroperasi pada rata-rata utilisasi ${scopedMetrics.avgUtilizationPct}%.`,
    },
    confidence,
    levels: {
      descriptive: {
        headline: `Total basis modal bruto tercatat ${formatCompactIDR(scopedMetrics.grossCost)} pada ${scopedMetrics.assetCount} aset.`,
        narrative: `Basis aset tetap pada cakupan aktif mencapai ${formatIDR(scopedMetrics.grossCost)}, dengan ${scopedMetrics.activeCount} unit berstatus In Service (${pct(scopedMetrics.activeCount, scopedMetrics.assetCount)}% dari populasi). Rata-rata utilisasi operasional berada di level ${scopedMetrics.avgUtilizationPct}%, sementara ${idleAssets.length} aset berada dalam status Idle dan ${maintAssets.length} aset sedang dalam pemeliharaan.`,
        metrics: [
          { label: 'Gross Cost Aktual', value: formatCompactIDR(scopedMetrics.grossCost) },
          { label: 'Aset In Service', value: `${scopedMetrics.activeCount} / ${scopedMetrics.assetCount}` },
          { label: 'Rata-rata Utilisasi', value: `${scopedMetrics.avgUtilizationPct}%` },
          { label: 'Biaya Maintenance', value: formatCompactIDR(scopedMetrics.maintCost) },
        ],
      },
      diagnostic: {
        verifiedCauses: [
          topCategory
            ? `Konsentrasi modal terbesar berada pada kategori ${topCategory.name} sebesar ${formatCompactIDR(topCategory.value)} (${topCatShare}%).`
            : 'Sebaran kategori aset terdistribusi tanpa dominasi tunggal.',
          topEntity
            ? `Entitas ${topEntity.companyCode} (${topEntity.companyName}) memegang porsi perolehan terbesar senilai ${formatCompactIDR(topEntity.grossCost)}.`
            : 'Entitas tunggal aktif.',
        ],
        indicatedFactors: [
          idleAssets.length > 0
            ? `Terdapat ${idleAssets.length} aset berstatus IDLE yang menahan modal produktif tanpa kontribusi output penuh.`
            : 'Seluruh unit aktif tercatat produktif atau dalam jadwal pemeliharaan terkendali.',
        ],
        hypothesesToTest: [
          'Apakah aset pada kategori terbesar sudah mencapai kapasitas optimal atau terdapat ketidakseimbangan alokasi antar cabang?',
        ],
        paretoDrivers: sortedCategories.slice(0, 4).map((c) => ({
          name: c.name,
          sharePct: pct(c.value, kpis.totalAcquisitionCost || scopedMetrics.grossCost),
          valueText: formatCompactIDR(c.value),
        })),
      },
      impact: {
        directImpact: `Beban penyusutan bulanan buku PSAK yang timbul dari basis aset ini mencapai ${formatCompactIDR(scopedMetrics.monthlyDepr)} per bulan.`,
        indirectImpact: 'Komposisi modal yang besar pada aset berusia lanjut atau berstatus Idle berisiko menurunkan Return on Assets (ROA) serta menaikkan biaya pemeliharaan.',
        dimensions: [
          { area: 'Profitability & Operating Leverage', effect: `Menimbulkan beban penyusutan tetap ${formatCompactIDR(scopedMetrics.monthlyDepr)}/bulan pada laporan laba rugi.` },
          { area: 'Working Capital & Cash Flow', effect: `Menyerap biaya pemeliharaan tercatat ${formatCompactIDR(scopedMetrics.maintCost)} (${maintToCostPct}% terhadap Gross Cost).` },
        ],
      },
      predictive: {
        canForecast: trajectory.length >= 2,
        method: 'Proyeksi Run-Off Basis Buku Aset Aktif (PSAK 16) tanpa asumsi akuisisi baru',
        horizonLabel: `${trajectory.length} Periode ke Depan`,
        assumptions: [
          'Tidak memasukkan belanja modal masa depan hingga proyek CIP resmi dikapitalisasi.',
          'Menggunakan sisa umur ekonomis serta metode depresiasi masing-masing aset di PostgreSQL.',
        ],
        limitations: ['Sensitif terhadap jadwal kapitalisasi proyek CIP yang siap aktif maupun keputusan disposal aset idle.'],
        uncertaintyNote: `Terdapat ${dataQuality.cipReadyCount || 0} proyek CIP siap kapitalisasi senilai potensi tambahan modal dari total spend ${formatCompactIDR(kpis.cipTotalSpend || 0)}.`,
        series: nbvForecastSeries,
        summaryNarrative:
          trajectory.length >= 2
            ? `Tanpa tambahan kapitalisasi baru, Net Book Value dari basis aset saat ini diproyeksikan mengalami penyesuaian alami sebesar ${trajNbvDrop}% dalam ${trajectory.length} periode ke depan.`
            : 'Data lintasan periode belum cukup untuk proyeksi.',
      },
      prescriptive: {
        recommendations: [
          {
            id: 'rec-gross-idle',
            issue: idleAssets.length > 0 ? `${idleAssets.length} aset bernilai modal berada dalam status IDLE` : 'Konsentrasi aset pada kategori utama tinggi',
            evidence: `${idleAssets.length} unit status IDLE; kategori ${topCategory?.name || 'Utama'} menyumbang ${topCatShare}% Gross Cost.`,
            rootCause: 'Ketidakseimbangan penempatan unit antar lokasi/proyek atau tertundanya keputusan pelepasan aset non-produktif.',
            strategy: 'Re-alokasi lintas cabang atau likuidasi aset berutilisasi rendah.',
            actionSteps: [
              'Audit fisik terhadap seluruh aset IDLE dan kelompok utilisasi < 50%.',
              'Evaluasi transfer antar anak perusahaan sebelum mengajukan CAPEX pengadaan baru.',
              'Ajukan pelepasan/lelang untuk unit yang tidak memiliki rencana pemakaian dalam 90 hari.',
            ],
            priority: idleAssets.length > 0 ? 'High' : 'Medium',
            timeline: 'Immediate (0-30 Hari)',
            proposedOwner: 'Usulan: Asset Operations Manager & Finance Controller',
            targetKpi: 'Rata-rata Utilisasi >= 80% & Penurunan Aset IDLE 100%',
            expectedImpact: 'Membebaskan kas dari aset non-produktif serta menekan kebutuhan CAPEX pengganti.',
            risk: 'Keterlambatan pelepasan menurunkan nilai jual pasar sekunder.',
            mitigation: 'Tetapkan batas keputusan transfer vs disposal maksimal 30 hari kalender.',
            status: 'Not Started',
            impactScore: 8,
            effortScore: 4,
          },
        ],
      },
    },
    driverTree: {
      root: { label: 'Gross Acquisition Cost', valueText: formatCompactIDR(scopedMetrics.grossCost), role: 'Outcome KPI', impactNote: 'Basis modal historis terpasang' },
      children: [
        { label: topCategory?.name || 'Kategori Terbesar', valueText: `${topCatShare}% share`, role: 'Driver KPI', impactNote: 'Penyumbang terbesar konsentrasi aset' },
        { label: 'Average Asset Utilization', valueText: `${scopedMetrics.avgUtilizationPct}%`, role: 'Leading Indicator', impactNote: 'Mengukur produktivitas modal terpasang' },
        { label: 'CIP Total Spend Pending', valueText: formatCompactIDR(kpis.cipTotalSpend || 0), role: 'Leading Indicator', impactNote: 'Kandidat penambah Gross Cost berikutnya' },
        { label: 'Maintenance Cost Ratio', valueText: `${maintToCostPct}% of cost`, role: 'Lagging Indicator', impactNote: 'Beban pemeliharaan aktual terhadap modal' },
      ],
      tradeOffNote: 'Penambahan Gross Cost melalui kapitalisasi CIP akan memperluas kapasitas produksi, namun otomatis meningkatkan beban penyusutan bulanan yang dapat menekan Operating Margin jika utilisasi belum optimal.',
    },
  };

  // 2. PSAK NET BOOK VALUE
  const psakProfile: KpiIntelligenceProfile = {
    id: 'psak_nbv',
    identity: {
      id: 'psak_nbv',
      name: 'PSAK Net Book Value (Nilai Buku Bersih PSAK 16)',
      category: 'Financial Valuation & Triple-Book Accounting',
      objective: 'Mengukur nilai tercatat bersih aset tetap sesuai standar akuntansi PSAK 16 sebagai dasar pelaporan neraca dan basis penyusutan tersisa.',
      definition: 'Nilai perolehan dikurangi akumulasi penyusutan dan akumulasi penurunan nilai, ditambah cadangan revaluasi pada buku PSAK.',
      measuredObject: 'Seluruh Asset Books berjenis PSAK pada entitas terpilih',
      formula: 'SUM(cost_basis - accumulated_depreciation - accumulated_impairment + revaluation_reserve)',
      unit: 'IDR & % NBV Retention',
      frequency: 'Bulanan (Depreciation Run) & Event-driven (Impairment/Revaluation)',
      dataSource: 'PostgreSQL · Tabel asset_books (book_code = PSAK)',
      proposedOwner: 'Usulan: Chief Accountant / Financial Reporting Lead',
      period: 'Periode 2026-12',
      targetOrBenchmark: `NBV Retention saat ini ${nbvRetention}% · Selisih vs IFRS ${formatCompactIDR(psakIfrsSpread)}`,
      direction: 'OPTIMAL_RANGE',
    },
    description: {
      whatIsMeasured: 'Sisa nilai ekonomi tercatat dari seluruh aset tetap setelah memperhitungkan penyusutan dan koreksi nilai berdasarkan standar PSAK 16.',
      whyImportant: 'Menunjukkan berapa besar nilai investasi modal yang masih tersisa di neraca sekaligus mengindikasikan apakah armada aset masih muda atau sudah mendekati siklus penggantian (CAPEX renewal).',
      howCalculated: 'Mengagregasi net_book_value seluruh buku PSAK dari aset dalam cakupan.',
      howToRead: 'NBV Retention di atas 50% menandakan portofolio relatif muda; di bawah 30% menandakan banyak aset menua yang segera membutuhkan peremajaan.',
      relationToOtherKpis: 'Dipengaruhi langsung oleh laju penyusutan bulanan, kebijakan umur manfaat (PSAK vs IFRS vs Fiskal), serta pencatatan Impairment/Revaluation.',
      decisionsSupported: 'Perencanaan siklus penggantian CAPEX, uji penurunan nilai (PSAK 48), dan estimasi pajak tangguhan akibat selisih buku Fiskal.',
      limitations: 'Dipengaruhi metode penyusutan (Straight Line vs Double Declining) yang bersifat alokasi akuntansi, bukan selalu mencerminkan nilai likuidasi riil.',
    },
    card: {
      label: 'PSAK Net Book Value',
      actualFormatted: formatCompactIDR(scopedMetrics.psakNbv),
      unit: 'IDR',
      comparisonLabel: `NBV Retention ${nbvRetention}% · IFRS ${formatCompactIDR(scopedMetrics.ifrsNbv)}`,
      varianceText: `${nbvRetention}% NBV`,
      status: nbvRetention >= 40 ? 'OPTIMAL' : nbvRetention >= 25 ? 'PERHATIAN' : 'KRITIS',
      trendDirection: 'DOWN',
      sparkValues: trajectory.map((d) => d.psakDepr),
      sparkColor: '#19C7D9',
      oneLineInsight:
        agingAssets.length > 0
          ? `Tersisa ${nbvRetention}% nilai buku; ${agingAssets.length} aset memiliki sisa umur ekonomis di bawah 25%.`
          : `Retensi nilai buku PSAK berada pada ${nbvRetention}% dengan beban penyusutan ${formatCompactIDR(scopedMetrics.monthlyDepr)}/bulan.`,
    },
    confidence,
    levels: {
      descriptive: {
        headline: `NBV PSAK mencapai ${formatCompactIDR(scopedMetrics.psakNbv)} (${nbvRetention}% dari nilai perolehan bruto).`,
        narrative: `Nilai tercatat bersih buku PSAK saat ini sebesar ${formatIDR(scopedMetrics.psakNbv)} setelah menyerap akumulasi penyusutan ${formatCompactIDR(scopedMetrics.accumDepr)}. Pada periode ini terdapat selisih terhadap buku IFRS sebesar ${formatCompactIDR(psakIfrsSpread)} dan terhadap buku Fiskal sebesar ${formatCompactIDR(scopedMetrics.psakNbv - scopedMetrics.fiscalNbv)}.`,
        metrics: [
          { label: 'PSAK NBV', value: formatCompactIDR(scopedMetrics.psakNbv) },
          { label: 'NBV Retention', value: `${nbvRetention}%` },
          { label: 'Depr. Bulanan', value: formatCompactIDR(scopedMetrics.monthlyDepr) },
          { label: 'Selisih PSAK vs Fiskal', value: formatCompactIDR(scopedMetrics.psakNbv - scopedMetrics.fiscalNbv) },
        ],
      },
      diagnostic: {
        verifiedCauses: [
          `Akumulasi penyusutan historis telah mengurangi nilai bruto sebesar ${formatCompactIDR(scopedMetrics.accumDepr)}.`,
          Math.abs(psakIfrsSpread) > 1
            ? `Perbedaan estimasi umur manfaat atau nilai residu menghasilkan deviasi buku PSAK vs IFRS sebesar ${formatCompactIDR(psakIfrsSpread)}.`
            : 'Kebijakan buku PSAK dan IFRS berjalan selaras pada populasi aset saat ini.',
        ],
        indicatedFactors: [
          agingAssets.length > 0
            ? `${agingAssets.length} aset memiliki sisa umur ekonomis < 25%, berpotensi memicu lonjakan CAPEX penggantian dalam 12–24 bulan.`
            : 'Sebaran umur sisa aset masih berada dalam rentang ekonomis yang sehat.',
        ],
        hypothesesToTest: [
          'Apakah aset dengan sisa umur < 25% masih layak diperpanjang melalui komponen mayor (overhaul) atau lebih efisien diganti total?',
        ],
        paretoDrivers: [
          { name: 'PSAK NBV', sharePct: nbvRetention, valueText: formatCompactIDR(scopedMetrics.psakNbv) },
          { name: 'Accumulated Depreciation', sharePct: Math.max(0, 100 - nbvRetention), valueText: formatCompactIDR(scopedMetrics.accumDepr) },
        ],
      },
      impact: {
        directImpact: `Menghasilkan beban penyusutan non-kas sebesar ${formatCompactIDR(scopedMetrics.monthlyDepr)} setiap bulan yang memengaruhi EBIT/Operating Profit.`,
        indirectImpact: `Perbedaan antara NBV PSAK (${formatCompactIDR(scopedMetrics.psakNbv)}) dan NBV Fiskal (${formatCompactIDR(scopedMetrics.fiscalNbv)}) menciptakan perbedaan temporer pajak kini vs pajak tangguhan.`,
        dimensions: [
          { area: 'Tax & Deferred Tax Reconciliation', effect: `Spread PSAK-Fiskal sebesar ${formatCompactIDR(scopedMetrics.psakNbv - scopedMetrics.fiscalNbv)} memerlukan rekonsiliasi fiskal akhir tahun.` },
          { area: 'Capital Replacement Cycle', effect: `Rata-rata sisa umur aset tercatat ${scopedMetrics.avgRemainingLifePct}%.` },
        ],
      },
      predictive: {
        canForecast: nbvForecastSeries.length >= 2,
        method: 'Simulasi Deterministik Triple-Book Engine (Base) + Uji Sensitivitas Umur & Impairment (Bull/Bear)',
        horizonLabel: `${nbvForecastSeries.length} Bulan ke Depan`,
        assumptions: [
          'Base Case mengikuti jadwal penyusutan aktual setiap aset di asset_books.',
          'Bull Case mengasumsikan perpanjangan umur ekonomis / revaluasi komponen hingga +4.5%.',
          'Bear Case memodelkan potensi pengakuan impairment tambahan sebesar -7.5% pada aset menua/rusak.',
        ],
        limitations: ['Belum memasukkan akuisisi aset baru di luar daftar register saat ini.'],
        uncertaintyNote: `${damagedAssets.length} aset berstatus kondisi Fair/Damaged merupakan kandidat utama pengujian penurunan nilai.`,
        series: nbvForecastSeries,
        summaryNarrative:
          nbvForecastSeries.length >= 2
            ? `Pada Base Case, PSAK NBV bergerak dari ${formatCompactIDR(nbvForecastSeries[0].base)} menuju ${formatCompactIDR(nbvForecastSeries[nbvForecastSeries.length - 1].base)} pada akhir horizon (${trajNbvDrop}%).`
            : 'Periode proyeksi tidak mencukupi.',
      },
      prescriptive: {
        recommendations: [
          {
            id: 'rec-psak-aging',
            issue: agingAssets.length > 0 ? `${agingAssets.length} aset berada di kuartil akhir umur ekonomis (<25%)` : 'Perlunya sinkronisasi rekonsiliasi buku PSAK, IFRS, dan Fiskal',
            evidence: `NBV Retention ${nbvRetention}%; ${agingAssets.length} aset sisa umur < 25%; spread PSAK-Fiskal ${formatCompactIDR(scopedMetrics.psakNbv - scopedMetrics.fiscalNbv)}.`,
            rootCause: 'Penuaan armada operasional dan perbedaan tarif penyusutan komersial vs kelompok harta fiskal.',
            strategy: 'Review umur manfaat (PSAK 16) dan pemetaan kesiapan uji penurunan nilai (PSAK 48).',
            actionSteps: [
              'Tinjau aset berumur sisa < 25% yang masih memiliki utilisasi > 75% untuk penyesuaian ulang umur manfaat.',
              'Lakukan impairment test pada unit berstatus Fair/Damaged.',
              'Otomatiskan rekonsiliasi pajak tangguhan bulanan untuk selisih buku PSAK vs Fiskal.',
            ],
            priority: agingAssets.length > 0 ? 'High' : 'Medium',
            timeline: 'Short-Term (1-3 Bulan)',
            proposedOwner: 'Usulan: Financial Reporting & Tax Compliance Team',
            targetKpi: 'Akurasi estimasi umur ekonomis & 0 temuan audit PSAK 16/48',
            expectedImpact: 'Menghindari kejutan beban write-off sekaligus memastikan akurasi beban penyusutan per periode.',
            risk: 'Perubahan umur manfaat memerlukan dokumentasi teknis objektif bagi auditor eksternal.',
            mitigation: 'Libatkan tim engineering dalam menyusun berita acara kajian teknis kondisi aset.',
            status: 'Not Started',
            impactScore: 8,
            effortScore: 5,
          },
        ],
      },
    },
    driverTree: {
      root: { label: 'PSAK Net Book Value', valueText: formatCompactIDR(scopedMetrics.psakNbv), role: 'Outcome KPI', impactNote: 'Nilai buku bersih neraca' },
      children: [
        { label: 'Gross Cost Basis', valueText: formatCompactIDR(scopedMetrics.grossCost), role: 'Driver KPI', impactNote: 'Titik awal nilai perolehan' },
        { label: 'Monthly Depreciation Run-Rate', valueText: `${formatCompactIDR(scopedMetrics.monthlyDepr)}/bln`, role: 'Driver KPI', impactNote: 'Pengurang rutin nilai buku' },
        { label: 'Average Remaining Useful Life', valueText: `${scopedMetrics.avgRemainingLifePct}%`, role: 'Leading Indicator', impactNote: 'Sinyal kebutuhan CAPEX pengganti' },
        { label: 'Damaged/Fair Asset Count', valueText: `${damagedAssets.length} unit`, role: 'Leading Indicator', impactNote: 'Risiko impairment PSAK 48' },
      ],
      tradeOffNote: 'Mempercepat depresiasi (metode Saldo Menurun) memang mengurangi laba kena pajak jangka pendek pada buku Fiskal, namun menekan NBV lebih cepat di awal siklus investasi.',
    },
  };

  // 3. FIXED + ROU CARRYING VALUE
  const carryingProfile: KpiIntelligenceProfile = {
    id: 'carrying_rou',
    identity: {
      id: 'carrying_rou',
      name: 'Fixed + ROU Carrying Value (Total Aset Produktif Neraca)',
      category: 'Capital Structure & Lease Capitalization',
      objective: 'Mengukur total kapasitas aset tetap milik sendiri bersama Hak Guna (ROU Asset PSAK 116) yang aktif menopang operasi.',
      definition: 'Penjumlahan PSAK Net Book Value aset milik sendiri dengan nilai tercatat Right-of-Use (ROU) Asset dari kontrak sewa aktif.',
      measuredObject: 'Kombinasi Fixed Assets (PSAK 16) + Active ROU Assets (PSAK 116)',
      formula: 'PSAK_NBV + SUM(lease_contracts.rou_carrying_amount)',
      unit: 'IDR',
      frequency: 'Bulanan (pasca Depreciation & ROU Amortization Run)',
      dataSource: 'PostgreSQL · asset_books & lease_contracts',
      proposedOwner: 'Usulan: VP Finance / Treasury & Reporting',
      period: 'Periode 2026-12',
      targetOrBenchmark: `Komposisi ROU Asset ${rouSharePct}% terhadap total carrying`,
      direction: 'OPTIMAL_RANGE',
    },
    description: {
      whatIsMeasured: 'Seluruh basis aset operasional yang tercatat di neraca perusahaan, baik yang dibeli langsung (Capex) maupun melalui sewa jangka panjang (Leasing PSAK 116).',
      whyImportant: 'Memastikan manajemen mengevaluasi efisiensi modal secara menyeluruh (Own vs Lease), bukan hanya aset yang dibeli tunai.',
      howCalculated: 'Menjumlahkan PSAK NBV dengan saldo ROU Carrying Amount seluruh kontrak sewa yang tidak berstatus TERMINATED.',
      howToRead: 'Rasio ROU tinggi menunjukkan fleksibilitas operasional tinggi namun diikuti komitmen liabilitas sewa tetap jangka panjang.',
      relationToOtherKpis: 'Berkorelasi erat dengan Lease Liability (PSAK 116), CAPEX Utilization, serta rasio Debt-to-Equity.',
      decisionsSupported: 'Strategi Buy vs Lease untuk ekspansi armada atau fasilitas baru.',
      limitations: 'ROU Asset dalam tampilan ini mengikuti cakupan entitas penuh; saat filter kategori aset diterapkan, nilai ROU tetap merepresentasikan entitas terpilih.',
    },
    card: {
      label: 'Fixed + ROU Carrying',
      actualFormatted: formatCompactIDR(totalCarryingRou),
      unit: 'IDR',
      comparisonLabel: `ROU ${formatCompactIDR(kpis.totalRouAsset || 0)} (${rouSharePct}%)`,
      varianceText: Math.abs(psakIfrsSpread) < 1 ? 'PSAK=IFRS' : `${psakIfrsSpread > 0 ? '+' : ''}${formatCompactIDR(psakIfrsSpread)} IFRS`,
      status: Math.abs(psakIfrsSpread) < 1 ? 'OPTIMAL' : 'PERHATIAN',
      trendDirection: 'DOWN',
      sparkValues: trajectory.map((d) => d.ifrsNbv),
      sparkColor: '#14B8A6',
      oneLineInsight: `Aset Hak Guna (ROU) berkontribusi ${rouSharePct}% dari total nilai tercatat aset operasional neraca.`,
    },
    confidence,
    levels: {
      descriptive: {
        headline: `Total nilai tercatat aset produktif gabungan mencapai ${formatCompactIDR(totalCarryingRou)}.`,
        narrative: `Gabungan aset tetap milik sendiri (${formatCompactIDR(scopedMetrics.psakNbv)}) dan ROU Asset PSAK 116 (${formatCompactIDR(kpis.totalRouAsset || 0)}) menghasilkan total basis neraca operasional ${formatIDR(totalCarryingRou)}. Porsi sewa menyumbang ${rouSharePct}% dari keseluruhan basis kapasitas.`,
        metrics: [
          { label: 'Total Carrying Value', value: formatCompactIDR(totalCarryingRou) },
          { label: 'Own Fixed Asset (PSAK)', value: formatCompactIDR(scopedMetrics.psakNbv) },
          { label: 'ROU Asset (PSAK 116)', value: formatCompactIDR(kpis.totalRouAsset || 0) },
          { label: 'Porsi ROU', value: `${rouSharePct}%` },
        ],
      },
      diagnostic: {
        verifiedCauses: [
          `Terdapat ${kpis.activeLeasesCount || 0} kontrak sewa aktif yang terkapitalisasi menjadi ROU Asset senilai ${formatCompactIDR(kpis.totalRouAsset || 0)}.`,
          `Spread buku PSAK vs IFRS tercatat ${formatCompactIDR(psakIfrsSpread)}.`,
        ],
        indicatedFactors: [
          'Ketergantungan antara skema kepemilikan (CAPEX) dan sewa (PSAK 116) menentukan struktur beban bunga vs depresiasi di laporan laba rugi.',
        ],
        hypothesesToTest: ['Apakah biaya implisit bunga sewa (IBR) pada kontrak sewa baru masih lebih kompetitif dibandingkan biaya pinjaman CAPEX langsung?'],
        paretoDrivers: [
          { name: 'Fixed Asset (PSAK 16)', sharePct: Math.max(0, 100 - rouSharePct), valueText: formatCompactIDR(scopedMetrics.psakNbv) },
          { name: 'ROU Lease Asset (PSAK 116)', sharePct: rouSharePct, valueText: formatCompactIDR(kpis.totalRouAsset || 0) },
        ],
      },
      impact: {
        directImpact: 'Memperkuat visibilitas leverage aset serta menjaga kepatuhan penyajian neraca PSAK 116 / IFRS 16.',
        indirectImpact: 'Memengaruhi perhitungan Return on Invested Capital (ROIC) dan rasio cakupan bunga.',
        dimensions: [
          { area: 'EBITDA vs Net Profit', effect: 'Sewa terkapitalisasi menggantikan beban sewa operasi menjadi amortisasi ROU + beban bunga.' },
          { area: 'Balance Sheet Leverage', effect: `Menambahkan kewajiban sewa sebesar ${formatCompactIDR(kpis.totalLeaseLiability || 0)} di sisi liabilitas.` },
        ],
      },
      predictive: {
        canForecast: nbvForecastSeries.length >= 2,
        method: 'Agregasi proyeksi PSAK NBV dan jadwal amortisasi ROU kontrak sewa',
        horizonLabel: `${nbvForecastSeries.length} Periode`,
        assumptions: ['Kontrak sewa berjalan sesuai jangka waktu awal tanpa modifikasi kontrak baru.'],
        limitations: ['Perpanjangan kontrak sewa atau opsi beli di akhir masa sewa akan mengubah profil ROU secara signifikan.'],
        uncertaintyNote: 'Fluktuasi bunga IBR saat pembaruan sewa memengaruhi nilai kini ROU masa mendatang.',
        series: nbvForecastSeries,
        summaryNarrative: 'Nilai carrying gabungan akan menurun bertahap seiring depresiasi aset tetap dan amortisasi ROU garis lurus hingga ada kapitalisasi CIP atau kontrak sewa baru.',
      },
      prescriptive: {
        recommendations: [
          {
            id: 'rec-own-vs-lease',
            issue: 'Optimalisasi strategi Buy vs Lease untuk menjaga efisiensi struktur modal',
            evidence: `Porsi ROU tercatat ${rouSharePct}% dengan liabilitas sewa ${formatCompactIDR(kpis.totalLeaseLiability || 0)}.`,
            rootCause: 'Kebutuhan ekspansi kapasitas cepat vs keterbatasan anggaran CAPEX tahunan.',
            strategy: 'Terapkan analisis NPV Buy vs Lease pada setiap pengadaan di atas ambang batas kapitalisasi.',
            actionSteps: [
              'Bandingkan Incremental Borrowing Rate (IBR) setiap kontrak sewa aktif terhadap biaya modal perusahaan.',
              'Review kontrak sewa yang akan jatuh tempo dalam 6 bulan untuk opsi pembelian atau negosiasi ulang.',
            ],
            priority: 'Medium',
            timeline: 'Medium-Term (3-6 Bulan)',
            proposedOwner: 'Usulan: Treasury & Procurement Lead',
            targetKpi: 'Efisiensi biaya pendanaan aset & rasio ROU optimal',
            expectedImpact: 'Menurunkan beban bunga tersirat sewa serta mengoptimalkan Return on Invested Capital.',
            risk: 'Pembelian tunai langsung dapat menekan likuiditas kas jangka pendek.',
            mitigation: 'Pertahankan buffer kas operasional sebelum memilih skema beli langsung.',
            status: 'Not Started',
            impactScore: 7,
            effortScore: 5,
          },
        ],
      },
    },
    driverTree: {
      root: { label: 'Fixed + ROU Carrying', valueText: formatCompactIDR(totalCarryingRou), role: 'Outcome KPI', impactNote: 'Total kapasitas aset neraca' },
      children: [
        { label: 'Own Assets PSAK NBV', valueText: formatCompactIDR(scopedMetrics.psakNbv), role: 'Driver KPI', impactNote: 'Aset kepemilikan langsung' },
        { label: 'ROU Carrying Amount', valueText: formatCompactIDR(kpis.totalRouAsset || 0), role: 'Driver KPI', impactNote: 'Aset hak guna sewa aktif' },
        { label: 'PSAK vs IFRS Book Spread', valueText: formatCompactIDR(psakIfrsSpread), role: 'Supporting KPI', impactNote: 'Deviasi antar standar buku' },
      ],
      tradeOffNote: 'Menggunakan skema sewa menjaga kas jangka pendek tetap likuid, namun meningkatkan rasio liabilitas di neraca dan komitmen pembayaran tetap.',
    },
  };

  // 4. LEASE LIABILITY (PSAK 116)
  const currentLiabRatio = pct(kpis.currentLeaseLiability || 0, kpis.totalLeaseLiability || 0);
  const leaseProfile: KpiIntelligenceProfile = {
    id: 'lease_liability',
    identity: {
      id: 'lease_liability',
      name: 'Lease Liability (Liabilitas Sewa PSAK 116)',
      category: 'Liquidity, Solvency & Lease Obligations',
      objective: 'Memantau total nilai kini (Present Value) kewajiban sewa kontraktual yang harus dilunasi perusahaan.',
      definition: 'Saldo kewajiban sewa tersisa dari seluruh kontrak sewa aktif (Current <= 12 bulan dan Non-Current > 12 bulan).',
      measuredObject: `${kpis.activeLeasesCount || 0} kontrak sewa aktif`,
      formula: 'SUM(lease_contracts.outstanding_liability) = PV(Future Lease Payments @ IBR)',
      unit: 'IDR',
      frequency: 'Bulanan sesuai jadwal amortisasi efektif',
      dataSource: 'PostgreSQL · lease_contracts & lease_amortization_schedules',
      proposedOwner: 'Usulan: Treasury & Lease Administration Lead',
      period: 'Periode 2026-12',
      targetOrBenchmark: `Current ${currentLiabRatio}% vs Non-Current ${(100 - currentLiabRatio).toFixed(1)}%`,
      direction: 'LOWER_BETTER',
    },
    description: {
      whatIsMeasured: 'Besarnya komitmen kontraktual pembayaran sewa masa depan yang didiskontokan menjadi kewajiban neraca sesuai PSAK 116.',
      whyImportant: 'Memengaruhi langsung rasio solvabilitas (Debt-to-Equity), likuiditas jangka pendek (Current Ratio), dan komitmen arus kas keluar bulanan.',
      howCalculated: 'Menjumlahkan saldo outstanding_liability seluruh kontrak aktif serta memisahkan porsi jatuh tempo < 12 bulan (Current).',
      howToRead: 'Porsi Current Liability yang besar (> 35%) menandakan tekanan arus kas jangka pendek untuk cicilan pokok dan bunga sewa dalam 12 bulan ke depan.',
      relationToOtherKpis: 'Berpasangan dengan ROU Asset; perubahan suku bunga diskonto atau modifikasi termin sewa langsung mengubah kedua sisi.',
      decisionsSupported: 'Perencanaan likuiditas kas bulanan, evaluasi pemutusan dini/perpanjangan sewa, dan manajemen covenant pinjaman bank.',
      limitations: 'Sewa jangka pendek (< 12 bulan) atau bernilai rendah yang dikecualikan dari kapitalisasi tidak tercermin di sini.',
    },
    card: {
      label: 'Lease Liability (PSAK 116)',
      actualFormatted: formatCompactIDR(kpis.totalLeaseLiability || 0),
      unit: 'IDR',
      comparisonLabel: `${kpis.activeLeasesCount || 0} kontrak · Current ${currentLiabRatio}%`,
      varianceText: `${kpis.activeLeasesCount || 0} Aktif`,
      status: currentLiabRatio > 45 ? 'PERHATIAN' : 'OPTIMAL',
      trendDirection: 'DOWN',
      sparkValues: leaseTimeline.map((t) => t.closingLiability),
      sparkColor: '#A855F7',
      oneLineInsight:
        (kpis.activeLeasesCount || 0) === 0
          ? 'Tidak ada kontrak sewa aktif yang menimbulkan liabilitas saat ini.'
          : `${currentLiabRatio}% liabilitas sewa jatuh tempo dalam 12 bulan ke depan (${formatCompactIDR(kpis.currentLeaseLiability || 0)}).`,
    },
    confidence,
    levels: {
      descriptive: {
        headline: `Total liabilitas sewa tercatat ${formatCompactIDR(kpis.totalLeaseLiability || 0)} pada ${kpis.activeLeasesCount || 0} kontrak aktif.`,
        narrative: `Kewajiban sewa jangka pendek (Current < 12 bulan) mencapai ${formatCompactIDR(kpis.currentLeaseLiability || 0)} (${currentLiabRatio}%), sedangkan porsi jangka panjang (Non-Current) sebesar ${formatCompactIDR(kpis.nonCurrentLeaseLiability || 0)}.`,
        metrics: [
          { label: 'Total Liabilitas Sewa', value: formatCompactIDR(kpis.totalLeaseLiability || 0) },
          { label: 'Current (< 12 Bln)', value: formatCompactIDR(kpis.currentLeaseLiability || 0) },
          { label: 'Non-Current (> 12 Bln)', value: formatCompactIDR(kpis.nonCurrentLeaseLiability || 0) },
          { label: 'Kontrak Aktif', value: `${kpis.activeLeasesCount || 0} Kontrak` },
        ],
      },
      diagnostic: {
        verifiedCauses: [
          `Nilai ROU Asset terkait tercatat ${formatCompactIDR(kpis.totalRouAsset || 0)}, menghasilkan selisih ROU vs Liabilitas sebesar ${formatCompactIDR((kpis.totalRouAsset || 0) - (kpis.totalLeaseLiability || 0))}.`,
        ],
        indicatedFactors: [
          currentLiabRatio > 35
            ? 'Porsi jatuh tempo 12 bulan relatif tinggi, mengindikasikan banyak kontrak memasuki fase akhir masa sewa.'
            : 'Profil jatuh tempo sewa tersebar secara bertahap pada jangka menengah-panjang.',
        ],
        hypothesesToTest: ['Apakah ada kontrak sewa berbiaya tinggi yang pemanfaatannya di bawah standar sehingga layak dinegosiasi ulang?'],
        paretoDrivers: [
          { name: 'Current Lease Liability', sharePct: currentLiabRatio, valueText: formatCompactIDR(kpis.currentLeaseLiability || 0) },
          { name: 'Non-Current Lease Liability', sharePct: Math.max(0, 100 - currentLiabRatio), valueText: formatCompactIDR(kpis.nonCurrentLeaseLiability || 0) },
        ],
      },
      impact: {
        directImpact: 'Mengikat arus kas pembiayaan untuk pembayaran pokok sewa dan beban bunga efektif pada setiap periode jadwal amortisasi.',
        indirectImpact: 'Meningkatkan total hutang neraca yang diperhatikan kreditur dalam rasio leverage.',
        dimensions: [
          { area: 'Cash Flow Planning', effect: `Kewajiban jatuh tempo 12 bulan menuntut alokasi kas minimal ${formatCompactIDR(kpis.currentLeaseLiability || 0)} (belum termasuk bunga periode berjalan).` },
          { area: 'Solvency & Covenants', effect: 'Pelunasan tepat waktu menurunkan saldo kewajiban sewa secara progresif setiap bulan.' },
        ],
      },
      predictive: {
        canForecast: leaseForecastSeries.length >= 2,
        method: 'Jadwal Amortisasi Kontraktual PSAK 116 (Base) + Simulasi Modifikasi Kontrak (Bull/Bear)',
        horizonLabel: `${leaseForecastSeries.length} Periode Jadwal Sewa`,
        assumptions: [
          'Base Case mengikuti jadwal amortisasi kontraktual di PostgreSQL.',
          'Bull Case memodelkan percepatan pelunasan/negosiasi termin (-8%).',
          'Bear Case memodelkan eskalasi tarif/perpanjangan kontrak (+12%).',
        ],
        limitations: ['Belum memasukkan potensi kontrak sewa baru di luar perjanjian yang sudah tercatat.'],
        uncertaintyNote: 'Perpanjangan masa sewa (lease modification) akan me-remeasure liabilitas menggunakan tingkat diskonto terbaru.',
        series: leaseForecastSeries,
        summaryNarrative:
          leaseForecastSeries.length >= 2
            ? `Sesuai jadwal kontraktual, liabilitas sewa diproyeksikan turun dari ${formatCompactIDR(leaseForecastSeries[0].base)} menjadi ${formatCompactIDR(leaseForecastSeries[leaseForecastSeries.length - 1].base)}.`
            : 'Belum tersedia jadwal amortisasi multi-periode.',
      },
      prescriptive: {
        recommendations: [
          {
            id: 'rec-lease-liquidity',
            issue: currentLiabRatio > 35 ? 'Konsentrasi liabilitas sewa jangka pendek tinggi (>35%)' : 'Pemantauan jatuh tempo & pembaruan kontrak sewa PSAK 116',
            evidence: `Current Liability ${formatCompactIDR(kpis.currentLeaseLiability || 0)} (${currentLiabRatio}% dari total ${formatCompactIDR(kpis.totalLeaseLiability || 0)}).`,
            rootCause: 'Jadwal pembayaran termin sewa aktif memasuki fase amortisasi pokok puncak.',
            strategy: 'Sinkronisasi kas pembayaran sewa dengan tinjauan awal perpanjangan/penghentian kontrak.',
            actionSteps: [
              'Kunci jadwal kas bulanan untuk seluruh pembayaran sewa Current 12 bulan ke depan.',
              'Lakukan evaluasi pemanfaatan aset sewaan 90 hari sebelum kontrak berakhir.',
            ],
            priority: currentLiabRatio > 45 ? 'High' : 'Medium',
            timeline: 'Short-Term (1-3 Bulan)',
            proposedOwner: 'Usulan: Treasury & Procurement Manager',
            targetKpi: '100% ketepatan jadwal kas sewa & 0 denda keterlambatan',
            expectedImpact: 'Menjaga likuiditas operasional serta menghindari perpanjangan otomatis aset yang tidak produktif.',
            risk: 'Keterlambatan review kontrak menyebabkan perpanjangan sewa tidak ekonomis.',
            mitigation: 'Aktifkan pengingat otomatis 90 hari sebelum tanggal akhir kontrak.',
            status: 'Not Started',
            impactScore: 7,
            effortScore: 3,
          },
        ],
      },
    },
    driverTree: {
      root: { label: 'Lease Liability (PSAK 116)', valueText: formatCompactIDR(kpis.totalLeaseLiability || 0), role: 'Outcome KPI', impactNote: 'Total kewajiban sewa neraca' },
      children: [
        { label: 'Current Liability (<12m)', valueText: formatCompactIDR(kpis.currentLeaseLiability || 0), role: 'Leading Indicator', impactNote: 'Tekanan arus kas tahun berjalan' },
        { label: 'Non-Current Liability', valueText: formatCompactIDR(kpis.nonCurrentLeaseLiability || 0), role: 'Lagging Indicator', impactNote: 'Komitmen sewa jangka panjang' },
        { label: 'Active Contracts Count', valueText: `${kpis.activeLeasesCount || 0} kontrak`, role: 'Driver KPI', impactNote: 'Jumlah perjanjian aktif' },
      ],
      tradeOffNote: 'Memilih kontrak jangka panjang memperkecil angsuran bulanan, namun mengikat fleksibilitas kapasitas jika permintaan pasar menurun.',
    },
  };

  // 5. CAPEX UTILIZATION
  const overBudgetDepts = capexList.filter((c) => c.budget > 0 && c.actual + c.committed > c.budget * 0.9);
  const capexScenarioSeries: ScenarioSeriesPoint[] = capexList.slice(0, 8).map((c) => ({
    period: c.department.slice(0, 14),
    base: c.actual + c.committed,
    bull: c.budget,
    bear: Math.round((c.actual + c.committed) * 1.15),
  }));

  const capexProfile: KpiIntelligenceProfile = {
    id: 'capex_utilization',
    identity: {
      id: 'capex_utilization',
      name: 'CAPEX Budget Utilization & Commitment Ratio',
      category: 'Capital Allocation & Investment Control',
      objective: 'Mengukur disiplin realisasi belanja modal (Actual + Committed) terhadap pagu anggaran yang disetujui manajemen.',
      definition: 'Persentase realisasi aktual dan komitmen belanja modal (PO/CIP) terhadap total budget CAPEX tahun berjalan.',
      measuredObject: `${capexList.length} pos anggaran departemen/unit`,
      formula: '(SUM(actual_amount) / SUM(budget_amount)) * 100% | Exposure = (Actual + Committed) / Budget',
      unit: 'IDR & % Serapan',
      frequency: 'Mingguan / Bulanan per persetujuan CAPEX',
      dataSource: 'PostgreSQL · Tabel capex_budgets & fixed_asset_acquisitions',
      proposedOwner: 'Usulan: CFO / FP&A Capital Committee',
      period: 'FY 2026',
      targetOrBenchmark: `Budget disetujui: ${formatCompactIDR(capexBudget)} (Ambang waspada > 90%)`,
      direction: 'OPTIMAL_RANGE',
    },
    description: {
      whatIsMeasured: 'Tingkat penyerapan aktual maupun komitmen berjalan dibandingkan anggaran belanja modal yang dialokasikan per departemen.',
      whyImportant: 'Mencegah pembengkakan biaya proyek (cost overrun) sekaligus mendeteksi departemen yang mengalami keterlambatan eksekusi proyek modal.',
      howCalculated: 'Membandingkan actual_amount dan (actual + committed) terhadap budget_amount pada setiap departemen.',
      howToRead: 'Serapan 70–90% pada akhir tahun menandakan eksekusi sehat; di atas 95% menandakan risiko overrun anggaran; di bawah 30% menandakan bottleneck pengadaan.',
      relationToOtherKpis: 'Menjadi Leading Indicator atas penambahan Gross Acquisition Cost dan proyek Construction-in-Progress (CIP).',
      decisionsSupported: 'Realokasi anggaran antar departemen, pembekuan sementara PO non-esensial, dan percepatan kapitalisasi CIP.',
      limitations: 'Keterlambatan pencatatan komitmen PO dapat membuat sisa budget terlihat lebih longgar daripada realita lapangan.',
    },
    card: {
      label: 'CAPEX Utilization',
      actualFormatted: formatCompactIDR(capexActual),
      unit: 'IDR',
      comparisonLabel: `Budget ${formatCompactIDR(capexBudget)} · Comm ${capexTotalUsedPct}%`,
      varianceText: `${capexAbsorbPct}% Used`,
      status: capexTotalUsedPct > 90 ? 'PERHATIAN' : capexBudget === 0 ? 'NETRAL' : 'OPTIMAL',
      trendDirection: 'UP',
      sparkValues: capexList.map((c) => c.actual),
      sparkColor: '#22C55E',
      oneLineInsight:
        capexBudget === 0
          ? 'Belum ada pagu CAPEX tercatat pada entitas saat ini.'
          : overBudgetDepts.length > 0
            ? `Realisasi ${capexAbsorbPct}% (total komitmen ${capexTotalUsedPct}%); ${overBudgetDepts.length} departemen melampaui ambang batas 90%.`
            : `Realisasi CAPEX ${capexAbsorbPct}% dengan sisa pagu ${formatCompactIDR(kpis.remainingCapexBudget || 0)} masih terjaga.`,
    },
    confidence,
    levels: {
      descriptive: {
        headline: `Realisasi CAPEX aktual mencapai ${formatCompactIDR(capexActual)} (${capexAbsorbPct}% dari pagu ${formatCompactIDR(capexBudget)}).`,
        narrative: `Total belanja modal aktual sebesar ${formatIDR(capexActual)} ditambah komitmen berjalan ${formatCompactIDR(capexCommitted)} menghasilkan total eksposur ${capexTotalUsedPct}% terhadap anggaran tahun berjalan. Sisa anggaran sebelum komitmen tercatat sebesar ${formatCompactIDR(kpis.remainingCapexBudget || 0)}.`,
        metrics: [
          { label: 'CAPEX Actual', value: formatCompactIDR(capexActual) },
          { label: 'Committed PO', value: formatCompactIDR(capexCommitted) },
          { label: 'Approved Budget', value: formatCompactIDR(capexBudget) },
          { label: 'Total Exposure %', value: `${capexTotalUsedPct}%` },
        ],
      },
      diagnostic: {
        verifiedCauses: [
          overBudgetDepts.length > 0
            ? `${overBudgetDepts.length} departemen telah menggunakan > 90% anggaran (termasuk komitmen): ${overBudgetDepts.map((d) => d.department).join(', ')}.`
            : 'Seluruh departemen masih berada di bawah ambang batas 90% anggaran.',
        ],
        indicatedFactors: [
          (dataQuality.cipReadyCount || 0) > 0
            ? `Ada ${dataQuality.cipReadyCount} proyek CIP berstatus siap kapitalisasi yang menanti konversi menjadi aset tetap aktif.`
            : 'Pipeline CIP berjalan sesuai status progres proyek.',
        ],
        hypothesesToTest: ['Apakah tingginya eksposur komitmen di departemen tertentu disebabkan oleh kenaikan harga vendor atau percepatan jadwal proyek?'],
        paretoDrivers: [...capexList]
          .sort((a, b) => b.actual + b.committed - (a.actual + a.committed))
          .slice(0, 4)
          .map((c) => ({
            name: c.department,
            sharePct: pct(c.actual + c.committed, capexBudget),
            valueText: `${formatCompactIDR(c.actual + c.committed)} / ${formatCompactIDR(c.budget)}`,
          })),
      },
      impact: {
        directImpact: `Mengunci arus kas investasi sebesar ${formatCompactIDR(capexActual + capexCommitted)} dan menentukan sisa ruang fleksibilitas modal.`,
        indirectImpact: 'Overrun CAPEX tanpa pengendalian komitmen dapat mengurangi Free Cash Flow dan menunda proyek strategis prioritas.',
        dimensions: [
          { area: 'Cash Flow & Capital Discipline', effect: `Sisa pagu murni setelah komitmen tinggal ${formatCompactIDR(Math.max(0, capexBudget - capexActual - capexCommitted))}.` },
          { area: 'Asset Pipeline', effect: `Total spend CIP aktif saat ini ${formatCompactIDR(kpis.cipTotalSpend || 0)}.` },
        ],
      },
      predictive: {
        canForecast: capexScenarioSeries.length >= 1,
        method: 'Perbandingan Eksposur Aktual + Komitmen per Departemen terhadap Plafon Budget (Base vs Plafon vs Stress +15%)',
        horizonLabel: 'Cakupan Departemen FY 2026',
        assumptions: [
          'Base menampilkan posisi Actual + Committed aktual saat ini.',
          'Bull menunjukkan kepatuhan tepat pada garis Budget yang disetujui.',
          'Bear mensimulasikan eskalasi biaya proyek +15% apabila komitmen tidak dikunci.',
        ],
        limitations: ['Proyeksi mengasumsikan nilai budget tetap hingga ada revisi resmi (budget addendum).'],
        uncertaintyNote: 'Risiko pembengkakan biaya paling tinggi terjadi pada departemen yang eksposur komitmennya sudah melewati 90%.',
        series: capexScenarioSeries,
        summaryNarrative:
          capexTotalUsedPct > 90
            ? `Dengan eksposur komitmen ${capexTotalUsedPct}%, potensi pelampauan budget sangat sensitif terhadap klaim tambahan vendor.`
            : `Eksposur komitmen ${capexTotalUsedPct}% masih menyisakan ruang kendali sebelum mencapai batas pagu tahunan.`,
      },
      prescriptive: {
        recommendations: [
          {
            id: 'rec-capex-control',
            issue: overBudgetDepts.length > 0 ? `${overBudgetDepts.length} departemen mendekati/melewati 90% batas CAPEX` : 'Akselerasi kapitalisasi CIP & review serapan CAPEX',
            evidence: `Actual ${capexAbsorbPct}%, Actual+Committed ${capexTotalUsedPct}%, ${(dataQuality.cipReadyCount || 0)} CIP siap kapitalisasi.`,
            rootCause: 'Penumpukan PO komitmen atau tertundanya proses serah terima berita acara proyek (BAST).',
            strategy: 'Terapkan hard-stop budget check pada PO baru dan percepat kapitalisasi CIP yang sudah siap.',
            actionSteps: [
              'Aktifkan persetujuan berlapis CFO untuk departemen dengan serapan > 90%.',
              'Proses berita acara kapitalisasi untuk proyek CIP berstatus Ready to Capitalize agar mulai terdepresiasi akurat.',
            ],
            priority: overBudgetDepts.length > 0 ? 'Critical' : 'Medium',
            timeline: 'Immediate (0-30 Hari)',
            proposedOwner: 'Usulan: FP&A Lead & Procurement Control',
            targetKpi: '0 cost overrun tanpa addendum & 100% CIP selesai terkapitalisasi < 15 hari',
            expectedImpact: 'Menjaga Free Cash Flow sekaligus memastikan ketepatan awal pencatatan depresiasi.',
            risk: 'Penghentian PO mendadak dapat menghambat proyek operasional kritis.',
            mitigation: 'Kecualikan proyek pemeliharaan keselamatan kerja (HSE/Safety) melalui jalur persetujuan cepat.',
            status: 'Not Started',
            impactScore: 9,
            effortScore: 4,
          },
        ],
      },
    },
    driverTree: {
      root: { label: 'CAPEX Utilization', valueText: `${capexAbsorbPct}%`, role: 'Outcome KPI', impactNote: 'Serapan anggaran belanja modal' },
      children: [
        { label: 'Approved CAPEX Budget', valueText: formatCompactIDR(capexBudget), role: 'Driver KPI', impactNote: 'Plafon investasi yang disetujui' },
        { label: 'Actual Spend', valueText: formatCompactIDR(capexActual), role: 'Lagging Indicator', impactNote: 'Belanja terealisasi' },
        { label: 'Committed PO Pipeline', valueText: formatCompactIDR(capexCommitted), role: 'Leading Indicator', impactNote: 'Komitmen yang segera menjadi aktual' },
        { label: 'CIP Ready to Capitalize', valueText: `${dataQuality.cipReadyCount || 0} proyek`, role: 'Leading Indicator', impactNote: 'Proyek siap masuk daftar aset tetap' },
      ],
      tradeOffNote: 'Menahan eksekusi CAPEX memang menghemat kas tahun berjalan, namun berisiko memperpanjang pemakaian aset tua berbiaya perawatan tinggi.',
    },
  };

  // 6. OPS & QR VERIFICATION
  const opsProfile: KpiIntelligenceProfile = {
    id: 'ops_verification',
    identity: {
      id: 'ops_verification',
      name: 'Operational Control & QR Physical Verification Rate',
      category: 'Operational Risk, Maintenance & Asset Governance',
      objective: 'Mengukur kepatuhan keberadaan fisik aset melalui audit QR Code serta memantau dampak gangguan operasional (downtime & maintenance).',
      definition: 'Persentase hasil inspeksi fisik QR berstatus MATCHED dibanding total verifikasi fisik, dipasangkan dengan metrik biaya perawatan dan jam downtime.',
      measuredObject: `${totalVerif} catatan verifikasi QR & ${dataQuality.openMaintenanceCount || 0} work order terbuka`,
      formula: '(verified_matched_count / total_physical_verifications) * 100%',
      unit: '% Verified + IDR Maint + Jam Downtime',
      frequency: 'Berkelanjutan (Lapangan / Mobile QR Scan & Maintenance WO)',
      dataSource: 'PostgreSQL · physical_verifications & maintenance_work_orders',
      proposedOwner: 'Usulan: Head of Asset Operations & Internal Audit',
      period: 'Periode 2026-12',
      targetOrBenchmark: 'Target Tata Kelola: 100% QR Verified & 0 selisih fisik tanpa resolusi',
      direction: 'HIGHER_BETTER',
    },
    description: {
      whatIsMeasured: 'Keselarasan antara catatan buku akuntansi aset dan kondisi keberadaan riil di lapangan, sekaligus biaya serta waktu henti operasional.',
      whyImportant: 'Mendeteksi sejak dini risiko aset hilang ("ghost assets"), kerusakan berat, maupun pembengkakan biaya pemeliharaan korektif.',
      howCalculated: 'Membagi jumlah verifikasi QR berstatus MATCHED dengan total seluruh log verifikasi fisik dalam cakupan.',
      howToRead: 'Tingkat verifikasi < 95% atau adanya discrepancy mengindikasikan celah pengendalian internal; tingginya downtime menandakan penurunan reliabilitas peralatan.',
      relationToOtherKpis: 'Menjadi Leading Indicator atas keandalan Gross Cost, beban biaya operasional, serta potensi penghapusan aset (disposal/impairment).',
      decisionsSupported: 'Penjadwalan Preventive Maintenance, investigasi selisih audit fisik, dan penggantian unit bermasalah.',
      limitations: 'Hanya mencerminkan aset yang sudah masuk dalam siklus inspeksi/work order tercatat.',
    },
    card: {
      label: 'Ops & QR Verification',
      actualFormatted: totalVerif > 0 ? `${verifPct}% Verified` : 'No Audit Log',
      unit: '%',
      comparisonLabel: `Maint ${formatCompactIDR(scopedMetrics.maintCost)} · ${kpis.totalDowntimeHours || 0}h down`,
      varianceText: (kpis.discrepancyCount || 0) > 0 ? `${kpis.discrepancyCount} Alert` : totalVerif > 0 ? 'Nominal' : 'Pending',
      status: (kpis.discrepancyCount || 0) > 0 ? 'KRITIS' : totalVerif > 0 && verifPct >= 95 ? 'OPTIMAL' : 'PERHATIAN',
      trendDirection: (kpis.discrepancyCount || 0) > 0 ? 'DOWN' : 'UP',
      sparkValues: filteredAssets.slice(0, 12).map((a) => a.utilizationPct),
      sparkColor: (kpis.discrepancyCount || 0) > 0 ? '#F59E0B' : '#22C55E',
      oneLineInsight:
        (kpis.discrepancyCount || 0) > 0
          ? `Terdeteksi ${kpis.discrepancyCount} selisih audit QR dan ${kpis.totalDowntimeHours || 0} jam downtime operasional yang perlu investigasi.`
          : totalVerif > 0
            ? `${verifPct}% inspeksi QR cocok dengan catatan buku; ${dataQuality.openMaintenanceCount || 0} work order pemeliharaan masih berjalan.`
            : 'Belum terdapat catatan inspeksi QR fisik pada entitas terpilih.',
    },
    confidence,
    levels: {
      descriptive: {
        headline:
          totalVerif > 0
            ? `Tingkat kesesuaian audit QR berada pada ${verifPct}% (${kpis.verifiedCount || 0} cocok dari ${totalVerif} inspeksi) dengan ${kpis.discrepancyCount || 0} temuan selisih.`
            : `Belum ada catatan inspeksi QR pada cakupan ini; tercatat biaya pemeliharaan ${formatCompactIDR(scopedMetrics.maintCost)} dan ${kpis.totalDowntimeHours || 0} jam downtime.`,
        narrative: `Total biaya pemeliharaan pada cakupan terpilih tercatat ${formatIDR(scopedMetrics.maintCost)} (${maintToCostPct}% dari nilai perolehan) dengan akumulasi downtime ${kpis.totalDowntimeHours || 0} jam serta ${dataQuality.openMaintenanceCount || 0} work order yang belum selesai.`,
        metrics: [
          { label: 'QR Match Rate', value: totalVerif > 0 ? `${verifPct}%` : 'N/A' },
          { label: 'Temuan Selisih', value: `${kpis.discrepancyCount || 0} Kasus` },
          { label: 'Maintenance Spend', value: formatCompactIDR(scopedMetrics.maintCost) },
          { label: 'Total Downtime', value: `${kpis.totalDowntimeHours || 0} Jam` },
        ],
      },
      diagnostic: {
        verifiedCauses: [
          (kpis.discrepancyCount || 0) > 0
            ? `${kpis.discrepancyCount} catatan verifikasi QR berstatus mismatch/selisih lokasi atau kondisi.`
            : 'Tidak ditemukan selisih verifikasi pada log QR yang sudah dijalankan.',
          maintAssets.length > 0
            ? `${maintAssets.length} unit aset berstatus UNDER MAINTENANCE yang langsung mengurangi kapasitas produksi aktif.`
            : 'Tidak ada aset dalam status penghentian pemeliharaan saat ini.',
        ],
        indicatedFactors: [
          (kpis.totalDowntimeHours || 0) > 0
            ? `Akumulasi ${kpis.totalDowntimeHours} jam downtime mengindikasikan perlunya pergeseran porsi perbaikan dari reaktif menuju Preventive Maintenance.`
            : 'Reliabilitas operasional terjaga tanpa akumulasi downtime tinggi.',
        ],
        hypothesesToTest: ['Apakah selisih QR terjadi akibat perpindahan aset antar lokasi proyek yang belum dicatat dalam sistem transfer?'],
        paretoDrivers: [...filteredAssets]
          .sort((a, b) => b.maintenanceCost - a.maintenanceCost)
          .slice(0, 4)
          .map((a) => ({
            name: `${a.assetCode} · ${a.assetName.slice(0, 22)}`,
            sharePct: pct(a.maintenanceCost, scopedMetrics.maintCost),
            valueText: formatCompactIDR(a.maintenanceCost),
          })),
      },
      impact: {
        directImpact: `Biaya pemeliharaan ${formatCompactIDR(scopedMetrics.maintCost)} langsung menekan margin laba operasional periode berjalan.`,
        indirectImpact: 'Ghost asset atau keterlambatan pencatatan mutasi fisik berisiko menimbulkan temuan audit eksternal serta kesalahan perhitungan penyusutan.',
        dimensions: [
          { area: 'Audit & Compliance Risk', effect: `${kpis.discrepancyCount || 0} temuan selisih QR berpotensi menjadi catatan pengendalian internal.` },
          { area: 'Operational Availability', effect: `${kpis.totalDowntimeHours || 0} jam downtime mengurangi ketersediaan kapasitas produktif.` },
        ],
      },
      predictive: {
        canForecast: filteredAssets.length >= 2,
        method: 'Pemetaan Profil Utilisasi & Konsentrasi Biaya Pemeliharaan Aset Aktif (Base vs Target Preventive)',
        horizonLabel: `${Math.min(10, filteredAssets.length)} Aset Prioritas`,
        assumptions: [
          'Base merepresentasikan profil utilisasi aktual per aset di register.',
          'Bull memproyeksikan peningkatan utilisasi (+8 poin) setelah penyelesaian work order terbuka.',
          'Bear memproyeksikan penurunan utilisasi (-12 poin) jika unit dalam status Fair/Damaged mengalami kerusakan berulang.',
        ],
        limitations: ['Proyeksi utilisasi belum memperhitungkan musiman permintaan (seasonality) per industri.'],
        uncertaintyNote: 'Ketepatan prediksi perbaikan bergantung pada kedisiplinan input jam downtime di setiap work order.',
        series: filteredAssets.slice(0, 10).map((a) => ({
          period: a.assetCode,
          base: a.utilizationPct,
          bull: Math.min(100, Math.round((a.utilizationPct + 8) * 10) / 10),
          bear: Math.max(0, Math.round((a.utilizationPct - 12) * 10) / 10),
        })),
        summaryNarrative:
          (kpis.discrepancyCount || 0) > 0 || (dataQuality.openMaintenanceCount || 0) > 0
            ? `Tanpa penyelesaian ${dataQuality.openMaintenanceCount || 0} work order terbuka dan ${kpis.discrepancyCount || 0} temuan QR, risiko peningkatan downtime dan biaya korektif tetap tinggi.`
            : 'Profil risiko operasional terkendali; fokus berikutnya adalah menjaga siklus Preventive Maintenance berkala.',
      },
      prescriptive: {
        recommendations: [
          {
            id: 'rec-ops-qr-maint',
            issue:
              (kpis.discrepancyCount || 0) > 0
                ? `${kpis.discrepancyCount} temuan selisih audit QR & ${dataQuality.openMaintenanceCount || 0} work order terbuka`
                : 'Penguatan siklus Preventive Maintenance & 100% cakupan QR',
            evidence: `QR Verified ${verifPct}%, ${kpis.discrepancyCount || 0} selisih, biaya pemeliharaan ${formatCompactIDR(scopedMetrics.maintCost)}, downtime ${kpis.totalDowntimeHours || 0}h.`,
            rootCause: 'Mutasi aset lintas lokasi tanpa sinkronisasi sistem dan penanganan perbaikan yang masih bersifat korektif.',
            strategy: 'Rekonsiliasi temuan QR fisik dan konversi work order berulang ke jadwal Preventive Maintenance.',
            actionSteps: [
              'Tugaskan tim cabang memverifikasi ulang seluruh aset yang berstatus selisih dalam 14 hari.',
              'Tutup work order terbuka prioritas tinggi yang menopang kategori aset ber-Gross Cost terbesar.',
              'Wajibkan pemindaian QR sebelum perpindahan aset antar site/gudang.',
            ],
            priority: (kpis.discrepancyCount || 0) > 0 ? 'Critical' : 'High',
            timeline: 'Immediate (0-30 Hari)',
            proposedOwner: 'Usulan: Maintenance Supervisor & Site Asset Custodian',
            targetKpi: '100% QR Match & Penurunan Downtime 20% dalam 90 hari',
            expectedImpact: 'Menghilangkan temuan audit aset fisik serta meningkatkan jam operasi produktif.',
            risk: 'Penghentian sementara untuk preventive maintenance dapat mengganggu jadwal produksi harian.',
            mitigation: 'Jadwalkan inspeksi dan servis rutin pada jendela waktu off-shift.',
            status: 'Not Started',
            impactScore: 9,
            effortScore: 4,
          },
        ],
      },
    },
    driverTree: {
      root: { label: 'Ops & QR Governance', valueText: totalVerif > 0 ? `${verifPct}%` : 'Pending', role: 'Outcome KPI', impactNote: 'Keselarasan fisik & reliabilitas operasi' },
      children: [
        { label: 'QR Matched vs Discrepancy', valueText: `${kpis.verifiedCount || 0} / ${kpis.discrepancyCount || 0}`, role: 'Driver KPI', impactNote: 'Akurasi keberadaan aset fisik' },
        { label: 'Open Maintenance WO', valueText: `${dataQuality.openMaintenanceCount || 0} WO`, role: 'Leading Indicator', impactNote: 'Antrean perbaikan yang berpotensi menjadi downtime' },
        { label: 'Maintenance Cost', valueText: formatCompactIDR(scopedMetrics.maintCost), role: 'Lagging Indicator', impactNote: 'Biaya perawatan terealisasi' },
        { label: 'Downtime Hours', valueText: `${kpis.totalDowntimeHours || 0} jam`, role: 'Lagging Indicator', impactNote: 'Kapasitas waktu operasi yang hilang' },
      ],
      tradeOffNote: 'Mengurangi anggaran pemeliharaan preventif memberi penghematan biaya jangka pendek, namun hampir pasti meningkatkan downtime serta biaya perbaikan darurat di periode berikutnya.',
    },
  };

  return [grossProfile, psakProfile, carryingProfile, leaseProfile, capexProfile, opsProfile];
}

export function generateChartStoryInsights(
  summary: any,
  scopedMetrics: ScopedMetricsInput,
  filteredAssets: any[],
  horizonMonths: number
): Record<string, ChartStoryInsight> {
  const kpis = summary?.kpis || {};
  const analytics = summary?.analytics || {};
  const confidence = computeConfidence(summary, scopedMetrics.assetCount);
  const catList: any[] = [...(summary?.charts?.portfolioByCategory || [])].sort((a, b) => b.value - a.value);
  const topCat = catList[0];
  const topCatPct = pct(topCat?.value || 0, kpis.totalAcquisitionCost || scopedMetrics.grossCost);
  const entityList: any[] = [...(analytics.entityBreakdown || [])].sort((a, b) => b.grossCost - a.grossCost);
  const topEnt = entityList[0];
  const traj: any[] = (analytics.depreciationTrajectory || []).slice(0, horizonMonths);
  const leaseTimeline: any[] = (analytics.leaseTimeline || []).slice(0, horizonMonths);
  const nbvRetention = pct(scopedMetrics.psakNbv, scopedMetrics.grossCost);
  const spread = scopedMetrics.psakNbv - scopedMetrics.ifrsNbv;

  const lowUtilHighCost = filteredAssets.filter((a) => a.utilizationPct < 60 && a.acquisitionCost > 0);

  return {
    waterfall: {
      headline: `Nilai Bruto ${formatCompactIDR(scopedMetrics.grossCost)} Terserap Menjadi Carrying Value ${formatCompactIDR(scopedMetrics.psakNbv + (kpis.totalRouAsset || 0))} Setelah Depresiasi & ROU.`,
      keyFinding: `Akumulasi penyusutan mengurangi nilai historis sebesar ${formatCompactIDR(scopedMetrics.accumDepr)}, menyisakan PSAK NBV ${nbvRetention}% sebelum ditambah ROU Asset sebesar ${formatCompactIDR(kpis.totalRouAsset || 0)}.`,
      whatDrivesIt: 'Kombinasi umur pakai aset historis, penyesuaian impairment/revaluasi pada buku PSAK, serta nilai kapitalisasi kontrak sewa aktif (PSAK 116).',
      whyItMatters: 'Menunjukkan proporsi kekayaan modal bersih yang benar-benar tersisa untuk menghasilkan pendapatan masa depan.',
      whatHappensNext: 'Tanpa kapitalisasi aset baru, jembatan nilai buku akan bergeser turun sebesar beban penyusutan bulanan berjalan.',
      whatShouldBeDone: 'Pastikan proyek CIP siap pakai segera dikapitalisasi dan uji impairment dilakukan rutin pada unit berkondisi Fair/Damaged.',
      expectedOutcome: 'Laporan posisi keuangan mencerminkan nilai wajar ekonomi yang akurat tanpa kejutan write-off akhir tahun.',
      confidence: confidence.level,
    },
    portfolio: {
      headline: topCat
        ? `Kategori ${topCat.name} Menguasai ${topCatPct}% Total Modal Aset Perusahaan.`
        : 'Distribusi Kategori Aset Belum Terkonsentrasi.',
      keyFinding: topCat
        ? `Dari ${catList.length} kategori aktif, ${topCat.name} menyerap ${formatCompactIDR(topCat.value)} dari total perolehan bruto.`
        : 'Belum ada kategori aset dengan nilai perolehan tercatat.',
      whatDrivesIt: 'Karakteristik intensitas modal industri inti yang menuntut porsi belanja terbesar pada aset operasi utama.',
      whyItMatters: 'Konsentrasi tinggi membuat kinerja keuangan sangat sensitif terhadap utilisasi dan risiko kerusakan kategori dominan tersebut.',
      whatHappensNext: 'Klik segmen kategori pada grafik untuk melakukan cross-filtering guna memeriksa utilisasi dan umur sisa unit di kategori ini.',
      whatShouldBeDone: 'Prioritaskan jadwal Preventive Maintenance dan pemantauan efisiensi energi/jam kerja pada kategori dominan.',
      expectedOutcome: 'Optimalisasi produktivitas modal dan penekanan risiko downtime pada aset penghasil nilai tertinggi.',
      confidence: confidence.level,
    },
    trajectory: {
      headline:
        Math.abs(spread) > 1
          ? `Terdapat Deviasi Nilai Buku PSAK vs IFRS Sebesar ${formatCompactIDR(spread)} Pada Horizon ${horizonMonths} Bulan.`
          : `Lintasan Depresiasi Triple-Book Berjalan Selaras Dalam Horizon ${horizonMonths} Bulan.`,
      keyFinding:
        traj.length >= 2
          ? `Proyeksi NBV PSAK bergerak dari ${formatCompactIDR(traj[0].psakNbv)} menuju ${formatCompactIDR(traj[traj.length - 1].psakNbv)} dengan beban rutin ${formatCompactIDR(traj[0].psakDepr)}/bulan.`
          : 'Data lintasan periode belum mencukupi.',
      whatDrivesIt: 'Perbedaan kebijakan umur manfaat dan nilai residu antara standar lokal (PSAK 16), global (IFRS), serta kelompok tarif pajak (Fiskal).',
      whyItMatters: 'Deviasi antara buku komersial dan fiskal menentukan perhitungan pajak tangguhan perusahaan.',
      whatHappensNext: 'Beban penyusutan cenderung menurun pada aset bersaldo menurun dan akan melonjak ketika aset CIP baru aktif.',
      whatShouldBeDone: 'Gunakan grafik rekonsiliasi ini sebagai basis penyusunan anggaran P&L penyusutan serta estimasi pajak tangguhan.',
      expectedOutcome: 'Akurasi proyeksi laba bersih dan kepatuhan pelaporan multi-standar.',
      confidence: confidence.level,
    },
    entity: {
      headline: topEnt
        ? `Entitas ${topEnt.companyCode} Menampung Konsentrasi Aset & Eksposur Modal Terbesar Grup.`
        : 'Perbandingan Eksposur Antar Entitas.',
      keyFinding: topEnt
        ? `${topEnt.companyName} mengelola ${topEnt.assetCount} aset dengan Gross Cost ${formatCompactIDR(topEnt.grossCost)} dan liabilitas sewa ${formatCompactIDR(topEnt.leaseLiability)}.`
        : 'Menampilkan entitas tunggal aktif.',
      whatDrivesIt: 'Struktur kepemilikan aset operasional pada masing-masing anak perusahaan.',
      whyItMatters: 'Membantu holding memantau entitas mana yang membutuhkan alokasi CAPEX baru atau memiliki kapasitas aset berlebih untuk di-transfer.',
      whatHappensNext: 'Klik batang entitas untuk memfilter seluruh KPI serta daftar aset spesifik anak perusahaan tersebut.',
      whatShouldBeDone: 'Evaluasi efisiensi pengembalian modal (NBV vs Maintenance) pada anak usaha dengan eksposur terbesar.',
      expectedOutcome: 'Alokasi kapital antar entitas grup menjadi lebih merata dan tepat sasaran.',
      confidence: confidence.level,
    },
    riskBubble: {
      headline:
        lowUtilHighCost.length > 0
          ? `Teridentifikasi ${lowUtilHighCost.length} Aset Berutilisasi Rendah (<60%) yang Perlu Evaluasi Produktivitas.`
          : 'Sebagian Besar Modal Aset Beroperasi pada Kuadran Utilisasi Sehat.',
      keyFinding: `Rata-rata utilisasi seluruh ${filteredAssets.length} aset terfilter adalah ${scopedMetrics.avgUtilizationPct}% dengan rata-rata sisa umur ${scopedMetrics.avgRemainingLifePct}%.`,
      whatDrivesIt: 'Kombinasi jadwal pemeliharaan, ketersediaan beban kerja proyek, dan usia ekonomis unit.',
      whyItMatters: 'Aset bernilai besar (gelembung besar) yang berada di kuadran kiri bawah (utilisasi rendah & umur menipis) merupakan prioritas pelepasan atau peremajaan.',
      whatHappensNext: 'Klik gelembung aset untuk langsung menampilkan rincian aset tersebut di tabel analitis di bawah.',
      whatShouldBeDone: 'Susun rencana realokasi untuk aset berumur muda namun utilisasi rendah, dan rencana penggantian untuk aset tua.',
      expectedOutcome: 'Peningkatan produktivitas aset serta pengurangan beban pemeliharaan aset tidak efisien.',
      confidence: confidence.level,
    },
    leaseCombo: {
      headline:
        leaseTimeline.length > 0
          ? `Arus Pembayaran Sewa Kontraktual Menurunkan Liabilitas Secara Progresif Dalam ${leaseTimeline.length} Periode.`
          : 'Belum Terdapat Jadwal Amortisasi Sewa Aktif.',
      keyFinding:
        leaseTimeline.length > 0
          ? `Saldo liabilitas awal periode ${formatCompactIDR(leaseTimeline[0].closingLiability)} berkurang menjadi ${formatCompactIDR(leaseTimeline[leaseTimeline.length - 1].closingLiability)} seiring pelunasan pokok.`
          : 'Kontrak sewa aktif belum menghasilkan jadwal amortisasi.',
      whatDrivesIt: 'Komposisi pembayaran angsuran sewa yang terbagi menjadi beban bunga efektif (menurun seiring waktu) dan reduksi pokok liabilitas (meningkat).',
      whyItMatters: 'Memastikan arus kas pembiayaan terpenuhi sekaligus memantau konvergensi antara ROU Asset dan Lease Liability.',
      whatHappensNext: 'Perhatikan periode dimana ROU Asset menyusut lebih cepat dibanding pelunasan liabilitas.',
      whatShouldBeDone: 'Validasi seluruh kontrak sewa yang memasuki tahun terakhir masa sewa.',
      expectedOutcome: 'Kepatuhan PSAK 116 penuh tanpa koreksi audit.',
      confidence: confidence.level,
    },
  };
}

export function generateExecutiveDecisionBrief(
  summary: any,
  scopedMetrics: ScopedMetricsInput,
  profiles: KpiIntelligenceProfile[],
  filteredAssets: any[]
): ExecutiveDecisionBrief {
  const kpis = summary?.kpis || {};
  const dataQuality = summary?.analytics?.dataQuality || {};
  const confidence = computeConfidence(summary, scopedMetrics.assetCount);

  const nbvRetention = pct(scopedMetrics.psakNbv, scopedMetrics.grossCost);
  const capexBudget = kpis.totalCapexBudget || 0;
  const capexExposurePct = pct((kpis.totalCapexActual || 0) + (kpis.totalCapexCommitted || 0), capexBudget);
  const totalVerif = (kpis.verifiedCount || 0) + (kpis.discrepancyCount || 0);
  const verifPct = pct(kpis.verifiedCount || 0, totalVerif);
  const idleCount = filteredAssets.filter((a) => a.status === 'IDLE').length;
  const damagedCount = filteredAssets.filter((a) => a.condition === 'DAMAGED').length;

  const allRecommendations = profiles.flatMap((p) => p.levels.prescriptive.recommendations);

  // Deduplicate & sort by impactScore desc, effortScore asc
  const sortedRecs = [...allRecommendations].sort((a, b) => {
    const prioWeight = { Critical: 4, High: 3, Medium: 2, Low: 1 };
    if (prioWeight[b.priority] !== prioWeight[a.priority]) {
      return prioWeight[b.priority] - prioWeight[a.priority];
    }
    return b.impactScore - a.impactScore || a.effortScore - b.effortScore;
  });

  const positiveDrivers: string[] = [];
  if (scopedMetrics.avgUtilizationPct >= 70) {
    positiveDrivers.push(`Rata-rata utilisasi armada aset tercatat solid di ${scopedMetrics.avgUtilizationPct}% (${scopedMetrics.activeCount} unit aktif beroperasi).`);
  }
  if ((dataQuality.unbalancedJournalsCount || 0) === 0 && (dataQuality.totalJournals || 0) > 0) {
    positiveDrivers.push(`Integritas pembukuan General Ledger terjaga 100% seimbang di seluruh ${dataQuality.totalJournals} entri jurnal.`);
  }
  if (totalVerif > 0 && verifPct >= 90) {
    positiveDrivers.push(`Kepatuhan verifikasi fisik QR mencapai ${verifPct}% (${kpis.verifiedCount} unit cocok dengan buku).`);
  }
  if (positiveDrivers.length === 0) {
    positiveDrivers.push(`Struktur pencatatan triple-book (PSAK, IFRS, Fiskal) beroperasi aktif pada ${scopedMetrics.assetCount} unit aset tetap.`);
  }

  const negativeDrivers: string[] = [];
  if ((kpis.discrepancyCount || 0) > 0) {
    negativeDrivers.push(`Terdapat ${kpis.discrepancyCount} temuan selisih audit QR fisik yang memerlukan rekonsiliasi lapangan.`);
  }
  if (idleCount > 0) {
    negativeDrivers.push(`${idleCount} unit aset berstatus IDLE menahan kapasitas modal tanpa kontribusi output produktif.`);
  }
  if (capexExposurePct > 90) {
    negativeDrivers.push(`Eksposur CAPEX (Actual + Committed) mencapai ${capexExposurePct}% dari pagu anggaran yang disetujui.`);
  }
  if ((kpis.totalDowntimeHours || 0) > 0) {
    negativeDrivers.push(`Akumulasi downtime operasional tercatat ${kpis.totalDowntimeHours} jam dengan biaya perawatan ${formatCompactIDR(scopedMetrics.maintCost)}.`);
  }
  if (negativeDrivers.length === 0) {
    negativeDrivers.push('Tidak terdeteksi anomali operasional signifikan pada cakupan filter saat ini; risiko utama berada pada penuaan alami nilai buku.');
  }

  const criticalIssues: string[] = [];
  if ((kpis.discrepancyCount || 0) > 0) {
    criticalIssues.push(`${kpis.discrepancyCount} aset mengalami ketidaksesuaian verifikasi fisik QR (risiko ghost asset).`);
  }
  if (damagedCount > 0) {
    criticalIssues.push(`${damagedCount} aset dalam kondisi DAMAGED yang berpotensi memicu beban penurunan nilai (PSAK 48).`);
  }
  if (capexExposurePct > 90) {
    criticalIssues.push(`Serapan & komitmen CAPEX sudah menyentuh ${capexExposurePct}%, menyisakan ruang anggaran sangat tipis.`);
  }
  if (criticalIssues.length === 0) {
    criticalIssues.push('Tidak ada isu kritis berstatus darurat; fokus pengawasan tertuju pada eksekusi kapitalisasi CIP dan peremajaan jangka menengah.');
  }

  const strategicOpportunities: string[] = [];
  if ((dataQuality.cipReadyCount || 0) > 0) {
    strategicOpportunities.push(`${dataQuality.cipReadyCount} proyek Construction-in-Progress (CIP) berstatus siap kapitalisasi untuk segera menghasilkan nilai operasional.`);
  }
  if (idleCount > 0) {
    strategicOpportunities.push(`Realokasi atau pelepasan ${idleCount} aset IDLE berpotensi menghemat pengajuan CAPEX baru dan menambah likuiditas kas.`);
  }
  strategicOpportunities.push('Optimalisasi perbandingan skema Buy vs Lease berbasis data PSAK 116 untuk pengadaan kapasitas ekspansi berikutnya.');

  return {
    confidence,
    overallPerformance: `Portofolio mengelola ${scopedMetrics.assetCount} aset tetap dengan nilai perolehan bruto ${formatCompactIDR(scopedMetrics.grossCost)} dan total carrying value gabungan (Fixed + ROU) sebesar ${formatCompactIDR(scopedMetrics.psakNbv + (kpis.totalRouAsset || 0))}.`,
    whatIsHappening: `Basis aset tetap menyisakan ${nbvRetention}% Net Book Value pada buku PSAK (${formatCompactIDR(scopedMetrics.psakNbv)}) dengan rata-rata utilisasi operasional ${scopedMetrics.avgUtilizationPct}%. Di sisi kewajiban, perusahaan memikul liabilitas sewa PSAK 116 sebesar ${formatCompactIDR(kpis.totalLeaseLiability || 0)} serta telah menyerap ${capexExposurePct}% anggaran CAPEX (termasuk komitmen PO).`,
    whyIsItHappening: `Kondisi tersebut digerakkan oleh beban penyusutan rutin ${formatCompactIDR(scopedMetrics.monthlyDepr)}/bulan, konsentrasi aset pada kategori utama, ${idleCount} unit IDLE, serta ${dataQuality.openMaintenanceCount || 0} work order pemeliharaan yang masih terbuka.`,
    whatIsAtStake: `Jika aset IDLE, selisih verifikasi fisik (${kpis.discrepancyCount || 0} unit), dan keterbatasan sisa anggaran CAPEX tidak segera ditangani, perusahaan menghadapi risiko pemborosan modal, potensi temuan audit PSAK 16/48/116, serta penurunan produktivitas akibat ${kpis.totalDowntimeHours || 0} jam downtime.`,
    whatShouldManagementDo: `Prioritaskan penyelesaian selisih audit QR dalam 14 hari, kunci pengendalian komitmen PO pada departemen dengan serapan > 90%, percepat kapitalisasi ${dataQuality.cipReadyCount || 0} proyek CIP siap pakai, dan realokasikan unit IDLE sebelum menyetujui belanja modal baru.`,
    positiveDrivers,
    negativeDrivers,
    criticalIssues,
    strategicOpportunities,
    riskOutlook:
      (kpis.discrepancyCount || 0) > 0 || damagedCount > 0 || capexExposurePct > 90
        ? 'MENINGKAT — Terdapat sinyal tekanan pada tata kelola fisik, kondisi unit rusak, atau keterbatasan pagu CAPEX.'
        : 'TERKENDALI — Risiko pembukuan dan operasional berada dalam koridor normal selama jadwal perawatan rutin terjaga.',
    forecastSummary: `Berdasarkan lintasan buku aktif tanpa ekspansi baru, PSAK NBV mengalami run-off alami sesuai jadwal depresiasi sementara liabilitas sewa menyusut progresif mengikuti jadwal amortisasi kontraktual PSAK 116.`,
    topRecommendations: sortedRecs.slice(0, 3),
    allRecommendations: sortedRecs,
  };
}
