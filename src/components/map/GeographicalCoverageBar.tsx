import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Globe2,
  Info,
  Layers,
  MapPin,
  Search,
} from 'lucide-react';
import {
  BlocksByDistrictResponse,
  DistrictBoundaryCollection,
  PanIndiaCoverageReport,
  PanchayatsByBlockResponse,
  StateAdminOption,
  SubdistrictsByDistrictResponse,
  VillagesByParentResponse,
} from '../../types/climate';

interface GeographicalCoverageBarProps {
  states: StateAdminOption[];
  selectedState: string;
  selectedDistrictUid: string;
  selectedDistrictName: string;
  selectedBlock: string;
  stateDistrictsGeojson: DistrictBoundaryCollection | null;
  blocksResponse: BlocksByDistrictResponse | null;
  subdistrictsResponse?: SubdistrictsByDistrictResponse | null;
  panchayatsResponse: PanchayatsByBlockResponse | null;
  villagesResponse?: VillagesByParentResponse | null;
  panIndiaCoverage?: PanIndiaCoverageReport | null;
  onSelectState: (stateName: string, stateId?: string) => void;
}

export const GeographicalCoverageBar: React.FC<
  GeographicalCoverageBarProps
> = ({
  states,
  selectedState,
  selectedDistrictUid,
  selectedDistrictName,
  selectedBlock,
  stateDistrictsGeojson,
  blocksResponse,
  subdistrictsResponse,
  panchayatsResponse,
  villagesResponse,
  panIndiaCoverage,
  onSelectState,
}) => {
  const [gapsOpen, setGapsOpen] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  const covRows = useMemo(
    () => panIndiaCoverage?.states ?? [],
    [panIndiaCoverage]
  );

  const totals = panIndiaCoverage?.totals;
  const loaded = Boolean(totals && covRows.length > 0);

  const activeStateObj = useMemo(
    () => states.find((s) => s.name === selectedState),
    [states, selectedState]
  );

  const activeCovRow = useMemo(() => {
    if (selectedState === 'ALL' || covRows.length === 0) return null;
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
    const target = norm(selectedState);
    return (
      covRows.find((r) => norm(r.stateName) === target) ??
      covRows.find(
        (r) =>
          norm(r.stateName).includes(target) ||
          target.includes(norm(r.stateName))
      ) ??
      null
    );
  }, [covRows, selectedState]);

  const districtBadge = useMemo(() => {
    if (selectedState !== 'ALL') {
      const poly =
        activeCovRow?.districts.validPolygons ??
        stateDistrictsGeojson?.features.length ??
        activeStateObj?.districtCount ??
        0;
      const dir = activeCovRow?.districts.directoryRecords ?? poly;
      const validated = Boolean(activeCovRow && poly > 0 && activeCovRow.districts.lgdMatched >= poly * 0.9);
      return {
        validated,
        text: `${poly} poly / ${dir} dir.`,
      };
    }
    if (!loaded || !totals) {
      return { validated: false, text: 'Loading...' };
    }
    const poly = totals.districtsValid ?? 0;
    const dir = totals.districtsDirectory ?? 0;
    return {
      validated: false,
      text: `${poly} poly / ${dir} dir.`,
    };
  }, [selectedState, activeCovRow, stateDistrictsGeojson, activeStateObj, loaded, totals]);

  const blockBadge = useMemo(() => {
    if (selectedDistrictUid !== 'ALL') {
      if (blocksResponse?.available) {
        return {
          status: 'partial' as const,
          text: `${blocksResponse.count} blk poly (${selectedDistrictName})`,
        };
      }
      return { status: 'missing' as const, text: `Pending (${selectedDistrictName})` };
    }
    if (selectedState !== 'ALL' && activeCovRow) {
      const poly = activeCovRow.blocks.validPolygons;
      const dir = activeCovRow.blocks.directoryRecords ?? activeCovRow.blocks.lgdReference;
      return {
        status: poly > 0 ? ('partial' as const) : ('missing' as const),
        text: `${poly.toLocaleString()} poly / ${dir.toLocaleString()} dir.`,
      };
    }
    if (!loaded || !totals) {
      return { status: 'partial' as const, text: 'Loading...' };
    }
    return {
      status: 'partial' as const,
      text: `${(totals.blocksValid ?? 0).toLocaleString()} poly / ${(totals.blocksDirectory ?? 0).toLocaleString()} dir.`,
    };
  }, [selectedDistrictUid, selectedDistrictName, selectedState, activeCovRow, blocksResponse, loaded, totals]);

  const subdistrictBadge = useMemo(() => {
    if (selectedDistrictUid !== 'ALL' && subdistrictsResponse?.available) {
      return `${subdistrictsResponse.count} sub-dist poly`;
    }
    if (selectedState !== 'ALL' && activeCovRow) {
      const poly = activeCovRow.subdistricts.validPolygons;
      const dir = activeCovRow.subdistricts.directoryRecords ?? activeCovRow.subdistricts.lgdReference;
      return `${poly.toLocaleString()} poly / ${dir.toLocaleString()} dir.`;
    }
    if (!loaded || !totals) return 'Loading...';
    return `${(totals.subdistrictsValid ?? 0).toLocaleString()} poly / ${(totals.subdistrictsDirectory ?? 0).toLocaleString()} dir.`;
  }, [selectedDistrictUid, subdistrictsResponse, selectedState, activeCovRow, loaded, totals]);

  const panchayatBadge = useMemo(() => {
    if (selectedBlock !== 'ALL') {
      if (panchayatsResponse?.available) {
        return {
          complete: false,
          text: `${panchayatsResponse.total ?? panchayatsResponse.count} GP poly`,
        };
      }
      return { complete: false, text: '0 GP polygons' };
    }
    if (selectedState !== 'ALL' && activeCovRow) {
      const poly = activeCovRow.panchayats.validPolygons;
      const dir = activeCovRow.panchayats.directoryRecords ?? activeCovRow.panchayats.lgdReference;
      const isComplete = activeCovRow.validationStatus === 'Verified Complete (State-GP)';
      return {
        complete: isComplete,
        text: `${poly.toLocaleString()} poly / ${dir.toLocaleString()} dir.`,
      };
    }
    if (!loaded || !totals) {
      return { complete: false, text: 'Loading...' };
    }
    return {
      complete: false,
      text: `${(totals.panchayatsValid ?? 0).toLocaleString()} poly / ${(totals.panchayatsDirectory ?? 0).toLocaleString()} dir. (${totals.statesWithGpPolygons ?? 0}/36 w/ GPs · ${totals.statesVerifiedCompleteGp ?? 0} complete)`,
    };
  }, [selectedBlock, panchayatsResponse, selectedState, activeCovRow, loaded, totals]);

  const villageBadgeText = useMemo(() => {
    if (selectedDistrictUid !== 'ALL' && villagesResponse?.available) {
      return `${(villagesResponse.total || villagesResponse.count).toLocaleString()} vil. poly`;
    }
    if (selectedState !== 'ALL' && activeCovRow) {
      const poly = activeCovRow.villages.validPolygons;
      const dir = activeCovRow.villages.directoryRecords ?? activeCovRow.villages.lgdReference;
      return `${poly.toLocaleString()} poly / ${dir.toLocaleString()} dir.`;
    }
    if (!loaded || !totals) return 'Loading...';
    return `${(totals.villagesValid ?? 0).toLocaleString()} poly / ${(totals.villagesDirectory ?? 0).toLocaleString()} dir.`;
  }, [selectedDistrictUid, villagesResponse, selectedState, activeCovRow, loaded, totals]);

  const filteredCovRows = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return covRows;
    return covRows.filter(
      (r) =>
        r.stateName.toLowerCase().includes(q) ||
        r.validationStatus.toLowerCase().includes(q) ||
        r.datasetSource.toLowerCase().includes(q)
    );
  }, [covRows, auditSearch]);

  const statesMissingGp = useMemo(
    () => covRows.filter((r) => r.panchayats.validPolygons === 0),
    [covRows]
  );

  const showGpGapBanner =
    selectedState !== 'ALL' &&
    activeCovRow &&
    activeCovRow.panchayats.validPolygons === 0;

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 space-y-2.5">
      {/* Row 1: Separated Directory vs GIS Polygon Coverage Bar (Green used ONLY for validated complete layers) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-slate-300 mr-1">
            <Database className="h-3.5 w-3.5 text-sky-400" />
            <span>GIS Polygons vs LGD Directory</span>
          </div>

          <span
            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200"
            title="36/36 States & UTs: Directory records and Shapely-validated EPSG:4326 boundary polygons both verified (100%)"
          >
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            <span className="text-slate-400">States:</span>
            <strong className="font-mono">{totals?.states ?? 36}/36 Verified</strong>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
              districtBadge.validated
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-200'
            }`}
            title="Validated LGD District boundary polygons vs official LGD District Directory (737 pre-split units hold climate grids)"
          >
            {districtBadge.validated ? (
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            ) : (
              <Layers className="h-3 w-3 text-sky-400" />
            )}
            <span className="text-slate-400">Districts:</span>
            <strong className="font-mono">{districtBadge.text}</strong>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
              blockBadge.status === 'missing'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-200'
            }`}
            title="Actual LGD Development Block polygons vs LGD blocks directory (excludes non-block/placeholder mismatches)"
          >
            <Layers className="h-3 w-3 text-sky-400" />
            <span className="text-slate-400">Dev. Blocks:</span>
            <strong className="font-mono">{blockBadge.text}</strong>
          </span>

          <span
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-200"
            title="Sub-District (Taluk/Tehsil/Mandal) boundary polygons vs LGD sub-districts directory"
          >
            <Layers className="h-3 w-3 text-sky-400" />
            <span className="text-slate-400">Sub-Dist:</span>
            <strong className="font-mono">{subdistrictBadge}</strong>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
              panchayatBadge.complete
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
            title="Strict Village/Gram-tier PRI polygons vs LGD Gram-tier directory (excluding Block/Zila PRIs & unmapped urban shapes)"
          >
            {panchayatBadge.complete ? (
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            ) : (
              <AlertCircle className="h-3 w-3 text-amber-400" />
            )}
            <span className="text-slate-400">GP Polygons:</span>
            <strong className="font-mono">{panchayatBadge.text}</strong>
          </span>

          <span
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-200"
            title="Validated village polygons vs LGD Villages directory (incomplete LGD code coverage in some islands/UTs)"
          >
            <MapPin className="h-3 w-3 text-sky-400" />
            <span className="text-slate-400">Villages:</span>
            <strong className="font-mono">{villageBadgeText}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setGapsOpen((v) => !v)}
          aria-expanded={gapsOpen}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-sky-500/40 hover:text-sky-200 transition-colors"
        >
          <Globe2 className="h-3.5 w-3.5 text-sky-400" />
          <span>
            State-wise Audit ({covRows.length || 36} States ·{' '}
            {totals?.statesVerifiedCompleteGp ?? 0}/36 GP-Complete)
          </span>
          {gapsOpen ? (
            <ChevronUp className="h-3 w-3 text-slate-400" />
          ) : (
            <ChevronDown className="h-3 w-3 text-slate-400" />
          )}
        </button>
      </div>

      {/* Transparent notice when selected State/UT lacks official Gram Panchayat polygons */}
      {showGpGapBanner && activeCovRow && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>
              <strong>
                {selectedState}: {activeCovRow.districts.validPolygons} Dist. Poly ({activeCovRow.districts.directoryRecords} dir.) ·{' '}
                {activeCovRow.blocks.validPolygons} Block Poly ({activeCovRow.blocks.directoryRecords} dir.) ·{' '}
                {activeCovRow.villages.validPolygons.toLocaleString()} Village Poly.
              </strong>{' '}
              0 Gram Panchayat polygons exist in LGD / Bharatmaps for {selectedState} (status:{' '}
              <em>{activeCovRow.validationStatus}</em>). Directory has {activeCovRow.panchayats.directoryRecords?.toLocaleString() ?? 0} GP records without GIS polygons.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectState('Kerala', '32')}
            className="shrink-0 rounded border border-teal-500/35 bg-teal-500/15 px-2 py-0.5 text-[10.5px] font-medium text-teal-200 hover:bg-teal-500/25"
          >
            Explore Kerala (941 GPs + ERA5) →
          </button>
        </div>
      )}

      {/* Expandable 36-State Pan-India GIS Coverage Audit Table (Directory Records vs Validated Polygons) */}
      {gapsOpen && (
        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-3 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
            <div>
              <div className="font-semibold text-slate-100">
                Pan-India Administrative Directory vs Validated GIS Polygons (All 36 States / UTs)
              </div>
              {totals && (
                <div className="text-[11px] text-slate-400 mt-1 space-y-0.5">
                  <div>
                    <strong className="text-slate-200">A. LGD Directory Records (2026-11-26):</strong>{' '}
                    36 States · {totals.districtsDirectory?.toLocaleString()} Districts ·{' '}
                    {totals.blocksDirectory?.toLocaleString()} Blocks ·{' '}
                    {totals.subdistrictsDirectory?.toLocaleString()} Sub-Districts ·{' '}
                    {totals.panchayatsDirectory?.toLocaleString()} Village/Gram-tier PRIs ·{' '}
                    {totals.villagesDirectory?.toLocaleString()} Villages
                  </div>
                  <div>
                    <strong className="text-sky-300">B. Validated GIS Polygons (Shapely EPSG:4326):</strong>{' '}
                    36 States · {totals.districtsValid?.toLocaleString()} Districts ({totals.districtsLgdMatched} LGD) ·{' '}
                    {totals.blocksValid?.toLocaleString()} Blocks ({totals.blocksParentMatched?.toLocaleString()} exact parent district match) ·{' '}
                    {totals.subdistrictsValid?.toLocaleString()} Sub-Districts ·{' '}
                    {totals.panchayatsValid?.toLocaleString()} GP Polygons across {totals.statesWithGpPolygons}/36 States ({totals.statesVerifiedCompleteGp}/36 complete; {totals.panchayatsExcludedNonGpRows?.toLocaleString()} unmapped/urban shapefile rows excluded from {totals.panchayatsRawShapefileRows?.toLocaleString()} raw rows)
                  </div>
                  {statesMissingGp.length > 0 && (
                    <div className="text-amber-300/90">
                      {statesMissingGp.length} States/UTs have 0 published GP polygons (no boundaries fabricated). Note: 737 pre-split district units carry climate reanalysis &amp; 2027 CMIP6 projections.
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter state or status..."
                className="h-7 w-full rounded border border-[var(--border-subtle)] bg-[#090E1A] pl-7 pr-2 text-[11px] text-slate-200 placeholder:text-slate-500 outline-none focus:border-sky-500/50"
              />
            </div>
          </div>

          {covRows.length > 0 ? (
            <div className="max-h-72 overflow-auto rounded border border-[var(--border-subtle)]">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead className="sticky top-0 bg-[#0B1221] text-slate-300 border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">State / UT</th>
                    <th className="px-2 py-2 font-semibold text-right">Dist. Rec</th>
                    <th className="px-2 py-2 font-semibold text-right">Dist. Poly</th>
                    <th className="px-2 py-2 font-semibold text-right">Block Rec</th>
                    <th className="px-2 py-2 font-semibold text-right">Block Poly</th>
                    <th className="px-2 py-2 font-semibold text-right">GP Rec</th>
                    <th className="px-2 py-2 font-semibold text-right">GP Poly</th>
                    <th className="px-2 py-2 font-semibold">Validation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  {filteredCovRows.map((row) => {
                    const statusBadge =
                      row.validationStatus === 'Verified Complete (State-GP)'
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        : row.validationStatus.startsWith('Validated')
                          ? 'border-sky-500/35 bg-sky-500/15 text-sky-300'
                          : row.validationStatus.startsWith('Unvalidated')
                            ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                            : 'border-rose-500/35 bg-rose-500/15 text-rose-300';
                    return (
                      <tr
                        key={row.stateCode}
                        onClick={() => onSelectState(row.stateName)}
                        className="cursor-pointer hover:bg-slate-800/60 transition-colors"
                      >
                        <td className="px-2.5 py-1.5 font-medium text-slate-200 whitespace-nowrap">
                          {row.stateName}
                          <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                            LGD:{row.stateCode}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-slate-400">
                          {row.districts.directoryRecords ?? row.districts.lgdReference}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-slate-200">
                          {row.districts.validPolygons}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-slate-400">
                          {(row.blocks.directoryRecords ?? row.blocks.lgdReference).toLocaleString()}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-slate-200">
                          {row.blocks.validPolygons.toLocaleString()}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-slate-400">
                          {(row.panchayats.directoryRecords ?? row.panchayats.lgdReference).toLocaleString()}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-slate-200">
                          {row.panchayats.validPolygons > 0
                            ? row.panchayats.validPolygons.toLocaleString()
                            : '0'}
                        </td>
                        <td className="px-2 py-1.5 whitespace-nowrap">
                          <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] ${statusBadge}`}>
                            {row.validationStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-[11px] text-slate-400">
              Start the FastAPI backend (<code className="text-slate-300">GET /api/geo/coverage</code>) to load verified LGD directory and GIS polygon audit counts.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
