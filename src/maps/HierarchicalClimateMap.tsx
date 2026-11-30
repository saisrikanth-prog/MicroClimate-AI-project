import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  GeoJSON as RLGeoJSON,
  MapContainer,
  TileLayer,
  useMap,
} from 'react-leaflet';
import {
  Globe2,
  Layers,
  Maximize2,
  Minus,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BasemapStyle,
  BlocksByDistrictResponse,
  ClusterDiscoveryResult,
  CoarseGridClimateSummary,
  DistrictBoundaryCollection,
  DistrictBoundaryFeature,
  DistrictClimateRecord,
  GeoPolygonFeature,
  GeoSearchResult,
  IndiaStateFeatureCollection,
  MapLayerMetric,
  PanchayatFeatureCollection,
  PanchayatProperties,
  PanchayatsByBlockResponse,
  StateYearlySummary,
  SubAdminLayerMode,
  SubdistrictsByDistrictResponse,
  VillagesByParentResponse,
  YearlyClimatePayload,
} from '../types/climate';
import { searchGeoEntities } from '../services/climateService';

interface HierarchicalClimateMapProps {
  statesGeojson: IndiaStateFeatureCollection | null;
  stateDistrictsGeojson: DistrictBoundaryCollection | null;
  panchayatsGeojson: PanchayatFeatureCollection | null;
  yearlyClimate: YearlyClimatePayload | null;
  selectedState: string;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  selectedBlock: string;
  selectedPanchayat: PanchayatProperties | null;
  onSelectState: (stateName: string, explicitStateId?: string) => void;
  onSelectDistrict: (districtUid: string, districtName: string) => void;
  onSelectPanchayat: (panchayat: PanchayatProperties) => void;
  blocksResponse?: BlocksByDistrictResponse | null;
  selectedBlockId?: string;
  onSelectBlock?: (blockIdOrName: string) => void;
  subdistrictsResponse?: SubdistrictsByDistrictResponse | null;
  subLayerMode?: SubAdminLayerMode;
  selectedSubdistrictId?: string;
  onSelectSubdistrict?: (id: string) => void;
  panchayatsResponse?: PanchayatsByBlockResponse | null;
  villagesResponse?: VillagesByParentResponse | null;
  selectedVillageCode?: string;
  onSelectVillage?: (code: string) => void;
  activeClusterFilter: number | null;
  onToggleClusterFilter: (clusterId: number | null) => void;
  layerMetric: MapLayerMetric;
  onLayerMetricChange: (metric: MapLayerMetric) => void;
  heightClass?: string;
  climateDiscoveryResult?: ClusterDiscoveryResult | null;
  manualK?: number | null;
  onSelectManualK?: (k: number | null) => void;
}

function toPanchayatProperties(props: Record<string, unknown>): PanchayatProperties {
  const clim = (props.climate as CoarseGridClimateSummary | undefined) ?? undefined;
  return {
    id: String(props.id ?? props.code ?? ''),
    name: String(props.name ?? 'Gram Panchayat'),
    district: String(props.district ?? props.districtName ?? ''),
    block: String(props.block ?? props.blockName ?? ''),
    lat: Number(props.lat ?? 0),
    lon: Number(props.lon ?? 0),
    areaKm2: Number(props.areaKm2 ?? 0),
    clusterId: Number(props.clusterId ?? clim?.clusterId ?? 0),
    clusterName: String(props.clusterName ?? clim?.clusterName ?? 'Regional Grid Regime'),
    clusterColor: String(props.clusterColor ?? clim?.clusterColor ?? '#2DD4BF'),
    annualRainfallMm: Number(props.annualRainfallMm ?? clim?.annualRainfallMm ?? 0),
    swMonsoonMm: Number(props.swMonsoonMm ?? clim?.swMonsoonMm ?? 0),
    neMonsoonMm: Number(props.neMonsoonMm ?? clim?.neMonsoonMm ?? 0),
    meanTempC: Number(props.meanTempC ?? clim?.meanTempC ?? 0),
    maxTempC: Number(props.maxTempC ?? 0),
    minTempC: Number(props.minTempC ?? 0),
    meanHumidityPct: Number(props.meanHumidityPct ?? clim?.meanHumidityPct ?? 0),
    rainyDays: Number(props.rainyDays ?? 0),
    heavyRainDays: Number(props.heavyRainDays ?? 0),
    maxDailyRainMm: Number(props.maxDailyRainMm ?? 0),
    rainZScore: Number(props.rainZScore ?? 0),
    tempZScore: Number(props.tempZScore ?? 0),
    era5GridCell: String(
      props.era5GridCell ??
        clim?.sourceResolution ??
        (clim?.primaryGridKey ? `1.0 deg Grid (${clim.primaryGridKey})` : '1.0 deg Reanalysis')
    ),
    monthlyRain: (props.monthlyRain as number[] | undefined) ?? [],
    monthlyTmean: (props.monthlyTmean as number[] | undefined) ?? [],
    monthlyRh: (props.monthlyRh as number[] | undefined) ?? [],
  };
}

const INDIA_BOUNDS: L.LatLngBoundsExpression = [
  [6.5, 68.0],
  [37.2, 97.5],
];

const ENV_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ENV_TILE_ATTR =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION ||
  '&copy; OpenStreetMap contributors';
const ENV_DARK_INVERT =
  String(import.meta.env.VITE_MAP_TILE_DARK_INVERT ?? 'true').toLowerCase() !==
  'false';

const TILE_CONFIG: Record<
  Exclude<BasemapStyle, 'vector'>,
  { url: string; attribution: string; darkFilter: boolean }
> = {
  dark: {
    url: ENV_TILE_URL,
    attribution: ENV_TILE_ATTR,
    darkFilter: ENV_DARK_INVERT,
  },
  terrain: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    darkFilter: false,
  },
};

function getContinuousColor(
  value: number | null | undefined,
  min: number,
  max: number,
  stops: [string, string, string, string]
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '#475569';
  }
  const ratio = Math.max(
    0,
    Math.min(1, (value - min) / Math.max(max - min, 0.01))
  );
  if (ratio < 0.33) return stops[0];
  if (ratio < 0.66) return stops[1];
  if (ratio < 0.85) return stops[2];
  return stops[3];
}

function getDivergingAnomalyColor(
  z: number | null | undefined,
  mode: 'rain' | 'temp'
): string {
  if (z === null || z === undefined || Number.isNaN(z)) return '#475569';
  if (mode === 'rain') {
    if (z <= -1.5) return '#E05252';
    if (z <= -0.6) return '#F59E0B';
    if (z >= 1.5) return '#2DD4BF';
    if (z >= 0.6) return '#38BDF8';
    return '#334155';
  }
  if (z >= 1.5) return '#E05252';
  if (z >= 0.6) return '#F59E0B';
  if (z <= -1.5) return '#38BDF8';
  if (z <= -0.6) return '#2DD4BF';
  return '#334155';
}

function colorForRecord(
  metric: MapLayerMetric,
  rec: {
    available?: boolean;
    clusterColor?: string;
    annualRainfallMm?: number | null;
    meanTempC?: number | null;
    meanHumidityPct?: number | null;
    rainAnomalyZ?: number | null;
    tempAnomalyZ?: number | null;
  } | null
): string {
  if (!rec || rec.available === false) {
    return '#475569';
  }
  switch (metric) {
    case 'cluster':
      return rec.clusterColor || '#475569';
    case 'rainfall':
      return getContinuousColor(rec.annualRainfallMm, 500, 3200, [
        '#1E3A5F',
        '#0284C7',
        '#0EA5E9',
        '#2DD4BF',
      ]);
    case 'temperature':
      return getContinuousColor(rec.meanTempC, 8, 30, [
        '#38BDF8',
        '#2DD4BF',
        '#F59E0B',
        '#E05252',
      ]);
    case 'humidity':
      return getContinuousColor(rec.meanHumidityPct, 42, 85, [
        '#F59E0B',
        '#38BDF8',
        '#0EA5E9',
        '#14B8A6',
      ]);
    case 'rain_anomaly':
      return getDivergingAnomalyColor(rec.rainAnomalyZ, 'rain');
    case 'temp_anomaly':
      return getDivergingAnomalyColor(rec.tempAnomalyZ, 'temp');
    case 'boundaries':
      return '#13213A';
  }
}

