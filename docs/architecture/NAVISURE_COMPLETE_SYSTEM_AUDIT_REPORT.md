# NaviSuRe — Complete System-Wide Independent Verification & Gap Audit Report

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Audit Date:** 14 December 2026  
**Audit Mode:** Strictly Read-Only Independent Verification (no source files, configs, DB schemas/rows, workflows, or Git commits altered)  
**Target Branch State Inspected:** `develop` at `feb57d8` (`sanjit-frontend-deployment` frozen UI at `d60936c`, `ramaraju-backend` at `4e080c2`, `nikhil-database` at `d0c7c52`, `sanju-ml-agents-automation` at `7b52527`, `main` at `2c19d7d`)

---

## 1. Executive Summary

NaviSuRe has built substantial foundational engineering across five tracks: a frozen Next.js 16 / React 19 UI shell (`68` built routes, `9` locales, `117/117` Vitest tests passing in mock mode), a hardened PostgreSQL 18 + pgvector schema (`52/52` forced RLS tables, `12/12` hash-matched Supabase Cloud migrations), a deterministic Python financial and suitability engine (`Decimal`-pure domain logic passing `18/18` backend pytest cases), a multi-agent LangGraph + Gemini wrapper, and a Dockerized stack + live local 5-model ML inference service.

However, **true end-to-end integration between the frontend and backend does not currently work**, and multiple platform capabilities remain partially implemented, mocked, or externally blocked:

1. **Frontend `mock` vs. `live` Disconnect (Stage F8 Unimplemented):** `apps/web/.env.local` sets `NEXT_PUBLIC_SERVICE_MODE=mock` and `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1`. Even if switched to `live`, `getNaviSureService()` (`apps/web/src/services/service-provider.ts:9`) unconditionally returns `mockServiceAdapter`, no caller supplies `getAccessToken` to `packages/api-client/src/index.ts`, every live adapter appends a duplicate `/api/v1` prefix, and live Zod schemas (`camelCase`, `isSyntheticFixture: false`) conflict with FastAPI `extra="forbid"` `snake_case` endpoints. Both `/advisor/*` and `/admin/*` frontends make **zero HTTP calls** and lock with `401` in `live` mode.
2. **Auth & Security Gaps:** `GET /api/v1/auth/capabilities` returns `401` unauthenticated (`identity_consent.py:110`); **zero HTTP rate-limiting middleware** exists anywhere in `apps/api`; no `/auth/refresh` or password-update completion endpoint exists; OTP emails cannot render `{{ .Token }}` cleanly in Supabase Cloud because Custom SMTP is unconfigured (`0` verified Resend domains).
3. **Olostep Crawling Limitations:** Live `api.olostep.com/v1/scrapes` connectivity works (`HTTP 200`), **but** live PostgreSQL contains **`0` real `ingestion_jobs`** and `14/14` catalog products remain synthetic demos. Extraction relies on naive markdown keyword heuristics (`olostep_ingestion.py:95-104`) with hardcoded ages/sums and zero premium tables, n8n Workflow 06's schedule only calls `GET /products` rather than crawling, and `approve_and_publish` (`ingestion.py:325-354`) mutates all products for an entire `insurer_id`.
4. **AI / ML & Automation Reality:** Only `2` of `6` Hugging Face models (`MiniLM`, `IndicBERTv2`) have fine-tuning scripts/checkpoints, trained on tiny synthetic splits (`12/4/4` and `18/6/6`), yielding `0.3611` OOD macro-F1 on IndicBERTv2. `microsoft/layoutlmv3-base` is legally blocked (`HTTP 403`), though `database/seeds/001_synthetic_fixtures.sql:346` mislabels its license as `'MIT'`. **No ARQ/Redis worker exists**, `docker-compose.yml` has no worker container, and the 8 active `navisure-n8n` workflows (`0` stored credentials) only echo webhook callbacks or poll health endpoints.

### Final Summary Table (Canonical 27 Requirements, True Integrated System Standard)

*Methodology:* Completion is counted strictly over the `27` canonical requirement IDs defined in `docs/product/NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md` (`UI-001..005`, `SEC-001..003`, `PROD-001..006`, `FIN-001..003`, `POL-001..002`, `AI-001`, `VOICE-001`, `OPS-001..003`, `ADV-001..003`). UI-only mock verification does **not** earn `VERIFIED` where the specification requires backend, database, ML, or external integration.

| Audit Status | Count (`N = 27`) | Share of 27 IDs | Requirement IDs |
|---|---:|---:|---|
| **VERIFIED** | **5** | **18.5%** | `UI-001`, `UI-002`, `UI-003`, `UI-004`, `UI-005` |
| **IMPLEMENTED, NOT VERIFIED** | **0** | **0.0%** | — |
| **PARTIALLY IMPLEMENTED** | **10** | **37.0%** | `SEC-003`, `PROD-001`, `PROD-002`, `AI-001`, `PROD-006`, `OPS-001`, `ADV-001`, `ADV-002`, `OPS-002`, `OPS-003` |
| **MOCK/SIMULATED** | **1** | **3.7%** | `ADV-003` |
| **BLOCKED EXTERNALLY** | **1** | **3.7%** | `VOICE-001` |
| **NOT IMPLEMENTED** *(ID-level)* | **0** | **0.0%** | *(Sub-capabilities listed in Section 18: OCR, rate limiting, token refresh, password reset submit, ARQ worker, live insurer quotes, cloud hosting)* |
| **FAILED** *(Live E2E Integration)* | **10** | **37.0%** | `SEC-001`, `SEC-002`, `FIN-001`, `FIN-002`, `FIN-003`, `PROD-003`, `PROD-004`, `PROD-005`, `POL-001`, `POL-002` |
| **Total** | **27** | **100.0%** | Exact 27/27 reconciliation (`5/27 = 18.5%` end-to-end verified; `15/27 = 55.6%` verified or partially implemented) |

---

## 2. Complete Requirement Traceability Matrix (`27` Canonical IDs)

