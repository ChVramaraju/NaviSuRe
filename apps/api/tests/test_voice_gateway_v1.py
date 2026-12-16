"""Comprehensive V1 Multilingual Voice Gateway Tests (Mocked Providers, Validation & PostgreSQL Security)."""

from __future__ import annotations

import base64
import io
import json
import logging
import math
import struct
import wave
from types import SimpleNamespace
from typing import Any

import httpx
import pytest

from app.core.config import Settings
from app.core.rate_limit import clear_in_memory_rate_limit_state
from app.main import create_app
from app.services.voice_providers.base import (
    SUPPORTED_VOICE_LOCALES,
    VoiceProviderError,
    normalize_locale,
    normalize_navisure_terminology,
    prepare_tts_brand_pronunciation,
    sanitize_text_for_speech,
    to_bcp47_locale,
    validate_audio_upload,
)
from app.services.voice_providers.gemini_voice import GeminiSTTProvider, GeminiTTSProvider
from app.services.voice_providers.sarvam_voice import SarvamSTTProvider, SarvamTTSProvider
from app.services.voice_speech_gateway import VoiceSpeechGateway
from conftest import mint_test_jwt, psql_exec


def _make_wav_bytes(*, duration_sec: float = 0.25, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    n_frames = int(duration_sec * sample_rate)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(
            b"".join(
                struct.pack("<h", int(3000 * math.sin(2 * math.pi * 440 * i / sample_rate)))
                for i in range(n_frames)
            )
        )
    return buf.getvalue()


def _voice_settings(**overrides: Any) -> Settings:
    base = dict(
        app_env="test",
        sarvam_api_key="test-sarvam-secret-value",
        gemini_api_key="test-gemini-secret-value",
        voice_interaction_enabled=True,
        voice_stt_provider="sarvam",
        voice_tts_provider="sarvam",
        voice_fallback_stt_provider="gemini",
        voice_fallback_tts_provider="gemini",
        voice_rate_limit=20,
        rate_limit_enabled=True,
    )
    base.update(overrides)
    return Settings(**base)


def test_nine_locale_mapping_and_unsupported_rejection() -> None:
    expected = {
        "en": "en-IN",
        "hi": "hi-IN",
        "te": "te-IN",
        "ta": "ta-IN",
        "kn": "kn-IN",
        "ml": "ml-IN",
        "bn": "bn-IN",
        "mr": "mr-IN",
        "gu": "gu-IN",
    }
    assert set(SUPPORTED_VOICE_LOCALES) == set(expected)
    for loc, bcp47 in expected.items():
        assert normalize_locale(loc) == loc
        assert normalize_locale(bcp47) == loc
        assert to_bcp47_locale(loc) == bcp47

    assert normalize_locale("fr-FR") is None
    assert normalize_locale("od-IN") is None
    with pytest.raises(VoiceProviderError) as exc_info:
        to_bcp47_locale("fr-FR")
    assert exc_info.value.code == "unsupported_locale"


def test_audio_validation_and_tts_text_sanitization() -> None:
    valid_wav = _make_wav_bytes(duration_sec=0.2)
    validated = validate_audio_upload(
        audio_bytes=valid_wav,
        content_type="audio/wav",
        filename="sample.wav",
        max_bytes=1024 * 1024,
        max_duration_seconds=30.0,
    )
    assert validated.base_mime_type == "audio/wav"
    assert validated.duration_seconds == pytest.approx(0.2, abs=0.02)

    # Unsupported MIME rejected
    with pytest.raises(VoiceProviderError) as mime_err:
        validate_audio_upload(
            audio_bytes=valid_wav,
            content_type="text/plain",
            filename="evil.txt",
            max_bytes=1024 * 1024,
            max_duration_seconds=30.0,
        )
    assert mime_err.value.http_status == 415

    # Empty / tiny / spoofed header rejected
    for bad_bytes, ct in [
        (b"", "audio/wav"),
        (b"tiny", "audio/wav"),
        (b"NOT_A_WAV_HEADER" * 5, "audio/wav"),
        (b"NOT_WEBM_HEADER" * 5, "audio/webm;codecs=opus"),
    ]:
        with pytest.raises(VoiceProviderError) as fmt_err:
            validate_audio_upload(
                audio_bytes=bad_bytes,
                content_type=ct,
                filename="bad.bin",
                max_bytes=1024 * 1024,
                max_duration_seconds=30.0,
            )
        assert fmt_err.value.http_status == 422

    # Oversized upload rejected
    with pytest.raises(VoiceProviderError) as size_err:
        validate_audio_upload(
            audio_bytes=valid_wav,
            content_type="audio/wav",
            filename="big.wav",
            max_bytes=100,
            max_duration_seconds=30.0,
        )
    assert size_err.value.http_status == 413

    # Long WAV duration rejected
    long_wav = _make_wav_bytes(duration_sec=2.0, sample_rate=8000)
    with pytest.raises(VoiceProviderError) as dur_err:
        validate_audio_upload(
            audio_bytes=long_wav,
            content_type="audio/wav",
            filename="long.wav",
            max_bytes=1024 * 1024,
            max_duration_seconds=1.0,
        )
    assert dur_err.value.http_status == 422

    # Speech text sanitizer strips markdown without altering financial numbers/names
    sanitized = sanitize_text_for_speech(
        "**Suraksha Horizon** recommends ₹1,50,00,000 cover under [Section 4.3](https://example.com).",
        max_chars=1500,
    )
    assert "Suraksha Horizon" in sanitized
    assert "₹1,50,00,000" in sanitized
    assert "Section 4.3" in sanitized
    assert "https://" not in sanitized
    assert "**" not in sanitized


async def test_sarvam_stt_and_tts_adapters_mocked_http() -> None:
    wav_bytes = _make_wav_bytes()

    async def stt_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("api-subscription-key") == "test-sarvam-secret-value"
        assert request.url.path == "/speech-to-text"
        return httpx.Response(
            200,
            json={
                "request_id": "req-sarvam-stt-1",
                "transcript": "నమస్కారం, నాకు టర్మ్ ప్లాన్ వివరాలు కావాలి",
                "language_code": "te-IN",
                "language_probability": 0.96,
            },
        )

    async def tts_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("api-subscription-key") == "test-sarvam-secret-value"
        assert request.url.path == "/text-to-speech"
        payload = json.loads(request.content.decode("utf-8"))
        assert payload["target_language_code"] == "hi-IN"
        assert payload["model"] == "bulbul:v3"
        assert payload["speaker"] == "shubh"
        b64 = base64.b64encode(wav_bytes).decode("ascii")
        return httpx.Response(
            200,
            json={"request_id": "req-sarvam-tts-1", "audios": [b64]},
        )

    settings = _voice_settings()
    stt_client = httpx.AsyncClient(transport=httpx.MockTransport(stt_handler))
    tts_client = httpx.AsyncClient(transport=httpx.MockTransport(tts_handler))
    try:
        stt = SarvamSTTProvider(settings, http_client=stt_client)
        audio = validate_audio_upload(
            audio_bytes=wav_bytes,
            content_type="audio/wav",
            filename="te.wav",
            max_bytes=1024 * 1024,
            max_duration_seconds=30.0,
        )
        stt_res = await stt.transcribe(audio=audio, expected_locale="en")
        assert stt_res.provider_used == "sarvam"
        assert stt_res.detected_locale == "te"
        assert stt_res.script_locale == "te"
        assert stt_res.confidence == pytest.approx(0.96)
        assert stt_res.language_switched is True

        tts = SarvamTTSProvider(settings, http_client=tts_client)
        tts_res = await tts.synthesize(text="नमस्ते, ₹2 करोड़ कवर देखें।", locale="hi")
        assert tts_res.provider_used == "sarvam"
        assert tts_res.content_type == "audio/wav"
        assert tts_res.audio_bytes == wav_bytes
        assert tts_res.locale == "hi"
    finally:
        await stt_client.aclose()
        await tts_client.aclose()


async def test_sarvam_error_classifications_and_malformed_responses() -> None:
    wav_bytes = _make_wav_bytes()
    audio = validate_audio_upload(
        audio_bytes=wav_bytes,
        content_type="audio/wav",
        filename="x.wav",
        max_bytes=1024 * 1024,
        max_duration_seconds=30.0,
    )
    settings = _voice_settings()

    # 1. Auth failure -> permanent (recoverable=False)
    async def auth_401(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"message": "invalid key"})

    c1 = httpx.AsyncClient(transport=httpx.MockTransport(auth_401))
    try:
        with pytest.raises(VoiceProviderError) as err:
            await SarvamSTTProvider(settings, http_client=c1).transcribe(audio=audio, expected_locale="en")
        assert err.value.code == "auth_error"
        assert err.value.recoverable is False
    finally:
        await c1.aclose()

    # 2. Rate limit 429 -> recoverable=True + Retry-After
    async def rl_429(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(429, headers={"Retry-After": "12"}, json={"message": "quota exceeded"})

    c2 = httpx.AsyncClient(transport=httpx.MockTransport(rl_429))
    try:
        with pytest.raises(VoiceProviderError) as err:
            await SarvamTTSProvider(settings, http_client=c2).synthesize(text="Hello", locale="en")
        assert err.value.code == "rate_limited"
        assert err.value.recoverable is True
        assert err.value.retry_after_seconds == 12
    finally:
        await c2.aclose()

    # 3. Timeout -> timeout recoverable=True
    async def timeout_handler(_req: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    c3 = httpx.AsyncClient(transport=httpx.MockTransport(timeout_handler))
    try:
        with pytest.raises(VoiceProviderError) as err:
            await SarvamSTTProvider(settings, http_client=c3).transcribe(audio=audio, expected_locale="en")
        assert err.value.code == "timeout"
        assert err.value.recoverable is True
    finally:
        await c3.aclose()

    # 4. Unsupported detected language -> unsupported_locale recoverable=False
    async def unsupported_lang(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"transcript": "Bonjour", "language_code": "fr-FR"})

    c4 = httpx.AsyncClient(transport=httpx.MockTransport(unsupported_lang))
    try:
        with pytest.raises(VoiceProviderError) as err:
            await SarvamSTTProvider(settings, http_client=c4).transcribe(audio=audio, expected_locale="en")
        assert err.value.code == "unsupported_locale"
        assert err.value.recoverable is False
    finally:
        await c4.aclose()

    # 5. Malformed base64 audios in TTS
    async def bad_b64(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"audios": ["!!!not-base64!!!"]})

    c5 = httpx.AsyncClient(transport=httpx.MockTransport(bad_b64))
    try:
        with pytest.raises(VoiceProviderError) as err:
            await SarvamTTSProvider(settings, http_client=c5).synthesize(text="Hello", locale="en")
        assert err.value.code == "malformed_response"
        assert err.value.recoverable is True
    finally:
        await c5.aclose()


