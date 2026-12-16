"""Multilingual V1 Voice Gateway Endpoints (`/api/v1/ai/voice/*`).

Provides authenticated, consent-gated, in-memory STT and TTS across NaviSuRe's
9 supported locales (`en`, `hi`, `te`, `ta`, `kn`, `ml`, `bn`, `mr`, `gu`) using
Sarvam AI as primary and Gemini as controlled fallback.

PSTN telephony calling (`voice_calling`) remains strictly locked and separate.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.deps import get_current_principal, get_rls_session
from app.core.rate_limit import _check_rate_limit
from app.core.security import AuthenticatedPrincipal
from app.services.multilingual_voice_intel import get_localized_message
from app.services.voice_providers.base import VoiceProviderError, normalize_locale
from app.services.voice_speech_gateway import VoiceSpeechGateway

router = APIRouter(prefix="/ai/voice", tags=["ai-voice-gateway"])


class VoiceSynthesizeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(..., min_length=1, max_length=2500)
    locale: str = Field(default="en", min_length=2, max_length=16)
    voice_id: str | None = Field(default=None, max_length=64)


def get_voice_speech_gateway(
    settings: Annotated[Settings, Depends(get_settings)],
) -> VoiceSpeechGateway:
    return VoiceSpeechGateway(settings)


async def _has_ai_advisory_consent(db: AsyncSession, principal: AuthenticatedPrincipal) -> bool:
    return bool(
        (
            await db.execute(
                text(
                    "SELECT public.navisure_has_consent(CAST(:uid AS uuid), 'ai_advisory'::public.consent_purpose);"
                ),
                {"uid": str(principal.user_id)},
            )
        ).scalar_one()
    )


async def _require_ai_advisory_consent(
    db: AsyncSession, principal: AuthenticatedPrincipal, locale: str = "en"
) -> None:
    if not await _has_ai_advisory_consent(db, principal):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=get_localized_message("consent_ai_advisory_required", locale),
        )


async def _enforce_voice_rate_limit(
    *, principal: AuthenticatedPrincipal, operation: str, settings: Settings
) -> None:
    if not settings.rate_limit_enabled:
        return
    limit = max(1, int(settings.voice_rate_limit))
    retry_after = await _check_rate_limit(
        f"navisure:rl:voice:{operation}:{principal.user_id}",
        limit=limit,
        window_seconds=60,
        settings=settings,
    )
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Voice API rate limit exceeded. Please wait before retrying.",
            headers={"Retry-After": str(retry_after)},
        )


def _raise_http_for_gateway_error(exc: VoiceProviderError) -> None:
    headers = (
        {"Retry-After": str(exc.retry_after_seconds)}
        if exc.retry_after_seconds is not None
        else None
    )
    raise HTTPException(
        status_code=exc.http_status,
        detail=exc.detail,
        headers=headers,
    ) from exc


@router.post("/capabilities")
async def voice_capabilities(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    gateway: Annotated[VoiceSpeechGateway, Depends(get_voice_speech_gateway)],
) -> dict[str, object]:
    """Return actual configured STT/TTS readiness, 9-locale support, and PSTN telephony lock state."""
    cfg = (
        (
            await db.execute(
                text(
                    "SELECT voice_calling_locked FROM public.global_platform_config WHERE config_key = 'default'"
                )
            )
        )
        .mappings()
        .first()
    )
    telephony_locked = True if cfg is None else bool(cfg["voice_calling_locked"])
    ai_consent = await _has_ai_advisory_consent(db, principal)
    return gateway.get_capabilities(
        telephony_locked_in_db=telephony_locked,
        ai_advisory_consent_granted=ai_consent,
    )


@router.post("/transcribe")
async def voice_transcribe(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    gateway: Annotated[VoiceSpeechGateway, Depends(get_voice_speech_gateway)],
    audio: Annotated[UploadFile, File(...)],
    expected_locale: Annotated[str | None, Form()] = None,
    auto_detect: Annotated[bool, Form()] = True,
) -> dict[str, object]:
    """Transcribe in-memory audio across NaviSuRe's 9 supported locales (zero audio retention)."""
    await _require_ai_advisory_consent(
        db, principal, locale=normalize_locale(expected_locale) or "en"
    )
    await _enforce_voice_rate_limit(principal=principal, operation="stt", settings=settings)

    max_bytes = int(settings.voice_max_audio_bytes)
    raw_bytes = await audio.read(max_bytes + 1)
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Audio upload exceeds maximum allowed size of {max_bytes} bytes.",
        )

    try:
        gw_res = await gateway.transcribe(
            audio_bytes=raw_bytes,
            content_type=audio.content_type,
            filename=audio.filename,
            expected_locale=expected_locale,
            auto_detect=auto_detect,
        )
    except VoiceProviderError as exc:
        _raise_http_for_gateway_error(exc)

    res = gw_res.result
    return {
        "transcript": res.transcript,
        "detected_locale": res.detected_locale,
        "expected_locale": res.expected_locale,
        "confidence": res.confidence,
        "script_locale": res.script_locale,
        "provider_used": res.provider_used,
        "model_used": res.model_used,
        "processing_latency_ms": res.processing_latency_ms,
        "language_switched": res.language_switched,
        "fallback_used": gw_res.fallback_used,
    }


@router.post("/synthesize")
async def voice_synthesize(
    payload: VoiceSynthesizeRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_rls_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    gateway: Annotated[VoiceSpeechGateway, Depends(get_voice_speech_gateway)],
) -> Response:
    """Synthesize spoken audio in one of NaviSuRe's 9 supported locales and return binary audio."""
    await _require_ai_advisory_consent(
        db, principal, locale=normalize_locale(payload.locale) or "en"
    )
    await _enforce_voice_rate_limit(principal=principal, operation="tts", settings=settings)

    try:
        gw_res = await gateway.synthesize(
            text=payload.text,
            locale=payload.locale,
            voice_id=payload.voice_id,
        )
    except VoiceProviderError as exc:
        _raise_http_for_gateway_error(exc)

    res = gw_res.result
    headers = {
        "Cache-Control": "no-store",
        "X-Voice-Provider": res.provider_used,
        "X-Voice-Model": res.model_used,
        "X-Voice-Locale": res.locale,
        "X-Voice-Id": res.voice_id,
        "X-Voice-Latency-Ms": str(res.processing_latency_ms),
        "X-Voice-Fallback-Used": "true" if gw_res.fallback_used else "false",
    }
    if res.sample_rate_hz is not None:
        headers["X-Voice-Sample-Rate"] = str(res.sample_rate_hz)

    return Response(
        content=res.audio_bytes,
        media_type=res.content_type,
        headers=headers,
    )
