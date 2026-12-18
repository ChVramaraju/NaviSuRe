"""Server-authoritative JWT verification and DB session security context."""

from __future__ import annotations

import json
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
_SUPPORTED_LOCALES = frozenset({"en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"})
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
    available_roles: tuple[AppRole, ...] = ("customer",)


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
        jwt.decode(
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

    decode_kwargs: dict[str, Any] = {
        "leeway": 5,
        "options": {"require": ["exp", "sub"], "verify_aud": False},
    }
    if settings.supabase_jwt_audience:
        decode_kwargs["audience"] = settings.supabase_jwt_audience
        decode_kwargs["options"] = {"require": ["exp", "sub", "aud"], "verify_aud": True}

    supa_url = settings.supabase_url.strip().rstrip("/")
    if (
        supa_url
        and "localhost" not in supa_url
        and "127.0.0.1" not in supa_url
    ):
        decode_kwargs["issuer"] = f"{supa_url}/auth/v1"
        decode_kwargs["options"]["require"].append("iss")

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


async def _jit_provision_supabase_user(
    db: AsyncSession,
    *,
    user_uuid: UUID,
    claims: dict[str, Any],
    settings: Settings | None,
) -> bool:
    """Safely auto-provision a verified Supabase Cloud user into local PostgreSQL.

    Executes strictly when `claims['iss']` matches the configured remote Supabase
    issuer (`https://<project>.supabase.co/auth/v1`) and a verified email exists.
    Never trusts client-supplied roles — database trigger enforces `customer` role.
    """
    if settings is None:
        return False
    supa_url = settings.supabase_url.strip().rstrip("/")
    expected_iss = f"{supa_url}/auth/v1"
    claim_iss = str(claims.get("iss") or "").rstrip("/")
    email = str(claims.get("email") or "").strip().lower()
    if (
        not supa_url
        or "localhost" in supa_url
        or "127.0.0.1" in supa_url
        or claim_iss != expected_iss
        or not email
    ):
        return False

    user_meta = claims.get("user_metadata")
    meta_dict = user_meta if isinstance(user_meta, dict) else {}
    app_meta = claims.get("app_metadata")
    app_dict = app_meta if isinstance(app_meta, dict) else {}

    # Require explicit email_verified=true (in claim or user_metadata) before JIT provisioning
    email_verified_flag = (
        claims.get("email_verified") is True or meta_dict.get("email_verified") is True
    )
    if not email_verified_flag:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A verified email address is required before provisioning a NaviSuRe account.",
        )

    raw_name = str(meta_dict.get("full_name") or meta_dict.get("name") or email.split("@", 1)[0]).strip()
    full_name = raw_name[:120] if len(raw_name) >= 2 else "NaviSuRe Customer"
    raw_locale = str(meta_dict.get("preferred_locale") or "en").strip().lower()
    preferred_locale = raw_locale if raw_locale in _SUPPORTED_LOCALES else "en"
    provider = str(app_dict.get("provider") or "email").strip().lower()
    verified_method = "google_oauth" if provider == "google" else "email_password"

    existing_email = (
        await db.execute(
            text("SELECT id FROM public.users WHERE lower(email) = lower(:email) LIMIT 1"),
            {"email": email},
        )
    ).first()
    if existing_email is not None and str(existing_email[0]) != str(user_uuid):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email address is already linked to another identity and cannot be automatically merged.",
        )

    await db.execute(
        text(
            """
            INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
            VALUES (
              :uid,
              :email,
              CAST(:umeta AS jsonb),
              CAST(:ameta AS jsonb)
            )
            ON CONFLICT (id) DO NOTHING
            """
        ),
        {
            "uid": str(user_uuid),
            "email": email,
            "umeta": json.dumps({"full_name": full_name, "preferred_locale": preferred_locale}),
            "ameta": json.dumps({"provider": provider}),
        },
    )
    # Idempotently guarantee public.users & least-privilege 'customer' role even if auth.users pre-existed
    await db.execute(
        text(
            """
            INSERT INTO public.users (id, email, full_name, preferred_locale, data_origin)
            VALUES (
              :uid,
              :email,
              :fname,
              CAST(:loc AS public.supported_locale),
              'live_verified'
            )
            ON CONFLICT (id) DO NOTHING
            """
        ),
        {
            "uid": str(user_uuid),
            "email": email,
            "fname": full_name,
            "loc": preferred_locale,
        },
    )
    await db.execute(
        text(
            """
            INSERT INTO public.user_roles (user_id, role, is_active, assigned_reason)
            VALUES (:uid, 'customer'::public.app_role, true, 'Verified identity JIT customer provisioning')
            ON CONFLICT (user_id, role) DO NOTHING
            """
        ),
        {"uid": str(user_uuid)},
    )
    await db.execute(
        text(
            """
            UPDATE public.users
            SET verified_methods = CASE
                  WHEN :vmethod = ANY(verified_methods) THEN verified_methods
                  ELSE array_append(verified_methods, :vmethod)
                END
            WHERE id = :uid
            """
        ),
        {"uid": str(user_uuid), "vmethod": verified_method},
    )
    return True


