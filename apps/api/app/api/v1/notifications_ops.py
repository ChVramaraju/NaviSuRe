"""Notifications & Role-Gated Admin/Ops Governance Endpoints (`OPS-*`)."""

from __future__ import annotations

import json
from datetime import time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.deps import (
    get_current_principal,
    get_rls_session,
    open_service_session,
    require_roles,
)
from app.core.security import AuthenticatedPrincipal
from app.services.comms_providers import (
    dispatch_resend_email,
    evaluate_external_channel_readiness,
)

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
                SELECT id, actor_role::text AS actor_role, actor_name, category,
                       action_label, target_resource_id, reason, created_at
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
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, 'admin'::public.app_role, :aname, 'catalog_publication',
              'Updated product publication_state to ' || :tstate,
              :pcode, :rat, true
            )
            """
        ),
        {
            "uid": str(admin.user_id),
            "aname": f"admin:{str(admin.user_id)[:8]}",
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


class AdvisorChecklistPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    checklist_reviewed: bool
    rationale: str = Field(..., min_length=15, max_length=500)


class AdvisorVerificationDecisionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["verified", "rejected", "suspended"]
    rationale: str = Field(..., min_length=15, max_length=500)


class UserRoleUpdatePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["customer", "advisor", "ops", "admin"]
    active: bool = True
    rationale: str = Field(..., min_length=15, max_length=500)


class TestEmailDispatchPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    to_email: str = Field(..., min_length=5, max_length=254)
    subject: str = Field(default="NaviSuRe Platform Operational Notification", min_length=3, max_length=160)
    body_text: str = Field(default="NaviSuRe transactional email provider check.", min_length=5, max_length=1000)


@router.post("/admin/advisors/{advisor_id}/ops-checklist")
async def update_advisor_ops_checklist(
    advisor_id: str,
    payload: AdvisorChecklistPayload,
    actor: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Ops or Admin checklist review toggle ONLY; cannot alter verification_stage."""
    row = (
        (
            await db.execute(
                text(
                    """
                UPDATE public.advisors
                SET checklist_reviewed = :chk
                WHERE id::text = :aid OR advisor_code = :aid
                RETURNING id, advisor_code, checklist_reviewed, verification_stage::text AS verification_stage
                """
                ),
                {"chk": payload.checklist_reviewed, "aid": advisor_id},
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Advisor not found")

    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, CAST(:arole AS public.app_role), :aname, 'advisor_verification',
              'Updated advisor ops checklist_reviewed=' || :chk_txt,
              :acode, :rat, true
            )
            """
        ),
        {
            "uid": str(actor.user_id),
            "arole": actor.role,
            "aname": f"{actor.role}:{str(actor.user_id)[:8]}",
            "chk_txt": str(payload.checklist_reviewed).lower(),
            "acode": str(row["advisor_code"]),
            "rat": payload.rationale,
        },
    )
    return dict(row)


@router.post("/admin/advisors/{advisor_id}/decision")
async def admin_decide_advisor_verification(
    advisor_id: str,
    payload: AdvisorVerificationDecisionPayload,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Admin-only governance decision: approve, reject, or suspend advisor with WORM audit."""
    kyc_status = {
        "verified": "verified",
        "rejected": "rejected",
        "suspended": "rejected",
    }[payload.decision]
    row = (
        (
            await db.execute(
                text(
                    """
                UPDATE public.advisors
                SET verification_stage = CAST(:stg AS public.advisor_verification_stage),
                    kyc_review_status = :kyc,
                    last_decision_reason = :rat,
                    verified_at = CASE WHEN :stg = 'verified' THEN now() ELSE verified_at END
                WHERE id::text = :aid OR advisor_code = :aid
                RETURNING id, advisor_code, user_id, verification_stage::text AS verification_stage,
                          kyc_review_status, verified_at
                """
                ),
                {"stg": payload.decision, "kyc": kyc_status, "rat": payload.rationale, "aid": advisor_id},
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Advisor not found")

    if row["user_id"] is not None:
        if payload.decision == "verified":
            await db.execute(
                text(
                    """
                    INSERT INTO public.user_roles (user_id, role, is_active, assigned_reason, assigned_by)
                    VALUES (:uid, 'advisor'::public.app_role, true, :rat, :admin_id)
                    ON CONFLICT (user_id, role) DO UPDATE
                      SET is_active = true, assigned_reason = EXCLUDED.assigned_reason, assigned_by = EXCLUDED.assigned_by
                    """
                ),
                {"uid": str(row["user_id"]), "rat": payload.rationale, "admin_id": str(admin.user_id)},
            )
        elif payload.decision in ("rejected", "suspended"):
            await db.execute(
                text(
                    "UPDATE public.user_roles SET is_active = false WHERE user_id = :uid AND role = 'advisor'::public.app_role"
                ),
                {"uid": str(row["user_id"])},
            )

    if payload.decision == "suspended":
        await db.execute(
            text(
                """
                UPDATE public.appointments
                SET conflict_state = 'advisor_suspended_reassignment'
                WHERE advisor_id = :aid AND status IN ('requested', 'confirmed', 'rescheduled')
                """
            ),
            {"aid": str(row["id"])},
        )

    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, 'admin'::public.app_role, :aname, 'advisor_verification',
              'Admin set advisor stage=' || :stg, :acode, :rat, true
            )
            """
        ),
        {
            "uid": str(admin.user_id),
            "aname": f"admin:{str(admin.user_id)[:8]}",
            "stg": payload.decision,
            "acode": str(row["advisor_code"]),
            "rat": payload.rationale,
        },
    )
    if row["user_id"] is not None:
        await db.execute(
            text(
                """
                INSERT INTO public.outbox_events (
                  idempotency_key, aggregate_type, aggregate_id, event_type,
                  channel, template_key, recipient_user_id, status, payload
                )
                VALUES (
                  :ikey, 'advisor', :aid, 'advisor.decision',
                  'in_app', 'advisor_verification_decision', :target_uid, 'pending',
                  CAST(:pjson AS jsonb)
                )
                ON CONFLICT (idempotency_key) DO NOTHING
                """
            ),
            {
                "ikey": f"adv-dec-{row['id']}-{payload.decision}",
                "aid": str(row["id"]),
                "target_uid": str(row["user_id"]),
                "pjson": json.dumps(
                    {"advisor_code": str(row["advisor_code"]), "decision": payload.decision}
                ),
            },
        )
    return dict(row)


@router.post("/admin/users/{user_id}/role")
async def admin_update_user_role(
    user_id: str,
    payload: UserRoleUpdatePayload,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
) -> dict[str, object]:
    """Admin-only RBAC management enforced by anti-self-demotion + PostgreSQL anti-self-lockout."""
    if str(admin.user_id) == str(user_id) and payload.role == "admin" and not payload.active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Anti-Self-Lockout Guard: active administrator cannot demote their own admin role.",
        )

    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, 'admin'::public.app_role, :aname, 'rbac_change',
              'Admin set role=' || :r || ' active=' || :act,
              :tuid, :rat, true
            )
            """
        ),
        {
            "uid": str(admin.user_id),
            "aname": f"admin:{str(admin.user_id)[:8]}",
            "r": payload.role,
            "act": str(payload.active).lower(),
            "tuid": user_id,
            "rat": payload.rationale,
        },
    )

    try:
        if payload.active:
            await db.execute(
                text(
                    """
                    INSERT INTO public.user_roles (user_id, role, is_active, assigned_reason, assigned_by)
                    VALUES (CAST(:uid AS uuid), CAST(:r AS public.app_role), true, :rat, :admin_id)
                    ON CONFLICT (user_id, role) DO UPDATE
                      SET is_active = true,
                          assigned_reason = EXCLUDED.assigned_reason,
                          assigned_by = EXCLUDED.assigned_by
                    """
                ),
                {
                    "uid": user_id,
                    "r": payload.role,
                    "rat": payload.rationale,
                    "admin_id": str(admin.user_id),
                },
            )
        else:
            res = await db.execute(
                text(
                    """
                    UPDATE public.user_roles
                    SET is_active = false,
                        assigned_reason = :rat,
                        assigned_by = :admin_id
                    WHERE user_id = CAST(:uid AS uuid) AND role = CAST(:r AS public.app_role)
                    RETURNING id
                    """
                ),
                {
                    "uid": user_id,
                    "r": payload.role,
                    "rat": payload.rationale,
                    "admin_id": str(admin.user_id),
                },
            )
            if res.first() is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="User role assignment not found"
                )
    except IntegrityError as exc:
        orig = exc.orig
        sqlstate = getattr(orig, "sqlstate", None) or getattr(
            getattr(orig, "__cause__", None), "sqlstate", None
        )
        if sqlstate == "23514":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Anti-Self-Lockout Guard: cannot deactivate or remove the final active admin.",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Role update rejected"
        ) from exc

    return {"user_id": user_id, "role": payload.role, "active": payload.active}


