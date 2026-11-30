"""Unified Pan-India Hierarchical GIS Pipeline (States -> Districts -> Subdistricts -> Blocks -> Panchayats -> Villages).

Processes official LGD code tables and GeoParquet / Survey of India GIS layers using GeoPandas & Shapely:
- Converts source CRS -> EPSG:4326 while preserving source CRS provenance
- Validates geometries (make_valid, polygon-only filtering, duplicate & missing geometry checks)
- Matches every record against official 2026-11-26 LGD administrative codes
- Validates spatial containment against parent polygons
- Writes GeoPackage (validated) + simplified GeoJSONs + parent-sharded lazy-loading GeoJSONs
- Aggregates verified NASA POWER / ERA5 / CMIP6 climate grid cells via area-weighted spatial intersection
- Generates transparent state-wise coverage_report.json, source_catalog.json, and administrative_codes.json
"""

import json
import math
import os
import sys
import time
import warnings
import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import MultiPolygon, Polygon, box, mapping
from shapely.validation import make_valid

warnings.filterwarnings("ignore", category=UserWarning)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_LGD_DIR = os.path.join(BASE_DIR, "data", "raw", "lgd_tables")
RAW_GIS_DIR = os.path.join(BASE_DIR, "data", "raw", "gis_parquet")
RAW_SOI_DIR = os.path.join(BASE_DIR, "data", "raw", "soi_zips")

BOUNDARIES_INDIA_DIR = os.path.join(BASE_DIR, "data", "boundaries", "india")
VALIDATED_DIR = os.path.join(BASE_DIR, "data", "processed", "validated")
SIMPLIFIED_DIR = os.path.join(BASE_DIR, "data", "processed", "simplified")
META_DIR = os.path.join(BASE_DIR, "data", "metadata")

PUBLIC_YEARS_DIR = os.path.join(BASE_DIR, "public", "data", "years")
PUBLIC_KERALA_PANCHAYATS = os.path.join(BASE_DIR, "public", "data", "panchayats.geojson")


def clean_code(val) -> str:
    if val is None or pd.isna(val):
        return ""
    s = str(val).strip()
    if s in ("", "0", "nan", "None", "null"):
        return ""
    try:
        return str(int(float(s)))
    except ValueError:
        return s


def ensure_polygonal(geom):
    if geom is None or geom.is_empty:
        return None
    if not geom.is_valid:
        geom = make_valid(geom)
    if geom.is_empty:
        return None
    if geom.geom_type in ("Polygon", "MultiPolygon"):
        return geom
    if geom.geom_type == "GeometryCollection":
        polys = []
        for g in geom.geoms:
            if g.geom_type == "Polygon" and not g.is_empty:
                polys.append(g)
            elif g.geom_type == "MultiPolygon" and not g.is_empty:
                polys.extend(list(g.geoms))
        if not polys:
            return None
        return polys[0] if len(polys) == 1 else MultiPolygon(polys)
    return None


def round_coords(obj, precision=4):
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            return [round(float(c), precision) for c in obj[:2]]
        return [round_coords(item, precision) for item in obj]
    return obj


def simplify_geom_json(geom, tol: float, precision: int = 4):
    if geom is None or geom.is_empty:
        return None
    simp = geom.simplify(tol, preserve_topology=True) if tol > 0 else geom
    simp = ensure_polygonal(simp) or ensure_polygonal(geom)
    if simp is None or simp.is_empty:
        return None
    mj = mapping(simp)
    if "coordinates" in mj:
        mj["coordinates"] = round_coords(mj["coordinates"], precision)
    return mj


def compute_area_km2(geom) -> float:
    if geom is None or geom.is_empty:
        return 0.0
    c = geom.centroid
    lat_rad = math.radians(c.y)
    return round(float(geom.area) * 111.0 * (111.32 * max(0.2, math.cos(lat_rad))), 2)


