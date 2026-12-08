import { eq, inArray, like } from 'drizzle-orm';
import { db } from '../db/index.ts';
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
  physicalVerifications,
} from '../db/schema.ts';
import {
  calculateDisposal,
  calculateImpairment,
  calculateLeaseMeasurement,
  calculatePeriodDepreciation,
  round2,
} from './accounting-engine.ts';
import { postBalancedJournalEvent } from './journal-engine.ts';

export type IndustryCode =
  | 'MINING'
  | 'AVIATION'
  | 'HEALTHCARE'
  | 'TELECOM'
  | 'AGRI_PALM'
  | 'RENEWABLE';

export type SimulationScaleMode = 'STANDARD' | 'ENTERPRISE_SCALE';

export interface IndustryCatalogItem {
  code: IndustryCode;
  shortPrefix: string;
  name: string;
  sectorLabel: string;
  holdingName: string;
  subsidiaries: { codeSuffix: string; name: string; focus: string; capThreshold: number }[];
  headlineDescription: string;
  assetHighlights: string[];
  leaseHighlights: string[];
  accountingFocus: string;
  estimatedPortfolioIdr: number;
  baseRecordProfile: {
    assets: number;
    components: number;
    leases: number;
    cipProjects: number;
  };
}

interface SimCategorySeed {
  code: string;
  name: string;
  defaultUsefulLifeMonths: number;
  defaultMethod: string;
  defaultResidualPct: string;
  glAssetAccount: string;
  glAccumDeprAccount: string;
  glDeprExpenseAccount: string;
}

interface SimComponentSeed {
  suffix: string;
  name: string;
  costSharePct: number;
  residualSharePct: number;
  usefulLifeMonths: number;
}

interface SimAssetSeed {
  targetEntityIndex: number; // 0 = holding, 1 = sub1, 2 = sub2
  categoryCode: string;
  codeSuffix: string;
  name: string;
  description: string;
  branch: string;
  department: string;
  costCenter: string;
  profitCenter: string;
  location: string;
  custodian: string;
  manufacturer: string;
  brand: string;
  model: string;
  acquisitionDate: string;
  acquisitionCost: number;
  residualPct: number;
  usefulLifeMonths: number;
  ifrsUsefulLifeMonths?: number;
  fiscalUsefulLifeMonths?: number;
  method: string;
  monthsElapsed: number;
  status?: string;
  condition?: string;
  utilizationPct: number;
  vendorName: string;
  components?: SimComponentSeed[];
  hasInsurance?: { provider: string; premiumRate: number };
  isImpaired?: { fairValueRatio: number; cgu: string };
  isRevalued?: { upliftRatio: number; valuer: string };
  isDisposed?: { disposalType: 'SALE' | 'RETIREMENT' | 'SCRAPPING'; proceedsRatio: number };
  maintenance?: {
    type: 'PREVENTIVE' | 'CORRECTIVE' | 'PREDICTIVE';
    description: string;
    partsCost: number;
    laborCost: number;
    downtimeHours: number;
    status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED';
  };
  verification?: {
    actualLocationOverride?: string;
    condition: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'DAMAGED';
    discrepancyStatus: 'MATCHED' | 'LOCATION_DISCREPANCY' | 'CONDITION_ALERT';
  };
  transfer?: {
    type: 'INTERDEPARTMENT' | 'INTERBRANCH';
    toBranch: string;
    toDepartment: string;
    toCustodian: string;
    date: string;
  };
}

interface SimLeaseSeed {
  targetEntityIndex: number;
  suffix: string;
  title: string;
  lessorName: string;
  assetDescription: string;
  commencementDate: string;
  endDate: string;
  leaseTermMonths: number;
  paymentAmount: number;
  paymentFrequency: 'ANNUAL' | 'QUARTERLY' | 'MONTHLY';
  paymentTiming: 'END' | 'BEGINNING';
  discountRateAnnualPct: number;
  initialDirectCosts?: number;
  restorationObligation?: number;
  paidPeriods: number;
  renewalOptionNotes: string;
}

interface SimCipSeed {
  targetEntityIndex: number;
  suffix: string;
  projectName: string;
  categoryCode: string;
  budgetAmount: number;
  materialCost: number;
  laborCost: number;
  contractorCost: number;
  overheadCost: number;
  progressPct: number;
  status: 'IN_PROGRESS' | 'READY_TO_CAPITALIZE';
}

interface SimAcquisitionSeed {
  targetEntityIndex: number;
  suffix: string;
  assetName: string;
  categoryCode: string;
  vendorName: string;
  purchasePrice: number;
  freightCost: number;
  installationCost: number;
  professionalFees: number;
  testingCosts: number;
  sitePrepCosts: number;
  assessmentResult: 'CAPITALIZE' | 'PENDING';
  status: 'APPROVED' | 'DRAFT';
}

interface SimCapexSeed {
  targetEntityIndex: number;
  department: string;
  categoryName: string;
  budgetAmount: number;
  committedAmount: number;
  actualAmount: number;
}

interface IndustryBlueprint extends IndustryCatalogItem {
  departments: { code: string; name: string; costCenter: string; profitCenter: string; branch: string; location: string }[];
  categories: SimCategorySeed[];
  assets: SimAssetSeed[];
  leases: SimLeaseSeed[];
  cips: SimCipSeed[];
  acquisitions: SimAcquisitionSeed[];
  capex: SimCapexSeed[];
  aiInsight: {
    title: string;
    whatSummary: string;
    soWhatImpact: string;
    whyCause: string;
    nowWhatAction: string;
  };
}

