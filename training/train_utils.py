"""Shared preprocessing, feature engineering, and sklearn pipeline utilities."""

from datetime import datetime
import re
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.model_selection import KFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder, TargetEncoder

TRAINING_REF_YEAR = 2023

DROP_COLS = [
    "price_drop",
    "engine",
    "mpg",
    "seller_name",
    "seller_rating",
    "driver_rating",
    "driver_reviews_num",
    "personal_use_only",
]

FEATURE_COLUMNS = [
    "manufacturer",
    "model",
    "car_age",
    "mileage",
    "transmission",
    "drivetrain",
    "fuel_type",
    "exterior_color",
    "interior_color",
    "accidents_or_damage",
    "one_owner",
    "transmission_speeds",
    "engine_liters",
    "engine_layout",
    "is_turbo",
    "trim_tier",
    "has_package",
]

FUEL_MAP = {
    "Gasoline": "Gasoline",
    "Gasoline Fuel": "Gasoline",
    "Regular Unleaded": "Gasoline",
    "Premium": "Gasoline",
    "Premium (Required)": "Gasoline",
    "Premium Unleaded": "Gasoline",
    "Gas": "Gasoline",
    "G": "Gasoline",
    "Hybrid": "Hybrid",
    "Hybrid Fuel": "Hybrid",
    "Gasoline/Mild Electric Hybrid": "Hybrid",
    "Gas/Electric Hybrid": "Hybrid",
    "B": "Hybrid",
    "Plug-In Hybrid": "Plug-In Hybrid",
    "PHEV": "Plug-In Hybrid",
    "Plug-In Electric/Gas": "Plug-In Hybrid",
    "Diesel": "Diesel",
    "Diesel Fuel": "Diesel",
    "Biodiesel": "Diesel",
    "Bio Diesel": "Diesel",
    "Electric": "Electric",
    "Electric Fuel System": "Electric",
    "E85 Flex Fuel": "Flex Fuel",
    "Flexible Fuel": "Flex Fuel",
    "Flex Fuel Capability": "Flex Fuel",
    "E85 Fl": "Flex Fuel",
    "Flex Fuel": "Flex Fuel",
    "Compressed Natural Gas": "Natural Gas",
    "Natural Gas": "Natural Gas",
    "Gaseous": "Natural Gas",
    "Bi-Fuel": "Other",
    "Hydrogen Fuel Cell": "Other",
    "Other": "Other",
    "Unspecified": np.nan,
    "Unknown": np.nan,
    "Automatic": np.nan,
}

INVALID_TRANSMISSIONS = {
    "", "nan", "unknown", "other", "other/uknown", "unspecified", "not specified",
    "select", "awd", "fwd", "rwd", "4matic", "2", "10s", "44h", "44t", "448",
    "dec", "dft", "dfw", "dfr", "-10", "p255", "4 door", "4 cylinder",
    "4.6l v8 f sohc", "none automatic",
}

CVT_KEYS = [
    "cvt", "continuously variabl", "continuous variable", "ivt", "variable",
    "lineartronic", "xtronic", "multitronic", "eflite si evt",
]

DCT_KEYS = [
    "dct", "dual clutch", "dual-clutch", "double clutch", "double-clutch",
    "dbl clutch", "dble clutch", "dbl-cltch", "dsg", "pdk", "s tronic",
    "s-tronic", "s trnc", "powershift", "pwrshft", "ecoshift",
    "doppelkupplung", "dc & s tronic",
]

AUTO_HINT_KEYS = [
    "auto", "a/t", "steptronic", "stptnc", "stptrnc", "tiptronic", "tptrnc",
    "shiftronic", "sportmatic", "geartronic", "autostick", "paddle",
    "selectshift", "slctshft", "selshft", "speedshift", "7g-tronic",
    "9g-tronic", "commandshift", "cmdshft", "tapshift", "sportshift", "sptshft",
]

MANUAL_KEYS = [
    "manual", "m/t", "stickshift", "tremec", "tremac", "muncie", "saginaw",
    "toploader", "top loader", "rock crusher", "t56", "t-56", "tr6060",
    "tk500", "tko", "tkx", "nv3500", "nv3550", "nv 4500", "ax15", "a-833",
    "t5 ", "t-5 ", "smg", "on the tree", "column shifter", "4+3", "4+1",
    "pistol grip", "915 transaxle", "930 4 speed", "richmond 5", "at/mt", "rn380",
]

