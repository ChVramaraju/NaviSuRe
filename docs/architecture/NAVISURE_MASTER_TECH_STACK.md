# NaviSuRe Master Technology Stack

Versions and provider capabilities must be verified before lockfiles/deployment.

- **Frontend:** Next.js App Router, React 19, TypeScript 5, Tailwind CSS v4, shadcn/ui, Radix, Lucide, Motion, GSAP, Three.js, React Three Fiber, Drei, TanStack Query, Zustand, React Hook Form, Zod, Recharts, next-intl, Web Audio, WebSockets/SSE, Supabase SSR/Auth.
- **Backend:** Python 3.13, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2.x Async, Alembic, HTTPX, JWT/JWKS. Modular monolith initially; separate workers for heavy ML/background jobs.
- **Data/auth:** Supabase PostgreSQL/Auth/Storage, pgvector, RLS, Redis, ARQ. Email/password, email OTP, Google OAuth, mobile OTP; WhatsApp OTP only after provider/support/consent verification.
- **AI:** Gemini API/function calling, LangGraph, LangChain Core, Pydantic structured outputs, PostgreSQL checkpointer, pgvector RAG. LLMs orchestrate/explain; deterministic Python owns financial arithmetic.
- **Required models:** sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2; BAAI/bge-reranker-base; facebook/bart-large-mnli; google/flan-t5-base; microsoft/layoutlmv3-base; ai4bharat/IndicBERTv2-MLM-only. Verify cards, licenses, revisions and suitability. Use PyTorch, Transformers, Sentence Transformers, Datasets, Accelerate, scikit-learn, SciPy, NumPy, Pandas, ONNX/Runtime and HF Hub as justified.
- **Documents:** PyMuPDF, pdfplumber, Camelot, python-docx, Tesseract, PaddleOCR, LayoutLMv3, pgvector.
- **Integrations:** official insurer APIs/partner feeds and permitted sources; Olostep for permitted discovery/freshness, not policy truth absent evidence; Crustdata for firmographic enrichment only; Playwright for permitted automation/testing; n8n Cloud, ARQ/Redis, Resend, Twilio candidate subject to India/provider verification, Google Calendar API.
- **Quality/ops:** Sentry, privacy-scrubbed PostHog, Pytest, Vitest, RTL, Playwright, k6, ESLint, Ruff, mypy, Gitleaks, dependency scanning, OWASP-aligned controls, WCAG 2.2 AA target.
- **Deployment targets:** Vercel, managed API/worker containers, Supabase, managed Redis, cloud GPU as needed, n8n Cloud, GitHub Actions and Docker.
