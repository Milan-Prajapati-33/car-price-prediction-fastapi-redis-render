"""Model loading and prediction service implementing Option C honest ranges and warnings."""

import json
import logging
from pathlib import Path
import joblib

from app.core.config import settings
from training.train_utils import prepare_inference_df

logger = logging.getLogger(__name__)

# Module-level cache so model.joblib (3.44 MB) and model_meta.json are loaded ONLY once
_model = None
_meta: dict | None = None


def load_model_artifacts() -> tuple[object, dict]:
    """Load the trained sklearn pipeline and metadata JSON into memory once."""
    global _model, _meta
    if _model is None:
        model_path = Path(settings.MODEL_PATH)
        logger.info("Loading model from %s...", model_path)
        _model = joblib.load(model_path)
    if _meta is None:
        meta_path = Path(settings.MODEL_META_PATH)
        logger.info("Loading model metadata from %s...", meta_path)
        _meta = json.loads(meta_path.read_text(encoding="utf-8"))
    return _model, _meta


def _find_year_range(meta: dict, manufacturer: str | None, model_name: str | None) -> list[int] | None:
    """Look up the observed [min_year, max_year] for a (manufacturer, model) pair if present."""
    if not manufacturer or not model_name:
        return None
    # Keys in model_meta.json look like "BMW|530e" (cleaned model names are lowercased)
    ranges = meta.get("model_year_ranges", {})
    key_exact = f"{manufacturer.strip()}|{model_name.strip().lower()}"
    return ranges.get(key_exact)


def predict_car_price(car_data: dict) -> dict:
    """Predict a car's price and attach Option C confidence range, year warning, and era note."""
    model, meta = load_model_artifacts()

    # Convert the raw dict into the exact 17-column DataFrame expected by model.joblib
    features_df = prepare_inference_df([car_data])
    # Run the saved pipeline (preprocessing + log-target HistGradientBoostingRegressor)
    predicted_price = float(model.predict(features_df)[0])

    # Option C range: +-14.5% under $15,000 (higher budget-car MAPE), +-8.0% otherwise
    margin_pct = 14.5 if predicted_price < 15000 else 8.0
    factor = margin_pct / 100.0
    low_price = round(max(0.0, predicted_price * (1.0 - factor)), 2)
    high_price = round(predicted_price * (1.0 + factor), 2)

    # Check whether the requested model year falls outside what the model saw during training
    cleaned_mfg = car_data.get("manufacturer")
    cleaned_model = str(features_df["model"].iloc[0]) if features_df["model"].notna().iloc[0] else None
    year_range = _find_year_range(meta, cleaned_mfg, cleaned_model)
    year_warning = None
    req_year = car_data.get("year")
    if req_year is not None and year_range is not None:
        min_y, max_y = year_range
        if req_year < min_y or req_year > max_y:
            year_warning = (
                f"Year {req_year} is outside the observed training range [{min_y}, {max_y}] "
                f"for {cleaned_mfg} {cleaned_model}; tree models cannot extrapolate beyond seen ages."
            )

    return {
        "predicted_price": round(predicted_price, 2),
        "price_range": {
            "low": low_price,
            "high": high_price,
            "margin_pct": margin_pct,
        },
        "model_year_range": year_range,
        "year_warning": year_warning,
        "data_era_note": meta.get("data_era_note", ""),
    }
