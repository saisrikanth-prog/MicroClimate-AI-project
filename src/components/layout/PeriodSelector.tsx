import React from 'react';
import { Activity, Clock, CloudRain, TrendingUp } from 'lucide-react';
import {
  ForecastPeriodHorizon,
  TemporalPeriodMode,
  YearChoice,
} from '../../types/climate';
import { AVAILABLE_HISTORICAL_YEARS } from '../../services/climateService';

interface PeriodSelectorProps {
  temporalMode: TemporalPeriodMode;
  onTemporalModeChange: (mode: TemporalPeriodMode) => void;
  selectedYear: YearChoice;
  onYearChange: (year: YearChoice) => void;
  forecastHorizon: ForecastPeriodHorizon;
  onForecastHorizonChange: (h: ForecastPeriodHorizon) => void;
}

export const PeriodSelector: React.FC<PeriodSelectorProps> = ({
  temporalMode,
  onTemporalModeChange,
  selectedYear,
  onYearChange,
  forecastHorizon,
  onForecastHorizonChange,
}) => {
  // Mobile / compact composite value mapping
  const compactValue =
    temporalMode === 'current'
      ? 'current'
      : temporalMode === 'forecast'
        ? `fc-${forecastHorizon}`
        : temporalMode === 'projection'
          ? `proj-${selectedYear}`
          : `hist-${selectedYear}`;

  const handleCompactChange = (val: string) => {
    if (val === 'current') {
      onTemporalModeChange('current');
    } else if (val.startsWith('fc-')) {
      const h = val.replace('fc-', '') as ForecastPeriodHorizon;
      onForecastHorizonChange(h);
      onTemporalModeChange('forecast');
    } else if (val.startsWith('proj-')) {
      const yr = Number(val.replace('proj-', '')) as YearChoice;
      onYearChange(yr);
      onTemporalModeChange('projection');
    } else if (val.startsWith('hist-')) {
      const yr = val.replace('hist-', '');
      const parsedYear: YearChoice = yr === '2020-2025' ? '2020-2025' : (Number(yr) as YearChoice);
      onYearChange(parsedYear);
      onTemporalModeChange('historical');
    }
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {/* Mobile / Small Screen View: Structured Grouped Selector */}
      <div className="md:hidden relative flex items-center">
        <select
          aria-label="Climate observation period"
          value={compactValue}
          onChange={(e) => handleCompactChange(e.target.value)}
          className="h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-slate-200 outline-none hover:border-[var(--border-default)] focus:border-teal-500/60"
        >
          <optgroup label="── HISTORICAL ANALYSIS ──">
            {AVAILABLE_HISTORICAL_YEARS.map((y) => (
              <option key={`hist-${y.value}`} value={`hist-${y.value}`}>
                {y.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="── CURRENT CONDITIONS ──">
            <option value="current">Current Observations (2026 YTD · to Nov 25)</option>
          </optgroup>
          <optgroup label="── WEATHER FORECAST ──">
            <option value="fc-14d">Next 14 Days (Open-Meteo NWP Forecast)</option>
            <option value="fc-7d">Next 7 Days (Short-Range NWP)</option>
          </optgroup>
          <optgroup label="── FUTURE CLIMATE PROJECTIONS ──">
            <option value="proj-2027">2027 (CMIP6 Multi-Model Ensemble)</option>
            <option value="proj-2028">2028 (CMIP6 Projection)</option>
            <option value="proj-2029">2029 (CMIP6 Projection)</option>
            <option value="proj-2030">2030 (CMIP6 Near-Term Decadal Horizon)</option>
            <option value="proj-2031">2031 (CMIP6 Projection)</option>
            <option value="proj-2032">2032 (CMIP6 Projection)</option>
          </optgroup>
        </select>
      </div>

      {/* Desktop View: Segmented Mode Controls + Contextual Sub-Selector */}
      <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
        {/* Mode Segmented Buttons */}
        <div className="inline-flex rounded-md bg-[var(--bg-surface-inset)] p-0.5">
          <button
            type="button"
            onClick={() => onTemporalModeChange('historical')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              temporalMode === 'historical'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/35 shadow-sm'
                : 'text-slate-400 border border-transparent hover:text-slate-200'
            }`}
            title="Retrospective climate analysis & model training over verified historical reanalyses"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Historical</span>
          </button>

          <button
            type="button"
            onClick={() => onTemporalModeChange('current')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              temporalMode === 'current'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35 shadow-sm'
                : 'text-slate-400 border border-transparent hover:text-slate-200'
            }`}
            title="Latest empirical observations (2026 YTD observed through Nov 25, 2026)"
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span>Current</span>
          </button>

          <button
            type="button"
            onClick={() => onTemporalModeChange('forecast')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              temporalMode === 'forecast'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35 shadow-sm'
                : 'text-slate-400 border border-transparent hover:text-slate-200'
            }`}
            title="Operational 7 to 14-day numerical weather prediction (Open-Meteo NWP)"
          >
            <CloudRain className="h-3.5 w-3.5 shrink-0" />
            <span>Forecast</span>
          </button>

          <button
            type="button"
            onClick={() => onTemporalModeChange('projection')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              temporalMode === 'projection'
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/35 shadow-sm'
                : 'text-slate-400 border border-transparent hover:text-slate-200'
            }`}
            title="CMIP6 Multi-Model Decadal Projections (2027–2032)"
          >
            <TrendingUp className="h-3.5 w-3.5 shrink-0" />
            <span>Projection</span>
          </button>
        </div>

        {/* Vertical divider */}
        <div className="h-4 w-[1px] bg-slate-700/60" />

        {/* Contextual Sub-Selector: Historical Years / Current Status / Forecast Horizons / Projections */}
        {temporalMode === 'historical' && (
          <select
            aria-label="Historical year or baseline"
            value={selectedYear}
            onChange={(e) => {
              const val = e.target.value;
              onYearChange(val === '2020-2025' ? '2020-2025' : (Number(val) as YearChoice));
            }}
            className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 font-mono text-xs font-medium text-slate-100 outline-none hover:border-[var(--border-default)] focus:border-teal-500/60"
          >
            {AVAILABLE_HISTORICAL_YEARS.map((y) => (
              <option key={y.value} value={y.value}>
                {y.label}
              </option>
            ))}
          </select>
        )}

        {temporalMode === 'current' && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono text-sky-300 bg-sky-500/10 border border-sky-500/25 rounded"
            title="Empirical observations through Nov 25, 2026 (NASA POWER / ERA5 Reanalysis). Not disguised as real-time station feeds."
          >
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse shrink-0" />
            <span className="font-sans font-medium text-[11px]">Observed to Nov 25, 2026</span>
          </div>
        )}

        {temporalMode === 'forecast' && (
          <div className="flex items-center gap-1">
            <select
              aria-label="Forecast horizon"
              value={forecastHorizon}
              onChange={(e) => onForecastHorizonChange(e.target.value as ForecastPeriodHorizon)}
              className="h-7 rounded border border-amber-500/35 bg-[var(--bg-surface-inset)] px-2 font-mono text-xs font-medium text-amber-200 outline-none hover:border-amber-500/60 focus:border-amber-500/80"
            >
              <option value="14d">Next 14 Days (Nov 26 – Dec 09)</option>
              <option value="7d">Next 7 Days (Nov 26 – Dec 02)</option>
            </select>
            <span className="hidden xl:inline text-[10px] uppercase tracking-wider text-amber-400/90 font-medium px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
              NWP
            </span>
          </div>
        )}

        {temporalMode === 'projection' && (
          <select
            aria-label="Climate projection year"
            value={typeof selectedYear === 'number' && selectedYear >= 2027 ? selectedYear : 2028}
            onChange={(e) => {
              const val = Number(e.target.value) as YearChoice;
              onYearChange(val);
            }}
            className="h-7 rounded border border-purple-500/40 bg-[var(--bg-surface-inset)] px-2 font-mono text-xs font-medium text-purple-200 outline-none hover:border-purple-500/60 focus:border-purple-500/80"
          >
            <option value="2027">2027 (CMIP6 Ensemble)</option>
            <option value="2028">2028 (CMIP6 Proj)</option>
            <option value="2029">2029 (CMIP6 Proj)</option>
            <option value="2030">2030 (CMIP6 Proj)</option>
            <option value="2031">2031 (CMIP6 Proj)</option>
            <option value="2032">2032 (CMIP6 Proj)</option>
          </select>
        )}
      </div>
    </div>
  );
};
