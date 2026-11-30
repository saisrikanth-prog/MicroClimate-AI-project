import React from 'react';
import {
  CloudRain,
  Compass,
  Droplets,
  Globe2,
  Layers,
  MapPin,
  Thermometer,
  Zap,
} from 'lucide-react';
import {
  DataProvenanceMode,
  IndiaStateProperties,
  NationalClimateDataset,
} from '../../types/climate';
import { Badge } from '../ui/Badge';

interface NationalStateInspectorProps {
  nationalAnalytics: NationalClimateDataset;
  selectedStateFeature: IndiaStateProperties | null;
  provenanceMode: DataProvenanceMode;
  onResetToIndia: () => void;
}

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export const NationalStateInspector: React.FC<NationalStateInspectorProps> = ({
  nationalAnalytics,
  selectedStateFeature,
  provenanceMode,
  onResetToIndia,
}) => {
  const rainFactor = provenanceMode === 'demo' ? 1.12 : 1.0;
  const tempOffset = provenanceMode === 'demo' ? 1.5 : 0.0;

  if (!selectedStateFeature) {
    const monthlyMax = Math.max(
      ...nationalAnalytics.monthlyNational.map(
        (m) => m.avgRainfallMm * rainFactor
      ),
      1
    );

    return (
      <div className="flex h-full flex-col justify-between p-4 space-y-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-teal-400">
                <Globe2 className="h-3.5 w-3.5" />
                <span>NATIONAL LEVEL · ALL INDIA</span>
              </div>
              <h3 className="mt-0.5 text-base font-semibold text-slate-50">
                Republic of India
              </h3>
              <p className="text-[11px] text-slate-400">
                Click any State or Union Territory on the map to inspect
                state-level climate metrics
              </p>
            </div>
            <Badge variant={provenanceMode === 'demo' ? 'demo' : 'verified'}>
              {provenanceMode === 'demo' ? 'Demo' : 'ERA5'}
            </Badge>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
              <div className="text-[10.5px] text-slate-400">States &amp; UTs</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {nationalAnalytics.kpis.totalStatesAndUTs}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                {nationalAnalytics.kpis.statesCount} States ·{' '}
                {nationalAnalytics.kpis.unionTerritoriesCount} UTs
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
              <div className="text-[10.5px] text-slate-400">
                Mapped Districts
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {nationalAnalytics.kpis.totalDistricts}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                Phase 2 drill-down ready
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
              <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                <CloudRain className="h-3 w-3 text-sky-400" />
                <span>National Avg Rain</span>
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-sky-300 tabular-nums">
                {(nationalAnalytics.kpis.avgRainfallMm * rainFactor).toFixed(1)}{' '}
                <span className="text-[10px] font-normal text-slate-400">
                  mm
                </span>
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
              <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                <Thermometer className="h-3 w-3 text-teal-400" />
                <span>National Avg Temp</span>
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-teal-300 tabular-nums">
                {(nationalAnalytics.kpis.avgTempC + tempOffset).toFixed(2)}{' '}
                <span className="text-[10px] font-normal text-slate-400">
                  °C
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Climate Zone Breakdown */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-teal-400" />
              National Climate Regimes
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {nationalAnalytics.kpis.discoveredClusters} groups
            </span>
          </div>
          <div className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            {nationalAnalytics.clusters.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between text-[11px]"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="truncate text-slate-200">{c.name}</span>
                </span>
                <span className="font-mono text-[10.5px] text-slate-400 tabular-nums shrink-0">
                  {c.count} ({c.sharePct}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly National Rain Sparkbar */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span>National Mean Monthly Rainfall (2025)</span>
            <span className="font-mono text-[10px] text-slate-500">mm</span>
          </div>
          <div className="flex h-16 items-end gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 pt-2 pb-1.5">
            {nationalAnalytics.monthlyNational.map((m, idx) => {
              const val = m.avgRainfallMm * rainFactor;
              const pct = Math.max(6, Math.round((val / monthlyMax) * 100));
              return (
                <div
                  key={m.month}
                  className="flex flex-1 flex-col items-center justify-end gap-1 h-full"
                  title={`${m.month}: ${val.toFixed(1)} mm`}
                >
                  <div
                    className="w-full rounded-t-xs bg-sky-400/80 hover:bg-teal-400 transition-colors"
                    style={{ height: `${pct}%` }}
                  />
                  <span className="font-mono text-[9px] text-slate-500">
                    {MONTHS[idx]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-2.5 text-[10.5px] text-slate-500 leading-relaxed">
          <strong className="text-slate-300">Data Coverage:</strong> All 36
          States &amp; UTs via Open-Meteo ERA5 reanalysis at representative
          state centroids. Sub-state Panchayat boundaries currently available
          for Kerala (941 Grama Panchayats) in Phase 2 drill-down.
        </div>
      </div>
    );
  }

  // Selected State / UT Profile
  const annualRain = (selectedStateFeature.annualRainfallMm ?? 0) * rainFactor;
  const swRain = (selectedStateFeature.swMonsoonMm ?? 0) * rainFactor;
  const neRain = (selectedStateFeature.neMonsoonMm ?? 0) * rainFactor;
  const meanTemp = (selectedStateFeature.meanTempC ?? 0) + tempOffset;
  const minTemp = (selectedStateFeature.minTempC ?? 0) + tempOffset;
  const maxTemp = (selectedStateFeature.maxTempC ?? 0) + tempOffset;
  const monthlyRainArr = selectedStateFeature.monthlyRain ?? [];
  const monthlyMax = Math.max(
    ...monthlyRainArr.map((r) => (r ?? 0) * rainFactor),
    1
  );

  return (
    <div className="flex h-full flex-col justify-between p-4 space-y-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px]">
              <span className="font-mono font-medium text-teal-400">
                CODE {selectedStateFeature.id}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">
                {selectedStateFeature.type}
              </span>
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-slate-50 truncate">
              {selectedStateFeature.name}
            </h3>
            <p className="text-[11px] text-slate-400">
              {selectedStateFeature.districtCount} Districts ·{' '}
              {(selectedStateFeature.areaKm2 ?? 0).toLocaleString()} km² approx.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetToIndia}
            className="rounded border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10.5px] font-medium text-slate-200 hover:border-teal-500/40"
          >
            All India
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: selectedStateFeature.clusterColor }}
            />
            <span className="text-xs font-medium text-slate-200 truncate">
              {selectedStateFeature.clusterName}
            </span>
          </div>
          <Badge variant={provenanceMode === 'demo' ? 'demo' : 'verified'}>
            {provenanceMode === 'demo' ? 'Demo' : 'ERA5'}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <CloudRain className="h-3 w-3 text-sky-400" />
            <span>Annual Rainfall</span>
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {annualRain.toFixed(0)}{' '}
            <span className="text-[11px] font-normal text-slate-400">mm</span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
            National Z: {(selectedStateFeature.rainZScore ?? 0) >= 0 ? '+' : ''}
            {(selectedStateFeature.rainZScore ?? 0).toFixed(2)}σ
          </div>
        </div>

        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <Thermometer className="h-3 w-3 text-teal-400" />
            <span>Mean Temp</span>
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {meanTemp.toFixed(2)}{' '}
            <span className="text-[11px] font-normal text-slate-400">°C</span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
            {minTemp.toFixed(1)}° – {maxTemp.toFixed(1)}°C
          </div>
        </div>

        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <Droplets className="h-3 w-3 text-sky-400" />
            <span>Mean Humidity</span>
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {(selectedStateFeature.meanHumidityPct ?? 0).toFixed(1)}%
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
            {selectedStateFeature.rainyDays ?? 0} rainy days/yr
          </div>
        </div>

        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <Zap className="h-3 w-3 text-amber-400" />
            <span>Heavy Rain</span>
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {selectedStateFeature.heavyRainDays ?? 0}{' '}
            <span className="text-[11px] font-normal text-slate-400">
              days
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
            Peak {(selectedStateFeature.maxDailyRainMm ?? 0).toFixed(1)} mm/d
          </div>
        </div>
      </div>

      {/* Monsoon Split */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Seasonal Split (SW vs NE)</span>
          <span className="font-mono text-slate-300 tabular-nums">
            {swRain.toFixed(0)} / {neRain.toFixed(0)} mm
          </span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="bg-sky-400"
            style={{
              width: `${Math.min(100, (swRain / Math.max(annualRain, 1)) * 100)}%`,
            }}
          />
          <div
            className="bg-teal-400"
            style={{
              width: `${Math.min(100, (neRain / Math.max(annualRain, 1)) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* Monthly Rain Sparkbar */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Monthly Rainfall (2025)</span>
          <span className="font-mono text-[10px] text-slate-500">mm</span>
        </div>
        <div className="flex h-16 items-end gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 pt-2 pb-1.5">
          {monthlyRainArr.map((val, idx) => {
            const adj = (val ?? 0) * rainFactor;
            const pct = Math.max(6, Math.round((adj / monthlyMax) * 100));
            return (
              <div
                key={idx}
                className="flex flex-1 flex-col items-center justify-end gap-1 h-full"
                title={`${MONTHS[idx]}: ${adj.toFixed(1)} mm`}
              >
                <div
                  className="w-full rounded-t-xs bg-sky-400/80 hover:bg-teal-400 transition-colors"
                  style={{ height: `${pct}%` }}
                />
                <span className="font-mono text-[9px] text-slate-500">
                  {MONTHS[idx]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Provenance & Drilldown Status */}
      <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-slate-500">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5 text-slate-500" />
            ERA5 Rep. Point
          </span>
          <span className="font-mono tabular-nums text-slate-400">
            {selectedStateFeature.lat.toFixed(2)}°N,{' '}
            {selectedStateFeature.lon.toFixed(2)}°E
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-slate-500" />
            Panchayat Polygons
          </span>
          <span className="text-slate-300">
            {selectedStateFeature.hasPanchayatDrilldown
              ? '941 available (Phase 2)'
              : 'District level (724 India)'}
          </span>
        </div>
      </div>
    </div>
  );
};
