<div align="center">

# NaviSuRe — Navigation + Assurance

### *Intelligent Life Insurance Needs Finder & Digital Advisory Platform*

**"A platform that guides people towards suitable life protection and more confident decisions."**

**Team:** SyNtRax · **Competition:** ZENITH 2K26 · **Problem Statement:** BFSI-02  
**Production Domain:** [syntraxapp.xyz](https://syntraxapp.xyz) · **API Gateway:** [api.syntraxapp.xyz](https://api.syntraxapp.xyz)

[![Next.js 16](https://img.shields.io/badge/Next.js-16_App_Router-713B4A?style=for-the-badge)](apps/web/README.md)
[![FastAPI](https://img.shields.io/badge/FastAPI-116_Endpoints-80617C?style=for-the-badge)](apps/api/README.md)
[![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL_18-53_Forced_RLS_Tables-463A39?style=for-the-badge)](database/README.md)
[![Hugging Face ZeroGPU](https://img.shields.io/badge/Hugging_Face-6_Commercial_Models-D8B991?style=for-the-badge)](apps/ml-worker/README.md)
[![Languages](https://img.shields.io/badge/Locales-9_Indian_Languages-713B4A?style=for-the-badge)](apps/web/messages)
[![n8n Cloud](https://img.shields.io/badge/n8n_Cloud-8_Workflows-80617C?style=for-the-badge)](automation/README.md)

</div>

---

## Executive Overview

**NaviSuRe (Navigation + Assurance)** is an end-to-end life-insurance needs discovery, deterministic financial intelligence, evidence-grounded policy verification, and human-advisor orchestration platform built for Indian households.

Unlike opaque lead-generation aggregators or black-box chatbots, NaviSuRe enforces four strict architectural invariants:

1. **Deterministic Financial Engine Outside All LLMs (`v2026.1`)** — Python `Decimal` arithmetic owns every Human Life Value (HLV), Needs Approach, protection-gap, scenario-affordability, and hypothetical **FutureShield** stress calculation (`apps/api/app/domain/financial_engine/`). Unknown fields (`unknown` vs `explicit_zero`) are never coerced into `0`, and illiquid assets (such as primary residence) never offset income-replacement gaps.
2. **Hard Eligibility & Suitability Filtering Before ML Ranking** — Auditable deterministic eligibility rules (`apps/api/app/domain/recommendations/rules_engine.py` + PostgreSQL `fk_candidate_passed_hard_filter`) reject unsuitable plans *before* `bge-reranker-base` / `MiniLM-L12` cross-lingual relevance ranking.
3. **Evidence-Grounded PolicyLens (`navisure_docintel` + `pgvector` + NLI + Layout QA)** — Verbatim extracted policy clauses remain visually and architecturally separated from AI plain-language summaries (`google/flan-t5-base`), NLI support verdicts (`facebook/bart-large-mnli`), and layout-aware QA (`impira/layoutlm-document-qa`, MIT license). Unsupported claims fail closed as `Unknown / Requires Human Review`.
4. **PostgreSQL 18 Force-RLS & DPDP Consent Boundaries** — Supabase Auth + PostgreSQL 18 enforce `FORCE ROW LEVEL SECURITY` across all **53 tables** (`100` RLS policies), GiST slot locking (`btree_gist`) + atomic booking RPCs, purpose-scoped DPDP consents, anti-escalation triggers, and WORM `audit_logs`.

---

## End-to-End Platform Architecture

![NaviSuRe System & Cloud Deployment Architecture](docs/final-deliverables/diagrams/fig1_system_deployment_architecture.png)

```mermaid
flowchart LR
  subgraph Client["Edge & Client Workspaces (syntraxapp.xyz)"]
    WEB["Next.js 16 + React 19 + TypeScript 5\n66 App Router Pages · 9 Locales\nCustomer · Advisor · Admin"]
    MIC["Web Audio API Recorder\n16kHz PCM/WAV · AudioWorklet"]
  end

  subgraph CoreAPI["FastAPI Backend Gateway (api.syntraxapp.xyz · Railway)"]
    AUTH["JWKS ES256/HS256 + Rate Limiter\nConsent Gate + Role RBAC"]
    FIN["Deterministic Financial Engine\nv2026.1 (Decimal HLV & FutureShield)"]
    RULES["Hard Eligibility & Suitability\nPre-ML Filtering Engine"]
    DOC["PolicyLens RAG + OCR\nPyMuPDF + RapidOCR + pgvector"]
    SUP["LangGraph Supervisor\n6 Bounded Specialists + Guardrails"]
    VG["Voice Speech Gateway\nSarvam saaras/bulbul -> Gemini Fallback"]
    ING["Olostep Ingestion & PDF Archive\nSHA-256 + Evidence Provenance"]
  end

  subgraph Inference["AI, ML & Voice Providers"]
    HF["Private HF ZeroGPU Space\nchvramaraju/navisure-ml-worker\n6 Commercial Apache-2.0 / MIT Models"]
    GEM["Google Gemini API\ngemini-3.5-flash-lite / TTS"]
    SAR["Sarvam AI Speech API\n9 Indian Locales STT & TTS"]
    OLO["Olostep Scraper & Resend\nno-reply@syntraxapp.xyz"]
  end

  subgraph DataAuto["Data, Storage & Transactional Automation"]
    PG["Supabase Hosted PostgreSQL 18\n14 Migrations · 53 Forced-RLS Tables\npgvector 384-d · GiST · WORM Audit"]
    ST["Supabase Private Storage\nPolicyLens PDFs · Official Brochures · KYC"]
    ARQ["Redis + ARQ Outbox Worker\nIST Quiet Hours · Weekly Cap · HMAC"]
    N8N["n8n Cloud\n8 Workflow Orchestrations"]
  end

  WEB <-->|"HTTPS JSON / SSE / Bearer JWT"| AUTH
  MIC -->|"Consent-Gated Turn"| VG
  AUTH --> FIN & RULES & DOC & SUP & VG & ING
  DOC <-->|"CPU + ZeroGPU Gradio"| HF
  SUP <-->|"Tool-Grounded Synthesis"| HF & GEM
  VG -->|"Primary"| SAR
  VG -->|"Fallback"| GEM
  ING --> OLO
  FIN & RULES & DOC & ING --> PG
  DOC & ING --> ST
  AUTH -->|"Transactional Outbox"| PG
  PG --> ARQ -->|"Signed X-NaviSuRe-Signature"| N8N
```

---

## Core Subsystems & Metrics Snapshot

| Subsystem | Location | Production & Code Reality | Key Guarantees |
|---|---|---|---|
| **Web Frontend** | [`apps/web`](apps/web/README.md), [`packages/*`](packages) | Next.js 16, React 19, **66** App Router pages (`+2` route handlers), **9** locales (`en`, `hi`, `te`, `ta`, `kn`, `ml`, `bn`, `mr`, `gu`) | `ADR-001` Burgundy/Ivory/Champagne Gold Light & Dark tokens, WCAG 2.2 AA, live/mock bridge isolation |
| **FastAPI Core** | [`apps/api`](apps/api/README.md) | **110** OpenAPI paths / **116** HTTP operations across **13** modular v1 routers, Pydantic v2, `mypy` strict (`40` files, `0` errors) | Deterministic `Decimal` financial math, pre-ML hard rules, `5s` JWT leeway, Redis + in-memory rate limits |
| **Database & RLS** | [`database/`](database/README.md) | PostgreSQL 18 (`pgvector 384-d`, `btree_gist`), **14** migrations (`0001..0014`), **53** forced-RLS tables, **100** policies | Dual `ENABLE` + `FORCE ROW LEVEL SECURITY`, anti-escalation triggers, atomic booking RPC, WORM audit |
| **ML & ZeroGPU** | [`ml/`](ml/README.md), [`apps/ml-worker/`](apps/ml-worker/README.md) | **6** commercial models hosted on private HF Space (`chvramaraju/navisure-ml-worker`), `300s/day` quota ledger | Strictly blocks non-commercial `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`) in favor of `impira/layoutlm-document-qa` (`MIT`) |
| **LangGraph & OCR** | [`agents/`](agents/README.md), [`document-intelligence/`](document-intelligence/README.md) | 1 Supervisor + **6** bounded specialists; PyMuPDF + RapidOCR chunker (`6/6` routing accuracy, `injection_blocked: true`) | Zero ungrounded financial arithmetic inside LLM prompts; automatic prompt-injection blocking & fallback |
| **Multilingual Voice** | `apps/api/app/services/voice_providers/`, [`apps/voice-service/`](apps/voice-service/README.md) | Real-time 9-language STT -> Intent/Turn -> TTS across Customer, Discovery, PolicyLens & Advisor assistants | Sarvam AI primary (`saaras:v3`/`bulbul:v3`) + Gemini fallback; telephony PSTN cleanly locked at `HTTP 423` |
| **Outbox & n8n** | [`automation/`](automation/README.md) | Redis + ARQ transactional outbox + **8** imported n8n Cloud workflows with HMAC-SHA256 webhooks | Enforces `21:00–08:00 IST` quiet hours, weekly frequency caps, DPDP revocation purge, idempotency |

---

## Multi-Role Workspaces & Visual Gallery

![NaviSuRe Frontend Workspaces & Routes](docs/final-deliverables/diagrams/fig2_frontend_workspaces_and_routes.png)

NaviSuRe ships **66 App Router pages** spanning public education & landing, pre-consent registration/auth, Customer Workspace, Advisor Portal, and Admin Governance Command Centre:

<div align="center">
<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/demos/customer-workspace-redesign/assets/dashboard-desktop-dark.png" alt="Customer Dashboard Dark Mode" /><br/>
      <sub><b>Customer Workspace Dashboard</b> (Dark Theme · <code>/dashboard</code>)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/demos/financial-intelligence-f3/assets/future-shield-desktop-dark.png" alt="FutureShield Sensitivity Simulator" /><br/>
      <sub><b>FutureShield Sensitivity Simulator</b> (Hypothetical Stress Analysis · <code>/future-shield</code>)</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/demos/insurance-discovery-f4/assets/policylens-workbench-desktop-dark.png" alt="PolicyLens 4-Layer Trust Workbench" /><br/>
      <sub><b>PolicyLens Trust Workbench</b> (Verbatim vs AI Comparison · <code>/policy-lens/[id]</code>)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/demos/customer-workspace-complete/assets/voice-desktop-light.png" alt="Multilingual Voice Sanctuary" /><br/>
      <sub><b>Multilingual Voice Sanctuary</b> (9 Indian Locales · <code>/voice</code>)</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/demos/advisor-portal-f6/assets/01-dashboard-desktop-dark.png" alt="Advisor Portal Dashboard" /><br/>
      <sub><b>Advisor Portal Workspace</b> (Consent-Filtered Portfolio · <code>/advisor/dashboard</code>)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/demos/admin-portal-f7/assets/01-command-centre-desktop-dark.png" alt="Admin Governance Command Centre" /><br/>
      <sub><b>Admin Governance Command Centre</b> (RBAC & Model Health · <code>/admin</code>)</sub>
    </td>
  </tr>
</table>
</div>

<details>
<summary><b>Complete Route Inventory (66 App Router Pages across 5 Workspaces)</b></summary>

- **Public & Auth (`6` pages + `2` handlers):** `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-otp`, plus `/auth/callback` and `/favicon.ico` route handlers.
- **Customer Onboarding & Core (`15` pages):** `/onboarding`, `/onboarding/consent`, `/profile`, `/discovery`, `/discovery/review`, `/dashboard`, `/needs-analysis`, `/needs-analysis/scenarios`, `/future-shield`, `/settings/{account,notifications,privacy,security}`.
- **Customer Discovery, PolicyLens & Advisory (`13` pages):** `/products`, `/compare`, `/recommendations`, `/policy-lens`, `/policy-lens/[id]`, `/policy-lens/compare`, `/advisor-ai`, `/advisors`, `/appointments`, `/voice`, `/notifications`, `/education`, `/faq`.
- **Advisor Portal (`16` pages):** `/advisor`, `/advisor/dashboard`, `/advisor/onboarding`, `/advisor/profile`, `/advisor/enquiries`, `/advisor/calendar`, `/advisor/appointments`, `/advisor/follow-ups`, `/advisor/advisory`, `/advisor/ai`, `/advisor/voice`, `/advisor/policylens`, `/advisor/communications`, `/advisor/notifications`, `/advisor/analytics`, `/advisor/settings`.
- **Admin Governance Command Centre (`18` pages):** `/admin`, `/admin/advisors`, `/admin/customers`, `/admin/insurers`, `/admin/products`, `/admin/ingestion`, `/admin/rules`, `/admin/recommendations`, `/admin/appointments`, `/admin/communications`, `/admin/consent`, `/admin/audit`, `/admin/rbac`, `/admin/models`, `/admin/monitoring`, `/admin/analytics`, `/admin/feedback`, `/admin/settings`.

</details>

---

## Deterministic Financial Engine & Hard Eligibility Pipeline

![Financial Engine & Suitability Pipeline](docs/final-deliverables/diagrams/fig3_financial_engine_and_suitability_pipeline.png)

```mermaid
flowchart TD
  IN["Customer Discovery State\n(Tri-State: known | explicit_zero | unknown)"] --> FIN["Python Decimal Engine v2026.1\n1. Needs Approach\n2. Human Life Value (HLV)\n3. Liquid vs Illiquid Partition\n4. FutureShield Stress Test"]
  FIN --> |"Coverage Target + Gap + Affordability"| HARD["Auditable Deterministic Hard Filter Engine\nAge Window · Sum Assured Bounds\nTerm Fit · Premium-to-Surplus Cap · Publication State"]
  HARD --> |"Disqualified (Audit Reason Codes)"| EXC["Excluded Bucket\nTransparent Eligibility Explanations\nNever Seen by ML Reranker"]
  HARD --> |"Eligible Only (fk_candidate_passed_hard_filter)"| ML["CPU / ZeroGPU Cross-Lingual ML Ranking\nMiniLM-L12 (384-d) + BGE-Reranker-Base"]
  ML --> OUT["Suitability-Ranked Matches\nCoverage Score · Gap Fit · Per-Plan Grounded Q&A"]
```

---

## PolicyLens, LangGraph Specialists & 6 Commercial Hugging Face Models

![LangGraph Agents & PolicyLens Flow](docs/final-deliverables/diagrams/fig4_langgraph_agents_and_policylens_flow.png)

### PolicyLens Evidence-Grounded Claim Verification Flow

```mermaid
sequenceDiagram
  autonumber
  actor U as Customer
  participant UI as PolicyLens Workbench
  participant API as FastAPI PolicyLens Router
  participant DOC as navisure_docintel (PyMuPDF + RapidOCR)
  participant PG as PostgreSQL pgvector (384-d)
  participant HF as HF ZeroGPU Space (6 Models)

  U->>UI: Upload Policy PDF (<= 15 MiB) + Ask Claim Question
  UI->>API: POST /api/v1/policylens/documents (policy_document_intelligence consent check)
  API->>DOC: Extract text, tables, OCR spans & SHA-256 checksum
  DOC-->>API: Chunks + Page/Section Provenance
  API->>HF: MiniLM-L12 384-d embeddings
  API->>PG: Store document_chunks + pgvector cosine index
  U->>API: POST /api/v1/policylens/verify-claim
  API->>PG: Retrieve top-k matching verbatim clauses
  API->>HF: BART-Large-MNLI entailment + BGE Reranker + LayoutLM Document QA (MIT)
  HF-->>API: Entailment / Contradiction / Neutral scores + confidence
  alt Provenance & Entailment Threshold Met
    API-->>UI: Supported / Refuted + Verbatim Quote + Page/Section Citation
  else Ambiguous or Unverified Evidence
    API-->>UI: Unknown / Requires Human Review + Optional Admin Escalation
  end
```

### Commercial ML Model Constellation (`ml/registry/model_manifest.json`)

| Model ID & Pin | License | Role | Compute Tier | Observed Repo Benchmark Evidence |
|---|---|---|---|---|
| `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (`minilm-insurance-ft`) | Apache-2.0 | 384-d multilingual semantic embeddings for RAG & pgvector | CPU Resident (`0s` quota) | Test binary acc **`0.8333`** vs base `0.6667` (`+0.1666`), cosine margin `0.2293`; OOD **`0.8333`** |
| `ai4bharat/IndicBERTv2-MLM-only` (`indicbert-intent-ft`) | MIT | 6-class multilingual advisory intent routing | CPU Resident (`0s` quota) | Val macro-F1 **`1.0`**, held-out test acc **`0.9167`** (`0.9111` macro-F1 vs `0.0476` base); OOD **`1.0`** |
| `BAAI/bge-reranker-base` | MIT | Cross-encoder reranking of eligible plans & chunks | ZeroGPU (`5s/call`) | Pairwise OOD ranking **`1.0`**, positive margin `-3.488` vs `-10.057` |
| `facebook/bart-large-mnli` | MIT | Policy claim entailment vs contradiction verification | ZeroGPU (`8s/call`) | Entailment prob `0.9767` (supported) vs `0.0004` (unsupported); OOD verdict **`0.6667`** |
| `google/flan-t5-base` | Apache-2.0 | Plain-language clause normalization & summaries | ZeroGPU (`10s/call`) | Mean latency `~1.7s`, clean non-empty policy summaries |
| `impira/layoutlm-document-qa` | MIT | Document layout QA replacing commercial-blocked `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`) | ZeroGPU (`10s/call`) | Exact substring OOD accuracy **`1.0`**, sample extraction `30 days` (`0.9915` confidence) |

---

## Database Schema, Force-RLS & Data Flow Diagrams

<div align="center">
<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/final-deliverables/diagrams/fig5_database_er_overview.png" alt="Database Entity-Relationship Overview" /><br/>
      <sub><b>53 Forced-RLS PostgreSQL 18 Tables</b> across 14 Migrations (`0001..0014`)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/final-deliverables/diagrams/fig6_dfd_level0_and_level1.png" alt="DFD Level 0 and Level 1" /><br/>
      <sub><b>Data Flow Diagrams (Level 0 & Level 1)</b></sub>
    </td>
  </tr>
</table>
</div>

- **Migrations:** `database/migrations/0001..0014` (`19` custom enums, `25` PL/pgSQL functions, `35` triggers, `29` indexes, `100` RLS policies).
- **Concurrency & Governance:** `btree_gist` exclusion constraint + `book_advisor_slot` / `reschedule_appointment_atomic` RPCs prevent double-booking races (`[201, 409]`); `audit_logs` rejects `UPDATE` and `DELETE` via WORM trigger; `enforce_role_governance` prevents self-promotion to `admin`/`ops`.

---

## Automation Outbox & n8n Cloud Workflows (`automation/`)

<div align="center">
<img src="automation/n8n/migration-archive/evidence/02_n8n_cloud_overview_all_8.png" alt="All 8 NaviSuRe Workflows on n8n Cloud" width="88%" />
<br/><sub><i>All 8 production-ready workflows migrated cleanly to <b>n8n Cloud</b> (<code>ramaraju.app.n8n.cloud</code>) under 3 organized folders; archived with HMAC signatures and ARQ outbox safeguards.</i></sub>
</div>

| # | Workflow Name | Folder / Trigger | Key Policy & Outbox Guardrail |
|---|---|---|---|
| `01` | `01_appointment_booking_outbox.json` | Customer & Appointments (`POST`) | Transactional outbox -> HMAC-SHA256 dispatch + `21:00–08:00 IST` quiet hours |
| `02` | `02_dpdp_consent_revocation_purge.json` | Compliance & PolicyLens (`POST`) | Immediate AI context purge + cache invalidation upon DPDP withdrawal |
| `03` | `03_policylens_human_review_escalation.json` | Compliance & PolicyLens (`POST`) | Escalates `Unknown / Requires Human Review` claims to Admin queue |
| `04` | `04_customer_registration_welcome.json` | Customer & Appointments (`POST`) | Consent-gated post-verification welcome dispatch via Resend (`no-reply@syntraxapp.xyz`) |
| `05` | `05_appointment_reminder_dispatch.json` | Customer & Appointments (`Schedule`) | Hourly reminder sweep honoring quiet hours & weekly notification cap |
| `06` | `06_olostep_product_ingestion_refresh.json` | Operations & Ingestion (`Schedule`) | Scheduled Olostep insurer catalogue crawl -> FastAPI staging ingestion |
| `07` | `07_notification_channel_dispatch.json` | Operations & Ingestion (`POST`) | Multi-channel router (`email` live; `sms`/`whatsapp` gated until provider verification) |
| `08` | `08_operational_health_alert.json` | Operations & Ingestion (`Schedule`) | Periodic API, database & HF ZeroGPU health probe (`5 min`) |

---

## Repository Governance & Branch Ownership (`AGENTS.md`)

| Branch | Lead / Scope | Primary Owned Directories |
|---|---|---|
| [`main`](https://github.com/ChVramaraju/NaviSuRe/tree/main) | Verified Release Branch | Complete integrated platform + flagship documentation & deliverables |
| [`develop`](https://github.com/ChVramaraju/NaviSuRe/tree/develop) | Integration Branch | Active PR integration target before `main` releases |
| [`sanjit-frontend-deployment`](https://github.com/ChVramaraju/NaviSuRe/tree/sanjit-frontend-deployment) | **Sanjit** — Frontend & Vercel | `apps/web/`, `packages/*`, `docs/design/` |
| [`ramaraju-backend`](https://github.com/ChVramaraju/NaviSuRe/tree/ramaraju-backend) | **Ramaraju** — Backend & Engine | `apps/api/`, auth/security, financial engine, rules engine, API tests |
| [`nikhil-database`](https://github.com/ChVramaraju/NaviSuRe/tree/nikhil-database) | **Nikhil** — Database & RLS | `database/`, `supabase/`, migrations `0001..0014`, seeds, rollbacks, RLS checks |
| [`sanju-ml-agents-automation`](https://github.com/ChVramaraju/NaviSuRe/tree/sanju-ml-agents-automation) | **Sanju** — ML, Agents & Automation | `ml/`, `agents/`, `document-intelligence/`, `apps/ml-worker/`, `apps/voice-service/`, `automation/`, `docs/final-deliverables/` |

---

## Quick Start & Environment Setup

### 1. Environment Variables (`.env.example`)
Every service reads strictly from gitignored local `.env` / `.env.local` files mapped cleanly in [`.env.example`](.env.example), [`apps/api/.env.example`](apps/api/.env.example), [`apps/web/.env.example`](apps/web/.env.example), and [`database/.env.example`](database/.env.example).

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp database/.env.example database/.env
# Fill in your PostgreSQL, Supabase, Gemini, Sarvam, Olostep, Resend, Hugging Face, and n8n credentials locally.
```

### 2. Local Development & Verification Commands

```bash
# Frontend Workspace (pnpm 10 + Node 22)
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=30000

# Backend & Python Workspace (Python 3.13 + Ruff + Mypy + Pytest)
./apps/api/.venv/Scripts/ruff.exe check agents automation document-intelligence ml apps/api apps/ml-worker apps/voice-service
cd apps/api && .venv/Scripts/mypy.exe app && .venv/Scripts/pytest.exe -v
```

---

## Formal Engineering Deliverables (`docs/final-deliverables/`)

| Document | Title | Formats |
|---|---|---|
| `01` | Complete System & Architecture Reference | [`docx`](docs/final-deliverables/01_NAVISURE_COMPLETE_TECHNICAL_DOCUMENTATION.docx) · [`pdf`](docs/final-deliverables/01_NAVISURE_COMPLETE_TECHNICAL_DOCUMENTATION.pdf) |
| `02` | Formal Problem Statement (BFSI-02) | [`docx`](docs/final-deliverables/02_NAVISURE_PROBLEM_STATEMENT.docx) · [`pdf`](docs/final-deliverables/02_NAVISURE_PROBLEM_STATEMENT.pdf) |
| `03` | Software Requirements Specification (SRS) | [`docx`](docs/final-deliverables/03_NAVISURE_SOFTWARE_REQUIREMENTS_SPECIFICATION.docx) · [`pdf`](docs/final-deliverables/03_NAVISURE_SOFTWARE_REQUIREMENTS_SPECIFICATION.pdf) |
| `04` | System Design & Engineering Document | [`docx`](docs/final-deliverables/04_NAVISURE_DESIGN_ENGINEERING_DOCUMENT.docx) · [`pdf`](docs/final-deliverables/04_NAVISURE_DESIGN_ENGINEERING_DOCUMENT.pdf) |
| `05` | Testing & Validation Report | [`docx`](docs/final-deliverables/05_NAVISURE_TESTING_AND_VALIDATION_DOCUMENT.docx) · [`pdf`](docs/final-deliverables/05_NAVISURE_TESTING_AND_VALIDATION_DOCUMENT.pdf) |

---

<div align="center">
<sub>Built by <b>Team SyNtRax</b> — B.V. Raju Institute of Technology (BVRIT), Narsapur · ZENITH 2K26 · BFSI-02</sub>
</div>