async def test_gemini_stt_and_tts_adapters_mocked_client() -> None:
    wav_bytes = _make_wav_bytes()
    audio = validate_audio_upload(
        audio_bytes=wav_bytes,
        content_type="audio/wav",
        filename="ta.wav",
        max_bytes=1024 * 1024,
        max_duration_seconds=30.0,
    )
    settings = _voice_settings()

    class _FakeModels:
        def generate_content(self, *, model: str, contents: Any, config: Any = None) -> Any:
            if "tts" in model:
                return SimpleNamespace(
                    response_id="gem-tts-1",
                    candidates=[
                        SimpleNamespace(
                            content=SimpleNamespace(
                                parts=[
                                    SimpleNamespace(
                                        inline_data=SimpleNamespace(
                                            data=wav_bytes,
                                            mime_type="audio/wav",
                                        )
                                    )
                                ]
                            )
                        )
                    ],
                )
            return SimpleNamespace(
                response_id="gem-stt-1",
                text='```json\n{"lang": "ta", "transcript": "வணக்கம், டர்ம் காப்பீடு பார்க்கலாம்."}\n```',
            )

    fake_client = SimpleNamespace(models=_FakeModels())
    stt = GeminiSTTProvider(settings, client_factory=lambda _k, _t: fake_client)
    stt_res = await stt.transcribe(audio=audio, expected_locale="ta")
    assert stt_res.provider_used == "gemini"
    assert stt_res.detected_locale == "ta"
    assert stt_res.script_locale == "ta"
    assert stt_res.confidence is None  # Never fabricated for Gemini

    tts = GeminiTTSProvider(settings, client_factory=lambda _k, _t: fake_client)
    tts_res = await tts.synthesize(text="வணக்கம்", locale="ta")
    assert tts_res.provider_used == "gemini"
    assert tts_res.audio_bytes == wav_bytes
    assert tts_res.content_type == "audio/wav"

    # Unsupported language detected by Gemini STT -> rejected cleanly
    class _UnsupportedModels:
        def generate_content(self, **_kwargs: Any) -> Any:
            return SimpleNamespace(text='{"lang": "unsupported", "transcript": "Hola amigo"}')

    bad_stt = GeminiSTTProvider(settings, client_factory=lambda _k, _t: SimpleNamespace(models=_UnsupportedModels()))
    with pytest.raises(VoiceProviderError) as err:
        await bad_stt.transcribe(audio=audio, expected_locale="en")
    assert err.value.code == "unsupported_locale"


