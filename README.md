# AutoWorth — Car Price Prediction API & Valuation Studio

A full-stack **Used Car Price Prediction** application built with **Scikit-Learn**, **FastAPI**, **Redis**, **Prometheus / Grafana**, **Docker**, and a **React 18** web UI (`AutoWorth`).

Trained on **744,949** cleaned US car listings (1990–2023) across **30 manufacturers**, serving instant valuations with **honest confidence ranges**, **model-year coverage warnings**, and **live custom-model verification**.

---

## Features

- **ML Valuation Pipeline (`HistGradientBoostingRegressor`):**
  - Native `NaN` handling for informative missing values (MNAR) — avoids distorting prices with blind median/mean fills.
  - `TargetEncoder` (5-fold CV) for high-cardinality `model` names + `OrdinalEncoder` for low-cardinality categoricals.
  - `TransformedTargetRegressor` using `log1p` / `expm1` so percentage errors stay balanced across cheap and luxury cars.
- **Honest Range & Era Warnings (Option C):**
  - Returns **`±8.0%`** range overall (**`±14.5%`** under `$15,000`).
  - Checks every prediction against `model_year_ranges` in `app/models/model_meta.json` and warns when a requested year falls outside the observed training range (e.g., `2025 BMW 530e` vs `[2018, 2022]`).
  - Clearly notes that training data comes from ~2022–2023 US listings.
- **AutoWorth 2.0 React 18 UI (`/ui/`):**
  - Dark obsidian glass studio with **zero Node build step** (React 18 + Babel standalone).
  - **Dependent Brand → Model dropdown** with clean, deduplicated model names (e.g., Tesla: `Model 3`, `Model S`, `Model X`, `Model Y`, `Roadster`).
  - **`+ Other (enter custom model)`** option with live verification via `GET /models/verify` (checks the trained dataset first, then the official US **NHTSA vPIC** registry with safe fallback).
  - **1-click pill selectors** (Transmission, Drivetrain, Fuel Type, Trim, Accident History, Ownership) and **visual color swatches** for Exterior & Interior Color.
  - Live vehicle configuration preview, animated price count-up, Low → High gradient range gauge, and one-click Copy Valuation.
- **Production Backend Features:**
  - **Redis Caching:** SHA-256 cache keys (`car_price:v1:<digest>`, 1-hour TTL) with graceful `try/except` fallback when Redis is offline.
  - **Security:** `X-API-Key` + `Authorization: Bearer` JWT on `POST /predict`; **HTTP Basic Auth** protecting `/docs`, `/redoc`, `/openapi.json`, and `/metrics`.
  - **Observability:** Request timing/logging middleware (`X-Process-Time-Ms`), Prometheus metrics at `/metrics` (for Grafana Cloud or local Grafana), and minimal `GET /health` for Render.

---

## Verified Model Metrics

From `app/models/model_meta.json` (trained via `.\myenv\Scripts\python.exe -m training.train_model`):

| Metric | Value |
| :--- | :---: |
| **Clean rows** | `744,949` (`595,959` train / `148,990` test) |
| **Train R²** | `0.9645` |
| **Test R²** | `0.9555` |
| **Test MAE** | `$2,339.70` |
| **Test RMSE** | `$4,133.01` |
| **Test MAPE** | `8.01%` (`14.55%` under `$15,000`) |
| **Prediction range** | `$3,393.37 – $225,935.85` |
| **Model artifact size** | `3.44 MB` (`app/models/model.joblib`) |

### Price-Bucket Error Breakdown

| Price Bucket | MAE | MAPE |
| :--- | :---: | :---: |
| Under `$15k` | `$1,480` | `14.5%` |
| `$15k – $30k` | `$1,663` | `7.4%` |
| `$30k – $50k` | `$2,411` | `6.3%` |
| `$50k+` | `$5,453` | `7.3%` |

> **2026 Market Disclaimer:** The model was trained on ~2022–2023 US listings (`1990–2023`). Tree-based models cannot extrapolate beyond observed `car_age`, so predictions include an honest confidence band (`±8%` / `±14.5%`) and out-of-range year warnings.

---

## Project Structure

