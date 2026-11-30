import calendar
import concurrent.futures
import glob
import json
import math
import os
import time
import numpy as np
import requests
from shapely.geometry import MultiPolygon, mapping, shape
from shapely.ops import unary_union
from shapely.validation import make_valid
from sklearn.cluster import KMeans
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.preprocessing import StandardScaler

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATES_RAW_DIR = os.path.join(BASE_DIR, "scripts", "_india_maps_tmp", "geojson", "states")
STATE_LIST_PATH = os.path.join(BASE_DIR, "scripts", "_india_maps_tmp", "state-list.json")

NASA_CACHE_PATH = os.path.join(BASE_DIR, "scripts", "_nasa_power_all_india_cache.json")
NOV2026_CACHE_PATH = os.path.join(BASE_DIR, "scripts", "_era5_nov2026_cache.json")
FORECAST_CACHE_PATH = os.path.join(BASE_DIR, "scripts", "_forecast_all_india_cache.json")
CMIP6_CACHE_PATH = os.path.join(BASE_DIR, "scripts", "_cmip6_2027_all_india_cache.json")

OUT_DISTRICTS_DIR = os.path.join(BASE_DIR, "public", "data", "districts")
OUT_YEARS_DIR = os.path.join(BASE_DIR, "public", "data", "years")
OUT_STATES_GEO = os.path.join(BASE_DIR, "public", "data", "india_states.geojson")

HEADERS = {"User-Agent": "MicroClimateAI-AllIndiaPipeline/2.1"}
GRID_STEP = 1.0  # 292 cells covering all 737 Indian districts

UNION_TERRITORIES = {
    "Andaman and Nicobar Islands",
    "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Jammu and Kashmir",
    "Ladakh",
    "Lakshadweep",
    "Puducherry",
}


def round_coords(obj, precision=3):
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            return [round(float(c), precision) for c in obj[:2]]
        return [round_coords(item, precision) for item in obj]
    return obj


def to_polygonal_mapping(geom, precision=3):
    if geom.geom_type == "GeometryCollection":
        polys = [g for g in geom.geoms if g.geom_type in ("Polygon", "MultiPolygon") and not g.is_empty]
        flat = []
        for g in polys:
            if g.geom_type == "Polygon":
                flat.append(g)
            else:
                flat.extend(list(g.geoms))
        if not flat:
            return None
        geom = flat[0] if len(flat) == 1 else MultiPolygon(flat)
    mj = mapping(geom)
    if "coordinates" in mj:
        mj["coordinates"] = round_coords(mj["coordinates"], precision)
    return mj


def grid_key(lat, lon, step=GRID_STEP):
    return (round(round(lat / step) * step, 2), round(round(lon / step) * step, 2))


def load_cache(path):
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def fetch_nasa_power_point(coord):
    lat, lon = coord
    r = requests.get(
        "https://power.larc.nasa.gov/api/temporal/monthly/point",
        params={
            "parameters": "T2M,T2M_MAX,T2M_MIN,PRECTOTCORR,RH2M,WS10M",
            "community": "AG",
            "longitude": lon,
            "latitude": lat,
            "start": 2020,
            "end": 2026,
            "format": "JSON",
        },
        headers=HEADERS,
        timeout=25,
    )
    r.raise_for_status()
    return f"{lat},{lon}", r.json().get("properties", {}).get("parameter", {})


def fetch_all_nasa_power(coords):
    cache = load_cache(NASA_CACHE_PATH)
    missing = [c for c in coords if f"{c[0]},{c[1]}" not in cache]
    if not missing:
        print(f"[NASA-POWER] All {len(coords)} cells already cached.", flush=True)
        return cache

    print(f"[NASA-POWER] Fetching 2020-2026 monthly climate for {len(missing)} grid cells...", flush=True)
    completed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futures = {ex.submit(fetch_nasa_power_point, c): c for c in missing}
        for fut in concurrent.futures.as_completed(futures):
            c = futures[fut]
            try:
                k, data = fut.result()
                cache[k] = data
            except Exception as exc:
                print(f"[NASA-POWER] Failed cell {c}: {exc}", flush=True)
            completed += 1
            if completed % 40 == 0 or completed == len(missing):
                print(f"[NASA-POWER] Progress: {completed}/{len(missing)}", flush=True)
                with open(NASA_CACHE_PATH, "w", encoding="utf-8") as f:
                    json.dump(cache, f)
    return cache


