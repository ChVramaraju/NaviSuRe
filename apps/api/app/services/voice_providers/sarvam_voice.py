"""Sarvam AI STT (`saaras:v3` / `saarika:v2.5`) and TTS (`bulbul:v3` / `bulbul:v4-flash`) adapters."""

from __future__ import annotations

import base64
import re
import time

import httpx

from app.core.config import Settings
from app.services.voice_providers.base import (
    STTResult,
    TTSResult,
    ValidatedAudioInput,
    VoiceProviderError,
    detect_script_locale,
    normalize_locale,
    normalize_navisure_terminology,
    parse_wav_sample_rate,
    prepare_tts_brand_pronunciation,
    to_bcp47_locale,
)

_SHARED_SARVAM_CLIENTS: dict[float, httpx.AsyncClient] = {}


def _get_shared_sarvam_client(timeout_sec: float) -> httpx.AsyncClient:
    key = round(float(timeout_sec), 2)
    client = _SHARED_SARVAM_CLIENTS.get(key)
    if client is None or client.is_closed:
        client = httpx.AsyncClient(
            trust_env=False,
            timeout=timeout_sec,
            limits=httpx.Limits(max_keepalive_connections=12, max_connections=24),
        )
        _SHARED_SARVAM_CLIENTS[key] = client
    return client


async def close_shared_sarvam_clients() -> None:
    """Close pooled Sarvam HTTP clients cleanly during ASGI lifespan shutdown."""
    for key, client in list(_SHARED_SARVAM_CLIENTS.items()):
        _SHARED_SARVAM_CLIENTS.pop(key, None)
        if not client.is_closed:
            await client.aclose()

# Verified classic speakers for `bulbul:v3` (per docs.sarvam.ai)
SARVAM_BULBUL_V3_SPEAKERS: frozenset[str] = frozenset(
    {
        "shubh",
        "ritu",
        "aditya",
        "priya",
        "neha",
        "rahul",
        "pooja",
        "rohan",
        "simran",
        "kavya",
        "amit",
        "dev",
        "ishita",
        "shreya",
        "roopa",
        "manish",
        "anand",
        "tanya",
        "tarun",
        "sunny",
        "mani",
        "gokul",
        "vijay",
        "shruti",
        "suhani",
        "mohit",
        "kavitha",
        "rehan",
        "soham",
        "rupali",
    }
)
_V4_SPEAKER_RE = re.compile(r"^[a-z0-9_]{3,64}$")


def _parse_retry_after(header_val: str | None) -> int | None:
    if not header_val:
        return None
    try:
        val = int(float(header_val.strip()))
        return max(1, val)
    except ValueError:
        return None


def _raise_for_sarvam_http_error(resp: httpx.Response, *, operation: str) -> None:
    code_num = resp.status_code
    retry_after = _parse_retry_after(resp.headers.get("Retry-After"))
    snippet = ""
    try:
        err_json = resp.json()
        if isinstance(err_json, dict):
            msg = err_json.get("message") or err_json.get("error") or err_json.get("detail")
            if msg:
                snippet = str(msg)[:180]
    except Exception:  # noqa: BLE001
        snippet = resp.text[:180]

    if code_num in (401, 403):
        raise VoiceProviderError(
            provider="sarvam",
            code="auth_error",
            detail=f"Sarvam AI {operation} authentication rejected (HTTP {code_num}).",
            recoverable=False,
            http_status=502,
        )
    if code_num in (400, 413, 415, 422):
        raise VoiceProviderError(
            provider="sarvam",
            code="invalid_request",
            detail=f"Sarvam AI {operation} rejected request (HTTP {code_num}): {snippet or 'invalid input'}.",
            recoverable=False,
            http_status=422,
        )
    if code_num == 429:
        raise VoiceProviderError(
            provider="sarvam",
            code="rate_limited",
            detail=f"Sarvam AI {operation} quota/rate limit reached (HTTP 429).",
            recoverable=True,
            http_status=429,
            retry_after_seconds=retry_after,
        )
    raise VoiceProviderError(
        provider="sarvam",
        code="upstream_error",
        detail=f"Sarvam AI {operation} transient failure (HTTP {code_num}): {snippet or 'upstream error'}.",
        recoverable=True,
        http_status=502,
        retry_after_seconds=retry_after,
    )


