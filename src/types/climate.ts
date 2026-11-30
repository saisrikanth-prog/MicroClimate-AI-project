export type DataProvenanceMode = 'verified' | 'demo';
export type ViewStateMode = 'ready' | 'loading' | 'empty' | 'error';

export type YearChoice =
  | 2020
  | 2021
  | 2022
  | 2023
  | 2024
  | 2025
  | 2026
  | 2027
  | 2028
  | 2029
  | 2030
  | 2031
  | 2032
  | '2020-2025';
export type FutureProjectionYearChoice = 2027 | 2028 | 2029 | 2030 | 2031 | 2032;
export type ClimateScenario = 'ssp245' | 'ssp585';
export type TemporalPeriodMode = 'historical' | 'current' | 'forecast' | 'projection';
export type ForecastPeriodHorizon = '14d' | '7d';
export type HistoricalYearChoice = 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | '2020-2025';
export type DataModeChoice =
  | 'historical'
  | 'current'
  | 'forecast'
  | 'projection';

export type NavSectionId =
  | 'overview'
  | 'map'
  | 'analytics'
  | 'clustering'
  | 'evaluation'
  | 'advisory';

export type MapLayerMetric =
  | 'cluster'
  | 'rainfall'
  | 'temperature'
  | 'humidity'
  | 'rain_anomaly'
  | 'temp_anomaly'
  | 'boundaries';

export type BasemapStyle = 'dark' | 'terrain' | 'vector';
export type SeasonFilter =
  | 'annual'
  | 'sw_monsoon'
  | 'ne_monsoon'
  | 'pre_monsoon'
  | 'winter';
export type WeatherParameter =
  | 'all'
  | 'rainfall'
  | 'temperature'
  | 'humidity'
  | 'rain_anomaly'
  | 'temp_anomaly';

export interface IndiaStateProperties {
  id: string;
  slug: string;
  name: string;
  type: 'State' | 'Union Territory';
  districtCount: number;
  lat: number;
  lon: number;
  areaKm2?: number;
  clusterId: number | null;
  clusterName: string;
  clusterColor: string;
  annualRainfallMm: number | null;
  swMonsoonMm?: number | null;
  neMonsoonMm?: number | null;
  meanTempC: number | null;
  maxTempC?: number | null;
  minTempC?: number | null;
  meanHumidityPct: number | null;
  rainyDays?: number;
  heavyRainDays?: number;
  maxDailyRainMm?: number;
  rainZScore?: number;
  tempZScore?: number;
  era5GridCell?: string;
  hasPanchayatDrilldown: boolean;
  monthlyRain?: Array<number | null>;
  monthlyTmean?: Array<number | null>;
  monthlyRh?: Array<number | null>;
}

export interface IndiaStateFeature {
  type: 'Feature';
  properties: IndiaStateProperties;
  geometry: GeoJSON.Geometry;
}

export interface IndiaStateFeatureCollection {
  type: 'FeatureCollection';
  metadata: {
    boundarySource: string;
    climateSource: string;
    observationPeriod?: string;
    featureCount: number;
    districtCount?: number;
    crs: string;
  };
  features: IndiaStateFeature[];
}

export interface DistrictBoundaryProperties {
  uid: string;
  dtCode: string;
  name: string;
  state: string;
  stateCode: string;
  lat: number;
  lon: number;
  areaKm2: number;
  gridKey: string;
}

export interface DistrictBoundaryFeature {
  type: 'Feature';
  properties: DistrictBoundaryProperties;
  geometry: GeoJSON.Geometry;
}

export interface DistrictBoundaryCollection {
  type: 'FeatureCollection';
  metadata: {
    state: string;
    districtCount: number;
    boundarySource: string;
    crs: string;
  };
  features: DistrictBoundaryFeature[];
}

export interface DistrictClimateRecord {
  uid: string;
  name: string;
  state: string;
  dtCode: string;
  areaKm2: number;
  lat?: number;
  lon?: number;
  gridKey?: string;
  available: boolean;
  clusterId: number | null;
  clusterName: string;
  clusterColor: string;
  annualRainfallMm?: number;
  swMonsoonMm?: number;
  neMonsoonMm?: number;
  dryRainMm?: number;
  meanTempC?: number;
  maxTempC?: number;
  minTempC?: number;
  tempRangeC?: number;
  meanHumidityPct?: number;
  windSpeedMeanKmh?: number | null;
  rainAnomalyZ?: number;
  tempAnomalyZ?: number;
  monthlyRain?: Array<number | null>;
  monthlyTmean?: Array<number | null>;
  monthlyRh?: Array<number | null>;
  lastObservedDate?: string;
  forecast?: {
    startDate: string;
    endDate: string;
    forecastDays: number;
    forecastRainSumMm: number;
    forecastMeanTempC: number;
  };
  rainUncertaintyRangeMm?: [number, number];
  tempUncertaintyRangeC?: [number, number];
  modelsUsed?: string[];
}

