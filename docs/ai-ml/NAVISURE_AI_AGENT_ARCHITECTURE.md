# NaviSuRe AI Agent Architecture

A central **Supervisor Agent** routes intent, checks context/permissions, asks clarification, invokes typed tools, synthesizes grounded results and records traces. Customers see one coherent advisor.

## Six specialists
1. Financial Discovery Agent.
2. Life Cover & Affordability Agent.
3. Insurance Discovery Agent.
4. Independent Policy Auditor.
5. Customer Understanding & Advisory Agent.
6. Appointment & Follow-up Agent.

Tool contracts include collect_financial_profile, validate_customer_inputs, identify_missing_information, calculate_hlv, calculate_needs_approach, calculate_protection_gap, run_stress_scenario, search_insurance_catalog, filter_eligibility, match_products, rank_products, retrieve_policy_evidence, verify_policy_claim, check_exclusions, audit_recommendation, explain_calculation, explain_recommendation, check_customer_understanding, find_advisor_slots, book_appointment, reschedule_appointment, dispatch_followup.

Tools require schemas, authorization, validation, bounded execution, idempotency for mutations and audit metadata. LLMs do not perform authoritative arithmetic. Suitability rules are deterministic; ranking is subordinate to hard filters/evidence. No evidence means state unknown. Use prompt-injection defenses, least privilege, checkpoints and human review for unresolved uncertainty.