@router.get("/admin/communications/readiness")
async def get_admin_communications_readiness(
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, dict[str, object]]:
    """Return honest runtime readiness and blockers across email, SMS, WhatsApp, Google, Telephony."""
    return evaluate_external_channel_readiness(settings)


@router.post("/admin/communications/send-test-email")
async def admin_send_resend_email(
    payload: TestEmailDispatchPayload,
    _admin: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Dispatch real transactional email via Resend API when RESEND_API_KEY is configured."""
    res = await dispatch_resend_email(
        settings=settings,
        to_email=payload.to_email,
        subject=payload.subject,
        html_body=f"<p>{payload.body_text}</p>",
        text_body=payload.body_text,
    )
    if not res.delivered:
        code = (
            status.HTTP_423_LOCKED
            if res.status == "held_unprovisioned"
            else status.HTTP_502_BAD_GATEWAY
        )
        raise HTTPException(status_code=code, detail=res.reason)
    return {
        "delivered": res.delivered,
        "provider": res.provider,
        "external_id": res.external_id,
        "status": res.status,
    }


@router.post("/admin/privacy-requests/{request_id}/execute-deletion")
async def admin_execute_dpdp_deletion(
    request_id: str,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Execute requested DPDP erasure atomically (cancels bookings, revokes consents, scrubs PII)."""
    req = (
        (
            await db.execute(
                text(
                    "SELECT id, user_id, request_type, status FROM public.privacy_requests WHERE id::text = :rid"
                ),
                {"rid": request_id},
            )
        )
        .mappings()
        .first()
    )
    if req is None or req["request_type"] != "account_deletion":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Account deletion request not found."
        )
    if req["status"] != "requested":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Deletion request is already in status '{req['status']}'.",
        )
    async with open_service_session(settings) as svc_db:
        await svc_db.execute(
            text("SELECT public.execute_dpdp_account_deletion(CAST(:uid AS uuid), :rs);"),
            {"uid": str(req["user_id"]), "rs": "Admin fulfilled DPDP account erasure SLA cleanly."},
        )
    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs (
              actor_user_id, actor_role, actor_name, category, action_label,
              target_resource_id, reason, confirmation_verified
            )
            VALUES (
              :uid, 'admin'::public.app_role, :aname, 'privacy_request',
              'Admin executed DPDP account deletion request', :rid,
              'Executed requested DPDP erasure after verification SLA.', true
            )
            """
        ),
        {
            "uid": str(admin.user_id),
            "aname": f"admin:{str(admin.user_id)[:8]}",
            "rid": str(req["id"]),
        },
    )
    return {"request_id": str(req["id"]), "status": "completed"}
