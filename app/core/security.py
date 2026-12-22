"""JWT token creation and verification helpers using PyJWT."""

# datetime/timedelta compute when a token is issued and when it expires; timezone.utc avoids local clock bugs
from datetime import datetime, timedelta, timezone
import jwt
from jwt import InvalidTokenError

from app.core.config import settings


def create_access_token(subject: str, expires_minutes: int | None = None) -> str:
    """Create a signed JWT access token for an authenticated username (subject)."""
    # Use the passed expiry override if given, otherwise fall back to settings.JWT_EXPIRE_MINUTES
    expire_delta = timedelta(minutes=expires_minutes or settings.JWT_EXPIRE_MINUTES)
    now = datetime.now(timezone.utc)
    # Standard JWT claims: "sub" = who the user is, "iat" = issued at, "exp" = expires at
    payload = {
        "sub": subject,
        "iat": now,
        "exp": now + expire_delta,
    }
    # Sign the payload with our secret key so nobody can fake or alter the token
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def verify_access_token(token: str) -> dict | None:
    """Decode and verify a JWT token; returns its payload dict or None if invalid/expired."""
    try:
        # jwt.decode checks both the signature AND the expiration time ("exp") automatically
        return jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except InvalidTokenError:
        # Return None on expired, tampered, or malformed tokens so the caller can return HTTP 401
        return None
