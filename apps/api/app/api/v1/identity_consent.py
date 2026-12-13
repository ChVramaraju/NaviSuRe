"""Identity, Auth Profile, DPDP Granular Consents, and Privacy Rights endpoints (`SEC-*`)."""

from __future__ import annotations

from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.deps import get_current_principal, get_rls_session
from app.core.security import AuthenticatedPrincipal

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
    return {
        "user_id": str(principal.user_id),
        "role": principal.role,
        "account_status": principal.account_status,
        "profile": dict(row) if row else None,
    }


@router.get("/auth/capabilities")
async def get_auth_capabilities(
    db: Annotated[AsyncSession, Depends(get_rls_session)],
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


def _supabase_auth_headers(settings: Settings, bearer: str | None = None) -> dict[str, str]:
    key = settings.supabase_anon_key or settings.supabase_service_role_key
    headers = {"apikey": key, "Content-Type": "application/json"}
    if bearer:
        headers["Authorization"] = f"Bearer {bearer}"
    return headers


@router.post("/auth/otp/send")
async def send_email_otp(
    payload: OtpSendRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Dispatch Supabase 6-digit email OTP with pre-consent signup gate."""
    if payload.flow == "signup" and not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit DPDP Terms and Privacy consent is required before creating an account.",
        )
    if not settings.supabase_url or not (
        settings.supabase_anon_key or settings.supabase_service_role_key
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth URL or API key not configured in backend.",
        )

    body: dict[str, object] = {
        "email": payload.email.strip().lower(),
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
        "flow": payload.flow,
        "otp_expiry_seconds": 600,
    }


@router.post("/auth/otp/verify")
async def verify_email_otp(
    payload: OtpVerifyRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Verify 6-digit email OTP code via Supabase GoTrue without minting client roles."""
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
    return {
        "verified": True,
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_in": data.get("expires_in"),
        "user": {
            "id": (data.get("user") or {}).get("id"),
            "email": (data.get("user") or {}).get("email"),
        },
    }


@router.post("/auth/login")
async def login_with_password(
    payload: PasswordLoginRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Authenticate email/password against Supabase GoTrue (authoritative role stays DB-owned)."""
    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=password",
            headers=_supabase_auth_headers(settings),
            json={"email": payload.email.strip().lower(), "password": payload.password},
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password credentials.",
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
    """Revoke active Supabase Auth session bearer token cleanly."""
    token = (
        authorization.removeprefix("Bearer ").strip()
        if authorization and authorization.startswith("Bearer ")
        else ""
    )
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token for logout."
        )
    async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
        resp = await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/logout",
            headers=_supabase_auth_headers(settings, bearer=token),
        )
    return {"logged_out": resp.status_code < 400, "provider_status": resp.status_code}


@router.post("/auth/recover")
async def request_password_recovery(
    payload: PasswordRecoveryRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Non-enumerating password recovery dispatch via Supabase Auth."""
    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        await client.post(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/recover",
            headers=_supabase_auth_headers(settings),
            json={
                "email": payload.email.strip().lower(),
                "redirect_to": payload.redirect_to,
            },
        )
    return {
        "accepted": True,
        "message": "If an account exists for that email address, recovery instructions have been queued.",
    }


@router.get("/auth/google/start")
async def start_google_oauth(
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Locked gate until owner completes Google Cloud 2SV/MFA & configures Supabase OAuth."""
    if not settings.google_oauth_client_id.strip():
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Google OAuth is locked pending Google Cloud 2SV/MFA setup and OAuth provider credentials.",
        )
    return {
        "authorize_url": f"{settings.supabase_url.rstrip('/')}/auth/v1/authorize?provider=google"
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