PRIMARY_COLORS = [
    ("Black", ["black"]), ("White", ["white"]), ("Gray", ["gray", "grey"]),
    ("Silver", ["silver"]), ("Blue", ["blue"]), ("Red", ["red"]),
    ("Green", ["green"]), ("Beige/Tan", ["beige", "tan"]), ("Brown", ["brown"]),
    ("Gold/Yellow", ["gold", "yellow"]), ("Orange", ["orange"]), ("Purple", ["purple", "violet"]),
]

SHADE_COLORS = [
    ("Black", ["ebony", "onyx", "obsidian", "noir", "nero", "midnight", "raven", "caviar", "tuxedo", "shadow", "agate", "pitch", "panther"]),
    ("White", ["ivory", "alabaster", "snow", "frost", "chalk", "glacier", "polar", "alpine", "summit", "oxford", "blizzard", "bianco", "blanc", "pearl"]),
    ("Gray", ["charcoal", "graphite", "granite", "slate", "gun", "steel", "ash", "titanium", "pewter", "anthracite", "magnetic", "smoke", "carbon", "cement", "sting", "alloy"]),
    ("Silver", ["billet", "platinum", "chrome", "iridium", "ingot", "quicksilver", "celestial"]),
    ("Blue", ["navy", "cobalt", "sapphire", "indigo", "azure", "cerulean", "teal", "aqua", "denim", "ocean", "atlantic", "pacific", "blu"]),
    ("Red", ["crimson", "maroon", "burgundy", "cherry", "ruby", "scarlet", "garnet", "rosso", "cardinal", "flame", "wine", "bordeaux", "carmine"]),
    ("Beige/Tan", ["parchment", "wheat", "sand", "camel", "cream", "cashmere", "linen", "bisque", "macchiato", "ecru", "oyster", "dune", "almond", "champagne", "taupe", "stone", "khaki"]),
    ("Brown", ["saddle", "espresso", "cognac", "chestnut", "mahogany", "mocha", "cocoa", "chocolate", "walnut", "bronze", "copper", "umber", "terracotta", "java", "roast"]),
    ("Green", ["olive", "emerald", "forest", "sage", "moss", "jade", "mint", "lime", "verde", "cactus"]),
    ("Gold/Yellow", ["amber", "mustard", "sunburst", "giallo"]),
    ("Orange", ["tangerine", "mango", "sunset", "papaya", "arancio"]),
    ("Purple", ["plum", "amethyst", "lavender", "eggplant"]),
]

PERF_PAT = r"\b(?:amg|type[\s-]r|type[\s-]s|srt|raptor|shelby|hellcat|trackhawk|trd pro|a-spec|f[\s-]sport|nismo|sti|wrx|z06|zl1|ss)\b"
LUX_PAT = r"\b(?:platinum|limited|king ranch|denali|ultimate|reserve|premier|prestige|autobiography|inscription|lariat|touring|high country|premium plus)\b"
BASE_PAT = r"\b(?:base|lx|xl|se|wt|work truck|tradesman|sxt|ls)\b"


def _map_unique(series: pd.Series, fn) -> pd.Series:
    """Apply a pure function over unique values first for fast execution on large frames."""
    lookup = {val: fn(val) for val in series.unique()}
    return series.map(lookup)


def extract_speeds(val) -> float:
    """Extract numeric gear count (1-10) from raw transmission text."""
    if pd.isna(val):
        return np.nan
    s = str(val).lower()
    m = re.search(r"\b(\d{1,2})\s*[-\s]*(?:speed|spd|sp|at|vitesses|rap)\b", s)
    if m and 1 <= int(m.group(1)) <= 10:
        return float(m.group(1))
    if "single-speed" in s or "single speed" in s:
        return 1.0
    if "7g-tronic" in s:
        return 7.0
    if "9g-tronic" in s or "9g tronic" in s:
        return 9.0
    if "8hp" in s or "850re" in s:
        return 8.0
    return np.nan


