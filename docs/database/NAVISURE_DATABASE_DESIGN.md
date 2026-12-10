# NaviSuRe Database Design

## Design principles
PostgreSQL is the system of record. Use normalized transactional tables, explicit foreign keys, constraints, timestamps, soft-delete only where justified, versioned calculation/model metadata, and append-only audit events for sensitive actions. Use pgvector only for retrieval workloads, not as a substitute for relational truth.

## Initial domain groups
- Identity: users, profiles, devices/sessions as supported by auth integration, roles, consents.
- Financial discovery: household/dependent records, income, expenses, assets, liabilities, goals, existing life cover, profile snapshots.
- Calculation: calculation_runs, assumptions, input_snapshot/version, outputs, scenario_runs.
- Insurance: insurers, products, product_versions, eligibility_rules, policy_documents, document_sections, evidence_chunks, source_records.
- Recommendation: recommendation_runs, candidates, hard_filter_results, ranking_explanations, audit_findings, customer_feedback.
- Advisory: advisors, specializations, availability_slots, appointments, appointment_events.
- Operations: notifications, outbox_events, webhook_deliveries, audit_logs, model_registry_entries, evaluation_runs.
- AI: conversations, messages, agent_checkpoints (where supported), tool_execution_records with sensitive data minimized.

## Security
Apply RLS to user-owned data and role-scoped admin/advisor access. Never trust client-supplied user IDs or role claims. Use server-side authorization and least privilege. Keep secrets outside the database schema and source control.

## Booking integrity
Use database transactions and exclusion/unique constraints or equivalent locking to prevent double booking. External calendar and messaging operations occur after commit through idempotent outbox processing.

## Data governance
Record source URL, publisher, document version, retrieval timestamp, effective date where known, checksum, parser version, and extraction confidence. Synthetic fixtures must be isolated and labelled.

## Migrations
Alembic migrations are reviewed, reversible where practical, tested against a disposable database, and never applied to production without backup/release procedure.

This is a logical design baseline; physical schema and SQL migrations are created incrementally with implementation.
