"""Identity, Auth Profile, DPDP Granular Consents, and Privacy Rights endpoints (`SEC-*`)."""

from __future__ import annotations

import contextlib
import hashlib
import json
import secrets
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import open_service_session
from app.core.deps import get_current_principal, get_public_session, get_rls_session
from app.core.rate_limit import _check_rate_limit, revoke_bearer_token
from app.core.security import AuthenticatedPrincipal
from app.services.auth_emails import (
    send_auth_security_notification_email,
    send_login_otp_email,
    send_password_recovery_email,
)

router = APIRouter(tags=["identity-and-consent"])

ConsentPurpose = Literal[
    "financial_analysis",
    "ai_advisory",
    "insurance_suitability_matching",
    "policy_document_intelligence",
    "voice_calling",
    "email_notifications",
    "sms_notifications",
    "whatsapp_notifications",
]


class ConsentUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    granted: bool
    source_surface: str = Field(default="settings_privacy", min_length=2, max_length=64)


class PrivacyRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_type: Literal["data_export", "dpdp_export", "account_deletion"]
    reason: str = Field(default="", max_length=500)


class OtpSendRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=5, max_length=254)
    flow: Literal["signup", "login"] = "login"
    consent_accepted: bool = False
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_locale: Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] = "en"


class OtpVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=5, max_length=254)
    token: str = Field(..., pattern=r"^\d{6}$")
    verify_type: Literal["email", "signup", "recovery"] = "email"


class PasswordLoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)


class PasswordRecoveryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=5, max_length=254)
    redirect_to: str = Field(default="http://localhost:3000/reset-password", max_length=300)


class TokenRefreshRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    refresh_token: str = Field(..., min_length=8, max_length=2048)


class PasswordResetCompleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_password: str = Field(..., min_length=8, max_length=128)


def _resolve_default_redirect_for_role(role: str) -> str:
    if role in ("admin", "ops"):
        return "/admin"
    if role == "advisor":
        return "/advisor/dashboard"
    return "/dashboard"


async def _resolve_user_roles_by_uid(settings: Settings, uid: str) -> tuple[str, list[str]]:
    roles: list[str] = []
    with contextlib.suppress(Exception):
        async with open_service_session(settings) as svc_db:
            rows = (
                await svc_db.execute(
                    text(
                        """
                        SELECT ur.role::text AS role
                        FROM public.user_roles ur
                        WHERE ur.user_id = CAST(:uid AS uuid) AND ur.is_active = true
                        ORDER BY CASE ur.role
                          WHEN 'admin' THEN 1
                          WHEN 'ops' THEN 2
                          WHEN 'advisor' THEN 3
                          WHEN 'customer' THEN 4
                        END
                        """
                    ),
                    {"uid": str(uid)},
                )
            ).mappings().all()
            roles = [str(r["role"]) for r in rows if r.get("role")]
    if not roles:
        return "customer", ["customer"]
    return roles[0], roles


