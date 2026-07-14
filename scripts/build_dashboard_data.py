from __future__ import annotations

import csv
import json
import shutil
from collections import defaultdict
from pathlib import Path
from statistics import mean


ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"
WEB_DATA = ROOT / "web" / "public" / "data"

RISK_MAP = RESULTS / "sathealth_county_chr_risk_map_latest.geojson"
OBSERVED_RANKINGS = RESULTS / "sathealth_county_chr_risk_rankings_latest.csv"
PREDICTED_RANKINGS = RESULTS / "sathealth_county_chr_final_model_predicted_risk_rankings.csv"
BEST_METRICS = RESULTS / "sathealth_county_chr_ablation_best_by_target.csv"
IMPORTANCE = RESULTS / "sathealth_county_chr_all_modalities_group_permutation_importance_summary.csv"

OUTCOMES = [
    {
        "id": "chr_adult_obesity",
        "label": "Adult obesity",
        "unit": "percent",
        "lower_is_risk": False,
        "description": "Adult obesity prevalence",
    },
    {
        "id": "chr_diabetes_prevalence",
        "label": "Diabetes prevalence",
        "unit": "percent",
        "lower_is_risk": False,
        "description": "Adult diabetes prevalence",
    },
    {
        "id": "chr_poor_or_fair_health",
        "label": "Poor or fair health",
        "unit": "percent",
        "lower_is_risk": False,
        "description": "Share reporting poor or fair health",
    },
    {
        "id": "chr_frequent_physical_distress",
        "label": "Frequent physical distress",
        "unit": "percent",
        "lower_is_risk": False,
        "description": "Share reporting frequent physical distress",
    },
    {
        "id": "chr_life_expectancy",
        "label": "Life expectancy",
        "unit": "years",
        "lower_is_risk": True,
        "description": "Life expectancy at birth",
    },
    {
        "id": "chr_premature_age_adjusted_mortality",
        "label": "Premature age-adjusted mortality",
        "unit": "rate",
        "lower_is_risk": False,
        "description": "Age-adjusted premature mortality rate",
    },
]


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def as_float(value: str | None) -> float | None:
    if value in {None, ""}:
        return None
    return float(value)


def as_int(value: str | None) -> int | None:
    if value in {None, ""}:
        return None
    return int(float(value))


def as_bool(value: str | bool | None) -> bool:
    if isinstance(value, bool):
        return value
    return str(value).lower() == "true"


def priority_from_percentile(percentile: float | None) -> str:
    if percentile is None:
        return "Unknown"
    if percentile >= 0.90:
        return "Critical priority"
    if percentile >= 0.75:
        return "High risk"
    if percentile >= 0.50:
        return "Moderate risk"
    return "Low risk"


def fmt_model(value: str) -> str:
    return value.replace("_", " ").title()


