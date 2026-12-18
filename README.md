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

### Problem Solved & Core Purpose (`BFSI-02`)

- **Problem Addressed:** Generic insurance chatbots and aggregators frequently hallucinate coverage numbers, mix illiquid home equity into protection offsets, conceal eligibility exclusions, and leak sensitive customer financial data without explicit consent.
- **What the Backend Solves:** Enforces server-side Python `Decimal` arithmetic (`navisure-fin-engine-2026.1`), auditable pre-ML eligibility hard filters, verbatim-vs-AI PolicyLens claim provenance, purpose-scoped DPDP consent verification, atomic booking/rescheduling locks, and signed transactional outbox dispatch.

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

### 1. Key Environment Variables & Data Locations

- **Configuration Templates:** [`.env.example`](.env.example) and [`apps/api/.env.example`](apps/api/.env.example) (copied to gitignored `.env` / `apps/api/.env`; loaded via `Settings` in `apps/api/app/core/config.py`).

| Variable Group | Key Variables | Purpose |
|---|---|---|
| **Database & Auth** | `DATABASE_URL`, `DATABASE_DIRECT_URL`, `PG_TEST_DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWKS_URL` | Async/sync PostgreSQL 18 connections, Supabase Auth JWKS (`ES256`/`HS256`), and private Storage |
| **AI & Voice** | `GEMINI_API_KEY`, `GEMINI_MODEL`, `SARVAM_API_KEY`, `SARVAM_STT_MODEL`, `SARVAM_TTS_MODEL`, `HF_TOKEN`, `ML_WORKER_URL`, `ML_WORKER_MODE` | Gemini LLM/fallback speech, Sarvam 9-locale speech, and HF Gradio ZeroGPU inference |
| **Ingestion & Comms** | `OLOSTEP_API_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `REDIS_URL`, `N8N_WEBHOOK_BASE_URL`, `N8N_WEBHOOK_SECRET` | Brochure crawling, branded transactional emails, Redis rate limits, and HMAC-signed webhooks |
| **Safety Gates** | `TELEPHONY_PROVIDER_ENABLED=false`, `SMS_PROVIDER_ENABLED=false`, `WHATSAPP_PROVIDER_ENABLED=false`, `GOOGLE_CALENDAR_ENABLED=false` | Keeps unverified PSTN, SMS, WhatsApp, and Google Calendar adapters safely disabled |

- **Data & Document Locations:** Policy PDF parsing and OCR run via [`document-intelligence/navisure_docintel`](document-intelligence/navisure_docintel), persisting binaries to Supabase private Storage and extracted chunks/runs to PostgreSQL 18 (`database/migrations/` & synthetic seed fixtures integrated on `develop`/`main`).

### 2. Running & Testing Locally

```bash
# 1. Configure untracked backend & root .env from safe templates
cp .env.example .env
cp apps/api/.env.example apps/api/.env

# 2. Run static checks & standalone unit suite on this owner branch inside apps/api
cd apps/api
.venv/Scripts/ruff.exe check --config pyproject.toml app tests
.venv/Scripts/ruff.exe check --config ../../pyproject.toml ../../document-intelligence
.venv/Scripts/mypy.exe app
.venv/Scripts/pytest.exe -v tests/test_financial_engine.py

# 3. Run full 15-suite integration suite (after integrating database/ & agents/ on develop or main;
#    uses CI_DATABASE_URL or local Windows PG18 binaries at C:\Program Files\PostgreSQL\18\bin)
.venv/Scripts/pytest.exe -v