class SarvamSTTProvider:
    """Official Sarvam AI REST STT adapter (`POST /speech-to-text`)."""

    @property
    def name(self) -> str:
        return "sarvam"

    def __init__(self, settings: Settings, http_client: httpx.AsyncClient | None = None) -> None:
        self._settings = settings
        self._http_client = http_client

    @property
    def model_name(self) -> str:
        return self._settings.sarvam_stt_model.strip() or "saaras:v3"

    def is_configured(self) -> bool:
        return bool(self._settings.sarvam_api_key.strip())

    async def transcribe(
        self,
        *,
        audio: ValidatedAudioInput,
        expected_locale: str | None,
        auto_detect: bool = True,
    ) -> STTResult:
        api_key = self._settings.sarvam_api_key.strip()
        if not api_key:
            raise VoiceProviderError(
                provider=self.name,
                code="unconfigured",
                detail="SARVAM_API_KEY is not configured.",
                recoverable=True,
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

        # Send language_code="unknown" during automatic detection so Sarvam does not force
        # regional or code-mixed Indian speech into the active UI locale (e.g. English).
        form_data: dict[str, str] = {
            "model": self.model_name,
            "language_code": (
                "unknown"
                if auto_detect or not norm_expected
                else to_bcp47_locale(norm_expected)
            ),
        }
        if self.model_name.startswith("saaras:v3") or self.model_name.startswith("saaras:v4"):
            form_data["mode"] = "transcribe"

        endpoint = f"{self._settings.sarvam_base_url.rstrip('/')}/speech-to-text"
        headers = {"api-subscription-key": api_key}
        files = {"file": (audio.filename, audio.audio_bytes, audio.base_mime_type)}

        started = time.perf_counter()
        try:
            client = self._http_client or _get_shared_sarvam_client(
                self._settings.voice_request_timeout_seconds
            )
            resp = await client.post(endpoint, headers=headers, data=form_data, files=files)
        except httpx.TimeoutException as exc:
            raise VoiceProviderError(
                provider=self.name,
                code="timeout",
                detail="Sarvam AI STT request timed out.",
                recoverable=True,
                http_status=504,
            ) from exc
        except httpx.HTTPError as exc:
            raise VoiceProviderError(
                provider=self.name,
                code="upstream_error",
                detail=f"Sarvam AI STT transport error: {type(exc).__name__}.",
                recoverable=True,
                http_status=502,
            ) from exc

        latency_ms = int((time.perf_counter() - started) * 1000)
        if resp.status_code >= 400:
            _raise_for_sarvam_http_error(resp, operation="STT")

        try:
            payload = resp.json()
        except Exception as exc:  # noqa: BLE001
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Sarvam AI STT returned non-JSON response.",
                recoverable=True,
                http_status=502,
            ) from exc

        if not isinstance(payload, dict) or not isinstance(payload.get("transcript"), str):
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Sarvam AI STT response missing 'transcript' field.",
                recoverable=True,
                http_status=502,
            )

        transcript = normalize_navisure_terminology(payload["transcript"].strip())
        raw_lang = payload.get("language_code")
        detected_locale = normalize_locale(str(raw_lang)) if raw_lang else None
        if raw_lang and detected_locale is None:
            raise VoiceProviderError(
                provider=self.name,
                code="unsupported_locale",
                detail=f"Sarvam AI detected unsupported language '{raw_lang}'.",
                recoverable=False,
                http_status=422,
            )

        effective_locale = detected_locale or norm_expected
        raw_prob = payload.get("language_probability")
        confidence: float | None = None
        if isinstance(raw_prob, int | float) and 0.0 <= float(raw_prob) <= 1.0:
            confidence = round(float(raw_prob), 4)

        script_locale = detect_script_locale(transcript, hint_locale=effective_locale)
        if script_locale and script_locale != "en" and detected_locale in (None, "en"):
            detected_locale = script_locale
        language_switched = bool(
            norm_expected and detected_locale and detected_locale != norm_expected
        )
        req_id = payload.get("request_id")

        return STTResult(
            transcript=transcript,
            detected_locale=detected_locale,
            expected_locale=norm_expected,
            confidence=confidence,
            script_locale=script_locale,
            provider_used=self.name,
            model_used=self.model_name,
            processing_latency_ms=latency_ms,
            language_switched=language_switched,
            provider_request_id=str(req_id) if req_id else None,
        )