def clean_transmission(val):
    """Normalize transmission string into Automatic, CVT, Dual-Clutch, Manual, or NaN."""
    if pd.isna(val):
        return np.nan
    s = str(val).strip().lower()
    if s in INVALID_TRANSMISSIONS:
        return np.nan
    if any(k in s for k in CVT_KEYS):
        return "CVT"
    if any(k in s for k in DCT_KEYS):
        return "Dual-Clutch"
    if s in {"m", "m/t"} or any(k in s for k in MANUAL_KEYS):
        if any(k in s for k in AUTO_HINT_KEYS):
            return "Automatic"
        return "Manual"
    return "Automatic"


def clean_drivetrain(val):
    """Normalize drivetrain text into FWD, AWD, 4WD, RWD, or NaN."""
    if pd.isna(val):
        return np.nan
    s = str(val).strip().lower()
    if s in {"", "nan", "unknown", "4x2", "2wd"} or s.startswith("engine:"):
        return np.nan
    if "front" in s or "fwd" in s:
        return "FWD"
    if "all" in s or "awd" in s:
        return "AWD"
    if "four" in s or "4wd" in s or "4x4" in s:
        return "4WD"
    if "rear" in s or "rwd" in s:
        return "RWD"
    return np.nan


def clean_fuel_type(val):
    """Normalize fuel_type labels using FUEL_MAP while preserving unrecognized strings."""
    if pd.isna(val):
        return np.nan
    s = str(val).strip()
    if s in FUEL_MAP:
        return FUEL_MAP[s]
    sl = s.lower()
    if "plug" in sl or "phev" in sl:
        return "Plug-In Hybrid"
    if "hybrid" in sl:
        return "Hybrid"
    if "diesel" in sl:
        return "Diesel"
    if "electric" in sl:
        return "Electric"
    if "flex" in sl or "e85" in sl:
        return "Flex Fuel"
    if "gas" in sl or "unleaded" in sl or "petrol" in sl:
        return "Gasoline"
    if "natural gas" in sl or "cng" in sl:
        return "Natural Gas"
    return np.nan


def extract_engine_features(val) -> tuple[float, object, float]:
    """Extract (engine_liters, engine_layout, is_turbo) from raw engine description."""
    if pd.isna(val):
        return (np.nan, np.nan, np.nan)
    sl = str(val).lower()
    m_l = re.search(r"(\d+(?:\.\d+)?)\s*(?:l\b|liter|liters|ltr)", sl)
    liters = float(m_l.group(1)) if m_l else np.nan
    if liters is not None and not pd.isna(liters) and (liters < 0.5 or liters > 10.0):
        liters = np.nan

    if (
        any(k in sl for k in ["electric", "ev ", "zev", "kwh", "motor"])
        and not any(k in sl for k in ["hybrid", "plug-in", "gas/electric", "cylinder"])
        and pd.isna(liters)
    ):
        layout = "Electric"
        liters = 0.0
    elif re.search(r"\bv[-\s]?8\b|8[-\s]*cyl", sl):
        layout = "V8"
    elif re.search(r"\bv[-\s]?6\b", sl):
        layout = "V6"
    elif re.search(r"\bi[-\s]?4\b|l4|h[-\s]?4|b4|4[-\s]*cyl|inline\s*4|flat\s*4|four", sl):
        layout = "4-Cyl"
    elif re.search(r"\bi[-\s]?6\b|l6|h[-\s]?6|straight\s*6|inline\s*6|flat\s*6|\b6[-\s]*cyl", sl):
        layout = "6-Cyl"
    elif re.search(r"\bi[-\s]?3\b|3[-\s]*cyl", sl):
        layout = "3-Cyl"
    elif re.search(r"\bi[-\s]?5\b|5[-\s]*cyl", sl):
        layout = "5-Cyl"
    elif re.search(r"\bv[-\s]?10\b|10[-\s]*cyl|\bv[-\s]?12\b|12[-\s]*cyl|\bw[-\s]?12\b|\bw[-\s]?8\b", sl):
        layout = "V10/V12"
    elif "rotary" in sl or "renesis" in sl:
        layout = "Rotary"
    else:
        layout = np.nan

    is_turbo = int(
        any(k in sl for k in ["turbo", "supercharg", "ecoboost", "biturbo", "bi-turbo", "twin-scroll", "kompressor"])
    )
    return (liters, layout, is_turbo)


