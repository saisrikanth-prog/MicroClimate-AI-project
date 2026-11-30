import React, { useEffect, useMemo, useState } from 'react';
import { GitCompare, MapPin } from 'lucide-react';
import {
  ClimateAnalyticsDataset,
  DataModeChoice,
  DataProvenanceMode,
  DistrictClimateRecord,
  PanchayatFeatureCollection,
  PanchayatProperties,
  SeasonFilter,
  ViewStateMode,
  YearChoice,
  YearlyClimatePayload,
} from '../types/climate';
import {
  MONTH_NAMES,
  SEASON_LABELS,
  SEASON_MONTH_INDICES,
  filterFeatures,
} from '../services/climateService';
import { PanelCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { PlotlyChart } from '../components/ui/PlotlyChart';

interface ClimateAnalyticsPageProps {
  analytics: ClimateAnalyticsDataset;
  yearlyClimate: YearlyClimatePayload | null;
  dataStatus: ViewStateMode;
  onRetryAll: () => void;
  selectedState: string;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  selectedYear: YearChoice;
  dataMode: DataModeChoice;
  geojson: PanchayatFeatureCollection | null;
  geojsonStatus: ViewStateMode;
  onRetryGeojson: () => void;
  selectedDistrict: string;
  onDistrictChange: (d: string) => void;
  blocks: string[];
  selectedBlock: string;
  onBlockChange: (b: string) => void;
  selectedPanchayat: PanchayatProperties | null;
  onSelectPanchayat: (p: PanchayatProperties) => void;
  provenanceMode: DataProvenanceMode;
}

export const ClimateAnalyticsPage: React.FC<ClimateAnalyticsPageProps> = ({
  analytics,
  yearlyClimate,
  dataStatus,
  onRetryAll,
  selectedState,
  selectedDistrictUid,
  selectedDistrictName,
  selectedYear,
  dataMode,
  geojson,
  geojsonStatus,
  onRetryGeojson,
  selectedDistrict,
  selectedBlock,
  selectedPanchayat,
}) => {
  const [scaleMode, setScaleMode] = useState<'national' | 'kerala_panchayat'>(
    selectedState === 'Kerala' && selectedYear === 2025
      ? 'kerala_panchayat'
      : 'national'
  );
  const [season, setSeason] = useState<SeasonFilter>('annual');
  const [compareDistrictUid, setCompareDistrictUid] = useState<string>('');
  const [compareStateName, setCompareStateName] = useState<string>('');
  const [comparePanchayatId, setComparePanchayatId] = useState<string>('');

  useEffect(() => {
    if (selectedState === 'Kerala' && selectedYear === 2025) {
      setScaleMode('kerala_panchayat');
    } else {
      setScaleMode('national');
    }
  }, [selectedState, selectedYear]);

  const monthIdx = SEASON_MONTH_INDICES[season];
  const xLabels = monthIdx.map((i) => MONTH_NAMES[i]);

  // National / State scoped records
  const stateRecordsAll = useMemo(() => {
    if (!yearlyClimate) return [];
    const all = Object.values(yearlyClimate.districts);
    if (selectedState === 'ALL') return all;
    return all.filter(
      (d) => d.state.toLowerCase() === selectedState.toLowerCase()
    );
  }, [yearlyClimate, selectedState]);

  const activeDistrictRecord = useMemo(() => {
    if (selectedDistrictUid === 'ALL') return null;
    return (
      stateRecordsAll.find(
        (d) => d.uid === selectedDistrictUid || d.name === selectedDistrictName
      ) ?? null
    );
  }, [stateRecordsAll, selectedDistrictUid, selectedDistrictName]);

  const natScopeLabel =
    activeDistrictRecord?.name ??
    (selectedState === 'ALL' ? 'All India' : selectedState);

  // Kerala Panchayat scale features
  const filteredFeatures = useMemo(() => {
    if (!geojson) return [];
    return filterFeatures(geojson.features, selectedDistrict, selectedBlock, null);
  }, [geojson, selectedDistrict, selectedBlock]);

  const effectivePrimaryPanchayat =
    selectedPanchayat ?? filteredFeatures[0]?.properties ?? null;

  const compareTargetPanchayat = useMemo(() => {
    if (!geojson || geojson.features.length === 0) return null;
    if (comparePanchayatId) {
      return (
        geojson.features.find((f) => f.properties.id === comparePanchayatId)
          ?.properties ?? null
      );
    }
    return (
      geojson.features.find(
        (f) => f.properties.id !== effectivePrimaryPanchayat?.id
      )?.properties ?? geojson.features[0].properties
    );
  }, [geojson, comparePanchayatId, effectivePrimaryPanchayat]);

  // Monthly stats across the active scope
  const natMonthlyStats = useMemo(() => {
    if (!yearlyClimate || stateRecordsAll.length === 0) {
      return {
        meanRain: monthIdx.map(() => 0),
        meanTemp: monthIdx.map(() => 0),
        minTemp: monthIdx.map(() => 0),
        maxTemp: monthIdx.map(() => 0),
        peakMonth: 'July',
        peakVal: 0,
      };
    }

    const records = activeDistrictRecord ? [activeDistrictRecord] : stateRecordsAll;

    const mRain = monthIdx.map((m) => {
      const vals = records
        .map((r) => r.monthlyRain?.[m])
        .filter((v): v is number => v !== null && v !== undefined);
      return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
    });

    const mTemp = monthIdx.map((m) => {
      const vals = records
        .map((r) => r.monthlyTmean?.[m])
        .filter((v): v is number => v !== null && v !== undefined);
      return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : 0;
    });

    const mnTemp = monthIdx.map((m) => {
      const vals = records
        .map((r) => r.monthlyTmean?.[m])
        .filter((v): v is number => v !== null && v !== undefined);
      return vals.length ? Math.min(...vals) : 0;
    });

    const mxTemp = monthIdx.map((m) => {
      const vals = records
        .map((r) => r.monthlyTmean?.[m])
        .filter((v): v is number => v !== null && v !== undefined);
      return vals.length ? Math.max(...vals) : 0;
    });

    let peakIdx = 0;
    let peakV = -1;
    mRain.forEach((v, idx) => {
      if (v > peakV) {
        peakV = v;
        peakIdx = idx;
      }
    });

    return {
      meanRain: mRain,
      meanTemp: mTemp,
      minTemp: mnTemp,
      maxTemp: mxTemp,
      peakMonth: MONTH_NAMES[monthIdx[peakIdx]] ?? 'July',
      peakVal: peakV,
    };
  }, [yearlyClimate, stateRecordsAll, activeDistrictRecord, monthIdx]);

  // Chart 1: Combined Monthly Hydro-Thermal Trajectory
  const hydroThermalChartData = useMemo<Plotly.Data[]>(() => {
    if (scaleMode === 'kerala_panchayat' && effectivePrimaryPanchayat) {
      return [
        {
          type: 'bar',
          name: `${effectivePrimaryPanchayat.name} Rainfall (mm)`,
          x: xLabels,
          y: monthIdx.map((i) => effectivePrimaryPanchayat.monthlyRain[i] ?? 0),
          marker: {
            color: 'rgba(56, 189, 248, 0.75)',
            line: { color: '#38BDF8', width: 1 },
          },
          hovertemplate: '%{x}: <b>%{y:.1f} mm</b><extra></extra>',
        },
        {
          type: 'scatter',
          mode: 'lines+markers',
          name: `${effectivePrimaryPanchayat.name} Mean Temp (°C)`,
          x: xLabels,
          y: monthIdx.map((i) => effectivePrimaryPanchayat.monthlyTmean[i] ?? 0),
          yaxis: 'y2',
          line: { color: '#2DD4BF', width: 2.4, shape: 'spline' },
          marker: { color: '#2DD4BF', size: 6 },
          hovertemplate: '%{x}: <b>%{y:.2f} °C</b><extra></extra>',
        },
      ];
    }

    const traces: Plotly.Data[] = [
      {
        type: 'bar',
        name: `${natScopeLabel} Mean Rainfall (mm)`,
        x: xLabels,
        y: natMonthlyStats.meanRain,
        marker: {
          color: 'rgba(56, 189, 248, 0.75)',
          line: { color: '#38BDF8', width: 1 },
        },
        hovertemplate: '%{x}: <b>%{y:.1f} mm</b><extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: `${natScopeLabel} Mean Temp (°C)`,
        x: xLabels,
        y: natMonthlyStats.meanTemp,
        yaxis: 'y2',
        line: { color: '#2DD4BF', width: 2.4, shape: 'spline' },
        marker: { color: '#2DD4BF', size: 6 },
        hovertemplate: '%{x}: <b>%{y:.2f} °C</b><extra></extra>',
      },
    ];

    if (!activeDistrictRecord && stateRecordsAll.length > 1) {
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Max / Min Temp Range',
        x: xLabels,
        y: natMonthlyStats.maxTemp,
        yaxis: 'y2',
        line: { color: 'rgba(244, 63, 94, 0.65)', width: 1.5, dash: 'dot' },
        hoverinfo: 'skip',
      });
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Coolest District Temp',
        x: xLabels,
        y: natMonthlyStats.minTemp,
        yaxis: 'y2',
        line: { color: 'rgba(56, 189, 248, 0.65)', width: 1.5, dash: 'dot' },
        hoverinfo: 'skip',
        showlegend: false,
      });
    }

    return traces;
  }, [
    scaleMode,
    effectivePrimaryPanchayat,
    natScopeLabel,
    xLabels,
    natMonthlyStats,
    activeDistrictRecord,
    stateRecordsAll.length,
    monthIdx,
  ]);

  // Chart 2: Seasonal Monsoon Capture by Climate Regime
  const regimeSeasonalData = useMemo<Plotly.Data[]>(() => {
    if (scaleMode === 'kerala_panchayat') {
      return [
        {
          type: 'bar',
          name: 'SW Monsoon (Jun–Sep)',
          x: analytics.clusters.map((c) => c.name),
          y: analytics.clusters.map((c) => c.avgSwMonsoonMm ?? 0),
          marker: { color: '#38BDF8' },
        },
        {
          type: 'bar',
          name: 'NE Monsoon (Oct–Dec)',
          x: analytics.clusters.map((c) => c.name),
          y: analytics.clusters.map((c) => c.avgNeMonsoonMm ?? 0),
          marker: { color: '#2DD4BF' },
        },
      ];
    }

    if (!yearlyClimate) return [];
    const byCluster = new Map<
      number,
      { name: string; sw: number[]; ne: number[]; dry: number[] }
    >();

    for (const c of yearlyClimate.clusters) {
      byCluster.set(c.id, { name: c.name, sw: [], ne: [], dry: [] });
    }

    for (const r of stateRecordsAll) {
      if (r.clusterId !== null && byCluster.has(r.clusterId)) {
        const e = byCluster.get(r.clusterId)!;
        e.sw.push(r.swMonsoonMm ?? 0);
        e.ne.push(r.neMonsoonMm ?? 0);
        e.dry.push(r.dryRainMm ?? 0);
      }
    }

    const active = Array.from(byCluster.values()).filter((e) => e.sw.length > 0);
    const mean = (arr: number[]) =>
      arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

    return [
      {
        type: 'bar',
        name: 'Southwest Monsoon (Jun–Sep)',
        x: active.map((e) => e.name),
        y: active.map((e) => mean(e.sw)),
        marker: { color: '#38BDF8' },
      },
      {
        type: 'bar',
        name: 'Northeast Monsoon (Oct–Dec)',
        x: active.map((e) => e.name),
        y: active.map((e) => mean(e.ne)),
        marker: { color: '#2DD4BF' },
      },
      {
        type: 'bar',
        name: 'Pre-Monsoon & Dry (Jan–May)',
        x: active.map((e) => e.name),
        y: active.map((e) => mean(e.dry)),
        marker: { color: '#F59E0B' },
      },
    ];
  }, [scaleMode, analytics.clusters, yearlyClimate, stateRecordsAll]);

  // Chart 3: Direct Regional Comparison
  const comparisonData = useMemo<Plotly.Data[]>(() => {
    if (scaleMode === 'kerala_panchayat') {
      if (!effectivePrimaryPanchayat || !compareTargetPanchayat) return [];
      return [
        {
          type: 'bar',
          name: `${effectivePrimaryPanchayat.name} Rainfall (mm)`,
          x: xLabels,
          y: monthIdx.map((i) => effectivePrimaryPanchayat.monthlyRain[i] ?? 0),
          marker: { color: 'rgba(45, 212, 191, 0.75)' },
        },
        {
          type: 'bar',
          name: `${compareTargetPanchayat.name} Rainfall (mm)`,
          x: xLabels,
          y: monthIdx.map((i) => compareTargetPanchayat.monthlyRain[i] ?? 0),
          marker: { color: 'rgba(56, 189, 248, 0.75)' },
        },
      ];
    }

    if (!yearlyClimate) return [];

    let compTargetRecord: DistrictClimateRecord | null = null;
    let compTargetStateSummary = null;

    if (selectedState === 'ALL') {
      const stateKey = compareStateName || 'Kerala';
      compTargetStateSummary = yearlyClimate.states[stateKey] ?? null;
    } else {
      compTargetRecord =
        stateRecordsAll.find((d) => d.uid === compareDistrictUid) ??
        stateRecordsAll.find((d) => d.uid !== activeDistrictRecord?.uid) ??
        null;
    }

    const baselineRain = natMonthlyStats.meanRain;
    const targetRain = compTargetRecord
      ? monthIdx.map((m) => compTargetRecord?.monthlyRain?.[m] ?? 0)
      : compTargetStateSummary
        ? monthIdx.map((m) => compTargetStateSummary?.monthlyRain?.[m] ?? 0)
        : [];

    const targetLabel =
      compTargetRecord?.name ??
      (selectedState === 'ALL' ? (compareStateName || 'Kerala') : 'Comparison Area');

    return [
      {
        type: 'bar',
        name: `${natScopeLabel} (mm)`,
        x: xLabels,
        y: baselineRain,
        marker: { color: 'rgba(45, 212, 191, 0.75)' },
      },
      {
        type: 'bar',
        name: `${targetLabel} (mm)`,
        x: xLabels,
        y: targetRain,
        marker: { color: 'rgba(56, 189, 248, 0.75)' },
      },
    ];
  }, [
    scaleMode,
    effectivePrimaryPanchayat,
    compareTargetPanchayat,
    xLabels,
    monthIdx,
    yearlyClimate,
    selectedState,
    compareStateName,
    stateRecordsAll,
    compareDistrictUid,
    activeDistrictRecord,
    natMonthlyStats.meanRain,
    natScopeLabel,
  ]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4 lg:p-6">
      {/* Top Context & Season Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-teal-400 shrink-0" />
            <span className="font-semibold text-slate-100 text-sm">
              {natScopeLabel}
            </span>
          </div>

          <span className="text-slate-600">·</span>

          <Badge variant={dataMode === 'forecast' ? 'demo' : dataMode === 'current' ? 'sky' : 'verified'}>
            {dataMode === 'current'
              ? 'Current Conditions (2026 YTD · to Nov 25)'
              : dataMode === 'forecast'
                ? 'NWP Forecast Window'
                : `Historical Reanalysis · ${selectedYear === '2020-2025' ? '2020–2025 Baseline' : selectedYear}`}
          </Badge>
        </div>

        {/* Season Selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Temporal Filter:</span>
          <select
            aria-label="Season filter"
            value={season}
            onChange={(e) => setSeason(e.target.value as SeasonFilter)}
            className="h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60"
          >
            {(Object.keys(SEASON_LABELS) as SeasonFilter[]).map((key) => (
              <option key={key} value={key}>
                {SEASON_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chart 1: Monthly Climate Cycle (Precipitation & Temperature Spread) */}
      <PanelCard
        title={`Monthly Climate Profile (${selectedYear}) — ${natScopeLabel}`}
        subtitle={`Precipitation (mm) and surface temperature (°C) trajectory across ${SEASON_LABELS[season]}`}
        status={scaleMode === 'kerala_panchayat' ? geojsonStatus : dataStatus}
        onRetry={scaleMode === 'kerala_panchayat' ? onRetryGeojson : onRetryAll}
        headerRight={<Badge variant="sky">Precipitation & Thermal</Badge>}
      >
        <PlotlyChart
          data={hydroThermalChartData}
          layout={{
            margin: { l: 52, r: 52, t: 14, b: 36 },
            legend: {
              orientation: 'h',
              x: 0,
              y: 1.15,
              font: { size: 10.5, color: '#94A3B8' },
            },
            xaxis: {
              gridcolor: 'rgba(148,163,184,0.08)',
              tickfont: { size: 10.5, color: '#94A3B8' },
            },
            yaxis: {
              title: { text: 'Monthly Rainfall (mm)', font: { size: 10.5, color: '#38BDF8' } },
              gridcolor: 'rgba(148,163,184,0.08)',
              tickfont: { size: 10, color: '#38BDF8' },
            },
            yaxis2: {
              title: { text: 'Mean Temperature (°C)', font: { size: 10.5, color: '#2DD4BF' } },
              tickfont: { size: 10, color: '#2DD4BF' },
              overlaying: 'y',
              side: 'right',
              showgrid: false,
            },
          }}
          height={290}
        />
        <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-slate-400 leading-relaxed">
          <strong className="text-slate-200">Analytical Explanation:</strong> In {selectedYear}, peak monthly rainfall in {natScopeLabel} occurs in <strong>{natMonthlyStats.peakMonth}</strong> ({natMonthlyStats.peakVal.toFixed(1)} mm mean). Surface temperatures fluctuate alongside monsoonal cloud cover, defining the local crop growing degree days.
        </div>
      </PanelCard>

      {/* Grid: Chart 2 (Regimes Climatology) & Chart 3 (Regional Comparison) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 2: Climatological Comparison of Microclimate Groups */}
        <PanelCard
          title={`Seasonal Monsoon Split by Climate Regime (${selectedYear})`}
          subtitle={`Precipitation distribution across Southwest, Northeast, and Pre-Monsoon windows`}
          status={scaleMode === 'kerala_panchayat' ? geojsonStatus : dataStatus}
          onRetry={scaleMode === 'kerala_panchayat' ? onRetryGeojson : onRetryAll}
          headerRight={<Badge variant="teal">Regime Differences</Badge>}
        >
          <PlotlyChart
            data={regimeSeasonalData}
            layout={{
              barmode: 'group',
              margin: { l: 48, r: 16, t: 14, b: 64 },
              legend: {
                orientation: 'h',
                x: 0,
                y: 1.16,
                font: { size: 10, color: '#94A3B8' },
              },
              xaxis: {
                tickangle: -15,
                tickfont: { size: 9.5, color: '#94A3B8' },
              },
              yaxis: {
                title: { text: 'Rainfall (mm)', font: { size: 10.5, color: '#38BDF8' } },
                gridcolor: 'rgba(148,163,184,0.08)',
                tickfont: { size: 10, color: '#94A3B8' },
              },
            }}
            height={265}
          />
          <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-slate-400 leading-relaxed">
            <strong className="text-slate-200">Analytical Explanation:</strong> Highlights the seasonal monsoon partition distinguishing each microclimate regime. Regimes with high SW monsoon demand early-season drainage, while NE-bimodal regimes offer a secondary cropping window.
          </div>
        </PanelCard>

        {/* Chart 3: Direct Regional Comparison */}
        <PanelCard
          title={`Direct Climate Comparison (${selectedYear})`}
          subtitle="Compare monthly precipitation between two geographic areas"
          status={scaleMode === 'kerala_panchayat' ? geojsonStatus : dataStatus}
          onRetry={scaleMode === 'kerala_panchayat' ? onRetryGeojson : onRetryAll}
          headerRight={
            <div className="flex items-center gap-1.5">
              <GitCompare className="h-3.5 w-3.5 text-teal-400" />
              {scaleMode === 'kerala_panchayat' ? (
                <select
                  aria-label="Compare target panchayat"
                  value={comparePanchayatId}
                  onChange={(e) => setComparePanchayatId(e.target.value)}
                  className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-[11px] text-slate-200 outline-none"
                >
                  {geojson?.features.slice(0, 30).map((f) => (
                    <option key={f.properties.id} value={f.properties.id}>
                      {f.properties.name}
                    </option>
                  ))}
                </select>
              ) : selectedState === 'ALL' ? (
                <select
                  aria-label="Compare state"
                  value={compareStateName || 'Kerala'}
                  onChange={(e) => setCompareStateName(e.target.value)}
                  className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-[11px] text-slate-200 outline-none"
                >
                  {Object.keys(yearlyClimate?.states ?? {}).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label="Compare district"
                  value={compareDistrictUid}
                  onChange={(e) => setCompareDistrictUid(e.target.value)}
                  className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-[11px] text-slate-200 outline-none"
                >
                  {stateRecordsAll.map((d) => (
                    <option key={d.uid} value={d.uid}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          }
        >
          <PlotlyChart
            data={comparisonData}
            layout={{
              barmode: 'group',
              margin: { l: 48, r: 16, t: 14, b: 36 },
              legend: {
                orientation: 'h',
                x: 0,
                y: 1.15,
                font: { size: 10, color: '#94A3B8' },
              },
              xaxis: {
                gridcolor: 'rgba(148,163,184,0.08)',
                tickfont: { size: 10, color: '#94A3B8' },
              },
              yaxis: {
                title: { text: 'Monthly Rainfall (mm)', font: { size: 10.5, color: '#38BDF8' } },
                gridcolor: 'rgba(148,163,184,0.08)',
                tickfont: { size: 10, color: '#94A3B8' },
              },
            }}
            height={265}
          />
          <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-slate-400 leading-relaxed">
            <strong className="text-slate-200">Analytical Explanation:</strong> Directly demonstrates local divergence in precipitation timing between the two areas, confirming that uniform district-wide policies fail to reflect micro-meteorological realities.
          </div>
        </PanelCard>
      </div>
    </div>
  );
};