| ID | Requirement Summary | Key Implementation Paths | Backend / DB Objects | Tests & Runtime Evidence | E2E Tested? | Remaining Limitations | Status & Confidence |
|---|---|---|---|---|---|---|---|
| `UI-001` | Cinematic particle intro & replay guard (`/`, `/?intro=replay`) | `apps/web/src/features/introduction/` | Client `sessionStorage` (`nsr_intro_seen_v1`) | `intro.test.tsx`, `smoke.spec.ts` | Yes (Browser) | WebGL depends on client GPU; reduced-motion fallback active | **VERIFIED** (High) |
| `UI-002` | 9-section responsive landing showcase (`/`) | `apps/web/src/app/(public)/page.tsx`, `landingContent.ts` | None required (illustrative fixtures) | `landing-page.test.tsx`, `smoke.spec.ts` | Yes (Browser) | Illustrative static fixtures only per spec | **VERIFIED** (High) |
| `UI-003` | Light / Dark / System themes & pre-paint script | `apps/web/src/stores/ui-store.ts`, `tokens.css` | Client `localStorage` (`nsr-ui-preferences`), `users.theme_preference` | `theme-toggle.test.tsx`, `customer-dashboard.spec.ts` | Yes (Browser) | Pre-paint script client-only; backend user pref sync unverified from UI | **VERIFIED** (High) |
| `UI-004` | Insurance education articles & interactive FAQ (`/education`, `/faq`) | `apps/web/src/features/customer/...`, `EDUCATION_ARTICLES`, `FAQ_ITEMS` | None (static reviewed fixtures) | Vitest (`117/117`), `next build` | Yes (Mock/Static) | Editorial/legal sign-off pending per matrix | **VERIFIED** (High) |
| `UI-005` | 9-language localization (`en,hi,te,ta,kn,ml,bn,mr,gu`) | `apps/web/messages/*.json`, `ActiveLocaleContext` | `public.supported_locale` enum | `i18n` Vitest specs, multi-locale switcher | Yes (Browser Mock) | Regulatory sign-off on regional legal/financial terminology pending | **VERIFIED** (High) |
| `SEC-001` | Registration & login lifecycle (`/login`, `/register`, `/api/v1/auth/*`) | `LoginAuthCard.tsx`, `registerAuthAdapter.ts`, `identity_consent.py` | `POST /auth/otp/send`, `/auth/login`, `/auth/capabilities`, `auth.users`, `user_roles` | `registerAuthAdapter` blocks live signup (`ok:false`); `/auth/capabilities` HTTP `401`; **0** live signup E2E | Failed live integration | UI & FastAPI disconnected; no token attach/redirect; `/auth/capabilities` `401` unauthenticated; no rate limiter | **FAILED** (High) |
| `SEC-002` | Email OTP verify, password recovery & security settings (`/verify-otp`, `/forgot-password`, `/reset-password`, `/settings/security`) | `AuthRecoveryExperience.tsx`, `SecuritySettingsPanel.tsx`, `identity_consent.py` | `POST /auth/otp/verify`, `/auth/recover`, `supabase/templates/*.html` | **0** pytest coverage on `/otp/verify`, `/recover`, `/login`, `/logout`; GoTrue defaults lack `{{ .Token }}` | No | Missing `/auth/refresh` & password-update endpoints; UI `/settings/security` is notice-only; SMS/WhatsApp unprovisioned | **FAILED** (High) |
| `SEC-003` | Post-auth consent, DPDP rights, export & deletion (`/onboarding/consent`, `/settings/privacy`) | `customerWorkspaceAdapter.ts`, `identity_consent.py`, `frontend_bridge.py` | `PUT /customer/consents`, `POST /privacy-requests`, `customer_consents`, `privacy_requests` | Backend pytest passed (`403` without consent); live UI `401`/doubled `/api/v1` | Backend only | Live UI disconnected (`getNaviSureService` mock); export omits discovery/financial/PolicyLens data; deletions not executed | **PARTIALLY IMPLEMENTED** (High) |
| `PROD-001` | Onboarding A–D via Guided Text & Voice/Text AI (`/onboarding`, `/discovery`) | `useOnboardingStore.ts`, `mockExtractionAdapter.ts`, `discovery.py` | `POST /discovery/profile/confirm`, `customer_profiles`, `financial_liabilities` | Mock UI tested in Vitest; backend discovery tested in `pytest` | Separated only | Onboarding AI/Voice extractor is local regex only (`mockExtractionAdapter`); live UI confirmation hits `401` / doubled `/api/v1` | **PARTIALLY IMPLEMENTED** (High) |
| `PROD-002` | Shared onboarding review & profile state (`/onboarding`, `/discovery/review`, `/profile`) | `SharedReviewFoundation`, `onboardingPersistenceAdapter.ts` | `customer_profiles`, `customer_dependents` | Mock UI Vitest; backend SQL/RLS in `pytest` | Separated only | Live persistence adapter sends no Bearer token + doubled `/api/v1` | **PARTIALLY IMPLEMENTED** (High) |
| `FIN-001` | Deterministic HLV, Needs Approach & Gap (`/needs-analysis`) | `financialIntelligenceAdapter.ts`, `financial_engine/engine.py`, `financial.py` | `POST/GET /financial-engine/runs`, `financial_calculation_runs` | Engine `5/5` pytest; UI mock Vitest; live adapter incompatible (`401`/`404`/`422`/`502` Zod) | Separated only | Live adapter sends `{ draft, assumptions }` + camelCase vs backend flat snake_case `extra="forbid"`; doubled `/api/v1` | **FAILED** (High) |
| `FIN-002` | Financial scenarios & premium affordability (`/needs-analysis/scenarios`) | `financialIntelligenceAdapter.ts`, `engine.py`, `financial.py` | `POST /financial-engine/scenarios/compare` | Engine pytest passed; live adapter sends `"zero"` vs `"explicit_zero"` + camelCase mismatch | Separated only | `financial.py:106` coerces `"budget_not_provided"` -> `"stretched"`; total live UI/API schema mismatch | **FAILED** (High) |
| `FIN-003` | FutureShield hypothetical stress simulation (`/future-shield`) | `financialIntelligenceAdapter.ts`, `engine.py`, `financial.py` | `POST /future-shield/simulate`, `stress_test_scenarios` | Engine pytest passed; live adapter incompatible | Separated only | `engine.py:471` hardcodes `age_years=35`; live UI adapter fails `401`/`404`/`422`/`502` | **FAILED** (High) |
| `PROD-003` | Insurance catalog, public/customer split & crawler (`/products`) | `insuranceDiscoveryAdapter.ts`, `catalog_recommendations.py`, `olostep_ingestion.py` | `GET /api/v1/products`, `insurers`, `insurance_products`, `product_versions` | `GET /api/v1/products` `200` (`14` synthetic plans); Chromium CORS `200`; `liveInsuranceProductSchema` rejects synthetic rows | Partial read only | `liveInsuranceProductSchema` requires `isSyntheticFixture:false` & rejects all 14 seeded products; Olostep crawl is naive heuristic + broken insurer-wide publish | **FAILED** (High) |
| `PROD-004` | Hard eligibility filters & ranked recommendations (`/recommendations`) | `RecommendationsExperience.tsx`, `rules_engine.py`, `catalog_recommendations.py` | `POST /recommendations/evaluate`, `recommendation_runs`, `eligibility_rules` | Rules `3/3` pytest; live `recommendations/page.tsx` forces `hasLiveAuthSession=false` | Separated only | `/recommendations/{id}/qa` missing on backend; `/challenge` schema fails `extra="forbid"`; `rules_engine` skips `min_sum_assured_inr` & DB rules; BGE reranker unused | **FAILED** (High) |
| `PROD-005` | Multi-plan comparison & AI overview (`/compare`) | `PlanComparisonExperience.tsx`, `insuranceDiscoveryAdapter.ts` | Uses `/products` catalog | Mock Vitest passed; comparison AI explicitly disabled in `live` mode | Mock only | Fails live catalog Zod validation; AI compare disabled in `live` mode | **FAILED** (High) |
| `POL-001` | PolicyLens PDF/DOCX upload, SHA-256 & provenance (`/policy-lens`) | `PolicyLensLandingExperience.tsx`, `policyLensAdapter.ts`, `parser.py`, `policylens.py` | `POST /policy-lens/documents`, `/policylens/upload`, `policy_documents`, Storage bucket | Backend DOCX + magic-byte pytest passed; live UI drops `File` (`JSON` -> `UploadFile` `422`); `GET /policylens/analyses` 404 | Separated only | **Zero OCR** (scanned PDFs mark `extraction_status='completed'`); positive `.pdf` upload untested; `SUPABASE_SERVICE_ROLE_KEY` unset in Docker API | **FAILED** (High) |
| `POL-002` | PolicyLens 4-layer workbench, NLI, compare & review (`/policy-lens/[id]`, `/compare`) | `PolicyAnalysisWorkbench.tsx`, `parser.py`, `policylens.py`, `ml_worker_client.py` | `POST /documents/{id}/verify-claim`, `evidence_chunks`, `policy_claim_verifications` | Mock UI Vitest passed; container->ML NLI live verified (`200`), **but `ml_nli` ignored in verdict** | Backend partial | DOCX ignores tables; no PDF bounding boxes; frontend `verify-claim` sends `{ claimText }` (`422` vs `claim_text`); PolicyLens AI disabled in `live` mode | **FAILED** (High) |
| `AI-001` | Unified LangGraph Supervisor & 6 specialists (`/advisor-ai`) | `UnifiedAiAdvisorExperience.tsx`, `agents/`, `ai_advisor.py` | `POST /api/v1/ai/advisor/turn`, `ai_conversations`, `ai_checkpoints`, `ai_tool_execution_records` | Supervisor pytest + `specialists_eval_report.json` (`6/6`, live Gemini) passed | Backend only | Frontend `/advisor-ai` explicitly throws in `live` mode; prior chat history omitted from graph; keyword routing ignores IndicBERT (`0.3611` OOD macro-F1) | **PARTIALLY IMPLEMENTED** (High) |
| `VOICE-001` | Voice AI sessions, consent & human handoff (`/voice`) | `VoiceSessionsExperience.tsx`, `apps/voice-service/app.py` | `GET /health`, `POST /api/v1/voice/sessions` (`HTTP 423 Locked`) | Live Docker `58001` returns `423 Locked`; pytest passed | Lock verified | Telephony/SIP provider, TRAI/DND registration & consent recording blocked externally; browser mic is Web Speech preview only | **BLOCKED EXTERNALLY** (High) |
| `PROD-006` | Customer dashboard & account settings (`/dashboard`, `/settings/account`) | `dashboard/page.tsx`, `customerWorkspaceAdapter.ts`, `frontend_bridge.py` | `PUT /api/v1/customer/profile` | Sequential Playwright `smoke` + `customer-dashboard` (`4/4`) in Mock mode | Mock Browser + API separate | `dashboard/page.tsx` reads `getNaviSureService()` (always mock); `PUT /customer/profile` fails `401` live & backend discards occupation/employment/retirementAge | **PARTIALLY IMPLEMENTED** (High) |
| `OPS-001` | Notifications feed, prefs, quiet hours & outbox (`/notifications`, `/settings/notifications`) | `notificationAdapter.ts`, `notifications_ops.py`, `outbox_processor.py`, `comms_providers.py` | `GET /notifications`, `PUT /notifications/preferences`, `outbox_events` | Backend quiet-hours/HMAC unit tests + Resend `GET /domains` `200`; zero Resend send tests | Separated only | No ARQ/Redis worker; `/outbox/reconcile` doesn't actually send emails/webhooks; Resend 0 verified domains; SMS/WhatsApp locked; live UI hits `401` + case mismatch | **PARTIALLY IMPLEMENTED** (High) |
| `ADV-001` | Customer advisor directory, match, booking & cancel (`/advisors`, `/appointments`) | `useAdvisorConnectionStore.ts`, `advisorConnectionAdapter.ts`, `advisors_bookings.py` | `POST /appointments`, `PATCH /appointments/{id}/reschedule`, `POST /appointments/{id}/cancel`, `advisors` | Concurrency booking race (`[201,409]`) & reschedule/cancel tested in pytest | Backend only | 15 advisors `100%` synthetic; frontend only tries `POST /appointments` live (directory/slots/reschedule/cancel stay client-only); reschedule slot flip non-atomic | **PARTIALLY IMPLEMENTED** (High) |
| `ADV-002` | Advisor onboarding, KYC & admin verification (`/advisor/onboarding`, `/profile`, `/settings`) | `advisorPortalAdapter.ts`, `advisors_bookings.py`, `notifications_ops.py` | `POST /advisor/onboarding`, `POST /admin/advisors/{id}/decision`, `0012` trigger | Backend KYC gate & Ops-vs-Admin trigger tested in pytest (`18/18`) | Backend only | KYC file bytes not stored in Storage + unsanitized `kyc_document_name` path; **100% of `/advisor/*` UI is mock & blocks (`401`) in `live` mode** | **PARTIALLY IMPLEMENTED** (High) |
| `ADV-003` | Advisor operational workspace (`/advisor/dashboard`, `/calendar`, `/ai`, `/follow-ups`, etc.) | `features/advisor-portal/**`, `advisors_bookings.py` | `GET /advisor/appointments`, `POST /advisor/slots`, `/follow-ups`, `advisor_consented_customer_briefs` | UI `mock` Vitest passed; backend endpoints tested in pytest | Separated only | **Zero HTTP calls exist in `features/advisor-portal/**`**; every store action throws/denies (`401`) in `live` mode | **MOCK/SIMULATED** (High) |
| `OPS-002` | Admin operations: customers, advisors, catalog, ingestion, rules, comms (`/admin/*`) | `features/admin-portal/**`, `notifications_ops.py`, `ingestion.py` | `/admin/advisors/{id}/*`, `/admin/ingestion/*`, `n8n` workflows `01..08` | Admin backend governance tested in pytest; Olostep live `200` probe outside pytest | Backend only | **Zero HTTP calls exist in `features/admin-portal/**`** (`/admin/ingestion` has only `"Dry-Run Re-Queue"`); `approve_and_publish` leaks across whole `insurer_id` | **PARTIALLY IMPLEMENTED** (High) |
| `OPS-003` | Admin governance: HF models, monitoring, consent, RBAC, WORM audit (`/admin/models..settings`) | `features/admin-portal/**`, `notifications_ops.py`, `apps/ml-worker/server.py` | `PATCH /admin/users/{id}/role`, `GET /admin/audit-logs`, `audit_logs`, `model_registry_entries` | Anti-self-demotion `409` + pre-mutation WORM log in pytest; ML worker live on `58002` | Backend partial | Seed DB mislabels `layoutlmv3` `'MIT'` & marks all 6 `not_deployed` vs `model_manifest.json` `"live"` local; `/admin/*` UI 100% disconnected from backend | **PARTIALLY IMPLEMENTED** (High) |

