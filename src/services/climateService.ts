import rawAnalytics from '../data/climateAnalytics.json';
import rawNational from '../data/nationalClimate.json';
import {
  BlockAdminOption,
  BlockSummary,
  BlocksByDistrictResponse,
  ClimateAnalyticsDataset,
  ClusterDiscoveryParams,
  ClusterDiscoveryResult,
  ClusteringTrainPayload,
  ClusteringTrainResult,
  DistrictBoundaryCollection,
  GeoSearchResult,
  IndiaStateFeatureCollection,
  ModelEvaluationResult,
  NationalClimateDataset,
  PanIndiaCoverageReport,
  PanchayatFeature,
  PanchayatFeatureCollection,
  PanchayatsByBlockResponse,
  SeasonFilter,
  StateAdminOption,
  SubdistrictsByDistrictResponse,
  VillagesByParentResponse,
  YearChoice,
  YearlyClimatePayload,
} from '../types/climate';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api';

export const AVAILABLE_YEARS: YearChoice[] = [
  2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027,
];

export const AVAILABLE_HISTORICAL_YEARS: {
  value: YearChoice;
  label: string;
  shortLabel: string;
}[] = [
  { value: 2025, label: '2025 (Latest Verified Full Year)', shortLabel: '2025 (Latest)' },
  { value: 2024, label: '2024 Full Year Reanalysis', shortLabel: '2024' },
  { value: 2023, label: '2023 Full Year Reanalysis', shortLabel: '2023' },
  { value: 2022, label: '2022 Full Year Reanalysis', shortLabel: '2022' },
  { value: 2021, label: '2021 Full Year Reanalysis', shortLabel: '2021' },
  { value: 2020, label: '2020 Full Year Reanalysis', shortLabel: '2020' },
  { value: '2020-2025', label: '2020–2025 Baseline (5-Year Mean)', shortLabel: '2020–2025 Baseline' },
];

export const SEASON_MONTH_INDICES: Record<SeasonFilter, number[]> = {
  annual: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  winter: [0, 1],
  pre_monsoon: [2, 3, 4],
  sw_monsoon: [5, 6, 7, 8],
  ne_monsoon: [9, 10, 11],
};

export const SEASON_LABELS: Record<SeasonFilter, string> = {
  annual: 'Full Year (Jan–Dec)',
  winter: 'Winter (Jan–Feb)',
  pre_monsoon: 'Pre-Monsoon (Mar–May)',
  sw_monsoon: 'SW Monsoon (Jun–Sep)',
  ne_monsoon: 'NE Monsoon (Oct–Dec)',
};

export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function slugifyStateName(stateName: string): string {
  const s = stateName.trim().toLowerCase().replace(/&/g, 'and');
  if (s.includes('dadra')) return 'dnh-and-dd';
  return s.replace(/\s+/g, '-');
}

export function getAnalyticsBaseline(): ClimateAnalyticsDataset {
  return rawAnalytics as ClimateAnalyticsDataset;
}

