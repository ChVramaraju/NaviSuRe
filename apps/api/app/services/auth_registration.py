"""Ephemeral Pre-Consent Registration Challenge & Consented Account Creation (`SEC-001`, `SEC-003`).

Ensures zero `auth.users` or `public.users` rows are created prior to:
1. Email ownership proof via 6-digit OTP verification, AND
2. Explicit Terms of Service & Privacy Policy consent acceptance.
"""

from __future__ import annotations

import contextlib
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

import httpx
import jwt
from fastapi import HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.rate_limit import _get_redis_client
from app.services.auth_emails import (
    send_auth_security_notification_email,
    send_registration_otp_email,
)
from app.services.comms_providers import dispatch_resend_email

_CHALLENGE_TTL_SECONDS = 600
_RESEND_COOLDOWN_SECONDS = 30
_MAX_ATTEMPTS = 5
_PROOF_TTL_SECONDS = 900
_LOCAL_CHALLENGES: dict[str, dict[str, Any]] = {}


class RegisterChallengeRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=320)
    preferred_locale: str = Field(default="en", min_length=2, max_length=5)


class RegisterVerifyRequest(BaseModel):
    email: str = Field(min_length=5, max_length=320)
    code: str = Field(min_length=6, max_length=6)


class RegisterCompleteRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=320)
    password: str = Field(min_length=8, max_length=128)
    preferred_locale: str = Field(default="en", min_length=2, max_length=5)
    verification_proof: str = Field(min_length=20, max_length=2048)
    consent_accepted: bool = False


def _signing_secret(settings: Settings) -> str:
    """Return dedicated verification-proof signing secret (never derived from SUPABASE_JWT_SECRET)."""
    vp_secret = settings.verification_proof_secret.strip()
    jwt_secret = settings.supabase_jwt_secret.strip()
    if settings.is_non_dev_env:
        if (
            not vp_secret
            or vp_secret == "navisure-dev-ephemeral-signing-key"
            or (jwt_secret and vp_secret == jwt_secret)
        ):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Dedicated verification-proof signing secret is not configured.",
            )
        return vp_secret
    return vp_secret or "navisure-dev-ephemeral-signing-key"


def _otp_digest(email: str, code: str, settings: Settings) -> str:
    msg = f"{email.strip().lower()}:{code.strip()}".encode()
    key = _signing_secret(settings).encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def _challenge_key(email: str) -> str:
    email_hash = hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()
    return f"navisure:reg_challenge:{email_hash}"


async def _load_challenge(email: str, settings: Settings) -> dict[str, Any] | None:
    key = _challenge_key(email)
    client = _get_redis_client(settings.redis_url)
    if client is not None:
        try:
            raw = await client.get(key)
            if raw:
                parsed = json.loads(raw)
                return parsed if isinstance(parsed, dict) else None
            return None
        except Exception:  # noqa: BLE001
            pass

    rec = _LOCAL_CHALLENGES.get(key)
    if rec and float(rec.get("expires_at", 0)) > time.time():
        return rec
    _LOCAL_CHALLENGES.pop(key, None)
    return None


async def _save_challenge(email: str, record: dict[str, Any], settings: Settings) -> None:
    key = _challenge_key(email)
    ttl = max(1, int(float(record["expires_at"]) - time.time()))
    client = _get_redis_client(settings.redis_url)
    if client is not None:
        try:
            await client.setex(key, ttl, json.dumps(record))
            return
        except Exception:  # noqa: BLE001
            pass
    _LOCAL_CHALLENGES[key] = record


async def _delete_challenge(email: str, settings: Settings) -> None:
    key = _challenge_key(email)
    _LOCAL_CHALLENGES.pop(key, None)
    client = _get_redis_client(settings.redis_url)
    if client is not None:
        with contextlib.suppress(Exception):
            await client.delete(key)


