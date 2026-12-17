# NaviSuRe — System Integration & Verification Report

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Competition:** ZENITH 2K26 (BFSI-02)  
**Scope:** End-to-End Integration Verification across Database, FastAPI Backend, Deterministic Engine, PolicyLens, LangGraph AI + Gemini, 6-Model HF Registry/Training, Automation (`n8n` + ARQ), Voice Gate, and Frontend Workspaces (Frozen).

---

## 1. Frozen Frontend Preservation & Quality Verification
The approved Customer, Advisor, and Admin workspaces were preserved untouched (`git diff --name-only apps/web/src apps/web/messages apps/web/e2e packages` empty).
- `pnpm typecheck`: Passed (all workspace packages and `apps/web`).
- `pnpm lint`: Passed (`eslint .`, 0 errors).
- `pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=30000`: **28 test files passed (28), 117 tests passed (117)**.

---

## 2. Database & Live Cloud Integration (Supabase + Local PostgreSQL 18 + pgvector)
- **Migrations & Seed Parity:** `database/migrations/0001..0012` and `supabase/migrations/202612130001..202612130012` verified hash-identical. Migration `0012` adds Advisor KYC governance columns & self-verification blocks (`enforce_advisor_column_governance`), `p_advisors_self_insert`, `p_appt_events_insert`, `ingestion_jobs` Olostep diff/disposition columns, `p_ingestion_jobs_admin_insert`, `p_model_evals_admin_write`, and `p_outbox_customer_or_admin_insert`.
- **Database Foundation Tests (`apps/api/.venv/Scripts/python.exe -m unittest -v database/tests/test_database_foundation.py`):** **Ran 7 tests in 58.302s — OK**:
  - `test_01_supabase_migration_parity_and_seed_counts` (`12` migrations in parity + seeded synthetic products/profiles/advisors)
  - `test_02_rls_enabled_and_forced_on_every_table` (`52/52` forced RLS tables)
  - `test_03_auth_provisioning_anti_escalation_and_anti_lockout`
  - `test_04_financial_and_catalog_domain_invariants`
  - `test_05_transactional_concurrent_booking_and_advisor_verification_guard`
  - `test_06_rls_isolation_consent_redaction_and_worm_audit`
  - `test_07_backup_restore_and_clean_rollback`
- **Live Supabase Cloud (`navisure-platform`, ref `gnqvmhqrrsasevomqvci`, `ap-south-1`):**
  - Applied `202612130001..202612130012` (`supabase db push --remote --yes`), pushed `supabase/config.toml` (6-digit OTP + `custom_access_token` hook), and configured private `policy-documents` Storage bucket.
  - Auth template drafts created in `supabase/templates/{confirm_signup,magic_link,reset_password}.html` with `{{ .Token }}` (live Email auth enabled; Custom SMTP disabled pending custom DNS domain).

---

## 3. Backend, Auth/KYC, Olostep Ingestion, External Comms & Security Suites
- **Static & Type Checks (in `apps/api`):**
  - `ruff check --config pyproject.toml app tests ../../agents ../../document-intelligence ../../ml ../../automation ../../apps/ml-worker`: **All checks passed**.
  - `mypy app`: **Success: no issues found in 30 source files**.
- **Pytest Integration Suite (`pytest -v` in `apps/api`):** **18 passed**:
  - `test_api_end_to_end_security_financial_and_concurrency`: Passed
  - `test_frontend_live_contracts_and_journeys_end_to_end` (all 11 journeys via live HTTP contracts & PostgreSQL 18 RLS): Passed
  - `test_financial_engine.py` (5 deterministic HLV/Needs/RealEstate/EmployerCover/Scenario/FutureShield tests): Passed
  - `test_recommendations_rules.py` (3 hard-filter before ML ranking tests): Passed
  - `test_security_olostep_automation_ml.py` (2 tests):
    - `test_negative_security_advisor_kyc_and_admin_governance`: forged roles/expired/tampered JWTs (`401`/`403`), pre-consent signup OTP block (`400`), locked Google OAuth (`423`), Advisor KYC onboarding -> pending slot block -> Admin verification -> slot publish -> booking -> atomic reschedule & cancel -> anti-self-demotion (`409`) -> pre-mutation WORM audit log.
  - `test_olostep_ingestion_review_and_n8n_hmac_idempotency`: live `ingestion_jobs` creation, admin diff inspection, explicit human disposition approval, signed `X-NaviSuRe-Signature` webhook verification, duplicate idempotency replay, and outbox bounded retry / `dead_letter` handling.
  - `test_ml_worker_client_integration_and_graceful_fallback`: `ml_worker_client` live response parsing (`classify-intent`, `verify-claim-nli`, `summarize`) and fail-fast offline fallback (`None`), wired into `policylens.py`, `ai_advisor.py`, and `docker-compose.yml` (`host.docker.internal:58002`).
  - `test_subsystems_doc_ai_ml_automation_voice.py` (5 tests): PolicyLens DOCX/magic-byte check, LangGraph 6-specialist supervisor + prompt injection block + live Gemini synthesis, ML manifest `cc-by-nc-sa-4.0` block + 5 commercially cleared models, quiet-hours + signed webhooks, and Voice `423 Locked`.
