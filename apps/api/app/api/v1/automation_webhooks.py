"""n8n Webhook Ingestion, HMAC Verification, Idempotency & Outbox Reconciliation (`OPS-002`, `OPS-003`)."""

from __future__ import annotations

import hashlib
import hmac
import json
import secrets
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import open_service_session
from app.core.deps import get_rls_session, require_roles
from app.core.security import AuthenticatedPrincipal
from app.services.olostep_ingestion import DEFAULT_SCHEDULED_SOURCES, fetch_olostep_scrape
from automation.workers.outbox_processor import (
    evaluate_notification_guard,
    verify_webhook_signature,
)

router = APIRouter(prefix="/automation", tags=["automation-webhooks"])

_DEV_FALLBACK_HMAC_SECRET = "navisure-local-n8n-hmac-dev-key"


class N8nEventPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    event_id: str = Field(..., min_length=3, max_length=120)
    workflow_key: Literal[
        "appointment_booked",
        "consent_revoked",
        "policylens_review",
        "customer_registered",
        "appointment_reminder",
        "olostep_refresh",
        "notification_dispatch",
        "operational_alert",
    ]
    outbox_event_id: str | None = Field(default=None, max_length=64)
    aggregate_type: str = Field(default="platform_event", min_length=2, max_length=64)
    summary: str = Field(default="Automated workflow execution", max_length=500)


class OutboxDispatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    max_batch: int = Field(default=20, ge=1, le=100)
    simulate_downstream_failure: bool = False


def _effective_webhook_secret(settings: Settings) -> str:
    configured = settings.n8n_webhook_secret.strip()
    if settings.is_non_dev_env and (not configured or configured == _DEV_FALLBACK_HMAC_SECRET):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Webhook signing secret is not configured.",
        )
    return configured or _DEV_FALLBACK_HMAC_SECRET


@router.post("/n8n-event")
async def ingest_signed_n8n_event(
    payload: N8nEventPayload,
    settings: Annotated[Settings, Depends(get_settings)],
    x_navisure_signature: Annotated[str | None, Header()] = None,
) -> dict[str, object]:
    """Verify HMAC-SHA256 webhook signature, enforce idempotency, and reconcile outbox."""
    raw_dict: dict[str, object] = payload.model_dump()
    secret = _effective_webhook_secret(settings)
    if not x_navisure_signature or not verify_webhook_signature(
        secret, raw_dict, x_navisure_signature.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid X-NaviSuRe-Signature HMAC-SHA256 digest.",
        )

    canonical_json = json.dumps(raw_dict, sort_keys=True, separators=(",", ":"))
    payload_hash = hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()
    idem_key = f"{payload.workflow_key}:{payload.event_id}"

    async with open_service_session(settings) as svc_db:
        inserted = (
            (
                await svc_db.execute(
                    text(
                        """
                    INSERT INTO public.webhook_deliveries (
                      provider, external_event_id, idempotency_key,
                      signature_verified, http_status, payload_hash, processed_at
                    )
                    VALUES ('n8n', :evid, :ikey, true, 200, :phash, now())
                    ON CONFLICT (idempotency_key) DO NOTHING
                    RETURNING id
                    """
                    ),
                    {"evid": payload.event_id, "ikey": idem_key, "phash": payload_hash},
                )
            )
            .mappings()
            .first()
        )
        if inserted is None:
            return {
                "accepted": True,
                "duplicate": True,
                "idempotency_key": idem_key,
                "status": "already_processed",
            }

        reconciled_outbox = False
        if payload.outbox_event_id:
            res = await svc_db.execute(
                text(
                    """
                    UPDATE public.outbox_events
                    SET status = 'dispatched',
                        attempt_count = attempt_count + 1,
                        next_retry_at = NULL
                    WHERE id::text = :oid OR idempotency_key = :oid
                    RETURNING id
                    """
                ),
                {"oid": payload.outbox_event_id},
            )
            reconciled_outbox = res.first() is not None

    return {
        "accepted": True,
        "duplicate": False,
        "idempotency_key": idem_key,
        "workflow_key": payload.workflow_key,
        "signature_verified": True,
        "reconciled_outbox": reconciled_outbox,
    }


