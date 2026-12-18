<div align="center">

# NaviSuRe — PostgreSQL 18 Schema, Migrations & Row-Level Security

**Branch:** `nikhil-database` · **Lead:** Nikhil · **ZENITH 2K26 · Team SyNtRax (BFSI-02)**  
**Engine:** PostgreSQL 18 + `pgvector` (384-d) + `btree_gist` (Supabase Cloud & Disposable PG18 CI)

[![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18_pgvector_&_btree__gist-713B4A?style=for-the-badge)](database/README.md)
[![Migrations](https://img.shields.io/badge/Migrations-0001..0014_(14_Files)-80617C?style=for-the-badge)](database/migrations)
[![Forced RLS](https://img.shields.io/badge/Row_Level_Security-53_Forced_RLS_Tables_&_100_Policies-D8B991?style=for-the-badge)](database/policies/rls_verification_queries.sql)
[![Audit](https://img.shields.io/badge/Audit_Logs-WORM_Immutable-463A39?style=for-the-badge)](database/README.md)

</div>

---

## Database Workstream Responsibility (`nikhil-database`)

This owner branch owns the **complete relational, vector, transactional, and Row-Level Security (RLS) system of record** for NaviSuRe (`database/`), engineered for hosted Supabase PostgreSQL 18 and verified end-to-end against isolated PostgreSQL 18 clusters (`database/tests/test_database_foundation.py` & GitHub Actions `pgvector/pgvector:0.8.7-pg18-trixie`).

### Problem Solved & Core Purpose (`BFSI-02`)

- **Problem Addressed:** Insurance advisory apps often suffer from silent PII leaks, client-side role spoofing, concurrent appointment double-booking races, mutable audit logs, and LLM/ML recommendations bypassing eligibility constraints.
- **What the Database Layer Solves:** Enforces `FORCE ROW LEVEL SECURITY` across every public table, role anti-escalation and WORM audit triggers inside PostgreSQL itself, `btree_gist` exclusion + atomic booking RPCs, structural foreign-key gates ensuring ML only sees hard-filter-eligible plans, and `pgvector` (`384-d`) policy evidence storage.

---

## Logical Entity-Relationship Architecture (`53 Tables`)

```mermaid
erDiagram
  users ||--o{ user_roles : "assigns (anti-escalation)"
  users ||--o{ customer_consents : "grants/revokes DPDP purposes"
  users ||--o| customer_profiles : "owns"
  customer_profiles ||--o{ customer_profile_field_states : "tri-state (known|explicit_zero|unknown)"
  customer_profiles ||--o{ financial_need_runs : "computes Decimal HLV / Needs"
  financial_need_runs ||--o{ scenario_comparisons : "evaluates options"
  financial_need_runs ||--o{ future_shield_simulations : "hypothetical stress test"

  insurers ||--o{ insurance_products : "offers"
  insurance_products ||--o{ product_versions : "versions"
  product_versions ||--o{ eligibility_rules : "hard deterministic filter"
  product_versions ||--o{ product_extraction_evidence : "Admin-verified field evidence"

  financial_need_runs ||--o{ recommendation_runs : "triggers"
  recommendation_runs ||--o{ recommendation_candidates : "fk_candidate_passed_hard_filter"
  insurance_products ||--o{ recommendation_candidates : "ranks eligible only"

  users ||--o{ uploaded_policy_documents : "PolicyLens PDFs"
  uploaded_policy_documents ||--o{ document_chunks : "vector(384) pgvector HNSW"
  uploaded_policy_documents ||--o{ policy_claim_checks : "entailment + review state"

  advisors ||--o{ advisor_availability_slots : "GiST no-overlap time windows"
  advisor_availability_slots ||--o| appointments : "atomic RPC book/reschedule"
  users ||--o{ notification_outbox_events : "ARQ -> n8n idempotent dispatch"
  users ||--o{ audit_logs : "WORM append-only trail"
```

---

## Defense-in-Depth PostgreSQL Safeguards

```mermaid
flowchart TD
  REQ["PostgreSQL Query\n(anon | authenticated | service_role)"] --> RLS["100 Row-Level Security Policies\nFORCE ROW LEVEL SECURITY across all 53 Tables\nSecurity-Barrier Views for Advisor Portfolio"]
  RLS --> GUARD1["Role Anti-Escalation Trigger\nenforce_role_governance:\nBlocks non-admin self-promotion & last-admin lockout"]
  RLS --> GUARD2["Evidence Verification Trigger\nenforce_evidence_verification_governance:\nOnly admin / service_role may verify product evidence"]
  RLS --> GUARD3["Pre-ML Structural FK\nfk_candidate_passed_hard_filter:\nBlocks unverified or ineligible plan insertion into rankings"]
  RLS --> GUARD4["GiST + Atomic Booking RPC\nbook_advisor_slot & reschedule_appointment_atomic:\nPrevents concurrent double booking ([201, 409])"]
  RLS --> GUARD5["WORM Audit Immutability\nRejects UPDATE / DELETE on audit_logs"]
```

---

## Schema Metrics & Migration Catalogue (`0001..0014`)

Verified aggregate objects compiled across migrations `0001..0014`:
- **Tables:** `53` public domain tables (100% with `ENABLE` + `FORCE ROW LEVEL SECURITY`)
- **Policies:** `100` granular RLS policies covering `anon`, `authenticated` (`customer`, `advisor`, `ops`, `admin`), and `service_role`
- **Custom Types / Enums:** `19` PostgreSQL enums (including tri-state coverage/field status, consent purposes, publication states, NLI claim verdicts)
- **Functions & Triggers:** `25` PL/pgSQL functions (`SECURITY DEFINER` with locked `search_path = public`) + `35` triggers
- **Indexes:** `29` tuned B-tree, partial, unique, `pgvector` HNSW, and `btree_gist` exclusion indexes

| Migration | Scope |
|---|---|
| `0001_extensions_and_enums.sql` | Enables `pgcrypto`, `pgvector`, `btree_gist`, `pg_trgm`; defines `19` domain enums & timestamp helpers |
| `0002_identity_auth_and_consent.sql` | `users`, `user_roles`, `consent_templates`, `customer_consents`, `customer_consent_events`, `privacy_requests` |
| `0003_auth_hooks_and_security_helpers.sql` | Supabase Auth sync hooks, `navisure_is_admin()`, `navisure_is_ops_or_admin()`, role governance |
| `0004_customer_discovery_domain.sql` | `customer_profiles`, `26`-field tri-state ledger, dependents, income, expenses, assets, liabilities, goals, covers |
| `0005_financial_engine_and_futureshield.sql` | Immutable `financial_need_runs`, `scenario_comparisons`, `future_shield_simulations` (`is_hypothetical_sensitivity_only = true`) |
| `0006_insurers_products_rules_and_policylens.sql` | `insurers`, `insurance_products`, `product_versions`, `eligibility_rules`, `uploaded_policy_documents`, `document_chunks` (`vector(384)`), `policy_claim_checks` |
| `0007_recommendations_advisors_and_appointments.sql` | Pre-ML hard-filter FK candidate tables, `advisors`, `advisor_availability_slots` (GiST), `appointments`, atomic RPCs |
| `0008_operations_audit_ml_and_ai.sql` | `audit_logs` (WORM), `ml_model_registry`, `ai_sessions`, `notification_outbox_events`, `ingestion_jobs` |
| `0009_rls_policies.sql` | Grants minimal privileges to `anon`/`authenticated`/`service_role`, enables + forces RLS on all core tables |
| `0010_child_rls_insert_policies.sql` | Scoped child-table `INSERT` / `UPDATE` policies bound to verified ownership |
| `0011_customer_workflow_rls_inserts.sql` | Authenticated customer write policies for financial runs, scenarios & FutureShield |
| `0012_auth_kyc_advisors_olostep_policies.sql` | Advisor KYC onboarding documents & Olostep ingestion policies |
| `0013_security_audit_and_governance_fixes.sql` | Hardened WORM constraints, search-path locks, and security-barrier advisor disclosure views |
| `0014_real_insurance_ecosystem_and_evidence.sql` | `product_extraction_evidence` + `enforce_evidence_verification_governance` trigger (`admin`/`service_role` only) |

---

## Rollbacks, Seeds, Contracts & CI Verification

- **Seeds (`database/seeds/001_synthetic_fixtures.sql`):** Deterministic synthetic benchmark dataset clearly marked `is_synthetic_fixture = true` (`14` fictional products, `200` synthetic profiles, `15` synthetic advisors with bookable slots) plus seeded real Indian insurers/products staging compatibility.
- **Verification Queries (`database/policies/rls_verification_queries.sql`):** Confirms every `public` table satisfies `relrowsecurity = true AND relforcerowsecurity = true AND policy_count > 0`.
- **Rollbacks (`database/rollbacks/`):** `0014_rollback_real_insurance_ecosystem.sql` (non-destructive 0014 rollback) & `down_all.sql` (clean test cluster teardown).
- **Automated Verification (`CI + Local PG18`):** GitHub Actions spins up `pgvector/pgvector:0.8.7-pg18-trixie`, applies the `auth` schema shim + migrations `0001..0014` + seeds, and runs `rls_verification_queries.sql`. Local suite [`database/tests/test_database_foundation.py`](database/tests/test_database_foundation.py) tests concurrency slot races, escalation blockers, rollback, and `pg_dump`/`pg_restore`.

---

## Environment Setup, Data Locations & Verification Commands

### 1. Environment Variables & Data Locations

- **Templates:** [`database/.env.example`](database/.env.example) and [`supabase/.env.example`](supabase/.env.example) (copied to gitignored `.env`).

| Variable | Purpose / Default |
|---|---|
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Local PostgreSQL 18 target (`127.0.0.1:5432` / `55432`, DB `navisure`) |
| `NAVISURE_TEST_PG_PORT`, `NAVISURE_REQUIRE_PGVECTOR` | Ephemeral test cluster port (`55432`) and pgvector check toggle |
| `CI_DATABASE_URL` | Connection string used in GitHub Actions PG18 verification |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD` | Hosted or local Supabase Auth/DB configuration |

- **Schema & Data Locations:**
  - Migrations: `database/migrations/0001..0014` and mirrored `supabase/migrations/202612130001..0014`.
  - Synthetic Seeds: `database/seeds/001_synthetic_fixtures.sql` and `supabase/seed.sql`.
  - Policies, Rollbacks & Contracts: `database/policies/rls_verification_queries.sql`, `database/rollbacks/`, and `database/contracts/backend_db_contracts.py`.

### 2. How to Run & Test Locally

```bash
# 1. Configure untracked env files
cp database/.env.example database/.env
cp supabase/.env.example supabase/.env

# 2. Spin up PG18 + pgvector container and apply migrations + seed + RLS check
docker run -d --name navisure-pg18 -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=local_pg_pw -e POSTGRES_DB=navisure -p 55432:5432 pgvector/pgvector:0.8.7-pg18-trixie
# Apply the minimal auth.users shim (outside hosted Supabase), migrations 0001..0014, 001_synthetic_fixtures.sql, and rls_verification_queries.sql

# 3. Run disposable PostgreSQL 18 foundation, concurrency, RLS & pg_dump/pg_restore suite
python -m unittest database/tests/test_database_foundation.py
```

---

## AI Usage & Transparency (Models, APIs, Agents & Coding Assistants)

- **AI Persistence & Vector Governance:** Stores `384`-dimensional `MiniLM-L12` policy chunk embeddings in `document_chunks` (`vector(384)` HNSW), tracks `policy_claim_checks` entailment verdicts and human-review flags, records `ml_model_registry` entries (revision pins, license compliance, deployment states for all `6` HF models), minimizes conversation state in `ai_sessions`, and gates AI access via `navisure_has_consent`.
- **AI Coding Assistants:** AI coding assistants (including Antigravity / Gemini coding assistants) were used during ZENITH 2K26 for SQL schema drafting, migration structuring, and test scaffolding, with all RLS policies, triggers, and security-barrier views verified by Team SyNtRax.

---

## Originality Declaration, Pre-Built Code & Licences

- **Originality Declaration:** All SQL migrations (`0001..0014`), RLS policies, PL/pgSQL security functions, triggers, atomic booking RPCs, synthetic seed scripts, and database tests in `database/` and `supabase/` were originally authored by **Team SyNtRax** for **ZENITH 2K26 (BFSI-02)**. No prior-hackathon or other-team code was reused.
- **Open-Source Engines, Extensions & Drivers Declared:**
  - **PostgreSQL 18**, **`pgvector`**, **`btree_gist`**, **`pgcrypto`**, **`pg_trgm`** — `PostgreSQL License`.
  - **`psycopg`** (CI / Python verification driver) — `LGPL-3.0`.
  - **Supabase Auth Schema Shim (`AUTH_LOCAL_SHIM_SQL`)** — minimal local/CI `auth.users` stub written for standalone PG18 testing outside hosted Supabase.
  - *Repository Licence Note:* No standalone root `LICENSE` file is bundled yet; database components retain their upstream licences.

---

## Limitations & Known Issues

1. **Windows PG18 Binary Default in Python Test Suite:** `database/tests/test_database_foundation.py` defaults to `C:\Program Files\PostgreSQL\18\bin` (`initdb.exe`/`psql.exe`) and skips if local PG18 binaries are missing; Linux/CI environments verify the full SQL/RLS pipeline via `pgvector/pgvector:0.8.7-pg18-trixie` in `.github/workflows/ci.yml`.
2. **Standalone `auth.users` Shim Requirement:** Running migrations outside hosted Supabase Auth requires creating the minimal `auth.users` table shim before `0002..0014`.
3. **Synthetic Seed Baseline:** All `14` products, `200` customer profiles, and `15` advisors in `database/seeds/001_synthetic_fixtures.sql` / `supabase/seed.sql` are strictly synthetic demo fixtures (`supabase/seed.sql` also retains initial baseline `not_deployed` registry entries ahead of `001_synthetic_fixtures.sql` / `0014` updates).
