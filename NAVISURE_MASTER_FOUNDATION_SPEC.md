# NaviSuRe — Master Foundation Specification

**Product:** NaviSuRe (Navigation + Assurance)  
**Team:** SyNtRax · **Competition:** ZENITH 2K26 · **Problem:** BFSI-02 — Intelligent Life Insurance Needs Finder & Digital Advisory Platform.

> This is the approved foundation specification. It describes intended architecture and acceptance requirements, not a claim that the features are implemented or production-ready.

## 1. Product requirements

NaviSuRe helps people understand life-insurance protection needs, evaluate policy information, explore suitable options, and connect with human advisors.

### Customer discovery
Collect age/date of birth, occupation/employment, income, expenses, savings/assets/investments, loans/liabilities/EMIs, dependents and relationships, children’s education and other long-term goals, current insurance cover, premium commitments, policy duration preference, retirement age, premium budget, eligibility and preferences. Provide understandable conversational onboarding, validation, progress, draft persistence, review/correction, missing-information prompts, and consent.

### Financial intelligence
Provide deterministic, versioned Human Life Value (HLV) and Needs Approach calculations. Account for liabilities, future obligations, eligible assets and existing cover without double counting. Calculate required cover and protection gap. Model affordability and coverage/tenure scenarios. Disclose assumptions, missing information, uncertainty and calculation provenance. Stress scenarios (income reduction or expense increase) are hypothetical sensitivity analyses, not guaranteed forecasts. Do not conflate life insurance with health or job-loss coverage, and do not promise premiums will remain affordable during every crisis.

### Recommendations
Apply auditable eligibility and suitability hard filters before ranking. Explain recommendations, exclusions, limitations, evidence, uncertainty and reasons for non-recommendation. Support no-match and insufficient-information outcomes and customer challenge/review. An ML ranking model cannot independently decide suitability.

### Signature capabilities
- **FutureShield:** hypothetical financial scenario simulator for shocks, coverage, tenure, affordability and family protection shortfalls.
- **PolicyLens:** independent policy evaluator for document extraction, benefits, conditions, exclusions, comparison, evidence verification, conflict detection and human-review flags.

### Roles and experiences
- Customer: education/FAQs, onboarding, needs analysis, recommendations, comparison, dashboard, privacy/consent and advisor access.
- Advisor: profile, specialization, availability, slots, booking, rescheduling, cancellation, history and follow-up.
- Admin/operations: customer/advisor/product management, verification, document ingestion, appointments, feedback, recommendation monitoring, audit logs, model health, analytics, data freshness and RBAC.

### Communication and voice
Consent-based email, in-app, WhatsApp where supported and approved, and SMS fallback. Enforce quiet hours, frequency caps and opt-out. Voice AI calling is mandatory in the architecture; verify provider capability, inbound/outbound scope, consent, human handoff and applicable requirements before activation.

### Languages
Plan English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi and Gujarati. Require language-parity testing; do not assume equal model quality.

### Synthetic hackathon fixtures
14 fictional insurance products, 200 synthetic customer profiles and 15 synthetic advisors with bookable slots. Label all synthetic/demo data conspicuously and never represent it as real market data.

## 2. Approved monorepo architecture