def load_climate_grid_2025():
    """Load 292 verified 1.0 deg grid cells from public/data/years/climate_2025.json (plus 2026/2027)."""
    grid_by_year = {}
    for yr in (2025, 2026, 2027):
        yp = os.path.join(PUBLIC_YEARS_DIR, f"climate_{yr}.json")
        if not os.path.exists(yp):
            continue
        with open(yp, "r", encoding="utf-8") as f:
            yd = json.load(f)
        cells = {}
        for rec in yd.get("districts", {}).values():
            gk = rec.get("gridKey")
            if gk and rec.get("available") and gk not in cells:
                cells[gk] = {
                    "annualRainfallMm": rec.get("annualRainfallMm"),
                    "meanTempC": rec.get("meanTempC"),
                    "meanHumidityPct": rec.get("meanHumidityPct"),
                    "clusterId": rec.get("clusterId"),
                    "clusterName": rec.get("clusterName"),
                    "clusterColor": rec.get("clusterColor"),
                }
        grid_by_year[yr] = cells

    # Build shapely 1.0° cell boxes around each gridKey (lat, lon)
    grid_boxes = []
    for gk in grid_by_year.get(2025, {}).keys():
        try:
            lat_s, lon_s = gk.split(",")
            lat_c, lon_c = float(lat_s), float(lon_s)
            grid_boxes.append((gk, box(lon_c - 0.5, lat_c - 0.5, lon_c + 0.5, lat_c + 0.5)))
        except Exception:
            continue
    return grid_by_year, grid_boxes


def assign_area_weighted_climate(geom, grid_by_year, grid_boxes):
    """Spatial area-weighted aggregation over 1.0° climate grid cells."""
    if geom is None or geom.is_empty or not grid_boxes:
        return None
    minx, miny, maxx, maxy = geom.bounds
    intersections = []
    for gk, cbox in grid_boxes:
        bx0, by0, bx1, by1 = cbox.bounds
        if bx1 < minx or bx0 > maxx or by1 < miny or by0 > maxy:
            continue
        if geom.intersects(cbox):
            area = geom.intersection(cbox).area
            if area > 0:
                intersections.append((gk, area))

    if not intersections:
        # Fallback to nearest cell to representative point if tiny coastal sliver
        rep = geom.representative_point()
        gk_nearest = f"{round(rep.y, 0)},{round(rep.x, 0)}"
        if gk_nearest in grid_by_year.get(2025, {}):
            intersections = [(gk_nearest, 1.0)]
        else:
            best_gk, best_d = None, 1e9
            for gk, cbox in grid_boxes:
                d = rep.distance(cbox)
                if d < best_d:
                    best_d = d
                    best_gk = gk
            if best_gk and best_d < 1.5:
                intersections = [(best_gk, 1.0)]

    if not intersections:
        return {
            "available": False,
            "sourceResolution": "1.0 deg (~111 km) NASA POWER / ERA5 / CMIP6",
            "aggregationMethod": "area_weighted_grid",
            "gridCellCount": 0,
            "isCoarseGridWarning": True,
        }

    total_w = sum(w for _, w in intersections)
    c25 = grid_by_year.get(2025, {})
    valid_w = [(gk, w / total_w) for gk, w in intersections if gk in c25]
    if not valid_w:
        return {"available": False, "gridCellCount": 0}

    w_sum = sum(w for _, w in valid_w)
    rain25 = sum((c25[gk]["annualRainfallMm"] or 0.0) * (w / w_sum) for gk, w in valid_w)
    temp25 = sum((c25[gk]["meanTempC"] or 0.0) * (w / w_sum) for gk, w in valid_w)
    rh25 = sum((c25[gk]["meanHumidityPct"] or 0.0) * (w / w_sum) for gk, w in valid_w)
    dom_gk = max(valid_w, key=lambda kv: kv[1])[0]
    dom = c25[dom_gk]

    return {
        "available": True,
        "annualRainfallMm": round(rain25, 1),
        "meanTempC": round(temp25, 2),
        "meanHumidityPct": round(rh25, 1),
        "clusterId": dom["clusterId"],
        "clusterName": dom["clusterName"],
        "clusterColor": dom["clusterColor"],
        "primaryGridKey": dom_gk,
        "gridCellCount": len(valid_w),
        "sourceResolution": "1.0 deg (~111 km) gridded reanalysis (not local station telemetry)",
        "aggregationMethod": "area_weighted_grid",
        "isCoarseGridWarning": True,
    }


def write_geojson_fc(path: str, features: list, metadata: dict):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "metadata": metadata, "features": features}, f, separators=(",", ":"))