export interface StateYearlySummary {
  state: string;
  districtCount: number;
  classifiedCount: number;
  clusterId: number | null;
  clusterName: string;
  clusterColor: string;
  annualRainfallMm: number;
  swMonsoonMm: number;
  neMonsoonMm: number;
  meanTempC: number;
  meanHumidityPct: number;
  rainAnomalyZ: number;
  tempAnomalyZ: number;
  monthlyRain: Array<number | null>;
  monthlyTmean: Array<number | null>;
  monthlyRh: Array<number | null>;
}

export interface YearlyAnomalyAlert {
  id: string;
  uid: string;
  districtName: string;
  stateName: string;
  metric: string;
  zScore: number;
  value: string;
  severity: 'critical' | 'warning' | 'info';
  detail: string;
}

export interface YearlyClimatePayload {
  year: YearChoice;
  dataMode: 'historical' | 'current' | 'projection';
  sourceLabel: string;
  note: string;
  spatialResolution: string;
  kpis: {
    totalDistricts: number;
    classifiedDistricts: number;
    unclassifiedDistricts: number;
    avgRainfallMm: number | null;
    avgTempC: number | null;
    avgHumidityPct: number | null;
    anomaliesCount: number;
    silhouetteScore: number | null;
    daviesBouldinIndex: number | null;
    calinskiHarabaszScore: number | null;
  };
  clusters: ClusterProfile[];
  monthlyNational: Array<{
    month: string;
    avgRainfallMm: number | null;
    avgTempC: number | null;
    avgHumidityPct: number | null;
  }>;
  anomalies: YearlyAnomalyAlert[];
  states: Record<string, StateYearlySummary>;
  districts: Record<string, DistrictClimateRecord>;
}

export interface NationalAnomalyAlert {
  id: string;
  stateName: string;
  metric: string;
  value: string;
  zScore: number;
  severity: 'critical' | 'warning' | 'info';
  detail: string;
}

export interface NationalClimateDataset {
  provenance: {
    boundaryDataset: string;
    climateDataset: string;
    observationWindow: string;
    spatialResolutionNote: string;
  };
  kpis: {
    totalStatesAndUTs: number;
    statesCount: number;
    unionTerritoriesCount: number;
    totalDistricts: number;
    discoveredClusters: number;
    avgRainfallMm: number;
    avgTempC: number;
    avgHumidityPct: number;
  };
  clusters: ClusterProfile[];
  monthlyNational: MonthlyMetric[];
  modelEvaluation: {
    algorithm: string;
    selectedK: number;
    silhouetteScore: number;
    daviesBouldinIndex: number;
    calinskiHarabaszScore: number;
    pcaVarianceRatio: number[];
    kComparison: Array<{
      k: number;
      silhouette: number;
      daviesBouldin: number;
      calinskiHarabasz: number;
      inertia: number;
    }>;
  };
  anomalies: NationalAnomalyAlert[];
  states: Array<
    Omit<IndiaStateProperties, 'monthlyRain' | 'monthlyTmean' | 'monthlyRh'>
  >;
}

export interface PanchayatProperties {
  id: string;
  name: string;
  district: string;
  block: string;
  code?: string;
  lgdCode?: string | number | null;
  lgdMatched?: boolean;
  hasGeometry?: boolean;
  isRecordOnly?: boolean;
  sourceResolution?: string;
  lat: number;
  lon: number;
  areaKm2: number;
  clusterId: number;
  clusterName: string;
  clusterColor: string;
  annualRainfallMm: number;
  swMonsoonMm: number;
  neMonsoonMm: number;
  meanTempC: number;
  maxTempC: number;
  minTempC: number;
  meanHumidityPct: number;
  rainyDays: number;
  heavyRainDays: number;
  maxDailyRainMm: number;
  rainZScore: number;
  tempZScore: number;
  era5GridCell?: string;
  monthlyRain: number[];
  monthlyTmean: number[];
  monthlyRh: number[];
}

