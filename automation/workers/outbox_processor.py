"""Transactional Outbox, Quiet-Hours Guard, Weekly Cap & Signed Webhook Dispatcher (`OPS-*`)."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import os
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, time
from typing import ClassVar
from zoneinfo import ZoneInfo

import asyncpg  # type: ignore[import-untyped]
import httpx
from arq import cron
from arq.connections import RedisSettings

IST = ZoneInfo("Asia/Kolkata")
logger = logging.getLogger("navisure.arq_worker")


@dataclass(frozen=True, slots=True)
class NotificationDispatchDecision:
    allowed: bool
    reason: str
    deferred_for_quiet_hours: bool


@dataclass(frozen=True, slots=True)
class OutboxWebhookDeliveryResult:
    delivered: bool
    attempts: int
    status: str
    http_status: int | None
    idempotency_key: str
    detail: str


def evaluate_notification_guard(
    *,
    now_utc: datetime,
    quiet_start: time = time(21, 0),
    quiet_end: time = time(8, 0),
    weekly_sent_count: int = 0,
    weekly_cap: int = 7,
    opted_out_all: bool = False,
    channel_consented: bool = True,
    is_urgent_transactional: bool = False,
) -> NotificationDispatchDecision:
    if opted_out_all:
        return NotificationDispatchDecision(
            False, "Customer opted out of all non-essential alerts.", False
        )
    if not channel_consented:
        return NotificationDispatchDecision(
            False, "Customer lacks active consent for this notification channel.", False
        )
    if not is_urgent_transactional and weekly_sent_count >= weekly_cap:
        return NotificationDispatchDecision(
            False, f"Weekly notification cap ({weekly_cap}) reached.", False
        )

    now_ist = now_utc.astimezone(IST).time()
    in_quiet = (
        (now_ist >= quiet_start or now_ist < quiet_end)
        if quiet_start > quiet_end
        else (quiet_start <= now_ist < quiet_end)
    )
    if in_quiet and not is_urgent_transactional:
        return NotificationDispatchDecision(
            False, "Deferred until end of IST quiet hours (21:00-08:00 IST).", True
        )

    return NotificationDispatchDecision(True, "Cleared for idempotent outbox dispatch.", False)


def sign_webhook_payload(secret: str, payload: dict[str, object]) -> str:
    """Compute constant-time verifiable HMAC-SHA256 signature for n8n/outbound webhooks."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hmac.new(secret.encode("utf-8"), canonical, hashlib.sha256).hexdigest()


def verify_webhook_signature(secret: str, payload: dict[str, object], signature: str) -> bool:
    expected = sign_webhook_payload(secret, payload)
    return hmac.compare_digest(expected, signature)


async def dispatch_signed_n8n_webhook(
    *,
    webhook_url: str,
    secret: str,
    payload: dict[str, object],
    idempotency_key: str,
    max_attempts: int = 3,
    retry_delay_seconds: float = 0.25,
) -> OutboxWebhookDeliveryResult:
    """Send HMAC-signed payload to n8n webhook with bounded exponential retries & dead-letter status."""
    signature = sign_webhook_payload(secret, payload)
    headers = {
        "Content-Type": "application/json",
        "X-NaviSuRe-Signature": signature,
        "X-NaviSuRe-Idempotency-Key": idempotency_key,
    }
    last_status: int | None = None
    last_error = ""

    async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
        for attempt in range(1, max_attempts + 1):
            try:
                resp = await client.post(webhook_url, json=payload, headers=headers)
                last_status = resp.status_code
                if 200 <= resp.status_code < 300:
                    return OutboxWebhookDeliveryResult(
                        delivered=True,
                        attempts=attempt,
                        status="dispatched",
                        http_status=resp.status_code,
                        idempotency_key=idempotency_key,
                        detail="Delivered and acknowledged cleanly.",
                    )
                last_error = f"HTTP {resp.status_code}: {resp.text[:160]}"
                if 400 <= resp.status_code < 500:
                    return OutboxWebhookDeliveryResult(
                        delivered=False,
                        attempts=attempt,
                        status="dead_letter",
                        http_status=resp.status_code,
                        idempotency_key=idempotency_key,
                        detail=f"Client/validation rejection without retry: {last_error}",
                    )
            except Exception as exc:  # noqa: BLE001
                last_error = str(exc)

            if attempt < max_attempts:
                await asyncio.sleep(retry_delay_seconds * attempt)

    return OutboxWebhookDeliveryResult(
        delivered=False,
        attempts=max_attempts,
        status="dead_letter",
        http_status=last_status,
        idempotency_key=idempotency_key,
        detail=f"Exhausted {max_attempts} attempts: {last_error}",
    )


