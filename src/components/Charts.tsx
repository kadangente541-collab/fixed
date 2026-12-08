import React, { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { formatCompactIDR, formatIDR } from '../lib/format.ts';
import {
  BASE_TOOLTIP_STYLE,
  CHART_PALETTE,
  EChartBox,
  TERMINAL_COLORS,
} from './EChartEngine.tsx';

function formatAxisCompact(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000_000) return `${(val / 1_000_000_000_000).toFixed(1)}T`;
  if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(0)}Jt`;
  if (abs >= 1_000) return `${(val / 1_000).toFixed(0)}Rb`;
  return String(Math.round(val));
}

// 1. Triple-Book Comparison Chart (PSAK vs IFRS vs Fiscal)
export function BookComparisonBarChart({
  data,
  onSelectBook,
}: {
  data: { book: string; nbv: number; cost: number }[];
  onSelectBook?: (book: string) => void;
}) {
  const option = useMemo<EChartsOption>(() => {
    const books = data.map((d) => `${d.book}`);
    const nbvVals = data.map((d) => d.nbv);
    const accumVals = data.map((d) => Math.max(0, d.cost - d.nbv));

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const label = rows[0]?.name || '';
          const lines = rows.map(
            (r: any) =>
              `<div style="display:flex;justify-content:space-between;gap:16px;"><span>${r.marker}${r.seriesName}</span><span style="font-family:JetBrains Mono,monospace;">${formatCompactIDR(Number(r.value))}</span></div>`
          );
          return `<div style="font-weight:600;margin-bottom:4px;">${label} Book</div>${lines.join('')}`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 16, left: 60, right: 16, bottom: 34 },
      xAxis: {
        type: 'category',
        data: books,
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.45 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => formatAxisCompact(v),
        },
      },
      series: [
        {
          name: 'Net Book Value',
          type: 'bar',
          stack: 'book',
          barMaxWidth: 44,
          data: nbvVals,
          itemStyle: { color: TERMINAL_COLORS.blue, borderRadius: [0, 0, 2, 2] },
        },
        {
          name: 'Accum. Depr & Adj.',
          type: 'bar',
          stack: 'book',
          barMaxWidth: 44,
          data: accumVals,
          itemStyle: { color: '#334155', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [data]);

  return (
    <EChartBox
      option={option}
      height={240}
      hasData={data.length > 0}
      exportFileName="triple_book_comparison"
      onChartClick={onSelectBook ? (p) => onSelectBook(p.name) : undefined}
    />
  );
}

// 2. Portfolio Donut Chart (with Click Cross-Filtering)
export function PortfolioDonutChart({
  data,
  selectedCategory,
  onSelectCategory,
}: {
  data: { name: string; value: number }[];
  selectedCategory?: string | null;
  onSelectCategory?: (category: string) => void;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);

  const option = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        trigger: 'item',
        ...BASE_TOOLTIP_STYLE,
        formatter: (p: any) =>
          `<div><div style="font-weight:600;margin-bottom:2px;">${p.name}</div><div style="font-family:JetBrains Mono,monospace;">${formatIDR(Number(p.value))} (${p.percent}%)</div></div>`,
      },
      legend: {
        type: 'scroll',
        orient: 'vertical',
        right: 4,
        top: 'middle',
        textStyle: {
          color: TERMINAL_COLORS.textSecondary,
          fontSize: 11,
          width: 115,
          overflow: 'truncate',
        },
        pageTextStyle: { color: TERMINAL_COLORS.textMuted },
        itemWidth: 10,
        itemHeight: 10,
      },
      color: CHART_PALETTE,
      series: [
        {
          name: 'Portfolio Allocation',
          type: 'pie',
          radius: ['52%', '78%'],
          center: ['32%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderColor: TERMINAL_COLORS.bgSurface,
            borderWidth: 2,
          },
          label: {
            show: true,
            position: 'center',
            formatter: () => `{lbl|Gross Cost}\n{val|${formatCompactIDR(total)}}`,
            rich: {
              lbl: { fontSize: 10, color: TERMINAL_COLORS.textMuted, lineHeight: 16 },
              val: {
                fontSize: 12,
                fontWeight: 600,
                fontFamily: 'JetBrains Mono, monospace',
                color: TERMINAL_COLORS.textPrimary,
              },
            },
          },
          data: data.map((d) => ({
            name: d.name,
            value: d.value,
            itemStyle:
              selectedCategory && selectedCategory !== d.name ? { opacity: 0.35 } : undefined,
          })),
        },
      ],
    };
  }, [data, total, selectedCategory]);

  return (
    <EChartBox
      option={option}
      height={240}
      hasData={data.length > 0 && total > 0}
      emptyMessage="No asset category data recorded yet."
      exportFileName="portfolio_category_donut"
      onChartClick={onSelectCategory ? (p) => onSelectCategory(p.name) : undefined}
    />
  );
}

// 3. CAPEX Budget vs Committed & Actual Stacked Horizontal Bar
export function CapexComparisonChart({
  data,
}: {
  data: { department: string; budget: number; committed: number; actual: number }[];
}) {
  const option = useMemo<EChartsOption>(() => {
    const depts = data.map((d) => d.department);
    const actuals = data.map((d) => d.actual);
    const committed = data.map((d) => d.committed);
    const remaining = data.map((d) => Math.max(0, d.budget - d.actual - d.committed));

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const title = rows[0]?.name || '';
          const body = rows
            .map(
              (r: any) =>
                `<div style="display:flex;justify-content:space-between;gap:16px;"><span>${r.marker}${r.seriesName}</span><span style="font-family:JetBrains Mono,monospace;">${formatCompactIDR(Number(r.value))}</span></div>`
            )
            .join('');
          return `<div style="font-weight:600;margin-bottom:4px;">${title}</div>${body}`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 12, left: 130, right: 20, bottom: 32 },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.45 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => formatAxisCompact(v),
        },
      },
      yAxis: {
        type: 'category',
        data: depts,
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 11, width: 118, overflow: 'truncate' },
      },
      series: [
        {
          name: 'Actual',
          type: 'bar',
          stack: 'capex',
          barMaxWidth: 20,
          data: actuals,
          itemStyle: { color: TERMINAL_COLORS.green },
        },
        {
          name: 'Committed',
          type: 'bar',
          stack: 'capex',
          barMaxWidth: 20,
          data: committed,
          itemStyle: { color: TERMINAL_COLORS.orange },
        },
        {
          name: 'Remaining Budget',
          type: 'bar',
          stack: 'capex',
          barMaxWidth: 20,
          data: remaining,
          itemStyle: { color: '#273342' },
        },
      ],
    };
  }, [data]);

  return (
    <EChartBox
      option={option}
      height={Math.max(210, data.length * 46 + 60)}
      hasData={data.length > 0}
      emptyMessage="No CAPEX budgets configured for the selected entity."
      exportFileName="capex_utilization"
    />
  );
}

// 4. Lease Maturity Principal + Interest Stacked Bar Chart
export function LeaseMaturityChart({
  schedules,
}: {
  schedules: { periodDate: string; principalReduction: string; interestExpense: string }[];
}) {
  const slice = useMemo(() => schedules.slice(0, 14), [schedules]);
  const option = useMemo<EChartsOption>(() => {
    const periods = slice.map((s) => s.periodDate.slice(0, 7));
    const principals = slice.map((s) => parseFloat(s.principalReduction) || 0);
    const interests = slice.map((s) => parseFloat(s.interestExpense) || 0);

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...BASE_TOOLTIP_STYLE,
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 14, left: 56, right: 14, bottom: 34 },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.45 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => formatAxisCompact(v),
        },
      },
      series: [
        {
          name: 'Principal Reduction',
          type: 'bar',
          stack: 'lease',
          barMaxWidth: 26,
          data: principals,
          itemStyle: { color: TERMINAL_COLORS.blue },
        },
        {
          name: 'Interest Expense',
          type: 'bar',
          stack: 'lease',
          barMaxWidth: 26,
          data: interests,
          itemStyle: { color: TERMINAL_COLORS.orange },
        },
      ],
    };
  }, [slice]);

  return (
    <EChartBox
      option={option}
      height={220}
      hasData={slice.length > 0}
      emptyMessage="No active lease amortization schedule."
      exportFileName="lease_maturity"
    />
  );
}

// 5. Valuation Waterfall Bridge (Gross Cost -> Accum Depr -> Impairment -> Reval -> NBV + ROU)
export function ValuationWaterfallChart({
  bridge,
}: {
  bridge: {
    grossCost: number;
    accumulatedDepreciation: number;
    accumulatedImpairment: number;
    revaluationReserve: number;
    psakNbv: number;
    totalRouAsset: number;
    totalCarryingFixedAndRou: number;
  };
}) {
  const option = useMemo<EChartsOption>(() => {
    const gross = bridge.grossCost;
    const depr = bridge.accumulatedDepreciation;
    const imp = bridge.accumulatedImpairment;
    const reval = bridge.revaluationReserve;
    const nbv = bridge.psakNbv;
    const rou = bridge.totalRouAsset;
    const total = bridge.totalCarryingFixedAndRou;

    const afterDepr = Math.max(0, gross - depr);
    const afterImp = Math.max(0, afterDepr - imp);

    const labels = [
      'Gross Cost',
      'Accum. Depr.',
      'Impairment',
      'Reval. OCI',
      'PSAK NBV',
      'ROU Asset',
      'Total Carrying',
    ];

    const helpers = [0, afterDepr, afterImp, afterImp, 0, nbv, 0];
    const positives: (number | string)[] = [
      gross,
      '-',
      '-',
      reval > 0 ? reval : '-',
      nbv,
      rou > 0 ? rou : '-',
      total,
    ];
    const negatives: (number | string)[] = [
      '-',
      depr > 0 ? depr : '-',
      imp > 0 ? imp : '-',
      '-',
      '-',
      '-',
      '-',
    ];

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const item = rows.find((r: any) => r.seriesName !== 'Base' && r.value !== '-');
          if (!item) return '';
          return `<div><div style="font-weight:600;margin-bottom:2px;">${item.name}</div><div style="font-family:JetBrains Mono,monospace;">${formatIDR(Number(item.value))}</div></div>`;
        },
      },
      grid: { top: 20, left: 60, right: 16, bottom: 32 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 10.5 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.45 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => formatAxisCompact(v),
        },
      },
      series: [
        {
          name: 'Base',
          type: 'bar',
          stack: 'waterfall',
          itemStyle: { borderColor: 'transparent', color: 'transparent' },
          emphasis: { itemStyle: { borderColor: 'transparent', color: 'transparent' } },
          data: helpers,
        },
        {
          name: 'Addition / Balance',
          type: 'bar',
          stack: 'waterfall',
          barMaxWidth: 38,
          data: positives.map((v, idx) =>
            typeof v === 'number'
              ? {
                  value: v,
                  itemStyle: {
                    color:
                      idx === 0
                        ? TERMINAL_COLORS.blue
                        : idx === 3
                          ? TERMINAL_COLORS.green
                          : idx === 4
                            ? TERMINAL_COLORS.cyan
                            : idx === 5
                              ? TERMINAL_COLORS.purple
                              : TERMINAL_COLORS.teal,
                    borderRadius: [3, 3, 0, 0],
                  },
                }
              : '-'
          ),
        },
        {
          name: 'Deduction',
          type: 'bar',
          stack: 'waterfall',
          barMaxWidth: 38,
          data: negatives.map((v) =>
            typeof v === 'number'
              ? {
                  value: v,
                  itemStyle: { color: TERMINAL_COLORS.red, borderRadius: [3, 3, 0, 0] },
                }
              : '-'
          ),
        },
      ],
    };
  }, [bridge]);

  return (
    <EChartBox
      option={option}
      height={265}
      hasData={bridge.grossCost > 0 || bridge.totalRouAsset > 0}
      exportFileName="valuation_waterfall"
    />
  );
}

// 6. Triple-Book 12-Period Depreciation Run-Off Combo Chart (Dual-Axis Line + Bar)
export function TripleBookTrajectoryChart({
  data,
}: {
  data: {
    period: string;
    psakDepr: number;
    ifrsDepr: number;
    fiscalDepr: number;
    psakNbv: number;
    ifrsNbv: number;
    fiscalNbv: number;
  }[];
}) {
  const option = useMemo<EChartsOption>(() => {
    const periods = data.map((d) => d.period);
    return {
      tooltip: {
        trigger: 'axis',
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const head = rows[0]?.axisValueLabel || '';
          const lines = rows
            .map(
              (r: any) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${r.marker}${r.seriesName}</span><span style="font-family:JetBrains Mono,monospace;">${formatCompactIDR(Number(r.value))}</span></div>`
            )
            .join('');
          return `<div style="font-weight:600;margin-bottom:4px;">Period ${head}</div>${lines}`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 10.5 },
        itemWidth: 10,
        itemHeight: 8,
      },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: 0,
        },
      ],
      grid: { top: 20, left: 58, right: 58, bottom: 38 },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: [
        {
          type: 'value',
          name: 'NBV',
          nameTextStyle: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
          splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.4 } },
          axisLabel: {
            color: TERMINAL_COLORS.textMuted,
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (v: number) => formatAxisCompact(v),
          },
        },
        {
          type: 'value',
          name: 'Depr/Bln',
          nameTextStyle: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
          splitLine: { show: false },
          axisLabel: {
            color: TERMINAL_COLORS.textMuted,
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (v: number) => formatAxisCompact(v),
          },
        },
      ],
      series: [
        {
          name: 'PSAK Monthly Depr',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 16,
          data: data.map((d) => d.psakDepr),
          itemStyle: { color: '#1E3A5F', borderRadius: [2, 2, 0, 0] },
        },
        {
          name: 'PSAK NBV',
          type: 'line',
          yAxisIndex: 0,
          smooth: true,
          symbolSize: 5,
          data: data.map((d) => d.psakNbv),
          lineStyle: { color: TERMINAL_COLORS.blue, width: 2 },
          itemStyle: { color: TERMINAL_COLORS.blue },
        },
        {
          name: 'IFRS NBV',
          type: 'line',
          yAxisIndex: 0,
          smooth: true,
          symbolSize: 5,
          data: data.map((d) => d.ifrsNbv),
          lineStyle: { color: TERMINAL_COLORS.cyan, width: 2 },
          itemStyle: { color: TERMINAL_COLORS.cyan },
        },
        {
          name: 'Fiscal NBV',
          type: 'line',
          yAxisIndex: 0,
          smooth: true,
          symbolSize: 4,
          data: data.map((d) => d.fiscalNbv),
          lineStyle: { color: TERMINAL_COLORS.purple, width: 1.75, type: 'dashed' },
          itemStyle: { color: TERMINAL_COLORS.purple },
        },
      ],
    };
  }, [data]);

  return (
    <EChartBox
      option={option}
      height={265}
      hasData={data.length > 0}
      exportFileName="triple_book_trajectory"
    />
  );
}