class SarvamTTSProvider:
    """Official Sarvam AI REST TTS adapter (`POST /text-to-speech`)."""

    @property
    def name(self) -> str:
        return "sarvam"

    def __init__(self, settings: Settings, http_client: httpx.AsyncClient | None = None) -> None:
        self._settings = settings
        self._http_client = http_client

    @property
    def model_name(self) -> str:
        return self._settings.sarvam_tts_model.strip() or "bulbul:v3"

    def is_configured(self) -> bool:
        return bool(self._settings.sarvam_api_key.strip())

    def resolve_speaker(self, requested_voice: str | None) -> str:
        model = self.model_name
        candidate = (requested_voice or "").strip()
        if model.startswith("bulbul:v4"):
            speaker = candidate or (
                self._settings.sarvam_tts_speaker
                if "_" in self._settings.sarvam_tts_speaker
                else "shubh_enhi_ads"
            )
            if not _V4_SPEAKER_RE.fullmatch(speaker):
                raise VoiceProviderError(
                    provider=self.name,
                    code="invalid_request",
                    detail="Invalid Sarvam bulbul:v4 speaker identifier.",
                    recoverable=False,
                    http_status=422,
                )
            return speaker

        speaker = (candidate or self._settings.sarvam_tts_speaker or "shubh").lower()
        if speaker not in SARVAM_BULBUL_V3_SPEAKERS:
            raise VoiceProviderError(
                provider=self.name,
                code="invalid_request",
                detail=f"Unsupported Sarvam {model} speaker '{speaker}'.",
                recoverable=False,
                http_status=422,
            )
        return speaker

    async def synthesize(
        self,
        *,
        text: str,
        locale: str,
        voice_id: str | None = None,
    ) -> TTSResult:
        api_key = self._settings.sarvam_api_key.strip()
        if not api_key:
            raise VoiceProviderError(
                provider=self.name,
                code="unconfigured",
                detail="SARVAM_API_KEY is not configured.",
                recoverable=True,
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
        bcp47 = to_bcp47_locale(norm_locale)
        speaker = self.resolve_speaker(voice_id)

        endpoint = f"{self._settings.sarvam_base_url.rstrip('/')}/text-to-speech"
        headers = {
            "api-subscription-key": api_key,
            "Content-Type": "application/json",
        }
        spoken_text = prepare_tts_brand_pronunciation(text, norm_locale)
        body = {
            "text": spoken_text,
            "target_language_code": bcp47,
            "model": self.model_name,
            "speaker": speaker,
            "speech_sample_rate": 24000,
            "output_audio_codec": "wav",
        }

        started = time.perf_counter()
        try:
            client = self._http_client or _get_shared_sarvam_client(
                self._settings.voice_request_timeout_seconds
            )
            resp = await client.post(endpoint, headers=headers, json=body)
        except httpx.TimeoutException as exc:
            raise VoiceProviderError(
                provider=self.name,
                code="timeout",
                detail="Sarvam AI TTS request timed out.",
                recoverable=True,
                http_status=504,
            ) from exc
        except httpx.HTTPError as exc:
            raise VoiceProviderError(
                provider=self.name,
                code="upstream_error",
                detail=f"Sarvam AI TTS transport error: {type(exc).__name__}.",
                recoverable=True,
                http_status=502,
            ) from exc

        latency_ms = int((time.perf_counter() - started) * 1000)
        if resp.status_code >= 400:
            _raise_for_sarvam_http_error(resp, operation="TTS")

        try:
            payload = resp.json()
        except Exception as exc:  # noqa: BLE001
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Sarvam AI TTS returned non-JSON response.",
                recoverable=True,
                http_status=502,
            ) from exc

        audios = payload.get("audios") if isinstance(payload, dict) else None
        if not isinstance(audios, list) or not audios or not isinstance(audios[0], str):
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Sarvam AI TTS response missing 'audios' payload.",
                recoverable=True,
                http_status=502,
            )

        try:
            audio_bytes = base64.b64decode(audios[0], validate=True)
        except Exception as exc:  # noqa: BLE001
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Sarvam AI TTS returned invalid base64 audio bytes.",
                recoverable=True,
                http_status=502,
            ) from exc

        if len(audio_bytes) < 44:
            raise VoiceProviderError(
                provider=self.name,
                code="malformed_response",
                detail="Sarvam AI TTS returned empty audio bytes.",
                recoverable=True,
                http_status=502,
            )

        req_id = payload.get("request_id")
        return TTSResult(
            audio_bytes=audio_bytes,
            content_type="audio/wav",
            locale=norm_locale,
            provider_used=self.name,
            model_used=self.model_name,
            voice_id=speaker,
            processing_latency_ms=latency_ms,
            sample_rate_hz=parse_wav_sample_rate(audio_bytes) or 24000,
            provider_request_id=str(req_id) if req_id else None,
        )
