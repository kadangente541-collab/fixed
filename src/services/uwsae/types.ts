export type AuditStatus =
  | 'PASS'
  | 'FAIL'
  | 'WARNING'
  | 'NOT_TESTED'
  | 'BLOCKED'
  | 'NOT_APPLICABLE';

export type AuditSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type AuditDimensionId =
  | 'functional'
  | 'security'
  | 'performance'
  | 'code_quality'
  | 'reliability'
  | 'accessibility'
  | 'compatibility'
  | 'deployment';

export type AuditEnvironment = 'development' | 'staging' | 'production-like';

export type RemediationEffort = 'LOW' | 'MEDIUM' | 'HIGH';

export type ExecutionMode = 'AUTOMATED' | 'CLIENT_TELEMETRY' | 'UNAVAILABLE_TOOL';

export interface AuditCheckRecord {
  id: string;
  dimensionId: AuditDimensionId;
  category: string;
  name: string;
  status: AuditStatus;
  severity: AuditSeverity;
  executionMode: ExecutionMode;
  durationMs: number;
  expected: string;
  actual: string;
  evidence: string;
  location?: string;
}

export interface AuditFinding {
  id: string;
  dimensionId: AuditDimensionId;
  title: string;
  severity: AuditSeverity;
  status: 'OPEN' | 'RESOLVED';
  likelihood: number; // 1-5
  impact: number; // 1-5
  riskScore: number; // 1-25
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  location: string;
  rootCause: string;
  technicalEvidence: string;
  impactAnalysis: {
    userImpact: string;
    businessImpact: string;
    securityImpact: string;
    performanceImpact: string;
  };
  recommendations: {
    quickFix: string;
    standardFix: string;
    structuralRefactoring: string;
    longTermImprovement: string;
  };
  validationMethod: string;
  effort: RemediationEffort;
}

export interface DimensionIntelligence {
  descriptive: string;
  diagnostic: string;
  impact: string;
  prescriptive: string;
}

export interface DimensionReport {
  id: AuditDimensionId;
  name: string;
  weightPct: number;
  score: number; // 0-100
  status: AuditStatus;
  confidencePct: number; // 0-100
  automatedChecks: number;
  passedChecks: number;
  failedChecks: number;
  warningChecks: number;
  notTestedChecks: number;
  blockedChecks: number;
  summary: string;
  intelligence: DimensionIntelligence;
  checks: AuditCheckRecord[];
}

export interface ModuleGraphNode {
  id: string;
  layer: 'server' | 'service' | 'db' | 'ui' | 'config';
  loc: number;
  importsCount: number;
  importedByCount: number;
}

export interface ModuleGraphEdge {
  from: string;
  to: string;
}

export interface ApiEndpointInfo {
  method: string;
  path: string;
  line: number;
  hasAuthMiddleware: boolean;
}

export interface DbTableInfo {
  exportName: string;
  tableName: string;
  line: number;
}

export interface EnvVarPresence {
  key: string;
  documentedInExample: boolean;
  configuredInRuntime: boolean;
}

export interface RepoDiscoveryReport {
  scannedAt: string;
  rootName: string;
  runtimeNodeVersion: string;
  languages: string[];
  frameworks: string[];
  totalSourceFiles: number;
  totalLoc: number;
  packageName: string;
  packageDependenciesCount: number;
  devDependenciesCount: number;
  undeclaredImportedPackages: string[];
  unusedDeclaredPackages: string[];
  brokenRelativeImports: { file: string; importPath: string }[];
  circularDependencies: string[][];
  unreferencedFiles: string[];
  apiEndpoints: ApiEndpointInfo[];
  dbTables: DbTableInfo[];
  envPresence: EnvVarPresence[];
  graphNodes: ModuleGraphNode[];
  graphEdges: ModuleGraphEdge[];
}

export interface EndpointBenchmarkMetric {
  endpoint: string;
  method: string;
  concurrency: number;
  totalRequests: number;
  successCount: number;
  errorCount: number;
  errorRatePct: number;
  minMs: number;
  avgMs: number;
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  rps: number;
  avgPayloadBytes: number;
}

export interface ClientWebVitalsTelemetry {
  capturedAt: string;
  userAgent: string;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  navigationMetrics: {
    ttfbMs: number | null;
    domInteractiveMs: number | null;
    domCompleteMs: number | null;
    fcpMs: number | null;
    clsScore: number | null;
    resourceCount: number;
    totalTransferKb: number;
  };
  accessibilityDomScan: {
    totalInteractiveElements: number;
    missingAriaOrTextButtons: number;
    inputsWithoutLabels: number;
    imagesWithoutAlt: number;
    duplicateIdsCount: number;
    headingSkipsCount: number;
    hasMainLandmark: boolean;
    hasNavLandmark: boolean;
    smallTouchTargetsCount: number;
    lowContrastSamplesCount: number;
    contrastSamplesChecked: number;
    details: string[];
  };
  responsiveDomScan: {
    horizontalOverflowPx: number;
    clippedTextElementsCount: number;
    zeroSizeChartsCount: number;
    totalChartsCount: number;
    viewportMatrix: {
      label: string;
      width: number;
      status: AuditStatus;
      note: string;
    }[];
  };
}

export interface PerformanceObservatorySnapshot {
  capturedAt: string;
  concurrencyTested: number;
  serverMemoryMb: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    externalMb: number;
  };
  benchmarks: EndpointBenchmarkMetric[];
  dbQueryLatencyMs: number;
  clientVitals: ClientWebVitalsTelemetry | null;
}

export interface ExecutionLogEntry {
  timestamp: string;
  phase: string;
  level: 'INFO' | 'PASS' | 'WARN' | 'ERROR';
  message: string;
}

export interface AuditHistoryDiff {
  previousRunId: string;
  previousExecutedAt: string;
  overallScoreDelta: number;
  dimensionDeltas: {
    dimensionId: AuditDimensionId;
    name: string;
    previousScore: number;
    currentScore: number;
    delta: number;
  }[];
  resolvedFindingTitles: string[];
  newFindingTitles: string[];
  persistingFindingTitles: string[];
}

export interface StructuredAuditSection {
  sectionNumber: number;
  title: string;
  content: string;
}

export interface UwsaeAuditRun {
  runId: string;
  executedAt: string;
  completedAt: string;
  durationMs: number;
  executedBy: string;
  environment: AuditEnvironment;
  triggerType: 'FULL_AUDIT' | 'MODULE_AUDIT' | 'RERUN_FAILED' | 'SELF_AUDIT';
  selectedModules: AuditDimensionId[];
  controlState: 'COMPLETED' | 'STOPPED' | 'FAILED';
  overallScore: number;
  overallStatus: AuditStatus;
  productionGate: 'READY' | 'CONDITIONAL' | 'BLOCKED';
  productionGateReason: string;
  testCoveragePct: number;
  confidencePct: number;
  counts: {
    totalChecks: number;
    passed: number;
    failed: number;
    warning: number;
    notTested: number;
    blocked: number;
    notApplicable: number;
    criticalFindings: number;
    highFindings: number;
    mediumFindings: number;
    lowFindings: number;
  };
  executiveNarrative: DimensionIntelligence;
  dimensions: DimensionReport[];
  findings: AuditFinding[];
  discovery: RepoDiscoveryReport;
  performance: PerformanceObservatorySnapshot;
  diffFromPrevious: AuditHistoryDiff | null;
  sections18: StructuredAuditSection[];
  executionLogs: ExecutionLogEntry[];
}
