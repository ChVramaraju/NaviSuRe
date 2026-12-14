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
    supabase_jwt_audience: str = Field(default="authenticated")
    supabase_jwks_url: str = Field(default="http://localhost:54321/auth/v1/.well-known/jwks.json")
    redis_url: str = Field(default="")
    rate_limit_enabled: bool = Field(default=True)
    rate_limit_auth_per_minute: int = Field(default=30)
    rate_limit_default_per_minute: int = Field(default=120)
    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-3.5-flash-lite")

    olostep_api_key: str = Field(default="")
    resend_api_key: str = Field(default="")
    resend_from_email: str = Field(default="NaviSuRe <onboarding@resend.dev>")

    n8n_webhook_base_url: str = Field(default="http://127.0.0.1:55678/webhook")
    n8n_webhook_secret: str = Field(default="")
    ml_worker_url: str = Field(default="http://127.0.0.1:58002")

    google_oauth_client_id: str = Field(default="")
    google_calendar_enabled: bool = Field(default=False)
    sms_provider_enabled: bool = Field(default=False)
    whatsapp_provider_enabled: bool = Field(default=False)
    telephony_provider_enabled: bool = Field(default=False)

    financial_engine_version: str = Field(default="navisure-fin-engine-2026.1")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
