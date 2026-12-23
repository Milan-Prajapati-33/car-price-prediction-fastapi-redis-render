"""Model loading, clean deduplicated model lookup, live NHTSA verification, and Option C prediction service."""

import json
import logging
from pathlib import Path
import re
from urllib.error import URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
import joblib

from app.core.config import settings
from training.train_utils import prepare_inference_df

logger = logging.getLogger(__name__)

# Module-level cache so model.joblib (3.44 MB) and model_meta.json are loaded ONLY once
_model = None
_meta: dict | None = None
# Clean deduplicated display names shown in the UI dropdown (brand -> sorted clean names)
_models_by_brand: dict[str, list[str]] | None = None
# Full raw trained model keys (brand -> sorted raw lowercase names) for exact verification
_raw_models_by_brand: dict[str, list[str]] | None = None

# Words stripped when collapsing noisy trim/body/order variants into one clean base model
_MODEL_NOISE_RE = re.compile(
    r"\b(?:base|retail|orders|only|fleet|commercial|convertible|conv|cabriolet|"
    r"hatchback|wagon|touring|sedan|coupe|suv|pickup|passenger|crew|cab|double|"
    r"regular|extended|quad|super|mega|2d|4d|2dr|4dr|xdrive|sdrive|4matic|"
    r"quattro|awd|fwd|rwd|4wd|2wd|4x4|4x2|sport|xl|xlt|std|gt|limited|luxury|"
    r"premium|plus|ex|lx|le|se|dx|ls|lt|ltz|wt|sl|sle|slt|sv|sr|st|trd|pro)\b"
)

# Multi-word model prefixes whose second word is part of the real model name
_KEEP_TWO_PREFIXES = {
    "model", "grand", "santa", "range", "land", "town", "crown", "club",
    "five", "del", "city", "pt", "monte", "el", "new", "black", "silver",
    "trail", "express", "ram", "pro", "c", "e", "f", "g", "m", "s", "x", "z",
}

# Uppercase acronyms that look cleaner in all-caps
_ACRONYMS = {
    "amg", "cla", "cls", "eqb", "eqe", "eqs", "gla", "glb", "glc", "gle",
    "glk", "gls", "ml", "slc", "slk", "slr", "sls", "gt", "ev", "phev",
    "cr-v", "hr-v", "cr-z", "c-hr", "bz4x", "cx-3", "cx-30", "cx-5", "cx-9",
    "mx-5", "rx-8", "f-150", "f-250", "f-350", "pt", "rav4", "qx50", "qx60",
    "qx80", "q50", "q60", "m3", "m4", "m5", "m8", "x1", "x2", "x3", "x4",
    "x5", "x6", "x7", "z4", "i3", "i4", "i7", "i8", "ix",
}


def _canonicalize_model_name(raw: str) -> str:
    """Collapse messy trim/duplicate variants into one clean real-world model name."""
    s = raw.lower().strip()
    # Remove parenthetical notes like "(retail orders only)" or "(a6)"
    s = re.sub(r"\([^)]*\)", " ", s)
    # Collapse Mercedes "-class" duplicate variants (e.g., "cla-class" -> "cla")
    s = re.sub(r"\b([a-z]{1,3})-class\b", r"\1", s)
    s = _MODEL_NOISE_RE.sub(" ", s)
    # Drop stray leading/trailing hyphens (e.g., "-class")
    tokens = [t.strip("-") for t in s.split() if t.strip("-")]
    # Remove consecutive repeated words (e.g., "530e 530e" -> "530e")
    dedup: list[str] = []
    for tok in tokens:
        if not dedup or dedup[-1] != tok:
            dedup.append(tok)
    if not dedup:
        return raw.strip()
    first = dedup[0]
    if len(dedup) > 1:
        second = dedup[1]
        if first == "range" and second == "rover" and len(dedup) > 2:
            if dedup[2] in ("evoque", "velar", "autobiography"):
                return f"{first} {second} {dedup[2]}"
        if first in _KEEP_TWO_PREFIXES or len(first) <= 2 or second in ("class", "series", "hybrid", "ev", "rover", "cruiser", "cherokee"):
            return f"{first} {second}"
    return first


def _format_model_display(canonical: str) -> str:
    """Format a canonical lowercase model name cleanly for UI display."""
    parts = []
    for tok in canonical.split():
        if tok in _ACRONYMS:
            parts.append(tok.upper())
        elif tok.endswith(("i", "e", "d", "t", "s")) and tok[:-1].isdigit():
            parts.append(tok)
        elif "-" in tok or any(ch.isdigit() for ch in tok):
            parts.append(tok.upper() if len(tok) <= 4 else tok.title())
        else:
            parts.append(tok.capitalize())
    return " ".join(parts)