// 7. Portfolio Treemap Chart (Category Contribution with Click Cross-Filter)
export function PortfolioTreemapChart({
  data,
  onSelectCategory,
}: {
  data: { name: string; value: number }[];
  onSelectCategory?: (category: string) => void;
}) {
  const option = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        ...BASE_TOOLTIP_STYLE,
        formatter: (p: any) =>
          `<div><div style="font-weight:600;margin-bottom:2px;">${p.name}</div><div style="font-family:JetBrains Mono,monospace;">${formatIDR(Number(p.value))}</div></div>`,
      },
      color: CHART_PALETTE,
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          itemStyle: {
            borderColor: TERMINAL_COLORS.bgPrimary,
            borderWidth: 2,
            gapWidth: 2,
          },
          label: {
            show: true,
            color: '#F8FAFC',
            fontSize: 11,
            formatter: (p: any) => `${p.name}\n${formatCompactIDR(Number(p.value))}`,
          },
          data: data.map((d, idx) => ({
            name: d.name,
            value: d.value,
            itemStyle: { color: CHART_PALETTE[idx % CHART_PALETTE.length] },
          })),
        },
      ],
    };
  }, [data]);

  return (
    <EChartBox
      option={option}
      height={250}
      hasData={data.length > 0}
      exportFileName="category_treemap"
      onChartClick={onSelectCategory ? (p) => p?.name && onSelectCategory(p.name) : undefined}
    />
  );
}

