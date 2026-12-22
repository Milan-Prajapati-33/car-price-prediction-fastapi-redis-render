# Graph Report - Car_Price_Prediction  (2026-12-21)

## Corpus Check
- 11 files · ~3,271 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 79 nodes · 133 edges · 18 communities (3 shown, 15 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Project Rules & ML Invariants
- Preprocessing Utilities Imports
- Feature Cleaning Orchestrator
- Training & Inference DataFrames
- FastAPI Deployment Roadmap
- Engine & Speed Extraction
- Sklearn Model Pipeline
- Unique-Value Mapping Helper
- Model Year Ranges Metadata

## God Nodes (most connected - your core abstractions)
1. `clean_features_df()` - 14 edges
2. `Live HistGradientBoosting Pipeline (app/models/model.joblib)` - 9 edges
3. `train_and_save()` - 8 edges
4. `Car Price Prediction Project Context (AGENTS.md)` - 8 edges
5. `preprocess_training_df()` - 8 edges
6. `Car_Price_Prediction_ML_Guide.pdf` - 7 edges
7. `FastAPI Backend Roadmap (Sections 4-10)` - 7 edges
8. `Golden 6-Step Cleaning Order` - 6 edges
9. `build_pipeline()` - 6 edges
10. `_build_model_year_ranges()` - 5 edges

## Surprising Connections (you probably didn't know these)
- `train_and_save()` --calls--> `build_pipeline()`  [EXTRACTED]
  training/train_model.py → training/train_utils.py
- `train_and_save()` --calls--> `preprocess_training_df()`  [EXTRACTED]
  training/train_model.py → training/train_utils.py

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **FastAPI, Redis, Prometheus, Docker & Render Roadmap and Security Fixes** — agents_fastapi_roadmap, agents_redis_caching, agents_prometheus_grafana, agents_docker_render_deploy, agents_pdf_security_fixes, agents_git_security_hygiene [EXTRACTED 1.00]
- **Live Model Pipeline, Verified Metrics & 2026 Caveat** — agents_feature_columns, agents_mnar_missingness, agents_live_model_pipeline, agents_model_metrics, agents_2026_caveat [EXTRACTED 1.00]
- **Preprocessing & Cleaning Invariants** — agents_raw_dataset, agents_drop_cols, agents_feature_columns, agents_golden_cleaning_order, agents_mnar_missingness, agents_multicollinearity [EXTRACTED 1.00]

## Communities (18 total, 15 thin omitted)

### Community 0 - "Project Rules & ML Invariants"
Cohesion: 0.24
Nodes (18): 2026 Live-Listing Pricing Caveat, Beginner-Friendly Communication & Verification Rules, Dropped Columns (DROP_COLS), 17 Model Features (FEATURE_COLUMNS), Git & Secret Hygiene Policy, Golden 6-Step Cleaning Order, Graphify-First Token-Saving Workflow, Live HistGradientBoosting Pipeline (app/models/model.joblib) (+10 more)

### Community 1 - "Preprocessing Utilities Imports"
Cohesion: 0.16
Nodes (4): _build_model_year_ranges(), train_and_save(), build_pipeline(), preprocess_training_df()

### Community 3 - "Feature Cleaning Orchestrator"
Cohesion: 0.80
Nodes (5): Docker & Render Deployment Plan, FastAPI Backend Roadmap (Sections 4-10), Required Fixes vs Module 9 PDF Notes, Prometheus & Grafana Monitoring, Redis Cache & Fallback Design

## Knowledge Gaps
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `clean_features_df()` connect `Training & Inference DataFrames` to `Preprocessing Utilities Imports`, `Training & Export Script`, `FastAPI Deployment Roadmap`, `Engine & Speed Extraction`, `Sklearn Model Pipeline`, `Unique-Value Mapping Helper`, `Model Year Ranges Metadata`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `clean_features_df()` (e.g. with `clean_color()` and `clean_drivetrain()`) actually correct?**
  _`clean_features_df()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Why does `build_pipeline()` connect `Preprocessing Utilities Imports` to `Training & Export Script`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Live HistGradientBoosting Pipeline (app/models/model.joblib)` (e.g. with `FastAPI Backend Roadmap (Sections 4-10)` and `pandas 3.1.2 Safety Rules`) actually correct?**
  _`Live HistGradientBoosting Pipeline (app/models/model.joblib)` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Why does `_build_model_year_ranges()` connect `Preprocessing Utilities Imports` to `FastAPI Deployment Roadmap`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._