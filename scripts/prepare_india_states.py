import json
import math
import os
import time
import numpy as np
import requests
from shapely.geometry import shape, mapping
from shapely.ops import unary_union
from shapely.validation import make_valid
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.preprocessing import StandardScaler

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDIA_RAW = os.path.join(BASE_DIR, "scripts", "_india_maps_tmp", "geojson", "india.geojson")
STATE_LIST_PATH = os.path.join(BASE_DIR, "scripts", "_india_maps_tmp", "state-list.json")
CACHE_PATH = os.path.join(BASE_DIR, "scripts", "_era5_india_states_cache.json")

OUT_PUBLIC = os.path.join(BASE_DIR, "public", "data", "india_states.geojson")
OUT_SRC = os.path.join(BASE_DIR, "src", "data", "nationalClimate.json")

HEADERS = {"User-Agent": "MicroClimateAI-NationalPrep/1.0"}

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


def fetch_open_meteo_batch(coords, start_date="2025-01-01", end_date="2025-12-31"):
    lats = ",".join(f"{lat:.4f}" for lat, _ in coords)
    lons = ",".join(f"{lon:.4f}" for _, lon in coords)
    url = "https://archive-api.open-meteo.com/v1/archive"
    params = {
        "latitude": lats,
        "longitude": lons,
        "start_date": start_date,
        "end_date": end_date,
        "daily": (
            "temperature_2m_mean,temperature_2m_max,temperature_2m_min,"
            "precipitation_sum,relative_humidity_2m_mean,wind_speed_10m_max"
        ),
        "timezone": "Asia/Kolkata",
    }
    for attempt in range(5):
        r = requests.get(url, params=params, headers=HEADERS, timeout=60)
        if r.status_code == 429:
            wait_s = 12 * (attempt + 1)
            print(f"Open-Meteo 429 rate-limit; waiting {wait_s}s...")
            time.sleep(wait_s)
            continue
        r.raise_for_status()
        data = r.json()
        return [data] if isinstance(data, dict) else data
    r.raise_for_status()


def round_coords(obj, precision=3):
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            return [round(float(c), precision) for c in obj[:2]]
        return [round_coords(item, precision) for item in obj]
    return obj


