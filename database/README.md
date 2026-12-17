# NaviSuRe Database Foundation (`database/`)

PostgreSQL 18 + `pgvector` (384-d) + `btree_gist` relational store enforcing **53 forced-RLS tables**, **100 policies**, **19 enums**, **25 functions**, **35 triggers**, and **29 indexes** across migrations `0001..0014`.

- `migrations/0001..0014` — Schema, Supabase auth hooks, tri-state customer discovery, financial runs, hard rules, PolicyLens vectors, GiST slot locking, WORM `audit_logs`, and admin evidence triggers.
- `policies/rls_verification_queries.sql` — Audits `relrowsecurity = true AND relforcerowsecurity = true` across every public table.
- `seeds/001_synthetic_fixtures.sql` — Synthetic demonstration baseline (`14` plans, `200` profiles, `15` advisors).
- `rollbacks/` — Non-destructive `0014_rollback_real_insurance_ecosystem.sql` & `down_all.sql`.
- `tests/test_database_foundation.py` — Disposable PostgreSQL 18 concurrency, RLS, escalation & `pg_dump`/`pg_restore` verification suite.
