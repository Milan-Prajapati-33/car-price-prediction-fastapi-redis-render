"""Redis caching helpers with safe try/except fallback when Redis is unavailable."""

import hashlib
import json
import logging
import redis

from app.core.config import settings

# Labeled logger for this module so cache warnings show which file printed them
logger = logging.getLogger(__name__)

# Create one shared Redis client from settings.REDIS_URL (never hardcoded!).
# socket_connect_timeout / socket_timeout keep requests fast if Redis is offline.
redis_client = redis.from_url(
    settings.REDIS_URL,
    decode_responses=True,
    socket_connect_timeout=5.0,
    socket_timeout=5.0,
)


def make_cache_key(payload: dict) -> str:
    """Create a deterministic Redis key from a car input dict using SHA-256."""
    # sort_keys=True ensures the same car dict always produces the exact same JSON text
    serialized = json.dumps(payload, sort_keys=True, default=str)
    # Hash the text into a short, safe key name instead of storing raw long strings as keys
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    return f"car_price:v1:{digest}"


def get_cached_prediction(key: str) -> dict | None:
    """Fetch a cached prediction dict from Redis; return None on miss or Redis error."""
    try:
        raw = redis_client.get(key)
        # Redis stores strings, so convert JSON text back into a Python dict if found
        return json.loads(raw) if raw else None
    except Exception as exc:
        # Never crash /predict if Redis is down — log a warning and fall back to the ML model
        logger.warning("Redis GET failed (%s); falling back to live prediction.", exc)
        return None


def set_cached_prediction(key: str, value: dict, ttl_seconds: int = 3600) -> None:
    """Store a prediction dict in Redis with an expiry time (default: 1 hour)."""
    try:
        # setex saves the JSON string and automatically deletes it after ttl_seconds
        redis_client.setex(key, ttl_seconds, json.dumps(value))
    except Exception as exc:
        # Caching is an optimization only — ignore write failures so users still get a price
        logger.warning("Redis SET failed (%s); continuing without cache.", exc)
