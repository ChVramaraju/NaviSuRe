# NaviSuRe — Full System Feature Traceability & Honesty Report

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Competition:** ZENITH 2K26 (BFSI-02)  
**Assessment Basis:** Direct repository verification across Frozen Frontend (`28/28` Vitest files / `117/117` tests), Database (`7/7` Python `unittest` over `52/52` forced RLS tables + `0001..0012` Supabase parity), Backend (`ruff` + `mypy` `29` files + `17/17` live-PostgreSQL `pytest`), Docker (`navisure-pgvector`, `navisure-redis`, `navisure-api`, `navisure-voice`, all `8/8` live `navisure-n8n` workflows), Local ML Worker (`127.0.0.1:58002`), and live provider API checks (`Supabase Cloud`, `Olostep`, `Resend`, `Gemini`).

---

## 1. Implemented and Verified

| Requirement / Capability | Scope & Verified Implementation | Latest Observed Verification Evidence |
|---|---|---|
| `UI-001`..`UI-005` Approved Design System, Themes, 9-Locale Support, Education/FAQ | Frozen `@navisure/design-tokens` (ADR-001 Light/Dark/System tokens), F1 intro/landing, 9-locale `next-intl` catalogs | `pnpm typecheck`, `pnpm lint`, `vitest` (`28/28` files, `117/117` tests), `FROZEN_PATHS_CLEAN` |
| `SEC-001`, `SEC-003` Auth Foundation, RLS, Anti-Self-Promotion, DPDP Consents & Privacy Rights | Supabase `custom_access_token` hook, `52/52` forced RLS tables, `/auth/me`, `/consents/*`, `/privacy-requests`, WORM `audit_logs`, `/admin/users/{id}/role` (`409` self-demotion block + pre-mutation WORM log) | `test_02..test_06` (`unittest`), `test_negative_security_advisor_kyc_and_admin_governance` (`pytest`) |
| `PROD-001`, `PROD-002`, `PROD-006` Onboarding Profile, Dependents, Responsibilities, Dashboard & Account Settings | Frozen frontend flows + persisted PostgreSQL tables + live `/api/v1/frontend-bridge/*` & `/api/v1/customer/*` endpoints | `vitest` (`117/117`), `test_end_to_end_11_journeys` (`pytest`) |
| `FIN-001`, `FIN-002`, `FIN-003` Deterministic Financial Engine, Scenarios & Hypothetical FutureShield | Versioned Python deterministic engine (`apps/api`) distinguishing `known`, `explicit_zero`, `unknown`, `not_applicable`; separates liquid vs. illiquid assets; FutureShield bounded as hypothetical stress analysis | `test_financial_engine.py` (`5/5` passed in `pytest`) |
| `PROD-003`, `PROD-004`, `PROD-005` Product Catalog, Hard Eligibility/Suitability Filters & Comparison | `14` synthetic products (`public.insurance_products`), deterministic hard filter gate before ranking, insufficient-info block, comparison routes | `test_recommendations_rules.py` (`3/3` passed), `GET /api/v1/products` (`200` on Docker API) |
| `POL-001`, `POL-002` PolicyLens Document Ingestion, Provenance & Verbatim/NLI Verification | `navisure_docintel` DOCX/PDF/magic-byte parser, `0011` RLS owner tables, clause/evidence/verification storage, BART-MNLI claim verification | `test_policylens_docx_extraction_and_magic_byte_rejection`, `/v1/verify-claim-nli` (`200`) |
| `ADV-001`, `ADV-002`, `ADV-003` Advisor KYC Onboarding, Verification Gate, Slot Booking & Anti-Double-Booking | Migration `0012` KYC columns & `enforce_advisor_column_governance()`, `/advisor/onboarding`, `/admin/advisors/{id}/decision`, DB `EXCLUDE` anti-double-booking, atomic reschedule/cancel, `/advisor/follow-ups` | `test_05` (`unittest`), `test_security_olostep_automation_ml.py` (`pytest`) |
| `AI-001` Unified LangGraph Supervisor & 6 Bounded Specialists + Prompt Injection Guard | `agents/supervisor` routing `6/6` intents (`1.0` accuracy), `injection_blocked: true`, live `gemini:gemini-3.5-flash-lite` synthesis | `benchmark_specialists.py` (`specialists_eval_report.json`), `test_langgraph_supervisor_routing_injection_guard_and_live_gemini_grounding` |
| `OPS-001`, `OPS-002`, `OPS-003` Admin Governance, Olostep Ingestion, 8 n8n Workflows & Transactional Outbox | Olostep live scrape (`200`), Admin diff/disposition review, `/api/v1/automation/n8n-event` HMAC + idempotency, bounded retries/dead-letter, **all `8/8` live n8n webhooks** persisted into `public.webhook_deliveries` | Live `navisure-n8n` `8/8` (`200`), `n8n_deliveries=8` in PG, `test_olostep_ingestion_review_and_n8n_hmac_idempotency` |
| ML Model Governance (`microsoft/layoutlmv3-base` Non-Commercial Block & Local 5-Model Serving) | `apps/ml-worker` (`127.0.0.1:58002`) serving all `5` commercially cleared models (`200`) and returning `403` on `/v1/layout-parse`; OOD benchmarks saved in `ml/evaluation/reports/generalization_and_agent_eval_report.json` | Live HTTP checks on all `6` ML worker endpoints + `test_ml_manifest_flags_layoutlmv3_non_commercial_license` |

