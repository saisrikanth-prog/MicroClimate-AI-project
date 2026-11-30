import { useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useClimateData } from './hooks/useClimateData';
import {
  DataModeChoice,
  ForecastPeriodHorizon,
  MapLayerMetric,
  SeasonFilter,
  SubAdminLayerMode,
  TemporalPeriodMode,
  WeatherParameter,
  YearChoice,
} from './types/climate';
import { Sidebar } from './components/layout/Sidebar';
import { TopNav } from './components/layout/TopNav';
import { OverviewDashboard } from './pages/OverviewDashboard';
import { ClimateMapPage } from './pages/ClimateMapPage';
import { ClimateAnalyticsPage } from './pages/ClimateAnalyticsPage';
import { ClusteringCentrePage } from './pages/ClusteringCentrePage';
import { ModelEvaluationPage } from './pages/ModelEvaluationPage';
import { AgriculturalAdvisoryPage } from './pages/AgriculturalAdvisoryPage';

function AppShell() {
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [selectedStateId, setSelectedStateId] = useState<string>('ALL');
  const [selectedDistrictUid, setSelectedDistrictUid] = useState<string>('ALL');
  const [selectedDistrictCode, setSelectedDistrictCode] =
    useState<string>('ALL');
  const [selectedDistrictName, setSelectedDistrictName] =
    useState<string>('ALL');
  const [selectedBlockId, setSelectedBlockId] = useState<string>('ALL');
  const [selectedBlock, setSelectedBlock] = useState<string>('ALL');
  const [subLayerMode, setSubLayerMode] = useState<SubAdminLayerMode>('blocks');
  const [selectedSubdistrictId, setSelectedSubdistrictId] = useState<string>('ALL');
  const [selectedVillageCode, setSelectedVillageCode] = useState<string>('ALL');
  const [temporalMode, setTemporalMode] = useState<TemporalPeriodMode>('historical');
  const [selectedYear, setSelectedYear] = useState<YearChoice>(2025);
  const [forecastHorizon, setForecastHorizon] = useState<ForecastPeriodHorizon>('14d');
  const [dataMode, setDataMode] = useState<DataModeChoice>('historical');

  const [selectedSeason, setSelectedSeason] = useState<SeasonFilter>('annual');
  const [layerMetric, setLayerMetric] = useState<MapLayerMetric>('cluster');
  const [weatherParam, setWeatherParam] = useState<WeatherParameter>('all');
  const [activeClusterFilter, setActiveClusterFilter] = useState<number | null>(
    null
  );

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const {
    analytics,
    nationalAnalytics,
    statesDirectory,
    indiaStatesGeojson,
    indiaError,
    reloadIndiaStates,
    stateDistrictsGeojson,
    districtsLoading,
    districtsError,
    reloadStateDistricts,
    blocksResponse,
    blocksLoading,
    subdistrictsResponse,
    subdistrictsLoading,
    panchayatsResponse,
    panchayatsLoading,
    villagesResponse,
    villagesLoading,
    panIndiaCoverage,
    yearlyClimate,
    yearError,
    reloadYearData,
    geojson,
    status,
    reloadGeojson,
    selectedPanchayat,
    setSelectedPanchayat,
    climateDiscoveryResult,
    climateDiscoveryLoading,
    manualK,
    setManualK,
    discoveryAlgorithm,
    setDiscoveryAlgorithm,
    reloadClimateDiscovery,
    getBlocksForDistrict,
    overallDataStatus,
  } = useClimateData(
    selectedState,
    selectedStateId,
    selectedDistrictUid,
    selectedDistrictCode,
    selectedDistrictName,
    selectedBlockId,
    selectedBlock,
    selectedYear
  );

  // Cascading District options strictly belonging to selectedState
  const districtOptions = useMemo(() => {
    if (selectedState === 'ALL' || !stateDistrictsGeojson) return [];
    return stateDistrictsGeojson.features
      .map((f) => ({
        uid: f.properties.uid,
        name: f.properties.name,
        dtCode: f.properties.dtCode,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedState, stateDistrictsGeojson]);

  // Cascading Blocks returned from backend by district ID
  const availableBlocks = useMemo(() => {
    if (!blocksResponse || !blocksResponse.available) return [];
    return blocksResponse.blocks;
  }, [blocksResponse]);

  // Cascading Panchayats returned from backend by block ID
  const panchayatsInBlock = useMemo(() => {
    if (!panchayatsResponse || !panchayatsResponse.available) return [];
    return panchayatsResponse.panchayats;
  }, [panchayatsResponse]);

  // Cascading Handlers (Store actual administrative IDs & reset all children)
  const handleStateChange = (stateNameOrAll: string, explicitStateId?: string) => {
    if (!stateNameOrAll || stateNameOrAll === 'ALL') {
      setSelectedState('ALL');
      setSelectedStateId('ALL');
    } else {
      const normKey = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
      const targetNorm = normKey(stateNameOrAll);
      const found = statesDirectory.find(
        (s) =>
          s.stateId === stateNameOrAll ||
          s.stateCode === stateNameOrAll ||
          s.name.toLowerCase() === stateNameOrAll.toLowerCase() ||
          s.slug === stateNameOrAll ||
          normKey(s.name) === targetNorm ||
          targetNorm.includes(normKey(s.name))
      );
      setSelectedState(found?.name ?? stateNameOrAll);
      setSelectedStateId(found?.stateId ?? explicitStateId ?? stateNameOrAll);
    }
    setSelectedDistrictUid('ALL');
    setSelectedDistrictCode('ALL');
    setSelectedDistrictName('ALL');
    setSelectedBlockId('ALL');
    setSelectedBlock('ALL');
    setSelectedSubdistrictId('ALL');
    setSelectedVillageCode('ALL');
    setSelectedPanchayat(null);
  };

  const handleDistrictChange = (
    uid: string,
    name: string,
    explicitDtCode?: string
  ) => {
    if (uid === 'ALL' || name === 'ALL') {
      setSelectedDistrictUid('ALL');
      setSelectedDistrictCode('ALL');
      setSelectedDistrictName('ALL');
    } else {
      const match = districtOptions.find(
        (d) => d.uid === uid || d.name === name
      );
      setSelectedDistrictUid(match?.uid ?? uid);
      setSelectedDistrictCode(explicitDtCode ?? match?.dtCode ?? uid);
      setSelectedDistrictName(match?.name ?? name);
    }
    setSelectedBlockId('ALL');
    setSelectedBlock('ALL');
    setSelectedSubdistrictId('ALL');
    setSelectedVillageCode('ALL');
    setSelectedPanchayat(null);
  };

  const handleBlockChange = (blockIdOrName: string) => {
    let newBlockName = 'ALL';
    let newBlockId = 'ALL';
    if (!blockIdOrName || blockIdOrName === 'ALL') {
      setSelectedBlockId('ALL');
      setSelectedBlock('ALL');
    } else {
      const match = availableBlocks.find(
        (b) => b.blockId === blockIdOrName || b.name === blockIdOrName
      );
      newBlockId = match?.blockId ?? blockIdOrName;
      newBlockName = match?.name ?? blockIdOrName;
      setSelectedBlockId(newBlockId);
      setSelectedBlock(newBlockName);
    }
    setSelectedVillageCode('ALL');

    // If a user selects a block after selecting a panchayat:
    // If the panchayat belongs to that block, keep it selected.
    // If it does not belong, reset the panchayat selection.
    // If the block is cleared ('ALL'), preserve the selected panchayat.
    if (selectedPanchayat) {
      if (newBlockName !== 'ALL') {
        const norm = (s?: string) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const pBlock = norm(selectedPanchayat.block);
        const bNorm = norm(newBlockName);
        const matches = pBlock === bNorm || pBlock.includes(bNorm) || bNorm.includes(pBlock);
        if (!matches) {
          setSelectedPanchayat(null);
        }
      }
    }
  };

  const handleTemporalModeChange = (mode: TemporalPeriodMode) => {
    setTemporalMode(mode);
    if (mode === 'historical') {
      setDataMode('historical');
      if (selectedYear === 2026 || (typeof selectedYear === 'number' && selectedYear >= 2027)) {
        setSelectedYear(2025);
      }
    } else if (mode === 'current') {
      setDataMode('current');
      setSelectedYear(2026);
    } else if (mode === 'forecast') {
      setDataMode('forecast');
      setSelectedYear(2026);
    } else if (mode === 'projection') {
      setDataMode('projection');
      if (typeof selectedYear !== 'number' || selectedYear < 2027) {
        setSelectedYear(2028);
      }
    }
  };

  const handleYearChange = (yr: YearChoice) => {
    setSelectedYear(yr);
    if (yr === 2026) {
      if (temporalMode !== 'forecast') {
        setTemporalMode('current');
        setDataMode('current');
      }
    } else if (typeof yr === 'number' && yr >= 2027) {
      setTemporalMode('projection');
      setDataMode('projection');
    } else {
      setTemporalMode('historical');
      setDataMode('historical');
    }
  };

  const handleDataModeChange = (mode: DataModeChoice) => {
    handleTemporalModeChange(mode);
  };

  const handleResetAll = () => {
    setSelectedState('ALL');
    setSelectedStateId('ALL');
    setSelectedDistrictUid('ALL');
    setSelectedDistrictCode('ALL');
    setSelectedDistrictName('ALL');
    setSelectedBlockId('ALL');
    setSelectedBlock('ALL');
    setSelectedSubdistrictId('ALL');
    setSelectedVillageCode('ALL');
    setSelectedPanchayat(null);
    setSelectedSeason('annual');
    setLayerMetric('cluster');
    setWeatherParam('all');
    setActiveClusterFilter(null);
  };

  const handleKeralaDistrictByName = (districtName: string) => {
    handleStateChange('Kerala', '32');
    if (districtName === 'ALL') {
      handleDistrictChange('ALL', 'ALL', 'ALL');
      return;
    }
    const keralaMatch = yearlyClimate
      ? Object.values(yearlyClimate.districts).find(
          (rec) =>
            rec.state === 'Kerala' &&
            rec.name.toLowerCase() === districtName.toLowerCase()
        )
      : undefined;
    if (keralaMatch) {
      handleDistrictChange(keralaMatch.uid, keralaMatch.name, keralaMatch.dtCode);
    } else {
      handleDistrictChange(districtName, districtName);
    }
  };

  const combinedError = indiaError || districtsError || yearError;
  const handleRetryAll = () => {
    reloadIndiaStates();
    reloadYearData();
    if (selectedState !== 'ALL') reloadStateDistricts();
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        totalStatesAndUTs={nationalAnalytics.kpis.totalStatesAndUTs}
        totalDistricts={yearlyClimate?.kpis.totalDistricts ?? 737}
        selectedYear={selectedYear}
        dataMode={dataMode}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <TopNav
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          states={statesDirectory}
          selectedState={selectedState}
          selectedStateId={selectedStateId}
          onStateChange={handleStateChange}
          districts={districtOptions}
          districtsLoading={districtsLoading}
          selectedDistrictUid={selectedDistrictUid}
          selectedDistrictName={selectedDistrictName}
          onDistrictChange={handleDistrictChange}
          selectedBlock={selectedBlock}
          selectedPanchayat={selectedPanchayat}
          onClearBlock={() => {
            setSelectedBlockId('ALL');
            setSelectedBlock('ALL');
            setSelectedPanchayat(null);
          }}
          onClearPanchayat={() => setSelectedPanchayat(null)}
          selectedYear={selectedYear}
          onYearChange={handleYearChange}
          temporalMode={temporalMode}
          onTemporalModeChange={handleTemporalModeChange}
          forecastHorizon={forecastHorizon}
          onForecastHorizonChange={setForecastHorizon}
          dataMode={dataMode}
          onDataModeChange={handleDataModeChange}
          dataStatus={overallDataStatus}
        />

        <main className="flex-1 min-w-0">
          <Routes>
            <Route
              path="/"
              element={
                <OverviewDashboard
                  statesDirectory={statesDirectory}
                  statesGeojson={indiaStatesGeojson}
                  stateDistrictsGeojson={stateDistrictsGeojson}
                  panchayatsGeojson={geojson}
                  yearlyClimate={yearlyClimate}
                  dataStatus={overallDataStatus}
                  errorMessage={combinedError}
                  onRetryAll={handleRetryAll}
                  selectedState={selectedState}
                  onSelectState={handleStateChange}
                  selectedDistrictUid={selectedDistrictUid}
                  selectedDistrictName={selectedDistrictName}
                  onSelectDistrict={handleDistrictChange}
                  blocks={availableBlocks}
                  blocksResponse={blocksResponse}
                  blocksLoading={blocksLoading}
                  selectedBlockId={selectedBlockId}
                  selectedBlock={selectedBlock}
                  onSelectBlock={handleBlockChange}
                  subdistrictsResponse={subdistrictsResponse}
                  subdistrictsLoading={subdistrictsLoading}
                  subLayerMode={subLayerMode}
                  onSubLayerModeChange={setSubLayerMode}
                  selectedSubdistrictId={selectedSubdistrictId}
                  onSelectSubdistrict={setSelectedSubdistrictId}
                  panchayatsInBlock={panchayatsInBlock}
                  panchayatsResponse={panchayatsResponse}
                  panchayatsLoading={panchayatsLoading}
                  selectedPanchayat={selectedPanchayat}
                  onSelectPanchayat={(p) => {
                    setSelectedPanchayat(p);
                    setSelectedVillageCode('ALL');
                  }}
                  villagesResponse={villagesResponse}
                  villagesLoading={villagesLoading}
                  selectedVillageCode={selectedVillageCode}
                  onSelectVillage={setSelectedVillageCode}
                  panIndiaCoverage={panIndiaCoverage}
                  selectedSeason={selectedSeason}
                  onSeasonChange={setSelectedSeason}
                  layerMetric={layerMetric}
                  onLayerMetricChange={setLayerMetric}
                  weatherParam={weatherParam}
                  onWeatherParamChange={setWeatherParam}
                  activeClusterFilter={activeClusterFilter}
                  onToggleClusterFilter={setActiveClusterFilter}
                  dataMode={dataMode}
                  onResetAll={handleResetAll}
                  climateDiscoveryResult={climateDiscoveryResult}
                  climateDiscoveryLoading={climateDiscoveryLoading}
                  manualK={manualK}
                  onSelectManualK={setManualK}
                  discoveryAlgorithm={discoveryAlgorithm}
                  onSelectDiscoveryAlgorithm={setDiscoveryAlgorithm}
                  onReloadClimateDiscovery={reloadClimateDiscovery}
                />
              }
            />
            <Route
              path="/map"
              element={
                <ClimateMapPage
                  statesDirectory={statesDirectory}
                  statesGeojson={indiaStatesGeojson}
                  stateDistrictsGeojson={stateDistrictsGeojson}
                  panchayatsGeojson={geojson}
                  yearlyClimate={yearlyClimate}
                  dataMode={dataMode}
                  dataStatus={overallDataStatus}
                  errorMessage={combinedError}
                  onRetryAll={handleRetryAll}
                  selectedState={selectedState}
                  onSelectState={handleStateChange}
                  selectedDistrictUid={selectedDistrictUid}
                  selectedDistrictName={selectedDistrictName}
                  onSelectDistrict={handleDistrictChange}
                  blocks={availableBlocks}
                  blocksResponse={blocksResponse}
                  blocksLoading={blocksLoading}
                  selectedBlockId={selectedBlockId}
                  selectedBlock={selectedBlock}
                  onSelectBlock={handleBlockChange}
                  subdistrictsResponse={subdistrictsResponse}
                  subdistrictsLoading={subdistrictsLoading}
                  subLayerMode={subLayerMode}
                  onSubLayerModeChange={setSubLayerMode}
                  selectedSubdistrictId={selectedSubdistrictId}
                  onSelectSubdistrict={setSelectedSubdistrictId}
                  panchayatsInBlock={panchayatsInBlock}
                  panchayatsResponse={panchayatsResponse}
                  panchayatsLoading={panchayatsLoading}
                  selectedPanchayat={selectedPanchayat}
                  onSelectPanchayat={(p) => {
                    setSelectedPanchayat(p);
                    setSelectedVillageCode('ALL');
                  }}
                  villagesResponse={villagesResponse}
                  villagesLoading={villagesLoading}
                  selectedVillageCode={selectedVillageCode}
                  onSelectVillage={setSelectedVillageCode}
                  panIndiaCoverage={panIndiaCoverage}
                  selectedSeason={selectedSeason}
                  onSeasonChange={setSelectedSeason}
                  activeClusterFilter={activeClusterFilter}
                  onToggleClusterFilter={setActiveClusterFilter}
                  layerMetric={layerMetric}
                  onLayerMetricChange={setLayerMetric}
                  climateDiscoveryResult={climateDiscoveryResult}
                  manualK={manualK}
                  onSelectManualK={setManualK}
                />
              }
            />
            <Route
              path="/analytics"
              element={
                <ClimateAnalyticsPage
                  analytics={analytics}
                  yearlyClimate={yearlyClimate}
                  dataStatus={overallDataStatus}
                  onRetryAll={handleRetryAll}
                  selectedState={selectedState}
                  selectedDistrictUid={selectedDistrictUid}
                  selectedDistrictName={selectedDistrictName}
                  selectedYear={selectedYear}
                  dataMode={dataMode}
                  geojson={geojson}
                  geojsonStatus={status}
                  onRetryGeojson={reloadGeojson}
                  selectedDistrict={
                    selectedState === 'Kerala' ? selectedDistrictName : 'ALL'
                  }
                  onDistrictChange={handleKeralaDistrictByName}
                  blocks={getBlocksForDistrict(
                    selectedState === 'Kerala' ? selectedDistrictName : 'ALL'
                  )}
                  selectedBlock={selectedBlock}
                  onBlockChange={handleBlockChange}
                  selectedPanchayat={selectedPanchayat}
                  onSelectPanchayat={(p) => setSelectedPanchayat(p)}
                  provenanceMode="verified"
                />
              }
            />
            <Route
              path="/clustering"
              element={
                <ClusteringCentrePage
                  analytics={analytics}
                  selectedState={selectedState}
                  selectedYear={selectedYear}
                  geojsonStatus={status}
                  onRetryGeojson={reloadGeojson}
                  climateDiscoveryResult={climateDiscoveryResult}
                  climateDiscoveryLoading={climateDiscoveryLoading}
                  manualK={manualK}
                  onSelectManualK={setManualK}
                  discoveryAlgorithm={discoveryAlgorithm}
                  onSelectDiscoveryAlgorithm={setDiscoveryAlgorithm}
                  onReloadClimateDiscovery={reloadClimateDiscovery}
                  selectedDistrictName={selectedDistrictName}
                  selectedBlock={selectedBlock}
                />
              }
            />
            <Route
              path="/evaluation"
              element={
                <ModelEvaluationPage
                  analytics={analytics}
                  yearlyClimate={yearlyClimate}
                  selectedState={selectedState}
                  selectedYear={selectedYear}
                  geojson={geojson}
                  geojsonStatus={status}
                  onRetryGeojson={reloadGeojson}
                  climateDiscoveryResult={climateDiscoveryResult}
                  manualK={manualK}
                  onSelectManualK={setManualK}
                />
              }
            />
            <Route
              path="/advisory"
              element={
                <AgriculturalAdvisoryPage
                  analytics={analytics}
                  yearlyClimate={yearlyClimate}
                  dataStatus={overallDataStatus}
                  onRetryAll={handleRetryAll}
                  statesDirectory={statesDirectory}
                  selectedState={selectedState}
                  selectedStateId={selectedStateId}
                  onStateChange={handleStateChange}
                  districtOptions={districtOptions}
                  districtsLoading={districtsLoading}
                  selectedDistrictUid={selectedDistrictUid}
                  selectedDistrictName={selectedDistrictName}
                  onDistrictChange={handleDistrictChange}
                  availableBlocks={availableBlocks}
                  blocksResponse={blocksResponse}
                  blocksLoading={blocksLoading}
                  selectedBlockId={selectedBlockId}
                  selectedBlock={selectedBlock}
                  onBlockChange={handleBlockChange}
                  panchayatsInBlock={panchayatsInBlock}
                  panchayatsResponse={panchayatsResponse}
                  panchayatsLoading={panchayatsLoading}
                  selectedPanchayat={selectedPanchayat}
                  onSelectPanchayat={(p) => setSelectedPanchayat(p)}
                  selectedYear={selectedYear}
                  onYearChange={handleYearChange}
                  dataMode={dataMode}
                  geojson={geojson}
                  geojsonStatus={status}
                  onRetryGeojson={reloadGeojson}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;
