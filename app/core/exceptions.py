"""Centralized exception handlers so API errors return clean, consistent JSON."""

import logging
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.responses import JSONResponse

# Module-level logger records full tracebacks server-side without exposing them to users
logger = logging.getLogger(__name__)


def register_exception_handlers(app: FastAPI) -> None:
    """Attach global HTTP and unexpected-error handlers to the FastAPI app."""

    # Handles expected API errors (e.g., 401 Unauthorized, 403 Forbidden, 404 Not Found)
    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
        # Return a consistent JSON shape while preserving headers (e.g., WWW-Authenticate for /docs login)
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": exc.detail, "path": str(request.url.path)},
            headers=exc.headers,
        )

    # Safety net for any unexpected crash so users never see raw Python stack traces
    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        # Log the full error internally for debugging, but send a safe generic message to the client
        logger.exception("Unhandled error on %s", request.url.path)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error": "Internal server error.",
                "path": str(request.url.path),
            },
        )
