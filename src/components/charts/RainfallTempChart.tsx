import React, { useMemo } from 'react';
import { PlotlyChart } from '../ui/PlotlyChart';
import {
  DataProvenanceMode,
  MonthlyMetric,
  PanchayatFeature,
  PanchayatProperties,
} from '../../types/climate';

interface RainfallTempChartProps {
  monthlyOverall: MonthlyMetric[];
  filteredFeatures: PanchayatFeature[];
  selectedDistrict: string;
  selectedPanchayat: PanchayatProperties | null;
  provenanceMode: DataProvenanceMode;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const RainfallTempChart: React.FC<RainfallTempChartProps> = ({
  monthlyOverall,
  filteredFeatures,
  selectedDistrict,
  selectedPanchayat,
  provenanceMode,
}) => {
  const rainFactor = provenanceMode === 'demo' ? 1.12 : 1.0;
  const tempOffset = provenanceMode === 'demo' ? 1.5 : 0.0;

  const { rainSeries, tempSeries, scopeLabel } = useMemo(() => {
    if (selectedDistrict !== 'ALL' && filteredFeatures.length > 0) {
      const n = filteredFeatures.length;
      const r = Array.from({ length: 12 }, (_, m) => {
        const avg =
          filteredFeatures.reduce(
            (acc, f) => acc + f.properties.monthlyRain[m],
            0
          ) / n;
        return Number((avg * rainFactor).toFixed(1));
      });
      const t = Array.from({ length: 12 }, (_, m) => {
        const avg =
          filteredFeatures.reduce(
            (acc, f) => acc + f.properties.monthlyTmean[m],
            0
          ) / n;
        return Number((avg + tempOffset).toFixed(2));
      });
      return {
        rainSeries: r,
        tempSeries: t,
        scopeLabel: `${selectedDistrict} Mean`,
      };
    }

    return {
      rainSeries: monthlyOverall.map((m) =>
        Number((m.avgRainfallMm * rainFactor).toFixed(1))
      ),
      tempSeries: monthlyOverall.map((m) =>
        Number((m.avgTempC + tempOffset).toFixed(2))
      ),
      scopeLabel: 'Regional Mean',
    };
  }, [
    monthlyOverall,
    filteredFeatures,
    selectedDistrict,
    rainFactor,
    tempOffset,
  ]);

  const data = useMemo<Plotly.Data[]>(() => {
    const traces: Plotly.Data[] = [
      {
        type: 'bar',
        name: `${scopeLabel} Rainfall (mm)`,
        x: MONTHS,
        y: rainSeries,
        marker: {
          color: 'rgba(56, 189, 248, 0.72)',
          line: { color: '#38BDF8', width: 1 },
        },
        yaxis: 'y',
        hovertemplate: '%{x}: <b>%{y:.1f} mm</b><extra>Rainfall</extra>',
      },
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: `${scopeLabel} Temp (°C)`,
        x: MONTHS,
        y: tempSeries,
        line: { color: '#2DD4BF', width: 2.2, shape: 'spline' },
        marker: { color: '#2DD4BF', size: 5 },
        yaxis: 'y2',
        hovertemplate: '%{x}: <b>%{y:.2f} °C</b><extra>Mean Temp</extra>',
      },
    ];

    if (selectedPanchayat) {
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: `${selectedPanchayat.name} Rain`,
        x: MONTHS,
        y: selectedPanchayat.monthlyRain.map((v) =>
          Number((v * rainFactor).toFixed(1))
        ),
        line: { color: '#F59E0B', width: 1.8, dash: 'dot' },
        yaxis: 'y',
        hovertemplate: `%{x}: <b>%{y:.1f} mm</b><extra>${selectedPanchayat.name}</extra>`,
      });
    }

    return traces;
  }, [rainSeries, tempSeries, scopeLabel, selectedPanchayat, rainFactor]);

  const layout = useMemo<Partial<Plotly.Layout>>(
    () => ({
      margin: { l: 48, r: 46, t: 12, b: 44 },
      barmode: 'overlay',
      legend: {
        orientation: 'h',
        x: 0,
        y: 1.12,
        font: { size: 10.5, color: '#94A3B8' },
      },
      xaxis: {
        gridcolor: 'rgba(148, 163, 184, 0.08)',
        tickfont: { size: 10.5, color: '#94A3B8' },
        zeroline: false,
      },
      yaxis: {
        title: { text: 'Rainfall (mm)', font: { size: 10.5, color: '#38BDF8' } },
        gridcolor: 'rgba(148, 163, 184, 0.08)',
        tickfont: { size: 10.5, color: '#94A3B8' },
        zeroline: false,
      },
      yaxis2: {
        title: { text: 'Temp (°C)', font: { size: 10.5, color: '#2DD4BF' } },
        overlaying: 'y',
        side: 'right',
        showgrid: false,
        tickfont: { size: 10.5, color: '#94A3B8' },
        range: [
          Math.floor(Math.min(...tempSeries) - 3),
          Math.ceil(Math.max(...tempSeries) + 2),
        ],
      },
    }),
    [tempSeries]
  );

  return <PlotlyChart data={data} layout={layout} height={275} />;
};
