<div align="center">

# NaviSuRe — Backend, Financial Engine & API Gateway

**Branch:** `ramaraju-backend` · **Lead:** Ramaraju · **ZENITH 2K26 · Team SyNtRax (BFSI-02)**  
**Production Deployment:** `https://api.syntraxapp.xyz` (Railway · FastAPI + Python 3.13 + Pydantic v2)

[![Python 3.13](https://img.shields.io/badge/Python-3.13-713B4A?style=for-the-badge)](apps/api/pyproject.toml)
[![FastAPI](https://img.shields.io/badge/OpenAPI-116_Operations_110_Paths-80617C?style=for-the-badge)](apps/api/README.md)
[![Financial Engine](https://img.shields.io/badge/Financial_Engine-Decimal_v2026.1-D8B991?style=for-the-badge)](apps/api/app/domain/financial_engine)
[![Ruff & Mypy](https://img.shields.io/badge/Static_Checks-Ruff_&_Mypy_Clean-463A39?style=for-the-badge)](.github/workflows/ci.yml)

</div>

---

## Backend Workstream Responsibility (`ramaraju-backend`)

This owner branch implements NaviSuRe's **authoritative backend server**, **deterministic financial math**, **auditable eligibility & suitability engine**, **security & authentication middleware**, **external provider adapters**, and **API integration tests** (`apps/api/`).

> Integrates via Pull Requests into `develop` (and `main` for verified releases) alongside [`sanjit-frontend-deployment`](https://github.com/ChVramaraju/NaviSuRe/tree/sanjit-frontend-deployment), [`nikhil-database`](https://github.com/ChVramaraju/NaviSuRe/tree/nikhil-database), and [`sanju-ml-agents-automation`](https://github.com/ChVramaraju/NaviSuRe/tree/sanju-ml-agents-automation).

---

## Backend Request & Governance Pipeline

```mermaid
flowchart LR
  REQ["Incoming Request\n(Vercel Frontend / Advisor / Admin / n8n)"] --> SEC["Security & Middleware Layer\n• CORS Strict Allowlist\n• Sliding-Window Rate Limiter (Redis / Memory Fallback)\n• JWT Decode (ES256 JWKS / HS256, 5s leeway)\n• Token Revocation Store & RBAC Check"]
  SEC --> |"Consent Enforced"| R["13 FastAPI v1 Routers\n(110 Paths · 116 OpenAPI Operations)"]

  subgraph CoreDomain["Authoritative Domain Logic (Zero LLM Arithmetic)"]
    FIN["Financial Engine v2026.1\n• Decimal Precision Only\n• Tri-State: known / explicit_zero / unknown\n• Needs Approach + HLV\n• Liquid vs Illiquid Partitioning\n• FutureShield Sensitivity Simulator"]
    HFE["Eligibility & Suitability Filter Engine\n• Age / Sum Assured / Term Bounds\n• Surplus Affordability Gate\n• Audit Reason Codes Pre-ML"]
  end

  subgraph Providers["Hardened External Provider Gateways"]
    VG["Voice Speech Gateway\nSarvam primary -> Gemini fallback"]
    HF["HF ZeroGPU Client\n300s/day Quota Ledger & Retry"]
    OLO["Olostep Ingestion Pipeline\nPDF Download · SHA-256 · Staging"]
    MAIL["Branded Auth & Transactional Email\nResend Custom Domain (no-reply@syntraxapp.xyz)"]
  end

  R --> FIN & HFE & VG & HF & OLO & MAIL
  R --> |"SQLAlchemy Async / asyncpg + Transactional Outbox"| DB[("Supabase PostgreSQL 18\nForced RLS + Storage")]
```

---

## FastAPI Module & Router Inventory (`apps/api/app/`)

### 1. API v1 Routers (`apps/api/app/api/v1/` — 13 Modules)

| Router Module | Responsibility | Key Guards & Capabilities |
|---|---|---|
| `health.py` | Health, readiness & build telemetry | Non-sensitive dependency probes (PG18, Redis, HF Space, Voice) |
| `identity_consent.py` | Registration, OTP dispatch, OAuth, profile & DPDP consent API | Pre-consent OTP before account creation; purpose-scoped consent matrix |
| `discovery.py` | Tri-state customer financial discovery (`26` tracked fields) | Strict `known` / `explicit_zero` / `unknown` preservation & field provenance |
| `financial.py` | Needs Approach, HLV, scenarios & FutureShield stress endpoints | Server-side `Decimal` computation (`navisure-fin-engine-2026.1`), read-only disclosure |
| `catalog_recommendations.py` | Insurers, insurance products, eligibility filtering & recommendations | Public anonymous browsing (`published_live`) + consented customer suitability |
| `policylens.py` | PDF upload, chunking, pgvector search, claim verification & compare | Enforces `15 MiB` upload cap, `policy_document_intelligence` consent, signed URLs |
| `ai_advisor.py` | Unified Supervisor chat gateway & customer/advisor AI isolation | Scope separation (`customer_advisor` vs `policylens` vs `advisor`), prompt-injection shield |
| `ai_voice.py` | Real-time 9-language STT (`/transcribe`), TTS (`/synthesize`) & `/capabilities` | Sarvam primary -> Gemini fallback, voice rate-limit bucket, PSTN remains locked |
| `advisors_bookings.py` | Verified advisor directory, availability slots & appointment lifecycle | Atomic PG RPC booking (`[201, 409]`), decline-to-share support, reschedule & cancel |
| `ingestion.py` | Admin Olostep scraping, PDF archival & field-level evidence verification | Admin-only publication transitions (`published_live`) & evidence verification triggers |
| `notifications_ops.py` | Notifications, preferences, admin governance & service monitoring | Anti-self-escalation checks, live HF Space quota telemetry, system health |
| `automation_webhooks.py` | Signed webhook receivers & n8n callback handlers | Constant-time HMAC-SHA256 verification (`X-NaviSuRe-Signature`) & replay protection |
| `frontend_bridge.py` | BFF aggregation, signed document download proxies & session hydration | Isolated `httpx.AsyncClient(trust_env=False)` proxy hygiene & owner-scoped signing |

### 2. Core Domain & Service Modules

- **`apps/api/app/domain/financial_engine/` (`engine.py`, `models.py`):** Exact `Decimal` computation of annual expenses, debt coverage, education/dependent goals, existing cover subtraction (with explicit `unknown` disclosure), liquid vs illiquid net worth, affordability bounds, scenario matrix comparison, and FutureShield income-shock simulations.
- **`apps/api/app/domain/recommendations/rules_engine.py`:** Deterministic eligibility & suitability gates running strictly ahead of any semantic/reranker ordering.
- **`apps/api/app/core/` (`config.py`, `database.py`, `security.py`, `deps.py`, `rate_limit.py`):** Typed `pydantic-settings` configuration (`Settings`), dual async SQLAlchemy (`asyncpg`) + `psycopg` engines, PyJWT ES256/HS256 decoding (`leeway: 5`), Sliding-Window Rate Limiting (Redis with in-memory test isolation), and token revocation.
- **`apps/api/app/services/`:**
  - `auth_emails.py` & `comms_providers.py`: Responsive Burgundy/Ivory (`#713B4A` / `#F7F1EB` / `#D8B991`) HTML transactional emails (`no-reply@syntraxapp.xyz`, `reply_to=support@syntraxapp.xyz`), sandbox restriction detection (`custom_domain_configured` vs `sandbox_restricted`), SMS/WhatsApp honest capability gating.
  - `voice_speech_gateway.py` & `voice_providers/`: Sarvam (`saaras:v3`, `bulbul:v3`) + Gemini (`gemini-3.5-flash-lite`, `gemini-3.8-flash-lite-tts`) automatic script/language resolution across all 9 Indian languages.
  - `ml_worker_client.py`: Private HF Gradio 5 ZeroGPU quota client (`300 GPU-sec/day` awareness, queue wait bounds, graceful CPU/deterministic fallback).
  - `olostep_ingestion.py`: Official Indian insurer brochure acquisition, SHA-256 deduplication, and field-level extraction evidence staging.

---

## Email, Auth & Provider Safety Architecture

```mermaid
sequenceDiagram
  autonumber
  participant C as Client / Browser
  participant API as FastAPI Auth & Comms
  participant RES as Resend Custom Domain (syntraxapp.xyz)
  participant DB as PostgreSQL 18

  C->>API: POST /api/v1/auth/otp/request
  API->>API: Validate purpose & rate limit
  API->>RES: Send branded HTML OTP (From: no-reply@syntraxapp.xyz)
  alt Sandbox Restricted or Provider Disabled
    RES-->>API: Structured capability status (not silent success)
    API-->>C: Honest delivery status & retry telemetry
  else Custom Domain Verified
    RES-->>C: Delivered responsive HTML email
    C->>API: POST /api/v1/auth/otp/verify
    API->>DB: Provision user + record initial consent version
  end
```

---

## Test Suites & Verification (`apps/api/tests/`)

15 automated Pytest suites covering pure financial math, auth, security, PolicyLens, Olostep ingestion, multilingual voice, and live PG18 RLS integration (`64 passed` under isolated ephemeral PostgreSQL 18):

- `test_financial_engine.py` · `test_recommendations_rules.py` · `test_auth_phase0.py` (including branded Resend email tests)
- `test_phase_b_identity_isolation.py` · `test_phase_c_financial_discovery.py` · `test_api_live_pg_integration.py`
- `test_end_to_end_11_journeys.py` · `test_stage2_3_evidence_admin.py` · `test_admin_monitoring_and_advisor_me.py`
- `test_ml_worker_zerogpu_and_registry.py` · `test_voice_gateway_v1.py` · `test_multilingual_voice_v2.py`
- `test_security_ocr_olostep_arq.py` · `test_security_olostep_automation_ml.py` · `test_subsystems_doc_ai_ml_automation_voice.py`

---

## Environment Configuration & Local Execution

```bash
# 1. Configure untracked backend & root .env from safe templates
cp .env.example .env
cp apps/api/.env.example apps/api/.env

# 2. Run static checks & financial unit suite inside apps/api
cd apps/api
.venv/Scripts/ruff.exe check --config pyproject.toml app tests
.venv/Scripts/pytest.exe -v tests/test_financial_engine.py

# 3. Run API locally (after integrating database & agents on develop)
.venv/Scripts/uvicorn.exe app.main:app --host 127.0.0.1 --port 58000 --reload
```

> Never expose `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SARVAM_API_KEY`, `OLOSTEP_API_KEY`, `RESEND_API_KEY`, `HF_TOKEN`, or `N8N_WEBHOOK_SECRET` in tracked files. See [`apps/api/.env.example`](apps/api/.env.example) for the complete 90-key contract.
