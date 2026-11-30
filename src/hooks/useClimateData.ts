import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchBlocksByDistrict,
  fetchClimateByYear,
  fetchIndiaStatesGeoJson,
  fetchOptimalClusterDiscovery,
  fetchPanIndiaCoverage,
  fetchPanchayatGeoJson,
  fetchPanchayatsByBlock,
  fetchStateDistrictsGeoJson,
  fetchStatesDirectory,
  fetchSubdistrictsByDistrict,
  fetchVillagesByParent,
  getAnalyticsBaseline,
  getNationalClimateBaseline,
  getUniqueBlocks,
} from '../services/climateService';
import {
  BlocksByDistrictResponse,
  ClimateAnalyticsDataset,
  ClusterDiscoveryResult,
  DistrictBoundaryCollection,
  IndiaStateFeatureCollection,
  NationalClimateDataset,
  PanIndiaCoverageReport,
  PanchayatFeatureCollection,
  PanchayatProperties,
  PanchayatsByBlockResponse,
  StateAdminOption,
  SubdistrictsByDistrictResponse,
  ViewStateMode,
  VillagesByParentResponse,
  YearChoice,
  YearlyClimatePayload,
} from '../types/climate';

export function useClimateData(
  selectedState: string,
  selectedStateId: string,
  selectedDistrictUid: string,
  selectedDistrictCode: string,
  selectedDistrictName: string,
  selectedBlockId: string,
  selectedBlock: string,
  selectedYear: YearChoice
) {
  const analytics: ClimateAnalyticsDataset = useMemo(
    () => getAnalyticsBaseline(),
    []
  );
  const nationalAnalytics: NationalClimateDataset = useMemo(
    () => getNationalClimateBaseline(),
    []
  );

  const [indiaStatesGeojson, setIndiaStatesGeojson] =
    useState<IndiaStateFeatureCollection | null>(null);
  const [statesDirectory, setStatesDirectory] = useState<StateAdminOption[]>(
    () =>
      nationalAnalytics.states
        .map((s) => ({
          stateId: s.id,
          slug: s.slug,
          name: s.name,
          type: s.type,
          districtCount: s.districtCount,
          hasBlockData: s.name === 'Kerala',
          hasPanchayatData: s.name === 'Kerala',
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
  );
  const [indiaStatus, setIndiaStatus] = useState<ViewStateMode>('loading');
  const [indiaError, setIndiaError] = useState<string | null>(null);

  const [stateDistrictsGeojson, setStateDistrictsGeojson] =
    useState<DistrictBoundaryCollection | null>(null);
  const [districtsStatus, setDistrictsStatus] = useState<ViewStateMode>('ready');
  const [districtsError, setDistrictsError] = useState<string | null>(null);

  const [blocksResponse, setBlocksResponse] =
    useState<BlocksByDistrictResponse | null>(null);
  const [blocksLoading, setBlocksLoading] = useState(false);

  const [subdistrictsResponse, setSubdistrictsResponse] =
    useState<SubdistrictsByDistrictResponse | null>(null);
  const [subdistrictsLoading, setSubdistrictsLoading] = useState(false);

  const [panchayatsResponse, setPanchayatsResponse] =
    useState<PanchayatsByBlockResponse | null>(null);
  const [panchayatsLoading, setPanchayatsLoading] = useState(false);

  const [villagesResponse, setVillagesResponse] =
    useState<VillagesByParentResponse | null>(null);
  const [villagesLoading, setVillagesLoading] = useState(false);

  const [panIndiaCoverage, setPanIndiaCoverage] =
    useState<PanIndiaCoverageReport | null>(null);

  const [yearlyClimate, setYearlyClimate] =
    useState<YearlyClimatePayload | null>(null);
  const [yearStatus, setYearStatus] = useState<ViewStateMode>('loading');
  const [yearError, setYearError] = useState<string | null>(null);

  const [geojson, setGeojson] = useState<PanchayatFeatureCollection | null>(
    null
  );
  const [status, setStatus] = useState<ViewStateMode>('loading');
  const [selectedPanchayat, setSelectedPanchayat] =
    useState<PanchayatProperties | null>(null);

  // Dynamic Climate Zone Discovery state
  const [climateDiscoveryResult, setClimateDiscoveryResult] =
    useState<ClusterDiscoveryResult | null>(null);
  const [climateDiscoveryLoading, setClimateDiscoveryLoading] =
    useState<boolean>(false);
  const [manualK, setManualK] = useState<number | null>(null);
  const [discoveryAlgorithm, setDiscoveryAlgorithm] = useState<
    'kmeans' | 'gmm' | 'hierarchical'
  >('kmeans');

  const loadIndiaStates = useCallback(async () => {
    setIndiaStatus('loading');
    setIndiaError(null);
    try {
      const data = await fetchIndiaStatesGeoJson();
      setIndiaStatesGeojson(data);
      const dir = await fetchStatesDirectory(data);
      setStatesDirectory(dir);
      setIndiaStatus(data.features.length === 0 ? 'empty' : 'ready');
    } catch (err) {
      setIndiaError(
        err instanceof Error
          ? err.message
          : 'Failed to load India state boundaries'
      );
      setIndiaStatus('error');
    }
  }, []);

  const loadYearData = useCallback(async (yr: YearChoice) => {
    setYearStatus('loading');
    setYearError(null);
    try {
      const data = await fetchClimateByYear(yr);
      setYearlyClimate(data);
      setYearStatus('ready');
    } catch (err) {
      setYearError(
        err instanceof Error
          ? err.message
          : `Failed to load climate dataset for ${yr}`
      );
      setYearStatus('error');
    }
  }, []);

  const loadStateDistricts = useCallback(
    async (stName: string, stId: string) => {
      if (!stName || stName === 'ALL') {
        setStateDistrictsGeojson(null);
        setDistrictsStatus('ready');
        setDistrictsError(null);
        return;
      }
      // Clear previous state's districts immediately to prevent stale selection
      setStateDistrictsGeojson(null);
      setDistrictsStatus('loading');
      setDistrictsError(null);
      try {
        const data = await fetchStateDistrictsGeoJson(stName, stId);
        setStateDistrictsGeojson(data);
        setDistrictsStatus(data.features.length === 0 ? 'empty' : 'ready');
      } catch (err) {
        setStateDistrictsGeojson(null);
        setDistrictsError(
          err instanceof Error
            ? err.message
            : `Failed to load district boundaries for ${stName}`
        );
        setDistrictsStatus('error');
      }
    },
    []
  );

  const loadGeojson = useCallback(async () => {
    setStatus('loading');
    try {
      const data = await fetchPanchayatGeoJson();
      setGeojson(data);
      setStatus(data.features.length === 0 ? 'empty' : 'ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadIndiaStates();
    loadGeojson();
  }, [loadIndiaStates, loadGeojson]);

  useEffect(() => {
    loadYearData(selectedYear);
  }, [selectedYear, loadYearData]);

  useEffect(() => {
    loadStateDistricts(selectedState, selectedStateId);
  }, [selectedState, selectedStateId, loadStateDistricts]);

  useEffect(() => {
    let active = true;
    fetchPanIndiaCoverage().then((cov) => {
      if (active && cov) setPanIndiaCoverage(cov);
    });
    return () => {
      active = false;
    };
  }, []);

  // Fetch blocks & sub-districts from backend when district selection changes
  useEffect(() => {
    let active = true;
    if (
      selectedState === 'ALL' ||
      selectedDistrictUid === 'ALL' ||
      !selectedDistrictName ||
      selectedDistrictName === 'ALL'
    ) {
      setBlocksResponse(null);
      setBlocksLoading(false);
      setSubdistrictsResponse(null);
      setSubdistrictsLoading(false);
      return;
    }

    setBlocksResponse(null);
    setBlocksLoading(true);
    setSubdistrictsResponse(null);
    setSubdistrictsLoading(true);

    fetchBlocksByDistrict(
      selectedDistrictUid,
      selectedDistrictCode,
      selectedDistrictName,
      selectedState,
      selectedStateId,
      geojson
    )
      .then((res) => {
        if (active) setBlocksResponse(res);
      })
      .finally(() => {
        if (active) setBlocksLoading(false);
      });

    fetchSubdistrictsByDistrict(
      selectedDistrictUid,
      selectedDistrictCode,
      selectedDistrictName,
      selectedState,
      selectedStateId
    )
      .then((res) => {
        if (active) setSubdistrictsResponse(res);
      })
      .finally(() => {
        if (active) setSubdistrictsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedState,
    selectedStateId,
    selectedDistrictUid,
    selectedDistrictCode,
    selectedDistrictName,
    geojson,
  ]);

  // Full district panchayats cache for instant cascading & block filtering
  const [districtPanchayatsFull, setDistrictPanchayatsFull] =
    useState<PanchayatsByBlockResponse | null>(null);

  // Fetch all panchayats for the district as soon as district is selected
  useEffect(() => {
    let active = true;
    if (selectedState === 'ALL' || selectedDistrictUid === 'ALL') {
      setDistrictPanchayatsFull(null);
      setPanchayatsResponse(null);
      setPanchayatsLoading(false);
      return;
    }

    setPanchayatsLoading(true);
    fetchPanchayatsByBlock(
      'ALL',
      'ALL',
      selectedDistrictName,
      selectedState,
      geojson,
      selectedDistrictUid
    )
      .then((res) => {
        if (!active) return;
        setDistrictPanchayatsFull(res);
        if (selectedBlock === 'ALL') {
          setPanchayatsResponse(res);
        }
      })
      .catch(() => {
        if (!active) return;
        setDistrictPanchayatsFull(null);
      })
      .finally(() => {
        if (active) setPanchayatsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedState,
    selectedDistrictUid,
    selectedDistrictName,
    geojson,
  ]);

  // Synchronize panchayatsResponse based on selectedBlock and districtPanchayatsFull
  useEffect(() => {
    if (!districtPanchayatsFull || selectedDistrictUid === 'ALL') {
      if (selectedDistrictUid === 'ALL') {
        setPanchayatsResponse(null);
      }
      return;
    }

    if (selectedBlock === 'ALL') {
      setPanchayatsResponse(districtPanchayatsFull);
      return;
    }

    const norm = (s?: string) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const targetNorm = norm(selectedBlock);
    const targetCode = selectedBlockId !== 'ALL' ? selectedBlockId : '';

    const filteredPanchayats = districtPanchayatsFull.panchayats.filter((p) => {
      const pBlockNorm = norm(p.block);
      const prAny = p as unknown as Record<string, unknown>;
      const pBlockCode = String(prAny.blockCode ?? prAny.blockId ?? prAny.parentCode ?? '');
      if (targetCode && pBlockCode && (pBlockCode === targetCode || pBlockCode.includes(targetCode) || targetCode.includes(pBlockCode))) return true;
      if (pBlockNorm && targetNorm) {
        return (
          pBlockNorm === targetNorm ||
          pBlockNorm.includes(targetNorm) ||
          targetNorm.includes(pBlockNorm)
        );
      }
      return false;
    });

    const filteredFeatures = (districtPanchayatsFull.features ?? []).filter((f) => {
      const pr = f.properties || {};
      const prBlock = norm(String(pr.blockName ?? pr.block ?? ''));
      const prBlockCode = String(pr.blockCode ?? pr.blockId ?? pr.parentCode ?? '');
      if (targetCode && prBlockCode && (prBlockCode === targetCode || prBlockCode.includes(targetCode) || targetCode.includes(prBlockCode))) return true;
      if (prBlock && targetNorm) {
        return (
          prBlock === targetNorm ||
          prBlock.includes(targetNorm) ||
          targetNorm.includes(prBlock)
        );
      }
      return false;
    });

    if (filteredPanchayats.length > 0 || filteredFeatures.length > 0) {
      setPanchayatsResponse({
        ...districtPanchayatsFull,
        blockId: selectedBlockId,
        blockName: selectedBlock,
        count: filteredPanchayats.length,
        total: districtPanchayatsFull.total,
        panchayats: filteredPanchayats,
        features: filteredFeatures,
        available: filteredPanchayats.length > 0 || filteredFeatures.length > 0,
      });
    } else {
      let active = true;
      setPanchayatsLoading(true);
      fetchPanchayatsByBlock(
        selectedBlockId,
        selectedBlock,
        selectedDistrictName,
        selectedState,
        geojson,
        selectedDistrictUid
      )
        .then((res) => {
          if (active) setPanchayatsResponse(res);
        })
        .finally(() => {
          if (active) setPanchayatsLoading(false);
        });
      return () => {
        active = false;
      };
    }
  }, [
    districtPanchayatsFull,
    selectedBlock,
    selectedBlockId,
    selectedDistrictUid,
    selectedDistrictName,
    selectedState,
    geojson,
  ]);

  // Fetch village boundaries lazily from GP -> Block -> District
  useEffect(() => {
    let active = true;
    const gpRecord = selectedPanchayat as unknown as {
      lgdCode?: string;
      code?: string;
      id?: string;
    } | null;
    const gpCode = gpRecord?.lgdCode || gpRecord?.code || gpRecord?.id || 'ALL';
    const hasBlock = selectedBlockId !== 'ALL' && selectedBlock !== 'ALL';
    const hasDistrictVillagesFallback =
      selectedDistrictUid !== 'ALL' &&
      (selectedState === 'Jammu and Kashmir' || (blocksResponse && !blocksResponse.available));

    if (
      selectedState === 'ALL' ||
      selectedDistrictUid === 'ALL' ||
      (gpCode === 'ALL' && !hasBlock && !hasDistrictVillagesFallback)
    ) {
      setVillagesResponse(null);
      setVillagesLoading(false);
      return;
    }

    setVillagesLoading(true);
    fetchVillagesByParent(
      gpCode,
      selectedBlockId,
      selectedDistrictUid,
      selectedDistrictName,
      selectedState,
      selectedStateId
    )
      .then((res) => {
        if (active) setVillagesResponse(res);
      })
      .finally(() => {
        if (active) setVillagesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedState,
    selectedStateId,
    selectedDistrictUid,
    selectedDistrictName,
    selectedBlockId,
    selectedBlock,
    selectedPanchayat,
    blocksResponse,
  ]);

  // Reset manual K when geographical scope changes
  useEffect(() => {
    setManualK(null);
  }, [selectedState, selectedDistrictName, selectedBlock, selectedPanchayat]);

  // Dynamic Climate Zone Discovery effect
  const runClimateDiscovery = useCallback(async () => {
    let level: 'india' | 'state' | 'district' | 'block' | 'panchayat' = 'india';
    if (selectedPanchayat) {
      level = 'panchayat';
    } else if (selectedBlock && selectedBlock !== 'ALL') {
      level = 'block';
    } else if (selectedDistrictName && selectedDistrictName !== 'ALL') {
      level = 'district';
    } else if (selectedState && selectedState !== 'ALL') {
      level = 'state';
    }

    setClimateDiscoveryLoading(true);
    try {
      const res = await fetchOptimalClusterDiscovery({
        level,
        state: selectedState,
        district: selectedDistrictName,
        block: selectedBlock,
        panchayat: selectedPanchayat?.name,
        year: selectedYear,
        algorithm: discoveryAlgorithm,
        manual_k: manualK,
      });
      setClimateDiscoveryResult(res);
    } catch {
      setClimateDiscoveryResult(null);
    } finally {
      setClimateDiscoveryLoading(false);
    }
  }, [
    selectedState,
    selectedDistrictName,
    selectedBlock,
    selectedPanchayat,
    selectedYear,
    discoveryAlgorithm,
    manualK,
  ]);

  useEffect(() => {
    runClimateDiscovery();
  }, [runClimateDiscovery]);

  const getBlocksForDistrict = useCallback(
    (district: string) => {
      if (!geojson) return [];
      return getUniqueBlocks(geojson.features, district);
    },
    [geojson]
  );

  const overallDataStatus: ViewStateMode = useMemo(() => {
    if (indiaStatus === 'error' || yearStatus === 'error' || districtsStatus === 'error') {
      return 'error';
    }
    if (indiaStatus === 'loading' || yearStatus === 'loading' || districtsStatus === 'loading') {
      return 'loading';
    }
    if (indiaStatus === 'empty') return 'empty';
    return 'ready';
  }, [indiaStatus, yearStatus, districtsStatus]);

  return {
    analytics,
    nationalAnalytics,
    statesDirectory,
    indiaStatesGeojson,
    indiaStatus,
    indiaError,
    reloadIndiaStates: loadIndiaStates,
    stateDistrictsGeojson,
    districtsStatus,
    districtsLoading: districtsStatus === 'loading',
    districtsError,
    reloadStateDistricts: () => loadStateDistricts(selectedState, selectedStateId),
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
    yearStatus,
    yearError,
    reloadYearData: () => loadYearData(selectedYear),
    geojson,
    status,
    reloadGeojson: loadGeojson,
    selectedPanchayat,
    setSelectedPanchayat,
    climateDiscoveryResult,
    climateDiscoveryLoading,
    manualK,
    setManualK,
    discoveryAlgorithm,
    setDiscoveryAlgorithm,
    reloadClimateDiscovery: runClimateDiscovery,
    getBlocksForDistrict,
    overallDataStatus,
  };
}
