# NaviSuRe FastAPI Backend (`apps/api`)

Authoritative Python 3.13 / FastAPI service powering financial math, pre-ML suitability rules, PolicyLens RAG, LangGraph advisory orchestration, Sarvam/Gemini multilingual voice gateway, Olostep catalog ingestion, and Resend transactional auth emails.

```mermaid
flowchart LR
  ROUTER["13 Modular v1 Routers\n(110 Paths · 116 OpenAPI Ops)"] --> DOMAIN["Deterministic Domain Layer\n• financial_engine/ (Decimal v2026.1)\n• recommendations/rules_engine.py"]
  ROUTER --> SVC["Services Layer\n• voice_speech_gateway.py\n• ml_worker_client.py\n• olostep_ingestion.py\n• auth_emails.py & comms_providers.py"]
  DOMAIN & SVC --> CORE["Core Security & Persistence\n• JWKS ES256/HS256 (5s leeway)\n• Sliding-Window Rate Limiter\n• Dual AsyncPG / Psycopg Engines"]
```

## Module Map
- `app/api/v1/` — `health`, `identity_consent`, `discovery`, `financial`, `catalog_recommendations`, `policylens`, `ai_advisor`, `ai_voice`, `advisors_bookings`, `ingestion`, `notifications_ops`, `automation_webhooks`, `frontend_bridge`
- `app/domain/` — `financial_engine/` (`engine.py`, `models.py`), `recommendations/` (`rules_engine.py`)
- `app/core/` — `config.py`, `database.py`, `deps.py`, `rate_limit.py`, `security.py`
- `tests/` — `15` Pytest suites against isolated ephemeral PostgreSQL 18 clusters

## Local Commands
```bash
cp .env.example .env
.venv/Scripts/ruff.exe check --config pyproject.toml app tests
.venv/Scripts/mypy.exe app
.venv/Scripts/pytest.exe -v
```
