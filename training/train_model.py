"""Model training script: loads data/cars.csv, preprocesses, trains, evaluates, and saves model.joblib."""

import json
from pathlib import Path
import joblib
import pandas as pd
from sklearn.metrics import (
    mean_absolute_error,
    mean_absolute_percentage_error,
    r2_score,
    root_mean_squared_error,
)
from sklearn.model_selection import train_test_split

from training.train_utils import (
    FEATURE_COLUMNS,
    TRAINING_REF_YEAR,
    build_pipeline,
    preprocess_training_df,
)

DATA_PATH = Path("data/cars.csv")
MODEL_PATH = Path("app/models/model.joblib")
META_PATH = Path("app/models/model_meta.json")


def _build_model_year_ranges(df: pd.DataFrame) -> dict[str, list[int]]:
    """Record observed (min_year, max_year) for each (manufacturer, model) pair."""
    years = TRAINING_REF_YEAR - df["car_age"].astype("int16")
    grouped = (
        pd.DataFrame({
            "mfg": df["manufacturer"].astype(str),
            "mdl": df["model"].astype(str),
            "year": years,
        })
        .groupby(["mfg", "mdl"], observed=True)["year"]
        .agg(["min", "max"])
    )
    return {f"{mfg}|{mdl}": [int(row["min"]), int(row["max"])] for (mfg, mdl), row in grouped.iterrows()}


def train_and_save() -> None:
    """Run end-to-end training and export serialized model pipeline and metadata."""
    print(f"Loading dataset from {DATA_PATH}...")
    raw_df = pd.read_csv(DATA_PATH)
    df = preprocess_training_df(raw_df)
    print(f"Cleaned dataset shape: {df.shape}")

    X = df[FEATURE_COLUMNS]
    y = df["price"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    model = build_pipeline(X_train)
    print("Training native-NaN log-target HistGradientBoostingRegressor pipeline...")
    model.fit(X_train, y_train)

    train_preds = model.predict(X_train)
    test_preds = model.predict(X_test)
    low_mask = y_test < 15000

    train_r2 = float(r2_score(y_train, train_preds))
    test_r2 = float(r2_score(y_test, test_preds))
    test_mae = float(mean_absolute_error(y_test, test_preds))
    test_rmse = float(root_mean_squared_error(y_test, test_preds))
    test_mape = float(mean_absolute_percentage_error(y_test, test_preds) * 100)
    low_mape = float(mean_absolute_percentage_error(y_test[low_mask], test_preds[low_mask]) * 100)

    print(f"Train R2:     {train_r2:.4f}")
    print(f"Test R2:      {test_r2:.4f}")
    print(f"Test MAE:     ${test_mae:,.2f}")
    print(f"Test RMSE:    ${test_rmse:,.2f}")
    print(f"Test MAPE:    {test_mape:.2f}% (< $15k: {low_mape:.2f}%)")
    print(f"Pred Range:   ${test_preds.min():,.2f} to ${test_preds.max():,.2f}")

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH, compress=3)
    size_mb = round(MODEL_PATH.stat().st_size / 1e6, 2)
    print(f"Saved model to {MODEL_PATH} ({size_mb:.2f} MB)")

    meta = {
        "feature_columns": FEATURE_COLUMNS,
        "training_ref_year": TRAINING_REF_YEAR,
        "clean_rows": int(len(df)),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "model_size_mb": size_mb,
        "metrics": {
            "train_r2": round(train_r2, 4),
            "test_r2": round(test_r2, 4),
            "test_mae": round(test_mae, 2),
            "test_rmse": round(test_rmse, 2),
            "test_mape_pct": round(test_mape, 2),
            "low_price_mape_pct": round(low_mape, 2),
            "min_pred": round(float(test_preds.min()), 2),
            "max_pred": round(float(test_preds.max()), 2),
        },
        "model_year_ranges": _build_model_year_ranges(df),
        "data_era_note": (
            "Trained on ~2022-2023 US car listings (1990-2023) using car_age adjustment; "
            "live 2026 website prices may be lower due to market drift and tree age extrapolation."
        ),
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Saved metadata to {META_PATH} ({len(meta['model_year_ranges']):,} model year ranges)")


if __name__ == "__main__":
    train_and_save()