def main():
    with open(INDIA_RAW, encoding="utf-8") as f:
        india_raw = json.load(f)
    with open(STATE_LIST_PATH, encoding="utf-8") as f:
        state_list = json.load(f)

    slug_by_name = {s["name"]: s["slug"] for s in state_list}

    # Group district geometries by st_nm
    by_state = {}
    for feat in india_raw["features"]:
        props = feat.get("properties", {})
        st_nm = str(props.get("st_nm", "")).strip()
        if not st_nm:
            continue
        st_code = str(props.get("st_code", "")).strip()
        dt_name = str(props.get("district", "")).strip()
        geom = shape(feat["geometry"])
        if not geom.is_valid:
            geom = make_valid(geom)

        entry = by_state.setdefault(
            st_nm,
            {
                "name": st_nm,
                "st_code": st_code,
                "slug": slug_by_name.get(st_nm, st_nm.lower().replace(" ", "-")),
                "districts": set(),
                "geoms": [],
            },
        )
        if dt_name:
            entry["districts"].add(dt_name)
        entry["geoms"].append(geom)

    print(f"Found {len(by_state)} States & UTs from {len(india_raw['features'])} district polygons.")

    states_dissolved = []
    for st_nm in sorted(by_state.keys()):
        entry = by_state[st_nm]
        # Buffer(0) cleans tiny internal gaps before dissolving
        cleaned = [g.buffer(0) for g in entry["geoms"] if not g.is_empty]
        merged = unary_union(cleaned)
        if not merged.is_valid:
            merged = make_valid(merged)

        # Representative point guaranteed inside land polygon (better than centroid for coastal/archipelago UTs)
        rep = merged.representative_point()
        centroid = merged.centroid
        # Use smaller tolerance for tiny UTs (Chandigarh, Delhi, Lakshadweep, Puducherry, DNH&DD, Goa)
        tol = 0.004 if merged.area < 0.5 else 0.02
        simplified = merged.simplify(tol, preserve_topology=True)
        if simplified.is_empty:
            simplified = merged

        # Approximate area in sq km (cos(lat) correction)
        lat_rad = math.radians(centroid.y)
        area_km2 = merged.area * 111.0 * (111.32 * math.cos(lat_rad))

        geom_json = mapping(simplified)
        geom_json["coordinates"] = round_coords(geom_json["coordinates"], 3)

        states_dissolved.append(
            {
                "name": st_nm,
                "st_code": entry["st_code"],
                "slug": entry["slug"],
                "type": "Union Territory" if st_nm in UNION_TERRITORIES else "State",
                "districtCount": len(entry["districts"]),
                "lat": round(rep.y, 4),
                "lon": round(rep.x, 4),
                "areaKm2": round(area_km2, 0),
                "geometry": geom_json,
            }
        )

    # Load or fetch Open-Meteo ERA5 2025 for each State/UT representative point
    cache = {}
    if os.path.exists(CACHE_PATH):
        with open(CACHE_PATH, encoding="utf-8") as cf:
            cache = json.load(cf)

    missing = [s for s in states_dissolved if s["name"] not in cache]
    batch_size = 18
    for i in range(0, len(missing), batch_size):
        batch = missing[i : i + batch_size]
        coords = [(s["lat"], s["lon"]) for s in batch]
        print(f"Fetching ERA5 2025 for Indian States batch {i // batch_size + 1}/{(len(missing) + batch_size - 1) // batch_size}...")
        results = fetch_open_meteo_batch(coords, "2025-01-01", "2025-12-31")
        for st, res in zip(batch, results):
            cache[st["name"]] = res.get("daily", {})
        with open(CACHE_PATH, "w", encoding="utf-8") as cf:
            json.dump(cache, cf)
        if i + batch_size < len(missing):
            time.sleep(4)

    # Compute climate metrics per state
    state_metrics = []
    dates = None
    for st in states_dissolved:
        daily = cache[st["name"]]
        if dates is None:
            dates = daily.get("time", [])
        t_mean = np.array([v if v is not None else np.nan for v in daily.get("temperature_2m_mean", [])], dtype=float)
        t_max = np.array([v if v is not None else np.nan for v in daily.get("temperature_2m_max", [])], dtype=float)
        t_min = np.array([v if v is not None else np.nan for v in daily.get("temperature_2m_min", [])], dtype=float)
        rain = np.array([v if v is not None else 0.0 for v in daily.get("precipitation_sum", [])], dtype=float)
        rh = np.array([v if v is not None else np.nan for v in daily.get("relative_humidity_2m_mean", [])], dtype=float)
        wind = np.array([v if v is not None else np.nan for v in daily.get("wind_speed_10m_max", [])], dtype=float)

        m_rain = [0.0] * 12
        m_tmean = [[] for _ in range(12)]
        m_rh = [[] for _ in range(12)]
        for idx_d, dstr in enumerate(dates):
            m = int(dstr[5:7]) - 1
            m_rain[m] += float(rain[idx_d])
            if not np.isnan(t_mean[idx_d]):
                m_tmean[m].append(float(t_mean[idx_d]))
            if not np.isnan(rh[idx_d]):
                m_rh[m].append(float(rh[idx_d]))

        m_tavg = [float(np.mean(x)) if x else 0.0 for x in m_tmean]
        m_rhavg = [float(np.mean(x)) if x else 0.0 for x in m_rh]

        annual_rain = float(np.sum(rain))
        sw_monsoon = sum(m_rain[5:9])
        ne_monsoon = sum(m_rain[9:12])
        dry_rain = sum(m_rain[0:5])
        mean_temp = float(np.nanmean(t_mean))
        temp_range = max(m_tavg) - min(m_tavg)
        mean_rh = float(np.nanmean(rh))
        p95_wind = float(np.nanpercentile(wind, 95))

        state_metrics.append(
            {
                "features": [
                    annual_rain,
                    sw_monsoon,
                    ne_monsoon,
                    dry_rain,
                    mean_temp,
                    temp_range,
                    mean_rh,
                    p95_wind,
                ],
                "annual_rain": annual_rain,
                "sw_monsoon": sw_monsoon,
                "ne_monsoon": ne_monsoon,
                "mean_temp": mean_temp,
                "max_temp": float(np.nanmax(t_max)),
                "min_temp": float(np.nanmin(t_min)),
                "temp_range": temp_range,
                "mean_rh": mean_rh,
                "p95_wind": p95_wind,
                "rainy_days": int(np.sum(rain >= 2.5)),
                "heavy_rain_days": int(np.sum(rain >= 64.5)),
                "max_daily_rain": float(np.max(rain)),
                "monthly_rain": [round(x, 1) for x in m_rain],
                "monthly_tmean": [round(x, 2) for x in m_tavg],
                "monthly_rh": [round(x, 1) for x in m_rhavg],
            }
        )

    # K-Means clustering across the 36 States & UTs
    X_raw = np.array([m["features"] for m in state_metrics], dtype=float)
    X_scaled = StandardScaler().fit_transform(X_raw)

    k_scores = []
    for k in range(3, 7):
        km = KMeans(n_clusters=k, random_state=42, n_init=25)
        lbls = km.fit_predict(X_scaled)
        k_scores.append(
            {
                "k": k,
                "silhouette": round(float(silhouette_score(X_scaled, lbls)), 4),
                "daviesBouldin": round(float(davies_bouldin_score(X_scaled, lbls)), 4),
                "calinskiHarabasz": round(float(calinski_harabasz_score(X_scaled, lbls)), 2),
                "inertia": round(float(km.inertia_), 2),
            }
        )

    best_k = max([x for x in k_scores if x["k"] >= 4], key=lambda x: x["silhouette"])
    chosen_k = best_k["k"]
    print(f"National State Clustering: chosen K={chosen_k}, Silhouette={best_k['silhouette']}")

    kmeans = KMeans(n_clusters=chosen_k, random_state=42, n_init=30)
    raw_labels = kmeans.fit_predict(X_scaled)

    # Order clusters by mean temperature ascending
    order = []
    for cid in range(chosen_k):
        mask = raw_labels == cid
        order.append((cid, float(np.mean(X_raw[mask, 4])), float(np.mean(X_raw[mask, 0]))))
    order.sort(key=lambda t: (t[1], -t[2]))
    remap = {old: new for new, (old, _, _) in enumerate(order)}
    labels = np.array([remap[int(l)] for l in raw_labels])

    pca = PCA(n_components=2, random_state=42)
    X_pca = pca.fit_transform(X_scaled)

    PALETTE = ["#2DD4BF", "#38BDF8", "#818CF8", "#F59E0B", "#FB7185", "#34D399"]
    cluster_profiles = []
    for cid in range(chosen_k):
        mask = labels == cid
        sub = X_raw[mask]
        m_rain = float(np.mean(sub[:, 0]))
        m_sw = float(np.mean(sub[:, 1]))
        m_ne = float(np.mean(sub[:, 2]))
        m_temp = float(np.mean(sub[:, 4]))
        m_trange = float(np.mean(sub[:, 5]))
        m_rh = float(np.mean(sub[:, 6]))
        m_wind = float(np.mean(sub[:, 7]))
        count = int(np.sum(mask))

        if m_temp < 15.0:
            cname = "Himalayan Alpine & Montane"
            cdesc = "Cold high-altitude mountain climate with low mean annual temperatures and strong winter seasonality."
        elif m_rain > 2400 and m_temp < 20.0:
            cname = "Sub-Himalayan & NE Per-Humid"
            cdesc = "Very high orographic monsoon rainfall paired with cool-to-temperate mountain valley temperatures."
        elif m_rain > 2400:
            cname = "Tropical Per-Humid Coastal & Island"
            cdesc = "Intense tropical monsoon precipitation, narrow thermal range, and sustained maritime humidity."
        elif m_rain < 750 or (m_rh < 58 and m_trange > 13):
            cname = "Arid & Semi-Arid Continental"
            cdesc = "Low annual rainfall, wide seasonal temperature swings, and dry continental airflow."
        elif m_trange > 11.5:
            cname = "Subtropical Monsoon Plains"
            cdesc = "Warm summers, cool winters, and concentrated Southwest Monsoon rainfall."
        elif m_ne > 350:
            cname = "Maritime & Bimodal Coastal"
            cdesc = "Moderated coastal thermal range with significant Northeast and Southwest monsoon capture."
        else:
            cname = "Tropical Wet-Dry Interior"
            cdesc = "Warm peninsular plateau climate with moderate monsoon rainfall and low winter cooling."

        existing = {c["name"] for c in cluster_profiles}
        if cname in existing:
            cname = f"{cname} (Regime {cid + 1})"

        cluster_profiles.append(
            {
                "id": cid,
                "name": cname,
                "description": cdesc,
                "color": PALETTE[cid % len(PALETTE)],
                "count": count,
                "sharePct": round(count / len(states_dissolved) * 100, 1),
                "avgRainfallMm": round(m_rain, 1),
                "avgSwMonsoonMm": round(m_sw, 1),
                "avgNeMonsoonMm": round(m_ne, 1),
                "avgTempC": round(m_temp, 2),
                "avgTempRangeC": round(m_trange, 2),
                "avgHumidityPct": round(m_rh, 1),
                "avgWindP95Kmh": round(m_wind, 1),
            }
        )

    nat_avg_rain = float(np.mean(X_raw[:, 0]))
    nat_std_rain = float(np.std(X_raw[:, 0]))
    nat_avg_temp = float(np.mean(X_raw[:, 4]))
    nat_std_temp = float(np.std(X_raw[:, 4]))

    geojson_features = []
    state_summaries = []
    anomalies = []

    for i, st in enumerate(states_dissolved):
        sm = state_metrics[i]
        cid = int(labels[i])
        cp = cluster_profiles[cid]
        rz = (sm["annual_rain"] - nat_avg_rain) / max(nat_std_rain, 1.0)
        tz = (sm["mean_temp"] - nat_avg_temp) / max(nat_std_temp, 0.1)

        props = {
            "id": st["st_code"] or st["slug"],
            "slug": st["slug"],
            "name": st["name"],
            "type": st["type"],
            "districtCount": st["districtCount"],
            "lat": st["lat"],
            "lon": st["lon"],
            "areaKm2": st["areaKm2"],
            "clusterId": cid,
            "clusterName": cp["name"],
            "clusterColor": cp["color"],
            "annualRainfallMm": round(sm["annual_rain"], 1),
            "swMonsoonMm": round(sm["sw_monsoon"], 1),
            "neMonsoonMm": round(sm["ne_monsoon"], 1),
            "meanTempC": round(sm["mean_temp"], 2),
            "maxTempC": round(sm["max_temp"], 1),
            "minTempC": round(sm["min_temp"], 1),
            "meanHumidityPct": round(sm["mean_rh"], 1),
            "rainyDays": sm["rainy_days"],
            "heavyRainDays": sm["heavy_rain_days"],
            "maxDailyRainMm": round(sm["max_daily_rain"], 1),
            "rainZScore": round(rz, 2),
            "tempZScore": round(tz, 2),
            "era5GridCell": f"{st['lat']:.2f}°N, {st['lon']:.2f}°E (State Rep. Point)",
            "hasPanchayatDrilldown": st["name"] == "Kerala",
            "monthlyRain": sm["monthly_rain"],
            "monthlyTmean": sm["monthly_tmean"],
            "monthlyRh": sm["monthly_rh"],
        }

        geojson_features.append(
            {
                "type": "Feature",
                "properties": props,
                "geometry": st["geometry"],
            }
        )
        state_summaries.append(props)

        if abs(rz) >= 1.3 or abs(tz) >= 1.4 or sm["heavy_rain_days"] >= 10:
            if rz >= 1.3 or sm["heavy_rain_days"] >= 10:
                anomalies.append(
                    {
                        "id": f"NAT-R-{props['id']}",
                        "stateName": props["name"],
                        "metric": "High Precipitation Regime",
                        "value": f"{props['annualRainfallMm']:.0f} mm ({props['heavyRainDays']} heavy days)",
                        "zScore": props["rainZScore"],
                        "severity": "critical" if rz >= 1.8 else "warning",
                        "detail": f"Annual rainfall +{rz:.2f}σ above 36-state mean; peak daily {props['maxDailyRainMm']} mm.",
                    }
                )
            elif rz <= -1.3:
                anomalies.append(
                    {
                        "id": f"NAT-D-{props['id']}",
                        "stateName": props["name"],
                        "metric": "Arid / Precipitation Deficit",
                        "value": f"{props['annualRainfallMm']:.0f} mm ({props['meanHumidityPct']}% RH)",
                        "zScore": props["rainZScore"],
                        "severity": "warning",
                        "detail": f"Annual rainfall {rz:.2f}σ below national 36-state mean.",
                    }
                )
            elif tz <= -1.4:
                anomalies.append(
                    {
                        "id": f"NAT-C-{props['id']}",
                        "stateName": props["name"],
                        "metric": "Alpine / Cold Regime",
                        "value": f"{props['meanTempC']:.1f} °C (min {props['minTempC']} °C)",
                        "zScore": props["tempZScore"],
                        "severity": "info",
                        "detail": f"Mean temperature {tz:.2f}σ below national baseline due to Himalayan altitude.",
                    }
                )

    MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    monthly_national = []
    for m in range(12):
        r_vals = [s["monthlyRain"][m] for s in state_summaries]
        t_vals = [s["monthlyTmean"][m] for s in state_summaries]
        rh_vals = [s["monthlyRh"][m] for s in state_summaries]
        monthly_national.append(
            {
                "month": MONTHS[m],
                "avgRainfallMm": round(float(np.mean(r_vals)), 1),
                "p90RainfallMm": round(float(np.percentile(r_vals, 90)), 1),
                "p10RainfallMm": round(float(np.percentile(r_vals, 10)), 1),
                "avgTempC": round(float(np.mean(t_vals)), 2),
                "maxRegionTempC": round(float(np.max(t_vals)), 2),
                "minRegionTempC": round(float(np.min(t_vals)), 2),
                "avgHumidityPct": round(float(np.mean(rh_vals)), 1),
            }
        )

    os.makedirs(os.path.dirname(OUT_PUBLIC), exist_ok=True)
    geojson_out = {
        "type": "FeatureCollection",
        "metadata": {
            "boundarySource": "india-maps-data (dissolved from Census/LGD district boundaries)",
            "climateSource": "Open-Meteo Historical Archive (ERA5 Reanalysis at State/UT representative points)",
            "observationPeriod": "2025-01-01 to 2025-12-31",
            "featureCount": len(geojson_features),
            "crs": "EPSG:4326 (WGS84)",
        },
        "features": geojson_features,
    }
    with open(OUT_PUBLIC, "w", encoding="utf-8") as f:
        json.dump(geojson_out, f, separators=(",", ":"))
    print(f"Saved {OUT_PUBLIC} ({os.path.getsize(OUT_PUBLIC) / 1024:.1f} KB)")

    anomalies.sort(key=lambda a: (0 if a["severity"] == "critical" else 1, -abs(a["zScore"])))
    national_out = {
        "provenance": {
            "boundaryDataset": "All-India State/UT Boundaries (36 States & UTs, 760 Districts)",
            "climateDataset": "Open-Meteo Historical Archive (ERA5 Reanalysis)",
            "observationWindow": "Jan 2025 – Dec 2025 (State Representative Points)",
            "spatialResolutionNote": "ERA5 reanalysis sampled at each State/UT representative point; Kerala includes 941-panchayat drill-down.",
        },
        "kpis": {
            "totalStatesAndUTs": len(state_summaries),
            "statesCount": sum(1 for s in state_summaries if s["type"] == "State"),
            "unionTerritoriesCount": sum(1 for s in state_summaries if s["type"] == "Union Territory"),
            "totalDistricts": sum(s["districtCount"] for s in state_summaries),
            "discoveredClusters": chosen_k,
            "avgRainfallMm": round(nat_avg_rain, 1),
            "avgTempC": round(nat_avg_temp, 2),
            "avgHumidityPct": round(float(np.mean(X_raw[:, 6])), 1),
        },
        "clusters": cluster_profiles,
        "monthlyNational": monthly_national,
        "modelEvaluation": {
            "algorithm": "K-Means Clustering (StandardScaler + PCA)",
            "selectedK": chosen_k,
            "silhouetteScore": best_k["silhouette"],
            "daviesBouldinIndex": best_k["daviesBouldin"],
            "calinskiHarabaszScore": best_k["calinskiHarabasz"],
            "pcaVarianceRatio": [round(float(v), 4) for v in pca.explained_variance_ratio_],
            "kComparison": k_scores,
        },
        "anomalies": anomalies[:12],
        "states": [
            {k: v for k, v in s.items() if k not in ("monthlyRain", "monthlyTmean", "monthlyRh")}
            for s in state_summaries
        ],
    }
    with open(OUT_SRC, "w", encoding="utf-8") as f:
        json.dump(national_out, f, indent=2)
    print(f"Saved {OUT_SRC}")


if __name__ == "__main__":
    main()