def build() -> dict:
    WEB_DATA.mkdir(parents=True, exist_ok=True)

    with RISK_MAP.open(encoding="utf-8") as f:
        geojson = json.load(f)

    counties = {
        feature["properties"]["GEOID"]: {
            "county_fips": feature["properties"]["GEOID"],
            "name": feature["properties"]["NAME"],
        }
        for feature in geojson["features"]
    }

    if len(counties) != 88:
        raise ValueError(f"Expected 88 Ohio counties, found {len(counties)}")

    observed_rows = read_csv(OBSERVED_RANKINGS)
    predicted_rows = read_csv(PREDICTED_RANKINGS)
    metrics_rows = read_csv(BEST_METRICS)
    importance_rows = read_csv(IMPORTANCE)

    outcome_ids = {item["id"] for item in OUTCOMES}
    for label, rows in {
        "observed": observed_rows,
        "predicted": predicted_rows,
        "metrics": metrics_rows,
        "importance": importance_rows,
    }.items():
        targets = {row["target"] for row in rows}
        missing = outcome_ids - targets
        if missing:
            raise ValueError(f"{label} data missing targets: {sorted(missing)}")

    observed_by_key = {(row["county_fips"], row["target"]): row for row in observed_rows}
    predicted_by_key = {(row["county_fips"], row["target"]): row for row in predicted_rows}

    missing_predictions = sorted(set(observed_by_key) - set(predicted_by_key))
    if missing_predictions:
        raise ValueError(f"Missing predicted rows for {len(missing_predictions)} county-target pairs")

    for outcome in OUTCOMES:
        rows = [row for row in observed_rows if row["target"] == outcome["id"]]
        if len(rows) != 88:
            raise ValueError(f"{outcome['id']} expected 88 observed rows, found {len(rows)}")
        if outcome["id"] == "chr_life_expectancy" and not all(as_bool(row["lower_is_risk"]) for row in rows):
            raise ValueError("Life expectancy must be marked lower_is_risk=True")

    metrics = {
        row["target"]: {
            "setting": row["setting"],
            "model": fmt_model(row["model"]),
            "rmse": as_float(row["rmse_mean"]),
            "rmse_std": as_float(row["rmse_std"]),
            "mae": as_float(row["mae_mean"]),
            "r2": as_float(row["r2_mean"]),
            "pearson": as_float(row["pearson_mean"]),
            "spearman": as_float(row["spearman_mean"]),
            "precision_at_10pct": as_float(row["precision_at_10pct_mean"]),
            "recall_at_10pct": as_float(row["recall_at_10pct_mean"]),
        }
        for row in metrics_rows
    }

    importance_by_target: dict[str, list[dict]] = defaultdict(list)
    for row in importance_rows:
        importance_by_target[row["target"]].append(
            {
                "group": row["group"],
                "delta_rmse_mean": as_float(row["delta_rmse_mean"]),
                "delta_rmse_std": as_float(row["delta_rmse_std"]),
                "delta_pearson_mean": as_float(row["delta_pearson_mean"]),
                "n": as_int(row["n"]),
                "n_features_group": as_int(row["n_features_group"]),
            }
        )
    for rows in importance_by_target.values():
        rows.sort(key=lambda item: item["delta_rmse_mean"] or 0, reverse=True)

    by_target: dict[str, list[dict]] = defaultdict(list)
    for key, observed in observed_by_key.items():
        county_fips, target = key
        predicted = predicted_by_key[key]
        if county_fips not in counties:
            raise ValueError(f"Observed row references county not in GeoJSON: {county_fips}")

        actual_value = as_float(predicted["actual_value"])
        predicted_value = as_float(predicted["predicted_value"])
        actual_percentile = as_float(predicted["actual_risk_percentile"])
        predicted_percentile = as_float(predicted["predicted_risk_percentile"])
        observed_percentile = as_float(observed["risk_percentile"])

        by_target[target].append(
            {
                "county_fips": county_fips,
                "county": counties[county_fips]["name"],
                "year": as_int(observed["year"]),
                "observed_value": as_float(observed["risk_value"]),
                "actual_value": actual_value,
                "predicted_value": predicted_value,
                "prediction_error": None
                if actual_value is None or predicted_value is None
                else predicted_value - actual_value,
                "observed_rank": as_int(observed["risk_rank"]),
                "actual_rank": as_int(predicted["actual_risk_rank"]),
                "predicted_rank": as_int(predicted["predicted_risk_rank"]),
                "observed_percentile": observed_percentile,
                "actual_percentile": actual_percentile,
                "predicted_percentile": predicted_percentile,
                "observed_priority": priority_from_percentile(observed_percentile),
                "predicted_priority": priority_from_percentile(predicted_percentile),
                "top_10pct": as_bool(observed["top_10pct"]),
                "top_20pct": as_bool(observed["top_20pct"]),
                "predicted_top_10pct": as_bool(predicted["predicted_top_10pct"]),
                "predicted_top_20pct": as_bool(predicted["predicted_top_20pct"]),
            }
        )

    outcome_summaries = []
    for outcome in OUTCOMES:
        target = outcome["id"]
        rows = by_target[target]
        rows.sort(key=lambda item: item["observed_rank"])
        observed_values = [row["observed_value"] for row in rows if row["observed_value"] is not None]
        predicted_values = [row["predicted_value"] for row in rows if row["predicted_value"] is not None]
        top_county = rows[0]
        outcome_summaries.append(
            {
                **outcome,
                "metrics": metrics[target],
                "importance": importance_by_target[target],
                "ohio_average_observed": mean(observed_values),
                "ohio_average_predicted": mean(predicted_values),
                "top_county": {
                    "county_fips": top_county["county_fips"],
                    "county": top_county["county"],
                    "value": top_county["observed_value"],
                    "rank": top_county["observed_rank"],
                },
                "top_10_count": sum(1 for row in rows if row["top_10pct"]),
                "top_20_count": sum(1 for row in rows if row["top_20pct"]),
            }
        )

    county_profiles: dict[str, dict] = {}
    for fips, county in counties.items():
        county_profiles[fips] = {
            **county,
            "outcomes": {
                outcome["id"]: next(row for row in by_target[outcome["id"]] if row["county_fips"] == fips)
                for outcome in OUTCOMES
            },
        }

    dashboard = {
        "generated_from": {
            "risk_map": str(RISK_MAP.relative_to(ROOT)),
            "observed_rankings": str(OBSERVED_RANKINGS.relative_to(ROOT)),
            "predicted_rankings": str(PREDICTED_RANKINGS.relative_to(ROOT)),
            "best_metrics": str(BEST_METRICS.relative_to(ROOT)),
            "importance": str(IMPORTANCE.relative_to(ROOT)),
        },
        "notes": [
            "County-level decision support only.",
            "Predictions represent predictive associations, not causal relationships.",
            "Final-fit predictions are application outputs; holdout metrics are used for performance reporting.",
        ],
        "outcomes": outcome_summaries,
        "by_target": by_target,
        "counties": county_profiles,
    }

    return dashboard


def write_outputs() -> None:
    dashboard = build()
    (WEB_DATA / "dashboard_data.json").write_text(
        json.dumps(dashboard, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    with RISK_MAP.open(encoding="utf-8") as f:
        geojson = json.load(f)
    slim_features = []
    for feature in geojson["features"]:
        props = feature["properties"]
        slim_features.append(
            {
                "type": "Feature",
                "properties": {
                    "GEOID": props["GEOID"],
                    "NAME": props["NAME"],
                },
                "geometry": feature["geometry"],
            }
        )
    (WEB_DATA / "ohio_counties.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": slim_features}, ensure_ascii=False),
        encoding="utf-8",
    )

    shutil.copyfile(OBSERVED_RANKINGS, WEB_DATA / "observed_rankings.csv")
    shutil.copyfile(PREDICTED_RANKINGS, WEB_DATA / "predicted_rankings.csv")

    print(f"Wrote {WEB_DATA / 'dashboard_data.json'}")
    print(f"Wrote {WEB_DATA / 'ohio_counties.geojson'}")


if __name__ == "__main__":
    write_outputs()
