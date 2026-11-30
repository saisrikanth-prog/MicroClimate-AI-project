import React from 'react';
import { Layers } from 'lucide-react';
import {
  BlockAdminOption,
  BlocksByDistrictResponse,
  ClusterDiscoveryResult,
  DataModeChoice,
  DistrictBoundaryCollection,
  IndiaStateFeatureCollection,
  MapLayerMetric,
  PanIndiaCoverageReport,
  PanchayatFeatureCollection,
  PanchayatProperties,
  PanchayatsByBlockResponse,
  SeasonFilter,
  StateAdminOption,
  SubAdminLayerMode,
  SubdistrictsByDistrictResponse,
  ViewStateMode,
  VillagesByParentResponse,
  YearlyClimatePayload,
} from '../types/climate';
import { PanelCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { HierarchicalClimateMap } from '../maps/HierarchicalClimateMap';
import { DynamicIntelligencePanel } from '../components/map/DynamicIntelligencePanel';
import { SubDistrictFilterControls } from '../components/map/SubDistrictFilterControls';

interface ClimateMapPageProps {
  statesDirectory: StateAdminOption[];
  statesGeojson: IndiaStateFeatureCollection | null;
  stateDistrictsGeojson: DistrictBoundaryCollection | null;
  panchayatsGeojson: PanchayatFeatureCollection | null;
  yearlyClimate: YearlyClimatePayload | null;
  dataMode: DataModeChoice;
  dataStatus: ViewStateMode;
  errorMessage: string | null;
  onRetryAll: () => void;
  selectedState: string;
  onSelectState: (stateName: string, stateId?: string) => void;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  onSelectDistrict: (uid: string, name: string, dtCode?: string) => void;
  blocks: BlockAdminOption[];
  blocksResponse: BlocksByDistrictResponse | null;
  blocksLoading: boolean;
  selectedBlockId: string;
  selectedBlock: string;
  onSelectBlock: (blockIdOrName: string) => void;
  subdistrictsResponse?: SubdistrictsByDistrictResponse | null;
  subdistrictsLoading?: boolean;
  subLayerMode: SubAdminLayerMode;
  onSubLayerModeChange: (mode: SubAdminLayerMode) => void;
  selectedSubdistrictId: string;
  onSelectSubdistrict: (id: string) => void;
  panchayatsInBlock: PanchayatProperties[];
  panchayatsResponse: PanchayatsByBlockResponse | null;
  panchayatsLoading: boolean;
  selectedPanchayat: PanchayatProperties | null;
  onSelectPanchayat: (p: PanchayatProperties | null) => void;
  villagesResponse?: VillagesByParentResponse | null;
  villagesLoading?: boolean;
  selectedVillageCode: string;
  onSelectVillage: (code: string) => void;
  selectedSeason: SeasonFilter;
  onSeasonChange: (season: SeasonFilter) => void;
  activeClusterFilter: number | null;
  onToggleClusterFilter: (clusterId: number | null) => void;
  layerMetric: MapLayerMetric;
  onLayerMetricChange: (metric: MapLayerMetric) => void;
  climateDiscoveryResult?: ClusterDiscoveryResult | null;
  manualK?: number | null;
  onSelectManualK?: (k: number | null) => void;
  panIndiaCoverage?: PanIndiaCoverageReport | null;
}

export const ClimateMapPage: React.FC<ClimateMapPageProps> = ({
  statesGeojson,
  stateDistrictsGeojson,
  panchayatsGeojson,
  yearlyClimate,
  dataMode,
  dataStatus,
  errorMessage,
  onRetryAll,
  selectedState,
  onSelectState,
  selectedDistrictUid,
  selectedDistrictName,
  onSelectDistrict,
  blocks,
  blocksResponse,
  blocksLoading,
  selectedBlockId,
  selectedBlock,
  onSelectBlock,
  subdistrictsResponse,
  subdistrictsLoading,
  subLayerMode,
  onSubLayerModeChange,
  selectedSubdistrictId,
  onSelectSubdistrict,
  panchayatsInBlock,
  panchayatsResponse,
  panchayatsLoading,
  selectedPanchayat,
  onSelectPanchayat,
  villagesResponse,
  villagesLoading,
  selectedVillageCode,
  onSelectVillage,
  activeClusterFilter,
  onToggleClusterFilter,
  layerMetric,
  onLayerMetricChange,
  climateDiscoveryResult,
  manualK,
  onSelectManualK,
}) => {
  const year = yearlyClimate?.year ?? 2025;
  const blockPanchayats =
    panchayatsGeojson && selectedState === 'Kerala' && selectedBlock !== 'ALL'
      ? panchayatsGeojson.features
          .filter(
            (f) =>
              f.properties.district === selectedDistrictName &&
              f.properties.block === selectedBlock
          )
          .map((f) => f.properties)
      : [];

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4 lg:p-6">
      {/* Streamlined Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200 mr-1">
            <Layers className="h-3.5 w-3.5 text-teal-400" />
            <span>Map Layers</span>
          </div>

          <div className="flex flex-wrap items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-0.5">
            {(
              [
                { id: 'cluster', label: 'Micro-Climate Groups' },
                { id: 'rainfall', label: 'Annual Rainfall' },
                { id: 'temperature', label: 'Mean Temperature' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onLayerMetricChange(opt.id)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  layerMetric === opt.id
                    ? 'bg-teal-500/15 text-teal-300 border border-teal-500/35'
                    : 'text-slate-400 border border-transparent hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Sub-district & Panchayat selection controls */}
          <SubDistrictFilterControls
            selectedDistrictUid={selectedDistrictUid}
            selectedBlockId={selectedBlockId}
            selectedBlock={selectedBlock}
            blocks={blocks}
            blocksResponse={blocksResponse}
            blocksLoading={blocksLoading}
            onSelectBlock={onSelectBlock}
            subdistrictsResponse={subdistrictsResponse}
            subdistrictsLoading={subdistrictsLoading}
            subLayerMode={subLayerMode}
            onSubLayerModeChange={onSubLayerModeChange}
            selectedSubdistrictId={selectedSubdistrictId}
            onSelectSubdistrict={onSelectSubdistrict}
            panchayatsInBlock={panchayatsInBlock}
            panchayatsResponse={panchayatsResponse}
            panchayatsLoading={panchayatsLoading}
            selectedPanchayat={selectedPanchayat}
            onSelectPanchayat={onSelectPanchayat}
            villagesResponse={villagesResponse}
            villagesLoading={villagesLoading}
            selectedVillageCode={selectedVillageCode}
            onSelectVillage={onSelectVillage}
          />
        </div>

        <div className="flex items-center gap-2">
          {climateDiscoveryResult && (
            <Badge variant="teal">
              Optimal K={climateDiscoveryResult.selectedK}
            </Badge>
          )}
          <Badge variant="sky">
            {selectedState === 'ALL'
              ? 'All India · 36 States & UTs'
              : `${selectedState} Districts`}
          </Badge>
        </div>
      </div>

      {/* Main Map & Information Panel Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <PanelCard
          className="xl:col-span-8"
          title={
            selectedState === 'ALL'
              ? `National India Climate Map (${year === '2020-2025' ? '2020–2025 Baseline' : dataMode === 'current' ? '2026 YTD Observations' : dataMode === 'forecast' ? '14-Day NWP Forecast' : year})`
              : `${selectedState} Climate Map (${year === '2020-2025' ? '2020–2025 Baseline' : dataMode === 'current' ? '2026 YTD' : dataMode === 'forecast' ? 'NWP Forecast' : year})`
          }
          subtitle="Hierarchical interactive map: India › State › District › Block › Gram Panchayat"
          noPadding
          status={dataStatus}
          errorDescription={errorMessage ?? undefined}
          onRetry={onRetryAll}
        >
          <HierarchicalClimateMap
            statesGeojson={statesGeojson}
            stateDistrictsGeojson={stateDistrictsGeojson}
            panchayatsGeojson={panchayatsGeojson}
            yearlyClimate={yearlyClimate}
            selectedState={selectedState}
            selectedDistrictUid={selectedDistrictUid}
            selectedDistrictName={selectedDistrictName}
            selectedBlock={selectedBlock}
            selectedPanchayat={selectedPanchayat}
            onSelectState={onSelectState}
            onSelectDistrict={onSelectDistrict}
            onSelectPanchayat={(p) => onSelectPanchayat(p)}
            blocksResponse={blocksResponse}
            selectedBlockId={selectedBlockId}
            onSelectBlock={onSelectBlock}
            subdistrictsResponse={subdistrictsResponse}
            subLayerMode={subLayerMode}
            selectedSubdistrictId={selectedSubdistrictId}
            onSelectSubdistrict={onSelectSubdistrict}
            panchayatsResponse={panchayatsResponse}
            villagesResponse={villagesResponse}
            selectedVillageCode={selectedVillageCode}
            onSelectVillage={onSelectVillage}
            activeClusterFilter={activeClusterFilter}
            onToggleClusterFilter={onToggleClusterFilter}
            layerMetric={layerMetric}
            onLayerMetricChange={onLayerMetricChange}
            heightClass="h-[620px] lg:h-[700px]"
            climateDiscoveryResult={climateDiscoveryResult}
            manualK={manualK}
            onSelectManualK={onSelectManualK}
          />
        </PanelCard>

        <PanelCard
          className="xl:col-span-4"
          title="Geospatial Intelligence Panel"
          subtitle="Real-time profile for the selected region"
          noPadding
          status={dataStatus}
          errorDescription={errorMessage ?? undefined}
          onRetry={onRetryAll}
        >
          <DynamicIntelligencePanel
            yearlyClimate={yearlyClimate}
            dataMode={dataMode}
            selectedState={selectedState}
            selectedDistrictUid={selectedDistrictUid}
            selectedBlock={selectedBlock}
            selectedPanchayat={selectedPanchayat}
            blockPanchayats={blockPanchayats}
            blocksResponse={blocksResponse}
            onResetToIndia={() => onSelectState('ALL', 'ALL')}
            onResetToState={() => onSelectDistrict('ALL', 'ALL', 'ALL')}
            climateDiscoveryResult={climateDiscoveryResult}
            manualK={manualK}
            onSelectManualK={onSelectManualK}
          />
        </PanelCard>
      </div>
    </div>
  );
};
