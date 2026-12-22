"""Request logging middleware that records method, path, status code, and response time."""

import logging
import time
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

# Module-level logger so every request log clearly shows it came from this middleware
logger = logging.getLogger(__name__)


class LoggingMiddleware(BaseHTTPMiddleware):
    """Logs incoming HTTP requests and attaches an X-Process-Time-Ms header to responses."""

    async def dispatch(self, request: Request, call_next) -> Response:
        # Record high-precision start time before the route handler runs
        start_time = time.perf_counter()
        # Pass the request onward to the matching FastAPI route and wait for its response
        response = await call_next(request)
        # Measure elapsed time in milliseconds
        duration_ms = (time.perf_counter() - start_time) * 1000.0
        # Add the timing header so clients (and debugging tools) can inspect latency easily
        response.headers["X-Process-Time-Ms"] = f"{duration_ms:.2f}"
        # Log a single clean summary line per request
        logger.info(
            "%s %s -> %s (%.2f ms)",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )
        return response
