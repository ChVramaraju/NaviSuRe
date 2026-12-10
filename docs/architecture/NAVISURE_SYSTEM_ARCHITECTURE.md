# NaviSuRe System Architecture

## Logical topology
Next.js web client → FastAPI modular backend → PostgreSQL/Supabase system of record. Deterministic Python financial engine owns HLV/Needs/protection-gap/affordability. LangGraph Supervisor coordinates specialist agents through permissioned typed tools. ML worker serves embedding/reranking/NLI/text/layout/Indic tasks. Document pipeline securely ingests authorized policy files, extracts/layout-analyzes/chunks/indexes evidence with provenance. Separate voice service owns speech/call adapters. ARQ/n8n handle downstream automation.

## Flow
Consent/profile discovery → validation/missing-data → deterministic needs calculation → eligibility/suitability filters → catalog retrieval/reranking → evidence audit → explanation/customer review → optional advisor appointment.

## Trust and reliability
Authenticate/authorize every boundary; validate inputs/outputs. Persist graph checkpoints. Use idempotent mutations, transactional outbox, bounded retries and dead-letter handling. Human review for uncertain/high-impact policy claims. No premature microservices. Record ADRs for consequential choices.