const INDUSTRY_BLUEPRINTS: Record<IndustryCode, IndustryBlueprint> = {
  MINING: {
    code: 'MINING',
    shortPrefix: 'MNG',
    name: 'Pertambangan & Smelter Mineral',
    sectorLabel: 'Open-Pit Coal, Nickel Ore & Smelting',
    holdingName: 'PT Bara Energi Khatulistiwa Tbk',
    subsidiaries: [
      {
        codeSuffix: 'PIT',
        name: 'PT Khatulistiwa Tambang Terbuka',
        focus: 'Open-pit overburden & haulage fleet Kalimantan Timur',
        capThreshold: 15_000_000,
      },
      {
        codeSuffix: 'SML',
        name: 'PT Nikel Smelter Nusantara',
        focus: 'Rotary kiln processing & barge jetty terminal Sulawesi',
        capThreshold: 25_000_000,
      },
    ],
    headlineDescription:
      'Simulasi lengkap pertambangan terbuka dan smelter nikel: armada dump truck komponen, dragline berbasis unit produksi (tonase ore), fasilitas rotary kiln, sewa alat berat PSAK 116, impairment CGU tambang, hingga revaluasi terminal jetty.',
    assetHighlights: [
      'Komatsu HD785-7 Haul Truck (Component Accounting)',
      'Liebherr R9800 Mining Excavator (Units of Production)',
      'Nickel Smelter Rotary Kiln Line 1 (4 Komponen Independen)',
      'Crushing & Washing Plant + Jetty Conveyor Terminal',
    ],
    leaseHighlights: [
      'Master Fleet Lease Excavator & Articulated Hauler (Monthly)',
      'Coal Barge & Tugboat Charter Agreement (Quarterly)',
    ],
    accountingFocus: 'Units of Production (UOP) · Component Overhaul · PSAK 48 CGU Impairment · PSAK 116 Heavy Fleet',
    estimatedPortfolioIdr: 175_600_000_000,
    baseRecordProfile: { assets: 8, components: 8, leases: 2, cipProjects: 2 },
    departments: [
      { code: 'PIT', name: 'Pit Extraction Ops', costCenter: 'CC-M10', profitCenter: 'PC-M01', branch: 'Sangatta Pit Site', location: 'Pit East Block B' },
      { code: 'PLT', name: 'Smelter & Processing', costCenter: 'CC-M20', profitCenter: 'PC-M02', branch: 'Morowali Smelter', location: 'Kiln Plant Line 1' },
      { code: 'JET', name: 'Jetty & Barging', costCenter: 'CC-M30', profitCenter: 'PC-M03', branch: 'Terminal Tanjung Bara', location: 'Jetty Conveyor Pier 2' },
    ],
    categories: [
      { code: 'HAUL', name: 'Heavy Mining Fleet', defaultUsefulLifeMonths: 96, defaultMethod: 'UNITS_OF_PRODUCTION', defaultResidualPct: '15.0000', glAssetAccount: '1520-Mining Fleet', glAccumDeprAccount: '1592-Accum Depr Fleet', glDeprExpenseAccount: '6120-Mining Depr Expense' },
      { code: 'SMEL', name: 'Smelter & Crushing Plant', defaultUsefulLifeMonths: 180, defaultMethod: 'COMPONENT_BASED', defaultResidualPct: '10.0000', glAssetAccount: '1530-Smelter Plant', glAccumDeprAccount: '1593-Accum Depr Plant', glDeprExpenseAccount: '6130-Plant Depr Expense' },
      { code: 'DRIL', name: 'Drilling & Exploration Rigs', defaultUsefulLifeMonths: 72, defaultMethod: 'DOUBLE_DECLINING', defaultResidualPct: '10.0000', glAssetAccount: '1540-Drilling Equipment', glAccumDeprAccount: '1594-Accum Depr Drilling', glDeprExpenseAccount: '6140-Exploration Depr' },
      { code: 'PORT', name: 'Jetty & Conveyor Infrastructure', defaultUsefulLifeMonths: 180, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '5.0000', glAssetAccount: '1510-Port Infrastructure', glAccumDeprAccount: '1591-Accum Depr Infra', glDeprExpenseAccount: '6110-Infra Depr Expense' },
    ],
    assets: [
      {
        targetEntityIndex: 1,
        categoryCode: 'HAUL',
        codeSuffix: 'HD785-01',
        name: 'Off-Highway Dump Truck Komatsu HD785-7 (#01)',
        description: '91-ton rigid mining dump truck with engine & hydraulic overhaul components',
        branch: 'Sangatta Pit Site',
        department: 'Pit Extraction Ops',
        costCenter: 'CC-M10',
        profitCenter: 'PC-M01',
        location: 'Pit East Block B - Haul Road 4',
        custodian: 'Wahyu Pratama (Pit Fleet Supt)',
        manufacturer: 'Komatsu',
        brand: 'Komatsu',
        model: 'HD785-7',
        acquisitionDate: '2025-07-01',
        acquisitionCost: 14_500_000_000,
        residualPct: 0.15,
        usefulLifeMonths: 96,
        ifrsUsefulLifeMonths: 108,
        fiscalUsefulLifeMonths: 96,
        method: 'COMPONENT_BASED',
        monthsElapsed: 17,
        utilizationPct: 92.4,
        vendorName: 'PT United Tractors Tbk',
        components: [
          { suffix: 'ENG', name: 'Cummins QSK60 Diesel Engine', costSharePct: 0.35, residualSharePct: 0.1, usefulLifeMonths: 48 },
          { suffix: 'HYD', name: 'Hydraulic Hoist & Suspension Cylinders', costSharePct: 0.2, residualSharePct: 0.05, usefulLifeMonths: 60 },
          { suffix: 'BDY', name: 'Reinforced Frame & Dump Vessel', costSharePct: 0.3, residualSharePct: 0.2, usefulLifeMonths: 120 },
          { suffix: 'TRN', name: 'Torque Converter & Final Drive', costSharePct: 0.15, residualSharePct: 0.1, usefulLifeMonths: 72 },
        ],
        hasInsurance: { provider: 'Asuransi Astra Mining All-Risk', premiumRate: 0.014 },
        maintenance: {
          type: 'PREVENTIVE',
          description: '10,000-hour scheduled engine oil analysis & transmission overhaul',
          partsCost: 185_000_000,
          laborCost: 42_000_000,
          downtimeHours: 18,
          status: 'COMPLETED',
        },
        verification: { condition: 'GOOD', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'HAUL',
        codeSuffix: 'EX9800-01',
        name: 'Ultra-Class Mining Excavator Liebherr R9800',
        description: '800-ton hydraulic mining shovel depreciated by overburden BCM production',
        branch: 'Sangatta Pit Site',
        department: 'Pit Extraction Ops',
        costCenter: 'CC-M10',
        profitCenter: 'PC-M01',
        location: 'Pit Seam-A Bench 12',
        custodian: 'Arif Kurniawan',
        manufacturer: 'Liebherr',
        brand: 'Liebherr',
        model: 'R9800 Backhoe',
        acquisitionDate: '2025-03-01',
        acquisitionCost: 38_000_000_000,
        residualPct: 0.15,
        usefulLifeMonths: 120,
        ifrsUsefulLifeMonths: 144,
        fiscalUsefulLifeMonths: 96,
        method: 'UNITS_OF_PRODUCTION',
        monthsElapsed: 21,
        status: 'UNDER_MAINTENANCE',
        utilizationPct: 76.5,
        vendorName: 'PT Liebherr Indonesia Perkasa',
        hasInsurance: { provider: 'Tugu Pratama Mining Risk', premiumRate: 0.015 },
        maintenance: {
          type: 'CORRECTIVE',
          description: 'Main boom hydraulic cylinder seal & swing bearing replacement',
          partsCost: 420_000_000,
          laborCost: 95_000_000,
          downtimeHours: 46,
          status: 'IN_PROGRESS',
        },
        verification: {
          actualLocationOverride: 'Pit Workshop Bay 02 (Heavy Repair)',
          condition: 'FAIR',
          discrepancyStatus: 'LOCATION_DISCREPANCY',
        },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'DRIL',
        codeSuffix: 'RIG412-01',
        name: 'Rotary Blasthole Drill Rig Sandvik DR412i',
        description: 'Automated blasthole drilling rig assigned to Seam-B expansion',
        branch: 'Sangatta Pit Site',
        department: 'Pit Extraction Ops',
        costCenter: 'CC-M10',
        profitCenter: 'PC-M01',
        location: 'Pit Seam-B West',
        custodian: 'Dedi Gunawan',
        manufacturer: 'Sandvik',
        brand: 'Sandvik',
        model: 'DR412i',
        acquisitionDate: '2025-10-01',
        acquisitionCost: 9_200_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 72,
        ifrsUsefulLifeMonths: 84,
        fiscalUsefulLifeMonths: 48,
        method: 'DOUBLE_DECLINING',
        monthsElapsed: 14,
        utilizationPct: 68.0,
        vendorName: 'PT Sandvik Mining Indonesia',
        isImpaired: { fairValueRatio: 0.82, cgu: 'CGU Seam-B Coal Stripping Block' },
        transfer: {
          type: 'INTERBRANCH',
          toBranch: 'Sangatta Pit Site',
          toDepartment: 'Pit Extraction Ops',
          toCustodian: 'Dedi Gunawan',
          date: '2026-09-15',
        },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'SMEL',
        codeSuffix: 'KILN-01',
        name: 'RKEF Nickel Smelter Rotary Kiln Line #1',
        description: 'High-temperature rotary reduction kiln with componentized refractory lining',
        branch: 'Morowali Smelter',
        department: 'Smelter & Processing',
        costCenter: 'CC-M20',
        profitCenter: 'PC-M02',
        location: 'Smelter Complex Hall 1',
        custodian: 'Ir. Bambang Sutrisno',
        manufacturer: 'FLSmidth',
        brand: 'FLSmidth',
        model: 'RKEF-45MW',
        acquisitionDate: '2024-06-01',
        acquisitionCost: 62_000_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 180,
        ifrsUsefulLifeMonths: 240,
        fiscalUsefulLifeMonths: 192,
        method: 'COMPONENT_BASED',
        monthsElapsed: 30,
        utilizationPct: 95.8,
        vendorName: 'FLSmidth A/S Consortium',
        components: [
          { suffix: 'REF', name: 'Magnesia-Chrome Refractory Lining', costSharePct: 0.18, residualSharePct: 0.0, usefulLifeMonths: 36 },
          { suffix: 'SHL', name: 'Alloy Steel Kiln Shell & Girth Gear', costSharePct: 0.42, residualSharePct: 0.12, usefulLifeMonths: 240 },
          { suffix: 'WHB', name: 'Waste Heat Recovery Boiler', costSharePct: 0.22, residualSharePct: 0.08, usefulLifeMonths: 144 },
          { suffix: 'BAG', name: 'Off-Gas Scrubber & Baghouse Filter', costSharePct: 0.18, residualSharePct: 0.05, usefulLifeMonths: 96 },
        ],
        hasInsurance: { provider: 'Zurich Industrial Property All-Risk', premiumRate: 0.012 },
        verification: { condition: 'EXCELLENT', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'SMEL',
        codeSuffix: 'CRUSH-01',
        name: 'Coal Crushing & Dense Media Washing Plant',
        description: '1,200 TPH primary & secondary coal beneficiation plant',
        branch: 'Morowali Smelter',
        department: 'Smelter & Processing',
        costCenter: 'CC-M20',
        profitCenter: 'PC-M02',
        location: 'Preparation Plant Zone C',
        custodian: 'Rendra Wijaya',
        manufacturer: 'Metso Outotec',
        brand: 'Metso',
        model: 'Nordberg C160',
        acquisitionDate: '2025-01-01',
        acquisitionCost: 24_500_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 120,
        ifrsUsefulLifeMonths: 144,
        fiscalUsefulLifeMonths: 96,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 23,
        utilizationPct: 89.0,
        vendorName: 'PT Metso Outotec Indonesia',
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'PORT',
        codeSuffix: 'JETTY-01',
        name: 'Overland Conveyor & Barge Shiploader Terminal',
        description: '2.8km covered belt conveyor and dual-quadrant barge shiploader',
        branch: 'Terminal Tanjung Bara',
        department: 'Jetty & Barging',
        costCenter: 'CC-M30',
        profitCenter: 'PC-M03',
        location: 'Jetty Conveyor Pier 2',
        custodian: 'Capt. Hendro Susilo',
        manufacturer: 'ThyssenKrupp',
        brand: 'TK Mining',
        model: 'SL-2500TPH',
        acquisitionDate: '2024-01-01',
        acquisitionCost: 18_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 180,
        ifrsUsefulLifeMonths: 180,
        fiscalUsefulLifeMonths: 192,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 35,
        utilizationPct: 91.0,
        vendorName: 'PT Wijaya Karya Industri',
        isRevalued: { upliftRatio: 1.16, valuer: 'KJPP Benedictus Darmapuspita & Rekan' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'HAUL',
        codeSuffix: 'D9R-OLD',
        name: 'Crawler Bulldozer Caterpillar D9R (Retired Unit)',
        description: 'Legacy reclamation dozer sold at salvage auction after 55k hours',
        branch: 'Sangatta Pit Site',
        department: 'Pit Extraction Ops',
        costCenter: 'CC-M10',
        profitCenter: 'PC-M01',
        location: 'Decommissioned Yard',
        custodian: 'Wahyu Pratama',
        manufacturer: 'Caterpillar',
        brand: 'CAT',
        model: 'D9R',
        acquisitionDate: '2023-01-01',
        acquisitionCost: 5_600_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 44,
        utilizationPct: 0,
        vendorName: 'PT Trakindo Utama',
        isDisposed: { disposalType: 'SALE', proceedsRatio: 1.18 },
      },
      {
        targetEntityIndex: 0,
        categoryCode: 'PORT',
        codeSuffix: 'CMD-HQ',
        name: 'Mining Telemetry Command Center & Geo-Server',
        description: 'Real-time dispatch, fleet GPS, and geotechnical slope stability radar hub',
        branch: 'Jakarta HQ',
        department: 'Corporate Finance',
        costCenter: 'CC-100',
        profitCenter: 'PC-100',
        location: 'Menara Bara Lt. 22',
        custodian: 'Nadia Kusuma (VP Tech)',
        manufacturer: 'Schneider & Dell',
        brand: 'PowerEdge',
        model: 'GeoCluster-X4',
        acquisitionDate: '2026-01-01',
        acquisitionCost: 3_800_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        ifrsUsefulLifeMonths: 60,
        fiscalUsefulLifeMonths: 48,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 11,
        utilizationPct: 94.0,
        vendorName: 'PT Teknologi Tambang Digital',
      },
    ],
    leases: [
      {
        targetEntityIndex: 1,
        suffix: 'FLT-01',
        title: 'Master Fleet Operating Lease — 6x Volvo A45G Articulated Haulers',
        lessorName: 'PT Trakindo & Orix Heavy Leasing',
        assetDescription: '6 Units Volvo A45G 45-Ton Articulated Dump Trucks for Pit East Overburden',
        commencementDate: '2026-01-01',
        endDate: '2028-12-31',
        leaseTermMonths: 36,
        paymentAmount: 420_000_000,
        paymentFrequency: 'MONTHLY',
        paymentTiming: 'BEGINNING',
        discountRateAnnualPct: 9.25,
        initialDirectCosts: 45_000_000,
        restorationObligation: 120_000_000,
        paidPeriods: 11,
        renewalOptionNotes: 'Option to purchase at 20% residual fair value or extend 12 months',
      },
      {
        targetEntityIndex: 2,
        suffix: 'BRG-02',
        title: '300-ft Coal & Nickel Ore Barge + Tugboat Time Charter',
        lessorName: 'PT Pelayaran Bahtera Mineral',
        assetDescription: '2 Sets 300-ft Jumbo Deck Barge & 2,400 HP Twin-Screw Tugboat',
        commencementDate: '2026-01-01',
        endDate: '2029-12-31',
        leaseTermMonths: 48,
        paymentAmount: 1_350_000_000,
        paymentFrequency: 'QUARTERLY',
        paymentTiming: 'END',
        discountRateAnnualPct: 9.75,
        initialDirectCosts: 25_000_000,
        paidPeriods: 3,
        renewalOptionNotes: 'Dedicated vessel clause grants exclusive routing & dispatch control (PSAK 116 lease)',
      },
    ],
    cips: [
      {
        targetEntityIndex: 1,
        suffix: 'CONV-EXT',
        projectName: 'Overland Coal Conveyor Extension 4.2 km (Pit East - Crusher)',
        categoryCode: 'PORT',
        budgetAmount: 19_500_000_000,
        materialCost: 11_400_000_000,
        laborCost: 2_350_000_000,
        contractorCost: 4_100_000_000,
        overheadCost: 920_000_000,
        progressPct: 95,
        status: 'READY_TO_CAPITALIZE',
      },
      {
        targetEntityIndex: 2,
        suffix: 'TAIL-DRY',
        projectName: 'Dry-Stack Tailings Filtration & Containment Dam Phase II',
        categoryCode: 'SMEL',
        budgetAmount: 14_000_000_000,
        materialCost: 5_200_000_000,
        laborCost: 1_450_000_000,
        contractorCost: 2_600_000_000,
        overheadCost: 480_000_000,
        progressPct: 64,
        status: 'IN_PROGRESS',
      },
    ],
    acquisitions: [
      {
        targetEntityIndex: 1,
        suffix: 'AHS-RADAR',
        assetName: 'Autonomous Haulage Collision Radar & Telemetry Kit (12 Units)',
        categoryCode: 'DRIL',
        vendorName: 'Hexagon Mining Indonesia',
        purchasePrice: 2_650_000_000,
        freightCost: 85_000_000,
        installationCost: 195_000_000,
        professionalFees: 65_000_000,
        testingCosts: 45_000_000,
        sitePrepCosts: 30_000_000,
        assessmentResult: 'CAPITALIZE',
        status: 'APPROVED',
      },
      {
        targetEntityIndex: 2,
        suffix: 'XRF-LAB',
        assetName: 'Online XRF Nickel Ore Grade Analyzer',
        categoryCode: 'SMEL',
        vendorName: 'PT Thermo Scientific Nusantara',
        purchasePrice: 1_420_000_000,
        freightCost: 35_000_000,
        installationCost: 90_000_000,
        professionalFees: 25_000_000,
        testingCosts: 20_000_000,
        sitePrepCosts: 15_000_000,
        assessmentResult: 'PENDING',
        status: 'DRAFT',
      },
    ],
    capex: [
      { targetEntityIndex: 1, department: 'Pit Extraction Ops', categoryName: 'Heavy Mining Fleet', budgetAmount: 68_000_000_000, committedAmount: 19_500_000_000, actualAmount: 42_600_000_000 },
      { targetEntityIndex: 1, department: 'Drilling & Blasting', categoryName: 'Exploration Rigs', budgetAmount: 14_000_000_000, committedAmount: 3_070_000_000, actualAmount: 9_200_000_000 },
      { targetEntityIndex: 2, department: 'Smelter & Processing', categoryName: 'Kiln & Refining', budgetAmount: 45_000_000_000, committedAmount: 14_000_000_000, actualAmount: 24_500_000_000 },
      { targetEntityIndex: 2, department: 'Jetty & Barging', categoryName: 'Port Infrastructure', budgetAmount: 22_000_000_000, committedAmount: 4_800_000_000, actualAmount: 15_200_000_000 },
    ],
    aiInsight: {
      title: 'Mining Fleet Availability & CGU Seam-B Impairment Watch',
      whatSummary:
        'Teridentifikasi 1 unit Ultra-Class Excavator (EX9800-01) dalam status perbaikan korektif dengan 46 jam downtime dan penyimpangan lokasi QR ke workshop, serta penurunan nilai terpulihkan Rp1,49M pada Rig DR412-01 di CGU Seam-B.',
      soWhatImpact:
        'Potensi kehilangan kapasitas pengupasan overburden sebesar 18.000 BCM/minggu serta lonjakan beban pemeliharaan korektif Rp515 juta pada Q4 2026.',
      whyCause:
        'Siklus operasi beban puncak pit timur melampaui interval overhaul segel hidrolik utama sementara strippings ratio Seam-B menekan margin arus kas.',
      nowWhatAction:
        'Segera kapitalisasi proyek CIP Conveyor Extension (progress 95%) untuk menekan ketergantungan truck haulage jarak jauh dan jadwalkan relokasi drill rig ke Pit Seam-A.',
    },
  },

  AVIATION: {
    code: 'AVIATION',
    shortPrefix: 'AVN',
    name: 'Penerbangan & Logistik Kargo',
    sectorLabel: 'Cargo Freighters, MRO Hangar & Ground Support',
    holdingName: 'PT Garuda Nusantara Cargo Tbk',
    subsidiaries: [
      { codeSuffix: 'OPS', name: 'PT Nusantara Air Freight Operations', focus: 'Dedicated domestic & regional cargo aircraft fleet', capThreshold: 20_000_000 },
      { codeSuffix: 'MRO', name: 'PT Dirgantara MRO Engineering', focus: 'C-Check hangar facility & avionics overhaul', capThreshold: 15_000_000 },
    ],
    headlineDescription:
      'Simulasi industri aviasi & kargo udara: pesawat freighter dengan pemisahan komponen airframe, engine CFM56, dan landing gear, sewa pesawat jangka panjang PSAK 116, jadwal C-Check MRO, serta asuransi hull.',
    assetHighlights: [
      'Boeing 737-800BCF Freighter (Airframe + Dual Engine + Landing Gear Components)',
      'ATR 72-600F Regional Cargo Turboprop',
      'MRO Hangar Overhead Bridge Crane & Paint Booth',
      'Electric Aircraft Pushback Tractor & Main Deck Loader Fleet',
    ],
    leaseHighlights: [
      'Airbus A321P2F Dry Lease Agreement (Monthly USD-Equivalent)',
      'Soekarno-Hatta Cargo Terminal Apron & Warehouse Lease',
    ],
    accountingFocus: 'Aircraft Component Overhaul · High-Value PSAK 116 Dry Lease · Hull Insurance · MRO Turnaround',
    estimatedPortfolioIdr: 245_000_000_000,
    baseRecordProfile: { assets: 6, components: 4, leases: 2, cipProjects: 2 },
    departments: [
      { code: 'FLT', name: 'Flight Operations', costCenter: 'CC-A10', profitCenter: 'PC-A01', branch: 'CGK Cargo Terminal', location: 'Apron Bravo Stand 12' },
      { code: 'MRO', name: 'MRO Hangar Line', costCenter: 'CC-A20', profitCenter: 'PC-A02', branch: 'CGK Hangar 4', location: 'Bay 02 Narrowbody' },
      { code: 'GSE', name: 'Ground Support Ops', costCenter: 'CC-A30', profitCenter: 'PC-A03', branch: 'SUB Cargo Hub', location: 'Juanda Ramp North' },
    ],
    categories: [
      { code: 'ACFT', name: 'Cargo Aircraft & Engines', defaultUsefulLifeMonths: 240, defaultMethod: 'COMPONENT_BASED', defaultResidualPct: '15.0000', glAssetAccount: '1515-Aircraft Fleet', glAccumDeprAccount: '1595-Accum Depr Aircraft', glDeprExpenseAccount: '6115-Fleet Depr Expense' },
      { code: 'HNGR', name: 'MRO Hangar & Tooling', defaultUsefulLifeMonths: 180, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '10.0000', glAssetAccount: '1525-MRO Facilities', glAccumDeprAccount: '1596-Accum Depr MRO', glDeprExpenseAccount: '6125-MRO Depr Expense' },
      { code: 'GSE', name: 'Ground Support Equipment', defaultUsefulLifeMonths: 84, defaultMethod: 'DOUBLE_DECLINING', defaultResidualPct: '10.0000', glAssetAccount: '1535-GSE Equipment', glAccumDeprAccount: '1597-Accum Depr GSE', glDeprExpenseAccount: '6135-GSE Depr Expense' },
    ],
    assets: [
      {
        targetEntityIndex: 1,
        categoryCode: 'ACFT',
        codeSuffix: 'B738F-01',
        name: 'Boeing 737-800BCF Freighter (PK-GNC)',
        description: 'Converted narrowbody freighter with separate airframe, CFM56 engines, and gear lives',
        branch: 'CGK Cargo Terminal',
        department: 'Flight Operations',
        costCenter: 'CC-A10',
        profitCenter: 'PC-A01',
        location: 'Apron Bravo Stand 12',
        custodian: 'Capt. Surya Adiwijaya',
        manufacturer: 'Boeing / CFM',
        brand: 'Boeing',
        model: '737-800BCF',
        acquisitionDate: '2024-04-01',
        acquisitionCost: 145_000_000_000,
        residualPct: 0.15,
        usefulLifeMonths: 240,
        ifrsUsefulLifeMonths: 264,
        fiscalUsefulLifeMonths: 192,
        method: 'COMPONENT_BASED',
        monthsElapsed: 32,
        utilizationPct: 91.5,
        vendorName: 'Boeing Converted Freighters',
        components: [
          { suffix: 'AFR', name: 'Airframe Structure & Fuselage', costSharePct: 0.52, residualSharePct: 0.18, usefulLifeMonths: 240 },
          { suffix: 'EG1', name: 'CFM56-7B27 Engine #1 (LH)', costSharePct: 0.18, residualSharePct: 0.1, usefulLifeMonths: 96 },
          { suffix: 'EG2', name: 'CFM56-7B27 Engine #2 (RH)', costSharePct: 0.18, residualSharePct: 0.1, usefulLifeMonths: 96 },
          { suffix: 'LGR', name: 'Landing Gear & Avionics Suite', costSharePct: 0.12, residualSharePct: 0.08, usefulLifeMonths: 72 },
        ],
        hasInsurance: { provider: 'Chubb Aviation Hull & Spares', premiumRate: 0.011 },
        maintenance: {
          type: 'PREVENTIVE',
          description: 'Scheduled 2A-Check & landing gear actuator inspection',
          partsCost: 620_000_000,
          laborCost: 240_000_000,
          downtimeHours: 36,
          status: 'COMPLETED',
        },
        verification: { condition: 'EXCELLENT', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'ACFT',
        codeSuffix: 'ATR72-02',
        name: 'ATR 72-600F Regional Cargo Freighter (PK-GNF)',
        description: 'Regional turboprop serving Eastern Indonesia air corridors',
        branch: 'SUB Cargo Hub',
        department: 'Flight Operations',
        costCenter: 'CC-A10',
        profitCenter: 'PC-A01',
        location: 'Juanda Ramp North',
        custodian: 'Capt. Bagus Permadi',
        manufacturer: 'ATR',
        brand: 'ATR',
        model: '72-600F',
        acquisitionDate: '2025-05-01',
        acquisitionCost: 58_000_000_000,
        residualPct: 0.15,
        usefulLifeMonths: 180,
        ifrsUsefulLifeMonths: 216,
        fiscalUsefulLifeMonths: 192,
        method: 'UNITS_OF_PRODUCTION',
        monthsElapsed: 19,
        utilizationPct: 84.2,
        vendorName: 'Avions de Transport Regional',
        hasInsurance: { provider: 'Chubb Aviation Hull & Spares', premiumRate: 0.012 },
        verification: { condition: 'GOOD', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'HNGR',
        codeSuffix: 'HGR4-01',
        name: 'Wide-Span MRO Hangar & Teleplatform System',
        description: 'Maintenance hangar with overhead docking cranes and test cells',
        branch: 'CGK Hangar 4',
        department: 'MRO Hangar Line',
        costCenter: 'CC-A20',
        profitCenter: 'PC-A02',
        location: 'Bay 02 Narrowbody',
        custodian: 'Ir. Hendra Tanoto',
        manufacturer: 'Konecranes',
        brand: 'Konecranes',
        model: 'AeroDock-40T',
        acquisitionDate: '2024-08-01',
        acquisitionCost: 26_000_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 180,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 28,
        utilizationPct: 88.0,
        vendorName: 'PT Adhi Karya Engineering',
        isRevalued: { upliftRatio: 1.12, valuer: 'KJPP Martokoesoemo, Prasetyo & Rekan' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'GSE',
        codeSuffix: 'LDR-01',
        name: 'Commander 30i Main Deck Cargo Loader',
        description: '30,000-kg scissor lift loader for widebody & narrowbody pallets',
        branch: 'CGK Cargo Terminal',
        department: 'Ground Support Ops',
        costCenter: 'CC-A30',
        profitCenter: 'PC-A03',
        location: 'Apron Bravo GSE Pool',
        custodian: 'Slamet Riyadi',
        manufacturer: 'JBT AeroTech',
        brand: 'JBT',
        model: 'Commander 30i',
        acquisitionDate: '2025-11-01',
        acquisitionCost: 6_800_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 84,
        ifrsUsefulLifeMonths: 96,
        fiscalUsefulLifeMonths: 60,
        method: 'DOUBLE_DECLINING',
        monthsElapsed: 13,
        status: 'UNDER_MAINTENANCE',
        utilizationPct: 72.0,
        vendorName: 'PT Aero Ground Support Indonesia',
        maintenance: {
          type: 'CORRECTIVE',
          description: 'Hydraulic elevator platform valve block overhaul',
          partsCost: 95_000_000,
          laborCost: 28_000_000,
          downtimeHours: 24,
          status: 'IN_PROGRESS',
        },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'GSE',
        codeSuffix: 'TUG-OLD',
        name: 'Diesel Aircraft Pushback Tractor (Legacy)',
        description: 'Decommissioned towbar tractor replaced by electric fleet',
        branch: 'SUB Cargo Hub',
        department: 'Ground Support Ops',
        costCenter: 'CC-A30',
        profitCenter: 'PC-A03',
        location: 'Surplus GSE Lot',
        custodian: 'Slamet Riyadi',
        manufacturer: 'TLD',
        brand: 'TLD',
        model: 'TMX-250',
        acquisitionDate: '2022-06-01',
        acquisitionCost: 2_400_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 50,
        utilizationPct: 0,
        vendorName: 'TLD Asia',
        isDisposed: { disposalType: 'SALE', proceedsRatio: 1.25 },
      },
      {
        targetEntityIndex: 0,
        categoryCode: 'HNGR',
        codeSuffix: 'OCC-HQ',
        name: 'Flight Dispatch & Airwaybill Control Hub',
        description: 'Enterprise cargo routing & flight operations dispatch systems',
        branch: 'Jakarta HQ',
        department: 'Corporate Finance',
        costCenter: 'CC-100',
        profitCenter: 'PC-100',
        location: 'Soetta Aviation Park',
        custodian: 'Rina Melati',
        manufacturer: 'Honeywell & Dell',
        brand: 'Honeywell',
        model: 'OCC-Suite V4',
        acquisitionDate: '2026-01-01',
        acquisitionCost: 6_800_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 11,
        utilizationPct: 96.0,
        vendorName: 'Honeywell Aerospace',
      },
    ],
    leases: [
      {
        targetEntityIndex: 1,
        suffix: 'A321F-01',
        title: 'Airbus A321-200P2F Operating Dry Lease (8-Year Term)',
        lessorName: 'AerCap Aviation Leasing Ireland',
        assetDescription: '1 Unit Airbus A321P2F Converted Freighter MSN 4812',
        commencementDate: '2026-01-01',
        endDate: '2033-12-31',
        leaseTermMonths: 96,
        paymentAmount: 2_850_000_000,
        paymentFrequency: 'MONTHLY',
        paymentTiming: 'BEGINNING',
        discountRateAnnualPct: 8.75,
        initialDirectCosts: 350_000_000,
        restorationObligation: 1_500_000_000,
        paidPeriods: 11,
        renewalOptionNotes: 'Redelivery C-Check condition return reserve accrued under restoration obligation',
      },
      {
        targetEntityIndex: 0,
        suffix: 'HUB-CGK',
        title: 'Cargo Terminal & Cold-Room Apron Warehouse Lease',
        lessorName: 'PT Angkasa Pura Kargo',
        assetDescription: '8,500 sqm Pharma & Express Air Cargo Sorting Facility',
        commencementDate: '2026-01-01',
        endDate: '2030-12-31',
        leaseTermMonths: 60,
        paymentAmount: 1_900_000_000,
        paymentFrequency: 'ANNUAL',
        paymentTiming: 'END',
        discountRateAnnualPct: 9.5,
        paidPeriods: 0,
        renewalOptionNotes: 'Concession extension option 3 years subject to airport authority review',
      },
    ],
    cips: [
      {
        targetEntityIndex: 2,
        suffix: 'ULD-AUTO',
        projectName: 'Automated ULD Pallet AS/RS Storage & Roller Deck System',
        categoryCode: 'HNGR',
        budgetAmount: 12_500_000_000,
        materialCost: 7_200_000_000,
        laborCost: 1_500_000_000,
        contractorCost: 2_750_000_000,
        overheadCost: 480_000_000,
        progressPct: 94,
        status: 'READY_TO_CAPITALIZE',
      },
      {
        targetEntityIndex: 2,
        suffix: 'TEST-CELL',
        projectName: 'APU & Avionics Calibration Cleanroom Facility',
        categoryCode: 'HNGR',
        budgetAmount: 8_200_000_000,
        materialCost: 2_900_000_000,
        laborCost: 850_000_000,
        contractorCost: 1_400_000_000,
        overheadCost: 260_000_000,
        progressPct: 66,
        status: 'IN_PROGRESS',
      },
    ],
    acquisitions: [
      {
        targetEntityIndex: 2,
        suffix: 'EGSE-04',
        assetName: '2x Electric Towbarless Aircraft Tugs (Zero-Emission Ramp)',
        categoryCode: 'GSE',
        vendorName: 'Mototok International',
        purchasePrice: 4_100_000_000,
        freightCost: 210_000_000,
        installationCost: 140_000_000,
        professionalFees: 45_000_000,
        testingCosts: 35_000_000,
        sitePrepCosts: 80_000_000,
        assessmentResult: 'CAPITALIZE',
        status: 'APPROVED',
      },
    ],
    capex: [
      { targetEntityIndex: 1, department: 'Flight Operations', categoryName: 'Cargo Aircraft & Spares', budgetAmount: 85_000_000_000, committedAmount: 18_000_000_000, actualAmount: 58_000_000_000 },
      { targetEntityIndex: 2, department: 'MRO Hangar Line', categoryName: 'Hangar Automation', budgetAmount: 28_000_000_000, committedAmount: 11_930_000_000, actualAmount: 12_400_000_000 },
      { targetEntityIndex: 2, department: 'Ground Support Ops', categoryName: 'Electric Ramp Fleet', budgetAmount: 12_000_000_000, committedAmount: 4_610_000_000, actualAmount: 6_800_000_000 },
    ],
    aiInsight: {
      title: 'Aircraft Engine Overhaul Reserve & A321P2F Lease Leverage Review',
      whatSummary:
        'Liabilitas sewa PSAK 116 pada kontrak A321P2F mendominasi neraca armada, sementara unit Loader Commander 30i mencatat 24 jam downtime korektif di Apron CGK.',
      soWhatImpact:
        'Beban bunga efektif sewa dan depresiasi ROU mempengaruhi rasio EBITDA-to-Lease, sedangkan downtime loader berisiko memperlambat turnaround slot kargo malam.',
      whyCause:
        'Struktur dry lease 8 tahun dengan kewajiban redelivery reserve menaikkan aset ROU awal sekaligus menuntut kesiapan peralatan GSE pendukung.',
      nowWhatAction:
        'Setujui kapitalisasi pengadaan 2 unit Electric Aircraft Tug dan selesaikan serah terima CIP Automated ULD System (progress 94%) bulan ini.',
    },
  },

  HEALTHCARE: {
    code: 'HEALTHCARE',
    shortPrefix: 'HLT',
    name: 'Kesehatan & Jaringan Rumah Sakit',
    sectorLabel: 'Tertiary Hospitals, Imaging & Oncology',
    holdingName: 'PT Medika Prima Sentosa Tbk',
    subsidiaries: [
      { codeSuffix: 'RSJ', name: 'PT Medika Rumah Sakit Sentral', focus: 'Flagship 350-bed tertiary hospital Jakarta', capThreshold: 10_000_000 },
      { codeSuffix: 'DGN', name: 'PT Diagnostik Radiologi Nusantara', focus: 'Advanced imaging centers & clinical reference labs', capThreshold: 10_000_000 },
    ],
    headlineDescription:
      'Simulasi jaringan rumah sakit & diagnostik medis: MRI 3-Tesla berbasis komponen (magnet, coldhead, RF coil), CT Scan 256-Slice, Linac Radioterapi, pembangunan wing Cath-Lab, serta sewa peralatan medis PSAK 116.',
    assetHighlights: [
      'Siemens MAGNETOM Vida 3T MRI (4 Komponen Cryogenic & RF)',
      'GE Revolution 256-Slice CT Scanner',
      'Varian TrueBeam Linear Accelerator Oncology',
      'Hospital Main Clinical Tower & Modular ICU Wing',
    ],
    leaseHighlights: [
      'Robotic Surgery Da Vinci Xi Managed Equipment Lease (Quarterly)',
      'Regional Diagnostic Clinic Building Lease (Monthly)',
    ],
    accountingFocus: 'Medical Component Lifecycles · Radiation Compliance Maintenance · Hospital Tower Valuation · PSAK 116 MedTech',
    estimatedPortfolioIdr: 138_500_000_000,
    baseRecordProfile: { assets: 6, components: 4, leases: 2, cipProjects: 2 },
    departments: [
      { code: 'RAD', name: 'Radiology & Imaging', costCenter: 'CC-H10', profitCenter: 'PC-H01', branch: 'RS Sentral Jakarta', location: 'Imaging Wing Lt. 1' },
      { code: 'ONC', name: 'Oncology & Radiotherapy', costCenter: 'CC-H20', profitCenter: 'PC-H02', branch: 'RS Sentral Jakarta', location: 'Bunker Onkologi' },
      { code: 'FAC', name: 'Clinical Facilities', costCenter: 'CC-H30', profitCenter: 'PC-H03', branch: 'Surabaya Medika', location: 'Main Tower' },
    ],
    categories: [
      { code: 'MED-IMG', name: 'High-Tech Medical Imaging', defaultUsefulLifeMonths: 96, defaultMethod: 'COMPONENT_BASED', defaultResidualPct: '5.0000', glAssetAccount: '1520-Medical Equipment', glAccumDeprAccount: '1592-Accum Depr Med', glDeprExpenseAccount: '6120-Med Depr Expense' },
      { code: 'HOSP', name: 'Hospital Buildings & Bunkers', defaultUsefulLifeMonths: 240, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '10.0000', glAssetAccount: '1510-Hospital Buildings', glAccumDeprAccount: '1591-Accum Depr Bldg', glDeprExpenseAccount: '6110-Facility Depr' },
      { code: 'LAB', name: 'Clinical Lab & Fleet', defaultUsefulLifeMonths: 60, defaultMethod: 'DOUBLE_DECLINING', defaultResidualPct: '5.0000', glAssetAccount: '1530-Lab Analyzers', glAccumDeprAccount: '1593-Accum Depr Lab', glDeprExpenseAccount: '6130-Lab Depr Expense' },
    ],
    assets: [
      {
        targetEntityIndex: 2,
        categoryCode: 'MED-IMG',
        codeSuffix: 'MRI3T-01',
        name: 'Siemens MAGNETOM Vida 3T MRI System',
        description: '3-Tesla clinical MRI with independent cryo-cooling coldhead & RF coil depreciation',
        branch: 'RS Sentral Jakarta',
        department: 'Radiology & Imaging',
        costCenter: 'CC-H10',
        profitCenter: 'PC-H01',
        location: 'Imaging Wing Lt. 1 - MRI Suite',
        custodian: 'dr. Ratna Dewi, Sp.Rad',
        manufacturer: 'Siemens Healthineers',
        brand: 'Siemens',
        model: 'MAGNETOM Vida 3T',
        acquisitionDate: '2025-02-01',
        acquisitionCost: 34_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 120,
        ifrsUsefulLifeMonths: 120,
        fiscalUsefulLifeMonths: 96,
        method: 'COMPONENT_BASED',
        monthsElapsed: 22,
        utilizationPct: 91.0,
        vendorName: 'PT Siemens Healthineers Indonesia',
        components: [
          { suffix: 'MAG', name: '3T Superconducting Magnet Core', costSharePct: 0.55, residualSharePct: 0.05, usefulLifeMonths: 144 },
          { suffix: 'CLD', name: 'Helium Cryo-Cooler Coldhead & Chiller', costSharePct: 0.15, residualSharePct: 0.0, usefulLifeMonths: 48 },
          { suffix: 'RFC', name: 'BioMatrix RF Coils & Gradient Amplifier', costSharePct: 0.2, residualSharePct: 0.05, usefulLifeMonths: 72 },
          { suffix: 'SWK', name: 'Syngo Reconstruction Workstation', costSharePct: 0.1, residualSharePct: 0.0, usefulLifeMonths: 60 },
        ],
        hasInsurance: { provider: 'Allianz MedTech All-Risk', premiumRate: 0.012 },
        maintenance: {
          type: 'PREVENTIVE',
          description: 'Helium boil-off sensor calibration & RF shield integrity check',
          partsCost: 78_000_000,
          laborCost: 32_000_000,
          downtimeHours: 6,
          status: 'COMPLETED',
        },
        verification: { condition: 'EXCELLENT', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'MED-IMG',
        codeSuffix: 'LINAC-01',
        name: 'Varian TrueBeam Linear Accelerator (Radiotherapy)',
        description: 'High-precision image-guided radiotherapy cancer treatment unit',
        branch: 'RS Sentral Jakarta',
        department: 'Oncology & Radiotherapy',
        costCenter: 'CC-H20',
        profitCenter: 'PC-H02',
        location: 'Bunker Onkologi B1',
        custodian: 'dr. Hendra Wijaya, Sp.Onk.Rad',
        manufacturer: 'Varian Medical',
        brand: 'Varian',
        model: 'TrueBeam STx',
        acquisitionDate: '2025-05-01',
        acquisitionCost: 42_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 120,
        ifrsUsefulLifeMonths: 144,
        fiscalUsefulLifeMonths: 96,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 19,
        utilizationPct: 87.5,
        vendorName: 'PT Varian Medika Nusantara',
        hasInsurance: { provider: 'Zurich Clinical Equipment Cover', premiumRate: 0.011 },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'MED-IMG',
        codeSuffix: 'CT256-01',
        name: 'GE Revolution Apex 256-Slice CT Scanner',
        description: 'Cardiac & neuro ultra-low-dose CT imaging system',
        branch: 'Surabaya Medika',
        department: 'Radiology & Imaging',
        costCenter: 'CC-H10',
        profitCenter: 'PC-H01',
        location: 'Diagnostic Annex Lt. 2',
        custodian: 'Ahmad Fauzi (Chief Radiographer)',
        manufacturer: 'GE HealthCare',
        brand: 'GE',
        model: 'Revolution Apex',
        acquisitionDate: '2025-08-01',
        acquisitionCost: 19_500_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 96,
        ifrsUsefulLifeMonths: 108,
        fiscalUsefulLifeMonths: 96,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 16,
        status: 'UNDER_MAINTENANCE',
        utilizationPct: 74.0,
        vendorName: 'PT GE Operations Indonesia',
        maintenance: {
          type: 'CORRECTIVE',
          description: 'X-Ray high-output tube replacement & gantry slip-ring service',
          partsCost: 340_000_000,
          laborCost: 45_000_000,
          downtimeHours: 22,
          status: 'IN_PROGRESS',
        },
        verification: { condition: 'FAIR', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'HOSP',
        codeSuffix: 'TWR-JKT',
        name: 'RS Sentral Jakarta Clinical Tower Wing B',
        description: '8-story inpatient ward, sterile OT suites & emergency center',
        branch: 'RS Sentral Jakarta',
        department: 'Clinical Facilities',
        costCenter: 'CC-H30',
        profitCenter: 'PC-H03',
        location: 'Jl. Kesehatan Raya No. 88',
        custodian: 'Ir. Kartika Sari',
        manufacturer: 'WIKA Gedung',
        brand: 'Hospital Grade A',
        model: '350-Bed Wing B',
        acquisitionDate: '2024-01-01',
        acquisitionCost: 38_000_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 240,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 35,
        utilizationPct: 93.5,
        vendorName: 'PT Wijaya Karya Bangunan Gedung',
        isRevalued: { upliftRatio: 1.14, valuer: 'KJPP Muttaqin Bambang & Rekan' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'LAB',
        codeSuffix: 'XRAY-OLD',
        name: 'Legacy Mobile Analog X-Ray Unit (Retired)',
        description: 'Decommissioned mobile radiography unit replaced by digital DR suite',
        branch: 'RS Sentral Jakarta',
        department: 'Radiology & Imaging',
        costCenter: 'CC-H10',
        profitCenter: 'PC-H01',
        location: 'Biomedical Disposal Store',
        custodian: 'Ahmad Fauzi',
        manufacturer: 'Shimadzu',
        brand: 'Shimadzu',
        model: 'MobileArt Eco',
        acquisitionDate: '2022-03-01',
        acquisitionCost: 1_850_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 52,
        utilizationPct: 0,
        vendorName: 'PT Medika Instrument',
        isDisposed: { disposalType: 'SALE', proceedsRatio: 1.12 },
      },
      {
        targetEntityIndex: 0,
        categoryCode: 'LAB',
        codeSuffix: 'EMR-CORE',
        name: 'Enterprise HIS, PACS & Radiology AI Cluster',
        description: 'Centralized patient medical records & DICOM imaging storage cluster',
        branch: 'Jakarta HQ',
        department: 'Corporate Finance',
        costCenter: 'CC-100',
        profitCenter: 'PC-100',
        location: 'Medika Data Center',
        custodian: 'Fajar Nugroho (CIO)',
        manufacturer: 'NetApp & Cisco',
        brand: 'NetApp',
        model: 'AFF-A400 PACS',
        acquisitionDate: '2026-02-01',
        acquisitionCost: 3_150_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'DOUBLE_DECLINING',
        monthsElapsed: 10,
        utilizationPct: 92.0,
        vendorName: 'PT Integrasi Kesehatan Digital',
      },
    ],
    leases: [
      {
        targetEntityIndex: 1,
        suffix: 'DAVINCI-01',
        title: 'Da Vinci Xi Robotic Surgical System Managed Lease',
        lessorName: 'Intuitive MedTech Leasing Asia',
        assetDescription: 'Dual-console robotic surgery system with sterile instrument tower',
        commencementDate: '2026-01-01',
        endDate: '2030-12-31',
        leaseTermMonths: 60,
        paymentAmount: 980_000_000,
        paymentFrequency: 'QUARTERLY',
        paymentTiming: 'BEGINNING',
        discountRateAnnualPct: 8.5,
        initialDirectCosts: 120_000_000,
        paidPeriods: 4,
        renewalOptionNotes: 'Includes clinical software upgrades; minimum fixed lease component separated from consumables',
      },
      {
        targetEntityIndex: 2,
        suffix: 'CLINIC-SBY',
        title: 'Diagnostic Express Clinic & Lab Building Lease (Surabaya)',
        lessorName: 'PT Properti Medika Timur',
        assetDescription: '2,100 sqm outpatient imaging & molecular diagnostic hub',
        commencementDate: '2026-02-01',
        endDate: '2029-01-31',
        leaseTermMonths: 36,
        paymentAmount: 145_000_000,
        paymentFrequency: 'MONTHLY',
        paymentTiming: 'END',
        discountRateAnnualPct: 9.0,
        paidPeriods: 10,
        renewalOptionNotes: '3-year extension option at capped 5% escalation',
      },
    ],
    cips: [
      {
        targetEntityIndex: 1,
        suffix: 'CATH-LAB',
        projectName: 'Hybrid Cath-Lab & Cardiovascular Suite Wing C',
        categoryCode: 'MED-IMG',
        budgetAmount: 16_500_000_000,
        materialCost: 10_200_000_000,
        laborCost: 1_900_000_000,
        contractorCost: 3_100_000_000,
        overheadCost: 620_000_000,
        progressPct: 93,
        status: 'READY_TO_CAPITALIZE',
      },
      {
        targetEntityIndex: 2,
        suffix: 'GENOMIC-LAB',
        projectName: 'BSL-2 Genomic Sequencing & Pathology Reference Lab',
        categoryCode: 'LAB',
        budgetAmount: 6_800_000_000,
        materialCost: 2_400_000_000,
        laborCost: 750_000_000,
        contractorCost: 1_150_000_000,
        overheadCost: 220_000_000,
        progressPct: 67,
        status: 'IN_PROGRESS',
      },
    ],
    acquisitions: [
      {
        targetEntityIndex: 1,
        suffix: 'AMB-EV03',
        assetName: '3x ICU Emergency Electric Ambulance Fleet + Telemetry',
        categoryCode: 'LAB',
        vendorName: 'PT Ambulans Medika Indonesia',
        purchasePrice: 3_300_000_000,
        freightCost: 45_000_000,
        installationCost: 280_000_000,
        professionalFees: 30_000_000,
        testingCosts: 25_000_000,
        sitePrepCosts: 15_000_000,
        assessmentResult: 'CAPITALIZE',
        status: 'APPROVED',
      },
    ],
    capex: [
      { targetEntityIndex: 1, department: 'Oncology & Radiotherapy', categoryName: 'Medical Equipment', budgetAmount: 48_000_000_000, committedAmount: 15_820_000_000, actualAmount: 28_500_000_000 },
      { targetEntityIndex: 2, department: 'Radiology & Imaging', categoryName: 'Diagnostic Systems', budgetAmount: 36_000_000_000, committedAmount: 4_520_000_000, actualAmount: 24_100_000_000 },
      { targetEntityIndex: 1, department: 'Clinical Facilities', categoryName: 'Hospital Expansion', budgetAmount: 22_000_000_000, committedAmount: 3_695_000_000, actualAmount: 14_800_000_000 },
    ],
    aiInsight: {
      title: 'Imaging Uptime Bottleneck & Cath-Lab Capitalization Readiness',
      whatSummary:
        'CT Scanner 256-Slice sedang menjalani penggantian X-Ray tube (downtime 22 jam), sementara proyek Hybrid Cath-Lab telah mencapai 93% progres fisik senilai Rp15,82 miliar.',
      soWhatImpact:
        'Gangguan CT Scan menurunkan throughput pasien rawat jalan diagnostik hingga 28% minggu ini, sementara tertundanya kapitalisasi Cath-Lab menunda pengakuan pendapatan layanan jantung.',
      whyCause:
        'Beban pemindaian tinggi melebihi batas eksposur tabung tahunan dan pengujian kelistrikan ruang steril Cath-Lab baru saja tuntas.',
      nowWhatAction:
        'Finalisasi commissioning Cath-Lab untuk kapitalisasi aset tetap bulan Desember 2026 dan aktifkan kontrak SLA suku cadang tabung CT cadangan.',
    },
  },

  TELECOM: {
    code: 'TELECOM',
    shortPrefix: 'TLC',
    name: 'Telekomunikasi & Data Center',
    sectorLabel: '5G Towers, Backbone Fiber & Tier-4 DC',
    holdingName: 'PT Infra Digital Nusantara Tbk',
    subsidiaries: [
      { codeSuffix: 'TWR', name: 'PT Menara Fiber Nusantara', focus: 'Macro BTS towers & submarine/terrestrial fiber', capThreshold: 10_000_000 },
      { codeSuffix: 'DCX', name: 'PT Pusat Data Hyperscale Indonesia', focus: 'Tier-4 colocation cooling, UPS & liquid cooling halls', capThreshold: 15_000_000 },
    ],
    headlineDescription:
      'Simulasi infrastruktur telekomunikasi & data center: koridor fiber optik dengan divergensi umur PSAK vs IFRS, klaster menara BTS, sistem pendingin & UPS Tier-4 berbasis komponen, serta ribuan kontrak sewa lahan tower PSAK 116.',
    assetHighlights: [
      'Tier-4 Data Center Power & Cooling Pod (Chiller, UPS, Battery, BMS)',
      'Java–Sumatra DWDM Backbone Fiber Optic Network (PSAK 15yr vs IFRS 20yr)',
      '5G Macro Lattice Tower Cluster (25 Sites Batch)',
      'Core Juniper PTX10008 Terabit Routing Cluster',
    ],
    leaseHighlights: [
      'Rooftop & Greenfield BTS Tower Land Site Portfolio Lease (Annual)',
      'Submarine Cable Landing Station Co-Location Lease (Monthly)',
    ],
    accountingFocus: 'PSAK vs IFRS Fiber Useful Life Variance · DC Power Component Overhaul · Tower Site PSAK 116 Leases',
    estimatedPortfolioIdr: 196_000_000_000,
    baseRecordProfile: { assets: 6, components: 4, leases: 2, cipProjects: 2 },
    departments: [
      { code: 'FIB', name: 'Fiber Backbone Ops', costCenter: 'CC-T10', profitCenter: 'PC-T01', branch: 'Nasional Corridor', location: 'Jakarta–Surabaya Route' },
      { code: 'DC4', name: 'Data Center Facility', costCenter: 'CC-T20', profitCenter: 'PC-T02', branch: 'Cikarang DC Campus', location: 'Data Hall 02' },
      { code: 'RAN', name: 'Tower & 5G Access', costCenter: 'CC-T30', profitCenter: 'PC-T03', branch: 'Jabodetabek Cluster', location: 'NOC Operations' },
    ],
    categories: [
      { code: 'DC-PWR', name: 'Data Center MEP & Cooling', defaultUsefulLifeMonths: 120, defaultMethod: 'COMPONENT_BASED', defaultResidualPct: '5.0000', glAssetAccount: '1520-DC Infrastructure', glAccumDeprAccount: '1592-Accum Depr DC', glDeprExpenseAccount: '6120-DC Depr Expense' },
      { code: 'FIBER', name: 'Backbone Fiber & Towers', defaultUsefulLifeMonths: 180, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '5.0000', glAssetAccount: '1510-Telecom Network', glAccumDeprAccount: '1591-Accum Depr Net', glDeprExpenseAccount: '6110-Net Depr Expense' },
      { code: 'CORE', name: 'Optical & IP Core Routers', defaultUsefulLifeMonths: 60, defaultMethod: 'DOUBLE_DECLINING', defaultResidualPct: '5.0000', glAssetAccount: '1530-Core Network Gear', glAccumDeprAccount: '1593-Accum Depr Core', glDeprExpenseAccount: '6130-Core Depr Expense' },
    ],
    assets: [
      {
        targetEntityIndex: 2,
        categoryCode: 'DC-PWR',
        codeSuffix: 'DC4-POD2',
        name: 'Tier-4 Data Center Power & Cooling Pod Hall 2',
        description: '2N redundant chilled-water cooling & rotary UPS pod for hyperscale AI workloads',
        branch: 'Cikarang DC Campus',
        department: 'Data Center Facility',
        costCenter: 'CC-T20',
        profitCenter: 'PC-T02',
        location: 'Data Hall 02 Mechanical Gallery',
        custodian: 'Ir. Yoga Pratomo',
        manufacturer: 'Vertiv & Caterpillar',
        brand: 'Vertiv',
        model: 'Liebert-2N-20MW',
        acquisitionDate: '2025-01-01',
        acquisitionCost: 68_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 120,
        ifrsUsefulLifeMonths: 144,
        fiscalUsefulLifeMonths: 96,
        method: 'COMPONENT_BASED',
        monthsElapsed: 23,
        utilizationPct: 89.5,
        vendorName: 'PT Vertiv Data Systems',
        components: [
          { suffix: 'CHL', name: 'Magnetic-Bearing Chiller Plant', costSharePct: 0.35, residualSharePct: 0.05, usefulLifeMonths: 144 },
          { suffix: 'UPS', name: 'Modular Static & Rotary UPS Array', costSharePct: 0.3, residualSharePct: 0.05, usefulLifeMonths: 96 },
          { suffix: 'BAT', name: 'Lithium-Ion Battery Backup Racks', costSharePct: 0.2, residualSharePct: 0.02, usefulLifeMonths: 48 },
          { suffix: 'BMS', name: 'EPMS & Thermal Telemetry Controls', costSharePct: 0.15, residualSharePct: 0.03, usefulLifeMonths: 72 },
        ],
        hasInsurance: { provider: 'Chubb Cyber & Tech Property', premiumRate: 0.01 },
        maintenance: {
          type: 'PREDICTIVE',
          description: 'Infrared busway thermography & chiller compressor bearing calibration',
          partsCost: 65_000_000,
          laborCost: 35_000_000,
          downtimeHours: 0,
          status: 'COMPLETED',
        },
        verification: { condition: 'EXCELLENT', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'FIBER',
        codeSuffix: 'DWDM-JS',
        name: 'Java–Sumatra DWDM Optical Backbone Network (1,450 km)',
        description: 'High-capacity dual-duct terrestrial fiber corridor with PSAK 15yr vs IFRS 20yr life',
        branch: 'Nasional Corridor',
        department: 'Fiber Backbone Ops',
        costCenter: 'CC-T10',
        profitCenter: 'PC-T01',
        location: 'Jakarta–Bandung–Surabaya Ring',
        custodian: 'Darmawan Halim',
        manufacturer: 'Corning & Ciena',
        brand: 'Corning',
        model: 'SMF-28 Ultra / 6500',
        acquisitionDate: '2024-07-01',
        acquisitionCost: 72_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 180,
        ifrsUsefulLifeMonths: 240,
        fiscalUsefulLifeMonths: 192,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 29,
        utilizationPct: 81.0,
        vendorName: 'PT Fiber Optik Indonesia',
        hasInsurance: { provider: 'AIG Infrastructure Risk', premiumRate: 0.008 },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'FIBER',
        codeSuffix: 'BTS-JKT25',
        name: '5G Macro Lattice Tower Portfolio (Batch 25 Sites)',
        description: '42m self-supporting multi-tenant telecom towers across Jabodetabek',
        branch: 'Jabodetabek Cluster',
        department: 'Tower & 5G Access',
        costCenter: 'CC-T30',
        profitCenter: 'PC-T03',
        location: 'Jabodetabek Sector East',
        custodian: 'Teguh Santoso',
        manufacturer: 'Bukaka',
        brand: 'Bukaka',
        model: 'SST-42M-5G',
        acquisitionDate: '2025-04-01',
        acquisitionCost: 34_500_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 240,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 20,
        utilizationPct: 93.0,
        vendorName: 'PT Bukaka Teknik Utama',
        isRevalued: { upliftRatio: 1.1, valuer: 'KJPP Rengganis, Hamid & Rekan' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'CORE',
        codeSuffix: 'PTX-CORE1',
        name: 'Juniper PTX10008 Terabit Core Router Cluster',
        description: '400G/800G core IP/MPLS backbone switching cluster',
        branch: 'Cikarang DC Campus',
        department: 'Fiber Backbone Ops',
        costCenter: 'CC-T10',
        profitCenter: 'PC-T01',
        location: 'Cikarang Meet-Me-Room',
        custodian: 'Rizky Ramadhan',
        manufacturer: 'Juniper Networks',
        brand: 'Juniper',
        model: 'PTX10008',
        acquisitionDate: '2025-09-01',
        acquisitionCost: 14_200_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        ifrsUsefulLifeMonths: 72,
        fiscalUsefulLifeMonths: 48,
        method: 'DOUBLE_DECLINING',
        monthsElapsed: 15,
        status: 'UNDER_MAINTENANCE',
        utilizationPct: 78.0,
        vendorName: 'PT Lintas Jaringan Nusantara',
        maintenance: {
          type: 'CORRECTIVE',
          description: 'Line card optical transceiver module swap (Slot 4)',
          partsCost: 145_000_000,
          laborCost: 18_000_000,
          downtimeHours: 2.5,
          status: 'IN_PROGRESS',
        },
        verification: {
          actualLocationOverride: 'Jakarta Cyber Building NOC',
          condition: 'GOOD',
          discrepancyStatus: 'LOCATION_DISCREPANCY',
        },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'CORE',
        codeSuffix: 'LEGACY-3G',
        name: 'Decommissioned 3G Baseband Microwave Aggregator',
        description: 'Legacy microwave backhaul rack retired following 5G fiber migration',
        branch: 'Jabodetabek Cluster',
        department: 'Tower & 5G Access',
        costCenter: 'CC-T30',
        profitCenter: 'PC-T03',
        location: 'Bekasi Warehouse Yard',
        custodian: 'Teguh Santoso',
        manufacturer: 'Ericsson',
        brand: 'MINI-LINK',
        model: 'TN-20P',
        acquisitionDate: '2022-01-01',
        acquisitionCost: 3_600_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 54,
        utilizationPct: 0,
        vendorName: 'PT Ericsson Indonesia',
        isImpaired: { fairValueRatio: 0.65, cgu: 'CGU Legacy Microwave Backhaul' },
      },
      {
        targetEntityIndex: 0,
        categoryCode: 'CORE',
        codeSuffix: 'NOC-AI',
        name: 'National NOC Telemetry & Fiber Cut Radar Platform',
        description: 'Automated OTDR fiber fault localization & SLA monitoring hub',
        branch: 'Jakarta HQ',
        department: 'Corporate Finance',
        costCenter: 'CC-100',
        profitCenter: 'PC-100',
        location: 'Menara Digital Sudirman',
        custodian: 'Sinta Wijaya',
        manufacturer: 'Cisco & HPE',
        brand: 'HPE Synergy',
        model: 'NOC-2026',
        acquisitionDate: '2026-01-01',
        acquisitionCost: 3_700_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 11,
        utilizationPct: 95.0,
        vendorName: 'PT Sistem Telematika',
      },
    ],
    leases: [
      {
        targetEntityIndex: 1,
        suffix: 'SITE-100',
        title: 'Master BTS Tower Land & Rooftop Portfolio Lease (100 Sites)',
        lessorName: 'Konsorsium Pemilik Lahan & Gedung Komersial',
        assetDescription: 'Long-term ground & rooftop space rights for 100 urban 5G tower sites',
        commencementDate: '2026-01-01',
        endDate: '2035-12-31',
        leaseTermMonths: 120,
        paymentAmount: 4_800_000_000,
        paymentFrequency: 'ANNUAL',
        paymentTiming: 'BEGINNING',
        discountRateAnnualPct: 9.0,
        initialDirectCosts: 150_000_000,
        restorationObligation: 650_000_000,
        paidPeriods: 1,
        renewalOptionNotes: '5-year automatic renewal clauses reasonably certain for strategic urban macro sites',
      },
      {
        targetEntityIndex: 2,
        suffix: 'SUB-CLS',
        title: 'Batam–Singapore Cable Landing Station Co-Location Lease',
        lessorName: 'PT Batam Digital Gateway',
        assetDescription: 'Secured submarine power feed & terrestrial backhaul cage',
        commencementDate: '2026-02-01',
        endDate: '2031-01-31',
        leaseTermMonths: 60,
        paymentAmount: 290_000_000,
        paymentFrequency: 'MONTHLY',
        paymentTiming: 'END',
        discountRateAnnualPct: 8.75,
        paidPeriods: 10,
        renewalOptionNotes: 'Includes indefeasible right of use (IRU) dark fiber tail link',
      },
    ],
    cips: [
      {
        targetEntityIndex: 2,
        suffix: 'HALL3-LIQ',
        projectName: 'Data Hall 03 Direct-to-Chip Liquid Cooling Retrofit',
        categoryCode: 'DC-PWR',
        budgetAmount: 24_000_000_000,
        materialCost: 14_800_000_000,
        laborCost: 2_600_000_000,
        contractorCost: 4_200_000_000,
        overheadCost: 950_000_000,
        progressPct: 94,
        status: 'READY_TO_CAPITALIZE',
      },
      {
        targetEntityIndex: 1,
        suffix: 'FTTH-KAL',
        projectName: 'Balikpapan–IKN Metro Fiber Ring Extension (320 km)',
        categoryCode: 'FIBER',
        budgetAmount: 18_000_000_000,
        materialCost: 6_800_000_000,
        laborCost: 1_900_000_000,
        contractorCost: 3_100_000_000,
        overheadCost: 520_000_000,
        progressPct: 68,
        status: 'IN_PROGRESS',
      },
    ],
    acquisitions: [
      {
        targetEntityIndex: 1,
        suffix: '5G-ANT',
        assetName: 'Massive MIMO 64T64R 5G Active Antenna Units (40 Sets)',
        categoryCode: 'CORE',
        vendorName: 'PT Huawei Tech Investment',
        purchasePrice: 5_200_000_000,
        freightCost: 120_000_000,
        installationCost: 380_000_000,
        professionalFees: 85_000_000,
        testingCosts: 65_000_000,
        sitePrepCosts: 110_000_000,
        assessmentResult: 'CAPITALIZE',
        status: 'APPROVED',
      },
    ],
    capex: [
      { targetEntityIndex: 2, department: 'Data Center Facility', categoryName: 'DC Liquid Cooling', budgetAmount: 65_000_000_000, committedAmount: 22_550_000_000, actualAmount: 38_400_000_000 },
      { targetEntityIndex: 1, department: 'Fiber Backbone Ops', categoryName: 'Metro & Backbone Fiber', budgetAmount: 55_000_000_000, committedAmount: 12_320_000_000, actualAmount: 36_200_000_000 },
      { targetEntityIndex: 1, department: 'Tower & 5G Access', categoryName: '5G Active Gear', budgetAmount: 30_000_000_000, committedAmount: 5_960_000_000, actualAmount: 19_500_000_000 },
    ],
    aiInsight: {
      title: 'PSAK vs IFRS Useful-Life Divergence & Battery Refresh Cycle',
      whatSummary:
        'Perbedaan umur manfaat jaringan fiber (PSAK 15 tahun vs IFRS 20 tahun) menimbulkan selisih nilai buku dan dampak pajak tangguhan signifikan, sementara bank baterai Lithium-Ion DC Hall 2 memasuki bulan ke-23 dari umur 48 bulan.',
      soWhatImpact:
        'Klaim kapasitas AI colocation pada Data Hall 03 senilai Rp22,55M menunggu kapitalisasi agar penyusutan cocok dengan mulai berjalannya pendapatan kontrak.',
      whyCause:
        'Kebijakan konsolidasi grup global menggunakan standar umur infrastruktur fiber lebih panjang dibanding praktik komersial domestik.',
      nowWhatAction:
        'Eksekusi kapitalisasi CIP Data Hall 03 Liquid Cooling dan alokasikan anggaran penggantian komponen baterai UPS pada siklus CAPEX 2027.',
    },
  },

  AGRI_PALM: {
    code: 'AGRI_PALM',
    shortPrefix: 'AGR',
    name: 'Perkebunan & Pabrik Kelapa Sawit',
    sectorLabel: 'CPO Mills, Biomass & Plantation Fleet',
    holdingName: 'PT Agro Sawit Makmur Tbk',
    subsidiaries: [
      { codeSuffix: 'MILL', name: 'PT Sawit Kilang Energi', focus: '60 TPH CPO mill, kernel crushing & biogas power plant', capThreshold: 10_000_000 },
      { codeSuffix: 'EST', name: 'PT Kebun Nusantara Sejahtera', focus: 'Estate transport fleet & palm harvesting logistics', capThreshold: 5_000_000 },
    ],
    headlineDescription:
      'Simulasi industri agribisnis & pabrik kelapa sawit (PKS): boiler & turbin uap PKS 60 TPH berbasis komponen, tangki timbun CPO, armada traktor & FFB hauler (Units of Production), proyek biogas methane capture, serta sewa armada angkutan CPO.',
    assetHighlights: [
      '60 TPH Palm Oil Mill Boiler & Steam Turbine Powerhouse (4 Komponen)',
      'CPO Bulk Storage Tank Farm (15,000 MT Capacity)',
      'Estate FFB Harvester & Tractor Fleet (Units of Production)',
      'Kernel Expeller & Effluent Polishing Plant',
    ],
    leaseHighlights: [
      'CPO Tanker Truck Logistics Fleet Lease (Monthly)',
      'Bulking Terminal Port Storage Tank Lease (Quarterly)',
    ],
    accountingFocus: 'Mill Boiler Component Accounting · Estate Fleet UOP · Biogas CIP Capitalization · CPO Transport Leases',
    estimatedPortfolioIdr: 94_500_000_000,
    baseRecordProfile: { assets: 6, components: 4, leases: 2, cipProjects: 2 },
    departments: [
      { code: 'MIL', name: 'CPO Mill Operations', costCenter: 'CC-G10', profitCenter: 'PC-G01', branch: 'PKS Riau Tengah', location: 'Boiler & Turbine House' },
      { code: 'EST', name: 'Estate Logistics', costCenter: 'CC-G20', profitCenter: 'PC-G02', branch: 'Estate Kampar', location: 'Afdeling 1–4 Depot' },
      { code: 'TNK', name: 'Bulking & Storage', costCenter: 'CC-G30', profitCenter: 'PC-G03', branch: 'Pelabuhan Dumai', location: 'Tank Farm Pier 1' },
    ],
    categories: [
      { code: 'MILL', name: 'Palm Oil Mill Machinery', defaultUsefulLifeMonths: 144, defaultMethod: 'COMPONENT_BASED', defaultResidualPct: '10.0000', glAssetAccount: '1520-Mill Plant', glAccumDeprAccount: '1592-Accum Depr Mill', glDeprExpenseAccount: '6120-Mill Depr Expense' },
      { code: 'TANK', name: 'Storage Tanks & Piping', defaultUsefulLifeMonths: 180, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '5.0000', glAssetAccount: '1510-Tank Infrastructure', glAccumDeprAccount: '1591-Accum Depr Tank', glDeprExpenseAccount: '6110-Tank Depr Expense' },
      { code: 'EST-F', name: 'Estate Harvesting Fleet', defaultUsefulLifeMonths: 72, defaultMethod: 'UNITS_OF_PRODUCTION', defaultResidualPct: '15.0000', glAssetAccount: '1530-Estate Fleet', glAccumDeprAccount: '1593-Accum Depr Fleet', glDeprExpenseAccount: '6130-Estate Depr Expense' },
    ],
    assets: [
      {
        targetEntityIndex: 1,
        categoryCode: 'MILL',
        codeSuffix: 'PKS60-01',
        name: '60 TPH Palm Oil Mill Boiler & Steam Turbine Line',
        description: 'Integrated water-tube biomass boiler & back-pressure steam turbine powerhouse',
        branch: 'PKS Riau Tengah',
        department: 'CPO Mill Operations',
        costCenter: 'CC-G10',
        profitCenter: 'PC-G01',
        location: 'Boiler & Turbine House',
        custodian: 'Ir. Mulyadi Siregar',
        manufacturer: 'Vickers Hoskins & Shinko',
        brand: 'Vickers',
        model: 'VH-45TPH-Bio',
        acquisitionDate: '2024-09-01',
        acquisitionCost: 44_000_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 144,
        ifrsUsefulLifeMonths: 180,
        fiscalUsefulLifeMonths: 192,
        method: 'COMPONENT_BASED',
        monthsElapsed: 27,
        utilizationPct: 91.2,
        vendorName: 'PT Rekayasa Industri Sawit',
        components: [
          { suffix: 'BLR', name: 'Water-Tube Biomass Boiler Vessel', costSharePct: 0.4, residualSharePct: 0.1, usefulLifeMonths: 180 },
          { suffix: 'TRB', name: 'Shinko 3.5 MW Steam Turbine', costSharePct: 0.25, residualSharePct: 0.1, usefulLifeMonths: 144 },
          { suffix: 'STR', name: 'Horizontal Sterilizer & Thresher', costSharePct: 0.2, residualSharePct: 0.08, usefulLifeMonths: 120 },
          { suffix: 'SCR', name: 'Screw Press & Clarifier Decanter', costSharePct: 0.15, residualSharePct: 0.05, usefulLifeMonths: 60 },
        ],
        hasInsurance: { provider: 'Jasindo Industrial Agro Risk', premiumRate: 0.013 },
        maintenance: {
          type: 'PREVENTIVE',
          description: 'Annual boiler tube descaling & steam turbine governor calibration',
          partsCost: 110_000_000,
          laborCost: 48_000_000,
          downtimeHours: 16,
          status: 'COMPLETED',
        },
        verification: { condition: 'GOOD', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'TANK',
        codeSuffix: 'TANK-15K',
        name: 'CPO Heated Bulk Storage Tank Farm (3x 5,000 MT)',
        description: 'Insulated mild-steel CPO storage tanks with steam heating coils',
        branch: 'Pelabuhan Dumai',
        department: 'Bulking & Storage',
        costCenter: 'CC-G30',
        profitCenter: 'PC-G03',
        location: 'Tank Farm Pier 1',
        custodian: 'Hasan Basri',
        manufacturer: 'Krakatau Engineering',
        brand: 'KE-Storage',
        model: 'API-650-5K',
        acquisitionDate: '2025-01-01',
        acquisitionCost: 22_500_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 180,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 23,
        utilizationPct: 86.0,
        vendorName: 'PT Krakatau Engineering',
        isRevalued: { upliftRatio: 1.11, valuer: 'KJPP Antonius & Rekan' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'EST-F',
        codeSuffix: 'FFB-FL12',
        name: 'Estate FFB Tractor & Mechanical Grabber Fleet (12 Units)',
        description: '4WD agricultural tractors and hydraulic FFB infield loaders',
        branch: 'Estate Kampar',
        department: 'Estate Logistics',
        costCenter: 'CC-G20',
        profitCenter: 'PC-G02',
        location: 'Afdeling 1–4 Depot',
        custodian: 'Suherman Lubis',
        manufacturer: 'John Deere',
        brand: 'John Deere',
        model: '6110B',
        acquisitionDate: '2025-06-01',
        acquisitionCost: 14_800_000_000,
        residualPct: 0.15,
        usefulLifeMonths: 72,
        ifrsUsefulLifeMonths: 84,
        fiscalUsefulLifeMonths: 48,
        method: 'UNITS_OF_PRODUCTION',
        monthsElapsed: 18,
        status: 'UNDER_MAINTENANCE',
        utilizationPct: 79.5,
        vendorName: 'PT Wahana Inti Selaras',
        maintenance: {
          type: 'CORRECTIVE',
          description: 'Hydraulic grabber arm weld reinforcement & 4WD front axle rebuild (3 units)',
          partsCost: 84_000_000,
          laborCost: 22_000_000,
          downtimeHours: 14,
          status: 'IN_PROGRESS',
        },
        verification: {
          actualLocationOverride: 'Afdeling 3 Workshop',
          condition: 'FAIR',
          discrepancyStatus: 'LOCATION_DISCREPANCY',
        },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'MILL',
        codeSuffix: 'KRN-01',
        name: 'Palm Kernel Crushing & Oil Extraction Plant',
        description: '150 TPD kernel ripple mill, expeller press, and PKO filter press',
        branch: 'PKS Riau Tengah',
        department: 'CPO Mill Operations',
        costCenter: 'CC-G10',
        profitCenter: 'PC-G01',
        location: 'Kernel Plant Annex',
        custodian: 'Ir. Mulyadi Siregar',
        manufacturer: 'Modipalm',
        brand: 'Modipalm',
        model: 'PK-150TPD',
        acquisitionDate: '2025-04-01',
        acquisitionCost: 9_600_000_000,
        residualPct: 0.1,
        usefulLifeMonths: 120,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 20,
        utilizationPct: 88.0,
        vendorName: 'PT Mesin Agro Nusantara',
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'EST-F',
        codeSuffix: 'TRK-OLD',
        name: 'Legacy FFB Dump Truck Trio (Retired Fleet)',
        description: 'Older 6-wheeler tipper trucks retired during estate fleet modernization',
        branch: 'Estate Kampar',
        department: 'Estate Logistics',
        costCenter: 'CC-G20',
        profitCenter: 'PC-G02',
        location: 'Estate Disposal Yard',
        custodian: 'Suherman Lubis',
        manufacturer: 'Hino',
        brand: 'Hino',
        model: 'Ranger FM',
        acquisitionDate: '2022-05-01',
        acquisitionCost: 2_100_000_000,
        residualPct: 0.15,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 51,
        utilizationPct: 0,
        vendorName: 'PT Hino Motors Sales',
        isDisposed: { disposalType: 'SALE', proceedsRatio: 1.2 },
      },
      {
        targetEntityIndex: 0,
        categoryCode: 'TANK',
        codeSuffix: 'AGR-GIS',
        name: 'Plantation Drone Lidar & Mill SCADA Cluster',
        description: 'Precision agronomy satellite/drone analytics and mill OER telemetry hub',
        branch: 'Jakarta HQ',
        department: 'Corporate Finance',
        costCenter: 'CC-100',
        profitCenter: 'PC-100',
        location: 'Graha Sawit Jakarta',
        custodian: 'Lestari Putri',
        manufacturer: 'DJI Enterprise & Siemens',
        brand: 'WinCC',
        model: 'AgroSCADA-V3',
        acquisitionDate: '2026-01-01',
        acquisitionCost: 1_500_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 11,
        utilizationPct: 90.0,
        vendorName: 'PT Solusi Agritech',
      },
    ],
    leases: [
      {
        targetEntityIndex: 2,
        suffix: 'CPO-TKR',
        title: 'CPO Insulated Road Tanker Fleet Lease (18 Units)',
        lessorName: 'PT Transportasi Cairan Nusantara',
        assetDescription: '18x 25-Ton Stainless Heated CPO Tanker Trucks PKS–Dumai Corridor',
        commencementDate: '2026-01-01',
        endDate: '2029-12-31',
        leaseTermMonths: 48,
        paymentAmount: 315_000_000,
        paymentFrequency: 'MONTHLY',
        paymentTiming: 'BEGINNING',
        discountRateAnnualPct: 9.2,
        paidPeriods: 11,
        renewalOptionNotes: 'Dedicated route exclusivity satisfies PSAK 116 right-to-direct-use criteria',
      },
      {
        targetEntityIndex: 1,
        suffix: 'BLK-DMI',
        title: 'Dumai Export Jetty Bulking Terminal Tank Lease',
        lessorName: 'PT Pelabuhan Energi Sumatera',
        assetDescription: '2x 8,000 MT Export Loading Shore Tanks & Jetty Pipeline',
        commencementDate: '2026-01-01',
        endDate: '2030-12-31',
        leaseTermMonths: 60,
        paymentAmount: 840_000_000,
        paymentFrequency: 'QUARTERLY',
        paymentTiming: 'END',
        discountRateAnnualPct: 9.5,
        paidPeriods: 3,
        renewalOptionNotes: '3-year extension option upon export quota renewal',
      },
    ],
    cips: [
      {
        targetEntityIndex: 1,
        suffix: 'BIOGAS-2MW',
        projectName: 'POME Methane Capture & 2.4 MW Biogas Power Plant',
        categoryCode: 'MILL',
        budgetAmount: 18_500_000_000,
        materialCost: 10_600_000_000,
        laborCost: 2_100_000_000,
        contractorCost: 3_950_000_000,
        overheadCost: 750_000_000,
        progressPct: 95,
        status: 'READY_TO_CAPITALIZE',
      },
      {
        targetEntityIndex: 1,
        suffix: 'REFIN-1',
        projectName: 'Fractionation & Palm Olein Refinery Expansion',
        categoryCode: 'MILL',
        budgetAmount: 26_000_000_000,
        materialCost: 9_800_000_000,
        laborCost: 2_200_000_000,
        contractorCost: 4_100_000_000,
        overheadCost: 680_000_000,
        progressPct: 62,
        status: 'IN_PROGRESS',
      },
    ],
    acquisitions: [
      {
        targetEntityIndex: 1,
        suffix: 'NIR-OER',
        assetName: 'Inline NIR Oil Extraction Rate (OER) & Moisture Sensor Suite',
        categoryCode: 'MILL',
        vendorName: 'PT Bruker Indonesia',
        purchasePrice: 1_850_000_000,
        freightCost: 40_000_000,
        installationCost: 120_000_000,
        professionalFees: 35_000_000,
        testingCosts: 30_000_000,
        sitePrepCosts: 25_000_000,
        assessmentResult: 'CAPITALIZE',
        status: 'APPROVED',
      },
    ],
    capex: [
      { targetEntityIndex: 1, department: 'CPO Mill Operations', categoryName: 'Biogas & Refinery', budgetAmount: 48_000_000_000, committedAmount: 17_400_000_000, actualAmount: 26_200_000_000 },
      { targetEntityIndex: 2, department: 'Estate Logistics', categoryName: 'Harvesting Fleet', budgetAmount: 18_000_000_000, committedAmount: 2_100_000_000, actualAmount: 14_800_000_000 },
    ],
    aiInsight: {
      title: 'Biogas Plant Capitalization & Screw Press Component Wear',
      whatSummary:
        'Proyek CIP POME Biogas Power Plant 2.4 MW telah mencapai 95% progres (Rp17,4M akumulasi biaya), sementara komponen Screw Press di PKS Riau memasuki paruh kedua umur ekonomis 60 bulan.',
      soWhatImpact:
        'Kapitalisasi Biogas Plant akan memangkas biaya diesel genset PKS hingga Rp420 juta/bulan sekaligus menghasilkan kredit karbon terukur.',
      whyCause:
        'Tingkat produksi TBS puncak kuartal IV mempercepat keausan komponen press sedangkan instalasi scrubber H2S biogas baru selesai uji beban.',
      nowWhatAction:
        'Lakukan kapitalisasi CIP Biogas Plant sebelum tutup buku Desember 2026 dan jadwalkan pengadaan komponen pengganti Screw Press dalam anggaran Q1 2027.',
    },
  },

  RENEWABLE: {
    code: 'RENEWABLE',
    shortPrefix: 'REN',
    name: 'Energi Terbarukan & Pembangkit',
    sectorLabel: 'Geothermal, Hydro & Utility Solar PV',
    holdingName: 'PT Surya Hidro Mandiri Tbk',
    subsidiaries: [
      { codeSuffix: 'GEO', name: 'PT Panas Bumi Nusantara Energi', focus: '30 MW geothermal steam turbine & brine reinjection wellfield', capThreshold: 25_000_000 },
      { codeSuffix: 'SOL', name: 'PT Surya & Hidro Pembangkit', focus: 'Floating solar PV farm & run-of-river hydro turbines', capThreshold: 15_000_000 },
    ],
    headlineDescription:
      'Simulasi pembangkit energi terbarukan (PLTP Panas Bumi, PLTA Hidro, dan PLTS Terapung): turbin uap geothermal dengan komponen rotor/stator/cooling tower, depresiasi fiskal dipercepat (tax facility), CIP gardu induk 150kV, serta sewa lahan koridor transmisi PSAK 116.',
    assetHighlights: [
      '30 MW Geothermal Steam Turbine-Generator Unit #1 (4 Komponen)',
      '25 MWp Floating Solar PV Array & Central Inverter Stations',
      '18 MW Run-of-River Francis Hydro Turbine & Penstock',
      '150kV Gas-Insulated Substation & Step-Up Transformer',
    ],
    leaseHighlights: [
      'Geothermal Wellpad & Steam Corridor Land Lease (Annual)',
      'Reservoir Surface Mooring & Solar Concession Lease (Quarterly)',
    ],
    accountingFocus: 'Renewable Tax Facility Fiscal Divergence · Turbine Rotor Overhaul · Decommissioning Restoration Lease',
    estimatedPortfolioIdr: 224_000_000_000,
    baseRecordProfile: { assets: 6, components: 4, leases: 2, cipProjects: 2 },
    departments: [
      { code: 'GEO', name: 'Geothermal Generation', costCenter: 'CC-R10', profitCenter: 'PC-R01', branch: 'Kamojang Field', location: 'Powerhouse Unit 1' },
      { code: 'SOL', name: 'Solar & Hydro Plant', costCenter: 'CC-R20', profitCenter: 'PC-R02', branch: 'Cirata Reservoir', location: 'Floating Array West' },
      { code: 'GRD', name: 'Grid & Substation', costCenter: 'CC-R30', profitCenter: 'PC-R03', branch: 'Jawa Barat Grid', location: 'GIS 150kV Bay 2' },
    ],
    categories: [
      { code: 'TURB', name: 'Power Turbines & Generators', defaultUsefulLifeMonths: 240, defaultMethod: 'COMPONENT_BASED', defaultResidualPct: '5.0000', glAssetAccount: '1520-Power Turbines', glAccumDeprAccount: '1592-Accum Depr Turbines', glDeprExpenseAccount: '6120-Power Depr Expense' },
      { code: 'PV', name: 'Solar PV & Inverters', defaultUsefulLifeMonths: 240, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '5.0000', glAssetAccount: '1510-Solar PV Plant', glAccumDeprAccount: '1591-Accum Depr PV', glDeprExpenseAccount: '6110-Solar Depr Expense' },
      { code: 'GRID', name: 'Substation & Transmission', defaultUsefulLifeMonths: 180, defaultMethod: 'STRAIGHT_LINE', defaultResidualPct: '5.0000', glAssetAccount: '1530-Grid Assets', glAccumDeprAccount: '1593-Accum Depr Grid', glDeprExpenseAccount: '6130-Grid Depr Expense' },
    ],
    assets: [
      {
        targetEntityIndex: 1,
        categoryCode: 'TURB',
        codeSuffix: 'GEO30-01',
        name: '30 MW Geothermal Steam Turbine-Generator Unit #1',
        description: 'Dry-steam single-flash geothermal turbine with modular rotor, stator, and cooling tower',
        branch: 'Kamojang Field',
        department: 'Geothermal Generation',
        costCenter: 'CC-R10',
        profitCenter: 'PC-R01',
        location: 'Powerhouse Unit 1',
        custodian: 'Ir. Aditya Pratama',
        manufacturer: 'Fuji Electric',
        brand: 'Fuji Electric',
        model: 'GeoTurb-30MW',
        acquisitionDate: '2024-05-01',
        acquisitionCost: 112_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 240,
        ifrsUsefulLifeMonths: 300,
        fiscalUsefulLifeMonths: 96,
        method: 'COMPONENT_BASED',
        monthsElapsed: 31,
        utilizationPct: 96.4,
        vendorName: 'Fuji Electric & Sumitomo Consortium',
        components: [
          { suffix: 'RTR', name: 'Titanium-Blade Steam Turbine Rotor', costSharePct: 0.35, residualSharePct: 0.05, usefulLifeMonths: 144 },
          { suffix: 'GEN', name: '35 MVA Synchronous Generator Stator', costSharePct: 0.3, residualSharePct: 0.05, usefulLifeMonths: 240 },
          { suffix: 'CLG', name: 'Induced-Draft Cooling Tower & Condenser', costSharePct: 0.2, residualSharePct: 0.03, usefulLifeMonths: 120 },
          { suffix: 'SEP', name: 'Steam Separator & Brine Scrubber', costSharePct: 0.15, residualSharePct: 0.02, usefulLifeMonths: 96 },
        ],
        hasInsurance: { provider: 'Swiss Re & Tugu Energy Power', premiumRate: 0.011 },
        maintenance: {
          type: 'PREVENTIVE',
          description: 'Silica scale cleaning on separator & generator brush gear inspection',
          partsCost: 160_000_000,
          laborCost: 65_000_000,
          downtimeHours: 12,
          status: 'COMPLETED',
        },
        verification: { condition: 'EXCELLENT', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'PV',
        codeSuffix: 'FPV25-01',
        name: '25 MWp Floating Solar PV Array & Central Inverters',
        description: 'Bifacial N-Type TOPCon modules on HDPE pontoons with 1500V central inverters',
        branch: 'Cirata Reservoir',
        department: 'Solar & Hydro Plant',
        costCenter: 'CC-R20',
        profitCenter: 'PC-R02',
        location: 'Floating Array West Sector',
        custodian: 'Dewi Anggraini',
        manufacturer: 'LONGi & Sungrow',
        brand: 'Sungrow',
        model: 'SG3125HV-PV',
        acquisitionDate: '2025-03-01',
        acquisitionCost: 48_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 240,
        ifrsUsefulLifeMonths: 300,
        fiscalUsefulLifeMonths: 96,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 21,
        utilizationPct: 88.2,
        vendorName: 'PT Masdar Energi Nusantara',
        hasInsurance: { provider: 'Allianz Renewable Weather Risk', premiumRate: 0.009 },
        verification: { condition: 'EXCELLENT', discrepancyStatus: 'MATCHED' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'TURB',
        codeSuffix: 'HYD18-01',
        name: '18 MW Run-of-River Francis Hydro Turbine & Penstock',
        description: 'Medium-head hydroelectric turbine generator and intake trash-rack gate',
        branch: 'Cirata Reservoir',
        department: 'Solar & Hydro Plant',
        costCenter: 'CC-R20',
        profitCenter: 'PC-R02',
        location: 'Intake Weir & Spillway',
        custodian: 'Gunawan Wibisono',
        manufacturer: 'Andritz Hydro',
        brand: 'Andritz',
        model: 'Francis-18MW',
        acquisitionDate: '2024-10-01',
        acquisitionCost: 39_500_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 240,
        ifrsUsefulLifeMonths: 240,
        fiscalUsefulLifeMonths: 192,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 26,
        status: 'UNDER_MAINTENANCE',
        utilizationPct: 79.0,
        vendorName: 'PT Andritz Hydro Indonesia',
        maintenance: {
          type: 'CORRECTIVE',
          description: 'Wicket gate servo linkage bushing replacement after monsoon silt',
          partsCost: 135_000_000,
          laborCost: 42_000_000,
          downtimeHours: 28,
          status: 'IN_PROGRESS',
        },
      },
      {
        targetEntityIndex: 1,
        categoryCode: 'GRID',
        codeSuffix: 'GIS150-01',
        name: '150kV Gas-Insulated Substation & 40 MVA Step-Up Transformer',
        description: 'Grid interconnection switchyard linking geothermal unit to PLN 150kV grid',
        branch: 'Jawa Barat Grid',
        department: 'Grid & Substation',
        costCenter: 'CC-R30',
        profitCenter: 'PC-R03',
        location: 'GIS 150kV Bay 2',
        custodian: 'Ir. Aditya Pratama',
        manufacturer: 'Hitachi Energy',
        brand: 'Hitachi',
        model: 'ELK-14 150kV',
        acquisitionDate: '2024-06-01',
        acquisitionCost: 19_000_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 180,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 30,
        utilizationPct: 98.0,
        vendorName: 'PT Hitachi Energy Indonesia',
        isRevalued: { upliftRatio: 1.09, valuer: 'KJPP Susanto & Rekan' },
      },
      {
        targetEntityIndex: 2,
        categoryCode: 'PV',
        codeSuffix: 'INV-OLD',
        name: 'Legacy String Inverter Bank 2 MW (Decommissioned)',
        description: 'First-generation string inverters replaced during HV upgrade',
        branch: 'Cirata Reservoir',
        department: 'Solar & Hydro Plant',
        costCenter: 'CC-R20',
        profitCenter: 'PC-R02',
        location: 'Decommissioned Storage',
        custodian: 'Dewi Anggraini',
        manufacturer: 'SMA Solar',
        brand: 'Sunny Tripower',
        model: 'STP-60',
        acquisitionDate: '2022-04-01',
        acquisitionCost: 2_300_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        monthsElapsed: 51,
        utilizationPct: 0,
        vendorName: 'PT Surya Sistem',
        isDisposed: { disposalType: 'SCRAPPING', proceedsRatio: 0.4 },
      },
      {
        targetEntityIndex: 0,
        categoryCode: 'GRID',
        codeSuffix: 'EMS-HQ',
        name: 'National Green Dispatch & I-REC Telemetry Center',
        description: 'Real-time PPA metering, SCADA forecasting & carbon registry platform',
        branch: 'Jakarta HQ',
        department: 'Corporate Finance',
        costCenter: 'CC-100',
        profitCenter: 'PC-100',
        location: 'Menara Energi Hijau',
        custodian: 'Rama Kusuma',
        manufacturer: 'GE Vernova',
        brand: 'GE Digital',
        model: 'GridOS-EMS',
        acquisitionDate: '2026-01-01',
        acquisitionCost: 3_200_000_000,
        residualPct: 0.05,
        usefulLifeMonths: 60,
        method: 'DOUBLE_DECLINING',
        monthsElapsed: 11,
        utilizationPct: 95.0,
        vendorName: 'PT GE Vernova Indonesia',
      },
    ],
    leases: [
      {
        targetEntityIndex: 1,
        suffix: 'WELL-PAD',
        title: 'Geothermal Wellpad & High-Pressure Steam Corridor Land Lease',
        lessorName: 'Perhutani & Pemerintah Daerah Jabar',
        assetDescription: '42 Hectares wellfield surface access and insulated steam pipeline corridor',
        commencementDate: '2026-01-01',
        endDate: '2035-12-31',
        leaseTermMonths: 120,
        paymentAmount: 2_250_000_000,
        paymentFrequency: 'ANNUAL',
        paymentTiming: 'BEGINNING',
        discountRateAnnualPct: 8.75,
        restorationObligation: 1_800_000_000,
        paidPeriods: 1,
        renewalOptionNotes: 'Includes well-abandonment & site reforestation restoration obligation at PPA end',
      },
      {
        targetEntityIndex: 2,
        suffix: 'RES-MOO',
        title: 'Cirata Reservoir Surface Concession & Mooring Lease',
        lessorName: 'PT Pembangkitan Jasa Tirta',
        assetDescription: 'Water surface rights for 25 MWp floating solar anchors and DC cable trench',
        commencementDate: '2026-01-01',
        endDate: '2030-12-31',
        leaseTermMonths: 60,
        paymentAmount: 410_000_000,
        paymentFrequency: 'QUARTERLY',
        paymentTiming: 'END',
        discountRateAnnualPct: 8.5,
        paidPeriods: 3,
        renewalOptionNotes: 'Aligned with 25-year PLN Power Purchase Agreement phase 1',
      },
    ],
    cips: [
      {
        targetEntityIndex: 2,
        suffix: 'BESS-20',
        projectName: '20 MWh Grid-Scale Battery Energy Storage System (BESS)',
        categoryCode: 'GRID',
        budgetAmount: 32_000_000_000,
        materialCost: 21_400_000_000,
        laborCost: 2_500_000_000,
        contractorCost: 5_200_000_000,
        overheadCost: 980_000_000,
        progressPct: 94,
        status: 'READY_TO_CAPITALIZE',
      },
      {
        targetEntityIndex: 1,
        suffix: 'REINJ-W4',
        projectName: 'Geothermal Brine Reinjection Well #4 & Piping Network',
        categoryCode: 'TURB',
        budgetAmount: 28_000_000_000,
        materialCost: 9_600_000_000,
        laborCost: 3_100_000_000,
        contractorCost: 5_400_000_000,
        overheadCost: 720_000_000,
        progressPct: 67,
        status: 'IN_PROGRESS',
      },
    ],
    acquisitions: [
      {
        targetEntityIndex: 1,
        suffix: 'DRONE-TH',
        assetName: 'Autonomous Thermal & Corona Inspection Drone System',
        categoryCode: 'GRID',
        vendorName: 'PT Terra Drone Indonesia',
        purchasePrice: 1_250_000_000,
        freightCost: 20_000_000,
        installationCost: 85_000_000,
        professionalFees: 30_000_000,
        testingCosts: 25_000_000,
        sitePrepCosts: 10_000_000,
        assessmentResult: 'CAPITALIZE',
        status: 'APPROVED',
      },
    ],
    capex: [
      { targetEntityIndex: 1, department: 'Geothermal Generation', categoryName: 'Wellfield & Turbines', budgetAmount: 65_000_000_000, committedAmount: 18_820_000_000, actualAmount: 38_000_000_000 },
      { targetEntityIndex: 2, department: 'Solar & Hydro Plant', categoryName: 'BESS & Solar PV', budgetAmount: 45_000_000_000, committedAmount: 30_080_000_000, actualAmount: 12_500_000_000 },
    ],
    aiInsight: {
      title: 'Accelerated Fiscal Tax Depreciation Shield & BESS 20MWh Readiness',
      whatSummary:
        'Skema penyusutan fiskal dipercepat atas fasilitas pembangkit panas bumi dan PLTS menciptakan selisih temporer pajak tangguhan signifikan terhadap pembukuan PSAK/IFRS, sementara proyek 20 MWh BESS telah siap dikapitalisasi (94%).',
      soWhatImpact:
        'Ketersediaan BESS akan mengoptimalkan penyerapan daya puncak dan mencegah curtailment sebesar 14% selama jam beban siang.',
      whyCause:
        'Insentif pajak energi terbarukan mempercepat pengakuan beban penyusutan fiskal menjadi 8 tahun dibanding umur komersial 20–25 tahun.',
      nowWhatAction:
        'Segera selesaikan serah terima komersial CIP 20 MWh BESS dan reviu jadwal perbaikan Hydro Francis Wicket Gate sebelum puncak musim hujan.',
    },
  },
};

export interface SimulationCatalogResponse {
  industries: (IndustryCatalogItem & {
    activeDeployment: {
      organizationId: string;
      organizationCode: string;
      holdingCompanyId: string;
      holdingName: string;
      companyCount: number;
      assetCount: number;
    } | null;
  })[];
}

export async function getIndustrySimulationCatalog(userId: string): Promise<SimulationCatalogResponse> {
  const memberships = await db
    .select()
    .from(companyMemberships)
    .where(eq(companyMemberships.userId, userId));
  const userCompanyIds = new Set(memberships.map((m) => m.companyId));

  const allOrgs = await db.select().from(organizations);
  const allCompanies = await db.select().from(companies);
  const allAssets = await db
    .select({ id: assets.id, companyId: assets.companyId })
    .from(assets);

  const industries = Object.values(INDUSTRY_BLUEPRINTS).map((bp) => {
    const {
      departments: _d,
      categories: _c,
      assets: _a,
      leases: _l,
      cips: _p,
      acquisitions: _q,
      capex: _x,
      aiInsight: _i,
      ...publicMeta
    } = bp;

    // Find matching organization where user is a member of its holding/subsidiary
    const matchingOrg = allOrgs.find((o) => o.code.startsWith(`SIM-${bp.code}`));
    let activeDeployment: SimulationCatalogResponse['industries'][0]['activeDeployment'] = null;

    if (matchingOrg) {
      const orgCompanies = allCompanies.filter(
        (c) => c.organizationId === matchingOrg.id && userCompanyIds.has(c.id)
      );
      if (orgCompanies.length > 0) {
        const holding = orgCompanies.find((c) => c.isHolding) || orgCompanies[0];
        const orgCompIds = new Set(orgCompanies.map((c) => c.id));
        const assetCount = allAssets.filter((a) => orgCompIds.has(a.companyId)).length;
        activeDeployment = {
          organizationId: matchingOrg.id,
          organizationCode: matchingOrg.code,
          holdingCompanyId: holding.id,
          holdingName: holding.name,
          companyCount: orgCompanies.length,
          assetCount,
        };
      }
    }

    return {
      ...publicMeta,
      activeDeployment,
    };
  });

  return { industries };
}

export async function deleteIndustrySimulation(
  industryCode: IndustryCode,
  userId: string,
  userEmail: string
) {
  const targetPrefix = `SIM-${industryCode}`;
  const matchingOrgs = await db
    .select()
    .from(organizations)
    .where(like(organizations.code, `${targetPrefix}%`));

  if (!matchingOrgs.length) {
    return { deletedOrganizations: 0, deletedCompanies: 0 };
  }

  let deletedOrgs = 0;
  let deletedComps = 0;

  await db.transaction(async (tx) => {
    for (const org of matchingOrgs) {
      const orgCompanies = await tx
        .select()
        .from(companies)
        .where(eq(companies.organizationId, org.id));

      const compIds = orgCompanies.map((c) => c.id);
      if (compIds.length > 0) {
        // Verify the calling user has membership on at least one company in this simulated org
        const userAccess = await tx
          .select()
          .from(companyMemberships)
          .where(eq(companyMemberships.userId, userId));
        const userCompSet = new Set(userAccess.map((m) => m.companyId));
        const authorized = compIds.some((id) => userCompSet.has(id));
        if (!authorized) {
          continue;
        }

        // Delete in strict reverse foreign-key dependency order
        const jEntries = await tx
          .select({ id: journalEntries.id })
          .from(journalEntries)
          .where(inArray(journalEntries.companyId, compIds));
        const jIds = jEntries.map((j) => j.id);
        if (jIds.length > 0) {
          await tx.delete(journalLines).where(inArray(journalLines.journalEntryId, jIds));
          await tx.delete(journalEntries).where(inArray(journalEntries.id, jIds));
        }

        await tx.delete(accountingEvents).where(inArray(accountingEvents.companyId, compIds));
        await tx.delete(depreciationSchedules).where(inArray(depreciationSchedules.companyId, compIds));
        await tx.delete(depreciationRuns).where(inArray(depreciationRuns.companyId, compIds));

        await tx.delete(assetComponents).where(inArray(assetComponents.companyId, compIds));
        await tx.delete(assetBooks).where(inArray(assetBooks.companyId, compIds));
        await tx.delete(assetAcquisitions).where(inArray(assetAcquisitions.companyId, compIds));
        await tx.delete(assetTransfers).where(inArray(assetTransfers.companyId, compIds));
        await tx.delete(maintenanceWorkOrders).where(inArray(maintenanceWorkOrders.companyId, compIds));
        await tx.delete(physicalVerifications).where(inArray(physicalVerifications.companyId, compIds));
        await tx.delete(impairmentRevaluations).where(inArray(impairmentRevaluations.companyId, compIds));
        await tx.delete(disposalTransactions).where(inArray(disposalTransactions.companyId, compIds));
        await tx.delete(insurancePolicies).where(inArray(insurancePolicies.companyId, compIds));

        await tx.delete(assets).where(inArray(assets.companyId, compIds));
        await tx.delete(cipProjects).where(inArray(cipProjects.companyId, compIds));
        await tx.delete(assetCategories).where(inArray(assetCategories.companyId, compIds));

        await tx.delete(leaseAmortizationSchedules).where(inArray(leaseAmortizationSchedules.companyId, compIds));
        await tx.delete(leaseModifications).where(inArray(leaseModifications.companyId, compIds));
        await tx.delete(leaseContracts).where(inArray(leaseContracts.companyId, compIds));

        await tx.delete(capexBudgets).where(inArray(capexBudgets.companyId, compIds));
        await tx.delete(approvalRequests).where(inArray(approvalRequests.companyId, compIds));
        await tx.delete(integrationLogs).where(inArray(integrationLogs.companyId, compIds));
        await tx.delete(aiInsights).where(inArray(aiInsights.companyId, compIds));
        await tx.delete(auditLogs).where(inArray(auditLogs.companyId, compIds));

        await tx.delete(accountingPolicies).where(inArray(accountingPolicies.companyId, compIds));
        await tx.delete(accountingPeriods).where(inArray(accountingPeriods.companyId, compIds));
        await tx.delete(accountingBooks).where(inArray(accountingBooks.companyId, compIds));
        await tx.delete(departments).where(inArray(departments.companyId, compIds));
        await tx.delete(companyMemberships).where(inArray(companyMemberships.companyId, compIds));
        await tx.delete(companies).where(inArray(companies.id, compIds));
        deletedComps += compIds.length;
      }

      await tx.delete(organizations).where(eq(organizations.id, org.id));
      deletedOrgs += 1;
    }

    // Log deletion to user's remaining primary company if any exists
    const remaining = await tx
      .select()
      .from(companyMemberships)
      .where(eq(companyMemberships.userId, userId))
      .limit(1);
    if (remaining[0]) {
      await tx.insert(auditLogs).values({
        userId,
        userEmail,
        companyId: remaining[0].companyId,
        action: 'SIMULATION_CLEARED',
        entity: 'organizations',
        recordId: targetPrefix,
        reason: `Cleared simulated dataset for industry ${industryCode}`,
      });
    }
  });

  return { deletedOrganizations: deletedOrgs, deletedCompanies: deletedComps };
}

export interface RunSimulationParams {
  industryCode: IndustryCode;
  userId: string;
  userEmail: string;
  scaleMode: SimulationScaleMode;
  includeDecDepreciationRun: boolean;
  replaceExisting: boolean;
}

export async function runIndustrySimulation(params: RunSimulationParams) {
  const bp = INDUSTRY_BLUEPRINTS[params.industryCode];
  if (!bp) {
    throw new Error(`Unsupported industry code: ${params.industryCode}`);
  }

  if (params.replaceExisting) {
    await deleteIndustrySimulation(params.industryCode, params.userId, params.userEmail);
  }

  // Determine collision-free org code and short prefix
  const existingSame = await db
    .select()
    .from(organizations)
    .where(like(organizations.code, `SIM-${bp.code}%`));

  const runIdx = existingSame.length + 1;
  const runSuffix = existingSame.length === 0 ? '' : `-R${runIdx}`;
  const orgCode = `SIM-${bp.code}${runSuffix}`;
  const prefix = existingSame.length === 0 ? bp.shortPrefix : `${bp.shortPrefix}${runIdx}`;

  // 1. Create Organization + Holding + Subsidiaries
  const [org] = await db
    .insert(organizations)
    .values({
      code: orgCode,
      name: `${bp.name} Simulation`,
      holdingName: bp.holdingName,
      reportingCurrency: 'IDR',
    })
    .returning();

  const [holding] = await db
    .insert(companies)
    .values({
      organizationId: org.id,
      code: `${prefix}-HLD`,
      name: bp.holdingName,
      legalName: bp.holdingName,
      taxId: `9${Math.floor(1 + Math.random() * 8)}.${Math.floor(100 + Math.random() * 899)}.${Math.floor(100 + Math.random() * 899)}.1-091.000`,
      functionalCurrency: 'IDR',
      reportingCurrency: 'IDR',
      capitalizationThreshold: '10000000.00',
      isHolding: true,
    })
    .returning();

  const createdSubs: (typeof companies.$inferSelect)[] = [];
  for (const sub of bp.subsidiaries) {
    const [createdSub] = await db
      .insert(companies)
      .values({
        organizationId: org.id,
        parentCompanyId: holding.id,
        code: `${prefix}-${sub.codeSuffix}`,
        name: sub.name,
        legalName: sub.name,
        taxId: `8${Math.floor(1 + Math.random() * 8)}.${Math.floor(100 + Math.random() * 899)}.${Math.floor(100 + Math.random() * 899)}.2-092.000`,
        functionalCurrency: 'IDR',
        reportingCurrency: 'IDR',
        capitalizationThreshold: sub.capThreshold.toFixed(2),
        isHolding: false,
      })
      .returning();
    createdSubs.push(createdSub);
  }

  const entityList = [holding, ...createdSubs];
  const booksByCompany = new Map<string, (typeof accountingBooks.$inferSelect)[]>();
  const categoriesByCompany = new Map<string, Map<string, typeof assetCategories.$inferSelect>>();

  // 2. Memberships, Departments, Triple Books, Periods (all OPEN initially so historical journals can post cleanly), Policies, Categories
  const lockedPeriodIds: string[] = [];

  for (const comp of entityList) {
    await db.insert(companyMemberships).values({
      userId: params.userId,
      companyId: comp.id,
      role: comp.isHolding ? 'CFO' : 'CONTROLLER',
      department: 'Finance & Asset Control',
      branch: 'Corporate HQ',
    });

    await db.insert(departments).values(
      bp.departments.map((d) => ({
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
        { companyId: comp.id, bookCode: 'FISCAL', bookName: 'Tax Fiscal Reconciliation Book', standard: 'UU PPh / PMK Fiskal', isPrimary: false },
      ])
      .returning();
    booksByCompany.set(comp.id, insertedBooks);

    const insertedPeriods = await db
      .insert(accountingPeriods)
      .values([
        { companyId: comp.id, periodCode: '2026-10', fiscalYear: 2026, periodMonth: 10, startDate: '2026-10-01', endDate: '2026-10-31', status: 'OPEN' },
        { companyId: comp.id, periodCode: '2026-11', fiscalYear: 2026, periodMonth: 11, startDate: '2026-11-01', endDate: '2026-11-30', status: 'OPEN' },
        { companyId: comp.id, periodCode: '2026-12', fiscalYear: 2026, periodMonth: 12, startDate: '2026-12-01', endDate: '2026-12-31', status: 'OPEN' },
      ])
      .returning();

    for (const p of insertedPeriods) {
      if (p.periodCode !== '2026-12') lockedPeriodIds.push(p.id);
    }

    await db.insert(accountingPolicies).values([
      {
        companyId: comp.id,
        bookCode: 'PSAK',
        policyName: `${bp.name} — PSAK Commercial Policy`,
        version: '2026.1',
        effectiveDate: '2026-01-01',
        assetCategory: bp.categories[0].code,
        depreciationMethod: bp.categories[0].defaultMethod,
        usefulLifeMonths: bp.categories[0].defaultUsefulLifeMonths,
        residualPct: bp.categories[0].defaultResidualPct,
        convention: 'FULL_MONTH',
        revaluationModel: true,
      },
      {
        companyId: comp.id,
        bookCode: 'IFRS',
        policyName: `${bp.name} — IFRS Group Policy`,
        version: '2026.1',
        effectiveDate: '2026-01-01',
        assetCategory: bp.categories[0].code,
        depreciationMethod: 'STRAIGHT_LINE',
        usefulLifeMonths: bp.categories[0].defaultUsefulLifeMonths + 24,
        residualPct: bp.categories[0].defaultResidualPct,
        convention: 'FULL_MONTH',
        revaluationModel: false,
      },
      {
        companyId: comp.id,
        bookCode: 'FISCAL',
        policyName: `${bp.name} — Fiscal Tax Group`,
        version: '2026.1',
        effectiveDate: '2026-01-01',
        assetCategory: bp.categories[0].code,
        depreciationMethod: 'DOUBLE_DECLINING',
        usefulLifeMonths: 96,
        residualPct: '0.0000',
        convention: 'FULL_MONTH',
        revaluationModel: false,
      },
    ]);

    const insertedCats = await db
      .insert(assetCategories)
      .values(
        bp.categories.map((cat) => ({
          companyId: comp.id,
          code: cat.code,
          name: cat.name,
          defaultUsefulLifeMonths: cat.defaultUsefulLifeMonths,
          defaultMethod: cat.defaultMethod,
          defaultResidualPct: cat.defaultResidualPct,
          glAssetAccount: cat.glAssetAccount,
          glAccumDeprAccount: cat.glAccumDeprAccount,
          glDeprExpenseAccount: cat.glDeprExpenseAccount,
        }))
      )
      .returning();

    const catMap = new Map<string, typeof assetCategories.$inferSelect>();
    for (const c of insertedCats) catMap.set(c.code, c);
    categoriesByCompany.set(comp.id, catMap);
  }

  let totalAssetsInserted = 0;
  let totalComponentsInserted = 0;
  let totalLeasesInserted = 0;
  let totalJournalsPosted = 0;
  let totalCipsInserted = 0;
  let totalMaintenanceInserted = 0;

  // Build asset list (add additional fleet/plant clone units in ENTERPRISE_SCALE mode)
  const assetTemplates: (SimAssetSeed & { scaleCloneLabel?: string })[] = [...bp.assets];
  if (params.scaleMode === 'ENTERPRISE_SCALE') {
    const scalableTemplates = bp.assets.filter((a) => !a.isDisposed).slice(0, 4);
    scalableTemplates.forEach((tpl, i) => {
      assetTemplates.push({
        ...tpl,
        codeSuffix: `${tpl.codeSuffix}-U2`,
        name: `${tpl.name} — Unit #02 (Enterprise Fleet)`,
        acquisitionCost: round2(tpl.acquisitionCost * (0.9 + i * 0.04)),
        monthsElapsed: Math.max(4, tpl.monthsElapsed - 3),
        isDisposed: undefined,
        isImpaired: undefined,
        isRevalued: undefined,
        transfer: undefined,
        components: tpl.components ? tpl.components : undefined,
        scaleCloneLabel: 'U2',
      });
      assetTemplates.push({
        ...tpl,
        codeSuffix: `${tpl.codeSuffix}-U3`,
        name: `${tpl.name} — Unit #03 (Expansion Batch)`,
        acquisitionCost: round2(tpl.acquisitionCost * 0.85),
        monthsElapsed: Math.max(3, tpl.monthsElapsed - 5),
        isDisposed: undefined,
        isImpaired: undefined,
        isRevalued: undefined,
        transfer: undefined,
        components: undefined,
        scaleCloneLabel: 'U3',
      });
    });
  }

  // 3. Seed Assets, Components, Triple-Book Balances, Lifecycle Ops, and Journals
  for (const seed of assetTemplates) {
    const comp = entityList[Math.min(seed.targetEntityIndex, entityList.length - 1)];
    const cat = categoriesByCompany.get(comp.id)!.get(seed.categoryCode) || Array.from(categoriesByCompany.get(comp.id)!.values())[0];
    const companyBooks = booksByCompany.get(comp.id)!;

    const assetCode = `FA-${prefix}-${seed.codeSuffix}`;
    const cost = round2(seed.acquisitionCost);
    const residual = round2(cost * seed.residualPct);

    const [createdAsset] = await db
      .insert(assets)
      .values({
        companyId: comp.id,
        categoryId: cat.id,
        assetCode,
        assetName: seed.name,
        description: seed.description,
        branch: seed.branch,
        department: seed.department,
        costCenter: seed.costCenter,
        profitCenter: seed.profitCenter,
        location: seed.location,
        custodian: seed.custodian,
        manufacturer: seed.manufacturer,
        brand: seed.brand,
        model: seed.model,
        serialNumber: `SN-${prefix}-${seed.codeSuffix}`,
        barcode: `QR-${assetCode}`,
        acquisitionDate: seed.acquisitionDate,
        availableForUseDate: seed.acquisitionDate,
        acquisitionCost: cost.toFixed(2),
        residualValue: residual.toFixed(2),
        usefulLifeMonths: seed.usefulLifeMonths,
        depreciationMethod: seed.method,
        condition: seed.condition || (seed.status === 'UNDER_MAINTENANCE' ? 'FAIR' : 'EXCELLENT'),
        status: seed.isDisposed ? 'DISPOSED' : seed.status || 'IN_SERVICE',
        poNumber: `PO-${prefix}-${seed.codeSuffix}`,
        invoiceNumber: `INV-${prefix}-${seed.codeSuffix}`,
        vendorName: seed.vendorName,
        utilizationPct: seed.utilizationPct.toFixed(2),
      })
      .returning();

    totalAssetsInserted += 1;

    // Independent Components
    if (seed.components && seed.components.length > 0) {
      for (const cmp of seed.components) {
        const cmpCost = round2(cost * cmp.costSharePct);
        const cmpRes = round2(cmpCost * cmp.residualSharePct);
        let cmpAccum = 0;
        for (let m = 0; m < seed.monthsElapsed; m++) {
          const step = calculatePeriodDepreciation({
            cost: cmpCost,
            residualValue: cmpRes,
            usefulLifeMonths: cmp.usefulLifeMonths,
            method: 'STRAIGHT_LINE',
            accumulatedDepreciation: cmpAccum,
          });
          cmpAccum = step.newAccumulatedDepreciation;
        }
        await db.insert(assetComponents).values({
          assetId: createdAsset.id,
          companyId: comp.id,
          componentCode: `CMP-${prefix}-${seed.codeSuffix}-${cmp.suffix}`,
          componentName: cmp.name,
          cost: cmpCost.toFixed(2),
          residualValue: cmpRes.toFixed(2),
          usefulLifeMonths: cmp.usefulLifeMonths,
          depreciationMethod: 'STRAIGHT_LINE',
          accumulatedDepreciation: cmpAccum.toFixed(2),
          status: 'ACTIVE',
        });
        totalComponentsInserted += 1;
      }
    }

    // Triple-Book Asset Books (PSAK / IFRS / FISCAL)
    let psakNbvBeforeEvents = cost;
    for (const book of companyBooks) {
      const bookResidual = book.bookCode === 'FISCAL' ? 0 : residual;
      const bookLife =
        book.bookCode === 'IFRS' && seed.ifrsUsefulLifeMonths
          ? seed.ifrsUsefulLifeMonths
          : book.bookCode === 'FISCAL'
            ? seed.fiscalUsefulLifeMonths || 96
            : seed.usefulLifeMonths;
      const bookMethod = book.bookCode === 'FISCAL' ? 'DOUBLE_DECLINING' : seed.method;

      let accum = 0;
      for (let m = 0; m < seed.monthsElapsed; m++) {
        const step = calculatePeriodDepreciation({
          cost,
          residualValue: bookResidual,
          usefulLifeMonths: bookLife,
          method: bookMethod,
          accumulatedDepreciation: accum,
        });
        accum = step.newAccumulatedDepreciation;
      }

      let impairmentAmt = 0;
      let revalReserve = 0;
      let nbv = round2(Math.max(bookResidual, cost - accum));

      if (book.bookCode === 'PSAK') {
        psakNbvBeforeEvents = nbv;
      }

      if (seed.isImpaired && book.bookCode !== 'FISCAL') {
        const impCalc = calculateImpairment(nbv, round2(nbv * seed.isImpaired.fairValueRatio), round2(nbv * (seed.isImpaired.fairValueRatio - 0.03)));
        impairmentAmt = impCalc.impairmentLoss;
        nbv = impCalc.newCarryingAmount;

        if (book.bookCode === 'PSAK') {
          await db.insert(impairmentRevaluations).values({
            assetId: createdAsset.id,
            companyId: comp.id,
            eventType: 'IMPAIRMENT',
            bookCode: 'PSAK',
            assessmentDate: '2026-11-15',
            carryingAmountBefore: psakNbvBeforeEvents.toFixed(2),
            recoverableOrFairValue: impCalc.recoverableAmount.toFixed(2),
            adjustmentAmount: impCalc.impairmentLoss.toFixed(2),
            reserveDelta: '0.00',
            valuerOrCgu: seed.isImpaired.cgu,
            status: 'POSTED',
          });

          if (impCalc.impairmentLoss > 0) {
            await postBalancedJournalEvent({
              companyId: comp.id,
              bookCode: 'PSAK',
              sourceModule: 'VALUATION',
              sourceRecordId: createdAsset.id,
              eventType: 'IMPAIRMENT_LOSS',
              periodCode: '2026-11',
              postingDate: '2026-11-15',
              description: `PSAK 48 Impairment loss on ${assetCode} (${seed.isImpaired.cgu})`,
              idempotencyKey: `SIM-IMP-${createdAsset.id}`,
              userId: params.userId,
              userEmail: params.userEmail,
              adapter: 'GL',
              lines: [
                { accountCode: '6310', accountName: 'Impairment Loss — Fixed Assets', costCenter: seed.costCenter, debit: impCalc.impairmentLoss, credit: 0 },
                { accountCode: '1595', accountName: 'Accumulated Impairment Losses', costCenter: seed.costCenter, debit: 0, credit: impCalc.impairmentLoss },
              ],
            });
            totalJournalsPosted += 1;
          }
        }
      }

      if (seed.isRevalued && book.bookCode === 'PSAK') {
        const fairValue = round2(nbv * seed.isRevalued.upliftRatio);
        const uplift = round2(fairValue - nbv);
        revalReserve = uplift;
        nbv = fairValue;

        await db.insert(impairmentRevaluations).values({
          assetId: createdAsset.id,
          companyId: comp.id,
          eventType: 'REVALUATION',
          bookCode: 'PSAK',
          assessmentDate: '2026-11-20',
          carryingAmountBefore: psakNbvBeforeEvents.toFixed(2),
          recoverableOrFairValue: fairValue.toFixed(2),
          adjustmentAmount: uplift.toFixed(2),
          reserveDelta: uplift.toFixed(2),
          valuerOrCgu: seed.isRevalued.valuer,
          status: 'POSTED',
        });

        await postBalancedJournalEvent({
          companyId: comp.id,
          bookCode: 'PSAK',
          sourceModule: 'VALUATION',
          sourceRecordId: createdAsset.id,
          eventType: 'REVALUATION_SURPLUS',
          periodCode: '2026-11',
          postingDate: '2026-11-20',
          description: `PSAK 16 Revaluation uplift on ${assetCode} by ${seed.isRevalued.valuer}`,
          idempotencyKey: `SIM-REV-${createdAsset.id}`,
          userId: params.userId,
          userEmail: params.userEmail,
          adapter: 'GL',
          lines: [
            { accountCode: '1510', accountName: 'Fixed Asset — Revaluation Adjustment', costCenter: seed.costCenter, debit: uplift, credit: 0 },
            { accountCode: '3410', accountName: 'Revaluation Surplus (OCI Equity)', costCenter: seed.costCenter, debit: 0, credit: uplift },
          ],
        });
        totalJournalsPosted += 1;
      }

      if (seed.isDisposed && book.bookCode === 'PSAK') {
        const saleProceeds = round2(nbv * seed.isDisposed.proceedsRatio);
        const disposalCosts = seed.isDisposed.disposalType === 'SALE' ? round2(saleProceeds * 0.02) : 0;
        const dispCalc = calculateDisposal(nbv, saleProceeds, disposalCosts);

        await db.insert(disposalTransactions).values({
          assetId: createdAsset.id,
          companyId: comp.id,
          disposalType: seed.isDisposed.disposalType,
          disposalDate: '2026-11-25',
          saleProceeds: saleProceeds.toFixed(2),
          disposalCosts: disposalCosts.toFixed(2),
          nbvAtDisposal: nbv.toFixed(2),
          gainLoss: dispCalc.gainLoss.toFixed(2),
          status: 'POSTED',
        });

        const journalLinesForDisp = [
          { accountCode: '1120', accountName: 'Cash / Disposal Receivable', costCenter: seed.costCenter, debit: Math.max(0, dispCalc.netProceeds), credit: 0 },
          { accountCode: '1590', accountName: 'Accumulated Depreciation Derecognition', costCenter: seed.costCenter, debit: accum, credit: 0 },
          { accountCode: '1510', accountName: 'Fixed Asset Cost Derecognition', costCenter: seed.costCenter, debit: 0, credit: cost },
        ];
        if (dispCalc.gainLoss >= 0) {
          journalLinesForDisp.push({
            accountCode: '7110',
            accountName: 'Gain on Disposal of Fixed Assets',
            costCenter: seed.costCenter,
            debit: 0,
            credit: dispCalc.gainLoss,
          });
        } else {
          journalLinesForDisp.push({
            accountCode: '6410',
            accountName: 'Loss on Disposal of Fixed Assets',
            costCenter: seed.costCenter,
            debit: Math.abs(dispCalc.gainLoss),
            credit: 0,
          });
        }
        // Adjust exact rounding cents if needed due to cost - accum vs nbv
        const drSum = journalLinesForDisp.reduce((s, l) => s + l.debit, 0);
        const crSum = journalLinesForDisp.reduce((s, l) => s + l.credit, 0);
        const diff = round2(drSum - crSum);
        if (Math.abs(diff) > 0 && Math.abs(diff) < 5) {
          journalLinesForDisp[0].debit = round2(journalLinesForDisp[0].debit - diff);
        }

        await postBalancedJournalEvent({
          companyId: comp.id,
          bookCode: 'PSAK',
          sourceModule: 'DISPOSAL',
          sourceRecordId: createdAsset.id,
          eventType: 'ASSET_DISPOSAL',
          periodCode: '2026-11',
          postingDate: '2026-11-25',
          description: `Asset ${seed.isDisposed.disposalType} derecognition for ${assetCode}`,
          idempotencyKey: `SIM-DISP-${createdAsset.id}`,
          userId: params.userId,
          userEmail: params.userEmail,
          adapter: 'GL',
          lines: journalLinesForDisp.filter((l) => l.debit > 0 || l.credit > 0),
        });
        totalJournalsPosted += 1;
        nbv = 0;
      }

      await db.insert(assetBooks).values({
        assetId: createdAsset.id,
        companyId: comp.id,
        bookId: book.id,
        bookCode: book.bookCode,
        costBasis: (seed.isRevalued && book.bookCode === 'PSAK' ? round2(cost + revalReserve) : cost).toFixed(2),
        residualValue: bookResidual.toFixed(2),
        usefulLifeMonths: bookLife,
        depreciationMethod: bookMethod,
        accumulatedDepreciation: accum.toFixed(2),
        accumulatedImpairment: impairmentAmt.toFixed(2),
        revaluationReserve: revalReserve.toFixed(2),
        netBookValue: nbv.toFixed(2),
        lastDepreciatedPeriod: '2026-11',
      });
    }

    // Capitalization Journal for recent 2026 assets
    if (seed.acquisitionDate.startsWith('2026') && !seed.isDisposed) {
      await postBalancedJournalEvent({
        companyId: comp.id,
        bookCode: 'PSAK',
        sourceModule: 'ASSET',
        sourceRecordId: createdAsset.id,
        eventType: 'ASSET_CAPITALIZATION',
        periodCode: '2026-11',
        postingDate: seed.acquisitionDate,
        description: `Capitalization of ${assetCode} — ${seed.name}`,
        idempotencyKey: `SIM-CAP-${createdAsset.id}`,
        userId: params.userId,
        userEmail: params.userEmail,
        adapter: 'AP',
        lines: [
          { accountCode: cat.glAssetAccount.split('-')[0], accountName: cat.glAssetAccount, costCenter: seed.costCenter, debit: cost, credit: 0 },
          { accountCode: '2110', accountName: 'Accounts Payable — CAPEX Vendors', costCenter: seed.costCenter, debit: 0, credit: cost },
        ],
      });
      totalJournalsPosted += 1;
    }

    // Optional Insurance
    if (seed.hasInsurance) {
      await db.insert(insurancePolicies).values({
        assetId: createdAsset.id,
        companyId: comp.id,
        policyNumber: `POL-${prefix}-${seed.codeSuffix}`,
        provider: seed.hasInsurance.provider,
        coverageAmount: round2(cost * 1.1).toFixed(2),
        premiumAmount: round2(cost * seed.hasInsurance.premiumRate).toFixed(2),
        effectiveDate: '2026-01-01',
        expiryDate: '2027-01-01',
        status: 'ACTIVE',
      });
    }

    // Optional Maintenance
    if (seed.maintenance) {
      const mTotal = round2(seed.maintenance.partsCost + seed.maintenance.laborCost);
      await db.insert(maintenanceWorkOrders).values({
        assetId: createdAsset.id,
        companyId: comp.id,
        workOrderNumber: `WO-${prefix}-${seed.codeSuffix}`,
        maintenanceType: seed.maintenance.type,
        description: seed.maintenance.description,
        vendorName: seed.vendorName,
        partsCost: seed.maintenance.partsCost.toFixed(2),
        laborCost: seed.maintenance.laborCost.toFixed(2),
        totalCost: mTotal.toFixed(2),
        downtimeHours: seed.maintenance.downtimeHours.toFixed(2),
        isCapitalizable: false,
        scheduledDate: '2026-11-24',
        completedDate: seed.maintenance.status === 'COMPLETED' ? '2026-11-25' : null,
        status: seed.maintenance.status,
      });
      totalMaintenanceInserted += 1;
    }

    // Optional Physical QR Verification
    if (seed.verification) {
      await db.insert(physicalVerifications).values({
        assetId: createdAsset.id,
        companyId: comp.id,
        verificationBatch: `QR-AUDIT-${prefix}-Q4`,
        scannedCode: `QR-${assetCode}`,
        expectedLocation: seed.location,
        actualLocation: seed.verification.actualLocationOverride || seed.location,
        conditionAssessment: seed.verification.condition,
        custodianConfirmed: seed.verification.discrepancyStatus === 'MATCHED',
        discrepancyStatus: seed.verification.discrepancyStatus,
        verifiedBy: params.userEmail,
      });
    }

    // Optional Transfer
    if (seed.transfer) {
      await db.insert(assetTransfers).values({
        assetId: createdAsset.id,
        companyId: comp.id,
        transferType: seed.transfer.type,
        fromBranch: 'Exploration Staging Yard',
        toBranch: seed.transfer.toBranch,
        fromDepartment: 'Exploration Engineering',
        toDepartment: seed.transfer.toDepartment,
        fromCustodian: 'Field Staging Lead',
        toCustodian: seed.transfer.toCustodian,
        effectiveDate: seed.transfer.date,
        transferValue: psakNbvBeforeEvents.toFixed(2),
        status: 'APPROVED',
        approvedBy: params.userEmail,
      });
    }
  }

  // 4. CIP Projects + Pending Approvals
  for (const cip of bp.cips) {
    const comp = entityList[Math.min(cip.targetEntityIndex, entityList.length - 1)];
    const cat = categoriesByCompany.get(comp.id)!.get(cip.categoryCode) || Array.from(categoriesByCompany.get(comp.id)!.values())[0];
    const [createdCip] = await db
      .insert(cipProjects)
      .values({
        companyId: comp.id,
        projectCode: `CIP-${prefix}-${cip.suffix}`,
        projectName: cip.projectName,
        budgetAmount: cip.budgetAmount.toFixed(2),
        materialCost: cip.materialCost.toFixed(2),
        laborCost: cip.laborCost.toFixed(2),
        contractorCost: cip.contractorCost.toFixed(2),
        overheadCost: cip.overheadCost.toFixed(2),
        progressPct: cip.progressPct,
        status: cip.status,
        targetAssetCategoryId: cat.id,
      })
      .returning();

    totalCipsInserted += 1;

    if (cip.status === 'READY_TO_CAPITALIZE') {
      const cipTotal = round2(cip.materialCost + cip.laborCost + cip.contractorCost + cip.overheadCost);
      await db.insert(approvalRequests).values({
        companyId: comp.id,
        transactionType: 'CIP_CAPITALIZATION',
        sourceRecordId: createdCip.id,
        title: `Capitalize ${createdCip.projectCode}: ${cip.projectName}`,
        amount: cipTotal.toFixed(2),
        requestedBy: params.userEmail,
        requiredRole: 'CONTROLLER',
        status: 'PENDING',
      });
    }
  }

  // 5. Acquisitions + Pending Approvals
  for (const acq of bp.acquisitions) {
    const comp = entityList[Math.min(acq.targetEntityIndex, entityList.length - 1)];
    const cat = categoriesByCompany.get(comp.id)!.get(acq.categoryCode) || Array.from(categoriesByCompany.get(comp.id)!.values())[0];
    const totalCost = round2(
      acq.purchasePrice +
        acq.freightCost +
        acq.installationCost +
        acq.professionalFees +
        acq.testingCosts +
        acq.sitePrepCosts
    );
    const reqNumber = `ACQ-${prefix}-${acq.suffix}`;
    await db.insert(assetAcquisitions).values({
      companyId: comp.id,
      requestNumber: reqNumber,
      assetName: acq.assetName,
      categoryId: cat.id,
      poNumber: `PO-${prefix}-${acq.suffix}`,
      grNumber: `GR-${prefix}-${acq.suffix}`,
      invoiceNumber: `INV-${prefix}-${acq.suffix}`,
      vendorName: acq.vendorName,
      purchasePrice: acq.purchasePrice.toFixed(2),
      freightCost: acq.freightCost.toFixed(2),
      installationCost: acq.installationCost.toFixed(2),
      professionalFees: acq.professionalFees.toFixed(2),
      testingCosts: acq.testingCosts.toFixed(2),
      sitePrepCosts: acq.sitePrepCosts.toFixed(2),
      totalCost: totalCost.toFixed(2),
      assessmentResult: acq.assessmentResult,
      status: acq.status,
    });

    if (acq.status === 'APPROVED') {
      await db.insert(approvalRequests).values({
        companyId: comp.id,
        transactionType: 'ACQUISITION_CAPITALIZATION',
        sourceRecordId: reqNumber,
        title: `Capitalize Acquisition ${reqNumber}: ${acq.assetName}`,
        amount: totalCost.toFixed(2),
        requestedBy: params.userEmail,
        requiredRole: 'CFO',
        status: 'PENDING',
      });
    }
  }

  // 6. PSAK 116 Leases + Full Amortization Schedules + Initial Recognition & Paid Journals
  for (const lse of bp.leases) {
    const comp = entityList[Math.min(lse.targetEntityIndex, entityList.length - 1)];
    const calc = calculateLeaseMeasurement({
      paymentAmount: lse.paymentAmount,
      leaseTermMonths: lse.leaseTermMonths,
      paymentFrequency: lse.paymentFrequency,
      paymentTiming: lse.paymentTiming,
      discountRateAnnualPct: lse.discountRateAnnualPct,
      initialDirectCosts: lse.initialDirectCosts || 0,
      restorationObligation: lse.restorationObligation || 0,
      commencementDate: lse.commencementDate,
    });

    const paidCount = Math.min(lse.paidPeriods, calc.schedule.length);
    const lastPaidRow = paidCount > 0 ? calc.schedule[paidCount - 1] : null;
    const outstandingLiability = lastPaidRow ? lastPaidRow.closingLiability : calc.initialLiability;
    const rouCarryingAmount = lastPaidRow ? lastPaidRow.closingRouAsset : calc.initialRouAsset;

    const [createdLease] = await db
      .insert(leaseContracts)
      .values({
        companyId: comp.id,
        contractNumber: `LSE-${prefix}-${lse.suffix}`,
        contractTitle: lse.title,
        lessorName: lse.lessorName,
        assetDescription: lse.assetDescription,
        commencementDate: lse.commencementDate,
        endDate: lse.endDate,
        leaseTermMonths: lse.leaseTermMonths,
        paymentAmount: lse.paymentAmount.toFixed(2),
        paymentFrequency: lse.paymentFrequency,
        paymentTiming: lse.paymentTiming,
        discountRateAnnual: lse.discountRateAnnualPct.toFixed(4),
        initialDirectCosts: (lse.initialDirectCosts || 0).toFixed(2),
        restorationObligation: (lse.restorationObligation || 0).toFixed(2),
        initialLiability: calc.initialLiability.toFixed(2),
        initialRouAsset: calc.initialRouAsset.toFixed(2),
        outstandingLiability: outstandingLiability.toFixed(2),
        rouCarryingAmount: rouCarryingAmount.toFixed(2),
        currentLiability: calc.currentLiability.toFixed(2),
        nonCurrentLiability: calc.nonCurrentLiability.toFixed(2),
        renewalOptionNotes: lse.renewalOptionNotes,
        status: 'ACTIVE',
        humanValidated: true,
      })
      .returning();

    totalLeasesInserted += 1;

    await db.insert(leaseAmortizationSchedules).values(
      calc.schedule.map((row) => ({
        leaseId: createdLease.id,
        companyId: comp.id,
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
        paymentStatus: row.periodNumber <= paidCount ? 'PAID' : 'SCHEDULED',
      }))
    );

    // Initial Recognition Journal (including IDC/restoration lines if present)
    const initLines = [
      { accountCode: '1610', accountName: `Right-of-Use Asset (${lse.suffix})`, debit: calc.initialRouAsset, credit: 0 },
      { accountCode: '2410', accountName: 'Lease Liability — PSAK 116', debit: 0, credit: calc.initialLiability },
    ];
    if ((lse.initialDirectCosts || 0) > 0) {
      initLines.push({ accountCode: '1110', accountName: 'Cash / Initial Direct Costs', debit: 0, credit: lse.initialDirectCosts! });
    }
    if ((lse.restorationObligation || 0) > 0) {
      initLines.push({ accountCode: '2510', accountName: 'Provision for Site Restoration Obligation', debit: 0, credit: lse.restorationObligation! });
    }

    await postBalancedJournalEvent({
      companyId: comp.id,
      bookCode: 'PSAK',
      sourceModule: 'LEASE',
      sourceRecordId: createdLease.id,
      eventType: 'LEASE_INITIAL_RECOGNITION',
      periodCode: '2026-11',
      postingDate: lse.commencementDate,
      description: `PSAK 116 Initial ROU & Liability Recognition (${createdLease.contractNumber})`,
      idempotencyKey: `SIM-LSE-INIT-${createdLease.id}`,
      userId: params.userId,
      userEmail: params.userEmail,
      adapter: 'GL',
      lines: initLines,
    });
    totalJournalsPosted += 1;

    if (lastPaidRow) {
      await postBalancedJournalEvent({
        companyId: comp.id,
        bookCode: 'PSAK',
        sourceModule: 'LEASE',
        sourceRecordId: createdLease.id,
        eventType: 'LEASE_PAYMENT_INTEREST',
        periodCode: '2026-11',
        postingDate: lastPaidRow.periodDate,
        description: `Lease payment & interest amortization P${lastPaidRow.periodNumber} (${createdLease.contractNumber})`,
        idempotencyKey: `SIM-LSE-PAY-${createdLease.id}-P${lastPaidRow.periodNumber}`,
        userId: params.userId,
        userEmail: params.userEmail,
        adapter: 'AP',
        lines: [
          { accountCode: '2410', accountName: 'Lease Liability Principal Reduction', debit: lastPaidRow.principalReduction, credit: 0 },
          { accountCode: '6210', accountName: 'Lease Interest Expense (PSAK 116)', debit: lastPaidRow.interestExpense, credit: 0 },
          { accountCode: '1110', accountName: 'Cash / Bank Settlement', debit: 0, credit: lastPaidRow.leasePayment },
        ].filter((l) => l.debit > 0 || l.credit > 0),
      });
      totalJournalsPosted += 1;
    }
  }

  // 7. CAPEX Budgets
  for (const cap of bp.capex) {
    const comp = entityList[Math.min(cap.targetEntityIndex, entityList.length - 1)];
    await db.insert(capexBudgets).values({
      companyId: comp.id,
      fiscalYear: 2026,
      department: cap.department,
      categoryName: cap.categoryName,
      budgetAmount: cap.budgetAmount.toFixed(2),
      committedAmount: cap.committedAmount.toFixed(2),
      actualAmount: cap.actualAmount.toFixed(2),
      status: 'APPROVED',
    });
  }

  // 8. Lock 2026-10 and 2026-11 periods now that historical journals are safely posted
  if (lockedPeriodIds.length > 0) {
    await db
      .update(accountingPeriods)
      .set({ status: 'LOCKED', lockedBy: params.userEmail, lockedAt: new Date() })
      .where(inArray(accountingPeriods.id, lockedPeriodIds));
  }

  // 9. Optional Dec-2026 Depreciation Batch Execution across PSAK & IFRS for all entities in group
  if (params.includeDecDepreciationRun) {
    for (const comp of entityList) {
      for (const bookCode of ['PSAK', 'IFRS'] as const) {
        const compBooks = await db
          .select()
          .from(assetBooks)
          .where(eq(assetBooks.companyId, comp.id));
        const activeIds = new Set(
          (await db.select().from(assets).where(eq(assets.companyId, comp.id)))
            .filter((a) => !['DISPOSED', 'HELD_FOR_SALE', 'DRAFT'].includes(a.status))
            .map((a) => a.id)
        );
        const eligible = compBooks.filter((b) => b.bookCode === bookCode && activeIds.has(b.assetId));
        if (!eligible.length) continue;

        let totalDepr = 0;
        const idempotencyKey = `DEPR-${comp.id}-${bookCode}-2026-12`;
        const [run] = await db
          .insert(depreciationRuns)
          .values({
            companyId: comp.id,
            bookCode,
            periodCode: '2026-12',
            totalAssets: eligible.length,
            totalDepreciation: '0.00',
            status: 'POSTED',
            approvedBy: params.userEmail,
            idempotencyKey,
          })
          .returning();

        for (const b of eligible) {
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
            await db
              .update(assetBooks)
              .set({
                accumulatedDepreciation: calc.newAccumulatedDepreciation.toFixed(2),
                netBookValue: calc.newNetBookValue.toFixed(2),
                lastDepreciatedPeriod: '2026-12',
              })
              .where(eq(assetBooks.id, b.id));

            await db.insert(depreciationSchedules).values({
              assetId: b.assetId,
              companyId: comp.id,
              bookCode,
              periodCode: '2026-12',
              depreciationAmount: calc.monthlyDepreciation.toFixed(2),
              accumulatedAmount: calc.newAccumulatedDepreciation.toFixed(2),
              netBookValue: calc.newNetBookValue.toFixed(2),
              runId: run.id,
              status: 'POSTED',
            });
          }
        }

        await db
          .update(depreciationRuns)
          .set({ totalDepreciation: totalDepr.toFixed(2) })
          .where(eq(depreciationRuns.id, run.id));

        if (totalDepr > 0) {
          await postBalancedJournalEvent({
            companyId: comp.id,
            bookCode,
            sourceModule: 'DEPRECIATION',
            sourceRecordId: run.id,
            eventType: 'DEPRECIATION_RUN',
            periodCode: '2026-12',
            postingDate: '2026-12-31',
            description: `Simulated Dec-2026 depreciation run ${bookCode} (${comp.code}) — ${eligible.length} assets`,
            idempotencyKey: `JRN-${idempotencyKey}`,
            userId: params.userId,
            userEmail: params.userEmail,
            adapter: 'COST_ACCOUNTING',
            lines: [
              { accountCode: '6110', accountName: 'Depreciation Expense', debit: totalDepr, credit: 0 },
              { accountCode: '1590', accountName: 'Accumulated Depreciation', debit: 0, credit: totalDepr },
            ],
          });
          totalJournalsPosted += 1;
        }
      }
    }
  }

  // 10. Grounded AI Executive Insight & Simulation Audit Log
  await db.insert(aiInsights).values({
    companyId: holding.id,
    module: `${bp.name} Simulation Briefing`,
    title: bp.aiInsight.title,
    whatSummary: bp.aiInsight.whatSummary,
    soWhatImpact: bp.aiInsight.soWhatImpact,
    whyCause: bp.aiInsight.whyCause,
    nowWhatAction: bp.aiInsight.nowWhatAction,
    evidenceJson: {
      industryCode: bp.code,
      scaleMode: params.scaleMode,
      assetsCreated: totalAssetsInserted,
      componentsCreated: totalComponentsInserted,
      leasesCreated: totalLeasesInserted,
      journalsPosted: totalJournalsPosted,
    },
    confidencePct: 92,
    modelUsed: 'gemini-4-hydrogen',
    humanApprovalStatus: 'PENDING_REVIEW',
  });

  await db.insert(auditLogs).values({
    userId: params.userId,
    userEmail: params.userEmail,
    companyId: holding.id,
    action: 'INDUSTRY_SIMULATION_DEPLOYED',
    entity: 'organizations',
    recordId: org.id,
    afterValue: {
      industryCode: bp.code,
      organizationCode: org.code,
      scaleMode: params.scaleMode,
      companies: entityList.length,
      assets: totalAssetsInserted,
      leases: totalLeasesInserted,
      journals: totalJournalsPosted,
    },
    reason: `Full relational ${bp.name} simulation deployed to Cloud SQL PostgreSQL`,
  });

  return {
    organization: org,
    holdingCompany: holding,
    companies: entityList,
    stats: {
      companies: entityList.length,
      assets: totalAssetsInserted,
      components: totalComponentsInserted,
      leases: totalLeasesInserted,
      cips: totalCipsInserted,
      maintenance: totalMaintenanceInserted,
      journals: totalJournalsPosted,
    },
  };
}