async def issue_registration_challenge(
    *,
    db: AsyncSession,
    settings: Settings,
    full_name: str,
    email: str,
) -> dict[str, object]:
    """Create ephemeral 6-digit challenge in Redis and dispatch email without creating any user row."""
    normalized_email = email.strip().lower()

    existing = (
        await db.execute(
            text("SELECT id FROM public.users WHERE lower(email) = lower(:email) LIMIT 1"),
            {"email": normalized_email},
        )
    ).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in or reset your password.",
        )

    prior = await _load_challenge(normalized_email, settings)
    now = time.time()
    if prior and float(prior.get("cooldown_until", 0)) > now:
        remaining = max(1, int(float(prior["cooldown_until"]) - now))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {remaining}s before requesting another verification code.",
        )

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    record = {
        "email": normalized_email,
        "otp_hash": _otp_digest(normalized_email, otp_code, settings),
        "attempts": 0,
        "expires_at": now + _CHALLENGE_TTL_SECONDS,
        "cooldown_until": now + _RESEND_COOLDOWN_SECONDS,
    }
    await _save_challenge(normalized_email, record, settings)

    delivery = await send_registration_otp_email(
        settings=settings,
        to_email=normalized_email,
        full_name=full_name,
        otp_code=otp_code,
        expires_minutes=_CHALLENGE_TTL_SECONDS // 60,
        dispatcher=dispatch_resend_email,
    )

    if not delivery.delivered:
        await _delete_challenge(normalized_email, settings)
        is_sandbox_rejection = "403" in delivery.reason and "resend" in delivery.reason.lower()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Email OTP delivery is restricted in Resend sandbox mode to verified owner addresses until a custom sender domain is verified."
                if is_sandbox_rejection
                else f"Email verification dispatch unavailable: {delivery.reason}"
            ),
        )

    return {
        "otp_dispatched": True,
        "delivery_channel": "email",
        "provider": delivery.provider,
        "cooldown_seconds": _RESEND_COOLDOWN_SECONDS,
        "expires_in_seconds": _CHALLENGE_TTL_SECONDS,
        "message": "6-digit verification code sent via Resend. No account created before consent.",
    }


async def verify_registration_challenge(
    *,
    settings: Settings,
    email: str,
    code: str,
) -> dict[str, object]:
    """Validate 6-digit code and return a short-lived signed verification proof."""
    normalized_email = email.strip().lower()
    clean_code = code.strip()
    if len(clean_code) != 6 or not clean_code.isdigit():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid 6-digit verification code.",
        )

    record = await _load_challenge(normalized_email, settings)
    if record is None or float(record.get("expires_at", 0)) <= time.time():
        await _delete_challenge(normalized_email, settings)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired or was not requested.",
        )

    attempts = int(record.get("attempts", 0)) + 1
    expected_hash = str(record.get("otp_hash", ""))
    actual_hash = _otp_digest(normalized_email, clean_code, settings)
    if not hmac.compare_digest(expected_hash, actual_hash):
        if attempts >= _MAX_ATTEMPTS:
            await _delete_challenge(normalized_email, settings)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many incorrect verification attempts. Request a new 6-digit code.",
            )
        record["attempts"] = attempts
        await _save_challenge(normalized_email, record, settings)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid 6-digit verification code.",
        )

    await _delete_challenge(normalized_email, settings)
    now_int = int(time.time())
    proof = jwt.encode(
        {
            "purpose": "navisure_registration_email_verified",
            "email": normalized_email,
            "iat": now_int,
            "exp": now_int + _PROOF_TTL_SECONDS,
        },
        _signing_secret(settings),
        algorithm="HS256",
    )
    return {
        "verified": True,
        "verification_proof": proof,
        "expires_in_seconds": _PROOF_TTL_SECONDS,
    }


