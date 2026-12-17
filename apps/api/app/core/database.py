"""Async SQLAlchemy engine and PostgreSQL RLS session claim injection."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy import NullPool, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Settings, get_settings
from app.core.security import AuthenticatedPrincipal

_engines: dict[str, AsyncEngine] = {}


def get_async_engine(settings: Settings | None = None) -> AsyncEngine:
    cfg = settings or get_settings()
    engine = _engines.get(cfg.database_url)
    if engine is None:
        url = cfg.database_url
        connect_args: dict[str, object] = {}
        if "asyncpg" in url and "sslmode=" in url:
            url = url.split("?", 1)[0]
        if "asyncpg" in url and "supabase.com" in url:
            connect_args = {"ssl": "require", "statement_cache_size": 0}
        if cfg.app_env == "test":
            engine = create_async_engine(
                url,
                connect_args=connect_args,
                poolclass=NullPool,
            )
        else:
            engine = create_async_engine(
                url,
                connect_args=connect_args,
                pool_pre_ping=True,
                pool_size=5,
                max_overflow=5,
                pool_timeout=30,
                pool_recycle=300,
            )
        _engines[cfg.database_url] = engine
    return engine


def get_sessionmaker(settings: Settings | None = None) -> async_sessionmaker[AsyncSession]:
    engine = get_async_engine(settings)
    return async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


@asynccontextmanager
async def open_service_session(settings: Settings | None = None) -> AsyncIterator[AsyncSession]:
    """Open privileged session strictly for auth lookup / non-user background tasks."""
    maker = get_sessionmaker(settings)
    async with maker() as session, session.begin():
        yield session


async def apply_rls_principal_to_session(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
) -> None:
    """Bind verified JWT claims and `authenticated` role to the active DB transaction."""
    claims_json = json.dumps(
        {
            "sub": str(principal.user_id),
            "role": "authenticated",
            "app_metadata": {
                "navisure_role": principal.role,
                "account_status": principal.account_status,
            },
        }
    )
    await session.execute(
        text("SELECT set_config('request.jwt.claims', :claims, true);"),
        {"claims": claims_json},
    )
    await session.execute(text("SET LOCAL ROLE authenticated;"))


async def dispose_all_engines() -> None:
    for engine in list(_engines.values()):
        await engine.dispose()
    _engines.clear()
