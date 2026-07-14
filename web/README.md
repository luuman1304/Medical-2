# Ohio Community Health Risk Prioritization Dashboard

Static dashboard for county-level health burden prioritization in Ohio.

## Data

The dashboard uses generated research outputs from `results/`:

- `sathealth_county_chr_risk_map_latest.geojson`
- `sathealth_county_chr_risk_rankings_latest.csv`
- `sathealth_county_chr_final_model_predicted_risk_rankings.csv`
- `sathealth_county_chr_ablation_best_by_target.csv`
- `sathealth_county_chr_all_modalities_group_permutation_importance_summary.csv`

Build web-ready data:

```bash
python3 scripts/build_dashboard_data.py
```

or:

```bash
cd web
npm run build
```

## Run locally

From the repository root:

```bash
python3 -m http.server 3000 -d web
```

or:

```bash
cd web
npm run dev
```

Open:

```text
http://127.0.0.1:3000
```

## Interpretation

This dashboard is a county-level decision-support tool. Results represent predictive associations at the county level and should not be interpreted as causal relationships or individual health risk.
