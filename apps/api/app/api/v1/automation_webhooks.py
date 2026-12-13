"""n8n Webhook Ingestion, HMAC Verification, Idempotency & Outbox Reconciliation (`OPS-002`, `OPS-003`)."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from typing import Annotated, Literal

from automation.workers.outbox_processor import (
    evaluate_notification_guard,
    verify_webhook_signature,
)
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import open_service_session
from app.core.deps import get_rls_session, require_roles
from app.core.security import AuthenticatedPrincipal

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
    return settings.n8n_webhook_secret.strip() or _DEV_FALLBACK_HMAC_SECRET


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
) -> dict[str, object]:
    """Process pending outbox items respecting quiet-hours, retry backoff, and dead-lettering."""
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

            guard = evaluate_notification_guard(
                now_utc=now_utc,
                channel_consented=True,
                is_urgent_transactional=r["channel"] in ("in_app", "email"),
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
