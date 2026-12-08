import React, { useState } from 'react';
import {
  ActionStatus,
  ChartStoryInsight,
  ExecutiveDecisionBrief,
  KpiIntelligenceProfile,
  KpiRecommendationItem,
} from '../services/kpi-intelligence-engine.ts';
import { ScenarioForecastChart } from './Charts.tsx';
import { MiniSparkline } from './EChartEngine.tsx';
import { ArrowRight, ChevronDown, ChevronUp, X } from 'lucide-react';

type InspectorTab =
  | 'OVERVIEW'
  | 'PERFORMANCE'
  | 'DRIVERS'
  | 'IMPACT'
  | 'FORECAST'
  | 'STRATEGY'
  | 'ACTION_PLAN';

const INSPECTOR_TABS: { id: InspectorTab; label: string }[] = [
  { id: 'OVERVIEW', label: 'Overview' },
  { id: 'PERFORMANCE', label: 'Performance' },
  { id: 'DRIVERS', label: 'Drivers' },
  { id: 'IMPACT', label: 'Impact' },
  { id: 'FORECAST', label: 'Forecast' },
  { id: 'STRATEGY', label: 'Strategy' },
  { id: 'ACTION_PLAN', label: 'Action Plan' },
];

const ACTION_STATUS_OPTIONS: ActionStatus[] = [
  'Not Started',
  'In Progress',
  'On Track',
  'At Risk',
  'Completed',
];

function statusToneClass(status: string): string {
  if (status === 'OPTIMAL' || status === 'HIGH' || status === 'Completed' || status === 'On Track') {
    return 'text-[#22C55E]';
  }
  if (status === 'PERHATIAN' || status === 'MEDIUM' || status === 'High' || status === 'In Progress') {
    return 'text-[#F59E0B]';
  }
  if (status === 'KRITIS' || status === 'LOW' || status === 'Critical' || status === 'At Risk') {
    return 'text-[#EF4444]';
  }
  return 'text-[#A5B1C2]';
}

