# LangGraph Agent Orchestration (`agents/`)

Supervisor-led conversational advisor orchestrating 6 specialized, bounded domain tools (`agents/supervisor/graph.py`, `agents/specialists.py`):

1. `financial_discovery` -> `identify_missing_information` (`26` tri-state customer fields)
2. `life_cover_affordability` -> `calculate_protection_gap` (Python `Decimal` financial engine only)
3. `insurance_discovery` -> `filter_eligibility_and_rank` (hard rules before ML ranking)
4. `policy_auditor` -> `verify_policy_claim` (PolicyLens scope isolated)
5. `customer_advisory` -> `explain_customer_guidance` (DPDP consent & transparent uncertainty)
6. `appointment_followup` -> `find_verified_advisor_slots` (verified human advisors only)

Benchmarked at **`1.0` (`6/6`) routing accuracy** with `injection_blocked: true` (`ml/evaluation/reports/specialists_eval_report.json`).