_WORKFLOW_ROUTE_MAP: dict[str, tuple[str, str]] = {
    "appointment.requested": ("appointment_booked", "navisure/appointment-booked"),
    "appointment.rescheduled": ("appointment_booked", "navisure/appointment-booked"),
    "appointment.cancelled": ("appointment_booked", "navisure/appointment-booked"),
    "appointment.reminder_24h": ("appointment_reminder", "navisure/appointment-reminder"),
    "consent.revoked": ("consent_revoked", "navisure/consent-revoked"),
    "privacy.dpdp_erasure_executed": ("consent_revoked", "navisure/consent-revoked"),
    "policylens.escalation_queued": ("policylens_review", "navisure/policylens-review"),
    "customer.registered": ("customer_registered", "navisure/customer-registered"),
    "ingestion.job_completed": ("olostep_refresh", "navisure/olostep-refresh"),
    "ingestion.scheduled_refresh": ("olostep_refresh", "navisure/olostep-refresh"),
    "ops.dead_letter_alert": ("operational_alert", "navisure/operational-alert"),
}


def resolve_n8n_route(event_type: str) -> tuple[str, str]:
    """Return `(workflow_key, webhook_path)` for an outbox `event_type`."""
    return _WORKFLOW_ROUTE_MAP.get(event_type, ("notification_dispatch", "navisure/notification-dispatch"))


async def _send_resend_email_raw(
    *,
    api_key: str,
    from_email: str,
    to_email: str,
    subject: str,
    html_body: str,
) -> tuple[bool, str]:
    if not api_key.strip():
        return False, "RESEND_API_KEY unconfigured"
    async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
        resp = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key.strip()}",
                "Content-Type": "application/json",
            },
            json={"from": from_email, "to": [to_email], "subject": subject, "html": html_body},
        )
    if 200 <= resp.status_code < 300:
        return True, f"Resend HTTP {resp.status_code}"
    return False, f"Resend HTTP {resp.status_code}: {resp.text[:140]}"


