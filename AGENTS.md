# AGENTS.md — NaviSuRe Engineering Constitution

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Competition:** ZENITH 2K26 · **Problem Statement:** BFSI-02 — Intelligent Life Insurance Needs Finder & Digital Advisory Platform.

This file defines persistent engineering, product, architecture, security, and Git governance rules for every agent and contributor working in `NaviSuRe`.

---

## 1. Authoritative Specifications & Conflict Resolution
- Read `NAVISURE_MASTER_FOUNDATION_SPEC.md` and the relevant documents in `docs/` (`docs/product/`, `docs/architecture/`, `docs/database/`, `docs/ai-ml/`, `docs/design/`) before implementing any task.
- If two documents conflict, **do not silently choose one**. Surface the discrepancy and record an approved Architecture Decision Record in `docs/architecture/adr/`.
- Explicit user-approved decisions (such as approved visual palette tokens in `ADR-001` and stage mappings in `ADR-002`) supersede provisional wording in earlier documents.

---

## 2. Non-Negotiable Product & Domain Principles
1. **Complete scope integrity:** Every approved product feature must have an appropriate screen, component, navigation path, state model, service contract, and test evidence. Never silently remove, ignore, or replace approved features with superficial placeholders.
2. **Deterministic financial engine:** The deterministic, versioned Python engine (`apps/api`) owns all Human Life Value (HLV), Needs Approach, protection-gap, affordability, and FutureShield sensitivity calculations. LLMs may gather inputs and explain outputs, but **must never** perform authoritative financial arithmetic or silently alter financial values.
3. **Avoid financial misstatements:** Never double count obligations/assets/cover, never treat all assets as liquid, never conflate life insurance with health or job-loss coverage, never promise crisis-proof premium affordability, and always label FutureShield as hypothetical sensitivity analysis rather than a guaranteed forecast.
4. **Eligibility & suitability before ML ranking:** Auditable deterministic eligibility and suitability hard filters must run before product ranking. ML models must never independently decide whether a product is suitable.
5. **Evidence-grounded PolicyLens:** Distinguish verbatim policy wording from AI-generated explanation. Every claim must carry provenance (publisher, source URL, version, effective date where known, retrieval timestamp, checksum, page/section, parser/OCR version, extraction confidence, review status). If evidence cannot establish a claim, explicitly state `Unknown` / `Requires Human Review`.
6. **Unified conversational AI & gated Voice AI:** Customers interact with one coherent Supervisor-led AI advisor (never six disconnected bots). Voice AI calling is architecturally mandatory, must enforce consent and human handoff, and must **never** claim to be operational unless provider capability, permissions, and applicable Indian requirements are verified.
7. **Honesty & synthetic fixture labeling:** Never fabricate insurer partnerships, product availability, customer testimonials, model metrics, or regulatory approvals. Clearly label all synthetic demonstration data (14 fictional insurance products, 200 synthetic customer profiles, 15 synthetic advisors with bookable slots) and all mocked adapters until live integration is verified.
8. **Privacy, consent, authorization & booking integrity:** PostgreSQL is the system of record with Row-Level Security (RLS). Never trust client-supplied identity or role. Database transactions and constraints own appointment booking and double-booking prevention; n8n/ARQ handle downstream automation via transactional outbox, signed webhooks, and idempotency.

---

## 3. Repository & GitHub Governance
- **Approved branches (exactly 5 working branches + `main`):**
  - `main`: verified release branch only.
  - `develop`: integration branch (all workstreams integrate via pull requests into `develop`).
  - `ramaraju-backend`: FastAPI backend, financial engine, auth/API security, remaining LLM/backend integration.
  - `sanjit-frontend-deployment`: Next.js frontend, design system, all role UIs, frontend tests, deployment integration.
  - `nikhil-database`: PostgreSQL/Supabase schema, migrations, constraints, RLS, database testing.
  - `sanju-ml-agents-automation`: 6 mandatory Hugging Face models, training/eval, LangGraph agents, document intelligence, automation.
- **Hard Git rules:**
  - Do not re-initialize Git, change `origin`, force-push, or delete/rename branches.
  - Do not directly modify or commit to `main`.
  - Do not commit or push without explicit user authorization.
  - Never commit secrets, `.env` files, private keys, or real customer data.
  - Never fabricate authorship, contribution history, or test results.

---