def clean_color(val):
    """Map raw paint/interior colors into 12 base colors, 'Other', or NaN."""
    if pd.isna(val):
        return np.nan
    s = str(val).strip().lower()
    if s in {"", "nan", "unknown", "unspecified", "other", "none", "not specified", "custom", "generic"}:
        return np.nan
    for base, kws in PRIMARY_COLORS:
        if any(k in s for k in kws):
            return base
    for base, kws in SHADE_COLORS:
        if any(k in s for k in kws):
            return base
    return "Other"


def clean_features_df(df: pd.DataFrame, reference_year: int) -> pd.DataFrame:
    """Apply identical cleaning and feature engineering to training or inference data."""
    out = df.copy()

    if "fuel_type" in out.columns:
        out["fuel_type"] = _map_unique(out["fuel_type"], clean_fuel_type).astype("object")

    if "transmission" in out.columns:
        if "transmission_speeds" not in out.columns:
            out["transmission_speeds"] = _map_unique(out["transmission"], extract_speeds).astype("float64")
        else:
            out["transmission_speeds"] = pd.to_numeric(out["transmission_speeds"], errors="coerce").astype("float64")
            missing_spd = out["transmission_speeds"].isna()
            if missing_spd.any():
                out.loc[missing_spd, "transmission_speeds"] = _map_unique(
                    out.loc[missing_spd, "transmission"], extract_speeds
                )
        out["transmission"] = _map_unique(out["transmission"], clean_transmission).astype("object")

    if "drivetrain" in out.columns:
        out["drivetrain"] = _map_unique(out["drivetrain"], clean_drivetrain).astype("object")

    if "engine_layout" in out.columns:
        out["engine_layout"] = out["engine_layout"].replace({"I4": "4-Cyl", "I6": "6-Cyl", "I3": "3-Cyl", "I5": "5-Cyl"}).astype("object")

    if "engine" in out.columns:
        emap = {v: extract_engine_features(v) for v in out["engine"].unique()}
        eng_df = pd.DataFrame(
            out["engine"].map(emap).tolist(),
            index=out.index,
            columns=["engine_liters", "engine_layout", "is_turbo"],
        )
        for col in ["engine_liters", "engine_layout", "is_turbo"]:
            if col not in out.columns:
                out[col] = eng_df[col]
            else:
                missing_eng = out[col].isna()
                if missing_eng.any():
                    out[col] = out[col].astype("object") if col == "engine_layout" else pd.to_numeric(out[col], errors="coerce")
                    out.loc[missing_eng, col] = eng_df.loc[missing_eng, col]

    for col in ["exterior_color", "interior_color"]:
        if col in out.columns:
            out[col] = _map_unique(out[col], clean_color).astype("object")

    m_raw = (
        out["model"].astype("object").fillna("").astype(str).str.lower()
        if "model" in out.columns
        else pd.Series("", index=out.index)
    )

    is_phev = m_raw.str.contains(r"plug-in|\bphev\b", regex=True)
    is_hyb = m_raw.str.contains("hybrid", regex=False) & ~is_phev
    is_diesel = m_raw.str.contains(r"\b(?:diesel|tdi|powerstroke|duramax|cummins|bluetec)\b", regex=True)
    is_ev = m_raw.str.contains(r"\belectric\b", regex=True) & ~is_hyb & ~is_phev

    out.loc[is_phev & (out["fuel_type"].isna() | out["fuel_type"].isin(["Gasoline", "Hybrid"])), "fuel_type"] = "Plug-In Hybrid"
    out.loc[is_hyb & (out["fuel_type"].isna() | (out["fuel_type"] == "Gasoline")), "fuel_type"] = "Hybrid"
    out.loc[is_diesel & (out["fuel_type"].isna() | (out["fuel_type"] == "Gasoline")), "fuel_type"] = "Diesel"
    out.loc[is_ev & out["fuel_type"].isna(), "fuel_type"] = "Electric"

    out.loc[m_raw.str.contains(r"\b(?:awd|4matic|quattro|xdrive)\b", regex=True), "drivetrain"] = "AWD"
    out.loc[m_raw.str.contains(r"\bfwd\b", regex=True), "drivetrain"] = "FWD"
    out.loc[m_raw.str.contains(r"\brwd\b", regex=True), "drivetrain"] = "RWD"
    out.loc[m_raw.str.contains(r"\b(?:4wd|4x4)\b", regex=True), "drivetrain"] = "4WD"

    out.loc[
        m_raw.str.contains(r"\b(?:dct|pdk|dsg)\b", regex=True)
        & (out["transmission"].isna() | (out["transmission"] == "Automatic")),
        "transmission",
    ] = "Dual-Clutch"
    out.loc[
        m_raw.str.contains(r"\bcvt\b", regex=True)
        & (out["transmission"].isna() | (out["transmission"] == "Automatic")),
        "transmission",
    ] = "CVT"
    out.loc[m_raw.str.contains(r"\bmanual\b", regex=True) & out["transmission"].isna(), "transmission"] = "Manual"

    if "trim_tier" not in out.columns:
        out["trim_tier"] = np.select(
            [
                m_raw.str.contains(PERF_PAT, regex=True),
                m_raw.str.contains(LUX_PAT, regex=True),
                m_raw.str.contains(BASE_PAT, regex=True),
            ],
            ["Performance", "Luxury", "Base"],
            default="Standard",
        )
    else:
        valid_tiers = {"Performance", "Luxury", "Base", "Standard"}
        out["trim_tier"] = out["trim_tier"].where(out["trim_tier"].isin(valid_tiers), "Standard")

    if "has_package" not in out.columns:
        out["has_package"] = m_raw.str.contains(r"\b(?:package|pkg|w/tech|technology)\b", regex=True).astype("int8")
    else:
        out["has_package"] = pd.to_numeric(out["has_package"], errors="coerce").fillna(0).clip(0, 1).astype("int8")

    if "is_turbo" not in out.columns:
        out["is_turbo"] = np.nan
    else:
        out["is_turbo"] = pd.to_numeric(out["is_turbo"], errors="coerce")

    if "model" in out.columns:
        cleaned_model = (
            m_raw
            .str.replace(r"\((?:dct|pdk|dsg|cvt|manual|m/t|a/t)\)", " ", regex=True)
            .str.replace(r"\bw/[^\s]+(?:\s+package|\s+pkg)?", " ", regex=True)
            .str.replace(r"\b(?:awd|fwd|rwd|4wd|4x4|4dr|2dr|sdn|sedan|cpe|coupe)\b", " ", regex=True)
            .str.replace(r"\s+", " ", regex=True)
            .str.strip()
        )
        orig_na = out["model"].isna()
        empty_mask = (cleaned_model == "") & ~orig_na
        cleaned_model.loc[empty_mask] = m_raw[empty_mask].str.strip()
        cleaned_model.loc[orig_na] = np.nan
        out["model"] = cleaned_model

    if "year" in out.columns and "car_age" not in out.columns:
        out["car_age"] = (reference_year - pd.to_numeric(out["year"], errors="coerce")).clip(lower=0)

    return out