```text
Car_Price_Prediction/
├── app/
│   ├── api/
│   │   ├── routes_auth.py        # POST /auth/login (issues JWT)
│   │   └── routes_predict.py     # /models/*, POST /predict, POST /predict/public
│   ├── cache/
│   │   └── redis_cache.py        # Redis client, SHA-256 keys, safe fallback
│   ├── core/
│   │   ├── config.py             # Pydantic settings loaded from .env
│   │   ├── dependencies.py       # API key + Bearer JWT guards
│   │   ├── exceptions.py         # Global JSON error handlers
│   │   └── security.py           # JWT creation & verification (PyJWT)
│   ├── middleware/
│   │   └── logging_middleware.py # Request timing & X-Process-Time-Ms header
│   ├── models/
│   │   ├── model.joblib          # Trained sklearn pipeline (3.44 MB)
│   │   └── model_meta.json       # Metrics, model_year_ranges & data_era_note
│   ├── services/
│   │   └── model_service.py      # Model cache, deduplication, NHTSA verify, predict
│   ├── static/
│   │   ├── index.html            # Loads React 18 + /ui/v2/studio.{css,jsx}
│   │   └── v2/
│   │       ├── studio.css        # AutoWorth 2.0 obsidian glass styles
│   │       └── studio.jsx        # AutoWorth 2.0 React components
│   └── main.py                   # FastAPI entrypoint, Basic Auth, /metrics, /health
├── training/
│   ├── train_utils.py            # Cleaning, feature extraction & pipeline builder
│   └── train_model.py            # End-to-end training & metadata export
├── notebooks/                    # Exploratory analysis notebooks
├── .env.example                  # Safe placeholder environment variables
├── Dockerfile                    # python:3.12-slim container image
├── docker-compose.yml            # Local stack: FastAPI, Redis, Prometheus, Grafana
├── prometheus.yml                # Prometheus scrape config
├── render.yaml                   # Render free-tier deployment blueprint
└── requirements.txt              # Pinned Python dependencies
```

---

## API Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Redirects straight to `/ui` |
| `GET` | `/ui/` | Public | AutoWorth 2.0 React Valuation Studio |
| `GET` | `/health` | Public | Minimal health check (`{"status": "ok"}`) |
| `GET` | `/models/{manufacturer}` | Public | Clean, deduplicated models for a trained brand |
| `GET` | `/models/verify` | Public | Verifies a custom model (dataset + NHTSA vPIC API) |
| `POST` | `/predict/public` | Public | Used by the `/ui/` web form |
| `POST` | `/auth/login` | Username/Password | Issues a signed JWT Bearer token |
| `POST` | `/predict` | `X-API-Key` + Bearer JWT | Protected prediction endpoint with Redis cache |
| `GET` | `/docs`, `/redoc`, `/openapi.json` | HTTP Basic | Locked API documentation |
| `GET` | `/metrics` | HTTP Basic | Prometheus metrics for Grafana |

---

## Local Setup (Windows PowerShell)

1. **Clone & enter the repo:**
   ```powershell
   git clone https://github.com/Milan-Prajapati-33/car-price-prediction-fastapi-redis-render.git
   cd car-price-prediction-fastapi-redis-render
   ```

2. **Create `.env` from the example template:**
   ```powershell
   Copy-Item .env.example .env
   ```
   Fill in strong values for `API_KEY`, `JWT_SECRET_KEY`, `REDIS_URL`, and `DEMO_PASSWORD`. You can generate fresh keys privately with:
   ```powershell
   .\myenv\Scripts\python.exe -c "import secrets; print('API_KEY=' + secrets.token_urlsafe(32)); print('JWT_SECRET_KEY=' + secrets.token_urlsafe(48))"
   ```

3. **Run the FastAPI server:**
   ```powershell
   .\myenv\Scripts\python.exe -m uvicorn app.main:app --reload
   ```
   Open **`http://127.0.0.1:8000/ui/`**.

4. **(Optional) Retrain the model** *(requires `data/cars.csv` locally, ignored by Git)*:
   ```powershell
   .\myenv\Scripts\python.exe -m training.train_model
   ```

---

## Deployment

### Docker Compose (Local Full Stack)
```powershell
docker compose up --build
```
Starts **FastAPI** (`:8000`), **Redis** (`:6379`), **Prometheus** (`:9090`), and **Grafana** (`:3000`).

### Render (Free Tier) + Redis Cloud + Grafana Cloud
1. Connect this GitHub repository on **Render** (`Docker` runtime, branch `main`, health check path `/health`, or deploy via `render.yaml`).
2. Add your secrets in **Render → Environment Variables** (`API_KEY`, `JWT_SECRET_KEY`, `REDIS_URL`, `DEMO_PASSWORD`, optional `DEMO_USERNAME`).
3. In **Grafana Cloud → Connections → Metrics Endpoint**, create a scrape job:
   - **URL:** `https://<your-app>.onrender.com/metrics`
   - **Interval:** `Every minute`
   - **Auth:** `Basic` (`DEMO_USERNAME` / `DEMO_PASSWORD`).

---

## Security & Git Hygiene

Never commit: `.env`, `myenv/`, `.venv/`, `__pycache__/`, `data/`, `*.csv`, `*.pdf`, `*.log`, or any hardcoded secrets (`REDIS_URL`, `API_KEY`, `JWT_SECRET_KEY`, `DEMO_PASSWORD`).