def fetch_openmeteo_batched(url, base_params, coords, cache_path, batch_size=20, sleep_s=1.8, label="OM"):
    cache = load_cache(cache_path)
    missing = [c for c in coords if f"{c[0]},{c[1]}" not in cache]
    if not missing:
        print(f"[{label}] All {len(coords)} cells already cached.", flush=True)
        return cache

    total_batches = (len(missing) + batch_size - 1) // batch_size
    for b_idx in range(0, len(missing), batch_size):
        batch = missing[b_idx : b_idx + batch_size]
        params = dict(base_params)
        params["latitude"] = ",".join(f"{c[0]:.2f}" for c in batch)
        params["longitude"] = ",".join(f"{c[1]:.2f}" for c in batch)

        print(f"[{label}] Batch {b_idx // batch_size + 1}/{total_batches} ({len(batch)} cells)...", flush=True)
        for attempt in range(4):
            try:
                r = requests.get(url, params=params, headers=HEADERS, timeout=60)
                if r.status_code == 429:
                    wait_s = 10 * (attempt + 1)
                    print(f"[{label}] 429 rate-limit; waiting {wait_s}s...", flush=True)
                    time.sleep(wait_s)
                    continue
                r.raise_for_status()
                payload = r.json()
                results = [payload] if isinstance(payload, dict) else payload
                for coord, item in zip(batch, results):
                    cache[f"{coord[0]},{coord[1]}"] = item.get("daily", {})
                with open(cache_path, "w", encoding="utf-8") as cf:
                    json.dump(cache, cf)
                break
            except Exception as exc:
                print(f"[{label}] Attempt {attempt + 1} error: {exc}", flush=True)
                time.sleep(3 * (attempt + 1))
        if b_idx + batch_size < len(missing):
            time.sleep(sleep_s)
    return cache


def valid_nasa_val(v):
    return v is not None and float(v) > -900.0


def build_nasa_year_stats(nasa_params, year, nov2026_daily=None):
    if not nasa_params or "T2M" not in nasa_params:
        return None
    t2m = nasa_params.get("T2M", {})
    tmax_p = nasa_params.get("T2M_MAX", {})
    tmin_p = nasa_params.get("T2M_MIN", {})
    prec = nasa_params.get("PRECTOTCORR", {})
    rh2m = nasa_params.get("RH2M", {})
    ws10 = nasa_params.get("WS10M", {})

    m_rain = []
    m_tmean = []
    m_rh = []
    m_tmax = []
    m_tmin = []
    m_ws = []

    for m in range(1, 13):
        ym = f"{year}{m:02d}"
        tv = t2m.get(ym)
        pv = prec.get(ym)
        rhv = rh2m.get(ym)
        tx = tmax_p.get(ym)
        tn = tmin_p.get(ym)
        wv = ws10.get(ym)
        days_in_m = calendar.monthrange(year, m)[1]

        if valid_nasa_val(tv) and valid_nasa_val(pv):
            m_tmean.append(round(float(tv), 2))
            # PRECTOTCORR is mm/day -> monthly total mm
            m_rain.append(round(max(0.0, float(pv)) * days_in_m, 1))
            m_rh.append(round(float(rhv), 1) if valid_nasa_val(rhv) else None)
            if valid_nasa_val(tx):
                m_tmax.append(float(tx))
            if valid_nasa_val(tn):
                m_tmin.append(float(tn))
            if valid_nasa_val(wv):
                m_ws.append(float(wv) * 3.6)  # m/s -> km/h
        elif year == 2026 and m == 11 and nov2026_daily:
            # Fill November 2026 (Nov 1-25) from Open-Meteo ERA5 archive
            nt = [float(v) for v in nov2026_daily.get("temperature_2m_mean", []) if v is not None]
            nr = [float(v) for v in nov2026_daily.get("precipitation_sum", []) if v is not None]
            nrh = [float(v) for v in nov2026_daily.get("relative_humidity_2m_mean", []) if v is not None]
            if nt and nr:
                m_tmean.append(round(float(np.mean(nt)), 2))
                m_rain.append(round(float(np.sum(nr)), 1))
                m_rh.append(round(float(np.mean(nrh)), 1) if nrh else None)
            else:
                m_tmean.append(None)
                m_rain.append(None)
                m_rh.append(None)
        else:
            m_tmean.append(None)
            m_rain.append(None)
            m_rh.append(None)

    valid_r = [x for x in m_rain if x is not None]
    valid_t = [x for x in m_tmean if x is not None]
    valid_rh = [x for x in m_rh if x is not None]

    if len(valid_r) < 10 or len(valid_t) < 10:
        return None

    annual_rain = float(sum(valid_r))
    sw_monsoon = float(sum(x for x in m_rain[5:9] if x is not None))
    ne_monsoon = float(sum(x for x in m_rain[9:12] if x is not None))
    dry_rain = float(sum(x for x in m_rain[0:5] if x is not None))
    mean_temp = float(np.mean(valid_t))
    temp_range = float(max(valid_t) - min(valid_t))
    mean_rh = float(np.mean(valid_rh)) if valid_rh else 65.0
    wind_mean = float(np.mean(m_ws)) if m_ws else 12.0

    last_obs = None
    if year == 2026:
        if nov2026_daily and nov2026_daily.get("time"):
            last_obs = nov2026_daily["time"][-1]
        else:
            last_obs = "2026-10-31"

    return {
        "features": [annual_rain, sw_monsoon, ne_monsoon, dry_rain, mean_temp, temp_range, mean_rh, wind_mean],
        "annualRainfallMm": round(annual_rain, 1),
        "swMonsoonMm": round(sw_monsoon, 1),
        "neMonsoonMm": round(ne_monsoon, 1),
        "dryRainMm": round(dry_rain, 1),
        "meanTempC": round(mean_temp, 2),
        "maxTempC": round(max(m_tmax), 1) if m_tmax else round(max(valid_t), 1),
        "minTempC": round(min(m_tmin), 1) if m_tmin else round(min(valid_t), 1),
        "tempRangeC": round(temp_range, 2),
        "meanHumidityPct": round(mean_rh, 1),
        "windSpeedMeanKmh": round(wind_mean, 1),
        "lastObservedDate": last_obs,
        "monthlyRain": m_rain,
        "monthlyTmean": m_tmean,
        "monthlyRh": m_rh,
    }


