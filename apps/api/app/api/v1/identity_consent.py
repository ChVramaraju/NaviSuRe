"""Identity, Auth Profile, DPDP Granular Consents, and Privacy Rights endpoints (`SEC-*`)."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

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
        "google_oauth": False,
        "mobile_otp": False,
        "whatsapp_otp": not (cfg is None or cfg["whatsapp_otp_and_alerts_locked"]),
        "voice_calling_enabled": not (cfg is None or cfg["voice_calling_locked"]),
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
