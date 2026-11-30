"""Pan-India Hierarchical GIS Service & LGD Crosswalk.

Provides lazy-loaded, memory-efficient access to validated EPSG:4326 GeoJSON
shards stored under `data/processed/simplified/` and `data/boundaries/india/`
without duplicating large datasets inside Vite `public/`.
"""

from __future__ import annotations

import json
import os
import re
from functools import lru_cache
from typing import Any

from shapely.geometry import Point, shape as shp_shape

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUBLIC_DATA_DIR = os.path.join(BASE_DIR, "public", "data")
PUBLIC_STATES_PATH = os.path.join(PUBLIC_DATA_DIR, "india_states.geojson")
PUBLIC_DISTRICTS_DIR = os.path.join(PUBLIC_DATA_DIR, "districts")
PUBLIC_PANCHAYATS_PATH = os.path.join(PUBLIC_DATA_DIR, "panchayats.geojson")

PAN_DATA_DIR = os.path.join(BASE_DIR, "data")
BOUNDARIES_INDIA_DIR = os.path.join(PAN_DATA_DIR, "boundaries", "india")
SIMPLIFIED_DIR = os.path.join(PAN_DATA_DIR, "processed", "simplified")
META_DIR = os.path.join(PAN_DATA_DIR, "metadata")

DISTRICTS_BY_STATE_DIR = os.path.join(SIMPLIFIED_DIR, "districts_by_state")
BLOCKS_BY_DISTRICT_DIR = os.path.join(SIMPLIFIED_DIR, "blocks_by_district")
SUBDISTRICTS_BY_DISTRICT_DIR = os.path.join(SIMPLIFIED_DIR, "subdistricts_by_district")
PANCHAYATS_BY_BLOCK_DIR = os.path.join(SIMPLIFIED_DIR, "panchayats_by_block")
PANCHAYATS_BY_DISTRICT_DIR = os.path.join(SIMPLIFIED_DIR, "panchayats_by_district")
VILLAGES_BY_BLOCK_DIR = os.path.join(SIMPLIFIED_DIR, "villages_by_block")
VILLAGES_BY_DISTRICT_DIR = os.path.join(SIMPLIFIED_DIR, "villages_by_district")

# Known public Census/DataMeet -> LGD state code crosswalk overrides
STATE_NAME_TO_LGD_OVERRIDE = {
    "dadraandnagarhavelianddamananddiu": "38",
    "thedadraandnagarhavelianddamananddiu": "38",
    "dnhanddd": "38",
    "andamanandnicobar": "35",
    "andamanandnicobarislands": "35",
    "jammuandkashmir": "1",
    "delhi": "7",
    "nctofdelhi": "7",
}
PUBLIC_STATE_CODE_TO_LGD = {
    "26": "38",  # DNH & DD
    "37": "28",  # Andhra Pradesh pre-Telangana Census vs LGD 28
    "38": "37",  # Ladakh
}


def norm_name(val: Any) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(val or "").lower().replace("&", "and"))


def clean_code(val: Any) -> str:
    s = str(val or "").strip()
    if s in ("", "0", "nan", "None", "null"):
        return ""
    try:
        return str(int(float(s)))
    except ValueError:
        return s


@lru_cache(maxsize=512)
def load_shard_json(path: str) -> dict[str, Any] | None:
    if not path or not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def _get_public_state_lookup() -> dict[str, dict[str, Any]]:
    by_lgd: dict[str, dict[str, Any]] = {}
    by_pub_id: dict[str, dict[str, Any]] = {}
    by_slug: dict[str, dict[str, Any]] = {}
    by_norm: dict[str, dict[str, Any]] = {}

    meta = load_shard_json(os.path.join(META_DIR, "administrative_codes.json")) or {}
    lgd_states = meta.get("states", [])
    lgd_by_norm = {norm_name(s["stateName"]): s for s in lgd_states}

    pub_gj = load_shard_json(PUBLIC_STATES_PATH) or {"features": []}
    for feat in pub_gj.get("features", []):
        p = feat.get("properties", {})
        pub_id = str(p.get("id", ""))
        slug = str(p.get("slug", ""))
        name = str(p.get("name", ""))
        n = norm_name(name)
        lgd_sc = STATE_NAME_TO_LGD_OVERRIDE.get(n)
        if not lgd_sc and n in lgd_by_norm:
            lgd_sc = lgd_by_norm[n]["stateCode"]
        if not lgd_sc:
            c = clean_code(pub_id)
            lgd_sc = PUBLIC_STATE_CODE_TO_LGD.get(c, c)
        entry = {
            "publicId": pub_id,
            "slug": slug,
            "name": name,
            "lgdStateCode": lgd_sc,
            "type": p.get("type"),
            "climate": {
                "clusterId": p.get("clusterId"),
                "clusterName": p.get("clusterName"),
                "clusterColor": p.get("clusterColor"),
                "annualRainfallMm": p.get("annualRainfallMm"),
                "meanTempC": p.get("meanTempC"),
                "meanHumidityPct": p.get("meanHumidityPct"),
            },
        }
        by_lgd[lgd_sc] = entry
        if pub_id:
            by_pub_id[pub_id] = entry
            by_pub_id[clean_code(pub_id)] = entry
        if slug:
            by_slug[slug.lower()] = entry
        if n:
            by_norm[n] = entry

    return {
        "by_lgd": by_lgd,
        "by_pub_id": by_pub_id,
        "by_slug": by_slug,
        "by_norm": by_norm,
        "lgd_states": lgd_states,
        "lgd_districts": meta.get("districts", []),
    }


