# Car Price Prediction — Project Context & Instructions

## 1. Token-Saving & Graphify-First Workflow
- **Check `graphify-out/graph.json` before reading full source files.**
  - Terse lookups (few lines, low tokens): `graphify def NAME`, `graphify callers NAME`, `graphify callees NAME`, `graphify importers MODULE`, `graphify outline FILE`, `graphify chain FROM TO`.
  - Broad flow questions: `graphify query "<question>" --budget 1500`, `graphify path "A" "B"`, `graphify explain "X"`.
  - Graph Python interpreter is stored in `graphify-out/.graphify_python` (`C:\Users\pc\scoop\apps\python\current\python.exe`, `graphify 0.9.130`).
- **Do not read giant/raw files unless explicitly asked:** `data/cars.csv` (138.5 MB), `app/models/model_meta.json` (41,219 lines — read only lines 1–35 if needed), `notebooks/ml_code.ipynb` (1.58 MB rough scratchpad), `Car_Price_Prediction_ML_Guide.pdf` (20 pages), `Module 9 notes.pdf`.
- **After adding or editing code files**, refresh the graph incrementally (AST-only for code changes, no LLM cost): run `/graphify --update` (or `graphify` CLI update flow). Note: `graphify-out/` is local build output; add it to `.gitignore` if you do not want it tracked in Git.

## 2. User Preferences & Communication Rules
- **Plain, beginner-friendly language:** Assume little prior ML background. When introducing any ML term, explain it in everyday words with a tiny car example before giving recommendations.
- Explain **why** a step or line exists. If the user asks "only tell me error and solution", keep the answer minimal.
- **ALWAYS write clear, beginner-friendly inline comments in all code files** explaining new functions, methods, classes, and *why* each non-obvious line exists.
- Always use clickable `file://` links with forward slashes on Windows.
- Verify claims against actual files/command output; never invent metrics.
- Watch out for **VS Code autosave** overwriting programmatic edits to open `.ipynb` tabs.

## 3. Environment, Shell & Repo Rules
- **Repo:** `https://github.com/Milan-Prajapati-33/car-price-prediction-fastapi-redis-render.git` (`main` -> `origin/main`).
- **Shell:** Windows PowerShell 5.1 — do NOT use `&&` or `||` (use `;` and check `$LASTEXITCODE`) and do not assume POSIX flags (`head -n`, `rm -rf`, `grep`).
- **Python venv:** `.\myenv` (Python `3.12.0`, `pandas 3.1.2`, `scikit-learn`, `joblib`, `fastapi`, `uvicorn[standard]`, `pydantic-settings`, `python-dotenv`, `pyjwt`, `redis`, `prometheus-fastapi-instrumentator`, `ipykernel`, `uv`, `matplotlib`, `seaborn`, `scipy`).
- **Packages:** Prefer `.\myenv\Scripts\uv.exe` over `pip`. Keep venv inside project folder (`myenv/`); keep cache off `C:` (`UV_CACHE_DIR=D:\uv-cache`). (`python` on `PATH` may point to the Microsoft Store stub — always call `.\myenv\Scripts\python.exe` for project code/training.)
- **`pandas 3.1.2` safety:** Avoid `inplace=True`; guard empty boolean masks (`if mask.any():`) before `_map_unique(...)`; cast `transmission_speeds` to `float64`; cast text columns to `"object"` so all-`None` inference batches do not fail.
- **Git / security hygiene (never commit):** `myenv/`, `.venv/`, `__pycache__/`, `.env`, `*.pdf`, `*.csv`, `data/`, `*.log`, or any hardcoded secrets (`REDIS_URL`, JWT secret, API keys). Commit `.env.example` with placeholders only.
- **Avoid recursive scans** into `myenv/`, `.git/`, or `__pycache__/` (`Get-ChildItem -Recurse` is slow if unfiltered).

