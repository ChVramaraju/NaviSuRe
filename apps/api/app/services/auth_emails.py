"""Branded NaviSuRe Authentication & Verification Email Templates via Resend API (`SEC-001`, `SEC-002`)."""

from __future__ import annotations

import html
from collections.abc import Awaitable, Callable
from typing import Literal

from app.core.config import Settings
from app.services.comms_providers import CommunicationDeliveryResult, dispatch_resend_email

EmailDispatcher = Callable[..., Awaitable[CommunicationDeliveryResult]]

_BRAND_HEADER = (
    '<div style="background:linear-gradient(135deg,#4D1D2C 0%,#713B4A 60%,#80617C 100%);'
    'padding:24px 28px;border-bottom:2px solid #D8B991;">'
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
    '<td style="font-family:Georgia,serif;font-size:22px;font-weight:700;color:#FFFDFB;letter-spacing:0.4px;">'
    "NaviSuRe"
    '<span style="display:block;font-family:Inter,Arial,sans-serif;font-size:11px;font-weight:500;'
    'color:#D8B991;letter-spacing:1.2px;text-transform:uppercase;margin-top:4px;">'
    "Navigation + Assurance"
    "</span></td></tr></table></div>"
)

_BRAND_FOOTER = (
    '<div style="background:#EFE5DC;padding:16px 28px;border-top:1px solid #E9DCD5;'
    'font-family:Inter,Arial,sans-serif;font-size:11px;line-height:1.5;color:#635453;">'
    "<p style=\"margin:0 0 6px;\">This security message was sent automatically by NaviSuRe Identity Protection. "
    "Never share verification codes or recovery links with anyone — NaviSuRe advisors will never ask for them.</p>"
    "<p style=\"margin:0;\">NaviSuRe · Intelligent Life Insurance Needs Finder &amp; Digital Advisory Platform</p>"
    "</div>"
)


def _wrap_email(title: str, inner_html: str) -> str:
    safe_title = html.escape(title)
    return (
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
        f"<title>{safe_title}</title></head>"
        '<body style="margin:0;padding:24px;background:#F7F1EB;font-family:Inter,Arial,sans-serif;color:#463A39;">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
        '<tr><td align="center">'
        '<table role="presentation" width="600" cellpadding="0" cellspacing="0" '
        'style="max-width:600px;width:100%;background:#FFFDFB;border:1px solid #8E7977;'
        'border-radius:16px;overflow:hidden;">'
        f"<tr><td>{_BRAND_HEADER}</td></tr>"
        f'<tr><td style="padding:28px;font-size:14px;line-height:1.6;color:#463A39;">{inner_html}</td></tr>'
        f"<tr><td>{_BRAND_FOOTER}</td></tr>"
        "</table></td></tr></table></body></html>"
    )


async def send_registration_otp_email(
    *,
    settings: Settings,
    to_email: str,
    full_name: str,
    otp_code: str,
    expires_minutes: int = 10,
    dispatcher: EmailDispatcher | None = None,
) -> CommunicationDeliveryResult:
    safe_name = html.escape(full_name.strip() or "Customer")
    safe_code = html.escape(otp_code.strip())
    inner = (
        f'<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#713B4A;">Verify your email address</h1>'
        f"<p style=\"margin:0 0 12px;\">Hello {safe_name},</p>"
        "<p style=\"margin:0 0 16px;\">Use this single-use 6-digit code to confirm email ownership before reviewing "
        "and accepting your DPDP Terms &amp; Privacy consent:</p>"
        '<div style="margin:18px 0;padding:18px;background:#F7F1EB;border:1px solid #D8B991;border-radius:12px;text-align:center;">'
        f'<span style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#713B4A;">{safe_code}</span>'
        "</div>"
        f"<p style=\"margin:0 0 8px;font-size:13px;color:#635453;\">This code expires in <strong>{expires_minutes} minutes</strong>.</p>"
        "<p style=\"margin:0;font-size:13px;color:#635453;\">No NaviSuRe account or profile is created until you explicitly "
        "accept the Privacy Policy and Terms of Service on the next step.</p>"
    )
    return await (dispatcher or dispatch_resend_email)(
        settings=settings,
        to_email=to_email,
        subject="NaviSuRe — Confirm your email verification code",
        html_body=_wrap_email("NaviSuRe Email Verification", inner),
        text_body=(
            f"Hello {full_name.strip() or 'Customer'},\n\n"
            f"Your NaviSuRe 6-digit registration code is: {otp_code}\n"
            f"Expires in {expires_minutes} minutes. No account is created until you accept Terms & Privacy consent."
        ),
    )


