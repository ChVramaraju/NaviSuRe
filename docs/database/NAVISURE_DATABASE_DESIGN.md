# NaviSuRe Database Design

PostgreSQL is the system of record. Use normalized tables, FKs, constraints, timestamps, versioned calculation/model metadata and append-only sensitive-action audit events.

## Domain groups
Identity (users, profiles, roles, consents); discovery (dependents, income, expenses, assets, liabilities, goals, existing cover, profile snapshots); calculations (runs, assumptions, input snapshots, outputs, scenarios); insurance (insurers, products/versions, eligibility rules, policy documents/sections, evidence chunks, sources); recommendations (runs, candidates, hard-filter results, explanations, audit findings, feedback); advisory (advisors, specializations, slots, appointments/events); operations (notifications, outbox, webhook deliveries, audit, model registry/evaluations); AI (conversations, messages, checkpoints, tool records with minimized sensitive data).

Apply RLS to user-owned and role-scoped data. Never trust client-supplied identity/role. Enforce booking integrity transactionally with constraints/locking; external calendar/notifications run after commit via idempotent outbox. Preserve source URL, publisher, version, retrieval timestamp, effective date, checksum, parser version and extraction confidence. Review Alembic migrations and test on disposable DBs.