## 4. Dataset & Preprocessing Invariants
- **Raw data (`data/cars.csv`):** `762,091 x 20` (138.5 MB), `9,287` exact duplicates, prices `$1–$1B`, years `1915–2024` (only 2 rows in 2024; 18,218 in 2023; 3,103 vintage `<= 1989`), `30` manufacturers, `12,187` raw -> `10,283` cleaned models. `mileage` = US odometer miles (fuel economy is `mpg`).
- **8 dropped columns (`DROP_COLS`):** `price_drop` (46.19% empty), `engine` (replaced by 3 extracted cols), `mpg` (18.64% empty), `seller_name`, `seller_rating` (28.08% empty), `driver_rating` (`r=+0.040`), `driver_reviews_num`, `personal_use_only` (`r=+0.018`).
- **17 model features (`FEATURE_COLUMNS` in `training/train_utils.py`):** `manufacturer`, `model`, `car_age`, `mileage`, `transmission`, `drivetrain`, `fuel_type`, `exterior_color`, `interior_color`, `accidents_or_damage`, `one_owner`, `transmission_speeds`, `engine_liters`, `engine_layout`, `is_turbo`, `trim_tier`, `has_package`.
- **Golden cleaning order (do not reorder):**
  1. Drop `price_drop` & exact duplicates.
  2. Extract `transmission_speeds` BEFORE normalizing `transmission`, and extract `(engine_liters, engine_layout, is_turbo)` from raw `engine` (returning `(NaN, NaN, NaN)` when `engine` is `NaN`).
  3. Normalize `fuel_type` (Toyota `"B"` = `"Hybrid"`), `transmission` (Invalid -> CVT -> Dual-Clutch -> Manual w/ auto-hint guard -> Automatic), `drivetrain` (`FWD`/`AWD`/`4WD`/`RWD`; keep `AWD` separate from `4WD`; `4MATIC`/`quattro`/`xDrive` -> `AWD`; BMW `sDrive` is 2WD, not AWD), and 2-pass colors (`PRIMARY_COLORS` before `SHADE_COLORS`).
  4. Cross-fix features & derive `trim_tier` + `has_package` from raw `model` BEFORE stripping text to produce clean `model`.
  5. Replace `year` with `car_age` (`TRAINING_REF_YEAR = 2023`; live inference uses `current_year - year`, clipped at 0).
  6. Filter `car_age` to `0..33` (1990–2023) BEFORE computing `log1p(price)` `+-3.5 std` and `mileage <= mean + 4 std` bounds (missing mileage kept).
- **Missingness is informative (MNAR):** Do NOT blindly impute numeric columns with median/mean or `is_turbo` with `0`. Keep native `NaN` (missing `transmission` `+$11,901`, `engine_liters` `+$11,282`, `drivetrain` `+$8,401`, `engine_layout` `+$8,077`, `mileage` `+$5,722`, `fuel_type` `+$4,041`, `transmission_speeds` 30.82% empty `-$4,400`).
- **Multicollinearity summary:** Numeric VIFs are low (`1.00–2.14`; `car_age` 2.14, `mileage` 1.96). Mixed `engine_liters <-> engine_layout` `eta^2 = 0.877` (kept both; tree models handle it well). Max Cramér's V: `manufacturer <-> drivetrain = 0.512`, `fuel_type <-> engine_layout = 0.404`. Only 11 model-name collisions across brands (320 rows, e.g., `1500`).

## 5. Current Live Model (`app/models/model.joblib`)
- **Pipeline (`training/train_utils.py` + `training/train_model.py`):**
  - Numeric: `"passthrough"` (native `NaN`, `is_turbo` kept as `float32`, only `car_age` & `has_package` cast to `int8`).
  - Low-cardinality categoricals: `SimpleImputer("Missing")` + `OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)`.
  - High-cardinality `model`: `SimpleImputer("Missing")` + `TargetEncoder(target_type="continuous", smooth="auto", cv=KFold(5, shuffle=True, random_state=42))`.
  - Estimator: `HistGradientBoostingRegressor(max_iter=500, max_depth=12, max_leaf_nodes=127, learning_rate=0.08, early_stopping=True, categorical_features=low_cat_indices, random_state=42)` inside `TransformedTargetRegressor(func=np.log1p, inverse_func=np.expm1, check_inverse=False)`.