# 4. Run API locally (after integrating database & agents on develop)
.venv/Scripts/uvicorn.exe app.main:app --host 127.0.0.1 --port 58000 --reload
```

> Never expose `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SARVAM_API_KEY`, `OLOSTEP_API_KEY`, `RESEND_API_KEY`, `HF_TOKEN`, or `N8N_WEBHOOK_SECRET` in tracked files. See [`apps/api/.env.example`](apps/api/.env.example) for the complete contract.

---

## AI Usage & Transparency (Models, APIs, Agents & Coding Assistants)

- **Deterministic Boundary:** LLMs never perform authoritative financial calculations (`apps/api/app/domain/financial_engine/`) or override deterministic eligibility rules (`apps/api/app/domain/recommendations/rules_engine.py`).
- **External AI APIs & Models Used:**
  - **Google Gemini API** (`gemini-3.5-flash-lite`, `gemini-3.8-flash-lite-tts`) for conversational synthesis and STT/TTS fallback.
  - **Sarvam AI Speech API** (`saaras:v3` / `bulbul:v3`) for primary 9-language Indian STT/TTS (`apps/api/app/services/voice_speech_gateway.py`).
  - **Hugging Face Private ZeroGPU Worker (`chvramaraju/navisure-ml-worker`)** called via `apps/api/app/services/ml_worker_client.py` for embeddings (`MiniLM-L12`), intent (`IndicBERTv2`), reranking (`bge-reranker-base`), NLI (`bart-large-mnli`), summaries (`flan-t5-base`), and layout QA (`impira/layoutlm-document-qa`, MIT).
  - **Olostep Scraping API** (`olostep_ingestion.py`) for insurer brochure discovery into admin-reviewed staging tables.
- **Agents:** `apps/api/app/api/v1/ai_advisor.py` invokes the LangGraph Supervisor (`agents/supervisor/graph.py`, integrated on `develop`/`main`) with prompt-injection guards and PolicyLens scope separation.
- **AI Coding Assistants:** AI coding assistants (including Antigravity / Gemini coding assistants) assisted with scaffolding, refactoring, documentation, and test generation during ZENITH 2K26, with all domain math, security controls, and tests reviewed by Team SyNtRax.

---

## Originality Declaration, Pre-Built Code & Licences

- **Originality Declaration:** All backend domain logic, FastAPI routers, security middleware, and integration tests in `apps/api/` and `document-intelligence/` were originally authored by **Team SyNtRax** for **ZENITH 2K26 (BFSI-02)**. No application code from prior projects, past hackathons, or other teams was reused.
- **Open-Source Libraries Declared (`apps/api/pyproject.toml`):**

| Stack Layer | Dependencies | Licence |
|---|---|---|
| **Web & Validation** | `fastapi`, `uvicorn`, `pydantic`, `pydantic-settings`, `python-multipart`, `httpx` | `MIT` / `BSD-3-Clause` |
| **Database & Auth** | `sqlalchemy`, `asyncpg`, `pyjwt` (`MIT` / `BSD`); `psycopg` | `MIT` / `BSD` / `LGPL-3.0` (`psycopg`) |
| **DocIntel & OCR** | `pypdf` (`BSD-3-Clause`), `rapidocr-onnxruntime` (`Apache-2.0`), `beautifulsoup4`, `python-docx`, `pillow`; `pymupdf` | Permissive OSS; `pymupdf` dual `AGPL-3.0` / Commercial |
| **AI & Background Jobs** | `langgraph`, `langchain-core`, `arq`, `redis` (`MIT`); `google-genai` (`Apache-2.0`) | `MIT` / `Apache-2.0` |

> *Repository Licence Note:* No standalone root `LICENSE` file is committed yet; upstream packages retain their declared licences.

---

## Limitations & Known Issues

1. **Branch Scope Dependency:** On standalone `ramaraju-backend`, `database/migrations/` and `agents/` reside in their respective owner branches until merged into `develop`; branch CI runs `test_financial_engine.py`, whereas the full 15-suite API+RLS tests run post-integration on `develop`/`main`.
2. **Test Database Prerequisites:** Local multi-suite Pytest execution defaults to Windows PostgreSQL 18 binaries (`C:\Program Files\PostgreSQL\18\bin` in `apps/api/tests/conftest.py`) unless `CI_DATABASE_URL` is supplied.
3. **Gated Channels & Provider Dependencies:** PSTN voice calling remains locked (`HTTP 423`), while `SMS_PROVIDER_ENABLED`, `WHATSAPP_PROVIDER_ENABLED`, and `GOOGLE_CALENDAR_ENABLED` default to `false`. Transactional email custom-domain delivery depends on verified Resend DNS (`syntraxapp.xyz`).
4. **ZeroGPU Quota & PolicyLens Fail-Closed Behavior:** The HF ZeroGPU Space enforces a `300 GPU-sec/day` quota with potential cold starts; on quota exhaustion or ambiguous OCR/NLI evidence, endpoints gracefully fall back or return `Unknown / Requires Human Review`.
5. **Non-Advisory Regulatory Status:** Prototype built for ZENITH 2K26; not an IRDAI-licensed platform or certified financial advisory service.
