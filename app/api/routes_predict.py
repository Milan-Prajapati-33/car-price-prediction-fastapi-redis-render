"""Prediction endpoint (POST /predict) protected by API key + JWT with Redis caching."""

from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, field_validator

from app.cache.redis_cache import get_cached_prediction, make_cache_key, set_cached_prediction
from app.core.dependencies import require_auth
from app.services.model_service import (
    get_models_for_manufacturer,
    predict_car_price,
    verify_custom_model,
)

# Group prediction routes under a clean Swagger tag
router = APIRouter(tags=["Prediction"])

# Exact brand names the model was trained on (30 manufacturers from model.joblib)
AllowedBrand = Literal[
    "Acura", "Audi", "BMW", "Buick", "Cadillac", "Chevrolet", "Chrysler",
    "Dodge", "Ford", "GMC", "Honda", "Hyundai", "INFINITI", "Jaguar", "Jeep",
    "Kia", "Land Rover", "Lexus", "Lincoln", "Mazda", "Mercedes-Benz",
    "Mitsubishi", "Nissan", "Porsche", "RAM", "Subaru", "Tesla", "Toyota",
    "Volkswagen", "Volvo",
]

# Exact fuel types the model was trained on (excluding "Missing")
AllowedFuelType = Literal[
    "Diesel", "Electric", "Flex Fuel", "Gasoline",
    "Hybrid", "Natural Gas", "Other", "Plug-In Hybrid",
]

# Exact normalized color names the model was trained on (excluding "Missing")
AllowedColor = Literal[
    "Beige/Tan", "Black", "Blue", "Brown", "Gold/Yellow", "Gray",
    "Green", "Orange", "Other", "Purple", "Red", "Silver", "White",
]

# Exact transmission types the model was trained on (excluding "Missing")
AllowedTransmission = Literal["Automatic", "CVT", "Dual-Clutch", "Manual"]


class CarFeaturesRequest(BaseModel):
    """Input car details validated by Pydantic before reaching the ML pipeline."""

    # Required fields — rejecting missing/invalid values right at the API boundary
    manufacturer: AllowedBrand = Field(..., description="Brand from the 30 trained manufacturers")
    model: str = Field(..., min_length=1, description="Model name (e.g., 530e, Camry SE)")
    year: int = Field(..., ge=1990, le=2030, description="Model year of the car (e.g., 2020)")
    mileage: float = Field(..., ge=0, description="US odometer miles (cannot be negative)")
    fuel_type: AllowedFuelType = Field(..., description="Fuel type from the trained list")
    transmission: AllowedTransmission = Field(..., description="Transmission type from the trained list")
    exterior_color: AllowedColor = Field(..., description="Exterior color from the trained list")
    interior_color: AllowedColor = Field(..., description="Interior color from the trained list")

    # Optional specs — leaving them blank (None) is safe because our model handles native NaN
    drivetrain: str | None = None
    accidents_or_damage: float | None = Field(default=None, ge=0, le=1)
    one_owner: float | None = Field(default=None, ge=0, le=1)
    transmission_speeds: float | None = Field(default=None, ge=1, le=10)
    engine: str | None = None
    engine_liters: float | None = Field(default=None, ge=0, le=10)
    engine_layout: str | None = None
    is_turbo: float | None = Field(default=None, ge=0, le=1)
    trim_tier: str | None = None
    has_package: int | None = Field(default=None, ge=0, le=1)

    @field_validator("model")
    @classmethod
    def strip_model_name(cls, value: str) -> str:
        """Trim surrounding spaces and reject whitespace-only model names."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Model name cannot be empty.")
        return cleaned


class PriceRange(BaseModel):
    """Honest estimated range around the predicted price (Option C)."""

    low: float
    high: float
    margin_pct: float


class PredictionResponse(BaseModel):
    """JSON structure returned by POST /predict."""

    predicted_price: float
    price_range: PriceRange
    model_year_range: list[int] | None = None
    year_warning: str | None = None
    data_era_note: str
    cached: bool = False


def _run_prediction(car: CarFeaturesRequest) -> PredictionResponse:
    """Shared helper: check Redis cache first, otherwise run model_service and cache for 1 hour."""
    # Convert the validated Pydantic object into a plain Python dictionary
    car_dict = car.model_dump()
    cache_key = make_cache_key(car_dict)

    # 1. Check Redis first so repeated identical requests answer instantly
    cached_result = get_cached_prediction(cache_key)
    if cached_result is not None:
        return PredictionResponse(**cached_result, cached=True)

    # 2. Cache miss (or Redis offline) — run the ML model pipeline
    result = predict_car_price(car_dict)

    # 3. Save result to Redis for 1 hour (silently skipped if Redis is offline)
    set_cached_prediction(cache_key, result, ttl_seconds=3600)

    return PredictionResponse(**result, cached=False)


@router.get("/models/verify")
def verify_model(
    manufacturer: AllowedBrand = Query(..., description="Brand from the 30 trained manufacturers"),
    model: str = Query(..., min_length=1, description="Custom model name to verify"),
) -> dict:
    """Verify whether a custom 'Other' model exists in our dataset or the official NHTSA registry."""
    return verify_custom_model(manufacturer, model)


@router.get("/models/{manufacturer}")
def list_models(manufacturer: AllowedBrand) -> dict:
    """Return the sorted list of real trained models for the selected manufacturer."""
    models = get_models_for_manufacturer(manufacturer)
    return {"manufacturer": manufacturer, "count": len(models), "models": models}


@router.post("/predict", response_model=PredictionResponse)
def predict(
    car: CarFeaturesRequest,
    username: str = Depends(require_auth),
) -> PredictionResponse:
    """Protected prediction endpoint requiring both X-API-Key and a valid Bearer JWT token."""
    return _run_prediction(car)


@router.post("/predict/public", response_model=PredictionResponse)
def predict_public(car: CarFeaturesRequest) -> PredictionResponse:
    """Public demo prediction endpoint used by the /ui web form (no login required)."""
    return _run_prediction(car)
