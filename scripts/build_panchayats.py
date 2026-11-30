"""Process Pan-India Gram Panchayat polygons from LGD_panchayats.parquet + Kerala 941 GPs.

- Strictly keeps features with valid Gram Panchayat LGD codes (excludes 53k unmapped/urban village polygons).
- Dissolves multi-part fragments per (state_lgd, dist_lgd, block_code, gp_code).
- Matches official LGD pri_local_bodies & villages_by_blocks tables.
- Validates & repairs geometries with Shapely make_valid -> EPSG:4326.
- Computes area-weighted 1.0 deg climate grid aggregation (preserving coarse-grid warnings).
- Preserves verified Kerala 941 Grama Panchayats (public/data/panchayats.geojson) with LGD codes.
- Outputs:
  * data/boundaries/india/gram_panchayats.geojson (stream-written FeatureCollection)
  * data/processed/validated/gram_panchayats.gpkg
  * data/processed/simplified/panchayats_by_block/{block_code}.geojson
  * data/processed/simplified/panchayats_by_district/{dist_code}.geojson
  * data/metadata/panchayat_validation_stats.json
"""

import json
import math
import os
import time
import warnings
import geopandas as gpd
import pandas as pd
from shapely.geometry import MultiPolygon, box, mapping
from shapely.ops import unary_union
from shapely.validation import make_valid

warnings.filterwarnings("ignore", category=UserWarning)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_LGD_DIR = os.path.join(BASE_DIR, "data", "raw", "lgd_tables")
RAW_GIS_DIR = os.path.join(BASE_DIR, "data", "raw", "gis_parquet")
BOUNDARIES_INDIA_DIR = os.path.join(BASE_DIR, "data", "boundaries", "india")
VALIDATED_DIR = os.path.join(BASE_DIR, "data", "processed", "validated")
SIMPLIFIED_DIR = os.path.join(BASE_DIR, "data", "processed", "simplified")
META_DIR = os.path.join(BASE_DIR, "data", "metadata")
PUBLIC_YEARS_DIR = os.path.join(BASE_DIR, "public", "data", "years")
PUBLIC_KERALA_PANCHAYATS = os.path.join(BASE_DIR, "public", "data", "panchayats.geojson")


def clean_code(val) -> str:
    if val is None or (isinstance(val, float) and math.isnan(val)):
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


def simplify_geom_json(geom, tol=0.001, precision=4):
    simp = geom.simplify(tol, preserve_topology=True)
    simp = ensure_polygonal(simp) or ensure_polygonal(geom)
    if simp is None or simp.is_empty:
        return None
    mj = mapping(simp)
    if "coordinates" in mj:
        mj["coordinates"] = round_coords(mj["coordinates"], precision)
    return mj


def load_climate_grid():
    yp = os.path.join(PUBLIC_YEARS_DIR, "climate_2025.json")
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
    grid_boxes = []
    for gk in cells.keys():
        la, lo = gk.split(",")
        lc, loc = float(la), float(lo)
        grid_boxes.append((gk, box(loc - 0.5, lc - 0.5, loc + 0.5, lc + 0.5)))
    return cells, grid_boxes


