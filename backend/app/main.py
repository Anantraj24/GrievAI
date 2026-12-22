import asyncio
from contextlib import asynccontextmanager
import importlib
import logging
import os
import sys
from typing import Any
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import text

from app.core.config import settings
from app.core.database import SessionLocal

logger = logging.getLogger(__name__)


def _patch_windows_proactor_connection_lost() -> None:
    """Prevent noisy WinError 10054 tracebacks and socket leaks in Windows ProactorEventLoop."""
    if sys.platform != "win32":
        return
    try:
        proactor_events = importlib.import_module("asyncio.proactor_events")
        transport_cls = getattr(proactor_events, "_ProactorBasePipeTransport", None)
        orig = (
            getattr(transport_cls, "_call_connection_lost", None)
            if transport_cls is not None
            else None
        )
        if transport_cls is None or orig is None or getattr(orig, "_grievai_patched", False):
            return

        def _safe_call_connection_lost(self: Any, exc: Any) -> Any:
            try:
                return orig(self, exc)
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
                sock = getattr(self, "_sock", None)
                if sock is not None:
                    try:
                        sock.close()
                    except OSError:
                        pass
                    self._sock = None
                server = getattr(self, "_server", None)
                if server is not None:
                    server._detach(self)
                    self._server = None
                self._called_connection_lost = True

        setattr(_safe_call_connection_lost, "_grievai_patched", True)
        setattr(transport_cls, "_call_connection_lost", _safe_call_connection_lost)
    except Exception:
        pass


_patch_windows_proactor_connection_lost()


@asynccontextmanager
async def _app_lifespan(_app: FastAPI):
    """Install a Windows loop guard so abrupt client disconnects don't spam Proactor tracebacks."""
    if sys.platform == "win32":
        loop = asyncio.get_running_loop()
        previous_handler = loop.get_exception_handler()

        def _windows_socket_exception_handler(
            active_loop: asyncio.AbstractEventLoop, context: dict[str, Any]
        ) -> None:
            exc = context.get("exception")
            if isinstance(exc, ConnectionResetError) and getattr(exc, "winerror", None) == 10054:
                handle_repr = repr(context.get("handle", ""))
                if "_call_connection_lost" in handle_repr:
                    return
            if previous_handler is not None:
                previous_handler(active_loop, context)
            else:
                active_loop.default_exception_handler(context)

        loop.set_exception_handler(_windows_socket_exception_handler)
    yield


_is_production = (settings.ENVIRONMENT or "").lower() == "production"

app = FastAPI(
    title=settings.PROJECT_NAME,
    lifespan=_app_lifespan,
    openapi_url=None if _is_production else f"{settings.API_V1_STR}/openapi.json",
    docs_url=None if _is_production else f"{settings.API_V1_STR}/docs",
    redoc_url=None if _is_production else f"{settings.API_V1_STR}/redoc",
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch unhandled server exceptions without leaking tracebacks or internal details."""
    logger.exception(f"Unhandled exception on {request.method} {request.url.path}")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error."},
    )


@app.middleware("http")
async def enforce_request_size_limit(request: Request, call_next: Any):
    """Reject oversized HTTP request payloads early to mitigate DoS memory exhaustion."""
    is_evidence_upload = request.url.path.endswith("/evidence") and request.method == "POST"
    max_bytes = (
        settings.MAX_UPLOAD_BYTES + 2 * 1024 * 1024
        if is_evidence_upload
        else settings.MAX_JSON_BODY_BYTES
    )
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_bytes:
                return JSONResponse(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    content={"detail": "Request payload exceeds maximum allowed size."},
                )
        except ValueError:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"detail": "Invalid Content-Length header."},
            )
    return await call_next(request)


# Production Security Headers Middleware
@app.middleware("http")
async def add_security_headers(request: Request, call_next: Any):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
    if request.url.path.startswith(f"{settings.API_V1_STR}/auth"):
        response.headers.setdefault("Cache-Control", "no-store")
    if _is_production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


# Ensure evidence storage directory exists on startup
os.makedirs(settings.EVIDENCE_STORAGE_DIR, exist_ok=True)

# CORS — strict explicit origins in production; wildcard rejected in production settings.
_origins = settings.CORS_ORIGINS or ["http://localhost:3000", "http://localhost:5173"]
_is_wildcard = isinstance(_origins, list) and "*" in _origins

if _is_wildcard and _is_production:
    raise RuntimeError(
        "CORS_ORIGINS cannot contain '*' in production. "
        "Configure explicit frontend origins in CORS_ORIGINS."
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _is_wildcard else _origins,
    allow_credentials=not _is_wildcard,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin"],
)

class HealthCheck(BaseModel):
    status: str
    message: str
    database: str
    environment: str

@app.get("/", tags=["root"])
def root_endpoint():
    return {
        "service": settings.PROJECT_NAME,
        "status": "online",
        "health": "/health",
        "api_v1": settings.API_V1_STR
    }

@app.get("/health", response_model=HealthCheck, tags=["health"])
@app.get(f"{settings.API_V1_STR}/health", response_model=HealthCheck, tags=["health"])
def health_check():
    db_status = "connected"
    try:
        db = SessionLocal()
        db.execute(text("SELECT 1"))
        db.close()
    except Exception as e:
        logger.error(f"Healthcheck database ping failed: {e}")
        db_status = "unavailable"

    return {
        "status": "ok" if db_status == "connected" else "degraded",
        "message": "GrievAI production backend is operational.",
        "database": db_status,
        "environment": settings.ENVIRONMENT
    }

# Mount routers
from app.api import auth, grievances, analytics, evidence, ai, notifications, admin
app.include_router(auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["auth"])
app.include_router(grievances.router, prefix=f"{settings.API_V1_STR}/grievances", tags=["grievances"])
app.include_router(ai.router, prefix=f"{settings.API_V1_STR}", tags=["ai"])
app.include_router(evidence.router, prefix=f"{settings.API_V1_STR}", tags=["evidence"])
app.include_router(analytics.router, prefix=f"{settings.API_V1_STR}/analytics", tags=["analytics"])
app.include_router(notifications.router, prefix=f"{settings.API_V1_STR}/notifications", tags=["notifications"])
app.include_router(admin.router, prefix=f"{settings.API_V1_STR}/admin", tags=["admin"])

