import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CloudRain,
  Droplets,
  Layers,
  MapPin,
  RotateCcw,
  Thermometer,
} from 'lucide-react';
import {
  BlockAdminOption,
  BlocksByDistrictResponse,
  DataModeChoice,
  DistrictBoundaryCollection,
  IndiaStateFeatureCollection,
  MapLayerMetric,
  PanIndiaCoverageReport,
  PanchayatFeatureCollection,
  PanchayatProperties,
  PanchayatsByBlockResponse,
  SeasonFilter,
  StateAdminOption,
  ClusterDiscoveryResult,
  SubAdminLayerMode,
  SubdistrictsByDistrictResponse,
  ViewStateMode,
  VillagesByParentResponse,
  WeatherParameter,
  YearlyClimatePayload,
} from '../types/climate';
import {
  MONTH_NAMES,
  SEASON_LABELS,
  SEASON_MONTH_INDICES,
} from '../services/climateService';
import { KpiCard } from '../components/ui/KpiCard';
import { PanelCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { PlotlyChart } from '../components/ui/PlotlyChart';
import { HierarchicalClimateMap } from '../maps/HierarchicalClimateMap';
import { DynamicIntelligencePanel } from '../components/map/DynamicIntelligencePanel';

interface OverviewDashboardProps {
  statesDirectory: StateAdminOption[];
  statesGeojson: IndiaStateFeatureCollection | null;
  stateDistrictsGeojson: DistrictBoundaryCollection | null;
  panchayatsGeojson: PanchayatFeatureCollection | null;
  yearlyClimate: YearlyClimatePayload | null;
  dataStatus: ViewStateMode;
  errorMessage: string | null;
  onRetryAll: () => void;
  selectedState: string;
  onSelectState: (stateName: string, stateId?: string) => void;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  onSelectDistrict: (uid: string, name: string, dtCode?: string) => void;
  blocks: BlockAdminOption[];
  blocksResponse: BlocksByDistrictResponse | null;
  blocksLoading: boolean;
  selectedBlockId: string;
  selectedBlock: string;
  onSelectBlock: (blockIdOrName: string) => void;
  subdistrictsResponse?: SubdistrictsByDistrictResponse | null;
  subdistrictsLoading?: boolean;
  subLayerMode: SubAdminLayerMode;
  onSubLayerModeChange: (mode: SubAdminLayerMode) => void;
  selectedSubdistrictId: string;
  onSelectSubdistrict: (id: string) => void;
  panchayatsInBlock: PanchayatProperties[];
  panchayatsResponse: PanchayatsByBlockResponse | null;
  panchayatsLoading: boolean;
  selectedPanchayat: PanchayatProperties | null;
  onSelectPanchayat: (p: PanchayatProperties | null) => void;
  villagesResponse?: VillagesByParentResponse | null;
  villagesLoading?: boolean;
  selectedVillageCode: string;
  onSelectVillage: (code: string) => void;
  selectedSeason: SeasonFilter;
  onSeasonChange: (season: SeasonFilter) => void;
  layerMetric: MapLayerMetric;
  onLayerMetricChange: (metric: MapLayerMetric) => void;
  activeClusterFilter: number | null;
  onToggleClusterFilter: (clusterId: number | null) => void;
  dataMode: DataModeChoice;
  onResetAll: () => void;
  climateDiscoveryResult?: ClusterDiscoveryResult | null;
  climateDiscoveryLoading?: boolean;
  manualK?: number | null;
  onSelectManualK?: (k: number | null) => void;
  discoveryAlgorithm?: 'kmeans' | 'gmm' | 'hierarchical';
  onSelectDiscoveryAlgorithm?: (algo: 'kmeans' | 'gmm' | 'hierarchical') => void;
  onReloadClimateDiscovery?: () => Promise<void>;
  weatherParam?: WeatherParameter;
  onWeatherParamChange?: (p: WeatherParameter) => void;
  panIndiaCoverage?: PanIndiaCoverageReport | null;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  statesGeojson,
  stateDistrictsGeojson,
  panchayatsGeojson,
  yearlyClimate,
  dataStatus,
  errorMessage,
  onRetryAll,
  selectedState,
  onSelectState,
  selectedDistrictUid,
  selectedDistrictName,
  onSelectDistrict,
  blocksResponse,
  selectedBlockId,
  selectedBlock,
  onSelectBlock,
  subdistrictsResponse,
  subLayerMode,
  selectedSubdistrictId,
  onSelectSubdistrict,
  panchayatsResponse,
  selectedPanchayat,
  onSelectPanchayat,
  villagesResponse,
  selectedVillageCode,
  onSelectVillage,
  selectedSeason,
  onSeasonChange,
  layerMetric,
  onLayerMetricChange,
  activeClusterFilter,
  onToggleClusterFilter,
  dataMode,
  onResetAll,
  climateDiscoveryResult,
  manualK,
  onSelectManualK,
}) => {
  const year = yearlyClimate?.year ?? 2025;

  // Active district records filtered by state / district
  const stateDistrictRecords = useMemo(() => {
    if (!yearlyClimate) return [];
    const all = Object.values(yearlyClimate.districts);
    if (selectedState === 'ALL') return all;
    return all.filter(
      (r) => r.state.toLowerCase() === selectedState.toLowerCase()
    );
  }, [yearlyClimate, selectedState]);

  const validScopedRecords = useMemo(() => {
    if (selectedDistrictUid !== 'ALL') {
      const match = stateDistrictRecords.find(
        (r) => r.uid === selectedDistrictUid || r.name === selectedDistrictName
      );
      return match && match.available ? [match] : [];
    }
    return stateDistrictRecords.filter((r) => r.available);
  }, [stateDistrictRecords, selectedDistrictUid, selectedDistrictName]);

  // Essential KPI metrics calculation
  const scopedKpis = useMemo(() => {
    const totalInScope =
      selectedDistrictUid !== 'ALL' ? 1 : stateDistrictRecords.length;
    const n = validScopedRecords.length;

    if (n === 0) {
      return {
        avgRain: null,
        avgTemp: null,
        avgRh: null,
        coveragePct: '0.0',
        n: 0,
        totalInScope,
        anomaliesCount: 0,
      };
    }

    const rainSum = validScopedRecords.reduce(
      (s, r) => s + (r.annualRainfallMm ?? 0),
      0
    );
    const tempSum = validScopedRecords.reduce(
      (s, r) => s + (r.meanTempC ?? 0),
      0
    );
    const rhSum = validScopedRecords.reduce(
      (s, r) => s + (r.meanHumidityPct ?? 0),
      0
    );

    const anomCount = validScopedRecords.filter(
      (r) =>
        Math.abs(r.rainAnomalyZ ?? 0) >= 1.7 ||
        Math.abs(r.tempAnomalyZ ?? 0) >= 1.7
    ).length;

    return {
      avgRain: rainSum / n,
      avgTemp: tempSum / n,
      avgRh: rhSum / n,
      coveragePct: ((n / Math.max(1, totalInScope)) * 100).toFixed(1),
      n,
      totalInScope,
      anomaliesCount: anomCount,
    };
  }, [validScopedRecords, stateDistrictRecords, selectedDistrictUid]);

  // Monthly Rainfall and Temperature series for the unified seasonal trend
  const monthIdx = useMemo(() => SEASON_MONTH_INDICES[selectedSeason], [selectedSeason]);
  const xLabels = useMemo(() => monthIdx.map((i) => MONTH_NAMES[i]), [monthIdx]);

  const scopedMonthlySeries = useMemo(() => {
    if (!yearlyClimate || validScopedRecords.length === 0) {
      return {
        rainSeries: monthIdx.map(() => null),
        tempSeries: monthIdx.map(() => null),
        scopeLabel: 'Selected Region',
      };
    }

    const rSeries = monthIdx.map((m) => {
      const vals = validScopedRecords
        .map((r) => r.monthlyRain?.[m])
        .filter((v): v is number => v !== null && v !== undefined);
      return vals.length > 0
        ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1))
        : null;
    });

    const tSeries = monthIdx.map((m) => {
      const vals = validScopedRecords
        .map((r) => r.monthlyTmean?.[m])
        .filter((v): v is number => v !== null && v !== undefined);
      return vals.length > 0
        ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
        : null;
    });

    const lbl =
      selectedDistrictUid !== 'ALL'
        ? selectedDistrictName
        : selectedState !== 'ALL'
          ? selectedState
          : 'All India';

    return { rainSeries: rSeries, tempSeries: tSeries, scopeLabel: lbl };
  }, [
    yearlyClimate,
    validScopedRecords,
    monthIdx,
    selectedDistrictUid,
    selectedDistrictName,
    selectedState,
  ]);

  // Combined Dual-Axis Monthly Climate Profile Chart (Precipitation + Temperature)
  const combinedClimateTrendData = useMemo<Plotly.Data[]>(() => {
    return [
      {
        type: 'bar',
        name: 'Monthly Rainfall (mm)',
        x: xLabels,
        y: scopedMonthlySeries.rainSeries,
        marker: {
          color: 'rgba(56, 189, 248, 0.75)',
          line: { color: '#38BDF8', width: 1 },
        },
        hovertemplate: '%{x}: <b>%{y:.1f} mm</b><extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Mean Temperature (°C)',
        x: xLabels,
        y: scopedMonthlySeries.tempSeries,
        yaxis: 'y2',
        line: { color: '#2DD4BF', width: 2.4, shape: 'spline' },
        marker: { color: '#2DD4BF', size: 6 },
        hovertemplate: '%{x}: <b>%{y:.2f} °C</b><extra></extra>',
      },
    ];
  }, [xLabels, scopedMonthlySeries]);

  const combinedChartLayout = useMemo<Partial<Plotly.Layout>>(() => ({
    margin: { l: 52, r: 52, t: 14, b: 36 },
    legend: {
      orientation: 'h',
      x: 0,
      y: 1.15,
      font: { size: 10.5, color: '#94A3B8' },
    },
    xaxis: {
      gridcolor: 'rgba(148, 163, 184, 0.08)',
      tickfont: { size: 10.5, color: '#94A3B8' },
    },
    yaxis: {
      title: { text: 'Rainfall (mm)', font: { size: 10.5, color: '#38BDF8' } },
      tickfont: { size: 10, color: '#38BDF8' },
      gridcolor: 'rgba(148, 163, 184, 0.08)',
    },
    yaxis2: {
      title: { text: 'Temperature (°C)', font: { size: 10.5, color: '#2DD4BF' } },
      tickfont: { size: 10, color: '#2DD4BF' },
      overlaying: 'y',
      side: 'right',
      showgrid: false,
    },
  }), []);

  // Scoped Anomalies for high-priority insights
  const scopedAnomalies = useMemo(() => {
    if (!yearlyClimate) return [];
    if (selectedState === 'ALL') return yearlyClimate.anomalies.slice(0, 6);

    const stateDistAnoms: Array<{
      id: string;
      uid: string;
      districtName: string;
      stateName: string;
      metric: string;
      zScore: number;
      value: string;
      severity: 'critical' | 'warning' | 'info';
      detail: string;
    }> = [];

    for (const r of validScopedRecords) {
      const rz = r.rainAnomalyZ ?? 0;
      const tz = r.tempAnomalyZ ?? 0;
      if (Math.abs(rz) >= 1.2 || Math.abs(tz) >= 1.2) {
        const isRain = Math.abs(rz) >= Math.abs(tz);
        stateDistAnoms.push({
          id: `ANM-${year}-${r.uid}`,
          uid: r.uid,
          districtName: r.name,
          stateName: r.state,
          metric: isRain ? 'Precipitation Departure' : 'Thermal Departure',
          zScore: isRain ? rz : tz,
          value: isRain
            ? `${r.annualRainfallMm?.toFixed(0)} mm`
            : `${r.meanTempC?.toFixed(2)} °C`,
          severity:
            Math.max(Math.abs(rz), Math.abs(tz)) >= 2.0 ? 'critical' : 'warning',
          detail: isRain
            ? `Rainfall ${rz >= 0 ? '+' : ''}${rz.toFixed(2)}σ vs baseline`
            : `Temperature ${tz >= 0 ? '+' : ''}${tz.toFixed(2)}σ vs baseline`,
        });
      }
    }
    stateDistAnoms.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore));
    return stateDistAnoms.slice(0, 6);
  }, [yearlyClimate, selectedState, validScopedRecords, year]);

  const blockPanchayats = useMemo(() => {
    if (!panchayatsGeojson || selectedState !== 'Kerala' || selectedBlock === 'ALL')
      return [];
    return panchayatsGeojson.features
      .filter(
        (f) =>
          f.properties.district === selectedDistrictName &&
          f.properties.block === selectedBlock
      )
      .map((f) => f.properties);
  }, [panchayatsGeojson, selectedState, selectedDistrictName, selectedBlock]);

  const discoveredRegimesCount =
    climateDiscoveryResult?.clusters?.length ??
    yearlyClimate?.clusters?.length ??
    5;

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4 lg:p-6">
      {/* 1. Four Meaningful Climate Indicators */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Annual Rainfall"
          value={
            scopedKpis.avgRain !== null
              ? scopedKpis.avgRain.toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })
              : 'Unavailable'
          }
          unit={scopedKpis.avgRain !== null ? 'mm' : undefined}
          caption={`${SEASON_LABELS[selectedSeason]} (${year})`}
          icon={CloudRain}
          accent="sky"
          provenanceLabel={`${year}`}
          isLoading={dataStatus === 'loading'}
        />
        <KpiCard
          label="Mean Temperature"
          value={
            scopedKpis.avgTemp !== null
              ? scopedKpis.avgTemp.toFixed(2)
              : 'Unavailable'
          }
          unit={scopedKpis.avgTemp !== null ? '°C' : undefined}
          caption="Surface thermal average"
          icon={Thermometer}
          accent="teal"
          provenanceLabel={`${year}`}
          isLoading={dataStatus === 'loading'}
        />
        <KpiCard
          label="Relative Humidity"
          value={
            scopedKpis.avgRh !== null
              ? scopedKpis.avgRh.toFixed(1)
              : 'Unavailable'
          }
          unit={scopedKpis.avgRh !== null ? '%' : undefined}
          caption="Atmospheric moisture envelope"
          icon={Droplets}
          accent="sky"
          provenanceLabel={`${year}`}
          isLoading={dataStatus === 'loading'}
        />
        <KpiCard
          label="Micro-Climate Groups"
          value={String(discoveredRegimesCount)}
          unit="regimes"
          caption={
            climateDiscoveryResult
              ? `Optimal K=${climateDiscoveryResult.selectedK} · Data-driven`
              : 'Clustered microclimate zones'
          }
          icon={Layers}
          accent="amber"
          provenanceLabel="AI Grouping"
          isLoading={dataStatus === 'loading'}
        />
      </div>

      {/* 3. Main Climate Map + Dynamic Intelligence Summary Panel */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <PanelCard
          className="xl:col-span-8"
          title={
            selectedState === 'ALL'
              ? `India National Climate Map (${year})`
              : `${selectedState} District Climate Classification (${year})`
          }
          subtitle={
            selectedState === 'ALL'
              ? 'Click any state to drill down into classified districts'
              : `Polygons colored by ${layerMetric.replace('_', ' ')} · Click any district to inspect`
          }
          noPadding
          status={dataStatus}
          errorTitle="Failed to load geographical boundary or climate data"
          errorDescription={errorMessage ?? undefined}
          onRetry={onRetryAll}
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              {selectedDistrictUid !== 'ALL' && (
                <Badge variant="sky">{selectedDistrictName}</Badge>
              )}
              {climateDiscoveryResult && (
                <Badge variant="teal">
                  Auto K={climateDiscoveryResult.selectedK}
                </Badge>
              )}
              <select
                aria-label="Season selector"
                value={selectedSeason}
                onChange={(e) => onSeasonChange(e.target.value as SeasonFilter)}
                className="h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-xs text-slate-200 outline-none focus:border-teal-500/60"
              >
                {(Object.keys(SEASON_LABELS) as SeasonFilter[]).map((key) => (
                  <option key={key} value={key}>
                    {SEASON_LABELS[key]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Map layer selector"
                value={layerMetric}
                onChange={(e) =>
                  onLayerMetricChange(e.target.value as MapLayerMetric)
                }
                className="h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-xs text-slate-200 outline-none focus:border-teal-500/60"
              >
                <option value="cluster">Layer: Climate Groups</option>
                <option value="rainfall">Layer: Annual Rainfall</option>
                <option value="temperature">Layer: Mean Temperature</option>
              </select>
              {(selectedState !== 'ALL' ||
                selectedSeason !== 'annual' ||
                layerMetric !== 'cluster' ||
                activeClusterFilter !== null) && (
                <button
                  type="button"
                  onClick={onResetAll}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-xs font-medium text-slate-200 hover:border-teal-500/40"
                  title="Reset filters and view"
                >
                  <RotateCcw className="h-3 w-3 text-teal-400" />
                  Reset
                </button>
              )}
            </div>
          }
        >
          <HierarchicalClimateMap
            statesGeojson={statesGeojson}
            stateDistrictsGeojson={stateDistrictsGeojson}
            panchayatsGeojson={panchayatsGeojson}
            yearlyClimate={yearlyClimate}
            selectedState={selectedState}
            selectedDistrictUid={selectedDistrictUid}
            selectedDistrictName={selectedDistrictName}
            selectedBlock={selectedBlock}
            selectedPanchayat={selectedPanchayat}
            onSelectState={onSelectState}
            onSelectDistrict={onSelectDistrict}
            onSelectPanchayat={(p) => onSelectPanchayat(p)}
            blocksResponse={blocksResponse}
            selectedBlockId={selectedBlockId}
            onSelectBlock={onSelectBlock}
            subdistrictsResponse={subdistrictsResponse}
            subLayerMode={subLayerMode}
            selectedSubdistrictId={selectedSubdistrictId}
            onSelectSubdistrict={onSelectSubdistrict}
            panchayatsResponse={panchayatsResponse}
            villagesResponse={villagesResponse}
            selectedVillageCode={selectedVillageCode}
            onSelectVillage={onSelectVillage}
            activeClusterFilter={activeClusterFilter}
            onToggleClusterFilter={onToggleClusterFilter}
            layerMetric={layerMetric}
            onLayerMetricChange={onLayerMetricChange}
            climateDiscoveryResult={climateDiscoveryResult}
            manualK={manualK}
            onSelectManualK={onSelectManualK}
          />
        </PanelCard>

        <PanelCard
          className="xl:col-span-4"
          title="Geospatial Intelligence Profile"
          subtitle="Real-time profile for the active region"
          noPadding
          status={dataStatus}
          errorDescription={errorMessage ?? undefined}
          onRetry={onRetryAll}
          headerRight={
            <Badge variant="neutral">
              <MapPin className="h-3 w-3 mr-1" />
              {selectedState === 'ALL'
                ? 'India'
                : selectedDistrictUid === 'ALL'
                  ? 'State'
                  : selectedBlock === 'ALL'
                    ? 'District'
                    : selectedPanchayat
                      ? 'Panchayat'
                      : 'Block'}
            </Badge>
          }
        >
          <DynamicIntelligencePanel
            yearlyClimate={yearlyClimate}
            dataMode={dataMode}
            selectedState={selectedState}
            selectedDistrictUid={selectedDistrictUid}
            selectedBlock={selectedBlock}
            selectedPanchayat={selectedPanchayat}
            blockPanchayats={blockPanchayats}
            blocksResponse={blocksResponse}
            onResetToIndia={() => onSelectState('ALL', 'ALL')}
            onResetToState={() => onSelectDistrict('ALL', 'ALL', 'ALL')}
            climateDiscoveryResult={climateDiscoveryResult}
            manualK={manualK}
            onSelectManualK={onSelectManualK}
          />
        </PanelCard>
      </div>

      {/* 4. One Useful Climate Trend: Monthly Climate Profile (Rainfall & Temperature Dual-Axis) */}
      <PanelCard
        title={`Seasonal Climate Cycle (${year === '2020-2025' ? '2020–2025 Baseline' : year}) — ${scopedMonthlySeries.scopeLabel}`}
        subtitle={
          dataMode === 'current'
            ? 'Monthly precipitation (mm) & temperature (°C) · Jan–Nov observed to 2026-11-25; Dec unavailable'
            : dataMode === 'forecast'
              ? 'Monthly baseline context paired with 14-day operational NWP horizon'
              : `Monthly precipitation (mm) and mean surface temperature (°C) · ${SEASON_LABELS[selectedSeason]}`
        }
        headerRight={<Badge variant="teal">Dual-Axis Cycle</Badge>}
      >
        <PlotlyChart
          data={combinedClimateTrendData}
          layout={combinedChartLayout}
          height={280}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-slate-400">
          <div>
            <strong className="text-slate-200">Analytical Insight:</strong> Shows peak precipitation timing alongside thermal fluctuations, establishing the regional monsoon window and moisture balance.
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            Source: {yearlyClimate?.sourceLabel ?? 'NASA POWER / ERA5'}
          </div>
        </div>
      </PanelCard>

      {/* 5. Important Alerts & Regional Insights (supported by data) */}
      {scopedAnomalies.length > 0 && (
        <PanelCard
          title={
            dataMode === 'current'
              ? 'Current-Year Climate Anomaly Signals (2026 YTD)'
              : dataMode === 'forecast'
                ? 'Operational Meteorological Anomaly Signals'
                : `Key Climate Anomaly Signals (${year === '2020-2025' ? '2020–2025 Baseline' : year})`
          }
          subtitle={`Verified geographical units departing ≥1.2σ from the long-term climatological baseline (${scopedKpis.n} units evaluated)`}
          noPadding
          headerRight={
            <Badge variant="warning">
              {scopedAnomalies.length} Flagged Units
            </Badge>
          }
        >
          <div className="grid grid-cols-1 divide-y md:divide-y-0 md:grid-cols-2 lg:grid-cols-3 md:gap-px bg-[var(--border-subtle)]">
            {scopedAnomalies.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectState(item.stateName);
                  onSelectDistrict(item.uid, item.districtName);
                }}
                className="group flex items-start justify-between gap-3 bg-[var(--bg-surface)] p-4 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`h-3.5 w-3.5 shrink-0 ${
                        item.severity === 'critical'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    />
                    <span className="text-xs font-semibold text-slate-100 group-hover:text-teal-300 truncate">
                      {item.districtName}
                    </span>
                    <span className="text-[11px] text-slate-500 truncate">
                      {item.stateName}
                    </span>
                  </div>
                  <div className="mt-1">
                    <Badge
                      variant={
                        item.severity === 'critical' ? 'critical' : 'warning'
                      }
                    >
                      {item.metric}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">
                    {item.detail}
                  </p>
                </div>
                <div className="flex flex-col items-end shrink-0 gap-1">
                  <span className="font-mono text-[11px] font-medium text-slate-200 tabular-nums">
                    {item.value}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-teal-400">
                    Inspect <ArrowUpRight className="h-3 w-3" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </PanelCard>
      )}
    </div>
  );
};
