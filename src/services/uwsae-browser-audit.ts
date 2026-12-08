import type { ClientWebVitalsTelemetry, UwsaeAuditRun } from './uwsae/types.ts';

function parseRgb(colorStr: string): [number, number, number] | null {
  const m = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const srgb = v / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(c1: [number, number, number], c2: [number, number, number]): number {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * Collects real live DOM Accessibility, Responsive Layout, Chart Canvas sizing,
 * and Browser Core Web Vitals telemetry without fabricating any metric.
 */
export function collectLiveBrowserTelemetry(): ClientWebVitalsTelemetry {
  const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  const nav = navEntries[0];
  const paintEntries = performance.getEntriesByType('paint');
  const fcpEntry = paintEntries.find((p) => p.name === 'first-contentful-paint');
  const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];

  let totalTransferBytes = 0;
  for (const r of resources) {
    totalTransferBytes += r.transferSize || r.encodedBodySize || 0;
  }

  // Real CLS estimation from buffered layout-shift entries if browser supports it
  let clsScore: number | null = null;
  try {
    const layoutShiftEntries = performance.getEntriesByType('layout-shift') as any[];
    if (layoutShiftEntries && layoutShiftEntries.length > 0) {
      clsScore = Number(
        layoutShiftEntries
          .filter((e) => !e.hadRecentInput)
          .reduce((sum, e) => sum + (e.value || 0), 0)
          .toFixed(4)
      );
    }
  } catch {
    clsScore = null;
  }

  // Accessibility DOM scan
  const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
  let missingAriaOrTextButtons = 0;
  let smallTouchTargetsCount = 0;
  const details: string[] = [];

  for (const btn of buttons) {
    const el = btn as HTMLElement;
    const label =
      (el.innerText || '').trim() ||
      (el.getAttribute('aria-label') || '').trim() ||
      (el.getAttribute('title') || '').trim();
    if (!label) {
      missingAriaOrTextButtons++;
      if (details.length < 5) {
        details.push(`Button without text/aria-label: <${el.tagName.toLowerCase()} class="${(el.className || '').toString().slice(0, 40)}">`);
      }
    }
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && (rect.width < 32 || rect.height < 28)) {
      smallTouchTargetsCount++;
    }
  }

  const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
  let inputsWithoutLabels = 0;
  for (const inp of inputs) {
    const el = inp as HTMLElement;
    const id = el.getAttribute('id');
    const hasForLabel = id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)) : false;
    const hasWrapLabel = Boolean(el.closest('label'));
    const hasAria = Boolean(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('placeholder'));
    if (!hasForLabel && !hasWrapLabel && !hasAria) {
      inputsWithoutLabels++;
    }
  }

  const images = Array.from(document.querySelectorAll('img'));
  const imagesWithoutAlt = images.filter((img) => !img.hasAttribute('alt')).length;

  const allWithId = Array.from(document.querySelectorAll('[id]'));
  const seenIds = new Set<string>();
  let duplicateIdsCount = 0;
  for (const el of allWithId) {
    const id = el.getAttribute('id') || '';
    if (seenIds.has(id)) duplicateIdsCount++;
    else seenIds.add(id);
  }

  const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'));
  let headingSkipsCount = 0;
  let prevLevel = 0;
  for (const h of headings) {
    const level = Number(h.tagName.slice(1));
    if (prevLevel > 0 && level > prevLevel + 1) headingSkipsCount++;
    prevLevel = level;
  }

  // Contrast sampling across visible primary text nodes
  const textCandidates = Array.from(document.querySelectorAll('h1, h2, h3, p, span, td, th, button')).slice(0, 40);
  let contrastSamplesChecked = 0;
  let lowContrastSamplesCount = 0;
  for (const node of textCandidates) {
    const cs = window.getComputedStyle(node);
    const fg = parseRgb(cs.color);
    let bgNode: HTMLElement | null = node as HTMLElement;
    let bg: [number, number, number] | null = null;
    while (bgNode) {
      const bgStyle = window.getComputedStyle(bgNode).backgroundColor;
      const parsed = parseRgb(bgStyle);
      if (parsed && !bgStyle.includes('rgba(0, 0, 0, 0)')) {
        bg = parsed;
        break;
      }
      bgNode = bgNode.parentElement;
    }
    if (fg && bg) {
      contrastSamplesChecked++;
      if (contrastRatio(fg, bg) < 4.2) {
        lowContrastSamplesCount++;
      }
    }
  }

  // Responsive DOM & Chart sizing scan
  const horizontalOverflowPx = Math.max(
    0,
    Math.round(document.documentElement.scrollWidth - document.documentElement.clientWidth)
  );
  const canvases = Array.from(document.querySelectorAll('canvas'));
  const zeroSizeChartsCount = canvases.filter((c) => {
    const r = c.getBoundingClientRect();
    return r.width === 0 || r.height === 0;
  }).length;

  let clippedTextElementsCount = 0;
  for (const el of Array.from(document.querySelectorAll('main p, main h1, main h2, main span')).slice(0, 60)) {
    const h = el as HTMLElement;
    if (h.clientWidth > 0 && h.scrollWidth > h.clientWidth + 6 && window.getComputedStyle(h).overflowX === 'hidden') {
      clippedTextElementsCount++;
    }
  }

  const vw = window.innerWidth;
  const viewportMatrix = [
    { label: 'Mobile Small (320px)', width: 320, status: 'NOT_TESTED' as const, note: `Active viewport is ${vw}px; 320px not rendered in current frame` },
    { label: 'Mobile Standard (375px–390px)', width: 390, status: 'NOT_TESTED' as const, note: `Active viewport is ${vw}px; resize browser to test live` },
    { label: 'Tablet (768px)', width: 768, status: 'NOT_TESTED' as const, note: `Active viewport is ${vw}px; resize browser to test live` },
    {
      label: `Active Viewport (${vw}px)`,
      width: vw,
      status: horizontalOverflowPx <= 2 ? ('PASS' as const) : ('WARNING' as const),
      note: `Measured live: overflow=${horizontalOverflowPx}px, charts=${canvases.length}`,
    },
  ];

  // Mark active bucket as PASS/WARNING if current vw matches closely
  for (const item of viewportMatrix) {
    if (Math.abs(vw - item.width) <= 80 && item.status === 'NOT_TESTED') {
      (item as any).status = horizontalOverflowPx <= 2 ? 'PASS' : 'WARNING';
      item.note = `Matched live viewport (${vw}px): overflow=${horizontalOverflowPx}px`;
    }
  }

  return {
    capturedAt: new Date().toISOString(),
    userAgent: navigator.userAgent,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1,
    navigationMetrics: {
      ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
      domInteractiveMs: nav ? Math.round(nav.domInteractive) : null,
      domCompleteMs: nav ? Math.round(nav.domComplete) : null,
      fcpMs: fcpEntry ? Math.round(fcpEntry.startTime) : null,
      clsScore,
      resourceCount: resources.length,
      totalTransferKb: Math.round(totalTransferBytes / 1024),
    },
    accessibilityDomScan: {
      totalInteractiveElements: buttons.length + inputs.length,
      missingAriaOrTextButtons,
      inputsWithoutLabels,
      imagesWithoutAlt,
      duplicateIdsCount,
      headingSkipsCount,
      hasMainLandmark: Boolean(document.querySelector('main')),
      hasNavLandmark: Boolean(document.querySelector('nav')),
      smallTouchTargetsCount,
      lowContrastSamplesCount,
      contrastSamplesChecked,
      details,
    },
    responsiveDomScan: {
      horizontalOverflowPx,
      clippedTextElementsCount,
      zeroSizeChartsCount,
      totalChartsCount: canvases.length,
      viewportMatrix,
    },
  };
}