async def test_gateway_primary_selection_controlled_fallback_and_no_silent_mock(
    caplog: pytest.LogCaptureFixture,
) -> None:
    wav_bytes = _make_wav_bytes()
    settings = _voice_settings()

    class _SarvamRecoverableFailSTT:
        name = "sarvam"
        model_name = "saaras:v3"

        def is_configured(self) -> bool:
            return True

        async def transcribe(self, **_kwargs: Any) -> Any:
            raise VoiceProviderError(
                provider="sarvam",
                code="rate_limited",
                detail="Sarvam 429",
                recoverable=True,
                http_status=429,
                retry_after_seconds=9,
            )

    class _SarvamAuthFailTTS:
        name = "sarvam"
        model_name = "bulbul:v3"

        def is_configured(self) -> bool:
            return True

        async def synthesize(self, **_kwargs: Any) -> Any:
            raise VoiceProviderError(
                provider="sarvam",
                code="auth_error",
                detail="Sarvam invalid key",
                recoverable=False,
                http_status=502,
            )

    class _GeminiSuccessSTT:
        name = "gemini"
        model_name = "gemini-3.5-flash-lite"

        def is_configured(self) -> bool:
            return True

        async def transcribe(self, *, audio: Any, expected_locale: str | None) -> Any:
            from app.services.voice_providers.base import STTResult

            return STTResult(
                transcript="मेरा टर्म कवर ₹1 करोड़ है",
                detected_locale="hi",
                expected_locale=expected_locale,
                confidence=None,
                script_locale="hi",
                provider_used="gemini",
                model_used=self.model_name,
                processing_latency_ms=42,
                language_switched=False,
            )

    class _GeminiFailTTS:
        name = "gemini"
        model_name = "gemini-3.8-flash-lite-tts"

        def is_configured(self) -> bool:
            return True

        async def synthesize(self, **_kwargs: Any) -> Any:
            raise VoiceProviderError(
                provider="gemini",
                code="rate_limited",
                detail="Gemini 429",
                recoverable=True,
                http_status=429,
                retry_after_seconds=15,
            )

    gw = VoiceSpeechGateway(
        settings,
        stt_providers={"sarvam": _SarvamRecoverableFailSTT(), "gemini": _GeminiSuccessSTT()},
        tts_providers={"sarvam": _SarvamAuthFailTTS(), "gemini": _GeminiFailTTS()},
    )
    caplog.set_level(logging.INFO, logger="navisure.voice_gateway")

    # Recoverable failure on primary -> falls back to Gemini and records metadata cleanly
    stt_out = await gw.transcribe(
        audio_bytes=wav_bytes,
        content_type="audio/wav",
        filename="hi.wav",
        expected_locale="hi",
    )
    assert stt_out.fallback_used is True
    assert stt_out.result.provider_used == "gemini"
    assert stt_out.primary_failure_code == "rate_limited"
    # Transcript and secrets must never appear in logs
    log_blob = " ".join(rec.getMessage() for rec in caplog.records)
    assert "मेरा टर्म कवर" not in log_blob
    assert "test-sarvam-secret-value" not in log_blob
    assert "test-gemini-secret-value" not in log_blob

    # Permanent auth_error on primary -> does NOT silently fall back
    with pytest.raises(VoiceProviderError) as auth_err:
        await gw.synthesize(text="Hello", locale="en")
    assert auth_err.value.code == "auth_error"
    assert auth_err.value.provider == "sarvam"

    # Both providers failing recoverably -> normalized error, never fake audio
    gw_both_fail = VoiceSpeechGateway(
        settings,
        stt_providers={"sarvam": _SarvamRecoverableFailSTT(), "gemini": _SarvamRecoverableFailSTT()},
        tts_providers={"sarvam": _GeminiFailTTS(), "gemini": _GeminiFailTTS()},
    )
    with pytest.raises(VoiceProviderError) as both_err:
        await gw_both_fail.synthesize(text="Hello", locale="en")
    assert both_err.value.http_status == 429
    assert both_err.value.retry_after_seconds == 15