- **Combined Live Browser & CI Verification:**
  - Live Chromium `next start` (`127.0.0.1:3000`): sequential `smoke.spec.ts` + `customer-dashboard.spec.ts` passed (`4/4`); cross-origin Chromium `fetch()` to live `navisure-api` (`58000`) returned `200` on `/api/v1/health/ready` and `/api/v1/products` (`14` products) across `/products`, `/recommendations`, `/policy-lens`, `/advisor/dashboard`, and `/admin` (`pageErrors: []`).
  - GitHub Actions `NaviSuRe CI`: `develop` (Run `49153437537`) and `ramaraju-backend` (Run `49153437677`) both passed green across `backend-and-database` and `frontend-quality`.
- **Live Provider Verification:**
  - **Olostep:** `OLOSTEP_API_KEY` provisioned; live scrape of `https://irdai.gov.in/life-insurers` returned HTTP `200` (`11,566` chars markdown verified on latest probe; `21,759` chars on initial scrape).
  - **Resend:** Scoped `navisure-local-dev` `RESEND_API_KEY` provisioned; `GET https://api.resend.com/domains` returned `200` (`data: []`, unverified custom domain; `onboarding@resend.dev` sandbox ready).

---

## 4. Docker Compose Stack, Live 8-Workflow n8n & Local ML Worker
- **6 Running Services Verified Live:** `navisure-pgvector` (`55433`), `navisure-redis` (`56379`), `navisure-n8n` (`55678`, backed by persistent `n8n_data` volume), `navisure-api` (`58000`), `navisure-voice` (`58001`), and `apps/ml-worker` (`127.0.0.1:58002`).
- **API & Voice Endpoints:**
  - `GET http://127.0.0.1:58000/api/v1/health/ready` -> `200` (`pgvector: true`)
  - `GET http://127.0.0.1:58000/api/v1/products` -> `200` (`14` synthetic products)
  - `GET http://127.0.0.1:58000/api/v1/auth/google/start` -> `423 Locked`
  - `OPTIONS http://127.0.0.1:58000/api/v1/products` (`Origin: http://127.0.0.1:3000`) -> `200` (`access-control-allow-origin: http://127.0.0.1:3000`)
  - `POST http://127.0.0.1:58001/api/v1/voice/sessions` -> `423 Locked`
- **All 8 n8n Workflows (`01..08`) Live-Verified (`http://127.0.0.1:55678/webhook/...` -> `http://navisure-api:8000/api/v1/automation/n8n-event`):**
  - All 8 webhooks (`appointment-booked`, `consent-revoked`, `policylens-review`, `customer-registered`, `appointment-reminder`, `olostep-refresh`, `notification-dispatch`, `operational-alert`) returned HTTP `200` (`signature_verified: true`), recorded `8/8` signature-verified rows in `public.webhook_deliveries`, returned `duplicate: true` on replay, and rejected tampered signatures (`401` upstream -> n8n `500` without recording delivery).

---

## 5. AI Agents, Local ML Serving & Generalization Benchmarks
- **LangGraph 6-Specialist Evaluation (`ml/evaluation/benchmark_specialists.py` -> `ml/evaluation/reports/specialists_eval_report.json`):**
  - Routing accuracy across all 6 specialists (`financial_discovery`, `life_cover_affordability`, `insurance_discovery`, `policy_auditor`, `customer_advisory`, `appointment_followup`): **6/6 (`1.0`)**, `injection_blocked: true`, live `gemini:gemini-3.5-flash-lite` synthesis.
