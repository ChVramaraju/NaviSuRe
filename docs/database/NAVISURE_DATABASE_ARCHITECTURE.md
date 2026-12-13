# NaviSuRe Database Architecture — Phase 1 Specification

**Product:** NaviSuRe (Navigation + Assurance) · **Workstream Owner:** Nikhil (`nikhil-database`)  
**PostgreSQL Baseline:** PostgreSQL 18 (verified locally) / Supabase Postgres 17+ (`supabase/config.toml`)  
**Scope Status:** Phase 1 Schema, Auth Hooks, RLS, Deterministic Seeds & Backup/Restore Verified

---

## 1. Architectural Principles

1. **PostgreSQL as Single System of Record:** All persistent identity, consent, customer financial discovery, deterministic calculations, catalog provenance, eligibility rules, PolicyLens evidence, advisory bookings, notifications, transactional outbox events, WORM audit events, model governance, and AI checkpoints reside in normalized relational tables (`public.*`).
2. **Client Untrusted / Backend-Driven Session Context:** FastAPI (`apps/api`) and server adapters derive user identity strictly from verified Supabase JWT `sub` claims and resolve role authority from `public.user_roles`, executing `set_config('request.jwt.claims', ...)` + `SET LOCAL ROLE authenticated` per transaction (`database/contracts/backend_db_contracts.py`).
3. **3NF Core + Immutable Audit/Snapshot Ledgers:** Mutable entity tables (`customer_profiles`, `advisors`, `customer_consents`) pair with append-only/versioned history (`customer_discovery_snapshots`, `financial_calculation_runs`, `product_versions`, `customer_consent_events`, `appointment_events`, `audit_logs`).
4. **Honest Local-vs-Live Boundary:** `vector(384)` is provisioned conditionally via `public.navisure_has_pgvector()` so migrations succeed identically on Supabase Cloud (`pgvector` active) and local Windows PostgreSQL 18 clusters without `vector.control` (`double precision[]` fallback).
5. **Financial & AI Integrity Enforced at DB Layer:** Missing/unknown inputs cannot collapse into `0` (`CHECK` constraints + `customer_profile_field_states`); `real_estate` assets can never be marked liquid or cover-offsettable; `futureshield_scenario_runs` require `is_hypothetical_sensitivity_only = true`; `eligibility_rules.ml_bypass_allowed = false`; unverified/indicative products cannot publish (`enforce_product_publication_provenance()`); ineligible products cannot be inserted into `recommendation_candidates` (`enforce_eligible_recommendation_candidate()`).

---

## 2. Complete Table Inventory (52 Domain Tables + 2 Security-Barrier Views)

| Migration | Domain Group | Tables / Views |
|---|---|---|
| `0001_extensions_and_enums.sql` | Extensions & Enums | `pgcrypto`, `citext`, `pg_trgm`, `btree_gist`, conditional `vector`; `navisure_has_pgvector()`, `touch_updated_at()`, 18 domain enums |
| `0002_identity_auth_and_consent.sql` | Identity & Consent (6 tables) | `users`, `user_roles`, `consent_templates`, `customer_consents`, `customer_consent_events`, `privacy_requests` |
| `0003_auth_hooks_and_security_helpers.sql` | Auth Hooks & Guards | `navisure_jwt_claims()`, `navisure_is_service_role()`, `navisure_current_user_id()`, `navisure_current_role()`, `navisure_is_admin()`, `navisure_is_ops_or_admin()`, `navisure_is_advisor()`, `navisure_has_consent()`, `handle_new_auth_user()`, `custom_access_token_hook()`, `enforce_user_role_governance()` |
| `0004_customer_discovery_domain.sql` | Customer Discovery (10 tables) | `customer_profiles`, `customer_profile_field_states`, `customer_dependents`, `customer_income_streams`, `customer_expense_items`, `customer_assets`, `customer_liabilities`, `customer_goals`, `customer_existing_covers`, `customer_discovery_snapshots` |
| `0005_financial_engine_and_futureshield.sql` | Financial Engine & FutureShield (4 tables) | `financial_calculation_runs`, `financial_calculation_breakdowns`, `financial_scenario_runs`, `futureshield_scenario_runs` |
| `0006_insurers_products_rules_and_policylens.sql` | Insurers, Catalog, Rules & PolicyLens (10 tables) | `insurers`, `insurance_products`, `product_versions`, `eligibility_rules`, `policy_documents`, `policy_document_sections`, `evidence_chunks`, `policy_claim_verifications`, `policylens_human_reviews`, `ingestion_jobs` |
| `0007_recommendations_advisors_and_appointments.sql` | Recommendations, Advisors & Bookings (10 tables) | `recommendation_runs`, `recommendation_hard_filter_results`, `recommendation_candidates`, `recommendation_audit_findings`, `advisors`, `advisor_availability_slots`, `appointments`, `appointment_events`, `advisor_follow_ups`, `feedback_items` |
| `0008_operations_audit_ml_and_ai.sql` | Operations, Audit, ML & AI (12 tables + booking RPC) | `notification_preferences`, `notifications`, `outbox_events`, `webhook_deliveries`, `audit_logs`, `model_registry_entries`, `model_evaluation_runs`, `global_platform_config`, `ai_conversations`, `ai_messages`, `ai_checkpoints`, `ai_tool_execution_records`; `book_advisor_slot(...)` |
| `0009_rls_policies.sql` | RLS & Privacy Views (2 views) | `FORCE ROW LEVEL SECURITY` on all 52 tables; `enforce_user_column_governance()`, `enforce_advisor_column_governance()`; views `admin_customer_scrubbed_summaries`, `advisor_consented_customer_briefs` |

