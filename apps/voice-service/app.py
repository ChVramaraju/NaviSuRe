"""NaviSuRe Voice AI & Telephony Safety Gateway (`VOICE-001`, `OPS-003`).

Strictly enforces:
1. Voice telephony remains LOCKED (HTTP 423 Locked) unless `voice_calling_enabled=True`
   (Indian provider capability + DND/regulatory check + consent verified).
2. Explicit `voice_calling` consent is mandatory before any call session.
3. Immediate human advisor escalation path is always included.
"""

from typing import Literal

from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field


class VoiceSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: str = Field(..., min_length=8)
    direction: Literal["inbound", "outbound"]
    locale: Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] = "en"
    voice_consent_granted: bool
    human_handoff_available: bool = True


def create_voice_app(*, voice_calling_locked: bool = True) -> FastAPI:
    voice_app = FastAPI(title="NaviSuRe Voice AI Service", version="0.1.0")

    @voice_app.get("/health")
    async def health() -> dict[str, object]:
        return {
            "status": "ok",
            "service": "navisure-voice-service",
            "telephony_locked": voice_calling_locked,
            "human_handoff_required": True,
        }

    @voice_app.post("/api/v1/voice/sessions", status_code=status.HTTP_201_CREATED)
    async def create_voice_session(payload: VoiceSessionRequest) -> dict[str, object]:
        if voice_calling_locked:
            raise HTTPException(
                status_code=status.HTTP_423_LOCKED,
                detail="Voice telephony is locked pending verified Indian telephony provider capability and regulatory compliance.",
            )
        if not payload.voice_consent_granted:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active 'voice_calling' consent is mandatory before starting any voice session.",
            )
        return {
            "status": "ready_for_provider_handoff",
            "direction": payload.direction,
            "locale": payload.locale,
            "human_handoff_path": "/api/v1/appointments/book",
        }

    return voice_app


app = create_voice_app(voice_calling_locked=True)