export interface PanchayatFeature {
  type: 'Feature';
  properties: PanchayatProperties;
  geometry: GeoJSON.Geometry;
}

export interface PanchayatFeatureCollection {
  type: 'FeatureCollection';
  metadata: {
    boundarySource: string;
    boundaryUrl: string;
    climateSource: string;
    observationPeriod: string;
    featureCount: number;
  };
  features: PanchayatFeature[];
}

export interface ClusterProfile {
  id: number;
  name: string;
  description: string;
  color: string;
  count: number;
  sharePct: number;
  avgRainfallMm?: number;
  avgSwMonsoonMm?: number;
  avgNeMonsoonMm?: number;
  avgTempC?: number;
  avgTempRangeC?: number;
  avgHumidityPct?: number;
  avgWindP95Kmh?: number;
}

export interface MonthlyMetric {
  month: string;
  avgRainfallMm: number;
  p90RainfallMm: number;
  p10RainfallMm: number;
  avgTempC: number;
  maxRegionTempC: number;
  minRegionTempC: number;
  avgHumidityPct: number;
}

export interface AnomalyAlert {
  id: string;
  panchayatId: string;
  panchayatName: string;
  district: string;
  clusterName: string;
  metric: string;
  value: string;
  zScore: number;
  severity: 'critical' | 'warning' | 'info';
  detail: string;
}

export interface ClimateInsight {
  id: string;
  category: string;
  confidence: string;
  title: string;
  summary: string;
}

export interface ClimateAnalyticsDataset {
  provenance: {
    boundaryDataset: string;
    climateDataset: string;
    observationWindow: string;
    spatialGridCells: number;
    dataClassification: string;
  };
  kpis: {
    totalPanchayats: number;
    discoveredClusters: number;
    avgRainfallMm: number;
    avgTempC: number;
    avgHumidityPct: number;
    districtsCovered: number;
  };
  districts: string[];
  clusters: ClusterProfile[];
  monthlyOverall: MonthlyMetric[];
  monthlyByCluster: Record<
    string,
    {
      rain: number[];
      temp: number[];
      humidity: number[];
    }
  >;
  pca: {
    explainedVarianceRatio: number[];
    points: Array<{
      id: string;
      name: string;
      district: string;
      clusterId: number;
      pc1: number;
      pc2: number;
      annualRainfallMm: number;
      meanTempC: number;
    }>;
  };
  modelEvaluation: {
    algorithm: string;
    selectedK: number;
    silhouetteScore: number;
    daviesBouldinIndex: number;
    calinskiHarabaszScore: number;
    kComparison: Array<{
      k: number;
      silhouette: number;
      daviesBouldin: number;
      calinskiHarabasz: number;
      inertia: number;
    }>;
  };
  anomalies: AnomalyAlert[];
  insights: ClimateInsight[];
}

export interface BlockSummary {
  block: string;
  district: string;
  panchayatCount: number;
  avgRainfallMm: number;
  avgTempC: number;
  avgHumidityPct: number;
  clusterSpreadCount: number;
  dominantCluster: string;
}

export type SubAdminLayerMode = 'blocks' | 'subdistricts';

export interface CoarseGridClimateSummary {
  available: boolean;
  annualRainfallMm?: number | null;
  swMonsoonMm?: number | null;
  neMonsoonMm?: number | null;
  meanTempC?: number | null;
  meanHumidityPct?: number | null;
  clusterId?: number | null;
  clusterName?: string | null;
  clusterColor?: string | null;
  primaryGridKey?: string | null;
  gridCellCount?: number;
  sourceResolution?: string;
  aggregationMethod?: string;
  isCoarseGridWarning?: boolean;
}

export interface GeoPolygonFeature {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: unknown[];
  };
}

export interface StateAdminOption {
  stateId: string;
  stateCode?: string;
  slug: string;
  name: string;
  type: 'State' | 'Union Territory' | string;
  districtCount: number;
  blockCount?: number;
  subdistrictCount?: number;
  panchayatCount?: number;
  villageCount?: number;
  hasBlockData: boolean;
  hasSubdistrictData?: boolean;
  hasPanchayatData: boolean;
  hasVillageData?: boolean;
  validationStatus?: string;
}