---

## 3. Customer Workspace Audit

1. **Global Mock Trap (`apps/web/.env.local` + `service-provider.ts`):**
   - `.env.local` sets `NEXT_PUBLIC_SERVICE_MODE=mock` and `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1` (while Docker `navisure-api` runs on port `58000`).
   - `getNaviSureService()` (`service-provider.ts:4-12`) hardcodes `return mockServiceAdapter;` regardless of env mode. Every Server Component (`dashboard/page.tsx`, `products/page.tsx`, `recommendations/page.tsx`, layouts) reads static fixtures with `session = null`.
2. **Auth Token & URL Prefix Deficiencies Across All Live Customer Adapters:**
   - `packages/api-client/src/index.ts:70-89` provides an optional `getAccessToken` callback, yet **zero callers in `apps/web/src/` pass it**. All authenticated calls omit `Authorization: Bearer ...` -> `HTTP 401`.
   - Every customer adapter prepends `/api/v1/...` onto `baseUrl` (`http://.../api/v1` in `.env.example`), causing doubled `/api/v1/api/v1/...` (`404`) unless overridden.
3. **Routes Explicitly Hard-Disabled in `live` Mode:**
   - `/register` (`registerAuthAdapter.ts:89-225`), `/settings/security` (`SecuritySettingsPanel.tsx:36-67`), `/advisor-ai` (`UnifiedAiAdvisorExperience.tsx:181-196`), `/voice` (`VoiceSessionsExperience.tsx:111-118`), NaviSuRe AI (`/recommendations`, `/compare`), PolicyLens AI (`/policy-lens/[id]`, `/policy-lens/compare`), and advisor directory/slots/reschedule/cancel (`/advisors`, `/appointments`).
4. **Routes With Broken Live Schema Contracts:**
   - `/needs-analysis`, `/needs-analysis/scenarios`, `/future-shield`, `/recommendations`, `/policy-lens`, `/notifications`, `/settings/notifications`, `/settings/account` (details in `SEC`/`FIN`/`PROD`/`POL` mismatches above).
   - **Verified Live CORS Bridge Proof:** Under `next start` (`127.0.0.1:3000`), direct Chromium `fetch()` to `http://127.0.0.1:58000/api/v1/health/ready` and `/api/v1/products` succeeded (`200`, `14` synthetic products) with `pageErrors: []`, and sequential Playwright `smoke.spec.ts` + `customer-dashboard.spec.ts` passed `4/4` in mock mode.

---

## 4. Advisor Portal Audit

- **Frontend (`apps/web/src/features/advisor-portal/**`, 15 routes):** 100% client-side Zustand + mock fixtures (`SYNTHETIC_ADVISORS`, `advisorPortalAdapter.ts`). Zero HTTP calls exist anywhere in `features/advisor-portal/`. In `live` mode, `AdvisorWorkspaceShell.tsx:82-85` omits `liveSessionRole`, so `resolveAdvisorPortalAccess` unconditionally renders `HTTP 401` Access Denied. Switching personas (`verified_advisor` / `pending_advisor` / `unauthorized_customer`) only mutates in-memory Zustand state in `mock` mode.
- **Backend (`apps/api/app/api/v1/advisors_bookings.py`):** Genuine PostgreSQL enforcement exists:
  - `POST /api/v1/advisor/onboarding` creates advisor profile (`draft` -> `pending_admin_review`), storing KYC SHA-256 checksum & metadata (`0012` columns). **Gap:** raw KYC PDF/PNG bytes are discarded (no Storage upload) and `kyc_document_name` is formatted unsanitized into `kyc_document_path = f"kyc/{ck[:16]}_{doc_name}"` (`line 327`).
  - `POST /api/v1/advisor/slots` enforces verified-advisor gate (`verification_stage == 'verified'`, `403` for pending advisors).
  - Double-booking prevented at database level (`EXCLUDE` gist overlap + `is_booked` lock in transactional `open_service_session`). **Defect:** `reschedule_customer_appointment` (`lines 678-736`) and `cancel` (`802-806`) commit slot changes in a separate `open_service_session` transaction *before* updating `appointments`.
  - Cross-user privacy: `advisor_consented_customer_briefs` SQL security-barrier view (`0009:571-616`) scrubs names/emails and hides financials/shortlists unless both active consent and per-appointment sharing flags hold.

---

## 5. Admin Portal Audit

- **Frontend (`apps/web/src/features/admin-portal/**`, 18 routes):** 100% client-side Zustand + mock data (`adminPortalAdapter.ts`, `IngestionPipelineExperience.tsx` has only a `"Dry-Run Re-Queue"` button). Zero HTTP calls to `apps/api`; unconditionally renders `401` in `live` mode (`AdminWorkspaceShell.tsx:57-60`).
- **Backend (`notifications_ops.py`, `ingestion.py`):** Genuine RBAC separation enforced server-side via `require_roles(...)`:
  - **Ops vs. Admin Split:** `ops` can update `POST /admin/advisors/{id}/ops-checklist` and `review` recommendations/alerts, but only `admin` can execute `POST /admin/advisors/{id}/decision` (`approve`, `reject`, `suspend`, `reinstate`, `403` for `ops`/`advisor`/`customer`) and `PATCH /admin/users/{id}/role`.
  - **Anti-Self-Demotion & Anti-Last-Admin Lockout:** `notifications_ops.py:502-506` returns `409` on self-demotion before writing a pre-mutation `audit_logs` record (`509-528`), backed by DB trigger `enforce_user_role_governance()` (`0003:218-252`).
  - **Defect in Catalog Governance (`ingestion.py:325-354`):** `approve_and_publish` promotes **every** product/version under `WHERE insurer_id = :iid` rather than scoping to a single `product_id`/`version_id`.

---

## 6. Authentication and Security Audit

| Control | Implementation Status | Verified Findings & Concrete Defects |
|---|---|---|
| **Supabase Auth (Cloud)** | **Partially Configured** | Live Cloud (`gnqvmhqrrsasevomqvci`) has `email: True`, `phone: False`, `google: False`, `mailer_autoconfirm: False` (`GET /auth/v1/settings` `200`). Custom SMTP disabled (`0` verified domains), so built-in read-only templates omit `{{ .Token }}`. Drafted templates in `supabase/templates/*.html` are unused until custom SMTP is enabled. |
| **JWT Decode & Principal Lookup** | **Implemented with Gaps** | `security.py:36-94` supports cached JWKS (`ES256`/`RS256`) and `HS256` (when secret set), rejects `alg=none`, and resolves authoritative role/status from DB (`public.users` + `user_roles`). **Gaps:** `verify_aud: False`, `iss` unchecked; `deletion_requested` not blocked in `lookup_db_principal` (inconsistent with `navisure_current_role()`); `0` tests for `ES256`/`RS256` JWKS; Docker `navisure-api` lacks `SUPABASE_JWT_SECRET` & `SUPABASE_SERVICE_ROLE_KEY`. |
| **OTP, Login, Refresh, Recovery, Logout** | **Partially Implemented / Gaps** | `POST /auth/otp/send` enforces pre-consent signup `403`; hardcodes `"otp_expiry_seconds": 600`. **Gaps:** `GET /api/v1/auth/capabilities` wrongly requires `get_rls_session` (**returns `HTTP 401` to anonymous users**, plus `anon` lacks `GRANT SELECT` on `global_platform_config`); **no `/auth/refresh` endpoint**; **no password-reset completion endpoint**; `/auth/recover` ignores GoTrue errors; `/auth/logout` returns `200` regardless & does not revoke JWTs; GoTrue HTTP endpoints untested in pytest. |
| **Rate Limiting** | **NOT IMPLEMENTED** | Zero rate-limiter libraries or middleware exist in `apps/api/pyproject.toml` or `app/main.py` (`/auth/login`, `/otp/verify`, `/recover`, `/ai/advisor/turn`, `/policy-lens/documents` unprotected). |
| **RLS & WORM Audit** | **VERIFIED (DB Level)** | All `52/52` `public` tables have `relrowsecurity=true` & `relforcerowsecurity=true` in live PG & tested in `database/tests/test_database_foundation.py`. `audit_logs` enforces `BEFORE UPDATE OR DELETE` trigger (`trg_audit_logs_worm`) + `reason >= 15` chars. (Note: `actor.email` is logged into `audit_logs.actor_name` in `notifications_ops.py`.) |
| **DPDP Privacy & Account Deletion** | **PARTIALLY IMPLEMENTED** | Consents gated server-side (`navisure_has_consent`); `/customer/privacy/export` exports only `users` + `customer_consents` (omits onboarding, financials, PolicyLens, AI, appointments); `account_deletion` only inserts `'requested'` row into `privacy_requests` with no fulfillment/purge job. |

