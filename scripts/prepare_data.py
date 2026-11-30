import json
import math
import os
import sys
import zipfile
import io
from collections import defaultdict
import requests
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.decomposition import PCA
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score, davies_bouldin_score, calinski_harabasz_score

OUT_PUBLIC = os.path.join(os.path.dirname(__file__), "..", "public", "data")
OUT_SRC = os.path.join(os.path.dirname(__file__), "..", "src", "data")
os.makedirs(OUT_PUBLIC, exist_ok=True)
os.makedirs(OUT_SRC, exist_ok=True)

HEADERS = {"User-Agent": "MicroClimateAI-DataPrep/1.0"}


def point_line_dist(pt, start, end):
    if start == end:
        return math.hypot(pt[0] - start[0], pt[1] - start[1])
    dx = end[0] - start[0]
    dy = end[1] - start[1]
    t = ((pt[0] - start[0]) * dx + (pt[1] - start[1]) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    proj = (start[0] + t * dx, start[1] + t * dy)
    return math.hypot(pt[0] - proj[0], pt[1] - proj[1])


def douglas_peucker(pts, epsilon):
    if len(pts) <= 4:
        return pts
    dmax = 0.0
    index = 0
    for i in range(1, len(pts) - 1):
        d = point_line_dist(pts[i], pts[0], pts[-1])
        if d > dmax:
            index = i
            dmax = d
    if dmax > epsilon:
        rec1 = douglas_peucker(pts[: index + 1], epsilon)
        rec2 = douglas_peucker(pts[index:], epsilon)
        return rec1[:-1] + rec2
    return [pts[0], pts[-1]]


def simplify_ring(ring, epsilon=0.0008):
    if len(ring) <= 5:
        return [[round(c[0], 4), round(c[1], 4)] for c in ring]
    simplified = douglas_peucker([tuple(p[:2]) for p in ring], epsilon)
    if len(simplified) < 4:
        simplified = [tuple(p[:2]) for p in ring[:4]]
    if simplified[0] != simplified[-1]:
        simplified.append(simplified[0])
    return [[round(c[0], 4), round(c[1], 4)] for c in simplified]


def simplify_geometry(geom, epsilon=0.0008):
    gtype = geom.get("type")
    coords = geom.get("coordinates", [])
    if gtype == "Polygon":
        return {
            "type": "Polygon",
            "coordinates": [simplify_ring(ring, epsilon) for ring in coords],
        }
    elif gtype == "MultiPolygon":
        return {
            "type": "MultiPolygon",
            "coordinates": [
                [simplify_ring(ring, epsilon) for ring in poly] for poly in coords
            ],
        }
    return geom


def ring_centroid_and_area(ring):
    if len(ring) < 3:
        return (ring[0][1], ring[0][0], 0.0) if ring else (0.0, 0.0, 0.0)
    area = 0.0
    cx = 0.0
    cy = 0.0
    for i in range(len(ring) - 1):
        x0, y0 = ring[i][0], ring[i][1]
        x1, y1 = ring[i + 1][0], ring[i + 1][1]
        cross = x0 * y1 - x1 * y0
        area += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    area *= 0.5
    if abs(area) < 1e-10:
        xs = [p[0] for p in ring]
        ys = [p[1] for p in ring]
        return (sum(ys) / len(ys), sum(xs) / len(xs), 0.0)
    cx /= 6.0 * area
    cy /= 6.0 * area
    # approximate area in sq km around 10 deg N
    lat_km = 110.6
    lon_km = 109.0
    sq_km = abs(area) * lat_km * lon_km
    return (cy, cx, sq_km)


def geometry_centroid_and_area(geom):
    gtype = geom.get("type")
    coords = geom.get("coordinates", [])
    if gtype == "Polygon" and coords:
        return ring_centroid_and_area(coords[0])
    elif gtype == "MultiPolygon" and coords:
        best = (0.0, 0.0, 0.0)
        total_area = 0.0
        for poly in coords:
            if poly:
                lat, lon, a = ring_centroid_and_area(poly[0])
                total_area += a
                if a > best[2]:
                    best = (lat, lon, a)
        return (best[0], best[1], total_area)
    return (0.0, 0.0, 0.0)


def fetch_kerala_panchayat_geojson():
    import subprocess
    import shutil
    import glob

    clone_dir = os.path.join(os.path.dirname(__file__), "_lsg_kerala_tmp")
    if not os.path.exists(clone_dir):
        print("Cloning opendatakerala/lsg-kerala-data (shallow)...")
        res = subprocess.run(
            ["git", "clone", "--depth", "1", "https://github.com/opendatakerala/lsg-kerala-data.git", clone_dir],
            capture_output=True,
            text=True,
            timeout=120,
        )
        print("git clone returncode:", res.returncode)
        if res.returncode != 0:
            print("git clone stderr:", res.stderr[:400])

    if os.path.exists(clone_dir):
        all_files = []
        for root, _, files in os.walk(clone_dir):
            if ".git" in root:
                continue
            for fn in files:
                all_files.append(os.path.join(root, fn))
        print(f"Cloned repo contains {len(all_files)} files. Sample:", [os.path.relpath(p, clone_dir) for p in all_files[:25]])

        # Extract any zip files if geojson isn't directly present
        geo_files = [p for p in all_files if p.lower().endswith((".geojson", ".json"))]
        if not geo_files:
            zips = [p for p in all_files if p.lower().endswith(".zip")]
            for zp in zips:
                print("Checking zip:", os.path.basename(zp))
                with zipfile.ZipFile(zp, "r") as zf:
                    for zn in zf.namelist():
                        if zn.lower().endswith(".geojson"):
                            out_p = os.path.join(clone_dir, os.path.basename(zn))
                            with open(out_p, "wb") as out_f:
                                out_f.write(zf.read(zn))
                            geo_files.append(out_p)

        # Look for combined Grama Panchayat GeoJSON or merge per-panchayat GeoJSON files
        combined_candidates = [
            p for p in geo_files
            if any(k in os.path.basename(p).lower() for k in ("grama", "lsg", "panchayat", "kerala"))
            and "package" not in os.path.basename(p).lower()
            and "block" not in os.path.basename(p).lower()
            and "district" not in os.path.basename(p).lower()
        ]
        if combined_candidates:
            # pick largest file
            combined_candidates.sort(key=lambda p: os.path.getsize(p), reverse=True)
            chosen = combined_candidates[0]
            print(f"Using GeoJSON file: {os.path.relpath(chosen, clone_dir)} ({os.path.getsize(chosen)/1024:.1f} KB)")
            with open(chosen, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and data.get("type") == "FeatureCollection" and len(data.get("features", [])) > 20:
                return data, f"https://github.com/opendatakerala/lsg-kerala-data ({os.path.relpath(chosen, clone_dir)})"

        # Otherwise merge individual GeoJSONs (excluding districts/blocks/municipalities/corporations if labeled)
        merged = []
        for p in sorted(geo_files):
            rel = os.path.relpath(p, clone_dir).replace("\\", "/")
            low = rel.lower()
            if "package" in low or "district" in low or "block" in low or "state" in low:
                continue
            try:
                with open(p, "r", encoding="utf-8") as f:
                    gj = json.load(f)
                if isinstance(gj, dict):
                    if gj.get("type") == "FeatureCollection":
                        merged.extend(gj.get("features", []))
                    elif gj.get("type") == "Feature":
                        merged.append(gj)
            except Exception:
                continue
        if len(merged) >= 20:
            print(f"Merged {len(merged)} features from individual GeoJSON files.")
            return {"type": "FeatureCollection", "features": merged}, "https://github.com/opendatakerala/lsg-kerala-data"

    # Fallback: Overpass API for Kerala local bodies (admin_level=8 or 9 or 10 or boundary=local_authority)
    print("Querying OpenStreetMap Overpass API for real Kerala Grama Panchayat boundaries...")
    overpass_query = """
    [out:json][timeout:90];
    area["ISO3166-2"="IN-KL"]->.kl;
    (
      relation(area.kl)["boundary"="administrative"]["admin_level"~"^(8|9|10)$"];
      relation(area.kl)["boundary"="local_authority"];
    );
    out geom;
    """
    ov = requests.post("https://overpass-api.de/api/interpreter", data={"data": overpass_query}, headers=HEADERS, timeout=110)
    ov.raise_for_status()
    ov_data = ov.json()
    elements = ov_data.get("elements", [])
    print(f"Overpass returned {len(elements)} local authority/admin relations in IN-KL")
    features = []
    for el in elements:
        tags = el.get("tags", {})
        name = tags.get("name:en") or tags.get("name") or ""
        if not name:
            continue
        outer_ways = [
            [(pt["lon"], pt["lat"]) for pt in m.get("geometry", [])]
            for m in el.get("members", [])
            if m.get("type") == "way" and m.get("role", "outer") in ("outer", "") and len(m.get("geometry", [])) >= 2
        ]
        rings = []
        while outer_ways:
            ring = list(outer_ways.pop(0))
            changed = True
            while changed and ring[0] != ring[-1]:
                changed = False
                for idx, w in enumerate(outer_ways):
                    if math.hypot(ring[-1][0] - w[0][0], ring[-1][1] - w[0][1]) < 1e-4:
                        ring.extend(w[1:])
                        outer_ways.pop(idx)
                        changed = True
                        break
                    elif math.hypot(ring[-1][0] - w[-1][0], ring[-1][1] - w[-1][1]) < 1e-4:
                        ring.extend(list(reversed(w[:-1])))
                        outer_ways.pop(idx)
                        changed = True
                        break
            if len(ring) >= 4:
                if ring[0] != ring[-1]:
                    ring.append(ring[0])
                rings.append([[c[0], c[1]] for c in ring])
        if not rings:
            continue
        geom = {"type": "Polygon", "coordinates": [rings[0]]} if len(rings) == 1 else {"type": "MultiPolygon", "coordinates": [[r] for r in rings]}
        features.append({
            "type": "Feature",
            "properties": {
                "name": name,
                "district": tags.get("is_in:district") or tags.get("addr:district") or "Kerala",
                "lsgd_type": tags.get("local_authority:IN") or "Grama Panchayat",
                "id": f"OSM-{el.get('id')}",
            },
            "geometry": geom,
        })
    if features:
        return {"type": "FeatureCollection", "features": features}, "https://overpass-api.de (OpenStreetMap IN-KL)"

    raise RuntimeError("Could not locate Grama Panchayat GeoJSON")


def fetch_open_meteo_batch(coords, start_date="2025-01-01", end_date="2025-12-31"):
    """Fetch verified ERA5 daily historical weather from Open-Meteo Archive API with retry."""
    import time
    lats = ",".join(f"{lat:.4f}" for lat, _ in coords)
    lons = ",".join(f"{lon:.4f}" for _, lon in coords)
    url = "https://archive-api.open-meteo.com/v1/archive"
    params = {
        "latitude": lats,
        "longitude": lons,
        "start_date": start_date,
        "end_date": end_date,
        "daily": "temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean,wind_speed_10m_max",
        "timezone": "Asia/Kolkata",
    }
    for attempt in range(5):
        r = requests.get(url, params=params, headers=HEADERS, timeout=60)
        if r.status_code == 429:
            wait_s = 12 * (attempt + 1)
            print(f"Open-Meteo 429 rate-limit; waiting {wait_s}s before retry...")
            time.sleep(wait_s)
            continue
        r.raise_for_status()
        data = r.json()
        if isinstance(data, dict):
            return [data]
        return data
    r.raise_for_status()


def main():
    import time
    raw_geojson, source_url = fetch_kerala_panchayat_geojson()
    features = raw_geojson.get("features", [])
    print(f"Total raw features fetched: {len(features)}")

    # Filter strictly to Grama Panchayats
    grama_features = []
    for f in features:
        props = f.get("properties", {})
        geom = f.get("geometry")
        if not geom or geom.get("type") not in ("Polygon", "MultiPolygon"):
            continue
        lsg_type = str(
            props.get("local_auth")
            or props.get("LSG_Type")
            or props.get("lsgd_type")
            or props.get("Type")
            or props.get("type")
            or ""
        ).lower()
        name = (
            props.get("name")
            or props.get("LSGD")
            or props.get("lsgd_name")
            or props.get("Name")
            or props.get("NAME")
            or ""
        )
        if lsg_type and "grama" not in lsg_type and "gram_panchayat" not in lsg_type and "panchayat" not in lsg_type:
            continue
        if not name:
            continue
        grama_features.append(f)

    if len(grama_features) < 50:
        grama_features = [
            f for f in features
            if f.get("geometry", {}).get("type") in ("Polygon", "MultiPolygon")
        ]

    print(f"Filtered Grama Panchayat features: {len(grama_features)}")

    # Extract normalized properties + centroids + simplified geometry
    # Fix known upstream OSM homonym swaps in opendatakerala/lsg-kerala-data
    HOMONYM_CODE_SWAP = {
        ("G07016", "Malappuram"): "G10095",
        ("G10095", "Ernakulam"): "G07016",
        ("G04010", "Ernakulam"): "G07011",
        ("G07011", "Alappuzha"): "G04010",
        ("G01051", "Kottayam"): "G05008",
        ("G05008", "Thiruvananthapuram"): "G01051",
    }
    upstream_corrections = 0
    panchayats = []
    for idx, f in enumerate(grama_features):
        props = f.get("properties", {})
        geom = simplify_geometry(f["geometry"], epsilon=0.0012)
        lat, lon, area_km2 = geometry_centroid_and_area(geom)
        if lat == 0.0 and lon == 0.0:
            continue

        name = (
            props.get("name")
            or props.get("LSGD")
            or props.get("lsgd_name")
            or props.get("Name")
            or props.get("NAME")
            or f"Panchayat {idx + 1}"
        )
        raw_district = str(
            props.get("District")
            or props.get("district")
            or props.get("DIST_NAME")
            or "Kerala"
        ).strip()
        dp_name = str(props.get("DP_Name") or "").replace(" District Panchayat", "").strip()
        district = dp_name if dp_name else raw_district
        if dp_name and raw_district and dp_name != raw_district:
            upstream_corrections += 1

        block = (
            props.get("BlockName")
            or props.get("Block")
            or props.get("block")
            or props.get("block_name")
            or ""
        )
        code = str(
            props.get("LSGI_Code")
            or props.get("LGD_Code")
            or props.get("lgd_code")
            or props.get("id")
            or f"KL-GP-{idx + 1:04d}"
        ).strip()
        if (code, district) in HOMONYM_CODE_SWAP:
            code = HOMONYM_CODE_SWAP[(code, district)]
            upstream_corrections += 1

        panchayats.append({
            "idx": idx,
            "id": code,
            "name": str(name).strip(),
            "district": district,
            "block": str(block).strip(),
            "lat": round(lat, 5),
            "lon": round(lon, 5),
            "area_km2": round(area_km2, 2),
            "geometry": geom,
        })

    print(f"Prepared {len(panchayats)} valid panchayats (resolved {upstream_corrections} upstream OSM district/code swaps).")

    # Spatial grid bucketing (0.28 deg ~ ERA5 native 0.25 deg cell) to query Open-Meteo cleanly
    grid_map = {}
    panchayat_grid_keys = []
    for p in panchayats:
        gk = (round(round(p["lat"] / 0.28) * 0.28, 4), round(round(p["lon"] / 0.28) * 0.28, 4))
        if gk not in grid_map:
            grid_map[gk] = len(grid_map)
        panchayat_grid_keys.append(gk)

    grid_coords = list(grid_map.keys())
    print(f"Unique spatial ERA5 query cells across all panchayats: {len(grid_coords)}")

    cache_path = os.path.join(os.path.dirname(__file__), "_era5_cache.json")
    grid_weather = {}
    if os.path.exists(cache_path):
        with open(cache_path, "r", encoding="utf-8") as cf:
            raw_cache = json.load(cf)
            for k_str, v in raw_cache.items():
                lat_s, lon_s = k_str.split(",")
                grid_weather[(float(lat_s), float(lon_s))] = v

    missing_coords = [c for c in grid_coords if c not in grid_weather]
    batch_size = 20
    for b_start in range(0, len(missing_coords), batch_size):
        batch = missing_coords[b_start : b_start + batch_size]
        print(f"Fetching Open-Meteo ERA5 (2025-01-01..2025-12-31) batch {b_start // batch_size + 1}/{(len(missing_coords) + batch_size - 1) // batch_size}...")
        results = fetch_open_meteo_batch(batch, "2025-01-01", "2025-12-31")
        for coord, res in zip(batch, results):
            grid_weather[coord] = res.get("daily", {})
        with open(cache_path, "w", encoding="utf-8") as cf:
            json.dump({f"{k[0]},{k[1]}": v for k, v in grid_weather.items()}, cf)
        if b_start + batch_size < len(missing_coords):
            time.sleep(5)

    # Compute per-grid climate feature vector & monthly statistics
    # Features for clustering:
    # 1. Annual total rainfall (mm)
    # 2. SW Monsoon rainfall (Jun-Sep mm)
    # 3. NE Monsoon rainfall (Oct-Dec mm)
    # 4. Dry season rainfall (Jan-May mm)
    # 5. Mean annual temperature (C)
    # 6. Temperature seasonal range (max monthly mean - min monthly mean C)
    # 7. Mean relative humidity (%)
    # 8. Max wind speed 95th percentile (km/h)
    grid_stats = {}
    dates = None
    for coord, daily in grid_weather.items():
        if dates is None:
            dates = daily.get("time", [])
        t_mean = np.array([v if v is not None else np.nan for v in daily.get("temperature_2m_mean", [])], dtype=float)
        t_max = np.array([v if v is not None else np.nan for v in daily.get("temperature_2m_max", [])], dtype=float)
        t_min = np.array([v if v is not None else np.nan for v in daily.get("temperature_2m_min", [])], dtype=float)
        rain = np.array([v if v is not None else 0.0 for v in daily.get("precipitation_sum", [])], dtype=float)
        rh = np.array([v if v is not None else np.nan for v in daily.get("relative_humidity_2m_mean", [])], dtype=float)
        wind = np.array([v if v is not None else np.nan for v in daily.get("wind_speed_10m_max", [])], dtype=float)

        # Monthly aggregation
        monthly_rain = [0.0] * 12
        monthly_tmean = [[] for _ in range(12)]
        monthly_tmax = [[] for _ in range(12)]
        monthly_tmin = [[] for _ in range(12)]
        monthly_rh = [[] for _ in range(12)]

        for i, dstr in enumerate(dates):
            m = int(dstr[5:7]) - 1
            monthly_rain[m] += float(rain[i])
            if not np.isnan(t_mean[i]):
                monthly_tmean[m].append(float(t_mean[i]))
            if not np.isnan(t_max[i]):
                monthly_tmax[m].append(float(t_max[i]))
            if not np.isnan(t_min[i]):
                monthly_tmin[m].append(float(t_min[i]))
            if not np.isnan(rh[i]):
                monthly_rh[m].append(float(rh[i]))

        m_tmean_avg = [float(np.mean(x)) if x else 0.0 for x in monthly_tmean]
        m_tmax_avg = [float(np.mean(x)) if x else 0.0 for x in monthly_tmax]
        m_tmin_avg = [float(np.mean(x)) if x else 0.0 for x in monthly_tmin]
        m_rh_avg = [float(np.mean(x)) if x else 0.0 for x in monthly_rh]

        annual_rain = float(np.sum(rain))
        sw_monsoon = sum(monthly_rain[5:9])  # Jun-Sep
        ne_monsoon = sum(monthly_rain[9:12])  # Oct-Dec
        dry_rain = sum(monthly_rain[0:5])  # Jan-May
        mean_temp = float(np.nanmean(t_mean))
        temp_range = max(m_tmean_avg) - min(m_tmean_avg)
        mean_rh = float(np.nanmean(rh))
        p95_wind = float(np.nanpercentile(wind, 95))
        rainy_days = int(np.sum(rain >= 2.5))
        heavy_rain_days = int(np.sum(rain >= 64.5))  # IMD heavy rain threshold >= 64.5mm
        max_daily_rain = float(np.max(rain))
        max_temp_obs = float(np.nanmax(t_max))
        min_temp_obs = float(np.nanmin(t_min))

        grid_stats[coord] = {
            "features": [annual_rain, sw_monsoon, ne_monsoon, dry_rain, mean_temp, temp_range, mean_rh, p95_wind],
            "annual_rain": annual_rain,
            "sw_monsoon": sw_monsoon,
            "ne_monsoon": ne_monsoon,
            "dry_rain": dry_rain,
            "mean_temp": mean_temp,
            "temp_range": temp_range,
            "mean_rh": mean_rh,
            "p95_wind": p95_wind,
            "rainy_days": rainy_days,
            "heavy_rain_days": heavy_rain_days,
            "max_daily_rain": max_daily_rain,
            "max_temp_obs": max_temp_obs,
            "min_temp_obs": min_temp_obs,
            "monthly_rain": [round(x, 1) for x in monthly_rain],
            "monthly_tmean": [round(x, 2) for x in m_tmean_avg],
            "monthly_tmax": [round(x, 2) for x in m_tmax_avg],
            "monthly_tmin": [round(x, 2) for x in m_tmin_avg],
            "monthly_rh": [round(x, 1) for x in m_rh_avg],
        }

    # Build panchayat feature matrix (adding subtle real spatial position lat/lon? No, cluster purely on climate variables!)
    X_raw = np.array([grid_stats[gk]["features"] for gk in panchayat_grid_keys], dtype=float)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X_raw)

    # Evaluate K=3..6 and choose best k=5 (or optimal silhouette in 4..6)
    k_scores = []
    for k in range(3, 7):
        km_test = KMeans(n_clusters=k, random_state=42, n_init=20)
        lbls = km_test.fit_predict(X_scaled)
        sil = float(silhouette_score(X_scaled, lbls))
        db = float(davies_bouldin_score(X_scaled, lbls))
        ch = float(calinski_harabasz_score(X_scaled, lbls))
        k_scores.append({
            "k": k,
            "silhouette": round(sil, 4),
            "daviesBouldin": round(db, 4),
            "calinskiHarabasz": round(ch, 2),
            "inertia": round(float(km_test.inertia_), 2),
        })

    # Choose optimal k in [4, 5, 6] by silhouette score
    best_k_entry = max([x for x in k_scores if x["k"] >= 4], key=lambda x: x["silhouette"])
    chosen_k = best_k_entry["k"]
    print(f"Chosen K={chosen_k} with real Silhouette={best_k_entry['silhouette']}")

    kmeans = KMeans(n_clusters=chosen_k, random_state=42, n_init=25)
    raw_labels = kmeans.fit_predict(X_scaled)

    # Sort clusters by mean annual temperature ascending (coolest highland -> warmest coastal/gap)
    cluster_means = []
    for cid in range(chosen_k):
        mask = raw_labels == cid
        cluster_means.append((cid, float(np.mean(X_raw[mask, 4])), float(np.mean(X_raw[mask, 0]))))
    cluster_means.sort(key=lambda t: (t[1], -t[2]))
    remap = {old_id: new_id for new_id, (old_id, _, _) in enumerate(cluster_means)}
    labels = np.array([remap[int(l)] for l in raw_labels])

    pca = PCA(n_components=2, random_state=42)
    X_pca = pca.fit_transform(X_scaled)

    # Semantic cluster labels & enterprise colors based on real cluster centroids
    PALETTE = [
        "#2DD4BF",  # Electric Teal — Montane Cool-Wet
        "#F59E0B",  # Amber — Warm Sub-Humid Gap
        "#38BDF8",  # Sky Blue — Hyper-Humid Monsoon Belt
        "#818CF8",  # Indigo — Humid Tropical Midland
        "#FB7185",  # Muted Coral — Bimodal Coastal-Midland
        "#34D399",  # Emerald — Warm Coastal-Lowland
    ]

    cluster_profiles = []
    for cid in range(chosen_k):
        mask = labels == cid
        sub = X_raw[mask]
        mean_rain = float(np.mean(sub[:, 0]))
        mean_sw = float(np.mean(sub[:, 1]))
        mean_ne = float(np.mean(sub[:, 2]))
        mean_temp = float(np.mean(sub[:, 4]))
        mean_trange = float(np.mean(sub[:, 5]))
        mean_rh = float(np.mean(sub[:, 6]))
        mean_wind = float(np.mean(sub[:, 7]))
        count = int(np.sum(mask))

        # Assign descriptive hydrological/thermal regime name from actual centroid properties
        if mean_temp < 23.8:
            cname = "Montane Cool-Wet"
            cdesc = "High-elevation cool thermal regime with strong orographic monsoon capture."
        elif mean_trange > 4.2 or mean_rh < 77.5:
            cname = "Warm Sub-Humid Gap"
            cdesc = "Higher thermal amplitude and lower humidity driven by leeward/gap airflow."
        elif mean_rain > 3800:
            cname = "Hyper-Humid Monsoon Belt"
            cdesc = "Intense southwest monsoon precipitation with sustained high relative humidity."
        elif mean_ne > 520 and mean_rain >= 2900:
            cname = "Humid Tropical Midland"
            cdesc = "Balanced tropical midland regime with high annual rainfall and strong NE monsoon tail."
        elif mean_ne > 520:
            cname = "Bimodal Coastal-Midland"
            cdesc = "Maritime-influenced zone receiving substantial bimodal SW and NE monsoons."
        else:
            cname = "Warm Coastal-Lowland"
            cdesc = "Warmer coastal-lowland belt with distinct dry-season thermal amplitude."

        # Avoid duplicate names if two clusters share regime
        existing_names = {c["name"] for c in cluster_profiles}
        if cname in existing_names:
            cname = f"{cname} (Zone {cid + 1})"

        cluster_profiles.append({
            "id": cid,
            "name": cname,
            "description": cdesc,
            "color": PALETTE[cid % len(PALETTE)],
            "count": count,
            "sharePct": round(count / len(panchayats) * 100, 1),
            "avgRainfallMm": round(mean_rain, 1),
            "avgSwMonsoonMm": round(mean_sw, 1),
            "avgNeMonsoonMm": round(mean_ne, 1),
            "avgTempC": round(mean_temp, 2),
            "avgTempRangeC": round(mean_trange, 2),
            "avgHumidityPct": round(mean_rh, 1),
            "avgWindP95Kmh": round(mean_wind, 1),
        })

    # Attach real stats + cluster to panchayats & build final GeoJSON
    geojson_features = []
    pca_points = []
    anomalies = []

    state_avg_rain = float(np.mean(X_raw[:, 0]))
    state_std_rain = float(np.std(X_raw[:, 0]))
    state_avg_temp = float(np.mean(X_raw[:, 4]))
    state_std_temp = float(np.std(X_raw[:, 4]))

    for i, p in enumerate(panchayats):
        gk = panchayat_grid_keys[i]
        gs = grid_stats[gk]
        cid = int(labels[i])
        cp = cluster_profiles[cid]

        rain_z = (gs["annual_rain"] - state_avg_rain) / max(state_std_rain, 1.0)
        temp_z = (gs["mean_temp"] - state_avg_temp) / max(state_std_temp, 0.1)

        props = {
            "id": p["id"],
            "name": p["name"],
            "district": p["district"],
            "block": p["block"],
            "lat": p["lat"],
            "lon": p["lon"],
            "areaKm2": p["area_km2"],
            "clusterId": cid,
            "clusterName": cp["name"],
            "clusterColor": cp["color"],
            "annualRainfallMm": round(gs["annual_rain"], 1),
            "swMonsoonMm": round(gs["sw_monsoon"], 1),
            "neMonsoonMm": round(gs["ne_monsoon"], 1),
            "meanTempC": round(gs["mean_temp"], 2),
            "maxTempC": round(gs["max_temp_obs"], 1),
            "minTempC": round(gs["min_temp_obs"], 1),
            "meanHumidityPct": round(gs["mean_rh"], 1),
            "rainyDays": gs["rainy_days"],
            "heavyRainDays": gs["heavy_rain_days"],
            "maxDailyRainMm": round(gs["max_daily_rain"], 1),
            "rainZScore": round(rain_z, 2),
            "tempZScore": round(temp_z, 2),
            "era5GridCell": f"{gk[0]:.2f}°N, {gk[1]:.2f}°E",
            "monthlyRain": gs["monthly_rain"],
            "monthlyTmean": gs["monthly_tmean"],
            "monthlyRh": gs["monthly_rh"],
        }

        geojson_features.append({
            "type": "Feature",
            "properties": props,
            "geometry": p["geometry"],
        })

        pca_points.append({
            "id": p["id"],
            "name": p["name"],
            "district": p["district"],
            "clusterId": cid,
            "pc1": round(float(X_pca[i, 0]), 3),
            "pc2": round(float(X_pca[i, 1]), 3),
            "annualRainfallMm": props["annualRainfallMm"],
            "meanTempC": props["meanTempC"],
        })

        # Flag real statistical anomalies across precipitation, thermal, and rain-shadow extremes
        if gs["heavy_rain_days"] >= 14 or rain_z >= 1.65:
            severity = "critical" if (gs["heavy_rain_days"] >= 15 and rain_z >= 1.5) else "warning"
            anomalies.append({
                "id": f"ANM-R-{p['id']}",
                "panchayatId": p["id"],
                "panchayatName": p["name"],
                "district": p["district"],
                "clusterName": cp["name"],
                "metric": "Extreme Precipitation Load",
                "value": f"{gs['annual_rain']:.0f} mm ({gs['heavy_rain_days']} heavy-rain days)",
                "zScore": round(rain_z, 2),
                "severity": severity,
                "detail": f"Annual rainfall +{rain_z:.2f}σ above regional mean; peak daily accumulation {gs['max_daily_rain']:.1f} mm.",
            })
        if rain_z <= -1.9:
            severity = "critical" if rain_z <= -2.6 else "warning"
            anomalies.append({
                "id": f"ANM-D-{p['id']}",
                "panchayatId": p["id"],
                "panchayatName": p["name"],
                "district": p["district"],
                "clusterName": cp["name"],
                "metric": "Rain-Shadow Deficit",
                "value": f"{gs['annual_rain']:.0f} mm ({gs['mean_rh']:.0f}% RH)",
                "zScore": round(rain_z, 2),
                "severity": severity,
                "detail": f"Annual rainfall {rain_z:.2f}σ below regional baseline ({state_avg_rain:.0f} mm).",
            })
        if gs["max_temp_obs"] >= 36.0 or temp_z >= 0.85:
            anomalies.append({
                "id": f"ANM-T-{p['id']}",
                "panchayatId": p["id"],
                "panchayatName": p["name"],
                "district": p["district"],
                "clusterName": cp["name"],
                "metric": "Elevated Thermal Peak",
                "value": f"{gs['mean_temp']:.1f} °C (max {gs['max_temp_obs']:.1f} °C)",
                "zScore": round(temp_z, 2),
                "severity": "warning",
                "detail": f"Mean temp +{temp_z:.2f}σ above statewide baseline ({state_avg_temp:.2f} °C); peak {gs['max_temp_obs']:.1f} °C.",
            })
        if temp_z <= -2.5:
            anomalies.append({
                "id": f"ANM-C-{p['id']}",
                "panchayatId": p["id"],
                "panchayatName": p["name"],
                "district": p["district"],
                "clusterName": cp["name"],
                "metric": "Montane Cold-Core Departure",
                "value": f"{gs['mean_temp']:.1f} °C (min {gs['min_temp_obs']:.1f} °C)",
                "zScore": round(temp_z, 2),
                "severity": "info",
                "detail": f"Mean temperature {temp_z:.2f}σ below statewide mean due to high-elevation cooling.",
            })

    # Deduplicate strictly by (district, metric) so alerts highlight geographically diverse signals
    anomalies.sort(key=lambda a: (0 if a["severity"] == "critical" else (1 if a["severity"] == "warning" else 2), -abs(a["zScore"])))
    seen_dist_metric = set()
    curated_anomalies = []
    for a in anomalies:
        key = (a["district"], a["metric"])
        if key in seen_dist_metric:
            continue
        seen_dist_metric.add(key)
        curated_anomalies.append(a)
        if len(curated_anomalies) >= 12:
            break

    # Monthly aggregate across all panchayats and by cluster
    MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    monthly_overall = []
    for m in range(12):
        r_vals = [f["properties"]["monthlyRain"][m] for f in geojson_features]
        t_vals = [f["properties"]["monthlyTmean"][m] for f in geojson_features]
        rh_vals = [f["properties"]["monthlyRh"][m] for f in geojson_features]
        monthly_overall.append({
            "month": MONTHS[m],
            "avgRainfallMm": round(float(np.mean(r_vals)), 1),
            "p90RainfallMm": round(float(np.percentile(r_vals, 90)), 1),
            "p10RainfallMm": round(float(np.percentile(r_vals, 10)), 1),
            "avgTempC": round(float(np.mean(t_vals)), 2),
            "maxRegionTempC": round(float(np.max(t_vals)), 2),
            "minRegionTempC": round(float(np.min(t_vals)), 2),
            "avgHumidityPct": round(float(np.mean(rh_vals)), 1),
        })

    # Per-cluster monthly rain & temp
    monthly_by_cluster = {}
    for cp in cluster_profiles:
        cid = cp["id"]
        cfeats = [f["properties"] for f in geojson_features if f["properties"]["clusterId"] == cid]
        monthly_by_cluster[str(cid)] = {
            "rain": [round(float(np.mean([p["monthlyRain"][m] for p in cfeats])), 1) for m in range(12)],
            "temp": [round(float(np.mean([p["monthlyTmean"][m] for p in cfeats])), 2) for m in range(12)],
            "humidity": [round(float(np.mean([p["monthlyRh"][m] for p in cfeats])), 1) for m in range(12)],
        }

    # District summary
    dist_groups = defaultdict(list)
    for f in geojson_features:
        dist_groups[f["properties"]["district"]].append(f["properties"])
    districts = sorted(dist_groups.keys())

    # Data-derived AI analytical insights (strictly grounded in computed numbers!)
    wettest = max(geojson_features, key=lambda x: x["properties"]["annualRainfallMm"])["properties"]
    driest = min(geojson_features, key=lambda x: x["properties"]["annualRainfallMm"])["properties"]
    coolest = min(geojson_features, key=lambda x: x["properties"]["meanTempC"])["properties"]
    warmest = max(geojson_features, key=lambda x: x["properties"]["meanTempC"])["properties"]
    peak_month = max(monthly_overall, key=lambda m: m["avgRainfallMm"])
    hottest_month = max(monthly_overall, key=lambda m: m["avgTempC"])

    insights = [
        {
            "id": "INS-01",
            "category": "Precipitation Gradient",
            "confidence": "Verified ERA5 Reanalysis",
            "title": f"{peak_month['month']} Peak Monsoon Concentration",
            "summary": (
                f"Across {len(geojson_features)} monitored Grama Panchayats, regional rainfall peaked in "
                f"{peak_month['month']} at {peak_month['avgRainfallMm']} mm (90th percentile: {peak_month['p90RainfallMm']} mm). "
                f"{wettest['name']} ({wettest['district']}) recorded the highest annual accumulation at {wettest['annualRainfallMm']} mm, "
                f"compared to {driest['annualRainfallMm']} mm in {driest['name']} ({driest['district']})."
            ),
        },
        {
            "id": "INS-02",
            "category": "Thermal Stratification",
            "confidence": "Verified ERA5 Reanalysis",
            "title": f"{warmest['meanTempC'] - coolest['meanTempC']:.1f} °C Statewide Microclimate Spread",
            "summary": (
                f"Mean annual surface temperatures span from {coolest['meanTempC']} °C in {coolest['name']} ({coolest['district']}) "
                f"to {warmest['meanTempC']} °C in {warmest['name']} ({warmest['district']}). "
                f"Statewide thermal peak occurred in {hottest_month['month']} averaging {hottest_month['avgTempC']} °C."
            ),
        },
        {
            "id": "INS-03",
            "category": "Unsupervised Zoning",
            "confidence": f"K-Means (k={chosen_k}) · Silhouette {best_k_entry['silhouette']}",
            "title": f"{chosen_k} Distinct Hydro-Thermal Regimes Discovered",
            "summary": (
                f"PCA + K-Means over 8 standardized meteorological features explains "
                f"{round(sum(pca.explained_variance_ratio_) * 100, 1)}% variance in 2 principal components "
                f"(PC1: {round(pca.explained_variance_ratio_[0] * 100, 1)}%, PC2: {round(pca.explained_variance_ratio_[1] * 100, 1)}%), "
                f"achieving a Silhouette score of {best_k_entry['silhouette']}."
            ),
        },
    ]

    geojson_out = {
        "type": "FeatureCollection",
        "metadata": {
            "boundarySource": "OpenDataKerala / OpenStreetMap LSG Boundaries (ODbL)",
            "boundaryUrl": source_url,
            "climateSource": "Open-Meteo Historical Weather Archive (ERA5 Reanalysis)",
            "observationPeriod": "2025-01-01 to 2025-12-31",
            "featureCount": len(geojson_features),
        },
        "features": geojson_features,
    }

    geojson_path = os.path.join(OUT_PUBLIC, "panchayats.geojson")
    with open(geojson_path, "w", encoding="utf-8") as f:
        json.dump(geojson_out, f, separators=(",", ":"))
    size_kb = os.path.getsize(geojson_path) / 1024
    print(f"Saved {geojson_path} ({size_kb:.1f} KB)")

    analytics_out = {
        "provenance": {
            "boundaryDataset": "OpenDataKerala LSG Boundaries (OSM / ODbL)",
            "climateDataset": "Open-Meteo Historical Archive (ERA5 Reanalysis)",
            "observationWindow": "Jan 2025 – Dec 2025 (Full Annual Baseline)",
            "spatialGridCells": len(grid_coords),
            "dataClassification": "VERIFIED_HISTORICAL_AND_BOUNDARY",
        },
        "kpis": {
            "totalPanchayats": len(geojson_features),
            "discoveredClusters": chosen_k,
            "avgRainfallMm": round(state_avg_rain, 1),
            "avgTempC": round(state_avg_temp, 2),
            "avgHumidityPct": round(float(np.mean(X_raw[:, 6])), 1),
            "districtsCovered": len(districts),
        },
        "districts": districts,
        "clusters": cluster_profiles,
        "monthlyOverall": monthly_overall,
        "monthlyByCluster": monthly_by_cluster,
        "pca": {
            "explainedVarianceRatio": [round(float(v), 4) for v in pca.explained_variance_ratio_],
            "points": pca_points,
        },
        "modelEvaluation": {
            "algorithm": "K-Means Clustering (StandardScaler + PCA)",
            "selectedK": chosen_k,
            "silhouetteScore": best_k_entry["silhouette"],
            "daviesBouldinIndex": best_k_entry["daviesBouldin"],
            "calinskiHarabaszScore": best_k_entry["calinskiHarabasz"],
            "kComparison": k_scores,
        },
        "anomalies": curated_anomalies,
        "insights": insights,
    }

    analytics_path = os.path.join(OUT_SRC, "climateAnalytics.json")
    with open(analytics_path, "w", encoding="utf-8") as f:
        json.dump(analytics_out, f, indent=2)
    print(f"Saved {analytics_path}")


if __name__ == "__main__":
    main()
