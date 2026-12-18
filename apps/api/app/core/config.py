"""Runtime settings for NaviSuRe API (zero hardcoded credentials)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_API_DIR = Path(__file__).resolve().parents[2]
_ROOT_DIR = _API_DIR.parent.parent


class Settings(BaseSettings):
    """Typed environment settings loaded from environment / local gitignored .env."""

    model_config = SettingsConfigDict(
        env_file=(_ROOT_DIR / ".env", _API_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = Field(default="development")
    api_title: str = Field(default="NaviSuRe Platform API")
    api_version: str = Field(default="0.1.0")
    cors_origins: str = Field(default="http://localhost:3000,http://127.0.0.1:3000")

    database_url: str = Field(default="postgresql+psycopg://pgadmin@127.0.0.1:55432/navisure_test")
    database_direct_url: str = Field(default="postgresql://pgadmin@127.0.0.1:55432/navisure_test")

    supabase_url: str = Field(default="http://localhost:54321")
    supabase_anon_key: str = Field(default="")
    supabase_service_role_key: str = Field(default="")
    supabase_jwt_secret: str = Field(default="")
    verification_proof_secret: str = Field(default="")
    supabase_jwt_audience: str = Field(default="authenticated")
    supabase_jwks_url: str = Field(default="http://localhost:54321/auth/v1/.well-known/jwks.json")
    redis_url: str = Field(default="")
    rate_limit_enabled: bool = Field(default=True)
    rate_limit_auth_per_minute: int = Field(default=30)
    rate_limit_default_per_minute: int = Field(default=120)
    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-3.5-flash-lite")

    voice_interaction_enabled: bool = Field(default=True)
    voice_stt_provider: str = Field(default="sarvam")
    voice_tts_provider: str = Field(default="sarvam")
    voice_fallback_stt_provider: str = Field(default="gemini")
    voice_fallback_tts_provider: str = Field(default="gemini")
    sarvam_api_key: str = Field(default="")
    sarvam_base_url: str = Field(default="https://api.sarvam.ai")
    sarvam_stt_model: str = Field(default="saaras:v3")
    sarvam_tts_model: str = Field(default="bulbul:v3")
    sarvam_tts_speaker: str = Field(default="shubh")
    gemini_stt_model: str = Field(default="gemini-3.5-flash-lite")
    gemini_tts_model: str = Field(default="gemini-3.8-flash-lite-tts")
    gemini_tts_voice_name: str = Field(default="Kore")
    voice_max_audio_bytes: int = Field(default=10 * 1024 * 1024)
    voice_max_duration_seconds: float = Field(default=30.0)
    voice_max_tts_chars: int = Field(default=1500)
    voice_request_timeout_seconds: float = Field(default=20.0)
    voice_rate_limit: int = Field(default=20)

    olostep_api_key: str = Field(default="")
    resend_api_key: str = Field(default="")
    resend_from_email: str = Field(default="NaviSuRe <no-reply@syntraxapp.xyz>")
    support_email: str = Field(default="support@syntraxapp.xyz")

    n8n_webhook_base_url: str = Field(default="http://127.0.0.1:55678/webhook")
    n8n_webhook_secret: str = Field(default="")
    ml_worker_url: str = Field(default="")
    ml_worker_api_key: str = Field(default="")
    hf_token: str = Field(default="")
    ml_worker_mode: str = Field(default="auto")
    ml_worker_health_timeout_seconds: float = Field(default=6.0)
    ml_worker_timeout_seconds: float = Field(default=65.0)
    ml_worker_max_retries: int = Field(default=1)
    ml_worker_max_concurrency: int = Field(default=4)
    ml_worker_queue_wait_seconds: float = Field(default=3.0)
    ml_zerogpu_daily_quota_seconds: float = Field(default=300.0)

    google_oauth_client_id: str = Field(default="")
    google_calendar_enabled: bool = Field(default=False)
    sms_provider_enabled: bool = Field(default=False)
    whatsapp_provider_enabled: bool = Field(default=False)
    telephony_provider_enabled: bool = Field(default=False)

    financial_engine_version: str = Field(default="navisure-fin-engine-2026.1")

    @property
    def effective_ml_worker_auth_token(self) -> str:
        return self.ml_worker_api_key.strip() or self.hf_token.strip()

    @property
    def effective_ml_worker_url(self) -> str:
        """Return configured ML worker URL; never synthesize localhost in production or when unset."""
        raw = self.ml_worker_url.strip().rstrip("/")
        if not raw or self.ml_worker_mode.strip().lower() == "disabled":
            return ""
        if self.app_env.strip().lower() in {"production", "prod", "staging"} and (
            "://127.0.0.1" in raw or "://localhost" in raw
        ):
            return ""
        return raw

    @property
    def is_hf_space_worker(self) -> bool:
        mode = self.ml_worker_mode.strip().lower()
        if mode == "hf_gradio":
            return True
        if mode == "rest":
            return False
        url = self.effective_ml_worker_url.lower()
        return ".hf.space" in url or "huggingface.co/spaces" in url

    @property
    def is_non_dev_env(self) -> bool:
        return self.app_env.strip().lower() not in {"development", "dev", "test", "local"}

    def validate_production_secrets(self) -> None:
        """Fail closed at startup in staging/production when required secrets are missing or dev defaults."""
        if not self.is_non_dev_env:
            return
        disallowed_literals = {
            "navisure-local-n8n-hmac-dev-key",
            "navisure-dev-ephemeral-signing-key",
            "navisure_local_dev_only",
        }
        missing_or_weak: list[str] = []
        jwt_sec = self.supabase_jwt_secret.strip()
        if not jwt_sec or jwt_sec in disallowed_literals:
            missing_or_weak.append("SUPABASE_JWT_SECRET")
        vp_sec = self.verification_proof_secret.strip()
        if not vp_sec or vp_sec in disallowed_literals or (jwt_sec and vp_sec == jwt_sec):
            missing_or_weak.append("VERIFICATION_PROOF_SECRET")
        n8n_sec = self.n8n_webhook_secret.strip()
        if not n8n_sec or n8n_sec in disallowed_literals:
            missing_or_weak.append("N8N_WEBHOOK_SECRET")
        if "navisure_local_dev_only" in self.database_url:
            missing_or_weak.append("DATABASE_URL")
        if missing_or_weak:
            joined = ", ".join(missing_or_weak)
            raise RuntimeError(
                f"Refusing to start in APP_ENV='{self.app_env}': missing or insecure default secret(s) for {joined}."
            )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