export interface BlockAdminOption {
  blockId: string;
  code?: string;
  lgdCode?: string | null;
  lgdMatched?: boolean;
  name: string;
  districtId: string;
  dtCode: string;
  districtName: string;
  stateId: string;
  stateName: string;
  panchayatCount: number;
  lat?: number;
  lon?: number;
  areaKm2?: number;
  climate?: CoarseGridClimateSummary;
}

export interface SubdistrictAdminOption {
  id: string;
  code: string;
  lgdCode?: string | null;
  lgdMatched?: boolean;
  name: string;
  districtCode: string;
  districtName: string;
  stateCode: string;
  lat?: number;
  lon?: number;
  areaKm2?: number;
  climate?: CoarseGridClimateSummary;
}

export interface BlocksByDistrictResponse {
  available: boolean;
  districtId: string;
  dtCode: string;
  districtName: string;
  stateId?: string | null;
  stateCode?: string | null;
  stateName?: string | null;
  count: number;
  blocks: BlockAdminOption[];
  features?: GeoPolygonFeature[];
  metadata?: {
    level?: string;
    source?: string;
    coarseGridWarning?: boolean;
    reason?: string | null;
  };
  message: string | null;
}

export interface SubdistrictsByDistrictResponse {
  available: boolean;
  districtId?: string;
  districtName: string;
  stateCode?: string | null;
  count: number;
  subdistricts: SubdistrictAdminOption[];
  features?: GeoPolygonFeature[];
  metadata?: {
    level?: string;
    source?: string;
    coarseGridWarning?: boolean;
    reason?: string | null;
  };
  message: string | null;
}

export interface PanchayatsByBlockResponse {
  available: boolean;
  hasGeometry?: boolean;
  isRecordOnly?: boolean;
  blockId?: string;
  blockName?: string;
  districtName?: string;
  dtCode?: string;
  total?: number;
  count: number;
  panchayats: PanchayatProperties[];
  features?: GeoPolygonFeature[];
  metadata?: {
    level?: string;
    source?: string;
    coarseGridWarning?: boolean;
    reason?: string | null;
  };
  message: string | null;
}

export interface VillageAdminOption {
  id: string;
  code: string;
  lgdCode?: string | null;
  name: string;
  gpCode?: string;
  blockCode?: string;
  districtName?: string;
  lat?: number;
  lon?: number;
  areaKm2?: number;
  climate?: CoarseGridClimateSummary;
}

export interface VillagesByParentResponse {
  available: boolean;
  total: number;
  count: number;
  villages: VillageAdminOption[];
  features?: GeoPolygonFeature[];
  metadata?: {
    level?: string;
    source?: string;
    coarseGridWarning?: boolean;
    reason?: string | null;
  };
}

export interface CoverageLayerMetric {
  directoryRecords?: number;
  validPolygons: number;
  lgdReference: number;
  lgdMatched: number;
  parentDistrictMatched?: number;
  containmentVerified?: number;
  polygonCoveragePct?: number;
  lgdMatchPct?: number;
}

export interface StateCoverageRow {
  stateCode: string;
  stateName: string;
  type: string;
  districts: CoverageLayerMetric;
  blocks: CoverageLayerMetric;
  subdistricts: CoverageLayerMetric;
  panchayats: CoverageLayerMetric;
  villages: CoverageLayerMetric;
  lgdMatchPct: number;
  datasetSource: string;
  datasetDate: string;
  validationStatus: string;
}

export interface PanIndiaCoverageReport {
  generatedAt?: string;
  statesTotal: number;
  totals: {
    states?: number;
    statesWithGpPolygons?: number;
    statesVerifiedCompleteGp?: number;
    districtsDirectory?: number;
    districtsValid?: number;
    districtsLgdMatched?: number;
    blocksDirectory?: number;
    blocksValid?: number;
    blocksLgdMatched?: number;
    blocksParentMatched?: number;
    blocksContainmentVerified?: number;
    subdistrictsDirectory?: number;
    subdistrictsValid?: number;
    subdistrictsLgdMatched?: number;
    panchayatsDirectory?: number;
    panchayatsValid?: number;
    panchayatsLgdMatched?: number;
    panchayatsRawShapefileRows?: number;
    panchayatsExcludedNonGpRows?: number;
    villagesDirectory?: number;
    villagesValid?: number;
    villagesLgdMatched?: number;
    lgdOverallMatchPct?: number;
  };
  states: StateCoverageRow[];
  tiers?: Record<string, unknown>;
  sourceCatalog?: Array<{
    id: string;
    name: string;
    publisher?: string;
    url?: string;
    datasetDate?: string;
    observedDate?: string;
    license?: string;
    resolution?: string;
    disclaimer?: string;
    note?: string;
    accessNote?: string;
  }>;
}

