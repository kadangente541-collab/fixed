import fs from 'fs';
import path from 'path';
import { round2 } from '../accounting-engine.ts';
import type {
  AuditCheckRecord,
  AuditDimensionId,
  AuditEnvironment,
  AuditFinding,
  AuditHistoryDiff,
  AuditStatus,
  ClientWebVitalsTelemetry,
  DimensionIntelligence,
  DimensionReport,
  ExecutionLogEntry,
  PerformanceObservatorySnapshot,
  RepoDiscoveryReport,
  StructuredAuditSection,
  UwsaeAuditRun,
} from './types.ts';

export const DIMENSION_META: Record<AuditDimensionId, { name: string; weightPct: number }> = {
  functional: { name: 'Functional Correctness & Business Logic', weightPct: 25 },
  security: { name: 'Security & Vulnerability Posture', weightPct: 20 },
  performance: { name: 'Performance, Latency & Load Capacity', weightPct: 15 },
  code_quality: { name: 'Code Quality & Architecture Hygiene', weightPct: 10 },
  reliability: { name: 'Reliability & Error Resilience', weightPct: 10 },
  accessibility: { name: 'Accessibility (WCAG 2.2 AA)', weightPct: 8 },
  compatibility: { name: 'Browser, Viewport & Device Compatibility', weightPct: 7 },
  deployment: { name: 'Production & Cloud Run Readiness', weightPct: 5 },
};

