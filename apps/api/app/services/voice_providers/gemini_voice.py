"""Gemini STT (`gemini-3.5-flash-lite`) and TTS (`gemini-3.8-flash-lite-tts`) fallback adapters."""

from __future__ import annotations

import asyncio
import json
import re
import time
from collections.abc import Callable
from typing import Any

from google import genai
from google.genai import types

from app.core.config import Settings
from app.services.voice_providers.base import (
    LOCALE_DISPLAY_NAMES,
    SUPPORTED_VOICE_LOCALES,
    STTResult,
    TTSResult,
    ValidatedAudioInput,
    VoiceProviderError,
    detect_script_locale,
    normalize_locale,
    normalize_navisure_terminology,
    parse_wav_sample_rate,
    prepare_tts_brand_pronunciation,
    wrap_pcm16_wav,
)

_CACHED_GEMINI_CLIENTS: dict[tuple[str, int], genai.Client] = {}

GEMINI_PREBUILT_VOICES: frozenset[str] = frozenset(
    {"Kore", "Aoede", "Charon", "Fenrir", "Puck", "Leda", "Orus", "Zephyr"}
)


def _extract_gemini_retry_after(err_str: str) -> int | None:
    m = re.search(r"retry\s+in\s+([\d.]+)s|retryDelay[\"']?\s*:\s*[\"']([\d.]+)s", err_str, re.I)
    if not m:
        return None
    raw = m.group(1) or m.group(2)
    try:
        return max(1, int(float(raw)))
    except ValueError:
        return None


def _classify_gemini_exception(exc: Exception, *, operation: str) -> VoiceProviderError:
    err_str = str(exc)
    low = err_str.lower()
    if any(tok in low for tok in ("api_key_invalid", "invalid api key", "permission_denied", "401", "403", "unauthenticated")):
        return VoiceProviderError(
            provider="gemini",
            code="auth_error",
            detail=f"Gemini {operation} authentication rejected.",
            recoverable=False,
            http_status=502,
        )
    if "429" in low or "resource_exhausted" in low or "quota" in low:
        return VoiceProviderError(
            provider="gemini",
            code="rate_limited",
            detail=f"Gemini {operation} rate limit or quota exceeded (HTTP 429).",
            recoverable=True,
            http_status=429,
            retry_after_seconds=_extract_gemini_retry_after(err_str),
        )
    if "504" in low or "deadline_exceeded" in low or "timed out" in low or isinstance(exc, TimeoutError):
        return VoiceProviderError(
            provider="gemini",
            code="timeout",
            detail=f"Gemini {operation} request timed out.",
            recoverable=True,
            http_status=504,
        )
    if "400" in low or "invalid_argument" in low:
        return VoiceProviderError(
            provider="gemini",
            code="invalid_request",
            detail=f"Gemini {operation} rejected input payload.",
            recoverable=False,
            http_status=422,
        )
    return VoiceProviderError(
        provider="gemini",
        code="upstream_error",
        detail=f"Gemini {operation} upstream error ({type(exc).__name__}).",
        recoverable=True,
        http_status=502,
    )


def _default_gemini_client_factory(api_key: str, timeout_ms: int) -> Any:
    bounded_ms = max(10000, timeout_ms)
    key = (api_key, bounded_ms)
    client = _CACHED_GEMINI_CLIENTS.get(key)
    if client is None:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(api_version="v1beta", timeout=bounded_ms),
        )
        _CACHED_GEMINI_CLIENTS[key] = client
    return client


def _parse_stt_json(raw_text: str) -> tuple[str, str]:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.I | re.S).strip()
    try:
        parsed = json.loads(cleaned)
    except Exception:
        match = re.search(r"\{.*\}", cleaned, flags=re.S)
        if not match:
            raise VoiceProviderError(
                provider="gemini",
                code="malformed_response",
                detail="Gemini STT returned non-JSON output.",
                recoverable=True,
                http_status=502,
            ) from None
        parsed = json.loads(match.group(0))

    if not isinstance(parsed, dict):
        raise VoiceProviderError(
            provider="gemini",
            code="malformed_response",
            detail="Gemini STT JSON payload must be an object.",
            recoverable=True,
            http_status=502,
        )
    lang = str(parsed.get("lang") or "").strip()
    transcript = str(parsed.get("transcript") or parsed.get("text") or "").strip()
    return lang, transcript


