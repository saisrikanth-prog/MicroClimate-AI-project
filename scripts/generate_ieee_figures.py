import os
import json
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as patches

# Set IEEE styling
plt.rcParams['font.family'] = 'serif'
plt.rcParams['font.size'] = 9
plt.rcParams['axes.labelsize'] = 9
plt.rcParams['axes.titlesize'] = 10
plt.rcParams['xtick.labelsize'] = 8
plt.rcParams['ytick.labelsize'] = 8
plt.rcParams['legend.fontsize'] = 8
plt.rcParams['figure.titlesize'] = 10

OUT_DIR = "figures"
os.makedirs(OUT_DIR, exist_ok=True)

# -------------------------------------------------------------
# FIGURE 1: System Architecture Pipeline
# -------------------------------------------------------------
def generate_architecture_figure():
    fig, ax = plt.subplots(figsize=(7.2, 4.0), dpi=300)
    ax.axis('off')

    # Color palette
    c_data = "#E0F2FE"     # Light sky
    c_proc = "#CCFBF1"     # Light teal
    c_ml = "#EDE9FE"       # Light indigo
    c_eval = "#FEF3C7"     # Light amber
    c_app = "#DCFCE7"      # Light emerald

    # Box drawer
    def draw_box(x, y, w, h, title, items, color, edgecolor="#334155"):
        rect = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.03,rounding_size=0.04",
                                      facecolor=color, edgecolor=edgecolor, linewidth=1.2)
        ax.add_patch(rect)
        ax.text(x + w/2, y + h - 0.12, title, ha='center', va='top', fontsize=8.5, fontweight='bold', color="#0F172A")
        y_text = y + h - 0.32
        for it in items:
            ax.text(x + 0.05, y_text, it, ha='left', va='top', fontsize=7.2, color="#334155")
            y_text -= 0.18

    # Arrow drawer
    def draw_arrow(x1, y1, x2, y2, label=""):
        ax.annotate('', xy=(x2, y2), xytext=(x1, y1),
                    arrowprops=dict(facecolor='#475569', edgecolor='#475569', arrowstyle='->', lw=1.2))
        if label:
            ax.text((x1 + x2)/2, (y1 + y2)/2 + 0.05, label, ha='center', va='bottom', fontsize=6.8, color="#475569", style='italic')

    # Module 1: Data Ingestion
    draw_box(0.05, 0.5, 1.6, 2.8, "1. Multi-Source Ingestion", [
        "* ERA5 Land Gridded (0.1 deg)",
        "* NASA POWER Daily Climatology",
        "* Survey of India Village DB",
        "* Local Govt Directory (LGD)",
        "* Bharatmaps Admin Polygons",
        "* CMIP6 Ensemble Projections",
    ], c_data)

    # Module 2: Feature Engineering
    draw_box(1.95, 0.5, 1.7, 2.8, "2. Spatial-Temporal Engine", [
        "* 8-D Agro-Climate Tensor:",
        "  - Annual & SW/NE Monsoon Rain",
        "  - Dry-Season Rainfall",
        "  - Surface T_mean & Diurnal Range",
        "  - Relative Humidity & P95 Wind",
        "* Area-Weighted Grid Intersection",
        "* LGD Code Deterministic Crosswalk",
    ], c_proc)

    # Module 3: Machine Learning Engine
    draw_box(3.95, 0.5, 1.65, 2.8, "3. ML Grouping Engine", [
        "* Multi-Model Framework:",
        "  - Scaled K-Means (n_init=20)",
        "  - Gaussian Mixture Models (GMM)",
        "  - Agglomerative Hierarchical",
        "  - Density-Based DBSCAN",
        "* Dynamic Discovery Gate:",
        "  - Evaluates k in [2, 8]",
        "  - Defensibility Scoring Engine",
    ], c_ml)

    # Module 4: Evaluation & Validation
    draw_box(5.90, 1.95, 1.55, 1.35, "4. Validation Suite", [
        "* Silhouette Score (s)",
        "* Davies-Bouldin Index (DB)",
        "* Calinski-Harabasz (CH)",
        "* Bootstrap Stability (10x ARI)",
        "* Within-Block Variance Explained",
    ], c_eval)

    # Module 5: Application & Delivery
    draw_box(5.90, 0.35, 1.55, 1.35, "5. Downstream Modules", [
        "* Interactive Leaflet Map",
        "* Geospatial Profile Panel",
        "* Crop Suitability Engine",
        "  (ICAR Environmental Envelopes)",
        "* Dual-Axis Seasonal Cycle",
    ], c_app)

    # Connecting arrows
    draw_arrow(1.65, 1.9, 1.95, 1.9, "Raw Grids")
    draw_arrow(3.65, 1.9, 3.95, 1.9, "Feature Tensor")
    draw_arrow(5.60, 2.6, 5.90, 2.6, "Labels")
    draw_arrow(5.60, 1.0, 5.90, 1.0, "Centroids")

    # Flow from Validation to Application
    draw_arrow(6.67, 1.95, 6.67, 1.70, "Calibrated Model")

    ax.set_xlim(0, 7.6)
    ax.set_ylim(0, 3.6)
    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, "architecture_pipeline.png"), dpi=300)
    plt.close()
    print("Generated: architecture_pipeline.png")