export function exportUwsaeJsonReport(run: UwsaeAuditRun) {
  const blob = new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${run.runId}_report.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportUwsaeCsvFindings(run: UwsaeAuditRun) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'RunID',
    'Dimension',
    'CheckOrFindingID',
    'Type',
    'Status',
    'Severity',
    'RiskScore',
    'TitleOrCheck',
    'Location',
    'ActualOrRootCause',
    'RecommendationQuickFix',
  ];
  const rows: string[][] = [];
  for (const d of run.dimensions) {
    for (const c of d.checks) {
      rows.push([
        run.runId,
        d.name,
        c.id,
        'CHECK',
        c.status,
        c.severity,
        '',
        c.name,
        c.location || '',
        c.actual,
        c.expected,
      ]);
    }
  }
  for (const f of run.findings) {
    rows.push([
      run.runId,
      f.dimensionId,
      f.id,
      'FINDING',
      f.status,
      f.severity,
      String(f.riskScore),
      f.title,
      f.location,
      f.rootCause,
      f.recommendations.quickFix,
    ]);
  }
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${run.runId}_audit_matrix.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportUwsaeHtmlReport(run: UwsaeAuditRun) {
  const escHtml = (s: string) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>UWSAE Audit Report — ${escHtml(run.runId)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0b1017; color: #e2e8f0; margin: 0; padding: 32px; line-height: 1.5; }
  .wrap { max-width: 1100px; margin: 0 auto; }
  h1, h2, h3 { color: #f8fafc; margin-top: 24px; }
  .card { background: #121923; border: 1px solid #273342; border-radius: 10px; padding: 18px; margin-bottom: 16px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  .stat { font-size: 24px; font-weight: 700; font-family: monospace; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
  th, td { border-bottom: 1px solid #273342; padding: 8px 10px; text-align: left; }
  th { color: #94a3b8; font-size: 11px; text-transform: uppercase; }
  pre { white-space: pre-wrap; font-family: inherit; margin: 6px 0 0; color: #cbd5e1; }
  @media print { body { background: #ffffff; color: #111827; } .card { border-color: #cbd5e1; background: #f8fafc; } h1, h2, h3 { color: #0f172a; } }
</style>
</head>
<body>
<div class="wrap">
  <h1>Universal Web System Audit Engine (UWSAE) — Technical Report</h1>
  <p>Run ID: <strong>${escHtml(run.runId)}</strong> | Executed: ${escHtml(run.executedAt)} | Environment: ${escHtml(run.environment)} | Gate: <strong>${escHtml(run.productionGate)}</strong></p>

  <div class="grid">
    <div class="card"><div>Overall Score</div><div class="stat">${run.overallScore}/100</div></div>
    <div class="card"><div>Coverage</div><div class="stat">${run.testCoveragePct}%</div></div>
    <div class="card"><div>Pass / Warn / Fail</div><div class="stat">${run.counts.passed} / ${run.counts.warning} / ${run.counts.failed}</div></div>
    <div class="card"><div>Not Tested / Blocked</div><div class="stat">${run.counts.notTested} / ${run.counts.blocked}</div></div>
  </div>

  <h2>18-Section Enterprise Technical Audit</h2>
  ${run.sections18
    .map(
      (sec) => `<div class="card"><h3>${escHtml(sec.title)}</h3><pre>${escHtml(sec.content)}</pre></div>`
    )
    .join('\n')}

  <h2>Detailed Findings & Strategic Remediation</h2>
  <div class="card">
    <table>
      <thead><tr><th>ID</th><th>Severity</th><th>Risk</th><th>Finding</th><th>Root Cause & Quick Fix</th></tr></thead>
      <tbody>
        ${run.findings
          .map(
            (f) =>
              `<tr><td>${escHtml(f.id)}</td><td>${escHtml(f.severity)}</td><td>${f.riskScore}/25</td><td><strong>${escHtml(f.title)}</strong><br/><small>${escHtml(f.location)}</small></td><td>${escHtml(f.rootCause)}<br/><em>Quick Fix: ${escHtml(f.recommendations.quickFix)}</em></td></tr>`
          )
          .join('\n')}
      </tbody>
    </table>
  </div>
</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${run.runId}_report.html`;
  a.click();
  URL.revokeObjectURL(url);
}