---

## 3. Concurrency, Integrity & Transactional Outbox Pattern

- **Non-Overlapping Advisor Slots:** `advisor_availability_slots` enforces `EXCLUDE USING gist (advisor_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)` (`excl_no_overlapping_advisor_slots`).
- **Concurrency-Safe Slot Booking:** `public.book_advisor_slot(...)` verifies `advisors.verification_stage = 'verified'`, locks the target `advisor_availability_slots` row with `FOR UPDATE`, rejects already-booked slots (`unique_violation` / `409 Conflict`), marks `is_booked = true`, inserts into `appointments` + `appointment_events`, and enqueues an idempotent `outbox_events` record within one ACID commit.
- **WORM Audit Trail:** `audit_logs` attaches `trg_audit_logs_worm` (`BEFORE UPDATE OR DELETE`), raising SQLSTATE `insufficient_privilege` so compliance trails remain append-only.
- **Zero Non-Bypassable Locks:** `global_platform_config` (`config_key = 'default'`) constrains `ml_ranking_bypass_disabled = true`, `voice_calling_locked = true`, and `whatsapp_otp_and_alerts_locked = true` by default until verified Stage 4 readiness.

---

## 4. Migration Order, Rollback & Supabase Mirroring

1. **Apply order:** `database/migrations/0001_*.sql` through `0009_*.sql`, mirrored 1:1 with identical SHA-256 checksums into `supabase/migrations/202612130001_*.sql` through `202612130009_*.sql`.
2. **Synthetic Seed:** `database/seeds/001_synthetic_fixtures.sql` mirrored to `supabase/seed.sql` (8 `consent_templates`, 10 `insurers`, 14 `insurance_products` + `product_versions`, 3 `eligibility_rules`, 15 `advisors` [13 verified, 2 pending], 35 `advisor_availability_slots`, 200 `customer_profiles` + demo `ops`/`admin` accounts, 6 `model_registry_entries`, `global_platform_config`).
3. **Clean Teardown:** `database/rollbacks/down_all.sql` drops views, functions, all 52 tables (`CASCADE`), and all 18 enums cleanly, verified to leave `0` tables in `public` before clean re-migration.

---

## 5. DPDP Data Minimization, Erasure & Backup/Restore Runbook

- **Privacy Minimization:** `customer_dependents` omits full names and DOBs (`age_band`, `relationship_role`, `financial_dependency_level` only). `ai_conversations` isolates PolicyLens document context via `ck_policylens_doc_isolation`. `privacy_requests` tracks export/erasure requests with SLA status.
- **Backup & Recovery:** Verified with `pg_dump -Fc` and `pg_restore --no-owner` into `navisure_restored`, preserving row counts (`14|200` products/customers), constraints, triggers, views, and WORM guarantees.