@lru_cache(maxsize=1)
def _get_lgd_district_geoms() -> dict[str, list[dict[str, Any]]]:
    """Load validated LGD district polygons grouped by LGD stateCode for deterministic crosswalk."""
    by_sc: dict[str, list[dict[str, Any]]] = {}
    gj = load_shard_json(os.path.join(BOUNDARIES_INDIA_DIR, "districts.geojson")) or {"features": []}
    for feat in gj.get("features", []):
        p = feat.get("properties", {})
        sc = clean_code(p.get("stateCode"))
        dc = clean_code(p.get("code"))
        geom = shp_shape(feat["geometry"]) if feat.get("geometry") else None
        by_sc.setdefault(sc, []).append(
            {
                "code": dc,
                "name": str(p.get("name", "")),
                "normName": norm_name(p.get("name", "")),
                "stateCode": sc,
                "geom": geom,
                "centroid": geom.representative_point() if geom is not None else None,
            }
        )
    return by_sc


def resolve_lgd_state_code(state_id: str | None = None, state: str | None = None) -> tuple[str | None, dict[str, Any] | None]:
    lk = _get_public_state_lookup()
    if state:
        s_low = state.strip().lower()
        if s_low in lk["by_slug"]:
            e = lk["by_slug"][s_low]
            return e["lgdStateCode"], e
        sn = norm_name(state)
        if sn in lk["by_norm"]:
            e = lk["by_norm"][sn]
            return e["lgdStateCode"], e
        if sn in STATE_NAME_TO_LGD_OVERRIDE:
            sc = STATE_NAME_TO_LGD_OVERRIDE[sn]
            return sc, lk["by_lgd"].get(sc)
    if state_id:
        raw = str(state_id).strip()
        # Priority 1: public stateId when explicitly passed via existing frontend (e.g. '37' AP -> LGD '28')
        if raw in lk["by_pub_id"]:
            e = lk["by_pub_id"][raw]
            return e["lgdStateCode"], e
        c = clean_code(raw)
        if c in lk["by_pub_id"]:
            e = lk["by_pub_id"][c]
            return e["lgdStateCode"], e
        if c in lk["by_lgd"]:
            return c, lk["by_lgd"][c]
        if c:
            return c, None
    return None, None


def _find_public_district_feature(district_uid: str | None, district_code: str | None, district_name: str | None, state_slug: str | None) -> dict[str, Any] | None:
    files = []
    if state_slug:
        fp = os.path.join(PUBLIC_DISTRICTS_DIR, f"{state_slug}.geojson")
        if os.path.exists(fp):
            files.append(fp)
    if not files and os.path.isdir(PUBLIC_DISTRICTS_DIR):
        files = [os.path.join(PUBLIC_DISTRICTS_DIR, fn) for fn in os.listdir(PUBLIC_DISTRICTS_DIR) if fn.endswith(".geojson")]

    dn = norm_name(district_name) if district_name else ""
    dc = clean_code(district_code) if district_code else ""
    for fp in files:
        gj = load_shard_json(fp) or {"features": []}
        for f in gj.get("features", []):
            p = f.get("properties", {})
            if district_uid and p.get("uid") == district_uid:
                return f
            if district_code and str(p.get("dtCode")) == str(district_code):
                return f
            if dc and clean_code(p.get("dtCode")) == dc:
                return f
            if dn and norm_name(p.get("name")) == dn:
                return f
    return None


def resolve_lgd_district_codes(
    district_uid: str | None = None,
    district_code: str | None = None,
    district_name: str | None = None,
    state_id: str | None = None,
    state: str | None = None,
) -> tuple[str | None, list[str], str]:
    """Resolve any public/Census/LGD district identifier into all overlapping LGD district codes."""
    if not state_id and district_uid and "::" in district_uid:
        state_id = district_uid.split("::")[0]

    lgd_sc, st_entry = resolve_lgd_state_code(state_id=state_id, state=state)
    pub_slug = st_entry["slug"] if st_entry else None
    lgd_geoms_by_sc = _get_lgd_district_geoms()

    pub_feat = _find_public_district_feature(district_uid, district_code, district_name, pub_slug)
    resolved_label = ""
    if pub_feat:
        pp = pub_feat.get("properties", {})
        resolved_label = str(pp.get("name", ""))
        if not lgd_sc:
            lgd_sc, _ = resolve_lgd_state_code(state_id=str(pp.get("stateCode", "")), state=pp.get("state"))
        cands = lgd_geoms_by_sc.get(lgd_sc or "", [])
        # Special case: unified public Delhi polygon (07-01) maps to all 11 LGD Delhi districts
        if str(pp.get("dtCode")) == "07-01" or (lgd_sc == "7" and len(cands) > 1 and resolved_label.lower() == "delhi"):
            return lgd_sc, [c["code"] for c in cands], resolved_label

        dc = clean_code(pp.get("dtCode"))
        dn = norm_name(pp.get("name"))
        exact = [c["code"] for c in cands if c["code"] == dc or c["normName"] == dn]
        # Also include any newer LGD split districts whose representative point lies inside this public district polygon
        matched = list(exact)
        try:
            pub_geom = shp_shape(pub_feat["geometry"])
            pt = Point(float(pp["lon"]), float(pp["lat"]))
            for c in cands:
                if c["code"] in matched:
                    continue
                if c["geom"] is not None and c["geom"].contains(pt):
                    matched.append(c["code"])
                elif c["centroid"] is not None and pub_geom.contains(c["centroid"]):
                    matched.append(c["code"])
        except Exception:
            pass
        if matched:
            return lgd_sc, matched, resolved_label

    # Direct LGD district code or name lookup
    raw_dc = clean_code(district_code) or clean_code(district_uid)
    dn = norm_name(district_name or (district_code if district_code and not district_code.isdigit() else ""))
    search_scs = [lgd_sc] if lgd_sc else list(lgd_geoms_by_sc.keys())
    for sc in search_scs:
        for c in lgd_geoms_by_sc.get(sc, []):
            if raw_dc and c["code"] == raw_dc:
                return sc, [c["code"]], c["name"]
            if dn and c["normName"] == dn:
                return sc, [c["code"]], c["name"]

    return lgd_sc, ([raw_dc] if raw_dc else []), (district_name or raw_dc or "")


