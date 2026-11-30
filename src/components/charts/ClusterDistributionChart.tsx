import React, { useMemo } from 'react';
import { PlotlyChart } from '../ui/PlotlyChart';
import { ClusterProfile, PanchayatFeature } from '../../types/climate';

interface ClusterDistributionChartProps {
  clusters: ClusterProfile[];
  filteredFeatures: PanchayatFeature[];
  selectedDistrict: string;
  selectedBlock?: string;
  activeClusterFilter: number | null;
  onSelectCluster: (clusterId: number | null) => void;
}

export const ClusterDistributionChart: React.FC<
  ClusterDistributionChartProps
> = ({
  clusters,
  filteredFeatures,
  selectedDistrict,
  selectedBlock = 'ALL',
  activeClusterFilter,
  onSelectCluster,
}) => {
  const countsByCluster = useMemo(() => {
    if (selectedDistrict === 'ALL' && selectedBlock === 'ALL') {
      return clusters.map((c) => ({
        ...c,
        visibleCount: c.count,
      }));
    }

    const map = new Map<number, number>();
    for (const f of filteredFeatures) {
      map.set(
        f.properties.clusterId,
        (map.get(f.properties.clusterId) ?? 0) + 1
      );
    }
    return clusters.map((c) => ({
      ...c,
      visibleCount: map.get(c.id) ?? 0,
    }));
  }, [clusters, filteredFeatures, selectedDistrict, selectedBlock]);

  const ordered = useMemo(
    () => [...countsByCluster].sort((a, b) => a.visibleCount - b.visibleCount),
    [countsByCluster]
  );

  const total = useMemo(
    () => Math.max(1, ordered.reduce((sum, c) => sum + c.visibleCount, 0)),
    [ordered]
  );

  const data = useMemo<Plotly.Data[]>(
    () => [
      {
        type: 'bar',
        orientation: 'h',
        y: ordered.map((c) => c.name),
        x: ordered.map((c) => c.visibleCount),
        customdata: ordered.map((c) => ({
          id: c.id,
          rain: c.avgRainfallMm,
          temp: c.avgTempC,
          pct: ((c.visibleCount / total) * 100).toFixed(1),
        })),
        text: ordered.map(
          (c) => `${c.visibleCount} (${((c.visibleCount / total) * 100).toFixed(0)}%)`
        ),
        textposition: 'outside',
        textfont: { size: 10.5, color: '#CBD5E1', family: 'JetBrains Mono' },
        marker: {
          color: ordered.map((c) =>
            activeClusterFilter === null || activeClusterFilter === c.id
              ? c.color
              : 'rgba(100, 116, 139, 0.25)'
          ),
          line: { width: 0 },
        },
        hovertemplate:
          '<b>%{y}</b><br>Panchayats: <b>%{x}</b> (%{customdata.pct}%)<br>' +
          'Zone Avg Rain: %{customdata.rain:.0f} mm · Avg Temp: %{customdata.temp:.1f} °C<extra></extra>',
      },
    ],
    [ordered, total, activeClusterFilter]
  );

  const maxCount = Math.max(...ordered.map((c) => c.visibleCount), 10);

  const layout = useMemo<Partial<Plotly.Layout>>(
    () => ({
      margin: { l: 165, r: 62, t: 10, b: 32 },
      xaxis: {
        title: {
          text: 'Grama Panchayats',
          font: { size: 10.5, color: '#94A3B8' },
        },
        gridcolor: 'rgba(148, 163, 184, 0.08)',
        tickfont: { size: 10.5, color: '#94A3B8' },
        range: [0, maxCount * 1.24],
        zeroline: false,
      },
      yaxis: {
        tickfont: { size: 11, color: '#CBD5E1' },
        automargin: false,
      },
    }),
    [maxCount]
  );

  return (
    <PlotlyChart
      data={data}
      layout={layout}
      height={275}
      onPointClick={(ev) => {
        const pt = ev.points?.[0];
        const cd = pt?.customdata as { id?: number } | undefined;
        if (cd && typeof cd.id === 'number') {
          onSelectCluster(activeClusterFilter === cd.id ? null : cd.id);
        }
      }}
    />
  );
};
