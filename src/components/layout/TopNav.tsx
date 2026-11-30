import React from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Database,
  Globe2,
  Loader2,
  MapPin,
  Menu,
} from 'lucide-react';
import {
  DataModeChoice,
  ForecastPeriodHorizon,
  PanchayatProperties,
  StateAdminOption,
  TemporalPeriodMode,
  ViewStateMode,
  YearChoice,
} from '../../types/climate';
import { PeriodSelector } from './PeriodSelector';

interface DistrictOption {
  uid: string;
  name: string;
  dtCode: string;
}

interface TopNavProps {
  onOpenMobileMenu: () => void;
  states: StateAdminOption[];
  selectedState: string;
  selectedStateId: string;
  onStateChange: (stateName: string, stateId?: string) => void;
  districts: DistrictOption[];
  districtsLoading: boolean;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  onDistrictChange: (uid: string, name: string, dtCode?: string) => void;
  selectedBlock: string;
  selectedPanchayat: PanchayatProperties | null;
  onClearBlock: () => void;
  onClearPanchayat: () => void;
  selectedYear: YearChoice;
  onYearChange: (yr: YearChoice) => void;
  temporalMode: TemporalPeriodMode;
  onTemporalModeChange: (mode: TemporalPeriodMode) => void;
  forecastHorizon: ForecastPeriodHorizon;
  onForecastHorizonChange: (h: ForecastPeriodHorizon) => void;
  dataMode?: DataModeChoice;
  onDataModeChange?: (mode: DataModeChoice) => void;
  dataStatus: ViewStateMode;
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Overview',
  '/map': 'Climate Map',
  '/analytics': 'Climate Analytics',
  '/clustering': 'AI Clustering',
  '/evaluation': 'Model Evaluation',
  '/advisory': 'Advisory',
};

const DATA_STATUS_META: Record<
  ViewStateMode,
  {
    label: string;
    classes: string;
    Icon: React.ComponentType<{ className?: string }>;
    spin?: boolean;
  }
> = {
  ready: {
    label: 'Data Loaded',
    classes: 'border-teal-500/30 bg-teal-500/10 text-teal-300',
    Icon: CheckCircle2,
  },
  loading: {
    label: 'Loading Data',
    classes: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    Icon: Loader2,
    spin: true,
  },
  empty: {
    label: 'No Data Available',
    classes: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    Icon: Database,
  },
  error: {
    label: 'Data Loading Error',
    classes: 'border-rose-500/35 bg-rose-500/12 text-rose-300',
    Icon: AlertCircle,
  },
};

