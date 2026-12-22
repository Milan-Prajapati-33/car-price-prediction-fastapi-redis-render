"""Authentication routes (POST /auth/login) issuing JWT access tokens."""

# secrets.compare_digest prevents timing attacks when comparing passwords/usernames
import secrets
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.core.config import settings
from app.core.security import create_access_token

# APIRouter groups related endpoints under "/auth" and labels them in Swagger /docs
router = APIRouter(prefix="/auth", tags=["Authentication"])


class LoginRequest(BaseModel):
    """Username and password sent to POST /auth/login."""

    username: str
    password: str


class TokenResponse(BaseModel):
    """Signed JWT token returned after a successful login."""

    access_token: str
    token_type: str = "bearer"


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest) -> TokenResponse:
    """Verify demo credentials in constant time and return a signed JWT token."""
    # Compare username and password against .env values safely (constant-time check)
    user_ok = secrets.compare_digest(body.username, settings.DEMO_USERNAME)
    pass_ok = secrets.compare_digest(body.password, settings.DEMO_PASSWORD)
    if not (user_ok and pass_ok):
        # Return 401 Unauthorized without revealing which field was wrong
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )
    # Issue a signed JWT token storing the username in the "sub" claim
    token = create_access_token(subject=body.username)
    return TokenResponse(access_token=token)
