"""Notifications & Role-Gated Admin/Ops Governance Endpoints (`OPS-*`)."""

from __future__ import annotations

from datetime import time
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_principal, get_rls_session, require_roles
from app.core.security import AuthenticatedPrincipal

router = APIRouter(tags=["notifications-and-ops"])


class ProductPublishRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target_state: str = Field(
        ..., pattern="^(published_demo|published_live|unpublished|under_review)$"
    )
    rationale: str = Field(..., min_length=15, max_length=500)


class NotificationPreferencesUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    emailEnabled: bool = True
    inAppEnabled: bool = True
    smsFallbackEnabled: bool = False
    whatsappEnabled: bool = False
    quietHoursStart: str = Field(default="22:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    quietHoursEnd: str = Field(default="08:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    maxPerWeek: int = Field(default=7, ge=0, le=21)
    optedOutAll: bool = False


@router.get("/notifications")
async def list_my_notifications(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, category, title, summary, is_read, deep_link_href,
                       deep_link_label, is_critical_security_or_consent,
                       data_origin::text AS data_origin, created_at
                FROM public.notifications
                ORDER BY created_at DESC
                LIMIT 50
                """
                )
            )
        )
        .mappings()
        .all()
    )
    prefs = (
        (
            await db.execute(
                text(
                    """
                SELECT email_enabled, in_app_enabled, sms_fallback_enabled,
                       whatsapp_enabled, whatsapp_provider_supported,
                       to_char(quiet_hours_start, 'HH24:MI') AS quiet_hours_start,
                       to_char(quiet_hours_end, 'HH24:MI') AS quiet_hours_end,
                       max_per_week, opted_out_all
                FROM public.notification_preferences
                WHERE user_id = :uid
                """
                ),
                {"uid": str(principal.user_id)},
            )
        )
        .mappings()
        .first()
    )
    pref_dict = (
        dict(prefs)
        if prefs
        else {
            "email_enabled": True,
            "in_app_enabled": True,
            "sms_fallback_enabled": False,
            "whatsapp_enabled": False,
            "whatsapp_provider_supported": False,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "08:00",
            "max_per_week": 7,
            "opted_out_all": False,
        }
    )
    return {
        "items": [dict(r) for r in rows],
        "preferences": pref_dict,
        "dataOrigin": "live_verified",
    }


@router.put("/notifications/preferences")
async def save_notification_preferences(
    payload: NotificationPreferencesUpdate,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    cfg = (
        (
            await db.execute(
                text(
                    "SELECT whatsapp_otp_and_alerts_locked FROM public.global_platform_config WHERE config_key = 'default'"
                )
            )
        )
        .mappings()
        .first()
    )
    wa_allowed = not (cfg is None or cfg["whatsapp_otp_and_alerts_locked"])
    effective_wa = payload.whatsappEnabled and wa_allowed

    await db.execute(
        text(
            """
            INSERT INTO public.notification_preferences (
              user_id, email_enabled, in_app_enabled, sms_fallback_enabled,
              whatsapp_enabled, whatsapp_provider_supported, quiet_hours_start,
              quiet_hours_end, max_per_week, opted_out_all
            )
            VALUES (
              :uid, :em, :inapp, :sms, :wa, :wa_sup,
              CAST(:qs AS time), CAST(:qe AS time), :maxw, :optout
            )
            ON CONFLICT (user_id) DO UPDATE
              SET email_enabled = EXCLUDED.email_enabled,
                  in_app_enabled = EXCLUDED.in_app_enabled,
                  sms_fallback_enabled = EXCLUDED.sms_fallback_enabled,
                  whatsapp_enabled = EXCLUDED.whatsapp_enabled,
                  quiet_hours_start = EXCLUDED.quiet_hours_start,
                  quiet_hours_end = EXCLUDED.quiet_hours_end,
                  max_per_week = EXCLUDED.max_per_week,
                  opted_out_all = EXCLUDED.opted_out_all
            """
        ),
        {
            "uid": str(principal.user_id),
            "em": payload.emailEnabled,
            "inapp": payload.inAppEnabled,
            "sms": payload.smsFallbackEnabled,
            "wa": effective_wa,
            "wa_sup": wa_allowed,
            "qs": time.fromisoformat(payload.quietHoursStart),
            "qe": time.fromisoformat(payload.quietHoursEnd),
            "maxw": payload.maxPerWeek,
            "optout": payload.optedOutAll,
        },
    )
    return {"status": "saved_live", "whatsappEnabled": effective_wa}


@router.get("/admin/customers/scrubbed")
async def list_scrubbed_customers_for_ops(
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    """Admin/Ops ONLY: returns PII-scrubbed customer directory without financial/PolicyLens leakage."""
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT customer_id, masked_alias, city_band, onboarding_status,
                       completion_percent, granted_consent_count, has_calculation_run,
                       has_booked_appointment, is_synthetic_fixture
                FROM public.admin_customer_scrubbed_summaries
                ORDER BY customer_id
                LIMIT 50
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.get("/admin/audit-logs")
async def list_admin_audit_logs(
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, event_code, actor_role::text AS actor_role, category,
                       action_summary, target_entity, rationale, data_origin::text AS data_origin,
                       created_at
                FROM public.audit_logs
                ORDER BY created_at DESC
                LIMIT 100
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


@router.post("/admin/products/{product_code}/publish")
async def update_product_publication_state(
    product_code: str,
    payload: ProductPublishRequest,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Admin-only catalog lifecycle update backed by DB provenance trigger & WORM audit log."""
    try:
        row = (
            (
                await db.execute(
                    text(
                        """
                    UPDATE public.insurance_products
                    SET publication_state = CAST(:tstate AS public.publication_state)
                    WHERE product_code = :pcode
                    RETURNING id, product_code, publication_state::text AS publication_state
                    """
                    ),
                    {"tstate": payload.target_state, "pcode": product_code},
                )
            )
            .mappings()
            .first()
        )
    except IntegrityError as exc:
        orig = exc.orig
        sqlstate = getattr(orig, "sqlstate", None) or getattr(
            getattr(orig, "__cause__", None), "sqlstate", None
        )
        if sqlstate == "23514":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=str(orig).splitlines()[0],
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Publication update blocked"
        ) from exc

    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              event_code, actor_user_id, actor_role, category, action_summary,
              target_entity, rationale, confirmation_verified, data_origin
            )
            VALUES (
              'pub-' || encode(gen_random_bytes(5), 'hex'),
              :uid, 'admin'::public.app_role, 'catalog_publication',
              'Updated product publication_state to ' || :tstate,
              :pcode, :rat, true, 'live_verified'
            )
            """
        ),
        {
            "uid": str(admin.user_id),
            "tstate": payload.target_state,
            "pcode": product_code,
            "rat": payload.rationale,
        },
    )
    return dict(row)


@router.get("/admin/models")
async def list_model_registry(
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, model_id, short_name, purpose, fine_tuning_priority,
                       license_name, revision_pin, dataset_provenance_status,
                       status::text AS status, rollback_gate_ready, notes
                FROM public.model_registry_entries
                ORDER BY model_id
                """
                )
            )
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]