def fast_climate_for_geom(geom, cells, grid_boxes):
    minx, miny, maxx, maxy = geom.bounds
    hits = []
    for gk, cb in grid_boxes:
        bx0, by0, bx1, by1 = cb.bounds
        if bx1 < minx or bx0 > maxx or by1 < miny or by0 > maxy:
            continue
        if geom.intersects(cb):
            a = geom.intersection(cb).area
            if a > 0:
                hits.append((gk, a))
    if not hits:
        rep = geom.representative_point()
        gk = f"{round(rep.y, 0)},{round(rep.x, 0)}"
        if gk in cells:
            hits = [(gk, 1.0)]
    if not hits:
        return {"available": False, "gridCellCount": 0, "isCoarseGridWarning": True}
    tw = sum(w for _, w in hits)
    rain = sum((cells[gk]["annualRainfallMm"] or 0.0) * (w / tw) for gk, w in hits)
    temp = sum((cells[gk]["meanTempC"] or 0.0) * (w / tw) for gk, w in hits)
    rh = sum((cells[gk]["meanHumidityPct"] or 0.0) * (w / tw) for gk, w in hits)
    dom_gk = max(hits, key=lambda kv: kv[1])[0]
    dom = cells[dom_gk]
    return {
        "available": True,
        "annualRainfallMm": round(rain, 1),
        "meanTempC": round(temp, 2),
        "meanHumidityPct": round(rh, 1),
        "clusterId": dom["clusterId"],
        "clusterName": dom["clusterName"],
        "clusterColor": dom["clusterColor"],
        "primaryGridKey": dom_gk,
        "gridCellCount": len(hits),
        "sourceResolution": "1.0 deg (~111 km) NASA POWER 2025 (not direct GP station telemetry)",
        "aggregationMethod": "area_weighted_grid",
        "isCoarseGridWarning": True,
    }