---

## 7. Database Audit (`PostgreSQL 18 + pgvector` & Live Supabase Cloud)

- **Migration Completeness & Parity:** `12` SQL migrations in `database/migrations/0001..0012` are **SHA-256 byte-identical** to `supabase/migrations/202612130001..202612130012`. `npx --no-install supabase migration list --remote` confirmed all `12` (`202612130001..202612130012`) are applied on production Supabase Cloud (`gnqvmhqrrsasevomqvci`, `ap-south-1`).
- **Extensions Installed (`navisure-pgvector`):** `vector` (`0.8.7`), `btree_gist` (`1.8`), `citext` (`1.8`), `pg_trgm` (`1.6`), `pgcrypto` (`1.4`), `plpgsql` (`1.0`).
- **RLS & Storage Permissions:** `52/52` tables in `public` have RLS enabled and forced; `7/7` tests in `database/tests/test_database_foundation.py` verify isolation, booking concurrency, anti-escalation, WORM audit, and restore (`pg_dump`/`psql` via `down_all.sql`). Remote Supabase Storage bucket `policy-documents` is configured private (`public: false`, `15 MiB` cap, PDF/DOCX MIME allowlist).
- **Seed vs. Production Data (`navisure-pgvector` live counts):**
  - `insurers`: **`10`** (`10` `is_synthetic_fixture=true`, `0` real)
  - `insurance_products`: **`14`** (`14` `is_synthetic_fixture=true`, `0` crawled live)
  - `customer_profiles`: **`200`** (`200` `synthetic_demo`, `0` live)
  - `advisors`: **`15`** (`15` `synthetic_demo`, `0` live verified)
  - `advisor_availability_slots`: **`35`** (`0` appointments)
  - `ingestion_jobs`: **`0`**; `policy_documents`: **`0`**; `outbox_events`: **`0`**; `webhook_deliveries`: **`8`** (`n8n`, `signature_verified=true`, from webhook probes); `audit_logs`: **`2`**.
- **DB Seed Governance Defect (`database/seeds/001_synthetic_fixtures.sql:340-348`):** `model_registry_entries` seeds `microsoft/layoutlmv3-base` with **`license = 'MIT'`** (contradicting `cc-by-nc-sa-4.0` in `ml/registry/model_manifest.json`) and lists all 6 models as `not_deployed` / `unpinned-awaiting-stage-5`.

---

## 8. Financial Engine Audit (`apps/api/app/domain/`)

- **Authoritative Deterministic Computation:** All HLV (`_pv_annuity(annual_income * share, rate, working_years)`), Needs Approach (`living_support_pv + liabilities + goals + final_buffer`, excluding `monthly_emi` from principal sum to prevent double-counting), Asset Liquidity Isolation (`illiquid_property_assets_inr` tagged `counted_in_offset=false`, DB `ck_real_estate_never_liquid_offset`), Unknown vs. `explicit_zero` preservation, and FutureShield stress math run strictly in Python `Decimal` (`engine.py`, `5/5` unit tests passing in pytest). Neither the LLM nor frontend performs authoritative backend arithmetic.
- **Hard Suitability Filters Before Ranking (`rules_engine.py`):** Rejects `insufficient_information` (missing age/income/cover), `unknown_not_verified`/`indicative` provenance, non-published state, age bounds, `< ₹20,000/month` floor, tenure bounds, `> max_sum_assured_inr`, and affordability (`> 1.5x` budget), enforced at DB level via `enforce_eligible_recommendation_candidate` (`0007:44-69`).
- **Discovered Financial Defects:**
  1. `rules_engine.py` **does not validate `min_sum_assured_inr`** and **ignores PostgreSQL `public.eligibility_rules`** (hardcodes `20000` income floor).
  2. `financial.py:106-114` coerces `"budget_not_provided"` to `"stretched"` and writes the user's stated budget into `estimated_affordable_premium_inr` instead of the engine's indicative mid premium.
  3. `engine.py:471` hardcodes `age_years=35` inside `simulate_futureshield` premium estimation instead of using customer age.
  4. **Frontend `live` adapter failure:** `financialIntelligenceAdapter.ts` is completely incompatible with `apps/api/app/api/v1/financial.py` schemas and auth (`401`/`404`/`422`/`502`).

---

## 9. Olostep and Real Insurer Crawling Audit

| Aspect | Observed Reality (`olostep_ingestion.py`, `ingestion.py`, Live PG & Workflow 06) |
|---|---|
| **API Key & Connectivity** | `OLOSTEP_API_KEY` provisioned (`len=44`); live `GET /v1/scrapes/scrape_s2zhoelneeve` -> `200` and live scrape of `https://irdai.gov.in/life-insurers` succeeded previously (`11,566`–`21,759` chars markdown). **Never called in `pytest`** (mocked via `patch`). |
| **Allowed Domains** | Strict HTTPS allowlist of 12 exact hosts (apex + `www.` of `irdai.gov.in`, `licindia.in`, `hdfclife.com`, `iciciprulife.com`, `sbilife.co.in`, `maxlifeinsurance.com`). |
| **Product / Premium / Eligibility Extraction** | **NOT GENUINELY EXTRACTING PRODUCT SPECS:** `extract_structured_product_from_markdown()` only reads first heading (`#..###`) + 4 keyword lines each for benefits/exclusions; **hardcodes `min_entry_age=18`, `max_entry_age=65`, `min_sum=5L`, `max_sum=5Cr`, `min_tenure=5`, `max_tenure=40`, `premium=None`**. No PDF brochure download, no age/term/smoker premium table parser, no IRDAI UIN extraction. |
| **Scheduling & Retries** | **No scheduled crawler exists:** n8n Workflow `06` daily cron only hits `GET /api/v1/products` (`0` scheduled executions yet). `fetch_olostep_scrape` has **zero retry/backoff** (`httpx` timeouts uncaught -> `500`). |
| **Deduplication & Change Detection** | Computes SHA-256 on normalized markdown; compares vs current `product_versions.checksum`. Vulnerable to spurious HTML chrome changes and new `product_code` generation if page heading varies. |
| **Admin Review & Live DB State** | **CRITICAL BUG (`ingestion.py:325-354`):** `approve_and_publish` updates `WHERE insurer_id = :iid`, publishing all unreviewed products for that insurer at once. **Live PG `ingestion_jobs = 0`**, **real crawled `insurance_products = 0`** (`14/14` remain synthetic demos), and frontend `/admin/ingestion` has zero UI integration. |

**Audit Conclusion for Olostep (`G`):** **PARTIALLY IMPLEMENTED / FAILED (`PROD-003`)** — API transport & basic markdown stage endpoint exist, **but real insurer product crawling, structured brochure extraction, scheduling, per-product approval, UI wiring, and live crawled catalog data are NOT operational**.

---

## 10. PolicyLens Audit (`navisure_docintel` & `policylens.py`)

- **Ingestion & Validation:** Magic-byte + extension/MIME validation (`%PDF`, `PK\x03\x04`, `15 MiB` cap) + full SHA-256 hash work for `.docx` (verified in pytest). **No positive `.pdf` test exists in pytest** (only spoofed PDF magic bytes are tested).
- **OCR Limitations:** **Zero OCR implementation** exists anywhere in the repo. Scanned/image PDFs produce `0` sections/chunks and `missing_information` warning, **yet still save `extraction_status='completed'`**. DOCX extraction skips tables (`paragraphs` only), and no visual bounding boxes exist. Sections `>= 30` chars are auto-flagged `review_status='verified'`.
- **Claim Verification & NLI (`parser.py` + `policylens.py` + `ml_worker_client`):**
  - `verify_claim_against_chunks()` uses naive bag-of-words overlap (`>=0.50` `supported`, `>=0.34` + exclusion phrase `contradicted`, `<0.34` `insufficient_evidence` -> auto-escalated to `policylens_human_reviews`).
  - `verify_claim_nli_via_worker` (BART-large-MNLI on `58002`) is called and recorded inside `citation_metadata["ml_nli"]` (verified container->host live), **but `ml_nli` NEVER alters verdict or human-review escalation** (e.g., if lexical overlap hits `0.50` on an amount mismatch, NLI contradiction is ignored).
  - `/policylens/compare` only diffs section counts; live frontend `/policy-lens` fails completely (drops binary `File`, hits `404`/`422`/`401`).

---

## 11. AI, LangGraph, and Hugging Face Audit