# -------------------------------------------------------------
# FIGURE 2: Within-Block Micro-Climate Variance (Empirical Proof)
# -------------------------------------------------------------
def generate_within_block_variance_figure():
    with open("public/data/panchayats.geojson", "r", encoding="utf-8") as f:
        gj = json.load(f)

    # Top heterogeneous blocks identified from data
    target_blocks = [
        ("Palakkad::Attappadi Block Panchayat", "Attappadi\n(Palakkad)"),
        ("Idukki::Devikulam Block Panchayat", "Devikulam\n(Idukki)"),
        ("Malappuram::Nilamboor Block Panchayat", "Nilamboor\n(Malappuram)"),
        ("Idukki::Nedumkandam Block Panchayat", "Nedumkandam\n(Idukki)"),
        ("Wayanad::Kalpatta Block Panchayath", "Kalpatta\n(Wayanad)"),
        ("Idukki::Azhutha Block Panchayat", "Azhutha\n(Idukki)"),
    ]

    block_rains = {b[0]: [] for b in target_blocks}
    block_temps = {b[0]: [] for b in target_blocks}

    for ft in gj["features"]:
        p = ft["properties"]
        key = f"{p.get('district')}::{p.get('block')}"
        if key in block_rains:
            if p.get("annualRainfallMm") is not None:
                block_rains[key].append(p.get("annualRainfallMm"))
            if p.get("meanTempC") is not None:
                block_temps[key].append(p.get("meanTempC"))

    labels = [b[1] for b in target_blocks]
    rain_data = [block_rains[b[0]] for b in target_blocks]
    temp_data = [block_temps[b[0]] for b in target_blocks]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.2, 3.2), dpi=300)

    # Rainfall Boxplot
    box1 = ax1.boxplot(rain_data, tick_labels=labels, patch_artist=True,
                       boxprops=dict(facecolor="#BAE6FD", color="#0284C7"),
                       medianprops=dict(color="#0369A1", linewidth=1.5),
                       whiskerprops=dict(color="#0284C7"),
                       capprops=dict(color="#0284C7"))
    # Overlay individual panchayat points
    for i, pts in enumerate(rain_data):
        x = np.random.normal(i + 1, 0.06, size=len(pts))
        ax1.scatter(x, pts, alpha=0.6, color="#0369A1", s=14, zorder=3)

    ax1.set_ylabel("Annual Precipitation (mm)", fontweight='bold')
    ax1.set_title("(a) Precipitation Dispersion across Panchayats within Single Blocks", fontsize=8.5)
    ax1.grid(axis='y', linestyle='--', alpha=0.4)

    # Temperature Boxplot
    box2 = ax2.boxplot(temp_data, tick_labels=labels, patch_artist=True,
                       boxprops=dict(facecolor="#FED7AA", color="#EA580C"),
                       medianprops=dict(color="#C2410C", linewidth=1.5),
                       whiskerprops=dict(color="#EA580C"),
                       capprops=dict(color="#EA580C"))
    for i, pts in enumerate(temp_data):
        x = np.random.normal(i + 1, 0.06, size=len(pts))
        ax2.scatter(x, pts, alpha=0.6, color="#C2410C", s=14, zorder=3)

    ax2.set_ylabel("Mean Surface Temperature (°C)", fontweight='bold')
    ax2.set_title("(b) Thermal Dispersion across Panchayats within Single Blocks", fontsize=8.5)
    ax2.grid(axis='y', linestyle='--', alpha=0.4)

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, "within_block_variance.png"), dpi=300)
    plt.close()
    print("Generated: within_block_variance.png")