```text
NaviSuRe/
├── apps/
│   ├── web/                       # Next.js frontend
│   ├── api/                       # FastAPI backend
│   ├── ml-worker/                 # ML inference/training jobs
│   └── voice-service/             # Voice AI and calling
├── packages/
│   ├── shared-types/
│   ├── shared-schemas/
│   ├── api-client/
│   ├── design-tokens/
│   └── shared-config/
├── agents/
│   ├── supervisor/
│   ├── financial_discovery/
│   ├── life_cover_affordability/
│   ├── insurance_discovery/
│   ├── policy_auditor/
│   ├── customer_advisory/
│   └── appointment_followup/
├── ml/
│   ├── models/ datasets/ training/ evaluation/
│   ├── inference/ registry/ artifacts/
├── database/
│   ├── migrations/ schemas/ seeds/ policies/
├── automation/
│   ├── n8n/ workflows/ webhooks/ schedulers/
├── document-intelligence/
│   ├── ingestion/ extraction/ ocr/
│   ├── layout-analysis/ chunking/ retrieval/
├── infrastructure/
│   ├── docker/ deployment/ monitoring/ ci-cd/
├── docs/
│   ├── architecture/ product/ database/ ai-ml/
│   ├── api/ security/ design/ development/
├── tests/
│   ├── unit/ integration/ e2e/ security/ performance/
├── .github/
│   ├── workflows/ ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
├── docker-compose.yml
├── pnpm-workspace.yaml
├── pyproject.toml
├── README.md
├── CONTRIBUTING.md
├── SECURITY.md
└── .gitignore
```

This is a scaffold, not a requirement to implement every subsystem immediately.

## 3. Master technology stack

### Frontend
Next.js App Router, React 19, TypeScript 5, Tailwind CSS v4, shadcn/ui, Radix UI, Lucide React, Motion for React, GSAP/ScrollTrigger, Three.js, React Three Fiber, Drei, TanStack Query, Zustand, React Hook Form, Zod, Recharts, next-intl, Web Audio API, WebSockets/SSE, and Supabase SSR/Auth integration.

### Backend
Python 3.13, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2.x Async, Alembic, HTTPX, JWT/JWKS validation. Start with a modular monolith and separate workers for heavy ML/background tasks; avoid premature microservices.

### Data and identity
Supabase PostgreSQL, Supabase Auth, Supabase Storage, pgvector, PostgreSQL RLS, Redis and ARQ. Email/password, email OTP, Google OAuth and mobile OTP; WhatsApp OTP only where provider support, approved templates, consent and applicable requirements are verified.

### AI and orchestration
Google Gemini API/function calling, LangGraph, LangChain Core, Pydantic structured outputs, PostgreSQL LangGraph checkpointer and pgvector RAG. LLMs orchestrate and explain; deterministic Python owns authoritative financial calculations.

### Required Hugging Face models
1. `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` — multilingual semantic embeddings and retrieval.
2. `BAAI/bge-reranker-base` — rerank policy/product passages.
3. `facebook/bart-large-mnli` — evidence support/contradiction/insufficient-evidence classification.
4. `google/flan-t5-base` — structured text transformation and summarization support.
5. `microsoft/layoutlmv3-base` — document layout, section and field understanding.
6. `ai4bharat/IndicBERTv2-MLM-only` — Indic-language understanding/classification.

Verify model cards, licenses, revisions, task suitability and deployment constraints. Tooling may include PyTorch, Transformers, Sentence Transformers, Hugging Face Datasets, Accelerate, scikit-learn, SciPy, NumPy, Pandas, ONNX/ONNX Runtime and Hugging Face Hub.

Fine-tuning priorities: multilingual MiniLM for insurance semantic matching; LayoutLMv3 for policy section/field classification; IndicBERTv2 for Indian-language intent classification. Integrate and evaluate the other three pretrained first. Training requires data provenance, train/validation/test separation, baselines, metrics, error analysis, model cards, registry, deployment and rollback. Synthetic data cannot substantiate real-world performance.

### Document intelligence
PyMuPDF, pdfplumber, Camelot, python-docx, Tesseract OCR, PaddleOCR, LayoutLMv3 and pgvector. Pipeline: secure ingestion → extraction/OCR → layout/section detection → chunking with provenance → embeddings → retrieval → reranking → grounded explanation → evidence validation.

### Data, automation and integrations
Official insurer APIs/partner feeds and permitted official sources. Olostep for permitted discovery/extraction/freshness monitoring, not as policy truth absent official evidence. Crustdata only for company/insurer firmographic enrichment. Playwright for permitted automation/testing. n8n Cloud, ARQ/Redis, Resend, Twilio as a candidate subject to India/provider verification, and Google Calendar API. Database owns booking/double-booking integrity; n8n is downstream automation. Use transactional outbox, signed webhooks, idempotency, retries and dead-letter handling.

