import React, { useMemo } from 'react';
import { PlotlyChart } from '../ui/PlotlyChart';
import {
  DataProvenanceMode,
  MonthlyMetric,
  PanchayatFeature,
  PanchayatProperties,
  SeasonFilter,
} from '../../types/climate';
import { MONTH_NAMES, SEASON_MONTH_INDICES } from '../../services/climateService';

interface SingleMetricTrendChartProps {
  metric: 'rainfall' | 'temperature' | 'humidity';
  monthlyOverall: MonthlyMetric[];
  filteredFeatures: PanchayatFeature[];
  selectedDistrict: string;
  selectedBlock: string;
  selectedPanchayat: PanchayatProperties | null;
  season: SeasonFilter;
  provenanceMode: DataProvenanceMode;
  isClusterFiltered?: boolean;
  height?: number;
}

export const SingleMetricTrendChart: React.FC<SingleMetricTrendChartProps> = ({
  metric,
  monthlyOverall,
  filteredFeatures,
  selectedDistrict,
  selectedBlock,
  selectedPanchayat,
  season,
  provenanceMode,
  isClusterFiltered = false,
  height = 255,
}) => {
  const rainFactor = provenanceMode === 'demo' ? 1.12 : 1.0;
  const tempOffset = provenanceMode === 'demo' ? 1.5 : 0.0;
  const monthIdx = SEASON_MONTH_INDICES[season];
  const xLabels = monthIdx.map((i) => MONTH_NAMES[i]);

  const { series, p10Series, p90Series, scopeLabel } = useMemo(() => {
    const isScoped =
      (selectedDistrict !== 'ALL' ||
        selectedBlock !== 'ALL' ||
        isClusterFiltered) &&
      filteredFeatures.length > 0;

    if (isScoped) {
      const n = filteredFeatures.length;
      const meanArr: number[] = [];
      const minArr: number[] = [];
      const maxArr: number[] = [];

      for (const m of monthIdx) {
        const vals = filteredFeatures.map((f) => {
          if (metric === 'rainfall')
            return f.properties.monthlyRain[m] * rainFactor;
          if (metric === 'temperature')
            return f.properties.monthlyTmean[m] + tempOffset;
          return f.properties.monthlyRh[m];
        });
        const avg = vals.reduce((a, b) => a + b, 0) / n;
        meanArr.push(Number(avg.toFixed(2)));
        minArr.push(Number(Math.min(...vals).toFixed(2)));
        maxArr.push(Number(Math.max(...vals).toFixed(2)));
      }

      const label =
        selectedBlock !== 'ALL'
          ? selectedBlock
          : selectedDistrict !== 'ALL'
            ? `${selectedDistrict} Mean`
            : 'Filtered Cluster Mean';
      return {
        series: meanArr,
        p10Series: minArr,
        p90Series: maxArr,
        scopeLabel: label,
      };
    }

    const meanArr = monthIdx.map((m) => {
      const row = monthlyOverall[m];
      if (metric === 'rainfall')
        return Number((row.avgRainfallMm * rainFactor).toFixed(1));
      if (metric === 'temperature')
        return Number((row.avgTempC + tempOffset).toFixed(2));
      return Number(row.avgHumidityPct.toFixed(1));
    });

    const lowArr = monthIdx.map((m) => {
      const row = monthlyOverall[m];
      if (metric === 'rainfall')
        return Number((row.p10RainfallMm * rainFactor).toFixed(1));
      if (metric === 'temperature')
        return Number((row.minRegionTempC + tempOffset).toFixed(2));
      return Number(Math.max(50, row.avgHumidityPct - 6).toFixed(1));
    });

    const highArr = monthIdx.map((m) => {
      const row = monthlyOverall[m];
      if (metric === 'rainfall')
        return Number((row.p90RainfallMm * rainFactor).toFixed(1));
      if (metric === 'temperature')
        return Number((row.maxRegionTempC + tempOffset).toFixed(2));
      return Number(Math.min(98, row.avgHumidityPct + 5).toFixed(1));
    });

    return {
      series: meanArr,
      p10Series: lowArr,
      p90Series: highArr,
      scopeLabel: 'Regional Mean',
    };
  }, [
    monthlyOverall,
    filteredFeatures,
    selectedDistrict,
    selectedBlock,
    monthIdx,
    metric,
    rainFactor,
    tempOffset,
  ]);

  const data = useMemo<Plotly.Data[]>(() => {
    const unit =
      metric === 'rainfall' ? 'mm' : metric === 'temperature' ? '°C' : '%';
    const primaryColor =
      metric === 'rainfall'
        ? '#38BDF8'
        : metric === 'temperature'
          ? '#2DD4BF'
          : '#818CF8';

    const traces: Plotly.Data[] = [];

    if (metric === 'rainfall') {
      traces.push({
        type: 'bar',
        name: `${scopeLabel}`,
        x: xLabels,
        y: series,
        marker: {
          color: 'rgba(56, 189, 248, 0.72)',
          line: { color: '#38BDF8', width: 1 },
        },
        hovertemplate: `%{x}: <b>%{y:.1f} ${unit}</b><extra>${scopeLabel}</extra>`,
      });
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Upper Envelope (P90/Max)',
        x: xLabels,
        y: p90Series,
        line: { color: 'rgba(148, 163, 184, 0.55)', width: 1.4, dash: 'dash' },
        hovertemplate: `%{x}: <b>%{y:.1f} ${unit}</b><extra>Upper</extra>`,
      });
    } else {
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Regional Range',
        x: [...xLabels, ...[...xLabels].reverse()],
        y: [...p90Series, ...[...p10Series].reverse()],
        fill: 'toself',
        fillcolor:
          metric === 'temperature'
            ? 'rgba(45, 212, 191, 0.10)'
            : 'rgba(129, 140, 248, 0.12)',
        line: { color: 'transparent' },
        hoverinfo: 'skip',
        showlegend: false,
      });
      traces.push({
        type: 'scatter',
        mode: 'lines+markers',
        name: scopeLabel,
        x: xLabels,
        y: series,
        line: { color: primaryColor, width: 2.3, shape: 'spline' },
        marker: { color: primaryColor, size: 5 },
        hovertemplate: `%{x}: <b>%{y:.2f} ${unit}</b><extra>${scopeLabel}</extra>`,
      });
    }

    if (selectedPanchayat) {
      const pVals = monthIdx.map((m) => {
        if (metric === 'rainfall')
          return Number((selectedPanchayat.monthlyRain[m] * rainFactor).toFixed(1));
        if (metric === 'temperature')
          return Number((selectedPanchayat.monthlyTmean[m] + tempOffset).toFixed(2));
        return Number(selectedPanchayat.monthlyRh[m].toFixed(1));
      });
      traces.push({
        type: 'scatter',
        mode: 'lines+markers',
        name: selectedPanchayat.name,
        x: xLabels,
        y: pVals,
        line: { color: '#F59E0B', width: 2, dash: 'dot' },
        marker: { color: '#F59E0B', size: 4 },
        hovertemplate: `%{x}: <b>%{y:.1f} ${unit}</b><extra>${selectedPanchayat.name}</extra>`,
      });
    }

    return traces;
  }, [
    metric,
    scopeLabel,
    xLabels,
    series,
    p10Series,
    p90Series,
    selectedPanchayat,
    monthIdx,
    rainFactor,
    tempOffset,
  ]);

  const yAxisTitle =
    metric === 'rainfall'
      ? 'Rainfall (mm)'
      : metric === 'temperature'
        ? 'Mean Temp (°C)'
        : 'Rel. Humidity (%)';

  const layout = useMemo<Partial<Plotly.Layout>>(
    () => ({
      margin: { l: 50, r: 16, t: 10, b: 36 },
      legend: {
        orientation: 'h',
        x: 0,
        y: 1.15,
        font: { size: 10.5, color: '#94A3B8' },
      },
      xaxis: {
        gridcolor: 'rgba(148, 163, 184, 0.08)',
        tickfont: { size: 10.5, color: '#94A3B8' },
        zeroline: false,
      },
      yaxis: {
        title: { text: yAxisTitle, font: { size: 10.5, color: '#94A3B8' } },
        gridcolor: 'rgba(148, 163, 184, 0.08)',
        tickfont: { size: 10.5, color: '#94A3B8' },
        zeroline: false,
      },
    }),
    [yAxisTitle]
  );

  return <PlotlyChart data={data} layout={layout} height={height} />;
};
