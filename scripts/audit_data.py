import json
from collections import Counter, defaultdict
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import (
    silhouette_score,
    davies_bouldin_score,
    calinski_harabasz_score,
)


def main():
    with open("scripts/_lsg_kerala_tmp/data/kerala_lsg_data.geojson", encoding="utf-8") as f:
        raw = json.load(f)
    with open("public/data/panchayats.geojson", encoding="utf-8") as f:
        proc = json.load(f)
    with open("src/data/climateAnalytics.json", encoding="utf-8") as f:
        ana = json.load(f)
    with open("scripts/_era5_cache.json", encoding="utf-8") as f:
        era5 = json.load(f)

    raw_gps = [x for x in raw["features"] if x["properties"].get("local_auth") == "gram_panchayat"]
    print(f"Raw features: {len(raw['features'])} | Grama Panchayats: {len(raw_gps)}")
    print(f"Processed features: {len(proc['features'])}")

    # 1. Cross-district block checks in source data
    target_blocks = {
        "Irikkur Block Panchayat",
        "Vellangallur Block Panchayat",
        "Devikulam Block Panchayat",
        "Ochira Block Panchayat",
    }
    print("\n--- Cross-district block records in upstream OSM dataset ---")
    block_dist_counts = defaultdict(Counter)
    for feat in proc["features"]:
        p = feat["properties"]
        block_dist_counts[p["block"]][p["district"]] += 1
        if p["block"] in target_blocks:
            # print only minority-district rows to keep output concise
            pass
    for b in sorted(target_blocks):
        print(f"  {b}: {dict(block_dist_counts[b])}")
        for feat in proc["features"]:
            p = feat["properties"]
            if p["block"] == b and block_dist_counts[b][p["district"]] <= 2:
                print(f"    -> {p['id']} {p['name']} (District={p['district']}, Block={p['block']})")

    # 2. Recompute 8-feature matrix & clustering metrics from ERA5 cache
    era5_parsed = {}
    for k_str, daily in era5.items():
        lat_s, lon_s = k_str.split(",")
        dates = daily["time"]
        t_mean = np.array([v if v is not None else np.nan for v in daily["temperature_2m_mean"]], dtype=float)
        rain = np.array([v if v is not None else 0.0 for v in daily["precipitation_sum"]], dtype=float)
        rh = np.array([v if v is not None else np.nan for v in daily["relative_humidity_2m_mean"]], dtype=float)
        wind = np.array([v if v is not None else np.nan for v in daily["wind_speed_10m_max"]], dtype=float)
        m_rain = [0.0] * 12
        m_t = [[] for _ in range(12)]
        for i, dstr in enumerate(dates):
            m = int(dstr[5:7]) - 1
            m_rain[m] += float(rain[i])
            if not np.isnan(t_mean[i]):
                m_t[m].append(float(t_mean[i]))
        m_tavg = [float(np.mean(x)) for x in m_t]
        era5_parsed[(float(lat_s), float(lon_s))] = [
            float(np.sum(rain)),
            sum(m_rain[5:9]),
            sum(m_rain[9:12]),
            sum(m_rain[0:5]),
            float(np.nanmean(t_mean)),
            max(m_tavg) - min(m_tavg),
            float(np.nanmean(rh)),
            float(np.nanpercentile(wind, 95)),
        ]

    X = np.array([
        era5_parsed[(round(round(f["properties"]["lat"] / 0.28) * 0.28, 4), round(round(f["properties"]["lon"] / 0.28) * 0.28, 4))]
        for f in proc["features"]
    ])
    Xs = StandardScaler().fit_transform(X)
    labels_stored = [f["properties"]["clusterId"] for f in proc["features"]]
    sil = round(float(silhouette_score(Xs, labels_stored)), 4)
    db = round(float(davies_bouldin_score(Xs, labels_stored)), 4)
    ch = round(float(calinski_harabasz_score(Xs, labels_stored)), 2)

    print("\n--- Clustering Metric Verification ---")
    print(f"Recomputed Silhouette: {sil} (analytics.json: {ana['modelEvaluation']['silhouetteScore']})")
    print(f"Recomputed Davies-Bouldin: {db} (analytics.json: {ana['modelEvaluation']['daviesBouldinIndex']})")
    print(f"Recomputed Calinski-Harabasz: {ch} (analytics.json: {ana['modelEvaluation']['calinskiHarabaszScore']})")


if __name__ == "__main__":
    main()
