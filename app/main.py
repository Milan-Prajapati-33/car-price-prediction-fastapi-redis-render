"""Main FastAPI application entry point wiring routes, middleware, health, and metrics."""

from contextlib import asynccontextmanager
import logging
import secrets
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html
from fastapi.openapi.utils import get_openapi
from fastapi.responses import RedirectResponse, Response
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.staticfiles import StaticFiles
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from prometheus_fastapi_instrumentator import Instrumentator

from app.api.routes_auth import router as auth_router
from app.api.routes_predict import router as predict_router
from app.cache.redis_cache import redis_client
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.middleware.logging_middleware import LoggingMiddleware
from app.services.model_service import load_model_artifacts

# Configure readable INFO-level logs across the whole FastAPI server
logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s:%(name)s:%(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Run startup tasks once before serving requests (pre-load model.joblib into RAM)."""
    logger.info("Starting %s...", settings.PROJECT_NAME)
    # Pre-load the model and metadata so the very first user request is already fast
    load_model_artifacts()
    # Yield hands control back to FastAPI while it serves traffic
    yield
    logger.info("Shutting down %s...", settings.PROJECT_NAME)


# Create the main FastAPI app with public docs DISABLED so we can protect them with login
app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

# HTTP Basic Auth prompts the browser for username/password before opening /docs
docs_basic_auth = HTTPBasic()


def require_docs_auth(credentials: HTTPBasicCredentials = Depends(docs_basic_auth)) -> str:
    """Protect /docs, /redoc, and /openapi.json with DEMO_USERNAME and DEMO_PASSWORD from .env."""
    user_ok = secrets.compare_digest(credentials.username, settings.DEMO_USERNAME)
    pass_ok = secrets.compare_digest(credentials.password, settings.DEMO_PASSWORD)
    if not (user_ok and pass_ok):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to view API documentation.",
            headers={"WWW-Authenticate": "Basic"},
        )
    return credentials.username


@app.get("/openapi.json", include_in_schema=False)
def protected_openapi(username: str = Depends(require_docs_auth)) -> dict:
    """Serve the OpenAPI schema only to authenticated users."""
    return get_openapi(title=app.title, version=app.version, routes=app.routes)


@app.get("/docs", include_in_schema=False)
def protected_docs(username: str = Depends(require_docs_auth)):
    """Serve Swagger UI only after HTTP Basic login."""
    return get_swagger_ui_html(openapi_url="/openapi.json", title=f"{app.title} — Docs")


@app.get("/redoc", include_in_schema=False)
def protected_redoc(username: str = Depends(require_docs_auth)):
    """Serve ReDoc only after HTTP Basic login."""
    return get_redoc_html(openapi_url="/openapi.json", title=f"{app.title} — ReDoc")

# Attach global JSON error handlers (401/403/404 and unexpected 500 errors)
register_exception_handlers(app)

# Attach request timing & logging middleware to every incoming HTTP request
app.add_middleware(LoggingMiddleware)

# Register route groups: /auth/login and /predict
app.include_router(auth_router)
app.include_router(predict_router)

# Serve our simple HTML/CSS/JS frontend at /ui (html=True serves index.html automatically)
app.mount("/ui", StaticFiles(directory="app/static", html=True), name="ui")

# Expose Prometheus metrics automatically at GET /metrics
# Instrumentator().instrument(app).expose(app)
Instrumentator().instrument(app)

@app.get("/metrics",)
def metrics(creds: HTTPBasicCredentials = Depends(docs_basic_auth)):
    ok_user = secrets.compare_digest(creds.username, settings.DEMO_USERNAME)
    ok_pass = secrets.compare_digest(creds.password, settings.DEMO_PASSWORD)
    if not (ok_user and ok_pass):
        raise HTTPException(status_code=401, headers={"WWW-Authenticate": "Basic"})
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)

@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    """Redirect the bare home URL straight to the AutoWorth web UI at /ui."""
    return RedirectResponse(url="/ui")


@app.get("/health", tags=["General"])
def health_check() -> dict:
    """Minimal health check for Render — hides internal Redis/model details from the public."""
    # Still ping Redis internally for server-side logs only, without leaking status externally
    try:
        redis_client.ping()
    except Exception as exc:
        logger.warning("Health check Redis ping failed: %s", exc)
    return {"status": "ok"}