const MapViewportController: React.FC<{
  statesGeojson: IndiaStateFeatureCollection | null;
  stateDistrictsGeojson: DistrictBoundaryCollection | null;
  panchayatsGeojson: PanchayatFeatureCollection | null;
  subLayerFeatures?: GeoPolygonFeature[];
  gpFeatures?: GeoPolygonFeature[];
  villageFeatures?: GeoPolygonFeature[];
  selectedState: string;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  selectedBlock: string;
  selectedBlockId?: string;
  selectedSubdistrictId?: string;
  selectedVillageCode?: string;
  selectedPanchayat: PanchayatProperties | null;
  onMapReady: (map: L.Map, zoom: number) => void;
  onZoomChange: (zoom: number) => void;
}> = ({
  statesGeojson,
  stateDistrictsGeojson,
  panchayatsGeojson,
  subLayerFeatures,
  gpFeatures,
  villageFeatures,
  selectedState,
  selectedDistrictUid,
  selectedDistrictName,
  selectedBlock,
  selectedBlockId,
  selectedSubdistrictId,
  selectedVillageCode,
  selectedPanchayat,
  onMapReady,
  onZoomChange,
}) => {
  const map = useMap();

  useEffect(() => {
    onMapReady(map, map.getZoom());
    const handleZoom = () => onZoomChange(map.getZoom());
    map.on('zoomend', handleZoom);

    const el = map.getContainer();
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);
    return () => {
      map.off('zoomend', handleZoom);
      ro.disconnect();
    };
  }, [map, onMapReady, onZoomChange]);

  // Fit to Village if selected
  useEffect(() => {
    if (villageFeatures && villageFeatures.length > 0 && selectedVillageCode && selectedVillageCode !== 'ALL') {
      const match = villageFeatures.find((f) => String(f.properties?.code) === selectedVillageCode);
      if (match) {
        const b = L.geoJSON(match as unknown as GeoJSON.Feature).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [55, 55], maxZoom: 14, animate: false });
          return;
        }
      }
    }

    // Fit to Panchayat (Pan-India API shard or Kerala)
    if (selectedPanchayat) {
      const apiMatch = gpFeatures?.find(
        (f) =>
          String(f.properties?.code ?? f.properties?.id) === selectedPanchayat.id ||
          String(f.properties?.name) === selectedPanchayat.name
      );
      if (apiMatch) {
        const b = L.geoJSON(apiMatch as unknown as GeoJSON.Feature).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [45, 45], maxZoom: 13, animate: false });
          return;
        }
      }
      if (selectedState === 'Kerala' && panchayatsGeojson) {
        const match = panchayatsGeojson.features.find(
          (f) =>
            f.properties.id === selectedPanchayat.id ||
            f.properties.name === selectedPanchayat.name
        );
        if (match) {
          const b = L.geoJSON(match as unknown as GeoJSON.Feature).getBounds();
          if (b.isValid()) {
            map.stop();
            map.fitBounds(b, { padding: [45, 45], maxZoom: 12, animate: false });
            return;
          }
        }
      }
      if (
        selectedPanchayat.lat != null &&
        selectedPanchayat.lon != null &&
        Number.isFinite(selectedPanchayat.lat) &&
        Number.isFinite(selectedPanchayat.lon)
      ) {
        map.stop();
        map.setView([selectedPanchayat.lat, selectedPanchayat.lon], 12, { animate: false });
        return;
      }
    }

    // Fit to selected Block / Sub-district shard
    const activeSubCode =
      selectedSubdistrictId && selectedSubdistrictId !== 'ALL'
        ? selectedSubdistrictId
        : selectedBlockId && selectedBlockId !== 'ALL'
          ? selectedBlockId
          : '';
    if (activeSubCode && subLayerFeatures && subLayerFeatures.length > 0) {
      const hit = subLayerFeatures.find((f) => String(f.properties?.code) === activeSubCode);
      if (hit) {
        const b = L.geoJSON(hit as unknown as GeoJSON.Feature).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [36, 36], maxZoom: 11, animate: false });
          return;
        }
      }
    }

    if (selectedBlock !== 'ALL' && gpFeatures && gpFeatures.length > 0) {
      const b = L.geoJSON({
        type: 'FeatureCollection',
        features: gpFeatures as unknown as GeoJSON.Feature[],
      } as GeoJSON.FeatureCollection).getBounds();
      if (b.isValid()) {
        map.stop();
        map.fitBounds(b, { padding: [36, 36], maxZoom: 11, animate: false });
        return;
      }
    }

    // Fit to Block in Kerala
    if (
      selectedState === 'Kerala' &&
      selectedBlock !== 'ALL' &&
      panchayatsGeojson
    ) {
      const matching = panchayatsGeojson.features.filter(
        (f) =>
          f.properties.block === selectedBlock &&
          (selectedDistrictName === 'ALL' ||
            f.properties.district === selectedDistrictName)
      );
      if (matching.length > 0) {
        const b = L.geoJSON({
          type: 'FeatureCollection',
          features: matching as unknown as GeoJSON.Feature[],
        } as GeoJSON.FeatureCollection).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [36, 36], maxZoom: 11, animate: false });
          return;
        }
      }
    }

    // Fit to selected District
    if (
      selectedState !== 'ALL' &&
      selectedDistrictUid !== 'ALL' &&
      stateDistrictsGeojson
    ) {
      const distMatch = stateDistrictsGeojson.features.find(
        (f) => f.properties.uid === selectedDistrictUid
      );
      if (distMatch) {
        const b = L.geoJSON(distMatch as unknown as GeoJSON.Feature).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [40, 40], maxZoom: 10, animate: false });
          return;
        }
      }
    }

    // Fit to selected State
    if (selectedState !== 'ALL' && statesGeojson) {
      if (stateDistrictsGeojson && stateDistrictsGeojson.features.length > 0) {
        const b = L.geoJSON(
          stateDistrictsGeojson as unknown as GeoJSON.GeoJsonObject
        ).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [28, 28], maxZoom: 11, animate: false });
          return;
        }
      }
      const stMatch = statesGeojson.features.find(
        (f) => f.properties.name === selectedState
      );
      if (stMatch) {
        const b = L.geoJSON(stMatch as unknown as GeoJSON.Feature).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [28, 28], maxZoom: 11, animate: false });
          return;
        }
      }
    }

    // Fit to all India
    if (selectedState === 'ALL') {
      if (statesGeojson) {
        const b = L.geoJSON(
          statesGeojson as unknown as GeoJSON.GeoJsonObject
        ).getBounds();
        if (b.isValid()) {
          map.stop();
          map.fitBounds(b, { padding: [16, 16], maxZoom: 6, animate: false });
          return;
        }
      }
      map.fitBounds(INDIA_BOUNDS, { padding: [16, 16], animate: false });
    }
  }, [
    statesGeojson,
    stateDistrictsGeojson,
    panchayatsGeojson,
    subLayerFeatures,
    gpFeatures,
    villageFeatures,
    selectedState,
    selectedDistrictUid,
    selectedDistrictName,
    selectedBlock,
    selectedBlockId,
    selectedSubdistrictId,
    selectedVillageCode,
    selectedPanchayat,
    map,
  ]);

  return null;
};