def load_model_artifacts() -> tuple[object, dict]:
    """Load the trained sklearn pipeline and metadata JSON into memory once."""
    global _model, _meta, _models_by_brand, _raw_models_by_brand
    if _model is None:
        model_path = Path(settings.MODEL_PATH)
        logger.info("Loading model from %s...", model_path)
        _model = joblib.load(model_path)
    if _meta is None:
        meta_path = Path(settings.MODEL_META_PATH)
        logger.info("Loading model metadata from %s...", meta_path)
        _meta = json.loads(meta_path.read_text(encoding="utf-8"))
        # Build both clean deduplicated list (for UI) and raw list (for exact verification)
        _models_by_brand = {}
        _raw_models_by_brand = {}
        seen_clean: dict[str, set[str]] = {}
        for key in _meta.get("model_year_ranges", {}):
            if "|" not in key:
                continue
            brand, model_name = key.split("|", 1)
            _raw_models_by_brand.setdefault(brand, []).append(model_name)
            canonical = _canonicalize_model_name(model_name)
            if not canonical or canonical.lower() in ("class", "series", "new"):
                continue
            display = _format_model_display(canonical)
            brand_seen = seen_clean.setdefault(brand, set())
            if canonical not in brand_seen:
                brand_seen.add(canonical)
                _models_by_brand.setdefault(brand, []).append(display)
        for brand in _models_by_brand:
            _models_by_brand[brand].sort(key=lambda x: x.lower())
            _raw_models_by_brand[brand].sort()
    return _model, _meta


def get_models_for_manufacturer(manufacturer: str) -> list[str]:
    """Return the clean, deduplicated, sorted model names for a specific manufacturer."""
    load_model_artifacts()
    if not _models_by_brand:
        return []
    if manufacturer in _models_by_brand:
        return _models_by_brand[manufacturer]
    target = manufacturer.strip().lower()
    for brand, models in _models_by_brand.items():
        if brand.lower() == target:
            return models
    return []


def _get_raw_models_for_manufacturer(manufacturer: str) -> list[str]:
    """Return all raw trained model variants for a brand (used internally for verification)."""
    load_model_artifacts()
    if not _raw_models_by_brand:
        return []
    if manufacturer in _raw_models_by_brand:
        return _raw_models_by_brand[manufacturer]
    target = manufacturer.strip().lower()
    for brand, models in _raw_models_by_brand.items():
        if brand.lower() == target:
            return models
    return []


def _find_close_suggestions(models: list[str], query: str, limit: int = 5) -> list[str]:
    """Find up to `limit` close trained model names so users can fix typos easily."""
    q = query.strip().lower()
    if not q:
        return []
    starts = [m for m in models if m.lower().startswith(q)]
    contains = [m for m in models if q in m.lower() and not m.lower().startswith(q)]
    return (starts + contains)[:limit]


def verify_custom_model(manufacturer: str, model_name: str) -> dict:
    """Verify whether a custom 'Other' model name exists in our dataset or official NHTSA vPIC API."""
    brand = manufacturer.strip()
    query = model_name.strip()
    clean_models = get_models_for_manufacturer(brand)
    raw_models = _get_raw_models_for_manufacturer(brand)
    q_lower = query.lower()

    # 1. Instant check against clean canonical models AND full raw trained variants
    for m in clean_models:
        if m.lower() == q_lower:
            return {
                "exists": True,
                "source": "trained_dataset",
                "matched_model": m,
                "suggestions": [],
                "message": f'Found "{m}" in our trained {brand} dataset.',
            }
    for m in raw_models:
        if m.lower() == q_lower:
            display = _format_model_display(_canonicalize_model_name(m))
            return {
                "exists": True,
                "source": "trained_dataset",
                "matched_model": display,
                "suggestions": [],
                "message": f'Found "{m}" in our trained {brand} dataset.',
            }

    suggestions = _find_close_suggestions(clean_models, query)

    # 2. Live check against the official US NHTSA vPIC vehicle registry (no API key / no CAPTCHA)
    url = f"https://vpic.nhtsa.dot.gov/api/vehicles/getmodelsformake/{quote(brand)}?format=json"
    req = Request(url, headers={"User-Agent": "AutoWorth/1.0"})
    try:
        with urlopen(req, timeout=5) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        official_models = [
            str(item.get("Model_Name", "")).strip()
            for item in payload.get("Results", [])
            if item.get("Model_Name")
        ]
        exact_official = next((m for m in official_models if m.lower() == q_lower), None)
        if exact_official:
            return {
                "exists": True,
                "source": "nhtsa_official",
                "matched_model": exact_official,
                "suggestions": [],
                "message": f'Verified "{exact_official}" via official NHTSA US vehicle registry.',
            }
        official_suggestions = _find_close_suggestions(official_models, query, limit=4)
        combined = list(dict.fromkeys(suggestions + official_suggestions))[:6]
        return {
            "exists": False,
            "source": "not_found",
            "matched_model": None,
            "suggestions": combined,
            "message": f'"{query}" was not found for {brand} in our dataset or the official NHTSA registry.',
        }
    except (URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
        logger.warning("NHTSA vPIC lookup failed for %s: %s", brand, exc)
        return {
            "exists": None,
            "source": "verification_unavailable",
            "matched_model": None,
            "suggestions": suggestions,
            "message": (
                "Live official NHTSA verification is temporarily unavailable. "
                "Please double-check the spelling or pick a close match from our trained list."
            ),
        }


def _find_year_range(meta: dict, manufacturer: str | None, model_name: str | None) -> list[int] | None:
    """Look up the observed [min_year, max_year] for a (manufacturer, model) pair if present."""
    if not manufacturer or not model_name:
        return None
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