def preprocess_training_df(df: pd.DataFrame) -> pd.DataFrame:
    """Full cleaning, outlier removal, and dtype optimization for training dataset."""
    # Drop price_drop (46% empty + future spoiler) BEFORE drop_duplicates so identical ads merge properly.
    out = df.drop(columns=["price_drop"], errors="ignore").drop_duplicates().copy()
    # Apply the exact same cleaning rules used during live API inference (using TRAINING_REF_YEAR = 2023).
    out = clean_features_df(out, reference_year=TRAINING_REF_YEAR)
    out = out.drop(columns=DROP_COLS + ["year"], errors="ignore")

    # Filter to 1990-2023 (car_age 0..33) BEFORE outlier bounds so vintage classics don't skew normal prices.
    out = out[out["car_age"].between(0, TRAINING_REF_YEAR - 1990)].copy()

    # Log transformation (log1p = log(1 + x)) squishes extreme right-tail prices so +-3.5 std trims typos fairly.
    # expm1 reverses log1p back to normal dollars.
    log_p = np.log1p(out["price"])
    low_p = np.expm1(log_p.mean() - 3.5 * log_p.std())
    high_p = np.expm1(log_p.mean() + 3.5 * log_p.std())
    high_m = out["mileage"].mean() + 4 * out["mileage"].std()

    # Keep rows with missing mileage (isna()) because blank mileage is often a real clue (new arrivals).
    out = out[
        out["price"].between(low_p, high_p)
        & (out["mileage"].isna() | out["mileage"].between(0, high_m))
    ].copy()

    # Downcast dtypes to cut RAM while keeping native NaN in numeric columns (including is_turbo).
    for col in ["has_package", "car_age"]:
        out[col] = out[col].astype("int8")
    out["is_turbo"] = pd.to_numeric(out["is_turbo"], errors="coerce").astype("float32")
    for col in out.select_dtypes(include=["float64"]).columns:
        out[col] = out[col].astype("float32")
    for col in out.select_dtypes(include=["object", "string"]).columns:
        out[col] = out[col].astype("category")

    return out