### Observability, testing, security and deployment
Sentry, privacy-scrubbed PostHog, Pytest, Vitest, React Testing Library, Playwright, k6, ESLint, Ruff, mypy, Gitleaks and dependency scanning. Target WCAG 2.2 AA and OWASP-aligned controls. Deployment targets: Vercel frontend, managed API/worker containers, Supabase DB/storage, managed Redis, separate cloud GPU training/inference as needed, n8n Cloud, GitHub Actions and Docker. Verify current versions and provider support before implementation.

## 4. AI agent architecture

A central **Supervisor Agent** coordinates six specialists; customers see one coherent AI advisor:
1. Financial Discovery Agent.
2. Life Cover & Affordability Agent.
3. Insurance Discovery Agent.
4. Independent Policy Auditor.
5. Customer Understanding & Advisory Agent.
6. Appointment & Follow-up Agent.

Tool examples: `collect_financial_profile`, `validate_customer_inputs`, `identify_missing_information`, `calculate_hlv`, `calculate_needs_approach`, `calculate_protection_gap`, `run_stress_scenario`, `search_insurance_catalog`, `filter_eligibility`, `match_products`, `rank_products`, `retrieve_policy_evidence`, `verify_policy_claim`, `check_exclusions`, `audit_recommendation`, `explain_calculation`, `explain_recommendation`, `check_customer_understanding`, `find_advisor_slots`, `book_appointment`, `reschedule_appointment`, `dispatch_followup`.

Tools need schemas, authorization, validation, bounded execution, idempotency for mutations, audit metadata and safe error states. Persist graph checkpoints and trace model/prompt/tool versions with privacy minimization. Apply prompt-injection defenses and human review for unresolved/high-impact uncertainty.

## 5. Database design baseline

PostgreSQL is the system of record. Logical domain groups:
- Identity: users, profiles, roles, consents.
- Discovery: dependents, income, expenses, assets, liabilities, goals, existing cover, profile snapshots.
- Calculation: calculation_runs, assumptions, input snapshots, outputs, scenario_runs.
- Insurance: insurers, products, product_versions, eligibility_rules, policy_documents, sections, evidence_chunks, source_records.
- Recommendation: recommendation_runs, candidates, hard_filter_results, explanations, audit_findings, feedback.
- Advisory: advisors, specializations, availability_slots, appointments, appointment_events.
- Operations: notifications, outbox_events, webhook_deliveries, audit_logs, model_registry_entries, evaluation_runs.
- AI: conversations, messages, checkpoints and tool_execution_records with sensitive data minimized.

Apply RLS to user-owned data and role-scoped advisor/admin access. Never trust client-supplied identity/role. Booking integrity must be enforced transactionally in the database; external calendar/notification actions happen after commit through idempotent outbox processing. Record source URL, publisher, version, retrieval timestamp, effective date where known, checksum, parser version and extraction confidence. Alembic migrations require review and disposable-database tests.

## 6. Financial engine specification

A deterministic, versioned Python domain module owns HLV, Needs Approach, protection gap, affordability and scenario calculations. Inputs include age/DOB, employment, income, expenses, assets, liabilities/EMIs, dependents, goals/time horizons, existing cover, premium commitments, retirement age, duration preference, budget and explicit assumptions.

Outputs include method, assumptions, units, engine version, itemized obligations/assets/liabilities/existing cover, required cover, gap, affordability/scenarios, missing/invalid inputs and limitations. Validate units/ranges/dates/currency; avoid double counting and false precision; do not treat all assets as liquid. FutureShield is sensitivity analysis, not a guaranteed forecast. Test formula boundaries, invariants, rounding, missing data and regressions; independently review methodology before release.

## 7. Insurance data governance