// 8. Entity / Subsidiary Comparative Grouped Bar Chart
export function EntityComparisonGroupedChart({
  entities,
  onSelectEntity,
}: {
  entities: {
    companyId: string;
    companyCode: string;
    companyName: string;
    grossCost: number;
    psakNbv: number;
    leaseLiability: number;
  }[];
  onSelectEntity?: (companyCode: string) => void;
}) {
  const option = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const code = rows[0]?.name || '';
          const ent = entities.find((e) => e.companyCode === code);
          const lines = rows
            .map(
              (r: any) =>
                `<div style="display:flex;justify-content:space-between;gap:16px;"><span>${r.marker}${r.seriesName}</span><span style="font-family:JetBrains Mono,monospace;">${formatCompactIDR(Number(r.value))}</span></div>`
            )
            .join('');
          return `<div style="font-weight:600;margin-bottom:4px;">${code}${ent ? ` — ${ent.companyName}` : ''}</div>${lines}`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 16, left: 56, right: 16, bottom: 34 },
      xAxis: {
        type: 'category',
        data: entities.map((e) => e.companyCode),
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.45 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => formatAxisCompact(v),
        },
      },
      series: [
        {
          name: 'Gross Cost',
          type: 'bar',
          barMaxWidth: 22,
          data: entities.map((e) => e.grossCost),
          itemStyle: { color: TERMINAL_COLORS.blue },
        },
        {
          name: 'PSAK NBV',
          type: 'bar',
          barMaxWidth: 22,
          data: entities.map((e) => e.psakNbv),
          itemStyle: { color: TERMINAL_COLORS.cyan },
        },
        {
          name: 'Lease Liability',
          type: 'bar',
          barMaxWidth: 22,
          data: entities.map((e) => e.leaseLiability),
          itemStyle: { color: TERMINAL_COLORS.purple },
        },
      ],
    };
  }, [entities]);

  return (
    <EChartBox
      option={option}
      height={250}
      hasData={entities.length > 0}
      exportFileName="entity_comparison"
      onChartClick={onSelectEntity ? (p) => p?.name && onSelectEntity(p.name) : undefined}
    />
  );
}