def _build_enriched_states() -> dict[str, Any]:
    gj = load_shard_json(os.path.join(BOUNDARIES_INDIA_DIR, "states.geojson"))
    pub_gj = load_shard_json(PUBLIC_STATES_PATH) or {"features": []}
    pub_by_slug = {str(f["properties"].get("slug", "")).lower(): f["properties"] for f in pub_gj.get("features", [])}
    cov = load_shard_json(os.path.join(META_DIR, "coverage_report.json")) or {}
    cov_by_sc = {str(s["stateCode"]): s for s in cov.get("states", [])}

    if not gj:
        return pub_gj

    lk = _get_public_state_lookup()
    features = []
    for f in gj.get("features", []):
        p = dict(f.get("properties", {}))
        sc = clean_code(p.get("code") or p.get("stateCode"))
        pub_info = lk["by_lgd"].get(sc)
        slug = pub_info["slug"] if pub_info else p.get("name", "").lower().replace(" ", "-")
        pub_props = pub_by_slug.get(slug, {})
        cov_row = cov_by_sc.get(sc, {})
        merged_props = {
            **pub_props,
            **p,
            "lgdCode": sc,
            "stateCode": sc,
            "publicId": pub_info["publicId"] if pub_info else sc,
            "slug": slug,
            "coverageStatus": cov_row.get("validationStatus", "Partial Coverage"),
            "districtsValid": cov_row.get("districts", {}).get("validPolygons", p.get("districtCount", 0)),
            "blocksValid": cov_row.get("blocks", {}).get("validPolygons", 0),
            "subdistrictsValid": cov_row.get("subdistricts", {}).get("validPolygons", 0),
            "panchayatsValid": cov_row.get("panchayats", {}).get("validPolygons", 0),
            "villagesValid": cov_row.get("villages", {}).get("validPolygons", 0),
        }
        features.append({"type": "Feature", "properties": merged_props, "geometry": f["geometry"]})
    return {
        "type": "FeatureCollection",
        "metadata": {
            "level": "states",
            "crs": "EPSG:4326",
            "featureCount": len(features),
            "source": "LGD / Bharatmaps State Boundary (Validated & Simplified)",
        },
        "features": features,
    }


def _collect_features_from_shards(shard_dir: str, lgd_dist_codes: list[str]) -> list[dict[str, Any]]:
    feats: list[dict[str, Any]] = []
    seen_codes: set[str] = set()
    for dc in lgd_dist_codes:
        fp = os.path.join(shard_dir, f"{dc}.geojson")
        gj = load_shard_json(fp)
        if not gj:
            continue
        for f in gj.get("features", []):
            code = str(f.get("properties", {}).get("code", ""))
            key = f"{dc}::{code}"
            if key not in seen_codes:
                seen_codes.add(key)
                feats.append(f)
    return feats


def _strip_block_suffix(val: str | None) -> str:
    s = str(val or "").strip()
    if s.startswith("BLK::"):
        parts = s.split("::")
        s = parts[-1] if len(parts) >= 3 else s
    s = s.replace("-", " ")
    s = re.sub(r"\b(block\s+panchayat|grama\s+panchayat|block|taluk|tehsil|mandal)\b", "", s, flags=re.I)
    return norm_name(s)