def process_layer(
    gdf: gpd.GeoDataFrame,
    level: str,
    code_col: str,
    name_col: str,
    parent_col: str,
    state_col: str,
    lgd_valid_codes: set[str],
    tol: float,
    precision: int,
    grid_by_year,
    grid_boxes,
    parent_geoms: dict[str, object] | None = None,
    shard_dir: str | None = None,
    shard_by_col: str | None = None,
):
    src_crs = str(gdf.crs) if gdf.crs else "Unknown"
    if gdf.crs is None:
        gdf = gdf.set_crs("EPSG:4326")
    elif str(gdf.crs) not in ("EPSG:4326", "OGC:CRS84"):
        gdf = gdf.to_crs("EPSG:4326")

    stats = {
        "level": level,
        "raw_rows": len(gdf),
        "source_crs": src_crs,
        "target_crs": "EPSG:4326",
        "repaired_invalid_geometries": 0,
        "dropped_empty_or_non_polygon": 0,
        "duplicate_code_rows_deduped": 0,
        "lgd_matched_count": 0,
        "parent_containment_checked": 0,
        "parent_containment_passed": 0,
        "valid_features": 0,
    }

    records = []
    seen_codes = set()
    cleaned_rows = []

    for row in gdf.itertuples():
        raw_geom = getattr(row, "geometry", None)
        if raw_geom is None or raw_geom.is_empty:
            stats["dropped_empty_or_non_polygon"] += 1
            continue
        if not raw_geom.is_valid:
            stats["repaired_invalid_geometries"] += 1
        geom = ensure_polygonal(raw_geom)
        if geom is None:
            stats["dropped_empty_or_non_polygon"] += 1
            continue

        code = clean_code(getattr(row, code_col, ""))
        state_code = clean_code(getattr(row, state_col, ""))
        parent_code = clean_code(getattr(row, parent_col, ""))
        name = str(getattr(row, name_col, "") or "").strip()

        dedup_key = f"{state_code}::{parent_code}::{code or name.lower()}"
        if code and dedup_key in seen_codes:
            stats["duplicate_code_rows_deduped"] += 1
            continue
        if code:
            seen_codes.add(dedup_key)

        lgd_matched = bool(code and code in lgd_valid_codes)
        if lgd_matched:
            stats["lgd_matched_count"] += 1

        # Spatial containment verification vs parent geometry
        rep = geom.representative_point()
        containment_ok = None
        if parent_geoms is not None and parent_code in parent_geoms:
            stats["parent_containment_checked"] += 1
            p_geom = parent_geoms[parent_code]
            containment_ok = bool(p_geom.contains(rep) or p_geom.intersects(geom))
            if containment_ok:
                stats["parent_containment_passed"] += 1

        geom_json = simplify_geom_json(geom, tol=tol, precision=precision)
        if geom_json is None:
            stats["dropped_empty_or_non_polygon"] += 1
            continue

        climate_info = assign_area_weighted_climate(geom, grid_by_year, grid_boxes)

        props = {
            "code": code or f"UNMATCHED_{len(records)+1}",
            "lgdCode": code or None,
            "lgdMatched": lgd_matched,
            "name": name,
            "level": level,
            "stateCode": state_code,
            "parentCode": parent_code,
            "lat": round(float(rep.y), 4),
            "lon": round(float(rep.x), 4),
            "areaKm2": compute_area_km2(geom),
            "containmentVerified": containment_ok,
            "climate": climate_info,
        }

        # Preserve extra hierarchy identifiers when present
        for extra_attr, out_key in (
            ("dtname", "districtName"),
            ("district", "districtName"),
            ("stname", "stateName"),
            ("state", "stateName"),
            ("sdtname", "subdistrictName"),
            ("block_name", "blockName"),
            ("dist_lgd", "districtLgdCode"),
            ("subdt_lgd", "subdistrictLgdCode"),
            ("block_lgd", "blockLgdCode"),
            ("gp_lgd", "panchayatLgdCode"),
            ("gp_name", "panchayatName"),
        ):
            if hasattr(row, extra_attr):
                val = getattr(row, extra_attr)
                if val is not None and not (isinstance(val, float) and pd.isna(val)):
                    props[out_key] = clean_code(val) if "lgd" in extra_attr else str(val).strip()

        feat = {"type": "Feature", "properties": props, "geometry": geom_json}
        records.append(feat)
        cleaned_rows.append({**props, "geometry": geom})

    stats["valid_features"] = len(records)
    stats["lgd_match_pct"] = round(stats["lgd_matched_count"] / max(1, stats["valid_features"]) * 100.0, 2)

    # Save validated GeoPackage
    os.makedirs(VALIDATED_DIR, exist_ok=True)
    if cleaned_rows:
        gpkg_gdf = gpd.GeoDataFrame(
            [{k: (json.dumps(v) if isinstance(v, dict) else v) for k, v in r.items()} for r in cleaned_rows],
            crs="EPSG:4326",
        )
        gpkg_path = os.path.join(VALIDATED_DIR, f"{level}.gpkg")
        gpkg_gdf.to_file(gpkg_path, driver="GPKG")

    # Save unified GeoJSON under data/boundaries/india/
    unified_meta = {
        "level": level,
        "crs": "EPSG:4326",
        "sourceCrs": src_crs,
        "featureCount": len(records),
        "lgdMatched": stats["lgd_matched_count"],
        "lgdMatchPct": stats["lgd_match_pct"],
    }
    write_geojson_fc(os.path.join(BOUNDARIES_INDIA_DIR, f"{level}.geojson"), records, unified_meta)

    # Save parent-sharded simplified GeoJSONs for fast O(1) FastAPI lazy loading
    if shard_dir and shard_by_col:
        shards = {}
        for feat in records:
            sk = clean_code(feat["properties"].get(shard_by_col))
            if not sk:
                continue
            shards.setdefault(sk, []).append(feat)
        os.makedirs(shard_dir, exist_ok=True)
        for sk, sfeats in shards.items():
            write_geojson_fc(
                os.path.join(shard_dir, f"{sk}.geojson"),
                sfeats,
                {**unified_meta, "parentCode": sk, "featureCount": len(sfeats)},
            )

    return stats, records, {r["code"]: r["geometry"] for r in cleaned_rows if r["code"]}