export function buildAccessibilityAndCompatibilityChecks(
  rootDir: string,
  clientVitals: ClientWebVitalsTelemetry | null
): {
  accessibilityChecks: AuditCheckRecord[];
  compatibilityChecks: AuditCheckRecord[];
  findings: AuditFinding[];
} {
  const safeRoot = path.resolve(rootDir);
  const accessibilityChecks: AuditCheckRecord[] = [];
  const compatibilityChecks: AuditCheckRecord[] = [];
  const findings: AuditFinding[] = [];

  // 1. Static HTML entrypoint checks (always real, zero guessing)
  const indexHtmlPath = path.join(safeRoot, 'index.html');
  const indexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf-8') : '';
  const hasLangAttr = /<html[^>]+lang=['"][a-z-]+['"]/i.test(indexHtml);
  const hasViewportMeta = /<meta[^>]+name=['"]viewport['"][^>]+width=device-width/i.test(indexHtml);
  const hasTitle = /<title>[^<]+<\/title>/i.test(indexHtml);

  accessibilityChecks.push({
    id: 'A11Y-HTML-01',
    dimensionId: 'accessibility',
    category: 'Document Semantics',
    name: 'HTML Document Language & Title Landmark Declaration',
    status: hasLangAttr && hasTitle ? 'PASS' : 'FAIL',
    severity: 'MEDIUM',
    executionMode: 'AUTOMATED',
    durationMs: 1,
    expected: '<html lang="..."> and non-empty <title> in index.html',
    actual: `langAttr=${hasLangAttr}, titleTag=${hasTitle}`,
    evidence: 'Inspected index.html static document shell.',
    location: 'index.html',
  });

  compatibilityChecks.push({
    id: 'COMP-META-01',
    dimensionId: 'compatibility',
    category: 'Responsive Shell',
    name: 'Responsive Viewport Meta Tag (width=device-width)',
    status: hasViewportMeta ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    executionMode: 'AUTOMATED',
    durationMs: 1,
    expected: '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    actual: hasViewportMeta ? 'Present in index.html' : 'Missing responsive viewport meta tag',
    evidence: 'Inspected index.html <head> meta tags.',
    location: 'index.html',
  });

  // 2. Live Browser DOM Accessibility & Compatibility Telemetry (if submitted from real browser)
  if (clientVitals) {
    const a11y = clientVitals.accessibilityDomScan;
    const domIssues =
      a11y.missingAriaOrTextButtons +
      a11y.inputsWithoutLabels +
      a11y.imagesWithoutAlt +
      a11y.duplicateIdsCount;

    accessibilityChecks.push({
      id: 'A11Y-DOM-01',
      dimensionId: 'accessibility',
      category: 'Live DOM WCAG Scan',
      name: 'Interactive Controls Labels, Alt Text, Duplicate IDs & Heading Hierarchy',
      status: domIssues === 0 && a11y.hasMainLandmark ? 'PASS' : domIssues > 3 ? 'FAIL' : 'WARNING',
      severity: domIssues > 3 ? 'HIGH' : 'MEDIUM',
      executionMode: 'CLIENT_TELEMETRY',
      durationMs: 12,
      expected: '0 unlabeled buttons/inputs, 0 missing alt, 0 duplicate IDs, <main>/<nav> landmarks present',
      actual: `Interactive=${a11y.totalInteractiveElements} | UnlabeledBtns=${a11y.missingAriaOrTextButtons} | UnlabeledInputs=${a11y.inputsWithoutLabels} | MissingAlt=${a11y.imagesWithoutAlt} | DupIDs=${a11y.duplicateIdsCount} | HeadingSkips=${a11y.headingSkipsCount} | Main=${a11y.hasMainLandmark}`,
      evidence: a11y.details.slice(0, 6).join(' | ') || 'Scanned live rendered DOM cleanly.',
      location: 'Rendered SPA DOM',
    });

    accessibilityChecks.push({
      id: 'A11Y-CONTRAST-01',
      dimensionId: 'accessibility',
      category: 'Contrast & Touch Targets',
      name: 'Live Text Contrast & Touch Target Sizing Inspection',
      status:
        a11y.lowContrastSamplesCount === 0 && a11y.smallTouchTargetsCount <= 5
          ? 'PASS'
          : 'WARNING',
      severity: 'LOW',
      executionMode: 'CLIENT_TELEMETRY',
      durationMs: 8,
      expected: 'WCAG AA contrast >= 4.5:1 on sampled labels; minimal undersized touch targets',
      actual: `ContrastSamples=${a11y.contrastSamplesChecked} (LowContrast=${a11y.lowContrastSamplesCount}) | SmallTouchTargets(<36px)=${a11y.smallTouchTargetsCount}`,
      evidence: `Measured computed CSS colors and bounding rects in browser (${clientVitals.viewportWidth}x${clientVitals.viewportHeight}).`,
    });

    if (domIssues > 0 || a11y.smallTouchTargetsCount > 8) {
      findings.push({
        id: 'FND-A11Y-DOM',
        dimensionId: 'accessibility',
        title: `Audit DOM Langsung Mendeteksi ${domIssues} Kontrol/Atribut Aksesibilitas & ${a11y.smallTouchTargetsCount} Target Sentuh Kecil`,
        severity: domIssues > 3 ? 'MEDIUM' : 'LOW',
        status: 'OPEN',
        likelihood: 3,
        impact: 2,
        riskScore: 6,
        riskLevel: 'MEDIUM',
        location: 'src/components/*',
        rootCause: 'Sebagian tombol ikon atau kontrol tabel ringkas belum memiliki `aria-label` eksplisit atau ukuran tinggi minimum 36–40px.',
        technicalEvidence: `UnlabeledBtns=${a11y.missingAriaOrTextButtons}, UnlabeledInputs=${a11y.inputsWithoutLabels}, SmallTouchTargets=${a11y.smallTouchTargetsCount}. ${a11y.details.slice(0, 3).join('; ')}`,
        impactAnalysis: {
          userImpact: 'Pengguna pembaca layar dan perangkat sentuh mengalami kesulitan mengidentifikasi beberapa tombol ikon.',
          businessImpact: 'Mengurangi skor kepatuhan WCAG 2.2 AA.',
          securityImpact: 'Tidak ada dampak keamanan.',
          performanceImpact: 'Tidak ada dampak performa.',
        },
        recommendations: {
          quickFix: 'Tambahkan `aria-label` deskriptif pada seluruh tombol ikon dan `<label>` pada input form.',
          standardFix: 'Naikkan padding tombol interaktif utama agar minimal 36–40px di layar sentuh.',
          structuralRefactoring: 'Audit komponen UI bersama dengan lint plugin `eslint-plugin-jsx-a11y`.',
          longTermImprovement: 'Sertakan pemeriksaan NVDA/VoiceOver pada QA rilis.',
        },
        validationMethod: 'Jalankan ulang audit UWSAE dari browser dan pastikan unlabeled controls = 0.',
        effort: 'LOW',
      });
    }

    const resp = clientVitals.responsiveDomScan;
    compatibilityChecks.push({
      id: 'COMP-RESP-01',
      dimensionId: 'compatibility',
      category: 'Layout & Overflow',
      name: `Live Viewport Overflow & Chart Canvas Sizing (${clientVitals.viewportWidth}x${clientVitals.viewportHeight})`,
      status:
        resp.horizontalOverflowPx <= 2 && resp.zeroSizeChartsCount === 0
          ? 'PASS'
          : 'WARNING',
      severity: 'MEDIUM',
      executionMode: 'CLIENT_TELEMETRY',
      durationMs: 6,
      expected: '0px horizontal document overflow; 0 collapsed zero-dimension chart canvases',
      actual: `HorizontalOverflow=${resp.horizontalOverflowPx}px | Charts=${resp.totalChartsCount} (Collapsed=${resp.zeroSizeChartsCount}) | ClippedNodes=${resp.clippedTextElementsCount}`,
      evidence: `UA: ${clientVitals.userAgent.slice(0, 90)} | DPR=${clientVitals.devicePixelRatio}`,
      location: 'Rendered SPA Layout',
    });

    if (resp.horizontalOverflowPx > 2 || resp.zeroSizeChartsCount > 0) {
      findings.push({
        id: 'FND-COMP-OVERFLOW',
        dimensionId: 'compatibility',
        title: `Terdeteksi Overflow Horizontal (${resp.horizontalOverflowPx}px) atau Canvas Grafik Kosong (${resp.zeroSizeChartsCount})`,
        severity: 'MEDIUM',
        status: 'OPEN',
        likelihood: 3,
        impact: 3,
        riskScore: 9,
        riskLevel: 'MEDIUM',
        location: 'src/components/*',
        rootCause: 'Kontainer grid/tabel melebar melewati batas viewport atau grafik berada di tab tersembunyi tanpa ResizeObserver aktif.',
        technicalEvidence: `Overflow=${resp.horizontalOverflowPx}px, ZeroSizeCharts=${resp.zeroSizeChartsCount}`,
        impactAnalysis: {
          userImpact: 'Muncul scrollbar horizontal atau area kosong pada resolusi tertentu.',
          businessImpact: 'Menurunkan kualitas pengalaman analitis pada tablet/mobile.',
          securityImpact: 'Tidak ada dampak keamanan.',
          performanceImpact: 'Tidak ada dampak latensi.',
        },
        recommendations: {
          quickFix: 'Tambahkan `min-w-0` pada flex/grid child dan `overflow-x-auto` pada wrapper tabel.',
          standardFix: 'Gunakan breakpoint grid responsif (`grid-cols-1 md:grid-cols-2 xl:grid-cols-4`).',
          structuralRefactoring: 'Lakukan uji visual pada lebar 375px, 768px, 1280px, dan 1920px.',
          longTermImprovement: 'Tambahkan screenshot visual regression test otomatis.',
        },
        validationMethod: 'Jalankan ulang audit UWSAE dan pastikan HorizontalOverflow <= 2px.',
        effort: 'LOW',
      });
    }
  } else {
    accessibilityChecks.push({
      id: 'A11Y-DOM-01',
      dimensionId: 'accessibility',
      category: 'Live DOM WCAG Scan',
      name: 'Interactive Controls Labels, Contrast & Landmark DOM Scan',
      status: 'NOT_TESTED',
      severity: 'MEDIUM',
      executionMode: 'UNAVAILABLE_TOOL',
      durationMs: 0,
      expected: 'Live DOM scan from rendered browser session',
      actual: 'NOT TESTED — Audit executed headless via API without browser DOM payload',
      evidence: 'Launch audit from the UWSAE UI Dashboard to execute live browser DOM inspection.',
    });
    compatibilityChecks.push({
      id: 'COMP-RESP-01',
      dimensionId: 'compatibility',
      category: 'Layout & Overflow',
      name: 'Live Viewport Overflow & Chart Sizing Inspection',
      status: 'NOT_TESTED',
      severity: 'MEDIUM',
      executionMode: 'UNAVAILABLE_TOOL',
      durationMs: 0,
      expected: 'Live browser viewport & layout measurements',
      actual: 'NOT TESTED — No browser telemetry attached to this API invocation',
      evidence: 'Launch audit from the UWSAE UI Dashboard to inspect live layout.',
    });
  }

  // Honest Manual / External Browser Matrix Checks (NEVER fabricated as PASS!)
  accessibilityChecks.push({
    id: 'A11Y-SR-MANUAL',
    dimensionId: 'accessibility',
    category: 'Assistive Technology',
    name: 'Screen Reader Navigation (NVDA / VoiceOver / TalkBack)',
    status: 'NOT_TESTED',
    severity: 'LOW',
    executionMode: 'UNAVAILABLE_TOOL',
    durationMs: 0,
    expected: 'Full keyboard & screen-reader walkthrough across interactive financial tables',
    actual: 'NOT TESTED — Requires human assistive-technology operator (cannot be asserted automatically here)',
    evidence: 'Marked honestly as NOT_TESTED per UWSAE Zero-Fabrication Policy.',
  });

  compatibilityChecks.push({
    id: 'COMP-CROSSBROWSER-01',
    dimensionId: 'compatibility',
    category: 'Cross-Engine Matrix',
    name: 'Multi-Browser Matrix (Firefox Gecko, Safari WebKit, Real Mobile iOS/Android)',
    status: 'NOT_TESTED',
    severity: 'LOW',
    executionMode: 'UNAVAILABLE_TOOL',
    durationMs: 0,
    expected: 'Automated multi-engine Playwright/WebKit execution across Chrome, Firefox, Safari',
    actual: 'NOT TESTED — Playwright/WebKit browser binaries not installed in container runtime',
    evidence: 'Only active browser session telemetry can be verified live; external engines remain NOT_TESTED.',
  });

  return { accessibilityChecks, compatibilityChecks, findings };
}

function scoreFromChecks(checks: AuditCheckRecord[]): {
  score: number;
  status: AuditStatus;
  confidencePct: number;
  passed: number;
  failed: number;
  warning: number;
  notTested: number;
  blocked: number;
  automatedChecks: number;
} {
  let passed = 0;
  let failed = 0;
  let warning = 0;
  let notTested = 0;
  let blocked = 0;

  let weightedPoints = 0;
  let executedWeight = 0;

  for (const c of checks) {
    const sevWeight =
      c.severity === 'CRITICAL' ? 4 : c.severity === 'HIGH' ? 3 : c.severity === 'MEDIUM' ? 2 : 1;

    if (c.status === 'PASS') {
      passed++;
      weightedPoints += 100 * sevWeight;
      executedWeight += sevWeight;
    } else if (c.status === 'WARNING') {
      warning++;
      weightedPoints += 65 * sevWeight;
      executedWeight += sevWeight;
    } else if (c.status === 'FAIL') {
      failed++;
      weightedPoints += 10 * sevWeight;
      executedWeight += sevWeight;
    } else if (c.status === 'BLOCKED') {
      blocked++;
    } else if (c.status === 'NOT_TESTED') {
      notTested++;
    }
  }

  const total = checks.length;
  const executedCount = passed + failed + warning;
  const confidencePct = total > 0 ? Math.round((executedCount / total) * 100) : 0;

  if (executedCount === 0) {
    return {
      score: 0,
      status: blocked > 0 ? 'BLOCKED' : 'NOT_TESTED',
      confidencePct: 0,
      passed,
      failed,
      warning,
      notTested,
      blocked,
      automatedChecks: 0,
    };
  }

  const score = round2(weightedPoints / executedWeight);
  const status: AuditStatus =
    failed > 0 ? 'FAIL' : warning > 0 ? 'WARNING' : 'PASS';

  return {
    score,
    status,
    confidencePct,
    passed,
    failed,
    warning,
    notTested,
    blocked,
    automatedChecks: checks.filter((c) => c.executionMode !== 'UNAVAILABLE_TOOL').length,
  };
}

function buildDimensionIntelligence(
  dimId: AuditDimensionId,
  score: number,
  status: AuditStatus,
  checks: AuditCheckRecord[],
  findings: AuditFinding[]
): DimensionIntelligence {
  const dimFindings = findings.filter((f) => f.dimensionId === dimId);
  const failedList = checks.filter((c) => c.status === 'FAIL').map((c) => c.name);
  const warningList = checks.filter((c) => c.status === 'WARNING').map((c) => c.name);
  const notTestedList = checks.filter((c) => c.status === 'NOT_TESTED' || c.status === 'BLOCKED').map((c) => c.name);

  if (status === 'NOT_TESTED' || status === 'BLOCKED') {
    return {
      descriptive: `Dimensi ${DIMENSION_META[dimId].name} belum dieksekusi sepenuhnya (status: ${status}).`,
      diagnostic: `Pemeriksaan yang belum berjalan: ${notTestedList.join('; ') || 'memerlukan input browser telemetry'}.`,
      impact: 'Confidence skor dimensi ini rendah karena bukti eksekusi riil belum lengkap.',
      prescriptive: 'Jalankan audit melalui UI UWSAE di browser agar pemeriksaan DOM & telemetry terukur otomatis.',
    };
  }

  const descriptive = `Skor ${DIMENSION_META[dimId].name} berada pada ${score}/100 (${status}) dengan ${checks.filter((c) => c.status === 'PASS').length} pemeriksaan lulus, ${warningList.length} peringatan, dan ${failedList.length} kegagalan.`;
  const diagnostic =
    failedList.length > 0
      ? `Kegagalan terdeteksi pada: ${failedList.join('; ')}.`
      : warningList.length > 0
        ? `Tidak ada kegagalan fatal, namun terdapat catatan pada: ${warningList.join('; ')}.`
        : 'Seluruh pemeriksaan otomatis pada dimensi ini lulus sesuai ekspektasi tanpa deviasi.';
  const impact =
    dimFindings.length > 0
      ? `${dimFindings.length} temuan terbuka dengan risk score tertinggi ${Math.max(...dimFindings.map((f) => f.riskScore))}/25 berpotensi memengaruhi keandalan atau kepatuhan rilis.`
      : 'Risiko operasional pada dimensi ini rendah dan tidak menghambat kesiapan rilis.';
  const prescriptive =
    dimFindings[0]?.recommendations.standardFix ||
    'Pertahankan pemeriksaan otomatis ini dalam regresi berkala setiap kali ada perubahan kode.';

  return { descriptive, diagnostic, impact, prescriptive };
}

export function buildAuditDiff(
  currentRun: {
    overallScore: number;
    dimensions: DimensionReport[];
    findings: AuditFinding[];
  },
  previousRun: UwsaeAuditRun | null
): AuditHistoryDiff | null {
  if (!previousRun) return null;

  const prevDimMap = new Map(previousRun.dimensions.map((d) => [d.id, d]));
  const dimensionDeltas = currentRun.dimensions.map((curr) => {
    const prev = prevDimMap.get(curr.id);
    const previousScore = prev ? prev.score : 0;
    return {
      dimensionId: curr.id,
      name: curr.name,
      previousScore,
      currentScore: curr.score,
      delta: round2(curr.score - previousScore),
    };
  });

  const prevTitles = new Set(previousRun.findings.map((f) => f.title));
  const currTitles = new Set(currentRun.findings.map((f) => f.title));

  const resolvedFindingTitles = Array.from(prevTitles).filter((t) => !currTitles.has(t));
  const newFindingTitles = Array.from(currTitles).filter((t) => !prevTitles.has(t));
  const persistingFindingTitles = Array.from(currTitles).filter((t) => prevTitles.has(t));

  return {
    previousRunId: previousRun.runId,
    previousExecutedAt: previousRun.executedAt,
    overallScoreDelta: round2(currentRun.overallScore - previousRun.overallScore),
    dimensionDeltas,
    resolvedFindingTitles,
    newFindingTitles,
    persistingFindingTitles,
  };
}

export function assembleUwsaeReport(params: {
  runId: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  executedBy: string;
  environment: AuditEnvironment;
  triggerType: UwsaeAuditRun['triggerType'];
  selectedModules: AuditDimensionId[];
  controlState: UwsaeAuditRun['controlState'];
  discovery: RepoDiscoveryReport;
  performance: PerformanceObservatorySnapshot;
  checksByDimension: Record<AuditDimensionId, AuditCheckRecord[]>;
  findings: AuditFinding[];
  previousRun: UwsaeAuditRun | null;
  executionLogs: ExecutionLogEntry[];
}): UwsaeAuditRun {
  const orderedDims: AuditDimensionId[] = [
    'functional',
    'security',
    'performance',
    'code_quality',
    'reliability',
    'accessibility',
    'compatibility',
    'deployment',
  ];

  const dimensions: DimensionReport[] = orderedDims.map((dimId) => {
    const meta = DIMENSION_META[dimId];
    const checks = params.checksByDimension[dimId] || [];
    const sc = scoreFromChecks(checks);
    const intel = buildDimensionIntelligence(dimId, sc.score, sc.status, checks, params.findings);
    return {
      id: dimId,
      name: meta.name,
      weightPct: meta.weightPct,
      score: sc.score,
      status: sc.status,
      confidencePct: sc.confidencePct,
      automatedChecks: sc.automatedChecks,
      passedChecks: sc.passed,
      failedChecks: sc.failed,
      warningChecks: sc.warning,
      notTestedChecks: sc.notTested,
      blockedChecks: sc.blocked,
      summary: intel.descriptive,
      intelligence: intel,
      checks,
    };
  });

  // Weighted score across active tested dimensions
  let weightedSum = 0;
  let activeWeightSum = 0;
  for (const d of dimensions) {
    if (d.status !== 'NOT_TESTED' && d.status !== 'BLOCKED') {
      weightedSum += d.score * d.weightPct;
      activeWeightSum += d.weightPct;
    }
  }
  const overallScore = activeWeightSum > 0 ? round2(weightedSum / activeWeightSum) : 0;

  const allChecks = orderedDims.flatMap((id) => params.checksByDimension[id] || []);
  const counts = {
    totalChecks: allChecks.length,
    passed: allChecks.filter((c) => c.status === 'PASS').length,
    failed: allChecks.filter((c) => c.status === 'FAIL').length,
    warning: allChecks.filter((c) => c.status === 'WARNING').length,
    notTested: allChecks.filter((c) => c.status === 'NOT_TESTED').length,
    blocked: allChecks.filter((c) => c.status === 'BLOCKED').length,
    notApplicable: allChecks.filter((c) => c.status === 'NOT_APPLICABLE').length,
    criticalFindings: params.findings.filter((f) => f.severity === 'CRITICAL').length,
    highFindings: params.findings.filter((f) => f.severity === 'HIGH').length,
    mediumFindings: params.findings.filter((f) => f.severity === 'MEDIUM').length,
    lowFindings: params.findings.filter((f) => f.severity === 'LOW').length,
  };

  const executedTotal = counts.passed + counts.failed + counts.warning;
  const testCoveragePct = counts.totalChecks > 0 ? round2((executedTotal / counts.totalChecks) * 100) : 0;
  const confidencePct = testCoveragePct;

  let productionGate: UwsaeAuditRun['productionGate'] = 'READY';
  let productionGateReason =
    'Seluruh pemeriksaan kritikal lulus tanpa temuan CRITICAL atau kegagalan fungsional.';

  if (counts.criticalFindings > 0 || counts.failed > 0) {
    productionGate = 'BLOCKED';
    productionGateReason = `Diblokir untuk production: terdapat ${counts.criticalFindings} temuan CRITICAL dan ${counts.failed} check FAIL yang wajib diselesaikan terlebih dahulu.`;
  } else if (counts.highFindings > 0 || counts.warning > 0 || overallScore < 85) {
    productionGate = 'CONDITIONAL';
    productionGateReason = `Layak rilis secara bersyarat (Conditional): skor ${overallScore}/100 dengan ${counts.highFindings} temuan HIGH dan ${counts.warning} peringatan operasional/keamanan.`;
  }

  const overallStatus: AuditStatus =
    counts.failed > 0 ? 'FAIL' : counts.warning > 0 ? 'WARNING' : executedTotal > 0 ? 'PASS' : 'NOT_TESTED';

  const executiveNarrative: DimensionIntelligence = {
    descriptive: `Audit teknis UWSAE pada ${params.discovery.packageName} (${params.environment}) mengevaluasi ${params.discovery.totalSourceFiles} file sumber (${params.discovery.totalLoc.toLocaleString('id-ID')} LOC), ${params.discovery.apiEndpoints.length} endpoint API, dan ${params.discovery.dbTables.length} tabel PostgreSQL. Skor kesehatan sistem terukur ${overallScore}/100 dengan ${counts.passed} PASS, ${counts.warning} WARNING, ${counts.failed} FAIL, serta ${counts.notTested + counts.blocked} item NOT TESTED/BLOCKED.`,
    diagnostic:
      params.findings.length > 0
        ? `Temuan utama yang memengaruhi skor berasal dari: ${params.findings.slice(0, 3).map((f) => f.title).join('; ')}.`
        : 'Tidak ditemukan temuan kegagalan fungsional, kebocoran kredensial, maupun error TypeScript.',
    impact: productionGateReason,
    prescriptive:
      params.findings.length > 0
        ? `Prioritas perbaikan tercepat: (1) ${params.findings[0].recommendations.quickFix}`
        : 'Lanjutkan monitoring performa dan verifikasi ulang setiap sebelum deployment.',
  };

  const diffFromPrevious = buildAuditDiff(
    { overallScore, dimensions, findings: params.findings },
    params.previousRun
  );

  // Build 18-Section Enterprise Technical Audit Report (§IX)
  const sections18: StructuredAuditSection[] = [
    {
      sectionNumber: 1,
      title: '1. Executive Summary',
      content: `${executiveNarrative.descriptive}\n\nProduction Gate: ${productionGate} — ${productionGateReason}`,
    },
    {
      sectionNumber: 2,
      title: '2. System Architecture Overview',
      content: `Stack terdeteksi: ${params.discovery.frameworks.join(', ')}. Total ${params.discovery.totalSourceFiles} file sumber (${params.discovery.totalLoc} LOC), ${params.discovery.apiEndpoints.length} REST endpoint Express, dan ${params.discovery.dbTables.length} tabel Drizzle PostgreSQL pada runtime Node ${params.discovery.runtimeNodeVersion}.`,
    },
    {
      sectionNumber: 3,
      title: '3. Audit Scope & Execution Coverage',
      content: `Mode: ${params.triggerType} | Environment: ${params.environment} | Dimensi: ${params.selectedModules.join(', ')}. Coverage eksekusi otomatis riil: ${testCoveragePct}% (${executedTotal}/${counts.totalChecks} checks dieksekusi; ${counts.notTested} NOT TESTED, ${counts.blocked} BLOCKED).`,
    },
    {
      sectionNumber: 4,
      title: '4. Overall Health Scorecard & Dimension Breakdown',
      content: dimensions
        .map((d) => `- ${d.name} (${d.weightPct}%): ${d.score}/100 [${d.status}] | Confidence ${d.confidencePct}%`)
        .join('\n'),
    },
    {
      sectionNumber: 5,
      title: '5. Functional & Accounting Engine Audit',
      content: dimensions.find((d) => d.id === 'functional')?.intelligence.descriptive || '',
    },
    {
      sectionNumber: 6,
      title: '6. End-to-End Flow & Live API Probe Verification',
      content:
        (params.checksByDimension.functional || [])
          .filter((c) => c.id.startsWith('FUNC-API') || c.id.startsWith('FUNC-DB'))
          .map((c) => `[${c.status}] ${c.name}: ${c.actual}`)
          .join('\n') || 'Tidak dijalankan pada run selektif ini.',
    },
    {
      sectionNumber: 7,
      title: '7. Performance & Concurrency Benchmark Results',
      content:
        params.performance.benchmarks.length > 0
          ? params.performance.benchmarks
              .map(
                (b) =>
                  `${b.endpoint} (c=${b.concurrency}): avg=${b.avgMs}ms, p50=${b.p50Ms}ms, p90=${b.p90Ms}ms, p95=${b.p95Ms}ms, p99=${b.p99Ms}ms, RPS=${b.rps}/s, Err=${b.errorRatePct}%`
              )
              .join('\n')
          : 'Benchmark performa tidak dijalankan.',
    },
    {
      sectionNumber: 8,
      title: '8. Security & Vulnerability Assessment',
      content: (params.checksByDimension.security || [])
        .map((c) => `[${c.status}] ${c.name} — ${c.actual}`)
        .join('\n'),
    },
    {
      sectionNumber: 9,
      title: '9. Code Quality, Dependency Graph & Architecture Review',
      content: `Broken imports: ${params.discovery.brokenRelativeImports.length}, Circular cycles: ${params.discovery.circularDependencies.length}, Undeclared packages: ${params.discovery.undeclaredImportedPackages.length}, Unused packages: ${params.discovery.unusedDeclaredPackages.join(', ') || 'none'}.`,
    },
    {
      sectionNumber: 10,
      title: '10. Accessibility Evaluation (WCAG 2.2 AA)',
      content: (params.checksByDimension.accessibility || [])
        .map((c) => `[${c.status}] ${c.name}: ${c.actual}`)
        .join('\n'),
    },
    {
      sectionNumber: 11,
      title: '11. Browser, Viewport & Device Compatibility Evaluation',
      content: (params.checksByDimension.compatibility || [])
        .map((c) => `[${c.status}] ${c.name}: ${c.actual}`)
        .join('\n'),
    },
    {
      sectionNumber: 12,
      title: '12. Database Integrity & Transaction Verification',
      content: `PostgreSQL round-trip latency: ${params.performance.dbQueryLatencyMs}ms. Tabel aktif (${params.discovery.dbTables.length}): ${params.discovery.dbTables.map((t) => t.tableName).slice(0, 12).join(', ')}...`,
    },
    {
      sectionNumber: 13,
      title: '13. Deployment & Cloud Run Production Readiness',
      content: (params.checksByDimension.deployment || [])
        .map((c) => `[${c.status}] ${c.name}: ${c.actual}`)
        .join('\n'),
    },
    {
      sectionNumber: 14,
      title: '14. Risk Register & Severity Matrix (Likelihood x Impact)',
      content:
        params.findings.length > 0
          ? params.findings
              .map(
                (f) =>
                  `[${f.severity} | Risk ${f.riskScore}/25] ${f.title} @ ${f.location}`
              )
              .join('\n')
          : 'Tidak ada temuan risiko terbuka.',
    },
    {
      sectionNumber: 15,
      title: '15. Root Cause Analysis',
      content:
        params.findings.length > 0
          ? params.findings.map((f) => `- ${f.title}: ${f.rootCause}`).join('\n')
          : 'Nihil — tidak ada akar masalah terbuka.',
    },
    {
      sectionNumber: 16,
      title: '16. Strategic Recommendations & Improvement Roadmap',
      content:
        params.findings.length > 0
          ? params.findings
              .map(
                (f) =>
                  `${f.title}\n  Quick Fix: ${f.recommendations.quickFix}\n  Standard Fix: ${f.recommendations.standardFix}\n  Structural: ${f.recommendations.structuralRefactoring}`
              )
              .join('\n\n')
          : 'Pertahankan pipeline TypeScript strict & verifikasi audit sebelum rilis.',
    },
    {
      sectionNumber: 17,
      title: '17. Audit History Comparison (Before vs After)',
      content: diffFromPrevious
        ? `Dibandingkan run ${diffFromPrevious.previousRunId}: Delta Skor = ${diffFromPrevious.overallScoreDelta >= 0 ? '+' : ''}${diffFromPrevious.overallScoreDelta} | Resolved = ${diffFromPrevious.resolvedFindingTitles.length} | New = ${diffFromPrevious.newFindingTitles.length}`
        : 'Ini adalah baseline audit run pertama yang tersimpan.',
    },
    {
      sectionNumber: 18,
      title: '18. Verification & Test Evidence Log',
      content: `Total ${allChecks.length} checks dijalankan pada ${params.completedAt} dalam ${params.durationMs}ms. Memori server: RSS ${params.performance.serverMemoryMb.rssMb}MB, Heap ${params.performance.serverMemoryMb.heapUsedMb}MB.`,
    },
  ];

  return {
    runId: params.runId,
    executedAt: params.startedAt,
    completedAt: params.completedAt,
    durationMs: params.durationMs,
    executedBy: params.executedBy,
    environment: params.environment,
    triggerType: params.triggerType,
    selectedModules: params.selectedModules,
    controlState: params.controlState,
    overallScore,
    overallStatus,
    productionGate,
    productionGateReason,
    testCoveragePct,
    confidencePct,
    counts,
    executiveNarrative,
    dimensions,
    findings: params.findings.sort((a, b) => b.riskScore - a.riskScore),
    discovery: params.discovery,
    performance: params.performance,
    diffFromPrevious,
    sections18,
    executionLogs: params.executionLogs,
  };
}
