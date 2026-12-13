# NaviSuRe — System Integration & Verification Report

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Competition:** ZENITH 2K26 (BFSI-02)  
**Scope:** End-to-End Integration Verification across Database, FastAPI Backend, Deterministic Engine, PolicyLens, LangGraph AI + Gemini, 6-Model HF Registry/Training, Automation (`n8n` + ARQ), Voice Gate, and Frontend Workspaces (Frozen).

---

## 1. Frozen Frontend Preservation & Quality Verification
The approved Customer, Advisor, and Admin workspaces were preserved untouched (`git diff --name-only apps/web/src apps/web/messages apps/web/e2e packages` empty).
- `pnpm typecheck`: Passed (all workspace packages and `apps/web`).
- `pnpm lint`: Passed (`eslint .`, 0 errors).
- `pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=30000`: **28 test files passed (28), 117 tests passed (117)** (standalone run without multi-worker JSDOM/pytest CPU contention).

---

## 2. Database & Live Cloud Integration (Supabase + Local PostgreSQL 18 + pgvector)
- **Migrations & Seed Parity:** `database/migrations/0001..0011` and `supabase/migrations/202612130001..202612130011` verified hash-identical.
- **Database Foundation Tests (`apps/api/.venv/Scripts/python.exe -m unittest -v database/tests/test_database_foundation.py`):** **Ran 7 tests in 54.190s — OK**:
  - `test_01_supabase_migration_parity_and_seed_counts`
  - `test_02_rls_enabled_and_forced_on_every_table` (`52/52` forced RLS tables)
  - `test_03_auth_provisioning_anti_escalation_and_anti_lockout`
  - `test_04_financial_and_catalog_domain_invariants`
  - `test_05_transactional_concurrent_booking_and_advisor_verification_guard`
  - `test_06_rls_isolation_consent_redaction_and_worm_audit`
  - `test_07_backup_restore_and_clean_rollback`
- **Live Supabase Cloud (`navisure-platform`, ref `gnqvmhqrrsasevomqvci`, `ap-south-1`):**
  - Applied `202612130001..202612130011` + `supabase/seed.sql`, pushed `supabase/config.toml` (6-digit OTP + `custom_access_token` hook), and configured private `policy-documents` Storage bucket.
  - Verified `/api/v1/health/ready` -> `200 {"status": "ready", "database": "connected", "pgvector": true}` and `/api/v1/products` -> `200` (`14` synthetic products) against live Supabase Cloud (`db.*.supabase.com`).

---

## 3. Backend, Deterministic Engine, PolicyLens & 11-Journey Integration
- **Static & Type Checks (in `apps/api`):**
  - `ruff check --config pyproject.toml app tests ../../agents ../../document-intelligence ../../ml ../../automation`: **All checks passed**.
  - `mypy app`: **Success: no issues found in 25 source files**.
- **Pytest Integration Suite (`pytest -v` in `apps/api`):** **15 passed in 47.02s**:
  - `test_api_end_to_end_security_financial_and_concurrency`: Passed
  - `test_frontend_live_contracts_and_journeys_end_to_end` (all 11 journeys via live HTTP contracts & PostgreSQL 18 RLS): Passed
  - `test_financial_engine.py` (5 deterministic HLV/Needs/RealEstate/EmployerCover/Scenario/FutureShield tests): Passed
  - `test_recommendations_rules.py` (3 hard-filter before ML ranking tests): Passed
  - `test_subsystems_doc_ai_ml_automation_voice.py` (5 PolicyLens, LangGraph+Gemini, ML license governance, n8n HMAC/quiet-hours, Voice `423 Locked` tests): Passed
- **Frontend Bridge Fixes Applied:**
  - Aligned `identity_consent.py` and `frontend_bridge.py` inserts with canonical `public.privacy_requests` columns (`user_id`, `request_type` `dpdp_export` | `account_deletion`, `status`, `notes`).
  - Added additive RLS insert migration `0011_customer_workflow_rls_inserts.sql` for owner-scoped `recommendation_audit_findings`, `policy_document_sections`, `evidence_chunks`, and `policy_claim_verifications`.
  - Fixed asyncpg `time` parameter serialization using `datetime.time.fromisoformat(...)` in `notifications_ops.py`.

---

