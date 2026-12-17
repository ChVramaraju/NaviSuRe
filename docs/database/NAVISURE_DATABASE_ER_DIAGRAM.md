# NaviSuRe Database Entity-Relationship Diagram

This diagram documents the 52 domain tables across all 8 NaviSuRe data domains (`0002` through `0008`), anchored to Supabase `auth.users` and `public.users`.

```mermaid
erDiagram
  users ||--o{ user_roles : "assigned"
  users ||--o{ customer_consents : "grants_or_revokes"
  consent_templates ||--o{ customer_consents : "governs"
  customer_consents ||--o{ customer_consent_events : "records"
  users ||--o{ privacy_requests : "submits"

  users ||--o| customer_profiles : "owns"
  customer_profiles ||--o{ customer_profile_field_states : "tracks_status"
  customer_profiles ||--o{ customer_dependents : "supports"
  customer_profiles ||--o{ customer_income_streams : "earns"
  customer_profiles ||--o{ customer_expense_items : "spends"
  customer_profiles ||--o{ customer_assets : "holds"
  customer_profiles ||--o{ customer_liabilities : "owes"
  customer_profiles ||--o{ customer_goals : "plans"
  customer_profiles ||--o{ customer_existing_covers : "carries"
  customer_profiles ||--o{ customer_discovery_snapshots : "archives"

  users ||--o{ financial_calculation_runs : "computes"
  customer_discovery_snapshots ||--o{ financial_calculation_runs : "inputs"
  financial_calculation_runs ||--o{ financial_calculation_breakdowns : "decomposes"
  users ||--o{ financial_scenario_runs : "compares"
  financial_calculation_runs ||--o{ financial_scenario_runs : "baseline"
  users ||--o{ futureshield_scenario_runs : "stress_tests"
  financial_calculation_runs ||--o{ futureshield_scenario_runs : "baseline"

  insurers ||--o{ insurance_products : "offers"
  insurance_products ||--o{ product_versions : "versions_with_provenance"
  insurance_products ||--o{ policy_documents : "described_by"
  users ||--o{ policy_documents : "uploads"
  policy_documents ||--o{ policy_document_sections : "contains"
  policy_documents ||--o{ evidence_chunks : "indexed_into"
  policy_document_sections ||--o{ evidence_chunks : "grounds"
  policy_documents ||--o{ policy_claim_verifications : "verifies_claims"
  policy_claim_verifications ||--o{ policylens_human_reviews : "escalates"
  policy_documents ||--o{ ingestion_jobs : "parsed_by"

  users ||--o{ recommendation_runs : "requests"
  financial_calculation_runs ||--o{ recommendation_runs : "informs"
  recommendation_runs ||--o{ recommendation_hard_filter_results : "filters"
  insurance_products ||--o{ recommendation_hard_filter_results : "evaluated"
  recommendation_hard_filter_results ||--o{ recommendation_candidates : "eligible_only_fk"
  recommendation_runs ||--o{ recommendation_audit_findings : "audited_by"

  users ||--o| advisors : "may_be"
  advisors ||--o{ advisor_availability_slots : "publishes_non_overlapping"
  advisor_availability_slots ||--o| appointments : "booked_once_active"
  users ||--o{ appointments : "books_as_customer"
  advisors ||--o{ appointments : "serves"
  appointments ||--o{ appointment_events : "logs"
  appointments ||--o{ advisor_follow_ups : "produces"
  users ||--o{ feedback_items : "submits"

  users ||--o| notification_preferences : "configures"
  users ||--o{ notifications : "receives"
  outbox_events ||--o{ webhook_deliveries : "dispatches"
  model_registry_entries ||--o{ model_evaluation_runs : "evaluated_by"
  users ||--o{ ai_conversations : "initiates"
  policy_documents ||--o{ ai_conversations : "scopes_policylens"
  ai_conversations ||--o{ ai_messages : "contains"
  ai_conversations ||--o{ ai_checkpoints : "persists_langgraph"
  ai_conversations ||--o{ ai_tool_execution_records : "traces"
```

## Key Foreign-Key & Trigger Invariants Illustrated Above

- **Eligible-Only Candidate Compound FK:** `recommendation_candidates(recommendation_run_id, product_id)` references `recommendation_hard_filter_results(recommendation_run_id, product_id)` AND `trg_enforce_eligible_candidate` blocks any insert/update where `eligible <> true` or `suitable <> true`.
- **Active Slot Single-Winner Constraint:** Partial unique index `ux_active_slot_booking` + `FOR UPDATE` row lock inside `book_advisor_slot(...)` guarantee at most one active booking per `advisor_availability_slots` row.
- **Unlinked Governance Tables:** `eligibility_rules`, `audit_logs`, and `global_platform_config` operate as platform-wide rule/WORM/safety ledgers rather than per-customer foreign keys.