async def lookup_db_principal(
    db: AsyncSession,
    claims: dict[str, Any],
    *,
    settings: Settings | None = None,
) -> AuthenticatedPrincipal:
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

    query = text(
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
          ) AS authoritative_role,
          COALESCE(
            (
              SELECT ARRAY(
                SELECT ur2.role::text
                FROM public.user_roles ur2
                WHERE ur2.user_id = u.id AND ur2.is_active = true
                ORDER BY CASE ur2.role
                  WHEN 'admin' THEN 1
                  WHEN 'ops' THEN 2
                  WHEN 'advisor' THEN 3
                  WHEN 'customer' THEN 4
                END
              )
            ),
            ARRAY['customer']::text[]
          ) AS available_roles
        FROM public.users u
        WHERE u.id = :uid
        """
    )

    row = (await db.execute(query, {"uid": str(user_uuid)})).mappings().first()

    if row is None:
        provisioned = await _jit_provision_supabase_user(
            db, user_uuid=user_uuid, claims=claims, settings=settings
        )
        if provisioned:
            row = (await db.execute(query, {"uid": str(user_uuid)})).mappings().first()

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

    claim_email = str(claims.get("email") or "").strip().lower()
    claim_meta = claims.get("user_metadata")
    email_verified_ok = (
        claims.get("email_verified") is True
        or (isinstance(claim_meta, dict) and claim_meta.get("email_verified") is True)
    )
    resolved_email = row["email"]
    if (
        claim_email
        and email_verified_ok
        and str(row["email"] or "").strip().lower() != claim_email
    ):
        updated_email = (
            await db.execute(
                text(
                    """
                    UPDATE public.users
                    SET email = :email
                    WHERE id = :uid
                      AND NOT EXISTS (
                        SELECT 1 FROM public.users
                        WHERE lower(email) = lower(:email) AND id <> :uid
                      )
                    RETURNING email
                    """
                ),
                {"uid": str(user_uuid), "email": claim_email},
            )
        ).first()
        if updated_email is not None:
            resolved_email = updated_email[0]

    app_meta = claims.get("app_metadata")
    if isinstance(app_meta, dict) and str(app_meta.get("provider") or "").lower() == "google":
        await db.execute(
            text(
                """
                UPDATE public.users
                SET verified_methods = CASE
                      WHEN 'google_oauth' = ANY(verified_methods) THEN verified_methods
                      ELSE array_append(verified_methods, 'google_oauth')
                    END
                WHERE id = :uid
                """
            ),
            {"uid": str(user_uuid)},
        )

    raw_roles = row.get("available_roles") or [row["authoritative_role"]]
    available_roles = tuple(str(r) for r in raw_roles if r)
    if not available_roles:
        available_roles = (row["authoritative_role"],)

    return AuthenticatedPrincipal(
        user_id=user_uuid,
        role=row["authoritative_role"],
        account_status=acct_status,  # type: ignore[arg-type]
        email=resolved_email,
        jwt_subject=str(user_uuid),
        available_roles=available_roles,  # type: ignore[arg-type]
    )
