"""Acquire official LGD administrative code tables and Pan-India GIS boundary archives.

Preserves original downloaded files in data/raw/ and writes source provenance metadata.
Uses Windows OS truststore for HTTPS verification without bypassing TLS security.
"""

import json
import os
import sys
import time
import truststore
import requests

truststore.inject_into_ssl()

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(BASE_DIR, "data", "raw")
RAW_LGD_DIR = os.path.join(RAW_DIR, "lgd_tables")
RAW_GIS_DIR = os.path.join(RAW_DIR, "gis_parquet")
RAW_SOI_DIR = os.path.join(RAW_DIR, "soi_zips")
META_DIR = os.path.join(BASE_DIR, "data", "metadata")

HEADERS = {"User-Agent": "MicroClimateAI-PanIndiaGIS/1.0"}


def download_file(url: str, dest: str, max_attempts: int = 4) -> dict:
    import subprocess
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest) and os.path.getsize(dest) > 1024:
        return {
            "url": url,
            "path": os.path.relpath(dest, BASE_DIR),
            "bytes": os.path.getsize(dest),
            "status": "cached",
        }

    tmp_dest = dest + ".part"
    if "github.com" in url or "githubusercontent" in url:
        cmd = [
            "curl.exe", "-fL", "--retry", "4", "--retry-delay", "2",
            "--connect-timeout", "15", "--max-time", "900",
            "-A", HEADERS["User-Agent"], "-o", tmp_dest, url,
        ]
        res = subprocess.run(cmd, capture_output=False)
        if res.returncode == 0 and os.path.exists(tmp_dest) and os.path.getsize(tmp_dest) > 1024:
            os.replace(tmp_dest, dest)
            return {
                "url": url,
                "path": os.path.relpath(dest, BASE_DIR),
                "bytes": os.path.getsize(dest),
                "status": "downloaded",
            }
        if os.path.exists(tmp_dest):
            try:
                os.remove(tmp_dest)
            except OSError:
                pass
        return {"url": url, "path": os.path.relpath(dest, BASE_DIR), "bytes": 0, "status": "failed"}

    for attempt in range(1, max_attempts + 1):
        try:
            with requests.get(url, stream=True, timeout=(12, 30), headers=HEADERS, allow_redirects=True) as r:
                if r.status_code == 404:
                    return {"url": url, "path": os.path.relpath(dest, BASE_DIR), "bytes": 0, "status": "not_found"}
                r.raise_for_status()
                expected = int(r.headers.get("content-length", 0))
                written = 0
                with open(tmp_dest, "wb") as f:
                    for chunk in r.iter_content(chunk_size=1024 * 256):
                        if chunk:
                            f.write(chunk)
                            written += len(chunk)
                if expected > 0 and written < expected * 0.99:
                    raise IOError(f"Incomplete download: {written}/{expected} bytes")
                os.replace(tmp_dest, dest)
                return {
                    "url": url,
                    "path": os.path.relpath(dest, BASE_DIR),
                    "bytes": written,
                    "status": "downloaded",
                }
        except Exception as exc:
            print(f"  [Attempt {attempt}/{max_attempts}] {os.path.basename(dest)}: {type(exc).__name__}: {exc}", flush=True)
            time.sleep(2.0 * attempt)

    if os.path.exists(tmp_dest):
        try:
            os.remove(tmp_dest)
        except OSError:
            pass
    return {"url": url, "path": os.path.relpath(dest, BASE_DIR), "bytes": 0, "status": "failed"}


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "tier1"
    os.makedirs(RAW_LGD_DIR, exist_ok=True)
    os.makedirs(RAW_GIS_DIR, exist_ok=True)
    os.makedirs(RAW_SOI_DIR, exist_ok=True)
    os.makedirs(META_DIR, exist_ok=True)

    # 1. Official LGD directory code tables (observed 2026-11-26)
    lgd_meta_url = "https://ramseraph.github.io/opendata/lgd/data/metadata.json"
    lgd_meta = requests.get(lgd_meta_url, timeout=20, headers=HEADERS).json()

    lgd_keys = [
        "states",
        "districts",
        "subdistricts",
        "blocks",
        "pri_local_bodies",
        "gp_mapping",
        "villages",
        "villages_by_blocks",
    ]

    catalog = {
        "acquired_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "lgd_tables": {},
        "gis_layers": {},
        "soi_zips": {},
    }

    if mode in ("all", "tier1", "lgd"):
        print("=== Acquiring LGD Code Tables ===", flush=True)
        for key in lgd_keys:
            ds = lgd_meta["datasets"].get(key, {}).get("daily", {})
            finfo = ds.get("file", {})
            url = finfo.get("url")
            if not url:
                continue
            dest = os.path.join(RAW_LGD_DIR, f"{key}.parquet")
            res = download_file(url, dest)
            res["observed_on"] = ds.get("observed_on")
            res["expected_rows"] = ds.get("rows")
            res["source"] = "Local Government Directory (Ministry of Panchayati Raj) via ramSeraph/opendata"
            catalog["lgd_tables"][key] = res
            print(f"  LGD {key:20s}: {res['status']} ({res['bytes'] / (1024*1024):.2f} MB)", flush=True)

    # 2. Tier-1 GIS layers: States, Districts, Subdistricts, Blocks
    tier1_gis = [
        ("LGD_States", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/states/LGD_States.parquet", "LGD / Bharatmaps MapServer", "2024-2025"),
        ("LGD_Districts", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/districts/LGD_Districts.parquet", "LGD / Bharatmaps MapServer", "2024-2025"),
        ("SOI_Subdistricts", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/subdistricts/SOI_Subdistricts.parquet", "Survey of India", "2023-2024"),
        ("LGD_Subdistricts", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/subdistricts/LGD_Subdistricts.parquet", "LGD / Bharatmaps MapServer", "2024-2025"),
        ("LGD_Blocks", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/blocks/LGD_Blocks.parquet", "LGD / Bharatmaps MapServer", "2024-2025"),
        ("PMGSY_Blocks", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/blocks/PMGSY_Blocks.parquet", "PMGSY (MoRD)", "2022"),
        ("bhuvan_blocks", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/blocks/bhuvan_blocks.parquet", "ISRO Bhuvan Panchayat", "2022-2024"),
    ]

    tier2_gis = [
        ("LGD_panchayats", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/panchayats/LGD_panchayats.parquet", "LGD / Bharatmaps GramPanchayat_Boundary", "2024-2025"),
        ("LGD_Villages", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/villages/LGD_Villages.parquet", "LGD / Bharatmaps Village_Boundary", "2024-2025"),
        ("Bhuvan_JK_Villages", "https://github.com/ramSeraph/indian_admin_boundaries/releases/download/villages/Bhuvan_JK_Villages.parquet", "ISRO Bhuvan (Jammu & Kashmir)", "2023-2024"),
    ]

    targets = tier1_gis if mode == "tier1" else (tier2_gis if mode == "tier2" else (tier1_gis + tier2_gis))
    if mode in ("all", "tier1", "tier2"):
        print(f"\n=== Acquiring GIS GeoParquet ({mode}) ===", flush=True)
        for name, url, src, sdate in targets:
            dest = os.path.join(RAW_GIS_DIR, f"{name}.parquet")
            res = download_file(url, dest)
            res["source"] = src
            res["dataset_date"] = sdate
            catalog["gis_layers"][name] = res
            print(f"  GIS {name:22s}: {res['status']} ({res['bytes'] / (1024*1024):.2f} MB)", flush=True)

    cat_path = os.path.join(META_DIR, "download_manifest.json")
    if os.path.exists(cat_path):
        with open(cat_path, "r", encoding="utf-8") as cf:
            prev = json.load(cf)
        for k in ("lgd_tables", "gis_layers", "soi_zips"):
            prev.setdefault(k, {}).update(catalog.get(k, {}))
        prev["acquired_at"] = catalog["acquired_at"]
        catalog = prev

    with open(cat_path, "w", encoding="utf-8") as cf:
        json.dump(catalog, cf, indent=2)
    print(f"\nSaved download manifest to {cat_path}", flush=True)


if __name__ == "__main__":
    main()
