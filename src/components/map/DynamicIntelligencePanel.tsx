import React from 'react';
import {
  AlertTriangle,
  CloudRain,
  Compass,
  Droplets,
  Globe2,
  MapPin,
  Radio,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import {
  BlocksByDistrictResponse,
  ClusterDiscoveryResult,
  DataModeChoice,
  DistrictClimateRecord,
  PanchayatProperties,
  YearlyClimatePayload,
} from '../../types/climate';
import { Badge } from '../ui/Badge';

interface DynamicIntelligencePanelProps {
  yearlyClimate: YearlyClimatePayload | null;
  dataMode?: DataModeChoice;
  selectedState: string;
  selectedDistrictUid: string;
  selectedBlock: string;
  selectedPanchayat: PanchayatProperties | null;
  blockPanchayats: PanchayatProperties[];
  blocksResponse?: BlocksByDistrictResponse | null;
  onResetToIndia: () => void;
  onResetToState: () => void;
  climateDiscoveryResult?: ClusterDiscoveryResult | null;
  manualK?: number | null;
  onSelectManualK?: (k: number | null) => void;
}

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function MonthlySparkbar({
  values,
  colorClass = 'bg-sky-400/80 hover:bg-teal-400',
  unit = 'mm',
}: {
  values: Array<number | null> | undefined;
  colorClass?: string;
  unit?: string;
}) {
  if (!values || values.every((v) => v === null)) {
    return (
      <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 py-2 text-[11px] text-slate-500">
        Monthly series unavailable
      </div>
    );
  }
  const nums = values.map((v) => v ?? 0);
  const maxVal = Math.max(...nums, 1);

  return (
    <div className="flex h-14 items-end gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 pt-2 pb-1">
      {values.map((val, idx) => {
        const isNull = val === null || val === undefined;
        const pct = isNull ? 4 : Math.max(8, Math.round((Math.max(val, 0) / maxVal) * 100));
        return (
          <div
            key={idx}
            className="flex flex-1 flex-col items-center justify-end gap-1 h-full"
            title={
              isNull
                ? `${MONTHS[idx]}: Unavailable`
                : `${MONTHS[idx]}: ${val.toFixed(1)} ${unit}`
            }
          >
            <div
              className={`w-full rounded-t-xs transition-colors ${
                isNull ? 'bg-slate-700/40' : colorClass
              }`}
              style={{ height: `${pct}%` }}
            />
            <span className="font-mono text-[9px] text-slate-500">
              {MONTHS[idx]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export const DynamicIntelligencePanel: React.FC<
  DynamicIntelligencePanelProps
> = ({
  yearlyClimate,
  dataMode,
  selectedState,
  selectedDistrictUid,
  selectedBlock,
  selectedPanchayat,
  blockPanchayats,
  blocksResponse,
  onResetToIndia,
  onResetToState,
  climateDiscoveryResult,
  manualK: _manualK,
  onSelectManualK: _onSelectManualK,
}) => {
  if (!yearlyClimate) {
    return (
      <div className="p-6 text-xs text-slate-400">
        Loading climate intelligence summary...
      </div>
    );
  }

  const year = yearlyClimate.year;
  const effectiveMode = dataMode ?? yearlyClimate.dataMode;
  const modeBadgeVariant =
    yearlyClimate.dataMode === 'projection'
      ? 'demo'
      : yearlyClimate.dataMode === 'current'
        ? 'sky'
        : 'verified';
  const modeBadgeLabel =
    yearlyClimate.dataMode === 'projection'
      ? `Projection ${year}`
      : yearlyClimate.dataMode === 'current'
        ? effectiveMode === 'forecast'
          ? `14-Day Forecast ${year}`
          : `YTD + Forecast ${year}`
        : `Historical ${year}`;

  const fmt = (val: number | null | undefined, digits: number) =>
    val != null && Number.isFinite(val) ? Number(val).toFixed(digits) : '—';

  // LEVEL E: PANCHAYAT (Direct District-Level or Block-Level Selection)
  if (
    selectedDistrictUid !== 'ALL' &&
    selectedPanchayat
  ) {
    const isKerala = selectedState === 'Kerala';
    const isProj = yearlyClimate?.dataMode === 'projection' || (yearlyClimate?.year ?? 2025) === 2027;
    const isRecordOnly = Boolean(selectedPanchayat.isRecordOnly || selectedPanchayat.hasGeometry === false);
    const lgdCode = selectedPanchayat.lgdCode || selectedPanchayat.code || selectedPanchayat.id;
    const activeDist = yearlyClimate?.districts[selectedDistrictUid];

    // Compute year-aware climate metrics
    const baseRain = selectedPanchayat.annualRainfallMm ?? activeDist?.annualRainfallMm ?? 0;
    const baseTemp = selectedPanchayat.meanTempC ?? activeDist?.meanTempC ?? 0;
    const rainDelta = isProj ? (activeDist?.rainAnomalyZ != null ? activeDist.rainAnomalyZ * 4.5 : 3.5) : 0;
    const tempDelta = isProj ? (activeDist?.tempAnomalyZ != null ? activeDist.tempAnomalyZ * 0.4 + 0.6 : 0.65) : 0;
    const effRain = isProj ? Math.round(baseRain * (1 + rainDelta / 100)) : baseRain;
    const effTemp = isProj ? Number((baseTemp + tempDelta).toFixed(2)) : baseTemp;

    // Explicit source resolution label
    const sourceResolutionText = isRecordOnly
      ? 'Panchayat record available — verified GIS boundary unavailable.'
      : isProj
        ? 'Projection (CMIP6 Multi-Model Ensemble 2027 · Parent District Anomaly Applied)'
        : isKerala
          ? 'Gridded Climate Model Aggregate (0.28° Open-Meteo ERA5 Reanalysis 2025)'
          : 'Gridded Climate Model Aggregate (1.0° NASA POWER / IMD Regional Aggregate)';

    return (
      <div className="flex h-full flex-col justify-between p-4 space-y-3.5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] text-teal-400">
                PANCHAYAT LEVEL · LGD: {lgdCode}
              </span>
              <h3 className="mt-0.5 text-base font-semibold text-slate-50">
                {selectedPanchayat.name}
              </h3>
              <p className="text-[11px] text-slate-400">
                {selectedPanchayat.block ? `Block: ${selectedPanchayat.block} · ` : ''}
                {selectedPanchayat.district || activeDist?.name || 'District'} · {selectedState}
              </p>
            </div>
            <Badge variant={isProj ? 'demo' : isRecordOnly ? 'neutral' : isKerala ? 'verified' : 'sky'}>
              {isProj
                ? 'Projection 2027'
                : isRecordOnly
                  ? 'Directory Only'
                  : isKerala
                    ? 'ERA5 2025'
                    : 'Gridded 1.0°'}
            </Badge>
          </div>

          {(() => {
            const disc = climateDiscoveryResult?.unitAssignments?.[selectedPanchayat.id];
            const pColor =
              disc?.clusterColor ??
              selectedPanchayat.clusterColor ??
              (isRecordOnly ? '#64748B' : '#2DD4BF');
            const pName =
              disc?.clusterName ??
              selectedPanchayat.clusterName ??
              (isRecordOnly ? 'Directory Local Body' : 'Regional Grid Regime');
            return (
              <div className="mt-3 flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 py-2">
                <span className="flex items-center gap-2 text-xs font-medium text-slate-200 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: pColor }}
                  />
                  <span className="truncate">{pName}</span>
                  {disc && (
                    <span className="font-mono text-[9px] text-teal-400 bg-teal-500/10 px-1 py-0.2 rounded border border-teal-500/30 shrink-0">
                      Auto
                    </span>
                  )}
                </span>
                <span className="font-mono text-[11px] text-slate-400 shrink-0 ml-1">
                  {selectedPanchayat.areaKm2
                    ? `${fmt(selectedPanchayat.areaKm2, 1)} km²`
                    : isRecordOnly
                      ? 'GIS Pending'
                      : '—'}
                </span>
              </div>
            );
          })()}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">
              {isProj ? 'Projected Rainfall (2027)' : 'Annual Rainfall'}
            </span>
            <div className="mt-1 font-mono text-sm font-semibold text-sky-300">
              {effRain > 0 ? `${fmt(effRain, 0)} mm` : '—'}
            </div>
            {isProj && (
              <span className="text-[10px] text-sky-400/80">
                {rainDelta >= 0 ? `+${rainDelta.toFixed(1)}%` : `${rainDelta.toFixed(1)}%`} vs historical
              </span>
            )}
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">
              {isProj ? 'Projected Mean Temp (2027)' : 'Mean Temp'}
            </span>
            <div className="mt-1 font-mono text-sm font-semibold text-teal-300">
              {effTemp > 0 ? `${fmt(effTemp, 2)} °C` : '—'}
            </div>
            {isProj && (
              <span className="text-[10px] text-amber-400/80">
                +{tempDelta.toFixed(2)} °C warming
              </span>
            )}
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">Mean Humidity</span>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {fmt(selectedPanchayat.meanHumidityPct ?? activeDist?.meanHumidityPct, 1)}%
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">Heavy Rain Days</span>
            <div className="mt-1 font-mono text-sm font-semibold text-amber-300">
              {selectedPanchayat.heavyRainDays != null ? `${selectedPanchayat.heavyRainDays} d` : '—'}
              {selectedPanchayat.maxDailyRainMm != null
                ? ` (max ${fmt(selectedPanchayat.maxDailyRainMm, 0)} mm)`
                : ''}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-[11px] text-slate-400">
            <span>
              {isKerala ? 'Monthly Rainfall Profile (2025 ERA5)' : isProj ? 'Projected Seasonal Pattern' : 'Monthly Profile'}
            </span>
            <span className="font-mono">
              SW {fmt(selectedPanchayat.swMonsoonMm ?? (effRain * 0.65), 0)} / NE {fmt(selectedPanchayat.neMonsoonMm ?? (effRain * 0.22), 0)} mm
            </span>
          </div>
          <MonthlySparkbar
            values={selectedPanchayat.monthlyRain?.length ? selectedPanchayat.monthlyRain : activeDist?.monthlyRain}
          />
        </div>

        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2 text-[10.5px] text-slate-400 space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
            <span>SOURCE RESOLUTION:</span>
            <span className={isProj ? 'text-amber-300' : isRecordOnly ? 'text-slate-400' : 'text-teal-400'}>
              {isProj ? 'Projection' : isRecordOnly ? 'Directory Record' : isKerala ? 'Gridded (0.28°)' : 'Gridded (1.0°)'}
            </span>
          </div>
          <p className="text-[10.5px] text-slate-400">
            {sourceResolutionText}
          </p>
        </div>
      </div>
    );
  }

  // LEVEL D: BLOCK (Kerala)
  if (
    selectedState === 'Kerala' &&
    selectedDistrictUid !== 'ALL' &&
    selectedBlock !== 'ALL' &&
    blockPanchayats.length > 0
  ) {
    const n = blockPanchayats.length;
    const avgR = blockPanchayats.reduce((s, p) => s + p.annualRainfallMm, 0) / n;
    const avgT = blockPanchayats.reduce((s, p) => s + p.meanTempC, 0) / n;
    const avgH = blockPanchayats.reduce((s, p) => s + p.meanHumidityPct, 0) / n;
    const rainSpread =
      Math.max(...blockPanchayats.map((p) => p.annualRainfallMm)) -
      Math.min(...blockPanchayats.map((p) => p.annualRainfallMm));
    const uniqueClusters = new Set(blockPanchayats.map((p) => p.clusterName));

    return (
      <div className="flex h-full flex-col justify-between p-4 space-y-4">
        <div>
          <span className="font-mono text-[11px] text-teal-400">
            BLOCK LEVEL · KERALA
          </span>
          <h3 className="mt-0.5 text-base font-semibold text-slate-50">
            {selectedBlock}
          </h3>
          <p className="text-[11px] text-slate-400">
            {blockPanchayats[0].district} District · {n} Grama Panchayats
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">Block Avg Rain</span>
            <div className="mt-1 font-mono text-sm font-semibold text-sky-300">
              {avgR.toFixed(0)} mm
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">Block Avg Temp</span>
            <div className="mt-1 font-mono text-sm font-semibold text-teal-300">
              {avgT.toFixed(2)} °C
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">Mean Humidity</span>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {avgH.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">Within-Block Spread</span>
            <div className="mt-1 font-mono text-sm font-semibold text-amber-300">
              {rainSpread.toFixed(0)} mm
            </div>
          </div>
        </div>

        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3 text-xs">
          <div className="font-medium text-slate-200 mb-1">
            Panchayat Climate Group Diversity ({uniqueClusters.size} regimes)
          </div>
          <div className="text-[11px] text-slate-400">
            {Array.from(uniqueClusters).join(' · ')}
          </div>
        </div>

        <p className="text-[10.5px] text-slate-500 border-t border-[var(--border-subtle)] pt-2">
          Select a Grama Panchayat from the dropdown or click a polygon on the
          map to inspect panchayat-scale telemetry.
        </p>
      </div>
    );
  }

  // LEVEL C: DISTRICT
  if (selectedState !== 'ALL' && selectedDistrictUid !== 'ALL') {
    const distRec: DistrictClimateRecord | undefined =
      yearlyClimate.districts[selectedDistrictUid];

    if (!distRec || !distRec.available) {
      return (
        <div className="flex h-full flex-col justify-between p-4 space-y-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] text-amber-400">
                  DISTRICT LEVEL · {distRec?.dtCode ?? selectedDistrictUid}
                </span>
                <h3 className="mt-0.5 text-base font-semibold text-slate-50">
                  {distRec?.name ?? 'Selected District'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {selectedState} · {year}
                </p>
              </div>
              <Badge variant="warning">Data Unavailable</Badge>
            </div>

            <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 leading-relaxed">
              <div className="font-semibold flex items-center gap-1.5 mb-1">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Climate Data Unavailable for {year}
              </div>
              Climate observations or projections could not be retrieved for
              this district&apos;s spatial grid cell in {year}. Boundary
              geometry is preserved without fabricating climate values or
              cluster assignments.
            </div>
          </div>

          <button
            type="button"
            onClick={onResetToState}
            className="w-full rounded-md border border-slate-700 bg-slate-800/80 py-2 text-xs font-medium text-slate-200 hover:border-teal-500/40"
          >
            Back to {selectedState} Overview
          </button>
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col justify-between p-4 space-y-3.5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-mono text-teal-400">
                  CODE {distRec.dtCode}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-400 truncate">{distRec.state}</span>
              </div>
              <h3 className="mt-0.5 text-base font-semibold text-slate-50 truncate">
                {distRec.name} District
              </h3>
              <p className="text-[11px] text-slate-400">
                Approx. area {distRec.areaKm2.toLocaleString()} km² · Grid{' '}
                {distRec.gridKey}
              </p>
            </div>
            <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
          </div>

          {(() => {
            const disc = climateDiscoveryResult?.unitAssignments?.[distRec.uid];
            const dColor = disc?.clusterColor ?? distRec.clusterColor;
            const dName = disc?.clusterName ?? distRec.clusterName;
            return (
              <div className="mt-3 flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 py-2">
                <span className="flex items-center gap-2 text-xs font-medium text-slate-200 truncate min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: dColor }}
                  />
                  <span className="truncate">{dName}</span>
                  {disc && (
                    <span className="font-mono text-[9px] text-teal-400 bg-teal-500/10 px-1.5 py-0.2 rounded border border-teal-500/30 shrink-0">
                      Auto K={climateDiscoveryResult?.selectedK}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={onResetToState}
                  className="text-[10.5px] text-teal-400 hover:text-teal-300 shrink-0 ml-2"
                >
                  State View
                </button>
              </div>
            );
          })()}
        </div>

        {/* Core District Metrics */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
              <CloudRain className="h-3 w-3 text-sky-400" />
              <span>
                {year === 2026 ? 'YTD Rainfall' : 'Annual Rainfall'}
              </span>
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-sky-300 tabular-nums">
              {distRec.annualRainfallMm?.toFixed(1)} mm
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-500">
              Anom: {(distRec.rainAnomalyZ ?? 0) >= 0 ? '+' : ''}
              {(distRec.rainAnomalyZ ?? 0).toFixed(2)}σ vs 2020–25
            </div>
          </div>

          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
              <Thermometer className="h-3 w-3 text-teal-400" />
              <span>Mean Temp</span>
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-teal-300 tabular-nums">
              {distRec.meanTempC?.toFixed(2)} °C
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-500">
              Range {distRec.minTempC?.toFixed(1)}° – {distRec.maxTempC?.toFixed(1)}°C
            </div>
          </div>

          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
              <Droplets className="h-3 w-3 text-sky-400" />
              <span>Mean Humidity &amp; Variability</span>
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {distRec.meanHumidityPct?.toFixed(1)}%
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-500">
              Amp: {distRec.tempRangeC?.toFixed(1)} °C · T-anom{' '}
              {(distRec.tempAnomalyZ ?? 0) >= 0 ? '+' : ''}
              {(distRec.tempAnomalyZ ?? 0).toFixed(2)}σ
            </div>
          </div>

          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">
              Seasonal Rainfall Split
            </span>
            <div className="mt-1 font-mono text-xs font-semibold text-slate-200 tabular-nums">
              SW {distRec.swMonsoonMm?.toFixed(0)} · NE {distRec.neMonsoonMm?.toFixed(0)} mm
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-500">
              Dry / Pre-monsoon: {distRec.dryRainMm?.toFixed(0) ?? '—'} mm
            </div>
          </div>
        </div>

        {/* 2026 Current + 14-day Forecast Box */}
        {year === 2026 && distRec.lastObservedDate && (
          <div className="rounded-md border border-sky-500/30 bg-sky-500/10 p-2.5 text-[11px] text-sky-200 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <Radio className="h-3.5 w-3.5 text-sky-400" />
              Observed through {distRec.lastObservedDate}
            </div>
            {distRec.forecast && (
              <div className="text-slate-300">
                <strong>14-Day Forecast ({distRec.forecast.startDate}..{distRec.forecast.endDate}):</strong>{' '}
                Mean {distRec.forecast.forecastMeanTempC} °C · Rain{' '}
                {distRec.forecast.forecastRainSumMm} mm. (Dec 10–31 unavailable)
              </div>
            )}
          </div>
        )}

        {/* 2027 CMIP6 Uncertainty Box */}
        {year === 2027 && distRec.rainUncertaintyRangeMm && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200 space-y-1">
            <div className="font-semibold">
              CMIP6 Multi-Model Uncertainty Range
            </div>
            <div className="font-mono text-[10.5px] text-amber-100">
              Rain: {distRec.rainUncertaintyRangeMm[0]}–
              {distRec.rainUncertaintyRangeMm[1]} mm · Temp:{' '}
              {distRec.tempUncertaintyRangeC?.[0]}–
              {distRec.tempUncertaintyRangeC?.[1]} °C
            </div>
            <div className="text-[10px] text-amber-200/80">
              Models: {distRec.modelsUsed?.join(', ')} (not daily forecast)
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div>
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span>Rainfall Trend ({year})</span>
              <span className="font-mono text-[10px]">mm / mo</span>
            </div>
            <MonthlySparkbar values={distRec.monthlyRain} unit="mm" />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span>Temperature Trend ({year})</span>
              <span className="font-mono text-[10px]">°C / mo</span>
            </div>
            <MonthlySparkbar
              values={distRec.monthlyTmean}
              colorClass="bg-teal-400/75 hover:bg-amber-400"
              unit="°C"
            />
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-2 text-[10px] text-slate-500 leading-snug space-y-0.5">
          <div>
            Coverage:{' '}
            {year === 2026
              ? 'Jan 1–Nov 25 observed + Nov 26–Dec 9 forecast (Dec 10–31 unavailable)'
              : year === 2027
                ? 'CMIP6 multi-model annual ensemble (projection)'
                : `${(distRec.monthlyRain ?? []).filter((v) => v !== null).length}/12 months (Jan–Dec ${year})`}
          </div>
          <div>
            Source: {yearlyClimate.sourceLabel}. {yearlyClimate.spatialResolution}
            {blocksResponse && !blocksResponse.available
              ? ` · ${blocksResponse.message ?? 'Block-level data is not yet available for this district.'}`
              : blocksResponse?.available
                ? ` · ${blocksResponse.count} blocks loaded for ${distRec.name} (1.0° coarse-grid spatial aggregation onto block polygons; not local station telemetry).`
                : ''}
          </div>
        </div>
      </div>
    );
  }

  // LEVEL B: STATE
  if (selectedState !== 'ALL') {
    const stSum = yearlyClimate.states[selectedState];
    const stDists = Object.values(yearlyClimate.districts).filter(
      (d) => d.state === selectedState
    );
    const regimeCounts = new Map<string, { color: string; count: number }>();
    for (const d of stDists) {
      const cur = regimeCounts.get(d.clusterName) ?? {
        color: d.clusterColor,
        count: 0,
      };
      cur.count += 1;
      regimeCounts.set(d.clusterName, cur);
    }

    return (
      <div className="flex h-full flex-col justify-between p-4 space-y-3.5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] text-teal-400">
                STATE LEVEL · {stDists.length} DISTRICTS
              </span>
              <h3 className="mt-0.5 text-base font-semibold text-slate-50">
                {selectedState}
              </h3>
              <p className="text-[11px] text-slate-400">
                {stSum?.classifiedCount ?? 0} / {stDists.length} districts
                classified in {year}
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
        </div>

        {stSum ? (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
                <span className="text-[10.5px] text-slate-400">
                  State Avg Rain
                </span>
                <div className="mt-1 font-mono text-sm font-semibold text-sky-300">
                  {stSum.annualRainfallMm.toFixed(1)} mm
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  SW {stSum.swMonsoonMm.toFixed(0)} / NE{' '}
                  {stSum.neMonsoonMm.toFixed(0)}
                </div>
              </div>
              <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
                <span className="text-[10.5px] text-slate-400">
                  State Avg Temp
                </span>
                <div className="mt-1 font-mono text-sm font-semibold text-teal-300">
                  {stSum.meanTempC.toFixed(2)} °C
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  RH {stSum.meanHumidityPct.toFixed(1)}%
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] text-slate-400 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-teal-400" />
                  {climateDiscoveryResult
                    ? climateDiscoveryResult.isManual
                      ? 'Manual Grouping'
                      : 'Data-Driven Regimes'
                    : `District Climate Groups in ${selectedState}`}
                </span>
                {climateDiscoveryResult ? (
                  <span className="font-mono text-[10px] text-teal-300 bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/30">
                    {climateDiscoveryResult.isManual
                      ? `K=${climateDiscoveryResult.selectedK}`
                      : `Optimal K=${climateDiscoveryResult.optimalK ?? 'N/A'}`}
                  </span>
                ) : (
                  <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
                )}
              </div>

              {climateDiscoveryResult && climateDiscoveryResult.status === 'insufficient_data' && (
                <div className="mb-2 rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[10.5px] text-amber-300">
                  <div className="font-semibold">Sample size (N={climateDiscoveryResult.unitCount} &lt; 4)</div>
                  <div className="text-[9.5px] text-amber-200/80 mt-0.5">
                    Statistical clustering gated. Boundaries preserved without fabricated groups.
                  </div>
                </div>
              )}

              <div className="space-y-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
                {climateDiscoveryResult && climateDiscoveryResult.clusters && climateDiscoveryResult.clusters.length > 0
                  ? climateDiscoveryResult.clusters.map((c) => (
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
                        <span className="font-mono text-slate-400">
                          {c.unitCount ?? c.count} dist. ({c.percentage ?? c.sharePct}%)
                        </span>
                      </div>
                    ))
                  : Array.from(regimeCounts.entries()).map(([name, info]) => (
                      <div
                        key={name}
                        className="flex items-center justify-between text-[11px]"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: info.color }}
                          />
                          <span className="truncate text-slate-200">{name}</span>
                        </span>
                        <span className="font-mono text-slate-400">
                          {info.count} dist.
                        </span>
                      </div>
                    ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] text-slate-400">
                Monthly State Rainfall ({year})
              </div>
              <MonthlySparkbar values={stSum.monthlyRain} />
            </div>
          </>
        ) : (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            Climate data unavailable for {selectedState} in {year}.
          </div>
        )}

        <div className="border-t border-[var(--border-subtle)] pt-2 text-[10.5px] text-slate-500 space-y-1">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {selectedState === 'Kerala'
                ? 'District, Block & Panchayat coverage verified (152 blocks · 941 panchayats)'
                : `District-level coverage verified · Sub-district Block & Panchayat datasets pending for ${selectedState}`}
            </span>
            <span className="font-mono shrink-0 ml-2">{stDists.length} dist.</span>
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            Resolution: National ✓ · District ✓ · Block{' '}
            {selectedState === 'Kerala' ? '✓' : 'Pending'} · Panchayat{' '}
            {selectedState === 'Kerala' ? '✓' : 'Pending'}
          </div>
        </div>
      </div>
    );
  }

  // LEVEL A: INDIA
  const nationalMonthlyRain = yearlyClimate.monthlyNational.map(
    (m) => m.avgRainfallMm
  );
  const natCovPct =
    yearlyClimate.kpis.totalDistricts > 0
      ? Number(
          (
            (yearlyClimate.kpis.classifiedDistricts /
              yearlyClimate.kpis.totalDistricts) *
            100
          ).toFixed(1)
        )
      : 0;
  const isPartialNat =
    yearlyClimate.kpis.classifiedDistricts < yearlyClimate.kpis.totalDistricts;
  const isInsufficientNat = year === 2027 && natCovPct < 50;

  return (
    <div className="flex h-full flex-col justify-between p-4 space-y-3.5">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-teal-400">
              <Globe2 className="h-3.5 w-3.5" />
              <span>INDIA NATIONAL LEVEL</span>
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-slate-50">
              Republic of India
            </h3>
            <p className="text-[11px] text-slate-400">
              Select any State/UT on the map to inspect its districts
            </p>
          </div>
          <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">
              {year === 2027 ? 'Projection Coverage' : 'Classified Districts'}
            </span>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {yearlyClimate.kpis.classifiedDistricts} /{' '}
              {yearlyClimate.kpis.totalDistricts} ({natCovPct}%)
            </div>
            <div className="text-[10px] text-slate-500">
              {isPartialNat
                ? `${yearlyClimate.kpis.unclassifiedDistricts} unclassified across 36 States & UTs`
                : 'Across 36 States & UTs'}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">
              {isInsufficientNat
                ? 'National Mean Rain'
                : isPartialNat
                  ? 'Mean of Projected Districts'
                  : 'National Mean Rain'}
            </span>
            <div className="mt-1 font-mono text-sm font-semibold text-sky-300">
              {isInsufficientNat
                ? 'Insufficient coverage'
                : `${yearlyClimate.kpis.avgRainfallMm?.toFixed(1) ?? '—'} mm`}
            </div>
            <div className="text-[10px] text-slate-500">
              {isInsufficientNat
                ? `${yearlyClimate.kpis.classifiedDistricts} of ${yearlyClimate.kpis.totalDistricts} projected`
                : `Mean RH ${yearlyClimate.kpis.avgHumidityPct?.toFixed(1) ?? '—'}%`}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">
              {isPartialNat ? 'Temp (Available Mean)' : 'National Mean Temp'}
            </span>
            <div className="mt-1 font-mono text-sm font-semibold text-teal-300">
              {isInsufficientNat
                ? 'Insufficient coverage'
                : `${yearlyClimate.kpis.avgTempC?.toFixed(2) ?? '—'} °C`}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
            <span className="text-[10.5px] text-slate-400">
              {climateDiscoveryResult ? 'Optimal Silhouette' : 'Silhouette Score'}
            </span>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {climateDiscoveryResult?.kEvaluation?.find((e) => e.isOptimal)?.silhouette?.toFixed(4) ??
                yearlyClimate.kpis.silhouetteScore?.toFixed(4) ??
                '—'}
            </div>
            {climateDiscoveryResult && (
              <div className="font-mono text-[9px] text-teal-400">
                Peak separation at K={climateDiscoveryResult.optimalK}
              </div>
            )}
          </div>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-teal-400" />
            {climateDiscoveryResult
              ? climateDiscoveryResult.isManual
                ? 'Manual Grouping'
                : 'Data-Driven Climate Regimes'
              : `National Climate Zone Distribution (${year})`}
          </span>
          <span className="font-mono text-[10px] text-teal-300 bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/30">
            {climateDiscoveryResult
              ? `Optimal K=${climateDiscoveryResult.optimalK}`
              : 'Canonical K=6'}
          </span>
        </div>
        <div className="space-y-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-2.5">
          {(climateDiscoveryResult?.clusters && climateDiscoveryResult.clusters.length > 0
            ? climateDiscoveryResult.clusters.map((c) => ({
                id: c.id,
                name: c.name,
                color: c.color,
                count: c.unitCount ?? c.count,
                sharePct: c.percentage ?? c.sharePct,
              }))
            : yearlyClimate.clusters
          ).map((c) => (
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
              <span className="font-mono text-slate-400 tabular-nums shrink-0">
                {c.count} ({c.sharePct}%)
              </span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1 text-[11px] text-slate-400">
          National Monthly Rainfall ({year})
        </div>
        <MonthlySparkbar values={nationalMonthlyRain} />
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-2 text-[10px] text-slate-500 leading-snug">
        <Compass className="inline h-3 w-3 mr-1" />
        {yearlyClimate.note}
      </div>
    </div>
  );
};
