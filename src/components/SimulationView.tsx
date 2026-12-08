import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthGate.tsx';
import { formatCompactIDR } from '../lib/format.ts';
import { SyntheticControlCenter } from './SyntheticControlCenter.tsx';
import {
  ArrowUpRight,
  Cpu,
  Database,
  Layers,
  Play,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';

interface ActiveDeployment {
  organizationId: string;
  organizationCode: string;
  holdingCompanyId: string;
  holdingName: string;
  companyCount: number;
  assetCount: number;
}

interface IndustryCatalogItem {
  code: 'MINING' | 'AVIATION' | 'HEALTHCARE' | 'TELECOM' | 'AGRI_PALM' | 'RENEWABLE';
  shortPrefix: string;
  name: string;
  sectorLabel: string;
  holdingName: string;
  subsidiaries: { codeSuffix: string; name: string; focus: string; capThreshold: number }[];
  headlineDescription: string;
  assetHighlights: string[];
  leaseHighlights: string[];
  accountingFocus: string;
  estimatedPortfolioIdr: number;
  baseRecordProfile: {
    assets: number;
    components: number;
    leases: number;
    cipProjects: number;
  };
  activeDeployment: ActiveDeployment | null;
}

export function SimulationView({
  onSwitchToCompany,
  onRefreshWorkspace,
}: {
  onSwitchToCompany: (holdingCompanyId: string, navigateToTab?: string) => Promise<void>;
  onRefreshWorkspace: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const [viewMode, setViewMode] = useState<'UNIVERSAL_ENGINE' | 'INDUSTRY_BLUEPRINTS'>('UNIVERSAL_ENGINE');
  const [industries, setIndustries] = useState<IndustryCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    industryName: string;
    holdingCompanyId: string;
    holdingName: string;
    stats: {
      companies: number;
      assets: number;
      components: number;
      leases: number;
      cips: number;
      maintenance: number;
      journals: number;
    };
  } | null>(null);

  const [scaleMode, setScaleMode] = useState<'STANDARD' | 'ENTERPRISE_SCALE'>('STANDARD');
  const [includeDecDepr, setIncludeDecDepr] = useState(true);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadCatalog = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch('/api/simulations/catalog');
      setIndustries(data.industries || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load industry simulation catalog.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleDeploySimulation = async (item: IndustryCatalogItem) => {
    setBusyCode(item.code);
    setError(null);
    try {
      const res = await apiFetch('/api/simulations/generate', {
        method: 'POST',
        body: JSON.stringify({
          industryCode: item.code,
          scaleMode,
          includeDecDepreciationRun: includeDecDepr,
          replaceExisting,
        }),
      });
      setLastResult({
        industryName: item.name,
        holdingCompanyId: res.holdingCompany.id,
        holdingName: res.holdingCompany.name,
        stats: res.stats,
      });
      await Promise.all([loadCatalog(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || `Failed to deploy ${item.name} simulation.`);
    } finally {
      setBusyCode(null);
    }
  };

  const handleClearSimulation = async (item: IndustryCatalogItem) => {
    setBusyCode(item.code);
    setError(null);
    try {
      await apiFetch(`/api/simulations/${item.code}`, { method: 'DELETE' });
      if (lastResult?.holdingName === item.activeDeployment?.holdingName) {
        setLastResult(null);
      }
      await Promise.all([loadCatalog(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err.message || `Failed to clear ${item.name} dataset.`);
    } finally {
      setBusyCode(null);
    }
  };

  const filteredIndustries = useMemo(() => {
    return industries.filter((ind) => {
      if (filterStatus === 'ACTIVE' && !ind.activeDeployment) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ind.name.toLowerCase().includes(q) ||
          ind.sectorLabel.toLowerCase().includes(q) ||
          ind.holdingName.toLowerCase().includes(q) ||
          ind.accountingFocus.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [industries, filterStatus, searchQuery]);

  const activeDeployments = industries.filter((i) => i.activeDeployment);

  return (
    <div className="space-y-6">
      {/* Top Engine Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121923] border border-[#273342] rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('UNIVERSAL_ENGINE')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              viewMode === 'UNIVERSAL_ENGINE'
                ? 'bg-[#398BFF] text-white'
                : 'text-[#A5B1C2] hover:text-white hover:bg-[#182230]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Universal Synthetic Data Engine (1K–1M+ Records)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('INDUSTRY_BLUEPRINTS')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              viewMode === 'INDUSTRY_BLUEPRINTS'
                ? 'bg-[#398BFF] text-white'
                : 'text-[#A5B1C2] hover:text-white hover:bg-[#182230]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>6 Preset Industry Blueprints</span>
          </button>
        </div>
        <span className="text-[11px] text-[#718096]">
          Seeded PRNG · Statistical Distributions · 5 Scenarios · 5-Layer Audit
        </span>
      </div>

      {viewMode === 'UNIVERSAL_ENGINE' ? (
        <SyntheticControlCenter
          onSwitchToCompany={onSwitchToCompany}
          onRefreshWorkspace={onRefreshWorkspace}
        />
      ) : (
        <div className="space-y-8">
      {/* Header & Simulation Configuration Controls */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-1.5">
            <h1 className="font-display text-xl font-semibold text-white">
              Enterprise Multi-Industry Data Simulation
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Generate complete, mathematically balanced datasets directly into Cloud SQL PostgreSQL across
              holding structures, subsidiaries, triple-book PSAK/IFRS/Fiscal ledgers, component assets,
              CIP projects, PSAK 116 leases, lifecycle events, CAPEX budgets, and immutable journals.
            </p>
          </div>
          <button
            onClick={loadCatalog}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Reload Catalog</span>
          </button>
        </div>

        {/* Controls Bar */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Scale Mode Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setScaleMode('STANDARD')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  scaleMode === 'STANDARD'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Standard Dataset
              </button>
              <button
                type="button"
                onClick={() => setScaleMode('ENTERPRISE_SCALE')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  scaleMode === 'ENTERPRISE_SCALE'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Enterprise Fleet Scale
              </button>
            </div>

            {/* Option Checkboxes */}
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer px-2 py-1.5">
              <input
                type="checkbox"
                checked={includeDecDepr}
                onChange={(e) => setIncludeDecDepr(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-blue-600"
              />
              <span>Post Dec-2026 PSAK &amp; IFRS Depreciation Run</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer px-2 py-1.5">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-blue-600"
              />
              <span>Reset Existing Industry Dataset Before Seed</span>
            </label>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search industry or asset..."
                className="bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white w-56"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setFilterStatus('ALL')}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterStatus === 'ALL'
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({industries.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('ACTIVE')}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterStatus === 'ACTIVE'
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Deployed ({activeDeployments.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-xl p-4 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Recent Deployment Confirmation Banner */}
      {lastResult && (
        <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-400">
              PostgreSQL Simulation Deployed · {lastResult.industryName}
            </p>
            <p className="font-display text-base font-semibold text-white">
              {lastResult.holdingName}
            </p>
            <p className="font-mono-num text-xs text-slate-300">
              {lastResult.stats.companies} Entities · {lastResult.stats.assets} Assets ·{' '}
              {lastResult.stats.components} Components · {lastResult.stats.leases} PSAK 116 Leases ·{' '}
              {lastResult.stats.cips} CIP Projects · {lastResult.stats.journals} Balanced GL Journals
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onSwitchToCompany(lastResult.holdingCompanyId, 'dashboard')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <span>Open Consolidated Dashboard</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSwitchToCompany(lastResult.holdingCompanyId, 'assets')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <span>Inspect Asset Register</span>
            </button>
          </div>
        </div>
      )}

      {/* Industry Catalog Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-80 rounded-xl bg-slate-900/60 border border-slate-800/80 animate-pulse"
            />
          ))}
        </div>
      ) : filteredIndustries.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-white">No matching industry templates</p>
          <p className="text-xs text-slate-400">
            Reset search filters or switch back to All Industries to deploy a simulation.
          </p>
          <button
            onClick={() => {
              setFilterStatus('ALL');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
          >
            Show All Industries
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredIndustries.map((item) => {
            const isBusy = busyCode === item.code;
            const multiplier = scaleMode === 'ENTERPRISE_SCALE' ? 1.85 : 1;
            const estimatedAssets =
              scaleMode === 'ENTERPRISE_SCALE'
                ? item.baseRecordProfile.assets + 8
                : item.baseRecordProfile.assets;

            return (
              <div
                key={item.code}
                className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Unboxed Metadata Line + Title */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        {item.shortPrefix} · {item.sectorLabel} · {item.subsidiaries.length + 1} Entities
                      </span>
                      <span
                        className={`font-medium ${
                          item.activeDeployment ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {item.activeDeployment
                          ? `Deployed (${item.activeDeployment.assetCount} Assets)`
                          : 'Ready to Deploy'}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-semibold text-white">
                      {item.name}
                    </h2>
                    <p className="text-xs text-blue-400 font-medium">{item.holdingName}</p>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {item.headlineDescription}
                  </p>

                  {/* Metrics Row (hairline divider, no nested cards) */}
                  <div className="grid grid-cols-4 gap-3 pt-3 border-t border-slate-800/70">
                    <div>
                      <p className="text-[11px] text-slate-400">Est. Gross Cap</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {formatCompactIDR(item.estimatedPortfolioIdr * multiplier)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Assets</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {estimatedAssets} Units
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Components</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {item.baseRecordProfile.components} Parts
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">PSAK 116</p>
                      <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
                        {item.baseRecordProfile.leases} Leases
                      </p>
                    </div>
                  </div>

                  {/* Subsidiary & Asset Highlights */}
                  <div className="pt-3 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-medium text-slate-300">Subsidiaries &amp; Focus</p>
                      <ul className="space-y-1 text-slate-400">
                        {item.subsidiaries.map((sub) => (
                          <li key={sub.codeSuffix} className="leading-snug">
                            <span className="text-slate-200 font-medium">{sub.name}</span> —{' '}
                            {sub.focus}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-medium text-slate-300">Key Assets &amp; Leases</p>
                      <ul className="space-y-1 text-slate-400">
                        {item.assetHighlights.slice(0, 3).map((assetName) => (
                          <li key={assetName} className="truncate" title={assetName}>
                            · {assetName}
                          </li>
                        ))}
                        {item.leaseHighlights.slice(0, 1).map((leaseName) => (
                          <li key={leaseName} className="truncate text-slate-300" title={leaseName}>
                            · Lease: {leaseName}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-800/60">
                    Accounting Scope: {item.accountingFocus}
                  </p>
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      disabled={busyCode !== null}
                      onClick={() => handleDeploySimulation(item)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? 'Seeding PostgreSQL...'
                          : item.activeDeployment && replaceExisting
                            ? 'Regenerate Simulation'
                            : 'Deploy Simulation'}
                      </span>
                    </button>

                    {item.activeDeployment && (
                      <button
                        disabled={busyCode !== null}
                        onClick={() =>
                          onSwitchToCompany(item.activeDeployment!.holdingCompanyId, 'dashboard')
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        <span>Switch Workspace</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {item.activeDeployment && (
                    <button
                      disabled={busyCode !== null}
                      onClick={() => handleClearSimulation(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-950/40 hover:bg-red-900/50 border border-red-800/40 text-red-300 text-xs cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Simulated Organizations Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Active Simulated Industry Environments in PostgreSQL
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Switch directly into any deployed holding group to inspect consolidated dashboards,
              reconciliation books, leases, and GL journals.
            </p>
          </div>
          <Layers className="w-4 h-4 text-slate-500" />
        </div>

        {activeDeployments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No industry simulations deployed yet. Click &ldquo;Deploy Simulation&rdquo; on any
            industry above (such as Pertambangan &amp; Smelter Mineral) to populate Cloud SQL.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800/80">
                <tr>
                  <th className="py-3 px-4 font-medium">Org Code</th>
                  <th className="py-3 px-4 font-medium">Industry</th>
                  <th className="py-3 px-4 font-medium">Holding Entity</th>
                  <th className="py-3 px-4 font-medium text-right">Entities</th>
                  <th className="py-3 px-4 font-medium text-right">Registered Assets</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {activeDeployments.map((item) => (
                  <tr key={item.code} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono-num text-blue-400">
                      {item.activeDeployment!.organizationCode}
                    </td>
                    <td className="py-3 px-4 text-white font-medium">{item.name}</td>
                    <td className="py-3 px-4 text-slate-300">
                      {item.activeDeployment!.holdingName}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-slate-200">
                      {item.activeDeployment!.companyCount}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-emerald-400 font-medium">
                      {item.activeDeployment!.assetCount}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() =>
                          onSwitchToCompany(item.activeDeployment!.holdingCompanyId, 'dashboard')
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs cursor-pointer"
                      >
                        <Database className="w-3 h-3" />
                        <span>Open Entity</span>
                      </button>
                      <button
                        disabled={busyCode !== null}
                        onClick={() => handleClearSimulation(item)}
                        className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-red-900/60 text-slate-300 hover:text-red-200 text-xs cursor-pointer"
                      >
                        Clear
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
