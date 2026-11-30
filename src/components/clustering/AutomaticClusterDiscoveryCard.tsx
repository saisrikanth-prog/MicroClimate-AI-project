import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Layers,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ClusterDiscoveryResult } from '../../types/climate';
import { Badge } from '../ui/Badge';

interface AutomaticClusterDiscoveryCardProps {
  discoveryResult: ClusterDiscoveryResult | null;
  loading: boolean;
  manualK?: number | null;
  onSelectManualK: (k: number | null) => void;
  algorithm: 'kmeans' | 'gmm' | 'hierarchical';
  onSelectAlgorithm?: (alg: 'kmeans' | 'gmm' | 'hierarchical') => void;
  onRefresh?: () => void;
  compact?: boolean;
}

export const AutomaticClusterDiscoveryCard: React.FC<AutomaticClusterDiscoveryCardProps> = ({
  discoveryResult,
  loading,
  manualK: _manualK,
  onSelectManualK,
  algorithm,
  onSelectAlgorithm,
  onRefresh,
  compact = false,
}) => {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
        <Cpu className="h-8 w-8 animate-spin text-teal-400 mb-3" />
        <h4 className="text-sm font-semibold text-slate-100">
          Analyzing Regional Climate Dataset & Evaluating Configurations...
        </h4>
        <p className="mt-1 text-xs text-slate-400 max-w-md">
          Running scikit-learn K-Means across candidate K configurations, measuring Silhouette,
          Davies-Bouldin, Calinski-Harabasz, and 10x bootstrap cluster stability.
        </p>
      </div>
    );
  }

  if (!discoveryResult) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-slate-400">
        No climate discovery data available for the current selection.
      </div>
    );
  }

  const {
    level,
    regionName,
    unitType,
    unitCount,
    status,
    isDefensible,
    optimalK,
    selectedK,
    isManual,
    reason,
    kEvaluation,
    clusters,
  } = discoveryResult;

  const levelBadge = level.toUpperCase();

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5 shadow-sm">
      {/* Top Banner: Hierarchy, Status & Mode */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-teal-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-300 border border-teal-500/30">
              <Sparkles className="h-3 w-3" />
              AUTOMATIC CLIMATE ZONE DISCOVERY
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300 border border-slate-700">
              LEVEL: {levelBadge} · {regionName}
            </span>
          </div>
          <h3 className="mt-1.5 text-base font-semibold text-slate-50 flex items-center gap-2">
            Data-Driven Micro-Climate Grouping
            <span className="text-xs font-normal text-slate-400">
              ({unitCount} {unitType.toLowerCase()})
            </span>
          </h3>
        </div>

        <div className="flex items-center gap-2">
          {/* Optimal vs Manual Status Badge */}
          {isManual ? (
            <Badge variant="warning" className="px-2.5 py-1">
              Manual Experiment (K={selectedK})
            </Badge>
          ) : optimalK !== null ? (
            <Badge variant="verified" className="px-2.5 py-1">
              Auto-Discovered Optimal K = {optimalK}
            </Badge>
          ) : (
            <Badge variant="neutral" className="px-2.5 py-1">
              Statistical Evaluation
            </Badge>
          )}

          {/* Reset to Optimal Button */}
          {isManual && optimalK !== null && (
            <button
              type="button"
              onClick={() => onSelectManualK(null)}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25"
              title="Reset to mathematically optimal K"
            >
              <RotateCcw className="h-3 w-3" />
              Reset to Optimal K ({optimalK})
            </button>
          )}

          {/* Algorithm selector if provided */}
          {onSelectAlgorithm && (
            <select
              value={algorithm}
              onChange={(e) => onSelectAlgorithm(e.target.value as 'kmeans' | 'gmm' | 'hierarchical')}
              aria-label="Clustering algorithm"
              className="h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-xs text-slate-200 outline-none focus:border-teal-500/60"
            >
              <option value="kmeans">K-Means (Partitioning)</option>
              <option value="gmm">Gaussian Mixture (Probabilistic)</option>
              <option value="hierarchical">Hierarchical (Agglomerative)</option>
            </select>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-md border border-slate-700 bg-slate-800/80 p-2 text-slate-300 hover:text-white hover:border-slate-500"
              title="Re-run dynamic discovery"
              aria-label="Refresh discovery"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scientific Rationale / Selection Justification */}
      <div
        className={`rounded-lg border p-3.5 text-xs ${
          isDefensible
            ? 'border-teal-500/30 bg-teal-500/10 text-teal-100'
            : status === 'insufficient_data'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              : status === 'homogeneous'
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {isDefensible ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          )}
          <div className="space-y-1">
            <span className="font-semibold uppercase tracking-wider text-[10.5px]">
              {isDefensible
                ? 'Optimal K Mathematical Justification'
                : 'Scientific Limitation & Quality Notice'}
            </span>
            <p className="leading-relaxed opacity-95">{reason}</p>
          </div>
        </div>
      </div>

      {/* Candidate K Evaluation Table */}
      {kEvaluation.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <BarChart3 className="h-3.5 w-3.5 text-teal-400" />
              <span>Evaluated Candidate Configurations ({kEvaluation.length} Models Tested)</span>
            </div>
            <span className="text-[11px] text-slate-400">
              Click any configuration to test manually
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)]">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="border-b border-[var(--border-subtle)] bg-slate-900/60 font-mono text-[10.5px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2">Groups (K)</th>
                  <th className="px-3 py-2">Silhouette (↑)</th>
                  <th className="px-3 py-2">Davies-Bouldin (↓)</th>
                  <th className="px-3 py-2">Calinski-Harabasz (↑)</th>
                  <th className="px-3 py-2">Bootstrap Stability</th>
                  <th className="px-3 py-2">Min Size</th>
                  <th className="px-3 py-2">Defensibility</th>
                  <th className="px-3 py-2">Evaluation & Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {kEvaluation.map((ev) => {
                  const isCurrent = ev.k === selectedK;
                  const isOptimal = ev.isOptimal;
                  return (
                    <tr
                      key={ev.k}
                      onClick={() => onSelectManualK(ev.k)}
                      className={`cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-teal-500/15 font-medium text-slate-100'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-3 py-2.5 font-mono font-semibold flex items-center gap-1.5">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                            isCurrent
                              ? 'bg-teal-400 text-slate-950 font-bold'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {ev.k}
                        </span>
                        {isOptimal && (
                          <span className="rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] text-teal-300 border border-teal-500/40">
                            OPTIMAL
                          </span>
                        )}
                        {isCurrent && isManual && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300 border border-amber-500/40">
                            MANUAL
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {ev.silhouette >= 0.4 ? (
                          <span className="text-teal-300">{ev.silhouette.toFixed(4)}</span>
                        ) : ev.silhouette >= 0.25 ? (
                          <span className="text-sky-300">{ev.silhouette.toFixed(4)}</span>
                        ) : (
                          <span className="text-amber-300">{ev.silhouette.toFixed(4)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {ev.daviesBouldin <= 0.85 ? (
                          <span className="text-teal-300">{ev.daviesBouldin.toFixed(3)}</span>
                        ) : (
                          <span>{ev.daviesBouldin.toFixed(3)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono">{ev.calinskiHarabasz.toFixed(1)}</td>
                      <td className="px-3 py-2.5 font-mono">
                        {(ev.stability * 100).toFixed(0)}%
                      </td>
                      <td className="px-3 py-2.5 font-mono">{ev.minClusterSize} units</td>
                      <td className="px-3 py-2.5 font-mono font-semibold">
                        <span
                          className={
                            ev.defensibilityScore >= 80
                              ? 'text-teal-400'
                              : ev.defensibilityScore >= 60
                                ? 'text-sky-400'
                                : 'text-slate-400'
                          }
                        >
                          {ev.defensibilityScore.toFixed(1)} / 100
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-300">
                        {ev.recommendation}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Discovered Climate Zones List */}
      {clusters.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Layers className="h-3.5 w-3.5 text-teal-400" />
              <span>
                Active Micro-Climate Groups ({clusters.length} Distinct Regimes for {regionName})
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              Total Partitioned: {unitCount} {unitType.toLowerCase()}
            </span>
          </div>

          <div
            className={`grid gap-3 ${
              compact
                ? 'grid-cols-1'
                : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {clusters.map((c) => (
              <div
                key={c.id}
                className="relative rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3.5 space-y-2.5 transition-all hover:border-slate-600"
              >
                {/* Header: Swatch & Name */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0 shadow-sm"
                      style={{ backgroundColor: c.color }}
                    />
                    <h5 className="font-semibold text-slate-100 text-xs">
                      {c.name}
                    </h5>
                  </div>
                  <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 font-mono text-[10.5px] font-medium text-slate-300 border border-slate-700">
                    {c.count} {unitType.toLowerCase()} ({c.sharePct}%)
                  </span>
                </div>

                {/* Description */}
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {c.description}
                </p>

                {/* Micro-Climate Characteristics Grid */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--border-subtle)] text-[11px] font-mono">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase">Precipitation:</span>
                    <div className="text-sky-300 font-semibold">{c.avgRainfallMm} mm</div>
                    <div className="text-[9.5px] text-slate-400">
                      SW {c.avgSwMonsoonMm} / NE {c.avgNeMonsoonMm}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase">Surface Temp:</span>
                    <div className="text-teal-300 font-semibold">{c.avgTempC} °C</div>
                    <div className="text-[9.5px] text-slate-400">
                      Range: {c.avgTempRangeC} °C · RH: {c.avgHumidityPct}%
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
