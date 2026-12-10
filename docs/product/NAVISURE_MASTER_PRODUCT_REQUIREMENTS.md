# NaviSuRe Master Product Requirements

**Product:** NaviSuRe (Navigation + Assurance)  
**Team:** SyNtRax · **Competition:** ZENITH 2K26 · **Problem:** BFSI-02

## Product purpose
Help people understand their life-insurance protection needs, evaluate policy information, explore suitable options, and connect with qualified human advisors through a transparent digital advisory experience.

## Customer discovery and profile
Collect and validate, with clear explanations and draft persistence: date of birth/age, occupation and employment, income, expenses, savings/assets/investments, loans/liabilities/EMIs, dependents and relationships, education and other long-term goals, current life cover, premium commitments, preferred policy duration, retirement age, premium budget, eligibility information, and relevant preferences. Support review, correction, missing-information prompts, and consent.

## Financial needs and recommendations
- Provide deterministic, versioned Human Life Value (HLV) and Needs Approach calculations.
- Account for liabilities, future obligations, eligible assets, and existing life cover without double-counting.
- Calculate required cover and protection gap; disclose assumptions and provenance.
- Model premium affordability and coverage/tenure scenarios.
- Provide hypothetical stress scenarios such as income reduction or expense increases. Never present these as guaranteed forecasts.
- Apply eligibility and suitability hard filters before ranking.
- Explain recommendations, exclusions, limitations, evidence, uncertainty, and reasons for non-recommendation.
- Support insufficient-information and no-match outcomes and customer challenge/review.
- Do not imply life insurance covers medical expenses or job loss; do not promise premiums remain affordable in every crisis.

## Signature capabilities
**FutureShield:** scenario simulator for financial shocks, coverage, tenure, affordability, and family-protection shortfalls.  
**PolicyLens:** independent policy-document evaluator for extraction, benefits, conditions, exclusions, comparison, evidence checks, conflict detection, and human-review flags.

## Experiences and roles
- Customer: education/FAQs, conversational onboarding, needs analysis, recommendations, comparison, dashboard, consent/privacy controls, and advisor access.
- Advisor: profile, specialization, availability, slots, bookings, rescheduling, cancellation, history, and follow-up.
- Admin/operations: customer/advisor/product management, verification, document ingestion, appointments, feedback, recommendation monitoring, audit, model health, analytics, data freshness, and RBAC.

## Communications and voice
Support consent-based email, in-app, WhatsApp where approved/supported, and SMS fallback. Enforce opt-out, quiet hours, and frequency caps. Voice AI calling is a mandatory architectural capability; provider, inbound/outbound scope, consent, human handoff, and applicable requirements must be verified before activation.

## Languages
Plan English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, and Gujarati. Require language-parity testing; do not assume equal model quality.

## Hackathon fixtures
14 fictional products, 200 synthetic customer profiles, and 15 synthetic advisors with bookable slots. Clearly label every record and screen as synthetic/demo data. Never represent these as real market data.

## Non-functional requirements
Security, privacy, accessibility (target WCAG 2.2 AA), responsive UX, explainability, auditability, observability, reliability, and testability.

## Requirement traceability
Use stable IDs: `PROD-*`, `FIN-*`, `POL-*`, `ADV-*`, `VOICE-*`, `SEC-*`, `UI-*`, `OPS-*`. Every requirement should map to implementation and acceptance evidence before release.

## Out of scope until verified
No unverified insurer integration, provider capability, regulatory approval, market premium, product availability, or production model performance may be claimed.