export const HierarchicalClimateMap: React.FC<HierarchicalClimateMapProps> = ({
  statesGeojson,
  stateDistrictsGeojson,
  panchayatsGeojson,
  yearlyClimate,
  selectedState,
  selectedDistrictUid,
  selectedDistrictName,
  selectedBlock,
  selectedPanchayat,
  onSelectState,
  onSelectDistrict,
  onSelectPanchayat,
  blocksResponse,
  selectedBlockId = 'ALL',
  onSelectBlock,
  subdistrictsResponse,
  subLayerMode = 'blocks',
  selectedSubdistrictId = 'ALL',
  onSelectSubdistrict,
  panchayatsResponse,
  villagesResponse,
  selectedVillageCode = 'ALL',
  onSelectVillage,
  activeClusterFilter,
  onToggleClusterFilter,
  layerMetric,
  onLayerMetricChange,
  heightClass = 'h-[540px] lg:h-[600px]',
  climateDiscoveryResult,
  manualK: _manualK,
  onSelectManualK,
}) => {
  const mapInstanceRef = useRef<L.Map | null>(null);
  const stateLayerRef = useRef<L.GeoJSON | null>(null);
  const districtLayerRef = useRef<L.GeoJSON | null>(null);
  const subLayerRef = useRef<L.GeoJSON | null>(null);
  const panchayatLayerRef = useRef<L.GeoJSON | null>(null);
  const villageLayerRef = useRef<L.GeoJSON | null>(null);

  const [basemap, setBasemap] = useState<BasemapStyle>('dark');
  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteSearchHits, setRemoteSearchHits] = useState<GeoSearchResult[]>([]);
  const [currentZoom, setCurrentZoom] = useState<number>(5);

  const isStateView = selectedState !== 'ALL';

  const normKey = (s?: string) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const normalizedYearlyStates = useMemo(() => {
    if (!yearlyClimate?.states) return null;
    const m = new Map<string, StateYearlySummary>();
    for (const [k, v] of Object.entries(yearlyClimate.states)) {
      m.set(normKey(k), v);
    }
    return m;
  }, [yearlyClimate]);

  // Dominant state-level discovered clusters when viewing at national India level
  const dominantStateClusters = useMemo(() => {
    if (
      !climateDiscoveryResult ||
      climateDiscoveryResult.level !== 'india' ||
      !climateDiscoveryResult.unitAssignments ||
      !climateDiscoveryResult.clusters
    ) {
      return null;
    }
    const stateCounts = new Map<string, Map<number, number>>();
    for (const u of Object.values(climateDiscoveryResult.unitAssignments)) {
      if (!u.state) continue;
      let map = stateCounts.get(u.state);
      if (!map) {
        map = new Map<number, number>();
        stateCounts.set(u.state, map);
      }
      map.set(u.clusterId, (map.get(u.clusterId) ?? 0) + 1);
    }
    const result = new Map<
      string,
      { clusterId: number; clusterName: string; clusterColor: string }
    >();
    const clusterMap = new Map(
      climateDiscoveryResult.clusters.map((c) => [c.id, c])
    );
    for (const [st, cMap] of stateCounts.entries()) {
      let bestCid = -1;
      let bestCnt = -1;
      for (const [cid, cnt] of cMap.entries()) {
        if (cnt > bestCnt) {
          bestCnt = cnt;
          bestCid = cid;
        }
      }
      const cl = clusterMap.get(bestCid);
      if (cl) {
        const item = {
          clusterId: cl.id,
          clusterName: cl.name,
          clusterColor: cl.color,
        };
        result.set(st, item);
        result.set(normKey(st), item);
      }
    }
    return result;
  }, [climateDiscoveryResult]);
  const activeSubFeatures = useMemo(() => {
    if (selectedDistrictUid === 'ALL') return [];
    return subLayerMode === 'subdistricts'
      ? (subdistrictsResponse?.features ?? [])
      : (blocksResponse?.features ?? []);
  }, [selectedDistrictUid, subLayerMode, subdistrictsResponse, blocksResponse]);

  const apiGpFeatures = useMemo(() => {
    if (selectedDistrictUid === 'ALL' || !panchayatsResponse?.available) return [];
    return panchayatsResponse.features ?? [];
  }, [selectedDistrictUid, panchayatsResponse]);

  const villageFeatures = useMemo(() => {
    if (selectedDistrictUid === 'ALL' || !villagesResponse?.available) return [];
    return villagesResponse.features ?? [];
  }, [selectedDistrictUid, villagesResponse]);

  useEffect(() => {
    let active = true;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setRemoteSearchHits([]);
      return;
    }
    const timer = window.setTimeout(() => {
      searchGeoEntities(q, 8).then((hits) => {
        if (active) setRemoteSearchHits(hits);
      });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const showKeralaPanchayats =
    apiGpFeatures.length === 0 &&
    selectedState === 'Kerala' &&
    selectedDistrictName !== 'ALL' &&
    panchayatsGeojson !== null;

  const keralaFilteredPanchayats = useMemo(() => {
    if (!showKeralaPanchayats || !panchayatsGeojson) return null;
    const feats = panchayatsGeojson.features.filter((f) => {
      if (f.properties.district !== selectedDistrictName) return false;
      if (selectedBlock !== 'ALL' && f.properties.block !== selectedBlock)
        return false;
      return true;
    });
    return {
      ...panchayatsGeojson,
      features: feats,
    };
  }, [
    showKeralaPanchayats,
    panchayatsGeojson,
    selectedDistrictName,
    selectedBlock,
  ]);

  // Global Search across States, Districts in active state, and Kerala Panchayats
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      kind: 'state' | 'district' | 'panchayat' | 'remote';
      label: string;
      hierarchy: string;
      color: string;
      payload: unknown;
    }> = [];

    if (stateDistrictsGeojson) {
      for (const df of stateDistrictsGeojson.features) {
        if (
          df.properties.name.toLowerCase().includes(q) ||
          df.properties.dtCode.toLowerCase().includes(q)
        ) {
          const rec = yearlyClimate?.districts[df.properties.uid];
          results.push({
            kind: 'district',
            label: df.properties.name,
            hierarchy: `${df.properties.state} · Code ${df.properties.dtCode}`,
            color: rec?.clusterColor ?? '#38BDF8',
            payload: df,
          });
        }
        if (results.length >= 6) break;
      }
    }

    if (yearlyClimate) {
      for (const rec of Object.values(yearlyClimate.districts)) {
        if (results.length >= 8) break;
        if (
          rec.state !== selectedState &&
          (rec.name.toLowerCase().includes(q) ||
            rec.dtCode.toLowerCase().includes(q))
        ) {
          results.push({
            kind: 'district',
            label: rec.name,
            hierarchy: `${rec.state} · Code ${rec.dtCode}`,
            color: rec.clusterColor,
            payload: rec,
          });
        }
      }
    }

    if (statesGeojson) {
      for (const sf of statesGeojson.features) {
        if (results.length >= 10) break;
        if (sf.properties.name.toLowerCase().includes(q)) {
          results.push({
            kind: 'state',
            label: sf.properties.name,
            hierarchy: `India › ${sf.properties.type} (${sf.properties.districtCount} districts)`,
            color: sf.properties.clusterColor,
            payload: sf.properties.name,
          });
        }
      }
    }

    if (selectedState === 'Kerala' && panchayatsGeojson) {
      for (const pf of panchayatsGeojson.features) {
        if (results.length >= 12) break;
        if (
          pf.properties.name.toLowerCase().includes(q) ||
          pf.properties.id.toLowerCase().includes(q)
        ) {
          results.push({
            kind: 'panchayat',
            label: pf.properties.name,
            hierarchy: `Kerala › ${pf.properties.district} › ${pf.properties.block}`,
            color: pf.properties.clusterColor,
            payload: pf.properties,
          });
        }
      }
    }

    for (const hit of remoteSearchHits) {
      if (results.length >= 12) break;
      if (hit.level === 'blocks' || hit.level === 'subdistricts') {
        results.push({
          kind: 'remote',
          label: hit.name,
          hierarchy: `${hit.level === 'blocks' ? 'Block' : 'Sub-Dist'} › ${hit.parentName ?? ''}`,
          color: hit.level === 'blocks' ? '#2DD4BF' : '#38BDF8',
          payload: hit,
        });
      }
    }

    return results.slice(0, 10);
  }, [
    searchQuery,
    remoteSearchHits,
    stateDistrictsGeojson,
    statesGeojson,
    panchayatsGeojson,
    yearlyClimate,
    selectedState,
  ]);

  const year = yearlyClimate?.year ?? 2025;
  const activeCountLabel = useMemo(() => {
    if (villageFeatures.length > 0) {
      return `${villageFeatures.length} Villages`;
    }
    if (apiGpFeatures.length > 0) {
      return `${apiGpFeatures.length} Gram Panchayats`;
    }
    if (activeSubFeatures.length > 0) {
      return `${activeSubFeatures.length} ${subLayerMode === 'subdistricts' ? 'Sub-Districts' : 'Blocks'} in ${selectedDistrictName}`;
    }
    if (showKeralaPanchayats && keralaFilteredPanchayats) {
      const cnt = keralaFilteredPanchayats.features.length;
      return `${cnt} ${cnt === 1 ? 'Panchayat' : 'Panchayats'}`;
    }
    if (isStateView && stateDistrictsGeojson) {
      const cnt = stateDistrictsGeojson.features.length;
      return `${cnt} ${cnt === 1 ? 'District' : 'Districts'} in ${selectedState}`;
    }
    return `${statesGeojson?.features.length ?? 36} States & UTs`;
  }, [
    villageFeatures,
    apiGpFeatures,
    activeSubFeatures,
    subLayerMode,
    selectedDistrictName,
    showKeralaPanchayats,
    keralaFilteredPanchayats,
    isStateView,
    stateDistrictsGeojson,
    selectedState,
    statesGeojson,
  ]);

  // Scoped cluster legend matching visible geography (India, State, District, or Kerala Panchayats)
  const scopedLegendClusters = useMemo(() => {
    // 1. Data-Driven Dynamic Climate Discovery clusters if available
    if (
      climateDiscoveryResult &&
      climateDiscoveryResult.clusters &&
      climateDiscoveryResult.clusters.length > 0
    ) {
      return climateDiscoveryResult.clusters.map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        count: c.unitCount,
      }));
    }

    if (!yearlyClimate) return [];
    if (showKeralaPanchayats && keralaFilteredPanchayats) {
      const map = new Map<
        number,
        { id: number; name: string; color: string; count: number }
      >();
      for (const f of keralaFilteredPanchayats.features) {
        const p = f.properties;
        const cur = map.get(p.clusterId) ?? {
          id: p.clusterId,
          name: p.clusterName,
          color: p.clusterColor,
          count: 0,
        };
        cur.count += 1;
        map.set(p.clusterId, cur);
      }
      return Array.from(map.values()).sort((a, b) => b.count - a.count);
    }

    if (!isStateView) {
      return yearlyClimate.clusters;
    }

    const scopedRecords = Object.values(yearlyClimate.districts).filter((d) => {
      if (d.state !== selectedState) return false;
      if (selectedDistrictUid !== 'ALL' && d.uid !== selectedDistrictUid) {
        return false;
      }
      return true;
    });
    const counts = new Map<number, number>();
    for (const r of scopedRecords) {
      if (r.available && r.clusterId !== null) {
        counts.set(r.clusterId, (counts.get(r.clusterId) ?? 0) + 1);
      }
    }
    return yearlyClimate.clusters
      .map((c) => ({ ...c, count: counts.get(c.id) ?? 0 }))
      .filter((c) => c.count > 0);
  }, [
    climateDiscoveryResult,
    yearlyClimate,
    showKeralaPanchayats,
    keralaFilteredPanchayats,
    isStateView,
    selectedState,
    selectedDistrictUid,
  ]);

  const discKey = `k${climateDiscoveryResult?.selectedK ?? 'auto'}-${climateDiscoveryResult?.status ?? 'none'}`;
  const stateLayerKey = `states-${year}-${layerMetric}-${selectedState}-${activeClusterFilter ?? 'all'}-${discKey}`;
  const districtLayerKey = `dists-${selectedState}-${year}-${layerMetric}-${selectedDistrictUid}-${activeClusterFilter ?? 'all'}-${discKey}-${currentZoom >= 7 ? 'lbl' : 'nolbl'}`;
  const subLayerKey = `sub-${subLayerMode}-${selectedDistrictUid}-${selectedBlockId}-${selectedSubdistrictId}-${activeSubFeatures.length}-${discKey}`;
  const apiGpLayerKey = `apigp-${selectedDistrictUid}-${selectedBlockId}-${selectedPanchayat?.id ?? 'none'}-${apiGpFeatures.length}-${discKey}`;
  const villageLayerKey = `vil-${selectedDistrictUid}-${selectedBlockId}-${selectedPanchayat?.id ?? 'none'}-${selectedVillageCode}-${villageFeatures.length}`;
  const panchayatLayerKey = `panch-${selectedDistrictName}-${selectedBlock}-${selectedPanchayat?.id ?? 'none'}-${discKey}`;

  return (
    <div
      className={`relative isolate z-0 w-full overflow-hidden rounded-b-lg bg-[#070C17] ${heightClass} ${
        basemap === 'dark' && TILE_CONFIG.dark.darkFilter
          ? 'mc-osm-dark-tiles'
          : ''
      }`}
    >
      <MapContainer
        bounds={INDIA_BOUNDS}
        minZoom={4}
        maxZoom={14}
        zoomControl={false}
        zoomAnimation={false}
        preferCanvas={true}
        attributionControl={true}
        className="h-full w-full z-0"
      >
        {basemap !== 'vector' && (
          <TileLayer
            key={basemap}
            url={TILE_CONFIG[basemap].url}
            attribution={TILE_CONFIG[basemap].attribution}
            maxZoom={18}
          />
        )}

        <MapViewportController
          statesGeojson={statesGeojson}
          stateDistrictsGeojson={stateDistrictsGeojson}
          panchayatsGeojson={panchayatsGeojson}
          subLayerFeatures={activeSubFeatures}
          gpFeatures={apiGpFeatures}
          villageFeatures={villageFeatures}
          selectedState={selectedState}
          selectedDistrictUid={selectedDistrictUid}
          selectedDistrictName={selectedDistrictName}
          selectedBlock={selectedBlock}
          selectedBlockId={selectedBlockId}
          selectedSubdistrictId={selectedSubdistrictId}
          selectedVillageCode={selectedVillageCode}
          selectedPanchayat={selectedPanchayat}
          onMapReady={(m, z) => {
            mapInstanceRef.current = m;
            setCurrentZoom(z);
            m.attributionControl?.setPrefix(false);
          }}
          onZoomChange={setCurrentZoom}
        />

        {/* Layer 1: National India States (colored at India level; crisp reference outline when a State is selected) */}
        {statesGeojson && (
          <RLGeoJSON
            key={stateLayerKey}
            ref={(instance) => {
              stateLayerRef.current = instance ?? null;
            }}
            data={statesGeojson as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const stName = feature?.properties?.name as string;
              const normName = normKey(stName);
              const isSelectedState = selectedState === stName || normKey(selectedState) === normName;
              const stSummary: StateYearlySummary | undefined =
                yearlyClimate?.states[stName] ?? normalizedYearlyStates?.get(normName);

              if (isStateView) {
                return {
                  fillColor: 'transparent',
                  fillOpacity: 0,
                  color: isSelectedState ? '#2DD4BF' : 'rgba(148, 163, 184, 0.28)',
                  weight: isSelectedState ? 2.4 : 0.7,
                  opacity: isSelectedState ? 0.95 : 0.45,
                  interactive: !isSelectedState && selectedDistrictUid === 'ALL',
                };
              }

              const dominant = dominantStateClusters?.get(normName) ?? dominantStateClusters?.get(stName);
              const rec = {
                available: true,
                clusterColor:
                  dominant?.clusterColor ??
                  stSummary?.clusterColor ??
                  (feature?.properties?.clusterColor as string) ??
                  '#475569',
                annualRainfallMm:
                  stSummary?.annualRainfallMm ??
                  (feature?.properties?.annualRainfallMm as number) ??
                  null,
                meanTempC:
                  stSummary?.meanTempC ??
                  (feature?.properties?.meanTempC as number) ??
                  null,
                meanHumidityPct:
                  stSummary?.meanHumidityPct ??
                  (feature?.properties?.meanHumidityPct as number) ??
                  null,
                rainAnomalyZ: stSummary?.rainAnomalyZ ?? null,
                tempAnomalyZ: stSummary?.tempAnomalyZ ?? null,
              };

              const matchesCluster =
                activeClusterFilter === null ||
                (dominant
                  ? dominant.clusterId === activeClusterFilter
                  : stSummary?.clusterId === activeClusterFilter);

              return {
                fillColor: colorForRecord(layerMetric, rec),
                color:
                  layerMetric === 'boundaries'
                    ? '#2DD4BF'
                    : 'rgba(15, 23, 42, 0.92)',
                weight: layerMetric === 'boundaries' ? 1.2 : 0.95,
                opacity: 0.9,
                fillOpacity:
                  layerMetric === 'boundaries'
                    ? 0.14
                    : matchesCluster
                      ? 0.74
                      : 0.14,
              };
            }}
            onEachFeature={(feature, layer) => {
              const stName = feature.properties.name as string;
              const normName = normKey(stName);
              const path = layer as L.Path;
              if (isStateView && (selectedState === stName || normKey(selectedState) === normName || selectedDistrictUid !== 'ALL')) {
                return;
              }
              const stSummary = yearlyClimate?.states[stName] ?? normalizedYearlyStates?.get(normName);
              const dominant = dominantStateClusters?.get(normName) ?? dominantStateClusters?.get(stName);
              const stClusterColor =
                dominant?.clusterColor ??
                stSummary?.clusterColor ??
                (feature.properties.clusterColor as string) ??
                '#475569';
              const stClusterName =
                dominant?.clusterName ??
                stSummary?.clusterName ??
                (feature.properties.clusterName as string) ??
                'Unclassified';
              const rainStr =
                stSummary?.annualRainfallMm !== undefined
                  ? `${stSummary.annualRainfallMm.toFixed(0)} mm`
                  : feature.properties.annualRainfallMm !== undefined
                    ? `${Number(feature.properties.annualRainfallMm).toFixed(0)} mm`
                    : 'Unavailable';
              const tempStr =
                stSummary?.meanTempC !== undefined
                  ? `${stSummary.meanTempC.toFixed(2)} °C`
                  : feature.properties.meanTempC !== undefined
                    ? `${Number(feature.properties.meanTempC).toFixed(2)} °C`
                    : 'Unavailable';

              path.bindTooltip(
                isStateView
                  ? `<div style="min-width:150px"><div style="font-weight:600;color:#F8FAFC">${stName}</div><div style="font-size:10.5px;color:#94A3B8">Click to switch state (${feature.properties.districtCount} districts)</div></div>`
                  : `<div style="min-width:185px">
                  <div style="font-weight:600;color:#F8FAFC;margin-bottom:2px">${stName}</div>
                  <div style="font-size:11px;color:#94A3B8;margin-bottom:5px">${feature.properties.districtCount} districts · ${year}</div>
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${stClusterColor}"></span>
                    <span style="font-size:11px;color:#E2E8F0">${stClusterName}</span>
                    ${dominant ? `<span style="font-size:9.5px;color:#2DD4BF;background:rgba(45,212,191,0.15);padding:1px 5px;border-radius:3px;margin-left:auto">Auto K=${climateDiscoveryResult?.selectedK}</span>` : ''}
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;border-top:1px solid rgba(148,163,184,0.18);padding-top:5px">
                    <div><span style="color:#64748B">Rain:</span> <strong style="color:#38BDF8">${rainStr}</strong></div>
                    <div><span style="color:#64748B">Temp:</span> <strong style="color:#2DD4BF">${tempStr}</strong></div>
                  </div>
                </div>`,
                { sticky: true, direction: 'top', opacity: 1, className: 'mc-leaflet-tooltip' }
              );

              path.on({
                mouseover: () => {
                  path.setStyle(
                    isStateView
                      ? { weight: 1.4, color: '#94A3B8', fillOpacity: 0.08 }
                      : { weight: 2.0, color: '#F1F5F9', fillOpacity: 0.88 }
                  );
                },
                mouseout: () => {
                  stateLayerRef.current?.resetStyle(path);
                },
                click: () => {
                  onSelectState(stName);
                },
              });
            }}
          />
        )}

        {/* Layer 2: District Polygons when a State is Selected */}
        {isStateView && stateDistrictsGeojson && (
          <RLGeoJSON
            key={districtLayerKey}
            ref={(instance) => {
              districtLayerRef.current = instance ?? null;
            }}
            data={stateDistrictsGeojson as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const uid = feature?.properties?.uid as string;
              const rec: DistrictClimateRecord | undefined =
                yearlyClimate?.districts[uid];
              const isSelected = selectedDistrictUid === uid;
              const disc = climateDiscoveryResult?.unitAssignments?.[uid];
              const effectiveRec = rec
                ? {
                    ...rec,
                    clusterColor: disc?.clusterColor ?? rec.clusterColor,
                    clusterName: disc?.clusterName ?? rec.clusterName,
                    clusterId: disc?.clusterId ?? rec.clusterId,
                  }
                : null;

              const matchesCluster =
                activeClusterFilter === null ||
                (disc
                  ? disc.clusterId === activeClusterFilter
                  : rec?.clusterId === activeClusterFilter);

              return {
                fillColor: colorForRecord(layerMetric, effectiveRec),
                color: isSelected
                  ? '#FFFFFF'
                  : rec?.available === false
                    ? '#64748B'
                    : layerMetric === 'boundaries'
                      ? '#38BDF8'
                      : 'rgba(15, 23, 42, 0.9)',
                weight: isSelected ? 2.4 : 1.0,
                dashArray: rec?.available === false ? '4 4' : undefined,
                opacity: 0.95,
                fillOpacity:
                  showKeralaPanchayats ||
                  activeSubFeatures.length > 0 ||
                  apiGpFeatures.length > 0 ||
                  villageFeatures.length > 0
                    ? isSelected
                      ? 0.08
                      : 0.25
                    : layerMetric === 'boundaries'
                      ? isSelected
                        ? 0.35
                        : 0.12
                      : isSelected
                        ? 0.92
                        : matchesCluster
                          ? 0.78
                          : 0.15,
              };
            }}
            onEachFeature={(feature, layer) => {
              const props = feature.properties as DistrictBoundaryFeature['properties'];
              const path = layer as L.Path;
              const rec = yearlyClimate?.districts[props.uid];
              const disc = climateDiscoveryResult?.unitAssignments?.[props.uid];
              const effectiveColor = disc?.clusterColor ?? rec?.clusterColor ?? '#475569';
              const effectiveName = disc?.clusterName ?? rec?.clusterName ?? 'Unclassified';

              const statusRow =
                !rec || !rec.available
                  ? `<div style="color:#F59E0B;font-size:11px;margin-top:4px;line-height:1.35">Data unavailable for ${year} (Unclassified). Boundary retained without fabricated climate metrics.</div>`
                  : `<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
                      <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${effectiveColor}"></span>
                      <span style="font-size:11px;color:#E2E8F0">${effectiveName}</span>
                      ${disc ? `<span style="font-size:9.5px;color:#2DD4BF;background:rgba(45,212,191,0.15);padding:1px 5px;border-radius:3px;margin-left:auto">Auto K=${climateDiscoveryResult?.selectedK}</span>` : ''}
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;border-top:1px solid rgba(148,163,184,0.18);padding-top:5px">
                      <div><span style="color:#64748B">Rain:</span> <strong style="color:#38BDF8">${rec.annualRainfallMm?.toFixed(0)} mm</strong></div>
                      <div><span style="color:#64748B">Temp:</span> <strong style="color:#2DD4BF">${rec.meanTempC?.toFixed(2)} °C</strong></div>
                      <div><span style="color:#64748B">RH:</span> <strong style="color:#CBD5E1">${rec.meanHumidityPct?.toFixed(1)}%</strong></div>
                      <div><span style="color:#64748B">Anom:</span> <strong style="color:#F59E0B">${(rec.rainAnomalyZ ?? 0) >= 0 ? '+' : ''}${(rec.rainAnomalyZ ?? 0).toFixed(2)}σ</strong></div>
                    </div>`;

              path.bindTooltip(
                `<div style="min-width:190px">
                  <div style="font-weight:600;color:#F8FAFC;margin-bottom:2px">${props.name}</div>
                  <div style="font-size:11px;color:#94A3B8;margin-bottom:5px">${props.state} · Code ${props.dtCode} · ${year}</div>
                  ${statusRow}
                </div>`,
                {
                  sticky: true,
                  direction: 'top',
                  opacity: 1,
                  className: 'mc-leaflet-tooltip',
                }
              );

              path.on({
                mouseover: () => {
                  if (selectedDistrictUid !== props.uid) {
                    path.setStyle({ weight: 2.0, color: '#F8FAFC', fillOpacity: 0.9 });
                  }
                },
                mouseout: () => {
                  districtLayerRef.current?.resetStyle(path);
                },
                click: () => {
                  onSelectDistrict(props.uid, props.name);
                },
              });
            }}
          />
        )}

        {/* Layer 3a: Pan-India Block OR Sub-District Polygons for any selected District */}
        {selectedDistrictUid !== 'ALL' && activeSubFeatures.length > 0 && (
          <RLGeoJSON
            key={subLayerKey}
            ref={(instance) => {
              subLayerRef.current = instance ?? null;
            }}
            data={{ type: 'FeatureCollection', features: activeSubFeatures } as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const pr = (feature?.properties ?? {}) as Record<string, unknown>;
              const code = String(pr.code ?? '');
              const bid = String(pr.id ?? code);
              const bName = String(pr.name ?? pr.blockName ?? '');
              const disc =
                climateDiscoveryResult?.unitAssignments?.[code] ??
                climateDiscoveryResult?.unitAssignments?.[bid] ??
                climateDiscoveryResult?.unitAssignments?.[bName];
              const clim = pr.climate as CoarseGridClimateSummary | undefined;
              const isSel =
                subLayerMode === 'subdistricts'
                  ? selectedSubdistrictId === code
                  : selectedBlockId === code;
              const hasChildLayer = apiGpFeatures.length > 0 || showKeralaPanchayats;
              return {
                fillColor:
                  disc?.clusterColor ??
                  clim?.clusterColor ??
                  (subLayerMode === 'subdistricts' ? '#38BDF8' : '#2DD4BF'),
                color: isSel ? '#FFFFFF' : subLayerMode === 'subdistricts' ? '#38BDF8' : '#2DD4BF',
                weight: isSel ? 2.4 : 1.15,
                opacity: 0.95,
                fillOpacity: hasChildLayer ? 0.08 : isSel ? 0.65 : 0.42,
              };
            }}
            onEachFeature={(feature, layer) => {
              const pr = (feature.properties ?? {}) as Record<string, unknown>;
              const path = layer as L.Path;
              const code = String(pr.code ?? '');
              const bid = String(pr.id ?? code);
              const name = String(pr.name ?? pr.blockName ?? '');
              const disc =
                climateDiscoveryResult?.unitAssignments?.[code] ??
                climateDiscoveryResult?.unitAssignments?.[bid] ??
                climateDiscoveryResult?.unitAssignments?.[name];
              const clim = pr.climate as CoarseGridClimateSummary | undefined;
              const rain = clim?.annualRainfallMm != null ? `${clim.annualRainfallMm} mm` : '—';
              const temp = clim?.meanTempC != null ? `${clim.meanTempC} °C` : '—';
              const bColor = disc?.clusterColor ?? clim?.clusterColor ?? '#38BDF8';
              const bClusterName = disc?.clusterName ?? clim?.clusterName ?? 'Regional Grid Regime';

              path.bindTooltip(
                `<div style="min-width:190px">
                  <div style="font-weight:600;color:#F8FAFC">${name} (${subLayerMode === 'subdistricts' ? 'Sub-District' : 'Block'})</div>
                  <div style="font-size:10.5px;color:#94A3B8;margin-bottom:4px">LGD: ${pr.lgdCode ?? code} · ${pr.districtName ?? ''}</div>
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${bColor}"></span>
                    <span style="font-size:11px;color:#E2E8F0">${bClusterName}</span>
                    ${disc ? `<span style="font-size:9px;color:#2DD4BF;background:rgba(45,212,191,0.15);padding:1px 4px;border-radius:3px;margin-left:auto">Auto K=${climateDiscoveryResult?.selectedK}</span>` : ''}
                  </div>
                  ${
                    clim?.available
                      ? `<div style="font-size:11px;color:#94A3B8">${rain} · ${temp}</div>
                         <div style="font-size:10px;color:#F59E0B;margin-top:2px">1.0° coarse-grid spatial aggregate</div>`
                      : ''
                  }
                </div>`,
                { sticky: true, direction: 'top', opacity: 1, className: 'mc-leaflet-tooltip' }
              );
              path.on({
                click: () => {
                  if (subLayerMode === 'subdistricts') {
                    onSelectSubdistrict?.(code);
                  } else {
                    onSelectBlock?.(code);
                  }
                },
              });
            }}
          />
        )}

        {/* Layer 3b: Pan-India Gram Panchayat Polygons (API Shard: Kerala 941 + 226k Bharatmaps LGD GPs) */}
        {selectedDistrictUid !== 'ALL' && apiGpFeatures.length > 0 && (
          <RLGeoJSON
            key={apiGpLayerKey}
            ref={(instance) => {
              panchayatLayerRef.current = instance ?? null;
            }}
            data={{ type: 'FeatureCollection', features: apiGpFeatures } as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const pr = (feature?.properties ?? {}) as Record<string, unknown>;
              const gpId = String(pr.id ?? pr.code ?? '');
              const disc = climateDiscoveryResult?.unitAssignments?.[gpId];
              const clim = pr.climate as CoarseGridClimateSummary | undefined;
              const isSel = selectedPanchayat?.id === gpId || selectedPanchayat?.name === String(pr.name ?? '');
              return {
                fillColor: disc?.clusterColor ?? String(pr.clusterColor ?? clim?.clusterColor ?? '#2DD4BF'),
                color: isSel ? '#F59E0B' : 'rgba(15, 23, 42, 0.92)',
                weight: isSel ? 3.0 : 0.95,
                opacity: 1,
                fillOpacity: villageFeatures.length > 0 ? 0.16 : isSel ? 0.92 : 0.65,
              };
            }}
            onEachFeature={(feature, layer) => {
              const pr = (feature.properties ?? {}) as Record<string, unknown>;
              const path = layer as L.Path;
              const normalized = toPanchayatProperties(pr);
              const gpId = String(pr.id ?? pr.code ?? '');
              const disc = climateDiscoveryResult?.unitAssignments?.[gpId];
              const clim = pr.climate as CoarseGridClimateSummary | undefined;
              const gpColor = disc?.clusterColor ?? normalized.clusterColor;
              const gpName = disc?.clusterName ?? normalized.clusterName;

              path.bindTooltip(
                `<div style="min-width:185px">
                  <div style="font-weight:600;color:#F8FAFC">${normalized.name}</div>
                  <div style="font-size:10.5px;color:#94A3B8;margin-bottom:3px">${normalized.block} · ${normalized.district}${pr.lgdCode ? ` · LGD ${pr.lgdCode}` : ''}</div>
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${gpColor}"></span>
                    <span style="font-size:11px;color:#E2E8F0">${gpName}</span>
                    ${disc ? `<span style="font-size:9px;color:#2DD4BF;background:rgba(45,212,191,0.15);padding:1px 4px;border-radius:3px;margin-left:auto">Auto</span>` : ''}
                  </div>
                  ${clim?.isCoarseGridWarning ? '<div style="font-size:10px;color:#F59E0B">1.0° coarse-grid estimate</div>' : ''}
                </div>`,
                { sticky: true, direction: 'top', opacity: 1, className: 'mc-leaflet-tooltip' }
              );
              path.on({
                click: () => onSelectPanchayat(normalized),
              });
            }}
          />
        )}

        {/* Layer 3 Fallback: Offline Kerala Grama Panchayat Polygons */}
        {showKeralaPanchayats && keralaFilteredPanchayats && (
          <RLGeoJSON
            key={panchayatLayerKey}
            ref={(instance) => {
              panchayatLayerRef.current = instance ?? null;
            }}
            data={keralaFilteredPanchayats as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const p = feature?.properties as PanchayatProperties;
              const isSel = selectedPanchayat?.id === p?.id;
              const disc = climateDiscoveryResult?.unitAssignments?.[p?.id];
              return {
                fillColor: disc?.clusterColor ?? p?.clusterColor ?? '#2DD4BF',
                color: isSel ? '#F59E0B' : 'rgba(15, 23, 42, 0.9)',
                weight: isSel ? 3.0 : 0.85,
                opacity: 1,
                fillOpacity: isSel ? 0.94 : 0.72,
              };
            }}
            onEachFeature={(feature, layer) => {
              const p = feature.properties as PanchayatProperties;
              const path = layer as L.Path;
              const disc = climateDiscoveryResult?.unitAssignments?.[p?.id];
              const pColor = disc?.clusterColor ?? p.clusterColor;
              const pName = disc?.clusterName ?? p.clusterName;

              path.bindTooltip(
                `<div style="min-width:170px">
                  <div style="font-weight:600;color:#F8FAFC">${p.name}</div>
                  <div style="font-size:11px;color:#94A3B8;margin-bottom:4px">${p.block} · ${p.district}</div>
                  <div style="display:flex;align-items:center;gap:6px">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${pColor}"></span>
                    <span style="font-size:11px;color:#E2E8F0">${pName}</span>
                    ${disc ? `<span style="font-size:9px;color:#2DD4BF;background:rgba(45,212,191,0.15);padding:1px 4px;border-radius:3px;margin-left:auto">Auto</span>` : ''}
                  </div>
                </div>`,
                { sticky: true, direction: 'top', opacity: 1, className: 'mc-leaflet-tooltip' }
              );
              path.on({
                click: () => onSelectPanchayat(p),
              });
            }}
          />
        )}

        {/* Layer 4: Pan-India Village Polygons (LGD Village_Boundary + Bhuvan J&K Villages) */}
        {selectedDistrictUid !== 'ALL' && villageFeatures.length > 0 && (
          <RLGeoJSON
            key={villageLayerKey}
            ref={(instance) => {
              villageLayerRef.current = instance ?? null;
            }}
            data={{ type: 'FeatureCollection', features: villageFeatures } as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const pr = (feature?.properties ?? {}) as Record<string, unknown>;
              const code = String(pr.code ?? '');
              const isSel = selectedVillageCode === code;
              return {
                fillColor: isSel ? '#F59E0B' : '#10B981',
                color: isSel ? '#FFFFFF' : '#34D399',
                weight: isSel ? 2.2 : 1.0,
                opacity: 0.95,
                fillOpacity: isSel ? 0.55 : 0.22,
              };
            }}
            onEachFeature={(feature, layer) => {
              const pr = (feature.properties ?? {}) as Record<string, unknown>;
              const path = layer as L.Path;
              const code = String(pr.code ?? '');
              const clim = pr.climate as CoarseGridClimateSummary | undefined;
              path.bindTooltip(
                `<div style="min-width:180px">
                  <div style="font-weight:600;color:#F8FAFC">${String(pr.name ?? 'Village')}</div>
                  <div style="font-size:10.5px;color:#94A3B8;margin-bottom:3px">${String(pr.source ?? 'Village Polygon')} · Code ${code}</div>
                  ${clim?.available ? `<div style="font-size:11px;color:#E2E8F0">${clim.clusterName} (1.0° grid)</div>` : ''}
                </div>`,
                { sticky: true, direction: 'top', opacity: 1, className: 'mc-leaflet-tooltip' }
              );
              path.on({
                click: () => onSelectVillage?.(code),
              });
            }}
          />
        )}
      </MapContainer>

      {/* Top-Left Search & Active Geographic Scope */}
      <div className="absolute left-3 top-3 z-[400] flex flex-col gap-2 w-[270px] max-w-[calc(100%-96px)]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search state, district, panchayat, code..."
            className="h-8 w-full rounded-md border border-[var(--border-default)] bg-[#090E1A]/90 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-400 backdrop-blur-md outline-none focus:border-teal-500/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-2 text-slate-400 hover:text-slate-200"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {searchResults.length > 0 && (
            <div className="mt-1 rounded-md border border-[var(--border-default)] bg-[#090E1A]/95 shadow-xl backdrop-blur-md overflow-hidden">
              {searchResults.map((item, idx) => (
                <button
                  key={`${item.kind}-${item.label}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (item.kind === 'state') {
                      onSelectState(item.payload as string);
                    } else if (item.kind === 'district') {
                      const d = item.payload as
                        | DistrictBoundaryFeature
                        | DistrictClimateRecord;
                      if ('properties' in d) {
                        onSelectState(d.properties.state);
                        onSelectDistrict(d.properties.uid, d.properties.name);
                      } else {
                        onSelectState(d.state);
                        onSelectDistrict(d.uid, d.name);
                      }
                    } else if (item.kind === 'panchayat') {
                      const p = item.payload as PanchayatProperties;
                      onSelectState('Kerala');
                      onSelectPanchayat(p);
                    } else if (item.kind === 'remote') {
                      const r = item.payload as GeoSearchResult;
                      if (r.lat != null && r.lon != null && mapInstanceRef.current) {
                        mapInstanceRef.current.setView([r.lat, r.lon], 10, { animate: false });
                      }
                      if (r.stateCode) {
                        onSelectState(r.stateCode, r.stateCode);
                      }
                    }
                    setSearchQuery('');
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-800/80 border-b border-[var(--border-subtle)] last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">
                      {item.label}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {item.hierarchy}
                    </div>
                  </div>
                  <span
                    className="ml-2 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[#090E1A]/90 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-md">
          <Globe2 className="h-3 w-3 text-teal-400" />
          <span className="font-mono tabular-nums">{activeCountLabel}</span>
          {(selectedState !== 'ALL' || activeClusterFilter !== null) && (
            <button
              type="button"
              onClick={() => {
                onSelectState('ALL');
                onToggleClusterFilter(null);
              }}
              className="ml-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-teal-300 hover:bg-slate-700"
            >
              Reset India
            </button>
          )}
        </div>
      </div>

      {/* Top-Right Controls */}
      <div className="absolute right-3 top-3 z-[400] flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5">
          {climateDiscoveryResult && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md shadow-sm ${
                climateDiscoveryResult.isManual
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : 'border-teal-500/40 bg-[#090E1A]/90 text-teal-300'
              }`}
            >
              <Sparkles className="h-3 w-3 shrink-0 text-teal-400" />
              <span className="font-mono text-[11px]">
                {climateDiscoveryResult.isManual
                  ? `Manual K=${climateDiscoveryResult.selectedK}`
                  : `Auto K=${climateDiscoveryResult.optimalK ?? 'N/A'}`}
              </span>
              {climateDiscoveryResult.isManual && onSelectManualK && (
                <button
                  type="button"
                  onClick={() => onSelectManualK(null)}
                  className="rounded bg-amber-500/20 px-1 py-0.5 text-[9.5px] font-semibold text-amber-200 hover:bg-amber-500/30 ml-0.5"
                  title="Reset to data-driven optimal K"
                >
                  Reset
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setLayerPanelOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition-colors ${
              layerPanelOpen
                ? 'border-teal-500/50 bg-teal-500/15 text-teal-300'
                : 'border-[var(--border-default)] bg-[#090E1A]/90 text-slate-200 hover:border-slate-500'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Layers</span>
          </button>

          <div className="flex items-center rounded-md border border-[var(--border-default)] bg-[#090E1A]/90 backdrop-blur-md overflow-hidden">
            <button
              type="button"
              onClick={() => mapInstanceRef.current?.zoomIn()}
              className="p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white border-r border-[var(--border-subtle)]"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => mapInstanceRef.current?.zoomOut()}
              className="p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white border-r border-[var(--border-subtle)]"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectState('ALL');
                onToggleClusterFilter(null);
              }}
              className="p-1.5 text-slate-300 hover:bg-slate-800 hover:text-teal-300"
              title="Reset view to All India"
              aria-label="Reset view to India"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {layerPanelOpen && (
          <div className="w-64 rounded-lg border border-[var(--border-default)] bg-[#090E1A]/95 p-3 shadow-2xl backdrop-blur-md space-y-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Climate Map Layer ({year})
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'cluster', label: 'Climate Groups' },
                    { id: 'rainfall', label: 'Annual Rainfall' },
                    { id: 'temperature', label: 'Mean Temp' },
                    { id: 'humidity', label: 'Mean Humidity' },
                    { id: 'rain_anomaly', label: 'Rain Anomaly' },
                    { id: 'temp_anomaly', label: 'Temp Anomaly' },
                    { id: 'boundaries', label: 'Boundaries' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onLayerMetricChange(opt.id)}
                    className={`rounded px-2 py-1.5 text-[11px] font-medium border text-left transition-colors ${
                      layerMetric === opt.id
                        ? 'border-teal-500/50 bg-teal-500/15 text-teal-200'
                        : 'border-[var(--border-subtle)] bg-slate-900/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Base Map Tiles
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'dark', label: 'Dark OSM' },
                    { id: 'terrain', label: 'OSM' },
                    { id: 'vector', label: 'Vector' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBasemap(b.id)}
                    className={`rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
                      basemap === b.id
                        ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                        : 'border-[var(--border-subtle)] bg-slate-900/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Left Legend with Units, Period & Source */}
      <div className="absolute bottom-3 left-3 z-[400] max-w-[285px] rounded-lg border border-[var(--border-default)] bg-[#090E1A]/90 px-3 py-2.5 backdrop-blur-md">
        {layerMetric === 'cluster' && yearlyClimate ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1.5 truncate">
                {climateDiscoveryResult ? (
                  <>
                    <span
                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                        climateDiscoveryResult.isManual
                          ? 'bg-amber-400'
                          : 'bg-teal-400'
                      }`}
                    />
                    <span>
                      {climateDiscoveryResult.isManual
                        ? 'Manual Grouping'
                        : 'Discovered Clusters'}
                    </span>
                  </>
                ) : showKeralaPanchayats ? (
                  'Panchayat Regimes (2025)'
                ) : (
                  `Climate Regimes (${year})`
                )}
              </span>
              <span className="font-mono text-slate-400 shrink-0">
                K={climateDiscoveryResult?.selectedK ?? scopedLegendClusters.length}
              </span>
            </div>

            {climateDiscoveryResult && climateDiscoveryResult.status === 'insufficient_data' && (
              <div className="mb-2 rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[10.5px] text-amber-300">
                <div className="font-semibold">Sample size (N={climateDiscoveryResult.unitCount} &lt; 4)</div>
                <div className="text-[9.5px] text-amber-200/80 mt-0.5">
                  Statistical clustering gated. Boundaries preserved without fabricated groups.
                </div>
              </div>
            )}
            {climateDiscoveryResult && climateDiscoveryResult.status === 'homogeneous' && (
              <div className="mb-2 rounded border border-teal-500/30 bg-teal-500/10 p-2 text-[10.5px] text-teal-300">
                <div className="font-semibold">Uniform Climate Grid Cell</div>
                <div className="text-[9.5px] text-teal-200/80 mt-0.5">
                  Zero spatial variance across sub-units; 1 single natural climate regime.
                </div>
              </div>
            )}

            <div className="space-y-1">
              {scopedLegendClusters.map((c) => {
                const isFilteredOut =
                  activeClusterFilter !== null && activeClusterFilter !== c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      onToggleClusterFilter(
                        activeClusterFilter === c.id ? null : c.id
                      )
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded px-1.5 py-0.5 text-left text-[11px] transition-opacity hover:bg-slate-800/70 ${
                      isFilteredOut ? 'opacity-40' : 'opacity-100'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="truncate text-slate-200">{c.name}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                      {c.count}
                    </span>
                  </button>
                );
              })}
              {yearlyClimate.kpis.unclassifiedDistricts > 0 && (
                <div className="mt-1 space-y-0.5 border-t border-[var(--border-subtle)] px-1.5 pt-1 text-[10.5px] text-slate-400">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#475569] border border-slate-500" />
                      <span>Unavailable / Unclassified</span>
                    </span>
                    <span className="font-mono">
                      {yearlyClimate.kpis.unclassifiedDistricts}
                    </span>
                  </div>
                  <div className="font-mono text-[9.5px] text-amber-300/90">
                    Coverage: {yearlyClimate.kpis.classifiedDistricts}/
                    {yearlyClimate.kpis.totalDistricts} (
                    {(
                      (yearlyClimate.kpis.classifiedDistricts /
                        Math.max(1, yearlyClimate.kpis.totalDistricts)) *
                      100
                    ).toFixed(1)}
                    %)
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {layerMetric === 'rainfall' && `Annual Rainfall (mm) · ${year}`}
              {layerMetric === 'temperature' && `Mean Temp (°C) · ${year}`}
              {layerMetric === 'humidity' && `Mean Humidity (%) · ${year}`}
              {layerMetric === 'rain_anomaly' &&
                `Rainfall Anomaly (σ vs 2020–25) · ${year}`}
              {layerMetric === 'temp_anomaly' &&
                `Temp Anomaly (σ vs 2020–25) · ${year}`}
              {layerMetric === 'boundaries' && `Administrative Boundaries · ${year}`}
            </div>
            {layerMetric !== 'boundaries' ? (
              <div className="grid grid-cols-4 gap-1">
                {(layerMetric === 'rainfall'
                  ? [
                      { color: '#1E3A5F', label: '<750' },
                      { color: '#0284C7', label: '1400' },
                      { color: '#0EA5E9', label: '2200' },
                      { color: '#2DD4BF', label: '3200+' },
                    ]
                  : layerMetric === 'temperature'
                    ? [
                        { color: '#38BDF8', label: '<15°' },
                        { color: '#2DD4BF', label: '21°' },
                        { color: '#F59E0B', label: '26°' },
                        { color: '#E05252', label: '29°+' },
                      ]
                    : layerMetric === 'humidity'
                      ? [
                          { color: '#F59E0B', label: '<55%' },
                          { color: '#38BDF8', label: '66%' },
                          { color: '#0EA5E9', label: '76%' },
                          { color: '#14B8A6', label: '84%+' },
                        ]
                      : layerMetric === 'rain_anomaly'
                        ? [
                            { color: '#E05252', label: '≤-1.5σ' },
                            { color: '#F59E0B', label: '-0.6σ' },
                            { color: '#38BDF8', label: '+0.6σ' },
                            { color: '#2DD4BF', label: '≥+1.5σ' },
                          ]
                        : [
                            { color: '#38BDF8', label: '≤-1.5σ' },
                            { color: '#2DD4BF', label: '-0.6σ' },
                            { color: '#F59E0B', label: '+0.6σ' },
                            { color: '#E05252', label: '≥+1.5σ' },
                          ]
                ).map((step) => (
                  <div key={step.label} className="flex flex-col items-center gap-1">
                    <span
                      className="h-2 w-full rounded-sm"
                      style={{ backgroundColor: step.color }}
                    />
                    <span className="font-mono text-[9.5px] text-slate-400 tabular-nums">
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-slate-300">
                {isStateView
                  ? `District outlines inside ${selectedState}`
                  : 'All 36 States & UTs'}
              </div>
            )}
            {yearlyClimate && yearlyClimate.kpis.unclassifiedDistricts > 0 && (
              <div className="mt-1.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-1 text-[10px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-[#475569] border border-slate-500" />
                  <span>Unclassified</span>
                </span>
                <span className="font-mono text-amber-300/90">
                  {yearlyClimate.kpis.classifiedDistricts}/{yearlyClimate.kpis.totalDistricts} (
                  {(
                    (yearlyClimate.kpis.classifiedDistricts /
                      Math.max(1, yearlyClimate.kpis.totalDistricts)) *
                    100
                  ).toFixed(1)}
                  %)
                </span>
              </div>
            )}
          </div>
        )}
        {yearlyClimate && (
          <div className="mt-1.5 border-t border-[var(--border-subtle)] pt-1 text-[9.5px] text-slate-500 truncate">
            {yearlyClimate.sourceLabel}
          </div>
        )}
      </div>
    </div>
  );
};
