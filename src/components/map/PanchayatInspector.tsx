import React from 'react';
import {
  CloudRain,
  Compass,
  Droplets,
  MapPin,
  Thermometer,
  Zap,
} from 'lucide-react';
import { DataProvenanceMode, PanchayatProperties } from '../../types/climate';
import { Badge } from '../ui/Badge';

interface PanchayatInspectorProps {
  panchayat: PanchayatProperties | null;
  provenanceMode: DataProvenanceMode;
}

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export const PanchayatInspector: React.FC<PanchayatInspectorProps> = ({
  panchayat,
  provenanceMode,
}) => {
  if (!panchayat) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-slate-900/80 text-teal-400">
          <MapPin className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-medium text-slate-200">
          Select a Grama Panchayat
        </h3>
        <p className="mt-1 max-w-xs text-xs text-slate-400 leading-relaxed">
          Click any boundary polygon on the map or choose an anomaly alert to inspect
          local hydro-thermal telemetry and cluster assignment.
        </p>
      </div>
    );
  }

  const rainFactor = provenanceMode === 'demo' ? 1.12 : 1.0;
  const tempOffset = provenanceMode === 'demo' ? 1.5 : 0.0;

  const annualRain = panchayat.annualRainfallMm * rainFactor;
  const swRain = panchayat.swMonsoonMm * rainFactor;
  const neRain = panchayat.neMonsoonMm * rainFactor;
  const meanTemp = panchayat.meanTempC + tempOffset;
  const maxTemp = panchayat.maxTempC + tempOffset;
  const minTemp = panchayat.minTempC + tempOffset;

  const monthlyMaxRain = Math.max(...panchayat.monthlyRain.map((r) => r * rainFactor), 1);

  return (
    <div className="flex h-full flex-col justify-between p-4 space-y-4">
      {/* Header Identity */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-medium text-teal-400">
                {panchayat.id}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-[11px] text-slate-400 truncate">
                {panchayat.district}
              </span>
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-slate-50 truncate">
              {panchayat.name}
            </h3>
            {panchayat.block && (
              <p className="text-[11px] text-slate-400 truncate">
                {panchayat.block}
              </p>
            )}
          </div>
          <Badge variant={provenanceMode === 'demo' ? 'demo' : 'verified'}>
            {provenanceMode === 'demo' ? 'Demo' : 'ERA5'}
          </Badge>
        </div>

        {/* Cluster Tag */}
        <div className="mt-3 flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: panchayat.clusterColor }}
            />
            <span className="text-xs font-medium text-slate-200 truncate">
              {panchayat.clusterName}
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
            {panchayat.areaKm2.toFixed(1)} km²
          </span>
        </div>
      </div>

      {/* Primary Telemetry Metrics */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <CloudRain className="h-3 w-3 text-sky-400" />
            <span>Annual Rainfall</span>
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {annualRain.toFixed(0)} <span className="text-[11px] font-normal text-slate-400">mm</span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
            Z-score: {panchayat.rainZScore >= 0 ? '+' : ''}
            {panchayat.rainZScore.toFixed(2)}σ
          </div>
        </div>

        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <Thermometer className="h-3 w-3 text-teal-400" />
            <span>Mean Temp</span>
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {meanTemp.toFixed(2)} <span className="text-[11px] font-normal text-slate-400">°C</span>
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
            {panchayat.meanHumidityPct.toFixed(1)}
            <span className="text-[11px] font-normal text-slate-400">%</span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
            {panchayat.rainyDays} rainy days/yr
          </div>
        </div>

        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <Zap className="h-3 w-3 text-amber-400" />
            <span>Extreme Rain</span>
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {panchayat.heavyRainDays}{' '}
            <span className="text-[11px] font-normal text-slate-400">days ≥64.5mm</span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
            Peak {panchayat.maxDailyRainMm.toFixed(1)} mm/d
          </div>
        </div>
      </div>

      {/* Seasonal Monsoon Split */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Monsoon Split (SW vs NE)</span>
          <span className="font-mono text-slate-300 tabular-nums">
            {swRain.toFixed(0)} / {neRain.toFixed(0)} mm
          </span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="bg-sky-400 transition-all duration-200"
            style={{ width: `${Math.min(100, (swRain / Math.max(annualRain, 1)) * 100)}%` }}
            title={`SW Monsoon (Jun–Sep): ${swRain.toFixed(0)} mm`}
          />
          <div
            className="bg-teal-400 transition-all duration-200"
            style={{ width: `${Math.min(100, (neRain / Math.max(annualRain, 1)) * 100)}%` }}
            title={`NE Monsoon (Oct–Dec): ${neRain.toFixed(0)} mm`}
          />
        </div>
      </div>

      {/* Mini Monthly Rainfall Sparkbar */}
      <div>
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Monthly Rainfall Profile (Jan–Dec)</span>
          <span className="font-mono text-[10px] text-slate-500">mm</span>
        </div>
        <div className="flex h-16 items-end gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 pt-2 pb-1.5">
          {panchayat.monthlyRain.map((val, idx) => {
            const adj = val * rainFactor;
            const pct = Math.max(6, Math.round((adj / monthlyMaxRain) * 100));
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

      {/* Centroid Coordinates & ERA5 Grid Resolution Attribution */}
      <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-slate-500">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5 text-slate-500" />
            Polygon Centroid
          </span>
          <span className="font-mono tabular-nums text-slate-400">
            {panchayat.lat.toFixed(4)}°N, {panchayat.lon.toFixed(4)}°E
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Mapped ERA5 Grid (0.28°)</span>
          <span className="font-mono tabular-nums text-slate-400">
            {panchayat.era5GridCell ?? '0.28° Reanalysis Cell'}
          </span>
        </div>
        <p className="text-[10px] text-slate-500 leading-snug pt-0.5">
          Reanalysis grid estimates (~31 km cell) mapped to centroid; not direct
          panchayat ground-station observations.
        </p>
      </div>
    </div>
  );
};