class GeminiSTTProvider:
    """Gemini Multimodal Audio STT adapter (`gemini-3.5-flash-lite`)."""

    @property
    def name(self) -> str:
        return "gemini"

    def __init__(
        self,
        settings: Settings,
        client_factory: Callable[[str, int], Any] | None = None,
    ) -> None:
        self._settings = settings
        self._client_factory = client_factory or _default_gemini_client_factory

    @property
    def model_name(self) -> str:
        return self._settings.gemini_stt_model.strip() or "gemini-3.5-flash-lite"

    def is_configured(self) -> bool:
        return bool(self._settings.gemini_api_key.strip())

    async def transcribe(
        self,
        *,
        audio: ValidatedAudioInput,
        expected_locale: str | None,
    ) -> STTResult:
        api_key = self._settings.gemini_api_key.strip()
        if not api_key:
            raise VoiceProviderError(
                provider=self.name,
                code="unconfigured",
                detail="GEMINI_API_KEY is not configured.",
                recoverable=False,
                http_status=503,
            )

        norm_expected = normalize_locale(expected_locale) if expected_locale else None
        if expected_locale and norm_expected is None:
            raise VoiceProviderError(
                provider=self.name,
                code="unsupported_locale",
                detail=f"Unsupported expected_locale '{expected_locale}'.",
                recoverable=False,
                http_status=422,
            )

        hint_clause = (
            f"UI reference language is {norm_expected} ({LOCALE_DISPLAY_NAMES[norm_expected]}), "
            "ONLY as a weak tie-breaker for ambiguous words. If the speaker actually uses another language "
            "(such as Telugu, Hindi, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati, or code-mixed regional+English), "
            "report that actual spoken language code and write it in its native script while keeping English financial words verbatim."
            if norm_expected
            else (
                "Detect the primary spoken language automatically without bias toward English. "
                "Write regional speech in its native script and preserve English insurance/financial words verbatim; "
                "NEVER translate regional speech into English."
            )
        )
        prompt = (
            "Transcribe the spoken audio accurately verbatim without translating or altering numbers, currency figures, or product names. "
            f"Supported language codes are ONLY: {', '.join(SUPPORTED_VOICE_LOCALES)}. "
            f"{hint_clause} "
            "If speech is primarily a language NOT in those 9 codes, set lang to 'unsupported'. "
            "If there is no intelligible speech, return empty transcript. "
            'Respond strictly with JSON {"lang":"<code_or_unsupported>","transcript":"<text>"}.'
        )

        timeout_sec = max(10.0, float(self._settings.voice_request_timeout_seconds))
        timeout_ms = int(timeout_sec * 1000)
        client = self._client_factory(api_key, timeout_ms)

        def _invoke() -> Any:
            return client.models.generate_content(
                model=self.model_name,
                contents=[
                    types.Part.from_bytes(data=audio.audio_bytes, mime_type=audio.base_mime_type),
                    prompt,
                ],
            )

        started = time.perf_counter()
        try:
            resp = await asyncio.wait_for(asyncio.to_thread(_invoke), timeout=timeout_sec)
        except Exception as exc:
            raise _classify_gemini_exception(exc, operation="STT") from exc

        latency_ms = int((time.perf_counter() - started) * 1000)
        raw_text = (getattr(resp, "text", None) or "").strip()
        if not raw_text:
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Gemini STT returned empty response text.",
                recoverable=True,
                http_status=502,
            )

        raw_lang, raw_transcript = _parse_stt_json(raw_text)
        transcript = normalize_navisure_terminology(raw_transcript)
        if raw_lang.lower() == "unsupported":
            raise VoiceProviderError(
                provider=self.name,
                code="unsupported_locale",
                detail="Spoken audio appears to use an unsupported language outside NaviSuRe's 9 locales.",
                recoverable=False,
                http_status=422,
            )

        detected_locale = normalize_locale(raw_lang) if raw_lang else None
        if raw_lang and detected_locale is None:
            raise VoiceProviderError(
                provider=self.name,
                code="unsupported_locale",
                detail=f"Gemini STT detected unsupported language '{raw_lang}'.",
                recoverable=False,
                http_status=422,
            )

        effective_locale = detected_locale or norm_expected
        script_locale = detect_script_locale(transcript, hint_locale=effective_locale)
        if script_locale and script_locale != "en" and detected_locale in (None, "en"):
            detected_locale = script_locale
        language_switched = bool(
            norm_expected and detected_locale and detected_locale != norm_expected
        )
        # Gemini does not expose calibrated acoustic posterior probability; never fabricate one.
        return STTResult(
            transcript=transcript,
            detected_locale=detected_locale,
            expected_locale=norm_expected,
            confidence=None,
            script_locale=script_locale,
            provider_used=self.name,
            model_used=self.model_name,
            processing_latency_ms=latency_ms,
            language_switched=language_switched,
            provider_request_id=getattr(resp, "response_id", None),
        )


