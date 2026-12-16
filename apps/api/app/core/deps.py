"""FastAPI dependency injectors for Auth, RLS DB transactions, and RBAC."""

from __future__ import annotations

from collections.abc import AsyncIterator, Callable, Coroutine
from typing import Annotated, Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import apply_rls_principal_to_session, get_sessionmaker, open_service_session
from app.core.rate_limit import is_token_revoked
from app.core.security import (
    AppRole,
    AuthenticatedPrincipal,
    decode_bearer_token,
    lookup_db_principal,
)

_bearer = HTTPBearer(auto_error=False)


async def get_current_principal(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthenticatedPrincipal:
    """Validate bearer JWT, revocation status, and server-side role/status from PostgreSQL."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    if await is_token_revoked(credentials.credentials, settings):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session token has been revoked",
        )
    claims = decode_bearer_token(credentials.credentials, settings)
    async with open_service_session(settings) as session:
        return await lookup_db_principal(session, claims, settings=settings)


async def get_rls_session(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AsyncIterator[AsyncSession]:
    """Yield an ACID transaction scoped strictly by PostgreSQL RLS for `principal`."""
    maker = get_sessionmaker(settings)
    async with maker() as session, session.begin():
        await apply_rls_principal_to_session(session, principal)
        yield session


async def get_public_session(
    settings: Annotated[Settings, Depends(get_settings)],
) -> AsyncIterator[AsyncSession]:
    """Yield read-only transaction under anonymous PostgreSQL RLS."""
    from sqlalchemy import text

    maker = get_sessionmaker(settings)
    async with maker() as session, session.begin():
        await session.execute(
            text("SELECT set_config('request.jwt.claims', '{\"role\":\"anon\"}', true);")
        )
        await session.execute(text("SET LOCAL ROLE anon;"))
        yield session


def require_roles(
    *allowed_roles: AppRole,
) -> Callable[[AuthenticatedPrincipal], Coroutine[Any, Any, AuthenticatedPrincipal]]:
    """Build a strict FastAPI dependency enforcing allowed authoritative roles."""

    async def _guard(
        principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    ) -> AuthenticatedPrincipal:
        if principal.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{principal.role}' is not authorized for this resource",
            )
        return principal

    return _guard