// 9. Asset Utilization vs Remaining Life Bubble/Scatter Plot (Risk & Efficiency Matrix)
export function AssetRiskBubbleChart({
  assets,
  onSelectAsset,
}: {
  assets: {
    id: string;
    assetCode: string;
    assetName: string;
    utilizationPct: number;
    remainingLifePct: number;
    acquisitionCost: number;
    status: string;
    categoryName: string;
  }[];
  onSelectAsset?: (assetCode: string) => void;
}) {
  const maxCost = Math.max(1, ...assets.map((a) => a.acquisitionCost));

  const option = useMemo<EChartsOption>(() => {
    const statusGroups: { key: string; label: string; color: string }[] = [
      { key: 'IN_SERVICE', label: 'In Service', color: TERMINAL_COLORS.green },
      { key: 'UNDER_MAINTENANCE', label: 'Maintenance', color: TERMINAL_COLORS.orange },
      { key: 'IDLE', label: 'Idle / Standby', color: TERMINAL_COLORS.yellow },
      { key: 'DISPOSED', label: 'Disposed', color: TERMINAL_COLORS.textMuted },
    ];

    return {
      tooltip: {
        trigger: 'item',
        ...BASE_TOOLTIP_STYLE,
        formatter: (p: any) => {
          const d = p.data?.meta;
          if (!d) return '';
          return `<div>
            <div style="font-weight:600;color:#F1F5F9;">${d.assetCode} — ${d.assetName}</div>
            <div style="color:#A5B1C2;font-size:11px;margin-bottom:4px;">${d.categoryName} · ${d.status}</div>
            <div style="font-family:JetBrains Mono,monospace;font-size:11px;">
              Utilization: ${d.utilizationPct.toFixed(1)}%<br/>
              Remaining Life: ${d.remainingLifePct.toFixed(1)}%<br/>
              Acquisition Cost: ${formatCompactIDR(d.acquisitionCost)}
            </div>
          </div>`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 18, left: 48, right: 24, bottom: 38 },
      xAxis: {
        type: 'value',
        name: 'Utilization %',
        min: 0,
        max: 105,
        nameLocation: 'middle',
        nameGap: 22,
        nameTextStyle: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.4 } },
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'value',
        name: 'Rem. Life %',
        min: 0,
        max: 105,
        nameTextStyle: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.4 } },
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: statusGroups.map((grp) => {
        const items = assets.filter((a) => a.status === grp.key);
        return {
          name: grp.label,
          type: 'scatter',
          data: items.map((a) => ({
            value: [
              a.utilizationPct,
              a.remainingLifePct,
              Math.max(12, Math.min(44, Math.sqrt(a.acquisitionCost / maxCost) * 42)),
            ],
            meta: a,
          })),
          symbolSize: (val: number[]) => val[2] || 14,
          itemStyle: { color: grp.color, opacity: 0.82, borderColor: '#080B10', borderWidth: 1 },
        };
      }),
    };
  }, [assets, maxCost]);

  return (
    <EChartBox
      option={option}
      height={275}
      hasData={assets.length > 0}
      exportFileName="asset_risk_bubble"
      onChartClick={
        onSelectAsset ? (p) => p?.data?.meta?.assetCode && onSelectAsset(p.data.meta.assetCode) : undefined
      }
    />
  );
}

