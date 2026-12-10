# NaviSuRe Master Product Requirements

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **ZENITH 2K26** · **BFSI-02:** Intelligent Life Insurance Needs Finder & Digital Advisory Platform.

Help people understand life-insurance protection needs, evaluate policy information, explore suitable options, and connect with human advisors.

## Discovery
Collect age/DOB, occupation/employment, income, expenses, savings/assets/investments, loans/liabilities/EMIs, dependents and relationships, children’s education and long-term goals, current cover, premium commitments, preferred duration, retirement age, premium budget, eligibility and preferences. Provide conversational onboarding, validation, draft persistence, progress, review/correction, missing-data prompts and consent.

## Financial needs
Deterministic, versioned HLV and Needs Approach calculations; liabilities, future obligations, eligible assets and existing cover without double counting; required cover and protection gap; affordability and coverage/tenure scenarios; explicit assumptions, missing data, uncertainty and provenance. Stress scenarios are hypothetical, not forecasts. Do not conflate life cover with health/job-loss coverage or promise crisis-proof affordability.

## Recommendations
Eligibility/suitability hard filters before ranking; explain recommendations, exclusions, limitations, evidence, uncertainty and reasons for non-recommendation; no-match/insufficient-information states; customer challenge/review. ML ranking cannot decide suitability alone.

## Signature features
FutureShield: hypothetical financial shock, coverage, tenure, affordability and family shortfall simulator. PolicyLens: independent policy-document extraction, benefits/conditions/exclusions, comparison, evidence verification, conflict detection and human-review flags.

## Experiences
Customer education, onboarding, needs, recommendations, comparison, dashboard, privacy/consent and advisor access. Advisor profile, specialization, availability, slots, booking, reschedule/cancel, history and follow-up. Admin: customer/advisor/product management, verification, ingestion, appointments, feedback, monitoring, audit, model health, analytics, freshness and RBAC.

## Communications and voice
Consent-based email/in-app/WhatsApp where supported and approved/SMS fallback; quiet hours, frequency caps and opt-out. Voice AI is mandatory architecturally; verify provider, inbound/outbound scope, consent, human handoff and applicable requirements before activation.

## Languages and demo data
Plan English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi and Gujarati with language-parity testing. Demo fixtures: 14 fictional products, 200 synthetic profiles, 15 synthetic advisors; label all as synthetic and never claim real market data.

## Quality
Security, privacy, WCAG 2.2 AA target, responsive UX, explainability, auditability, observability, reliability and testability. Trace stable IDs such as FIN-*, POL-*, ADV-*, VOICE-*, SEC-*, UI-*, OPS-*.
