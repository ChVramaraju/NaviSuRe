# NaviSuRe — Full System Feature Traceability & Honesty Report

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Competition:** ZENITH 2K26 (BFSI-02)  
**Assessment Basis:** Direct repository verification across Frozen Frontend (`28/28` Vitest files / `117/117` tests + live `next build` & Chromium `smoke.spec.ts` / `customer-dashboard.spec.ts` `4/4`), Database (`7/7` Python `unittest` over `52/52` forced RLS tables + `0001..0012` Supabase parity), Backend (`ruff` + `mypy` `30` files + `18/18` live-PostgreSQL `pytest`), Docker (`navisure-pgvector`, `navisure-redis`, `navisure-api`, `navisure-voice`, all `8/8` live `navisure-n8n` workflows), Local ML Worker (`58002` wired live into `navisure-api`), GitHub Actions CI (`NaviSuRe CI` green on `develop` & `ramaraju-backend`), and live provider API checks (`Supabase Cloud`, `Olostep`, `Resend`, `Gemini`).

---

## 1. Implemented and Verified

| Requirement / Capability | Scope & Verified Implementation | Latest Observed Verification Evidence |
|---|---|---|
| `UI-001`..`UI-005` Approved Design System, Themes, 9-Locale Support, Education/FAQ | Frozen `@navisure/design-tokens` (ADR-001 Light/Dark/System tokens), F1 intro/landing, 9-locale `next-intl` catalogs | `pnpm typecheck`, `pnpm lint`, `vitest` (`28/28` files, `117/117` tests), `FROZEN_PATHS_CLEAN` |
| `SEC-001`, `SEC-003` Auth Foundation, RLS, Anti-Self-Promotion, DPDP Consents & Privacy Rights | Supabase `custom_access_token` hook, `52/52` forced RLS tables, `/auth/me`, `/consents/*`, `/privacy-requests`, WORM `audit_logs`, `/admin/users/{id}/role` (`409` self-demotion block + pre-mutation WORM log) | `test_02..test_06` (`unittest`), `test_negative_security_advisor_kyc_and_admin_governance` (`pytest`) |
| `PROD-001`, `PROD-002`, `PROD-006` Onboarding Profile, Dependents, Responsibilities, Dashboard & Account Settings | Frozen frontend flows + persisted PostgreSQL tables + live `/api/v1/frontend-bridge/*` & `/api/v1/customer/*` endpoints | `vitest` (`117/117`), `test_end_to_end_11_journeys` (`pytest`) |
| `FIN-001`, `FIN-002`, `FIN-003` Deterministic Financial Engine, Scenarios & Hypothetical FutureShield | Versioned Python deterministic engine (`apps/api`) distinguishing `known`, `explicit_zero`, `unknown`, `not_applicable`; separates liquid vs. illiquid assets; FutureShield bounded as hypothetical stress analysis | `test_financial_engine.py` (`5/5` passed in `pytest`) |
| `PROD-003`, `PROD-004`, `PROD-005` Product Catalog, Hard Eligibility/Suitability Filters & Comparison | `14` synthetic products (`public.insurance_products`), deterministic hard filter gate before ranking, insufficient-info block, comparison routes | `test_recommendations_rules.py` (`3/3` passed), `GET /api/v1/products` (`200` on Docker API) |
| `POL-001`, `POL-002` PolicyLens Document Ingestion, Provenance & Verbatim/NLI Verification | `navisure_docintel` DOCX/PDF/magic-byte parser, `0011` RLS owner tables, clause/evidence/verification storage, `ml_worker_client` live BART-MNLI integration in `policylens.py` | `test_policylens_docx_extraction_and_magic_byte_rejection`, `test_ml_worker_client_integration_and_graceful_fallback`, live `navisure-api` -> `/v1/verify-claim-nli` (`200`) |
| `ADV-001`, `ADV-002`, `ADV-003` Advisor KYC Onboarding, Verification Gate, Slot Booking & Anti-Double-Booking | Migration `0012` KYC columns & `enforce_advisor_column_governance()`, `/advisor/onboarding`, `/admin/advisors/{id}/decision`, DB `EXCLUDE` anti-double-booking, atomic reschedule/cancel, `/advisor/follow-ups` | `test_05` (`unittest`), `test_security_olostep_automation_ml.py` (`pytest`) |
| `AI-001` Unified LangGraph Supervisor & 6 Bounded Specialists + Prompt Injection Guard | `agents/supervisor` routing `6/6` intents (`1.0` accuracy), `injection_blocked: true`, live `gemini:gemini-3.5-flash-lite` synthesis, `ml_worker_client` live IndicBERTv2 intent telemetry in `ai_advisor.py` | `benchmark_specialists.py` (`specialists_eval_report.json`), `test_langgraph_supervisor_routing_injection_guard_and_live_gemini_grounding`, live `navisure-api` -> `/v1/classify-intent` (`200`) |
| `OPS-001`, `OPS-002`, `OPS-003` Admin Governance, Olostep Ingestion, 8 n8n Workflows & Transactional Outbox | Olostep live scrape (`200`), Admin diff/disposition review, `/api/v1/automation/n8n-event` HMAC + idempotency, bounded retries/dead-letter, **all `8/8` live n8n webhooks** persisted into `public.webhook_deliveries` | Live `navisure-n8n` `8/8` (`200`), `n8n_deliveries=8` in PG, `test_olostep_ingestion_review_and_n8n_hmac_idempotency` |
| ML Model Governance (`microsoft/layoutlmv3-base` Non-Commercial Block & Local 5-Model Serving) | `apps/ml-worker` (`58002`) serving all `5` commercially cleared models (`200`), returning `403` on `/v1/layout-parse`, wired directly into Docker `navisure-api` (`host.docker.internal:58002`) | Live HTTP checks on all `6` ML worker endpoints, live container-to-host ML calls, `test_ml_manifest_flags_layoutlmv3_non_commercial_license` |
| Remote GitHub Actions CI (`NaviSuRe CI`) & Live Frontend-to-Backend Browser CORS Integration | GitHub Actions running Ruff, Mypy, 18 Pytest tests against PG 18, `pnpm typecheck`/`lint`/`vitest`, plus live Chromium `next start` (`127.0.0.1:3000`) fetching live Docker `navisure-api` (`58000`) | GitHub Actions Runs `49153437537` (`develop`) & `49153437677` (`ramaraju-backend`) green; sequential Playwright `smoke` + `customer-dashboard` (`4/4`) & Chromium CORS (`200`, `14` products) |

