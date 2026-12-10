# NaviSuRe AI Agent Architecture

## Supervisor
A central LangGraph Supervisor receives user intent, checks context and permissions, routes to specialists, requests clarification, invokes typed tools, synthesizes grounded results, and records trace metadata. The customer sees one coherent advisor.

## Six specialists
1. Financial Discovery Agent — collect and validate profile information; identify missing inputs.
2. Life Cover & Affordability Agent — call deterministic financial tools and explain outputs.
3. Insurance Discovery Agent — retrieve catalog candidates and apply supported filters.
4. Independent Policy Auditor — inspect source evidence, exclusions, conflicts, and unsupported claims.
5. Customer Understanding & Advisory Agent — explain in accessible language, check comprehension, and surface uncertainty.
6. Appointment & Follow-up Agent — discover advisor slots and coordinate approved bookings/follow-ups.

## Tool contracts
Examples: collect_financial_profile, validate_customer_inputs, identify_missing_information, calculate_hlv, calculate_needs_approach, calculate_protection_gap, run_stress_scenario, search_insurance_catalog, filter_eligibility, match_products, rank_products, retrieve_policy_evidence, verify_policy_claim, check_exclusions, audit_recommendation, explain_calculation, explain_recommendation, check_customer_understanding, find_advisor_slots, book_appointment, reschedule_appointment, dispatch_followup.

Tools require schemas, authorization, validation, bounded execution, idempotency where mutating, audit metadata, and safe error states.

## Guardrails
- LLMs do not perform authoritative financial arithmetic.
- Eligibility/suitability hard rules are deterministic and auditable.
- Ranking is subordinate to hard filters and evidence quality.
- No evidence means say unknown/unsupported; never invent policy terms.
- Human review for unresolved conflicts or high-impact uncertainty.
- Prompt-injection defenses and least-privilege tool permissions.
- Persist checkpoints and trace model/prompt/tool versions with privacy minimization.
