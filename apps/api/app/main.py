"""FastAPI Application Factory for NaviSuRe Modular Monolith Backend."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api.v1 import (
    advisors_bookings,
    ai_advisor,
    ai_voice,
    automation_webhooks,
    catalog_recommendations,
    discovery,
    financial,
    frontend_bridge,
    health,
    identity_consent,
    ingestion,
    notifications_ops,
    policylens,
)
from app.core.config import Settings, get_settings
from app.core.database import dispose_all_engines
from app.core.rate_limit import RateLimitAndAuditMiddleware
from app.services.voice_providers.sarvam_voice import close_shared_sarvam_clients


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    yield
    await close_shared_sarvam_clients()
    await dispose_all_engines()


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()
    cfg.validate_production_secrets()
    app = FastAPI(
        title=cfg.api_title,
        version=cfg.api_version,
        lifespan=lifespan,
    )
    if settings is not None:
        app.dependency_overrides[get_settings] = lambda: cfg

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-Id"],
    )

    app.add_middleware(RateLimitAndAuditMiddleware, settings=cfg)

    @app.middleware("http")
    async def security_headers_middleware(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    @app.get("/")
    async def root() -> dict[str, str]:
        return {"service": "navisure-api", "docs": "/docs", "health": "/api/v1/health"}

    api_prefix = "/api/v1"
    app.include_router(health.router, prefix=api_prefix)
    app.include_router(identity_consent.router, prefix=api_prefix)
    app.include_router(discovery.router, prefix=api_prefix)
    app.include_router(financial.router, prefix=api_prefix)
    app.include_router(catalog_recommendations.router, prefix=api_prefix)
    app.include_router(advisors_bookings.router, prefix=api_prefix)
    app.include_router(notifications_ops.router, prefix=api_prefix)
    app.include_router(policylens.router, prefix=api_prefix)
    app.include_router(ingestion.router, prefix=api_prefix)
    app.include_router(automation_webhooks.router, prefix=api_prefix)
    app.include_router(ai_advisor.router, prefix=api_prefix)
    app.include_router(ai_voice.router, prefix=api_prefix)
    app.include_router(frontend_bridge.router, prefix=api_prefix)

    @app.exception_handler(SQLAlchemyError)
    async def db_error_handler(_request: Request, _exc: SQLAlchemyError) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"detail": "Database service is temporarily unavailable."},
        )

    @app.exception_handler(ConnectionError)
    @app.exception_handler(TimeoutError)
    async def network_os_error_handler(_request: Request, _exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"detail": "Database or upstream service connection unavailable."},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

    return app


app = create_app()
