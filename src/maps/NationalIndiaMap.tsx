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
  X,
} from 'lucide-react';
import {
  BasemapStyle,
  ClusterProfile,
  DataProvenanceMode,
  IndiaStateFeature,
  IndiaStateFeatureCollection,
  IndiaStateProperties,
  MapLayerMetric,
} from '../types/climate';

interface NationalIndiaMapProps {
  statesGeojson: IndiaStateFeatureCollection | null;
  clusters: ClusterProfile[];
  selectedState: string;
  onSelectState: (stateName: string) => void;
  activeClusterFilter: number | null;
  onToggleClusterFilter: (clusterId: number | null) => void;
  provenanceMode: DataProvenanceMode;
  initialMetric?: MapLayerMetric;
  heightClass?: string;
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

function getStateFillColor(
  props: IndiaStateProperties,
  metric: MapLayerMetric,
  provenanceMode: DataProvenanceMode
): string {
  const baseRain = props.annualRainfallMm ?? 0;
  const baseTemp = props.meanTempC ?? 0;
  const rainVal = provenanceMode === 'demo' ? baseRain * 1.12 : baseRain;
  const tempVal = provenanceMode === 'demo' ? baseTemp + 1.5 : baseTemp;

  switch (metric) {
    case 'cluster':
      return props.clusterColor;
    case 'rainfall':
      return getContinuousColor(rainVal, 450, 3500, [
        '#1E3A5F',
        '#0284C7',
        '#0EA5E9',
        '#2DD4BF',
      ]);
    case 'temperature':
      return getContinuousColor(tempVal, 5, 29, [
        '#38BDF8',
        '#2DD4BF',
        '#F59E0B',
        '#E05252',
      ]);
    case 'humidity':
      return getContinuousColor(props.meanHumidityPct ?? 0, 45, 85, [
        '#F59E0B',
        '#38BDF8',
        '#0EA5E9',
        '#14B8A6',
      ]);
    default:
      return '#13213A';
  }
}

const NationalMapBridge: React.FC<{
  statesGeojson: IndiaStateFeatureCollection | null;
  selectedState: string;
  onMapReady: (map: L.Map) => void;
}> = ({ statesGeojson, selectedState, onMapReady }) => {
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
    if (!statesGeojson) {
      map.fitBounds(INDIA_BOUNDS, { padding: [16, 16] });
      return;
    }

    if (selectedState === 'ALL') {
      const fullLayer = L.geoJSON(
        statesGeojson as unknown as GeoJSON.GeoJsonObject
      );
      const b = fullLayer.getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [16, 16], maxZoom: 6, animate: true });
      }
      return;
    }

    const match = statesGeojson.features.find(
      (f) => f.properties.name === selectedState
    );
    if (match) {
      const stateLayer = L.geoJSON(match as unknown as GeoJSON.Feature);
      const b = stateLayer.getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [36, 36], maxZoom: 8, animate: true });
      }
    }
  }, [statesGeojson, selectedState, map]);

  return null;
};