// 10. Condition x Status Heatmap Chart
export function ConditionStatusHeatmapChart({
  cells,
}: {
  cells: { condition: string; status: string; count: number; value: number }[];
}) {
  const conditions = ['EXCELLENT', 'GOOD', 'FAIR', 'DAMAGED'];
  const statuses = ['IN_SERVICE', 'UNDER_MAINTENANCE', 'IDLE', 'DISPOSED'];

  const option = useMemo<EChartsOption>(() => {
    const matrixData: [number, number, number, number][] = [];
    let maxCount = 1;

    for (let sIdx = 0; sIdx < statuses.length; sIdx++) {
      for (let cIdx = 0; cIdx < conditions.length; cIdx++) {
        const found = cells.find(
          (cell) => cell.condition === conditions[cIdx] && cell.status === statuses[sIdx]
        );
        const cnt = found ? found.count : 0;
        const val = found ? found.value : 0;
        if (cnt > maxCount) maxCount = cnt;
        matrixData.push([sIdx, cIdx, cnt, val]);
      }
    }

    return {
      tooltip: {
        position: 'top',
        ...BASE_TOOLTIP_STYLE,
        formatter: (p: any) => {
          const [sIdx, cIdx, cnt, val] = p.data;
          return `<div><div style="font-weight:600;">${conditions[cIdx]} · ${statuses[sIdx]}</div><div style="font-family:JetBrains Mono,monospace;font-size:11px;">${cnt} Assets · ${formatCompactIDR(val)}</div></div>`;
        },
      },
      grid: { top: 14, left: 84, right: 16, bottom: 42 },
      xAxis: {
        type: 'category',
        data: statuses.map((s) => s.replace(/_/g, ' ')),
        splitArea: { show: true },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 10 },
      },
      yAxis: {
        type: 'category',
        data: conditions,
        splitArea: { show: true },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 10 },
      },
      visualMap: {
        min: 0,
        max: maxCount,
        show: false,
        inRange: {
          color: ['#0D1118', '#1E3A5F', '#2563EB', '#19C7D9'],
        },
      },
      series: [
        {
          name: 'Asset Matrix',
          type: 'heatmap',
          data: matrixData,
          label: {
            show: true,
            color: '#F1F5F9',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 11,
            formatter: (p: any) => (p.data[2] > 0 ? String(p.data[2]) : '0'),
          },
          itemStyle: {
            borderColor: TERMINAL_COLORS.bgPrimary,
            borderWidth: 2,
          },
        },
      ],
    };
  }, [cells]);

  return (
    <EChartBox
      option={option}
      height={240}
      hasData={cells.length > 0}
      exportFileName="condition_status_heatmap"
    />
  );
}