def compute_cmip6_2027_stats(daily):
    times = daily.get("time", [])
    if not times:
        return None
    models = ["CMCC_CM2_VHR4", "EC_Earth3P_HR", "MRI_AGCM3_2_S"]
    per_model = []
    for mod in models:
        t_key = f"temperature_2m_mean_{mod}"
        r_key = f"precipitation_sum_{mod}"
        rh_key = f"relative_humidity_2m_mean_{mod}"
        if t_key not in daily or r_key not in daily:
            continue
        t_vals = [float(v) for v in daily[t_key] if v is not None]
        r_vals = [float(v) for v in daily[r_key] if v is not None]
        rh_vals = [float(v) for v in daily.get(rh_key, []) if v is not None]
        if len(t_vals) < 300 or len(r_vals) < 300:
            continue

        m_rain = [0.0] * 12
        m_t = [[] for _ in range(12)]
        m_rh = [[] for _ in range(12)]
        for i, dstr in enumerate(times):
            m = int(dstr[5:7]) - 1
            if i < len(daily[r_key]) and daily[r_key][i] is not None:
                m_rain[m] += float(daily[r_key][i])
            if i < len(daily[t_key]) and daily[t_key][i] is not None:
                m_t[m].append(float(daily[t_key][i]))
            if rh_key in daily and i < len(daily[rh_key]) and daily[rh_key][i] is not None:
                m_rh[m].append(float(daily[rh_key][i]))

        per_model.append({
            "model": mod,
            "annual_rain": float(np.sum(r_vals)),
            "sw": sum(m_rain[5:9]),
            "ne": sum(m_rain[9:12]),
            "dry": sum(m_rain[0:5]),
            "mean_temp": float(np.mean(t_vals)),
            "max_temp": float(np.max(t_vals)),
            "min_temp": float(np.min(t_vals)),
            "temp_range": max(float(np.mean(x)) for x in m_t if x) - min(float(np.mean(x)) for x in m_t if x),
            "mean_rh": float(np.mean(rh_vals)) if rh_vals else 65.0,
            "m_rain": m_rain,
            "m_t": [float(np.mean(x)) if x else 0.0 for x in m_t],
            "m_rh": [float(np.mean(x)) if x else 65.0 for x in m_rh],
        })

    if not per_model:
        return None

    rains = [x["annual_rain"] for x in per_model]
    temps = [x["mean_temp"] for x in per_model]
    rhs = [x["mean_rh"] for x in per_model]

    return {
        "features": [
            float(np.mean(rains)),
            float(np.mean([x["sw"] for x in per_model])),
            float(np.mean([x["ne"] for x in per_model])),
            float(np.mean([x["dry"] for x in per_model])),
            float(np.mean(temps)),
            float(np.mean([x["temp_range"] for x in per_model])),
            float(np.mean(rhs)),
            12.0,
        ],
        "annualRainfallMm": round(float(np.mean(rains)), 1),
        "rainUncertaintyRangeMm": [round(min(rains), 1), round(max(rains), 1)],
        "swMonsoonMm": round(float(np.mean([x["sw"] for x in per_model])), 1),
        "neMonsoonMm": round(float(np.mean([x["ne"] for x in per_model])), 1),
        "dryRainMm": round(float(np.mean([x["dry"] for x in per_model])), 1),
        "meanTempC": round(float(np.mean(temps)), 2),
        "tempUncertaintyRangeC": [round(min(temps), 2), round(max(temps), 2)],
        "maxTempC": round(float(np.mean([x["max_temp"] for x in per_model])), 1),
        "minTempC": round(float(np.mean([x["min_temp"] for x in per_model])), 1),
        "tempRangeC": round(float(np.mean([x["temp_range"] for x in per_model])), 2),
        "meanHumidityPct": round(float(np.mean(rhs)), 1),
        "windSpeedMeanKmh": None,
        "modelsUsed": [x["model"] for x in per_model],
        "monthlyRain": [round(float(np.mean([x["m_rain"][m] for x in per_model])), 1) for m in range(12)],
        "monthlyTmean": [round(float(np.mean([x["m_t"][m] for x in per_model])), 2) for m in range(12)],
        "monthlyRh": [round(float(np.mean([x["m_rh"][m] for x in per_model])), 1) for m in range(12)],
    }


def compute_2026_forecast_summary(daily):
    times = daily.get("time", [])
    if not times:
        return None
    r_vals = [float(v) for v in daily.get("precipitation_sum", []) if v is not None]
    t_vals = [float(v) for v in daily.get("temperature_2m_mean", []) if v is not None]
    if not t_vals:
        return None
    return {
        "startDate": times[0],
        "endDate": times[-1],
        "forecastDays": len(times),
        "forecastRainSumMm": round(float(np.sum(r_vals)), 1) if r_vals else 0.0,
        "forecastMeanTempC": round(float(np.mean(t_vals)), 2),
    }