def get_blocks_or_subdistricts(
    layer: str,  # "blocks" | "subdistricts"
    district_uid: str | None = None,
    district_code: str | None = None,
    district_name: str | None = None,
    state_id: str | None = None,
    state: str | None = None,
) -> dict[str, Any]:
    lgd_sc, lgd_dcs, label = resolve_lgd_district_codes(
        district_uid=district_uid,
        district_code=district_code,
        district_name=district_name,
        state_id=state_id,
        state=state,
    )
    shard_dir = BLOCKS_BY_DISTRICT_DIR if layer == "blocks" else SUBDISTRICTS_BY_DISTRICT_DIR
    feats = _collect_features_from_shards(shard_dir, lgd_dcs) if lgd_dcs else []

    lk = _get_public_state_lookup()
    st_entry = lk["by_lgd"].get(lgd_sc or "")
    pub_state_id = st_entry["publicId"] if st_entry else (lgd_sc or "")
    pub_state_name = st_entry["name"] if st_entry else ""

    items = []
    for f in feats:
        p = f.get("properties", {})
        c = str(p.get("code", ""))
        nm = str(p.get("name", ""))
        dc_val = str(p.get("districtLgdCode") or p.get("parentCode") or "")
        gp_count = 0
        if layer == "blocks" and c:
            gp_gj = load_shard_json(os.path.join(PANCHAYATS_BY_BLOCK_DIR, f"{c}.geojson"))
            if gp_gj:
                gp_count = len(gp_gj.get("features", []))
        items.append(
            {
                "id": c,
                "blockId": c,
                "code": c,
                "lgdCode": p.get("lgdCode"),
                "lgdMatched": bool(p.get("lgdMatched", False)),
                "name": nm,
                "districtId": district_uid or dc_val,
                "dtCode": district_code or dc_val,
                "districtCode": dc_val,
                "districtName": str(p.get("districtName") or label),
                "stateId": pub_state_id,
                "stateCode": str(p.get("stateCode") or lgd_sc or ""),
                "stateName": pub_state_name or str(p.get("stateName") or ""),
                "panchayatCount": gp_count,
                "lat": p.get("lat"),
                "lon": p.get("lon"),
                "areaKm2": p.get("areaKm2"),
                "climate": p.get("climate"),
            }
        )
    items.sort(key=lambda x: x["name"])

    key_name = "blocks" if layer == "blocks" else "subdistricts"
    reason = None if feats else f"No verified {layer} polygons available for {label or 'this selection'}."
    return {
        "type": "FeatureCollection",
        "available": len(feats) > 0,
        "districtId": district_uid or (lgd_dcs[0] if lgd_dcs else ""),
        "dtCode": district_code or (lgd_dcs[0] if lgd_dcs else ""),
        "stateId": pub_state_id,
        "stateCode": lgd_sc,
        "stateName": pub_state_name,
        "districtName": label,
        "lgdDistrictCodes": lgd_dcs,
        "count": len(feats),
        "message": reason,
        key_name: items,
        "metadata": {
            "level": layer,
            "crs": "EPSG:4326",
            "source": f"LGD / Bharatmaps {layer.capitalize()} Boundary",
            "featureCount": len(feats),
            "coarseGridWarning": True,
            "reason": reason,
        },
        "features": feats,
    }


def _phonetic_norm(val: str) -> str:
    s = re.sub(r"(yy|y|ee|i)", "i", val)
    s = re.sub(r"(oo|u)", "u", s)
    return s


@lru_cache(maxsize=1)
def _get_pri_directory_df():
    path = os.path.join(PAN_DATA_DIR, "raw", "lgd_tables", "gp_mapping.parquet")
    if not os.path.exists(path):
        return None
    try:
        import pandas as pd
        df = pd.read_parquet(
            path,
            columns=["district_code", "district_name", "subdistrict_name", "local_body_code", "local_body_name"]
        ).drop_duplicates("local_body_code")
        df["norm_district"] = df["district_name"].fillna("").astype(str).apply(norm_name)
        df["clean_dt_code"] = df["district_code"].fillna("").astype(str).apply(clean_code)
        df["norm_subdistrict"] = df["subdistrict_name"].fillna("").astype(str).apply(norm_name)
        return df
    except Exception as exc:
        print(f"[pan_india_gis] Error loading pri directory: {exc}")
        return None


def _get_directory_panchayat_records(
    district_codes: list[str],
    district_name: str | None = None,
    target_block: str | None = None,
) -> list[dict[str, Any]]:
    df = _get_pri_directory_df()
    if df is None:
        return []

    dn = norm_name(district_name) if district_name else ""
    sub_df = None

    if dn:
        sub_df = df[df["norm_district"] == dn]
    if (sub_df is None or sub_df.empty) and district_codes:
        clean_dcs = set(clean_code(c) for c in district_codes if clean_code(c))
        sub_df = df[df["clean_dt_code"].isin(clean_dcs)]

    if sub_df is None or sub_df.empty:
        return []

    if target_block:
        tbn = norm_name(_strip_block_suffix(target_block))
        if tbn:
            sub_df = sub_df[sub_df["norm_subdistrict"].str.contains(tbn, regex=False)]

    records = []
    for row in sub_df.itertuples(index=False):
        lbc = str(row.local_body_code)
        records.append({
            "id": lbc,
            "code": lbc,
            "lgdCode": lbc,
            "lgdMatched": True,
            "name": str(row.local_body_name),
            "district": str(row.district_name or district_name or ""),
            "block": str(row.subdistrict_name or ""),
            "blockCode": "",
            "hasGeometry": False,
            "isRecordOnly": True,
            "message": "Panchayat record available — verified GIS boundary unavailable.",
            "lat": None,
            "lon": None,
            "areaKm2": None,
            "clusterId": None,
            "clusterName": "Administrative Record (No GIS)",
            "clusterColor": "#64748B",
            "annualRainfallMm": None,
            "swMonsoonMm": None,
            "neMonsoonMm": None,
            "meanTempC": None,
            "meanHumidityPct": None,
        })
    records.sort(key=lambda x: x["name"])
    return records


