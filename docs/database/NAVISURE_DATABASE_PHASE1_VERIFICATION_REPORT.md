# NaviSuRe Database Foundation — Phase 1 Verification Report

**Branch:** `sanjit-frontend-deployment` (isolated cleanly in `database/`, `supabase/`, `docs/database/`, root `.env.example` for independent transfer to `nikhil-database`)  
**PostgreSQL Engine Verified:** Local PostgreSQL 18 (`C:\Program Files\PostgreSQL\18\bin\postgres.exe`) on ephemeral disposable cluster `127.0.0.1:55432`  
**Verification Date:** 13 December 2026

---

## 1. Executed Checks & Observed Results

| Verification Check | Scope Verified | Command Executed | Observed Result |
|---|---|---|---|
| Python Contract & Suite Compile | `backend_db_contracts.py`, `test_database_foundation.py` | `python -m py_compile database/contracts/backend_db_contracts.py database/tests/test_database_foundation.py` | Exit `0` |
| Live PostgreSQL 18 Integration Suite (`unittest`, 7 test methods) | Migrations `0001..0010`, Supabase parity, idempotent seeds, 52-table `FORCE RLS`, Auth trigger & hooks, anti-escalation, anti-self-lockout, domain `CHECK` & trigger invariants, 5-thread concurrent `409` slot locking, GIST overlap prevention, 4-role + `anon` RLS isolation, live consent revocation redaction, WORM `audit_logs`, `pg_dump -Fc` + `pg_restore`, `down_all.sql` rollback & clean re-apply | `python -m unittest -v database/tests/test_database_foundation.py` | **7/7 Passed** (`Ran 7 tests in 32.192s`, `OK`, Exit `0`) |
| Live Supabase Cloud Push & Smoke (`gnqvmhqrrsasevomqvci`, `ap-south-1`) | Applied `202612130001..202612130010` + `seed.sql` + `supabase config push`; verified `has_pgvector = true`, `vector` column on `evidence_chunks`, private `policy-documents` Storage bucket (`15MiB`), live GoTrue `ES256` JWKS + `custom_access_token_hook`, and FastAPI live cloud probe | `supabase db push --remote --include-seed --yes` & cloud API probes | **Passed** (`pgvector: true`, `52/52` FORCE RLS, `14` products, `13` verified advisors, `200` `/api/v1/auth/me`, `403` spoofed admin header) |
| Migration SHA-256 Parity (`database/migrations` vs `supabase/migrations`) | 10 SQL files (`0001..0010` == `202612130001..202612130010`) | Verified in `test_01_supabase_migration_parity_and_seed_counts` | **10/10 Exact SHA-256 Match** |

---

## 2. Detailed Case Evidence (`test_database_foundation.py`)

1. **`test_01_supabase_migration_parity_and_seed_counts`:** Verified 9/9 byte-identical SHA-256 hashes between `database/migrations/` and `supabase/migrations/`, idempotent re-execution of `001_synthetic_fixtures.sql`, and exact baseline synthetic dataset counts (`8` consent templates, `10` insurers, `14` insurance products, `3` eligibility rules, `15` advisors [`13` verified, `2` pending], `35` slots, `200` customer profiles, `6` HF models).
2. **`test_02_rls_enabled_and_forced_on_every_table`:** Queried `pg_class` + `pg_policies` across all `public` base tables (`relkind = 'r'`): confirmed `52` tables all have `relrowsecurity = true`, `relforcerowsecurity = true`, and `policy_count >= 1`.
3. **`test_03_auth_provisioning_anti_escalation_and_anti_lockout`:** Verified `on_auth_user_created` strips forged `raw_user_meta_data.role = 'admin'` and provisions `'customer'`; verified `custom_access_token_hook` returns `app_metadata.navisure_role = 'customer'`; verified customer self-insert into `user_roles` fails RLS (`row-level security policy`); verified `enforce_user_role_governance()` blocks demoting the final active `admin` (`Anti-Self-Lockout Guard`).
4. **`test_04_financial_and_catalog_domain_invariants`:** Confirmed `customer_profiles` rejects `declared_monthly_income_inr < 0`, `customer_assets` rejects `asset_category = 'real_estate'` with `is_liquid = true`, `futureshield_scenario_runs` rejects `is_hypothetical_sensitivity_only = false`, `enforce_product_publication_provenance()` rejects publishing `unknown_not_verified` products, and `eligibility_rules` rejects inverted age bands (`65..30`).
5. **`test_05_transactional_concurrent_booking_and_advisor_verification_guard`:** Verified `excl_no_overlapping_advisor_slots` rejects overlapping time ranges, `book_advisor_slot()` rejects pending/unverified advisor `syn-adv-14`, and 5 concurrent client threads racing to book `slot-syn-001` produce **exactly 1 winner and 4 conflict rejections** (`1` active row + `1` outbox event).
6. **`test_06_rls_isolation_consent_redaction_and_worm_audit`:** Verified `anon` reads only `14` published demo products and `13` verified advisors while receiving `permission denied` on `users`, `financial_calculation_runs`, and `audit_logs`; verified Customer 2 reads `0` rows across Customer 1 data and `admin_customer_scrubbed_summaries`; verified Advisor brief exposes consented gap summary (`Gap: INR 1.84 Cr`), hides unshared horizon/PolicyLens/AI chats, and immediately redacts gap summary (`REDACTED`) upon `customer_consents.granted = false`; verified `ops` can update `checklist_reviewed` + read `200` scrubbed rows but is blocked from setting `verification_stage = 'verified'`; verified `admin` cannot silently grant customer consent; verified WORM `trg_audit_logs_worm` blocks both `UPDATE` and `DELETE` on `audit_logs`.
7. **`test_07_backup_restore_and_clean_rollback`:** Executed `pg_dump -Fc` -> `createdb navisure_restored` -> `pg_restore --no-owner`, confirmed `14|200` restored counts, ran `database/rollbacks/down_all.sql` leaving `0` tables in `public`, and re-ran `0001..0009` migrations cleanly from scratch.

---

## 3. Honest Scope & Environment Notes

- **Live Hosted Supabase Verification Completed:** Project `navisure-platform` (`gnqvmhqrrsasevomqvci`, region `ap-south-1`) is active, linked via Supabase CLI, migrated cleanly across `202612130001..202612130010` with synthetic seed data, configured via `supabase config push` (6-digit email OTP, `custom_access_token_hook` enabled, `15MiB` private `policy-documents` Storage bucket), and verified against real GoTrue `ES256` JWKS JWTs and FastAPI RLS endpoints.
- **Docker Engine:** Isolated `docker-compose.yml` is available for containerized `pgvector/pgvector:0.8.7-pg18-trixie` and `navisure-api`; Windows local unit tests fall back cleanly to `double precision[]` when `pgvector` is not bundled on Windows PG18 binaries, while Supabase Cloud runs native `vector(384)`.
- **Phase 2+ Modular Architecture Ready:** `apps/api`, `agents/`, `document-intelligence/`, `ml/`, `automation/`, `apps/voice-service/`, `infrastructure/`, and `.github/workflows/ci.yml` consume `database/contracts/backend_db_contracts.py` cleanly without modifying frozen frontend code (`apps/web/src/**`, `packages/*`).
