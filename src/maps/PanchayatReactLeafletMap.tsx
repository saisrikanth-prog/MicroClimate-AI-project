import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  GeoJSON as RLGeoJSON,
  MapContainer,
  TileLayer,
  useMap,
} from 'react-leaflet';
import {
  Crosshair,
  Layers,
  Maximize2,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  BasemapStyle,
  ClusterProfile,
  DataProvenanceMode,
  MapLayerMetric,
  PanchayatFeature,
  PanchayatFeatureCollection,
  PanchayatProperties,
} from '../types/climate';

interface PanchayatReactLeafletMapProps {
  geojson: PanchayatFeatureCollection | null;
  clusters: ClusterProfile[];
  selectedDistrict: string;
  selectedBlock: string;
  activeClusterFilter: number | null;
  onToggleClusterFilter: (clusterId: number | null) => void;
  selectedPanchayat: PanchayatProperties | null;
  onSelectPanchayat: (panchayat: PanchayatProperties) => void;
  provenanceMode: DataProvenanceMode;
  initialMetric?: MapLayerMetric;
  heightClass?: string;
}

function getContinuousColor(
  value: number,
  min: number,
  max: number,
  stops: [string, string, string, string]
): string {
  const ratio = Math.max(
    0,
    Math.min(1, (value - min) / Math.max(max - min, 0.01))
  );
  if (ratio < 0.33) return stops[0];
  if (ratio < 0.66) return stops[1];
  if (ratio < 0.85) return stops[2];
  return stops[3];
}

function getFeatureFillColor(
  props: PanchayatProperties,
  metric: MapLayerMetric,
  provenanceMode: DataProvenanceMode
): string {
  const rainVal =
    provenanceMode === 'demo'
      ? props.annualRainfallMm * 1.12
      : props.annualRainfallMm;
  const tempVal =
    provenanceMode === 'demo' ? props.meanTempC + 1.5 : props.meanTempC;

  switch (metric) {
    case 'cluster':
      return props.clusterColor;
    case 'rainfall':
      return getContinuousColor(rainVal, 1400, 4400, [
        '#1E3A5F',
        '#0284C7',
        '#0EA5E9',
        '#2DD4BF',
      ]);
    case 'temperature':
      return getContinuousColor(tempVal, 18, 28, [
        '#2DD4BF',
        '#38BDF8',
        '#F59E0B',
        '#E05252',
      ]);
    case 'humidity':
      return getContinuousColor(props.meanHumidityPct, 72, 87, [
        '#F59E0B',
        '#38BDF8',
        '#0EA5E9',
        '#14B8A6',
      ]);
    default:
      return '#13213A';
  }
}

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

const MapBridge: React.FC<{
  visibleFeatures: PanchayatFeature[];
  focusFeature: PanchayatFeature | null;
  onMapReady: (map: L.Map) => void;
}> = ({ visibleFeatures, focusFeature, onMapReady }) => {
  const map = useMap();

  useEffect(() => {
    onMapReady(map);
    const el = map.getContainer();
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [map, onMapReady]);

  useEffect(() => {
    if (visibleFeatures.length === 0) return;
    const tempLayer = L.geoJSON({
      type: 'FeatureCollection',
      features: visibleFeatures as unknown as GeoJSON.Feature[],
    } as GeoJSON.FeatureCollection);
    const bounds = tempLayer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 11, animate: true });
    }
  }, [visibleFeatures, map]);

  useEffect(() => {
    if (!focusFeature) return;
    const tempLayer = L.geoJSON(focusFeature as unknown as GeoJSON.Feature);
    const bounds = tempLayer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 11, animate: true });
    }
  }, [focusFeature, map]);

  return null;
};

export const PanchayatReactLeafletMap: React.FC<
  PanchayatReactLeafletMapProps
