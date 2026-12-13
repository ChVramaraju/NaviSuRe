"""Transactional Outbox, Quiet-Hours Guard, Weekly Cap & Signed Webhook Dispatcher (`OPS-*`)."""

from __future__ import annotations

import hashlib
import hmac
import json
from dataclasses import dataclass
from datetime import datetime, time
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


@dataclass(frozen=True, slots=True)
class NotificationDispatchDecision:
    allowed: bool
    reason: str
    deferred_for_quiet_hours: bool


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
