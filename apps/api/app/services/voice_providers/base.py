"""Shared contracts, 9-locale mapping, audio validation, and error normalization for V1 Voice."""

from __future__ import annotations

import io
import re
import struct
import wave
from dataclasses import dataclass
from typing import Literal, Protocol

SUPPORTED_VOICE_LOCALES: tuple[str, ...] = (
    "en",
    "hi",
    "te",
    "ta",
    "kn",
    "ml",
    "bn",
    "mr",
    "gu",
)

LOCALE_TO_BCP47: dict[str, str] = {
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

LOCALE_DISPLAY_NAMES: dict[str, str] = {
    "en": "English (India)",
    "hi": "Hindi",
    "te": "Telugu",
    "ta": "Tamil",
    "kn": "Kannada",
    "ml": "Malayalam",
    "bn": "Bengali",
    "mr": "Marathi",
    "gu": "Gujarati",
}

_LOCALE_ALIASES: dict[str, str] = {
    "en": "en",
    "en-in": "en",
    "en-us": "en",
    "en-gb": "en",
    "eng": "en",
    "english": "en",
    "hi": "hi",
    "hi-in": "hi",
    "hin": "hi",
    "hindi": "hi",
    "te": "te",
    "te-in": "te",
    "tel": "te",
    "telugu": "te",
    "ta": "ta",
    "ta-in": "ta",
    "tam": "ta",
    "tamil": "ta",
    "kn": "kn",
    "kn-in": "kn",
    "kan": "kn",
    "kannada": "kn",
    "ml": "ml",
    "ml-in": "ml",
    "mal": "ml",
    "malayalam": "ml",
    "bn": "bn",
    "bn-in": "bn",
    "ben": "bn",
    "bengali": "bn",
    "mr": "mr",
    "mr-in": "mr",
    "mar": "mr",
    "marathi": "mr",
    "gu": "gu",
    "gu-in": "gu",
    "guj": "gu",
    "gujarati": "gu",
}

ALLOWED_AUDIO_MIME_TYPES: frozenset[str] = frozenset(
    {
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "audio/webm",
        "audio/ogg",
        "audio/opus",
        "audio/mpeg",
        "audio/mp3",
        "audio/mp4",
        "audio/m4a",
        "audio/x-m4a",
        "audio/aac",
        "audio/flac",
    }
)

MIME_TO_EXTENSION: dict[str, str] = {
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/opus": "opus",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/mp4": "m4a",
    "audio/m4a": "m4a",
    "audio/x-m4a": "m4a",
    "audio/aac": "aac",
    "audio/flac": "flac",
}

VoiceErrorCode = Literal[
    "disabled",
    "unconfigured",
    "auth_error",
    "invalid_request",
    "unsupported_locale",
    "rate_limited",
    "timeout",
    "upstream_error",
    "malformed_response",
]


class VoiceProviderError(Exception):
    """Normalized provider or validation failure with explicit recoverability."""

    def __init__(
        self,
        *,
        provider: str,
        code: VoiceErrorCode,
        detail: str,
        recoverable: bool = False,
        http_status: int = 502,
        retry_after_seconds: int | None = None,
    ) -> None:
        super().__init__(detail)
        self.provider = provider
        self.code = code
        self.detail = detail
        self.recoverable = recoverable
        self.http_status = http_status
        self.retry_after_seconds = retry_after_seconds


@dataclass(frozen=True, slots=True)
class ValidatedAudioInput:
    """In-memory validated audio payload (never persisted)."""

    audio_bytes: bytes
    base_mime_type: str
    filename: str
    duration_seconds: float | None


@dataclass(frozen=True, slots=True)
class STTResult:
    """Typed speech-to-text output from a configured provider."""

    transcript: str
    detected_locale: str | None
    expected_locale: str | None
    confidence: float | None
    script_locale: str | None
    provider_used: str
    model_used: str
    processing_latency_ms: int
    language_switched: bool
    provider_request_id: str | None = None


@dataclass(frozen=True, slots=True)
class TTSResult:
    """Typed text-to-speech output carrying genuine binary audio."""

    audio_bytes: bytes
    content_type: str
    locale: str
    provider_used: str
    model_used: str
    voice_id: str
    processing_latency_ms: int
    sample_rate_hz: int | None = None
    provider_request_id: str | None = None


class STTProvider(Protocol):
    @property
    def name(self) -> str: ...

    @property
    def model_name(self) -> str: ...

    def is_configured(self) -> bool: ...

    async def transcribe(
        self,
        *,
        audio: ValidatedAudioInput,
        expected_locale: str | None,
    ) -> STTResult: ...


class TTSProvider(Protocol):
    @property
    def name(self) -> str: ...

    @property
    def model_name(self) -> str: ...

    def is_configured(self) -> bool: ...

    async def synthesize(
        self,
        *,
        text: str,
        locale: str,
        voice_id: str | None = None,
    ) -> TTSResult: ...


def normalize_locale(raw: str | None) -> str | None:
    """Map supported locale tags/BCP-47 variants strictly to NaviSuRe's 9 locales."""
    if not raw:
        return None
    cleaned = raw.strip().lower().replace("_", "-")
    return _LOCALE_ALIASES.get(cleaned)


def to_bcp47_locale(locale: str) -> str:
    norm = normalize_locale(locale)
    if norm is None or norm not in LOCALE_TO_BCP47:
        raise VoiceProviderError(
            provider="gateway",
            code="unsupported_locale",
            detail=f"Unsupported NaviSuRe voice locale '{locale}'. Supported: {', '.join(SUPPORTED_VOICE_LOCALES)}.",
            recoverable=False,
            http_status=422,
        )
    return LOCALE_TO_BCP47[norm]


def _looks_like_marathi_devanagari(text: str) -> bool:
    """Distinguish Marathi from Hindi when Devanagari script dominates."""
    return bool(
        re.search(
            r"(?:आहे|नाही|माझा|माझी|माझे|सांगा|तुमचा|तुमचे|मला|विमा|कृपया\s+तुमचे|असल्यास)",
            text,
        )
    )


def detect_script_locale(text: str, hint_locale: str | None = None) -> str | None:
    """Infer spoken language script from text, preserving regional dominance in code-mixed speech."""
    if not text.strip():
        return None
    counts: dict[str, int] = {
        "devanagari": 0,
        "te": 0,
        "ta": 0,
        "kn": 0,
        "ml": 0,
        "bn": 0,
        "gu": 0,
        "en": 0,
    }
    for ch in text:
        cp = ord(ch)
        if 0x0900 <= cp <= 0x097F:
            counts["devanagari"] += 1
        elif 0x0C00 <= cp <= 0x0C7F:
            counts["te"] += 1
        elif 0x0B80 <= cp <= 0x0BFF:
            counts["ta"] += 1
        elif 0x0C80 <= cp <= 0x0CFF:
            counts["kn"] += 1
        elif 0x0D00 <= cp <= 0x0D7F:
            counts["ml"] += 1
        elif 0x0980 <= cp <= 0x09FF:
            counts["bn"] += 1
        elif 0x0A80 <= cp <= 0x0AFF:
            counts["gu"] += 1
        elif ("A" <= ch <= "Z") or ("a" <= ch <= "z"):
            counts["en"] += 1

    indic_counts = {k: v for k, v in counts.items() if k != "en"}
    dom_indic, dom_indic_count = max(indic_counts.items(), key=lambda kv: kv[1])
    total_indic = sum(indic_counts.values())
    total = total_indic + counts["en"]
    if total == 0:
        return None

    # Regional Indic Unicode script characters (even when code-mixed with English financial words)
    # strongly indicate the regional language rather than pure English.
    if dom_indic_count >= 2 or (total_indic >= 2 and dom_indic_count > 0):
        if dom_indic == "devanagari":
            if _looks_like_marathi_devanagari(text) or hint_locale == "mr":
                return "mr"
            return "hi"
        return dom_indic

    if counts["en"] > 0:
        return "en"
    return None


def base_audio_mime(content_type: str | None) -> str:
    raw = (content_type or "").split(";", 1)[0].strip().lower()
    return raw


def _verify_audio_magic_header(base_mime: str, audio_bytes: bytes) -> float | None:
    """Verify container header matches claimed MIME and return WAV duration when available."""
    if base_mime in {"audio/wav", "audio/x-wav", "audio/wave"}:
        if len(audio_bytes) < 44 or not (
            audio_bytes[:4] == b"RIFF" and audio_bytes[8:12] == b"WAVE"
        ):
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail="Malformed WAV audio payload: missing RIFF/WAVE header.",
                recoverable=False,
                http_status=422,
            )
        try:
            with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
                channels = wf.getnchannels()
                rate = wf.getframerate()
                frames = wf.getnframes()
                if channels <= 0 or rate <= 0 or frames <= 0:
                    raise ValueError("empty wav audio frames")
                return frames / float(rate)
        except Exception as exc:  # noqa: BLE001
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail=f"Malformed or empty WAV audio stream: {exc}.",
                recoverable=False,
                http_status=422,
            ) from exc

    if base_mime == "audio/webm":
        if not audio_bytes.startswith(b"\x1a\x45\xdf\xa3"):
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail="Malformed WebM audio payload: missing EBML header.",
                recoverable=False,
                http_status=422,
            )
        return None

    if base_mime in {"audio/ogg", "audio/opus"}:
        if not audio_bytes.startswith(b"OggS"):
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail="Malformed OGG/Opus audio payload: missing OggS capture pattern.",
                recoverable=False,
                http_status=422,
            )
        return None

    if base_mime == "audio/flac":
        if not audio_bytes.startswith(b"fLaC"):
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail="Malformed FLAC audio payload: missing fLaC signature.",
                recoverable=False,
                http_status=422,
            )
        return None

    if base_mime in {"audio/mpeg", "audio/mp3"}:
        has_id3 = audio_bytes.startswith(b"ID3")
        has_sync = len(audio_bytes) >= 2 and audio_bytes[0] == 0xFF and (audio_bytes[1] & 0xE0) == 0xE0
        if not (has_id3 or has_sync):
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail="Malformed MP3 audio payload: missing ID3 or MPEG sync header.",
                recoverable=False,
                http_status=422,
            )
        return None

    if base_mime in {"audio/mp4", "audio/m4a", "audio/x-m4a"}:
        if len(audio_bytes) < 12 or audio_bytes[4:8] != b"ftyp":
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail="Malformed MP4/M4A audio payload: missing ftyp box.",
                recoverable=False,
                http_status=422,
            )
        return None

    if base_mime == "audio/aac":
        has_adif = audio_bytes.startswith(b"ADIF")
        has_adts = len(audio_bytes) >= 2 and audio_bytes[0] == 0xFF and (audio_bytes[1] & 0xF0) == 0xF0
        if not (has_adif or has_adts):
            raise VoiceProviderError(
                provider="gateway",
                code="invalid_request",
                detail="Malformed AAC audio payload: missing ADIF/ADTS header.",
                recoverable=False,
                http_status=422,
            )
        return None

    return None


