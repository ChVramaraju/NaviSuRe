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
