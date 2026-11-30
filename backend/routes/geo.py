import json
import os
from functools import lru_cache
from typing import Any
import numpy as np
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sklearn.cluster import DBSCAN, KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    adjusted_rand_score,
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.mixture import GaussianMixture
from sklearn.preprocessing import StandardScaler

router = APIRouter(tags=["Geospatial & Climate"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA_DIR = os.path.join(BASE_DIR, "public", "data")
STATES_GEOJSON_PATH = os.path.join(DATA_DIR, "india_states.geojson")
DISTRICTS_DIR = os.path.join(DATA_DIR, "districts")
YEARS_DIR = os.path.join(DATA_DIR, "years")
PANCHAYATS_GEOJSON_PATH = os.path.join(DATA_DIR, "panchayats.geojson")
NATIONAL_CLIMATE_PATH = os.path.join(BASE_DIR, "src", "data", "nationalClimate.json")
ANALYTICS_CLIMATE_PATH = os.path.join(BASE_DIR, "src", "data", "climateAnalytics.json")
ERA5_KERALA_CACHE_PATH = os.path.join(BASE_DIR, "scripts", "_era5_cache.json")


@lru_cache(maxsize=64)
def _load_json_cached(path: str) -> Any:
    if not os.path.exists(path):
        raise FileNotFoundError(f"Dataset file not found: {os.path.basename(path)}")
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _slugify(name: str) -> str:
    s = name.strip().lower().replace("&", "and")
    if "dadra" in s:
        return "dnh-and-dd"
    return "-".join(s.split())


def _make_block_id(dt_code: str, block_name: str) -> str:
    return f"BLK::{dt_code}::{_slugify(block_name)}"


@lru_cache(maxsize=1)
def _get_admin_index() -> dict[str, Any]:
    states_gj = _load_json_cached(STATES_GEOJSON_PATH)
    panch_gj = _load_json_cached(PANCHAYATS_GEOJSON_PATH)

    # Index Kerala blocks & panchayats by district name (exact 14-district match verified)
    blocks_by_dist_name: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for feat in panch_gj.get("features", []):
        props = feat.get("properties", {})
        d_name = str(props.get("district", "")).strip()
        b_name = str(props.get("block", "")).strip()
        if not d_name or not b_name:
            continue
        blocks_by_dist_name.setdefault(d_name, {}).setdefault(b_name, []).append(feat)

    states_list: list[dict[str, Any]] = []
    state_by_id: dict[str, dict[str, Any]] = {}
    state_by_name_lower: dict[str, dict[str, Any]] = {}
    state_by_slug: dict[str, dict[str, Any]] = {}

    district_by_id: dict[str, dict[str, Any]] = {}
    blocks_by_district_key: dict[str, dict[str, Any]] = {}
    block_lookup: dict[str, dict[str, Any]] = {}

    for sf in states_gj.get("features", []):
        sp = sf.get("properties", {})
        st_id = str(sp.get("id", "")).strip()
        st_slug = str(sp.get("slug", "")).strip() or _slugify(str(sp.get("name", "")))
        st_name = str(sp.get("name", "")).strip()

        dist_path = os.path.join(DISTRICTS_DIR, f"{st_slug}.geojson")
        dist_gj = _load_json_cached(dist_path) if os.path.exists(dist_path) else {"features": []}
        dist_features = dist_gj.get("features", [])

        has_blocks_in_state = False
        for df in dist_features:
            dp = df.get("properties", {})
            uid = str(dp.get("uid", "")).strip()
            dt_code = str(dp.get("dtCode", "")).strip()
            d_name = str(dp.get("name", "")).strip()

            dist_meta = {
                "uid": uid,
                "dtCode": dt_code,
                "districtId": uid,
                "name": d_name,
                "state": st_name,
                "stateId": st_id,
                "stateSlug": st_slug,
                "areaKm2": dp.get("areaKm2"),
                "lat": dp.get("lat"),
                "lon": dp.get("lon"),
                "gridKey": dp.get("gridKey"),
            }
            district_by_id[uid] = dist_meta
            if st_id and dt_code:
                district_by_id[f"{st_id}::{dt_code}"] = dist_meta
            if st_name and d_name:
                district_by_id[f"{st_name.lower()}::{d_name.lower()}"] = dist_meta
            if dt_code and dt_code not in district_by_id:
                district_by_id[dt_code] = dist_meta
            if d_name and d_name.lower() not in district_by_id:
                district_by_id[d_name.lower()] = dist_meta

            # Map Kerala block & panchayat hierarchy onto this district
            dist_blocks = blocks_by_dist_name.get(d_name) if st_name.lower() == "kerala" else None
            if dist_blocks:
                has_blocks_in_state = True
                block_entries = []
                for b_name in sorted(dist_blocks.keys()):
                    b_feats = dist_blocks[b_name]
                    b_id = _make_block_id(dt_code or uid, b_name)
                    b_entry = {
                        "blockId": b_id,
                        "name": b_name,
                        "districtId": uid,
                        "dtCode": dt_code,
                        "districtName": d_name,
                        "stateId": st_id,
                        "stateName": st_name,
                        "panchayatCount": len(b_feats),
                    }
                    block_entries.append(b_entry)
                    block_lookup[b_id] = {**b_entry, "features": b_feats}
                    block_lookup[f"{d_name.lower()}::{b_name.lower()}"] = block_lookup[b_id]
                    block_lookup[b_name.lower()] = block_lookup[b_id]

                payload = {
                    "available": True,
                    "districtId": uid,
                    "dtCode": dt_code,
                    "districtName": d_name,
                    "stateId": st_id,
                    "stateName": st_name,
                    "count": len(block_entries),
                    "blocks": block_entries,
                    "message": None,
                }
                for k in {uid, f"{st_id}::{dt_code}", f"{st_name.lower()}::{d_name.lower()}"}:
                    if k:
                        blocks_by_district_key[k] = payload
                if dt_code and dt_code not in blocks_by_district_key:
                    blocks_by_district_key[dt_code] = payload

        st_entry = {
            "stateId": st_id,
            "slug": st_slug,
            "name": st_name,
            "type": sp.get("type", "State"),
            "districtCount": len(dist_features),
            "hasBlockData": has_blocks_in_state,
            "hasPanchayatData": has_blocks_in_state,
        }
        states_list.append(st_entry)
        if st_id:
            state_by_id[st_id] = st_entry
        if st_name:
            state_by_name_lower[st_name.lower()] = st_entry
        if st_slug:
            state_by_slug[st_slug] = st_entry

    states_list.sort(key=lambda s: s["name"])
    return {
        "states": states_list,
        "state_by_id": state_by_id,
        "state_by_name_lower": state_by_name_lower,
        "state_by_slug": state_by_slug,
        "district_by_id": district_by_id,
        "blocks_by_district_key": blocks_by_district_key,
        "block_lookup": block_lookup,
        "total_districts": sum(s["districtCount"] for s in states_list),
        "districts_with_blocks": len({v["dtCode"] for v in blocks_by_district_key.values()}),
        "total_blocks": len({v["blockId"] for v in block_lookup.values() if "blockId" in v}),
        "total_panchayats": len(panch_gj.get("features", [])),
    }


def _resolve_state(state_id: str | None, state: str | None) -> dict[str, Any]:
    idx = _get_admin_index()
    if state_id:
        match = idx["state_by_id"].get(state_id.strip())
        if match:
            return match
    if state:
        s_clean = state.strip()
        match = (
            idx["state_by_id"].get(s_clean)
            or idx["state_by_name_lower"].get(s_clean.lower())
            or idx["state_by_slug"].get(_slugify(s_clean))
        )
        if match:
            return match
    raise HTTPException(
        status_code=404,
        detail=f"State not found for state_id='{state_id}', state='{state}'.",
    )


@router.get("/health")
def health():
    idx = _get_admin_index()
    return {
        "status": "ok",
        "service": "MicroClimate AI FastAPI Backend",
        "datasets": {
            "india_states_geojson": os.path.exists(STATES_GEOJSON_PATH),
            "states_count": len(idx["states"]),
            "state_district_files": len(os.listdir(DISTRICTS_DIR)) if os.path.exists(DISTRICTS_DIR) else 0,
            "districts_count": idx["total_districts"],
            "districts_with_block_coverage": idx["districts_with_blocks"],
            "blocks_with_panchayat_coverage": idx["total_blocks"],
            "kerala_panchayats_count": idx["total_panchayats"],
            "yearly_climate_files": len(os.listdir(YEARS_DIR)) if os.path.exists(YEARS_DIR) else 0,
            "kerala_panchayats_geojson": os.path.exists(PANCHAYATS_GEOJSON_PATH),
        },
    }


@router.get("/states")
def list_states():
    idx = _get_admin_index()
    return {"count": len(idx["states"]), "states": idx["states"]}


@router.get("/coverage")
@router.get("/geo/coverage")
def get_geographical_coverage():
    idx = _get_admin_index()
    covered_states = [s for s in idx["states"] if s["hasBlockData"]]
    pending_states = [s for s in idx["states"] if not s["hasBlockData"]]
    pending_district_count = sum(s["districtCount"] for s in pending_states)
    return {
        "tiers": {
            "national": {
                "available": True,
                "covered": len(idx["states"]),
                "total": len(idx["states"]),
                "label": f"{len(idx['states'])} / {len(idx['states'])} States & UTs",
            },
            "district": {
                "available": True,
                "covered": idx["total_districts"],
                "total": idx["total_districts"],
                "label": f"{idx['total_districts']} / {idx['total_districts']} Districts",
            },
            "block": {
                "available": True,
                "partial": True,
                "coveredDistricts": idx["districts_with_blocks"],
                "totalDistricts": idx["total_districts"],
                "totalBlocks": idx["total_blocks"],
                "coveredStates": [s["name"] for s in covered_states],
                "label": f"{idx['districts_with_blocks']} / {idx['total_districts']} Districts ({idx['total_blocks']} Blocks)",
            },
            "panchayat": {
                "available": True,
                "partial": True,
                "coveredBlocks": idx["total_blocks"],
                "totalPanchayats": idx["total_panchayats"],
                "coveredStates": [s["name"] for s in covered_states],
                "label": f"{idx['total_blocks']} Blocks ({idx['total_panchayats']} Panchayats)",
            },
        },
        "coveredStates": covered_states,
        "statesNeedingSubDistrictData": pending_states,
        "pendingStatesCount": len(pending_states),
        "pendingDistrictsCount": pending_district_count,
    }


@router.get("/geo/states")
def get_india_states():
    try:
        data = _load_json_cached(STATES_GEOJSON_PATH)
        if data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
            raise ValueError("Invalid GeoJSON FeatureCollection structure in india_states.geojson")
        return JSONResponse(content=data, media_type="application/geo+json")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load state boundaries: {exc}") from exc


@router.get("/districts")
def list_districts(
    state_id: str | None = Query(None, description="State administrative code (e.g. 37, 32)"),
    state: str | None = Query(None, description="State name or slug"),
):
    if not state_id and not state:
        raise HTTPException(status_code=400, detail="Provide state_id or state parameter.")
    st_meta = _resolve_state(state_id, state)
    slug = st_meta["slug"]
    path = os.path.join(DISTRICTS_DIR, f"{slug}.geojson")
    data = _load_json_cached(path)
    idx = _get_admin_index()
    items = []
    for f in data.get("features", []):
        p = f.get("properties", {})
        uid = str(p.get("uid", ""))
        dt_code = str(p.get("dtCode", ""))
        items.append({
            "uid": uid,
            "districtId": dt_code or uid,
            "dtCode": dt_code,
            "name": p.get("name"),
            "state": p.get("state"),
            "stateId": st_meta["stateId"],
            "stateCode": p.get("stateCode"),
            "areaKm2": p.get("areaKm2"),
            "lat": p.get("lat"),
            "lon": p.get("lon"),
            "gridKey": p.get("gridKey"),
            "hasBlockData": uid in idx["blocks_by_district_key"] or dt_code in idx["blocks_by_district_key"],
        })
    items.sort(key=lambda d: str(d.get("name", "")))
    return {
        "stateId": st_meta["stateId"],
        "stateSlug": slug,
        "stateName": st_meta["name"],
        "count": len(items),
        "districts": items,
    }


@router.get("/geo/districts")
def get_state_districts(
    state: str | None = Query(None, description="Indian State or UT name or slug"),
    state_id: str | None = Query(None, description="State administrative ID (e.g. 37 for Andhra Pradesh)"),
):
    if not state and not state_id:
        raise HTTPException(status_code=400, detail="Provide state or state_id query parameter.")
    st_meta = _resolve_state(state_id, state)
    slug = st_meta["slug"]
    path = os.path.join(DISTRICTS_DIR, f"{slug}.geojson")
    try:
        data = _load_json_cached(path)
        if data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
            raise ValueError(f"Invalid GeoJSON FeatureCollection in {slug}.geojson")
        return JSONResponse(content=data, media_type="application/geo+json")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=f"District boundaries not found for state '{st_meta['name']}' ({slug})") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load district boundaries: {exc}") from exc


@router.get("/blocks")
@router.get("/geo/blocks")
def get_blocks_by_district(
    district_id: str | None = Query(None, description="District UID (e.g. 32::596::6 or 37::520::24) or administrative dtCode"),
    district: str | None = Query(None, description="District name"),
    state_id: str | None = Query(None, description="Optional State administrative code"),
    state: str | None = Query(None, description="Optional state name"),
):
    if not district_id and not district:
        raise HTTPException(status_code=400, detail="Provide district_id or district parameter.")

    idx = _get_admin_index()
    lookup_keys = []
    if district_id:
        d_clean = district_id.strip()
        if state_id and "::" not in d_clean:
            lookup_keys.append(f"{state_id.strip()}::{d_clean}")
        lookup_keys.append(d_clean)
    if state and district:
        lookup_keys.append(f"{state.strip().lower()}::{district.strip().lower()}")
    if district:
        lookup_keys.append(district.strip().lower())

    for k in lookup_keys:
        if k in idx["blocks_by_district_key"]:
            cand = idx["blocks_by_district_key"][k]
            if state and cand.get("stateName", "").lower() != state.strip().lower():
                continue
            return cand

    # Resolve district metadata unambiguously using uid or (state, district)
    d_meta = None
    for k in lookup_keys:
        if k in idx["district_by_id"]:
            cand = idx["district_by_id"][k]
            if state and cand.get("state", "").lower() != state.strip().lower():
                continue
            d_meta = cand
            break

    return {
        "available": False,
        "districtId": d_meta["uid"] if d_meta else (district_id or ""),
        "dtCode": d_meta["dtCode"] if d_meta else (district_id or ""),
        "districtName": d_meta["name"] if d_meta else (district or "Selected District"),
        "stateId": d_meta["stateId"] if d_meta else None,
        "stateName": d_meta["state"] if d_meta else state,
        "count": 0,
        "blocks": [],
        "message": "Block-level data is not yet available for this district.",
    }


@router.get("/panchayats")
@router.get("/geo/panchayats")
def get_panchayats(
    block_id: str | None = Query(None, description="Block administrative ID (e.g. BLK::596::adimali-block-panchayat)"),
    state: str | None = Query("Kerala", description="State name"),
    district: str | None = Query(None),
    district_id: str | None = Query(None),
    block: str | None = Query(None),
):
    idx = _get_admin_index()

    # Priority 1: Lookup by explicit block_id or district+block
    if block_id:
        b_entry = idx["block_lookup"].get(block_id.strip()) or idx["block_lookup"].get(block_id.strip().lower())
        if b_entry:
            feats = b_entry["features"]
            return JSONResponse(
                content={
                    "type": "FeatureCollection",
                    "available": True,
                    "blockId": b_entry["blockId"],
                    "blockName": b_entry["name"],
                    "districtName": b_entry["districtName"],
                    "dtCode": b_entry["dtCode"],
                    "count": len(feats),
                    "panchayats": [f.get("properties", {}) for f in feats],
                    "features": feats,
                    "message": None,
                },
                media_type="application/geo+json",
            )
        return JSONResponse(
            content={
                "type": "FeatureCollection",
                "available": False,
                "blockId": block_id,
                "count": 0,
                "panchayats": [],
                "features": [],
                "message": "Panchayat-level data is not yet available for this block.",
            },
            media_type="application/json",
        )

    if state and state.strip().lower() != "kerala":
        return JSONResponse(
            content={
                "type": "FeatureCollection",
                "available": False,
                "count": 0,
                "panchayats": [],
                "features": [],
                "message": f"Panchayat-level boundaries are currently available only for Kerala (14 districts, 152 blocks, 941 Grama Panchayats), not for {state}.",
            },
            media_type="application/json",
        )

    try:
        data = _load_json_cached(PANCHAYATS_GEOJSON_PATH)
        features = data.get("features", [])
        target_dist = district
        if not target_dist and district_id and district_id in idx["district_by_id"]:
            target_dist = idx["district_by_id"][district_id]["name"]

        if target_dist and target_dist != "ALL":
            features = [f for f in features if f.get("properties", {}).get("district") == target_dist]
        if block and block != "ALL":
            features = [f for f in features if f.get("properties", {}).get("block") == block]
        return JSONResponse(
            content={
                "type": "FeatureCollection",
                "available": len(features) > 0,
                "count": len(features),
                "metadata": data.get("metadata", {}),
                "panchayats": [f.get("properties", {}) for f in features],
                "features": features,
                "message": None if features else "No panchayat records matched the requested district/block filter.",
            },
            media_type="application/geo+json",
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load panchayat boundaries: {exc}") from exc


@router.get("/climate/year/{year}")
def get_climate_by_year(year: str):
    if year in ("baseline", "2020-2025", "baseline_2020_2025"):
        path = os.path.join(YEARS_DIR, "climate_baseline.json")
    else:
        try:
            yr_int = int(year)
            if yr_int < 2020 or yr_int > 2035:
                raise HTTPException(status_code=400, detail="Supported years are 2020 through 2035 or 'baseline'.")
            path = os.path.join(YEARS_DIR, f"climate_{yr_int}.json")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid year format.")
    try:
        return _load_json_cached(path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=f"Climate dataset for year {year} not found.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load climate year {year}: {exc}") from exc


@router.get("/climate/metrics")
def get_climate_metrics(
    year: int = Query(2025, ge=2020, le=2035),
    level: str = Query("india", description="india | state | district | block | panchayat"),
    state_id: str | None = Query(None),
    state: str | None = Query(None),
    district_id: str | None = Query(None),
    block_id: str | None = Query(None),
    panchayat_id: str | None = Query(None),
):
    path = os.path.join(YEARS_DIR, "climate_baseline.json") if str(year) in ("baseline", "2020-2025") else os.path.join(YEARS_DIR, f"climate_{year}.json")
    yr_data = _load_json_cached(path)
    idx = _get_admin_index()
    lvl = level.strip().lower()

    if lvl == "india":
        return {
            "level": "india",
            "year": year,
            "dataMode": yr_data["dataMode"],
            "sourceLabel": yr_data["sourceLabel"],
            "kpis": yr_data["kpis"],
        }

    if lvl == "state":
        st_meta = _resolve_state(state_id, state)
        st_sum = yr_data.get("states", {}).get(st_meta["name"])
        if not st_sum:
            return {"level": "state", "year": year, "available": False, "state": st_meta, "message": "Climate summary unavailable."}
        return {"level": "state", "year": year, "available": True, "state": st_meta, "metrics": st_sum}

    if lvl == "district":
        if not district_id:
            raise HTTPException(status_code=400, detail="district_id is required when level=district.")
        d_rec = yr_data.get("districts", {}).get(district_id)
        if not d_rec:
            for rec in yr_data.get("districts", {}).values():
                if rec.get("dtCode") == district_id or rec.get("uid") == district_id:
                    d_rec = rec
                    break
        if not d_rec:
            raise HTTPException(status_code=404, detail=f"District '{district_id}' not found.")
        return {"level": "district", "year": year, "available": d_rec.get("available", False), "metrics": d_rec}

    if lvl == "block":
        if not block_id or block_id not in idx["block_lookup"]:
            return {"level": "block", "year": year, "available": False, "message": "Block-level data is not yet available for this district."}
        b_entry = idx["block_lookup"][block_id]
        props_list = [f["properties"] for f in b_entry["features"]]
        n = len(props_list)
        return {
            "level": "block",
            "year": 2025,
            "available": True,
            "block": {k: v for k, v in b_entry.items() if k != "features"},
            "metrics": {
                "panchayatCount": n,
                "annualRainfallMm": round(sum(p["annualRainfallMm"] for p in props_list) / n, 1),
                "meanTempC": round(sum(p["meanTempC"] for p in props_list) / n, 2),
                "meanHumidityPct": round(sum(p["meanHumidityPct"] for p in props_list) / n, 1),
            },
        }

    if lvl == "panchayat":
        if not panchayat_id:
            raise HTTPException(status_code=400, detail="panchayat_id is required when level=panchayat.")
        panch_gj = _load_json_cached(PANCHAYATS_GEOJSON_PATH)
        for f in panch_gj.get("features", []):
            if f.get("properties", {}).get("id") == panchayat_id:
                return {"level": "panchayat", "year": 2025, "available": True, "metrics": f["properties"]}
        raise HTTPException(status_code=404, detail=f"Panchayat '{panchayat_id}' not found.")

    raise HTTPException(status_code=400, detail=f"Unsupported level '{level}'.")


@router.get("/climate/national")
def get_national_climate():
    try:
        return _load_json_cached(NATIONAL_CLIMATE_PATH)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load national climate summary: {exc}") from exc


FEATURE_ORDER = [
    "annual_rain",
    "sw_monsoon",
    "ne_monsoon",
    "dry_rain",
    "mean_temp",
    "temp_range",
    "mean_rh",
    "p95_wind",
]

PALETTE_COLORS = ["#2DD4BF", "#38BDF8", "#818CF8", "#F59E0B", "#FB7185", "#34D399"]


class ClusteringTrainRequest(BaseModel):
    scope: str = Field("national", description="national | kerala")
    year: int = Field(2025, ge=2020, le=2027)
    algorithm: str = Field("kmeans", description="kmeans | dbscan | gmm")
    n_clusters: int = Field(6, ge=2, le=8)
    eps: float = Field(0.85, ge=0.2, le=3.0)
    features: list[str] = Field(default_factory=lambda: list(FEATURE_ORDER))


@lru_cache(maxsize=1)
def _load_kerala_wind_map() -> dict[str, float]:
    wind_map: dict[str, float] = {}
    if os.path.exists(ERA5_KERALA_CACHE_PATH):
        try:
            cache = _load_json_cached(ERA5_KERALA_CACHE_PATH)
            for k_str, daily in cache.items():
                vals = [float(v) for v in daily.get("wind_speed_10m_max", []) if v is not None]
                if vals:
                    wind_map[k_str] = float(np.percentile(vals, 95))
        except Exception:
            pass
    return wind_map


def _build_feature_matrix(scope: str, year: int) -> tuple[list[dict[str, Any]], np.ndarray, dict[int, str], dict[int, str]]:
    if scope.lower() == "kerala":
        panch_gj = _load_json_cached(PANCHAYATS_GEOJSON_PATH)
        wind_map = _load_kerala_wind_map()
        ana = _load_json_cached(ANALYTICS_CLIMATE_PATH) if os.path.exists(ANALYTICS_CLIMATE_PATH) else {}
        cluster_wind_fallback = {
            c["id"]: float(c.get("avgWindP95Kmh", 21.0)) for c in ana.get("clusters", [])
        }
        items: list[dict[str, Any]] = []
        rows: list[list[float]] = []
        for f in panch_gj.get("features", []):
            p = f.get("properties", {})
            mr = p.get("monthlyRain") or []
            mt = p.get("monthlyTmean") or []
            dry_r = float(sum(float(x) for x in mr[:5] if x is not None)) if mr else float(p.get("annualRainfallMm", 0)) - float(p.get("swMonsoonMm", 0)) - float(p.get("neMonsoonMm", 0))
            t_valid = [float(x) for x in mt if x is not None]
            t_range = float(max(t_valid) - min(t_valid)) if len(t_valid) >= 2 else float(p.get("maxTempC", 30) - p.get("minTempC", 20))
            lat_r = round(round(float(p.get("lat", 10.0)) / 0.28) * 0.28, 4)
            lon_r = round(round(float(p.get("lon", 76.0)) / 0.28) * 0.28, 4)
            w95 = wind_map.get(f"{lat_r},{lon_r}") or cluster_wind_fallback.get(int(p.get("clusterId", 0)), 21.0)
            rows.append([
                float(p.get("annualRainfallMm", 0.0)),
                float(p.get("swMonsoonMm", 0.0)),
                float(p.get("neMonsoonMm", 0.0)),
                dry_r,
                float(p.get("meanTempC", 0.0)),
                t_range,
                float(p.get("meanHumidityPct", 0.0)),
                w95,
            ])
            items.append({
                "id": p.get("id"),
                "name": p.get("name"),
                "district": p.get("district"),
                "state": "Kerala",
                "block": p.get("block"),
                "clusterId": p.get("clusterId"),
                "annualRainfallMm": p.get("annualRainfallMm"),
                "swMonsoonMm": p.get("swMonsoonMm"),
                "neMonsoonMm": p.get("neMonsoonMm"),
                "meanTempC": p.get("meanTempC"),
                "meanHumidityPct": p.get("meanHumidityPct"),
                "windSpeedKmh": round(w95, 1),
            })
        names_map = {c["id"]: c["name"] for c in ana.get("clusters", [])}
        desc_map = {c["id"]: c.get("description", "") for c in ana.get("clusters", [])}
        return items, np.array(rows, dtype=float), names_map, desc_map

    path = os.path.join(YEARS_DIR, "climate_baseline.json") if str(year) in ("baseline", "2020-2025") else os.path.join(YEARS_DIR, f"climate_{year}.json")
    yr_data = _load_json_cached(path)
    items = []
    rows = []
    for rec in yr_data.get("districts", {}).values():
        if not rec.get("available"):
            continue
        w_val = float(rec.get("windSpeedMeanKmh") or 12.0)
        rows.append([
            float(rec.get("annualRainfallMm") or 0.0),
            float(rec.get("swMonsoonMm") or 0.0),
            float(rec.get("neMonsoonMm") or 0.0),
            float(rec.get("dryRainMm") or 0.0),
            float(rec.get("meanTempC") or 0.0),
            float(rec.get("tempRangeC") or 0.0),
            float(rec.get("meanHumidityPct") or 65.0),
            w_val,
        ])
        items.append({
            "id": rec.get("uid"),
            "name": rec.get("name"),
            "district": rec.get("name"),
            "state": rec.get("state"),
            "block": None,
            "clusterId": rec.get("clusterId"),
            "annualRainfallMm": rec.get("annualRainfallMm"),
            "swMonsoonMm": rec.get("swMonsoonMm"),
            "neMonsoonMm": rec.get("neMonsoonMm"),
            "meanTempC": rec.get("meanTempC"),
            "meanHumidityPct": rec.get("meanHumidityPct"),
            "windSpeedKmh": round(w_val, 1),
        })
    names_map = {c["id"]: c["name"] for c in yr_data.get("clusters", [])}
    desc_map = {c["id"]: c.get("description", "") for c in yr_data.get("clusters", [])}
    return items, np.array(rows, dtype=float), names_map, desc_map


def _describe_discovered_cluster(sub_full: np.ndarray, cid: int) -> tuple[str, str]:
    if cid == -1:
        return ("Outlier / Borderline Regime", "Meteorologically distinct outlier units flagged by DBSCAN density threshold.")
    m_rain = float(np.mean(sub_full[:, 0]))
    m_ne = float(np.mean(sub_full[:, 2]))
    m_temp = float(np.mean(sub_full[:, 4]))
    m_trange = float(np.mean(sub_full[:, 5]))
    m_rh = float(np.mean(sub_full[:, 6]))
    if m_temp < 16.0:
        return ("Himalayan Alpine & Montane", "Cold high-altitude regime with strong winter seasonality.")
    if m_rain > 2800 and m_temp >= 23.0:
        return ("Hyper-Humid Monsoon Belt", "Intense southwest monsoon accumulation and high relative humidity.")
    if m_rain > 2100:
        return ("Tropical Per-Humid Belt", "Very high monsoon rainfall with buffered thermal amplitude.")
    if m_rain < 1200 and (m_rh < 60 or m_trange > 17.0):
        return ("Semi-Arid & Dry Continental", "Lower precipitation paired with high seasonal thermal range.")
    if m_trange > 11.5:
        return ("Subtropical Monsoon Plains", "Distinct seasonal thermal contrast and concentrated monsoon rainfall.")
    if m_ne > 280:
        return ("Maritime & Bimodal Coastal", "Balanced thermal range with significant Northeast and Southwest monsoon capture.")
    return (f"Humid Tropical Regime {cid + 1}", "Warm tropical moisture regime identified by feature clustering.")


@router.post("/clustering/train")
def train_clustering(req: ClusteringTrainRequest):
    scope = req.scope.strip().lower()
    if scope not in {"national", "kerala"}:
        raise HTTPException(status_code=400, detail="scope must be 'national' or 'kerala'.")
    feat_indices = [FEATURE_ORDER.index(f) for f in req.features if f in FEATURE_ORDER]
    if len(feat_indices) < 2:
        raise HTTPException(status_code=400, detail="Select at least 2 valid meteorological features.")

    items, X_full, base_names, base_descs = _build_feature_matrix(scope, req.year)
    if len(items) < 10:
        raise HTTPException(status_code=400, detail="Insufficient records for clustering.")

    X_sub = X_full[:, feat_indices]
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X_sub)

    pca = PCA(n_components=2, random_state=42)
    X_pca = pca.fit_transform(X_scaled)

    alg = req.algorithm.strip().lower()
    if alg == "kmeans":
        model = KMeans(n_clusters=req.n_clusters, random_state=42, n_init=20)
        raw_labels = model.fit_predict(X_scaled)
    elif alg == "gmm":
        model = GaussianMixture(n_components=req.n_clusters, random_state=42, n_init=3)
        raw_labels = model.fit_predict(X_scaled)
    elif alg == "dbscan":
        model = DBSCAN(eps=req.eps, min_samples=6)
        raw_labels = model.fit_predict(X_scaled)
    else:
        raise HTTPException(status_code=400, detail="algorithm must be 'kmeans', 'dbscan', or 'gmm'.")

    # Canonical ordering by mean temperature ascending for reproducible cluster IDs
    non_noise = sorted({int(l) for l in raw_labels if l != -1})
    ordered_cids = sorted(non_noise, key=lambda c: float(np.mean(X_full[raw_labels == c, 4])))
    remap = {old: new for new, old in enumerate(ordered_cids)}
    labels = np.array([remap[int(l)] if l != -1 else -1 for l in raw_labels], dtype=int)

    valid_mask = labels != -1
    unique_valid = sorted({int(l) for l in labels if l != -1})
    if int(np.sum(valid_mask)) >= 10 and len(unique_valid) >= 2:
        sil = round(float(silhouette_score(X_scaled[valid_mask], labels[valid_mask])), 4)
        db = round(float(davies_bouldin_score(X_scaled[valid_mask], labels[valid_mask])), 4)
        ch = round(float(calinski_harabasz_score(X_scaled[valid_mask], labels[valid_mask])), 2)
    else:
        sil = db = ch = None

    # Build cluster profiles
    all_label_ids = unique_valid + ([-1] if np.any(labels == -1) else [])
    clusters = []
    used_names: set[str] = set()
    cluster_color_map: dict[int, str] = {}
    cluster_name_map: dict[int, str] = {}

    for cid in all_label_ids:
        mask = labels == cid
        sub = X_full[mask]
        cname, cdesc = _describe_discovered_cluster(sub, cid)
        if cid != -1 and cname in used_names:
            cname = f"{cname} ({cid + 1})"
        used_names.add(cname)
        col = "#64748B" if cid == -1 else PALETTE_COLORS[cid % len(PALETTE_COLORS)]
        cluster_color_map[cid] = col
        cluster_name_map[cid] = cname
        clusters.append({
            "id": cid,
            "name": cname,
            "description": cdesc,
            "color": col,
            "count": int(np.sum(mask)),
            "sharePct": round(float(np.sum(mask)) / len(items) * 100, 1),
            "avgRainfallMm": round(float(np.mean(sub[:, 0])), 1),
            "avgSwMonsoonMm": round(float(np.mean(sub[:, 1])), 1),
            "avgNeMonsoonMm": round(float(np.mean(sub[:, 2])), 1),
            "avgTempC": round(float(np.mean(sub[:, 4])), 2),
            "avgTempRangeC": round(float(np.mean(sub[:, 5])), 2),
            "avgHumidityPct": round(float(np.mean(sub[:, 6])), 1),
            "avgWindP95Kmh": round(float(np.mean(sub[:, 7])), 1),
        })

    # K-Sweep over current features & scope (K=3..6)
    k_sweep = []
    for k_val in [3, 4, 5, 6]:
        km = KMeans(n_clusters=k_val, random_state=42, n_init=15).fit(X_scaled)
        k_labels = km.labels_
        k_sweep.append({
            "k": k_val,
            "silhouette": round(float(silhouette_score(X_scaled, k_labels)), 4),
            "daviesBouldin": round(float(davies_bouldin_score(X_scaled, k_labels)), 4),
            "calinskiHarabasz": round(float(calinski_harabasz_score(X_scaled, k_labels)), 2),
            "inertia": round(float(km.inertia_), 2),
        })

    pca_points = []
    for idx_i, item in enumerate(items):
        cid = int(labels[idx_i])
        pca_points.append({
            "id": item["id"],
            "name": item["name"],
            "district": item["district"],
            "state": item["state"],
            "clusterId": cid,
            "clusterName": cluster_name_map[cid],
            "pc1": round(float(X_pca[idx_i, 0]), 3),
            "pc2": round(float(X_pca[idx_i, 1]), 3),
            "annualRainfallMm": item["annualRainfallMm"],
            "meanTempC": item["meanTempC"],
        })

    return {
        "scope": scope,
        "year": 2025 if scope == "kerala" else req.year,
        "algorithm": alg,
        "unitCount": len(items),
        "nClustersDiscovered": len(unique_valid),
        "noiseCount": int(np.sum(labels == -1)),
        "featuresUsed": [FEATURE_ORDER[i] for i in feat_indices],
        "pcaVarianceRatio": [round(float(v), 4) for v in pca.explained_variance_ratio_],
        "metrics": {
            "silhouetteScore": sil,
            "daviesBouldinIndex": db,
            "calinskiHarabaszScore": ch,
        },
        "kComparison": k_sweep,
        "clusters": clusters,
        "pcaPoints": pca_points,
    }


@router.get("/evaluation")
def get_model_evaluation(
    scope: str = Query("national", description="national | kerala"),
    year: str = Query("2025"),
):
    sc = scope.strip().lower()
    if sc not in {"national", "kerala"}:
        raise HTTPException(status_code=400, detail="scope must be 'national' or 'kerala'.")

    items, X_full, _, _ = _build_feature_matrix(sc, year)
    X_scaled = StandardScaler().fit_transform(X_full)

    # Stored / canonical cluster labels
    stored_labels = np.array([int(it["clusterId"] if it["clusterId"] is not None else 0) for it in items], dtype=int)
    sil = round(float(silhouette_score(X_scaled, stored_labels)), 4)
    db = round(float(davies_bouldin_score(X_scaled, stored_labels)), 4)
    ch = round(float(calinski_harabasz_score(X_scaled, stored_labels)), 2)

    k_sweep = []
    for k_val in [3, 4, 5, 6]:
        km = KMeans(n_clusters=k_val, random_state=42, n_init=15).fit(X_scaled)
        kl = km.labels_
        k_sweep.append({
            "k": k_val,
            "silhouette": round(float(silhouette_score(X_scaled, kl)), 4),
            "daviesBouldin": round(float(davies_bouldin_score(X_scaled, kl)), 4),
            "calinskiHarabasz": round(float(calinski_harabasz_score(X_scaled, kl)), 2),
            "inertia": round(float(km.inertia_), 2),
        })

    # Real Bootstrap Cluster Stability (Adjusted Rand Index over 10 x 80% subsamples)
    rng = np.random.default_rng(42)
    ref_km = KMeans(n_clusters=6, random_state=42, n_init=15).fit(X_scaled)
    ref_labels = ref_km.labels_
    n_total = len(items)
    n_sub = max(30, int(0.8 * n_total))
    aris = []
    for seed in range(10):
        sub_idx = rng.choice(n_total, size=n_sub, replace=False)
        sub_km = KMeans(n_clusters=6, random_state=seed + 10, n_init=10).fit(X_scaled[sub_idx])
        aris.append(float(adjusted_rand_score(ref_labels[sub_idx], sub_km.labels_)))
    bootstrap_ari = round(float(np.mean(aris)), 4)
    bootstrap_ari_std = round(float(np.std(aris)), 4)

    # Baseline administrative uniform grouping vs MicroClimate AI clustering variance explained
    rains = X_full[:, 0]
    temps = X_full[:, 4]
    total_rain_sse = float(np.sum((rains - np.mean(rains)) ** 2))
    total_temp_sse = float(np.sum((temps - np.mean(temps)) ** 2))

    admin_groups: dict[str, list[int]] = {}
    for idx_i, it in enumerate(items):
        g_key = f"{it['district']}::{it['block']}" if sc == "kerala" else str(it["state"])
        admin_groups.setdefault(g_key, []).append(idx_i)

    admin_rain_sse = 0.0
    admin_temp_sse = 0.0
    heterogeneous_units = 0
    for idxs in admin_groups.values():
        r_g = rains[idxs]
        t_g = temps[idxs]
        admin_rain_sse += float(np.sum((r_g - np.mean(r_g)) ** 2))
        admin_temp_sse += float(np.sum((t_g - np.mean(t_g)) ** 2))
        if len({int(stored_labels[i]) for i in idxs}) > 1:
            heterogeneous_units += 1

    clus_rain_sse = 0.0
    clus_temp_sse = 0.0
    for cid in sorted({int(c) for c in stored_labels}):
        mask = stored_labels == cid
        r_c = rains[mask]
        t_c = temps[mask]
        clus_rain_sse += float(np.sum((r_c - np.mean(r_c)) ** 2))
        clus_temp_sse += float(np.sum((t_c - np.mean(t_c)) ** 2))

    return {
        "scope": sc,
        "year": 2025 if sc == "kerala" else year,
        "unitCount": n_total,
        "unitLabel": "Grama Panchayats" if sc == "kerala" else "Districts",
        "adminLabel": "Block-Level Uniform" if sc == "kerala" else "State-Level Uniform",
        "adminGroupsCount": len(admin_groups),
        "heterogeneousAdminGroups": heterogeneous_units,
        "silhouetteScore": sil,
        "daviesBouldinIndex": db,
        "calinskiHarabaszScore": ch,
        "bootstrapAri": bootstrap_ari,
        "bootstrapAriStd": bootstrap_ari_std,
        "adminRainVarExplained": round((1.0 - admin_rain_sse / max(total_rain_sse, 1.0)) * 100.0, 1),
        "adminTempVarExplained": round((1.0 - admin_temp_sse / max(total_temp_sse, 0.01)) * 100.0, 1),
        "clusterRainVarExplained": round((1.0 - clus_rain_sse / max(total_rain_sse, 1.0)) * 100.0, 1),
        "clusterTempVarExplained": round((1.0 - clus_temp_sse / max(total_temp_sse, 0.01)) * 100.0, 1),
        "kComparison": k_sweep,
    }