@router.get("/auth/me")
async def get_auth_me(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    row = (
        (
            await db.execute(
                text(
                    """
                SELECT id, email, full_name, preferred_locale::text AS preferred_locale,
                       theme_preference::text AS theme_preference, city_band,
                       verified_methods, platform_privacy_acknowledged,
                       account_status::text AS account_status, data_origin::text AS data_origin
                FROM public.users
                WHERE id = :uid
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    prof_row = (
        (
            await db.execute(
                text(
                    """
                SELECT completion_percent
                FROM public.customer_profiles
                WHERE user_id = :uid
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    adv_row = None
    if "advisor" in principal.available_roles or principal.role == "advisor":
        adv_row = (
            (
                await db.execute(
                    text(
                        """
                    SELECT verification_stage::text AS verification_stage
                    FROM public.advisors
                    WHERE user_id = :uid
                    """
                    ),
                    {"uid": str(principal.user_id)},
                )
            )
            .mappings()
            .first()
        )
    available_roles = list(principal.available_roles) if principal.available_roles else [principal.role]
    return {
        "user_id": str(principal.user_id),
        "email": row["email"] if row else principal.email,
        "full_name": row["full_name"] if row else None,
        "role": principal.role,
        "available_roles": available_roles,
        "default_redirect": _resolve_default_redirect_for_role(principal.role),
        "advisor_verification_stage": adv_row["verification_stage"] if adv_row else None,
        "account_status": principal.account_status,
        "city_band": row["city_band"] if row else None,
        "preferred_locale": row["preferred_locale"] if row else "en",
        "verified_methods": list(row["verified_methods"]) if row and row["verified_methods"] else [],
        "platform_privacy_acknowledged": bool(row["platform_privacy_acknowledged"]) if row else False,
        "has_customer_profile": prof_row is not None,
        "onboarding_completion_percent": int(prof_row["completion_percent"]) if prof_row is not None else None,
        "profile": dict(row) if row else None,
    }


@router.get("/auth/capabilities")
async def get_auth_capabilities(
    db: Annotated[AsyncSession, Depends(get_public_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    cfg = (
        (
            await db.execute(
                text(
                    "SELECT voice_calling_locked, whatsapp_otp_and_alerts_locked, ml_ranking_bypass_disabled FROM public.global_platform_config WHERE config_key = 'default'"
                )
            )
        )
        .mappings()
        .first()
    )
    return {
        "email_password": True,
        "email_otp": True,
        "resend_email": bool(settings.resend_api_key.strip()),
        "google_oauth": bool(settings.google_oauth_client_id.strip()),
        "google_calendar": bool(settings.google_calendar_enabled),
        "mobile_otp": bool(settings.sms_provider_enabled),
        "whatsapp_otp": bool(
            settings.whatsapp_provider_enabled
            and not (cfg is None or cfg["whatsapp_otp_and_alerts_locked"])
        ),
        "voice_calling_enabled": bool(
            settings.telephony_provider_enabled
            and not (cfg is None or cfg["voice_calling_locked"])
        ),
    }


def _require_supabase_configured(settings: Settings) -> None:
    if not settings.supabase_url.strip() or not (
        settings.supabase_anon_key.strip() or settings.supabase_service_role_key.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth URL or API key not configured in backend.",
        )


def _supabase_auth_headers(settings: Settings, bearer: str | None = None) -> dict[str, str]:
    key = settings.supabase_anon_key or settings.supabase_service_role_key
    headers = {"apikey": key, "Content-Type": "application/json"}
    if bearer:
        headers["Authorization"] = f"Bearer {bearer}"
    return headers


def _supabase_admin_headers(settings: Settings) -> dict[str, str]:
    srk = settings.supabase_service_role_key.strip()
    return {
        "apikey": srk,
        "Authorization": f"Bearer {srk}",
        "Content-Type": "application/json",
    }


def _can_use_admin_resend(settings: Settings) -> bool:
    supa = settings.supabase_url.strip().rstrip("/")
    return bool(
        supa
        and "localhost" not in supa
        and "127.0.0.1" not in supa
        and settings.supabase_service_role_key.strip()
        and settings.resend_api_key.strip()
    )


async def _enforce_email_rate_limit(settings: Settings, scope: str, email: str) -> None:
    email_hash = hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()
    retry_cool = await _check_rate_limit(
        f"navisure:rl:{scope}_cool:{email_hash}", limit=1, window_seconds=30, settings=settings
    )
    if retry_cool is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {retry_cool}s before requesting another code.",
            headers={"Retry-After": str(retry_cool)},
        )
    retry_quota = await _check_rate_limit(
        f"navisure:rl:{scope}_quota:{email_hash}", limit=5, window_seconds=900, settings=settings
    )
    if retry_quota is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many email requests for this address. Please wait before trying again.",
            headers={"Retry-After": str(retry_quota)},
        )


@router.post("/auth/otp/send")
async def send_email_otp(
    payload: OtpSendRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Dispatch Supabase 6-digit email OTP with pre-consent gate, cooldown & branded Resend delivery."""
    if payload.flow == "signup" and not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit DPDP Terms and Privacy consent is required before creating an account.",
        )
    _require_supabase_configured(settings)
    normalized_email = payload.email.strip().lower()
    await _enforce_email_rate_limit(settings, "otp_send", normalized_email)

    if payload.flow == "login":
        acct_status: str | None = None
        with contextlib.suppress(Exception):
            async with open_service_session(settings) as svc_db:
                status_row = (
                    await svc_db.execute(
                        text(
                            "SELECT account_status::text AS acct_status FROM public.users WHERE lower(email) = lower(:email) LIMIT 1"
                        ),
                        {"email": normalized_email},
                    )
                ).mappings().first()
                if status_row:
                    acct_status = str(status_row["acct_status"])
        if acct_status in ("suspended", "deactivated", "deletion_requested"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Account is {acct_status} and cannot sign in.",
            )

    if payload.flow == "login" and _can_use_admin_resend(settings):
        supa = settings.supabase_url.strip().rstrip("/")
        async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
            link_resp = await client.post(
                f"{supa}/auth/v1/admin/generate_link",
                headers=_supabase_admin_headers(settings),
                json={"type": "magiclink", "email": normalized_email},
            )
        if link_resp.status_code in (400, 404, 422) and "not found" in link_resp.text.lower():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No registered NaviSuRe account found for this email. Complete registration first.",
            )
        if link_resp.status_code == 200:
            props = link_resp.json().get("properties") or link_resp.json()
            otp_code = str(props.get("email_otp") or "")
            action_link = str(props.get("action_link") or "") or None
            if len(otp_code) == 6 and otp_code.isdigit():
                delivery = await send_login_otp_email(
                    settings=settings,
                    to_email=normalized_email,
                    otp_code=otp_code,
                    action_link=action_link,
                    expires_minutes=10,
                )
                if not delivery.delivered:
                    is_sandbox = "403" in delivery.reason and "resend" in delivery.reason.lower()
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                        detail=(
                            "Resend sandbox restricts email delivery to verified owner addresses until a custom sender domain is verified."
                            if is_sandbox
                            else f"Email OTP dispatch failed: {delivery.reason}"
                        ),
                    )
                return {
                    "status": "otp_dispatched",
                    "channel": "email",
                    "provider": delivery.provider,
                    "flow": payload.flow,
                    "cooldown_seconds": 30,
                    "otp_expiry_seconds": 600,
                }

    body: dict[str, object] = {
        "email": normalized_email,
        "create_user": payload.flow == "signup",
    }
    if payload.flow == "signup":
        body["data"] = {
            "full_name": payload.full_name or payload.email.split("@")[0],
            "preferred_locale": payload.preferred_locale,
        }

    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/otp",
            headers=_supabase_auth_headers(settings),
            json=body,
        )
    if resp.status_code == 429:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Email OTP cooldown active. Please wait before requesting a resend.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not dispatch email OTP request.",
        )
    return {
        "status": "otp_dispatched",
        "channel": "email",
        "provider": "supabase_mailer",
        "flow": payload.flow,
        "cooldown_seconds": 30,
        "otp_expiry_seconds": 600,
    }


@router.post("/auth/otp/resend")
async def resend_email_otp(
    payload: OtpSendRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Explicit OTP resend endpoint respecting pre-consent signup gate and cooldown."""
    return await send_email_otp(payload, settings)


@router.post("/auth/otp/verify")
async def verify_email_otp(
    payload: OtpVerifyRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Verify 6-digit email OTP code via Supabase GoTrue without minting client roles."""
    _require_supabase_configured(settings)
    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/verify",
            headers=_supabase_auth_headers(settings),
            json={
                "email": payload.email.strip().lower(),
                "token": payload.token,
                "type": payload.verify_type,
            },
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired 6-digit verification code.",
        )
    data = resp.json()
    user_obj = data.get("user") if isinstance(data.get("user"), dict) else {}
    uid = user_obj.get("id")
    role, available_roles = await _resolve_user_roles_by_uid(settings, str(uid)) if uid else ("customer", ["customer"])
    return {
        "verified": True,
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_in": data.get("expires_in"),
        "role": role,
        "available_roles": available_roles,
        "default_redirect": _resolve_default_redirect_for_role(role),
        "user": {
            "id": uid,
            "email": user_obj.get("email"),
        },
    }


@router.post("/auth/login")
async def login_with_password(
    payload: PasswordLoginRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Authenticate email/password against Supabase GoTrue and enforce server account status."""
    _require_supabase_configured(settings)
    normalized_email = payload.email.strip().lower()
    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=password",
            headers=_supabase_auth_headers(settings),
            json={"email": normalized_email, "password": payload.password},
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password credentials.",
        )
    data = resp.json()
    user_obj = data.get("user") if isinstance(data.get("user"), dict) else {}
    uid = user_obj.get("id")
    role = "customer"
    available_roles = ["customer"]
    if uid:
        acct_status: str | None = None
        try:
            async with open_service_session(settings) as svc_db:
                row = (
                    await svc_db.execute(
                        text("SELECT account_status::text AS acct_status FROM public.users WHERE id = CAST(:uid AS uuid)"),
                        {"uid": str(uid)},
                    )
                ).mappings().first()
                if row:
                    acct_status = str(row["acct_status"])
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to verify account status. Please retry shortly.",
            ) from exc
        if acct_status in ("suspended", "deactivated", "deletion_requested"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Account is {acct_status} and cannot sign in.",
            )
        role, available_roles = await _resolve_user_roles_by_uid(settings, str(uid))
    return {
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_in": data.get("expires_in"),
        "token_type": data.get("token_type", "bearer"),
        "role": role,
        "available_roles": available_roles,
        "default_redirect": _resolve_default_redirect_for_role(role),
    }


@router.post("/auth/refresh")
async def refresh_auth_session(
    payload: TokenRefreshRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Exchange a valid Supabase refresh token for fresh access & refresh tokens."""
    _require_supabase_configured(settings)
    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=refresh_token",
            headers=_supabase_auth_headers(settings),
            json={"refresh_token": payload.refresh_token},
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token.",
        )
    data = resp.json()
    return {
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_in": data.get("expires_in"),
        "token_type": data.get("token_type", "bearer"),
    }


@router.post("/auth/logout")
async def logout_session(
    authorization: Annotated[str | None, Header()] = None,
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, object]:
    """Revoke active Supabase Auth session bearer token locally and upstream."""
    token = (
        authorization.removeprefix("Bearer ").strip()
        if authorization and authorization.startswith("Bearer ")
        else ""
    )
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token for logout."
        )
    await revoke_bearer_token(token, settings)
    provider_status = 204
    if settings.supabase_url.strip() and (
        settings.supabase_anon_key.strip() or settings.supabase_service_role_key.strip()
    ):
        async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
            resp = await client.post(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/logout",
                headers=_supabase_auth_headers(settings, bearer=token),
            )
            provider_status = resp.status_code
    return {"logged_out": True, "revoked_locally": True, "provider_status": provider_status}


@router.post("/auth/recover")
async def request_password_recovery(
    payload: PasswordRecoveryRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Non-enumerating password recovery dispatch via Resend or Supabase Auth with origin & rate checks."""
    _require_supabase_configured(settings)
    allowed = tuple(o.rstrip("/") for o in settings.cors_origin_list)
    if allowed and not any(
        payload.redirect_to.startswith(f"{origin}/") or payload.redirect_to == origin
        for origin in allowed
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="redirect_to must belong to an authorized frontend origin.",
        )

    normalized_email = payload.email.strip().lower()
    await _enforce_email_rate_limit(settings, "recover", normalized_email)

    if _can_use_admin_resend(settings):
        supa = settings.supabase_url.strip().rstrip("/")
        async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
            link_resp = await client.post(
                f"{supa}/auth/v1/admin/generate_link",
                headers=_supabase_admin_headers(settings),
                json={
                    "type": "recovery",
                    "email": normalized_email,
                    "options": {"redirect_to": payload.redirect_to},
                },
            )
        if link_resp.status_code == 200:
            props = link_resp.json().get("properties") or link_resp.json()
            action_link = str(props.get("action_link") or "")
            otp_code = str(props.get("email_otp") or "") or None
            if action_link:
                delivery = await send_password_recovery_email(
                    settings=settings,
                    to_email=normalized_email,
                    action_link=action_link,
                    otp_code=otp_code,
                )
                if delivery.delivered:
                    return {
                        "accepted": True,
                        "provider": delivery.provider,
                        "message": "If an account exists for that email address, recovery instructions have been queued.",
                    }
        elif link_resp.status_code in (400, 404, 422):
            return {
                "accepted": True,
                "message": "If an account exists for that email address, recovery instructions have been queued.",
            }

    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/recover",
            headers=_supabase_auth_headers(settings),
            json={
                "email": normalized_email,
                "redirect_to": payload.redirect_to,
            },
        )
    if resp.status_code == 429:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Recovery cooldown active. Please wait before retrying.",
        )
    return {
        "accepted": True,
        "message": "If an account exists for that email address, recovery instructions have been queued.",
    }


@router.post("/auth/reset-password")
async def complete_password_reset(
    payload: PasswordResetCompleteRequest,
    authorization: Annotated[str | None, Header()] = None,
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, object]:
    """Update password using an authenticated recovery/session token, revoke it, and notify user."""
    _require_supabase_configured(settings)
    token = (
        authorization.removeprefix("Bearer ").strip()
        if authorization and authorization.startswith("Bearer ")
        else ""
    )
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Valid recovery or session bearer token is required.",
        )
    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.put(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
            headers=_supabase_auth_headers(settings, bearer=token),
            json={"password": payload.new_password},
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not update password; recovery session may have expired.",
        )

    await revoke_bearer_token(token, settings)
    user_data = resp.json() if resp.content else {}
    target_email = str(user_data.get("email") or "").strip() if isinstance(user_data, dict) else ""
    raw_meta = user_data.get("user_metadata") if isinstance(user_data, dict) else None
    meta = raw_meta if isinstance(raw_meta, dict) else {}
    full_name = str(meta.get("full_name") or "").strip() or None
    if target_email and settings.resend_api_key.strip():
        with contextlib.suppress(Exception):
            await send_auth_security_notification_email(
                settings=settings,
                to_email=target_email,
                event_type="password_changed",
                full_name=full_name,
            )

    return {"password_updated": True, "session_revoked": True}


@router.post("/auth/register/challenge")
async def request_registration_challenge(
    payload: dict[str, object],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Dispatch ephemeral 6-digit pre-consent email OTP challenge via Resend (no user created)."""
    from app.services.auth_registration import (
        RegisterChallengeRequest,
        issue_registration_challenge,
    )

    req = RegisterChallengeRequest.model_validate(payload)
    async with open_service_session(settings) as svc_db:
        return await issue_registration_challenge(
            db=svc_db,
            settings=settings,
            full_name=req.full_name,
            email=req.email,
        )


@router.post("/auth/register/verify")
async def verify_registration_challenge_code(
    payload: dict[str, object],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Verify pre-consent 6-digit OTP and issue signed short-lived email verification proof."""
    from app.services.auth_registration import (
        RegisterVerifyRequest,
        verify_registration_challenge,
    )

    req = RegisterVerifyRequest.model_validate(payload)
    return await verify_registration_challenge(
        settings=settings,
        email=req.email,
        code=req.code,
    )


@router.post("/auth/register/complete", status_code=status.HTTP_201_CREATED)
async def complete_consented_registration_route(
    payload: dict[str, object],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Create confirmed Supabase + PostgreSQL customer account strictly after proof + consent."""
    from app.services.auth_registration import (
        RegisterCompleteRequest,
        complete_consented_registration,
    )

    req = RegisterCompleteRequest.model_validate(payload)
    async with open_service_session(settings) as svc_db:
        return await complete_consented_registration(
            db=svc_db,
            settings=settings,
            full_name=req.full_name,
            email=req.email,
            password=req.password,
            preferred_locale=req.preferred_locale,
            verification_proof=req.verification_proof,
            consent_accepted=req.consent_accepted,
        )


@router.get("/auth/google/start")
async def start_google_oauth(
    settings: Annotated[Settings, Depends(get_settings)],
    redirect_to: str = "",
) -> dict[str, object]:
    """Return Supabase Google OAuth start URL when client ID is provisioned; 423 if locked."""
    if not settings.google_oauth_client_id.strip():
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Google OAuth is locked until OAuth provider credentials are configured.",
        )
    auth_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/authorize?provider=google"
    if redirect_to.strip():
        from urllib.parse import quote, urlparse

        parsed = urlparse(redirect_to.strip())
        origin = f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme and parsed.netloc else ""
        if origin not in settings.cors_origin_list:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="redirect_to origin is not in allowed CORS origins.",
            )
        auth_url = f"{auth_url}&redirect_to={quote(redirect_to.strip(), safe='')}"
    return {
        "authorize_url": auth_url
    }


@router.get("/consents")
async def list_my_consents(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  ct.purpose::text AS purpose,
                  ct.version AS template_version,
                  ct.required_explicit_grant,
                  ct.capability_locked,
                  ct.capability_lock_reason,
                  ct.dpdp_summary,
                  COALESCE(cc.granted, false) AS granted,
                  cc.source_surface,
                  cc.granted_at,
                  cc.revoked_at,
                  cc.updated_at
                FROM public.consent_templates ct
                LEFT JOIN public.customer_consents cc
                  ON cc.purpose = ct.purpose AND cc.user_id = :uid
                WHERE ct.is_active = true
                ORDER BY ct.purpose::text
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.put("/consents/{purpose}")
async def update_my_consent(
    purpose: ConsentPurpose,
    payload: ConsentUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    tmpl = (
        (
            await db.execute(
                text(
                    "SELECT version, capability_locked, capability_lock_reason FROM public.consent_templates WHERE purpose = CAST(:p AS public.consent_purpose)"
                ),
                {"p": purpose},
            )
        )
        .mappings()
        .first()
    )
    if tmpl is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Consent purpose not found"
        )
    if payload.granted and tmpl["capability_locked"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=tmpl["capability_lock_reason"]
            or f"Consent '{purpose}' is locked until provider readiness is verified.",
        )

    await db.execute(
        text(
            """
            INSERT INTO public.customer_consents (
              user_id, purpose, template_version, granted, source_surface,
              granted_at, revoked_at
            )
            VALUES (
              :uid,
              CAST(:p AS public.consent_purpose),
              :ver,
              :granted,
              :surf,
              CASE WHEN :granted THEN now() ELSE NULL END,
              CASE WHEN :granted THEN NULL ELSE now() END
            )
            ON CONFLICT (user_id, purpose) DO UPDATE
              SET template_version = EXCLUDED.template_version,
                  granted = EXCLUDED.granted,
                  source_surface = EXCLUDED.source_surface,
                  granted_at = CASE WHEN EXCLUDED.granted THEN now() ELSE customer_consents.granted_at END,
                  revoked_at = CASE WHEN EXCLUDED.granted THEN NULL ELSE now() END
            """
        ),
        {
            "uid": str(principal.user_id),
            "p": purpose,
            "ver": tmpl["version"],
            "granted": payload.granted,
            "surf": payload.source_surface,
        },
    )

    await db.execute(
        text(
            """
            INSERT INTO public.customer_consent_events (user_id, purpose, template_version, action, source_surface)
            VALUES (:uid, CAST(:p AS public.consent_purpose), :ver, :act, :surf)
            """
        ),
        {
            "uid": str(principal.user_id),
            "p": purpose,
            "ver": tmpl["version"],
            "act": "granted" if payload.granted else "revoked",
            "surf": payload.source_surface,
        },
    )

    if not payload.granted:
        async with open_service_session(settings) as svc_db:
            await svc_db.execute(
                text(
                    """
                    INSERT INTO public.outbox_events (
                      idempotency_key, aggregate_type, aggregate_id, event_type,
                      channel, template_key, recipient_user_id, status, payload
                    )
                    VALUES (
                      :ikey, 'consent', :uid, 'consent.revoked',
                      'in_app', 'dpdp_consent_revoked', :uid, 'pending',
                      CAST(:pjson AS jsonb)
                    )
                    ON CONFLICT (idempotency_key) DO NOTHING
                    """
                ),
                {
                    "ikey": f"consent-rev-{principal.user_id}-{purpose}-{secrets.token_hex(4)}",
                    "uid": str(principal.user_id),
                    "pjson": json.dumps({"purpose": purpose, "surface": payload.source_surface}),
                },
            )

    return {
        "purpose": purpose,
        "granted": payload.granted,
        "template_version": tmpl["version"],
    }


@router.get("/privacy-requests")
async def list_privacy_requests(
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    "SELECT id, id::text AS request_code, request_type, status, notes AS reason, notes, created_at FROM public.privacy_requests ORDER BY created_at DESC"
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.post("/privacy-requests", status_code=status.HTTP_201_CREATED)
async def create_privacy_request(
    payload: PrivacyRequestCreate,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    db_rtype = "dpdp_export" if payload.request_type == "data_export" else payload.request_type
    row = (
        (
            await db.execute(
                text(
                    """
                INSERT INTO public.privacy_requests (user_id, request_type, status, notes)
                VALUES (:uid, :rtype, 'requested', :notes)
                RETURNING id, id::text AS request_code, request_type, status, notes AS reason, notes, created_at
                """
                ),
                {
                    "uid": str(principal.user_id),
                    "rtype": db_rtype,
                    "notes": payload.reason,
                },
            )
        )
        .mappings()
        .one()
    )
    return dict(row)