> = ({
  geojson,
  clusters,
  selectedDistrict,
  selectedBlock,
  activeClusterFilter,
  onToggleClusterFilter,
  selectedPanchayat,
  onSelectPanchayat,
  provenanceMode,
  initialMetric = 'cluster',
  heightClass = 'h-[500px] lg:h-[540px]',
}) => {
  const mapInstanceRef = useRef<L.Map | null>(null);
  const geoJsonRef = useRef<L.GeoJSON | null>(null);

  const [layerMetric, setLayerMetric] = useState<MapLayerMetric>(initialMetric);
  const [basemap, setBasemap] = useState<BasemapStyle>('dark');
  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusFeature, setFocusFeature] = useState<PanchayatFeature | null>(
    null
  );

  useEffect(() => {
    setLayerMetric(initialMetric);
  }, [initialMetric]);

  const visibleFeatures = useMemo(() => {
    if (!geojson) return [];
    return geojson.features.filter((f) => {
      const distMatch =
        selectedDistrict === 'ALL' || f.properties.district === selectedDistrict;
      const blockMatch =
        selectedBlock === 'ALL' || f.properties.block === selectedBlock;
      const clusterMatch =
        activeClusterFilter === null ||
        f.properties.clusterId === activeClusterFilter;
      return distMatch && blockMatch && clusterMatch;
    });
  }, [geojson, selectedDistrict, selectedBlock, activeClusterFilter]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !geojson) return [];
    return geojson.features
      .filter(
        (f) =>
          f.properties.name.toLowerCase().includes(q) ||
          f.properties.district.toLowerCase().includes(q) ||
          f.properties.block.toLowerCase().includes(q) ||
          f.properties.id.toLowerCase().includes(q)
      )
      .slice(0, 7);
  }, [searchQuery, geojson]);

  const geoRenderKey = `${layerMetric}-${selectedDistrict}-${selectedBlock}-${activeClusterFilter ?? 'all'}-${selectedPanchayat?.id ?? 'none'}-${provenanceMode}`;

  const handleFitRegion = () => {
    const map = mapInstanceRef.current;
    if (!map || visibleFeatures.length === 0) return;
    const temp = L.geoJSON({
      type: 'FeatureCollection',
      features: visibleFeatures as unknown as GeoJSON.Feature[],
    } as GeoJSON.FeatureCollection);
    const b = temp.getBounds();
    if (b.isValid()) {
      map.fitBounds(b, { padding: [24, 24], maxZoom: 11 });
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-b-lg bg-[#070C17] ${heightClass} ${
        basemap === 'dark' && TILE_CONFIG.dark.darkFilter
          ? 'mc-osm-dark-tiles'
          : ''
      }`}
    >
      <MapContainer
        center={[10.45, 76.4]}
        zoom={7}
        minZoom={6}
        maxZoom={14}
        zoomControl={false}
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

        <MapBridge
          visibleFeatures={visibleFeatures}
          focusFeature={focusFeature}
          onMapReady={(m) => {
            mapInstanceRef.current = m;
            m.attributionControl?.setPrefix(false);
          }}
        />

        {geojson && (
          <RLGeoJSON
            key={geoRenderKey}
            ref={(instance) => {
              geoJsonRef.current = instance ?? null;
            }}
            data={geojson as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const props = feature?.properties as
                | PanchayatProperties
                | undefined;
              if (!props) {
                return {
                  fillColor: '#1E293B',
                  weight: 0.6,
                  opacity: 0.5,
                  fillOpacity: 0.4,
                };
              }
              const distMatch =
                selectedDistrict === 'ALL' ||
                props.district === selectedDistrict;
              const blockMatch =
                selectedBlock === 'ALL' || props.block === selectedBlock;
              const clusterMatch =
                activeClusterFilter === null ||
                props.clusterId === activeClusterFilter;
              const isVisible = distMatch && blockMatch && clusterMatch;
              const isSelected = selectedPanchayat?.id === props.id;

              return {
                fillColor: getFeatureFillColor(
                  props,
                  layerMetric,
                  provenanceMode
                ),
                color: isSelected
                  ? '#FFFFFF'
                  : isVisible
                    ? 'rgba(15, 23, 42, 0.88)'
                    : 'rgba(51, 65, 85, 0.25)',
                weight: isSelected ? 2.2 : isVisible ? 0.75 : 0.4,
                opacity: isSelected ? 1 : isVisible ? 0.9 : 0.25,
                fillOpacity: isSelected ? 0.94 : isVisible ? 0.74 : 0.07,
              };
            }}
            onEachFeature={(feature, layer) => {
              const props = feature.properties as PanchayatProperties;
              const path = layer as L.Path;
              const displayRain =
                provenanceMode === 'demo'
                  ? (props.annualRainfallMm * 1.12).toFixed(0)
                  : props.annualRainfallMm.toFixed(0);
              const displayTemp =
                provenanceMode === 'demo'
                  ? (props.meanTempC + 1.5).toFixed(2)
                  : props.meanTempC.toFixed(2);

              path.bindTooltip(
                `<div style="min-width:175px">
                  <div style="font-weight:600;color:#F8FAFC;margin-bottom:2px">${props.name}</div>
                  <div style="font-size:11px;color:#94A3B8;margin-bottom:6px">${props.district} · ${props.id}</div>
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${props.clusterColor}"></span>
                    <span style="font-size:11px;color:#E2E8F0">${props.clusterName}</span>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;border-top:1px solid rgba(148,163,184,0.18);padding-top:5px">
                    <div><span style="color:#64748B">Rain:</span> <strong style="color:#38BDF8">${displayRain} mm</strong></div>
                    <div><span style="color:#64748B">Temp:</span> <strong style="color:#2DD4BF">${displayTemp} °C</strong></div>
                  </div>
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
                  if (selectedPanchayat?.id !== props.id) {
                    path.setStyle({
                      weight: 1.8,
                      color: '#E2E8F0',
                      fillOpacity: 0.9,
                    });
                  }
                },
                mouseout: () => {
                  geoJsonRef.current?.resetStyle(path);
                },
                click: () => {
                  onSelectPanchayat(props);
                },
              });
            }}
          />
        )}
      </MapContainer>

      {/* Top-Left Search & Active Scope Pill */}
      <div className="absolute left-3 top-3 z-[400] flex flex-col gap-2 w-[250px] max-w-[calc(100%-84px)]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search panchayat, block, code..."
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
              {searchResults.map((f) => (
                <button
                  key={f.properties.id}
                  type="button"
                  onClick={() => {
                    onSelectPanchayat(f.properties);
                    setFocusFeature(f);
                    setSearchQuery('');
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-800/80 border-b border-[var(--border-subtle)] last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">
                      {f.properties.name}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {f.properties.district} · {f.properties.clusterName}
                    </div>
                  </div>
                  <span
                    className="ml-2 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: f.properties.clusterColor }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[#090E1A]/88 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-md">
          <Crosshair className="h-3 w-3 text-teal-400" />
          <span className="font-mono tabular-nums">
            {visibleFeatures.length} polygons active
          </span>
          {activeClusterFilter !== null && (
            <button
              type="button"
              onClick={() => onToggleClusterFilter(null)}
              className="ml-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-teal-300 hover:bg-slate-700"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Top-Right Layer & Zoom Controls */}
      <div className="absolute right-3 top-3 z-[400] flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5">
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
              onClick={handleFitRegion}
              className="p-1.5 text-slate-300 hover:bg-slate-800 hover:text-teal-300"
              title="Fit active boundary extent"
              aria-label="Fit bounds"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {layerPanelOpen && (
          <div className="w-60 rounded-lg border border-[var(--border-default)] bg-[#090E1A]/95 p-3 shadow-2xl backdrop-blur-md space-y-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Choropleth Variable
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'cluster', label: 'Climate Zones' },
                    { id: 'rainfall', label: 'Rainfall' },
                    { id: 'temperature', label: 'Temperature' },
                    { id: 'humidity', label: 'Humidity' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayerMetric(opt.id)}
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
                Base Map Layer
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'dark', label: 'Dark' },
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

      {/* Bottom-Left Floating Legend */}
      <div className="absolute bottom-3 left-3 z-[400] max-w-[260px] rounded-lg border border-[var(--border-default)] bg-[#090E1A]/92 px-3 py-2.5 backdrop-blur-md">
        {layerMetric === 'cluster' ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Discovered Climate Clusters</span>
              <span className="font-mono text-slate-500">K={clusters.length}</span>
            </div>
            <div className="space-y-1">
              {clusters.map((c) => {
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
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {layerMetric === 'rainfall' && 'Annual Rainfall (mm)'}
              {layerMetric === 'temperature' && 'Mean Surface Temp (°C)'}
              {layerMetric === 'humidity' && 'Relative Humidity (%)'}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(layerMetric === 'rainfall'
                ? [
                    { color: '#1E3A5F', label: '<2.2k' },
                    { color: '#0284C7', label: '2.9k' },
                    { color: '#0EA5E9', label: '3.7k' },
                    { color: '#2DD4BF', label: '4.4k+' },
                  ]
                : layerMetric === 'temperature'
                  ? [
                      { color: '#2DD4BF', label: '<21°' },
                      { color: '#38BDF8', label: '24°' },
                      { color: '#F59E0B', label: '26°' },
                      { color: '#E05252', label: '27°+' },
                    ]
                  : [
                      { color: '#F59E0B', label: '<76%' },
                      { color: '#38BDF8', label: '80%' },
                      { color: '#0EA5E9', label: '83%' },
                      { color: '#14B8A6', label: '85%+' },
                    ]
              ).map((step) => (
                <div key={step.label} className="flex flex-col items-center gap-1">
                  <span
                    className="h-2 w-full rounded-sm"
                    style={{ backgroundColor: step.color }}
                  />
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