### A. LangGraph & Gemini (`agents/supervisor/`, `agents/specialists.py`, `ai_advisor.py`)
- **Gemini:** Uses `google.genai.Client` (`gemini-3.5-flash-lite`) with grounded prompt & clean `"deterministic_grounded_fallback"` on error/empty key. Verified live in `specialists_eval_report.json` (`6/6` specialists). **Gaps:** `ai_advisor.py` never loads prior `ai_messages` history into the graph, never passes `eligible_products_summary` (so `insurance_discovery` gets `None`), does not enforce client timeouts, and performs no post-LLM numeric hallucination verification.
- **Routing & Guardrails:** Supervisor uses English keyword matching (`route_specialist`), **NOT** IndicBERTv2 (whose `/v1/classify-intent` runs *after* routing for telemetry only). Injection guard covers only `4` English regex patterns (no multilingual or indirect chunk-injection defense). PolicyLens doc isolation is enforced via DB constraint + consent check (`403`) + missing doc `422` (though `0`-chunk / wrong-owner `policy_document_id` doesn't return `404`).

### B. All Six Hugging Face Models (`ml/`, `apps/ml-worker/server.py`)

| # | Model ID (`ml/registry/model_manifest.json`) | Fine-Tuned? | Dataset & Measured Accuracy / Calibration | License & Deploy Scope | Audited Reality & Limitations |
|---|---|---|---|---|---|
| 1 | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | **Yes** (`models/cache/minilm-insurance-ft`) | Synthetic `train=12, val=4, test=4`: test bin acc `0.50 -> 0.75`. OOD (`n=6`): acc `0.6667 -> 0.6667` (cosine margin `0.2247 -> 0.2649`) | `apache-2.0` · **Local host uvicorn (`58002`) only** (`cloud_production_deployed: false`) | Tiny synthetic corpus (`20` pairs total); `embed_texts_384` not wired to `evidence_chunks.embedding` pgvector retrieval. |
| 2 | `ai4bharat/IndicBERTv2-MLM-only` | **Yes** (`models/cache/indicbert-intent-ft`) | Synthetic `train=18, val=6, test=6`: test acc `0.1667 -> 0.50` (F1 `0.4167`). OOD (`n=6`): **acc `0.50`, macro-F1 `0.3611`** | `mit` · **Local host uvicorn (`58002`) only** (`cloud_production_deployed: false`) | Very low OOD macro-F1 (`0.3611`) on 18 train examples; wired only as post-hoc telemetry in `ai_advisor.py`. |
| 3 | `BAAI/bge-reranker-base` | **No** (Pretrained only) | 1 pair in-domain (`669.9 ms`, `ranking_correct`); `2` OOD cases (`1.0` pairwise) | `mit` · **Local host uvicorn (`58002`) only** | Not called anywhere by `/recommendations/evaluate` or retrieval pipelines. |
| 4 | `facebook/bart-large-mnli` | **No** (Pretrained only) | `1` premise/`2` hyps (`2834.2 ms`); `3` OOD cases (`verdict_accuracy: 0.6667`) | `mit` · **Local host uvicorn (`58002`) only** | Called by `policylens.py`, **but verdict/escalation ignores its output**; `2.83s`+ CPU latency risks `5.0s` client timeout. |
| 5 | `google/flan-t5-base` | **No** (Pretrained only) | `1` prompt (`1251.9 ms`); OOD `1` prompt took **`11458.3 ms`** (`"Obtain a rider's insurance policy."`) | `apache-2.0` · **Local host uvicorn (`58002`) only** | `11.46s` latency **exceeds `ml_worker_client` `5.0s` timeout**; low summary quality; no endpoint calls `/v1/summarize`. |
| 6 | `microsoft/layoutlmv3-base` | **No** (Config check only) | Config verified (`hidden_size=768`), never trained | **`cc-by-nc-sa-4.0` (Non-Commercial)** · **NOT deployed (`403`)** | Enforced `403` at `/v1/layout-parse`, **but DB seed `001:346` mislabels its license `'MIT'`**. |

*Worker Infra Risks:* `ml-worker` is not in `docker-compose.yml`, `/health` doesn't check disk weights or preload models (`@lru_cache` cold loads exceed `5.0s` timeout silently), and endpoints have no authentication.

---

## 12. n8n Automation Audit (Workflow-by-Workflow)

**Runtime Storage:** `navisure-n8n` (`/home/node/.n8n/database.sqlite`), **`0` stored credentials (`credentials_entity = 0`)**. Container logs report recurring SQLite lock/contention messages (`Database ping failed`, `Scheduler pass "executor" tick dropped`). **Crucially: `apps/api` never invokes any n8n webhook automatically during domain API mutations**, and no ARQ/Redis worker dispatches `outbox_events`.

| Workflow File & Exact ID | Exact Name | Active? | Trigger Config | Nodes / Target Endpoint | Observed Live Executions (`execution_entity`) | Operational Verdict |
|---|---|---|---|---|---|---|
| `01_appointment_booking_outbox.json` · `nvWfAppt00000001` | `NaviSuRe 01 - Appointment Booking Transactional Outbox` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/appointment-booked` | Forwards `x-navisure-signature` + body to `http://navisure-api:8000/api/v1/automation/n8n-event` | Webhook: `2` `success` (probe + duplicate replay), `5` `error` (negative/secret-mismatch probes) | **Webhook Relay Only** (No email/SMS/Cal action; never auto-triggered on `/appointments` book) |
| `02_dpdp_consent_revocation_purge.json` · `nvWfConsent00002` | `NaviSuRe 02 - DPDP Consent Revocation & Erasure SLA` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/consent-revoked` | Forwards `x-navisure-signature` + body to `/api/v1/automation/n8n-event` | Webhook: `1` `success`, `1` `error` | **Webhook Relay Only** (Performs no purge or erasure SLA escalation) |
| `03_policylens_human_review_escalation.json` · `nvWfPolicy000003` | `NaviSuRe 03 - PolicyLens Human Review Escalation` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/policylens-review` | Forwards `x-navisure-signature` + body to `/api/v1/automation/n8n-event` | Webhook: `1` `success`, `1` `error` | **Webhook Relay Only** (Creates no ticket/Slack/email alert; never triggered by PolicyLens) |
| `04_customer_registration_welcome.json` · `nvWfReg000000004` | `NaviSuRe 04 - Customer Registration & Onboarding Welcome` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/customer-registered` | Forwards `x-navisure-signature` + body to `/api/v1/automation/n8n-event` | Webhook: `1` `success`, `1` `error` | **Webhook Relay Only** (Sends no welcome email) |
| `05_appointment_reminder_dispatch.json` · `nvWfRemind000005` | `NaviSuRe 05 - Appointment Reminder Dispatch` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/appointment-reminder` + Hourly Schedule (`hoursInterval: 1`) | Webhook -> `/n8n-event`; Schedule -> **`GET /api/v1/health/ready`** | Webhook: `1` `success`, `1` `error`; Cron `trigger`: **`9` `success`** (latest `2026-12-14 09:00:37 UTC`) | **Deceptive Schedule** (Hourly cron only checks `/health/ready`, sends zero reminders) |
| `06_olostep_product_ingestion_refresh.json` · `nvWfOlostep00006` | `NaviSuRe 06 - Olostep Product Ingestion & Freshness Refresh` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/olostep-refresh` + Daily Schedule (`daysInterval: 1`) | Webhook -> `/n8n-event`; Schedule -> **`GET /api/v1/products`** | Webhook: `1` `success`, `1` `error`; Cron `trigger`: `0` runs | **Deceptive Schedule** (Daily cron only reads `/products`; never calls `/olostep-crawl`) |
| `07_notification_channel_dispatch.json` · `nvWfNotif0000007` | `NaviSuRe 07 - Notification Channel Outbox Dispatch` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/notification-dispatch` | Forwards `x-navisure-signature` + body to `/api/v1/automation/n8n-event` | Webhook: `1` `success`, `1` `error` | **Webhook Relay Only** (Never triggers Resend/SMS dispatch) |
| `08_operational_health_alert.json` · `nvWfOpsAlert0008` | `NaviSuRe 08 - Operational Health & Dead-Letter Alert` | Yes (`active: 1`) | Webhook `POST /webhook/navisure/operational-alert` | Forwards `x-navisure-signature` + body to `/api/v1/automation/n8n-event` | Webhook: `1` `success`, `1` `error` | **Webhook Relay Only** (Sends zero PagerDuty/Slack/email alerts) |

---

## 13. External Integration Audit

| External Integration | Classification (`1–6` Scale) | Exact Observed Proof & Blocking Constraints |
|---|---|---|
| **Supabase Cloud** | **2. Connected but partially configured** | `gnqvmhqrrsasevomqvci`: all `12/12` migrations synced (`--remote`), private `policy-documents` bucket (`200`), `email: True`, `phone: False`, `google: False`. Missing Custom SMTP + `SUPABASE_SERVICE_ROLE_KEY`/`SUPABASE_JWT_SECRET` in Docker `navisure-api`. |
| **Gemini (`gemini-3.5-flash-lite`)** | **1. Fully connected and verified** | `GEMINI_API_KEY` set; live synthesis verified in `specialists_eval_report.json` (`6/6` specialists) and pytest (`AGENTS`). Fails gracefully if absent/errored. |
| **Olostep** | **2. Connected but partially configured** | `OLOSTEP_API_KEY` set; `GET /v1/scrapes/scrape_s2zhoelneeve` -> `200`, live scrape worked. **Never called in pytest**; extractor hardcoded/heuristic; `0` real crawl jobs in PG; broken insurer-wide publish; cron only reads `/products`. |
| **Resend / SMTP** | **2. Connected but partially configured** | `RESEND_API_KEY` set; `GET /domains` -> `200`, `data: []` (`0` verified DNS domains — sandbox `onboarding@resend.dev` only); `dispatch_resend_email` has `0` tests; Supabase Custom SMTP unconfigured. |
| **n8n** | **2. Connected but partially configured** | Local Docker `navisure-n8n` healthy (`55678`), `8/8` active, `8` HMAC-verified callbacks recorded in `webhook_deliveries`, `9` cron health hits; **but `0` credentials**, no outbound business actions, and never invoked by FastAPI mutations. |
| **Hugging Face** | **2. Connected but partially configured** | Weights cached offline locally; 5 commercial models live on host `58002` + verified container->host; `layoutlmv3-base` blocked `403`. No production cloud deployment; tiny synthetic fine-tuning datasets; HF Hub writes blocked behind `/security-checkup`. |
| **Email Notifications** | **2. Connected but partially configured** | In-app/DB outbox schema exists; Resend key active in sandbox; ARQ/Redis worker missing; `/outbox/reconcile` flips status without sending email. |
| **Google OAuth** | **5. Blocked by external requirements** | `google: False` on Supabase; `/api/v1/auth/google/start` returns `HTTP 423`; Google Cloud Console enforces owner 2SV/MFA before client creation. |
| **Google Calendar** | **5. Blocked by external requirements** | Blocked behind Google Cloud Console 2SV/MFA & OAuth consent; `google_calendar_enabled=false`. |
| **Telephony (Voice AI)** | **5. Blocked by external requirements** | `navisure-voice` (`58001`) enforces `HTTP 423 Locked`; requires SIP provider, TRAI/DND registration & compliance approval. |
| **WhatsApp Business** | **5. Blocked by external requirements** | Locked (`whatsapp_otp_and_alerts_locked=true`, `whatsapp_provider_enabled=false`); Meta WABA/templates unprovisioned. |
| **SMS** | **5. Blocked by external requirements** | Disabled (`sms_provider_enabled=false`); India DLT Entity/Template approvals & provider credentials absent. |
| **Hosting & Deployment** | **6. Not implemented** | Only local Docker Compose + `next build` exist; zero Terraform/Vercel/Cloud Run/IaC, HTTPS reverse proxy, or production secrets manager exists. |

---

## 14. Docker, DevOps, and Deployment Audit

- **Running Services:** `navisure-pgvector` (`55433`, healthy), `navisure-redis` (`56379`, healthy), `navisure-api` (`58000`, Up, DB+pgvector `200`, reaches host `ml-worker` at `http://host.docker.internal:58002`), `navisure-voice` (`58001`, Up, `telephony_locked: true`), `navisure-n8n` (`55678`, Up, SQLite logging lock warnings), and host `apps/ml-worker` daemon (`0.0.0.0:58002`).
- **Docker Compose & Env Gaps (`docker-compose.yml`):**
  1. **`navisure-redis` is completely idle:** No ARQ worker container exists in `docker-compose.yml`; nothing reads/writes Redis.
  2. **`apps/ml-worker` is missing from `docker-compose.yml`** (relies on manually launched host Python daemon on `0.0.0.0:58002`).
  3. **`navisure-api` missing env vars:** `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `DEFAULT_ADMIN_*` absent in `docker-compose.yml`.
  4. **Missing Docker `HEALTHCHECK`:** Only `navisure-db` and `navisure-redis` define container healthchecks (`navisure-api`, `navisure-voice`, `navisure-n8n` lack them). Note `/api/v1/health/live` returns `404` (endpoint is `/api/v1/health`).
- **Monitoring, Logging & Backups:**
  - Zero APM/OpenTelemetry/Prometheus `/metrics` or structured JSON logging middleware exists in `apps/api/app/main.py` (`unhandled_exception_handler` swallows exceptions with generic 500 without logging).
  - No automated cloud backup cron exists beyond local `pg_dump`/`down_all.sql` tested in `database/tests/test_database_foundation.py`.
- **CI/CD (`.github/workflows/ci.yml`):** Both latest GitHub Actions runs **passed green**: `develop` (`feb57d8`, Run `49252386143`: `backend-and-database` `1m24s` + `frontend-quality` `2m19s`) and `ramaraju-backend` (`4e080c2`, Run `49252386842`). Note CI only checks Vitest, Ruff, Mypy, Pytest — **no Playwright E2E, WCAG axe-core, or `next build` runs in CI**.

---

## 15. Git and Branch Integrity Audit

Verified via read-only `git branch -vv`, `git ls-remote`, `git merge-base --is-ancestor`, and `git diff`:

- **Remote Sync (`https://github.com/ChVramaraju/NaviSuRe.git`):** Every local branch has `0 ahead / 0 behind` against `origin/*`:
  - `main`: `2c19d7d` (`Initial commit`, untouched release protection preserved)
  - `sanjit-frontend-deployment`: `d60936c` (active working-tree checkout, **0** diff on frozen `apps/web/src/**`, `apps/web/messages/**`, `apps/web/e2e/**`, `packages/**`, and `docs/design/demos/insurance-discovery-f4`)
  - `nikhil-database`: `d0c7c52` (ancestor of `develop`)
  - `sanju-ml-agents-automation`: `7b52527` (ancestor of `develop`)
  - `ramaraju-backend`: `4e080c2` (ancestor of `develop`)
  - `develop`: `feb57d8` (latest integration commit containing all 4 owner streams)
- **Workspace Topology Observation:** The local disk checkout currently sits on `sanjit-frontend-deployment` (`d60936c`) with tracked `M .gitignore`, `M pyproject.toml`, and untracked backend/DB/ML/automation files (identical to `develop` `feb57d8`), plus local secret `.env` files, `.venv`, `models/cache`, and design reference/demo assets cleanly untracked/ignored.

---

## 16. Consolidated Test Results & Execution Evidence

| Check / Suite | Exact Latest Observed Scope & Output | Genuine Coverage & Limits |
|---|---|---|
| **Pytest (`apps/api`)** | `pytest -v` -> **`18 passed, 1 warning` (`112.43s`)**; also verified `17/17` under `CI_DATABASE_URL` (`30.82s`) | Real PG18 RLS/triggers/financial/booking concurrency; **Olostep, ML worker, Resend, Supabase HTTP & PDF positive parse are mocked or absent**. |
| **Backend Static** | `ruff check` (`All checks passed!`), `mypy app` (`0` issues in `30` files) | Clean across `app`, `tests`, `agents`, `document-intelligence`, `ml`, `automation`, `ml-worker`. |
| **Database (`unittest`)** | `unittest -v database/tests/test_database_foundation.py` -> **`7 tests OK` (`58.302s`)** | Verifies `12/12` migration parity, `52/52` forced RLS tables, anti-escalation, anti-double-booking, WORM audit, dump/restore. |
| **Frontend Static & Vitest** | `pnpm typecheck` OK; `pnpm lint` `0` errors; Vitest **`28/28` files (`117/117` tests)** | Verified in `mock` mode / jsdom only. |
| **Playwright E2E (`apps/web`)** | Sequential (`--workers=1 --timeout=60000`) `smoke.spec.ts` + `customer-dashboard.spec.ts` -> **`4 passed` (`1.2m`)**; live Chromium `next start` -> Docker `58000` `/health/ready` & `/products` (`200`, `14` products, `pageErrors: []`) | Prior 2-worker parallel run (`customer-discovery-f4.spec.ts`) failed 2 assertions on 5s click timeout & `smoke.spec.ts` timed out at 30s; remaining 16 E2E specs tested under `mock` F7 closure, not live backend. |
| **GitHub Actions CI** | Run `49252386143` (`develop` `feb57d8`) & Run `49252386842` (`ramaraju-backend` `4e080c2`) -> **Both `success`** | Runs Ruff, Mypy, Pytest, `pnpm typecheck/lint/vitest`; omits Playwright, `next build`, and DB unittest. |

---

## 17. All Discovered Defects

1. **Frontend Permanently Stuck on Mock (`apps/web/src/services/service-provider.ts:9`):** `getNaviSureService()` always returns `mockServiceAdapter`, ignoring `NEXT_PUBLIC_SERVICE_MODE=live`.
2. **Missing Bearer Auth Headers Across All Live Adapters:** Zero callers pass `getAccessToken` (`packages/api-client/src/index.ts:70-89`), causing automatic `401` on all authenticated backend routes; `/login` Supabase sessions never pass tokens to FastAPI.
3. **Doubled `/api/v1` Base URL Bug:** `.env.example`/`.env.local` include `/api/v1`, and every live frontend adapter prepends `/api/v1/...` again -> `/api/v1/api/v1/...` (`404`).
4. **Irreconcilable Schema & Endpoint Mismatches (`FIN-001..003`, `PROD-003..005`, `POL-001..002`, `OPS-001`, `PROD-006`):** CamelCase vs snake_case `extra="forbid"`, `"zero"` vs `"explicit_zero"`, `liveInsuranceProductSchema` rejecting all 14 seeded plans (`isSyntheticFixture: false`), non-existent `/recommendations/{id}/qa` & `/policylens/analyses`, JSON vs `UploadFile` `upload`, missing `recommendations` `hasLiveAuthSession` SSR session, and `PUT /customer/profile` silently dropping occupation/employment/retirementAge fields.
5. **Dual-Side `/products` `dataOrigin` Ambiguity (`frontend_bridge.py`):** Top-level `GET /api/v1/products` response sets `"dataOrigin": "live_verified"` even though all 14 returned products are synthetic fixtures (`isSyntheticFixture: true`).
6. **`GET /api/v1/auth/capabilities` Blocked to Anonymous Users (`identity_consent.py:110`):** Depends on `get_rls_session`, returning `HTTP 401` before login/register; also `global_platform_config` lacks `GRANT SELECT ... TO anon` (`0009:21`).
7. **Zero HTTP Rate Limiting (`apps/api/app/main.py`):** Authentication, OTP, AI, and PolicyLens upload endpoints have zero throttling.
8. **Insurer-Wide Publication Bug (`ingestion.py:325-354`):** Approving one Olostep job sets `published_live` / `verified` across all products under that `insurer_id`.
9. **Non-Atomic Reschedule / Cancel Slot Locks (`advisors_bookings.py:678-736, 802-806`):** Flips `advisor_availability_slots` in a separate pre-committed transaction before updating `appointments`.
10. **License Mislabeling in DB Seed (`database/seeds/001_synthetic_fixtures.sql:346`):** Seeds `microsoft/layoutlmv3-base` with `license = 'MIT'` instead of `cc-by-nc-sa-4.0`.
11. **ML Latency Exceeding Client Timeout (`ml_worker_client.py:13`):** `5.0s` timeout drops cold model loads and warm `Flan-T5` (`11.46s`); NLI verdicts are stored in metadata without affecting PolicyLens claim verification outcome.
12. **Scanned PDFs Marked Completed Without OCR (`policylens.py:79`, `parser.py:197`):** 0-section scanned PDFs persist `extraction_status='completed'`; DOCX ignores tables.
13. **Rules Engine Omissions (`rules_engine.py`):** Omits `min_sum_assured_inr` check and ignores DB `public.eligibility_rules` rows; `engine.py:471` hardcodes FutureShield `age_years=35`.
14. **KYC Path & Missing File Persistence (`advisors_bookings.py:300-328`):** Unsanitized `kyc_document_name` formatted into `kyc_document_path`; raw bytes never stored.
15. **Missing `SUPABASE_JWT_SECRET` / `SUPABASE_SERVICE_ROLE_KEY` in `docker-compose.yml`** (`navisure-api`), **idle Redis**, and **n8n SQLite scheduler timeout warnings**.
16. **Account Deletion & Auth Principal Mismatch:** `deletion_requested` users retain API access in `lookup_db_principal` despite `navisure_current_role()` returning `NULL` in PostgreSQL RLS.

---

## 18. All Incomplete Requirements (Sub-Capability Ledger)

1. **Stage F8 Frontend Live-API & Supabase Auth Token Bridge** (SSR auth cookies, `getAccessToken`, `/api/v1` base URL normalization, schema alignment across F3/INS-F4/PolicyLens/Customer/Advisor/Admin portals).
2. **Session Token Refresh (`/auth/refresh`) & Password Reset Completion (`updateUser` / API recovery submit)**.
3. **API Rate Limiting Middleware** (auth, OTP, AI, upload protection).
4. **PDF OCR Pipeline** (`Tesseract`/`PaddleOCR`/commercial doc parser for scanned PDFs) & **DOCX Table Extraction** + **PDF Coordinate Bounding Boxes**.
5. **pgvector Semantic Embeddings on Policy Chunks & Catalog Retrieval** (`worker.py` / `MiniLM` -> `evidence_chunks.embedding` HNSW lookup) + **BGE Reranker Integration** in Recommendations + **NLI Verdict Integration** into PolicyLens escalation.
6. **Genuine Scheduled Insurer Website/PDF Crawler (`Olostep`)** (brochure PDF discovery, structured table/age/UIN extraction, real retries, per-product diff/approval, real crawler runs populating `ingestion_jobs` & non-synthetic `insurance_products`).
7. **ARQ / Redis Async Outbox Worker & Live n8n Triggers** (real FastAPI outbox enqueue + ARQ worker execution calling Resend / n8n webhooks cleanly + actual email reminder/alert logic inside n8n `01..08`).
8. **DPDP Account Deletion Execution Purge & Full Data Export Completeness**.
9. **Advisor KYC Binary Storage Upload (`policy-documents` / private KYC bucket)**.
10. **Containerized `ml-worker`, Docker Healthchecks, Production Hosting IaC, Structured Observability (`/metrics` + JSON logging), Automated Backups, & CI Playwright/Build Gates**.

---

## 19. All External Blockers

1. **Google Cloud Console 2SV/MFA & OAuth / Calendar Credentials:** Owner account requires 2-Step Verification setup before Google OAuth or Google Calendar Sync can be enabled (`HTTP 423 Locked`).
2. **Custom Domain DNS & Custom SMTP (`Resend` + `Supabase`):** `resend.com` has `0` verified domains; Supabase disables custom `{{ .Token }}` OTP templates until custom SMTP is configured (`supabase/templates/` ready).
3. **Production Indian Telephony / SIP Provider & TRAI/DND Approvals:** Required to unlock `VOICE-001` (`HTTP 423 Locked`).
4. **India DLT Entity/Templates & Meta WhatsApp Business API Verification:** Required to unlock SMS OTP & WhatsApp notifications.
5. **Private Hugging Face Hub Write Token & Cloud GPU/Container Budget:** Private model registry upload blocked behind `/security-checkup`; cloud ML serving awaits infrastructure provisioning.
6. **Insurer API Partnerships & IRDAI / Actuarial Regulatory Sign-Off:** Required to replace synthetic catalog fixtures and clear `UI-004`/`UI-005` legal/regulatory disclosures.

---

## 20. Prioritized Remaining Implementation Roadmap & Top 5 Next Tasks

### Roadmap Sequence
1. **Milestone R1 — Backend Contract, Auth, Security & Crawler Integrity Fixes** (fix `/auth/capabilities`, rate limiting, token refresh, password reset, `ingestion.py` per-product approval, atomic reschedule/cancel, `001` seed license fix, `docker-compose.yml` Redis/ML/healthchecks/ARQ worker, Olostep brochure/PDF pipeline, PolicyLens NLI verdict gating & PDF positive tests).
2. **Milestone R2 — Stage F8 Frontend-to-Backend Live Adapter & Session Integration (Requires Owner Lift of Frontend Freeze)** (wire Supabase SSR/browser access token into `packages/api-client`, fix `getNaviSureService()`, `/api/v1` base URL, live camelCase/snake_case adapters, live `/advisor/*` & `/admin/*` API wiring including Olostep ingestion controls & advisor KYC upload, plus combined live E2E Playwright CI).
3. **Milestone R3 — External Provider & DNS/2SV Unblocking (Owner-Assisted)** (DNS domain verification on Resend + Supabase Custom SMTP `{{ .Token }}`, Google Cloud 2SV/OAuth/Calendar, optional HF Hub / cloud hosting).
4. **Milestone R4 — Production Hardening & Regulated Comms (Blocked Externally until Commercial)** (SIP telephony, DLT SMS, WhatsApp Business, insurer partnerships, IRDAI/legal sign-off, cloud observability & backups).

### Five Highest-Priority Next Tasks

| Priority | Task | Dependencies | Can Be Done Autonomously? |
|---:|---|---|---|
| **1** | **Backend Security, Integrity & Contract Alignment Patch:** Fix `GET /api/v1/auth/capabilities` (`get_public_session` + `anon` grant), add HTTP rate limiting, add `/auth/refresh` & recovery password reset, fix `approve_and_publish` per-product scoping, fix atomic reschedule/cancel, sync `database/seeds/001` LayoutLMv3 license `'cc-by-nc-sa-4.0'`, block `deletion_requested` consistently in `lookup_db_principal`, and align `/api/v1/products` `dataOrigin` accuracy. | Local PG + `develop` (`feb57d8`); DB test update requires `nikhil-database` & `ramaraju-backend` commits | **Yes — 100% Autonomous** |
| **2** | **Stage F8 Frontend Live-Mode & Auth Session Bridge (`apps/web`):** Wire Supabase session token into `apiFetchJson`, fix `getNaviSureService()`, resolve `/api/v1` URL duplication, align live Zod schemas/payloads with FastAPI (Customer Financial, Recommendations, PolicyLens multipart upload, Unified AI), and replace `/advisor/*` + `/admin/*` client-only stores (including Olostep admin console & Advisor KYC upload) with live API calls. | Priority **1** + **explicit owner authorization to unfreeze Stage F0–F7 `apps/web/src` & `packages/*`** | **No — Needs Owner Freeze Lift Authorization** (code work itself can run autonomously once authorized) |
| **3** | **Real Outbox Worker (`ARQ` + Redis) & Functional `n8n` / Olostep Brochure Pipeline:** Implement actual `arq` worker container in `docker-compose.yml` consuming `outbox_events` -> signed webhooks/Resend sandbox; upgrade `n8n` Workflows `05`/`06` to invoke due reminders & `/admin/ingestion/olostep-crawl`; enhance `olostep_ingestion.py` with retries, insurer PDF/CIS discovery -> `navisure_docintel`, and structured term/age extraction + PolicyLens NLI verdict gating & OCR worker. | Local Docker Redis + `navisure-n8n` + `OLOSTEP_API_KEY` | **Yes — 100% Autonomous** |
| **4** | **ML Serving Production Readiness & OOD Dataset Expansion:** Containerize `ml-worker` inside `docker-compose.yml` with startup pre-loading + >15s NLI/Flan-T5 budgets, expand IndicBERTv2/MiniLM training datasets beyond 18/12 samples to fix `0.3611` OOD macro-F1, wire `BAAI/bge-reranker-base` & pgvector embeddings into PolicyLens/Catalog search, and expand negative/live-E2E/PDF pytest + Playwright CI coverage. | Priorities **1** & **3** | **Yes — 100% Autonomous** |
| **5** | **Custom Domain DNS, Resend + Supabase SMTP Activation & Google Cloud 2SV OAuth:** Verify a custom domain in Resend DNS records, enable Custom SMTP in Supabase (`{{ .Token }}` OTP templates), configure 2-Step Verification on Google Cloud Console, and mint Google OAuth + Google Calendar credentials. | Owner DNS registrar access, Resend/Supabase Admin, and Google Cloud 2SV MFA on owner's device | **No — Blocked on Human Owner Credentials/2SV** |


---

## 21. Post-Audit Remediation & Verified Full-Stack Integration Addendum (14 December 2026)

Following owner authorization under the *Ultimate Master Execution Directive* (authorizing Stage F8 live integration alongside R1–R4 remediation across database, backend, AI/ML, automation, and frontend layers), all Section-17 audit findings that were achievable without third-party external credentials/MFA/DNS have been remediated and verified:

### Verified Improvements Since Section 1–20 Baseline
1. **Frontend Live Adapter & Session Bridge (`apps/web`, `packages/api-client`):** Implemented `LiveNaviSureServiceAdapter` (`live-adapter.ts`), synchronous module-level `registerAccessTokenProvider(getBrowserAccessToken)` registration, `/api/v1` base URL deduplication in `packages/api-client`, `/auth/callback` PKCE exchange, SSR unauthenticated fallbacks in customer shells, `getServiceMode() === "live"` auth gating in `LoginAuthCard.tsx` and `RegisterCardShell.tsx`, multipart `FormData` upload + `/policylens/analyses` hydration, `/advisor-ai` live turn call, F3 `snake_case <-> camelCase` and `"zero" <-> "explicit_zero"` translation, `/recommendations/{id}/qa` live bridge, and live Advisor/Admin API hydration & mutations.
2. **Database & Security Fixes (`0013` / `202612130013`, `apps/api`):**
   - `GET /api/v1/auth/capabilities` switched cleanly to anonymous `get_public_session` (`HTTP 200`).
   - Added HTTP sliding-window rate-limiting & audit middleware (`apps/api/app/core/rate_limit.py`), `/auth/refresh`, `/auth/recover`, `deletion_requested` rejection in `lookup_db_principal`, per-product Olostep publish scoping, atomic SQL slot reschedule/cancel (`reschedule_advisor_slot`, `cancel_advisor_appointment`), and DPDP account deletion (`execute_dpdp_account_deletion` fixed to update `customer_consents.revoked_at` and run via `open_service_session`, logging `privacy_request` WORM events).
   - Synced `database/seeds/001_synthetic_fixtures.sql` `microsoft/layoutlmv3-base` license accurately to `'cc-by-nc-sa-4.0'`.
3. **PolicyLens OCR, NLI & Olostep:** Added `RapidOCR` scanned-PDF fallback and `python-docx` table extraction in `navisure_docintel`, NLI contradiction gating fix in `policylens.py`, and SHA-256 checksum diff in `/automation/scheduled/olostep-refresh`.
4. **AI / ML & ARQ/n8n Automation:** Added multilingual/indirect prompt injection detection, last-6-turn conversation memory, IndicBERT intent telemetry routing, and `_has_ungrounded_financial_numbers` numeric guard; expanded synthetic corpus (`30/6/6` semantic, `72/12/12` intent across 9 Indic scripts) lifting MiniLM OOD binary accuracy to `0.8333` (`margin: 0.3032`) and IndicBERTv2 OOD accuracy/macro-F1 to `1.0` on held-out synthetic split (`benchmark_generalization.py`); added containerized `navisure-ml-worker` (`Dockerfile.ml`) and `navisure-worker` (`arq automation.workers.outbox_processor.WorkerSettings`) + live signed cron triggers on `n8n` Workflows `05` and `06`.
5. **Observed Post-Remediation Verification Totals:**
   - **Frontend Static & Unit:** `pnpm typecheck` (`0` errors), `pnpm lint` (`0` errors, `0` warnings), Vitest **28/28 files (`117/117` tests)**, Next.js production build (`69` App Router routes).
   - **Playwright E2E (`--workers=1`, mock + axe-core WCAG 2.2 AA):** **57/57 passed** across all specs.
   - **Live Chromium Full-Stack E2E (`NEXT_PUBLIC_SERVICE_MODE=live` against Docker `navisure-api:58000` + Supabase Auth):** Public routes (`/`..`/login`), Supabase email/password sign-in -> `/dashboard`, 11 authenticated routes (`0` horizontal overflow, `0` React/page errors, `12/12` `200`/`201` API/Supabase hits including live `/financial-engine/runs`, `/scenarios/compare`, `/future-shield/simulate`), clean Dark Mode transition, and clean teardown of ephemeral test user.
   - **Backend & DB:** `ruff check` (`All checks passed!`), `mypy app` (`0` issues across `31` files), `pytest -v` (**19/19 passed**, including `test_security_ocr_olostep_arq.py`), `database.tests.test_database_foundation` (**7/7 OK**), OpenAPI exported (`77` paths, `47` schemas in `apps/api/openapi.json`).
   - **Docker Compose & Automation:** All 7 containers up/healthy (`navisure-pgvector`, `navisure-redis`, `navisure-n8n`, `navisure-ml-worker`, `navisure-api`, `navisure-worker`, `navisure-voice`); all **8/8 live n8n webhooks** returned `HTTP 200` (`signature_verified: true`); `/automation/scheduled/appointment-reminders` and `/automation/scheduled/olostep-refresh` returned `HTTP 200`.

### Remaining External / Production Blockers (Unchanged from Section 19)
Google Cloud Console 2SV/MFA (Google OAuth & Calendar), custom domain DNS + Supabase Custom SMTP (`{{ .Token }}` OTP templates), India DLT SMS / Meta WhatsApp WABA, commercial PSTN SIP telephony + TRAI/DND for Voice AI (`HTTP 423 Locked`), HF Hub write token / cloud hosting provisioning, and live insurer API partnerships / actuarial & legal review of synthetic fixtures (`14` plans, `200` customer profiles, `15` advisors) remain external owner/regulatory actions.

---

## 22. Complete System Audit, P0 Multi-Role Routing & Live Integration Verification Addendum (15 December 2026)

Following the *Complete Platform System Audit, Integration, Repair & Deployment Readiness Programme* authorization, P0 Admin/multi-role routing, live Admin Monitoring/Model Registry telemetry, ML Worker memory-bounded inference, Advisor live persistence, and live Privacy/Customer workspace honesty leaks were repaired and re-verified after all final code edits:

### Key Remediations Verified
1. **P0 Multi-Role Resolution & Workspace Routing:** `lookup_db_principal()` (`apps/api/app/core/security.py`), `/auth/me`, `/auth/login`, `/auth/otp/verify` (`apps/api/app/api/v1/identity_consent.py`), `apps/web/src/services/role-routing.ts`, `apps/web/src/app/(auth-login)/auth/callback/route.ts`, `LoginAuthCard.tsx`, `AuthRecoveryExperience.tsx`, `(admin)/layout.tsx`, `(advisor)/layout.tsx`, and `TopBarPopovers.tsx` now resolve server-owned `available_roles` (`admin > ops > advisor > customer`) so multi-role Admin+Customer accounts land directly on `/admin` (never `/dashboard`) and can switch solely among server-authorized workspaces via `authorized-workspaces-switcher`.
2. **Live Admin Platform Probes, Outbox, Config & Model Registry:** `notifications_ops.py` adds `GET /api/v1/admin/platform/status`, `GET /api/v1/admin/outbox`, `GET/PUT /api/v1/admin/platform/config` (RLS `UPDATE` on `'default'` row), and `POST /api/v1/admin/models/{model_id:path}/rollback-gate` (`'platform_config'` WORM audit category), backed by bounded two-wave `useAdminPortalStore.hydrateLiveAdminData()` hydration (`liveHydrating`/`liveHydrated` guards preventing mock-string flashes in live mode).
3. **Database Pool & Privacy Honesty Fixes:** Tuned `apps/api/app/core/database.py` live pool (`pool_size=5, max_overflow=5, pool_timeout=30, pool_recycle=300`) to avoid Supabase Supavisor Session-Mode `EMAXCONNSESSION` limits (`max 15`); replaced live-mode `Local Preview (Mock Mode)` strings in `PrivacyRightsPanel.tsx` with accurate PostgreSQL DPDP disclosures.
4. **ML Worker LRU Memory Bound & Empirical Inference:** `apps/ml-worker/server.py` enforces `_MODEL_LRU` (`ML_MAX_RESIDENT_MODELS=1`) + `gc.collect()` within the 7.9 GB RAM host limit; all 5 commercially cleared endpoints (`/v1/embed`, `/v1/classify-intent`, `/v1/rerank`, `/v1/verify-claim-nli`, `/v1/summarize`) returned HTTP `200`, while `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`) enforced HTTP `403`.