export const NationalIndiaMap: React.FC<NationalIndiaMapProps> = ({
  statesGeojson,
  clusters,
  selectedState,
  onSelectState,
  activeClusterFilter,
  onToggleClusterFilter,
  provenanceMode,
  initialMetric = 'cluster',
  heightClass = 'h-[520px] lg:h-[580px]',
}) => {
  const mapInstanceRef = useRef<L.Map | null>(null);
  const geoJsonRef = useRef<L.GeoJSON | null>(null);

  const [layerMetric, setLayerMetric] = useState<MapLayerMetric>(initialMetric);
  const [basemap, setBasemap] = useState<BasemapStyle>('dark');
  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setLayerMetric(initialMetric);
  }, [initialMetric]);

  const visibleStates = useMemo(() => {
    if (!statesGeojson) return [];
    return statesGeojson.features.filter((f) => {
      const stateMatch =
        selectedState === 'ALL' || f.properties.name === selectedState;
      const clusterMatch =
        activeClusterFilter === null ||
        f.properties.clusterId === activeClusterFilter;
      return stateMatch && clusterMatch;
    });
  }, [statesGeojson, selectedState, activeClusterFilter]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !statesGeojson) return [];
    return statesGeojson.features
      .filter(
        (f) =>
          f.properties.name.toLowerCase().includes(q) ||
          f.properties.id.toLowerCase().includes(q) ||
          f.properties.clusterName.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [searchQuery, statesGeojson]);

  const geoRenderKey = `india-${layerMetric}-${selectedState}-${activeClusterFilter ?? 'all'}-${provenanceMode}`;

  const handleResetIndiaView = () => {
    onSelectState('ALL');
    onToggleClusterFilter(null);
    const map = mapInstanceRef.current;
    if (map && statesGeojson) {
      const fullLayer = L.geoJSON(
        statesGeojson as unknown as GeoJSON.GeoJsonObject
      );
      const b = fullLayer.getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [16, 16], maxZoom: 6, animate: true });
      }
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
        bounds={INDIA_BOUNDS}
        minZoom={4}
        maxZoom={12}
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

        <NationalMapBridge
          statesGeojson={statesGeojson}
          selectedState={selectedState}
          onMapReady={(m) => {
            mapInstanceRef.current = m;
            m.attributionControl?.setPrefix(false);
          }}
        />

        {statesGeojson && (
          <RLGeoJSON
            key={geoRenderKey}
            ref={(instance) => {
              geoJsonRef.current = instance ?? null;
            }}
            data={statesGeojson as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const props = feature?.properties as
                | IndiaStateProperties
                | undefined;
              if (!props) {
                return {
                  fillColor: '#1E293B',
                  weight: 0.8,
                  opacity: 0.7,
                  fillOpacity: 0.4,
                };
              }
              const isSelected = selectedState === props.name;
              const isVisible =
                (selectedState === 'ALL' || isSelected) &&
                (activeClusterFilter === null ||
                  props.clusterId === activeClusterFilter);

              return {
                fillColor: getStateFillColor(props, layerMetric, provenanceMode),
                color: isSelected
                  ? '#FFFFFF'
                  : layerMetric === 'boundaries'
                    ? '#2DD4BF'
                    : isVisible
                      ? 'rgba(15, 23, 42, 0.92)'
                      : 'rgba(71, 85, 105, 0.35)',
                weight: isSelected ? 2.2 : layerMetric === 'boundaries' ? 1.3 : 1.0,
                opacity: isSelected ? 1 : isVisible ? 0.92 : 0.35,
                fillOpacity:
                  layerMetric === 'boundaries'
                    ? isSelected
                      ? 0.35
                      : 0.14
                    : isSelected
                      ? 0.88
                      : isVisible
                        ? 0.72
                        : 0.12,
              };
            }}
            onEachFeature={(feature, layer) => {
              const props = feature.properties as IndiaStateProperties;
              const path = layer as L.Path;
              const rainDisplay =
                provenanceMode === 'demo'
                  ? ((props.annualRainfallMm ?? 0) * 1.12).toFixed(0)
                  : (props.annualRainfallMm ?? 0).toFixed(0);
              const tempDisplay =
                provenanceMode === 'demo'
                  ? ((props.meanTempC ?? 0) + 1.5).toFixed(2)
                  : (props.meanTempC ?? 0).toFixed(2);

              path.bindTooltip(
                `<div style="min-width:190px">
                  <div style="font-weight:600;color:#F8FAFC;margin-bottom:2px">${props.name}</div>
                  <div style="font-size:11px;color:#94A3B8;margin-bottom:6px">${props.type} · ${props.districtCount} districts</div>
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${props.clusterColor}"></span>
                    <span style="font-size:11px;color:#E2E8F0">${props.clusterName}</span>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;border-top:1px solid rgba(148,163,184,0.18);padding-top:5px">
                    <div><span style="color:#64748B">Rain:</span> <strong style="color:#38BDF8">${rainDisplay} mm</strong></div>
                    <div><span style="color:#64748B">Temp:</span> <strong style="color:#2DD4BF">${tempDisplay} °C</strong></div>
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
                  if (selectedState !== props.name) {
                    path.setStyle({
                      weight: 2.0,
                      color: '#F1F5F9',
                      fillOpacity: 0.88,
                    });
                  }
                },
                mouseout: () => {
                  geoJsonRef.current?.resetStyle(path);
                },
                click: () => {
                  onSelectState(props.name);
                },
              });
            }}
          />
        )}
      </MapContainer>

      {/* Top-Left Search & Active National Scope */}
      <div className="absolute left-3 top-3 z-[400] flex flex-col gap-2 w-[250px] max-w-[calc(100%-92px)]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search State or Union Territory..."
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
              {searchResults.map((f: IndiaStateFeature) => (
                <button
                  key={f.properties.name}
                  type="button"
                  onClick={() => {
                    onSelectState(f.properties.name);
                    setSearchQuery('');
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-800/80 border-b border-[var(--border-subtle)] last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">
                      {f.properties.name}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {f.properties.type} · {f.properties.districtCount} districts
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

        <div className="inline-flex w-fit items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[#090E1A]/90 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-md">
          <Globe2 className="h-3 w-3 text-teal-400" />
          <span className="font-mono tabular-nums">
            {visibleStates.length} / {statesGeojson?.features.length ?? 36}{' '}
            States &amp; UTs
          </span>
          {(selectedState !== 'ALL' || activeClusterFilter !== null) && (
            <button
              type="button"
              onClick={handleResetIndiaView}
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
              onClick={handleResetIndiaView}
              className="p-1.5 text-slate-300 hover:bg-slate-800 hover:text-teal-300"
              title="Reset view to full India map"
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
                Climate Map Indicator
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'cluster', label: 'Climate Groups' },
                    { id: 'rainfall', label: 'Rainfall' },
                    { id: 'temperature', label: 'Mean Temp' },
                    { id: 'humidity', label: 'Humidity' },
                    { id: 'boundaries', label: 'Boundaries Only' },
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

      {/* Bottom-Left Floating Legend */}
      <div className="absolute bottom-3 left-3 z-[400] max-w-[270px] rounded-lg border border-[var(--border-default)] bg-[#090E1A]/90 px-3 py-2.5 backdrop-blur-md">
        {layerMetric === 'cluster' ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>National Climate Regimes</span>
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
        ) : layerMetric === 'boundaries' ? (
          <div className="text-[11px] text-slate-300">
            <div className="font-semibold text-[10px] uppercase tracking-wider text-slate-400 mb-1">
              Administrative Boundaries
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-4 rounded-xs border border-teal-400 bg-[#13213A]" />
              <span>State / UT Boundary (36 Units)</span>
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
                    { color: '#1E3A5F', label: '<1.1k' },
                    { color: '#0284C7', label: '2.0k' },
                    { color: '#0EA5E9', label: '2.9k' },
                    { color: '#2DD4BF', label: '3.5k+' },
                  ]
                : layerMetric === 'temperature'
                  ? [
                      { color: '#38BDF8', label: '<12°' },
                      { color: '#2DD4BF', label: '20°' },
                      { color: '#F59E0B', label: '25°' },
                      { color: '#E05252', label: '28°+' },
                    ]
                  : [
                      { color: '#F59E0B', label: '<55%' },
                      { color: '#38BDF8', label: '66%' },
                      { color: '#0EA5E9', label: '76%' },
                      { color: '#14B8A6', label: '82%+' },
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