def prepare_inference_df(records: list[dict], current_year: int | None = None) -> pd.DataFrame:
    """Convert raw API input dict(s) into the exact 17-column DataFrame expected by model.joblib."""
    # Use today's year for live car_age = current_year - year so older cars naturally age over time.
    ref_year = current_year or datetime.now().year
    df = pd.DataFrame(records)
    # Add any skipped optional fields as NaN so clean_features_df never fails on partial API forms.
    for col in ["manufacturer", "model", "transmission", "drivetrain", "fuel_type", "exterior_color", "interior_color"]:
        if col not in df.columns:
            df[col] = np.nan
    for col in ["mileage", "accidents_or_damage", "one_owner", "transmission_speeds", "engine_liters"]:
        if col not in df.columns:
            df[col] = np.nan

    df = clean_features_df(df, reference_year=ref_year)

    # Guarantee exact 17 columns in the exact order model.joblib was trained on.
    for col in FEATURE_COLUMNS:
        if col not in df.columns:
            df[col] = np.nan
    return df[FEATURE_COLUMNS]


def build_pipeline(X: pd.DataFrame) -> Pipeline:
    """Build native-NaN preprocessing + log-target HistGradientBoostingRegressor pipeline."""
    # Split columns into 3 lanes: numbers, low-variety text, and high-variety car model names.
    num_cols = X.select_dtypes(include="number").columns.tolist()
    high_cat_cols = ["model"]
    low_cat_cols = [c for c in X.select_dtypes(include=["object", "string", "category"]).columns if c != "model"]

    preprocessor = ColumnTransformer(
        transformers=[
            # "passthrough" keeps numbers AND native NaN untouched so the tree model learns from blanks.
            ("num", "passthrough", num_cols),
            (
                "low_cat",
                Pipeline([
                    # Fill blank text with "Missing", then encode to integer IDs (unseen values -> -1).
                    ("imputer", SimpleImputer(strategy="constant", fill_value="Missing")),
                    (
                        "encoder",
                        OrdinalEncoder(
                            handle_unknown="use_encoded_value",
                            unknown_value=-1,
                        ),
                    ),
                ]),
                low_cat_cols,
            ),
            (
                "high_cat",
                Pipeline([
                    # TargetEncoder replaces each model name with a smoothed average price using 5-fold CV
                    # so the model doesn't memorize its own row (avoids data leakage).
                    ("imputer", SimpleImputer(strategy="constant", fill_value="Missing")),
                    (
                        "encoder",
                        TargetEncoder(
                            target_type="continuous",
                            smooth="auto",
                            cv=KFold(n_splits=5, shuffle=True, random_state=42),
                        ),
                    ),
                ]),
                high_cat_cols,
            ),
        ]
    )

    # Tell HistGradientBoosting which output columns are categories (groups, not ordered numbers).
    low_cat_indices = list(range(len(num_cols), len(num_cols) + len(low_cat_cols)))
    base_regressor = HistGradientBoostingRegressor(
        max_iter=500,
        max_depth=12,
        max_leaf_nodes=127,
        learning_rate=0.08,
        early_stopping=True,
        categorical_features=low_cat_indices,
        random_state=42,
    )
    # TransformedTargetRegressor trains on log1p(price) and converts predictions back with expm1(price).
    regressor = TransformedTargetRegressor(
        regressor=base_regressor,
        func=np.log1p,
        inverse_func=np.expm1,
        check_inverse=False,
    )
    return Pipeline([
        ("preprocessor", preprocessor),
        ("regressor", regressor),
    ])