async def send_login_otp_email(
    *,
    settings: Settings,
    to_email: str,
    otp_code: str,
    action_link: str | None = None,
    expires_minutes: int = 10,
    dispatcher: EmailDispatcher | None = None,
) -> CommunicationDeliveryResult:
    safe_code = html.escape(otp_code.strip())
    link_block = ""
    if action_link:
        safe_link = html.escape(action_link, quote=True)
        link_block = (
            '<p style="margin:18px 0 0;">'
            f'<a href="{safe_link}" style="display:inline-block;padding:11px 22px;background:#713B4A;'
            'color:#FFFDFB;text-decoration:none;border-radius:10px;font-weight:600;font-size:13px;">'
            "Sign in with one click</a></p>"
        )
    inner = (
        '<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#713B4A;">Your NaviSuRe sign-in code</h1>'
        "<p style=\"margin:0 0 14px;\">Enter this 6-digit verification code on the NaviSuRe sign-in or OTP screen:</p>"
        '<div style="margin:18px 0;padding:18px;background:#F7F1EB;border:1px solid #D8B991;border-radius:12px;text-align:center;">'
        f'<span style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#713B4A;">{safe_code}</span>'
        "</div>"
        f"<p style=\"margin:0;font-size:13px;color:#635453;\">Single-use code, valid for <strong>{expires_minutes} minutes</strong>.</p>"
        f"{link_block}"
    )
    return await (dispatcher or dispatch_resend_email)(
        settings=settings,
        to_email=to_email,
        subject="NaviSuRe — Your 6-digit sign-in code",
        html_body=_wrap_email("Sign in to NaviSuRe", inner),
        text_body=(
            f"Your NaviSuRe 6-digit sign-in code is: {otp_code}\n"
            f"Valid for {expires_minutes} minutes."
            + (f"\nSign-in link: {action_link}" if action_link else "")
        ),
    )


async def send_password_recovery_email(
    *,
    settings: Settings,
    to_email: str,
    action_link: str,
    otp_code: str | None = None,
    dispatcher: EmailDispatcher | None = None,
) -> CommunicationDeliveryResult:
    safe_link = html.escape(action_link, quote=True)
    token_line = ""
    if otp_code:
        token_line = (
            '<p style="margin:14px 0 6px;font-size:13px;color:#635453;">Verification token (if prompted):</p>'
            '<div style="margin:8px 0 14px;padding:12px;background:#F7F1EB;border:1px solid #D8B991;'
            f'border-radius:10px;text-align:center;font-family:monospace;font-size:24px;font-weight:700;letter-spacing:6px;color:#713B4A;">{html.escape(otp_code)}</div>'
        )
    inner = (
        '<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#713B4A;">Reset your NaviSuRe password</h1>'
        "<p style=\"margin:0 0 16px;\">We received a request to reset the password for your NaviSuRe account. "
        "Select the button below to choose a new password:</p>"
        '<p style="margin:18px 0;">'
        f'<a href="{safe_link}" style="display:inline-block;padding:12px 24px;background:#713B4A;'
        'color:#FFFDFB;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">'
        "Reset Password</a></p>"
        f"{token_line}"
        "<p style=\"margin:12px 0 0;font-size:13px;color:#635453;\">This recovery link expires shortly and can only be used once. "
        "If you did not request a password reset, you can safely ignore this email.</p>"
    )
    return await (dispatcher or dispatch_resend_email)(
        settings=settings,
        to_email=to_email,
        subject="NaviSuRe — Reset your password",
        html_body=_wrap_email("Reset your NaviSuRe password", inner),
        text_body=(
            "We received a request to reset your NaviSuRe password.\n"
            f"Reset link: {action_link}\n"
            + (f"Recovery token: {otp_code}\n" if otp_code else "")
        ),
    )


async def send_auth_security_notification_email(
    *,
    settings: Settings,
    to_email: str,
    event_type: Literal["account_created", "password_changed"],
    full_name: str | None = None,
    dispatcher: EmailDispatcher | None = None,
) -> CommunicationDeliveryResult:
    safe_name = html.escape((full_name or "NaviSuRe Member").strip())
    if event_type == "account_created":
        subject = "Welcome to NaviSuRe — Account & Privacy Consent Confirmed"
        heading = "Welcome to NaviSuRe"
        message = (
            f"Hello {safe_name}, your NaviSuRe customer account is now active with verified email ownership "
            "and recorded DPDP Privacy & Terms consent."
        )
    else:
        subject = "NaviSuRe Security Notice — Your password was updated"
        heading = "Password Updated"
        message = (
            f"Hello {safe_name}, the password for your NaviSuRe account was recently updated. "
            "If you did not make this change, request an immediate password recovery and contact support."
        )
    inner = (
        f'<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#713B4A;">{html.escape(heading)}</h1>'
        f'<p style="margin:0 0 14px;">{html.escape(message)}</p>'
    )
    return await (dispatcher or dispatch_resend_email)(
        settings=settings,
        to_email=to_email,
        subject=subject,
        html_body=_wrap_email(heading, inner),
        text_body=message,
    )