# -------------------------------------------------------------
# FIGURE 3: Clustering Performance Metrics vs Candidate k
# -------------------------------------------------------------
def generate_k_sweep_metrics_figure():
    k_vals = [3, 4, 5, 6]
    
    # Real measured metrics from backend evaluation endpoint:
    # Kerala Panchayat Scale (N=941)
    kerala_sil = [0.3260, 0.3552, 0.3508, 0.3860]
    kerala_db = [1.2428, 1.1794, 1.0733, 1.0255]
    kerala_ch = [386.10, 356.26, 356.98, 391.13]
    kerala_inertia = [4128.92, 3516.73, 2980.72, 2435.00]

    # National District Scale (N=737)
    nat_sil = [0.3841, 0.4172, 0.4315, 0.2860]
    nat_db = [1.0536, 0.9814, 0.9845, 1.1080]
    nat_ch = [322.38, 322.10, 326.44, 315.36]
    nat_inertia = [3138.81, 2543.26, 2117.97, 1867.55]

    fig, axes = plt.subplots(1, 2, figsize=(7.2, 2.8), dpi=300)

    # Subplot 1: Kerala Panchayat Scale (N=941)
    ax1 = axes[0]
    ax1.plot(k_vals, kerala_sil, 'o-', color='#0D9488', lw=1.8, label='Silhouette (Higher is better)')
    ax1.set_xlabel("Number of Clusters (k)", fontweight='bold')
    ax1.set_ylabel("Silhouette Score", color='#0D9488', fontweight='bold')
    ax1.tick_params(axis='y', labelcolor='#0D9488')
    ax1.set_title("(a) Kerala Panchayat Scale (N=941)", fontsize=8.5)
    ax1.set_xticks(k_vals)
    ax1.grid(True, linestyle='--', alpha=0.4)

    # Twin axis for Davies-Bouldin
    ax1_twin = ax1.twinx()
    ax1_twin.plot(k_vals, kerala_db, 's--', color='#E11D48', lw=1.6, label='Davies-Bouldin (Lower is better)')
    ax1_twin.set_ylabel("Davies-Bouldin Index", color='#E11D48', fontweight='bold')
    ax1_twin.tick_params(axis='y', labelcolor='#E11D48')

    # Highlight optimal k=6
    ax1.axvline(x=6, color='#0D9488', linestyle=':', alpha=0.8)
    ax1.text(5.85, 0.33, 'Optimal\nk=6', color='#0D9488', fontsize=7.5, fontweight='bold', ha='right')

    # Subplot 2: National District Scale (N=737)
    ax2 = axes[1]
    ax2.plot(k_vals, nat_sil, 'o-', color='#0284C7', lw=1.8, label='Silhouette')
    ax2.set_xlabel("Number of Clusters (k)", fontweight='bold')
    ax2.set_ylabel("Silhouette Score", color='#0284C7', fontweight='bold')
    ax2.tick_params(axis='y', labelcolor='#0284C7')
    ax2.set_title("(b) National District Scale (N=737)", fontsize=8.5)
    ax2.set_xticks(k_vals)
    ax2.grid(True, linestyle='--', alpha=0.4)

    ax2_twin = ax2.twinx()
    ax2_twin.plot(k_vals, nat_db, 's--', color='#D97706', lw=1.6, label='Davies-Bouldin')
    ax2_twin.set_ylabel("Davies-Bouldin Index", color='#D97706', fontweight='bold')
    ax2_twin.tick_params(axis='y', labelcolor='#D97706')

    # Highlight optimal k=5
    ax2.axvline(x=5, color='#0284C7', linestyle=':', alpha=0.8)
    ax2.text(4.88, 0.32, 'Optimal\nk=5', color='#0284C7', fontsize=7.5, fontweight='bold', ha='right')

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, "k_sweep_metrics.png"), dpi=300)
    plt.close()
    print("Generated: k_sweep_metrics.png")