async def _process_single_outbox_row(conn: asyncpg.Connection, row: asyncpg.Record) -> str:
    """Process one claimed outbox event via guardrails, Resend (if email) and signed n8n webhook."""
    n8n_base = os.getenv("N8N_BASE_URL", "http://127.0.0.1:55678").rstrip("/")
    app_env = os.getenv("APP_ENV", "development").strip().lower()
    raw_webhook_secret = os.getenv("N8N_WEBHOOK_SECRET", "").strip()
    if app_env not in {"development", "dev", "test", "local"} and (
        not raw_webhook_secret or raw_webhook_secret == "navisure-local-n8n-hmac-dev-key"
    ):
        raise RuntimeError(
            f"Refusing to dispatch outbox webhook in APP_ENV='{app_env}': N8N_WEBHOOK_SECRET is missing or uses a dev default."
        )
    webhook_secret = raw_webhook_secret or "navisure-local-n8n-hmac-dev-key"
    resend_key = os.getenv("RESEND_API_KEY", "").strip()
    resend_from = os.getenv("RESEND_FROM_EMAIL", "NaviSuRe <onboarding@resend.dev>")

    outbox_id = str(row["id"])
    channel = str(row["channel"])
    event_type = str(row["event_type"])
    recipient_uid = str(row["recipient_user_id"]) if row["recipient_user_id"] else None
    attempts = int(row["attempt_count"])

    prefs = None
    recipient_email: str | None = None
    weekly_sent = 0
    if recipient_uid:
        prefs = await conn.fetchrow(
            """
            SELECT email_enabled, in_app_enabled, sms_fallback_enabled, whatsapp_enabled,
                   whatsapp_provider_supported, quiet_hours_start, quiet_hours_end,
                   max_per_week, opted_out_all
            FROM public.notification_preferences
            WHERE user_id = $1::uuid
            """,
            recipient_uid,
        )
        u_row = await conn.fetchrow("SELECT email FROM public.users WHERE id = $1::uuid", recipient_uid)
        recipient_email = str(u_row["email"]) if u_row and u_row["email"] else None
        weekly_sent = int(
            await conn.fetchval(
                """
                SELECT count(*) FROM public.notifications
                WHERE user_id = $1::uuid AND created_at >= now() - interval '7 days'
                """,
                recipient_uid,
            )
            or 0
        )

    is_urgent_txn = event_type.startswith(("consent.", "privacy.", "advisor.", "policylens."))
    # Fail closed on missing notification preferences for non-urgent/optional channels.
    channel_consented = bool(is_urgent_txn and channel in ("in_app", "email"))
    opted_out_all = False
    quiet_start = time(21, 0)
    quiet_end = time(8, 0)
    weekly_cap = 7
    if prefs:
        opted_out_all = bool(prefs["opted_out_all"])
        quiet_start = prefs["quiet_hours_start"] or time(21, 0)
        quiet_end = prefs["quiet_hours_end"] or time(8, 0)
        weekly_cap = int(prefs["max_per_week"] or 7)
        if channel == "email":
            channel_consented = bool(prefs["email_enabled"])
        elif channel == "in_app":
            channel_consented = bool(prefs["in_app_enabled"])
        elif channel == "sms":
            channel_consented = bool(prefs["sms_fallback_enabled"])
        elif channel == "whatsapp":
            channel_consented = bool(prefs["whatsapp_enabled"]) and bool(
                prefs["whatsapp_provider_supported"]
            )

    decision = evaluate_notification_guard(
        now_utc=datetime.now(UTC),
        quiet_start=quiet_start,
        quiet_end=quiet_end,
        weekly_sent_count=weekly_sent,
        weekly_cap=weekly_cap,
        opted_out_all=opted_out_all,
        channel_consented=channel_consented,
        is_urgent_transactional=is_urgent_txn,
    )

    if decision.deferred_for_quiet_hours:
        await conn.execute(
            """
            UPDATE public.outbox_events
            SET status = 'pending', next_retry_at = now() + interval '1 hour'
            WHERE id = $1::uuid
            """,
            outbox_id,
        )
        return "deferred_quiet_hours"

    if not decision.allowed:
        await conn.execute(
            """
            UPDATE public.outbox_events
            SET status = 'dead_letter', dead_letter_reason = $2, next_retry_at = NULL
            WHERE id = $1::uuid
            """,
            outbox_id,
            decision.reason,
        )
        return "suppressed"

    if channel == "email" and recipient_email and not recipient_email.endswith(".internal"):
        ok_mail, mail_note = await _send_resend_email_raw(
            api_key=resend_key,
            from_email=resend_from,
            to_email=recipient_email,
            subject=f"NaviSuRe Update: {event_type}",
            html_body=f"<p>Event <strong>{event_type}</strong> processed cleanly for your NaviSuRe workspace.</p>",
        )
        logger.info("Outbox %s email step: ok=%s note=%s", outbox_id, ok_mail, mail_note)

    wf_key, wf_path = resolve_n8n_route(event_type)
    webhook_url = f"{n8n_base}/webhook/{wf_path}"
    raw_payload = row["payload"]
    if isinstance(raw_payload, str):
        try:
            raw_payload = json.loads(raw_payload)
        except Exception:  # noqa: BLE001
            raw_payload = {}
    body: dict[str, object] = {
        "event_id": f"{row['idempotency_key']}-att-{attempts + 1}",
        "workflow_key": wf_key,
        "outbox_event_id": outbox_id,
        "aggregate_type": str(row["aggregate_type"]),
        "summary": f"ARQ dispatched {event_type} ({channel})",
        "metadata": raw_payload if isinstance(raw_payload, dict) else {},
    }
    res = await dispatch_signed_n8n_webhook(
        webhook_url=webhook_url,
        secret=webhook_secret,
        payload=body,
        idempotency_key=str(row["idempotency_key"]),
        max_attempts=2,
        retry_delay_seconds=0.25,
    )
    if res.delivered:
        if channel == "in_app" and recipient_uid:
            await conn.execute(
                """
                INSERT INTO public.notifications (
                  user_id, category, title, summary, is_read,
                  is_critical_security_or_consent, data_origin
                )
                VALUES (
                  $1::uuid, $2, $3, $4, false, $5, 'live_verified'::public.data_origin
                )
                """,
                recipient_uid,
                str(row["aggregate_type"]),
                f"NaviSuRe: {event_type.replace('.', ' ').title()}",
                f"Processed cleanly via template {row['template_key']}.",
                event_type.startswith(("consent.", "privacy.")),
            )
        await conn.execute(
            """
            UPDATE public.outbox_events
            SET status = 'dispatched', attempt_count = attempt_count + 1, next_retry_at = NULL
            WHERE id = $1::uuid
            """,
            outbox_id,
        )
        return "dispatched"

    next_att = attempts + 1
    if next_att >= 3:
        await conn.execute(
            """
            UPDATE public.outbox_events
            SET status = 'dead_letter', attempt_count = $2, dead_letter_reason = $3, next_retry_at = NULL
            WHERE id = $1::uuid
            """,
            outbox_id,
            next_att,
            res.detail[:280],
        )
        return "dead_letter"

    await conn.execute(
        """
        UPDATE public.outbox_events
        SET status = 'pending',
            attempt_count = $2,
            next_retry_at = now() + ($3::text || ' seconds')::interval
        WHERE id = $1::uuid
        """,
        outbox_id,
        next_att,
        str(30 * next_att),
    )
    return "retry_scheduled"


