import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { Maximize2, X } from 'lucide-react';

export const TERMINAL_COLORS = {
  bgPrimary: '#080B10',
  bgSecondary: '#0D1118',
  bgSurface: '#121923',
  bgElevated: '#182230',
  bgChart: '#101722',
  border: '#273342',
  textPrimary: '#F1F5F9',
  textSecondary: '#A5B1C2',
  textMuted: '#718096',
  textDisabled: '#536174',
  cyan: '#19C7D9',
  blue: '#398BFF',
  purple: '#A855F7',
  magenta: '#EC4899',
  yellow: '#FACC15',
  orange: '#F59E0B',
  green: '#22C55E',
  red: '#EF4444',
  teal: '#14B8A6',
} as const;

export const CHART_PALETTE = [
  TERMINAL_COLORS.blue,
  TERMINAL_COLORS.cyan,
  TERMINAL_COLORS.teal,
  TERMINAL_COLORS.purple,
  TERMINAL_COLORS.orange,
  TERMINAL_COLORS.green,
  TERMINAL_COLORS.magenta,
  TERMINAL_COLORS.yellow,
];

export const BASE_TOOLTIP_STYLE = {
  backgroundColor: TERMINAL_COLORS.bgElevated,
  borderColor: TERMINAL_COLORS.border,
  borderWidth: 1,
  padding: [8, 12],
  textStyle: {
    color: TERMINAL_COLORS.textPrimary,
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 12,
  },
  extraCssText: 'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45); border-radius: 8px;',
};

export function EChartBox({
  option,
  height = 280,
  onChartClick,
  emptyMessage = 'Tidak ada catatan analitis untuk filter yang aktif.',
  hasData = true,
  exportFileName,
  allowFullscreen = true,
}: {
  option: EChartsOption;
  height?: number;
  onChartClick?: (params: any) => void;
  emptyMessage?: string;
  hasData?: boolean;
  exportFileName?: string;
  allowFullscreen?: boolean;
}) {
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fsContainerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const fsInstanceRef = useRef<echarts.ECharts | null>(null);
  const clickCallbackRef = useRef(onChartClick);
  clickCallbackRef.current = onChartClick;

  useEffect(() => {
    if (!hasData || !containerRef.current) return;

    const chart = echarts.init(containerRef.current, undefined, {
      renderer: 'canvas',
    });
    instanceRef.current = chart;

    const handleClick = (params: any) => {
      clickCallbackRef.current?.(params);
    };
    chart.on('click', handleClick);

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.off('click', handleClick);
      chart.dispose();
      instanceRef.current = null;
    };
  }, [hasData]);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart || !hasData) return;
    chart.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option, hasData]);

  useEffect(() => {
    if (!fullscreenOpen || !hasData || !fsContainerRef.current) return;

    const fsChart = echarts.init(fsContainerRef.current, undefined, {
      renderer: 'canvas',
    });
    fsInstanceRef.current = fsChart;
    fsChart.setOption(option, { notMerge: true });

    const ro = new ResizeObserver(() => {
      fsChart.resize();
    });
    ro.observe(fsContainerRef.current);

    return () => {
      ro.disconnect();
      fsChart.dispose();
      fsInstanceRef.current = null;
    };
  }, [fullscreenOpen, hasData, option]);

  const handleDownloadPng = () => {
    const activeInstance = fsInstanceRef.current || instanceRef.current;
    if (!activeInstance) return;
    const url = activeInstance.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: TERMINAL_COLORS.bgSurface,
    });
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileName || 'valora_chart'}.png`;
    a.click();
  };

  if (!hasData) {
    return (
      <div
        style={{ height }}
        className="w-full flex items-center justify-center border border-dashed border-[#273342] rounded-lg bg-[#0D1118]/60 px-4 text-center"
      >
        <p className="text-xs text-[#718096]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <>
      <div className="relative w-full group">
        {(exportFileName || allowFullscreen) && (
          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute right-1 top-1 z-10 flex items-center gap-1">
            {exportFileName && (
              <button
                type="button"
                onClick={handleDownloadPng}
                title="Unduh gambar PNG"
                className="px-2 py-1 rounded bg-[#182230] border border-[#273342] text-[10px] text-[#A5B1C2] hover:text-white cursor-pointer"
              >
                PNG
              </button>
            )}
            {allowFullscreen && (
              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                title="Perbesar grafik"
                className="p-1 rounded bg-[#182230] border border-[#273342] text-[#A5B1C2] hover:text-white cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
        <div ref={containerRef} style={{ height }} className="w-full echart-canvas-well" />
      </div>

      {fullscreenOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 md:p-8">
          <div className="w-full max-w-6xl bg-[#121923] border border-[#273342] rounded-xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[#273342] pb-3">
              <span className="font-display text-sm font-semibold text-[#F1F5F9]">
                Inspeksi Visualisasi Lanjutan
              </span>
              <div className="flex items-center gap-2">
                {exportFileName && (
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="px-3 py-1.5 rounded-lg bg-[#182230] border border-[#273342] text-xs text-[#F1F5F9] hover:bg-[#273342] cursor-pointer"
                  >
                    Export PNG
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(false)}
                  className="p-1.5 rounded-lg bg-[#182230] border border-[#273342] text-[#A5B1C2] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div ref={fsContainerRef} className="w-full h-[65vh]" />
          </div>
        </div>
      )}
    </>
  );
}

export function MiniSparkline({
  values,
  color = TERMINAL_COLORS.blue,
  height = 38,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const safeValues = values.length >= 2 ? values : [0, 0];
  const option: EChartsOption = {
    animationDuration: 300,
    grid: { top: 4, bottom: 4, left: 2, right: 2 },
    tooltip: {
      trigger: 'axis',
      ...BASE_TOOLTIP_STYLE,
      padding: [4, 8],
      formatter: (params: any) => {
        const pt = Array.isArray(params) ? params[0] : params;
        if (!pt) return '';
        return `<span style="font-family:JetBrains Mono,monospace;font-size:11px;">${Number(pt.value).toLocaleString('id-ID', { maximumFractionDigits: 1 })}</span>`;
      },
    },
    xAxis: {
      type: 'category',
      show: false,
      boundaryGap: false,
      data: safeValues.map((_, idx) => `T${idx + 1}`),
    },
    yAxis: {
      type: 'value',
      show: false,
      min: (val) => (val.min >= 0 ? val.min * 0.96 : val.min * 1.04),
      max: (val) => (val.max > 0 ? val.max * 1.02 : val.max < 0 ? val.max * 0.98 : 1),
    },
    series: [
      {
        type: 'line',
        data: safeValues,
        smooth: true,
        showSymbol: false,
        lineStyle: { color, width: 1.75 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: `${color}44` },
            { offset: 1, color: `${color}00` },
          ]),
        },
      },
    ],
  };

  return (
    <EChartBox
      option={option}
      height={height}
      hasData={values.length >= 2}
      allowFullscreen={false}
    />
  );
}
