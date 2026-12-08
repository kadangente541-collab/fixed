export type TimeFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

export type SyntheticDomainCode =
  | 'ENTERPRISE_MIXED'
  | 'MINING'
  | 'MANUFACTURING'
  | 'LOGISTICS'
  | 'HEALTHCARE'
  | 'ENERGY'
  | 'TELECOM'
  | 'AVIATION';

export type SyntheticModuleScope =
  | 'FULL_SUITE'
  | 'ASSET_LEDGER'
  | 'LEASE_PSAK116'
  | 'LIFECYCLE_OPS'
  | 'CAPEX_GL';

/**
 * Deterministic 32-bit Mulberry32 PRNG.
 * Same seed always produces identical sequences across runs and exports.
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    const normalized = Math.floor(Math.abs(seed)) >>> 0;
    this.state = normalized === 0 ? 0x6d2b79f5 : normalized;
  }

  /** Uniform [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform [min, max) */
  uniform(min = 0, max = 1): number {
    return min + (max - min) * this.next();
  }

  /** Integer uniform [min, max] inclusive */
  int(min: number, max: number): number {
    return Math.floor(this.uniform(min, max + 1));
  }

  /** Standard Normal N(mean, stdDev) via Box-Muller transform */
  normal(mean = 0, stdDev = 1): number {
    const u1 = Math.max(1e-12, this.next());
    const u2 = this.next();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + z0 * stdDev;
  }

  /** Log-Normal distribution (natural right-skew for financial costs & capex) */
  logNormal(mu: number, sigma: number): number {
    return Math.exp(this.normal(mu, sigma));
  }

  /** Poisson count sample (for event frequencies, work orders, incidents) */
  poisson(lambda: number): number {
    if (lambda <= 0) return 0;
    if (lambda > 30) {
      return Math.max(0, Math.round(this.normal(lambda, Math.sqrt(lambda))));
    }
    const l = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k += 1;
      p *= this.next();
    } while (p > l && k < 200);
    return k - 1;
  }

  /** Binomial(n, p) */
  binomial(n: number, p: number): number {
    let successes = 0;
    for (let i = 0; i < n; i += 1) {
      if (this.next() < p) successes += 1;
    }
    return successes;
  }

  /** Gamma(shape, scale) via Marsaglia & Tsang / boost for Beta sampling */
  gamma(shape: number, scale = 1): number {
    if (shape < 1) {
      const u = Math.max(1e-12, this.next());
      return this.gamma(1 + shape, scale) * Math.pow(u, 1 / shape);
    }
    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    while (true) {
      let x = this.normal(0, 1);
      let v = 1 + c * x;
      if (v <= 0) continue;
      v = v * v * v;
      const u = this.next();
      if (u < 1 - 0.0331 * x * x * x * x) return d * v * scale;
      if (Math.log(Math.max(1e-12, u)) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
        return d * v * scale;
      }
    }
  }

  /** Beta(alpha, beta) in [0, 1] (ideal for utilization rates & percentages) */
  beta(alpha: number, betaParam: number): number {
    const x = this.gamma(alpha, 1);
    const y = this.gamma(betaParam, 1);
    return x + y === 0 ? 0.5 : x / (x + y);
  }

  /** Exponential(rate) (time-between-maintenance / failure inter-arrival) */
  exponential(rate: number): number {
    const u = Math.max(1e-12, 1 - this.next());
    return -Math.log(u) / Math.max(1e-9, rate);
  }

  /** Weibull(scale, shape) (asset reliability / equipment wear-out lifetimes) */
  weibull(scale: number, shape: number): number {
    const u = Math.max(1e-12, 1 - this.next());
    return scale * Math.pow(-Math.log(u), 1 / Math.max(0.1, shape));
  }

  /** Pareto(scale, alpha) (heavy-tail asset/vendor concentration) */
  pareto(scale: number, alpha = 1.6): number {
    const u = Math.max(1e-12, 1 - this.next());
    return scale / Math.pow(u, 1 / Math.max(0.2, alpha));
  }

  /** Zipf rank index [0, n-1] (80/20 concentration across departments/vendors/categories) */
  zipfIndex(n: number, exponent = 1.15): number {
    let totalWeight = 0;
    for (let i = 1; i <= n; i += 1) {
      totalWeight += 1 / Math.pow(i, exponent);
    }
    let threshold = this.next() * totalWeight;
    for (let i = 1; i <= n; i += 1) {
      threshold -= 1 / Math.pow(i, exponent);
      if (threshold <= 0) return i - 1;
    }
    return n - 1;
  }

  /** Categorical weighted draw */
  categorical<T>(items: { item: T; weight: number }[]): T {
    const sum = items.reduce((acc, x) => acc + Math.max(0, x.weight), 0);
    if (sum <= 0) return items[0].item;
    let r = this.next() * sum;
    for (const entry of items) {
      r -= Math.max(0, entry.weight);
      if (r <= 0) return entry.item;
    }
    return items[items.length - 1].item;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[this.int(0, arr.length - 1)];
  }
}