async def test_voice_gateway_endpoints_auth_consent_rls_and_rate_limit(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    clear_in_memory_rate_limit_state()
    base_settings, jwt_secret = pg18_test_settings
    settings = base_settings.model_copy(
        update={
            "sarvam_api_key": "",
            "gemini_api_key": "fake-gemini-key-for-endpoint-test",
            "voice_interaction_enabled": True,
            "voice_rate_limit": 4,
            "rate_limit_enabled": True,
        }
    )
    app = create_app(settings)

    cust_id = psql_exec("SELECT md5('navisure:syn-profile-005')::uuid;").stdout.strip()
    token = mint_test_jwt(cust_id, jwt_secret)
    headers = {"Authorization": f"Bearer {token}"}

    # Ensure ai_advisory starts revoked for clean consent boundary test
    psql_exec(
        f"""
        INSERT INTO public.customer_consents (user_id, purpose, template_version, granted, source_surface)
        VALUES ('{cust_id}'::uuid, 'ai_advisory', '1.1.0', false, 'test_setup')
        ON CONFLICT (user_id, purpose) DO UPDATE SET granted = false;
        """
    )

    from app.api.v1.ai_voice import get_voice_speech_gateway
    from app.services.voice_providers.base import STTResult, TTSResult

    class _StubGeminiSTT:
        name = "gemini"
        model_name = "gemini-3.5-flash-lite"

        def is_configured(self) -> bool:
            return True

        async def transcribe(self, *, audio: Any, expected_locale: str | None) -> STTResult:
            return STTResult(
                transcript="ನನ್ನ ಕುಟುಂಬಕ್ಕೆ ಟರ್మ్ ಪ్లాನ್ ಬೇಕು",
                detected_locale="kn",
                expected_locale=expected_locale,
                confidence=None,
                script_locale="kn",
                provider_used="gemini",
                model_used=self.model_name,
                processing_latency_ms=28,
                language_switched=False,
            )

    class _StubGeminiTTS:
        name = "gemini"
        model_name = "gemini-3.8-flash-lite-tts"

        def is_configured(self) -> bool:
            return True

        async def synthesize(self, *, text: str, locale: str, voice_id: str | None = None) -> TTSResult:
            return TTSResult(
                audio_bytes=_make_wav_bytes(),
                content_type="audio/wav",
                locale=locale,
                provider_used="gemini",
                model_used=self.model_name,
                voice_id=voice_id or "Kore",
                processing_latency_ms=35,
                sample_rate_hz=16000,
            )

    stub_gw = VoiceSpeechGateway(
        settings,
        stt_providers={
            "sarvam": SarvamSTTProvider(settings),
            "gemini": _StubGeminiSTT(),
        },
        tts_providers={
            "sarvam": SarvamTTSProvider(settings),
            "gemini": _StubGeminiTTS(),
        },
    )
    app.dependency_overrides[get_voice_speech_gateway] = lambda: stub_gw

    wav_bytes = _make_wav_bytes()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Anonymous requests rejected 401
        for path in ("/api/v1/ai/voice/capabilities", "/api/v1/ai/voice/synthesize"):
            anon = await client.post(path, json={"text": "hello", "locale": "en"})
            assert anon.status_code == 401

        # 2. Capabilities reflects honest Sarvam unconfigured, Gemini ready, PSTN locked, consent=False
        cap_res = await client.post("/api/v1/ai/voice/capabilities", headers=headers)
        assert cap_res.status_code == 200
        cap = cap_res.json()
        assert cap["telephony_pstn_enabled"] is False
        assert cap["browser_ai_voice_enabled"] is True
        assert cap["ai_advisory_consent_granted"] is False
        assert cap["primary_stt_provider"] == "sarvam"
        assert cap["fallback_stt_provider"] == "gemini"
        assert cap["provider_readiness"]["sarvam"]["configured"] is False
        assert cap["provider_readiness"]["gemini"]["stt_ready"] is True
        assert len(cap["supported_locales"]) == 9
        assert "fake-gemini-key-for-endpoint-test" not in json.dumps(cap)

        # 3. Missing ai_advisory consent rejected 403 for both transcribe & synthesize
        denied_stt = await client.post(
            "/api/v1/ai/voice/transcribe",
            headers=headers,
            data={"expected_locale": "kn"},
            files={"audio": ("turn.wav", wav_bytes, "audio/wav")},
        )
        assert denied_stt.status_code == 403

        denied_tts = await client.post(
            "/api/v1/ai/voice/synthesize",
            headers=headers,
            json={"text": "ನಮಸ್ಕಾರ", "locale": "kn"},
        )
        assert denied_tts.status_code == 403

        # 4. Grant ai_advisory consent -> transcribe and synthesize succeed across endpoint contracts
        grant_res = await client.put(
            "/api/v1/customer/consents",
            headers=headers,
            json={
                "platformAcknowledged": True,
                "consents": [{"purpose": "ai_advisory", "granted": True}],
            },
        )
        assert grant_res.status_code == 200

        ok_stt = await client.post(
            "/api/v1/ai/voice/transcribe",
            headers=headers,
            data={"expected_locale": "kn"},
            files={"audio": ("turn.wav", wav_bytes, "audio/wav")},
        )
        assert ok_stt.status_code == 200
        stt_body = ok_stt.json()
        assert stt_body["detected_locale"] == "kn"
        assert stt_body["provider_used"] == "gemini"
        assert stt_body["fallback_used"] is True
        assert stt_body["confidence"] is None

        ok_tts = await client.post(
            "/api/v1/ai/voice/synthesize",
            headers=headers,
            json={"text": "ನಮಸ್ಕಾರ, ₹2 ಕೋಟಿ ಕವರ್ ನೋಡಿ.", "locale": "kn"},
        )
        assert ok_tts.status_code == 200
        assert ok_tts.headers["content-type"].startswith("audio/wav")
        assert ok_tts.headers["x-voice-provider"] == "gemini"
        assert ok_tts.headers["x-voice-locale"] == "kn"
        assert ok_tts.headers["x-voice-fallback-used"] == "true"
        assert ok_tts.content[:4] == b"RIFF"

        # 5. Revoking ai_advisory immediately blocks voice endpoints again
        revoke_res = await client.put(
            "/api/v1/customer/consents",
            headers=headers,
            json={
                "platformAcknowledged": True,
                "consents": [{"purpose": "ai_advisory", "granted": False}],
            },
        )
        assert revoke_res.status_code == 200

        after_revoke = await client.post(
            "/api/v1/ai/voice/synthesize",
            headers=headers,
            json={"text": "Hello", "locale": "en"},
        )
        assert after_revoke.status_code == 403

        # 6. Rate limiting triggers 429 cleanly after exceeding limit=4 per minute on synthesize
        clear_in_memory_rate_limit_state()
        await client.put(
            "/api/v1/customer/consents",
            headers=headers,
            json={
                "platformAcknowledged": True,
                "consents": [{"purpose": "ai_advisory", "granted": True}],
            },
        )
        for _ in range(4):
            r = await client.post(
                "/api/v1/ai/voice/synthesize",
                headers=headers,
                json={"text": "Hello", "locale": "en"},
            )
            assert r.status_code == 200
        rl_res = await client.post(
            "/api/v1/ai/voice/synthesize",
            headers=headers,
            json={"text": "Hello", "locale": "en"},
        )
        assert rl_res.status_code == 429
        assert "retry-after" in rl_res.headers


def test_brand_terminology_normalization_and_tts_pronunciation() -> None:
    assert (
        normalize_navisure_terminology(
            "Hello, Navi Sore and Policy Lens help explain Future Shield gaps cleanly."
        )
        == "Hello, NaviSuRe and PolicyLens help explain FutureShield gaps cleanly."
    )
    assert normalize_navisure_terminology("नवी सूरत जीवन बीमा") == "NaviSuRe जीवन बीमा"
    # Unrelated similar words MUST NOT be altered
    unrelated = "I am sure my sore throat and navy suit need attention."
    assert normalize_navisure_terminology(unrelated) == unrelated

    assert (
        prepare_tts_brand_pronunciation("NaviSuRe PolicyLens FutureShield", "en")
        == "Navi-Sure Policy Lens Future Shield"
    )
    assert prepare_tts_brand_pronunciation("NaviSuRe बीमा", "hi") == "NaviSuRe बीमा"


@pytest.mark.parametrize(
    ("code", "recoverable", "expected_http"),
    [
        ("rate_limited", True, 429),
        ("timeout", True, 504),
        ("upstream_error", True, 502),
        ("malformed_response", True, 502),
        ("auth_error", False, 502),
        ("invalid_request", False, 422),
        ("unsupported_locale", False, 422),
    ],
)
async def test_gateway_fallback_matrix_across_error_types(
    code: Any,
    recoverable: bool,
    expected_http: int,
) -> None:
    wav_bytes = _make_wav_bytes()
    settings = _voice_settings()

    class _DynamicFailSTT:
        @property
        def name(self) -> str:
            return "sarvam"

        @property
        def model_name(self) -> str:
            return "saaras:v3"

        def is_configured(self) -> bool:
            return True

        async def transcribe(self, **_kwargs: Any) -> Any:
            raise VoiceProviderError(
                provider="sarvam",
                code=code,
                detail=f"Sarvam {code}",
                recoverable=recoverable,
                http_status=expected_http,
            )

    class _DynamicFailTTS:
        @property
        def name(self) -> str:
            return "sarvam"

        @property
        def model_name(self) -> str:
            return "bulbul:v3"

        def is_configured(self) -> bool:
            return True

        async def synthesize(self, **_kwargs: Any) -> Any:
            raise VoiceProviderError(
                provider="sarvam",
                code=code,
                detail=f"Sarvam {code}",
                recoverable=recoverable,
                http_status=expected_http,
            )

    class _FallbackOKSTT:
        @property
        def name(self) -> str:
            return "gemini"

        @property
        def model_name(self) -> str:
            return "gemini-3.5-flash-lite"

        def is_configured(self) -> bool:
            return True

        async def transcribe(self, *, audio: Any, expected_locale: str | None) -> Any:
            from app.services.voice_providers.base import STTResult

            return STTResult(
                transcript="Hello NaviSuRe",
                detected_locale="en",
                expected_locale=expected_locale,
                confidence=None,
                script_locale="en",
                provider_used="gemini",
                model_used=self.model_name,
                processing_latency_ms=19,
                language_switched=False,
            )

    class _FallbackOKTTS:
        @property
        def name(self) -> str:
            return "gemini"

        @property
        def model_name(self) -> str:
            return "gemini-3.8-flash-lite-tts"

        def is_configured(self) -> bool:
            return True

        async def synthesize(self, *, text: str, locale: str, voice_id: str | None = None) -> Any:
            from app.services.voice_providers.base import TTSResult

            return TTSResult(
                audio_bytes=wav_bytes,
                content_type="audio/wav",
                locale=locale,
                provider_used="gemini",
                model_used=self.model_name,
                voice_id=voice_id or "Kore",
                processing_latency_ms=22,
                sample_rate_hz=16000,
            )

    gw = VoiceSpeechGateway(
        settings,
        stt_providers={"sarvam": _DynamicFailSTT(), "gemini": _FallbackOKSTT()},
        tts_providers={"sarvam": _DynamicFailTTS(), "gemini": _FallbackOKTTS()},
    )

    if recoverable:
        stt_res = await gw.transcribe(
            audio_bytes=wav_bytes,
            content_type="audio/wav",
            filename="fb.wav",
            expected_locale="en",
        )
        assert stt_res.fallback_used is True
        assert stt_res.primary_failure_code == code
        assert stt_res.result.provider_used == "gemini"

        tts_res = await gw.synthesize(text="Hello NaviSuRe", locale="en")
        assert tts_res.fallback_used is True
        assert tts_res.primary_failure_code == code
        assert tts_res.result.provider_used == "gemini"
    else:
        with pytest.raises(VoiceProviderError) as stt_err:
            await gw.transcribe(
                audio_bytes=wav_bytes,
                content_type="audio/wav",
                filename="perm.wav",
                expected_locale="en",
            )
        assert stt_err.value.code == code
        assert stt_err.value.provider == "sarvam"

        with pytest.raises(VoiceProviderError) as tts_err:
            await gw.synthesize(text="Hello NaviSuRe", locale="en")
        assert tts_err.value.code == code
        assert tts_err.value.provider == "sarvam"


@pytest.mark.asyncio
async def test_sarvam_stt_defaults_to_unknown_auto_detect_for_codemixed_telugu_and_english() -> None:
    """Speaking Telugu/code-mixed speech in an English UI must send language_code='unknown' so Sarvam never biases to English."""
    from app.services.voice_providers.base import detect_script_locale
    from app.services.voice_providers.sarvam_voice import SarvamSTTProvider

    captured_fields: list[bytes] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        captured_fields.append(request.content)
        return httpx.Response(
            200,
            json={
                "transcript": "నాకు two crore pure term life insurance కావాలి",
                "language_code": "te-IN",
                "language_probability": 0.961,
            },
        )

    settings = _voice_settings()
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    wav_bytes = _make_wav_bytes()
    audio = validate_audio_upload(
        audio_bytes=wav_bytes,
        content_type="audio/wav",
        filename="codemix.wav",
        max_bytes=settings.voice_max_audio_bytes,
        max_duration_seconds=settings.voice_max_duration_seconds,
    )

    try:
        stt = SarvamSTTProvider(settings, http_client=client)
        res = await stt.transcribe(audio=audio, expected_locale="en")
        assert b'name="language_code"\r\n\r\nunknown' in captured_fields[0]
        assert res.detected_locale == "te"
        assert res.expected_locale == "en"
        assert res.language_switched is True
        assert res.script_locale == "te"
        assert res.confidence == pytest.approx(0.961, rel=1e-3)
        assert (
            detect_script_locale("నాకు two crore pure term life insurance కావాలి", hint_locale="en")
            == "te"
        )
    finally:
        await client.aclose()