export function ChartStoryFooter({ story }: { story?: ChartStoryInsight }) {
  const [expanded, setExpanded] = useState(false);
  if (!story) return null;

  return (
    <div className="pt-3 border-t border-[#273342]/70 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-[#19C7D9]">
            Insight Analitis · Keyakinan {story.confidence}
          </p>
          <p className="text-xs font-medium text-[#F1F5F9] mt-0.5 leading-relaxed">
            {story.headline}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#182230] hover:bg-[#273342] border border-[#273342] text-[11px] text-[#A5B1C2] hover:text-[#F1F5F9] shrink-0 whitespace-nowrap cursor-pointer"
        >
          <span>{expanded ? 'Tutup Detail' : 'Detail Analisis'}</span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {expanded && (
        <div className="pt-2 border-t border-[#273342]/50 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
          <div>
            <p className="text-[11px] text-[#718096]">Temuan Utama (Key Finding)</p>
            <p className="text-[#A5B1C2] leading-relaxed mt-0.5">{story.keyFinding}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#718096]">Faktor Pendorong (What Drives It)</p>
            <p className="text-[#A5B1C2] leading-relaxed mt-0.5">{story.whatDrivesIt}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#718096]">Implikasi Bisnis (Why It Matters)</p>
            <p className="text-[#A5B1C2] leading-relaxed mt-0.5">{story.whyItMatters}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#718096]">Prospek (What Happens Next)</p>
            <p className="text-[#A5B1C2] leading-relaxed mt-0.5">{story.whatHappensNext}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#398BFF]">Rekomendasi Tindakan</p>
            <p className="text-[#F1F5F9] leading-relaxed mt-0.5">{story.whatShouldBeDone}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#22C55E]">Hasil yang Diharapkan</p>
            <p className="text-[#A5B1C2] leading-relaxed mt-0.5">{story.expectedOutcome}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export function KpiInspectorModal({
  profile,
  actionStatuses,
  onChangeActionStatus,
  onClose,
}: {
  profile: KpiIntelligenceProfile;
  actionStatuses: Record<string, ActionStatus>;
  onChangeActionStatus: (recId: string, status: ActionStatus) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<InspectorTab>('OVERVIEW');

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#121923] border border-[#273342] rounded-xl flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-5 py-4 border-b border-[#273342] bg-[#0D1118] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#718096]">
              <span>{profile.identity.category}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.identity.period}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${statusToneClass(profile.confidence.level)}`}>
                Confidence {profile.confidence.level}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${statusToneClass(profile.card.status)}`}>
                Status {profile.card.status}
              </span>
            </div>
            <h2 className="font-display text-base md:text-lg font-semibold text-[#F1F5F9] mt-1">
              {profile.identity.name}
            </h2>
            <div className="flex flex-wrap items-baseline gap-3 mt-1.5">
              <span className="font-mono-num text-xl font-semibold text-[#F1F5F9]">
                {profile.card.actualFormatted}
              </span>
              <span className="text-xs text-[#A5B1C2]">{profile.card.comparisonLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-[#182230] hover:bg-[#273342] border border-[#273342] text-[#A5B1C2] hover:text-white cursor-pointer shrink-0"
            aria-label="Tutup inspector KPI"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progressive Disclosure 7-Tab Navigation */}
        <div className="px-5 py-2.5 border-b border-[#273342] bg-[#0D1118]/70 flex items-center gap-1 overflow-x-auto">
          {INSPECTOR_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-[#398BFF] text-white'
                  : 'text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Analytical Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs leading-relaxed">
          {tab === 'OVERVIEW' && (
            <div className="space-y-5">
              <div className="pb-4 border-b border-[#273342]/70">
                <p className="text-[11px] font-medium text-[#19C7D9]">
                  Confidence Level: {profile.confidence.level}
                </p>
                <p className="text-[#A5B1C2] mt-1">{profile.confidence.reason}</p>
              </div>

              <div>
                <h3 className="font-display text-sm font-semibold text-[#F1F5F9] mb-3">
                  Identitas &amp; Tata Kelola Indikator
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 divide-y divide-[#273342]/40 md:divide-y-0">
                  <div className="py-1.5 border-b border-[#273342]/50">
                    <span className="text-[#718096] block text-[11px]">Tujuan Pengukuran</span>
                    <span className="text-[#F1F5F9]">{profile.identity.objective}</span>
                  </div>
                  <div className="py-1.5 border-b border-[#273342]/50">
                    <span className="text-[#718096] block text-[11px]">Objek yang Diukur</span>
                    <span className="text-[#F1F5F9]">{profile.identity.measuredObject}</span>
                  </div>
                  <div className="py-1.5 border-b border-[#273342]/50">
                    <span className="text-[#718096] block text-[11px]">Formula Aktual</span>
                    <span className="font-mono-num text-[#19C7D9]">{profile.identity.formula}</span>
                  </div>
                  <div className="py-1.5 border-b border-[#273342]/50">
                    <span className="text-[#718096] block text-[11px]">Unit &amp; Frekuensi</span>
                    <span className="text-[#F1F5F9]">
                      {profile.identity.unit} · {profile.identity.frequency}
                    </span>
                  </div>
                  <div className="py-1.5 border-b border-[#273342]/50">
                    <span className="text-[#718096] block text-[11px]">Sumber Data &amp; Usulan Owner</span>
                    <span className="text-[#F1F5F9]">
                      {profile.identity.dataSource} · {profile.identity.proposedOwner}
                    </span>
                  </div>
                  <div className="py-1.5 border-b border-[#273342]/50">
                    <span className="text-[#718096] block text-[11px]">Target / Benchmark &amp; Arah Kinerja</span>
                    <span className="text-[#F1F5F9]">
                      {profile.identity.targetOrBenchmark} ({profile.identity.direction.replace('_', ' ')})
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <h3 className="font-display text-sm font-semibold text-[#F1F5F9] mb-3">
                  Deskripsi Analitis 7-Dimensi
                </h3>
                <div className="divide-y divide-[#273342]/60">
                  {[
                    ['1. Apa yang sebenarnya diukur?', profile.description.whatIsMeasured],
                    ['2. Mengapa indikator ini penting?', profile.description.whyImportant],
                    ['3. Bagaimana cara menghitungnya?', profile.description.howCalculated],
                    ['4. Bagaimana cara membaca nilainya?', profile.description.howToRead],
                    ['5. Keterkaitan dengan KPI lain', profile.description.relationToOtherKpis],
                    ['6. Keputusan manajemen yang didukung', profile.description.decisionsSupported],
                    ['7. Keterbatasan pengukuran', profile.description.limitations],
                  ].map(([q, ans]) => (
                    <div key={q} className="py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2">
                      <span className="md:col-span-4 font-medium text-[#A5B1C2]">{q}</span>
                      <span className="md:col-span-8 text-[#F1F5F9]">{ans}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'PERFORMANCE' && (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] text-[#398BFF] font-medium">
                  Level 1 — Descriptive Analytics (Apa yang Terjadi)
                </p>
                <h3 className="font-display text-sm font-semibold text-[#F1F5F9] mt-1">
                  {profile.levels.descriptive.headline}
                </h3>
                <p className="text-[#A5B1C2] mt-2 leading-relaxed">
                  {profile.levels.descriptive.narrative}
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-[#273342]/70">
                {profile.levels.descriptive.metrics.map((m) => (
                  <div key={m.label} className="py-2">
                    <p className="text-[11px] text-[#718096]">{m.label}</p>
                    <p className="font-mono-num text-sm font-semibold text-[#F1F5F9] mt-0.5">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#273342]/70">
                <p className="text-[11px] text-[#718096] mb-2">
                  Lintasan Seri Aktual / Proyeksi Terkait
                </p>
                <MiniSparkline
                  values={profile.card.sparkValues}
                  color={profile.card.sparkColor}
                  height={90}
                />
              </div>

              {profile.levels.diagnostic.paretoDrivers.length > 0 && (
                <div className="pt-3 border-t border-[#273342]/70 space-y-2">
                  <p className="font-medium text-[#F1F5F9]">Kontribusi Segmen Utama (Pareto)</p>
                  <div className="divide-y divide-[#273342]/50">
                    {profile.levels.diagnostic.paretoDrivers.map((d) => (
                      <div key={d.name} className="py-2 flex items-center justify-between gap-4">
                        <span className="text-[#A5B1C2] truncate">{d.name}</span>
                        <div className="flex items-center gap-4 shrink-0 font-mono-num">
                          <span className="text-[#19C7D9]">{d.sharePct}%</span>
                          <span className="text-[#F1F5F9] w-28 text-right">{d.valueText}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'DRIVERS' && (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] text-[#19C7D9] font-medium">
                  Level 2 — Diagnostic Analytics &amp; Strategic Driver Tree
                </p>
                <h3 className="font-display text-sm font-semibold text-[#F1F5F9] mt-1">
                  Pohon Pendorong Nilai (Driver Tree)
                </h3>
                <div className="mt-3 pt-3 border-t border-[#273342]/70 space-y-3">
                  <div className="flex items-center justify-between py-2 border-b border-[#273342]">
                    <div>
                      <span className="text-[10px] text-[#398BFF] font-medium">
                        {profile.driverTree.root.role}
                      </span>
                      <p className="text-sm font-semibold text-[#F1F5F9]">
                        {profile.driverTree.root.label}
                      </p>
                    </div>
                    <span className="font-mono-num text-base font-semibold text-[#F1F5F9]">
                      {profile.driverTree.root.valueText}
                    </span>
                  </div>

                  <div className="pl-4 md:pl-6 divide-y divide-[#273342]/50">
                    {profile.driverTree.children.map((node) => (
                      <div key={node.label} className="py-2.5 flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <ArrowRight className="w-3 h-3 text-[#398BFF] shrink-0" />
                            <span className="font-medium text-[#F1F5F9]">{node.label}</span>
                            <span className="text-[10px] text-[#718096]">· {node.role}</span>
                          </div>
                          <p className="text-[11px] text-[#718096] pl-5 mt-0.5">{node.impactNote}</p>
                        </div>
                        <span className="font-mono-num font-semibold text-[#19C7D9] shrink-0">
                          {node.valueText}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-[11px] text-[#F59E0B] pt-2 border-t border-[#273342]/50">
                    Analisis Trade-Off: {profile.driverTree.tradeOffNote}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#273342]/70 grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <p className="font-medium text-[#22C55E] mb-1.5">Penyebab Terverifikasi (Data Aktual)</p>
                  <ul className="space-y-1.5 text-[#A5B1C2]">
                    {profile.levels.diagnostic.verifiedCauses.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-[#F59E0B] mb-1.5">Faktor Terindikasi</p>
                  <ul className="space-y-1.5 text-[#A5B1C2]">
                    {profile.levels.diagnostic.indicatedFactors.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-[#A855F7] mb-1.5">Hipotesis untuk Diuji Lapangan</p>
                  <ul className="space-y-1.5 text-[#A5B1C2]">
                    {profile.levels.diagnostic.hypothesesToTest.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {tab === 'IMPACT' && (
            <div className="space-y-4">
              <p className="text-[11px] text-[#A855F7] font-medium">
                Level 3 — Impact &amp; Implication Analysis (Seberapa Besar Dampaknya)
              </p>
              <div className="divide-y divide-[#273342]/60">
                <div className="py-3">
                  <p className="text-[11px] text-[#718096]">Dampak Langsung (Direct Financial/Operational Impact)</p>
                  <p className="text-[#F1F5F9] mt-1">{profile.levels.impact.directImpact}</p>
                </div>
                <div className="py-3">
                  <p className="text-[11px] text-[#718096]">Dampak Tidak Langsung (Indirect &amp; Systemic Implication)</p>
                  <p className="text-[#A5B1C2] mt-1">{profile.levels.impact.indirectImpact}</p>
                </div>
                {profile.levels.impact.dimensions.map((dim) => (
                  <div key={dim.area} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <span className="font-medium text-[#19C7D9]">{dim.area}</span>
                    <span className="text-[#A5B1C2] md:text-right max-w-xl">{dim.effect}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'FORECAST' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-[#22C55E] font-medium">
                    Level 4 — Predictive Analytics &amp; Scenario Analysis
                  </p>
                  <h3 className="font-display text-sm font-semibold text-[#F1F5F9] mt-0.5">
                    {profile.levels.predictive.method} ({profile.levels.predictive.horizonLabel})
                  </h3>
                </div>
              </div>

              <ScenarioForecastChart
                data={profile.levels.predictive.series}
                unit={profile.identity.unit === '%' ? '%' : 'IDR'}
              />

              <p className="text-[#F1F5F9]">{profile.levels.predictive.summaryNarrative}</p>

              <div className="pt-3 border-t border-[#273342]/70 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="font-medium text-[#A5B1C2] mb-1">Asumsi Model Skenario</p>
                  <ul className="space-y-1 text-[#718096]">
                    {profile.levels.predictive.assumptions.map((a, i) => (
                      <li key={i}>• {a}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-[#F59E0B] mb-1">Batasan &amp; Ketidakpastian</p>
                  <ul className="space-y-1 text-[#718096]">
                    {profile.levels.predictive.limitations.map((l, i) => (
                      <li key={i}>• {l}</li>
                    ))}
                    <li>• {profile.levels.predictive.uncertaintyNote}</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {tab === 'STRATEGY' && (
            <div className="space-y-4">
              <p className="text-[11px] text-[#F59E0B] font-medium">
                Level 5 — Prescriptive Analytics &amp; Strategic Recommendation
              </p>
              <div className="divide-y divide-[#273342]/70">
                {profile.levels.prescriptive.recommendations.map((rec) => (
                  <div key={rec.id} className="py-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display text-sm font-semibold text-[#F1F5F9]">
                        {rec.issue}
                      </h4>
                      <span className={`font-mono-num text-xs font-semibold ${statusToneClass(rec.priority)}`}>
                        Prioritas {rec.priority} · Impact {rec.impactScore}/10 · Effort {rec.effortScore}/10
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[#A5B1C2]">
                      <p>
                        <strong className="text-[#F1F5F9]">Bukti Pendukung:</strong> {rec.evidence}
                      </p>
                      <p>
                        <strong className="text-[#F1F5F9]">Root Cause:</strong> {rec.rootCause}
                      </p>
                      <p>
                        <strong className="text-[#398BFF]">Strategi Rekomendasi:</strong> {rec.strategy}
                      </p>
                      <p>
                        <strong className="text-[#22C55E]">Dampak Diharapkan:</strong> {rec.expectedImpact}
                      </p>
                      <p>
                        <strong className="text-[#EF4444]">Risiko Eksekusi:</strong> {rec.risk}
                      </p>
                      <p>
                        <strong className="text-[#19C7D9]">Mitigasi:</strong> {rec.mitigation}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'ACTION_PLAN' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#19C7D9] font-medium">
                  Roadmap Implementasi (Status &amp; Owner Bersifat Usulan Hingga Dikonfirmasi Manajemen)
                </p>
              </div>
              <div className="divide-y divide-[#273342]/70">
                {profile.levels.prescriptive.recommendations.map((rec) => {
                  const currentStatus = actionStatuses[rec.id] || rec.status;
                  return (
                    <div key={rec.id} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] text-[#718096]">
                            {rec.timeline} · {rec.proposedOwner}
                          </span>
                          <h4 className="text-sm font-semibold text-[#F1F5F9] mt-0.5">
                            {rec.strategy}
                          </h4>
                        </div>
                        <select
                          value={currentStatus}
                          onChange={(e) =>
                            onChangeActionStatus(rec.id, e.target.value as ActionStatus)
                          }
                          className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9]"
                        >
                          {ACTION_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <ul className="space-y-1 text-[#A5B1C2] pl-4">
                        {rec.actionSteps.map((step, i) => (
                          <li key={i}>
                            {i + 1}. {step}
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-[#22C55E]">
                        Target KPI Keberhasilan: {rec.targetKpi}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DecisionBriefAndRoadmapView({
  brief,
  actionStatuses,
  onChangeActionStatus,
}: {
  brief: ExecutiveDecisionBrief;
  actionStatuses: Record<string, ActionStatus>;
  onChangeActionStatus: (recId: string, status: ActionStatus) => void;
}) {
  const [horizonFilter, setHorizonFilter] = useState<string>('ALL');
  const filteredRecs =
    horizonFilter === 'ALL'
      ? brief.allRecommendations
      : brief.allRecommendations.filter((r) => r.timeline === horizonFilter);

  return (
    <div className="space-y-5">
      {/* Executive Decision Brief Header & 4 Consulting Questions */}
      <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#273342]/70">
          <div>
            <p className="text-[11px] font-medium text-[#19C7D9]">
              Ringkasan Eksekutif &amp; Dukungan Keputusan · Analytical Confidence {brief.confidence.level}
            </p>
            <h2 className="font-display text-base font-semibold text-[#F1F5F9] mt-0.5">
              Executive Decision Brief (Berbasis Data Aktual PostgreSQL)
            </h2>
            <p className="text-xs text-[#718096] mt-0.5">{brief.confidence.reason}</p>
          </div>
        </div>

        <p className="text-xs text-[#F1F5F9] leading-relaxed">{brief.overallPerformance}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 pt-2 border-t border-[#273342]/70 text-xs">
          <div>
            <p className="font-semibold text-[#398BFF]">WHAT IS HAPPENING?</p>
            <p className="text-[#A5B1C2] mt-1 leading-relaxed">{brief.whatIsHappening}</p>
          </div>
          <div>
            <p className="font-semibold text-[#19C7D9]">WHY IS IT HAPPENING?</p>
            <p className="text-[#A5B1C2] mt-1 leading-relaxed">{brief.whyIsItHappening}</p>
          </div>
          <div>
            <p className="font-semibold text-[#F59E0B]">WHAT IS AT STAKE?</p>
            <p className="text-[#A5B1C2] mt-1 leading-relaxed">{brief.whatIsAtStake}</p>
          </div>
          <div>
            <p className="font-semibold text-[#22C55E]">WHAT SHOULD MANAGEMENT DO?</p>
            <p className="text-[#F1F5F9] mt-1 leading-relaxed">{brief.whatShouldManagementDo}</p>
          </div>
        </div>
      </div>

      {/* Drivers, Critical Issues, Opportunities & Outlook */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4 text-xs">
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            Pendorong Kinerja &amp; Isu Kritis
          </h3>
          <div className="space-y-3 divide-y divide-[#273342]/60">
            <div className="pb-3">
              <p className="font-medium text-[#22C55E] mb-1.5">Key Positive Drivers</p>
              <ul className="space-y-1 text-[#A5B1C2]">
                {brief.positiveDrivers.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
            <div className="py-3">
              <p className="font-medium text-[#F59E0B] mb-1.5">Key Negative Drivers</p>
              <ul className="space-y-1 text-[#A5B1C2]">
                {brief.negativeDrivers.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
            <div className="pt-3">
              <p className="font-medium text-[#EF4444] mb-1.5">Critical Issues Requiring Attention</p>
              <ul className="space-y-1 text-[#A5B1C2]">
                {brief.criticalIssues.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4 text-xs">
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            Peluang Strategis, Prospek Risiko &amp; Ringkasan Forecast
          </h3>
          <div className="space-y-3 divide-y divide-[#273342]/60">
            <div className="pb-3">
              <p className="font-medium text-[#19C7D9] mb-1.5">Strategic Opportunities</p>
              <ul className="space-y-1 text-[#A5B1C2]">
                {brief.strategicOpportunities.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
            <div className="py-3">
              <p className="font-medium text-[#F1F5F9] mb-1">Risk Outlook</p>
              <p className="text-[#A5B1C2]">{brief.riskOutlook}</p>
            </div>
            <div className="pt-3">
              <p className="font-medium text-[#F1F5F9] mb-1">Forecast Summary</p>
              <p className="text-[#A5B1C2] leading-relaxed">{brief.forecastSummary}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Action Plan & Strategic Recommendation Matrix */}
      <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Strategic Recommendation Engine &amp; Implementation Roadmap
            </h3>
            <p className="text-[11px] text-[#718096]">
              Seluruh penanggung jawab &amp; jadwal bersifat usulan analitis hingga ditetapkan manajemen
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#080B10] border border-[#273342] rounded-lg overflow-x-auto max-w-full">
            {[
              { id: 'ALL', label: 'Semua Horizon' },
              { id: 'Immediate (0-30 Hari)', label: '0-30 Hari' },
              { id: 'Short-Term (1-3 Bulan)', label: '1-3 Bulan' },
              { id: 'Medium-Term (3-6 Bulan)', label: '3-6 Bulan' },
            ].map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setHorizonFilter(h.id)}
                className={`px-2.5 py-1 rounded text-[11px] whitespace-nowrap shrink-0 cursor-pointer ${
                  horizonFilter === h.id
                    ? 'bg-[#398BFF] text-white font-medium'
                    : 'text-[#A5B1C2] hover:text-[#F1F5F9]'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1118] text-[#718096] border-b border-[#273342]">
              <tr>
                <th className="py-2.5 px-3 font-medium">Prioritas &amp; Horizon</th>
                <th className="py-2.5 px-3 font-medium">Isu Strategis &amp; Bukti</th>
                <th className="py-2.5 px-3 font-medium">Strategi &amp; Target KPI</th>
                <th className="py-2.5 px-3 font-medium">Usulan Owner</th>
                <th className="py-2.5 px-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#273342]/60">
              {filteredRecs.map((rec: KpiRecommendationItem) => {
                const st = actionStatuses[rec.id] || rec.status;
                return (
                  <tr key={rec.id} className="hover:bg-[#182230]/50 align-top">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`font-semibold block ${statusToneClass(rec.priority)}`}>
                        {rec.priority}
                      </span>
                      <span className="text-[11px] text-[#718096]">{rec.timeline}</span>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <p className="font-medium text-[#F1F5F9]">{rec.issue}</p>
                      <p className="text-[11px] text-[#718096] mt-1">{rec.evidence}</p>
                    </td>
                    <td className="py-3 px-3 max-w-sm">
                      <p className="text-[#398BFF] font-medium">{rec.strategy}</p>
                      <p className="text-[11px] text-[#22C55E] mt-1">Target: {rec.targetKpi}</p>
                      <p className="text-[11px] text-[#718096] mt-0.5">
                        Mitigasi: {rec.mitigation}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-[#A5B1C2] max-w-[180px]">
                      {rec.proposedOwner}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <select
                        value={st}
                        onChange={(e) =>
                          onChangeActionStatus(rec.id, e.target.value as ActionStatus)
                        }
                        className="bg-[#080B10] border border-[#273342] rounded-md px-2 py-1 text-[11px] text-[#F1F5F9]"
                      >
                        {ACTION_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
              {filteredRecs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#718096]">
                    Tidak ada rekomendasi pada horizon waktu ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
