"""Reusable FastAPI dependencies for API key and JWT authentication."""

# Depends/Security let FastAPI automatically run these checks before protected route handlers.
from fastapi import Depends, HTTPException, Security, status
# APIKeyHeader reads the X-API-Key header; HTTPBearer reads "Authorization: Bearer <token>".
from fastapi.security import APIKeyHeader, HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings
from app.core.security import verify_access_token

# auto_error=False lets us return our own clear error messages instead of FastAPI's generic ones.
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)
bearer_scheme = HTTPBearer(auto_error=False)


def verify_api_key(api_key: str | None = Security(api_key_header)) -> str:
    """Validate the X-API-Key request header against settings.API_KEY."""
    # Reject the request with 403 Forbidden if the header is missing or does not match .env
    if not api_key or api_key != settings.API_KEY:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing API key.",
        )
    return api_key


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
) -> str:
    """Validate the Bearer JWT token and return the authenticated username (sub)."""
    # Make sure the client sent an "Authorization: Bearer <token>" header
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer token.",
        )
    # Decode and verify signature + expiry; returns None if invalid or expired
    payload = verify_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token.",
        )
    # Return the username stored inside the JWT "sub" claim
    return str(payload["sub"])


def require_auth(
    api_key: str = Depends(verify_api_key),
    username: str = Depends(get_current_user),
) -> str:
    """Require both a valid X-API-Key header and a valid Bearer JWT token."""
    # FastAPI runs both verify_api_key and get_current_user before entering any route using require_auth
    return username