def _match_kerala_block_panchayats(block_code: str | None, block_name: str | None, district_name: str | None) -> list[dict[str, Any]]:
    gj = load_shard_json(PUBLIC_PANCHAYATS_PATH) or {"features": []}
    b_raw = block_name or block_code
    bn = ""
    if b_raw and b_raw not in ("ALL", "all", "none", "None"):
        bn = _phonetic_norm(_strip_block_suffix(b_raw))
    dn = ""
    if district_name and district_name not in ("ALL", "all", "none", "None"):
        dn = _phonetic_norm(norm_name(district_name))
    out = []
    for f in gj.get("features", []):
        p = f.get("properties", {})
        if dn and _phonetic_norm(norm_name(p.get("district"))) != dn:
            continue
        if bn:
            pbn = _phonetic_norm(_strip_block_suffix(p.get("block")))
            if pbn != bn and bn not in pbn and pbn not in bn:
                continue
        out.append(
            {
                "type": "Feature",
                "properties": {
                    **p,
                    "code": str(p.get("id", "")),
                    "lgdCode": None,
                    "lgdMatched": False,
                    "level": "panchayats",
                    "stateCode": "32",
                    "stateName": "KERALA",
                    "districtName": p.get("district"),
                    "blockName": p.get("block"),
                    "parentCode": p.get("block"),
                    "hasGeometry": True,
                    "isRecordOnly": False,
                    "source": "LSGD Kerala (0.28 deg ERA5 2025)",
                    "climate": {
                        "available": True,
                        "annualRainfallMm": p.get("annualRainfallMm"),
                        "swMonsoonMm": p.get("swMonsoonMm"),
                        "neMonsoonMm": p.get("neMonsoonMm"),
                        "meanTempC": p.get("meanTempC"),
                        "meanHumidityPct": p.get("meanHumidityPct"),
                        "clusterId": p.get("clusterId"),
                        "clusterName": p.get("clusterName"),
                        "clusterColor": p.get("clusterColor"),
                        "sourceResolution": "0.28 deg (~31 km) Open-Meteo ERA5 2025",
                        "isCoarseGridWarning": False,
                    },
                },
                "geometry": f["geometry"],
            }
        )
    return out


def get_panchayats_layer(
    block_code: str | None = None,
    block_name: str | None = None,
    district_uid: str | None = None,
    district_code: str | None = None,
    district_name: str | None = None,
    state_id: str | None = None,
    state: str | None = None,
    page: int = 1,
    limit: int = 2000,
) -> dict[str, Any]:
    if block_code in ("ALL", "all", "none", "None", ""):
        block_code = None
    if block_name in ("ALL", "all", "none", "None", ""):
        block_name = None
    if district_uid in ("ALL", "all", "none", "None", ""):
        district_uid = None
    if district_code in ("ALL", "all", "none", "None", ""):
        district_code = None
    if district_name in ("ALL", "all", "none", "None", ""):
        district_name = None
    if state_id in ("ALL", "all", "none", "None", ""):
        state_id = None
    if state in ("ALL", "all", "none", "None", ""):
        state = None

    lgd_sc, lgd_dcs, dist_label = resolve_lgd_district_codes(
        district_uid=district_uid,
        district_code=district_code,
        district_name=district_name,
        state_id=state_id,
        state=state,
    )
    feats: list[dict[str, Any]] = []
    bc = clean_code(block_code)
    # For Kerala (lgd_sc == "32"), authoritative 941-GP LSGD dataset carries full ERA5 0.28° telemetry
    if lgd_sc == "32":
        kerala_feats = _match_kerala_block_panchayats(block_code, block_name, dist_label or district_name)
        if kerala_feats:
            feats = kerala_feats

    if not feats and bc:
        blk_gj = load_shard_json(os.path.join(PANCHAYATS_BY_BLOCK_DIR, f"{bc}.geojson"))
        if blk_gj:
            feats = list(blk_gj.get("features", []))

    target_bn = _strip_block_suffix(block_name or ("" if bc else block_code))
    if not feats and target_bn:
        for dc in lgd_dcs:
            dgj = load_shard_json(os.path.join(PANCHAYATS_BY_DISTRICT_DIR, f"{dc}.geojson"))
            if not dgj:
                continue
            for f in dgj.get("features", []):
                pbn = _strip_block_suffix(f.get("properties", {}).get("blockName"))
                if pbn and (pbn == target_bn or pbn in target_bn or target_bn in pbn):
                    feats.append(f)

    if not feats and not block_code and not block_name and lgd_dcs:
        feats = _collect_features_from_shards(PANCHAYATS_BY_DISTRICT_DIR, lgd_dcs)

    total = len(feats)

    # Check directory records if GIS polygons are unavailable for this district
    if total == 0 and (lgd_dcs or dist_label or district_name):
        dir_recs = _get_directory_panchayat_records(
            district_codes=lgd_dcs,
            district_name=dist_label or district_name,
            target_block=target_bn,
        )
        if dir_recs:
            start = max(0, (page - 1) * limit)
            paged_dir = dir_recs[start : start + limit]
            return {
                "type": "FeatureCollection",
                "available": True,
                "hasGeometry": False,
                "isRecordOnly": True,
                "blockId": block_code or bc or "",
                "blockName": block_name or "",
                "districtName": dist_label or district_name or "",
                "dtCode": district_code or (lgd_dcs[0] if lgd_dcs else ""),
                "total": len(dir_recs),
                "page": page,
                "limit": limit,
                "count": len(paged_dir),
                "panchayats": paged_dir,
                "message": "Panchayat record available — verified GIS boundary unavailable.",
                "metadata": {
                    "level": "panchayats",
                    "crs": "EPSG:4326",
                    "source": "LGD Official Administrative Directory",
                    "hasGeometry": False,
                    "isRecordOnly": True,
                    "reason": "Panchayat record available — verified GIS boundary unavailable.",
                },
                "features": [],
            }

    start = max(0, (page - 1) * limit)
    paged = feats[start : start + limit]

    items = []
    for f in paged:
        p = f.get("properties", {})
        c = str(p.get("code") or p.get("id") or "")
        clim = p.get("climate") or {}
        items.append(
            {
                "id": str(p.get("id") or c),
                "code": c,
                "lgdCode": p.get("lgdCode") or c,
                "lgdMatched": bool(p.get("lgdMatched", False)),
                "hasGeometry": True,
                "isRecordOnly": False,
                "name": str(p.get("name", "")),
                "district": str(p.get("districtName") or p.get("district") or dist_label),
                "block": str(p.get("blockName") or p.get("block") or block_name or ""),
                "blockCode": str(p.get("blockCode") or bc or ""),
                "lat": p.get("lat"),
                "lon": p.get("lon"),
                "areaKm2": p.get("areaKm2"),
                "clusterId": p.get("clusterId") if p.get("clusterId") is not None else clim.get("clusterId"),
                "clusterName": p.get("clusterName") or clim.get("clusterName"),
                "clusterColor": p.get("clusterColor") or clim.get("clusterColor"),
                "annualRainfallMm": p.get("annualRainfallMm") if p.get("annualRainfallMm") is not None else clim.get("annualRainfallMm"),
                "swMonsoonMm": p.get("swMonsoonMm") if p.get("swMonsoonMm") is not None else clim.get("swMonsoonMm"),
                "neMonsoonMm": p.get("neMonsoonMm") if p.get("neMonsoonMm") is not None else clim.get("neMonsoonMm"),
                "meanTempC": p.get("meanTempC") if p.get("meanTempC") is not None else clim.get("meanTempC"),
                "maxTempC": p.get("maxTempC"),
                "minTempC": p.get("minTempC"),
                "meanHumidityPct": p.get("meanHumidityPct") if p.get("meanHumidityPct") is not None else clim.get("meanHumidityPct"),
                "rainyDays": p.get("rainyDays"),
                "heavyRainDays": p.get("heavyRainDays"),
                "maxDailyRainMm": p.get("maxDailyRainMm"),
                "rainZScore": p.get("rainZScore"),
                "tempZScore": p.get("tempZScore"),
                "monthlyRain": p.get("monthlyRain"),
                "monthlyTmean": p.get("monthlyTmean"),
                "monthlyRh": p.get("monthlyRh"),
                "era5GridCell": p.get("era5GridCell"),
                "climate": clim,
            }
        )
    items.sort(key=lambda x: x["name"])

    reason = None
    if total == 0:
        reason = (
            f"Gram Panchayat boundary polygons are not published in LGD / Bharatmaps for "
            f"{dist_label or state or 'this region'} (e.g. Sixth Schedule Councils, Urban UTs, or unmapped Himalayan rural local bodies)."
        )

    return {
        "type": "FeatureCollection",
        "available": total > 0,
        "blockId": block_code or bc or "",
        "blockName": block_name or (paged[0]["properties"].get("blockName") if paged else ""),
        "districtName": dist_label,
        "dtCode": district_code or (lgd_dcs[0] if lgd_dcs else ""),
        "total": total,
        "page": page,
        "limit": limit,
        "count": len(paged),
        "panchayats": items,
        "message": reason,
        "metadata": {
            "level": "panchayats",
            "crs": "EPSG:4326",
            "source": "LSGD Kerala (941 GPs) + LGD / Bharatmaps GramPanchayat_Boundary",
            "coarseGridWarning": lgd_sc != "32",
            "reason": reason,
        },
        "features": paged,
    }


