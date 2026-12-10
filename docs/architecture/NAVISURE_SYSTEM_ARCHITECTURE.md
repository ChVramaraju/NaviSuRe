# NaviSuRe System Architecture

## Logical topology
1. Web client (Next.js) provides customer, advisor, and admin experiences.
2. FastAPI modular backend owns domain APIs, authorization, validation, and business transactions.
3. PostgreSQL/Supabase stores profiles, consent, catalog metadata, appointments, audit events, and workflow state; RLS enforces tenant/user boundaries.
4. Deterministic financial engine calculates HLV, Needs Approach, protection gap, and affordability.
5. AI orchestration layer (LangGraph Supervisor + specialists) coordinates discovery, retrieval, explanation, and appointments through permissioned tools.
6. ML worker serves embeddings, reranking, NLI, text transformation, layout understanding, and Indic-language tasks.
7. Document pipeline ingests authorized policy documents, extracts/layout-analyzes/chunks content, indexes evidence, and preserves provenance.
8. Voice service handles speech pipeline and call-provider adapters independently of core API.
9. Automation workers and n8n dispatch downstream notifications and integrations through an outbox/webhook pattern.

## Trust boundaries
Browser → API; API → database; API/agent → permissioned tools; document ingestion → parser/OCR; workers → external providers; voice service → telephony/STT/TTS. Authenticate and authorize each boundary; validate inputs and outputs.

## Core data flow
Consent and profile discovery → validation/missing-data checks → deterministic needs calculation → eligibility/suitability filters → catalog retrieval and reranking → evidence audit → explanation and customer review → optional advisor appointment.

## Reliability and safety
Persist workflow checkpoints; use idempotency for mutations; transactional outbox for external effects; bounded retries and dead-letter handling; human review for uncertain/high-impact policy claims; explicit no-match/insufficient-data states.

## Deployment topology
Deploy web, API, ML worker, and voice service independently when operationally justified. Keep the backend modular until scale and ownership require service extraction.

## Architecture decisions to record
Use ADRs for consequential choices (sync/async data access, auth boundaries, model serving, telephony, data-source policy, and deployment). Do not silently change approved decisions.