async def complete_consented_registration(
    *,
    db: AsyncSession,
    settings: Settings,
    full_name: str,
    email: str,
    password: str,
    preferred_locale: str,
    verification_proof: str,
    consent_accepted: bool,
) -> dict[str, object]:
    """Create live Supabase & local PostgreSQL account strictly after proof + consent."""
    if not consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit Terms of Service and Privacy Policy consent is required before account creation.",
        )

    normalized_email = email.strip().lower()
    try:
        proof_claims = jwt.decode(
            verification_proof,
            _signing_secret(settings),
            algorithms=["HS256"],
        )
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email verification proof is invalid or expired. Please re-verify your code.",
        ) from exc

    if (
        proof_claims.get("purpose") != "navisure_registration_email_verified"
        or str(proof_claims.get("email") or "").lower() != normalized_email
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verification proof does not match registration email.",
        )

    if (
        not settings.supabase_url.strip()
        or "localhost" in settings.supabase_url
        or not settings.supabase_service_role_key.strip()
        or not settings.supabase_anon_key.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Live authentication service is not configured.",
        )

    supa_base = settings.supabase_url.rstrip("/")
    admin_headers = {
        "apikey": settings.supabase_service_role_key.strip(),
        "Authorization": f"Bearer {settings.supabase_service_role_key.strip()}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        create_resp = await client.post(
            f"{supa_base}/auth/v1/admin/users",
            headers=admin_headers,
            json={
                "email": normalized_email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": full_name.strip(),
                    "preferred_locale": preferred_locale,
                },
            },
        )
        if create_resp.status_code == 422 and "already" in create_resp.text.lower():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists. Sign in on /login instead.",
            )
        if create_resp.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Supabase user provisioning failed ({create_resp.status_code}).",
            )

        token_resp = await client.post(
            f"{supa_base}/auth/v1/token?grant_type=password",
            headers={
                "apikey": settings.supabase_anon_key.strip(),
                "Content-Type": "application/json",
            },
            json={"email": normalized_email, "password": password},
        )
        if token_resp.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Account created in Supabase, but automatic session issuance failed; sign in on /login.",
            )
        session_data = token_resp.json()

    created_user = create_resp.json()
    user_id = str(created_user.get("id") or session_data.get("user", {}).get("id") or "")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Supabase did not return a user ID.",
        )

    await db.execute(
        text(
            """
            INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
            VALUES (:uid, :email, CAST(:umeta AS jsonb), '{"provider":"email"}'::jsonb)
            ON CONFLICT (id) DO NOTHING
            """
        ),
        {
            "uid": user_id,
            "email": normalized_email,
            "umeta": json.dumps({"full_name": full_name.strip(), "preferred_locale": preferred_locale}),
        },
    )
    await db.execute(
        text(
            """
            UPDATE public.users
            SET verified_methods = ARRAY['email_password', 'email_otp']::text[],
                platform_privacy_acknowledged = true,
                platform_acknowledged_at = now()
            WHERE id = :uid
            """
        ),
        {"uid": user_id},
    )

    recorded_consents: list[str] = []
    for purpose in ("financial_analysis", "email_notifications"):
        tmpl = (
            await db.execute(
                text(
                    "SELECT version, capability_locked FROM public.consent_templates WHERE purpose = CAST(:p AS public.consent_purpose) AND is_active = true"
                ),
                {"p": purpose},
            )
        ).mappings().first()
        if tmpl and not tmpl["capability_locked"]:
            await db.execute(
                text(
                    """
                    INSERT INTO public.customer_consents (
                      user_id, purpose, template_version, granted, source_surface, granted_at, revoked_at
                    )
                    VALUES (
                      :uid, CAST(:p AS public.consent_purpose), :ver, true, 'register_step_consent', now(), NULL
                    )
                    ON CONFLICT (user_id, purpose) DO UPDATE
                      SET granted = true, template_version = EXCLUDED.template_version,
                          source_surface = EXCLUDED.source_surface, granted_at = now(), revoked_at = NULL
                    """
                ),
                {"uid": user_id, "p": purpose, "ver": tmpl["version"]},
            )
            await db.execute(
                text(
                    """
                    INSERT INTO public.customer_consent_events (
                      user_id, purpose, template_version, action, source_surface
                    )
                    VALUES (
                      :uid, CAST(:p AS public.consent_purpose), :ver, 'granted', 'register_step_consent'
                    )
                    """
                ),
                {"uid": user_id, "p": purpose, "ver": tmpl["version"]},
            )
            recorded_consents.append(purpose)

    with contextlib.suppress(Exception):
        await send_auth_security_notification_email(
            settings=settings,
            to_email=normalized_email,
            event_type="account_created",
            full_name=full_name,
        )

    return {
        "account_created": True,
        "access_token": session_data.get("access_token"),
        "refresh_token": session_data.get("refresh_token"),
        "token_type": session_data.get("token_type", "bearer"),
        "expires_in": session_data.get("expires_in"),
        "user": {
            "user_id": user_id,
            "email": normalized_email,
            "full_name": full_name.strip(),
            "role": "customer",
        },
        "consents_recorded": recorded_consents,
    }