---

## 2. Implemented but Not Fully Verified

| Capability | Current Status | Verification Gap Remaining |
|---|---|---|
| `SEC-002` Live Supabase OTP Flow (`/auth/otp/send`, `/auth/otp/verify`, `/auth/login`, `/auth/recover`) | Endpoint logic and pre-consent `400` validation implemented & tested locally against PostgreSQL/Supabase config (`supabase/templates/*.html` drafted with `{{ .Token }}`) | End-to-end live inbox OTP delivery through Supabase Cloud default SMTP (read-only built-in templates omit `{{ .Token }}` until Custom SMTP domain is configured) |
| Live Browser E2E (`apps/web/e2e`) Against Combined Live `navisure-api` | Frozen E2E Playwright suite passed previously against Local Preview (`F7` closure); API bridge endpoints (`11` journeys) verified via `pytest` (`TestClient` ASGI) | Running full browser Playwright specs against a live running `next start` + live `navisure-api` (`58000`) backend mode simultaneously |
| Remote GitHub Actions CI (`NaviSuRe CI` on `develop`) | Workflow `.github/workflows/ci.yml` fixed (`mypy` paths, removed broken `cache: pnpm`, added `CI_DATABASE_URL`) and `conftest.py` updated for Linux/CI PostgreSQL | Needs push to `origin/develop` and inspection of live GitHub Actions workflow completion |

---

## 3. Partially Implemented

| Capability | What Exists Today | What Remains Incomplete |
|---|---|---|
| Commercially Cleared ML Deployment Scope (`MiniLM`, `IndicBERTv2`, `BGE-Reranker`, `BART-MNLI`, `Flan-T5`) | Live local HTTP microservice (`apps/ml-worker` on `127.0.0.1:58002`) verified for all `5` permissive models with OOD benchmarks | Cloud production container deployment (`cloud_production_deployed: false`), plus larger labeled Indic/insurance datasets to improve IndicBERTv2 OOD `macro_f1` (`0.3611`) |
| Live Transactional Email Sending (`Resend`) | Scoped API key provisioned in local `.env` & `navisure-api`, `GET /domains` (`200`), readiness endpoint & test-email dispatch implemented | Zero verified DNS domains (`onboarding@resend.dev` sandbox only); requires owner DNS verification for arbitrary customer recipients |

---

## 4. Not Implemented (Honest Gap Ledger)

| Capability | Status & Disclosure |
|---|---|
| Real Insurer API Quotes / Underwriting Feeds / Live Commission Ledgers | All `14` products, `200` customer profiles, and `15` advisors remain explicitly labeled synthetic demonstration fixtures (`data_origin = 'synthetic_fixture'`) |
| Production Cloud Infrastructure Provisioning (Vercel / Cloud Run / Managed Redis / Secret Manager) | Local Docker Compose & Supabase Cloud DB/migrations deployed; dedicated multi-region production app hosting and monitoring alerts are not provisioned |

---

## 5. Blocked by External or Human Dependency

| Capability | External / Human Blocker | Observed Enforcement |
|---|---|---|
| Google OAuth Sign-In (`SEC-002` Social) & Google Calendar Sync | Google Cloud Console enforces 2-Step Verification (2SV/MFA) on owner account `chekurivramaraju@gmail.com` before OAuth client or Calendar API credentials can be issued | `/api/v1/auth/google/start` returns `HTTP 423 Locked`; `/auth/capabilities` reports `google_oauth: false`, `google_calendar: false` |
| `VOICE-001` Live Indian Outbound/Inbound AI Voice Telephony | Requires commercial telephony/SIP provider account, TRAI/DND registration, consent recording infrastructure, and compliance sign-off | `navisure-voice` (`58001`) `/api/v1/voice/sessions` enforces `HTTP 423 Locked`; `voice_calling_locked = true` |
| SMS OTP & WhatsApp Business Notifications (`OPS-001`, `SEC-002`) | Requires DLT principal entity/template approval (India SMS) and Meta WhatsApp Business API template approval | `mobile_otp: false`, `whatsapp_otp: false`, `whatsapp_otp_and_alerts_locked = true` |
| Private Hugging Face Hub Model Upload | Requires owner interactive password re-verification on `huggingface.co/settings/tokens` (`/security-checkup`) | Weights remain cached locally under `HF_HUB_OFFLINE=1`; `cloud_production_deployed: false` |
| Custom Branded Supabase Auth Emails (`{{ .Token }}` 6-digit OTP templates) | Supabase dashboard disables editing Auth email templates until a custom SMTP provider & DNS domain are connected | Templates stored ready in `supabase/templates/{confirm_signup,magic_link,reset_password}.html` |