// 11. Multi-Variable Portfolio Health Radar Chart
export function PortfolioHealthRadarChart({
  metrics,
}: {
  metrics: {
    availabilityPct: number;
    avgUtilizationPct: number;
    capexExecutionPct: number;
    verificationCoveragePct: number;
    remainingLifeAvgPct: number;
    bookAlignmentPct: number;
  };
}) {
  const option = useMemo<EChartsOption>(() => {
    return {
      tooltip: { ...BASE_TOOLTIP_STYLE },
      radar: {
        radius: '64%',
        indicator: [
          { name: 'Availability %', max: 100 },
          { name: 'Utilization %', max: 100 },
          { name: 'CAPEX Exec %', max: 100 },
          { name: 'QR Verified %', max: 100 },
          { name: 'Rem. Life %', max: 100 },
          { name: 'PSAK/IFRS Align %', max: 100 },
        ],
        axisName: { color: TERMINAL_COLORS.textSecondary, fontSize: 10.5 },
        splitArea: { areaStyle: { color: ['rgba(18,25,35,0.6)', 'rgba(13,17,24,0.8)'] } },
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
      },
      series: [
        {
          name: 'Portfolio Health Index',
          type: 'radar',
          data: [
            {
              value: [
                metrics.availabilityPct,
                metrics.avgUtilizationPct,
                metrics.capexExecutionPct,
                metrics.verificationCoveragePct,
                metrics.remainingLifeAvgPct,
                metrics.bookAlignmentPct,
              ],
              name: 'Current Portfolio',
              areaStyle: { color: 'rgba(25, 199, 217, 0.22)' },
              lineStyle: { color: TERMINAL_COLORS.cyan, width: 2 },
              itemStyle: { color: TERMINAL_COLORS.cyan },
            },
          ],
        },
      ],
    };
  }, [metrics]);

  return (
    <EChartBox
      option={option}
      height={265}
      hasData={true}
      exportFileName="portfolio_health_radar"
    />
  );
}

// 12. CAPEX Execution Gauge Chart
export function CapexGaugeChart({
  actual,
  committed,
  budget,
}: {
  actual: number;
  committed: number;
  budget: number;
}) {
  const actualPct = budget > 0 ? Math.min(100, Math.round((actual / budget) * 1000) / 10) : 0;
  const totalPct =
    budget > 0 ? Math.min(100, Math.round(((actual + committed) / budget) * 1000) / 10) : 0;

  const option = useMemo<EChartsOption>(() => {
    return {
      tooltip: { ...BASE_TOOLTIP_STYLE },
      series: [
        {
          type: 'gauge',
          startAngle: 200,
          endAngle: -20,
          min: 0,
          max: 100,
          radius: '92%',
          center: ['50%', '58%'],
          progress: {
            show: true,
            width: 14,
            itemStyle: {
              color:
                totalPct > 90
                  ? TERMINAL_COLORS.red
                  : totalPct > 75
                    ? TERMINAL_COLORS.orange
                    : TERMINAL_COLORS.green,
            },
          },
          pointer: { show: false },
          axisLine: { lineStyle: { width: 14, color: [[1, '#1E293B']] } },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: {
            offsetCenter: [0, '24%'],
            fontSize: 10.5,
            color: TERMINAL_COLORS.textSecondary,
          },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, '-6%'],
            fontSize: 20,
            fontWeight: 600,
            fontFamily: 'JetBrains Mono, monospace',
            color: TERMINAL_COLORS.textPrimary,
            formatter: '{value}%',
          },
          data: [{ value: actualPct, name: `Committed + Actual: ${totalPct}%` }],
        },
      ],
    };
  }, [actualPct, totalPct]);

  return (
    <EChartBox
      option={option}
      height={210}
      hasData={budget > 0}
      emptyMessage="No CAPEX budget target recorded."
      exportFileName="capex_gauge"
    />
  );
}

