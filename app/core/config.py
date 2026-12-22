"""Application configuration loaded from environment variables / .env file."""

# BaseSettings automatically reads values from .env and checks their types.
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central settings object — reads values from .env without hardcoding secrets."""

    # General app name shown in FastAPI /docs
    PROJECT_NAME: str = "Car Price Prediction API"
    # Required secret values (no default, so the app fails fast if missing in .env)
    API_KEY: str
    JWT_SECRET_KEY: str
    # Algorithm and expiry window used when signing JWT login tokens
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60

    # Redis connection URL (local docker-compose or external Redis Cloud on Render)
    REDIS_URL: str = "redis://localhost:6379/0"

    # Locations of the trained model file and its metadata/year-ranges file
    MODEL_PATH: str = "app/models/model.joblib"
    MODEL_META_PATH: str = "app/models/model_meta.json"

    # Demo credentials for POST /auth/login (override via .env in production)
    DEMO_USERNAME: str = "admin"
    DEMO_PASSWORD: str = "password"

    # Tell pydantic-settings where to find .env and to ignore unrelated env vars
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


# Create one shared settings instance imported across the whole app
settings = Settings()