- **Commercially Cleared Local ML Worker (`http://127.0.0.1:58002`, `ml/registry/model_manifest.json`):**
  1. `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (`minilm-insurance-ft`): live `/v1/embed` `200` (`dim=384`); OOD generalization (`ml/evaluation/benchmark_generalization.py`) cosine margin `0.2247 -> 0.2649` (`accuracy_at_0_45: 0.6667`).
  2. `ai4bharat/IndicBERTv2-MLM-only` (`indicbert-intent-ft`): live `/v1/classify-intent` `200`; OOD accuracy `0.50`, `macro_f1: 0.3611` (small curated synthetic dataset limitation disclosed).
  3. `BAAI/bge-reranker-base`: live `/v1/rerank` `200` (`+3.1774` vs `-7.5401`); OOD accuracy `1.0`.
  4. `facebook/bart-large-mnli`: live `/v1/verify-claim-nli` `200` (`unknown_requires_review` on partial contradiction/neutral); OOD accuracy `0.6667`.
  5. `google/flan-t5-base`: live `/v1/summarize` `200`; OOD `summary_non_empty: true`.
  6. `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`): `deployed: false`, `status: "not_deployed"`, live `/v1/layout-parse` returns `HTTP 403`; replaced by commercial `navisure_docintel`.

---

## 6. External Credentials / Human Owner Actions Required for Live Production
1. **Google Cloud Console 2SV/MFA & OAuth / Calendar:** Account `chekurivramaraju@gmail.com` requires owner 2-Step Verification setup before Google OAuth Client ID/Secret and Google Calendar API credentials can be created; `/api/v1/auth/google/start` honestly returns `423 Locked`.
2. **Custom Domain DNS & Production SMTP (`Resend` / `Supabase`):** `resend.com` has `0` verified domains (`onboarding@resend.dev` sandbox only); custom SMTP activation in Supabase (unlocking custom `{{ .Token }}` OTP templates in `supabase/templates/`) requires owner DNS domain verification.
3. **Production Telephony, SMS OTP & WhatsApp Business APIs:** External provider accounts, DND/TRAI registration, and DLT/WhatsApp templates are unprovisioned; Voice telephony returns `423 Locked` and SMS/WhatsApp remain disabled (`whatsapp_otp_and_alerts_locked`).
4. **Cloud ML Hosting & HF Hub Write Token:** 5 commercial HF models are live-deployed locally on `127.0.0.1:58002` (`cloud_production_deployed: false`); cloud GPU/container deployment and optional private HF Hub pushes require cloud infrastructure provisioning and human `/security-checkup` token creation.
5. **Insurer APIs & Regulatory Sign-Off:** All 14 products, 200 customer profiles, and 15 advisors remain clearly labeled synthetic demonstration fixtures pending live insurer partnerships, actuarial sign-off, and IRDAI compliance review.


---

## 7. Stage F8 Full-Stack Live Integration, OCR/ARQ/ML Containerization & Final Verification Update

- **OpenAPI Specification:** Exported `apps/api/openapi.json` (`77` HTTP paths, `47` schemas).
- **Frontend Verification (`apps/web`):**
  - `pnpm typecheck`: `0` errors across all 6 workspace packages.
  - `pnpm lint`: `0` errors, `0` warnings.
  - `pnpm --filter @navisure/web test`: **28/28 files, 117/117 tests passed** (`vitest.config.ts` configured with `pool: "vmThreads"`, `maxWorkers: 2`, `testTimeout: 30_000`).
  - `pnpm --filter @navisure/web build`: `69` App Router routes compiled cleanly.
  - `pnpm --filter @navisure/web exec playwright test --workers=1`: **57/57 E2E + axe-core WCAG 2.2 AA tests passed** (remediated stale `/admin` badge assertions in `theme-accessibility.spec.ts`, Dark/Light CSS transition settle waits in `customer-financial.spec.ts`, and `getServiceMode() === "live"` auth gating in `LoginAuthCard.tsx` and `RegisterCardShell.tsx`).
  - Live-mode Chromium verification (`NEXT_PUBLIC_SERVICE_MODE=live` -> `http://127.0.0.1:58000/api/v1` + Supabase Auth): verified live public catalog/capabilities (`200`), real Supabase sign-in -> `/dashboard`, zero page errors across 11 authenticated routes, live `/api/v1/financial-engine/runs` (`200`/`201`), `/scenarios/compare` (`200`), and `/future-shield/simulate` (`201`).
- **Backend, OCR, Database & ML Verification:**
  - `ruff check` (`All checks passed`), `mypy app` (`0` issues across `31` files), `pytest -v` (**19/19 passed**, including `test_security_ocr_olostep_and_automation_paths`), `database/tests/test_database_foundation.py` (**7/7 OK**).
  - Fixed `execute_dpdp_account_deletion` SQL function (`revoked_at = now()`, `resolved_at = now()`) in `0013` / `202612130013` and applied to both local `navisure-pgvector` and remote Supabase, alongside service-role execution + `'privacy_request'` audit category in `notifications_ops.py`.
  - Docker Compose 7-container stack (`navisure-pgvector`, `navisure-redis`, `navisure-n8n` with `N8N_LISTEN_ADDRESS=0.0.0.0` & `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`, `navisure-ml-worker` on `58002`, `navisure-api` on `58000`, `navisure-worker` running `arq automation.workers.outbox_processor.WorkerSettings`, and `navisure-voice` on `58001` enforcing `423 Locked`): all `8/8` n8n webhooks (`200 OK`), both signed cron hooks (`200 OK`), and containerized ML inference (`/v1/classify-intent`, `/v1/layout-parse` `403`) verified live.