def name_cluster(sub):
    m_rain = float(np.mean(sub[:, 0]))
    m_ne = float(np.mean(sub[:, 2]))
    m_temp = float(np.mean(sub[:, 4]))
    m_trange = float(np.mean(sub[:, 5]))
    m_rh = float(np.mean(sub[:, 6]))
    if m_temp < 16.0:
        return ("Himalayan Alpine & Montane", "Cold high-altitude mountain regime with strong winter seasonality.")
    if m_rain > 2200 and m_temp < 22.0:
        return ("Sub-Himalayan & NE Per-Humid", "High orographic monsoon rainfall paired with cool-to-temperate mountain valleys.")
    if m_rain > 2100:
        return ("Tropical Per-Humid Coastal & Island", "Intense tropical monsoon rainfall, narrow thermal amplitude, and high maritime humidity.")
    if m_rain < 1200 and (m_rh < 60 or m_trange > 17.0):
        return ("Semi-Arid & Dry Continental Plains", "Lower monsoon rainfall, wide seasonal thermal amplitude, and drier continental air masses.")
    if m_trange > 11.5:
        return ("Subtropical Monsoon Plains", "Warm summers, cool winters, and concentrated Southwest Monsoon rainfall.")
    if m_ne > 280:
        return ("Maritime & Bimodal Coastal", "Moderated coastal thermal range with significant Northeast and Southwest monsoon capture.")
    return ("Tropical Wet-Dry Interior", "Warm peninsular plateau climate with moderate monsoon rainfall and mild winters.")


