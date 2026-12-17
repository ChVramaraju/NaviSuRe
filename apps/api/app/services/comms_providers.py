"""External Communication Providers & Honest Capability Gates (`OPS-*`, `VOICE-*`).

Resend HTTP API is supported when `RESEND_API_KEY` is configured.
SMS/OTP, WhatsApp Business, Google Calendar OAuth, and Indian PSTN telephony
remain strictly locked unless provider credentials AND regulatory checks pass.
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx

from app.core.config import Settings


@dataclass(frozen=True, slots=True)
class CommunicationDeliveryResult:
    channel: str
    delivered: bool
    status: str
    provider: str
    external_id: str | None = None
    reason: str = ""


async def dispatch_resend_email(
    *,
    settings: Settings,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str = "",
    reply_to: str | None = None,
) -> CommunicationDeliveryResult:
    """Send transactional email via Resend API when provisioned; never fake success."""
    if not settings.resend_api_key.strip():
        return CommunicationDeliveryResult(
            channel="email",
            delivered=False,
            status="held_unprovisioned",
            provider="resend",
            reason="RESEND_API_KEY is not configured.",
        )

    payload: dict[str, object] = {
        "from": settings.resend_from_email,
        "to": [to_email],
        "subject": subject,
        "html": html_body,
    }
    effective_reply_to = (reply_to or settings.support_email).strip()
    if effective_reply_to:
        payload["reply_to"] = effective_reply_to
    if text_body:
        payload["text"] = text_body

    async with httpx.AsyncClient(trust_env=False, timeout=20.0) as client:
        resp = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.resend_api_key.strip()}",
                "Content-Type": "application/json",
            },
            json=payload,
        )

    if resp.status_code >= 400:
        return CommunicationDeliveryResult(
            channel="email",
            delivered=False,
            status="provider_rejected",
            provider="resend",
            reason=f"Resend HTTP {resp.status_code}: {resp.text[:200]}",
        )

    data = resp.json()
    return CommunicationDeliveryResult(
        channel="email",
        delivered=True,
        status="dispatched",
        provider="resend",
        external_id=str(data.get("id", "")),
        reason="Email accepted by Resend API.",
    )


def evaluate_external_channel_readiness(settings: Settings) -> dict[str, dict[str, object]]:
    """Return honest capability state for every external communication & calendar channel."""
    return {
        "email_resend": {
            "enabled": bool(settings.resend_api_key.strip()),
            "from_address": settings.resend_from_email,
            "support_address": settings.support_email,
            "scope": (
                "sandbox_restricted"
                if "resend.dev" in settings.resend_from_email.lower()
                else "custom_domain_configured"
            ),
        },
        "sms_otp": {
            "enabled": bool(settings.sms_provider_enabled),
            "locked": not settings.sms_provider_enabled,
            "blocker": "Indian SMS DLT/sender registration and provider credentials required.",
        },
        "whatsapp_business": {
            "enabled": bool(settings.whatsapp_provider_enabled),
            "locked": not settings.whatsapp_provider_enabled,
            "blocker": "WhatsApp Business WABA approval and template verification required.",
        },
        "google_oauth": {
            "enabled": bool(settings.google_oauth_client_id.strip()),
            "locked": not bool(settings.google_oauth_client_id.strip()),
            "blocker": (
                ""
                if settings.google_oauth_client_id.strip()
                else "Google OAuth client credentials are not configured."
            ),
        },
        "google_calendar": {
            "enabled": bool(settings.google_calendar_enabled),
            "locked": not settings.google_calendar_enabled,
            "blocker": "Google Cloud Calendar API & OAuth consent blocked pending owner 2SV/MFA.",
        },
        "indian_telephony_voice": {
            "enabled": bool(settings.telephony_provider_enabled),
            "locked": not settings.telephony_provider_enabled,
            "blocker": "TRAI/DND compliant Indian PSTN provider credentials and license required.",
        },
    }