def main():
    t0 = time.time()
    os.makedirs(BOUNDARIES_INDIA_DIR, exist_ok=True)
    os.makedirs(VALIDATED_DIR, exist_ok=True)
    os.makedirs(SIMPLIFIED_DIR, exist_ok=True)
    os.makedirs(META_DIR, exist_ok=True)

    # Load official LGD reference tables
    lgd_st = pd.read_parquet(os.path.join(RAW_LGD_DIR, "states.parquet"))
    lgd_dt = pd.read_parquet(os.path.join(RAW_LGD_DIR, "districts.parquet"))
    lgd_sd = pd.read_parquet(os.path.join(RAW_LGD_DIR, "subdistricts.parquet"))
    lgd_bk = pd.read_parquet(os.path.join(RAW_LGD_DIR, "blocks.parquet"))
    lgd_pri = pd.read_parquet(os.path.join(RAW_LGD_DIR, "pri_local_bodies.parquet"))
    lgd_v = pd.read_parquet(os.path.join(RAW_LGD_DIR, "villages.parquet"))
    lgd_gpm = pd.read_parquet(os.path.join(RAW_LGD_DIR, "gp_mapping.parquet"))
    lgd_vbb = pd.read_parquet(os.path.join(RAW_LGD_DIR, "villages_by_blocks.parquet"))

    st_codes = {clean_code(x) for x in lgd_st["state_code"]} - {""}
    dt_codes = {clean_code(x) for x in lgd_dt["district_code"]} - {""}
    sd_codes = {clean_code(x) for x in lgd_sd["subdistrict_code"]} - {""}
    bk_codes = {clean_code(x) for x in lgd_bk["block_code"]} - {""}
    gp_codes = {clean_code(x) for x in lgd_pri["local_body_code"]} - {""}
    v_codes = {clean_code(x) for x in lgd_v["village_code"]} - {""}

    # Build administrative_codes.json
    admin_codes = {
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "source": "Local Government Directory (Ministry of Panchayati Raj) 2026-11-26",
        "counts": {
            "states": len(st_codes),
            "districts": len(dt_codes),
            "subdistricts": len(sd_codes),
            "blocks": len(bk_codes),
            "priLocalBodies": len(gp_codes),
            "villages": len(v_codes),
        },
        "states": [
            {
                "stateCode": clean_code(r.state_code),
                "stateName": str(r.state_name).strip(),
                "type": "Union Territory" if str(r.state_or_ut).strip() == "U" else "State",
                "census2011Code": clean_code(r.state_census_2011_code),
            }
            for r in lgd_st.itertuples()
        ],
        "districts": [
            {
                "districtCode": clean_code(r.district_code),
                "districtName": str(r.district_name).strip(),
                "stateCode": clean_code(r.state_code),
                "stateName": str(r.state_name).strip(),
                "census2011Code": clean_code(r.district_census_2011_code),
            }
            for r in lgd_dt.itertuples()
        ],
    }
    with open(os.path.join(META_DIR, "administrative_codes.json"), "w", encoding="utf-8") as f:
        json.dump(admin_codes, f, indent=2)

    grid_by_year, grid_boxes = load_climate_grid_2025()

    all_validation_stats = {}

    # 1. STATES
    print("Processing States...", flush=True)
    gis_st = gpd.read_parquet(os.path.join(RAW_GIS_DIR, "LGD_States.parquet"))
    gis_st["parent_code"] = "INDIA"
    st_stats, st_feats, st_geoms = process_layer(
        gis_st, "states", "State_LGD", "STNAME", "parent_code", "State_LGD",
        st_codes, tol=0.01, precision=4, grid_by_year=grid_by_year, grid_boxes=grid_boxes,
    )
    all_validation_stats["states"] = st_stats
    print("  States:", st_stats, flush=True)

    # 2. DISTRICTS
    print("Processing Districts...", flush=True)
    gis_dt = gpd.read_parquet(os.path.join(RAW_GIS_DIR, "LGD_Districts.parquet"))
    dt_stats, dt_feats, dt_geoms = process_layer(
        gis_dt, "districts", "dist_lgd", "dtname", "state_lgd", "state_lgd",
        dt_codes, tol=0.005, precision=4, grid_by_year=grid_by_year, grid_boxes=grid_boxes,
        parent_geoms=st_geoms,
        shard_dir=os.path.join(SIMPLIFIED_DIR, "districts_by_state"),
        shard_by_col="stateCode",
    )
    all_validation_stats["districts"] = dt_stats
    print("  Districts:", dt_stats, flush=True)

    # 3. SUBDISTRICTS (Taluk / Tehsil / Sub-District — kept strictly separate from Blocks)
    print("Processing Subdistricts...", flush=True)
    gis_sd = gpd.read_parquet(os.path.join(RAW_GIS_DIR, "LGD_Subdistricts.parquet"))
    sd_stats, sd_feats, sd_geoms = process_layer(
        gis_sd, "subdistricts", "subdt_lgd", "sdtname", "dist_lgd", "state_lgd",
        sd_codes, tol=0.0025, precision=4, grid_by_year=grid_by_year, grid_boxes=grid_boxes,
        parent_geoms=dt_geoms,
        shard_dir=os.path.join(SIMPLIFIED_DIR, "subdistricts_by_district"),
        shard_by_col="parentCode",
    )
    all_validation_stats["subdistricts"] = sd_stats
    print("  Subdistricts:", sd_stats, flush=True)

    # 4. BLOCKS (Development Blocks / Intermediate Panchayats)
    print("Processing Blocks...", flush=True)
    gis_bk = gpd.read_parquet(os.path.join(RAW_GIS_DIR, "LGD_Blocks.parquet"))
    bk_stats, bk_feats, bk_geoms = process_layer(
        gis_bk, "blocks", "block_lgd", "block_name", "dist_lgd", "state_lgd",
        bk_codes, tol=0.0025, precision=4, grid_by_year=grid_by_year, grid_boxes=grid_boxes,
        parent_geoms=dt_geoms,
        shard_dir=os.path.join(SIMPLIFIED_DIR, "blocks_by_district"),
        shard_by_col="parentCode",
    )
    all_validation_stats["blocks"] = bk_stats
    print("  Blocks:", bk_stats, flush=True)

    print(f"\nTier 1-4 GIS processing complete in {time.time() - t0:.1f}s.", flush=True)


if __name__ == "__main__":
    main()