def main():
    os.makedirs(OUT_DISTRICTS_DIR, exist_ok=True)
    os.makedirs(OUT_YEARS_DIR, exist_ok=True)

    with open(STATE_LIST_PATH, encoding="utf-8") as f:
        state_list = json.load(f)
    slug_by_name = {s["name"]: s["slug"] for s in state_list}

    state_files = sorted(glob.glob(os.path.join(STATES_RAW_DIR, "*.geojson")))
    all_districts = []
    states_geom_groups = {}

    for sf in state_files:
        slug = os.path.splitext(os.path.basename(sf))[0]
        with open(sf, encoding="utf-8") as f:
            gj = json.load(f)
        state_features = []
        for idx, feat in enumerate(gj.get("features", [])):
            props = feat.get("properties", {})
            st_nm = str(props.get("st_nm", "")).strip()
            st_code = str(props.get("st_code", "")).strip()
            dt_name = str(props.get("district", "")).strip()
            dt_code = str(props.get("dt_code", "")).strip() or f"{st_code}-{idx+1:02d}"
            geom = shape(feat["geometry"])
            if not geom.is_valid:
                geom = make_valid(geom)
            if geom.is_empty:
                continue

            rep = geom.representative_point()
            centroid = geom.centroid
            lat_rad = math.radians(centroid.y)
            area_km2 = round(geom.area * 111.0 * (111.32 * math.cos(lat_rad)), 1)
            gk = grid_key(rep.y, rep.x)

            tol = 0.002 if geom.area < 0.05 else 0.006
            simp = geom.simplify(tol, preserve_topology=True)
            if simp.is_empty:
                simp = geom
            geom_json = to_polygonal_mapping(simp, 3) or to_polygonal_mapping(geom, 3)
            if not geom_json:
                continue

            uid = f"{st_code or slug}::{dt_code}::{idx}"
            rec = {
                "uid": uid,
                "dtCode": dt_code,
                "name": dt_name,
                "state": st_nm,
                "stateCode": st_code,
                "stateSlug": slug_by_name.get(st_nm, slug),
                "lat": round(rep.y, 4),
                "lon": round(rep.x, 4),
                "areaKm2": area_km2,
                "gridKey": f"{gk[0]},{gk[1]}",
                "gridCoord": gk,
                "geometry": geom_json,
            }
            all_districts.append(rec)
            state_features.append({
                "type": "Feature",
                "properties": {
                    "uid": uid,
                    "dtCode": dt_code,
                    "name": dt_name,
                    "state": st_nm,
                    "stateCode": st_code,
                    "lat": rec["lat"],
                    "lon": rec["lon"],
                    "areaKm2": area_km2,
                    "gridKey": rec["gridKey"],
                },
                "geometry": geom_json,
            })

            st_entry = states_geom_groups.setdefault(st_nm, {
                "name": st_nm,
                "st_code": st_code,
                "slug": slug_by_name.get(st_nm, slug),
                "geoms": [],
                "districts": [],
            })
            st_entry["geoms"].append(geom.buffer(0))
            st_entry["districts"].append(rec)

        out_state_dist_path = os.path.join(OUT_DISTRICTS_DIR, f"{slug}.geojson")
        with open(out_state_dist_path, "w", encoding="utf-8") as df:
            json.dump({
                "type": "FeatureCollection",
                "metadata": {
                    "state": state_features[0]["properties"]["state"] if state_features else slug,
                    "districtCount": len(state_features),
                    "boundarySource": "india-maps-data (post-2022 state reorganizations)",
                    "crs": "EPSG:4326",
                },
                "features": state_features,
            }, df, separators=(",", ":"))

    print(f"Prepared {len(all_districts)} district polygons across {len(states_geom_groups)} States/UTs.", flush=True)
    unique_coords = sorted({d["gridCoord"] for d in all_districts})
    print(f"Unique {GRID_STEP} deg cells across India: {len(unique_coords)}", flush=True)

    # Fetch datasets
    nasa_cache = fetch_all_nasa_power(unique_coords)
    nov26_cache = fetch_openmeteo_batched(
        "https://archive-api.open-meteo.com/v1/archive",
        {
            "start_date": "2026-11-01",
            "end_date": "2026-11-25",
            "daily": "temperature_2m_mean,precipitation_sum,relative_humidity_2m_mean",
            "timezone": "Asia/Kolkata",
        },
        unique_coords,
        NOV2026_CACHE_PATH,
        batch_size=30,
        sleep_s=1.2,
        label="ERA5-Nov2026",
    )
    forecast_cache = fetch_openmeteo_batched(
        "https://api.open-meteo.com/v1/forecast",
        {
            "daily": "temperature_2m_mean,precipitation_sum",
            "forecast_days": 14,
            "timezone": "Asia/Kolkata",
        },
        unique_coords,
        FORECAST_CACHE_PATH,
        batch_size=30,
        sleep_s=1.2,
        label="Forecast-2026",
    )
    cmip6_cache = fetch_openmeteo_batched(
        "https://climate-api.open-meteo.com/v1/climate",
        {
            "start_date": "2027-01-01",
            "end_date": "2027-12-31",
            "models": "CMCC_CM2_VHR4,EC_Earth3P_HR,MRI_AGCM3_2_S",
            "daily": "temperature_2m_mean,precipitation_sum,relative_humidity_2m_mean",
        },
        unique_coords,
        CMIP6_CACHE_PATH,
        batch_size=20,
        sleep_s=3.5,
        label="CMIP6-2027",
    )

    # Parse yearly stats
    cell_year_stats = {}
    for gk in unique_coords:
        gk_str = f"{gk[0]},{gk[1]}"
        np_data = nasa_cache.get(gk_str)
        nov_d = nov26_cache.get(gk_str)
        if np_data:
            for yr in range(2020, 2027):
                st = build_nasa_year_stats(np_data, yr, nov_d if yr == 2026 else None)
                if st:
                    cell_year_stats[(gk_str, yr)] = st
        c_daily = cmip6_cache.get(gk_str)
        if c_daily:
            st27 = compute_cmip6_2027_stats(c_daily)
            if st27:
                cell_year_stats[(gk_str, 2027)] = st27

    # Fit canonical KMeans (K=6) on 2025 full-year district feature matrix
    PALETTE = ["#2DD4BF", "#38BDF8", "#818CF8", "#F59E0B", "#FB7185", "#34D399"]
    valid_2025_idx = [i for i, d in enumerate(all_districts) if (d["gridKey"], 2025) in cell_year_stats]
    X_2025 = np.array([cell_year_stats[(all_districts[i]["gridKey"], 2025)]["features"] for i in valid_2025_idx], dtype=float)
    scaler_2025 = StandardScaler().fit(X_2025)
    X_2025_s = scaler_2025.transform(X_2025)

    kmeans_2025 = KMeans(n_clusters=6, random_state=42, n_init=25).fit(X_2025_s)
    raw_lbls_25 = kmeans_2025.labels_
    order = sorted(
        [(cid, float(np.mean(X_2025[raw_lbls_25 == cid, 4])), float(np.mean(X_2025[raw_lbls_25 == cid, 0]))) for cid in range(6)],
        key=lambda t: (t[1], -t[2]),
    )
    remap_25 = {old: new for new, (old, _, _) in enumerate(order)}
    remapped_25 = np.array([remap_25[int(l)] for l in raw_lbls_25])

    cluster_meta = []
    used_names = set()
    for cid in range(6):
        sub = X_2025[remapped_25 == cid]
        cname, cdesc = name_cluster(sub)
        if cname in used_names:
            cname = f"{cname} (Zone {cid + 1})"
        used_names.add(cname)
        cluster_meta.append({
            "id": cid,
            "name": cname,
            "description": cdesc,
            "color": PALETTE[cid % len(PALETTE)],
        })

    # 2020-2025 baseline per district
    dist_baseline = {}
    for d in all_districts:
        gk_str = d["gridKey"]
        r_hist = [cell_year_stats[(gk_str, y)]["annualRainfallMm"] for y in range(2020, 2026) if (gk_str, y) in cell_year_stats]
        t_hist = [cell_year_stats[(gk_str, y)]["meanTempC"] for y in range(2020, 2026) if (gk_str, y) in cell_year_stats]
        if len(r_hist) >= 3:
            dist_baseline[d["uid"]] = {
                "rainMean": float(np.mean(r_hist)),
                "rainStd": max(float(np.std(r_hist)), 60.0),
                "tempMean": float(np.mean(t_hist)),
                "tempStd": max(float(np.std(t_hist)), 0.25),
            }

    MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    year_summaries_2025 = None

    for yr in range(2020, 2028):
        if yr <= 2025:
            data_mode = "historical"
            source_label = "NASA POWER Monthly (MERRA-2 / GEOS-5.12.4 Reanalysis)"
            note = f"Full calendar year {yr} monthly climate dataset over {GRID_STEP}° spatial cells mapped to district centroids."
        elif yr == 2026:
            data_mode = "current"
            source_label = "NASA POWER (Jan–Oct 2026) + Open-Meteo ERA5 (Nov 1–25, 2026) + 14-Day Forecast"
            note = "Observed/reanalysis through 2026-11-25 plus 14-day NWP forecast (2026-11-26..2026-12-09). Dec 10–31 unavailable."
        else:
            data_mode = "projection"
            source_label = "Open-Meteo CMIP6 Ensemble (CMCC_CM2_VHR4, EC_Earth3P_HR, MRI_AGCM3_2_S)"
            note = "2027 climate projection ensemble mean & inter-model spread. Projections are not weather observations or daily forecasts."

        valid_idx = [i for i, d in enumerate(all_districts) if (d["gridKey"], yr) in cell_year_stats]
        X_yr = np.array([cell_year_stats[(all_districts[i]["gridKey"], yr)]["features"] for i in valid_idx], dtype=float) if valid_idx else np.empty((0, 8))

        lbl_by_uid = {}
        sil_score = db_score = ch_score = None
        if len(valid_idx) >= 20:
            # Project every year (including 2026 YTD & 2027 CMIP6) onto canonical 2025 feature space
            # so climate regimes (0..5) remain strictly comparable across 2020–2027.
            X_for_pred = X_yr.copy()
            if yr == 2026:
                # 2026 observations span Jan 1–Nov 25 (~10.83 months); scale YTD total & NE monsoon
                # proportionally only for canonical regime assignment while keeping raw YTD metrics unchanged.
                X_for_pred[:, 0] = X_for_pred[:, 0] * (12.0 / 10.83)
                X_for_pred[:, 2] = X_for_pred[:, 2] * (3.0 / 1.83)
            X_yr_s = scaler_2025.transform(X_for_pred)
            lbls = remapped_25 if yr == 2025 else np.array([remap_25[int(l)] for l in kmeans_2025.predict(X_yr_s)])
            sil_score = round(float(silhouette_score(X_yr_s, lbls)), 4)
            db_score = round(float(davies_bouldin_score(X_yr_s, lbls)), 4)
            ch_score = round(float(calinski_harabasz_score(X_yr_s, lbls)), 2)
            for pos, dist_i in enumerate(valid_idx):
                lbl_by_uid[all_districts[dist_i]["uid"]] = int(lbls[pos])

        districts_out = {}
        state_agg = {}
        monthly_nat_r = [[] for _ in range(12)]
        monthly_nat_t = [[] for _ in range(12)]
        monthly_nat_rh = [[] for _ in range(12)]
        anomalies = []

        for d in all_districts:
            uid = d["uid"]
            st_obj = cell_year_stats.get((d["gridKey"], yr))
            if not st_obj:
                districts_out[uid] = {
                    "uid": uid,
                    "name": d["name"],
                    "state": d["state"],
                    "dtCode": d["dtCode"],
                    "areaKm2": d["areaKm2"],
                    "lat": d["lat"],
                    "lon": d["lon"],
                    "gridKey": d["gridKey"],
                    "available": False,
                    "clusterId": None,
                    "clusterName": "Unavailable / Unclassified",
                    "clusterColor": "#475569",
                }
                continue

            cid = lbl_by_uid.get(uid)
            cinfo = cluster_meta[cid] if cid is not None else None
            base = dist_baseline.get(uid)
            if base and yr != 2026:
                rain_anom_z = round((st_obj["annualRainfallMm"] - base["rainMean"]) / base["rainStd"], 2)
                temp_anom_z = round((st_obj["meanTempC"] - base["tempMean"]) / base["tempStd"], 2)
            elif base and yr == 2026:
                rain_anom_z = round((st_obj["annualRainfallMm"] - base["rainMean"] * 0.94) / base["rainStd"], 2)
                temp_anom_z = round((st_obj["meanTempC"] - base["tempMean"]) / base["tempStd"], 2)
            else:
                rain_anom_z = temp_anom_z = 0.0

            rec = {
                "uid": uid,
                "name": d["name"],
                "state": d["state"],
                "dtCode": d["dtCode"],
                "areaKm2": d["areaKm2"],
                "lat": d["lat"],
                "lon": d["lon"],
                "gridKey": d["gridKey"],
                "available": True,
                "clusterId": cid,
                "clusterName": cinfo["name"] if cinfo else "Unclassified",
                "clusterColor": cinfo["color"] if cinfo else "#475569",
                "annualRainfallMm": st_obj["annualRainfallMm"],
                "swMonsoonMm": st_obj["swMonsoonMm"],
                "neMonsoonMm": st_obj["neMonsoonMm"],
                "dryRainMm": st_obj["dryRainMm"],
                "meanTempC": st_obj["meanTempC"],
                "maxTempC": st_obj["maxTempC"],
                "minTempC": st_obj["minTempC"],
                "tempRangeC": st_obj["tempRangeC"],
                "meanHumidityPct": st_obj["meanHumidityPct"],
                "windSpeedMeanKmh": st_obj["windSpeedMeanKmh"],
                "rainAnomalyZ": rain_anom_z,
                "tempAnomalyZ": temp_anom_z,
                "monthlyRain": st_obj["monthlyRain"],
                "monthlyTmean": st_obj["monthlyTmean"],
                "monthlyRh": st_obj["monthlyRh"],
            }
            if yr == 2026:
                rec["lastObservedDate"] = st_obj.get("lastObservedDate")
                fc = compute_2026_forecast_summary(forecast_cache.get(d["gridKey"], {}))
                if fc:
                    rec["forecast"] = fc
            if yr == 2027:
                rec["rainUncertaintyRangeMm"] = st_obj.get("rainUncertaintyRangeMm")
                rec["tempUncertaintyRangeC"] = st_obj.get("tempUncertaintyRangeC")
                rec["modelsUsed"] = st_obj.get("modelsUsed")

            districts_out[uid] = rec

            for m in range(12):
                if st_obj["monthlyRain"][m] is not None:
                    monthly_nat_r[m].append(st_obj["monthlyRain"][m])
                if st_obj["monthlyTmean"][m] is not None:
                    monthly_nat_t[m].append(st_obj["monthlyTmean"][m])
                if st_obj["monthlyRh"][m] is not None:
                    monthly_nat_rh[m].append(st_obj["monthlyRh"][m])

            state_agg.setdefault(d["state"], []).append(rec)

            if abs(rain_anom_z) >= 1.7 or abs(temp_anom_z) >= 1.7:
                is_rain = abs(rain_anom_z) >= abs(temp_anom_z)
                anomalies.append({
                    "id": f"ANM-{yr}-{uid}",
                    "uid": uid,
                    "districtName": d["name"],
                    "stateName": d["state"],
                    "metric": "Precipitation Departure" if is_rain else "Thermal Departure",
                    "zScore": rain_anom_z if is_rain else temp_anom_z,
                    "value": f"{st_obj['annualRainfallMm']:.0f} mm" if is_rain else f"{st_obj['meanTempC']:.2f} °C",
                    "severity": "critical" if max(abs(rain_anom_z), abs(temp_anom_z)) >= 2.2 else "warning",
                    "detail": (
                        f"Rainfall {rain_anom_z:+.2f}σ vs 2020–2025 baseline"
                        if is_rain
                        else f"Temperature {temp_anom_z:+.2f}σ vs 2020–2025 baseline"
                    ),
                })

        anomalies.sort(key=lambda a: -abs(a["zScore"]))
        seen_st = set()
        top_anomalies = []
        for a in anomalies:
            if a["stateName"] in seen_st:
                continue
            seen_st.add(a["stateName"])
            top_anomalies.append(a)
            if len(top_anomalies) >= 15:
                break

        states_out = {}
        for st_nm, recs in state_agg.items():
            ccounts = {}
            for r in recs:
                if r["clusterId"] is not None:
                    ccounts[r["clusterId"]] = ccounts.get(r["clusterId"], 0) + 1
            dom_cid = max(ccounts.items(), key=lambda kv: kv[1])[0] if ccounts else None
            dom_c = cluster_meta[dom_cid] if dom_cid is not None else None
            states_out[st_nm] = {
                "state": st_nm,
                "districtCount": len(states_geom_groups[st_nm]["districts"]),
                "classifiedCount": len(recs),
                "clusterId": dom_cid,
                "clusterName": dom_c["name"] if dom_c else "Unclassified",
                "clusterColor": dom_c["color"] if dom_c else "#475569",
                "annualRainfallMm": round(float(np.mean([r["annualRainfallMm"] for r in recs])), 1),
                "swMonsoonMm": round(float(np.mean([r["swMonsoonMm"] for r in recs])), 1),
                "neMonsoonMm": round(float(np.mean([r["neMonsoonMm"] for r in recs])), 1),
                "meanTempC": round(float(np.mean([r["meanTempC"] for r in recs])), 2),
                "meanHumidityPct": round(float(np.mean([r["meanHumidityPct"] for r in recs])), 1),
                "rainAnomalyZ": round(float(np.mean([r["rainAnomalyZ"] for r in recs])), 2),
                "tempAnomalyZ": round(float(np.mean([r["tempAnomalyZ"] for r in recs])), 2),
                "monthlyRain": [
                    round(float(np.mean([r["monthlyRain"][m] for r in recs if r["monthlyRain"][m] is not None])), 1)
                    if any(r["monthlyRain"][m] is not None for r in recs) else None
                    for m in range(12)
                ],
                "monthlyTmean": [
                    round(float(np.mean([r["monthlyTmean"][m] for r in recs if r["monthlyTmean"][m] is not None])), 2)
                    if any(r["monthlyTmean"][m] is not None for r in recs) else None
                    for m in range(12)
                ],
                "monthlyRh": [
                    round(float(np.mean([r["monthlyRh"][m] for r in recs if r["monthlyRh"][m] is not None])), 1)
                    if any(r["monthlyRh"][m] is not None for r in recs) else None
                    for m in range(12)
                ],
            }

        if yr == 2025:
            year_summaries_2025 = states_out

        cluster_dist = []
        for c in cluster_meta:
            c_recs = [r for r in districts_out.values() if r.get("clusterId") == c["id"]]
            cluster_dist.append({
                **c,
                "count": len(c_recs),
                "sharePct": round(len(c_recs) / max(1, len(valid_idx)) * 100, 1),
            })

        monthly_national = [
            {
                "month": MONTHS[m],
                "avgRainfallMm": round(float(np.mean(monthly_nat_r[m])), 1) if monthly_nat_r[m] else None,
                "avgTempC": round(float(np.mean(monthly_nat_t[m])), 2) if monthly_nat_t[m] else None,
                "avgHumidityPct": round(float(np.mean(monthly_nat_rh[m])), 1) if monthly_nat_rh[m] else None,
            }
            for m in range(12)
        ]

        valid_recs = [r for r in districts_out.values() if r.get("available")]
        year_payload = {
            "year": yr,
            "dataMode": data_mode,
            "sourceLabel": source_label,
            "note": note,
            "spatialResolution": f"{GRID_STEP}° spatial cell mapped to {len(all_districts)} district centroids",
            "kpis": {
                "totalDistricts": len(all_districts),
                "classifiedDistricts": len(valid_recs),
                "unclassifiedDistricts": len(all_districts) - len(valid_recs),
                "avgRainfallMm": round(float(np.mean([r["annualRainfallMm"] for r in valid_recs])), 1) if valid_recs else None,
                "avgTempC": round(float(np.mean([r["meanTempC"] for r in valid_recs])), 2) if valid_recs else None,
                "avgHumidityPct": round(float(np.mean([r["meanHumidityPct"] for r in valid_recs])), 1) if valid_recs else None,
                "anomaliesCount": len(anomalies),
                "silhouetteScore": sil_score,
                "daviesBouldinIndex": db_score,
                "calinskiHarabaszScore": ch_score,
            },
            "clusters": cluster_dist,
            "monthlyNational": monthly_national,
            "anomalies": top_anomalies,
            "states": states_out,
            "districts": districts_out,
        }

        out_yr_path = os.path.join(OUT_YEARS_DIR, f"climate_{yr}.json")
        with open(out_yr_path, "w", encoding="utf-8") as yf:
            json.dump(year_payload, yf, separators=(",", ":"))
        print(f"Saved {out_yr_path} ({os.path.getsize(out_yr_path)/1024:.1f} KB) | classified={len(valid_recs)}/{len(all_districts)} | sil={sil_score}", flush=True)

    # Update india_states.geojson
    state_geo_features = []
    for st_nm in sorted(states_geom_groups.keys()):
        entry = states_geom_groups[st_nm]
        merged = unary_union(entry["geoms"])
        if not merged.is_valid:
            merged = make_valid(merged)
        rep = merged.representative_point()
        tol = 0.004 if merged.area < 0.5 else 0.02
        simp = merged.simplify(tol, preserve_topology=True)
        if simp.is_empty:
            simp = merged
        geom_json = to_polygonal_mapping(simp, 3) or to_polygonal_mapping(merged, 3)
        st25 = (year_summaries_2025 or {}).get(st_nm, {})
        state_geo_features.append({
            "type": "Feature",
            "properties": {
                "id": entry["st_code"] or entry["slug"],
                "slug": entry["slug"],
                "name": st_nm,
                "type": "Union Territory" if st_nm in UNION_TERRITORIES else "State",
                "districtCount": len(entry["districts"]),
                "lat": round(rep.y, 4),
                "lon": round(rep.x, 4),
                "clusterId": st25.get("clusterId"),
                "clusterName": st25.get("clusterName", "Unclassified"),
                "clusterColor": st25.get("clusterColor", "#475569"),
                "annualRainfallMm": st25.get("annualRainfallMm"),
                "meanTempC": st25.get("meanTempC"),
                "meanHumidityPct": st25.get("meanHumidityPct"),
                "hasPanchayatDrilldown": st_nm == "Kerala",
            },
            "geometry": geom_json,
        })

    with open(OUT_STATES_GEO, "w", encoding="utf-8") as sf:
        json.dump({
            "type": "FeatureCollection",
            "metadata": {
                "boundarySource": "india-maps-data (36 States & UTs dissolved from 737 district polygons)",
                "climateSource": "NASA POWER (2020-2026) + Open-Meteo ERA5/Forecast (2026) + CMIP6 (2027)",
                "featureCount": len(state_geo_features),
                "districtCount": len(all_districts),
                "crs": "EPSG:4326",
            },
            "features": state_geo_features,
        }, sf, separators=(",", ":"))
    print(f"Updated {OUT_STATES_GEO} with {len(state_geo_features)} States/UTs & {len(all_districts)} districts.", flush=True)


if __name__ == "__main__":
    main()