def validate_audio_upload(
    *,
    audio_bytes: bytes,
    content_type: str | None,
    filename: str | None,
    max_bytes: int,
    max_duration_seconds: float,
) -> ValidatedAudioInput:
    """Validate audio MIME type, byte size, container header, and WAV duration."""
    if not audio_bytes or len(audio_bytes) < 44:
        raise VoiceProviderError(
            provider="gateway",
            code="invalid_request",
            detail="Audio payload is empty or too short to contain valid speech audio.",
            recoverable=False,
            http_status=422,
        )
    if len(audio_bytes) > max_bytes:
        raise VoiceProviderError(
            provider="gateway",
            code="invalid_request",
            detail=f"Audio upload exceeds maximum allowed size of {max_bytes} bytes.",
            recoverable=False,
            http_status=413,
        )

    mime = base_audio_mime(content_type)
    if mime not in ALLOWED_AUDIO_MIME_TYPES:
        raise VoiceProviderError(
            provider="gateway",
            code="invalid_request",
            detail=f"Unsupported audio MIME type '{mime or 'unknown'}'.",
            recoverable=False,
            http_status=415,
        )

    duration_seconds = _verify_audio_magic_header(mime, audio_bytes)
    if duration_seconds is not None and duration_seconds > max_duration_seconds:
        raise VoiceProviderError(
            provider="gateway",
            code="invalid_request",
            detail=(
                f"Audio duration ({duration_seconds:.1f}s) exceeds maximum "
                f"supported clip length ({max_duration_seconds:.0f}s)."
            ),
            recoverable=False,
            http_status=422,
        )

    ext = MIME_TO_EXTENSION.get(mime, "wav")
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "_", (filename or "voice_turn").rsplit(".", 1)[0])[:48] or "voice_turn"
    return ValidatedAudioInput(
        audio_bytes=audio_bytes,
        base_mime_type=mime,
        filename=f"{safe_stem}.{ext}",
        duration_seconds=duration_seconds,
    )