- **Verified metrics (`app/models/model_meta.json`, retrained via `.\myenv\Scripts\python.exe -m training.train_model`):**
  - Clean rows: `744,949` (Train `595,959`, Test `148,990`), size `3.44 MB`, `10,295` `model_year_ranges`.
  - `Train R2: 0.9645`, `Test R2: 0.9555`, `Test MAE: $2,339.70`, `Test RMSE: $4,133.01`, `Test MAPE: 8.01%` (`< $15k: 14.55%`), Pred range `$3,393.37 – $225,935.85`.
  - Price-bucket MAE / MAPE: `<$15k`: `$1,480` / `14.5%`; `$15k–$30k`: `$1,663` / `7.4%`; `$30k–$50k`: `$2,411` / `6.3%`; `$50k+`: `$5,453` / `7.3%`.
- **2026 live-listing caveat:** Trained on ~2022–2023 US bubble-era listings (1990–2023); trees cannot extrapolate beyond seen `car_age` (e.g., BMW 530e covers `2018–2022`). Not exact for live 2026 website prices without (A) retraining on 2025–2026 data, (B) segment calibration with 50–200 live listings, or (C) honest capstone disclaimer + range (`+-8%` overall, `+-14.5%` under `$15k`) + `model_meta.json` warnings.

## 6. Architecture Plan & Open Tasks (Do Not Build Until Asked)
- **FastAPI backend roadmap (`Module 9 notes.pdf`):** No frontend in PDF (only FastAPI `/`, `/docs`, `/metrics`, Prometheus `:9090`, Grafana `:3000`).
  - Pending **Section 4:** `.env`, `.env.example`, `app/core/config.py`, `app/core/security.py`.
  - Pending **Sections 5–10:** `dependencies.py`, `exceptions.py`, `routes_auth.py`, `redis_cache.py`, `model_service.py`, `routes_predict.py`, `logging_middleware.py`, `main.py`, `prometheus.yml`, `Dockerfile` (`python:3.12-slim`), `docker-compose.yml` (local full stack), pinned `requirements.txt`, `render.yaml` (Render free tier 512 MB = FastAPI only + external Redis Cloud), optional `app/static/` UI (HTML+CSS+Vanilla JS).
  - **Required fixes vs PDF notes:** Never hardcode `REDIS_URL`; add `GET /health`; wrap Redis `get`/`set` in `try/except` fallback; verify exact Prometheus metric names at `/metrics` (`http_requests_total` vs `http_server_requests_total` discrepancy).
- **Repo cleanup / future improvements:**
  - Sync 4 outdated `year` markdown notes in `notebooks/sample.ipynb` (lines 416, 459, 501, 754); optionally remove rough `notebooks/ml_code.ipynb`.
  - Optional: compute statistical Log-STD outlier bounds on `X_train` only.
  - Docker was not installed/in `PATH` during prior setup.
  - Open user decision: whether to add an HTML/CSS/JS frontend after backend. (2026 pricing strategy **LOCKED IN: Option C** — honest capstone disclaimer + range `+-8%` overall / `+-14.5%` under `$15k` + `model_year_ranges` warning from `app/models/model_meta.json`.)
- **Generated guide:** `Car_Price_Prediction_ML_Guide.pdf` (20 pages, ignored by Git) covers beginner concepts, EDA, preprocessing, multicollinearity (`r`, `rho`, `VIF`, `eta^2`, Cramér's V), HistGradientBoosting vs 8 models, benchmark, 2026 caveat, and 34 interview Q&As.
