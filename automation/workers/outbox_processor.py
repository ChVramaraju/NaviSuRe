"""Transactional Outbox, Quiet-Hours Guard, Weekly Cap & Signed Webhook Dispatcher (`OPS-*`)."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
from dataclasses import dataclass
from datetime import datetime, time
from zoneinfo import ZoneInfo

import httpx

IST = ZoneInfo("Asia/Kolkata")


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