## 4. Monorepo & Technology Boundaries
- **Package management:** Use **pnpm** exclusively for JavaScript/TypeScript workspaces (`pnpm-workspace.yaml`: `apps/web`, `packages/*`). Never create competing `package-lock.json` or `yarn.lock` files. Python tooling uses `pyproject.toml` (Python `>=3.13`, `ruff`, `pytest`).
- **Frontend stack (`apps/web`):** Next.js App Router, React 19, TypeScript 5, Tailwind CSS v4, shadcn/ui, Radix UI, Lucide React, Three.js, `@react-three/fiber`, `@react-three/drei`, GSAP + ScrollTrigger, Motion for React, Web Audio API, Zustand, TanStack Query, React Hook Form, Zod, Recharts, `next-intl` (9 planned languages: `en`, `hi`, `te`, `ta`, `kn`, `ml`, `bn`, `mr`, `gu`), WebSockets/SSE, Supabase SSR/Auth/Storage.
- **Modular frontend structure:** Organize by `apps/web/src/app/{(public),(auth),(customer),(advisor),(admin)}`, `components/`, `features/`, `services/`, `hooks/`, `stores/`, `schemas/`, `types/`, `lib/`, `config/`, `styles/`, backed by `packages/{design-tokens,shared-types,shared-schemas,api-client,shared-config}`. Avoid monolithic components.
- **Never expose privileged server secrets** (e.g., Supabase service role key, Gemini API keys, webhook secrets) in frontend code or `NEXT_PUBLIC_*` variables.

---

## 5. Branding, Visual Identity & Accessibility
- **Permanent logo:** `NaviSuRe` wordmark and `NSR` standalone emblem retain their approved blue, purple, and gold gradients. Never recolor the logo and never place the tagline inside the permanent logo.
- **Tagline (cinematic intro only):** *"A platform that guides people towards suitable life protection and more confident decisions."*
- **Approved interface palette (see `ADR-001`):**
  - Core Light & Brand tokens: Deep Burgundy `#713B4A`, Warm Ivory `#F7F1EB`, Champagne Gold `#D8B991`, Muted Plum `#80617C`, Dusty Rose `#E9DCD5`, Warm Espresso `#463A39` (with `#FFFDFB` elevated surface, `#635453` muted text, `#8E7977` interactive border).
  - Approved Dark Mode tokens: Canvas `#171213`, Surface `#211A1C`, Card `#2A2124`, Elevated `#33282B`, Primary Text `#F7F1EB`, Muted Text `#D3C3BE`, Subtle Border `#463A39`, Interactive Border `#866F74`, Primary Fill `#9E566A` (`#FFFDFB` ink), Secondary `#80617C` (`#F7F1EB` ink), Accent `#D8B991` (`#171213` ink), Focus Ring `#E5C8A3`, and WCAG-verified status tokens (`#6EE7B7`/`#122920`, `#FCD34D`/`#2B2111`, `#FDA4AF`/`#31151B`, `#C4B5FD`/`#221C33`).
  - Always import semantic CSS/TS tokens from `@navisure/design-tokens` (`packages/design-tokens`); never hardcode unapproved hex colors or silently modify approved tokens.
- **Visual rules:** Avoid generic blue fintech templates, dominant green identities, excessive glassmorphism, and overused gradients. Support Light Mode, intentional Dark Mode (approved per `ADR-001`), and System preference with pre-paint theme initialization, OS `prefers-color-scheme` sync, and browser-verified WCAG 2.2 AA contrast.
- **Cinematic intro & references (Stage F1):** Autonomous particles only (no webcam/hand/finger tracking), ~10s autonomous phase → `NSR` → `NaviSuRe` → tagline → landing transition, with skip, `prefers-reduced-motion`, WebGL fallback, and replay guard. **Do not** implement final F1 cinematic visuals, landing-page designs, or authentication-page designs until the user-supplied reference assets have been reviewed.
- **Accessibility:** Target WCAG 2.2 AA across keyboard navigation, focus indicators, contrast, form labels, screen-reader semantics, and reduced motion.

---

## 6. Feature Traceability, Execution & Verification Protocol
- Maintain `docs/product/NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md` mapping every approved requirement ID (`PROD-*`, `FIN-*`, `POL-*`, `ADV-*`, `VOICE-*`, `SEC-*`, `UI-*`, `OPS-*`, `AI-*`, `ML-*`) across role, route, component, interaction, API/service contract, loading/empty/error/success/authorization states, acceptance criteria, automated tests, and GitHub evidence.
- **Task execution workflow:**
  1. Read relevant specifications and traceability rows.
  2. Identify affected files and dependencies.
  3. Implement only the approved scope.
  4. Run relevant checks (typecheck, lint, unit/integration/e2e/a11y tests).
  5. Inspect `git diff`.
  6. Report changed files, architectural decisions, installed dependencies, exact commands executed, actual observed test results, limitations, and mocked vs. live integration status.
- Never claim a test, build, or check passed unless you ran it after your final edit and observed all reported checks pass.