def sanitize_text_for_speech(text: str, *, max_chars: int) -> str:
    """Strip markdown/link markup cleanly without modifying financial figures, UINs, or names."""
    if not text or not text.strip():
        raise VoiceProviderError(
            provider="gateway",
            code="invalid_request",
            detail="Text for synthesis must not be empty.",
            recoverable=False,
            http_status=422,
        )

    cleaned = text.strip()
    # Preserve markdown link label while dropping raw URL
    cleaned = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r"\1", cleaned)
    # Remove bare URLs cleanly without touching surrounding text
    cleaned = re.sub(r"https?://\S+", "", cleaned)
    # Strip markdown formatting markers only
    cleaned = re.sub(r"[*_`#>|]+", " ", cleaned)
    cleaned = re.sub(r"(?m)^\s*[-•]+\s+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    if not cleaned:
        raise VoiceProviderError(
            provider="gateway",
            code="invalid_request",
            detail="Text contains no speakable content after formatting cleanup.",
            recoverable=False,
            http_status=422,
        )
    if len(cleaned) > max_chars:
        raise VoiceProviderError(
            provider="gateway",
            code="invalid_request",
            detail=f"Text exceeds maximum speech synthesis length of {max_chars} characters.",
            recoverable=False,
            http_status=422,
        )
    return cleaned


_NAVISURE_BRAND_VARIANTS = re.compile(
    r"(?i)\b(?:navi[\s\-]*sore|navi[\s\-]*sure|navi[\s\-]*shore|navishwar|navishore|navy[\s\-]*sure|nabi[\s\-]*sure|navi[\s\-]*sura|navi[\s\-]*sor)\b|"
    r"नवी[\s\-]*(?:सूरत|सुरे|शोर|सूर|सुअर|सूरा)|नावी[\s\-]*(?:सुरे|शोर|सूर)|"
    r"నవీ[\s\-]*సోర్|னவி[\s\-]*சூர்|ನವಿ[\s\-]*ಸೂರ್|നവി[\s\-]*സൂർ|নবি[\s\-]*সুর|નવી[\s\-]*સુર"
)
_POLICYLENS_BRAND_VARIANTS = re.compile(r"(?i)\bpolicy[\s\-]+lens\b")
_FUTURESHIELD_BRAND_VARIANTS = re.compile(r"(?i)\bfuture[\s\-]+shield\b")


def normalize_navisure_terminology(transcript: str) -> str:
    """Apply controlled brand-name normalization on STT transcripts without altering unrelated words."""
    if not transcript:
        return transcript
    normalized = _NAVISURE_BRAND_VARIANTS.sub("NaviSuRe", transcript)
    normalized = _POLICYLENS_BRAND_VARIANTS.sub("PolicyLens", normalized)
    normalized = _FUTURESHIELD_BRAND_VARIANTS.sub("FutureShield", normalized)
    return re.sub(r"\s+", " ", normalized).strip()


def prepare_tts_brand_pronunciation(text: str, locale: str) -> str:
    """Apply subtle TTS-only phonetic spelling for platform brands without altering amounts/numbers."""
    spoken = text
    if locale == "en":
        spoken = re.sub(r"\bNaviSuRe\b", "Navi-Sure", spoken)
        spoken = re.sub(r"\bPolicyLens\b", "Policy Lens", spoken)
        spoken = re.sub(r"\bFutureShield\b", "Future Shield", spoken)
    return spoken


def wrap_pcm16_wav(pcm_bytes: bytes, *, sample_rate_hz: int = 24000, channels: int = 1) -> bytes:
    """Wrap raw 16-bit PCM samples into a valid RIFF WAV container when needed."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate_hz)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


def parse_wav_sample_rate(wav_bytes: bytes) -> int | None:
    if len(wav_bytes) < 28 or wav_bytes[:4] != b"RIFF" or wav_bytes[8:12] != b"WAVE":
        return None
    try:
        (rate,) = struct.unpack("<I", wav_bytes[24:28])
        return int(rate) if rate > 0 else None
    except struct.error:
        return None
