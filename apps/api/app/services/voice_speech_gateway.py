"""Provider-abstracted Multilingual Voice Speech Gateway (Sarvam Primary + Gemini Fallback)."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass

from app.core.config import Settings
from app.services.voice_providers.base import (
    LOCALE_TO_BCP47,
    SUPPORTED_VOICE_LOCALES,
    STTProvider,
    STTResult,
    TTSProvider,
    TTSResult,
    VoiceProviderError,
    detect_script_locale,
    normalize_locale,
    sanitize_text_for_speech,
    validate_audio_upload,
)
from app.services.voice_providers.gemini_voice import GeminiSTTProvider, GeminiTTSProvider
from app.services.voice_providers.sarvam_voice import SarvamSTTProvider, SarvamTTSProvider

logger = logging.getLogger("navisure.voice_gateway")


@dataclass(frozen=True, slots=True)
class GatewaySTTResponse:
    result: STTResult
    fallback_used: bool
    primary_provider: str
    primary_failure_code: str | None = None


@dataclass(frozen=True, slots=True)
class GatewayTTSResponse:
    result: TTSResult
    fallback_used: bool
    primary_provider: str
    primary_failure_code: str | None = None


class VoiceSpeechGateway:
    """Orchestrates validated in-memory STT/TTS turns with explicit recoverable fallback."""

    def __init__(
        self,
        settings: Settings,
        *,
        stt_providers: dict[str, STTProvider] | None = None,
        tts_providers: dict[str, TTSProvider] | None = None,
    ) -> None:
        self._settings = settings
        self._stt_providers: dict[str, STTProvider] = stt_providers or {
            "sarvam": SarvamSTTProvider(settings),
            "gemini": GeminiSTTProvider(settings),
        }
        self._tts_providers: dict[str, TTSProvider] = tts_providers or {
            "sarvam": SarvamTTSProvider(settings),
            "gemini": GeminiTTSProvider(settings),
        }

    def _resolve_chain(self, mode: str) -> tuple[str, str | None]:
        if mode == "stt":
            primary = (self._settings.voice_stt_provider or "sarvam").strip().lower()
            fallback = (self._settings.voice_fallback_stt_provider or "gemini").strip().lower()
        else:
            primary = (self._settings.voice_tts_provider or "sarvam").strip().lower()
            fallback = (self._settings.voice_fallback_tts_provider or "gemini").strip().lower()
        if not fallback or fallback == primary:
            return primary, None
        return primary, fallback

    def get_capabilities(
        self,
        *,
        telephony_locked_in_db: bool = True,
        ai_advisory_consent_granted: bool | None = None,
    ) -> dict[str, object]:
        primary_stt, fallback_stt = self._resolve_chain("stt")
        primary_tts, fallback_tts = self._resolve_chain("tts")

        readiness: dict[str, dict[str, object]] = {}
        for pname in ("sarvam", "gemini"):
            stt_p = self._stt_providers.get(pname)
            tts_p = self._tts_providers.get(pname)
            stt_ready = bool(stt_p and stt_p.is_configured())
            tts_ready = bool(tts_p and tts_p.is_configured())
            readiness[pname] = {
                "configured": stt_ready or tts_ready,
                "stt_ready": stt_ready,
                "tts_ready": tts_ready,
                "stt_model": stt_p.model_name if stt_p else None,
                "tts_model": tts_p.model_name if tts_p else None,
                "reason": (
                    "Credentials configured and provider adapter ready."
                    if (stt_ready or tts_ready)
                    else (
                        "SARVAM_API_KEY is not configured in backend settings."
                        if pname == "sarvam"
                        else "GEMINI_API_KEY is not configured in backend settings."
                    )
                ),
            }

        stt_available = bool(
            self._settings.voice_interaction_enabled
            and (
                (primary_stt in self._stt_providers and self._stt_providers[primary_stt].is_configured())
                or (
                    fallback_stt is not None
                    and fallback_stt in self._stt_providers
                    and self._stt_providers[fallback_stt].is_configured()
                )
            )
        )
        tts_available = bool(
            self._settings.voice_interaction_enabled
            and (
                (primary_tts in self._tts_providers and self._tts_providers[primary_tts].is_configured())
                or (
                    fallback_tts is not None
                    and fallback_tts in self._tts_providers
                    and self._tts_providers[fallback_tts].is_configured()
                )
            )
        )

        limitations: list[str] = [
            "PSTN inbound/outbound telephony calling remains compliance-locked independently of in-browser AI voice.",
            "In-memory speech processing only: raw audio uploads are never persisted to storage or logs.",
        ]
        if not readiness["sarvam"]["configured"]:
            limitations.append(
                "Sarvam AI primary credentials (SARVAM_API_KEY) are not configured; eligible calls fall back to Gemini if configured."
            )
        if readiness["gemini"]["configured"]:
            limitations.append(
                "Gemini TTS free-tier keys enforce strict per-minute request quotas (429 rate limits may occur under burst traffic)."
            )

        telephony_enabled = bool(
            self._settings.telephony_provider_enabled and not telephony_locked_in_db
        )

        return {
            "browser_ai_voice_enabled": bool(
                self._settings.voice_interaction_enabled and (stt_available or tts_available)
            ),
            "telephony_pstn_enabled": telephony_enabled,
            "stt_available": stt_available,
            "tts_available": tts_available,
            "primary_stt_provider": primary_stt,
            "primary_tts_provider": primary_tts,
            "fallback_stt_provider": fallback_stt,
            "fallback_tts_provider": fallback_tts,
            "supported_locales": list(SUPPORTED_VOICE_LOCALES),
            "locale_bcp47_map": dict(LOCALE_TO_BCP47),
            "required_consent": "ai_advisory",
            "ai_advisory_consent_granted": ai_advisory_consent_granted,
            "provider_readiness": readiness,
            "limitations": limitations,
        }

    @staticmethod
    def _finalize_stt_result(res: STTResult, norm_expected: str | None) -> STTResult:
        script_loc = detect_script_locale(
            res.transcript,
            hint_locale=res.detected_locale or norm_expected,
        )
        detected = res.detected_locale
        if script_loc and script_loc != "en" and detected in (None, "en"):
            detected = script_loc
        switched = bool(norm_expected and detected and detected != norm_expected)
        return STTResult(
            transcript=res.transcript,
            detected_locale=detected,
            expected_locale=norm_expected,
            confidence=res.confidence,
            script_locale=script_loc or res.script_locale,
            provider_used=res.provider_used,
            model_used=res.model_used,
            processing_latency_ms=res.processing_latency_ms,
            language_switched=switched,
            provider_request_id=res.provider_request_id,
        )

    async def transcribe(
        self,
        *,
        audio_bytes: bytes,
        content_type: str | None,
        filename: str | None,
        expected_locale: str | None = None,
        auto_detect: bool = True,
    ) -> GatewaySTTResponse:
        if not self._settings.voice_interaction_enabled:
            raise VoiceProviderError(
                provider="gateway",
                code="disabled",
                detail="In-browser AI voice interaction is currently disabled by server configuration.",
                recoverable=False,
                http_status=503,
            )

        norm_expected: str | None = None
        if expected_locale and expected_locale.strip().lower() not in ("auto", "unknown"):
            norm_expected = normalize_locale(expected_locale)
            if norm_expected is None:
                raise VoiceProviderError(
                    provider="gateway",
                    code="unsupported_locale",
                    detail=f"Unsupported locale '{expected_locale}'.",
                    recoverable=False,
                    http_status=422,
                )

        validated = validate_audio_upload(
            audio_bytes=audio_bytes,
            content_type=content_type,
            filename=filename,
            max_bytes=int(self._settings.voice_max_audio_bytes),
            max_duration_seconds=float(self._settings.voice_max_duration_seconds),
        )

        primary_name, fallback_name = self._resolve_chain("stt")
        primary = self._stt_providers.get(primary_name)
        fallback = self._stt_providers.get(fallback_name) if fallback_name else None

        provider_expected = None if auto_detect else norm_expected
        primary_failure: VoiceProviderError | None = None
        if primary is not None:
            if not primary.is_configured():
                primary_failure = VoiceProviderError(
                    provider=primary_name,
                    code="unconfigured",
                    detail=f"Primary STT provider '{primary_name}' is not configured.",
                    recoverable=True,
                    http_status=503,
                )
            else:
                try:
                    raw_res = await primary.transcribe(audio=validated, expected_locale=provider_expected)
                    res = self._finalize_stt_result(raw_res, norm_expected)
                    logger.info(
                        "voice_stt_completed provider=%s fallback_used=false latency_ms=%d locale=%s",
                        res.provider_used,
                        res.processing_latency_ms,
                        res.detected_locale or "unknown",
                    )
                    return GatewaySTTResponse(
                        result=res,
                        fallback_used=False,
                        primary_provider=primary_name,
                    )
                except VoiceProviderError as exc:
                    if not exc.recoverable or fallback is None:
                        raise
                    primary_failure = exc
                    logger.warning(
                        "voice_stt_primary_recoverable_failure provider=%s code=%s",
                        primary_name,
                        exc.code,
                    )
        elif fallback is None:
            raise VoiceProviderError(
                provider="gateway",
                code="unconfigured",
                detail=f"No STT provider registered for '{primary_name}'.",
                recoverable=False,
                http_status=503,
            )

        if fallback is None or not fallback.is_configured():
            if primary_failure is not None:
                raise primary_failure
            raise VoiceProviderError(
                provider="gateway",
                code="unconfigured",
                detail="Neither primary nor fallback STT provider is configured.",
                recoverable=False,
                http_status=503,
            )

        try:
            raw_fb = await fallback.transcribe(audio=validated, expected_locale=provider_expected)
            fb_res = self._finalize_stt_result(raw_fb, norm_expected)
            logger.info(
                "voice_stt_completed provider=%s fallback_used=true primary_code=%s latency_ms=%d locale=%s",
                fb_res.provider_used,
                primary_failure.code if primary_failure else "none",
                fb_res.processing_latency_ms,
                fb_res.detected_locale or "unknown",
            )
            return GatewaySTTResponse(
                result=fb_res,
                fallback_used=True,
                primary_provider=primary_name,
                primary_failure_code=primary_failure.code if primary_failure else None,
            )
        except VoiceProviderError as fb_exc:
            if primary_failure is not None and primary_failure.code != "unconfigured":
                retry_after = max(
                    primary_failure.retry_after_seconds or 0,
                    fb_exc.retry_after_seconds or 0,
                ) or None
                raise VoiceProviderError(
                    provider="gateway",
                    code=fb_exc.code if fb_exc.code == "rate_limited" else "upstream_error",
                    detail=(
                        f"Both STT providers failed (primary {primary_name}: {primary_failure.code}; "
                        f"fallback {fallback.name}: {fb_exc.code})."
                    ),
                    recoverable=False,
                    http_status=429 if fb_exc.code == "rate_limited" else fb_exc.http_status,
                    retry_after_seconds=retry_after,
                ) from fb_exc
            raise

    async def synthesize(
        self,
        *,
        text: str,
        locale: str,
        voice_id: str | None = None,
    ) -> GatewayTTSResponse:
        if not self._settings.voice_interaction_enabled:
            raise VoiceProviderError(
                provider="gateway",
                code="disabled",
                detail="In-browser AI voice interaction is currently disabled by server configuration.",
                recoverable=False,
                http_status=503,
            )

        norm_locale = normalize_locale(locale)
        if norm_locale is None:
            raise VoiceProviderError(
                provider="gateway",
                code="unsupported_locale",
                detail=f"Unsupported TTS locale '{locale}'.",
                recoverable=False,
                http_status=422,
            )

        clean_text = sanitize_text_for_speech(text, max_chars=int(self._settings.voice_max_tts_chars))
        primary_name, fallback_name = self._resolve_chain("tts")
        primary = self._tts_providers.get(primary_name)
        fallback = self._tts_providers.get(fallback_name) if fallback_name else None

        started = time.perf_counter()
        primary_failure: VoiceProviderError | None = None
        if primary is not None:
            if not primary.is_configured():
                primary_failure = VoiceProviderError(
                    provider=primary_name,
                    code="unconfigured",
                    detail=f"Primary TTS provider '{primary_name}' is not configured.",
                    recoverable=True,
                    http_status=503,
                )
            else:
                try:
                    res = await primary.synthesize(
                        text=clean_text, locale=norm_locale, voice_id=voice_id
                    )
                    logger.info(
                        "voice_tts_completed provider=%s fallback_used=false latency_ms=%d locale=%s",
                        res.provider_used,
                        res.processing_latency_ms,
                        res.locale,
                    )
                    return GatewayTTSResponse(
                        result=res,
                        fallback_used=False,
                        primary_provider=primary_name,
                    )
                except VoiceProviderError as exc:
                    if not exc.recoverable or fallback is None:
                        raise
                    primary_failure = exc
                    logger.warning(
                        "voice_tts_primary_recoverable_failure provider=%s code=%s",
                        primary_name,
                        exc.code,
                    )
        elif fallback is None:
            raise VoiceProviderError(
                provider="gateway",
                code="unconfigured",
                detail=f"No TTS provider registered for '{primary_name}'.",
                recoverable=False,
                http_status=503,
            )

        if fallback is None or not fallback.is_configured():
            if primary_failure is not None:
                raise primary_failure
            raise VoiceProviderError(
                provider="gateway",
                code="unconfigured",
                detail="Neither primary nor fallback TTS provider is configured.",
                recoverable=False,
                http_status=503,
            )

        # Do not forward a Sarvam-only speaker ID when falling back to Gemini.
        fb_voice_id = voice_id if fallback.name == primary_name else None
        try:
            fb_res = await fallback.synthesize(
                text=clean_text, locale=norm_locale, voice_id=fb_voice_id
            )
            total_ms = int((time.perf_counter() - started) * 1000)
            logger.info(
                "voice_tts_completed provider=%s fallback_used=true primary_code=%s latency_ms=%d locale=%s",
                fb_res.provider_used,
                primary_failure.code if primary_failure else "none",
                total_ms,
                fb_res.locale,
            )
            return GatewayTTSResponse(
                result=fb_res,
                fallback_used=True,
                primary_provider=primary_name,
                primary_failure_code=primary_failure.code if primary_failure else None,
            )
        except VoiceProviderError as fb_exc:
            if primary_failure is not None and primary_failure.code != "unconfigured":
                retry_after = max(
                    primary_failure.retry_after_seconds or 0,
                    fb_exc.retry_after_seconds or 0,
                ) or None
                raise VoiceProviderError(
                    provider="gateway",
                    code=fb_exc.code if fb_exc.code == "rate_limited" else "upstream_error",
                    detail=(
                        f"Both TTS providers failed (primary {primary_name}: {primary_failure.code}; "
                        f"fallback {fallback.name}: {fb_exc.code})."
                    ),
                    recoverable=False,
                    http_status=429 if fb_exc.code == "rate_limited" else fb_exc.http_status,
                    retry_after_seconds=retry_after,
                ) from fb_exc
            raise