# -------------------------------------------------------------
# FIGURE 4: PCA Feature Space Projection
# -------------------------------------------------------------
def generate_pca_figure():
    from sklearn.decomposition import PCA
    from sklearn.preprocessing import StandardScaler

    with open("public/data/panchayats.geojson", "r", encoding="utf-8") as f:
        gj = json.load(f)

    X = []
    labels = []
    for ft in gj["features"]:
        p = ft["properties"]
        X.append([
            float(p.get("annualRainfallMm") or 0.0),
            float(p.get("swMonsoonMm") or 0.0),
            float(p.get("neMonsoonMm") or 0.0),
            float(p.get("meanTempC") or 0.0),
            float(p.get("meanHumidityPct") or 60.0),
            float(p.get("heavyRainDays") or 5.0),
        ])
        labels.append(int(p.get("clusterId") or 0))

    X_arr = np.array(X)
    labels_arr = np.array(labels)
    X_scaled = StandardScaler().fit_transform(X_arr)
    pca = PCA(n_components=2, random_state=42)
    X_pca = pca.fit_transform(X_scaled)

    colors = ["#2DD4BF", "#F59E0B", "#38BDF8", "#818CF8", "#FB7185", "#34D399"]
    names = [
        "Montane Cool-Wet",
        "Warm Sub-Humid Gap",
        "Hyper-Humid Monsoon Belt",
        "Humid Tropical Midland",
        "Bimodal Coastal-Midland",
        "Warm Coastal-Lowland",
    ]

    fig, ax = plt.subplots(figsize=(5.0, 3.8), dpi=300)
    for cid in range(6):
        mask = labels_arr == cid
        ax.scatter(X_pca[mask, 0], X_pca[mask, 1], c=colors[cid], label=f"C{cid}: {names[cid]}",
                   alpha=0.75, edgecolors='none', s=20)
        # Cluster centroid in PCA space
        centroid = np.mean(X_pca[mask], axis=0)
        ax.scatter(centroid[0], centroid[1], c=colors[cid], s=90, edgecolors='black', linewidth=1.5, marker='X')

    ax.set_xlabel(f"PCA Component 1 ({pca.explained_variance_ratio_[0]*100:.1f}% Variance Explained)", fontweight='bold')
    ax.set_ylabel(f"PCA Component 2 ({pca.explained_variance_ratio_[1]*100:.1f}% Variance Explained)", fontweight='bold')
    ax.set_title(f"2D Feature Projection of 941 Kerala Panchayats ({sum(pca.explained_variance_ratio_)*100:.1f}% Total Var)", fontsize=8.5)
    ax.legend(loc='lower right', framealpha=0.85, fontsize=7)
    ax.grid(True, linestyle='--', alpha=0.4)

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, "pca_feature_space.png"), dpi=300)
    plt.close()
    print("Generated: pca_feature_space.png")

# -------------------------------------------------------------
# FIGURE 5: Variance Explained Comparison (Baseline vs AI)
# -------------------------------------------------------------
def generate_variance_comparison_figure():
    fig, ax = plt.subplots(figsize=(4.8, 3.0), dpi=300)

    categories = ['Kerala Rainfall\nVariance', 'Kerala Temp\nVariance', 'National Rain\nVariance', 'National Temp\nVariance']
    
    # Data from backend /evaluation results
    admin_baseline = [79.3, 82.6, 52.3, 69.1]
    ai_clustering = [83.9, 73.0, 75.2, 78.8]

    x = np.arange(len(categories))
    width = 0.35

    rects1 = ax.bar(x - width/2, admin_baseline, width, label='Admin Uniform Baseline (Blocks / States)', color='#94A3B8')
    rects2 = ax.bar(x + width/2, ai_clustering, width, label='MicroClimate AI Grouping (k=6 / k=5)', color='#0D9488')

    ax.set_ylabel('Variance Explained (%)', fontweight='bold')
    ax.set_title('Variance Explained: Admin Baseline vs. MicroClimate AI', fontsize=8.5)
    ax.set_xticks(x)
    ax.set_xticklabels(categories)
    ax.set_ylim(0, 100)
    ax.legend(loc='lower left', fontsize=7.5)
    ax.grid(axis='y', linestyle='--', alpha=0.4)

    # Attach value labels
    for rect in rects1:
        height = rect.get_height()
        ax.annotate(f'{height:.1f}%',
                    xy=(rect.get_x() + rect.get_width() / 2, height),
                    xytext=(0, 3), textcoords="offset points",
                    ha='center', va='bottom', fontsize=7)
    for rect in rects2:
        height = rect.get_height()
        ax.annotate(f'{height:.1f}%',
                    xy=(rect.get_x() + rect.get_width() / 2, height),
                    xytext=(0, 3), textcoords="offset points",
                    ha='center', va='bottom', fontsize=7, fontweight='bold', color='#0F766E')

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, "variance_comparison.png"), dpi=300)
    plt.close()
    print("Generated: variance_comparison.png")

if __name__ == "__main__":
    generate_architecture_figure()
    generate_within_block_variance_figure()
    generate_k_sweep_metrics_figure()
    generate_pca_figure()
    generate_variance_comparison_figure()
    print("All figures successfully created in figures/ directory!")
