# NaviSuRe PSTN Telephony & Voice Service (`apps/voice-service`)

Isolated PSTN / outbound telephony microservice boundary (`app.py`).

- **Regulatory & Capability Safeguard:** Deterministically returns **`HTTP 423 Locked`** for outbound PSTN session creation whenever `TELEPHONY_PROVIDER_ENABLED=false` or required telecom/compliance verification is incomplete.
- **Browser Real-Time Voice:** Interactive 9-language browser microphone STT/TTS runs through `apps/api/app/api/v1/ai_voice.py` using Sarvam AI (`saaras:v3` / `bulbul:v3`) with Gemini fallback and `ai_advisory` DPDP consent enforcement.
