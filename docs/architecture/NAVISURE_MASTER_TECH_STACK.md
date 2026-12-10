# NaviSuRe Master Technology Stack

This is the approved target stack. Versions and provider capabilities must be checked for compatibility before lockfiles or production deployment.

## Frontend
Next.js App Router, React 19, TypeScript 5, Tailwind CSS v4, shadcn/ui, Radix UI, Lucide React, Motion for React, GSAP/ScrollTrigger, Three.js, React Three Fiber, Drei, TanStack Query, Zustand, React Hook Form, Zod, Recharts, next-intl, Web Audio API, WebSockets/SSE, and Supabase SSR/Auth integration.

## Backend
Python 3.13, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2.x Async, Alembic, HTTPX, JWT/JWKS validation. Start as a modular monolith; isolate long-running ML/background work in workers. Avoid premature microservices.

## Data and identity
Supabase PostgreSQL, Supabase Auth, Supabase Storage, pgvector, PostgreSQL RLS, Redis, and ARQ. Authentication options include email/password, email OTP, Google OAuth, mobile OTP, and WhatsApp OTP only where provider support, approved templates, consent, and applicable requirements are verified.

## AI orchestration
Google Gemini API and function calling, LangGraph, LangChain Core, Pydantic structured outputs, PostgreSQL LangGraph checkpointer, and pgvector RAG. LLMs explain and orchestrate; deterministic Python owns authoritative financial calculations.

## Required Hugging Face models
1. sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
2. BAAI/bge-reranker-base
3. facebook/bart-large-mnli
4. google/flan-t5-base
5. microsoft/layoutlmv3-base
6. ai4bharat/IndicBERTv2-MLM-only

Verify model cards, licenses, revisions, task suitability, and deployment constraints. Use PyTorch, Transformers, Sentence Transformers, Datasets, Accelerate, scikit-learn, SciPy, NumPy, Pandas, ONNX/ONNX Runtime, and Hugging Face Hub as justified.

## Document intelligence
PyMuPDF, pdfplumber, Camelot, python-docx, Tesseract OCR, PaddleOCR, LayoutLMv3, pgvector. Preserve source/page/section provenance.

## Automation and integrations
Official insurer APIs/partner feeds and permitted official sources; Olostep for permitted discovery/extraction/freshness monitoring; Crustdata only for company/insurer firmographic enrichment; Playwright for permitted automation/testing; n8n Cloud; ARQ/Redis; Resend; Twilio as a candidate subject to India/provider verification; Google Calendar API.

## Observability, quality, security
Sentry, privacy-scrubbed PostHog, Pytest, Vitest, React Testing Library, Playwright, k6, ESLint, Ruff, mypy, Gitleaks, dependency scanning, OWASP-aligned controls, WCAG 2.2 AA target.

## Deployment target
Vercel frontend; managed API and worker containers; Supabase database/storage; managed Redis; separate cloud GPU training/inference as needed; n8n Cloud; GitHub Actions and Docker.

## Architecture guardrails
No secrets in source control. No production claim without evidence. No LLM-derived authoritative financial arithmetic. No suitability decisions by ranking models alone. Provider, license, regulatory, and data rights verification is mandatory.