export interface GeoSearchResult {
  level: 'states' | 'districts' | 'blocks' | 'subdistricts' | string;
  code: string;
  name: string;
  parentName?: string;
  stateCode?: string;
  districtCode?: string;
  lat?: number;
  lon?: number;
}

export interface KEvaluationEntry {
  k: number;
  silhouette: number;
  daviesBouldin: number;
  calinskiHarabasz: number;
  stability: number;
  minClusterSize: number;
  defensibilityScore: number;
  isOptimal: boolean;
  recommendation: string;
}

export interface DiscoveredClusterProfile {
  id: number;
  name: string;
  description: string;
  color: string;
  count: number;
  sharePct: number;
  unitCount?: number;
  percentage?: number;
  avgRainfallMm: number;
  avgSwMonsoonMm: number;
  avgNeMonsoonMm: number;
  avgTempC: number;
  avgTempRangeC: number;
  avgHumidityPct: number;
  avgWindP95Kmh: number;
}

export interface UnitClusterAssignment {
  id: string;
  name: string;
  district?: string;
  state?: string;
  block?: string | null;
  clusterId: number;
  clusterName: string;
  clusterColor: string;
}

export interface ClusterDiscoveryResult {
  level: string;
  regionName: string;
  year: number;
  algorithm: string;
  unitType: string;
  unitCount: number;
  status: 'optimal_found' | 'insufficient_data' | 'homogeneous' | 'low_separation';
  isDefensible: boolean;
  optimalK: number | null;
  selectedK: number | null;
  isManual: boolean;
  reason: string;
  kEvaluation: KEvaluationEntry[];
  clusters: DiscoveredClusterProfile[];
  unitAssignments: Record<string, UnitClusterAssignment>;
  pcaPoints: Array<{
    id: string;
    name: string;
    district: string;
    state: string;
    clusterId: number;
    clusterName: string;
    clusterColor: string;
    pc1: number;
    pc2: number;
  }>;
  pcaVarianceRatio?: number[];
  message: string | null;
}

export interface ClusterDiscoveryParams {
  level: 'india' | 'state' | 'district' | 'block' | 'panchayat';
  state?: string | null;
  district?: string | null;
  block?: string | null;
  panchayat?: string | null;
  year?: YearChoice;
  algorithm?: 'kmeans' | 'gmm' | 'hierarchical';
  manual_k?: number | null;
  features?: string[];
}

export interface ClusteringTrainPayload {
  scope: 'national' | 'kerala';
  year: YearChoice;
  algorithm: 'kmeans' | 'dbscan' | 'gmm';
  n_clusters: number;
  eps: number;
  features: string[];
}

export interface ClusteringTrainResult {
  scope: 'national' | 'kerala';
  year: number;
  algorithm: 'kmeans' | 'dbscan' | 'gmm';
  unitCount: number;
  nClustersDiscovered: number;
  noiseCount: number;
  featuresUsed: string[];
  pcaVarianceRatio: number[];
  metrics: {
    silhouetteScore: number | null;
    daviesBouldinIndex: number | null;
    calinskiHarabaszScore: number | null;
  };
  kComparison: Array<{
    k: number;
    silhouette: number;
    daviesBouldin: number;
    calinskiHarabasz: number;
    inertia: number;
  }>;
  clusters: ClusterProfile[];
  pcaPoints: Array<{
    id: string;
    name: string;
    district: string;
    state: string;
    clusterId: number;
    clusterName: string;
    pc1: number;
    pc2: number;
    annualRainfallMm: number;
    meanTempC: number;
  }>;
}

export interface ModelEvaluationResult {
  scope: 'national' | 'kerala';
  year: number;
  unitCount: number;
  unitLabel: string;
  adminLabel: string;
  adminGroupsCount: number;
  heterogeneousAdminGroups: number;
  silhouetteScore: number;
  daviesBouldinIndex: number;
  calinskiHarabaszScore: number;
  bootstrapAri: number;
  bootstrapAriStd: number;
  adminRainVarExplained: number;
  adminTempVarExplained: number;
  clusterRainVarExplained: number;
  clusterTempVarExplained: number;
  kComparison: Array<{
    k: number;
    silhouette: number;
    daviesBouldin: number;
    calinskiHarabasz: number;
    inertia: number;
  }>;
}