def get_villages_layer(
    parent_code: str | None = None,
    block_code: str | None = None,
    district_uid: str | None = None,
    district_code: str | None = None,
    district_name: str | None = None,
    state_id: str | None = None,
    state: str | None = None,
    page: int = 1,
    limit: int = 400,
) -> dict[str, Any]:
    gp_idx = load_shard_json(os.path.join(META_DIR, "gp_to_block_village_index.json")) or {}
    pc = clean_code(parent_code)
    bc = clean_code(block_code)
    feats: list[dict[str, Any]] = []

    if pc and pc in gp_idx:
        for bcode in gp_idx[pc]:
            bgj = load_shard_json(os.path.join(VILLAGES_BY_BLOCK_DIR, f"{bcode}.geojson"))
            if bgj:
                for f in bgj.get("features", []):
                    if clean_code(f.get("properties", {}).get("gpCode")) == pc:
                        feats.append(f)

    if not feats and (bc or pc):
        target_b = bc or pc
        bgj = load_shard_json(os.path.join(VILLAGES_BY_BLOCK_DIR, f"{target_b}.geojson"))
        if bgj:
            feats = list(bgj.get("features", []))

    if not feats and (district_uid or district_code or district_name or pc):
        lgd_sc, lgd_dcs, _ = resolve_lgd_district_codes(
            district_uid=district_uid,
            district_code=district_code or pc,
            district_name=district_name,
            state_id=state_id,
            state=state,
        )
        if lgd_dcs:
            feats = _collect_features_from_shards(VILLAGES_BY_DISTRICT_DIR, lgd_dcs)
        if not feats and lgd_sc == "1":
            s1 = load_shard_json(os.path.join(VILLAGES_BY_DISTRICT_DIR, "state_1.geojson"))
            if s1:
                feats = list(s1.get("features", []))

    total = len(feats)
    start = max(0, (page - 1) * limit)
    paged = feats[start : start + limit]
    items = sorted(
        [
            {
                "id": str(f["properties"].get("code", "")),
                "code": str(f["properties"].get("code", "")),
                "lgdCode": f["properties"].get("lgdCode"),
                "name": str(f["properties"].get("name", "")),
                "gpCode": str(f["properties"].get("gpCode") or ""),
                "blockCode": str(f["properties"].get("blockCode") or ""),
                "districtName": str(f["properties"].get("districtName") or ""),
                "lat": f["properties"].get("lat"),
                "lon": f["properties"].get("lon"),
                "areaKm2": f["properties"].get("areaKm2"),
                "climate": f["properties"].get("climate"),
            }
            for f in paged
        ],
        key=lambda x: x["name"],
    )

    return {
        "type": "FeatureCollection",
        "available": total > 0,
        "total": total,
        "page": page,
        "limit": limit,
        "count": len(paged),
        "villages": items,
        "metadata": {
            "level": "villages",
            "crs": "EPSG:4326",
            "source": "LGD / Bharatmaps Village_Boundary + ISRO Bhuvan (J&K Villages)",
            "coarseGridWarning": True,
            "reason": None if total > 0 else "No village boundary polygon shard is available for this parent administrative unit.",
        },
        "features": paged,
    }