@router.post("/outbox/reconcile")
async def reconcile_pending_outbox_events(
    payload: OutboxDispatchRequest,
    _admin_or_ops: Annotated[AuthenticatedPrincipal, Depends(require_roles("admin", "ops"))],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Process pending outbox items respecting quiet-hours, consent prefs, retry backoff, and dead-lettering."""
    if payload.simulate_downstream_failure and settings.is_non_dev_env:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="simulate_downstream_failure is disabled outside development/test environments.",
        )
    rows = (
        (
            await db.execute(
                text(
                    """
                SELECT id, channel, attempt_count, template_key, recipient_user_id
                FROM public.outbox_events
                WHERE status IN ('pending', 'processing')
                ORDER BY created_at ASC
                LIMIT :lim
                """
                ),
                {"lim": payload.max_batch},
            )
        )
        .mappings()
        .all()
    )

    now_utc = datetime.now(UTC)
    dispatched = 0
    deferred = 0
    dead_lettered = 0

    async with open_service_session() as svc_db:
        for r in rows:
            if payload.simulate_downstream_failure:
                next_attempts = int(r["attempt_count"]) + 1
                new_status = "dead_letter" if next_attempts >= 3 else "pending"
                await svc_db.execute(
                    text(
                        """
                        UPDATE public.outbox_events
                        SET attempt_count = :att,
                            status = CAST(:st AS public.outbox_status),
                            dead_letter_reason = CASE WHEN :st = 'dead_letter' THEN 'Downstream webhook failure exhausted retries' ELSE NULL END,
                            next_retry_at = CASE WHEN :st = 'pending' THEN now() + interval '5 minutes' ELSE NULL END
                        WHERE id = :oid
                        """
                    ),
                    {"att": next_attempts, "st": new_status, "oid": str(r["id"])},
                )
                if new_status == "dead_letter":
                    dead_lettered += 1
                else:
                    deferred += 1
                continue

            channel_name = str(r["channel"])
            prefs_row = None
            if r["recipient_user_id"]:
                prefs_row = (
                    (
                        await svc_db.execute(
                            text(
                                """
                                SELECT email_enabled, in_app_enabled, sms_fallback_enabled, whatsapp_enabled, opted_out_all
                                FROM public.notification_preferences
                                WHERE user_id = CAST(:uid AS uuid)
                                """
                            ),
                            {"uid": str(r["recipient_user_id"])},
                        )
                    )
                    .mappings()
                    .first()
                )
            is_urgent_txn = channel_name in ("in_app", "email") and str(
                r["template_key"] or ""
            ).startswith(("consent_", "privacy_", "dpdp_", "appointment_"))
            # Fail closed on missing preferences for non-urgent/optional channels.
            channel_consented = bool(is_urgent_txn)
            opted_out = False
            if prefs_row is not None:
                opted_out = bool(prefs_row["opted_out_all"])
                if channel_name == "email":
                    channel_consented = bool(prefs_row["email_enabled"])
                elif channel_name == "in_app":
                    channel_consented = bool(prefs_row["in_app_enabled"])
                elif channel_name == "sms":
                    channel_consented = bool(prefs_row["sms_fallback_enabled"])
                elif channel_name == "whatsapp":
                    channel_consented = bool(prefs_row["whatsapp_enabled"])
            guard = evaluate_notification_guard(
                now_utc=now_utc,
                opted_out_all=opted_out,
                channel_consented=channel_consented,
                is_urgent_transactional=is_urgent_txn,
            )
            if guard.allowed:
                await svc_db.execute(
                    text(
                        """
                        UPDATE public.outbox_events
                        SET status = 'dispatched',
                            attempt_count = attempt_count + 1,
                            next_retry_at = NULL
                        WHERE id = :oid
                        """
                    ),
                    {"oid": str(r["id"])},
                )
                dispatched += 1
            else:
                deferred += 1

    return {
        "scanned": len(rows),
        "dispatched": dispatched,
        "deferred": deferred,
        "dead_lettered": dead_lettered,
    }


def _verify_cron_secret_or_raise(settings: Settings, header_secret: str | None, scope_name: str) -> None:
    secret = _effective_webhook_secret(settings)
    expected_sig = hmac.new(secret.encode("utf-8"), scope_name.encode("utf-8"), hashlib.sha256).hexdigest()
    provided = (header_secret or "").strip()
    is_valid_sig = bool(provided) and hmac.compare_digest(provided, expected_sig)
    # Reject raw shared secret in non-dev environments; require scoped HMAC signature
    is_valid_raw = (
        not settings.is_non_dev_env
        and bool(provided)
        and hmac.compare_digest(provided, secret)
    )
    if not (is_valid_sig or is_valid_raw):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid X-NaviSuRe-Cron-Secret.",
        )


@router.post("/scheduled/appointment-reminders")
async def run_scheduled_appointment_reminders(
    settings: Annotated[Settings, Depends(get_settings)],
    x_navisure_cron_secret: Annotated[str | None, Header()] = None,
) -> dict[str, object]:
    """Scheduled n8n workflow hook queueing 24h upcoming confirmed appointment reminders cleanly."""
    _verify_cron_secret_or_raise(settings, x_navisure_cron_secret, "scheduled:appointment-reminders")
    queued = 0
    async with open_service_session(settings) as svc_db:
        rows = (
            (
                await svc_db.execute(
                    text(
                        """
                        SELECT a.id, a.appointment_code, a.customer_user_id, a.starts_at
                        FROM public.appointments a
                        WHERE a.status IN ('requested', 'confirmed', 'rescheduled')
                          AND a.starts_at BETWEEN now() AND now() + interval '24 hours'
                        LIMIT 50
                        """
                    )
                )
            )
            .mappings()
            .all()
        )
        for r in rows:
            res = await svc_db.execute(
                text(
                    """
                    INSERT INTO public.outbox_events (
                      idempotency_key, aggregate_type, aggregate_id, event_type,
                      channel, template_key, recipient_user_id, status, payload
                    )
                    VALUES (
                      :ikey, 'appointment', :aid, 'appointment.reminder_24h',
                      'in_app', 'appointment_reminder_24h_ist', :uid, 'pending',
                      CAST(:pjson AS jsonb)
                    )
                    ON CONFLICT (idempotency_key) DO NOTHING
                    RETURNING id
                    """
                ),
                {
                    "ikey": f"appt-rem-24h-{r['id']}",
                    "aid": str(r["id"]),
                    "uid": str(r["customer_user_id"]),
                    "pjson": json.dumps(
                        {
                            "appointment_code": r["appointment_code"],
                            "starts_at": str(r["starts_at"]),
                        }
                    ),
                },
            )
            if res.first() is not None:
                queued += 1
    return {"checked": len(rows), "reminders_queued": queued}


@router.post("/scheduled/olostep-refresh")
async def run_scheduled_olostep_refresh(
    settings: Annotated[Settings, Depends(get_settings)],
    x_navisure_cron_secret: Annotated[str | None, Header()] = None,
) -> dict[str, object]:
    """Scheduled n8n workflow hook probing permitted insurer URLs for checksum drift."""
    _verify_cron_secret_or_raise(settings, x_navisure_cron_secret, "scheduled:olostep-refresh")
    checked = 0
    drifted = 0
    for url, ins_name in DEFAULT_SCHEDULED_SOURCES:
        checked += 1
        scraped = await fetch_olostep_scrape(api_key=settings.olostep_api_key, url=url)
        fresh_ck = hashlib.sha256(str(scraped.get("markdown_content", "")).encode("utf-8")).hexdigest()
        async with open_service_session(settings) as svc_db:
            latest_ck = await svc_db.execute(
                text(
                    "SELECT checksum FROM public.ingestion_jobs WHERE source_url = :u ORDER BY created_at DESC LIMIT 1"
                ),
                {"u": url},
            )
            prev_row = latest_ck.first()
            is_diff = bool(prev_row and prev_row[0] != fresh_ck)
            if is_diff:
                drifted += 1
            await svc_db.execute(
                text(
                    """
                    INSERT INTO public.outbox_events (
                      idempotency_key, aggregate_type, aggregate_id, event_type,
                      channel, template_key, status, payload
                    )
                    VALUES (
                      :ikey, 'ingestion_job', gen_random_uuid(), 'ingestion.scheduled_refresh',
                      'in_app', 'olostep_scheduled_freshness', 'pending',
                      CAST(:pjson AS jsonb)
                    )
                    ON CONFLICT (idempotency_key) DO NOTHING
                    """
                ),
                {
                    "ikey": f"olostep-sched-{secrets.token_hex(4)}-{fresh_ck[:12]}",
                    "pjson": json.dumps(
                        {"insurer": ins_name, "source_url": url, "diff_detected": is_diff}
                    ),
                },
            )
    return {"sources_checked": checked, "drift_detected": drifted}