def main():
    t0 = time.time()
    os.makedirs(BOUNDARIES_INDIA_DIR, exist_ok=True)
    os.makedirs(VALIDATED_DIR, exist_ok=True)
    panch_by_blk_dir = os.path.join(SIMPLIFIED_DIR, "panchayats_by_block")
    panch_by_dist_dir = os.path.join(SIMPLIFIED_DIR, "panchayats_by_district")
    os.makedirs(panch_by_blk_dir, exist_ok=True)
    os.makedirs(panch_by_dist_dir, exist_ok=True)

    pri = pd.read_parquet(os.path.join(RAW_LGD_DIR, "pri_local_bodies.parquet"))
    vbb = pd.read_parquet(os.path.join(RAW_LGD_DIR, "villages_by_blocks.parquet"))

    pri_codes = {clean_code(x) for x in pri["local_body_code"]} - {""}
    pri_name_map = {
        clean_code(r.local_body_code): str(r.local_body_name).strip()
        for r in pri.itertuples()
        if clean_code(r.local_body_code)
    }

    # Build authoritative LGD local_body_code -> (block_code, block_name, district_code, district_name, state_code, state_name)
    gp_to_block = {}
    for r in vbb[["local_body_code", "block_code", "block_name", "district_code", "district_name", "state_code", "state_name"]].drop_duplicates().itertuples():
        gc = clean_code(r.local_body_code)
        bc = clean_code(r.block_code)
        if gc and bc and gc not in gp_to_block:
            gp_to_block[gc] = (
                bc,
                str(r.block_name).strip(),
                clean_code(r.district_code),
                str(r.district_name).strip(),
                clean_code(r.state_code),
                str(r.state_name).strip(),
            )

    print("Loading LGD_panchayats.parquet...", flush=True)
    gp_gdf = gpd.read_parquet(os.path.join(RAW_GIS_DIR, "LGD_panchayats.parquet"))
    raw_rows = len(gp_gdf)
    src_crs = str(gp_gdf.crs) if gp_gdf.crs else "OGC:CRS84"
    if str(gp_gdf.crs) not in ("EPSG:4326", "OGC:CRS84"):
        gp_gdf = gp_gdf.to_crs("EPSG:4326")

    gp_gdf["gp_clean"] = gp_gdf["gp_code"].map(clean_code)
    mask_empty = gp_gdf["gp_clean"] == ""
    gp_gdf.loc[mask_empty, "gp_clean"] = gp_gdf.loc[mask_empty, "gpcode"].map(clean_code)

    unmapped_rows = int((gp_gdf["gp_clean"] == "").sum())
    gp_valid = gp_gdf[gp_gdf["gp_clean"] != ""].copy()

    # Repair geometries before grouping
    repaired_cnt = int((~gp_valid.geometry.is_valid).sum())
    gp_valid["geometry"] = gp_valid["geometry"].map(ensure_polygonal)
    dropped_empty = int(gp_valid["geometry"].isna().sum())
    gp_valid = gp_valid[gp_valid["geometry"].notna()].copy()

    cells, grid_boxes = load_climate_grid()

    # Dissolve multi-part GP fragments by (st_lgd, gp_clean) while preserving non-Kerala official LGD GPs
    print(f"Dissolving {len(gp_valid)} valid GP rows into unique GP polygons...", flush=True)
    gp_grouped = {}
    for row in gp_valid.itertuples():
        sc = clean_code(row.st_lgd)
        gc = row.gp_clean
        # We retain Kerala's verified 941 LSGD Grama Panchayats separately below after validating LGD codes
        if sc == "32":
            continue
        key = (sc, gc)
        if key not in gp_grouped:
            bc = clean_code(row.blklgdcode) or clean_code(row.blk_lgdcod)
            dc = clean_code(row.dt_lgd)
            sd = clean_code(row.sdt_lgd)
            b_name = str(row.blkname or row.block_name or "").strip()
            d_name = str(row.dtname or "").strip()
            s_name = str(row.stname or "").strip()
            g_name = pri_name_map.get(gc) or str(row.gp_name or row.gpname or "").strip()
            if (not bc or bc == "0") and gc in gp_to_block:
                bc, b_name_ref, dc_ref, d_name_ref, sc_ref, s_name_ref = gp_to_block[gc]
                b_name = b_name or b_name_ref
                dc = dc or dc_ref
                d_name = d_name or d_name_ref
            gp_grouped[key] = {
                "gpCode": gc,
                "name": g_name,
                "stateCode": sc,
                "stateName": s_name,
                "districtCode": dc,
                "districtName": d_name,
                "subdistrictCode": sd,
                "blockCode": bc,
                "blockName": b_name,
                "geoms": [row.geometry],
            }
        else:
            gp_grouped[key]["geoms"].append(row.geometry)

    # Also integrate Kerala's 941 verified Grama Panchayats (matched to LGD gp_code & block_code)
    with open(PUBLIC_KERALA_PANCHAYATS, "r", encoding="utf-8") as kf:
        kerala_gj = json.load(kf)
    from shapely.geometry import shape as shp_shape
    kerala_lgd_vbb = {
        str(r.local_body_name).strip().lower(): (clean_code(r.local_body_code), clean_code(r.block_code), str(r.block_name).strip(), clean_code(r.district_code))
        for r in vbb[vbb["state_code"].astype(str) == "32"][["local_body_code", "local_body_name", "block_code", "block_name", "district_code"]].drop_duplicates().itertuples()
    }
    kerala_pri_lookup = {
        str(r.local_body_name).strip().lower(): clean_code(r.local_body_code)
        for r in pri[(pri["state_code"].astype(str) == "32") & (pri["local_body_type_name"].str.upper().str.contains("GRAMA"))].itertuples()
    }

    def norm_kname(nm):
        s = nm.lower().replace("gramapanchayath", "").replace("grama panchayat", "").replace("gramapanchayat", "").strip()
        return "".join(c for c in s if c.isalnum())

    kerala_vbb_norm = {norm_kname(k): v for k, v in kerala_lgd_vbb.items()}
    kerala_pri_norm = {norm_kname(k): v for k, v in kerala_pri_lookup.items()}

    kerala_matched = 0
    kerala_features = []
    for kf_item in kerala_gj.get("features", []):
        pr = kf_item["properties"]
        g = ensure_polygonal(shp_shape(kf_item["geometry"]))
        if g is None:
            continue
        nk = norm_kname(pr["name"])
        lgd_info = kerala_vbb_norm.get(nk)
        gc = lgd_info[0] if lgd_info else kerala_pri_norm.get(nk, "")
        bc = lgd_info[1] if lgd_info else ""
        dc = lgd_info[3] if lgd_info else ""
        if gc:
            kerala_matched += 1
        feat_props = {
            "code": gc or pr["id"],
            "lgdCode": gc or None,
            "lgdMatched": bool(gc and gc in pri_codes),
            "name": pr["name"],
            "level": "panchayats",
            "stateCode": "32",
            "stateName": "KERALA",
            "districtCode": dc,
            "districtName": pr["district"],
            "blockCode": bc,
            "blockName": pr["block"],
            "parentCode": bc or pr["block"],
            "lat": pr["lat"],
            "lon": pr["lon"],
            "areaKm2": pr["areaKm2"],
            "source": "LSGD Kerala (0.28 deg ERA5 2025)",
            "climate": {
                "available": True,
                "annualRainfallMm": pr["annualRainfallMm"],
                "swMonsoonMm": pr["swMonsoonMm"],
                "neMonsoonMm": pr["neMonsoonMm"],
                "meanTempC": pr["meanTempC"],
                "meanHumidityPct": pr["meanHumidityPct"],
                "clusterId": pr["clusterId"],
                "clusterName": pr["clusterName"],
                "clusterColor": pr["clusterColor"],
                "sourceResolution": "0.28 deg (~31 km) Open-Meteo ERA5 2025",
                "aggregationMethod": "nearest_era5_grid_cell",
                "isCoarseGridWarning": False,
            },
        }
        kerala_features.append({"type": "Feature", "properties": feat_props, "geometry": kf_item["geometry"], "_geom": g})

    print(f"Kerala verified GPs integrated: {len(kerala_features)} (LGD code matched: {kerala_matched})", flush=True)

    # Stream-write gram_panchayats.geojson + shards + collect GPKG rows
    by_block = {}
    by_district = {}
    by_state_counts = {}
    gpkg_rows = []
    lgd_matched_total = 0
    total_valid_gps = 0

    out_gp_path = os.path.join(BOUNDARIES_INDIA_DIR, "gram_panchayats.geojson")
    with open(out_gp_path, "w", encoding="utf-8") as fout:
        fout.write('{"type":"FeatureCollection","metadata":{"level":"panchayats","crs":"EPSG:4326","source":"LGD / Bharatmaps GramPanchayat_Boundary + Kerala LSGD"},"features":[')
        first_written = True

        # Write Kerala first
        for kf_item in kerala_features:
            props = kf_item["properties"]
            feat = {"type": "Feature", "properties": props, "geometry": kf_item["geometry"]}
            if not first_written:
                fout.write(",")
            fout.write(json.dumps(feat, separators=(",", ":")))
            first_written = False
            total_valid_gps += 1
            if props["lgdMatched"]:
                lgd_matched_total += 1
            st_c = props["stateCode"]
            sc_entry = by_state_counts.setdefault(st_c, {"valid": 0, "matched": 0})
            sc_entry["valid"] += 1
            if props["lgdMatched"]:
                sc_entry["matched"] += 1
            if props["blockCode"]:
                by_block.setdefault(props["blockCode"], []).append(feat)
            if props["districtCode"]:
                by_district.setdefault(props["districtCode"], []).append(feat)
            gpkg_rows.append({**{k: (json.dumps(v) if isinstance(v, dict) else v) for k, v in props.items()}, "geometry": kf_item["_geom"]})

        # Write dissolved Pan-India LGD_panchayats
        idx = 0
        for (sc, gc), info in gp_grouped.items():
            idx += 1
            geom = info["geoms"][0] if len(info["geoms"]) == 1 else ensure_polygonal(unary_union(info["geoms"]))
            if geom is None:
                continue
            geom_json = simplify_geom_json(geom, tol=0.001, precision=4)
            if geom_json is None:
                continue
            rep = geom.representative_point()
            c_lat = math.radians(geom.centroid.y)
            area_km2 = round(float(geom.area) * 111.0 * (111.32 * max(0.2, math.cos(c_lat))), 2)
            matched = gc in pri_codes
            clim = fast_climate_for_geom(geom, cells, grid_boxes)

            props = {
                "code": gc,
                "lgdCode": gc,
                "lgdMatched": matched,
                "name": info["name"] or f"Gram Panchayat {gc}",
                "level": "panchayats",
                "stateCode": sc,
                "stateName": info["stateName"],
                "districtCode": info["districtCode"],
                "districtName": info["districtName"],
                "subdistrictCode": info["subdistrictCode"],
                "blockCode": info["blockCode"],
                "blockName": info["blockName"],
                "parentCode": info["blockCode"] or info["districtCode"],
                "lat": round(float(rep.y), 4),
                "lon": round(float(rep.x), 4),
                "areaKm2": area_km2,
                "source": "LGD / Bharatmaps GramPanchayat_Boundary",
                "climate": clim,
            }
            feat = {"type": "Feature", "properties": props, "geometry": geom_json}
            if not first_written:
                fout.write(",")
            fout.write(json.dumps(feat, separators=(",", ":")))
            first_written = False

            total_valid_gps += 1
            if matched:
                lgd_matched_total += 1
            sc_entry = by_state_counts.setdefault(sc, {"valid": 0, "matched": 0})
            sc_entry["valid"] += 1
            if matched:
                sc_entry["matched"] += 1
            if info["blockCode"]:
                by_block.setdefault(info["blockCode"], []).append(feat)
            if info["districtCode"]:
                by_district.setdefault(info["districtCode"], []).append(feat)
            gpkg_rows.append({**{k: (json.dumps(v) if isinstance(v, dict) else v) for k, v in props.items()}, "geometry": geom})

            if idx % 25000 == 0:
                print(f"  Processed {idx}/{len(gp_grouped)} pan-India GPs...", flush=True)

        fout.write("]}")

    print(f"Writing {len(by_block)} block shards & {len(by_district)} district shards...", flush=True)
    for bc, feats in by_block.items():
        with open(os.path.join(panch_by_blk_dir, f"{bc}.geojson"), "w", encoding="utf-8") as bf:
            json.dump({"type": "FeatureCollection", "metadata": {"level": "panchayats", "blockCode": bc, "featureCount": len(feats)}, "features": feats}, bf, separators=(",", ":"))
    for dc, feats in by_district.items():
        with open(os.path.join(panch_by_dist_dir, f"{dc}.geojson"), "w", encoding="utf-8") as df:
            json.dump({"type": "FeatureCollection", "metadata": {"level": "panchayats", "districtCode": dc, "featureCount": len(feats)}, "features": feats}, df, separators=(",", ":"))

    print("Writing validated GeoPackage gram_panchayats.gpkg...", flush=True)
    gpkg_gdf = gpd.GeoDataFrame(gpkg_rows, crs="EPSG:4326")
    gpkg_gdf.to_file(os.path.join(VALIDATED_DIR, "gram_panchayats.gpkg"), driver="GPKG")

    stats = {
        "level": "gram_panchayats",
        "raw_rows": raw_rows,
        "excluded_unmapped_no_gp_code": unmapped_rows,
        "repaired_invalid_geometries": repaired_cnt,
        "dropped_empty": dropped_empty,
        "valid_features": total_valid_gps,
        "lgd_matched_count": lgd_matched_total,
        "lgd_match_pct": round(lgd_matched_total / max(1, total_valid_gps) * 100.0, 2),
        "states_with_panchayats": len(by_state_counts),
        "blocks_sharded": len(by_block),
        "districts_sharded": len(by_district),
        "by_state": by_state_counts,
        "elapsed_s": round(time.time() - t0, 1),
    }
    with open(os.path.join(META_DIR, "panchayat_validation_stats.json"), "w", encoding="utf-8") as sf:
        json.dump(stats, sf, indent=2)
    print("PANCHAYAT PIPELINE COMPLETE:", {k: v for k, v in stats.items() if k != "by_state"}, flush=True)


if __name__ == "__main__":
    main()