export const TopNav: React.FC<TopNavProps> = ({
  onOpenMobileMenu,
  states,
  selectedState,
  selectedStateId,
  onStateChange,
  districts,
  districtsLoading,
  selectedDistrictUid,
  selectedDistrictName,
  onDistrictChange,
  selectedBlock,
  selectedPanchayat,
  onClearBlock,
  onClearPanchayat,
  selectedYear,
  onYearChange,
  temporalMode,
  onTemporalModeChange,
  forecastHorizon,
  onForecastHorizonChange,
  dataStatus,
}) => {
  const { pathname } = useLocation();
  const pageTitle = ROUTE_TITLES[pathname] ?? 'MicroClimate AI';
  const statusMeta = DATA_STATUS_META[dataStatus];
  const StatusIcon = statusMeta.Icon;

  return (
    <header className="sticky top-0 z-[500] flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#090E1A]/95 px-4 py-2 lg:px-6 backdrop-blur-md">
      {/* Left: Mobile Trigger & Hierarchical Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex lg:hidden items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-slate-300 hover:bg-slate-800"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav
          aria-label="Geographical hierarchy breadcrumb"
          className="flex items-center gap-1 text-xs min-w-0 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => onStateChange('ALL')}
            className={`font-medium transition-colors shrink-0 ${
              selectedState === 'ALL'
                ? 'text-teal-300'
                : 'text-slate-400 hover:text-teal-300'
            }`}
          >
            India
          </button>

          {selectedState !== 'ALL' && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              <button
                type="button"
                onClick={() => onDistrictChange('ALL', 'ALL')}
                className={`truncate max-w-[140px] transition-colors ${
                  selectedDistrictUid === 'ALL'
                    ? 'font-semibold text-teal-300'
                    : 'text-slate-300 hover:text-teal-300'
                }`}
              >
                {selectedState}
              </button>
            </>
          )}

          {selectedDistrictUid !== 'ALL' && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              <button
                type="button"
                onClick={onClearBlock}
                className={`truncate max-w-[140px] transition-colors ${
                  selectedBlock === 'ALL'
                    ? 'font-semibold text-teal-300'
                    : 'text-slate-300 hover:text-teal-300'
                }`}
              >
                {selectedDistrictName}
              </button>
            </>
          )}

          {selectedBlock !== 'ALL' && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              <button
                type="button"
                onClick={onClearPanchayat}
                className={`truncate max-w-[140px] transition-colors ${
                  !selectedPanchayat
                    ? 'font-semibold text-teal-300'
                    : 'text-slate-300 hover:text-teal-300'
                }`}
              >
                {selectedBlock.replace(' Block Panchayat', '')}
              </button>
            </>
          )}

          {selectedBlock !== 'ALL' && selectedPanchayat && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              <span className="font-semibold text-teal-300 truncate max-w-[140px]">
                {selectedPanchayat.name}
              </span>
            </>
          )}

          <span className="hidden xl:inline text-slate-600 mx-1">·</span>
          <span className="hidden xl:inline font-medium text-slate-200 truncate">
            {pageTitle}
          </span>
        </nav>
      </div>

      {/* Right: State, District, Year, Data Mode & Non-Interactive Status */}
      <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
        {/* State Selector (stores state administrative ID + name) */}
        <div className="relative flex items-center">
          <Globe2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-teal-400" />
          <select
            aria-label="State selector"
            data-state-id={selectedStateId}
            value={selectedStateId}
            onChange={(e) => {
              const idVal = e.target.value;
              if (idVal === 'ALL') {
                onStateChange('ALL', 'ALL');
              } else {
                const found = states.find((s) => s.stateId === idVal);
                onStateChange(found?.name ?? idVal, idVal);
              }
            }}
            className="h-8 min-w-[162px] max-w-[190px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-6 text-xs font-medium text-slate-200 outline-none hover:border-[var(--border-default)] focus:border-teal-500/60"
          >
            <option value="ALL">All India ({states.length})</option>
            {states.map((s) => (
              <option key={s.stateId} value={s.stateId}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* District Selector (automatically enabled once a State is selected) */}
        <div className="relative flex items-center">
          <MapPin className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-sky-400" />
          <select
            aria-label="District selector"
            disabled={
              selectedState === 'ALL' ||
              districtsLoading ||
              districts.length === 0
            }
            title={
              selectedState === 'ALL'
                ? 'Select a state first to enable district selection'
                : districtsLoading
                  ? `Loading districts for ${selectedState}...`
                  : undefined
            }
            value={selectedDistrictUid}
            onChange={(e) => {
              const uid = e.target.value;
              if (uid === 'ALL') {
                onDistrictChange('ALL', 'ALL', 'ALL');
              } else {
                const found = districts.find((d) => d.uid === uid);
                if (found) onDistrictChange(found.uid, found.name, found.dtCode);
              }
            }}
            className="h-8 min-w-[168px] max-w-[200px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-6 text-xs font-medium text-slate-200 outline-none hover:border-[var(--border-default)] focus:border-teal-500/60 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="ALL">
              {selectedState === 'ALL'
                ? 'Select a state first'
                : districtsLoading
                  ? 'Loading districts...'
                  : `All Districts (${districts.length})`}
            </option>
            {districts.map((d) => (
              <option key={d.uid} value={d.uid}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        {/* Unified Climate Observation & Forecast Period Selector */}
        <PeriodSelector
          temporalMode={temporalMode}
          onTemporalModeChange={onTemporalModeChange}
          selectedYear={selectedYear}
          onYearChange={onYearChange}
          forecastHorizon={forecastHorizon}
          onForecastHorizonChange={onForecastHorizonChange}
        />

        {/* Non-Interactive Automatic Data Status Indicator */}
        <div
          className={`hidden 2xl:inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${statusMeta.classes}`}
          role="status"
          aria-live="polite"
        >
          <StatusIcon
            className={`h-3 w-3 shrink-0 ${statusMeta.spin ? 'animate-spin' : ''}`}
          />
          <span>{statusMeta.label}</span>
        </div>
      </div>
    </header>
  );
};