Prefer official insurer wording, brochures, authorized APIs/partner feeds and permitted official publications. Evidence metadata: publisher, URL, title, product/version, effective date, retrieval timestamp, checksum, page/section, parser/OCR version, extraction confidence and review status. Distinguish source wording from generated explanation. Never infer exclusions, benefits, waiting periods, eligibility, premium or availability without evidence. Missing/stale/ambiguous/conflicting sources require explicit uncertainty and human review. Synthetic fixtures must be segregated and labelled.

## 8. UI/UX specification

Premium, warm, trustworthy, family-oriented, approachable and accessible. Avoid generic fintech templates, excessive glassmorphism and overused gradients. Logo colors remain unchanged and independent from dominant UI palette. Burgundy/mulberry + antique/champagne gold + warm neutrals is provisional; final palette needs explicit approval. Light Mode, Dark Mode and System preference are required. Do not invent testimonials or trust metrics.

User-supplied landing, login and title-card references are the design source of truth; review them before coding. Title animation: autonomous particles (no camera/webcam/hand tracking), begin assembling after approximately 10 seconds into NSR emblem and NaviSuRe wordmark, reveal tagline below, transition to landing page. Include skip, reduced-motion, WebGL fallback and avoid unnecessary replay. Planned screens: title/welcome, landing, login/registration, onboarding, needs analysis, FutureShield, recommendations, PolicyLens, comparison, advisor booking, customer/advisor/admin dashboards, settings/privacy/consent and education/FAQ. Use responsive layouts, accessible forms, progress/draft persistence, review/correction, transparent empty/error/no-match states and evidence citations.

## 9. Testing and acceptance

Test layers: unit (financial formulas, validation, eligibility, parsers, tools, UI); integration (API/DB/RLS, outbox, providers, retrieval, booking); E2E (onboarding, needs, recommendations, PolicyLens, appointments, consent and role boundaries); security (authorization, RLS, injection, uploads, webhooks, rate limits, secrets/dependencies); performance (API, retrieval, inference, booking concurrency); accessibility; ML held-out evaluation, calibration, error analysis and language/document slices.

Every requirement ID maps to code, tests and evidence. Record command, environment, commit SHA, result and limitations. Never claim tests passed unless executed. Release gates include reviewed migrations, security/privacy, calculation review, policy provenance, accessibility, critical E2E, monitoring, backup and rollback procedures. Identify mocked integrations; do not fabricate real-world metrics, partnerships, approvals or production status.

## 10. Roadmap

0. Repository/engineering foundation and ADR governance.
1. Frontend visual foundation: reference review, tokens, shell, title, landing, auth UI and mock API contracts.
2. Identity, consent and customer profile.
3. Deterministic financial engine.
4. Insurance catalog and document intelligence.
5. Six-model integration and evaluation/training.
6. Suitability-aware recommendations and PolicyLens.
7. LangGraph advisor and FutureShield.
8. Advisor operations and transactional appointments.
9. Voice, communications and automation.
10. Security, acceptance, deployment and operational readiness.

Stages are dependency-gated. Frontend begins early using clearly labelled mock data while backend/API contracts mature.

## 11. GitHub governance

Exactly five working branches plus main:
- `main`: verified release branch.
- `develop`: integration branch.
- `ramaraju-backend`: backend and remaining LLM concepts/integration.
- `sanjit-frontend-deployment`: frontend and deployment.
- `nikhil-database`: database.
- `sanju-ml-agents-automation`: ML, agents and automation.

Use focused commits and PRs into develop, linked requirements, CI checks and truthful contribution history. Protect main and promote only accepted, tested releases. Keep secrets out of Git.

## 12. Requirement traceability

Use stable IDs: `PROD-*`, `FIN-*`, `POL-*`, `ADV-*`, `VOICE-*`, `SEC-*`, `UI-*`, `OPS-*`, `AI-*`, `ML-*`. Each requirement must map to implementation, tests and acceptance evidence.
