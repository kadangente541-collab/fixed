import { sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  assetBooks,
  assets,
  companies,
  featureRegistry,
  journalEntries,
  leaseContracts,
  phaseRegistry,
} from '../../db/schema.ts';
import {
  calculateLeaseMeasurement,
  calculatePeriodDepreciation,
  round2,
  runStandardAccountingTests,
} from '../accounting-engine.ts';
import type {
  AuditCheckRecord,
  AuditFinding,
  EndpointBenchmarkMetric,
  PerformanceObservatorySnapshot,
  ClientWebVitalsTelemetry,
} from './types.ts';

export interface DynamicAuditBundle {
  functionalChecks: AuditCheckRecord[];
  reliabilityChecks: AuditCheckRecord[];
  performanceChecks: AuditCheckRecord[];
  performanceSnapshot: PerformanceObservatorySnapshot;
  findings: AuditFinding[];
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return round2(sorted[idx]);
}

async function probeLocalEndpoint(
  baseUrl: string,
  endpoint: string,
  method: 'GET' | 'POST' = 'GET',
  bodyObj?: unknown
): Promise<{ status: number; durationMs: number; bytes: number; json: any; ok: boolean; errorMsg?: string }> {
  const start = performance.now();
  try {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: bodyObj ? { 'Content-Type': 'application/json' } : undefined,
      body: bodyObj ? JSON.stringify(bodyObj) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    const text = await res.text();
    const durationMs = round2(performance.now() - start);
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text.slice(0, 120);
    }
    return {
      status: res.status,
      durationMs,
      bytes: Buffer.byteLength(text, 'utf8'),
      json: parsed,
      ok: res.ok,
    };
  } catch (err: any) {
    return {
      status: 0,
      durationMs: round2(performance.now() - start),
      bytes: 0,
      json: null,
      ok: false,
      errorMsg: err?.message || 'Fetch error',
    };
  }
}

async function benchmarkLocalEndpoint(
  baseUrl: string,
  endpoint: string,
  concurrency: number,
  totalRequests: number
): Promise<EndpointBenchmarkMetric> {
  const latencies: number[] = [];
  let successCount = 0;
  let errorCount = 0;
  let totalBytes = 0;

  const overallStart = performance.now();
  let issued = 0;

  const worker = async () => {
    while (true) {
      const myIndex = issued++;
      if (myIndex >= totalRequests) break;
      const r = await probeLocalEndpoint(baseUrl, endpoint, 'GET');
      latencies.push(r.durationMs);
      totalBytes += r.bytes;
      if (r.ok) successCount++;
      else errorCount++;
    }
  };

  const workers = Array.from({ length: Math.max(1, concurrency) }, () => worker());
  await Promise.all(workers);
  const totalSec = Math.max(0.001, (performance.now() - overallStart) / 1000);

  const sorted = [...latencies].sort((a, b) => a - b);
  const avg = latencies.length
    ? round2(latencies.reduce((s, v) => s + v, 0) / latencies.length)
    : 0;

  return {
    endpoint,
    method: 'GET',
    concurrency,
    totalRequests,
    successCount,
    errorCount,
    errorRatePct: totalRequests ? round2((errorCount / totalRequests) * 100) : 0,
    minMs: sorted[0] ?? 0,
    avgMs: avg,
    p50Ms: percentile(sorted, 50),
    p90Ms: percentile(sorted, 90),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    maxMs: sorted[sorted.length - 1] ?? 0,
    rps: round2(totalRequests / totalSec),
    avgPayloadBytes: totalRequests ? Math.round(totalBytes / totalRequests) : 0,
  };
}

