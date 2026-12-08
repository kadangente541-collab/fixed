import fs from 'fs';
import path from 'path';
import type {
  ApiEndpointInfo,
  DbTableInfo,
  EnvVarPresence,
  ModuleGraphEdge,
  ModuleGraphNode,
  RepoDiscoveryReport,
} from './types.ts';

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.next',
  'build',
  'coverage',
  '.aistudio',
]);

const KNOWN_CLI_OR_BUILD_PACKAGES = new Set([
  'tailwindcss',
  '@tailwindcss/vite',
  'autoprefixer',
  'typescript',
  'tsx',
  'esbuild',
  'drizzle-kit',
  '@vitejs/plugin-react',
  '@types/express',
  '@types/node',
  '@types/pg',
  '@types/react',
  '@types/react-dom',
  'dotenv',
]);

function safeResolveInRoot(rootDir: string, targetPath: string): string | null {
  const resolved = path.resolve(rootDir, targetPath);
  if (resolved === rootDir || resolved.startsWith(rootDir + path.sep)) {
    return resolved;
  }
  return null;
}

function collectSourceFiles(rootDir: string, currentDir: string, acc: string[]): void {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    if (entry.name.startsWith('.env')) continue;
    const full = path.join(currentDir, entry.name);
    if (!full.startsWith(rootDir + path.sep) && full !== rootDir) continue;
    if (entry.isDirectory()) {
      // Skip binary asset folders
      const rel = path.relative(rootDir, full);
      if (rel.startsWith('public/assets')) continue;
      collectSourceFiles(rootDir, full, acc);
    } else if (/\.(ts|tsx|js|jsx|mts|mjs)$/.test(entry.name)) {
      acc.push(full);
    }
  }
}

function classifyLayer(relPath: string): ModuleGraphNode['layer'] {
  if (relPath === 'server.ts') return 'server';
  if (relPath.startsWith('src/db/')) return 'db';
  if (relPath.startsWith('src/services/') || relPath.startsWith('src/middleware/')) return 'service';
  if (relPath.startsWith('src/components/') || relPath === 'src/App.tsx' || relPath === 'src/main.tsx') return 'ui';
  return 'config';
}

function resolveImportTarget(rootDir: string, fromFileRel: string, spec: string): string | null {
  const fromDir = path.dirname(path.join(rootDir, fromFileRel));
  const candidateBase = path.resolve(fromDir, spec);
  if (!candidateBase.startsWith(rootDir + path.sep)) return null;

  const candidates = [
    candidateBase,
    `${candidateBase}.ts`,
    `${candidateBase}.tsx`,
    `${candidateBase}.js`,
    `${candidateBase}.jsx`,
    path.join(candidateBase, 'index.ts'),
    path.join(candidateBase, 'index.tsx'),
  ];

  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return path.relative(rootDir, c);
    }
  }
  return null;
}

function extractImports(content: string): string[] {
  const specs: string[] = [];
  const regex = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const spec = match[1] || match[2];
    if (spec) specs.push(spec);
  }
  return specs;
}

function extractRootPackageName(spec: string): string {
  if (spec.startsWith('@')) {
    const parts = spec.split('/');
    return parts.slice(0, 2).join('/');
  }
  return spec.split('/')[0];
}

function findCycles(adj: Map<string, string[]>): string[][] {
  const state = new Map<string, number>(); // 0=unvisited, 1=visiting, 2=done
  const stack: string[] = [];
  const cycles: string[][] = [];

  const dfs = (node: string) => {
    state.set(node, 1);
    stack.push(node);
    const neighbors = adj.get(node) || [];
    for (const next of neighbors) {
      const s = state.get(next) || 0;
      if (s === 1) {
        const idx = stack.indexOf(next);
        if (idx >= 0 && cycles.length < 10) {
          cycles.push([...stack.slice(idx), next]);
        }
      } else if (s === 0) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  };

  for (const key of adj.keys()) {
    if ((state.get(key) || 0) === 0) {
      dfs(key);
    }
  }
  return cycles;
}

function extractExpressRoutes(serverContent: string): ApiEndpointInfo[] {
  const lines = serverContent.split('\n');
  const endpoints: ApiEndpointInfo[] = [];
  const routeRegex = /^\s*app\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]\s*,(.*)$/;
  lines.forEach((line, idx) => {
    const m = routeRegex.exec(line);
    if (m) {
      const rest = m[3] || '';
      endpoints.push({
        method: m[1].toUpperCase(),
        path: m[2],
        line: idx + 1,
        hasAuthMiddleware: rest.includes('requireAuth'),
      });
    }
  });
  return endpoints;
}

