import json
import numpy as np

def analyze():
    with open("public/data/panchayats.geojson", "r", encoding="utf-8") as f:
        gj = json.load(f)

    feats = gj["features"]
    print(f"Total Kerala Panchayats: {len(feats)}")

    block_to_clusters = {}
    block_to_rains = {}
    block_to_temps = {}
    cluster_records = {}

    for ft in feats:
        p = ft["properties"]
        b = f"{p.get('district')}::{p.get('block')}"
        cid = p.get("clusterId")
        rain = p.get("annualRainfallMm")
        temp = p.get("meanTempC")
        rh = p.get("meanHumidityPct")
        sw = p.get("swMonsoonMm")
        ne = p.get("neMonsoonMm")

        block_to_clusters.setdefault(b, set()).add(cid)
        if rain is not None:
            block_to_rains.setdefault(b, []).append(rain)
        if temp is not None:
            block_to_temps.setdefault(b, []).append(temp)
        cluster_records.setdefault(cid, []).append({
            "rain": rain, "temp": temp, "rh": rh, "sw": sw, "ne": ne, "name": p.get("name")
        })

    hetero = {b: clist for b, clist in block_to_clusters.items() if len(clist) > 1}
    print(f"Total Administrative Blocks: {len(block_to_clusters)}")
    print(f"Heterogeneous Blocks (multi-cluster within single block): {len(hetero)} ({len(hetero)/len(block_to_clusters)*100:.1f}%)")
    
    print("\nTop Heterogeneous Blocks in Kerala (Sharpest within-block microclimate divergence):")
    sorted_hetero = sorted(hetero.items(), key=lambda kv: (len(kv[1]), np.std(block_to_rains[kv[0]])), reverse=True)
    for b, clist in sorted_hetero[:10]:
        rains = block_to_rains[b]
        temps = block_to_temps[b]
        print(f"  * {b}: {len(clist)} distinct microclimate regimes {clist}")
        print(f"      Rainfall span: {min(rains):.0f} mm to {max(rains):.0f} mm (delta = {max(rains)-min(rains):.0f} mm, std = {np.std(rains):.1f} mm)")
        print(f"      Temperature span: {min(temps):.1f} C to {max(temps):.1f} C (delta = {max(temps)-min(temps):.1f} C, std = {np.std(temps):.2f} C)")

    print("\nCluster Centroid Characteristics (Kerala Panchayats, k=6):")
    for cid in sorted(cluster_records.keys()):
        recs = cluster_records[cid]
        rains = [r["rain"] for r in recs if r["rain"] is not None]
        temps = [r["temp"] for r in recs if r["temp"] is not None]
        rhs = [r["rh"] for r in recs if r["rh"] is not None]
        sws = [r["sw"] for r in recs if r["sw"] is not None]
        nes = [r["ne"] for r in recs if r["ne"] is not None]
        print(f"  Cluster {cid} (N={len(recs)}, {len(recs)/len(feats)*100:.1f}%):")
        print(f"    Rain: mean={np.mean(rains):.1f} mm, SW={np.mean(sws):.1f} mm, NE={np.mean(nes):.1f} mm")
        print(f"    Temp: mean={np.mean(temps):.2f} C, RH: mean={np.mean(rhs):.1f}%")

if __name__ == "__main__":
    analyze()
