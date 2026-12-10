# NaviSuRe Testing and Acceptance

## Test layers
- Unit: financial formulas, validation, eligibility rules, parsers, agent tools, and UI logic.
- Integration: API/database/RLS, outbox, provider adapters, retrieval pipeline, and booking transactions.
- E2E: onboarding, needs analysis, recommendations, PolicyLens, appointment lifecycle, consent, and role boundaries.
- Security: authorization/RLS, injection, upload validation, webhook signatures, rate limiting, secret scanning, and dependency scanning.
- Performance: API latency, retrieval, model inference, concurrent booking, and load behavior.
- Accessibility: keyboard, screen reader semantics, contrast, reduced motion, and WCAG 2.2 AA target.
- ML: baseline comparison, held-out evaluation, calibration, error analysis, language/document slices, and regression.

## Acceptance evidence
Every requirement ID maps to code, tests, and an evidence record. Record test command, environment, commit SHA, result, and known limitations. Do not claim a test passed unless it was executed and its result captured.

## Release gates
No release without reviewed migrations, security/privacy checks, calculation review, policy evidence/provenance checks, accessibility review, critical-path E2E coverage, operational monitoring, and rollback procedure.

## Demo integrity
Synthetic fixtures must be labelled. Mocked integrations must be identified as mocked. No fabricated real-world model metrics, insurer partnerships, regulatory approvals, or production status.