def get_pan_india_coverage() -> dict[str, Any]:
    cov = load_shard_json(os.path.join(META_DIR, "coverage_report.json"))
    cat = load_shard_json(os.path.join(META_DIR, "source_catalog.json"))
    lk = _get_public_state_lookup()

    if not cov:
        return {"statesTotal": 36, "states": [], "totals": {}, "tiers": {}, "coveredStates": [], "statesNeedingSubDistrictData": [], "sourceCatalog": []}

    states_rows = cov.get("states", [])
    totals = cov.get("totals", {})
    blk_states = [s["stateName"] for s in states_rows if s.get("blocks", {}).get("validPolygons", 0) > 0]
    gp_states = [s["stateName"] for s in states_rows if s.get("panchayats", {}).get("validPolygons", 0) > 0]
    vil_states = [s["stateName"] for s in states_rows if s.get("villages", {}).get("validPolygons", 0) > 0]

    covered_states = []
    needing_states = []
    for s in states_rows:
        pub_info = lk["by_lgd"].get(str(s["stateCode"]))
        entry = {
            "stateId": pub_info["publicId"] if pub_info else str(s["stateCode"]),
            "stateCode": str(s["stateCode"]),
            "slug": pub_info["slug"] if pub_info else s["stateName"].lower().replace(" ", "-"),
            "name": s["stateName"],
            "type": s["type"],
            "districtCount": s["districts"]["validPolygons"],
            "blockCount": s["blocks"]["validPolygons"],
            "subdistrictCount": s["subdistricts"]["validPolygons"],
            "panchayatCount": s["panchayats"]["validPolygons"],
            "villageCount": s["villages"]["validPolygons"],
            "hasBlockData": s["blocks"]["validPolygons"] > 0,
            "hasSubdistrictData": s["subdistricts"]["validPolygons"] > 0,
            "hasPanchayatData": s["panchayats"]["validPolygons"] > 0,
            "hasVillageData": s["villages"]["validPolygons"] > 0,
            "validationStatus": s["validationStatus"],
            "lgdMatchPct": s["lgdMatchPct"],
        }
        if entry["hasBlockData"] and entry["hasPanchayatData"]:
            covered_states.append(entry)
        else:
            needing_states.append(entry)

    tiers = {
        "national": {
            "available": totals.get("states", 0) > 0,
            "covered": totals.get("states", 0),
            "total": 36,
            "directoryRecords": totals.get("states", 0),
            "validPolygons": totals.get("states", 0),
            "label": f"{totals.get('states', 0)} / 36 States & UTs",
        },
        "district": {
            "available": totals.get("districtsValid", 0) > 0,
            "directoryRecords": totals.get("districtsDirectory", 0),
            "validPolygons": totals.get("districtsValid", 0),
            "lgdMatched": totals.get("districtsLgdMatched", 0),
            "climateUnits": 737,
            "covered": totals.get("districtsValid", 0),
            "total": totals.get("districtsDirectory", 0),
            "label": f"{totals.get('districtsValid', 0)} valid polygons / {totals.get('districtsDirectory', 0)} LGD directory records",
        },
        "block": {
            "available": totals.get("blocksValid", 0) > 0,
            "partial": totals.get("blocksValid", 0) < totals.get("blocksDirectory", 0),
            "directoryRecords": totals.get("blocksDirectory", 0),
            "validPolygons": totals.get("blocksValid", 0),
            "lgdMatched": totals.get("blocksLgdMatched", 0),
            "parentMatched": totals.get("blocksParentMatched", 0),
            "coveredDistricts": totals.get("districtsValid", 0),
            "totalDistricts": totals.get("districtsDirectory", 0),
            "totalBlocks": totals.get("blocksValid", 0),
            "coveredStates": blk_states,
            "label": f"{totals.get('blocksValid', 0):,} valid polygons / {totals.get('blocksDirectory', 0):,} directory blocks ({len(blk_states)}/36 states)",
        },
        "subdistrict": {
            "available": totals.get("subdistrictsValid", 0) > 0,
            "partial": totals.get("subdistrictsValid", 0) < totals.get("subdistrictsDirectory", 0),
            "directoryRecords": totals.get("subdistrictsDirectory", 0),
            "validPolygons": totals.get("subdistrictsValid", 0),
            "lgdMatched": totals.get("subdistrictsLgdMatched", 0),
            "label": f"{totals.get('subdistrictsValid', 0):,} valid polygons / {totals.get('subdistrictsDirectory', 0):,} directory sub-districts",
        },
        "panchayat": {
            "available": totals.get("panchayatsValid", 0) > 0,
            "partial": len(gp_states) < 36,
            "directoryRecords": totals.get("panchayatsDirectory", 0),
            "rawShapefileRows": totals.get("panchayatsRawShapefileRows", 0),
            "excludedNonGpRows": totals.get("panchayatsExcludedNonGpRows", 0),
            "validPolygons": totals.get("panchayatsValid", 0),
            "lgdMatched": totals.get("panchayatsLgdMatched", 0),
            "statesVerifiedComplete": totals.get("statesVerifiedCompleteGp", 0),
            "coveredBlocks": totals.get("blocksValid", 0),
            "totalPanchayats": totals.get("panchayatsValid", 0),
            "coveredStates": gp_states,
            "label": f"{totals.get('panchayatsValid', 0):,} valid polygons / {totals.get('panchayatsDirectory', 0):,} LGD GPs ({len(gp_states)}/36 states)",
        },
        "village": {
            "available": totals.get("villagesValid", 0) > 0,
            "partial": len(vil_states) < 36,
            "directoryRecords": totals.get("villagesDirectory", 0),
            "validPolygons": totals.get("villagesValid", 0),
            "lgdMatched": totals.get("villagesLgdMatched", 0),
            "totalVillages": totals.get("villagesValid", 0),
            "coveredStates": vil_states,
            "label": f"{totals.get('villagesValid', 0):,} valid polygons / {totals.get('villagesDirectory', 0):,} directory villages ({len(vil_states)}/36 states)",
        },
    }

    return {
        **cov,
        "tiers": tiers,
        "coveredStates": covered_states,
        "statesNeedingSubDistrictData": needing_states,
        "pendingStatesCount": len(needing_states),
        "pendingDistrictsCount": sum(x["districtCount"] for x in needing_states),
        "sourceCatalog": cat.get("sources", []) if cat else [],
    }