// 13. Lease Amortization Stacked Area + Liability Line Dual-Axis Chart
export function LeaseTimelineComboChart({
  timeline,
}: {
  timeline: {
    period: string;
    leasePayment: number;
    interestExpense: number;
    principalReduction: number;
    closingLiability: number;
    closingRouAsset: number;
  }[];
}) {
  const option = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        trigger: 'axis',
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const period = rows[0]?.axisValueLabel || '';
          const lines = rows
            .map(
              (r: any) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${r.marker}${r.seriesName}</span><span style="font-family:JetBrains Mono,monospace;">${formatCompactIDR(Number(r.value))}</span></div>`
            )
            .join('');
          return `<div style="font-weight:600;margin-bottom:4px;">Periode Sewa ${period}</div>${lines}`;
        },
      },
      dataZoom: [{ type: 'inside', xAxisIndex: 0 }],
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 10.5 },
        itemWidth: 10,
        itemHeight: 8,
      },
      grid: { top: 18, left: 56, right: 56, bottom: 38 },
      xAxis: {
        type: 'category',
        data: timeline.map((t) => t.period),
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Cashflow',
          nameTextStyle: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
          splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.4 } },
          axisLabel: {
            color: TERMINAL_COLORS.textMuted,
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (v: number) => formatAxisCompact(v),
          },
        },
        {
          type: 'value',
          name: 'Balance',
          nameTextStyle: { color: TERMINAL_COLORS.textMuted, fontSize: 10 },
          splitLine: { show: false },
          axisLabel: {
            color: TERMINAL_COLORS.textMuted,
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (v: number) => formatAxisCompact(v),
          },
        },
      ],
      series: [
        {
          name: 'Principal Paid',
          type: 'bar',
          stack: 'pmt',
          yAxisIndex: 0,
          barMaxWidth: 20,
          data: timeline.map((t) => t.principalReduction),
          itemStyle: { color: TERMINAL_COLORS.blue },
        },
        {
          name: 'Interest Exp',
          type: 'bar',
          stack: 'pmt',
          yAxisIndex: 0,
          barMaxWidth: 20,
          data: timeline.map((t) => t.interestExpense),
          itemStyle: { color: TERMINAL_COLORS.orange },
        },
        {
          name: 'Closing Liability',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 4,
          data: timeline.map((t) => t.closingLiability),
          lineStyle: { color: TERMINAL_COLORS.purple, width: 2 },
          itemStyle: { color: TERMINAL_COLORS.purple },
        },
        {
          name: 'ROU Carrying Amt',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 4,
          data: timeline.map((t) => t.closingRouAsset),
          lineStyle: { color: TERMINAL_COLORS.cyan, width: 2, type: 'dashed' },
          itemStyle: { color: TERMINAL_COLORS.cyan },
        },
      ],
    };
  }, [timeline]);

  return (
    <EChartBox
      option={option}
      height={265}
      hasData={timeline.length > 0}
      emptyMessage="No lease amortization schedules available."
      exportFileName="lease_timeline_combo"
    />
  );
}

// 14. Depreciation Method & Cost Bracket Histogram Chart
export function MethodAndCostDistributionChart({
  methods,
}: {
  methods: { method: string; count: number; grossCost: number; psakNbv: number }[];
}) {
  const option = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const label = rows[0]?.name || '';
          const m = methods.find((item) => item.method.replace(/_/g, ' ') === label);
          const lines = rows
            .map(
              (r: any) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${r.marker}${r.seriesName}</span><span style="font-family:JetBrains Mono,monospace;">${formatCompactIDR(Number(r.value))}</span></div>`
            )
            .join('');
          return `<div style="font-weight:600;margin-bottom:4px;">${label}${m ? ` (${m.count} Aset)` : ''}</div>${lines}`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 10.5 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 14, left: 132, right: 20, bottom: 34 },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.45 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => formatAxisCompact(v),
        },
      },
      yAxis: {
        type: 'category',
        data: methods.map((m) => m.method.replace(/_/g, ' ')),
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textSecondary, fontSize: 10 },
      },
      series: [
        {
          name: 'Gross Cost',
          type: 'bar',
          barMaxWidth: 16,
          data: methods.map((m) => m.grossCost),
          itemStyle: { color: TERMINAL_COLORS.blue },
        },
        {
          name: 'PSAK NBV',
          type: 'bar',
          barMaxWidth: 16,
          data: methods.map((m) => m.psakNbv),
          itemStyle: { color: TERMINAL_COLORS.teal },
        },
      ],
    };
  }, [methods]);

  return (
    <EChartBox
      option={option}
      height={240}
      hasData={methods.length > 0}
      exportFileName="method_distribution"
    />
  );
}