export interface TemporalWindowSlot {
  dateIso: string;
  periodCode: string;
  progressRatio: number; // 0..1 across [dateStart, dateEnd]
  seasonalFactor: number;
  cyclicalFactor: number;
  trendFactor: number;
  combinedMultiplier: number;
}

export function buildTemporalSlots(
  dateStart: string,
  dateEnd: string,
  frequency: TimeFrequency,
  seasonalityAmplitude = 0.14
): TemporalWindowSlot[] {
  const start = new Date(`${dateStart}T00:00:00Z`);
  const end = new Date(`${dateEnd}T00:00:00Z`);
  const validStart = Number.isNaN(start.getTime()) ? new Date('2025-01-01T00:00:00Z') : start;
  const validEnd =
    Number.isNaN(end.getTime()) || end <= validStart ? new Date('2026-12-31T00:00:00Z') : end;

  const slots: TemporalWindowSlot[] = [];
  const totalMs = Math.max(86400000, validEnd.getTime() - validStart.getTime());
  const cursor = new Date(validStart.getTime());

  let safety = 0;
  while (cursor <= validEnd && safety < 2500) {
    safety += 1;
    const progressRatio = Math.min(1, Math.max(0, (cursor.getTime() - validStart.getTime()) / totalMs));
    const monthIdx = cursor.getUTCMonth(); // 0..11
    // Year-end & Q4 capex surge seasonality + mid-year ramp
    const seasonalFactor = 1 + seasonalityAmplitude * Math.sin(((monthIdx - 8) / 12) * 2 * Math.PI);
    const cyclicalFactor = 1 + 0.06 * Math.cos(progressRatio * Math.PI * 3);
    const trendFactor = 0.92 + 0.16 * progressRatio;

    const iso = cursor.toISOString().slice(0, 10);
    slots.push({
      dateIso: iso,
      periodCode: iso.slice(0, 7),
      progressRatio,
      seasonalFactor,
      cyclicalFactor,
      trendFactor,
      combinedMultiplier: seasonalFactor * cyclicalFactor * trendFactor,
    });

    if (frequency === 'DAILY') {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    } else if (frequency === 'WEEKLY') {
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    } else if (frequency === 'QUARTERLY') {
      cursor.setUTCMonth(cursor.getUTCMonth() + 3);
    } else if (frequency === 'YEARLY') {
      cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    } else {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }

  if (slots.length === 0) {
    slots.push({
      dateIso: '2026-01-01',
      periodCode: '2026-01',
      progressRatio: 0.5,
      seasonalFactor: 1,
      cyclicalFactor: 1,
      trendFactor: 1,
      combinedMultiplier: 1,
    });
  }

  return slots;
}

export interface DomainProfileTemplate {
  code: SyntheticDomainCode;
  label: string;
  holdingPrefix: string;
  subsidiaries: { suffix: string; name: string; focus: string }[];
  categories: {
    code: string;
    name: string;
    lifeMonths: number;
    method: string;
    residualPct: number;
    baseMu: number;
  }[];
  departments: {
    code: string;
    name: string;
    costCenter: string;
    profitCenter: string;
    branch: string;
    location: string;
  }[];
  vendors: string[];
  assetNouns: string[];
  leaseTitles: string[];
}

export const DOMAIN_TEMPLATES: Record<SyntheticDomainCode, DomainProfileTemplate> = {
  ENTERPRISE_MIXED: {
    code: 'ENTERPRISE_MIXED',
    label: 'Multi-Sector Conglomerate (Holding + Ops)',
    holdingPrefix: 'Nusantara Sentosa',
    subsidiaries: [
      { suffix: 'MFG', name: 'Manufaktur Presisi', focus: 'Automated CNC & Robotics Plants' },
      { suffix: 'LOG', name: 'Logistik Maritim & Armada', focus: 'Cold-Chain Fleet & Port Depots' },
      { suffix: 'TEC', name: 'Infrastruktur Digital', focus: 'Tier-3 Data Centers & Edge Compute' },
    ],
    categories: [
      { code: 'MACH', name: 'Production Machinery', lifeMonths: 96, method: 'STRAIGHT_LINE', residualPct: 10, baseMu: 20.1 },
      { code: 'IT-EQ', name: 'Enterprise Servers & IT', lifeMonths: 48, method: 'DOUBLE_DECLINING', residualPct: 5, baseMu: 18.8 },
      { code: 'FLEET', name: 'Heavy Transport Fleet', lifeMonths: 84, method: 'UNITS_OF_PRODUCTION', residualPct: 15, baseMu: 19.6 },
      { code: 'BLDG', name: 'Industrial Facilities', lifeMonths: 240, method: 'STRAIGHT_LINE', residualPct: 10, baseMu: 21.8 },
    ],
    departments: [
      { code: 'OPS', name: 'Plant Operations', costCenter: 'CC-210', profitCenter: 'PC-200', branch: 'Cikarang Industrial Estate', location: 'Plant Hall A' },
      { code: 'LOG', name: 'Fleet & Distribution', costCenter: 'CC-310', profitCenter: 'PC-300', branch: 'Tanjung Priok Hub', location: 'Terminal Bay 4' },
      { code: 'ITD', name: 'Data Center & Core IT', costCenter: 'CC-120', profitCenter: 'PC-110', branch: 'Jakarta SCBD HQ', location: 'DC Floor 4' },
      { code: 'FAC', name: 'Corporate Real Estate', costCenter: 'CC-100', profitCenter: 'PC-100', branch: 'Jakarta SCBD HQ', location: 'Menara Sentosa' },
    ],
    vendors: [
      'PT United Tractors Tbk',
      'PT Siemens Indonesia',
      'PT Mesin Presisi Nusantara',
      'PT Trakindo Utama',
      'PT Sistematika Data',
      'PT Schneider Electric Indonesia',
    ],
    assetNouns: [
      'CNC 5-Axis Milling Line',
      'High-Voltage Substation Transformer',
      'Automated AS/RS Pallet Shuttle',
      'Prime Mover Container Hauler',
      'Enterprise Compute & SAN Rack',
      'Industrial Chiller & HVAC Array',
      'Robotic Welding Cell',
      'Precision Laser CMM Scanner',
    ],
    leaseTitles: [
      'Automated Warehouse AGV Fleet Lease',
      'Regional Distribution Cold-Chain Hub Lease',
      'Commercial Office Tower Space Agreement',
      'Heavy Forklift & Material Handling Master Lease',
    ],
  },
  MINING: {
    code: 'MINING',
    label: 'Pertambangan, Hauling & Smelter Mineral',
    holdingPrefix: 'Bara Mineral Energi',
    subsidiaries: [
      { suffix: 'PIT', name: 'Tambang Terbuka Kalimantan', focus: 'Open-pit overburden & haulage fleet' },
      { suffix: 'SML', name: 'Nikel Smelter Nusantara', focus: 'RKEF rotary kiln & jetty terminal' },
    ],
    categories: [
      { code: 'HAUL', name: 'Heavy Mining Fleet', lifeMonths: 96, method: 'UNITS_OF_PRODUCTION', residualPct: 15, baseMu: 22.1 },
      { code: 'SMEL', name: 'Smelter & Crushing Plant', lifeMonths: 180, method: 'COMPONENT_BASED', residualPct: 10, baseMu: 22.6 },
      { code: 'DRIL', name: 'Drilling & Exploration Rigs', lifeMonths: 72, method: 'DOUBLE_DECLINING', residualPct: 10, baseMu: 21.3 },
      { code: 'PORT', name: 'Jetty & Conveyor Infra', lifeMonths: 180, method: 'STRAIGHT_LINE', residualPct: 5, baseMu: 22.0 },
    ],
    departments: [
      { code: 'PIT', name: 'Pit Extraction Ops', costCenter: 'CC-M10', profitCenter: 'PC-M01', branch: 'Sangatta Pit Site', location: 'Seam-A Bench 12' },
      { code: 'PLT', name: 'Smelter Processing', costCenter: 'CC-M20', profitCenter: 'PC-M02', branch: 'Morowali Complex', location: 'Kiln Line 1' },
      { code: 'JET', name: 'Jetty & Barging', costCenter: 'CC-M30', profitCenter: 'PC-M03', branch: 'Terminal Tanjung Bara', location: 'Pier 2' },
    ],
    vendors: ['PT United Tractors Tbk', 'PT Trakindo Utama', 'PT Liebherr Indonesia', 'PT Sandvik Mining', 'FLSmidth A/S'],
    assetNouns: ['Komatsu HD785-7 Haul Truck', 'Mining Excavator R9800', 'Rotary Kiln Line', 'Blasthole Drill Rig', 'Coal Crushing Station', 'Overland Belt Conveyor'],
    leaseTitles: ['Articulated Hauler Master Fleet Lease', 'Jumbo Coal Barge & Tugboat Charter', 'Pit Dewatering Pump System Lease'],
  },
  MANUFACTURING: {
    code: 'MANUFACTURING',
    label: 'Manufaktur Otomotif & FMCG Presisi',
    holdingPrefix: 'Karya Manufaktur Global',
    subsidiaries: [
      { suffix: 'PRS', name: 'Stamping & Robotic Assembly', focus: 'High-speed press & robotic welding' },
      { suffix: 'PKG', name: 'Smart Packaging & Cold Storage', focus: 'Automated bottling & AS/RS' },
    ],
    categories: [
      { code: 'LINE', name: 'Robotic Assembly Lines', lifeMonths: 120, method: 'COMPONENT_BASED', residualPct: 10, baseMu: 21.0 },
      { code: 'STMP', name: 'Hydraulic Press & Molding', lifeMonths: 96, method: 'STRAIGHT_LINE', residualPct: 10, baseMu: 20.4 },
      { code: 'UTIL', name: 'Boilers & Compressed Air', lifeMonths: 144, method: 'STRAIGHT_LINE', residualPct: 5, baseMu: 19.8 },
      { code: 'QCLB', name: 'Metrology & Lab Systems', lifeMonths: 60, method: 'DOUBLE_DECLINING', residualPct: 5, baseMu: 19.2 },
    ],
    departments: [
      { code: 'ASM', name: 'Assembly Hall 1', costCenter: 'CC-P10', profitCenter: 'PC-P01', branch: 'Karawang KIIC', location: 'Line 1A' },
      { code: 'MNT', name: 'Plant Utilities', costCenter: 'CC-P20', profitCenter: 'PC-P02', branch: 'Karawang KIIC', location: 'Utility Block' },
      { code: 'QAL', name: 'Quality Engineering', costCenter: 'CC-P30', profitCenter: 'PC-P03', branch: 'Bekasi MM2100', location: 'QA Lab' },
    ],
    vendors: ['FANUC Robotics', 'DMG Mori', 'Komatsu Press', 'Atlas Copco Indonesia', 'Carl Zeiss Industrial'],
    assetNouns: ['Robotic Spot-Welding Cell', '400T Hydraulic Stamping Press', 'High-Speed Filling Line', 'Cleanroom Air Handling Unit', 'Automated Optical Inspection Rig'],
    leaseTitles: ['AGV Factory Floor Robotics Lease', 'Regional Finished Goods Warehouse Lease', 'Nitrogen Generator On-Site Lease'],
  },
  LOGISTICS: {
    code: 'LOGISTICS',
    label: 'Logistik Maritim, Pelabuhan & Cold-Chain',
    holdingPrefix: 'Samudera Logistik Terpadu',
    subsidiaries: [
      { suffix: 'TRK', name: 'Angkutan Kontainer Nasional', focus: 'Prime mover & reefer trailers' },
      { suffix: 'PRT', name: 'Terminal & Gudang Berpendingin', focus: 'RTG crane & cold storage' },
    ],
    categories: [
      { code: 'PRMV', name: 'Prime Movers & Reefers', lifeMonths: 84, method: 'UNITS_OF_PRODUCTION', residualPct: 15, baseMu: 20.1 },
      { code: 'CRNE', name: 'Port Cranes & Reachstackers', lifeMonths: 144, method: 'COMPONENT_BASED', residualPct: 12, baseMu: 21.5 },
      { code: 'COLD', name: 'Cold Storage Warehouses', lifeMonths: 240, method: 'STRAIGHT_LINE', residualPct: 10, baseMu: 21.8 },
    ],
    departments: [
      { code: 'TRN', name: 'Inland Haulage', costCenter: 'CC-L10', profitCenter: 'PC-L01', branch: 'Priok Depot', location: 'Gate North' },
      { code: 'CYD', name: 'Container Yard Ops', costCenter: 'CC-L20', profitCenter: 'PC-L02', branch: 'Surabaya Perak', location: 'Yard Block C' },
      { code: 'CLD', name: 'Cold Chain Hub', costCenter: 'CC-L30', profitCenter: 'PC-L03', branch: 'Cibitung Hub', location: 'Chiller Zone -25C' },
    ],
    vendors: ['Scania Indonesia', 'Volvo Trucks', 'Kalmar Port Equipment', 'Konecranes', 'Daikin Reefer'],
    assetNouns: ['Scania R500 Container Prime Mover', 'Kalmar 45T Reachstacker', 'Rubber-Tyred Gantry Crane', 'Blast Freezer Compressor Bank', 'Automated Yard Gate OCR'],
    leaseTitles: ['Container Yard Land Concession Lease', '50x Electric Yard Truck Fleet Lease', 'Cold-Chain Cross-Dock Terminal Lease'],
  },
  HEALTHCARE: {
    code: 'HEALTHCARE',
    label: 'Rumah Sakit Tersier & Diagnostik Medis',
    holdingPrefix: 'Medika Prima Sentosa',
    subsidiaries: [
      { suffix: 'HOS', name: 'Rumah Sakit Sentral Tersier', focus: 'ICU, Cath-Lab & Oncology Towers' },
      { suffix: 'DGN', name: 'Diagnostik & Lab Referensi', focus: '3T MRI, PET-CT & Pathology Labs' },
    ],
    categories: [
      { code: 'MIMG', name: 'Medical Imaging Systems', lifeMonths: 96, method: 'COMPONENT_BASED', residualPct: 5, baseMu: 21.4 },
      { code: 'HBLD', name: 'Clinical Towers & Bunkers', lifeMonths: 240, method: 'STRAIGHT_LINE', residualPct: 10, baseMu: 22.1 },
      { code: 'LABS', name: 'Automated Clinical Analyzers', lifeMonths: 60, method: 'DOUBLE_DECLINING', residualPct: 5, baseMu: 19.3 },
    ],
    departments: [
      { code: 'RAD', name: 'Radiology & Nuclear Med', costCenter: 'CC-H10', profitCenter: 'PC-H01', branch: 'RS Sentral Jakarta', location: 'Imaging Wing' },
      { code: 'ONC', name: 'Oncology & Radiotherapy', costCenter: 'CC-H20', profitCenter: 'PC-H02', branch: 'RS Sentral Jakarta', location: 'Bunker B1' },
      { code: 'ICU', name: 'Critical Care & OT', costCenter: 'CC-H30', profitCenter: 'PC-H03', branch: 'Surabaya Medika', location: 'Surgical Floor' },
    ],
    vendors: ['Siemens Healthineers', 'GE HealthCare', 'Philips Medical', 'Varian Medical Systems', 'Roche Diagnostics'],
    assetNouns: ['3-Tesla MRI System', '256-Slice CT Scanner', 'Linear Accelerator Radiotherapy', 'Hybrid Cath-Lab Angiography', 'Automated Hematology Track'],
    leaseTitles: ['Surgical Robotics Managed Equipment Lease', 'Outpatient Diagnostic Clinic Annex Lease', 'Medical Oxygen Bulk Tank Lease'],
  },
  ENERGY: {
    code: 'ENERGY',
    label: 'Energi Terbarukan & Pembangkit Listrik',
    holdingPrefix: 'Surya Hidro Nusantara',
    subsidiaries: [
      { suffix: 'SOL', name: 'PLTS Skala Utilitas', focus: 'Utility-scale solar & BESS storage' },
      { suffix: 'HYD', name: 'Minihidro & Transmisi', focus: 'Hydro turbines & GIS substations' },
    ],
    categories: [
      { code: 'SOLR', name: 'PV Arrays & BESS Storage', lifeMonths: 240, method: 'COMPONENT_BASED', residualPct: 5, baseMu: 21.9 },
      { code: 'TURB', name: 'Hydro Turbines & Generators', lifeMonths: 240, method: 'UNITS_OF_PRODUCTION', residualPct: 10, baseMu: 22.2 },
      { code: 'GRID', name: 'HV Substations & SCADA', lifeMonths: 180, method: 'STRAIGHT_LINE', residualPct: 5, baseMu: 21.1 },
    ],
    departments: [
      { code: 'GEN', name: 'Power Generation Ops', costCenter: 'CC-E10', profitCenter: 'PC-E01', branch: 'Cirata Solar Hub', location: 'Array Block 1' },
      { code: 'BES', name: 'Battery Storage & Grid', costCenter: 'CC-E20', profitCenter: 'PC-E02', branch: 'Sumbawa Grid', location: 'BESS Yard' },
    ],
    vendors: ['Sungrow Power', 'ABB Power Grids', 'Andritz Hydro', 'Siemens Energy', 'Schneider Electric'],
    assetNouns: ['50MW Bifacial PV Inverter Skid', 'Utility LFP Battery Container', 'Francis Hydro Turbine Unit', '150kV Step-Up Transformer', 'SCADA Microgrid Controller'],
    leaseTitles: ['Solar Farm Land Concession Lease', 'High-Voltage Maintenance Crane Lease'],
  },
  TELECOM: {
    code: 'TELECOM',
    label: 'Telekomunikasi, Menara BTS & Fiber Optik',
    holdingPrefix: 'Infrastruktur Telko Raya',
    subsidiaries: [
      { suffix: 'TWR', name: 'Menara & Daya BTS', focus: 'Macro towers & hybrid solar power' },
      { suffix: 'FBR', name: 'Jaringan Fiber & Data Center', focus: 'DWDM backbone & edge DC' },
    ],
    categories: [
      { code: 'TOWR', name: 'Telecom Towers & Shelters', lifeMonths: 180, method: 'STRAIGHT_LINE', residualPct: 5, baseMu: 20.2 },
      { code: 'NETW', name: 'DWDM & 5G Core Routers', lifeMonths: 60, method: 'DOUBLE_DECLINING', residualPct: 5, baseMu: 19.7 },
      { code: 'FBRK', name: 'Subsea & Metro Fiber Ducts', lifeMonths: 180, method: 'STRAIGHT_LINE', residualPct: 0, baseMu: 20.8 },
    ],
    departments: [
      { code: 'RAN', name: 'Radio Access Network', costCenter: 'CC-T10', profitCenter: 'PC-T01', branch: 'Jabodetabek Region', location: 'Cluster North' },
      { code: 'NOC', name: 'Core & Backbone Ops', costCenter: 'CC-T20', profitCenter: 'PC-T02', branch: 'Cyber Building IDC', location: 'Core NOC' },
    ],
    vendors: ['Huawei Tech', 'Ericsson Indonesia', 'Nokia Networks', 'ZTE Indonesia', 'Cisco Systems'],
    assetNouns: ['42m Lattice Telecom Tower', '5G Massive MIMO Baseband', 'DWDM Optical Line Terminal', 'Edge Data Center Cooling Pod', 'Hybrid LiFePO4 Tower Rectifier'],
    leaseTitles: ['Rooftop BTS Site Master Land Lease', 'Metropolitan Dark Fiber IRU Lease', 'Regional POP Colocation Lease'],
  },
  AVIATION: {
    code: 'AVIATION',
    label: 'Aviasi Kargo, Hanggar MRO & GSE',
    holdingPrefix: 'Dirgantara Kargo Nusantara',
    subsidiaries: [
      { suffix: 'FLT', name: 'Armada Kargo Udara', focus: 'Narrowbody & regional freighters' },
      { suffix: 'MRO', name: 'Fasilitas MRO & GSE Ramp', focus: 'C-check hangars & loaders' },
    ],
    categories: [
      { code: 'ACFT', name: 'Cargo Aircraft & Engines', lifeMonths: 240, method: 'COMPONENT_BASED', residualPct: 15, baseMu: 23.1 },
      { code: 'HNGR', name: 'MRO Hangar & Tooling', lifeMonths: 180, method: 'STRAIGHT_LINE', residualPct: 10, baseMu: 21.6 },
      { code: 'GSEQ', name: 'Ground Support Fleet', lifeMonths: 84, method: 'DOUBLE_DECLINING', residualPct: 10, baseMu: 19.9 },
    ],
    departments: [
      { code: 'FOP', name: 'Flight Operations', costCenter: 'CC-A10', profitCenter: 'PC-A01', branch: 'CGK Cargo Terminal', location: 'Apron Bravo' },
      { code: 'MRO', name: 'Hangar Maintenance', costCenter: 'CC-A20', profitCenter: 'PC-A02', branch: 'CGK Hangar 4', location: 'Bay 02' },
    ],
    vendors: ['Boeing Commercial', 'ATR Freighters', 'CFM International', 'JBT AeroTech', 'Konecranes Aviation'],
    assetNouns: ['B737-800BCF Freighter Module', 'CFM56-7B Turbofan Engine', 'Main Deck 30T Cargo Loader', 'MRO Overhead Docking Crane', 'Electric Towbarless Aircraft Tug'],
    leaseTitles: ['Airbus A321P2F Dry Lease Contract', 'CGK Cargo Terminal & Cold Room Lease'],
  },
};

export function computeDescriptiveStats(values: number[]): {
  count: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  p95: number;
  skewness: number;
} {
  if (values.length === 0) {
    return { count: 0, min: 0, max: 0, mean: 0, median: 0, stdDev: 0, p95: 0, skewness: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += sorted[i];
  const mean = sum / n;
  const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const p95 = sorted[Math.min(n - 1, Math.floor(0.95 * (n - 1)))];

  let m2 = 0;
  let m3 = 0;
  for (let i = 0; i < n; i += 1) {
    const d = sorted[i] - mean;
    m2 += d * d;
    m3 += d * d * d;
  }
  const variance = m2 / n;
  const stdDev = Math.sqrt(variance);
  const skewness = stdDev > 0 ? m3 / n / Math.pow(stdDev, 3) : 0;

  return {
    count: n,
    min: sorted[0],
    max: sorted[n - 1],
    mean,
    median,
    stdDev,
    p95,
    skewness,
  };
}