export function getNationalClimateBaseline(): NationalClimateDataset {
  return rawNational as NationalClimateDataset;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function validateFeatureCollection(data: unknown, label: string): void {
  if (
    !data ||
    typeof data !== 'object' ||
    (data as { type?: string }).type !== 'FeatureCollection' ||
    !Array.isArray((data as { features?: unknown[] }).features)
  ) {
    throw new Error(`Invalid GeoJSON FeatureCollection format in ${label}`);
  }
}

const districtBoundaryCache = new Map<string, DistrictBoundaryCollection>();
const yearlyClimateCache = new Map<YearChoice, YearlyClimatePayload>();
const blocksCache = new Map<string, BlocksByDistrictResponse>();
const panchayatsBlockCache = new Map<string, PanchayatsByBlockResponse>();
const subdistrictsCache = new Map<string, SubdistrictsByDistrictResponse>();
const villagesCache = new Map<string, VillagesByParentResponse>();
let coverageCache: PanIndiaCoverageReport | null = null;

export async function fetchStatesDirectory(
  statesFallback?: IndiaStateFeatureCollection | null
): Promise<StateAdminOption[]> {
  const apiUrl = `${API_BASE_URL}/states`;
  try {
    const apiResp = await fetchJsonWithTimeout(apiUrl, 2500);
    if (apiResp.ok) {
      const json = (await apiResp.json()) as { states?: StateAdminOption[] };
      if (Array.isArray(json.states) && json.states.length > 0) {
        return json.states;
      }
    }
  } catch {
    // Fallback below
  }

  if (statesFallback?.features?.length) {
    return statesFallback.features
      .map((f) => ({
        stateId: String(f.properties.id ?? f.properties.slug),
        slug: f.properties.slug,
        name: f.properties.name,
        type: f.properties.type,
        districtCount: f.properties.districtCount,
        hasBlockData: f.properties.name === 'Kerala',
        hasPanchayatData: f.properties.name === 'Kerala',
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  return getNationalClimateBaseline()
    .states.map((s) => ({
      stateId: s.id,
      slug: s.slug,
      name: s.name,
      type: s.type,
      districtCount: s.districtCount,
      hasBlockData: s.name === 'Kerala',
      hasPanchayatData: s.name === 'Kerala',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchIndiaStatesGeoJson(): Promise<IndiaStateFeatureCollection> {
  const staticUrl = `${import.meta.env.BASE_URL}data/india_states.geojson`;
  const apiUrl = `${API_BASE_URL}/geo/states`;

  try {
    const apiResp = await fetchJsonWithTimeout(apiUrl, 2500);
    if (apiResp.ok) {
      const json = await apiResp.json();
      validateFeatureCollection(json, 'API /geo/states');
      return json as IndiaStateFeatureCollection;
    }
  } catch {
    // Static fallback below
  }

  const resp = await fetchJsonWithTimeout(staticUrl, 8000);
  if (!resp.ok) {
    throw new Error(
      `Failed to load India state boundaries from ${staticUrl} (HTTP ${resp.status})`
    );
  }
  const data = await resp.json();
  validateFeatureCollection(data, staticUrl);
  return data as IndiaStateFeatureCollection;
}

export async function fetchStateDistrictsGeoJson(
  stateName: string,
  stateId?: string
): Promise<DistrictBoundaryCollection> {
  const slug = slugifyStateName(stateName);
  const cacheKey = stateId ? `${stateId}::${slug}` : slug;
  const cached = districtBoundaryCache.get(cacheKey);
  if (cached) return cached;

  const staticUrl = `${import.meta.env.BASE_URL}data/districts/${slug}.geojson`;
  const params = new URLSearchParams();
  if (stateId && stateId !== 'ALL') params.set('state_id', stateId);
  if (stateName && stateName !== 'ALL') params.set('state', stateName);
  const apiUrl = `${API_BASE_URL}/geo/districts?${params.toString()}`;

  try {
    const apiResp = await fetchJsonWithTimeout(apiUrl, 2500);
    if (apiResp.ok) {
      const json = await apiResp.json();
      validateFeatureCollection(json, `API /geo/districts?${params.toString()}`);
      const typed = json as DistrictBoundaryCollection;
      districtBoundaryCache.set(cacheKey, typed);
      return typed;
    }
  } catch {
    // Static fallback
  }

  const resp = await fetchJsonWithTimeout(staticUrl, 8000);
  if (!resp.ok) {
    throw new Error(
      `Failed to load district boundaries for ${stateName} (${staticUrl}, HTTP ${resp.status})`
    );
  }
  const data = await resp.json();
  validateFeatureCollection(data, staticUrl);
  const typed = data as DistrictBoundaryCollection;
  districtBoundaryCache.set(cacheKey, typed);
  return typed;
}

export async function fetchBlocksByDistrict(
  districtUid: string,
  dtCode: string,
  districtName: string,
  stateName: string,
  stateId: string,
  fallbackPanchayatsGeojson?: PanchayatFeatureCollection | null
): Promise<BlocksByDistrictResponse> {
  const cacheKey = `${stateId}::${districtUid}`;
  const cached = blocksCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    district_id: districtUid,
    state_id: stateId,
    state: stateName,
    district: districtName,
  });
  const apiUrl = `${API_BASE_URL}/blocks?${params.toString()}`;

  try {
    const apiResp = await fetchJsonWithTimeout(apiUrl, 5000);
    if (apiResp.ok) {
      const json = (await apiResp.json()) as BlocksByDistrictResponse;
      blocksCache.set(cacheKey, json);
      return json;
    }
  } catch {
    // Static fallback below when backend offline
  }

  if (stateName === 'Kerala' && fallbackPanchayatsGeojson) {
    const blockNames = getUniqueBlocks(
      fallbackPanchayatsGeojson.features,
      districtName
    );
    if (blockNames.length > 0) {
      const blocks: BlockAdminOption[] = blockNames.map((bName) => {
        const count = fallbackPanchayatsGeojson.features.filter(
          (f) =>
            f.properties.district === districtName && f.properties.block === bName
        ).length;
        return {
          blockId: `BLK::${dtCode}::${slugifyStateName(bName)}`,
          name: bName,
          districtId: districtUid,
          dtCode,
          districtName,
          stateId,
          stateName,
          panchayatCount: count,
        };
      });
      const res: BlocksByDistrictResponse = {
        available: true,
        districtId: districtUid,
        dtCode,
        districtName,
        stateId,
        stateName,
        count: blocks.length,
        blocks,
        message: null,
      };
      blocksCache.set(cacheKey, res);
      return res;
    }
  }

  const unavail: BlocksByDistrictResponse = {
    available: false,
    districtId: districtUid,
    dtCode,
    districtName,
    stateId,
    stateName,
    count: 0,
    blocks: [],
    message: 'Block-level data is not yet available for this district.',
  };
  blocksCache.set(cacheKey, unavail);
  return unavail;
}

export async function fetchSubdistrictsByDistrict(
  districtUid: string,
  dtCode: string,
  districtName: string,
  stateName: string,
  stateId: string
): Promise<SubdistrictsByDistrictResponse> {
  const cacheKey = `${stateId}::${districtUid}`;
  const cached = subdistrictsCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    district_id: districtUid,
    state_id: stateId,
    state: stateName,
    district: districtName,
  });
  try {
    const resp = await fetchJsonWithTimeout(`${API_BASE_URL}/geo/subdistricts?${params.toString()}`, 5000);
    if (resp.ok) {
      const json = (await resp.json()) as SubdistrictsByDistrictResponse;
      subdistrictsCache.set(cacheKey, json);
      return json;
    }
  } catch {
    // Offline fallback
  }
  return {
    available: false,
    districtId: districtUid,
    districtName,
    count: 0,
    subdistricts: [],
    features: [],
    message: `Sub-district boundary polygons are unavailable for ${districtName || dtCode}.`,
  };
}

export async function fetchPanchayatsByBlock(
  blockId: string,
  blockName: string,
  districtName: string,
  stateName: string,
  fallbackPanchayatsGeojson?: PanchayatFeatureCollection | null,
  districtId?: string
): Promise<PanchayatsByBlockResponse> {
  const isAllBlock = !blockId || blockId === 'ALL';
  const isAllBlockName = !blockName || blockName === 'ALL';
  const effectiveBlockId = isAllBlock ? '' : blockId;
  const effectiveBlockName = isAllBlockName ? '' : blockName;

  const cacheKey = `${stateName}::${districtId || districtName}::${effectiveBlockId || effectiveBlockName || 'ALL_DISTRICT'}`;
  const cached = panchayatsBlockCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams();
  if (effectiveBlockId) params.set('block_id', effectiveBlockId);
  if (districtId && districtId !== 'ALL') params.set('district_id', districtId);
  if (stateName && stateName !== 'ALL') params.set('state', stateName);
  if (districtName && districtName !== 'ALL') params.set('district', districtName);
  if (effectiveBlockName) params.set('block', effectiveBlockName);
  params.set('limit', '2000');

  const apiUrl = `${API_BASE_URL}/panchayats?${params.toString()}`;
  try {
    const apiResp = await fetchJsonWithTimeout(apiUrl, 6000);
    if (apiResp.ok) {
      const json = (await apiResp.json()) as PanchayatsByBlockResponse;
      panchayatsBlockCache.set(cacheKey, json);
      return json;
    }
  } catch {
    // Static fallback below
  }

  if (stateName === 'Kerala' && fallbackPanchayatsGeojson) {
    const panchayats = fallbackPanchayatsGeojson.features
      .filter(
        (f) =>
          f.properties.district === districtName &&
          (isAllBlockName || f.properties.block === blockName)
      )
      .map((f) => f.properties)
      .sort((a, b) => a.name.localeCompare(b.name));
    const res: PanchayatsByBlockResponse = {
      available: panchayats.length > 0,
      blockId: effectiveBlockId,
      blockName: effectiveBlockName,
      districtName,
      count: panchayats.length,
      panchayats,
      message:
        panchayats.length > 0
          ? null
          : 'Panchayat-level data is not yet available for this selection.',
    };
    panchayatsBlockCache.set(cacheKey, res);
    return res;
  }

  return {
    available: false,
    blockId: effectiveBlockId,
    blockName: effectiveBlockName,
    districtName,
    count: 0,
    panchayats: [],
    message: 'Gram Panchayat boundaries unavailable for this region.',
  };
}

export async function fetchClimateByYear(
  year: YearChoice
): Promise<YearlyClimatePayload> {
  const cached = yearlyClimateCache.get(year);
  if (cached) return cached;

  const isBaseline = year === '2020-2025';
  const staticUrl = isBaseline
    ? `${import.meta.env.BASE_URL}data/years/climate_baseline.json`
    : `${import.meta.env.BASE_URL}data/years/climate_${year}.json`;
  const apiUrl = isBaseline
    ? `${API_BASE_URL}/climate/year/baseline`
    : `${API_BASE_URL}/climate/year/${year}`;

  try {
    const apiResp = await fetchJsonWithTimeout(apiUrl, 3000);
    if (apiResp.ok) {
      const json = (await apiResp.json()) as YearlyClimatePayload;
      yearlyClimateCache.set(year, json);
      return json;
    }
  } catch {
    // Static fallback
  }

  const resp = await fetchJsonWithTimeout(staticUrl, 10000);
  if (!resp.ok) {
    throw new Error(
      `Failed to load climate dataset for ${year} (${staticUrl}, HTTP ${resp.status})`
    );
  }
  const data = (await resp.json()) as YearlyClimatePayload;
  yearlyClimateCache.set(year, data);
  return data;
}

export async function fetchPanchayatGeoJson(): Promise<PanchayatFeatureCollection> {
  const staticUrl = `${import.meta.env.BASE_URL}data/panchayats.geojson`;
  const apiUrl = `${API_BASE_URL}/geo/panchayats?state=Kerala`;

  try {
    const apiResp = await fetchJsonWithTimeout(apiUrl, 3000);
    if (apiResp.ok) {
      const json = await apiResp.json();
      validateFeatureCollection(json, 'API /geo/panchayats');
      return json as PanchayatFeatureCollection;
    }
  } catch {
    // Fallback to static asset when backend is offline
  }

  const resp = await fetchJsonWithTimeout(staticUrl, 12000);
  if (!resp.ok) {
    throw new Error(
      `Failed to load panchayat boundaries from ${staticUrl} (HTTP ${resp.status})`
    );
  }
  const data = await resp.json();
  validateFeatureCollection(data, staticUrl);
  return data as PanchayatFeatureCollection;
}

export function getUniqueBlocks(
  features: PanchayatFeature[],
  district: string
): string[] {
  const set = new Set<string>();
  for (const f of features) {
    if (district !== 'ALL' && f.properties.district !== district) continue;
    if (f.properties.block) {
      set.add(f.properties.block);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function filterFeatures(
  features: PanchayatFeature[],
  district: string,
  block: string,
  clusterId: number | null
): PanchayatFeature[] {
  return features.filter((f) => {
    if (district !== 'ALL' && f.properties.district !== district) return false;
    if (block !== 'ALL' && f.properties.block !== block) return false;
    if (clusterId !== null && f.properties.clusterId !== clusterId) return false;
    return true;
  });
}

export function computeBlockSummaries(
  features: PanchayatFeature[],
  district: string
): BlockSummary[] {
  const byBlock = new Map<string, PanchayatFeature[]>();
  for (const f of features) {
    if (district !== 'ALL' && f.properties.district !== district) continue;
    const blockName = f.properties.block || 'Unassigned Block';
    const key = `${f.properties.district}::${blockName}`;
    const arr = byBlock.get(key) ?? [];
    arr.push(f);
    byBlock.set(key, arr);
  }

  const summaries: BlockSummary[] = [];
  for (const [, list] of byBlock.entries()) {
    const n = list.length;
    const avgRain =
      list.reduce((s, f) => s + f.properties.annualRainfallMm, 0) / n;
    const avgTemp = list.reduce((s, f) => s + f.properties.meanTempC, 0) / n;
    const avgRh =
      list.reduce((s, f) => s + f.properties.meanHumidityPct, 0) / n;
    const clusterCounts = new Map<string, number>();
    for (const f of list) {
      clusterCounts.set(
        f.properties.clusterName,
        (clusterCounts.get(f.properties.clusterName) ?? 0) + 1
      );
    }
    let dominant = list[0].properties.clusterName;
    let maxC = 0;
    for (const [cname, c] of clusterCounts.entries()) {
      if (c > maxC) {
        maxC = c;
        dominant = cname;
      }
    }

    summaries.push({
      block: list[0].properties.block || 'Unassigned Block',
      district: list[0].properties.district,
      panchayatCount: n,
      avgRainfallMm: Number(avgRain.toFixed(1)),
      avgTempC: Number(avgTemp.toFixed(2)),
      avgHumidityPct: Number(avgRh.toFixed(1)),
      clusterSpreadCount: clusterCounts.size,
      dominantCluster: dominant,
    });
  }

  return summaries.sort((a, b) => b.panchayatCount - a.panchayatCount);
}

export function computeSeasonalTotals(
  monthlyValues: Array<number | null>,
  season: SeasonFilter,
  mode: 'sum' | 'mean'
): number {
  const indices = SEASON_MONTH_INDICES[season];
  const vals = indices
    .map((i) => monthlyValues[i])
    .filter((v): v is number => v !== null && v !== undefined);
  if (vals.length === 0) return 0;
  const total = vals.reduce((a, b) => a + b, 0);
  return mode === 'sum' ? total : total / vals.length;
}

export async function runBackendClustering(
  payload: ClusteringTrainPayload
): Promise<ClusteringTrainResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(`${API_BASE_URL}/clustering/train`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}${txt ? `: ${txt}` : ''}`);
    }
    return (await resp.json()) as ClusteringTrainResult;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchVillagesByParent(
  parentCode: string,
  blockCode: string,
  districtId: string,
  districtName: string,
  stateName: string,
  stateId: string
): Promise<VillagesByParentResponse> {
  const cacheKey = `${stateId}::${districtId}::${blockCode}::${parentCode}`;
  const cached = villagesCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams();
  if (parentCode && parentCode !== 'ALL') params.set('parent_code', parentCode);
  if (blockCode && blockCode !== 'ALL') params.set('block_code', blockCode);
  if (districtId && districtId !== 'ALL') params.set('district_id', districtId);
  if (districtName && districtName !== 'ALL') params.set('district', districtName);
  if (stateName && stateName !== 'ALL') params.set('state', stateName);
  if (stateId && stateId !== 'ALL') params.set('state_id', stateId);

  try {
    const resp = await fetchJsonWithTimeout(`${API_BASE_URL}/geo/villages?${params.toString()}`, 6000);
    if (resp.ok) {
      const json = (await resp.json()) as VillagesByParentResponse;
      villagesCache.set(cacheKey, json);
      return json;
    }
  } catch {
    // Offline fallback
  }
  return { available: false, total: 0, count: 0, villages: [], features: [] };
}

export async function fetchPanIndiaCoverage(): Promise<PanIndiaCoverageReport | null> {
  if (coverageCache) return coverageCache;
  try {
    const resp = await fetchJsonWithTimeout(`${API_BASE_URL}/geo/coverage`, 5000);
    if (resp.ok) {
      const json = (await resp.json()) as PanIndiaCoverageReport;
      coverageCache = json;
      return json;
    }
  } catch {
    // Offline fallback
  }
  return null;
}

export async function searchGeoEntities(q: string, limit = 15): Promise<GeoSearchResult[]> {
  if (q.trim().length < 2) return [];
  try {
    const params = new URLSearchParams({ q: q.trim(), limit: String(limit) });
    const resp = await fetchJsonWithTimeout(`${API_BASE_URL}/geo/search?${params.toString()}`, 4000);
    if (resp.ok) {
      const json = (await resp.json()) as { results?: GeoSearchResult[] };
      return json.results ?? [];
    }
  } catch {
    // Ignore transient search errors
  }
  return [];
}

export async function fetchBackendEvaluation(
  scope: 'national' | 'kerala',
  year: YearChoice
): Promise<ModelEvaluationResult> {
  const resp = await fetchJsonWithTimeout(
    `${API_BASE_URL}/evaluation?scope=${scope}&year=${year}`,
    12000
  );
  if (!resp.ok) {
    throw new Error(`Evaluation endpoint returned HTTP ${resp.status}`);
  }
  return (await resp.json()) as ModelEvaluationResult;
}

const discoveryCache = new Map<string, ClusterDiscoveryResult>();

export async function fetchOptimalClusterDiscovery(
  params: ClusterDiscoveryParams
): Promise<ClusterDiscoveryResult> {
  const cacheKey = `${params.level}::${params.state ?? 'ALL'}::${params.district ?? 'ALL'}::${params.block ?? 'ALL'}::${params.panchayat ?? 'ALL'}::${params.year ?? 2025}::${params.algorithm ?? 'kmeans'}::${params.manual_k ?? 'auto'}`;
  const cached = discoveryCache.get(cacheKey);
  if (cached) return cached;

  const resp = await fetch(`${API_BASE_URL}/clustering/discover`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      level: params.level,
      state: params.state && params.state !== 'ALL' ? params.state : null,
      district: params.district && params.district !== 'ALL' ? params.district : null,
      block: params.block && params.block !== 'ALL' ? params.block : null,
      panchayat: params.panchayat && params.panchayat !== 'ALL' ? params.panchayat : null,
      year: params.year ?? 2025,
      algorithm: params.algorithm ?? 'kmeans',
      manual_k: params.manual_k ?? null,
      features: params.features,
    }),
  });

  if (!resp.ok) {
    throw new Error(`Cluster discovery returned HTTP ${resp.status}`);
  }

  const json = (await resp.json()) as ClusterDiscoveryResult;
  discoveryCache.set(cacheKey, json);
  return json;
}