### Post-Final-Edit Observed Verification Totals
- **Backend (`apps/api` + `apps/ml-worker`):** `pytest -v` **59/59 passed**; `ruff check` **0 errors** (`All checks passed!`).
- **Frontend (`apps/web`):** `pnpm --filter @navisure/web typecheck` (`0` errors), `pnpm --filter @navisure/web lint` (`0` errors, `0` warnings), `pnpm --filter @navisure/web build` (`69` Next.js routes, `0` build errors), `pnpm --filter @navisure/web test -- --maxWorkers=1` **34/34 files (`145/145` tests) passed**.
- **Playwright Live Full-Stack E2E (`e2e/live-platform-roles-and-flows.spec.ts` against `:3000` + `:58000` + `:58002` + Supabase Cloud):** **4/4 passed** (unauthenticated redirect, Multi-role Admin `/admin` landing + Monitoring/Models truthfulness + Customer switching + WCAG 2.2 AA, Customer 403 boundary + zero mock leaks across 10 live routes + WCAG 2.2 AA, Verified vs Pending Advisor portal & Admin isolation).
- **Live Stack State Observed (`sanjit-frontend-deployment`):** Next.js (`127.0.0.1:3000`), FastAPI (`127.0.0.1:58000`, `pgvector: true`, `5` live published products + `14` synthetic = `19` total catalog / `15` total insurers), ML Worker (`127.0.0.1:58002`), Docker `navisure-n8n` (`55678`), `navisure-redis` (`56379`), and `navisure-pgvector` (`55433`) all verified healthy (`HTTP 200`).