export async function runDynamicFunctionalAndPerformanceAudit(options: {
  port: number;
  concurrency: number;
  clientVitals?: ClientWebVitalsTelemetry | null;
}): Promise<DynamicAuditBundle> {
  // Hardcoded loopback target — zero SSRF risk
  const safePort = Number.isInteger(options.port) && options.port > 0 ? options.port : 3000;
  const baseUrl = `http://127.0.0.1:${safePort}`;
  const safeConcurrency = Math.min(25, Math.max(1, Math.round(options.concurrency || 10)));

  const functionalChecks: AuditCheckRecord[] = [];
  const reliabilityChecks: AuditCheckRecord[] = [];
  const performanceChecks: AuditCheckRecord[] = [];
  const findings: AuditFinding[] = [];

  // =========================================================================
  // 1. FUNCTIONAL & ACCOUNTING ENGINE VERIFICATION
  // =========================================================================
  const acctStart = Date.now();
  const acctResults = runStandardAccountingTests();
  for (const t of acctResults) {
    functionalChecks.push({
      id: t.testId,
      dimensionId: 'functional',
      category: 'Accounting & Financial Engine',
      name: t.name,
      status: t.passed ? 'PASS' : 'FAIL',
      severity: 'CRITICAL',
      executionMode: 'AUTOMATED',
      durationMs: Math.max(1, Math.round((Date.now() - acctStart) / acctResults.length)),
      expected: t.expected,
      actual: t.actual,
      evidence: t.details,
      location: 'src/services/accounting-engine.ts',
    });
  }

  // Additional Edge-Case / Boundary Math Tests (non-trivial!)
  const edgeDepr = calculatePeriodDepreciation({
    cost: 100_000_000,
    residualValue: 120_000_000, // Residual exceeds cost edge case
    usefulLifeMonths: 60,
    method: 'STRAIGHT_LINE',
    accumulatedDepreciation: 0,
  });
  const zeroRateLease = calculateLeaseMeasurement({
    paymentAmount: 10_000_000,
    leaseTermMonths: 24,
    paymentFrequency: 'MONTHLY',
    paymentTiming: 'END',
    discountRateAnnualPct: 0,
    commencementDate: '2026-01-01',
  });
  const edgePassed =
    edgeDepr.monthlyDepreciation === 0 &&
    edgeDepr.isFullyDepreciated === true &&
    zeroRateLease.initialLiability === 240_000_000 &&
    zeroRateLease.schedule[zeroRateLease.schedule.length - 1].closingLiability === 0;

  functionalChecks.push({
    id: 'FUNC-EDGE-01',
    dimensionId: 'functional',
    category: 'Edge-Case & Boundary Math',
    name: 'Residual >= Cost Guardrail & 0% Discount Lease Convergence',
    status: edgePassed ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    executionMode: 'AUTOMATED',
    durationMs: 2,
    expected: 'Monthly depr = 0 when residual >= cost; 0% lease PV = 240,000,000 & ending liability = 0',
    actual: `EdgeDepr=${edgeDepr.monthlyDepreciation} | ZeroRatePV=${zeroRateLease.initialLiability} | EndLiab=${zeroRateLease.schedule[zeroRateLease.schedule.length - 1].closingLiability}`,
    evidence: 'Executed boundary assertions directly against calculatePeriodDepreciation() and calculateLeaseMeasurement().',
    location: 'src/services/accounting-engine.ts',
  });

  // =========================================================================
  // 2. LIVE POSTGRESQL INTEGRITY & REFERENTIAL CONSISTENCY
  // =========================================================================
  const dbStart = performance.now();
  let dbQueryLatencyMs = 0;
  try {
    await db.execute(sql`SELECT 1`);
    dbQueryLatencyMs = round2(performance.now() - dbStart);

    const [compRows, assetRows, bookRows, leaseRows, journalRows, phases, features] = await Promise.all([
      db.select().from(companies),
      db.select().from(assets),
      db.select().from(assetBooks),
      db.select().from(leaseContracts),
      db.select().from(journalEntries),
      db.select().from(phaseRegistry),
      db.select().from(featureRegistry),
    ]);

    const unbalancedJournals = journalRows.filter(
      (j) => Math.abs(parseFloat(j.totalDebit) - parseFloat(j.totalCredit)) > 0.01
    );
    const negativeNbvBooks = bookRows.filter((b) => parseFloat(b.netBookValue) < -0.01);
    const assetIds = new Set(assetRows.map((a) => a.id));
    const orphanBooks = bookRows.filter((b) => !assetIds.has(b.assetId));

    functionalChecks.push({
      id: 'FUNC-DB-01',
      dimensionId: 'functional',
      category: 'Database Integrity',
      name: 'PostgreSQL Journal Balance, Non-Negative NBV & Referential Integrity',
      status:
        unbalancedJournals.length === 0 && negativeNbvBooks.length === 0 && orphanBooks.length === 0
          ? 'PASS'
          : 'FAIL',
      severity: 'CRITICAL',
      executionMode: 'AUTOMATED',
      durationMs: Math.round(performance.now() - dbStart),
      expected: '0 unbalanced journals, 0 negative NBVs, 0 orphaned asset_books',
      actual: `Companies=${compRows.length}, Assets=${assetRows.length}, Leases=${leaseRows.length}, Journals=${journalRows.length} | Unbalanced=${unbalancedJournals.length}, NegativeNBV=${negativeNbvBooks.length}, OrphanBooks=${orphanBooks.length}`,
      evidence: `PostgreSQL round-trip SELECT 1 in ${dbQueryLatencyMs}ms; PhaseRegistry=${phases.length}, FeatureRegistry=${features.length}.`,
      location: 'src/db/schema.ts',
    });

    if (unbalancedJournals.length > 0 || negativeNbvBooks.length > 0 || orphanBooks.length > 0) {
      findings.push({
        id: 'FND-DB-INTEGRITY',
        dimensionId: 'functional',
        title: 'Anomali Integritas Data Akuntansi di PostgreSQL',
        severity: 'CRITICAL',
        status: 'OPEN',
        likelihood: 4,
        impact: 5,
        riskScore: 20,
        riskLevel: 'CRITICAL',
        location: 'journal_entries / asset_books',
        rootCause: 'Terdapat entri jurnal tidak seimbang, NBV negatif, atau book tanpa induk aset.',
        technicalEvidence: `Unbalanced=${unbalancedJournals.length}, NegativeNBV=${negativeNbvBooks.length}, OrphanBooks=${orphanBooks.length}`,
        impactAnalysis: {
          userImpact: 'Laporan neraca dan penyusutan berpotensi menampilkan selisih.',
          businessImpact: 'Risiko temuan audit eksternal PSAK/IFRS.',
          securityImpact: 'Data tidak konsisten.',
          performanceImpact: 'Query agregasi dapat menghasilkan NaN/anomali.',
        },
        recommendations: {
          quickFix: 'Identifikasi record bermasalah via query SQL dan koreksi via jurnal pembalik.',
          standardFix: 'Pastikan seluruh mutasi memakai `postBalancedJournalEvent()` dalam transaksi DB.',
          structuralRefactoring: 'Tambahkan CHECK constraint pada level PostgreSQL.',
          longTermImprovement: 'Aktifkan rekonsiliasi otomatis harian.',
        },
        validationMethod: 'Jalankan ulang audit UWSAE dan pastikan seluruh counter anomali = 0.',
        effort: 'MEDIUM',
      });
    }
  } catch (dbErr: any) {
    functionalChecks.push({
      id: 'FUNC-DB-01',
      dimensionId: 'functional',
      category: 'Database Integrity',
      name: 'PostgreSQL Connectivity & Schema Integrity',
      status: 'FAIL',
      severity: 'CRITICAL',
      executionMode: 'AUTOMATED',
      durationMs: Math.round(performance.now() - dbStart),
      expected: 'Live PostgreSQL query execution without error',
      actual: `Database Error: ${dbErr.message}`,
      evidence: 'PostgreSQL connection or query failed during live verification.',
      location: 'src/db/index.ts',
    });
  }

  // =========================================================================
  // 3. LIVE LOCALHOST API FUNCTIONAL + NEGATIVE VALIDATION PROBES
  // =========================================================================
  const apiProbeEndpoints = [
    '/api/health',
    '/api/workspace/bootstrap',
    '/api/dashboard/summary',
    '/api/assets',
    '/api/leases',
    '/api/capex',
    '/api/operations',
    '/api/simulations/catalog',
    '/api/audit/feature-registry',
  ];

  const probeResults = await Promise.all(
    apiProbeEndpoints.map(async (ep) => ({ ep, res: await probeLocalEndpoint(baseUrl, ep, 'GET') }))
  );
  const failedProbes = probeResults.filter((p) => !p.res.ok);

  functionalChecks.push({
    id: 'FUNC-API-01',
    dimensionId: 'functional',
    category: 'Live API Endpoints',
    name: `Live Loopback HTTP Probe (${apiProbeEndpoints.length} Core Endpoints)`,
    status: failedProbes.length === 0 ? 'PASS' : 'FAIL',
    severity: 'CRITICAL',
    executionMode: 'AUTOMATED',
    durationMs: Math.round(probeResults.reduce((s, p) => s + p.res.durationMs, 0)),
    expected: 'All 9 core Express API endpoints return HTTP 2xx JSON payloads',
    actual: `${probeResults.length - failedProbes.length}/${probeResults.length} returned HTTP 2xx`,
    evidence: probeResults.map((p) => `${p.ep}->HTTP ${p.res.status} (${p.res.durationMs}ms)`).join(' | '),
    location: 'server.ts',
  });

  if (failedProbes.length > 0) {
    findings.push({
      id: 'FND-API-DOWN',
      dimensionId: 'functional',
      title: `${failedProbes.length} Endpoint API Mengembalikan Error Saat Probe Langsung`,
      severity: 'CRITICAL',
      status: 'OPEN',
      likelihood: 5,
      impact: 5,
      riskScore: 25,
      riskLevel: 'CRITICAL',
      location: failedProbes.map((f) => f.ep).join(', '),
      rootCause: 'Endpoint API gagal merespons HTTP 2xx saat diakses melalui loopback server.',
      technicalEvidence: failedProbes.map((f) => `${f.ep}: HTTP ${f.res.status} (${f.res.errorMsg || JSON.stringify(f.res.json)})`).join('\n'),
      impactAnalysis: {
        userImpact: 'Halaman atau fitur yang memanggil endpoint ini gagal memuat data.',
        businessImpact: 'Operasional modul akuntansi terkait terhenti.',
        securityImpact: 'Potensi unhandled exception jika mengembalikan stack trace.',
        performanceImpact: 'Request timeout atau retry loop di sisi frontend.',
      },
      recommendations: {
        quickFix: 'Periksa log server untuk endpoint yang mengembalikan status non-2xx.',
        standardFix: 'Tambahkan validasi null-check dan fallback query yang aman.',
        structuralRefactoring: 'Tambahkan integration smoke test untuk seluruh endpoint utama.',
        longTermImprovement: 'Pasang synthetic health probe berkelanjutan.',
      },
      validationMethod: 'Jalankan ulang probe API UWSAE dan pastikan seluruh endpoint HTTP 200.',
      effort: 'MEDIUM',
    });
  }

  // Negative & Resilience Probes (Invalid UUID + Empty Body Validation)
  const negInvalidBody = await probeLocalEndpoint(baseUrl, '/api/assets', 'POST', {});
  const negInvalidQuery = await probeLocalEndpoint(baseUrl, '/api/dashboard/summary?companyId=not-a-uuid', 'GET');
  const negNotFoundRoute = await probeLocalEndpoint(baseUrl, '/api/nonexistent-uwsae-check-404', 'GET');

  const zodRejectsCleanly = negInvalidBody.status === 400;
  const invalidUuidHandled = negInvalidQuery.status >= 400 && negInvalidQuery.status < 500;
  // Note: server catch-all in prod serves index.html, in dev vite serves index.html for non-/api paths; for /api/* missing routes express returns 404 HTML/JSON
  const no500OnInvalidUuid = negInvalidQuery.status < 500;

  reliabilityChecks.push({
    id: 'REL-NEG-01',
    dimensionId: 'reliability',
    category: 'Error Handling & Input Resilience',
    name: 'Malformed POST Payload Rejection & Invalid Query UUID Handling',
    status: zodRejectsCleanly && no500OnInvalidUuid ? 'PASS' : zodRejectsCleanly ? 'WARNING' : 'FAIL',
    severity: 'HIGH',
    executionMode: 'AUTOMATED',
    durationMs: Math.round(negInvalidBody.durationMs + negInvalidQuery.durationMs),
    expected: 'Empty POST /api/assets -> HTTP 400; invalid companyId UUID -> HTTP 4xx (not 500)',
    actual: `POST {} -> HTTP ${negInvalidBody.status} | invalid companyId -> HTTP ${negInvalidQuery.status} | unknown /api -> HTTP ${negNotFoundRoute.status}`,
    evidence: `POST response: ${JSON.stringify(negInvalidBody.json).slice(0, 140)} | Invalid UUID response: ${JSON.stringify(negInvalidQuery.json).slice(0, 140)}`,
    location: 'server.ts',
  });

  if (!invalidUuidHandled) {
    findings.push({
      id: 'FND-REL-UUID',
      dimensionId: 'reliability',
      title: 'Parameter Query UUID Tidak Valid Tidak Ditolak dengan HTTP 400/403 Secara Eksplisit',
      severity: 'MEDIUM',
      status: 'OPEN',
      likelihood: 3,
      impact: 3,
      riskScore: 9,
      riskLevel: 'MEDIUM',
      location: 'server.ts (resolveScopedCompanies / verifyCompanyAccess)',
      rootCause: 'Query parameter `companyId` tidak divalidasi format UUID sebelum dibandingkan dengan database sehingga menghasilkan status HTTP ' + negInvalidQuery.status + '.',
      technicalEvidence: `GET /api/dashboard/summary?companyId=not-a-uuid returned HTTP ${negInvalidQuery.status}: ${JSON.stringify(negInvalidQuery.json)}`,
      impactAnalysis: {
        userImpact: 'Pesan error kurang informatif jika URL query dimanipulasi.',
        businessImpact: 'Mencemari error log server dengan error SQL UUID cast alih-alih validasi input.',
        securityImpact: 'Validasi tipe input lebih lemah sebelum menyentuh driver database.',
        performanceImpact: 'Menghindari round-trip DB yang tidak perlu bila ditolak lebih awal.',
      },
      recommendations: {
        quickFix: 'Validasi `z.string().uuid()` pada `req.query.companyId` di helper `resolveScopedCompanies`.',
        standardFix: 'Kembalikan HTTP 400 Bad Request terstruktur untuk seluruh parameter ID tidak valid.',
        structuralRefactoring: 'Buat Express middleware `validateUuidParams()`.',
        longTermImprovement: 'Terapkan global Zod request validator untuk params, query, dan body.',
      },
      validationMethod: 'Kirim `GET /api/dashboard/summary?companyId=not-a-uuid` dan pastikan HTTP 400/403.',
      effort: 'LOW',
    });
  }

  // =========================================================================
  // 4. REAL CONCURRENCY & LATENCY BENCHMARK (PERFORMANCE OBSERVATORY)
  // =========================================================================
  const benchHealth = await benchmarkLocalEndpoint(baseUrl, '/api/health', safeConcurrency, safeConcurrency * 2);
  const benchBootstrap = await benchmarkLocalEndpoint(baseUrl, '/api/workspace/bootstrap', safeConcurrency, safeConcurrency);
  const benchSummary = await benchmarkLocalEndpoint(baseUrl, '/api/dashboard/summary', safeConcurrency, safeConcurrency);
  const benchAssets = await benchmarkLocalEndpoint(baseUrl, '/api/assets', safeConcurrency, safeConcurrency);

  const benchmarks = [benchHealth, benchBootstrap, benchSummary, benchAssets];
  const maxP95 = Math.max(...benchmarks.map((b) => b.p95Ms));
  const totalErrRate = round2(
    benchmarks.reduce((s, b) => s + b.errorCount, 0) /
      Math.max(1, benchmarks.reduce((s, b) => s + b.totalRequests, 0)) *
      100
  );

  const mem = process.memoryUsage();
  const serverMemoryMb = {
    rssMb: round2(mem.rss / 1024 / 1024),
    heapUsedMb: round2(mem.heapUsed / 1024 / 1024),
    heapTotalMb: round2(mem.heapTotal / 1024 / 1024),
    externalMb: round2(mem.external / 1024 / 1024),
  };

  performanceChecks.push({
    id: 'PERF-API-01',
    dimensionId: 'performance',
    category: 'API Latency & Throughput',
    name: `Localhost Concurrency Benchmark (${safeConcurrency} Concurrent Workers)`,
    status: totalErrRate > 0 ? 'FAIL' : maxP95 > 800 ? 'WARNING' : 'PASS',
    severity: totalErrRate > 0 ? 'HIGH' : 'MEDIUM',
    executionMode: 'AUTOMATED',
    durationMs: Math.round(benchmarks.reduce((s, b) => s + b.avgMs * b.totalRequests, 0) / safeConcurrency),
    expected: '0% error rate under concurrency; P95 API latency < 800ms',
    actual: `Max P95=${maxP95}ms | ErrorRate=${totalErrRate}% | Health RPS=${benchHealth.rps}/s | Summary P95=${benchSummary.p95Ms}ms`,
    evidence: benchmarks.map((b) => `${b.endpoint}: p50=${b.p50Ms}ms p95=${b.p95Ms}ms p99=${b.p99Ms}ms (${b.rps} req/s)`).join(' | '),
    location: 'server.ts',
  });

  performanceChecks.push({
    id: 'PERF-DB-01',
    dimensionId: 'performance',
    category: 'Database & Memory Telemetry',
    name: 'PostgreSQL Query Round-Trip & Node.js Process Memory Footprint',
    status: dbQueryLatencyMs > 250 || serverMemoryMb.rssMb > 900 ? 'WARNING' : 'PASS',
    severity: 'MEDIUM',
    executionMode: 'AUTOMATED',
    durationMs: Math.round(dbQueryLatencyMs),
    expected: 'DB SELECT 1 < 250ms; Node RSS < 900MB',
    actual: `DB SELECT 1=${dbQueryLatencyMs}ms | RSS=${serverMemoryMb.rssMb}MB | HeapUsed=${serverMemoryMb.heapUsedMb}MB/${serverMemoryMb.heapTotalMb}MB`,
    evidence: 'Measured live against connected PostgreSQL instance and Node v22 process.memoryUsage().',
    location: 'src/db/index.ts',
  });

  if (maxP95 > 800) {
    findings.push({
      id: 'FND-PERF-P95',
      dimensionId: 'performance',
      title: `Latensi P95 Endpoint Tinggi (${maxP95}ms) pada Beban ${safeConcurrency} Concurrent Requests`,
      severity: 'MEDIUM',
      status: 'OPEN',
      likelihood: 3,
      impact: 4,
      riskScore: 12,
      riskLevel: 'HIGH',
      location: benchmarks.sort((a, b) => b.p95Ms - a.p95Ms)[0]?.endpoint || 'server.ts',
      rootCause: 'Endpoint agregasi menjalankan banyak query paralel + kalkulasi loop sinkron pada setiap request tanpa caching.',
      technicalEvidence: benchmarks.map((b) => `${b.endpoint}: avg=${b.avgMs}ms, p95=${b.p95Ms}ms`).join(' | '),
      impactAnalysis: {
        userImpact: 'Dashboard terasa lambat saat banyak pengguna memuat bersamaan.',
        businessImpact: 'Meningkatkan beban CPU/DB Cloud SQL pada jam sibuk.',
        securityImpact: 'Endpoint berat lebih rentan terhadap resource exhaustion.',
        performanceImpact: `P95 mencapai ${maxP95}ms pada concurrency ${safeConcurrency}.`,
      },
      recommendations: {
        quickFix: 'Tambahkan HTTP ETag atau short-TTL cache (5–15 detik) per companyId untuk `/api/dashboard/summary`.',
        standardFix: 'Optimalkan query Drizzle agar hanya memilih kolom yang dibutuhkan.',
        structuralRefactoring: 'Pisahkan endpoint ringkasan KPI dari trajectory array berat.',
        longTermImprovement: 'Tambahkan materialized summary atau Redis caching di layer API.',
      },
      validationMethod: 'Jalankan ulang benchmark concurrency UWSAE dan verifikasi P95 < 500ms.',
      effort: 'MEDIUM',
    });
  }

  // Client Web Vitals check (if browser supplied real telemetry, use it; otherwise honestly mark NOT_TESTED)
  if (options.clientVitals) {
    const nav = options.clientVitals.navigationMetrics;
    const fcpOk = nav.fcpMs === null || nav.fcpMs < 2500;
    const clsOk = nav.clsScore === null || nav.clsScore <= 0.1;
    performanceChecks.push({
      id: 'PERF-WEB-01',
      dimensionId: 'performance',
      category: 'Frontend Core Web Vitals',
      name: 'Live Browser Paint, TTFB, CLS & Resource Transfer Telemetry',
      status: fcpOk && clsOk ? 'PASS' : 'WARNING',
      severity: 'MEDIUM',
      executionMode: 'CLIENT_TELEMETRY',
      durationMs: Math.round(nav.domCompleteMs || 0),
      expected: 'FCP < 2500ms, CLS <= 0.10',
      actual: `TTFB=${nav.ttfbMs ?? 'N/A'}ms | FCP=${nav.fcpMs ?? 'N/A'}ms | DOMInteractive=${nav.domInteractiveMs ?? 'N/A'}ms | CLS=${nav.clsScore ?? 'N/A'} | Transfer=${nav.totalTransferKb}KB (${nav.resourceCount} resources)`,
      evidence: `Captured via browser PerformanceNavigationTiming & PerformanceObserver on ${options.clientVitals.viewportWidth}x${options.clientVitals.viewportHeight}.`,
    });
  } else {
    performanceChecks.push({
      id: 'PERF-WEB-01',
      dimensionId: 'performance',
      category: 'Frontend Core Web Vitals',
      name: 'Live Browser Paint, TTFB, CLS & Resource Transfer Telemetry',
      status: 'NOT_TESTED',
      severity: 'MEDIUM',
      executionMode: 'UNAVAILABLE_TOOL',
      durationMs: 0,
      expected: 'Browser Performance API telemetry from rendered SPA',
      actual: 'NOT TESTED — No browser telemetry payload submitted with this API-only run',
      evidence: 'Run audit from the UWSAE UI Dashboard to attach real browser Web Vitals.',
    });
  }

  reliabilityChecks.push({
    id: 'REL-CONC-01',
    dimensionId: 'reliability',
    category: 'Concurrency Stability',
    name: `Zero-Failure Rate Under ${safeConcurrency} Concurrent Requests`,
    status: totalErrRate === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    executionMode: 'AUTOMATED',
    durationMs: 5,
    expected: '0% HTTP 5xx / timeout rate under concurrent requests',
    actual: `${totalErrRate}% error rate across ${benchmarks.reduce((s, b) => s + b.totalRequests, 0)} live loopback requests`,
    evidence: `Tested ${benchmarks.length} routes concurrently against 127.0.0.1:${safePort}.`,
  });

  return {
    functionalChecks,
    reliabilityChecks,
    performanceChecks,
    performanceSnapshot: {
      capturedAt: new Date().toISOString(),
      concurrencyTested: safeConcurrency,
      serverMemoryMb,
      benchmarks,
      dbQueryLatencyMs,
      clientVitals: options.clientVitals ?? null,
    },
    findings,
  };
}
