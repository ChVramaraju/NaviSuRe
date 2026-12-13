# NaviSuRe — Stage F4 (`ADR-002 F4`) Insurance Discovery & Policy Intelligence Implementation Plan

**Project:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Competition:** ZENITH 2K26 · **Problem Statement:** BFSI-02  
**Parent Milestone:** `ADR-002 Stage F4` · **Sub-Stage Identifiers:** `INS-F4-A` through `INS-F4-E` *(Owner Approved Convention)*  
**Branch:** `sanjit-frontend-deployment` · **Status:** **`INS-F4-A` THROUGH `INS-F4-E` COMPLETE & VERIFIED (MOCK MODE) — AWAITING OWNER REVIEW / FREEZE BEFORE `STAGE F5`**  
**Frozen Predecessor Baseline:** `F0`, `F1`, `/login`, `/register`, Onboarding `F4-A`–`F4-D`, `F2-A`, `F2-B`, `F2-C`, and `ADR-002 F3 (F3-A..F3-E)` (`13 December 2026`)  

> **Formal Stage Naming Disambiguation (Zero Identifier Collision):**  
> - **Frozen Customer Onboarding Stages (`F4-A` through `F4-D` at `/onboarding`):** Personal Profile, Family & Dependents, Responsibilities, Existing Protection, and Confirmation (`PROD-001`, `PROD-002`). **Already APPROVED AND FROZEN — completely untouched.**  
> - **New Insurance Discovery & Policy Intelligence Milestone (`ADR-002 Stage F4`):** Uses dedicated stage identifiers **`INS-F4-A`**, **`INS-F4-B`**, **`INS-F4-C`**, **`INS-F4-D`**, and **`INS-F4-E`** covering `PROD-003`, `PROD-004`, `PROD-005`, `POL-001`, and `POL-002`.

---

## 1. Executive Overview & Frontend Completion Boundary

**ADR-002 Stage F4 (`INS-F4-A`–`INS-F4-E`)** delivers NaviSuRe's editorial insurance catalog, deterministic eligibility/suitability gate, explainable AI-assisted recommendations (including per-recommendation Q&A), multi-plan comparison, and independent PolicyLens document intelligence on top of frozen Financial Intelligence (`F3`).

### 1.1 Clear Stage F4 Frontend Completion Boundary (Mock Mode vs. Future Live Mode)

Completing **ADR-002 F4 (`INS-F4-A`..`E`)** delivers a production-grade, verified **Frontend Workspace & Contract Layer (`NEXT_PUBLIC_SERVICE_MODE=mock`)**. It must **never** be represented as live insurer integration, medical underwriting approval, policy issuance, binding quotes, or real server AI/OCR execution:

| Capability Area | Completed Inside Frontend `INS-F4-A`..`E` (`Local Preview / Mock Mode`) | Explicitly Deferred to Live Backend / ML (`Stages 4, 5, 6, F8`) |
|---|---|---|
| **Catalog & Pricing (`PROD-003`)** | Anonymous/customer browsing, 6-tier `AttributeProvenanceLevel` badges, `InsurerProfileMetadata` + 5 pending Stage 4 Indian insurer readiness slots (`HDFC Life`, `LIC`, `ICICI Pru`, `SBI Life`, `Axis Max` zero partnerships claimed), synthetic insurer filtering, desktop + mobile filter drawer sheet, URL-synced `/products?plan=<id>` dossier with `Ask NaviSuRe AI`, and 1–4 shortlisting across the 14 labelled **Synthetic Demo Products** (`syn-prod-01..14`). | Live insurer feeds, IRDAI product filings, real premium quotes, policy issuance, and payment checkout. |
| **Eligibility & AI-Assisted Recommendations (`PROD-004`)** | Client-side deterministic hard-filter pipeline on **documented rules only** (`D4`), precomputed synthetic ranking fixtures, transparent fit/factor breakdowns, multi-turn **NaviSuRe AI — Your Personal Insurance Guide** (`Text` + `AssistantVoiceOrb` Web Speech preview/capture + executable shortlist/dossier/compare actions), trade-offs, per-recommendation Q&A, `no_match` / `insufficient_information` outcomes, and `local_preview_only` challenges. | FastAPI suitability & ranking endpoints, database-persisted `recommendation_runs`, live `MiniLM`/`bge-reranker-base` inference, real LangGraph/Gemini Q&A generation, cloud STT/TTS Voice AI (`Stage 5`), and insurer medical/BMI/occupation underwriting. |
| **Plan Comparison (`PROD-005`)** | Executive summary digest, Cover vs Outlay visual bars, `Ask NaviSuRe AI About These Differences` panel, sticky desktop/tablet comparison matrix + mobile paired Plan A/B switcher across 2–4 plans highlighting differences and explicit `Unknown / Not Verified` attributes. | Server-computed live quote comparison and automated policy freshness checks (`Olostep`). |
| **PolicyLens (`POL-001`, `POL-002`)** | Client `.pdf`/`.docx` MIME & `15 MB` validation (`policyUploadMetadataSchema`), honest staged upload simulation, split-pane **Document Preview & Page Navigator** + **Policy Insights Summary** + **4-Layer Evidence Workbench**, dedicated isolated **PolicyLens AI** (`Text` + `Voice Orb` + clickable `Jump to Clause / Page`), Claim Verifier (`supported` / `contradicted` / `unknown_requires_review`), two-document comparison + AI explainer, and session human-review flags. | Private Supabase Storage signed upload, server OCR (`PyMuPDF`, `pdfplumber`, `Tesseract`/`PaddleOCR`, `LayoutLMv3`), `pgvector` chunk indexing, live `facebook/bart-large-mnli` NLI verification, and Admin human-review queues (`Stage F7`). |
| **Live Fail-Safe Behaviour** | Typed live fetchers enforcing `dataOrigin === "live_verified"` provenance schemas; live errors halt cleanly with retry + zero silent fallback to synthetic mock data. | Actual FastAPI & PostgreSQL RLS endpoints (`ramaraju-backend`, `nikhil-database`, `sanju-ml-agents-automation`). |

