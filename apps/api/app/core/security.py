"""Server-authoritative JWT verification and DB session security context."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal
from uuid import UUID

import jwt
from fastapi import HTTPException, status
from jwt import PyJWKClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings

AppRole = Literal["customer", "advisor", "admin", "ops"]
AccountStatus = Literal[
    "active", "suspended", "pending_verification", "deletion_requested", "deactivated"
]

_jwks_clients: dict[str, PyJWKClient] = {}


@dataclass(frozen=True, slots=True)
class AuthenticatedPrincipal:
    """Verified server identity extracted from cryptographic JWT `sub` + DB role lookup."""

    user_id: UUID
    role: AppRole
    account_status: AccountStatus
    email: str | None
    jwt_subject: str


def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    client = _jwks_clients.get(jwks_url)
    if client is None:
        client = PyJWKClient(jwks_url, cache_keys=True)
        _jwks_clients[jwks_url] = client
    return client


def decode_bearer_token(token: str, settings: Settings) -> dict[str, Any]:
    """Validate JWT signature, expiration, audience, issuer (when present), and subject.

    Supports both asymmetric Supabase JWKS (`ES256`/`RS256`) and HMAC secret (`HS256`)
    when configured, rejecting `none` algorithm or forged claims cleanly.
    """
    try:
        header = jwt.get_unverified_header(token)
        unverified_claims = jwt.decode(
            token,
            options={
                "verify_signature": False,
                "verify_exp": False,
                "verify_aud": False,
                "verify_iss": False,
            },
        )
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed bearer token",
        ) from exc

    decode_kwargs: dict[str, Any] = {}
    if "aud" in unverified_claims and settings.supabase_jwt_audience:
        decode_kwargs["audience"] = settings.supabase_jwt_audience
        decode_kwargs["options"] = {"verify_aud": True}
    else:
        decode_kwargs["options"] = {"verify_aud": False}

    supa_url = settings.supabase_url.strip().rstrip("/")
    if (
        "iss" in unverified_claims
        and supa_url
        and "localhost" not in supa_url
        and "127.0.0.1" not in supa_url
    ):
        decode_kwargs["issuer"] = f"{supa_url}/auth/v1"

    alg = str(header.get("alg", ""))
    if alg in ("ES256", "RS256"):
        try:
            signing_key = _get_jwks_client(settings.supabase_jwks_url).get_signing_key_from_jwt(
                token
            )
            return jwt.decode(token, signing_key.key, algorithms=[alg], **decode_kwargs)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired JWKS token",
            ) from exc

    if alg == "HS256" and settings.supabase_jwt_secret:
        try:
            return jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                **decode_kwargs,
            )
        except jwt.InvalidTokenError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired HMAC bearer token",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Unsupported or unconfigured token verification algorithm",
    )


async def lookup_db_principal(db: AsyncSession, claims: dict[str, Any]) -> AuthenticatedPrincipal:
    """Resolve user account_status and authoritative highest role directly from PostgreSQL.

    Never trusts `claims['role']`, `user_metadata`, or `X-Role`/`X-User-Id` headers.
    """
    sub_raw = claims.get("sub")
    if not sub_raw:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token subject"
        )

    try:
        user_uuid = UUID(str(sub_raw))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid subject UUID"
        ) from exc

    row = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  u.id,
                  u.email,
                  u.account_status::text AS account_status,
                  COALESCE(
                    (
                      SELECT ur.role::text
                      FROM public.user_roles ur
                      WHERE ur.user_id = u.id AND ur.is_active = true
                      ORDER BY CASE ur.role
                        WHEN 'admin' THEN 1
                        WHEN 'ops' THEN 2
                        WHEN 'advisor' THEN 3
                        WHEN 'customer' THEN 4
                      END
                      LIMIT 1
                    ),
                    'customer'
                  ) AS authoritative_role
                FROM public.users u
                WHERE u.id = :uid
                """
                ),
                {"uid": str(user_uuid)},
            )
        )
        .mappings()
        .first()
    )

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user record not provisioned",
        )

    acct_status = str(row["account_status"])
    if acct_status in ("suspended", "deactivated", "deletion_requested"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is {acct_status}",
        )

    return AuthenticatedPrincipal(
        user_id=user_uuid,
        role=row["authoritative_role"],
        account_status=acct_status,  # type: ignore[arg-type]
        email=row["email"],
        jwt_subject=str(user_uuid),
    )
