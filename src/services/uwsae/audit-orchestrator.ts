import crypto from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { auditLogs } from '../../db/schema.ts';
import { scanRepositoryIntelligence } from './repo-intelligence.ts';
import { runStaticSecurityAndDeploymentAudit } from './static-security-audit.ts';
import { runDynamicFunctionalAndPerformanceAudit } from './dynamic-functional-perf-audit.ts';
import {
  assembleUwsaeReport,
  buildAccessibilityAndCompatibilityChecks,
} from './intelligence-and-scoring.ts';
import type {
  AuditCheckRecord,
  AuditDimensionId,
  AuditEnvironment,
  AuditFinding,
  ClientWebVitalsTelemetry,
  ExecutionLogEntry,
  PerformanceObservatorySnapshot,
  UwsaeAuditRun,
} from './types.ts';

const ALL_DIMENSIONS: AuditDimensionId[] = [
  'functional',
  'security',
  'performance',
  'code_quality',
  'reliability',
  'accessibility',
  'compatibility',
  'deployment',
];

const memoryRunsCache: UwsaeAuditRun[] = [];
let activeControlSignal: { paused: boolean; stopped: boolean; activeRunId: string | null } = {
  paused: false,
  stopped: false,
  activeRunId: null,
};

async function waitIfPaused(): Promise<boolean> {
  let guard = 0;
  while (activeControlSignal.paused && !activeControlSignal.stopped && guard < 120) {
    await new Promise((r) => setTimeout(r, 250));
    guard++;
  }
  return activeControlSignal.stopped;
}

export function setUwsaeExecutionControl(action: 'PAUSE' | 'RESUME' | 'STOP') {
  if (action === 'PAUSE') activeControlSignal.paused = true;
  if (action === 'RESUME') activeControlSignal.paused = false;
  if (action === 'STOP') {
    activeControlSignal.stopped = true;
    activeControlSignal.paused = false;
  }
  return { ...activeControlSignal };
}

export function getUwsaeExecutionControl() {
  return { ...activeControlSignal };
}

export async function loadAuditHistory(limit = 20): Promise<UwsaeAuditRun[]> {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.action, 'UWSAE_AUDIT_RUN'), eq(auditLogs.entity, 'uwsae_system_audit')))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);

    const dbRuns = rows
      .map((r) => r.afterValue as UwsaeAuditRun | null)
      .filter((r): r is UwsaeAuditRun => Boolean(r && r.runId));

    if (dbRuns.length > 0) {
      return dbRuns;
    }
  } catch (err) {
    console.warn('UWSAE history DB load fallback to memory:', (err as Error).message);
  }
  return memoryRunsCache.slice(0, limit);
}

async function persistAuditRun(userId: string, userEmail: string, companyId: string | null, run: UwsaeAuditRun) {
  memoryRunsCache.unshift(run);
  if (memoryRunsCache.length > 25) memoryRunsCache.pop();

  try {
    await db.insert(auditLogs).values({
      userId,
      userEmail,
      companyId,
      action: 'UWSAE_AUDIT_RUN',
      entity: 'uwsae_system_audit',
      recordId: run.runId,
      afterValue: run,
      reason: `UWSAE ${run.triggerType} (${run.environment}) Score ${run.overallScore}/100 [${run.productionGate}]`,
    });
  } catch (err) {
    console.warn('UWSAE DB persist warning:', (err as Error).message);
  }
}