---

## 2. Authoritative Source Documents Inspected

- [`AGENTS.md`](../../AGENTS.md) · [`NAVISURE_MASTER_FOUNDATION_SPEC.md`](../../NAVISURE_MASTER_FOUNDATION_SPEC.md)
- [`NAVISURE_MASTER_PRODUCT_REQUIREMENTS.md`](./NAVISURE_MASTER_PRODUCT_REQUIREMENTS.md) · [`NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md`](./NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md) · [`NAVISURE_STAGE_STATUS_AND_CHECKLIST.md`](./NAVISURE_STAGE_STATUS_AND_CHECKLIST.md)
- [`ADR-001-approved-visual-palette-and-theme-strategy.md`](../architecture/adr/ADR-001-approved-visual-palette-and-theme-strategy.md) · [`ADR-002-frontend-and-master-roadmap-stage-mapping.md`](../architecture/adr/ADR-002-frontend-and-master-roadmap-stage-mapping.md)
- [`NAVISURE_MASTER_IMPLEMENTATION_ROADMAP.md`](../architecture/NAVISURE_MASTER_IMPLEMENTATION_ROADMAP.md) · [`NAVISURE_UI_UX_SPECIFICATION.md`](../design/NAVISURE_UI_UX_SPECIFICATION.md) · [`NAVISURE_FINANCIAL_ENGINE_SPEC.md`](../architecture/NAVISURE_FINANCIAL_ENGINE_SPEC.md) · [`NAVISURE_TESTING_AND_ACCEPTANCE.md`](../architecture/NAVISURE_TESTING_AND_ACCEPTANCE.md)
- [`NAVISURE_INSURANCE_DATA_GOVERNANCE.md`](../ai-ml/NAVISURE_INSURANCE_DATA_GOVERNANCE.md) · [`NAVISURE_ML_MODEL_REGISTRY.md`](../ai-ml/NAVISURE_ML_MODEL_REGISTRY.md) · [`NAVISURE_AI_AGENT_ARCHITECTURE.md`](../ai-ml/NAVISURE_AI_AGENT_ARCHITECTURE.md) · [`NAVISURE_DATABASE_DESIGN.md`](../database/NAVISURE_DATABASE_DESIGN.md)
- [`NAVISURE_F3_FINANCIAL_INTELLIGENCE_IMPLEMENTATION_PLAN.md`](./NAVISURE_F3_FINANCIAL_INTELLIGENCE_IMPLEMENTATION_PLAN.md)
- Frozen F2-A/F2-C Consent Definitions Inspected: [`apps/web/src/features/customer/model/customerSettingsSchemas.ts`](../../apps/web/src/features/customer/model/customerSettingsSchemas.ts#L84-L139) & [`apps/web/src/services/mock-data.ts`](../../apps/web/src/services/mock-data.ts#L39-L82).

---

## 3. Current Repository Implementation Assessment

| Layer | Existing Asset | Current Capability & Stage F4 Notes |
|---|---|---|
| **Shared Types** | [`packages/shared-types/src/index.ts`](../../packages/shared-types/src/index.ts#L159-L250) | `EvidenceSourceMetadata`, `InsuranceProduct`, `RecommendationRun` (`matched | no_match | insufficient_information`), `EligibilityFilterDecision`, `RecommendationCandidate`, `PolicyLensDocumentAnalysis`, `PolicyClaimVerification` exist verbatim. Stage F4 extends display/workflow models inside feature modules (`insurance-discovery`, `policylens`) without altering frozen shared packages. |
| **Shared Schemas** | [`packages/shared-schemas/src/index.ts`](../../packages/shared-schemas/src/index.ts#L44-L62) | `ALLOWED_POLICY_MIME_TYPES`, `MAX_POLICY_FILE_BYTES` (`15 MB`), and `policyUploadMetadataSchema` exist and will be reused verbatim. |
| **API Client & Mock Fixtures** | [`packages/api-client/src/index.ts`](../../packages/api-client/src/index.ts#L46-L100), [`mock-data.ts`](../../apps/web/src/services/mock-data.ts#L228-L355) | `SYNTHETIC_PRODUCTS` stays untouched (`D5`) for F2-B snapshot parity; isolated F4 overlay fixtures provide realistic age/sum-assured/tenure variance, `Unknown / Not Verified` matrix gaps, multiple recommendation outcomes (`matched`, `no_match`), per-plan Q&A fixtures, and 3 diverse PolicyLens document analyses. |
| **Frozen Customer Context** | `useOnboardingStore`, `useCustomerWorkspaceStore`, `useFinancialIntelligenceStore`, `hydrateCustomerEngineDraft` | Read-only sources for customer profile, F3 protection gap & budget, and F2-C consents. Strict isolation guarantees anonymous public browsing on `/products` and `/compare` never touches or exposes customer PII/financial stores (`D1`). |
| **Consent Contracts (Frozen)** | [`customerSettingsSchemas.ts`](../../apps/web/src/features/customer/model/customerSettingsSchemas.ts#L84-L139), [`packages/shared-types/src/index.ts`](../../packages/shared-types/src/index.ts#L27-L33) | Audited under **D2** below: existing 6 `ConsentPurpose` keys are **not** silently repurposed; F4 consent-dependent workflows remain blocked pending explicit D2 owner approval. |
| **Dashboard Entry Points** | `CustomerWorkspaceShell.tsx`, `ExploreNaviSuReGrid.tsx`, `FeaturePreviewModal.tsx` | `"Compare Plans"`, `"Find My Insurance"`, and `"PolicyLens"` await incremental wiring in `INS-F4-B`, `INS-F4-C`, and `INS-F4-D`. |

---

## 4. Product-Owner Decisions (`D1`–`D6`) & Detailed D2 Consent Mapping Audit

### Decision Summary Register

| ID | Topic | Owner Decision Status |
|---|---|---|
| **D1** | Shared Public & Customer Discovery Shell (`DiscoveryWorkspaceShell`) | **APPROVED WITH CONDITIONS** |
| **D2** | Consent Mapping for Personalized Suitability, AI Recommendations & PolicyLens | **NOT YET APPROVED — PENDING OWNER REVIEW** |
| **D3** | `Find My Insurance` Target Route (`/recommendations`) | **APPROVED** |
| **D4** | Deterministic Eligibility/Suitability & Underwriting Boundaries | **APPROVED** |
| **D5** | Isolated Synthetic Product Overlays (Preserving `mock-data.ts`) | **APPROVED** |
| **D6** | Product Detail Routing (`/products?plan=<id>` `ProductDossierSheet`) | **APPROVED** |

---

### **D1 — Public & Customer Discovery Shell (`APPROVED WITH CONDITIONS`)**
- **Conflict / Ambiguity:** `ROUTE_GROUPS.public` and Traceability Matrix mark `/products` and `/compare` as `Public / Customer`, while Customer Dashboard sidebar links directly to `"Find My Insurance"` and `"Compare Plans"`.
- **Approved Architecture & Mandatory Conditions:** Use shared `DiscoveryWorkspaceShell` supporting two strictly isolated modes:
  1. **Anonymous Public Browsing Mode (`/products`, `/compare` when unauthenticated):** Public header/return to `/` + general synthetic catalog browsing/comparison + *"Sign in or complete Needs Analysis for suitability checks"* prompt. **Never reads, renders, or exposes any customer-specific financial figures, F4 onboarding details, F3 gap runs, saved customer comparisons, or personalized eligibility verdicts.**
  2. **Authenticated Customer Discovery Mode (`/products`, `/compare`, `/recommendations`, `/policy-lens` when customer context/session is active):** Connects seamlessly to `/dashboard` sidebar & F3 context, separating **Catalog Browse**, **Authenticated Customer Discovery (`Find My Insurance` -> `/recommendations`)**, **Personalized Recommendations**, and **Saved Shortlisted Plans & Comparisons**.
- **Architectural & CX Implications:** Zero component duplication while enforcing zero cross-boundary financial data leakage in anonymous views.

---

### **D2 — Exact Existing Consent Audit & Uncovered F4 Processing Purposes (`NOT YET APPROVED`)**

Per owner instruction, we inspected exact existing F2-A/F2-C definitions in [`customerSettingsSchemas.ts`](../../apps/web/src/features/customer/model/customerSettingsSchemas.ts#L84-L139) and [`mock-data.ts`](../../apps/web/src/services/mock-data.ts#L39-L53):

1. **Exact `financial_analysis` Definition:**
   - *Title:* `"Deterministic Financial Needs Analysis"`
   - *Summary:* `"Allows running deterministic Human Life Value (HLV), Needs Approach, and protection-gap breakdowns on your confirmed inputs."`
   - *Audit Verdict:* Explicitly authorizes HLV, Needs Approach, and protection-gap math (`F3`). It **does NOT explicitly disclose** evaluating insurance products against personal age/income/gap for **suitability ranking or personalized recommendation generation (`PROD-004`)**.
2. **Exact `ai_advisory` Definition:**
   - *Title:* `"Unified Conversational AI Explanations"`
   - *Summary:* `"Allows NaviSuRe's unified advisor to summarize your deterministic needs outputs and retrieve policy evidence citations."`
   - *Audit Verdict:* Explicitly covers summarizing needs outputs and *"retrieve policy evidence citations"*. It **does NOT explicitly disclose**:
     - **A.** Customer-initiated PDF/DOCX policy document upload, storage, OCR/layout extraction, and clause chunking (`POL-001`),
     - **B.** Automated NLI claim verification verdicts & policy-vs-policy conflict checks (`POL-002`), or
     - **C.** AI-assisted explanation of why specific recommended products suit a customer, trade-off narratives, and interactive per-recommendation Q&A (`PROD-004`).

#### **Exact Proposed Consent Mapping Options for Explicit Owner Approval (`D2`):**

| Stage F4 Feature | Personal / AI Processing Involved | Current F2-A/F2-C Gap | Proposed Consent Option A *(Explicit New Granular Consents — Requires Owner Reopening Authorization)* | Proposed Consent Option B *(Keep Frozen 6-Key Schema Intact + In-Feature Explicit Consent Gate)* |
|---|---|---|---|---|
| **Catalog Browse (`/products`) & Anonymous Compare (`/compare`)** | None (public product fixtures only; zero customer profile/PII) | None — non-personalized | No optional consent required | No optional consent required |
| **Personalized Suitability & Recommendations (`/recommendations`)** | Deterministic suitability filtering + AI-assisted recommendation fit/trade-off explanations & per-plan Q&A (`PROD-004`) | `financial_analysis` covers HLV/Needs only; `ai_advisory` covers needs summary, not product suitability matching or recommendation AI Q&A | Add **`insurance_suitability_matching`** (`optional_feature`) + update **`ai_advisory`** disclosure text to cover recommendation explanations/Q&A; enforce both cleanly before personalized ranking / AI explanations | Keep frozen `ConsentPurpose` untouched; enforce **`financial_analysis` (gate)** + explicit **In-Page Suitability & Recommendation AI Explanation Disclosure Toggle** (`acknowledged` inside `/recommendations`) before personalized runs / Q&A |
| **PolicyLens Document Upload & Claim Analysis (`/policy-lens`, `/policy-lens/[id]`, `/policy-lens/compare`)** | Uploading customer PDF/DOCX (`<= 15 MB`), OCR/layout extraction, clause comparison, AI explanation, claim verification (`POL-001`, `POL-002`) | `ai_advisory` mentions retrieving citations only; does NOT disclose uploading user policy PDFs/DOCXs or automated NLI auditing | Add **`policy_document_intelligence`** (`optional_feature`) governing document upload/OCR/extraction + **`ai_advisory`** for AI claim verification & summaries | Keep frozen `ConsentPurpose` untouched; enforce **`ai_advisory` (gate)** + explicit **Document Upload & PolicyLens Evidence Processing Consent Checkbox** inside `/policy-lens` upload/verifier prior to parsing or AI claim checks |

- **Executed Owner Decision (`D2` — Option A Approved, `13 Dec 2026`):**
  - **Approved & Implemented in `INS-F4-A`:** Added **`insurance_suitability_matching`** and **`policy_document_intelligence`** as independent optional consents (`granted: false` by default, reconciled cleanly for legacy snapshots), and expanded **`ai_advisory`** wording to cover AI-assisted recommendation explanations and per-recommendation Q&A without converting any prior grant state. F2-A and F2-C regression tests passed and remain **Re-Frozen**.

---

### **D3 — `Find My Insurance` Destination (`APPROVED`)**
- Wire **Find My Insurance** (Dashboard sidebar + `widget-recommendations` card) -> **`/recommendations`** (`PROD-004`).
- Must serve as the personalized customer entry workspace presenting: customer protection profile + F3 gap context, deterministic eligibility & suitability filter status, personalized suitable plans, clear explanations of why each plan fits, trade-offs/exclusions/limitations, alternative suitable plans, interactive per-plan Q&A, direct link to full 14-plan catalog (`/products`), product details (`/products?plan=<id>`), and plan comparison (`/compare`).

### **D4 — Underwriting Boundaries (`APPROVED`)**
- Enforce **strictly documented deterministic rules** (`minEntryAge`/`maxEntryAge`, `minSumAssuredInr`/`maxSumAssuredInr`, `minTenureYears`/`maxTenureYears`, stated budget vs. indicative premium, F3 protection gap & horizon alignment, category suitability).
- Zero invented medical, BMI, occupation, lifestyle, or insurer underwriting rules.
- Every eligible recommendation explicitly discloses **`Final Eligibility Subject to Insurer Medical & Financial Underwriting`**.

### **D5 — Synthetic Product Overlays (`APPROVED`)**
- Keep [`SYNTHETIC_PRODUCTS`](../../apps/web/src/services/mock-data.ts#L228-L271) (`14` items) intact for frozen `F2-B` dashboard widgets & tests.
- Isolate enriched Stage F4 attributes, age/cover/tenure variations, and `Unknown / Not Verified` comparison fields inside `apps/web/src/features/insurance-discovery/model/syntheticCatalogOverlay.ts`, conspicuously labelled `Synthetic Demo Product`.

### **D6 — Product Detail Routing (`APPROVED`)**
- Use `/products?plan=<id>` driving an accessible URL-synced `ProductDossierSheet` (`role="dialog"`), preserving active catalog filters and scroll position across inspection and back navigation where technically feasible.

---

## 5. Expanded End-to-End Customer Journeys

### 5.1 Journey A — Discovery, Eligibility, AI-Assisted Suitability, Comparison & Continuation (`PROD-003`, `PROD-004`, `PROD-005`)

1. **Dashboard -> `/recommendations` (`Find My Insurance`):** Authenticated customer clicks `Find My Insurance` (`widget-recommendations` or sidebar) -> lands on `/recommendations`. *(Consent Check per `D2`: if required consent paused/unacknowledged, shows clear pause notice & recovery links without running personalized matching.)*
2. **Understand Customer Needs & Protection Context:** Customer inspects top hydrated Protection Profile (`Age`, `Income`, `Dependents`, `Existing Cover`, `F3 Protection Gap`, `Stated Budget`) synced read-only from frozen Onboarding F4-A..D and F3. Missing critical inputs render guided `Insufficient Information` CTA (`/onboarding` or `/needs-analysis`).
3. **Understand Deterministic Eligibility (Pre-Ranking Gate):** Reviews `EligibilityFilterAuditPanel` + Visual Pipeline Funnel explaining deterministically why unsuitable plans were excluded (`Age out of range`, `Sum assured < protection gap`, `Term < target horizon`, `Exceeds stated budget`) — zero opaque rejections.
4. **Explore Suitable Recommendations, AI Explanations, Trade-Offs & Alternatives:** Inspects ranked suitable products with **Recommendation Factors**, **Why This May Suit You** *(distinctly tagged `AI Explanation — Synthetic Preview`)*, **Trade-Offs & Exclusions**, **Underwriting Boundary Notice**, **Alternative Suitable Plans**, and interactive **Ask a Question About This Recommendation** contextual Q&A drawer (or submits a **Challenge Decision** receipt).
5. **Inspect Complete Catalog & Product Details (`/products` & `/products?plan=<id>`):** Navigates via *"Browse Complete Insurance Catalog"* to explore all 14 synthetic plans with search/filters; opens URL-synced `ProductDossierSheet` preserving filters & scroll state.
6. **Compare Shortlisted Plans (`/compare`):** Adds `2–4` suitable/interesting plans to the session shortlist and opens `/compare` (also directly reachable from `/dashboard` `Compare Plans`) to contrast terms, premiums, benefits, exclusions, and `Unknown / Not Verified` gaps side-by-side (`Highlight Differences Only` + mobile paired Plan A/B switcher).
7. **Save Shortlist & Continue to Appropriate Next Step:** Customer preserves shortlisted plans in session shortlist drawer and chooses the natural continuation:
   - Inspect/verify a policy document in **PolicyLens (`/policy-lens`)**,
   - Refine protection gap or budget stress in **Needs Analysis (`/needs-analysis`)** / **FutureShield (`/future-shield`)**,
   - Save shortlist notes for future advisor discussion (**Stage F6 Placeholder Notice** — zero fake booking), or
   - Return cleanly to **Customer Dashboard (`/dashboard`)**.

### 5.2 Journey B — PolicyLens Document Intelligence & Human-Review Journey (`POL-001`, `POL-002`)

1. **Dashboard -> `/policy-lens` (`PolicyLens`):** Customer clicks `PolicyLens` (`widget-policylens` or sidebar) -> lands on PolicyLens hub *(Consent Check per `D2`: AI extraction/claim analysis gated on approved PolicyLens/AI consent; static inspection disclosure honored)*.
2. **Document Selection or Validated Upload:** Selects from 3 curated synthetic policy fixtures (`synthetic-sample-term-policy.pdf`, `synthetic-employer-group-certificate.pdf` low-confidence/portability sample, `synthetic-rop-hybrid-brochure.docx`, plus reproducible failure sample) OR drops a local `.pdf`/`.docx` validated strictly via `policyUploadMetadataSchema` (`<= 15 MB`).
3. **Honest Pipeline Progress (`Local Preview Simulation`):** Observes honest staged progression (`Queued -> Extracting -> Layout Analyzing -> Completed | Requires Human Review | Failed`) with retry support on errors.
4. **Split-Pane Evidence-Backed Analysis (`/policy-lens/[id]`):** Browses structured sections (`benefits`, `conditions`, `exclusions`, `waiting_period`) and verifies claims across **4 strictly separated layers**:
   - **Verbatim Policy Evidence** (quoted clause, page, section, checksum, parser version)
   - **AI-Generated Explanation** (explicit non-contractual summary badge)
   - **Inferences, Observations & Conflicts Alert**
   - **Missing / Unsupported (`Unknown / Requires Human Review`)**
5. **Human-Review Flagging & Policy-vs-Policy Comparison (`/policy-lens/compare`):** Flags ambiguous or `Unknown` findings (e.g., job-loss exclusions, missing claim settlement SLA, OCR confidence `< 0.75`) receiving a session tracking receipt, or opens `/policy-lens/compare` to compare two documents before returning cleanly to `/recommendations`, `/compare`, or `/dashboard`.

---

## 6. AI-Assisted Recommendation Product Specification (`PROD-004`)

Explainable, personalized AI-assisted recommendations are a **central Stage F4 capability**, cleanly architected across **4 strictly separated reasoning layers** (never one black-box LLM prompt, and never claiming real ML inference in Mock Mode):

| Layer | Role in `/recommendations` | Source / Ownership | UI Disclosure & Badge Rule |
|---|---|---|---|
| **1. Customer Needs & Context Input** | Reads confirmed age, dependents, income, expenses, loans, existing cover (`Unknown != ₹0`), horizon, budget, and F3 gap. | Read-only F4-A..D + F2-C + F3 stores (`hydrateDiscoveryContext`). | Shows exact hydrated snapshot & origin (`Session Profile` vs `Synthetic Demo Baseline`). |
| **2. Deterministic Hard Filters** | Evaluates `age`, `sumAssured`, `tenure`, `budget`, `category` fit **before any ranking**; generates `EligibilityFilterAuditPanel` + pass/fail rules (`matched` / `no_match` / `insufficient_information`). | Deterministic rule evaluator (`INS-F4-A`, backend Python Stage 4/6 later). | Solid burgundy/emerald/rose audit badges: **`Deterministic Eligibility Rule (Hard Filter)`**. |
| **3. Approved Ranking & Factor Weights** | Orders strictly eligible & suitable candidates using transparent documented factor scores (e.g., Gap Coverage Alignment, Budget Fit, Horizon Match) — **never overrides hard filters**. | Mock fixture / deterministic ranking template (`MiniLM` + `bge-reranker-base` deferred to Stage 5–6). | Muted plum factor bars: **`Transparent Fit Factors (Mock Ranking / ML Ranker Pending Stage 5–6)`**. |
| **4. AI-Assisted Explanations & Per-Plan Q&A** | Synthesizes plain-language **"Why This May Suit You"**, **Trade-Offs**, **Alternative Plans Context**, and **Customer Questions About Individual Recommendations** (`Ask About This Plan` panel answering questions over that product's evidence, filter audit, and exclusions, returning `Unknown` if unverified). | Isolated mock Q&A & explanation template adapter in `INS-F4-A/C`; connects to LangGraph **Insurance Discovery Agent** + **Customer Advisory Agent** in Stage 5/7 (`F5`). | Explicit Champagne Gold / Plum chip: **`AI Explanation (Local Preview Mock — Live Advisor Agent Pending Stage 5/7)`**. |

---

## 7. Expanded Visual Design Blueprint Across All 5 Major Experiences

All five experiences inherit `ADR-001` Light (`#713B4A`, `#F7F1EB`, `#D8B991`, `#80617C`, `#E9DCD5`, `#463A39`) and Dark (`#171213`, `#211A1C`, `#2A2124`, `#33282B`, `#9E566A`, `#D8B991`, `#D3C3BE`) palettes, `Newsreader` display serif + `Manrope` body, restrained `Motion` transitions respecting `prefers-reduced-motion`, existing `WorkspaceAmbientParticlesCanvas`, and **zero duplicated particle engines**.

### 7.1 Insurance Discovery (`/products` · `PROD-003`)
- **Page Hierarchy:** Editorial Masthead ([explore-find-insurance.jpg](file:///c:/Users/Cheku/Projects/NaviSuRe/apps/web/public/branding/dashboard/explore-find-insurance.jpg) + `Synthetic Demo Product` badge + Public/Customer mode indicator) -> Category Tab Strip & Search -> Sticky Filter Rail (`260px` desktop) + 2-Column Editorial Dossier Cards -> Pinned Bottom Shortlist Dock (`1–4` selected plans).
- **Primary / Secondary Actions:** Primary = *Inspect Plan Dossier (`?plan=<id>`)*, *Add/Remove Compare*; Secondary = *Reset Filters*, *Personalize in Recommendations (`/recommendations`)*, *Return to Dashboard / Landing*.
- **Interaction Patterns:** Instant facet filtering (`category`, `maxEntryAge` compatibility, `minMaxCover`, `tenure`, keyword search); removeable active filter chips; live plan counter (`aria-live="polite"`).
- **Desktop (`1440×900`) vs. Mobile (`390×844`):** Desktop shows 2-column dossier grid beside sticky left Filter Rail; Mobile collapses filters into a `Filter Catalog (N)` drawer above full-width stacked dossiers and sticky bottom `Compare (N)` bar. *(Tablet `768×1024`: 2-column grid with top collapsible filter bar).*
- **Light & Dark Behaviour:** Light = `#FFFDFB` elevated dossier cards on subtle `#F7F1EB` sweep with `#8E7977` hairline borders; Dark = `#2A2124` cards over `#171213`/`#211A1C` surface with `#D8B991` gold cover highlights and `brightness-90 contrast-105` masthead glaze.
- **UI States:**
  - *Loading:* 6 skeleton dossier cards (`aria-busy="true"`).
  - *Empty:* Warm guided card (*"No synthetic plans match current filters"*) + `Reset Filters` button.
  - *Error / Unavailable:* Explicit `ApiClientError` alert with retry button; zero silent fallback to mock catalog when `live` fails.
  - *Success:* Rendered catalog grid + synced shortlist dock (`0` anonymous leakage of customer PII per `D1`).
- **Accessibility:** Landmarks `<nav>`, `<aside aria-label="Catalog filters">`, `<main>`, `aria-pressed` filter toggles, focus indicators `var(--nsr-focus-ring)`.

### 7.2 Product Details (`ProductDossierSheet` at `/products?plan=<id>` · `PROD-003`)
- **Page Hierarchy:** Sticky Header (Insurer, Plan Name, Category Pill, `Synthetic Demo Product` + Close `×`) -> Quick Eligibility Fit Check *(only shown in Authenticated Customer Mode per `D1`)* -> Key Numeric Specs Strip (`Sum Assured`, `Tenure`, `Entry Age`, `Indicative Annual Premium`) -> Two-Column Benefits vs. Major Exclusions & Limitations -> Underwriting Disclaimer Notice -> Evidence Provenance Accordion (`publisher`, `checksum`, `version`, `reviewStatus`) -> Sticky Footer Actions.
- **Primary / Secondary Actions:** Primary = *Add/Remove from Compare*, *Check Full Fit in Recommendations (`/recommendations`)*; Secondary = *Close (`Escape`)*.
- **Interaction Patterns:** Opens smoothly on card click updating URL cleanly to `/products?plan=<id>`; preserves catalog filter selections and scroll offset behind sheet; restores focus to trigger card on close.
- **Desktop vs. Mobile:** Desktop renders `680px` right slide-over drawer (`role="dialog"`, `aria-modal="true"`); Mobile renders full-viewport sheet with pinned top close bar & bottom CTA.
- **Light & Dark Behaviour:** Exclusions callout uses `#FFF1F2`/`#9F1239` (Light) and `#31151B`/`#FDA4AF` (Dark); metadata accordion uses `#E9DCD5/45` vs `#33282B`.
- **States:** Invalid `?plan=missing` shows safe inline empty alert *"Requested synthetic product not found"*; live detail error shows retry notice.
- **Accessibility:** Strict dialog focus trap, `Escape` dismissal, `aria-labelledby`, semantic lists (`<ul>`).

### 7.3 Eligibility & Recommendations (`/recommendations` · `PROD-004`)
- **Page Hierarchy:** Protection Context Banner (`Age`, `Gap`, `Budget`, Consent Status) -> **Auditable Hard-Filter Funnel Bar** (`14 Evaluated -> Eligible -> Suitable -> Filtered Out`) -> Ranked Suitable Candidate Cards (**Factors**, **AI Fit Summary [Mock Preview]**, **Trade-Offs**, **Exclusions**, **Underwriting Notice**, **Ask About This Plan Q&A**) -> Alternative Suitable Plans Strip -> Filtered-Out & Non-Recommended Audit Ledger + Customer Challenge Log.
- **Primary / Secondary Actions:** Primary = *Compare Top Suitable Plans (`/compare`)*, *Ask Question About Plan*, *Inspect Full Plan Dossier*; Secondary = *Challenge / Question Decision*, *Browse Full Catalog (`/products`)*, *Update Profile (`/onboarding`)*, *Adjust Needs (`/needs-analysis`)*.
- **Interaction Patterns:** Interactive per-plan contextual Q&A drawer inside candidate cards (preset questions + custom question validator distinguishing `Deterministic Fact` vs `AI Template Explanation [Mock]` vs `Unknown`); Challenge modal logs structured dispute with tracking receipt.
- **Desktop vs. Mobile:** Desktop pairs 2-column interior content per Candidate Card (`Fit & AI Explanation` | `Trade-Offs, Exclusions & Q&A`) beneath horizontal 4-stage Funnel Strip; Mobile stacks Funnel into collapsible audit summary above clean 1-column cards.
- **Light & Dark Behaviour:** Pass badges `#ECFDF5`/`#166534` vs `#122920`/`#6EE7B7`; Filtered-out reasons `#FFF1F2`/`#9F1239` vs `#31151B`/`#FDA4AF`; AI-explanation label clearly outlined in Muted Plum `#80617C` & Gold `#D8B991` (never blended with deterministic badges).
- **States:**
  - *Loading:* Funnel + candidate skeleton placeholders (`aria-busy="true"`).
  - *Insufficient Information / Consent Paused:* Guided card listing exact missing inputs or paused consent (`D2`) with 1-click links to `/onboarding`, `/needs-analysis`, `/settings/privacy`.
  - *No Match:* Explicit `"No Suitable Plan Matched"` card naming exact disqualifying rule + safe constraint adjustments.
  - *Error / Unavailable:* Adapter failure alert retaining challenge form inputs; zero silent mock fallback.
  - *Success:* Deterministic filter audit + ranked candidates + Q&A + challenge receipt (`rec-chg-*`).
- **Accessibility:** Semantic funnel step statuses, `aria-live="polite"` Q&A replies, accessible `ChallengeReviewModal` validation (`role="alert"`).

### 7.4 Plan Comparison (`/compare` · `PROD-005`)
- **Page Hierarchy:** Masthead (`Compare Insurance Plans`) + `Highlight Differences Only` toggle + Plan Slot Picker (`2–4` slots) -> Sticky Product Header Row -> 5 Thematic Comparison Groups (`Eligibility & Limits`, `Coverage & Indicative Cost`, `Benefits & Riders`, `Exclusions & Conditions`, `Evidence & Verification Gaps`).
- **Primary / Secondary Actions:** Primary = *Select/Swap Plans*, *Highlight Differences Only*, *Run Suitability Check (`/recommendations`)*; Secondary = *Clear Shortlist*, *Browse All Plans (`/products`)*, *Inspect Wordings in PolicyLens (`/policy-lens`)*.
- **Desktop (`1440×900`) & Tablet (`768×1024`):** Sticky product headers with semantic `<table aria-label="Side-by-side plan comparison">`; identical cells subtly de-emphasized when `Highlight Differences Only` is active.
- **Mobile (`390×844`):** **Zero horizontal wide-table crowding:** Sticky **Plan A** vs **Plan B** native `<select>` dropdown pair at top lets customers compare any pair across their 2–4 shortlisted plans in clean 2-column vertical cards underneath.
- **Light & Dark Behaviour:** Explicit **`Unknown / Not Verified`** pill (`#FEFCE8`/`#854D0E` Light; `#2B2111`/`#FCD34D` Dark) whenever an attribute is absent — zero blank cells or zero-coercion. *(Anonymous Public Mode hides customer-specific suitability row cleanly per `D1`).*
- **States:**
  - *Loading:* Matrix column skeletons.
  - *Empty (`< 2` plans):* Guided prompt (`Select at least 2 plans`) + 1-click `"Load Top 2 Synthetic Plans"` helper.
  - *Error / Unavailable:* Missing plan ID alert or API failure retry card.
  - *Success:* Live reactive difference-highlighting matrix / paired cards.
- **Accessibility:** Valid `<th scope="col">` / `<th scope="row">`, accessible `Highlight Differences` switch (`role="switch"` / `aria-pressed`), mobile `<label>` bindings for Plan A & Plan B selects.

### 7.5 PolicyLens (`/policy-lens`, `/policy-lens/[id]`, `/policy-lens/compare` · `POL-001`, `POL-002`)
- **Page Hierarchy:**
  - `/policy-lens`: Masthead ([explore-policylens.jpg](file:///c:/Users/Cheku/Projects/NaviSuRe/apps/web/public/branding/dashboard/explore-policylens.jpg)) -> PDF/DOCX Dropzone (`<= 15 MB`) & Sample Policy Cards -> Ingestion Queue Tracker -> Analyzed Policies History & Compare Launcher.
  - `/policy-lens/[id]`: Metadata Strip (`filename`, `extractionStatus`, `Local Preview Simulation` pill) -> **Split-Pane Evidence Workbench** (`Left 45%: Clause Navigator & Verbatim Policy Excerpts` | `Right 55%: 4-Layer Trust Inspector, Claim Verifier, Conflict Alerts & Human Review Flag`).
  - `/policy-lens/compare`: 2-Policy Selector -> Side-by-Side Clause Divergence, Waiting Period & Exclusion Audit Table.
- **Primary / Secondary Actions:** Primary = *Load Sample / Upload Policy PDF or DOCX*, *Verify Claim / Ask Policy Question*, *Flag for Human Review*, *Compare Policies (`/policy-lens/compare`)*; Secondary = *Inspect Full Source Metadata Drawer*, *Retry Extraction*, *Explore Replacement Term Plans (`/recommendations`)*.
- **Desktop (`1440×900`) & Tablet (`768×1024`):** Split-pane workbench highlights & auto-scrolls the matching Verbatim Quote card (`ring-2 ring-[var(--nsr-accent)]`) when a user clicks a Claim Verification citation.
- **Mobile (`390×844`):** Clean accessible tabs (`Extracted Clauses` | `Claim Verifier` | `Conflicts & Review`) prevent endless scrolling and keep quotes legible.
- **Light & Dark Behaviour — 4-Tier Visual Separation:**
  1. **Verbatim Policy Evidence:** Deep Burgundy/Gold left accent quote frame (`border-l-4 border-[var(--nsr-primary)]`), monospace Page/Clause & SHA checksum chip.
  2. **AI Plain-Language Explanation:** Distinct neutral surface with explicit *"AI Explanation — Verify Against Contractual Wording"* chip.
  3. **Observations & Conflicts Alert:** Warm Rose/Amber banner calling out conflicting/ambiguous provisions (`conflictsDetected`).
  4. **Missing / Unsupported:** Highlighted **`Unknown / Requires Human Review`** badge + `Flag for Human Review` action whenever confidence `< 0.75` or evidence lacks proof.
- **States:**
  - *Loading:* Real-time job tracker (`queued -> extracting -> layout_analyzing`).
  - *Empty:* Guided sample selector + dropzone instructions (`PDF/DOCX, <= 15 MB`); empty claim area with starter verification questions.
  - *Error / Unavailable:* Client rejection for unsupported MIME/oversize (`policyUploadMetadataSchema`), reproducible `"Simulate Extraction Failed"` retry state, and PolicyLens consent pause gate (`D2`).
  - *Success:* Verified citations (`supported` / `contradicted` / `unknown_requires_review`) + `pl-rev-*` human review receipt.
- **Accessibility:** Keyboard-triggerable file input (`aria-describedby` limits), mobile `role="tablist"`/`role="tab"`, `aria-live="polite"` claim results, strict color contrast >= 4.5:1 across all 4 evidence tiers.

---

## 8. Strengthened Dashboard-First Integration Matrix (Zero Deferred Wiring)

No F4 feature may exist as an unlinked URL. Every user-facing stage immediately updates [`CustomerWorkspaceShell.tsx`](../../apps/web/src/features/customer/components/CustomerWorkspaceShell.tsx), [`ExploreNaviSuReGrid.tsx`](../../apps/web/src/features/customer/components/widgets/ExploreNaviSuReGrid.tsx), and [`FeaturePreviewModal.tsx`](../../apps/web/src/features/customer/components/FeaturePreviewModal.tsx) inside that same stage:

| `/dashboard` Entry Point | Mandatory Stage | Navigation Wire Change | Return & Cross-Navigation | Customer Context & Consent Sync | Reload (`F5`) & Frozen Protection |
|---|---|---|---|---|---|
| **Sidebar (`Explore NaviSuRe`): `Compare Plans`** | **`INS-F4-B`** *(Immediate)* | `<Link href="/compare">` (removes `F4` Upcoming badge) | `<- Back to Dashboard`, Browser Back, links to `/products` & `/recommendations` | Shares session `shortlistedProductIds` (`1–4` plans); anonymous-safe fallback if logged out (`D1`) | Reloading `/compare` preserves clean selector & quick-load helper; F2-B layout unchanged |
| **Sidebar & Explore Card (`widget-recommendations`): `Find My Insurance`** | **`INS-F4-C`** *(Immediate)* | `<Link href="/recommendations">` (pill updates to `PROD-004 · Open Workspace`) | `<- Back to Dashboard`, Browser Back, links to `/products`, `/compare`, `/needs-analysis` | Hydrates F4 age/cover, F3 gap/budget, F2-C consents (`D2`); auto-purges if consent revoked | Reloading `/recommendations` re-runs deterministic audit cleanly; zero F2-B visual shift |
| **Sidebar & Explore Card (`widget-policylens`): `PolicyLens`** | **`INS-F4-D`** *(Immediate)* | `<Link href="/policy-lens">` (pill updates to `POL-001 · Open PolicyLens`) | `<- Back to Dashboard`, Browser Back, links to `[id]`, `/policy-lens/compare`, `/recommendations` | Checks PolicyLens/AI consent (`D2`) + exposes `synthetic_fixture` citations cleanly | Reloading `/policy-lens` preserves sample selector safely without broken blobs; zero F2-B visual shift |
| **`FeaturePreviewModal` (`find-insurance`, `policylens`)** | **`INS-F4-B..D`** | Removes stale `"Upcoming"` copy & displays direct `<Link>` to real route if opened programmatically | Escape/Close intact | Synced | `customer-dashboard.test.tsx` updated cleanly per stage |
| **Stage F5 / F6 Triggers (`Advisors`, `AI Advisor`, `Voice`, `Notifications`, `Education`)** | **Frozen / Untouched** | **Zero change** (`Stage F5`/`F6` badges & modals preserved) | Preserved | Preserved | `customer-dashboard.spec.ts` `Education & FAQ` viewport height guaranteed `<= 900px` |

---

## 9. Definition of Done & Execution Pre-Conditions (`INS-F4-A`..`E`)

1. **Completed (`13 Dec 2026`): `D2 Option A` + `INS-F4-A` Foundation through `INS-F4-E` Frontend & AI/Voice Enhancement** — Consent architecture amended & re-frozen, all 6 `INS-F4` customer routes implemented (`/products`, `/products?plan=<id>`, `/compare`, `/recommendations`, `/policy-lens`, `/policy-lens/[id]`, `/policy-lens/compare`), real-insurer readiness slots + 6-tier provenance, dual isolated conversational & voice assistants (**NaviSuRe AI** & **PolicyLens AI**), synchronized Document Preview page navigation, 8 bespoke NaviSuRe editorial assets integrated, `/dashboard` direct navigation wired without visual changes to `F2-B`, and full verification checks executed.
2. **Deferred Beyond Frontend `INS-F4` (`NEXT_PUBLIC_SERVICE_MODE=mock` Boundary):** Live insurer catalog feeds (`HDFC Life`, `LIC`, `ICICI Pru`, `SBI Life`, `Axis Max`), Python ranking/ML scoring, LangGraph/Gemini Q&A generation, cloud Whisper/TTS Voice AI (`Stage 5`), server-side PyMuPDF/OCR/LayoutLMv3/NLI extraction, and PostgreSQL/Supabase Storage persistence remain deferred to backend Stages 2 / 4 / 5 / 6 / 7 (`F8`).
