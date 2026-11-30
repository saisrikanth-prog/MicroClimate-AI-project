import React, { useMemo, useState, useEffect } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  CloudRain,
  Compass,
  Droplets,
  Filter,
  Globe2,
  Info,
  MapPin,
  ShieldAlert,
  Sparkles,
  Sprout,
  Thermometer,
  TrendingUp,
} from 'lucide-react';
import {
  BlockAdminOption,
  BlocksByDistrictResponse,
  ClimateAnalyticsDataset,
  ClimateScenario,
  DataModeChoice,
  DistrictClimateRecord,
  FutureProjectionYearChoice,
  HistoricalYearChoice,
  PanchayatFeatureCollection,
  PanchayatProperties,
  PanchayatsByBlockResponse,
  StateAdminOption,
  ViewStateMode,
  YearChoice,
  YearlyClimatePayload,
} from '../types/climate';
import { Badge } from '../components/ui/Badge';
import {
  AgriculturalSeason,
  ClimateContextForAdvisory,
  CropCategory,
  CropRecommendationResult,
  getRankedCropRecommendations,
} from '../services/cropRecommendationService';

export interface DistrictOption {
  uid: string;
  name: string;
  dtCode: string;
}

export interface AgriculturalAdvisoryPageProps {
  analytics?: ClimateAnalyticsDataset;
  yearlyClimate: YearlyClimatePayload | null;
  dataStatus: ViewStateMode;
  onRetryAll: () => void;
  // Cascading Location Hierarchy
  statesDirectory?: StateAdminOption[];
  selectedState: string;
  selectedStateId?: string;
  onStateChange: (stateName: string, stateId?: string) => void;
  districtOptions: DistrictOption[];
  districtsLoading?: boolean;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  onDistrictChange: (uid: string, name: string, dtCode?: string) => void;
  availableBlocks?: BlockAdminOption[];
  blocksResponse?: BlocksByDistrictResponse | null;
  blocksLoading?: boolean;
  selectedBlockId?: string;
  selectedBlock: string;
  onBlockChange: (blockIdOrName: string) => void;
  panchayatsInBlock?: PanchayatProperties[];
  panchayatsResponse?: PanchayatsByBlockResponse | null;
  panchayatsLoading?: boolean;
  selectedPanchayat: PanchayatProperties | null;
  onSelectPanchayat: (p: PanchayatProperties | null) => void;
  // Temporal & Period
  selectedYear: YearChoice;
  onYearChange?: (y: YearChoice) => void;
  dataMode?: DataModeChoice;
  // Fallback GeoJSON
  geojson?: PanchayatFeatureCollection | null;
  geojsonStatus?: ViewStateMode;
  onRetryGeojson?: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const AgriculturalAdvisoryPage: React.FC<AgriculturalAdvisoryPageProps> = ({
  yearlyClimate,
  dataStatus: _dataStatus,
  onRetryAll: _onRetryAll,
  statesDirectory = [],
  selectedState,
  selectedStateId: _selectedStateId = 'ALL',
  onStateChange,
  districtOptions = [],
  districtsLoading = false,
  selectedDistrictUid,
  selectedDistrictName,
  onDistrictChange,
  availableBlocks = [],
  blocksResponse = null,
  blocksLoading = false,
  selectedBlockId: _selectedBlockId,
  selectedBlock,
  onBlockChange,
  panchayatsInBlock = [],
  panchayatsResponse = null,
  panchayatsLoading = false,
  selectedPanchayat,
  onSelectPanchayat,
  selectedYear,
  onYearChange,
}) => {
  // 1. Three Clear Data Modes: Historical Analysis, Current Conditions, Future Climate Projection
  const initialMode = useMemo<'historical' | 'current' | 'projection'>(() => {
    if (typeof selectedYear === 'number' && selectedYear >= 2027) return 'projection';
    if (selectedYear === 2026) return 'current';
    return 'historical';
  }, [selectedYear]);

  const [advisoryMode, setAdvisoryMode] = useState<'historical' | 'current' | 'projection'>(initialMode);
  const [futureYear, setFutureYear] = useState<FutureProjectionYearChoice>(
    typeof selectedYear === 'number' && selectedYear >= 2027 ? (selectedYear as FutureProjectionYearChoice) : 2028
  );
  const [historicalYear, setHistoricalYear] = useState<HistoricalYearChoice>(
    typeof selectedYear === 'number' && selectedYear <= 2025 ? (selectedYear as HistoricalYearChoice) : 2025
  );
  const [climateScenario, setClimateScenario] = useState<ClimateScenario>('ssp245');

  // Growing Period Selection
  const [periodType, setPeriodType] = useState<'season' | 'month'>('season');
  const [selectedSeason, setSelectedSeason] = useState<AgriculturalSeason>('kharif');
  const [selectedMonth, setSelectedMonth] = useState<number>(6); // Default: June
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<CropCategory | 'All'>('All');
  const [expandedCropId, setExpandedCropId] = useState<string | null>(null);
  const [gpSearch, setGpSearch] = useState('');

  // Reset GP search query when district or block changes
  useEffect(() => {
    setGpSearch('');
  }, [selectedDistrictUid, selectedBlock]);

  // Filter panchayats dynamically by search query
  const filteredAdvisoryPanchayats = useMemo(() => {
    if (!gpSearch.trim()) return panchayatsInBlock;
    const q = gpSearch.trim().toLowerCase();
    return panchayatsInBlock.filter((p) => {
      const name = (p.name || '').toLowerCase();
      const code = String(p.lgdCode || p.code || p.id || '').toLowerCase();
      const blk = (p.block || '').toLowerCase();
      return name.includes(q) || code.includes(q) || blk.includes(q);
    });
  }, [panchayatsInBlock, gpSearch]);

  // Synchronize mode when parent selectedYear changes
  useEffect(() => {
    if (typeof selectedYear === 'number' && selectedYear >= 2027) {
      setAdvisoryMode('projection');
      setFutureYear(selectedYear as FutureProjectionYearChoice);
    } else if (selectedYear === 2026) {
      setAdvisoryMode('current');
    } else {
      setAdvisoryMode('historical');
      if (selectedYear !== '2020-2025') {
        setHistoricalYear(selectedYear as HistoricalYearChoice);
      }
    }
  }, [selectedYear]);

  // Sync mode changes with parent year selector
  const handleModeChange = (newMode: 'historical' | 'current' | 'projection') => {
    setAdvisoryMode(newMode);
    if (!onYearChange) return;
    if (newMode === 'projection') {
      onYearChange(futureYear);
    } else if (newMode === 'current') {
      onYearChange(2026);
    } else {
      onYearChange(historicalYear);
    }
  };

  const handleFutureYearChange = (yr: FutureProjectionYearChoice) => {
    setFutureYear(yr);
    if (advisoryMode === 'projection' && onYearChange) {
      onYearChange(yr);
    }
  };

  const handleHistoricalYearChange = (yr: HistoricalYearChoice) => {
    setHistoricalYear(yr);
    if (advisoryMode === 'historical' && onYearChange) {
      onYearChange(yr);
    }
  };

  // 2. Resolve Active District Record
  const activeDistrictRec: DistrictClimateRecord | null = useMemo(() => {
    if (!yearlyClimate) return null;
    if (selectedDistrictUid && selectedDistrictUid !== 'ALL') {
      const match = yearlyClimate.districts[selectedDistrictUid];
      if (match && match.available) return match;
    }
    if (selectedDistrictName && selectedDistrictName !== 'ALL') {
      const match = Object.values(yearlyClimate.districts).find(
        (d) =>
          d.available &&
          (d.name.toLowerCase() === selectedDistrictName.toLowerCase() ||
            d.uid.toLowerCase() === selectedDistrictName.toLowerCase()) &&
          (selectedState === 'ALL' || d.state.toLowerCase() === selectedState.toLowerCase())
      );
      if (match) return match;
    }
    return null;
  }, [yearlyClimate, selectedDistrictUid, selectedDistrictName, selectedState]);

  // Active Effective Year for Evaluation
  const effectiveYearNum = useMemo(() => {
    if (advisoryMode === 'projection') return futureYear;
    if (advisoryMode === 'current') return 2026;
    return typeof historicalYear === 'number' ? historicalYear : 2025;
  }, [advisoryMode, futureYear, historicalYear]);

  // 3. Build Climate Context for the Selected Location & Mode
  const climateContext: ClimateContextForAdvisory = useMemo(() => {
    // If a verified Gram Panchayat is selected
    if (selectedPanchayat) {
      const pRain = Number(selectedPanchayat.annualRainfallMm ?? activeDistrictRec?.annualRainfallMm ?? 1150);
      const pMeanTemp = Number(selectedPanchayat.meanTempC ?? activeDistrictRec?.meanTempC ?? 25.0);
      const pSw = Number(selectedPanchayat.swMonsoonMm ?? activeDistrictRec?.swMonsoonMm ?? Math.round(pRain * 0.72));
      const pNe = Number(selectedPanchayat.neMonsoonMm ?? activeDistrictRec?.neMonsoonMm ?? Math.round(pRain * 0.16));
      const pMaxTemp = Number(selectedPanchayat.maxTempC ?? activeDistrictRec?.maxTempC ?? (pMeanTemp + 6.5));
      const pMinTemp = Number(selectedPanchayat.minTempC ?? activeDistrictRec?.minTempC ?? Math.max(8, pMeanTemp - 6.5));
      const pRh = Number(selectedPanchayat.meanHumidityPct ?? activeDistrictRec?.meanHumidityPct ?? 65);

      return {
        locationName: `${selectedPanchayat.name} Panchayat`,
        adminLevel: 'Panchayat',
        stateName: selectedState !== 'ALL' ? selectedState : (selectedPanchayat.district || 'India'),
        districtName: selectedPanchayat.district,
        blockName: selectedPanchayat.block,
        panchayatName: selectedPanchayat.name,
        annualRainfallMm: pRain,
        swMonsoonMm: pSw,
        neMonsoonMm: pNe,
        dryRainMm: Math.max(0, pRain - pSw - pNe),
        meanTempC: pMeanTemp,
        maxTempC: pMaxTemp,
        minTempC: pMinTemp,
        meanHumidityPct: pRh,
        heavyRainDays: Number(selectedPanchayat.heavyRainDays ?? 8),
        maxDailyRainMm: Number(selectedPanchayat.maxDailyRainMm ?? 85),
        dataMode: advisoryMode,
        scenario: advisoryMode === 'projection' ? climateScenario : undefined,
        projectedYear: advisoryMode === 'projection' ? effectiveYearNum : undefined,
      };
    }

    // If a District is selected
    if (activeDistrictRec) {
      return {
        locationName:
          selectedBlock !== 'ALL'
            ? `${selectedBlock} Block · ${activeDistrictRec.name}`
            : `${activeDistrictRec.name} District`,
        adminLevel: selectedBlock !== 'ALL' ? 'Block' : 'District',
        stateName: activeDistrictRec.state,
        districtName: activeDistrictRec.name,
        blockName: selectedBlock !== 'ALL' ? selectedBlock : undefined,
        annualRainfallMm: activeDistrictRec.annualRainfallMm ?? 1150,
        swMonsoonMm: activeDistrictRec.swMonsoonMm ?? 820,
        neMonsoonMm: activeDistrictRec.neMonsoonMm ?? 180,
        dryRainMm: activeDistrictRec.dryRainMm ?? 150,
        meanTempC: activeDistrictRec.meanTempC ?? 26.5,
        maxTempC: activeDistrictRec.maxTempC ?? 33.2,
        minTempC: activeDistrictRec.minTempC ?? 19.8,
        meanHumidityPct: activeDistrictRec.meanHumidityPct ?? 68,
        monthlyRain: activeDistrictRec.monthlyRain,
        monthlyTmean: activeDistrictRec.monthlyTmean,
        forecast: activeDistrictRec.forecast,
        dataMode: advisoryMode,
        scenario: advisoryMode === 'projection' ? climateScenario : undefined,
        projectedYear: advisoryMode === 'projection' ? effectiveYearNum : undefined,
        rainUncertaintyRangeMm: activeDistrictRec.rainUncertaintyRangeMm,
        tempUncertaintyRangeC: activeDistrictRec.tempUncertaintyRangeC,
        modelsUsed: activeDistrictRec.modelsUsed,
      };
    }

    // If only a State is selected
    if (selectedState !== 'ALL' && yearlyClimate?.states?.[selectedState]) {
      const st = yearlyClimate.states[selectedState];
      return {
        locationName: `${selectedState} State (Averaged)`,
        adminLevel: 'State',
        stateName: selectedState,
        annualRainfallMm: st.annualRainfallMm,
        swMonsoonMm: st.swMonsoonMm,
        neMonsoonMm: st.neMonsoonMm,
        dryRainMm: Math.max(0, st.annualRainfallMm - st.swMonsoonMm - st.neMonsoonMm),
        meanTempC: st.meanTempC,
        maxTempC: st.meanTempC + 6,
        minTempC: Math.max(10, st.meanTempC - 6),
        meanHumidityPct: st.meanHumidityPct,
        monthlyRain: st.monthlyRain,
        dataMode: advisoryMode,
        scenario: advisoryMode === 'projection' ? climateScenario : undefined,
        projectedYear: advisoryMode === 'projection' ? effectiveYearNum : undefined,
      };
    }

    // Default National Climate Baseline
    return {
      locationName: 'India National Average',
      adminLevel: 'India',
      stateName: 'India',
      annualRainfallMm: 1180,
      swMonsoonMm: 850,
      neMonsoonMm: 160,
      dryRainMm: 170,
      meanTempC: 25.4,
      maxTempC: 32.5,
      minTempC: 18.2,
      meanHumidityPct: 65,
      dataMode: advisoryMode,
      scenario: advisoryMode === 'projection' ? climateScenario : undefined,
      projectedYear: advisoryMode === 'projection' ? effectiveYearNum : undefined,
    };
  }, [
    selectedPanchayat,
    activeDistrictRec,
    selectedState,
    selectedBlock,
    yearlyClimate,
    advisoryMode,
    climateScenario,
    effectiveYearNum,
  ]);

  // 4. Evaluate Crop Recommendations
  const cropRecommendations: CropRecommendationResult[] = useMemo(() => {
    const periodParam = {
      type: periodType,
      value: periodType === 'season' ? selectedSeason : selectedMonth,
    };
    return getRankedCropRecommendations(climateContext, periodParam, activeCategoryFilter);
  }, [climateContext, periodType, selectedSeason, selectedMonth, activeCategoryFilter]);

  // Counts by Suitability Tier
  const tierCounts = useMemo(() => {
    let highly = 0;
    let suitable = 0;
    let less = 0;
    cropRecommendations.forEach((r) => {
      if (r.tier === 'Highly Suitable') highly++;
      else if (r.tier === 'Suitable') suitable++;
      else less++;
    });
    return { highly, suitable, less, total: cropRecommendations.length };
  }, [cropRecommendations]);

  const handleQuickState = (stateName: string) => {
    onStateChange(stateName);
  };

  const isLocationConfigured = selectedState !== 'ALL' && selectedDistrictUid !== 'ALL';

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 lg:p-6 text-slate-100">
      {/* 1. Page Header & Core Purpose */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400 border border-teal-500/30">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Crop Suitability Advisory
                <span className="text-xs font-normal text-teal-400 border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 rounded-full">
                  {advisoryMode === 'projection' ? 'Future-Year Crop Suitability Prediction' : 'Location-Based Crop Recommendation'}
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                {advisoryMode === 'projection'
                  ? `Predicting future crop suitability for ${futureYear} under CMIP6 multi-model high-resolution projections (${climateScenario.toUpperCase()}).`
                  : 'Evaluating crop performance against empirical meteorological baselines and validated ICAR environmental envelopes.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 py-1.5 text-slate-300">
            <Compass className="h-3.5 w-3.5 text-teal-400" />
            Scope:{' '}
            <strong className="text-white">
              {selectedPanchayat
                ? 'Gram Panchayat'
                : selectedBlock !== 'ALL'
                  ? 'Block'
                  : selectedDistrictUid !== 'ALL'
                    ? 'District'
                    : selectedState !== 'ALL'
                      ? 'State'
                      : 'National'}
            </strong>
          </span>
          <Badge variant={advisoryMode === 'projection' ? 'demo' : 'verified'}>
            {advisoryMode === 'projection' ? 'CMIP6 High-Res Ensemble' : 'ICAR / FAO Calibrated'}
          </Badge>
        </div>
      </div>

      {/* 2. Step 1: Cascading Location Selection */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <MapPin className="h-4 w-4 text-teal-400" />
            <span>Step 1: Select Location (India → State → District → Block → Panchayat)</span>
          </div>
          {isLocationConfigured && (
            <button
              type="button"
              onClick={() => onStateChange('ALL')}
              className="text-xs text-slate-400 hover:text-teal-300 transition-colors"
            >
              Reset Location
            </button>
          )}
        </div>

        {/* Cascading Location Row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Level 1: Country */}
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              1. Country
            </label>
            <div className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 text-xs font-semibold text-slate-200">
              <Globe2 className="h-3.5 w-3.5 text-teal-400 shrink-0" />
              <span>India</span>
            </div>
          </div>

          {/* Level 2: State */}
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              2. State / UT <span className="text-teal-400">*</span>
            </label>
            <select
              aria-label="Select State"
              value={selectedState === 'ALL' ? '' : selectedState}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  onStateChange('ALL');
                } else {
                  const match = statesDirectory.find((s) => s.name === val || s.stateId === val);
                  onStateChange(match?.name ?? val, match?.stateId);
                }
              }}
              className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60"
            >
              <option value="">-- Select State (36 States & UTs) --</option>
              {statesDirectory.map((s) => (
                <option key={s.stateId || s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Level 3: District */}
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              3. District <span className="text-teal-400">*</span>
            </label>
            <select
              aria-label="Select District"
              disabled={selectedState === 'ALL' || districtsLoading}
              value={selectedDistrictUid === 'ALL' ? '' : selectedDistrictUid}
              onChange={(e) => {
                const uid = e.target.value;
                if (!uid) {
                  onDistrictChange('ALL', 'ALL', 'ALL');
                } else {
                  const match = districtOptions.find((d) => d.uid === uid);
                  if (match) {
                    onDistrictChange(match.uid, match.name, match.dtCode);
                  }
                }
              }}
              className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <option value="">
                {selectedState === 'ALL'
                  ? 'Select a state first'
                  : districtsLoading
                    ? 'Loading districts...'
                    : `-- Select District (${districtOptions.length}) --`}
              </option>
              {districtOptions.map((d) => (
                <option key={d.uid} value={d.uid}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Level 4: Block (Optional) */}
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              4. Block / Taluk <span className="text-slate-500 font-normal">(Optional)</span>
            </label>
            <select
              aria-label="Select Block"
              disabled={selectedDistrictUid === 'ALL' || blocksLoading}
              value={selectedBlock === 'ALL' ? '' : selectedBlock}
              onChange={(e) => {
                const bVal = e.target.value;
                onBlockChange(bVal ? bVal : 'ALL');
              }}
              className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <option value="">
                {selectedDistrictUid === 'ALL'
                  ? 'Select a district first'
                  : blocksLoading
                    ? 'Loading blocks...'
                    : availableBlocks.length > 0
                      ? selectedBlock !== 'ALL'
                        ? `-- All Blocks (${availableBlocks.length}) --`
                        : `-- Select Block (${availableBlocks.length} available) --`
                      : blocksResponse && !blocksResponse.available && blocksResponse.message
                        ? blocksResponse.message
                        : 'Block mapping is unavailable for this district'}
              </option>
              {availableBlocks.map((b) => (
                <option key={b.blockId || b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Level 5: Panchayat (Optional) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-400">
                5. Gram Panchayat <span className="text-slate-500 font-normal">(Optional)</span>
              </label>
              {selectedDistrictUid !== 'ALL' && panchayatsInBlock.length > 15 && (
                <span className="text-[10px] text-teal-400">
                  {filteredAdvisoryPanchayats.length} of {panchayatsInBlock.length}
                </span>
              )}
            </div>
            {selectedDistrictUid !== 'ALL' && panchayatsInBlock.length > 15 && (
              <input
                type="text"
                value={gpSearch}
                onChange={(e) => setGpSearch(e.target.value)}
                placeholder="Search GP by name / LGD..."
                className="w-full mb-1.5 h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-[11px] text-slate-200 placeholder:text-slate-500 outline-none focus:border-teal-500/60"
              />
            )}
            <select
              aria-label="Select Panchayat"
              disabled={selectedDistrictUid === 'ALL' || panchayatsLoading}
              value={selectedPanchayat?.id ?? ''}
              onChange={(e) => {
                const pid = e.target.value;
                if (!pid) {
                  onSelectPanchayat(null);
                } else {
                  const match = panchayatsInBlock.find((p) => p.id === pid);
                  if (match) onSelectPanchayat(match);
                }
              }}
              className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <option value="">
                {selectedDistrictUid === 'ALL'
                  ? 'Select a district first'
                  : panchayatsLoading
                    ? 'Loading Gram Panchayats...'
                    : panchayatsInBlock.length > 0
                      ? selectedPanchayat
                        ? `-- All Panchayats (${panchayatsInBlock.length}) --`
                        : selectedBlock !== 'ALL'
                          ? `-- Select Gram Panchayat (${panchayatsInBlock.length} in ${selectedBlock}) --`
                          : `-- Select Gram Panchayat (${panchayatsInBlock.length} in district) --`
                      : panchayatsResponse && !panchayatsResponse.available && panchayatsResponse.message
                        ? panchayatsResponse.message
                        : selectedBlock !== 'ALL'
                          ? `No Gram Panchayats mapped for ${selectedBlock}`
                          : 'Gram Panchayat mapping is unavailable for this district'}
              </option>
              {filteredAdvisoryPanchayats.map((p) => {
                const lgdStr = p.lgdCode || p.code ? ` (LGD: ${p.lgdCode || p.code})` : '';
                const blkStr = p.block && selectedBlock === 'ALL' ? ` · ${p.block}` : '';
                return (
                  <option key={p.id} value={p.id}>
                    {p.name}{lgdStr}{blkStr}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Quick State Chips */}
        {selectedState === 'ALL' && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-400">
            <span className="text-slate-300 font-medium">Quick select agricultural state:</span>
            {['Telangana', 'Punjab', 'Maharashtra', 'Uttar Pradesh', 'Madhya Pradesh', 'Kerala', 'Karnataka', 'Andhra Pradesh'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => handleQuickState(st)}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 py-0.5 text-[11px] text-teal-300 hover:bg-teal-500/15 hover:border-teal-500/40 transition-colors"
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Step 2: Three Distinct Data Modes & Growing Period */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Calendar className="h-4 w-4 text-teal-400" />
            <span>Step 2: Choose Analysis Mode & Growing Period</span>
          </div>

          {/* 3 Clear Modes Toggle */}
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => handleModeChange('projection')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-all ${
                advisoryMode === 'projection'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
              Future Climate Projection (2027–2032)
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('historical')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-all ${
                advisoryMode === 'historical'
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Calendar className="h-3.5 w-3.5 text-teal-400" />
              Historical Analysis (2020–2025)
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('current')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-all ${
                advisoryMode === 'current'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Current Conditions (2026 YTD)
            </button>
          </div>
        </div>

        {/* Mode-Specific Banner */}
        {advisoryMode === 'projection' ? (
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
            <TrendingUp className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-amber-300">
                Future Climate Projection Mode Activated ({futureYear} · {climateScenario.toUpperCase()})
              </div>
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Crop suitability below is evaluated using the <strong>Open-Meteo CMIP6 High-Res Ensemble</strong> (CMCC_CM2_VHR4, EC_Earth3P_HR, MRI_AGCM3_2_S) under IPCC AR6 scenarios. Projections represent decadal climate change estimates to assess future thermal stress, monsoonal shifts, and water budgeting.
              </p>
            </div>
          </div>
        ) : advisoryMode === 'current' ? (
          <div className="rounded-lg border border-sky-500/35 bg-sky-500/10 p-3 text-xs text-sky-200 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-semibold text-sky-300">Current Conditions Mode (2026 YTD):</span>
              <p className="text-[11.5px] text-slate-300">
                Calibrated on empirical observations through Nov 25, 2026 with 14-day NWP short-range forecast integration.
              </p>
            </div>
          </div>
        ) : null}

        {/* Year, Scenario & Season Row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Year Selector (Context-Aware by Mode) */}
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              {advisoryMode === 'projection'
                ? 'Future Projection Year'
                : advisoryMode === 'current'
                  ? 'Observation Year'
                  : 'Historical Year / Baseline'}
            </label>
            {advisoryMode === 'projection' ? (
              <select
                aria-label="Future Projection Year"
                value={futureYear}
                onChange={(e) => handleFutureYearChange(Number(e.target.value) as FutureProjectionYearChoice)}
                className="w-full h-9 rounded-lg border border-amber-500/50 bg-[var(--bg-surface-inset)] px-3 text-xs text-amber-200 font-medium outline-none focus:border-amber-400"
              >
                <option value="2027">2027 (CMIP6 High-Res Multi-Model Ensemble)</option>
                <option value="2028">2028 (CMIP6 Projection)</option>
                <option value="2029">2029 (CMIP6 Projection)</option>
                <option value="2030">2030 (CMIP6 Near-Term Decadal Horizon)</option>
                <option value="2031">2031 (CMIP6 Projection)</option>
                <option value="2032">2032 (CMIP6 Projection)</option>
              </select>
            ) : advisoryMode === 'current' ? (
              <div className="flex h-9 items-center gap-2 rounded-lg border border-sky-500/40 bg-[var(--bg-surface-inset)] px-3 text-xs font-semibold text-sky-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>2026 (Observed YTD to Nov 25)</span>
              </div>
            ) : (
              <select
                aria-label="Historical Year"
                value={historicalYear}
                onChange={(e) => {
                  const val = e.target.value;
                  handleHistoricalYearChange(val === '2020-2025' ? '2020-2025' : (Number(val) as HistoricalYearChoice));
                }}
                className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 text-xs text-slate-200 outline-none focus:border-teal-500/60"
              >
                <option value="2025">2025 (Latest Verified Full Year)</option>
                <option value="2024">2024 Reanalysis</option>
                <option value="2023">2023 Reanalysis</option>
                <option value="2022">2022 Reanalysis</option>
                <option value="2021">2021 Reanalysis</option>
                <option value="2020">2020 Reanalysis</option>
                <option value="2020-2025">2020–2025 (6-Year Climatological Baseline)</option>
              </select>
            )}
          </div>

          {/* 2. Climate Scenario Selector (Only for Projection Mode) */}
          {advisoryMode === 'projection' ? (
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                IPCC AR6 Climate Scenario
              </label>
              <select
                aria-label="Climate Scenario"
                value={climateScenario}
                onChange={(e) => setClimateScenario(e.target.value as ClimateScenario)}
                className="w-full h-9 rounded-lg border border-amber-500/50 bg-[var(--bg-surface-inset)] px-3 text-xs text-amber-200 font-medium outline-none focus:border-amber-400"
              >
                <option value="ssp245">SSP2-4.5 (Middle of the Road · Moderate Mitigation)</option>
                <option value="ssp585">SSP5-8.5 (High Emissions · Accelerated Warming)</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Data Provenance
              </label>
              <div className="flex h-9 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 text-xs text-slate-300">
                {advisoryMode === 'current' ? 'ERA5 + 14-Day NWP' : 'NASA POWER / IMD ERA5'}
              </div>
            </div>
          )}

          {/* 3. Season / Month Selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-400">
                Growing Season / Month
              </label>
              <div className="flex items-center gap-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => setPeriodType('season')}
                  className={periodType === 'season' ? 'text-teal-400 font-semibold' : 'text-slate-500 hover:text-slate-300'}
                >
                  Season
                </button>
                <span className="text-slate-600">|</span>
                <button
                  type="button"
                  onClick={() => setPeriodType('month')}
                  className={periodType === 'month' ? 'text-teal-400 font-semibold' : 'text-slate-500 hover:text-slate-300'}
                >
                  Month
                </button>
              </div>
            </div>

            {periodType === 'season' ? (
              <select
                aria-label="Select Season"
                value={selectedSeason}
                onChange={(e) => setSelectedSeason(e.target.value as AgriculturalSeason)}
                className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 text-xs text-slate-200 outline-none focus:border-teal-500/60"
              >
                <option value="kharif">Kharif Season (Monsoon: Jun – Oct)</option>
                <option value="rabi">Rabi Season (Winter: Oct – Mar)</option>
                <option value="zaid">Zaid Season (Summer: Mar – Jun)</option>
                <option value="annual">Annual / Perennial (Whole Year)</option>
              </select>
            ) : (
              <select
                aria-label="Select Sowing Month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3 text-xs text-slate-200 outline-none focus:border-teal-500/60"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m} (Month {idx + 1}) — {idx + 1 >= 6 && idx + 1 <= 10 ? 'Kharif Window' : idx + 1 >= 10 || idx + 1 <= 3 ? 'Rabi Window' : 'Zaid Window'}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 4. Action Button */}
          <div className="flex flex-col justify-end">
            <button
              type="button"
              className={`w-full h-9 rounded-lg px-4 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all ${
                advisoryMode === 'projection'
                  ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/20'
                  : 'bg-teal-500 hover:bg-teal-400 text-slate-950 shadow-teal-500/20'
              }`}
            >
              {advisoryMode === 'projection' ? (
                <>
                  <Sparkles className="h-4 w-4" />
                  Predict Suitable Crops ({futureYear})
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Get Crop Recommendations
                </>
              )}
            </button>
          </div>
        </div>

        {/* Climate Metrics & Context Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className={`h-4 w-4 shrink-0 ${advisoryMode === 'projection' ? 'text-amber-400' : 'text-teal-400'}`} />
            <span className="text-slate-300">
              Evaluation Target:{' '}
              <strong className="text-white font-semibold">{climateContext.locationName}</strong>{' '}
              ({climateContext.adminLevel} Scale ·{' '}
              {advisoryMode === 'projection' ? `Projected Year ${futureYear}` : advisoryMode === 'current' ? 'Current 2026' : `Historical ${historicalYear}`})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
            <span>
              {advisoryMode === 'projection' ? 'Projected Rain:' : 'Expected Rain:'}{' '}
              <strong className="text-sky-300">
                {periodType === 'season' && selectedSeason === 'kharif'
                  ? (climateContext.swMonsoonMm ?? 0).toFixed(0)
                  : periodType === 'season' && selectedSeason === 'rabi'
                    ? (climateContext.neMonsoonMm ?? 0).toFixed(0)
                    : (climateContext.annualRainfallMm ?? 0).toFixed(0)}{' '}
                mm
              </strong>
              {activeDistrictRec?.rainUncertaintyRangeMm && advisoryMode === 'projection' && (
                <span className="text-slate-500 text-[10px] ml-1">
                  ({activeDistrictRec.rainUncertaintyRangeMm[0]}–{activeDistrictRec.rainUncertaintyRangeMm[1]} mm)
                </span>
              )}
            </span>
            <span>
              {advisoryMode === 'projection' ? 'Projected Mean Temp:' : 'Mean Temp:'}{' '}
              <strong className="text-teal-300">
                {(climateContext.meanTempC ?? 25).toFixed(1)} °C
              </strong>
              {activeDistrictRec?.tempUncertaintyRangeC && advisoryMode === 'projection' && (
                <span className="text-slate-500 text-[10px] ml-1">
                  ({activeDistrictRec.tempUncertaintyRangeC[0]}–{activeDistrictRec.tempUncertaintyRangeC[1]} °C)
                </span>
              )}
            </span>
            <span>
              Peak Temp:{' '}
              <strong className="text-amber-300">
                {((climateContext.maxTempC ?? 32) + (advisoryMode === 'projection' && climateScenario === 'ssp585' ? 0.6 : 0.0)).toFixed(1)} °C
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* 4. Category Filter Bar & Summary Counters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Category Filters */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-400 text-xs flex items-center gap-1 mr-1">
            <Filter className="h-3 w-3" /> Filter:
          </span>
          {[
            'All',
            'Cereals & Millets',
            'Pulses',
            'Oilseeds',
            'Cash & Commercial',
            'Spices & Plantation',
            'Vegetables & Melons',
          ].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategoryFilter(cat as CropCategory | 'All')}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${
                activeCategoryFilter === cat
                  ? advisoryMode === 'projection'
                    ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                    : 'bg-teal-500 text-slate-900 font-semibold shadow-sm'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-slate-300 hover:text-white hover:border-slate-500'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Tier Counters */}
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-emerald-300 font-medium">
            Highly Suitable: <strong>{tierCounts.highly}</strong>
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-teal-500/15 border border-teal-500/30 px-2 py-0.5 text-teal-300 font-medium">
            Suitable: <strong>{tierCounts.suitable}</strong>
          </span>
          {tierCounts.less > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-amber-300 font-medium">
              Less Suitable: <strong>{tierCounts.less}</strong>
            </span>
          )}
        </div>
      </div>

      {/* 5. Main Result: Ranked Recommended / Predicted Crops */}
      <div className="space-y-4">
        {cropRecommendations.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-slate-400">
            No crops matched the selected category filter. Please choose "All" or a different category.
          </div>
        ) : (
          cropRecommendations.map((rec, index) => {
            const isExpanded = expandedCropId === rec.crop.id;
            const isHighlySuitable = rec.tier === 'Highly Suitable';
            const isSuitable = rec.tier === 'Suitable';

            const borderClass = isHighlySuitable
              ? 'border-emerald-500/40 bg-gradient-to-r from-emerald-950/20 to-[var(--bg-surface)]'
              : isSuitable
                ? 'border-teal-500/30 bg-[var(--bg-surface)]'
                : 'border-amber-500/30 bg-[var(--bg-surface)]';

            const badgeBg = isHighlySuitable
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              : isSuitable
                ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

            return (
              <div
                key={rec.crop.id}
                className={`rounded-xl border p-4 sm:p-5 transition-all shadow-sm ${borderClass}`}
              >
                {/* Header Row: Rank, Crop Name, Score & Badges */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-slate-300 border border-slate-700">
                      #{index + 1}
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-white flex items-center gap-2">
                        {rec.crop.name}
                        <span className="text-[11px] font-normal text-slate-400 border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 py-0.5 rounded">
                          {rec.crop.category}
                        </span>
                        {rec.isProjection && (
                          <span className="text-[10.5px] font-mono text-amber-300 border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 rounded">
                            {rec.projectedYear} Proj ({rec.scenario?.toUpperCase()})
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Duration: ~{rec.crop.harvestDurationDays} days · Water demand: {rec.crop.waterNeed}
                      </p>
                    </div>
                  </div>

                  {/* Suitability Score Pill */}
                  <div className="flex items-center gap-2">
                    <div className={`flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold ${badgeBg}`}>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{rec.tier}</span>
                      <span className="font-mono ml-1 text-white">({rec.score}/100)</span>
                    </div>
                  </div>
                </div>

                {/* Explanation Section */}
                <div className="mt-3.5 space-y-2">
                  <div className={`text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 ${rec.isProjection ? 'text-amber-400' : 'text-teal-400'}`}>
                    <Info className="h-3.5 w-3.5" />
                    {rec.isProjection
                      ? `Why this crop is projected to be suitable in ${rec.projectedYear} (${climateContext.locationName}):`
                      : `Why this crop is suitable for ${climateContext.locationName}:`}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                    {/* Rainfall Explanation */}
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3 space-y-1">
                      <div className="flex items-center gap-1.5 font-medium text-slate-200">
                        <CloudRain className="h-4 w-4 text-sky-400 shrink-0" />
                        <span>{rec.isProjection ? 'Projected Rainfall' : 'Rainfall Compatibility'}</span>
                      </div>
                      <p className="text-[11.5px] text-slate-300 leading-relaxed">
                        {rec.rainfallFit.explanation}
                      </p>
                      <div className="text-[10.5px] font-mono text-slate-400 pt-0.5">
                        Projected: {rec.rainfallFit.expectedMm} mm · Ideal: {rec.crop.rOptMin}–{rec.crop.rOptMax} mm
                      </div>
                    </div>

                    {/* Temperature Explanation */}
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3 space-y-1">
                      <div className="flex items-center gap-1.5 font-medium text-slate-200">
                        <Thermometer className="h-4 w-4 text-teal-400 shrink-0" />
                        <span>{rec.isProjection ? 'Projected Thermal Window' : 'Thermal Window'}</span>
                      </div>
                      <p className="text-[11.5px] text-slate-300 leading-relaxed">
                        {rec.temperatureFit.explanation}
                      </p>
                      <div className="text-[10.5px] font-mono text-slate-400 pt-0.5">
                        Projected Mean: {rec.temperatureFit.observedC} °C · Optimal: {rec.crop.tOptMin}–{rec.crop.tOptMax} °C
                      </div>
                    </div>

                    {/* Water & Irrigation Strategy */}
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3 space-y-1">
                      <div className="flex items-center gap-1.5 font-medium text-slate-200">
                        <Droplets className="h-4 w-4 text-blue-400 shrink-0" />
                        <span>Water & Irrigation Demand</span>
                      </div>
                      <p className="text-[11.5px] text-slate-300 leading-relaxed">
                        {rec.waterFit.explanation}
                      </p>
                      <div className="text-[10.5px] font-mono text-slate-400 pt-0.5">
                        Demand Level: {rec.crop.waterNeed}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Practical Farming Guidance Grid */}
                <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                  {/* Sowing Period */}
                  <div className="space-y-0.5">
                    <span className="block text-[11px] font-medium text-slate-400">
                      📅 Recommended Sowing Window
                    </span>
                    <span className="text-slate-200 font-medium text-[11.5px]">
                      {rec.sowingWindow}
                    </span>
                  </div>

                  {/* Weather / Climate Risks */}
                  <div className="space-y-0.5">
                    <span className="block text-[11px] font-medium text-amber-300 flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> {rec.isProjection ? 'Projected Climate Risks' : 'Key Weather Risks'}
                    </span>
                    <span className="text-slate-300 text-[11.5px] leading-relaxed">
                      {rec.weatherRisks}
                    </span>
                  </div>

                  {/* Actionable Advice */}
                  <div className="space-y-0.5">
                    <span className="block text-[11px] font-medium text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> {rec.isProjection ? 'Future Adaptation Strategy' : 'Practical Farm Advice'}
                    </span>
                    <span className="text-slate-300 text-[11.5px] leading-relaxed">
                      {rec.practicalAdvice}
                    </span>
                  </div>
                </div>

                {/* Expandable Technical Parameters */}
                <div className="mt-3 pt-2 text-right">
                  <button
                    type="button"
                    onClick={() => setExpandedCropId(isExpanded ? null : rec.crop.id)}
                    className={`text-[11px] transition-colors inline-flex items-center gap-1 ${
                      rec.isProjection ? 'text-amber-400 hover:text-amber-300' : 'text-teal-400 hover:text-teal-300'
                    }`}
                  >
                    {isExpanded ? 'Hide Technical Parameters' : 'View Agronomic & Climate Parameters'}
                    <ChevronRight className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                  </button>

                  {isExpanded && (
                    <div className="mt-2.5 text-left rounded-lg border border-[var(--border-subtle)] bg-[#070B15] p-3 text-xs font-mono space-y-1.5 text-slate-300">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <span className="text-[10px] text-slate-500 block font-sans">Optimal Temp:</span>
                          <span className="text-teal-300">{rec.crop.tOptMin}° – {rec.crop.tOptMax}°C</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-sans">Absolute Temp:</span>
                          <span className="text-slate-300">{rec.crop.tAbsMin}° – {rec.crop.tAbsMax}°C</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-sans">Optimal Water:</span>
                          <span className="text-sky-300">{rec.crop.rOptMin} – {rec.crop.rOptMax} mm</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-sans">
                            {rec.isProjection ? 'Projected Spread:' : 'Seasons Calibrated:'}
                          </span>
                          <span className="text-amber-300">
                            {rec.isProjection && rec.projectedRainUncertaintyRangeMm
                              ? `${rec.projectedRainUncertaintyRangeMm[0]}–${rec.projectedRainUncertaintyRangeMm[1]} mm`
                              : rec.crop.seasons.join(', ').toUpperCase()}
                          </span>
                        </div>
                      </div>
                      {rec.scenarioExplanation && (
                        <div className="pt-2 text-[10.5px] text-slate-400 border-t border-slate-800 font-sans">
                          {rec.scenarioExplanation}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 6. Scientific Integrity & Data Transparency Notice */}
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs text-amber-200/90 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <strong className="font-semibold text-amber-200">Scientific Integrity Notice on Future Projections:</strong>
          <p className="text-slate-300 text-[11.5px]">
            Future crop suitability predictions are evaluated using official high-resolution CMIP6 model projections (Open-Meteo High-Res Ensemble: <code>CMCC_CM2_VHR4</code>, <code>EC_Earth3P_HR</code>, <code>MRI_AGCM3_2_S</code>) under IPCC AR6 Shared Socioeconomic Pathways (SSP2-4.5 and SSP5-8.5). Projected values represent multi-model climate change trends, not daily weather observations or short-term forecasts. Local soil test results (pH, drainage, NPK) should be verified with your nearest Krishi Vigyan Kendra (KVK).
          </p>
        </div>
      </div>
    </div>
  );
};
