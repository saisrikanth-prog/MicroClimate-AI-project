"""Forensic audit of LGD Directory CSV/Parquet tables vs GIS Polygon layers across all 36 States/UTs."""

import json
import os
import pandas as pd
import geopandas as gpd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_LGD_DIR = os.path.join(BASE_DIR, "data", "raw", "lgd_tables")
RAW_GIS_DIR = os.path.join(BASE_DIR, "data", "raw", "gis_parquet")
BOUNDARIES_DIR = os.path.join(BASE_DIR, "data", "boundaries", "india")


def clean(v):
    if v is None:
        return ""
    s = str(v).strip()
    if s in ("", "0", "nan", "None", "null"):
        return ""
    try:
        return str(int(float(s)))
    except ValueError:
        return s


def main():
    st_tbl = pd.read_parquet(os.path.join(RAW_LGD_DIR, "states.parquet"))
    dt_tbl = pd.read_parquet(os.path.join(RAW_LGD_DIR, "districts.parquet"))
    blk_tbl = pd.read_parquet(os.path.join(RAW_LGD_DIR, "blocks.parquet"))
    sd_tbl = pd.read_parquet(os.path.join(RAW_LGD_DIR, "subdistricts.parquet"))
    pri = pd.read_parquet(os.path.join(RAW_LGD_DIR, "pri_local_bodies.parquet"))

    print("=== 1. ALL PRI LOCAL BODY TYPES ===")
    for t, grp in pri.groupby("local_body_type_name"):
        sts = sorted(grp["state_name"].unique().tolist())
        print(f"  {str(t):<40} count={len(grp):>6} | states({len(sts)}): {sts[:4]}")

    # Strict Village/Gram-tier PRI local bodies vs Block/District PRIs
    gp_tier_types = {
        "Gram Panchayat",
        "Village Panchayat",
        "Grama Panchayat",
        "Halqa Panchayat",
        "Gaon Panchayat",
        "GRAMA PANCHAYAT",
    }
    print("\nNote: Mandal Panchayat check:")
    mp_rows = pri[pri["local_body_type_name"] == "Mandal Panchayat"]
    if len(mp_rows):
        print("  Mandal Panchayat states:", mp_rows["state_name"].value_counts().to_dict())
        print("  Mandal Panchayat parent codes sample:", mp_rows[["state_name", "local_body_code", "local_body_name", "parent_local_body_code"]].head(5).to_dict("records"))

    gp_dir = pri[pri["local_body_type_name"].isin(gp_tier_types)]
    print(f"\nStrict Village/Gram-tier PRIs: rows={len(gp_dir)}, unique local_body_code={gp_dir['local_body_code'].map(clean).nunique()}")

    # 2. LGD_Blocks audit
    blk_gdf = gpd.read_parquet(os.path.join(RAW_GIS_DIR, "LGD_Blocks.parquet"))
    blk_codes = set(blk_tbl["block_code"].map(clean)) - {""}
    sd_codes = set(sd_tbl["subdistrict_code"].map(clean)) - {""}
    blk_to_dt = dict(zip(blk_tbl["block_code"].map(clean), blk_tbl["district_code"].map(clean)))

    b_col = blk_gdf["block_lgd"].map(clean)
    d_col = blk_gdf["dist_lgd"].map(clean)
    s_col = blk_gdf["state_lgd"].map(clean)
    in_blk = b_col.isin(blk_codes)
    in_sd = b_col.isin(sd_codes)
    raw_valid = blk_gdf.geometry.notna() & (~blk_gdf.geometry.is_empty) & blk_gdf.geometry.is_valid
    parent_matched = sum(1 for b, d in zip(b_col, d_col) if b and blk_to_dt.get(b) == d)

    print("\n=== 2. LGD_Blocks.parquet AUDIT ===")
    print(f"  raw_rows={len(blk_gdf)}, unique_block_lgd={len(set(b_col) - {''})}")
    print(f"  in_lgd_blocks_tbl={int(in_blk.sum())} ({in_blk.mean()*100:.2f}%)")
    print(f"  in_lgd_subdistricts_tbl={int(in_sd.sum())}, both={int((in_blk & in_sd).sum())}")
    print(f"  raw_valid_geom={int(raw_valid.sum())}, raw_invalid_geom={int((~raw_valid).sum())}")
    print(f"  parent_district_exact_match={parent_matched} / {int(in_blk.sum())}")

    # Check states with code overlap between block_lgd and subdistrict_code (code namespace collision vs actual overlap)
    if (in_blk & in_sd).sum() > 0:
        sample_both = blk_gdf[in_blk & in_sd][["state", "district", "block_name", "block_lgd"]].head(5)
        print("  Note: LGD block_code & subdistrict_code use independent integer sequences (same integer != same entity):")
        for r in sample_both.itertuples():
            bc = clean(r.block_lgd)
            bn = blk_tbl[blk_tbl["block_code"].map(clean) == bc]["block_name"].values[0]
            sn = sd_tbl[sd_tbl["subdistrict_code"].map(clean) == bc]["subdistrict_name"].values[0]
            print(f"    code={bc}: shp='{r.block_name}' ({r.state}) vs blocks_tbl='{bn}' vs subdistricts_tbl='{sn}'")

    # 3. LGD_panchayats audit
    print("\n=== 3. LGD_panchayats.parquet AUDIT ===")
    gp_gdf = gpd.read_parquet(os.path.join(RAW_GIS_DIR, "LGD_panchayats.parquet"))
    gp_raw_valid = gp_gdf.geometry.notna() & (~gp_gdf.geometry.is_empty) & gp_gdf.geometry.is_valid
    gp_code_s = gp_gdf["gp_code"].map(clean)
    non_empty_mask = gp_code_s != ""
    gp_pri_codes = set(gp_dir["local_body_code"].map(clean)) - {""}
    all_pri_codes = set(pri["local_body_code"].map(clean)) - {""}
    uniq_shp_gp = set(gp_code_s[non_empty_mask])
    print(f"  raw_parquet_rows={len(gp_gdf)}")
    print(f"  raw_valid_geom={int(gp_raw_valid.sum())}, raw_invalid_geom={int((~gp_raw_valid).sum())}")
    print(f"  rows_with_gp_code={int(non_empty_mask.sum())}, rows_missing_gp_code (urban/non-GP)={int((~non_empty_mask).sum())}")
    print(f"  unique_gp_codes_in_parquet={len(uniq_shp_gp)}")
    print(f"  matched_to_all_pri_codes={len(uniq_shp_gp & all_pri_codes)}, matched_to_strict_gram_tier_pri={len(uniq_shp_gp & gp_pri_codes)}")

    # What PRI types exist inside uniq_shp_gp & all_pri_codes?
    matched_pri_types = pri[pri["local_body_code"].map(clean).isin(uniq_shp_gp)]["local_body_type_name"].value_counts().to_dict()
    print("  PRI types of matched gp_code rows in shapefile:", matched_pri_types)

    # Read processed coverage_report.json & check processed geojson files
    print("\n=== 4. PROCESSED SHARDS / GEOJSON CHECK ===")
    for fn in ["states.geojson", "districts.geojson", "blocks.geojson", "subdistricts.geojson"]:
        p = os.path.join(BOUNDARIES_DIR, fn)
        gj = json.load(open(p, encoding="utf-8"))
        print(f"  {fn:<22} features={len(gj['features'])}")

    pstats = json.load(open(os.path.join(BASE_DIR, "data", "metadata", "panchayat_validation_stats.json"), encoding="utf-8"))
    print("  panchayat_validation_stats:", {k: v for k, v in pstats.items() if k != "by_state"})


if __name__ == "__main__":
    main()