// 15. Forecast Scenario Range Fan Chart (Bull / Base / Bear)
export function ScenarioForecastChart({
  data,
  unit = 'IDR',
}: {
  data: { period: string; base: number; bull: number; bear: number }[];
  unit?: string;
}) {
  const isPct = unit === '%';
  const option = useMemo<EChartsOption>(() => {
    const periods = data.map((d) => d.period);
    const fmtVal = (v: number) => (isPct ? `${v.toFixed(1)}%` : formatCompactIDR(v));

    return {
      tooltip: {
        trigger: 'axis',
        ...BASE_TOOLTIP_STYLE,
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const head = rows[0]?.axisValueLabel || '';
          const lines = rows
            .filter((r: any) => r.seriesName !== 'Band Base')
            .map(
              (r: any) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${r.marker}${r.seriesName}</span><span style="font-family:JetBrains Mono,monospace;">${fmtVal(Number(r.value))}</span></div>`
            )
            .join('');
          return `<div style="font-weight:600;margin-bottom:4px;">Skenario ${head}</div>${lines}`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: TERMINAL_COLORS.textSecondary, fontSize: 10.5 },
        itemWidth: 10,
        itemHeight: 8,
      },
      grid: { top: 18, left: 58, right: 20, bottom: 38 },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: TERMINAL_COLORS.border } },
        axisLabel: { color: TERMINAL_COLORS.textMuted, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: TERMINAL_COLORS.border, type: 'dashed', opacity: 0.4 } },
        axisLabel: {
          color: TERMINAL_COLORS.textMuted,
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => (isPct ? `${v}%` : formatAxisCompact(v)),
        },
      },
      series: [
        {
          name: 'Bull Case',
          type: 'line',
          smooth: true,
          symbolSize: 4,
          data: data.map((d) => d.bull),
          lineStyle: { color: TERMINAL_COLORS.green, width: 1.75, type: 'dashed' },
          itemStyle: { color: TERMINAL_COLORS.green },
        },
        {
          name: 'Base Case',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          data: data.map((d) => d.base),
          lineStyle: { color: TERMINAL_COLORS.cyan, width: 2.5 },
          itemStyle: { color: TERMINAL_COLORS.cyan },
          areaStyle: { color: 'rgba(25, 199, 217, 0.12)' },
        },
        {
          name: 'Bear Case',
          type: 'line',
          smooth: true,
          symbolSize: 4,
          data: data.map((d) => d.bear),
          lineStyle: { color: TERMINAL_COLORS.red, width: 1.75, type: 'dashed' },
          itemStyle: { color: TERMINAL_COLORS.red },
        },
      ],
    };
  }, [data, isPct]);

  return (
    <EChartBox
      option={option}
      height={240}
      hasData={data.length >= 2}
      emptyMessage="Data seri historis atau jadwal belum mencukupi untuk proyeksi skenario."
      exportFileName="scenario_forecast"
    />
  );
}

export function DeterministicQrSvg({ code }: { code: string }) {
  let hash = 0;
  for (let i = 0; i < code.length; i++) {
    hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
  }
  const cells: boolean[] = [];
  for (let i = 0; i < 49; i++) {
    const r = Math.floor(i / 7);
    const c = i % 7;
    const isCorner = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
    cells.push(isCorner || ((hash >> (i % 24)) & 1) === 1);
  }
  return (
    <svg viewBox="0 0 70 70" className="w-16 h-16 bg-white p-1.5 rounded border border-slate-700 shrink-0">
      {cells.map((filled, idx) => {
        if (!filled) return null;
        const x = (idx % 7) * 10;
        const y = Math.floor(idx / 7) * 10;
        return <rect key={idx} x={x} y={y} width="9" height="9" fill="#0f172a" />;
      })}
    </svg>
  );
}