@lru_cache(maxsize=1)
def _get_search_corpus() -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    lk = _get_public_state_lookup()
    st_names = {s["stateCode"]: s["stateName"] for s in lk["lgd_states"]}
    dt_names = {d["districtCode"]: d["districtName"] for d in lk["lgd_districts"]}

    for s in lk["lgd_states"]:
        entries.append(
            {
                "level": "states",
                "code": s["stateCode"],
                "name": s["stateName"],
                "parentName": "India",
                "stateCode": s["stateCode"],
                "norm": norm_name(s["stateName"]),
            }
        )
    for d in lk["lgd_districts"]:
        entries.append(
            {
                "level": "districts",
                "code": d["districtCode"],
                "name": d["districtName"],
                "parentName": st_names.get(d["stateCode"], d.get("stateName", "")),
                "stateCode": d["stateCode"],
                "districtCode": d["districtCode"],
                "norm": norm_name(d["districtName"]),
            }
        )
    for layer, fname, lcode_key in [
        ("blocks", "blocks.geojson", "blockLgdCode"),
        ("subdistricts", "subdistricts.geojson", "subdistrictLgdCode"),
    ]:
        gj = load_shard_json(os.path.join(BOUNDARIES_INDIA_DIR, fname)) or {"features": []}
        for f in gj.get("features", []):
            p = f.get("properties", {})
            nm = str(p.get("name", ""))
            dc = str(p.get("districtLgdCode") or p.get("parentCode") or "")
            sc = str(p.get("stateCode") or "")
            entries.append(
                {
                    "level": layer,
                    "code": str(p.get(lcode_key) or p.get("code") or ""),
                    "name": nm,
                    "parentName": f"{dt_names.get(dc, p.get('districtName', ''))}, {st_names.get(sc, '')}".strip(", "),
                    "stateCode": sc,
                    "districtCode": dc,
                    "lat": p.get("lat"),
                    "lon": p.get("lon"),
                    "norm": norm_name(nm),
                }
            )
    kerala_gj = load_shard_json(PUBLIC_PANCHAYATS_PATH) or {"features": []}
    for f in kerala_gj.get("features", []):
        p = f.get("properties", {})
        nm = str(p.get("name", ""))
        entries.append(
            {
                "level": "panchayats",
                "code": str(p.get("id", "")),
                "name": nm,
                "parentName": f"{p.get('block', '')}, {p.get('district', '')}, Kerala",
                "stateCode": "32",
                "lat": p.get("lat"),
                "lon": p.get("lon"),
                "norm": norm_name(nm),
            }
        )
    return entries


def search_geo_entities(query: str, limit: int = 20) -> list[dict[str, Any]]:
    qn = norm_name(query)
    if len(qn) < 2:
        return []
    corpus = _get_search_corpus()
    prefix_hits = []
    substr_hits = []
    for item in corpus:
        if item["norm"].startswith(qn):
            prefix_hits.append(item)
        elif qn in item["norm"]:
            substr_hits.append(item)
        if len(prefix_hits) >= limit:
            break
    combined = (prefix_hits + substr_hits)[:limit]
    return [{k: v for k, v in row.items() if k != "norm"} for row in combined]