async def dispatch_single_outbox_event(ctx: dict[str, object], outbox_id: str) -> dict[str, str]:
    """ARQ task dispatching one outbox row deterministically."""
    db_dsn = _direct_pg_dsn()
    conn = await asyncpg.connect(db_dsn)
    try:
        async with conn.transaction():
            row = await conn.fetchrow(
                "SELECT * FROM public.outbox_events WHERE id = $1::uuid FOR UPDATE SKIP LOCKED",
                outbox_id,
            )
            if not row or row["status"] not in ("pending", "processing"):
                return {"outbox_id": outbox_id, "outcome": "skipped"}
            outcome = await _process_single_outbox_row(conn, row)
            return {"outbox_id": outbox_id, "outcome": outcome}
    finally:
        await conn.close()


async def poll_pending_outbox_events(ctx: dict[str, object]) -> dict[str, int]:
    """ARQ periodic sweep processing pending outbox events with row locking & idempotency."""
    db_dsn = _direct_pg_dsn()
    conn = await asyncpg.connect(db_dsn)
    counts = {
        "scanned": 0,
        "dispatched": 0,
        "deferred_quiet_hours": 0,
        "suppressed": 0,
        "retry_scheduled": 0,
        "dead_letter": 0,
    }
    try:
        async with conn.transaction():
            rows = await conn.fetch(
                """
                SELECT * FROM public.outbox_events
                WHERE status IN ('pending', 'processing')
                  AND (next_retry_at IS NULL OR next_retry_at <= now())
                ORDER BY created_at ASC
                LIMIT 25
                FOR UPDATE SKIP LOCKED
                """
            )
            counts["scanned"] = len(rows)
            for row in rows:
                outcome = await _process_single_outbox_row(conn, row)
                counts[outcome] = counts.get(outcome, 0) + 1
    finally:
        await conn.close()
    if counts["scanned"] > 0:
        logger.info("ARQ outbox sweep summary: %s", counts)
    return counts


def _direct_pg_dsn() -> str:
    raw = (
        os.getenv("DATABASE_DIRECT_URL")
        or os.getenv("DATABASE_URL")
        or "postgresql://navisure_app:navisure_local_dev_only@127.0.0.1:55433/navisure"
    )
    return raw.replace("postgresql+asyncpg://", "postgresql://")


async def _enqueue_startup_ping(_: dict[str, object]) -> None:
    logger.info("NaviSuRe ARQ worker booted cleanly with token %s", secrets.token_hex(4))


class WorkerSettings:
    """ARQ Worker configuration executed via `arq automation.workers.outbox_processor.WorkerSettings`."""

    functions: ClassVar[list[object]] = [dispatch_single_outbox_event, poll_pending_outbox_events]
    cron_jobs: ClassVar[list[object]] = [cron(poll_pending_outbox_events, second={0, 30})]
    on_startup = _enqueue_startup_ping
    redis_settings = RedisSettings.from_dsn(os.getenv("REDIS_URL", "redis://localhost:56379/0"))
    max_tries = 3
    keep_result = 300