class GeminiTTSProvider:
    """Gemini TTS fallback adapter (`gemini-3.8-flash-lite-tts`)."""

    @property
    def name(self) -> str:
        return "gemini"

    def __init__(
        self,
        settings: Settings,
        client_factory: Callable[[str, int], Any] | None = None,
    ) -> None:
        self._settings = settings
        self._client_factory = client_factory or _default_gemini_client_factory

    @property
    def model_name(self) -> str:
        return self._settings.gemini_tts_model.strip() or "gemini-3.8-flash-lite-tts"

    def is_configured(self) -> bool:
        return bool(self._settings.gemini_api_key.strip())

    def resolve_voice_name(self, requested_voice: str | None) -> str:
        candidate = (requested_voice or self._settings.gemini_tts_voice_name or "Kore").strip()
        if candidate not in GEMINI_PREBUILT_VOICES:
            raise VoiceProviderError(
                provider=self.name,
                code="invalid_request",
                detail=f"Unsupported Gemini prebuilt voice '{candidate}'.",
                recoverable=False,
                http_status=422,
            )
        return candidate

    async def synthesize(
        self,
        *,
        text: str,
        locale: str,
        voice_id: str | None = None,
    ) -> TTSResult:
        api_key = self._settings.gemini_api_key.strip()
        if not api_key:
            raise VoiceProviderError(
                provider=self.name,
                code="unconfigured",
                detail="GEMINI_API_KEY is not configured.",
                recoverable=False,
                http_status=503,
            )

        norm_locale = normalize_locale(locale)
        if norm_locale is None:
            raise VoiceProviderError(
                provider=self.name,
                code="unsupported_locale",
                detail=f"Unsupported TTS locale '{locale}'.",
                recoverable=False,
                http_status=422,
            )

        voice_name = self.resolve_voice_name(voice_id)
        timeout_sec = max(10.0, float(self._settings.voice_request_timeout_seconds))
        timeout_ms = int(timeout_sec * 1000)
        client = self._client_factory(api_key, timeout_ms)

        spoken_text = prepare_tts_brand_pronunciation(text, norm_locale)

        def _invoke() -> Any:
            return client.models.generate_content(
                model=self.model_name,
                contents=spoken_text,
                config=types.GenerateContentConfig(
                    response_modalities=["AUDIO"],
                    speech_config=types.SpeechConfig(
                        voice_config=types.VoiceConfig(
                            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name)
                        )
                    ),
                ),
            )

        started = time.perf_counter()
        try:
            resp = await asyncio.wait_for(asyncio.to_thread(_invoke), timeout=timeout_sec)
        except Exception as exc:
            raise _classify_gemini_exception(exc, operation="TTS") from exc

        latency_ms = int((time.perf_counter() - started) * 1000)
        candidates = getattr(resp, "candidates", None) or []
        parts = (
            candidates[0].content.parts
            if candidates and getattr(candidates[0], "content", None) and getattr(candidates[0].content, "parts", None)
            else []
        )
        audio_bytes = b""
        mime_type = "audio/wav"
        for part in parts:
            inline = getattr(part, "inline_data", None)
            if inline and getattr(inline, "data", None):
                audio_bytes = bytes(inline.data)
                mime_type = str(getattr(inline, "mime_type", None) or "audio/wav")
                break

        if not audio_bytes:
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Gemini TTS response contained no inline audio payload.",
                recoverable=True,
                http_status=502,
            )

        if "pcm" in mime_type.lower() or "l16" in mime_type.lower():
            audio_bytes = wrap_pcm16_wav(audio_bytes, sample_rate_hz=24000, channels=1)
            mime_type = "audio/wav"

        return TTSResult(
            audio_bytes=audio_bytes,
            content_type=mime_type.split(";", 1)[0].strip().lower() or "audio/wav",
            locale=norm_locale,
            provider_used=self.name,
            model_used=self.model_name,
            voice_id=voice_name,
            processing_latency_ms=latency_ms,
            sample_rate_hz=parse_wav_sample_rate(audio_bytes) or 24000,
            provider_request_id=getattr(resp, "response_id", None),
        )
