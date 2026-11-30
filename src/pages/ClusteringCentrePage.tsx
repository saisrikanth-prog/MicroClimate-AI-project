import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Cpu,
  Globe2,
  Layers,
  MapPin,
  Play,
  Sliders,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  ClimateAnalyticsDataset,
  ClusteringTrainResult,
  ClusterDiscoveryResult,
  ViewStateMode,
  YearChoice,
} from '../types/climate';
import { PanelCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { PlotlyChart } from '../components/ui/PlotlyChart';
import { runBackendClustering } from '../services/climateService';
import { AutomaticClusterDiscoveryCard } from '../components/clustering/AutomaticClusterDiscoveryCard';

interface ClusteringCentrePageProps {
  analytics: ClimateAnalyticsDataset;
  selectedState: string;
  selectedYear: YearChoice;
  geojsonStatus: ViewStateMode;
  onRetryGeojson: () => void;
  climateDiscoveryResult?: ClusterDiscoveryResult | null;
  climateDiscoveryLoading?: boolean;
  manualK?: number | null;
  onSelectManualK?: (k: number | null) => void;
  discoveryAlgorithm?: 'kmeans' | 'gmm' | 'hierarchical';
  onSelectDiscoveryAlgorithm?: (alg: 'kmeans' | 'gmm' | 'hierarchical') => void;
  onReloadClimateDiscovery?: () => void;
  selectedDistrictName?: string;
  selectedBlock?: string;
}

type AlgorithmChoice = 'kmeans' | 'dbscan' | 'gmm';

const FEATURE_OPTIONS = [
  { id: 'annual_rain', label: 'Annual Total Rainfall (mm)' },
  { id: 'sw_monsoon', label: 'SW Monsoon Accumulation (Jun–Sep)' },
  { id: 'ne_monsoon', label: 'NE Monsoon Accumulation (Oct–Dec)' },
  { id: 'dry_rain', label: 'Dry-Season Rainfall (Jan–May)' },
  { id: 'mean_temp', label: 'Mean Annual Surface Temp (°C)' },
  { id: 'temp_range', label: 'Seasonal Thermal Amplitude (°C)' },
  { id: 'mean_rh', label: 'Mean Relative Humidity (%)' },
  { id: 'p95_wind', label: 'Wind Speed Metric (km/h)' },
];

export const ClusteringCentrePage: React.FC<ClusteringCentrePageProps> = ({
  analytics,
  selectedState,
  selectedYear,
  geojsonStatus,
  onRetryGeojson,
  climateDiscoveryResult,
  climateDiscoveryLoading,
  manualK,
  onSelectManualK,
  discoveryAlgorithm = 'kmeans',
  onSelectDiscoveryAlgorithm,
  onReloadClimateDiscovery,
  selectedDistrictName: _selectedDistrictName,
  selectedBlock: _selectedBlock,
}) => {
  const [activeTab, setActiveTab] = useState<'discovery' | 'workbench'>('discovery');
  const [scope, setScope] = useState<'national' | 'kerala'>(
    selectedState === 'Kerala' && selectedYear === 2025 ? 'kerala' : 'national'
  );
  const [algorithm, setAlgorithm] = useState<AlgorithmChoice>('kmeans');
  const [selectedK, setSelectedK] = useState<number>(
    analytics.modelEvaluation.selectedK
  );
  const [dbscanEps, setDbscanEps] = useState<number>(0.85);
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(
    FEATURE_OPTIONS.map((f) => f.id)
  );
  const [activeCluster, setActiveCluster] = useState<number | null>(null);
  const [trainingState, setTrainingState] = useState<
    'idle' | 'running' | 'ready' | 'error'
  >('idle');
  const [progressPct, setProgressPct] = useState<number>(100);
  const [liveResult, setLiveResult] = useState<ClusteringTrainResult | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string>(
    'Initializing scikit-learn clustering workbench...'
  );

  useEffect(() => {
    if (selectedState === 'Kerala' && selectedYear === 2025) {
      setScope('kerala');
    } else {
      setScope('national');
    }
  }, [selectedState, selectedYear]);

  const executeTraining = useCallback(
    async (
      targetScope: 'national' | 'kerala',
      targetYear: YearChoice,
      targetAlg: AlgorithmChoice,
      targetK: number,
      targetEps: number,
      targetFeatures: string[]
    ) => {
      setTrainingState('running');
      setProgressPct(40);
      setStatusMessage(
        `Running scikit-learn ${targetAlg.toUpperCase()} on ${
          targetScope === 'kerala'
            ? '941 Kerala Grama Panchayats (2025)'
            : `737 All-India Districts (${targetYear})`
        }...`
      );
      try {
        const res = await runBackendClustering({
          scope: targetScope,
          year: targetYear,
          algorithm: targetAlg,
          n_clusters: targetK,
          eps: targetEps,
          features: targetFeatures,
        });
        setLiveResult(res);
        setActiveCluster(null);
        setProgressPct(100);
        setTrainingState('ready');
        const silTxt =
          res.metrics.silhouetteScore !== null
            ? `Silhouette ${res.metrics.silhouetteScore.toFixed(4)} · DB ${res.metrics.daviesBouldinIndex?.toFixed(3)}`
            : `${res.nClustersDiscovered} groups (${res.noiseCount} outliers)`;
        setStatusMessage(
          `Completed ${res.algorithm.toUpperCase()} across ${res.unitCount} ${
            res.scope === 'kerala' ? 'Kerala Panchayats' : 'Indian Districts'
          } (${res.year}) · ${silTxt}.`
        );
      } catch (err) {
        setProgressPct(100);
        setTrainingState('error');
        setStatusMessage(
          err instanceof Error
            ? `Backend ML execution failed: ${err.message}`
            : 'Unable to execute clustering on FastAPI backend.'
        );
      }
    },
    []
  );

  // Auto-run live scikit-learn clustering whenever scope or year changes
  useEffect(() => {
    executeTraining(
      scope,
      selectedYear,
      algorithm,
      selectedK,
      dbscanEps,
      selectedFeatures
    );
    // Only auto-refresh on scope/year change; parameter tweaks run on button click
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, selectedYear]);

  const toggleFeature = (id: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(id)
        ? prev.length > 2
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  const activeClusters = useMemo(
    () => liveResult?.clusters ?? analytics.clusters,
    [liveResult, analytics.clusters]
  );

  const activeKSweep = useMemo(
    () => liveResult?.kComparison ?? analytics.modelEvaluation.kComparison,
    [liveResult, analytics.modelEvaluation.kComparison]
  );

  const pcaTraces = useMemo<Plotly.Data[]>(() => {
    const ptsAll = liveResult
      ? liveResult.pcaPoints
      : analytics.pca.points.map((p) => ({ ...p, state: 'Kerala' }));

    return activeClusters.map((cluster) => {
      const pts = ptsAll.filter((p) => p.clusterId === cluster.id);
      return {
        type: 'scatter',
        mode: 'markers',
        name: cluster.name,
        x: pts.map((p) => p.pc1),
        y: pts.map((p) => p.pc2),
        marker: {
          color: cluster.color,
          size:
            selectedState !== 'ALL' && scope === 'national'
              ? pts.map((p) => (p.state === selectedState ? 9 : 5))
              : 6,
          opacity:
            activeCluster === null || activeCluster === cluster.id ? 0.85 : 0.15,
          line: { width: 0.5, color: '#090E1A' },
        },
        customdata: pts.map((p) => ({
          name: p.name,
          dist: p.district,
          state: p.state,
          rain: p.annualRainfallMm ?? 0,
          temp: p.meanTempC ?? 0,
        })),
        hovertemplate:
          '<b>%{customdata.name}</b> (%{customdata.state})<br>' +
          'PC1: %{x:.2f} · PC2: %{y:.2f}<br>' +
          'Rain: %{customdata.rain:.0f} mm · Temp: %{customdata.temp:.1f} °C<extra>' +
          cluster.name +
          '</extra>',
      };
    });
  }, [
    liveResult,
    analytics.pca.points,
    activeClusters,
    activeCluster,
    selectedState,
    scope,
  ]);

  const clusterBarData = useMemo<Plotly.Data[]>(() => {
    const ordered = [...activeClusters].sort((a, b) => a.count - b.count);
    const total = Math.max(
      1,
      ordered.reduce((s, c) => s + c.count, 0)
    );
    return [
      {
        type: 'bar',
        orientation: 'h',
        y: ordered.map((c) => c.name),
        x: ordered.map((c) => c.count),
        customdata: ordered.map((c) => ({
          id: c.id,
          pct: ((c.count / total) * 100).toFixed(1),
          rain: c.avgRainfallMm ?? 0,
          temp: c.avgTempC ?? 0,
        })),
        text: ordered.map(
          (c) => `${c.count} (${((c.count / total) * 100).toFixed(0)}%)`
        ),
        textposition: 'auto',
        insidetextfont: { size: 10, color: '#090E1A', family: 'JetBrains Mono' },
        outsidetextfont: { size: 10, color: '#CBD5E1', family: 'JetBrains Mono' },
        cliponaxis: false,
        marker: {
          color: ordered.map((c) =>
            activeCluster === null || activeCluster === c.id
              ? c.color
              : 'rgba(100, 116, 139, 0.25)'
          ),
        },
        hovertemplate:
          '<b>%{y}</b><br>Units: <b>%{x}</b> (%{customdata.pct}%)<br>' +
          'Avg Rain: %{customdata.rain:.0f} mm · Temp: %{customdata.temp:.1f} °C<extra></extra>',
      },
    ];
  }, [activeClusters, activeCluster]);

  const maxBarX = Math.max(...activeClusters.map((c) => c.count), 10) * 1.28;

  const varianceArr =
    liveResult?.pcaVarianceRatio ?? analytics.pca.explainedVarianceRatio;
  const pc1Pct = (varianceArr[0] * 100).toFixed(1);
  const pc2Pct = (varianceArr[1] * 100).toFixed(1);
  const displaySil =
    liveResult?.metrics.silhouetteScore ??
    analytics.modelEvaluation.silhouetteScore;

  // 2D PCA projection of the data-driven discovered clusters
  const discoveryPcaTraces = useMemo<Plotly.Data[]>(() => {
    if (
      !climateDiscoveryResult ||
      !climateDiscoveryResult.pcaPoints ||
      climateDiscoveryResult.pcaPoints.length === 0
    ) {
      return [];
    }
    const clusterMap = new Map<number, typeof climateDiscoveryResult.pcaPoints>();
    for (const p of climateDiscoveryResult.pcaPoints) {
      const cur = clusterMap.get(p.clusterId) ?? [];
      cur.push(p);
      clusterMap.set(p.clusterId, cur);
    }
    const clusters = climateDiscoveryResult.clusters ?? [];
    return clusters.map((c) => {
      const pts = clusterMap.get(c.id) ?? [];
      return {
        type: 'scatter',
        mode: 'markers',
        name: c.name,
        x: pts.map((p) => p.pc1),
        y: pts.map((p) => p.pc2),
        marker: {
          color: c.color,
          size: 7.5,
          opacity: 0.85,
          line: { width: 0.5, color: '#090E1A' },
        },
        customdata: pts.map((p) => ({
          name: p.name,
          dist: p.district,
          state: p.state,
          clusterName: p.clusterName,
        })),
        hovertemplate:
          '<b>%{customdata.name}</b><br>' +
          '%{customdata.dist}, %{customdata.state}<br>' +
          'Cluster: <b>%{customdata.clusterName}</b><br>' +
          'PC1: %{x:.2f} · PC2: %{y:.2f}<extra></extra>',
      };
    });
  }, [climateDiscoveryResult]);

  // Candidate K Multi-metric evaluation traces
  const candidateKEvalTraces = useMemo<Plotly.Data[]>(() => {
    if (
      !climateDiscoveryResult ||
      !climateDiscoveryResult.kEvaluation ||
      climateDiscoveryResult.kEvaluation.length === 0
    ) {
      return [];
    }
    const ev = climateDiscoveryResult.kEvaluation;
    return [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Silhouette (Higher is better)',
        x: ev.map((r) => `K=${r.k}`),
        y: ev.map((r) => r.silhouette),
        line: { color: '#2DD4BF', width: 2.5 },
        marker: {
          size: ev.map((r) => (r.isOptimal ? 11 : 6)),
          color: ev.map((r) => (r.isOptimal ? '#2DD4BF' : '#64748B')),
          symbol: ev.map((r) => (r.isOptimal ? 'star' : 'circle')),
        },
        hovertemplate: 'K=%{x} Silhouette: <b>%{y:.4f}</b><extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Stability ARI (Higher is better)',
        x: ev.map((r) => `K=${r.k}`),
        y: ev.map((r) => r.stability),
        yaxis: 'y2',
        line: { color: '#38BDF8', width: 2.2, dash: 'dot' },
        marker: { size: 6, color: '#38BDF8' },
        hovertemplate: 'K=%{x} Stability ARI: <b>%{y:.3f}</b><extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Davies-Bouldin (Lower is better)',
        x: ev.map((r) => `K=${r.k}`),
        y: ev.map((r) => r.daviesBouldin),
        yaxis: 'y3',
        line: { color: '#F59E0B', width: 2.0, dash: 'dash' },
        marker: { size: 6, color: '#F59E0B' },
        hovertemplate: 'K=%{x} DB Index: <b>%{y:.3f}</b><extra></extra>',
      },
    ];
  }, [climateDiscoveryResult]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 p-4 lg:p-6">
      {/* Top Mode Navigation: Data-Driven Automatic Discovery vs Custom ML Feature Workbench */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-200">Execution Mode:</span>
          <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('discovery')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
                activeTab === 'discovery'
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-xs'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Automatic Zone Discovery (Optimal K)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('workbench')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
                activeTab === 'workbench'
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-xs'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              Manual Feature &amp; ML Workbench
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="teal">
            Active Scope: {climateDiscoveryResult?.level?.toUpperCase() ?? 'INDIA'} · {climateDiscoveryResult?.regionName ?? 'All India'}
          </Badge>
          <Badge variant="verified">Live scikit-learn Engine</Badge>
        </div>
      </div>

      {activeTab === 'discovery' ? (
        <div className="space-y-5">
          {/* Automatic Cluster Discovery Card */}
          <AutomaticClusterDiscoveryCard
            discoveryResult={climateDiscoveryResult ?? null}
            loading={Boolean(climateDiscoveryLoading)}
            manualK={manualK ?? null}
            onSelectManualK={onSelectManualK ?? (() => {})}
            algorithm={discoveryAlgorithm}
            onSelectAlgorithm={onSelectDiscoveryAlgorithm}
            onRefresh={onReloadClimateDiscovery}
          />

          {/* Discovery Companion Row: PCA Scatter & Candidate Evaluation Plot */}
          {climateDiscoveryResult && climateDiscoveryResult.isDefensible && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <PanelCard
                className="lg:col-span-6"
                title={`2D PCA Projection · ${climateDiscoveryResult.regionName}`}
                subtitle={`${climateDiscoveryResult.unitCount} ${climateDiscoveryResult.unitType.toLowerCase()} projected onto top 2 principal components (${
                  climateDiscoveryResult.pcaVarianceRatio
                    ? ((climateDiscoveryResult.pcaVarianceRatio[0] + climateDiscoveryResult.pcaVarianceRatio[1]) * 100).toFixed(1)
                    : '65'
                }% variance explained)`}
                headerRight={
                  <Badge variant="teal">
                    {climateDiscoveryResult.isManual ? 'Manual K=' : 'Optimal K='}
                    {climateDiscoveryResult.selectedK}
                  </Badge>
                }
              >
                <PlotlyChart
                  data={discoveryPcaTraces}
                  layout={{
                    margin: { l: 45, r: 18, t: 12, b: 42 },
                    legend: {
                      orientation: 'h',
                      x: 0,
                      y: 1.15,
                      font: { size: 10, color: '#CBD5E1' },
                    },
                    xaxis: {
                      title: { text: 'Principal Component 1', font: { size: 10.5, color: '#94A3B8' } },
                      gridcolor: 'rgba(148,163,184,0.08)',
                      zerolinecolor: 'rgba(148,163,184,0.2)',
                    },
                    yaxis: {
                      title: { text: 'Principal Component 2', font: { size: 10.5, color: '#94A3B8' } },
                      gridcolor: 'rgba(148,163,184,0.08)',
                      zerolinecolor: 'rgba(148,163,184,0.2)',
                    },
                  }}
                  height={320}
                />
              </PanelCard>

              <PanelCard
                className="lg:col-span-6"
                title="Mathematical Selection Justification"
                subtitle={`Multi-metric candidate K sweep for ${climateDiscoveryResult.regionName} (Optimal K=${climateDiscoveryResult.optimalK})`}
                headerRight={
                  <Badge variant="sky">
                    Stability: {(((climateDiscoveryResult.kEvaluation.find((e) => e.isOptimal)?.stability ?? 0) * 100)).toFixed(0)}%
                  </Badge>
                }
              >
                <PlotlyChart
                  data={candidateKEvalTraces}
                  layout={{
                    margin: { l: 48, r: 52, t: 12, b: 42 },
                    legend: {
                      orientation: 'h',
                      x: 0,
                      y: 1.15,
                      font: { size: 10, color: '#CBD5E1' },
                    },
                    xaxis: {
                      gridcolor: 'rgba(148,163,184,0.08)',
                      tickfont: { size: 10.5, color: '#94A3B8' },
                    },
                    yaxis: {
                      title: { text: 'Silhouette', font: { size: 10.5, color: '#2DD4BF' } },
                      tickfont: { size: 10, color: '#2DD4BF' },
                      gridcolor: 'rgba(148,163,184,0.08)',
                    },
                    yaxis2: {
                      title: { text: 'Stability ARI', font: { size: 10.5, color: '#38BDF8' } },
                      tickfont: { size: 10, color: '#38BDF8' },
                      overlaying: 'y',
                      side: 'right',
                      showgrid: false,
                    },
                  }}
                  height={320}
                />
              </PanelCard>
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Scope Switcher Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-300">
            Clustering Dataset Scope:
          </span>
          <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-0.5">
            <button
              type="button"
              onClick={() => setScope('national')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                scope === 'national'
                  ? 'bg-teal-500/15 text-teal-300 border border-teal-500/35'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              }`}
            >
              <Globe2 className="h-3 w-3" />
              All India Districts (737 · {selectedYear === '2020-2025' ? '2020–2025 Baseline' : selectedYear})
            </button>
            <button
              type="button"
              onClick={() => setScope('kerala')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                scope === 'kerala'
                  ? 'bg-teal-500/15 text-teal-300 border border-teal-500/35'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              }`}
            >
              <MapPin className="h-3 w-3" />
              Kerala Grama Panchayats (941 · 2025)
            </button>
          </div>
          {scope === 'national' && selectedState !== 'ALL' && (
            <Badge variant="sky">Highlighting {selectedState} districts</Badge>
          )}
        </div>
        <Badge variant="verified">
          Live scikit-learn Engine ·{' '}
          {scope === 'kerala' ? 'ERA5 2025' : selectedYear === '2020-2025' ? '2020–2025 Baseline' : `Year ${selectedYear}`}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Configuration Workbench */}
        <PanelCard
          className="xl:col-span-4"
          title="Clustering Workbench"
          subtitle="Live FastAPI scikit-learn execution over meteorological matrix"
          headerRight={<Badge variant="teal">scikit-learn</Badge>}
        >
          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                1. Algorithm
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      id: 'kmeans',
                      title: 'K-Means Clustering',
                      desc: 'Centroid partitioning over standardized feature space',
                    },
                    {
                      id: 'dbscan',
                      title: 'DBSCAN',
                      desc: 'Density-based spatial clustering (outlier detection)',
                    },
                    {
                      id: 'gmm',
                      title: 'Gaussian Mixture Models',
                      desc: 'Probabilistic soft-assignment elliptical regimes',
                    },
                  ] as const
                ).map((alg) => (
                  <button
                    key={alg.id}
                    type="button"
                    onClick={() => setAlgorithm(alg.id)}
                    className={`rounded-md border p-2.5 text-left transition-colors ${
                      algorithm === alg.id
                        ? 'border-teal-500/50 bg-teal-500/12 text-slate-100'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{alg.title}</span>
                      <Badge variant="verified">Live API</Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {alg.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Sliders className="h-3.5 w-3.5 text-sky-400" />
                <span>2. Essential Parameters</span>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    Target Number of Clusters (K)
                  </span>
                  <span className="font-mono font-semibold text-teal-300">
                    {selectedK}
                  </span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={6}
                  step={1}
                  value={selectedK}
                  onChange={(e) => setSelectedK(Number(e.target.value))}
                  className="mt-2 w-full accent-teal-400"
                />
                <div className="flex justify-between font-mono text-[10px] text-slate-500">
                  <span>3</span>
                  <span>4</span>
                  <span>5</span>
                  <span>6</span>
                </div>
              </div>

              {/* Advanced Parameters (Expandable) */}
              <details className="border-t border-[var(--border-subtle)] pt-2 text-xs">
                <summary className="cursor-pointer text-[11px] font-medium text-slate-400 hover:text-slate-200">
                  Advanced Tuning &amp; Density Settings
                </summary>
                <div className="mt-2 space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      Neighborhood Epsilon (ε for DBSCAN)
                    </span>
                    <span className="font-mono font-semibold text-sky-300">
                      {dbscanEps.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.05}
                    value={dbscanEps}
                    onChange={(e) => setDbscanEps(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500">
                    <span>0.40 (dense)</span>
                    <span>1.80 (coarse)</span>
                  </div>
                </div>
              </details>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  3. Preprocessed Features ({selectedFeatures.length}/8)
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1 max-h-48 overflow-y-auto pr-1">
                {FEATURE_OPTIONS.map((feat) => {
                  const checked = selectedFeatures.includes(feat.id);
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => toggleFeature(feat.id)}
                      className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-[11.5px] text-slate-300 hover:bg-slate-800/70"
                    >
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5 text-teal-400 shrink-0" />
                      ) : (
                        <Square className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      )}
                      <span className="truncate">{feat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  executeTraining(
                    scope,
                    selectedYear,
                    algorithm,
                    selectedK,
                    dbscanEps,
                    selectedFeatures
                  )
                }
                disabled={trainingState === 'running'}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {trainingState === 'running'
                    ? 'Running scikit-learn...'
                    : `Run ${algorithm.toUpperCase()} Clustering`}
                </span>
              </button>

              <div className="space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      trainingState === 'error'
                        ? 'bg-rose-400'
                        : 'bg-teal-400'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p
                  className={`text-[11px] leading-snug ${
                    trainingState === 'error'
                      ? 'text-rose-300'
                      : 'text-slate-400'
                  }`}
                >
                  {statusMessage}
                </p>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Right: PCA 2D Visualization & Cluster Distribution */}
        <div className="xl:col-span-8 space-y-4">
          <PanelCard
            title={`PCA Two-Dimensional Cluster Projection (${
              scope === 'kerala'
                ? '941 Kerala Panchayats · 2025'
                : `737 Indian Districts · ${selectedYear === '2020-2025' ? '2020–2025 Baseline' : selectedYear}`
            })`}
            subtitle={`StandardScaler + PCA (PC1: ${pc1Pct}%, PC2: ${pc2Pct}% variance explained · ${
              liveResult?.algorithm.toUpperCase() ?? 'KMEANS'
            })`}
            status={
              scope === 'kerala'
                ? geojsonStatus
                : trainingState === 'running' && !liveResult
                  ? 'loading'
                  : 'ready'
            }
            onRetry={onRetryGeojson}
            headerRight={
              <div className="flex items-center gap-2">
                <Badge variant="sky">
                  2D Variance: {(Number(pc1Pct) + Number(pc2Pct)).toFixed(1)}%
                </Badge>
                <Badge variant="verified">
                  Silhouette{' '}
                  {displaySil !== null ? displaySil.toFixed(4) : 'N/A'}
                </Badge>
              </div>
            }
          >
            <PlotlyChart
              data={pcaTraces}
              layout={{
                margin: { l: 50, r: 18, t: 12, b: 42 },
                legend: {
                  orientation: 'h',
                  x: 0,
                  y: 1.14,
                  font: { size: 10.5, color: '#CBD5E1' },
                },
                xaxis: {
                  title: {
                    text: `Principal Component 1 (${pc1Pct}%)`,
                    font: { size: 10.5, color: '#94A3B8' },
                  },
                  gridcolor: 'rgba(148,163,184,0.08)',
                  tickfont: { size: 10.5, color: '#94A3B8' },
                  zerolinecolor: 'rgba(148,163,184,0.2)',
                },
                yaxis: {
                  title: {
                    text: `Principal Component 2 (${pc2Pct}%)`,
                    font: { size: 10.5, color: '#94A3B8' },
                  },
                  gridcolor: 'rgba(148,163,184,0.08)',
                  tickfont: { size: 10.5, color: '#94A3B8' },
                  zerolinecolor: 'rgba(148,163,184,0.2)',
                },
              }}
              height={325}
            />
          </PanelCard>

          <PanelCard
            title="Discovered Cluster Size Distribution & K-Sweep Comparison"
            subtitle={`Cluster balance across ${
              liveResult?.unitCount ?? 941
            } ${scope === 'kerala' ? 'Kerala Grama Panchayats' : `Indian Districts (${selectedYear === '2020-2025' ? '2020–2025 Baseline' : selectedYear})`}`}
            headerRight={
              <Badge variant="neutral">K={activeClusters.length}</Badge>
            }
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <PlotlyChart
                  data={clusterBarData}
                  layout={{
                    margin: { l: 165, r: 44, t: 10, b: 32 },
                    xaxis: {
                      title: {
                        text:
                          scope === 'kerala' ? 'Grama Panchayats' : 'Districts',
                        font: { size: 10.5, color: '#94A3B8' },
                      },
                      gridcolor: 'rgba(148,163,184, 0.08)',
                      range: [0, maxBarX],
                    },
                    yaxis: { tickfont: { size: 10.5, color: '#CBD5E1' } },
                  }}
                  height={275}
                  onPointClick={(ev) => {
                    const cd = ev.points?.[0]?.customdata as
                      | { id?: number }
                      | undefined;
                    if (cd && typeof cd.id === 'number') {
                      setActiveCluster(activeCluster === cd.id ? null : cd.id);
                    }
                  }}
                />
              </div>
              <div className="lg:col-span-5 flex flex-col justify-center space-y-2 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] pt-3 lg:pt-0 lg:pl-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Cpu className="h-3.5 w-3.5 text-teal-400" />
                  <span>Live K-Sweep (K=3 to K=6)</span>
                </div>
                <div className="space-y-1.5">
                  {activeKSweep.map((row) => (
                    <div
                      key={row.k}
                      className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-[11px] font-mono ${
                        row.k === selectedK
                          ? 'border-teal-500/45 bg-teal-500/10 text-teal-200'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] text-slate-400'
                      }`}
                    >
                      <span>K={row.k}</span>
                      <span>Sil: {row.silhouette.toFixed(4)}</span>
                      <span>DB: {row.daviesBouldin.toFixed(3)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </PanelCard>
        </div>
      </div>

      {/* Cluster Profile Summary Table */}
      <PanelCard
        title="Discovered Climate Group Characteristics"
        subtitle={`Centroid meteorological averages computed directly from ${
          scope === 'kerala'
            ? 'Kerala ERA5 2025 feature matrix'
            : `${selectedYear === '2020-2025' ? '2020–2025 multi-year baseline' : selectedYear} All-India district feature matrix`
        }`}
        noPadding
        headerRight={
          <span className="flex items-center gap-1.5 text-xs text-slate-400">
            <Layers className="h-3.5 w-3.5 text-teal-400" />
            {activeClusters.length} Regimes
          </span>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] text-[10.5px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Climate Group</th>
                <th className="px-4 py-2.5">
                  {scope === 'kerala' ? 'Panchayats' : 'Districts'}
                </th>
                <th className="px-4 py-2.5">Annual Rain</th>
                <th className="px-4 py-2.5">SW / NE Split</th>
                <th className="px-4 py-2.5">Mean Temp</th>
                <th className="px-4 py-2.5">Humidity</th>
                <th className="px-4 py-2.5">Wind</th>
                <th className="px-4 py-2.5">Regime Interpretation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {activeClusters.map((c) => (
                <tr
                  key={c.id}
                  className="hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <td className="px-4 py-3 font-medium text-slate-100 whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      {c.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300 tabular-nums">
                    {c.count} ({c.sharePct}%)
                  </td>
                  <td className="px-4 py-3 font-mono text-sky-300 tabular-nums">
                    {(c.avgRainfallMm ?? 0).toFixed(0)} mm
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300 tabular-nums">
                    {(c.avgSwMonsoonMm ?? 0).toFixed(0)} /{' '}
                    {(c.avgNeMonsoonMm ?? 0).toFixed(0)}
                  </td>
                  <td className="px-4 py-3 font-mono text-teal-300 tabular-nums">
                    {(c.avgTempC ?? 0).toFixed(2)} °C
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300 tabular-nums">
                    {(c.avgHumidityPct ?? 0).toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 font-mono text-amber-300 tabular-nums">
                    {(c.avgWindP95Kmh ?? 0).toFixed(1)} km/h
                  </td>
                  <td className="px-4 py-3 text-slate-400 max-w-xs">
                    {c.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
        </>
      )}
    </div>
  );
};