---

## 2. Implemented but Not Fully Verified

| Capability | Current Status | Verification Gap Remaining |
|---|---|---|
| `SEC-002` Live Supabase OTP Flow (`/auth/otp/send`, `/auth/otp/verify`, `/auth/login`, `/auth/recover`) | Endpoint logic and pre-consent `400` validation implemented & tested locally against PostgreSQL/Supabase config (`supabase/templates/*.html` drafted with `{{ .Token }}`) | End-to-end live inbox OTP delivery through Supabase Cloud default SMTP (read-only built-in templates omit `{{ .Token }}` until Custom SMTP domain is configured) |
| Full Multi-Spec Browser E2E Suite Against Combined Live `navisure-api` Session | `smoke.spec.ts` + `customer-dashboard.spec.ts` (`4/4` sequential) and Chromium CORS smoke (`127.0.0.1:3000` -> `58000`) verified against live Docker backend; all `11` API bridge journeys verified via `pytest` | Remaining customer/advisor/admin Playwright specs were verified in Local Preview (`F7` closure); parallel 2-worker execution of `customer-discovery-f4.spec.ts` had nav click timing timeouts (non-F0/dashboard routes not yet re-run sequentially in combined live mode) |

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


---

## 6. Post-Remediation Integration & E2E Reconciliation (14 December 2026)

| Area | Updated Status | Latest Observed Evidence |
|---|---|---|
| Live Frontend <-> Backend Integration (`SEC-001..003`, `FIN-001..003`, `PROD-001..006`, `POL-001..002`, `AI-001`, `ADV-001..003`, `OPS-001..003`) | **Verified Across Core Live Customer Flows + Contracted Across Advisor/Admin (`mock` + `live` adapters)** | `LiveNaviSureServiceAdapter` + browser token provider + SSR fallbacks verified in live Chromium (`12/12` `200`/`201` API/Supabase hits, `0` page errors) and `117/117` Vitest + `57/57` Playwright E2E + `19/19` pytest + `7/7` DB tests |
| PolicyLens OCR, NLI & DPDP Erasure (`POL-001`, `POL-002`, `SEC-003`) | **Verified (Local PG18 + Remote Supabase + RapidOCR)** | `test_security_ocr_olostep_and_automation_paths` verified native PDF, RapidOCR scanned PDF, DOCX tables, NLI contradiction gating, and end-to-end DPDP `execute_dpdp_account_deletion` blocking subsequent `/auth/me` (`403`) |
| Docker Stack, ARQ Redis Worker, 8 n8n Workflows & Containerized ML (`OPS-001..003`, `AI-001`) | **Verified Locally** | 7-service `docker-compose.yml` running; `navisure-worker` ARQ cron active; `8/8` `navisure-n8n` webhooks returning `200`; `navisure-ml-worker` serving 5 permissive HF models (`200`) and blocking `layoutlmv3-base` (`403`) |
| External Provider & Commercial Compliance Gates (`VOICE-001`, Google OAuth/Calendar, Custom SMTP/DNS, SMS/WhatsApp, Insurer Partnerships) | **Still Blocked Externally (Honest Locks Preserved)** | `423 Locked` enforced on `/auth/google/start` & `navisure-voice:58001`; `0` verified Resend DNS domains; synthetic fixtures (`14` plans, `200` profiles, `15` advisors) transparently disclosed |