export async function executeUwsaeAudit(params: {
  rootDir?: string;
  port: number;
  userId: string;
  userEmail: string;
  companyId: string | null;
  environment?: AuditEnvironment;
  modules?: AuditDimensionId[];
  concurrency?: number;
  triggerType?: UwsaeAuditRun['triggerType'];
  clientVitals?: ClientWebVitalsTelemetry | null;
}): Promise<UwsaeAuditRun> {
  const rootDir = params.rootDir || process.cwd();
  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const runId = `UWSAE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const selectedModules = params.modules && params.modules.length > 0 ? params.modules : ALL_DIMENSIONS;
  const moduleSet = new Set<AuditDimensionId>(selectedModules);
  const environment = params.environment || 'development';
  const triggerType = params.triggerType || (selectedModules.length === ALL_DIMENSIONS.length ? 'FULL_AUDIT' : 'MODULE_AUDIT');

  activeControlSignal = { paused: false, stopped: false, activeRunId: runId };

  const logs: ExecutionLogEntry[] = [];
  const log = (phase: string, level: ExecutionLogEntry['level'], message: string) => {
    logs.push({ timestamp: new Date().toISOString(), phase, level, message });
  };

  log('DISCOVERY', 'INFO', `Memulai Repository Intelligence Scan pada ${rootDir}`);
  const discovery = scanRepositoryIntelligence(rootDir);
  log('DISCOVERY', 'PASS', `Terdeteksi ${discovery.totalSourceFiles} file sumber (${discovery.totalLoc} LOC), ${discovery.apiEndpoints.length} API routes, ${discovery.dbTables.length} tabel DB`);

  const previousHistory = await loadAuditHistory(1);
  const previousRun = previousHistory[0] || null;

  const checksByDimension: Record<AuditDimensionId, AuditCheckRecord[]> = {
    functional: [],
    security: [],
    performance: [],
    code_quality: [],
    reliability: [],
    accessibility: [],
    compatibility: [],
    deployment: [],
  };
  const findings: AuditFinding[] = [];

  let perfSnapshot: PerformanceObservatorySnapshot = {
    capturedAt: new Date().toISOString(),
    concurrencyTested: params.concurrency || 10,
    serverMemoryMb: {
      rssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      heapTotalMb: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
      externalMb: Math.round(process.memoryUsage().external / 1024 / 1024),
    },
    benchmarks: [],
    dbQueryLatencyMs: 0,
    clientVitals: params.clientVitals ?? null,
  };

  let stopped = await waitIfPaused();

  if (!stopped && (moduleSet.has('code_quality') || moduleSet.has('security') || moduleSet.has('deployment'))) {
    log('STATIC_SECURITY', 'INFO', 'Menjalankan TypeScript compiler check, supply-chain audit, dan OWASP security scan');
    const staticRes = await runStaticSecurityAndDeploymentAudit(rootDir, discovery);
    if (moduleSet.has('code_quality')) checksByDimension.code_quality.push(...staticRes.codeQualityChecks);
    if (moduleSet.has('security')) checksByDimension.security.push(...staticRes.securityChecks);
    if (moduleSet.has('deployment')) checksByDimension.deployment.push(...staticRes.deploymentChecks);
    findings.push(
      ...staticRes.findings.filter((f) => moduleSet.has(f.dimensionId))
    );
    log('STATIC_SECURITY', 'PASS', `Selesai static & security scan: ${staticRes.codeQualityChecks.length + staticRes.securityChecks.length + staticRes.deploymentChecks.length} checks`);
  }

  stopped = await waitIfPaused();

  if (!stopped && (moduleSet.has('functional') || moduleSet.has('reliability') || moduleSet.has('performance'))) {
    log('DYNAMIC_PERF', 'INFO', `Menjalankan test fungsional akuntansi, integritas PostgreSQL, negative probe & benchmark concurrency=${params.concurrency || 10}`);
    const dynRes = await runDynamicFunctionalAndPerformanceAudit({
      port: params.port,
      concurrency: params.concurrency || 10,
      clientVitals: params.clientVitals ?? null,
    });
    if (moduleSet.has('functional')) checksByDimension.functional.push(...dynRes.functionalChecks);
    if (moduleSet.has('reliability')) checksByDimension.reliability.push(...dynRes.reliabilityChecks);
    if (moduleSet.has('performance')) checksByDimension.performance.push(...dynRes.performanceChecks);
    perfSnapshot = dynRes.performanceSnapshot;
    findings.push(...dynRes.findings.filter((f) => moduleSet.has(f.dimensionId)));
    log('DYNAMIC_PERF', 'PASS', `Selesai dynamic & benchmark scan (DB latency ${perfSnapshot.dbQueryLatencyMs}ms)`);
  }

  stopped = await waitIfPaused();

  if (!stopped && (moduleSet.has('accessibility') || moduleSet.has('compatibility'))) {
    log('A11Y_COMPAT', 'INFO', 'Mengevaluasi aksesibilitas WCAG 2.2 AA & kompatibilitas viewport/browser');
    const ac = buildAccessibilityAndCompatibilityChecks(rootDir, params.clientVitals ?? null);
    if (moduleSet.has('accessibility')) checksByDimension.accessibility.push(...ac.accessibilityChecks);
    if (moduleSet.has('compatibility')) checksByDimension.compatibility.push(...ac.compatibilityChecks);
    findings.push(...ac.findings.filter((f) => moduleSet.has(f.dimensionId)));
    log('A11Y_COMPAT', 'PASS', `Selesai evaluasi aksesibilitas & kompatibilitas (${ac.accessibilityChecks.length + ac.compatibilityChecks.length} checks)`);
  }

  // Mark unselected dimensions explicitly as NOT_TESTED (if selective run)
  for (const dimId of ALL_DIMENSIONS) {
    if (!moduleSet.has(dimId)) {
      checksByDimension[dimId].push({
        id: `SKIP-${dimId.toUpperCase()}`,
        dimensionId: dimId,
        category: 'Selective Scope',
        name: `Modul ${dimId} tidak dipilih dalam eksekusi parsial`,
        status: 'NOT_TESTED',
        severity: 'LOW',
        executionMode: 'UNAVAILABLE_TOOL',
        durationMs: 0,
        expected: 'Included in full audit run',
        actual: 'NOT TESTED — Excluded by user selective module scope',
        evidence: `Selected modules: ${selectedModules.join(', ')}`,
      });
    }
  }

  const completedAt = new Date().toISOString();
  const durationMs = Date.now() - startMs;

  const report = assembleUwsaeReport({
    runId,
    startedAt,
    completedAt,
    durationMs,
    executedBy: params.userEmail,
    environment,
    triggerType,
    selectedModules,
    controlState: stopped ? 'STOPPED' : 'COMPLETED',
    discovery,
    performance: perfSnapshot,
    checksByDimension,
    findings,
    previousRun,
    executionLogs: logs,
  });

  activeControlSignal = { paused: false, stopped: false, activeRunId: null };
  await persistAuditRun(params.userId, params.userEmail, params.companyId, report);
  return report;
}

export async function rerunFailedFromPreviousRun(params: {
  previousRunId: string;
  port: number;
  userId: string;
  userEmail: string;
  companyId: string | null;
  clientVitals?: ClientWebVitalsTelemetry | null;
}): Promise<UwsaeAuditRun> {
  const history = await loadAuditHistory(20);
  const target = history.find((h) => h.runId === params.previousRunId) || history[0];
  if (!target) {
    return executeUwsaeAudit({
      port: params.port,
      userId: params.userId,
      userEmail: params.userEmail,
      companyId: params.companyId,
      triggerType: 'RERUN_FAILED',
      clientVitals: params.clientVitals,
    });
  }

  const failedModules = target.dimensions
    .filter((d) => d.failedChecks > 0 || d.warningChecks > 0)
    .map((d) => d.id);

  return executeUwsaeAudit({
    port: params.port,
    userId: params.userId,
    userEmail: params.userEmail,
    companyId: params.companyId,
    environment: target.environment,
    modules: failedModules.length > 0 ? failedModules : ALL_DIMENSIONS,
    concurrency: target.performance?.concurrencyTested || 10,
    triggerType: 'RERUN_FAILED',
    clientVitals: params.clientVitals ?? target.performance?.clientVitals ?? null,
  });
}

export async function runUwsaeSelfAudit(params: {
  port: number;
  userId: string;
  userEmail: string;
  companyId: string | null;
}) {
  const discovery = scanRepositoryIntelligence(process.cwd());
  const uwsaeModules = discovery.graphNodes.filter((n) => n.id.includes('uwsae') || n.id.includes('Uwsae'));
  const uwsaeEndpoints = discovery.apiEndpoints.filter((e) => e.path.startsWith('/api/uwsae'));
  const fullSelfRun = await executeUwsaeAudit({
    port: params.port,
    userId: params.userId,
    userEmail: params.userEmail,
    companyId: params.companyId,
    environment: 'development',
    concurrency: 5,
    triggerType: 'SELF_AUDIT',
  });

  return {
    selfAuditVerifiedAt: new Date().toISOString(),
    uwsaeFilesDetected: uwsaeModules.map((m) => ({ file: m.id, loc: m.loc, layer: m.layer })),
    uwsaeEndpointsDetected: uwsaeEndpoints,
    auditRunId: fullSelfRun.runId,
    overallScore: fullSelfRun.overallScore,
    productionGate: fullSelfRun.productionGate,
    counts: fullSelfRun.counts,
  };
}
