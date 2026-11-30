import json
import numpy as np

def analyze_national():
    with open("public/data/years/climate_2025.json", "r", encoding="utf-8") as f:
        data = json.load(f)

    dists = [d for d in data.get("districts", {}).values() if d.get("available")]
    print(f"\nTotal All-India Districts Analyzed: {len(dists)}")

    state_to_clusters = {}
    state_to_rains = {}
    state_to_temps = {}
    cluster_records = {}

    for d in dists:
        st = d.get("state")
        cid = d.get("clusterId")
        rain = d.get("annualRainfallMm")
        temp = d.get("meanTempC")
        rh = d.get("meanHumidityPct")
        sw = d.get("swMonsoonMm")
        ne = d.get("neMonsoonMm")

        state_to_clusters.setdefault(st, set()).add(cid)
        if rain is not None:
            state_to_rains.setdefault(st, []).append(rain)
        if temp is not None:
            state_to_temps.setdefault(st, []).append(temp)
        cluster_records.setdefault(cid, []).append({
            "rain": rain, "temp": temp, "rh": rh, "sw": sw, "ne": ne, "name": d.get("name")
        })

    hetero = {st: clist for st, clist in state_to_clusters.items() if len(clist) > 1}
    print(f"Total States/UTs: {len(state_to_clusters)}")
    print(f"Heterogeneous States (multi-cluster within single state): {len(hetero)} ({len(hetero)/len(state_to_clusters)*100:.1f}%)")

    print("\nNational Clusters (k=5):")
    for cid in sorted(cluster_records.keys()):
        recs = cluster_records[cid]
        c_meta = next((c for c in data.get("clusters", []) if c.get("id") == cid), {})
        rains = [r["rain"] for r in recs if r["rain"] is not None]
        temps = [r["temp"] for r in recs if r["temp"] is not None]
        rhs = [r["rh"] for r in recs if r["rh"] is not None]
        print(f"  Cluster {cid}: {c_meta.get('name', 'Regime')} (N={len(recs)}, {len(recs)/len(dists)*100:.1f}%):")
        print(f"    Rain: mean={np.mean(rains):.1f} mm, Temp: mean={np.mean(temps):.2f} C, RH: mean={np.mean(rhs):.1f}%")

if __name__ == "__main__":
    analyze_national()
