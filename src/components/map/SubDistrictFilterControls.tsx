import React from 'react';
import {
  BlockAdminOption,
  BlocksByDistrictResponse,
  PanchayatProperties,
  PanchayatsByBlockResponse,
  SubAdminLayerMode,
  SubdistrictsByDistrictResponse,
  VillagesByParentResponse,
} from '../../types/climate';

interface SubDistrictFilterControlsProps {
  selectedDistrictUid: string;
  selectedBlockId: string;
  selectedBlock: string;
  blocks: BlockAdminOption[];
  blocksResponse: BlocksByDistrictResponse | null;
  blocksLoading: boolean;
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
}

export const SubDistrictFilterControls: React.FC<SubDistrictFilterControlsProps> = ({
  selectedDistrictUid,
  selectedBlockId,
  selectedBlock,
  blocks,
  blocksResponse,
  blocksLoading,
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
}) => {
  const subdistricts = subdistrictsResponse?.subdistricts ?? [];
  const villages = villagesResponse?.villages ?? [];
  const hasDistrict = selectedDistrictUid !== 'ALL';
  const [gpSearch, setGpSearch] = React.useState('');

  const filteredPanchayats = React.useMemo(() => {
    if (!gpSearch.trim()) return panchayatsInBlock;
    const q = gpSearch.trim().toLowerCase();
    return panchayatsInBlock.filter((p) => {
      const name = (p.name || '').toLowerCase();
      const code = String(p.lgdCode || p.code || p.id || '').toLowerCase();
      const blk = (p.block || '').toLowerCase();
      return name.includes(q) || code.includes(q) || blk.includes(q);
    });
  }, [panchayatsInBlock, gpSearch]);

  return (
    <>
      {/* Layer Toggle: Blocks vs Sub-Districts */}
      {hasDistrict && (
        <div
          className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] p-0.5"
          role="group"
          aria-label="Sub-district layer toggle"
        >
          <button
            type="button"
            onClick={() => onSubLayerModeChange('blocks')}
            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
              subLayerMode === 'blocks'
                ? 'bg-teal-500/20 text-teal-200 border border-teal-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Blocks ({blocks.length})
          </button>
          <button
            type="button"
            onClick={() => onSubLayerModeChange('subdistricts')}
            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
              subLayerMode === 'subdistricts'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Taluk / Tehsil ({subdistricts.length})
          </button>
        </div>
      )}

      {/* Cascading Block OR Sub-District Selector */}
      {subLayerMode === 'blocks' ? (
        <select
          aria-label="Block selector"
          disabled={!hasDistrict || blocksLoading || !blocksResponse?.available || blocks.length === 0}
          value={selectedBlockId}
          onChange={(e) => onSelectBlock(e.target.value)}
          className="h-8 max-w-[225px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60 disabled:opacity-50 disabled:cursor-not-allowed"
          title={
            !hasDistrict
              ? 'Select a district first to enable block selection'
              : blocksResponse && !blocksResponse.available
                ? (blocksResponse.message ?? 'Block boundaries unavailable for this district.')
                : undefined
          }
        >
          <option value="ALL">
            {!hasDistrict
              ? 'Select a district first'
              : blocksLoading
                ? 'Loading blocks...'
                : !blocksResponse?.available
                  ? 'Block data unavailable'
                  : `All Blocks (${blocks.length})`}
          </option>
          {blocks.map((b) => (
            <option key={b.blockId} value={b.blockId}>
              {b.name}
            </option>
          ))}
        </select>
      ) : (
        <select
          aria-label="Sub-district selector"
          disabled={
            !hasDistrict ||
            Boolean(subdistrictsLoading) ||
            !subdistrictsResponse?.available ||
            subdistricts.length === 0
          }
          value={selectedSubdistrictId}
          onChange={(e) => onSelectSubdistrict(e.target.value)}
          className="h-8 max-w-[225px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-sky-500/60 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <option value="ALL">
            {!hasDistrict
              ? 'Select a district first'
              : subdistrictsLoading
                ? 'Loading sub-districts...'
                : !subdistrictsResponse?.available
                  ? 'Sub-districts unavailable'
                  : `All Sub-Districts (${subdistricts.length})`}
          </option>
          {subdistricts.map((sd) => (
            <option key={sd.code} value={sd.code}>
              {sd.name}
            </option>
          ))}
        </select>
      )}

      {/* Cascading Gram Panchayat Selector (Enabled at District Level; Filtered if Block Selected) */}
      <div className="inline-flex items-center gap-1">
        {hasDistrict && panchayatsInBlock.length > 5 && (
          <input
            type="text"
            value={gpSearch}
            onChange={(e) => setGpSearch(e.target.value)}
            placeholder="Search GP / LGD..."
            className="h-8 w-28 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2 text-[11px] text-slate-200 placeholder:text-slate-500 outline-none focus:border-teal-500/60"
            title="Search panchayats by name or LGD code"
          />
        )}
        <select
          aria-label="Panchayat selector"
          disabled={
            !hasDistrict ||
            panchayatsLoading ||
            !panchayatsResponse?.available ||
            panchayatsInBlock.length === 0
          }
          value={selectedPanchayat?.id ?? 'ALL'}
          onChange={(e) => {
            const id = e.target.value;
            if (id === 'ALL') {
              onSelectPanchayat(null);
            } else {
              const found = panchayatsInBlock.find((p) => p.id === id);
              if (found) onSelectPanchayat(found);
            }
          }}
          title={
            !hasDistrict
              ? 'Select a district first'
              : panchayatsLoading
                ? 'Loading Gram Panchayats...'
                : !panchayatsResponse?.available
                  ? (panchayatsResponse?.message ?? 'Gram Panchayat data unavailable')
                  : panchayatsResponse?.isRecordOnly
                    ? 'Panchayat record available — verified GIS boundary unavailable.'
                    : `Select from ${panchayatsInBlock.length} Gram Panchayats`
          }
          className="h-8 max-w-[240px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <option value="ALL">
            {!hasDistrict
              ? 'Select a district first'
              : panchayatsLoading
                ? 'Loading Gram Panchayats...'
                : !panchayatsResponse?.available
                  ? 'GPs unavailable'
                  : selectedBlock !== 'ALL'
                    ? `All in ${selectedBlock} (${panchayatsInBlock.length})`
                    : `All Gram Panchayats (${panchayatsInBlock.length})`}
          </option>
          {filteredPanchayats.map((p) => {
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

      {/* Cascading Village Selector */}
      <select
        aria-label="Village selector"
        disabled={
          !hasDistrict ||
          Boolean(villagesLoading) ||
          !villagesResponse?.available ||
          villages.length === 0
        }
        value={selectedVillageCode}
        onChange={(e) => onSelectVillage(e.target.value)}
        className="h-8 max-w-[220px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-inset)] px-2.5 text-xs text-slate-200 outline-none focus:border-teal-500/60 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <option value="ALL">
          {!hasDistrict
            ? 'Villages (select block/GP)'
            : villagesLoading
              ? 'Loading villages...'
              : !villagesResponse?.available
                ? 'No villages for selection'
                : `All Villages (${villagesResponse.total || villages.length})`}
        </option>
        {villages.map((v) => (
          <option key={v.code} value={v.code}>
            {v.name}
          </option>
        ))}
      </select>

      {hasDistrict &&
        !panchayatsLoading &&
        panchayatsResponse &&
        panchayatsResponse.isRecordOnly && (
          <span
            role="status"
            className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            Panchayat record available — verified GIS boundary unavailable.
          </span>
        )}

      {hasDistrict &&
        selectedBlock !== 'ALL' &&
        !panchayatsLoading &&
        panchayatsResponse &&
        !panchayatsResponse.available && (
          <span
            role="status"
            className="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300"
          >
            {panchayatsResponse.message ?? 'Gram Panchayat boundaries unavailable for this region.'}
          </span>
        )}
    </>
  );
};