function extractDbTables(schemaContent: string): DbTableInfo[] {
  const lines = schemaContent.split('\n');
  const tables: DbTableInfo[] = [];
  const tblRegex = /export\s+const\s+(\w+)\s*=\s*pgTable\(\s*['"]([^'"]+)['"]/;
  lines.forEach((line, idx) => {
    const m = tblRegex.exec(line);
    if (m) {
      tables.push({
        exportName: m[1],
        tableName: m[2],
        line: idx + 1,
      });
    }
  });
  return tables;
}

export function scanRepositoryIntelligence(rootDir = process.cwd()): RepoDiscoveryReport {
  const safeRoot = path.resolve(rootDir);
  const absFiles: string[] = [];
  collectSourceFiles(safeRoot, safeRoot, absFiles);

  let packageName = 'unknown';
  const declaredDeps = new Set<string>();
  const devDeps = new Set<string>();
  let pkgRaw: any = {};

  const pkgPath = safeResolveInRoot(safeRoot, 'package.json');
  if (pkgPath && fs.existsSync(pkgPath)) {
    pkgRaw = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    packageName = pkgRaw.name || 'valora-ledger';
    Object.keys(pkgRaw.dependencies || {}).forEach((k) => declaredDeps.add(k));
    Object.keys(pkgRaw.devDependencies || {}).forEach((k) => devDeps.add(k));
  }

  const allDeclared = new Set([...declaredDeps, ...devDeps]);
  const usedPackages = new Set<string>();
  const brokenRelativeImports: { file: string; importPath: string }[] = [];
  const graphEdges: ModuleGraphEdge[] = [];
  const adj = new Map<string, string[]>();
  const inboundCount = new Map<string, number>();
  const outboundCount = new Map<string, number>();
  const fileLoc = new Map<string, number>();
  let totalLoc = 0;

  const relFiles = absFiles.map((f) => path.relative(safeRoot, f));

  for (const rel of relFiles) {
    const full = safeResolveInRoot(safeRoot, rel);
    if (!full) continue;
    const content = fs.readFileSync(full, 'utf-8');
    const loc = content.split('\n').length;
    fileLoc.set(rel, loc);
    totalLoc += loc;

    const specs = extractImports(content);
    for (const spec of specs) {
      if (spec.startsWith('./') || spec.startsWith('../')) {
        const resolved = resolveImportTarget(safeRoot, rel, spec);
        if (!resolved) {
          // Ignore CSS/asset imports if file exists as non-ts
          const fromDir = path.dirname(full);
          const directCheck = path.resolve(fromDir, spec);
          if (!fs.existsSync(directCheck)) {
            brokenRelativeImports.push({ file: rel, importPath: spec });
          }
        } else {
          graphEdges.push({ from: rel, to: resolved });
          if (!adj.has(rel)) adj.set(rel, []);
          adj.get(rel)!.push(resolved);
          outboundCount.set(rel, (outboundCount.get(rel) || 0) + 1);
          inboundCount.set(resolved, (inboundCount.get(resolved) || 0) + 1);
        }
      } else if (!spec.startsWith('node:') && !spec.startsWith('@/')) {
        const rootPkg = extractRootPackageName(spec);
        // Filter Node built-ins
        if (!['fs', 'path', 'url', 'http', 'https', 'crypto', 'child_process', 'util', 'os', 'stream'].includes(rootPkg)) {
          usedPackages.add(rootPkg);
        }
      }
    }
  }

  const undeclaredImportedPackages = Array.from(usedPackages).filter((p) => !allDeclared.has(p));
  const unusedDeclaredPackages = Array.from(declaredDeps).filter(
    (p) => !usedPackages.has(p) && !KNOWN_CLI_OR_BUILD_PACKAGES.has(p)
  );

  const entrypoints = new Set([
    'server.ts',
    'src/main.tsx',
    'vite.config.ts',
    'src/db/drizzle.config.ts',
  ]);
  const unreferencedFiles = relFiles.filter(
    (rel) => !entrypoints.has(rel) && (inboundCount.get(rel) || 0) === 0
  );

  const circularDependencies = findCycles(adj);

  const serverPath = safeResolveInRoot(safeRoot, 'server.ts');
  const apiEndpoints = serverPath && fs.existsSync(serverPath)
    ? extractExpressRoutes(fs.readFileSync(serverPath, 'utf-8'))
    : [];

  const schemaPath = safeResolveInRoot(safeRoot, 'src/db/schema.ts');
  const dbTables = schemaPath && fs.existsSync(schemaPath)
    ? extractDbTables(fs.readFileSync(schemaPath, 'utf-8'))
    : [];

  const envExamplePath = safeResolveInRoot(safeRoot, '.env.example');
  const exampleKeys = new Set<string>();
  if (envExamplePath && fs.existsSync(envExamplePath)) {
    const lines = fs.readFileSync(envExamplePath, 'utf-8').split('\n');
    for (const l of lines) {
      const m = /^\s*([A-Z0-9_]+)\s*=/.exec(l);
      if (m) exampleKeys.add(m[1]);
    }
  }
  const trackedKeys = Array.from(
    new Set(['GEMINI_API_KEY', 'SQL_HOST', 'SQL_DB_NAME', 'NODE_ENV', 'PORT', ...Array.from(exampleKeys)])
  );
  const envPresence: EnvVarPresence[] = trackedKeys.map((key) => ({
    key,
    documentedInExample: exampleKeys.has(key),
    configuredInRuntime: Boolean(process.env[key] && process.env[key]!.trim().length > 0),
  }));

  const frameworks: string[] = [];
  if (declaredDeps.has('react')) frameworks.push(`React ${pkgRaw.dependencies?.react || ''}`.trim());
  if (declaredDeps.has('vite')) frameworks.push(`Vite ${pkgRaw.dependencies?.vite || ''}`.trim());
  if (declaredDeps.has('express')) frameworks.push(`Express ${pkgRaw.dependencies?.express || ''}`.trim());
  if (declaredDeps.has('drizzle-orm')) frameworks.push(`Drizzle ORM ${pkgRaw.dependencies?.['drizzle-orm'] || ''}`.trim());
  if (declaredDeps.has('pg')) frameworks.push('PostgreSQL (pg)');
  if (declaredDeps.has('echarts')) frameworks.push('Apache ECharts');
  if (devDeps.has('tailwindcss') || declaredDeps.has('@tailwindcss/vite')) frameworks.push('Tailwind CSS v4');
  if (declaredDeps.has('@google/genai')) frameworks.push('Google GenAI SDK');

  const languages = ['TypeScript', 'TSX / React JSX', 'SQL (PostgreSQL)', 'CSS (Tailwind)'];

  const graphNodes: ModuleGraphNode[] = relFiles.map((rel) => ({
    id: rel,
    layer: classifyLayer(rel),
    loc: fileLoc.get(rel) || 0,
    importsCount: outboundCount.get(rel) || 0,
    importedByCount: inboundCount.get(rel) || 0,
  }));

  return {
    scannedAt: new Date().toISOString(),
    rootName: path.basename(safeRoot),
    runtimeNodeVersion: process.version,
    languages,
    frameworks,
    totalSourceFiles: relFiles.length,
    totalLoc,
    packageName,
    packageDependenciesCount: declaredDeps.size,
    devDependenciesCount: devDeps.size,
    undeclaredImportedPackages,
    unusedDeclaredPackages,
    brokenRelativeImports,
    circularDependencies,
    unreferencedFiles,
    apiEndpoints,
    dbTables,
    envPresence,
    graphNodes,
    graphEdges,
  };
}