## 4. Docker Compose Stack & Live n8n Automation
- Built `navisure-api:local` (`infrastructure/docker/Dockerfile.api`) and `navisure-voice:local` (`infrastructure/docker/Dockerfile.voice`) and started the 5-container stack (`navisure-pgvector`, `navisure-redis`, `navisure-n8n`, `navisure-api`, `navisure-voice`).
- Verified live HTTP endpoints:
  - `GET http://127.0.0.1:58000/api/v1/health/ready` -> `200` (`pgvector: true`)
  - `GET http://127.0.0.1:58000/api/v1/products` -> `200` (`14` products)
  - `OPTIONS http://127.0.0.1:58000/api/v1/products` (`Origin: http://127.0.0.1:3000`) -> `200` (`access-control-allow-origin: http://127.0.0.1:3000`)
  - `GET http://127.0.0.1:58001/health` -> `200` (`telephony_locked: true`, `human_handoff_required: true`)
  - `POST http://127.0.0.1:58001/api/v1/voice/sessions` -> `423 Locked`
  - `GET http://127.0.0.1:55678/healthz` -> `200`
  - Live n8n webhook triggers (`/webhook/navisure/appointment-booked`, `/webhook/navisure/consent-revoked`, `/webhook/navisure/policylens-review`): all **3 returned HTTP `200`** reaching `navisure-api:8000`.

---

## 5. AI Agents & 6-Model Hugging Face Governance / Fine-Tuning
- **LangGraph Supervisor (`agents/supervisor` + `agents/specialists.py`):** Verified all 6 bounded specialists (`financial_discovery`, `life_cover_affordability`, `insurance_discovery`, `policy_auditor`, `customer_advisory`, `appointment_followup`), prompt-injection guardrail blocking (`blocked_injection: true`), PolicyLens document isolation, and live Gemini `gemini-3.5-flash-lite` synthesis.
- **Fine-Tuned & Benchmarked Hugging Face Models (`ml/evaluation/reports/`, local checkpoints in gitignored `models/cache/`, registry `ml/registry/model_manifest.json` with `deployed: false`):**
  1. `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (`apache-2.0`, rev `e8f8c211226b894fcb81acc59f3b34ba3efd5f42`) — fine-tuned 3 epochs on `synthetic_domain_curated_only` (`12/4/4` splits): val cosine margin `0.2369 -> 0.3118`; test binary accuracy `0.50 -> 0.75`, cosine margin `-0.0302 -> +0.0468`.
  2. `ai4bharat/IndicBERTv2-MLM-only` (`mit`, rev `8598f13fe52443bc3fc054fcd665944560145b5c`) — fine-tuned 24 epochs on `synthetic_domain_curated_only` (`18/6/6` splits): val accuracy `0.1667 -> 0.6667` (`macro_f1: 0.0476 -> 0.6111`), test accuracy `0.1667 -> 0.5000` (`macro_f1: 0.0476 -> 0.4167`).
  3. `BAAI/bge-reranker-base` (`mit`, rev `2cfc18c9415c912f9d8155881c133215df768a70`) — benchmarked on `synthetic_pipeline_only`: `669.9 ms`, `ranking_correct: true`.
  4. `facebook/bart-large-mnli` (`mit`, rev `d7645e127eaf1aefc7862fd59a17a5aa8558b8ce`) — benchmarked on `synthetic_pipeline_only`: `2834.2 ms`, entailment prob `0.9767` vs `0.0004` unsupported (`calibration_correct: true`).
  5. `google/flan-t5-base` (`apache-2.0`, rev `7bcac572ce56db69c1ea7c8af255c5d7c9672fc2`) — benchmarked on `synthetic_pipeline_only`: `1251.9 ms`, summary generation verified.
  6. `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`, rev `cfbbbff0762e6aab37086fdd4739ad14fe7d5db4`) — config verified; `commercial_fine_tuning_allowed: false` legally enforces non-commercial restriction (no commercial fine-tuning or production deployment).

---

## 6. External Credentials / Human Owner Actions Required for Live Production
The following external capabilities intentionally remain gated / unprovisioned until human owner authorization and external credentials are supplied:
1. **Hugging Face Hub Write Token:** `huggingface.co/settings/tokens` requires interactive human password verification (`/security-checkup`) if private model-hub uploads are desired later (all 6 model weights remain public and cached locally).
2. **Production Telephony, SMS OTP & WhatsApp Business APIs:** External provider accounts, DND/TRAI registration, and DLT/WhatsApp templates are unprovisioned; Voice telephony remains locked (`423 Locked`) and WhatsApp remains disabled (`whatsapp_otp_and_alerts_locked`).
3. **Production SMTP Credentials & Web Domain Deployment:** Supabase built-in email quota applies to free tier until custom SMTP credentials are added; production Vercel/Cloudflare/GCP hosting deployment is pending owner production environment provisioning.
4. **Insurer APIs & Regulatory Sign-Off:** All 14 products, 200 customer profiles, and 15 advisors remain clearly labeled synthetic demonstration fixtures pending live insurer partnerships, actuarial sign-off, and IRDAI compliance review.
