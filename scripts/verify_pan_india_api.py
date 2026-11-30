"""Automated 36-State/UT API & GIS Hierarchy Verification Suite."""

import json
import sys
import urllib.parse
import urllib.request

BASE = "http://127.0.0.1:8000/api"


def get_json(path: str):
    with urllib.request.urlopen(f"{BASE}{path}", timeout=10) as resp:
        assert resp.status == 200, f"HTTP {resp.status} for {path}"
        return json.loads(resp.read().decode("utf-8"))


def main():
    health = get_json("/health")
    assert health["status"] == "ok", f"Health unexpected: {health}"

    cov = get_json("/geo/coverage")
    assert cov["statesTotal"] == 36, f"Expected 36 states, got {cov['statesTotal']}"
    print("Coverage totals:", cov["totals"])

    states_gj = get_json("/geo/states")
    assert len(states_gj["features"]) == 36, f"Expected 36 state polygons, got {len(states_gj['features'])}"

    st_dir = get_json("/states")
    assert st_dir["count"] == 36, f"Expected 36 state directory entries, got {st_dir['count']}"

    passed_states = 0
    failed = []
    for st in st_dir["states"]:
        sid = st["stateId"]
        sname = st["name"]
        q = urllib.parse.urlencode({"state_id": sid, "state": sname})
        d_list = get_json(f"/districts?{q}")
        d_gj = get_json(f"/geo/districts?{q}")
        if not d_list["districts"] or not d_gj["features"]:
            failed.append((sname, "no districts"))
            continue

        d0 = d_list["districts"][0]
        dq = urllib.parse.urlencode({
            "district_id": d0["uid"],
            "district": d0["name"],
            "state_id": sid,
            "state": sname,
        })
        b_res = get_json(f"/geo/blocks?{dq}")
        sd_res = get_json(f"/geo/subdistricts?{dq}")
        if b_res["count"] == 0 and sd_res["count"] == 0:
            failed.append((sname, f"0 blocks & 0 subdistricts for {d0['name']}"))
            continue

        bc = b_res["blocks"][0]["blockId"] if b_res["blocks"] else ""
        pq = urllib.parse.urlencode({
            "block_code": bc,
            "district_id": d0["uid"],
            "state_id": sid,
            "state": sname,
        })
        p_res = get_json(f"/geo/panchayats?{pq}")
        v_res = get_json(f"/geo/villages?{pq}")

        passed_states += 1
        print(
            f"[OK] {sname:<40} | dt={len(d_list['districts']):>2} | "
            f"d0={d0['name'][:18]:<18} blk={b_res['count']:>2} sd={sd_res['count']:>2} "
            f"gp={p_res['count']:>3} vil={v_res['count']:>3}"
        )

    # Verify Kerala 941 GP ERA5 baseline preservation
    kr_p = get_json("/panchayats?block_id=" + urllib.parse.quote("BLK::596::adimali-block-panchayat") + "&district=Idukki&state=Kerala")
    assert kr_p["available"] and kr_p["count"] == 5, f"Kerala Adimali mismatch: {kr_p['count']}"
    assert kr_p["features"][0]["properties"]["annualRainfallMm"] is not None

    # Verify search endpoint
    sr_ad = get_json("/geo/search?q=Adimali")
    assert sr_ad["count"] >= 1, "Expected Adimali search hit"
    sr_ap = get_json("/geo/search?q=Visakhapatnam")
    assert sr_ap["count"] >= 1, "Expected Visakhapatnam search hit"

    # Verify generic boundaries endpoint
    bnd = get_json("/geo/boundaries?level=blocks&code=596")
    assert bnd["available"] and bnd["count"] > 0

    print(f"\nSUMMARY: {passed_states}/36 States/UTs verified with live districts & sub-district polygons. Failures: {len(failed)}")
    if failed:
        print("FAILURES:", failed)
        sys.exit(1)


if __name__ == "__main__":
    main()
