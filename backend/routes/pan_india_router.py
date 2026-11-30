"""Pan-India GIS FastAPI Router mounted prior to geo_router in backend.main."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from backend.routes.pan_india_gis import (
    BOUNDARIES_INDIA_DIR,
    _build_enriched_states,
    _get_public_state_lookup,
    get_blocks_or_subdistricts,
    get_pan_india_coverage,
    get_panchayats_layer,
    get_villages_layer,
    load_shard_json,
    resolve_lgd_state_code,
    search_geo_entities,
)
from backend.routes import geo as legacy_geo

pan_india_router = APIRouter(tags=["Pan-India GIS"])


@pan_india_router.get("/states")
def list_states_pan_india():
    cov = get_pan_india_coverage()
    rows = {str(s["stateCode"]): s for s in cov.get("states", [])}
    lk = _get_public_state_lookup()
    # Keep existing public stateId ordering/ids while enriching real Pan-India coverage flags
    out = []
    for pub_id, info in sorted(
        {v["publicId"]: v for v in lk["by_lgd"].values()}.items(),
        key=lambda kv: kv[1]["name"],
    ):
        cov_s = rows.get(info["lgdStateCode"], {})
        out.append(
            {
                "stateId": pub_id,
                "stateCode": info["lgdStateCode"],
                "slug": info["slug"],
                "name": info["name"],
                "type": info["type"],
                "districtCount": cov_s.get("districts", {}).get("validPolygons", 0) or 0,
                "blockCount": cov_s.get("blocks", {}).get("validPolygons", 0) or 0,
                "subdistrictCount": cov_s.get("subdistricts", {}).get("validPolygons", 0) or 0,
                "panchayatCount": cov_s.get("panchayats", {}).get("validPolygons", 0) or 0,
                "villageCount": cov_s.get("villages", {}).get("validPolygons", 0) or 0,
                "hasBlockData": (cov_s.get("blocks", {}).get("validPolygons", 0) or 0) > 0,
                "hasSubdistrictData": (cov_s.get("subdistricts", {}).get("validPolygons", 0) or 0) > 0,
                "hasPanchayatData": (cov_s.get("panchayats", {}).get("validPolygons", 0) or 0) > 0,
                "hasVillageData": (cov_s.get("villages", {}).get("validPolygons", 0) or 0) > 0,
                "validationStatus": cov_s.get("validationStatus", "Partial Coverage"),
            }
        )
    return {"count": len(out), "states": out}


@pan_india_router.get("/geo/states")
def get_geo_states():
    return _build_enriched_states()


@pan_india_router.get("/geo/districts")
def get_geo_districts(
    state: str | None = Query(default=None),
    state_id: str | None = Query(default=None),
    state_code: str | None = Query(default=None),
):
    lgd_sc, pub_entry = resolve_lgd_state_code(state_id=state_id or state_code, state=state)
    eff_state_id = pub_entry["publicId"] if pub_entry else (state_id or state_code)
    eff_state = pub_entry["slug"] if pub_entry else state
    resp = legacy_geo.get_state_districts(state=eff_state, state_id=eff_state_id)
    if isinstance(resp, dict):
        for feat in resp.get("features", []):
            props = feat.setdefault("properties", {})
            props["lgdStateCode"] = lgd_sc
    return resp


@pan_india_router.get("/districts")
def list_districts_pan_india(
    state_id: str | None = Query(default=None),
    state_code: str | None = Query(default=None),
    state: str | None = Query(default=None),
):
    lgd_sc, pub_entry = resolve_lgd_state_code(state_id=state_id or state_code, state=state)
    eff_state_id = pub_entry["publicId"] if pub_entry else (state_id or state_code)
    eff_state = pub_entry["slug"] if pub_entry else state
    resp = legacy_geo.list_districts(state_id=eff_state_id, state=eff_state)
    cov = get_pan_india_coverage()
    st_cov = next((s for s in cov.get("states", []) if str(s["stateCode"]) == str(lgd_sc)), None)
    has_blk = (st_cov or {}).get("blocks", {}).get("validPolygons", 0) > 0 if st_cov else True
    for d in resp.get("districts", []):
        d["hasBlockData"] = bool(has_blk)
        d["lgdStateCode"] = lgd_sc
    return resp


@pan_india_router.get("/blocks")
@pan_india_router.get("/geo/blocks")
def get_blocks_pan_india(
    district_id: str | None = Query(default=None),
    district_code: str | None = Query(default=None),
    district: str | None = Query(default=None),
    state_id: str | None = Query(default=None),
    state_code: str | None = Query(default=None),
    state: str | None = Query(default=None),
):
    if not (district_id or district_code or district):
        raise HTTPException(status_code=400, detail="Provide district_code, district_id, or district")
    return get_blocks_or_subdistricts(
        layer="blocks",
        district_uid=district_id,
        district_code=district_code,
        district_name=district,
        state_id=state_id or state_code,
        state=state,
    )


@pan_india_router.get("/subdistricts")
@pan_india_router.get("/geo/subdistricts")
def get_subdistricts_pan_india(
    district_id: str | None = Query(default=None),
    district_code: str | None = Query(default=None),
    district: str | None = Query(default=None),
    state_id: str | None = Query(default=None),
    state_code: str | None = Query(default=None),
    state: str | None = Query(default=None),
):
    if not (district_id or district_code or district):
        raise HTTPException(status_code=400, detail="Provide district_code, district_id, or district")
    return get_blocks_or_subdistricts(
        layer="subdistricts",
        district_uid=district_id,
        district_code=district_code,
        district_name=district,
        state_id=state_id or state_code,
        state=state,
    )


@pan_india_router.get("/panchayats")
@pan_india_router.get("/geo/panchayats")
def get_panchayats_pan_india(
    block_id: str | None = Query(default=None),
    block_code: str | None = Query(default=None),
    block: str | None = Query(default=None),
    district_id: str | None = Query(default=None),
    district_code: str | None = Query(default=None),
    district: str | None = Query(default=None),
    state_id: str | None = Query(default=None),
    state_code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=2000, ge=1, le=5000),
):
    return get_panchayats_layer(
        block_code=block_code or block_id,
        block_name=block,
        district_uid=district_id,
        district_code=district_code,
        district_name=district,
        state_id=state_id or state_code,
        state=state,
        page=page,
        limit=limit,
    )


@pan_india_router.get("/villages")
@pan_india_router.get("/geo/villages")
def get_villages_pan_india(
    parent_code: str | None = Query(default=None),
    block_code: str | None = Query(default=None),
    district_id: str | None = Query(default=None),
    district_code: str | None = Query(default=None),
    district: str | None = Query(default=None),
    state_id: str | None = Query(default=None),
    state_code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=400, ge=1, le=2000),
):
    return get_villages_layer(
        parent_code=parent_code,
        block_code=block_code,
        district_uid=district_id,
        district_code=district_code,
        district_name=district,
        state_id=state_id or state_code,
        state=state,
        page=page,
        limit=limit,
    )


@pan_india_router.get("/coverage")
@pan_india_router.get("/geo/coverage")
def get_coverage_pan_india():
    return get_pan_india_coverage()


@pan_india_router.get("/geo/boundaries")
def get_boundaries_generic(
    level: str = Query(..., description="states | districts | blocks | subdistricts | panchayats | villages"),
    code: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=2000, ge=1, le=5000),
):
    lvl = level.strip().lower()
    if lvl in ("state", "states"):
        return _build_enriched_states()
    if lvl in ("district", "districts"):
        if code:
            return get_geo_districts(state_code=code)
        gj = load_shard_json(f"{BOUNDARIES_INDIA_DIR}/districts.geojson") or {"type": "FeatureCollection", "features": []}
        return gj
    if lvl in ("block", "blocks"):
        if not code:
            raise HTTPException(status_code=400, detail="code (district_code) required for block boundaries")
        return get_blocks_or_subdistricts("blocks", district_code=code)
    if lvl in ("subdistrict", "subdistricts"):
        if not code:
            raise HTTPException(status_code=400, detail="code (district_code) required for subdistrict boundaries")
        return get_blocks_or_subdistricts("subdistricts", district_code=code)
    if lvl in ("panchayat", "panchayats", "gp"):
        return get_panchayats_layer(block_code=code, page=page, limit=limit)
    if lvl in ("village", "villages"):
        return get_villages_layer(parent_code=code, page=page, limit=limit)
    raise HTTPException(status_code=400, detail=f"Unsupported boundary level: {level}")


@pan_india_router.get("/geo/search")
def search_pan_india(
    q: str = Query(..., min_length=2),
    limit: int = Query(default=20, ge=1, le=50),
):
    results = search_geo_entities(q, limit=limit)
    return {"query": q, "count": len(results), "results": results}
