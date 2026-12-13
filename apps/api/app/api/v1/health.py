"""Health & DB readiness endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import text

from app.core.config import Settings, get_settings
from app.core.database import open_service_session

router = APIRouter(tags=["health"])


@router.get("/health")
async def liveness(settings: Annotated[Settings, Depends(get_settings)]) -> dict[str, str]:
    return {
        "status": "ok",
        "service": "navisure-api",
        "version": settings.api_version,
        "engine_version": settings.financial_engine_version,
    }


@router.get("/health/ready")
async def readiness(settings: Annotated[Settings, Depends(get_settings)]) -> dict[str, object]:
    async with open_service_session(settings) as session:
        pg_row = (
            (
                await session.execute(
                    text("SELECT 1 AS ok, public.navisure_has_pgvector() AS pgvector;")
                )
            )
            .mappings()
            .one()
        )
    return {
        "status": "ready",
        "database": "connected" if pg_row["ok"] == 1 else "error",
        "pgvector": bool(pg_row["pgvector"]),
    }
