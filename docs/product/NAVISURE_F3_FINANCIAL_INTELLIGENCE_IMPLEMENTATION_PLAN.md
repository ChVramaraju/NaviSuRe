# NaviSuRe — ADR-002 Stage F3 Architectural Investigation & Master Implementation Plan
## Financial Intelligence (`FIN-001`, `FIN-002`) & FutureShield (`FIN-003`)

- **Document Status:** **F3-A Implemented & Verified (Awaiting Owner Review)** · `F3-B` through `F3-E` Pending Explicit Owner Approval
- **Date:** 12 December 2026
- **Branch:** `sanjit-frontend-deployment`
- **Service Mode:** `NEXT_PUBLIC_SERVICE_MODE=mock` (`mockServiceAdapter` baseline; FastAPI / PostgreSQL live endpoints pending)
- **Prerequisite Baseline:** ADR-002 Stage F2 (**F2-A**, **F2-B**, **F2-C**, and Workspace Navigation Integration) formally **APPROVED AND FROZEN** (`12 December 2026`).

---

## 1. Executive Summary & Repository Readiness State

### 1.1 Repository & Working-Tree Status
- **Active branch:** `sanjit-frontend-deployment` (uncommitted local F3/F4/F2-B/F2-C checkpoints preserved cleanly; zero commits, pushes, resets, or source edits performed during this investigation).
- **Verified baseline tests:** `next typegen`, `pnpm typecheck`, `pnpm lint`, `Vitest` (`67/67` across `17` files), `pnpm build`, and `Playwright` (`33/33`, `0` WCAG 2.2 AA violations) all pass on the frozen Stage F2 baseline.
- **Libraries already installed in [`apps/web/package.json`](../../apps/web/package.json):** `recharts` (`^3.11.3`), `@tanstack/react-query` (`^5.108.7`), `react-hook-form` (`^7.93.0`), `zod` (`^4.6.7`), `zustand` (`^5.1.0`), `motion` (`^15.0.2`), `lucide-react` (`^1.89.0`), `next-intl` (`^4.17.2`). No new npm packages are needed to deliver rich, accessible F3 visualizations and forms.

### 1.2 Implementation vs. Specification Matrix (Truthful Audit)

| Area | Specification Source | Current Repository State | Classification |
|---|---|---|---|
| `/needs-analysis`, `/needs-analysis/scenarios`, `/future-shield` routes | `ADR-002`, `ROUTE_GROUPS.customer` | Routes do **not** exist under `apps/web/src/app/` yet | **Planned — Not Implemented** |
| Shared types: `FinancialCalculationRun`, `CalculationProvenance`, `FutureShieldScenarioInput`, `FutureShieldScenarioResult`, `CustomerDiscoveryProfile` | `packages/shared-types/src/index.ts` | Implemented and exported | **Implemented & Typechecked (F0 Contract)** |
| Shared schema: `futureShieldInputSchema`, `discoveryProfileInputSchema` | `packages/shared-schemas/src/index.ts` | Implemented and unit-tested (`schemas-and-mock-adapter.test.ts`) | **Implemented & Verified (F0)** |
| Scenario comparison contract (`compareScenarios` / `FIN-002`) & calculation invocation (`calculate` / `runAnalysis`) | `NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md` (`FIN-001`, `FIN-002`) | **Absent** from `@navisure/api-client` (`NaviSureServiceAdapter` only defines `listCalculationRuns()` and `runFutureShieldScenario(input)`) | **Pending Contract Design** |
| Named services (`financialEngineService`, `futureShieldService`) | Traceability Matrix (`FIN-001..003`) | Unified inside `NaviSureServiceAdapter` / `getNaviSureService()` (`MockNaviSureServiceAdapter` computes stubbed arithmetic inline for `runFutureShieldScenario` and returns `[MOCK_CALCULATION_RUN]` for `listCalculationRuns`) | **Mock Adapter Stub (Not Live Backend)** |
| F4 Onboarding 26-field collection (`SharedOnboardingRecord`) & F2-C `accountProfile` | `useOnboardingStore`, `useCustomerWorkspaceStore` | **Approved & Frozen** in session Zustand stores (`local_preview_only`); does not yet store assets, liquid vs. illiquid split, numeric goal INR, or annual premium budget | **Implemented & Frozen (Partial Inputs for FIN-001/002)** |
| `/dashboard` Snapshot Strip & `"Stage F3 · Upcoming"` modals | `ProtectionSnapshotBar`, `ExploreNaviSuReGrid`, `FeaturePreviewModal`, `CustomerWorkspaceShell` | Renders static `MOCK_CALCULATION_RUN` (`₹2.15 Cr` HLV / `₹2.04 Cr` Needs / `₹1.84 Cr` gap) and `"Stage F3 · Upcoming"` preview modal | **Implemented & Frozen (F2-B Visual Shell)** |
| Public Landing Demos (`NeedsDiscoveryExplorer`, `FutureShieldPreview`) | Stage F1.3 Landing Page | Static illustrative educational demos on `/` (`landingContent.ts`) — **not** connected to customer profile or financial engine | **Implemented & Frozen (F1 Public Marketing Demo)** |
| Python Deterministic Financial Engine (`apps/api`) & PostgreSQL Calculation Tables (`database/`) | `NAVISURE_FINANCIAL_ENGINE_SPEC.md`, `NAVISURE_DATABASE_DESIGN.md` | Both `apps/api/README.md` and `database/README.md` are **architecture documentation stubs only** (zero Python engine modules or SQL migrations present) | **Not Implemented (Pending Backend / Database Workstreams)** |

---

## 2. Authoritative Documents Inspected

Every authoritative document listed for Stage F3 was located and read directly:

1. [NAVISURE_MASTER_IMPLEMENTATION_ROADMAP.md](../architecture/NAVISURE_MASTER_IMPLEMENTATION_ROADMAP.md) — Stages 0–10 sequencing + confirmed `F0`–`F2-C` frozen ledger.
2. [ADR-002-frontend-and-master-roadmap-stage-mapping.md](../architecture/adr/ADR-002-frontend-and-master-roadmap-stage-mapping.md) — Maps **ADR-002 Stage F3 (Financial Intelligence & FutureShield)** to Master Roadmap **Stage 3** (Deterministic Engine) and **Stage 7** (FutureShield), enforcing zero frontend financial math.
3. [NAVISURE_STAGE_STATUS_AND_CHECKLIST.md](./NAVISURE_STAGE_STATUS_AND_CHECKLIST.md) — Confirms all prior frontend deliverables up to `F2-C` are `APPROVED AND FROZEN — OWNER APPROVED (12 December 2026)`.
4. [NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md](./NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md) — Authoritative requirements `FIN-001`, `FIN-002`, `FIN-003` (UI components, interactions, loading/empty/error/success/auth states, acceptance criteria, and tests).
5. [NAVISURE_FINANCIAL_ENGINE_SPEC.md](../architecture/NAVISURE_FINANCIAL_ENGINE_SPEC.md) — Defines deterministic Python engine ownership, full input inventory, structured outputs, unit/range validation, zero double counting, liquidity separation, and FutureShield sensitivity constraints.
6. [NAVISURE_UI_UX_SPECIFICATION.md](../design/NAVISURE_UI_UX_SPECIFICATION.md) & [ADR-001](../architecture/adr/ADR-001-approved-visual-palette-and-theme-strategy.md) — Defines warm, non-generic aesthetic, Deep Burgundy / Warm Ivory / Champagne Gold / Muted Plum / Dusty Rose / Warm Espresso palettes across Light & Dark Modes, permanent logo rules, Manrope + Newsreader typography, and WCAG 2.2 AA contrast.
7. [NAVISURE_MASTER_FOUNDATION_SPEC.md](../../NAVISURE_MASTER_FOUNDATION_SPEC.md) — System-wide functional requirements (§1, §6, §8), Recharts stack, synthetic fixtures, and AI/engine boundaries.
8. [NAVISURE_TESTING_AND_ACCEPTANCE.md](../architecture/NAVISURE_TESTING_AND_ACCEPTANCE.md) — Layered unit, integration, E2E, security, and accessibility evidence standards.
9. [AGENTS.md](../../AGENTS.md) — Persistent engineering constitution, synthetic disclosure rules, financial non-misstatement rules, and monorepo/Git boundaries.
10. [README.md](../../README.md) (+ supporting checks of [NAVISURE_MASTER_PRODUCT_REQUIREMENTS.md](./NAVISURE_MASTER_PRODUCT_REQUIREMENTS.md), [NAVISURE_DATABASE_DESIGN.md](../database/NAVISURE_DATABASE_DESIGN.md), [NAVISURE_SYSTEM_ARCHITECTURE.md](../architecture/NAVISURE_SYSTEM_ARCHITECTURE.md), and [NAVISURE_AI_AGENT_ARCHITECTURE.md](../ai-ml/NAVISURE_AI_AGENT_ARCHITECTURE.md)).

---

## 3. Detailed Requirement & Gap Analysis (`FIN-001`, `FIN-002`, `FIN-003`)

### 3.1 `FIN-001` — Financial Needs Analysis (`/needs-analysis`)
- **Required Components & Capabilities (`NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md` & `NAVISURE_FINANCIAL_ENGINE_SPEC.md`):**
  - `HlvSummaryCard` (Human Life Value recommended cover in INR, human-readable compact Cr/L + exact INR).
  - `NeedsApproachBreakdown` (itemized obligations vs. offsets).
  - `ProtectionGapChart` (`Recharts` visual + accessible fallback table comparing `Net Required Cover` vs `Existing Eligible Cover` vs `Eligible Liquid Assets` -> `Estimated Protection Gap`).
  - `AssetsLiabilitiesBridge` (explicit separation of **liquid/eligible assets** deducted from cover vs **illiquid assets** such as primary real estate strictly **excluded** from liquid offset; plus explicit employer group term cover portability warning).
  - `AssumptionsMethodologyPanel` (`engineVersion`, `computedBy`, `computedAt`, real discount rate, inflation assumption, methodology notes, explicit statement that life cover **does not** substitute for health hospitalization or involuntary job-loss insurance).
  - `MissingDataDisclosure` (surfaces `missingInputs` and `Unknown (Not Zero)` fields honestly without false precision or silently turning `Unknown` into `₹0`).
  - `CalculationHistoryTable` (`listRuns` / `getRun(id)` inspecting historical snapshot diffs with inputs snapshot & engine version).
- **Empty / Readiness State:** When required core discovery data is absent or `financial_analysis` consent (`useCustomerWorkspaceStore`) is disabled, `/needs-analysis` must show clear guidance CTA (link to `/onboarding` for profile completion or `/settings/privacy` to enable `financial_analysis` consent) **without** fabricating personalized numbers. If `Local Preview` has partial onboarding inputs or none, clearly badge between **Session-Derived Preview Fixture** and **Synthetic Baseline Profile (`MOCK_DISCOVERY_PROFILE`)**.

### 3.2 `FIN-002` — Financial Scenarios & Affordability (`/needs-analysis/scenarios`)
- **Required Components & Capabilities (`NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md` & `NAVISURE_FINANCIAL_ENGINE_SPEC.md`):**
  - `AffordabilityGauge` (compares indicative annualized premium tier against customer's stated `annualPremiumBudgetInr` and monthly surplus -> `within_budget` / `stretched` / `exceeds_budget`).
  - `CoverageVsPremiumChart` (`Recharts` comparative bar/line view across curated coverage tiers and policy durations, accompanied by an accessible keyboard-navigable data grid).
  - `PolicyTenureComparisonTable` (side-by-side comparison matrix across policy tenures e.g. `15 / 20 / 28 / 35 yrs` or retirement-aligned horizons, coverage tiers e.g. `Income Protection / Gap Closing / Full HLV`, and assumption sensitivity profiles e.g. Conservative vs Baseline real discount rate).
  - `BudgetCaveatBanner` (conspicuously warns that indicative scenario affordability is **not** a binding insurer quote and premiums are **never guaranteed affordable** across every future economic crisis).
  - **Scenario Explanations & History:** Plain-language deterministic change summary explaining *why* a longer tenure or staged coverage tier alters indicative budget fit and uncovered residual gap, plus ability to save/bookmark preferred comparison runs inside session history (labelled `local_preview_only` until Stage 2/3 backend persistence connects).

### 3.3 `FIN-003` — FutureShield Hypothetical Sensitivity (`/future-shield`)
- **Required Components & Capabilities (`NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md`, `FutureShieldScenarioInput`/`Result`, `NAVISURE_MASTER_FOUNDATION_SPEC.md`):**
  - `FutureShieldControls` + `IncomeExpenseShockSliders`: Validates against `futureShieldInputSchema` (`incomeShockPercent`: `0–90`, `expenseIncreasePercent`: `0–150`, `tenureYears`: `5–50`, `proposedCoverInr`: `100,000–500,000,000`) plus curated sensitivity presets (e.g., *Baseline Stability*, *Moderate Income & Inflation Pressure*, *Severe Dual Income-Expense Shock*, *Tenure Compression*).
  - `ShortfallComparisonChart` (`Recharts` before-vs-after comparison + accessible table): Baseline Protection Shortfall vs Stressed Shortfall; Monthly Cashflow Surplus Before vs After Shock.
  - `BeforeAfterSummaryGrid`: Monthly Surplus Before vs After (`monthlySurplusBeforeInr`, `monthlySurplusAfterInr`), `baselineShortfallInr`, `stressedShortfallInr`, and `premiumAffordabilityFlag` (`sustainable_in_scenario` / `strained_in_scenario` / `unaffordable_in_scenario`).
  - `HypotheticalAnalysisDisclaimer`: Mandatory banner derived from `isHypotheticalSensitivityOnly: true` and `assumptionsAndLimitations` stating FutureShield outputs are **hypothetical sensitivity analyses — never guaranteed forecasts or crisis-proof affordability assurances**, and never equate life insurance with medical or job-loss replacement.
  - **Explicit Scope Restraint (No Feature Creep):** FutureShield scenarios stick strictly to the approved `FutureShieldScenarioInput` axes (`incomeShockPercent`, `expenseIncreasePercent`, `tenureYears`, `proposedCoverInr`) plus preset comparison history — **not** inventing unapproved stochastic Monte Carlo / equity portfolio return modules unless later requested by the owner.

---

## 4. Non-Negotiable Financial Architecture & Service Contract Audit

### 4.1 Audit of Existing Service Layer
1. **`packages/api-client/src/index.ts`:**
   - Exposes `NaviSureServiceAdapter`, which currently includes ONLY two financial methods:
     - `listCalculationRuns(): Promise<FinancialCalculationRun[]>`
     - `runFutureShieldScenario(input: FutureShieldScenarioInput): Promise<FutureShieldScenarioResult>`
   - **Missing relative to prompt & traceability matrix (`FIN-001`–`FIN-003`):**
     - `calculate` / `runNeedsAnalysis(inputSnapshot)` (trigger a deterministic engine run for updated profile/assumptions, not just list one static run).
     - `getCalculationRun(runId)` (retrieve a specific run + snapshot for provenance/history inspection).
     - `compareScenarios` / `compareTenureAndAffordability(input)` (no request/response types exist anywhere in `packages/shared-types` or `packages/api-client`).
     - Named service objects `financialEngineService` / `futureShieldService` do not exist independently yet; `getNaviSureService()` is the factory Pattern in `@navisure/web`.
2. **`apps/web/src/services/mock-adapter.ts`:**
   - `listCalculationRuns()` returns `[MOCK_CALCULATION_RUN]`.
   - `runFutureShieldScenario(input)` currently evaluates simple mock fallback numbers inside `mock-adapter.ts` specifically stamped `dataOrigin: "mock_adapter"` and `assumptionsAndLimitations: ["Hypothetical sensitivity simulation only — never a guaranteed financial forecast.", "Stage F0 mock adapter; authoritative engine moves to FastAPI in Stage F3/F8."]`.
3. **`apps/api/` & `database/`:**
   - Currently contain README placeholders only. Zero FastAPI routes, Pydantic calculation schemas, or Alembic tables (`calculation_runs`, `scenario_runs`) exist on `sanjit-frontend-deployment` (owned by `ramaraju-backend` & `nikhil-database`).

### 4.2 Architectural Rule for Stage F3 Execution (Zero Frontend Business Arithmetic)
To obey Section 3 strictly while `apps/api` is unimplemented:
1. **React Components & Stores (`features/financial-intelligence/components/**`, `store/**`) MUST NEVER perform financial math** (zero HLV multipliers, zero discount formulas, zero gap subtractions, zero premium tier pricing formulas inside JSX/hooks/stores).
2. **All computation requests traverse a dedicated adapter contract (`financialIntelligenceAdapter.ts`)** mirroring the approved `F2-C` (`customerWorkspaceAdapter.ts`) pattern:
   - Defines explicit contract interfaces matching both specification requirements and prompt terminology:
     - `financialEngineContract`: `calculate(snapshot)`, `listRuns()`, `getRun(runId)`, `compareScenarios(input)`
     - `futureShieldContract`: `simulate(input)` (wrapping/aligning cleanly with `NaviSureServiceAdapter.runFutureShieldScenario` + extended sensitivity presets/history)
   - **Live mode (`NEXT_PUBLIC_SERVICE_MODE=live`):** Posts typed payloads via `apiFetchJson` to proposed backend routes (`/api/v1/financial-engine/calculate`, `/api/v1/financial-engine/runs`, `/api/v1/financial-engine/scenarios/compare`, `/api/v1/future-shield/simulate`). When `NEXT_PUBLIC_API_BASE_URL` or endpoints are absent, returns `{ ok: false, mode: "failed", message: "Deterministic Python financial engine endpoint is pending Stage 3/F8 backend integration..." }` cleanly preserving user selections — **never** falling back silently to pretend a synthetic run is live.
   - **Mock mode (`NEXT_PUBLIC_SERVICE_MODE=mock`):** Calls the isolated synthetic fixture responder inside `services/financialIntelligenceAdapter.ts` (delegating to `getNaviSureService()` + curated synthetic scenario fixture catalog) returning payloads explicitly stamped:
     - `dataOrigin: "mock_adapter"` (or `"synthetic_demo"`)
     - `computedBy: "mock_deterministic_fixture"`
     - `engineVersion: "0.0.0-f3-mock-fixture"`
   - **Mock Fixture Design Principle:** Rather than putting complex actuarial formulas in TypeScript, the mock adapter selects/maps curated **synthetic demo fixture bands & rule-based scenario fixture tables** (labelled `Synthetic Demo Calculation — Not Authoritative Live Financial Engine`) while testing the exact typed contract shape that `ramaraju-backend` will fulfill in Stage 3 / F8.

### 4.3 Proposed Backend Coordination Contract (`ramaraju-backend` & `nikhil-database`)
Before Stage 3 / F8 integration on `develop`, backend & database workstreams must implement:
- **FastAPI Endpoints (`apps/api`):**
  1. `POST /api/v1/financial-engine/runs` (`calculate()`): Consumes verified `CustomerDiscoveryProfile` / snapshot + explicit `CalculationAssumptions`, runs Python HLV & Needs Approach engine, persists `calculation_runs` + `input_snapshots` + `assumptions` rows under RLS, returns `FinancialCalculationRun`.
  2. `GET /api/v1/financial-engine/runs` (`listRuns()`) & `GET /api/v1/financial-engine/runs/{run_id}` (`getRun()`): Returns user-owned run history (plus advisor read-only access when customer consent is granted).
  3. `POST /api/v1/financial-engine/scenarios/compare` (`compareScenarios()`): Computes curated affordability & tenure matrices across `[coverageAmountInr, tenureYears, assumptionProfile]` without client-side pricing math.
  4. `POST /api/v1/future-shield/simulate` (`simulate()`): Computes deterministic baseline-vs-shock shortfall & monthly cashflow sensitivity, persists optional `scenario_runs` audit entries, returns `FutureShieldScenarioResult`.
- **Consent & Authorization Enforcement (`nikhil-database` + `ramaraju-backend`):** Verify JWT identity + PostgreSQL RLS + active `financial_analysis` consent record server-side before returning or mutating any run.

---

## 5. Customer Data Consumption, Pre-Population & Missing Inputs Strategy

### 5.1 Direct Read-Only Consumption of Frozen F4 + F2-C Stores
Stage F3 reads existing customer stores **without modifying** `useOnboardingStore` or `useCustomerWorkspaceStore`:

| Financial Engine Input (`NAVISURE_FINANCIAL_ENGINE_SPEC.md`) | Source Already Captured in Repo | Status in F3 Pre-Population |
|---|---|---|
| Full name, city, occupation, employment status | `useOnboardingStore.record.personal` + `useCustomerWorkspaceStore.accountProfile` | **Pre-populated automatically** (session edited Account Settings overrides or aligns cleanly; never re-asked) |
| DOB & `ageYears` | `useOnboardingStore.record.personal.dateOfBirth` & `ageYears` | **Pre-populated automatically** (`not_provided` flags missing input warning cleanly) |
| Dependents count, relationships, ages, support level | `useOnboardingStore.record.family.*` | **Pre-populated automatically** (preserving dependent privacy rules — no Aadhaar/PAN/full dependent names) |
| Monthly income, frequency, monthly household expenses | `useOnboardingStore.record.responsibilities.{approximateMonthlyIncomeInr, incomeFrequency, approximateMonthlyExpensesInr}` | **Pre-populated automatically** (`Unknown` / `zero` states honored verbatim) |
| Primary loan presence, type, outstanding, monthly EMI | `useOnboardingStore.record.responsibilities.{hasExistingLoans, loanType, outstandingLoanBalanceInr, monthlyEmiInr}` | **Pre-populated automatically** (if EMI `unknown`, kept `unknown`, never coerced to `₹0`) |
| Future responsibilities summary & goal horizon years | `useOnboardingStore.record.responsibilities.{futureResponsibilitiesSummary, futureGoalHorizonYears}` | **Pre-populated automatically** (free-text + years preserved) |
| Individual / employer cover flags, approx cover, policy status | `useOnboardingStore.record.protection.*` | **Pre-populated automatically** (`unknown` employer sum assured remains `Unknown (Not Zero)` with portability caveat) |
| `retirementAge`, `preferredPolicyDurationYears` | `useCustomerWorkspaceStore.accountProfile` (`60` yrs / `28` yrs default) | **Pre-populated automatically** from F2-C Account Settings |
| `financial_analysis` consent decision | `useCustomerWorkspaceStore.consents` (`purpose === "financial_analysis"`) | **Checked before running analysis** — revocation pauses personalized engine runs |

### 5.2 Delta Inputs Missing from F4 / F2-C (F3 Session Confirmation Panel — Zero Redundant Prompts)
Analysis of `SharedOnboardingRecord` reveals 5 domain inputs expected by `NAVISURE_FINANCIAL_ENGINE_SPEC.md` (`FIN-001`/`FIN-002`) that F4 Onboarding did **not** collect numerically:
1. **Liquid Savings vs. Non-Liquid Assets (`liquidSavingsInr`, `illiquidAssetsInr`):** F4 never asked about savings or property; needed to demonstrate zero-double-counting and **illiquid real estate exclusion** (`MOCK_DISCOVERY_PROFILE.assets` splits `cash_bank` vs `real_estate`).
2. **Numeric Long-Term / Education Goal Target (`futureGoalsTargetInr`):** F4 Category C only captured free text (`futureResponsibilitiesSummary`) and horizon years (`futureGoalHorizonYears`), not a rupee target.
3. **Stated Annual Premium Budget (`annualPremiumBudgetInr`):** Required specifically by `FIN-002` to evaluate `within_budget` vs `stretched` vs `exceeds_budget`.
4. **Separate Individual vs. Employer Cover Breakdown (`individualCoverInr`, `employerGroupCoverInr`):** Optional refinement when a customer wants to isolate portable individual cover from employer cover (which disappears on job change), while preserving `"Unknown"` without forcing a guess.
5. **Tobacco Use & Personal Expenses (`tobaccoUse`, `monthlyPersonalExpensesInr`):** Optional underwriting/affordability context present on `CustomerDiscoveryProfile` / `discoveryProfileInputSchema`.

**UX Rule:** Customers arriving from F4 onboarding see a compact **"Confirmed from Onboarding"** summary badge plus an optional **"Supplement Missing Engine Inputs (Assets, Goal Amount, Premium Budget)"** expandable drawer — already-answered F4 fields are **never** re-asked in another questionnaire.

### 5.3 Incomplete or Missing Customer Data Behavior
- If onboarding has **0 addressed fields** in `useOnboardingStore`, F3 clearly loads in **"Synthetic Baseline Preview (`Aarav Sharma` · `MOCK_DISCOVERY_PROFILE`)"** mode with a single prominent CTA to `/onboarding` ("Personalize with Guided Onboarding") so the user sees the complete engine experience honestly rather than a blank screen, while labeling every output `Synthetic Baseline Fixture`.
- If onboarding has **partial session fields** (e.g., income known, employer cover `unknown`, DOB `not_provided`), F3 highlights `missingInputs` inside `MissingDataDisclosure`, keeps `Unknown` fields explicitly flagged `Unknown (Not Zero)`, and shows an honest precision/confidence boundary banner.
- Whenever a user updates an input inside F4 `/onboarding`, F2-C `/settings/account`, or F3's supplemental drawer, F3 marks previous calculation outputs as **`Superseded by Updated Profile`** (`staleRunWarning`) and prompts to re-run through the financial engine service.

---

## 6. Frontend Routes, Navigation Architecture & Visual Experience

### 6.1 Proposed Route Architecture (Option C Pattern — Preserving Frozen F2-B & F2-C)
Following the approved F2-C independent route-group architecture (`(customer-settings)/`):
- Create new Next.js App Router group: **`apps/web/src/app/(customer-financial)/`**
  - `layout.tsx` (Server Component loading initial `session`, `voiceStatus`, `notificationPrefs`, and base `service.listCalculationRuns()` / `service.getDiscoveryProfile()`, mounting `FinancialWorkspaceShell`)
  - `needs-analysis/page.tsx` (`FIN-001` — `/needs-analysis`)
  - `needs-analysis/scenarios/page.tsx` (`FIN-002` — `/needs-analysis/scenarios`)
  - `future-shield/page.tsx` (`FIN-003` — `/future-shield`)

### 6.2 Dedicated Shell (`FinancialWorkspaceShell.tsx`) & Dashboard-First Customer Journey

**Mandatory Rule (Dashboard-First Integration):** The owner-approved F2-B Customer Workspace Dashboard (`/dashboard`) is the central customer interface. Every user-facing F3 sub-stage (`F3-B`, `F3-C`, `F3-D`) MUST wire its corresponding `/dashboard` entry point(s) directly to the real implemented route **during that same sub-stage**, rather than postponing dashboard integration to `F3-E`. No completed F3 feature may leave an obsolete `"Stage F3 · Upcoming"` modal behind.

Exact verified Feature-to-Dashboard entry mapping from `/dashboard`:
- **`My Financial Health` (`CustomerWorkspaceShell` sidebar + `ExploreNaviSuReGrid` card) & `View Full Analysis` (`ProtectionSnapshotBar`)** → **`F3-B`: `/needs-analysis`** (`FIN-001`)
- **`Scenarios & Affordability` (sidebar entry under Explore NaviSuRe + Snapshot quick link / `/needs-analysis` handoff)** → **`F3-C`: `/needs-analysis/scenarios`** (`FIN-002`)
- **`FutureShield` (`CustomerWorkspaceShell` sidebar + `ExploreNaviSuReGrid` card)** → **`F3-D`: `/future-shield`** (`FIN-003`)
- **`Find My Insurance` / `Compare Plans` / `PolicyLens`** → Retain their existing F4 modal destinations untouched (no premature F4 implementation).

```text
Customer Dashboard (/dashboard · F2-B Visual Layout Preserved)
   │  ├── [My Financial Health / View Full Analysis] ──► F3-B (/needs-analysis · FIN-001)
   │  ├── [Scenarios & Affordability]                ──► F3-C (/needs-analysis/scenarios · FIN-002)
   │  └── [FutureShield]                             ──► F3-D (/future-shield · FIN-003)
   ▼
Internal F3 Navigation (/needs-analysis ◄──► /needs-analysis/scenarios ◄──► /future-shield)
   ├── Preserves shared customer context (F4 onboarding + F2-C settings + F3 supplemental inputs) & financial_analysis consent
   ├── Reloading any F3 route preserves navigation shell cleanly
   ▼
Return cleanly via "Back to Dashboard" (/dashboard) or Browser Back
```

`FinancialWorkspaceShell` includes:
- Seamless Light (`#F7F1EB` Warm Ivory + burgundy radial/diagonal sidebar integration) and Dark (`#171213` canvas + `#2A2124` card + `#9E566A` primary + `#D8B991` gold) environment matching F2-B/F2-C.
- Reused `WorkspaceAmbientParticlesCanvas`, `SidebarLighthouseVisual`, `BrandEmblem`, `ThemeToggle`, `LocaleSwitcher`, and responsive slide-over mobile drawer (`390×844` / `768×1024`).
- Sidebar links dedicated to the F3 suite:
  1. `Back to Dashboard` (`/dashboard`)
  2. `Needs Analysis` (`/needs-analysis`)
  3. `Scenarios & Affordability` (`/needs-analysis/scenarios`)
  4. `FutureShield` (`/future-shield`)
  5. Quick context links to `Guided Onboarding` (`/onboarding`) and `Consent & Privacy` (`/settings/privacy`).

### 6.3 Distinct Visual Compositions (Avoiding Identical Page Layouts)
To prevent all three routes from looking like cloned card grids while staying true to ADR-001 and Manrope + Newsreader typography:
1. **`/needs-analysis` (Analytical Valuation Ledger & Waterfall Composition):**
   - Top Valuation Banner comparing **Human Life Value** vs **Needs Approach** vs **Estimated Protection Gap** (`Newsreader` display figures + `Manrope` tabular numerals).
   - Center **Assets & Liabilities Bridge** waterfall visualization (`Recharts` `BarChart` / segmented stack + interactive accessible breakdown table showing exact `+ Obligations` vs `− Liquid Offsets` vs `Excluded Real Estate`).
   - Split lower deck: **Missing Data & Consent Disclosures** alongside expandable **Assumptions, Methodology & Engine History Audit Trail**.
2. **`/needs-analysis/scenarios` (Interactive Affordability & Side-by-Side Comparison Workspace):**
   - Horizontal **Budget & Preferences Filter Bar** (stated `annualPremiumBudgetInr`, preferred tenure selector, assumption preset).
   - **Affordability Gauge + Coverage vs. Indicative Premium Chart (`Recharts`)** paired with a responsive **Side-by-Side Tenure & Tier Matrix** highlighting Delta vs. Baseline (`+₹25L cover`, `Within Budget`, `Stretched`).
   - Prominent **Non-Guaranteed Affordability Caveat Card** & **Saved Comparison Snapshots Drawer**.
3. **`/future-shield` (Stress-Test Control Deck & Before/After Resilience View):**
   - Atmospheric **Sunrise / Horizon Sensitivity Header** honoring F2-B's FutureShield visual motif (dusty rose + champagne gold sunrise highlight, zero misleading hype).
   - Two-column desktop **Stress Control Console** (accessible synced slider + numeric INR/`%` inputs + quick stress presets) paired live with **Before-vs-After Cashflow & Shortfall Charts (`Recharts`)** and affordability status telemetry (`Sustainable in Scenario` / `Strained in Scenario` / `Unaffordable in Scenario`).
   - Dedicated **Scenario Limitations & Life-vs-Health/Job-Loss Boundary Guardrail** + **Saved Stress Run Comparison Strip**.

All `Recharts` visualizations will strictly use **ADR-001 semantic CSS/hex palette tokens** (`#713B4A` / `#9E566A` burgundy, `#D8B991` champagne gold, `#80617C` muted plum, `#635453` / `#D3C3BE` axes/grid, never generic fintech blue or bright green), with `<ResponsiveContainer>` + keyboard-accessible summary tables for screen-reader and WCAG 2.2 AA compliance, and `useReducedMotion()` disabling chart animations cleanly when reduced motion is enabled.

---

## 7. Security, Privacy & Transparency Safeguards

1. **Consent-Gated Financial Processing:** Respects `consents` (`financial_analysis`) from `useCustomerWorkspaceStore`. If revoked via `/settings/privacy`, `/needs-analysis`, `/needs-analysis/scenarios`, and `/future-shield` display a clear paused state (`consent_paused`) blocking new personalized calculation triggers until re-enabled.
2. **Owner-Only Isolation & Authorization Honesty:** Every UI banner & live adapter payload explicitly documents that PostgreSQL RLS + authenticated server user scoping govern multi-user isolation once `Stage 2/3` FastAPI + Supabase auth connect; client-supplied profile/user IDs are never trusted for live authorization.
3. **Zero Financial Misstatement Rules (`AGENTS.md` §2.3):**
   - Never count liabilities/goals/cover twice; never treat real estate/illiquid assets as liquid offsets.
   - Never convert `Unknown` existing cover, EMI, or income into `₹0`.
   - Always clarify life insurance **does not** cover health hospitalization or involuntary job-loss protection.
   - Always label FutureShield as **hypothetical sensitivity analysis**, never a guaranteed forecast, and scenario affordability as **illustrative**, never crisis-proof.
4. **Honest Error, Loading & Unavailable Backend States:**
   - Every async adapter call (`calculate`, `listRuns`, `compareScenarios`, `simulate`) implements explicit `idle | loading | success | error | unavailable` states with accessible `aria-live` announcements and retry without losing entered controls.

---

## 8. Phased Stage F3 Implementation Breakdown

### Sub-Stage F3-A — Shared F3 Contracts, Customer Data Bridge, Consent Guard & Engine Adapter
1. **Stage Identifier:** `F3-A — Financial Intelligence Contracts, State Bridge & Adapter`
2. **Objectives:** Establish all typed F3 schemas, service contracts, onboarding-to-engine state hydration, consent guard, and mock/live adapter responses without putting business arithmetic in React or touching frozen F0/F2-A/F4 files.
3. **Customer Journey:** Silent foundational state powering `/needs-analysis`, `/needs-analysis/scenarios`, and `/future-shield`; ensures onboarding inputs flow seamlessly on initial load.
4. **Exact Routes:** None (library & service foundation layer).
5. **Pages & Components:** None (headless hooks, schemas, adapter, store only).
6. **Data Requirements:** Reads `useOnboardingStore.record` (26 fields), `useCustomerWorkspaceStore` (`accountProfile`, `consents`), and `MOCK_DISCOVERY_PROFILE` / `MOCK_CALCULATION_RUN` without altering them; tracks supplemental session inputs (`liquidSavingsInr`, `illiquidAssetsInr`, `futureGoalsTargetInr`, `annualPremiumBudgetInr`, `individualCoverInr`, `employerGroupCoverInr`).
7. **Existing Schemas & Contracts Reused:**
   - `@navisure/shared-types`: `FinancialCalculationRun`, `CalculationProvenance`, `FutureShieldScenarioInput`, `FutureShieldScenarioResult`, `CustomerDiscoveryProfile`, `DataOrigin`.
   - `@navisure/shared-schemas`: `futureShieldInputSchema`.
   - `@navisure/api-client`: `NaviSureServiceAdapter`, `apiFetchJson`, `ApiClientError`.
8. **New Schemas / Contracts Proposed (Scoped to `apps/web/src/features/financial-intelligence/model/`):**
   - `financialIntelligenceSchemas.ts`: `supplementalEngineInputsSchema`, `calculationAssumptionsSchema`, `scenarioComparisonInputSchema`, `futureShieldControlSchema` (extending `futureShieldInputSchema` with preset metadata).
   - `financialIntelligenceTypes.ts`: `HydratedCustomerEngineDraft`, `ScenarioComparisonResult`, `ScenarioOptionRow`, `CalculationHistoryRecord`, `SavedSensitivityRun`, `FinancialEngineMutationResult<T>`.
   - `financialIntelligenceAdapter.ts`: Implements `financialEngineService` (`calculate`, `listRuns`, `getRun`, `compareScenarios`) & `futureShieldService` (`simulate`) honoring `NEXT_PUBLIC_SERVICE_MODE` (`mock` vs `live`).
   - `useFinancialIntelligenceStore.ts`: Zustand store holding active calculation run, calculation history list, supplemental inputs draft, comparison runs, FutureShield saved sensitivity runs, `staleRunWarning` flag, and loading/error states.
9. **Backend Dependencies:** In `live` mode requires FastAPI `apps/api` endpoints (`/api/v1/financial-engine/runs`, `/scenarios/compare`, `/api/v1/future-shield/simulate`) + Stage 2/3 RLS tables; in `mock` mode self-contained with honest `mock_deterministic_fixture` markers.
10. **UI/UX & Animation Requirements:** N/A (state/adapter layer).
11. **Accessibility Requirements:** Deterministic error message mapping with concise user-readable remediation text (`aria-live` friendly).
12. **Responsive Requirements:** N/A (supports desktop/tablet/mobile stores equally).
13. **Tests (`Vitest`):** New `apps/web/src/test/financial-intelligence-f3a.test.tsx` verifying: onboarding-to-engine hydration (preserving `Unknown != 0` & excluding illiquid assets), consent-paused block, stale-run invalidation on edit, live-mode unavailable `failed` fallback with preserved inputs, and zero double counting in fixture payloads.
14. **Acceptance Criteria:** Zero modifications to frozen F0/F2-A/F4 files; zero UI arithmetic; all Zod boundaries enforced (`incomeShockPercent` `0–90`, `expenseIncreasePercent` `0–150`, `tenureYears` `5–50`, `proposedCoverInr` `₹1L–₹50Cr`).
15. **Dependencies & Risks:** Risk of schema drift between F3 local types and future `apps/api` Pydantic schemas — mitigated by matching existing `@navisure/shared-types` property names (`*Inr`, `engineVersion`, `computedBy`, `dataOrigin`).
16. **Explicit Exclusions:** No backend Python engine execution; no F3 routes yet; no edits to frozen `/dashboard` or `useOnboardingStore`.

---

### Sub-Stage F3-B — Financial Workspace Shell, Needs Analysis (`FIN-001`) & Immediate Dashboard Integration
1. **Stage Identifier:** `F3-B — FinancialWorkspaceShell, Needs Analysis (/needs-analysis · FIN-001) & Dashboard Wiring`
2. **Objectives:** Deliver NaviSuRe's independent F3 workspace shell, complete `FIN-001` Financial Needs Analysis page, and immediately connect all `My Financial Health` / `View Full Analysis` entry points in `/dashboard` directly to `/needs-analysis`.
3. **Customer Journey:** From `/dashboard` click `"My Financial Health"` (sidebar or `ExploreNaviSuReGrid` card) or `"View Full Analysis"` (`ProtectionSnapshotBar`) -> `/needs-analysis` (review hydrated F4/F2-C context & consent check -> inspect HLV vs Needs Approach & Assets/Liabilities bridge -> optionally supplement liquid/illiquid assets & goal targets -> inspect provenance/history) -> refresh route cleanly -> return via `"Back to Dashboard"` or browser Back.
4. **Exact Routes:** `apps/web/src/app/(customer-financial)/layout.tsx` & `apps/web/src/app/(customer-financial)/needs-analysis/page.tsx` (plus `/dashboard` link integration).
5. **Pages & Components:**
   - `FinancialWorkspaceShell.tsx`
   - `NeedsAnalysisExperience.tsx`
   - `HlvVsNeedsComparisonHero.tsx` (`HlvSummaryCard` + `NeedsApproachBreakdown`)
   - `AssetsLiabilitiesBridgeCard.tsx` (`Recharts` waterfall/composition bar + accessible itemized breakdown + non-liquid real estate exclusion callout)
   - `MissingDataAndConsentCard.tsx` (handles `financial_analysis` consent pause & `Unknown` / `Not Provided` disclosures + supplemental inputs drawer)
   - `AssumptionsMethodologyPanel.tsx` (`engineVersion`, `computedBy`, real discount rate, limitations)
   - `CalculationHistoryPanel.tsx` (`listRuns` / `getRun(id)` selection & diff inspection).
   - **Narrowly Scoped `/dashboard` Link Updates (Preserving All F2-B Visuals):** `CustomerWorkspaceShell.tsx` (`EXPLORE_SIDEBAR_LINKS` `"My Financial Health"` -> `<Link href="/needs-analysis">`), `ExploreNaviSuReGrid.tsx` (`"My Financial Health"` card -> `<Link href="/needs-analysis">`, removing `"Stage F3 · Upcoming"`), `ProtectionSnapshotBar.tsx` (`"View Full Analysis"` -> `<Link href="/needs-analysis">`), `FeaturePreviewModal.tsx` (updating `"financial-health"` fallback copy).
6. **Data Requirements:** Hydrates initial runs via Server Component (`getNaviSureService().listCalculationRuns()`) combined client-side with `useOnboardingStore` + `useCustomerWorkspaceStore` + `useFinancialIntelligenceStore` (`capabilityFeedback.needsAnalysis`, `selectConsentGatedFinancialResults`).
7. **Existing Schemas & Contracts Reused:** `FinancialCalculationRun`, `CalculationProvenance`, `CustomerDiscoveryProfile`, `formatInrAmount`, `ONBOARDING_CATEGORIES`, `BrandEmblem`, `ThemeToggle`, `LocaleSwitcher`, `WorkspaceAmbientParticlesCanvas`, `SidebarLighthouseVisual`, `StatusBadge`.
8. **New Schemas / Contracts Proposed:** Uses `F3-A` `supplementalEngineInputsSchema`, `calculationAssumptionsSchema`, `financialEngineService.calculate/listRuns/getRun`.
9. **Backend Dependencies:** Live personalized runs + historical DB audit require `apps/api` Stage 3 endpoints & PostgreSQL `calculation_runs`.
10. **UI/UX & Animation Requirements:** ADR-001 Burgundy/Ivory/Gold/Plum tokens, `Newsreader` financial headings + `Manrope` tabular numerals, subtle Motion reveal cards (`prefers-reduced-motion` compliant), Recharts series colored exclusively in approved ADR-001 colors (`#713B4A`, `#D8B991`, `#80617C`, `#9E566A`). Frozen F2-B dashboard layout/colors/animations stay 100% untouched.
11. **Accessibility Requirements:** Skip link `#main-content`, semantic `<table>` / `<dl>` data mirror alongside SVG charts, full keyboard drawer/tabs, focus ring tokens (`--nsr-focus-ring`), WCAG 2.2 AA verified in Light & Dark modes.
12. **Responsive Requirements:** Zero horizontal overflow across `1440×900`, `768×1024`, and `390×844`; mobile drawer matching `CustomerSettingsShell`; tables convert cleanly or scroll within bounded accessible containers.
13. **Tests:**
    - `Vitest` (`financial-needs-f3b.test.tsx` + `customer-dashboard.test.tsx`): consent-paused state, empty/synthetic fallback disclosure, `Unknown` employer cover warning, illiquid real estate exclusion visibility, supplemental input recalculation, history run switching, live failure error banner, and `/dashboard` `"My Financial Health"` & `"View Full Analysis"` `href="/needs-analysis"` verification.
    - `Playwright` (`customer-financial.spec.ts` + `customer-dashboard.spec.ts`): start at `/dashboard` -> click `"My Financial Health"` / `"View Full Analysis"` -> `/needs-analysis` -> reload page -> `"Back to Dashboard"` & browser Back -> Light/Dark `axe-core` scan (`0` violations), multi-viewport zero overflow, keyboard navigation, and full `/dashboard` regression.
14. **Acceptance Criteria (8-Point Mandatory Definition of Completion):** Route implemented (`FIN-001`), zero calculation math in UI, `/dashboard` entry points wired (zero obsolete Needs modal), working dashboard-to-feature & return navigation + refresh resilience, shared customer context & consent enforcement verified, WCAG 2.2 AA & responsive checks passed, frozen `/dashboard` regression passed, and Traceability Matrix updated.
15. **Dependencies & Risks:** Depends on `F3-A` owner approval; risk of `Recharts` SVG sizing mismatch in JSDOM (`Vitest`) — mitigate via shared responsive wrapper/mock measurement fallback in unit tests while testing real rendered SVG in Playwright.
16. **Explicit Exclusions:** Does not build `/needs-analysis/scenarios`, `/future-shield`, product recommendations (`/recommendations`), or PolicyLens (`/policy-lens`).

---

### Sub-Stage F3-C — Financial Scenarios & Affordability (`FIN-002`) & Immediate Dashboard Integration
1. **Stage Identifier:** `F3-C — Financial Scenarios & Affordability (/needs-analysis/scenarios · FIN-002) & Dashboard Wiring`
2. **Objectives:** Deliver coverage, tenure, and stated-budget affordability scenario comparison powered by `compareScenarios`, and immediately wire dashboard scenario/affordability navigation from `/dashboard` -> `/needs-analysis/scenarios`.
3. **Customer Journey:** From `/dashboard` `"Scenarios & Affordability"` action (sidebar link / `ProtectionSnapshotBar` `"Compare Scenarios"` action) OR from `/needs-analysis` -> `/needs-analysis/scenarios` -> adjust stated `annualPremiumBudgetInr` & tenures -> inspect side-by-side matrix, non-guarantee caveats & static-fixture baseline disclosure -> refresh route cleanly -> navigate to `/needs-analysis` or `"Back to Dashboard"`.
4. **Exact Routes:** `apps/web/src/app/(customer-financial)/needs-analysis/scenarios/page.tsx` (plus `/dashboard` entry wiring).
5. **Pages & Components:**
   - `ScenariosAffordabilityExperience.tsx`
   - `BudgetAffordabilityHeader.tsx` (`AffordabilityGauge`, stated annual premium budget editor validated via `Zod`, `BudgetCaveatBanner` explicitly warning against crisis-proof affordability assumptions)
   - `CoverageVsPremiumChartCard.tsx` (`Recharts` multi-tenure coverage vs indicative premium band chart)
   - `PolicyTenureComparisonTable.tsx` (sortable/selectable side-by-side matrix with delta badges vs baseline & explicit `syn-calc-001` baseline disclosure when `runId` differs)
   - `SavedScenariosComparisonDrawer.tsx` (pinned comparison snapshots & plain-language explanation cards).
   - **Narrowly Scoped `/dashboard` Link Updates:** `CustomerWorkspaceShell.tsx` (add `"Scenarios & Affordability"` -> `/needs-analysis/scenarios` inside `EXPLORE_SIDEBAR_LINKS`, verified unclipped at `1440×900`), `ProtectionSnapshotBar.tsx` (add subtle `"Compare Scenarios"` link alongside `"View Full Analysis"` or inside header action without redesigning cards), and `FeaturePreviewModal.tsx` (removing `"launches in Stage F3"` scenario notice).
6. **Data Requirements:** Active `FinancialCalculationRun` baseline + stated `annualPremiumBudgetInr` + selected tenures (`15 / 20 / 28 / 35` or user-picked `5–50`) + assumption profile (`conservative | baseline | extended_horizon`), consuming `capabilityFeedback.scenarios` and `selectConsentGatedFinancialResults`.
7. **Existing Schemas & Contracts Reused:** `FinancialCalculationRun`, `discoveryProfileInputSchema` (`preferredPolicyDurationYears: 5–50`, `annualPremiumBudgetInr >= 0`), `FinancialWorkspaceShell`.
8. **New Schemas / Contracts Proposed:** Uses `F3-A` `scenarioComparisonRequestSchema`, `ScenarioComparisonResult`, `financialEngineService.compareScenarios()`.
9. **Backend Dependencies:** Indicative real-product pricing ranges + deterministic scenario comparison require Stage 3/4/6 FastAPI & verified catalog rules; mock mode marks all indicative premium bands as **`Synthetic Indicative Range — Not an Insurer Quote`**.
10. **UI/UX & Animation Requirements:** Distinct horizontal control strip + comparative visual matrix layout; smooth transition bars respecting `useReducedMotion()`; zero changes to F2-B dashboard layout, colors, or cards.
11. **Accessibility Requirements:** Accessible table headers (`scope="col"`/`scope="row"`), radio/toggle group ARIA attributes, explicit non-color status badges (`Within Budget` / `Stretched` / `Exceeds Budget` / `Budget Not Provided`), screen-reader table summary matching chart values.
12. **Responsive Requirements:** `1440×900`, `768×1024`, `390×844` zero overflow; comparison columns collapse into accessible stacked comparison cards on mobile viewports (`< 640px`).
13. **Tests:**
    - `Vitest` (`financial-scenarios-f3c.test.tsx` + `customer-dashboard.test.tsx`): stated budget validation, zero-budget/missing-budget prompt state, `within_budget` / `stretched` / `exceeds_budget` rendering, scenario save/history, non-guarantee disclaimer & baseline disclosure, live API failure (`404`/`TypeError`/headers), and `/dashboard` `"Scenarios & Affordability"` links.
    - `Playwright` (`customer-financial.spec.ts` + `customer-dashboard.spec.ts`): `/dashboard` -> `/needs-analysis/scenarios` -> reload -> `/needs-analysis` -> `/dashboard` E2E journey, Light/Dark WCAG 2.2 AA (`0` violations), mobile responsiveness, and `/dashboard` regression.
14. **Acceptance Criteria (8-Point Mandatory Definition of Completion):** Complete `FIN-002` + immediate `/dashboard` wiring, zero browser arithmetic, explicit non-guarantee caveat, 100% chart-to-table numeric parity, shared context & consent enforcement, responsive/a11y/dashboard regression verified, and Traceability Matrix updated.
15. **Dependencies & Risks:** Depends on `F3-A` & `F3-B` (`FinancialWorkspaceShell`); risk of confusing users into thinking synthetic indicative premiums are guaranteed quotes — mitigated by mandatory quote disclaimer and `mock_adapter` provenance badge.
16. **Explicit Exclusions:** No individual insurer product filtering or hard-filter suitability audit (belongs to `PROD-003..005` in Stage F4).

---

### Sub-Stage F3-D — FutureShield Sensitivity Simulator (`FIN-003`) & Immediate Dashboard Integration
1. **Stage Identifier:** `F3-D — FutureShield Hypothetical Sensitivity (/future-shield · FIN-003) & Dashboard Wiring`
2. **Objectives:** Deliver NaviSuRe's signature FutureShield interactive stress-testing experience and immediately replace `/dashboard`'s `"Stage F3 · Upcoming"` FutureShield preview triggers with live navigation to `/future-shield`.
3. **Customer Journey:** From `/dashboard` click `"FutureShield"` (sidebar or `ExploreNaviSuReGrid` card) OR from `/needs-analysis` -> `/future-shield` -> inspect active baseline & consent guard -> adjust stress sliders/inputs (`Income Shock %`, `Expense Rise %`, `Tenure Years`, `Proposed Cover INR`) or apply presets -> compare before-vs-after monthly cashflow cushion & protection shortfall -> save/remove stress snapshot -> refresh route cleanly -> return to `/dashboard` or `/needs-analysis`.
4. **Exact Routes:** `apps/web/src/app/(customer-financial)/future-shield/page.tsx` (plus `/dashboard` FutureShield wiring).
5. **Pages & Components:**
   - `FutureShieldExperience.tsx`
   - `HypotheticalAnalysisDisclaimer.tsx` (`isHypotheticalSensitivityOnly: true` prominent guardrail banner)
   - `FutureShieldControlsPanel.tsx` (`IncomeExpenseShockSliders`, synchronized accessible range + exact numeric inputs, curated presets, Zod bounds validation via `futureShieldInputSchema`)
   - `ShortfallComparisonChartCard.tsx` (`Recharts` baseline vs stressed cashflow surplus & shortfall visual)
   - `BeforeAfterSummaryGrid.tsx` (`monthlySurplusBeforeInr`, `monthlySurplusAfterInr`, `baselineShortfallInr`, `stressedShortfallInr`, `premiumAffordabilityFlag`, assumptions & limitations list)
   - `SavedStressScenariosList.tsx` (compare/remove multiple sensitivity presets side-by-side).
   - **Narrowly Scoped `/dashboard` Link Updates:** `CustomerWorkspaceShell.tsx` (`EXPLORE_SIDEBAR_LINKS` `"FutureShield"` -> `<Link href="/future-shield">`), `ExploreNaviSuReGrid.tsx` (`"FutureShield"` card -> `<Link href="/future-shield">`, removing `"Stage F3 · Upcoming"` badge), `FeaturePreviewModal.tsx` (updating `"futureshield"` modal copy/link).
6. **Data Requirements:** Baseline `CustomerDiscoveryProfile` / `FinancialCalculationRun` + validated `FutureShieldScenarioInput`, strictly reading `capabilityFeedback.futureShield` and `selectConsentGatedFinancialResults`.
7. **Existing Schemas & Contracts Reused:** `futureShieldInputSchema`, `FutureShieldScenarioInput`, `FutureShieldScenarioResult`, `FinancialWorkspaceShell`.
8. **New Schemas / Contracts Proposed:** Uses `F3-A` `futureShieldService.simulate()`, `SavedSensitivityRun`, `removeSavedSensitivityRun`.
9. **Backend Dependencies:** Live Python sensitivity execution & `scenario_runs` DB persistence require Stage 3/7 FastAPI endpoints; mock mode surfaces `dataOrigin: "mock_adapter"` and `assumptionsAndLimitations`.
10. **UI/UX & Animation Requirements:** Distinct FutureShield control-deck composition anchored by subtle warm sunrise accent palette (consistent with F2-B's FutureShield card identity), smooth animated surplus/shortfall transitions honoring `prefers-reduced-motion`, crisp Light/Dark readability, zero F2-B layout/visual changes.
11. **Accessibility Requirements:** Range sliders paired with exact editable numeric `<input>` controls + `aria-valuetext` (e.g., `"30 percent income reduction"`), keyboard-only preset selection, live-region announcement (`aria-live="polite"`) when stress simulation updates, `0` WCAG 2.2 AA violations.
12. **Responsive Requirements:** Two-column control deck on desktop (`lg:grid-cols-12`) stacking cleanly (`controls -> disclaimer -> charts -> summary -> saved runs`) on tablet & mobile (`390×844`) with zero overflow.
13. **Tests:**
    - `Vitest` (`futureshield-f3d.test.tsx` + `customer-dashboard.test.tsx`): Zod bounds (`0–90%` income shock, `0–150%` expense rise, `5–50` tenure, `₹1L–₹50Cr` cover), `sustainable_in_scenario` / `strained_in_scenario` / `unaffordable_in_scenario` states, mandatory hypothetical disclaimer, saved scenario add/remove (`removeSavedSensitivityRun`), live failure recovery, and `/dashboard` FutureShield links.
    - `Playwright` (`customer-financial.spec.ts` + `customer-dashboard.spec.ts`): `/dashboard` -> `"FutureShield"` -> `/future-shield` -> adjust/save stress run -> reload -> `"Back to Dashboard"` / Back -> Light/Dark `axe-core` scan (`0` violations), mobile responsiveness, and `/dashboard` regression.
14. **Acceptance Criteria (8-Point Mandatory Definition of Completion):** Complete `FIN-003` + immediate `/dashboard` FutureShield wiring (zero `"Stage F3 · Upcoming"` modal left on FutureShield), never implies guaranteed resilience or health/job-loss replacement, shared context & consent enforcement verified, responsive/a11y/dashboard regression passed, and Traceability Matrix updated.
15. **Dependencies & Risks:** Depends on `F3-A` & `F3-B`; risk of mistaking FutureShield stress shortfalls for health/job-loss payout insurance — prevented via explicit inline boundary notices (`HypotheticalAnalysisDisclaimer`).
16. **Explicit Exclusions:** Does not modify landing page's frozen `FutureShieldPreview` marketing component (`F1.3`), nor F4 `PolicyLens` / `Find My Insurance` / `Compare Plans` cards.

---

### Sub-Stage F3-E — Cross-Feature End-to-End Integration, Multimodal QA & Consolidated Acceptance
1. **Stage Identifier:** `F3-E — End-to-End Cross-Feature QA, Accessibility Verification & F3 Closure Audit`
2. **Objectives:** Verify all F3 features (`F3-A`–`F3-D`) operate as one seamless Customer Workspace extension starting from `/dashboard`, confirm zero remaining `"Stage F3 · Upcoming"` dead modals, validate full regression across all frozen stages (`F0`–`F2-C`, `F4`), and complete final documentation & Feature-to-Dashboard Traceability Matrix sign-off.
3. **Exact Files Audited & Tests Executed:**
   - Verify F4 destinations (`Find My Insurance`, `Compare Plans`, `PolicyLens`) inside `/dashboard` remain untouched on their F4 preview paths.
   - Full `Playwright` multi-page E2E suite (`customer-dashboard.spec.ts` + `customer-financial.spec.ts`): `Dashboard -> Needs Analysis -> Scenarios & Affordability -> FutureShield -> Refresh Route -> Privacy Consent Revoke/Restore -> Back to Dashboard` across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) drawers in Light & Dark Mode with `prefers-reduced-motion`.
   - Complete verification suite (`next typegen`, `pnpm typecheck`, `pnpm lint`, full `Vitest`, `pnpm build`, full `Playwright` across every stage `F0`–`F3`).

---

## 9. Complete Planned File Inventory

### 9.1 New Files to Create (During Authorized Implementation Only)
- **Route Group & Pages (`apps/web/src/app/(customer-financial)/`):**
  - `apps/web/src/app/(customer-financial)/layout.tsx`
  - `apps/web/src/app/(customer-financial)/needs-analysis/page.tsx`
  - `apps/web/src/app/(customer-financial)/needs-analysis/scenarios/page.tsx`
  - `apps/web/src/app/(customer-financial)/future-shield/page.tsx`
- **Feature Domain Modules (`apps/web/src/features/financial-intelligence/`):**
  - `model/financialIntelligenceTypes.ts`
  - `model/financialIntelligenceSchemas.ts`
  - `model/hydrateCustomerEngineDraft.ts`
  - `services/financialIntelligenceAdapter.ts`
  - `store/useFinancialIntelligenceStore.ts`
  - `components/FinancialWorkspaceShell.tsx`
  - `components/NeedsAnalysisExperience.tsx`
  - `components/needs/HlvVsNeedsComparisonHero.tsx`
  - `components/needs/AssetsLiabilitiesBridgeCard.tsx`
  - `components/needs/MissingDataAndConsentCard.tsx`
  - `components/needs/AssumptionsMethodologyPanel.tsx`
  - `components/needs/CalculationHistoryPanel.tsx`
  - `components/ScenariosAffordabilityExperience.tsx`
  - `components/scenarios/BudgetAffordabilityHeader.tsx`
  - `components/scenarios/CoverageVsPremiumChartCard.tsx`
  - `components/scenarios/PolicyTenureComparisonTable.tsx`
  - `components/scenarios/SavedScenariosComparisonDrawer.tsx`
  - `components/FutureShieldExperience.tsx`
  - `components/futureshield/HypotheticalAnalysisDisclaimer.tsx`
  - `components/futureshield/FutureShieldControlsPanel.tsx`
  - `components/futureshield/ShortfallComparisonChartCard.tsx`
  - `components/futureshield/BeforeAfterSummaryGrid.tsx`
  - `components/futureshield/SavedStressScenariosList.tsx`
- **Automated Tests & Documentation:**
  - `apps/web/src/test/financial-intelligence-f3a.test.tsx`
  - `apps/web/src/test/financial-needs-f3b.test.tsx`
  - `apps/web/src/test/financial-scenarios-f3c.test.tsx`
  - `apps/web/src/test/futureshield-f3d.test.tsx`
  - `apps/web/e2e/customer-financial.spec.ts`
  - `docs/design/demos/financial-intelligence-f3/README.md` (+ Light/Dark desktop & mobile screenshots once verified)

### 9.2 Frozen-Stage Protection & Narrow Dashboard-Wiring Boundaries
- **Strictly Untouched Throughout F3:** `F0`, `F1` (`/`), `F2` (`/login`), `F3` (`/register`), `F4-A..D` (`/onboarding`), `F2-A` (`customerSettingsSchemas.ts`, `customerWorkspaceAdapter.ts`, `useCustomerWorkspaceStore.ts`, `CustomerWorkspaceNav.tsx`), `F2-C` (`/onboarding/consent`, `/settings/privacy`, `/settings/account`), plus F2-B `/dashboard` layout, sidebar styling, lighthouse, hero artwork/particles, Explore cards visuals, colors, and typography.
- **Narrowly Scoped `/dashboard` Entry-Point Wiring (Per Mandatory Dashboard-First Rule):**
  - `F3-B`: Updates ONLY `"My Financial Health"` & `"View Full Analysis"` click/link targets (`CustomerWorkspaceShell.tsx`, `ExploreNaviSuReGrid.tsx`, `ProtectionSnapshotBar.tsx`, `FeaturePreviewModal.tsx`) to navigate directly to `/needs-analysis`.
  - `F3-C`: Wires `/needs-analysis/scenarios` entry in `CustomerWorkspaceShell.tsx` (`EXPLORE_SIDEBAR_LINKS`) / `ProtectionSnapshotBar.tsx` + `FeaturePreviewModal.tsx`.
  - `F3-D`: Updates ONLY `"FutureShield"` click/link targets (`CustomerWorkspaceShell.tsx`, `ExploreNaviSuReGrid.tsx`, `FeaturePreviewModal.tsx`) to navigate directly to `/future-shield`.
  - F4 cards (`Find My Insurance`, `Compare Plans`, `PolicyLens`) keep their existing F4 modal destinations untouched until Stage F4.

---

## 10. Comprehensive Testing & Mandatory 8-Point Completion Criteria

Every user-facing F3 sub-stage (`F3-B`, `F3-C`, `F3-D`) and final `F3-E` sign-off MUST satisfy all 8 criteria before being marked complete:
1. Feature implementation completed without client-side financial formulas.
2. Correct `/dashboard` entry point mapped and updated (zero obsolete `"Stage F3 · Upcoming"` modal left on implemented features).
3. Working `/dashboard` -> feature route navigation verified in Playwright (desktop + mobile drawer) and route refresh verified without broken navigation.
4. Working feature -> `/dashboard` (`Back to Dashboard` + browser Back) return navigation verified.
5. Shared customer context preserved (`useOnboardingStore` + `useCustomerWorkspaceStore` + `useFinancialIntelligenceStore`, zero duplicate profiles/state).
6. Consent-aware behavior verified (`financial_analysis` pause/restore via `selectConsentGatedFinancialResults`).
7. Responsive (`1440×900`, `768×1024`, `390×844` zero overflow) and WCAG 2.2 AA (`@axe-core/playwright` `0` violations in Light & Dark Mode + keyboard navigation + `prefers-reduced-motion`) verified.
8. Frozen-stage regression testing passed (`next typegen`, `pnpm typecheck`, `pnpm lint`, full `Vitest`, `pnpm build`, and full `Playwright` suite including frozen `/dashboard` tests).

---

## 11. Implementation Status, Owner Clarifications & Remaining Decisions

### 11.1 Stage F3-A Completion & Audit Remediation Record (`APPROVED AND FROZEN — OWNER APPROVED`, `13 December 2026`)
- **Implemented Files (Isolated Under `apps/web/src/features/financial-intelligence/` & `apps/web/src/test/`):**
  - `apps/web/src/features/financial-intelligence/model/financialIntelligenceTypes.ts`
  - `apps/web/src/features/financial-intelligence/model/financialIntelligenceSchemas.ts`
  - `apps/web/src/features/financial-intelligence/model/hydrateCustomerEngineDraft.ts`
  - `apps/web/src/features/financial-intelligence/services/financialIntelligenceAdapter.ts`
  - `apps/web/src/features/financial-intelligence/store/useFinancialIntelligenceStore.ts`
  - `apps/web/src/test/financial-intelligence-f3a.test.tsx` (`7/7` comprehensive assertions passed)
- **Audit Remediations Applied & Verified:**
  1. **Synthetic Fixture Attribution Integrity:** Removed hybrid fixture overwrites of `recommendedTenureYears` (`32`-year `extended_horizon` preserved) and `syn-profile-001` provenance; session disclosures & employer-cover unknown portability warnings live inside `customerSessionNotices` clarifying numeric outputs reflect a static synthetic fixture rather than customer-computed values.
  2. **Scenario Honesty:** Arbitrary requested tenures (e.g., `25` yrs) never silently fall back to unrelated fixtures — partial overlaps populate `unavailableTenures` and zero-match requests return an explicit `failed` unavailable state; `coverageFocus` (`balanced_needs`, `gap_closing`, `hlv_full`) uses dedicated internally consistent fixture catalogs.
  3. **Live Provenance Contract Validation:** Enforced Zod live response validation (`liveFinancialCalculationRunSchema`, `liveScenarioComparisonSchema`, `liveFutureShieldResponseSchema`) across all 5 service calls (`calculate`, `listRuns`, `getRun`, `compareScenarios`, `simulate`), rejecting `computedBy !== "python_deterministic_engine"` / mock versions (`502`) and normalizing `syntheticLabel: null` + `isAuthoritativeLiveResult: true`.
  4. **Complete F4/F2-C Hydration & Partial-Name Guard:** Hydrated all 26 F4 fields (`dateOfBirth`, `cityAndLocation`, `incomeSource`, `maritalStatus`, `dependentRelationships`, `dependentAgeSummary`, `financialSupportLevel`, `incomeFrequency`, `loanType`, etc.) using status-preserving `EngineTypedFieldState<T>`, tracked `dateOfBirth.status === "unknown"`, and suppressed synthetic default names on partial drafts.
  5. **Schema & Store Isolation:** Enforced unique `tenuresYears` arrays, mandatory non-health/job-loss acknowledgment at `calculate` submission time without blocking drafts, scoped `capabilityFeedback` + `clearFeedback()`, monotonic non-colliding saved IDs, and `selectConsentGatedFinancialResults` + automatic purge on `consent_paused`.
- **Observed Verification Results (Post-Final Edit):**
  - `next typegen`: **Passed**
  - `pnpm typecheck`: **Passed** (`0` errors across all 5 packages + `apps/web`)
  - `pnpm lint`: **Passed** (`eslint .`, `0` errors, `0` warnings)
  - `pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=20000`: **18 passed (18)** files, **74 passed (74)** tests (`7/7` in `financial-intelligence-f3a.test.tsx`)
  - `pnpm build`: **Passed** (Next.js `16.5.1` Turbopack)

### 11.2 Mandatory Implementation & QA Guardrails for `F3-B` through `F3-D`
1. **Scenario Baseline Fixture Attribution (`F3-C`):** Mock scenario comparison views must conspicuously disclose when indicative option bands derive from the static baseline fixture (`syn-calc-001` / `syn-profile-001`) if the customer inspects another selected `runId`.
2. **Scoped Feedback & Consent-Gated Selectors (`F3-B`–`F3-D`):** All F3 UI views must strictly consume `capabilityFeedback[scope]` (`needsAnalysis`, `history`, `scenarios`, `futureShield`) and `selectConsentGatedFinancialResults` — never reading legacy top-level `requestStatus` or un-gated cached results after consent revocation.
3. **Expanded Request Header, Network Error & Store Helper Tests (`F3-B`–`F3-D` QA):** Add explicit assertions for live `POST` `Accept`/`Content-Type` headers on `/scenarios/compare` and `/future-shield/simulate`, live `404` & `fetch` network rejection (`TypeError`), mixed-case `"MOCK"` live engine-version rejection, and `purgeUnconsentedCachedResults` / `removeSavedSensitivityRun` store helpers.

### 11.3 Consolidated Stage F3 (`F3-B` through `F3-E`) Formal Closure Record (`APPROVED AND FROZEN — OWNER APPROVED`, `13 December 2026`)
- **Freeze Scope (`F3-A` through `F3-E`):** All Stage F3 frontend sub-stages (`F3-A` Foundation, `F3-B` Needs Analysis `/needs-analysis`, `F3-C` Scenarios & Affordability `/needs-analysis/scenarios`, `F3-D` FutureShield `/future-shield`, `F3-E` Dashboard-First Wiring, Cross-Feature QA & Minor Visual Remediation) are formally **APPROVED AND FROZEN** (`13 December 2026`) and must not be reopened without explicit owner authorization.
- **Completed Routes & Components:**
  - Shared Shell & Hook: `FinancialWorkspaceShell`, `apps/web/src/app/(customer-financial)/layout.tsx`, `useHydratedFinancialContext`, `formatFinancialDisplay.ts`
  - **F3-B (`FIN-001` · `/needs-analysis`):** `NeedsAnalysisExperience`, `HlvVsNeedsComparisonHero`, `AssetsLiabilitiesBridgeCard` (Recharts bar chart + parity table + illiquid real estate exclusion + employer cover portability warning), `MissingDataAndConsentCard`, `AssumptionsMethodologyPanel`, `CalculationHistoryPanel`
  - **F3-C (`FIN-002` · `/needs-analysis/scenarios`):** `ScenariosAffordabilityExperience`, `BudgetAffordabilityHeader`, `CoverageVsPremiumChartCard` (with inline `Proposed Cover` / `Residual Gap` swatch legend), `PolicyTenureComparisonTable`, `SavedScenariosComparisonDrawer`
  - **F3-D (`FIN-003` · `/future-shield`):** `FutureShieldExperience`, `HypotheticalAnalysisDisclaimer`, `FutureShieldControlsPanel`, `BeforeAfterSummaryGrid`, `ShortfallComparisonChartCard` (`Baseline`/`Stressed` & `Before`/`After Stress` mobile-readable X-axis labels), `SavedStressScenariosList`
  - **Dashboard-First Wiring (`/dashboard`):** Updated `CustomerWorkspaceShell.tsx`, `ExploreNaviSuReGrid.tsx`, `ProtectionSnapshotBar.tsx`, and `FeaturePreviewModal.tsx` so `"My Financial Health"`, `"View Full Analysis"`, `"Scenarios & Affordability"`, `"Compare Scenarios"`, and `"FutureShield"` link directly to `/needs-analysis`, `/needs-analysis/scenarios`, and `/future-shield` (preserving frozen F4/F5/F6 cards and frozen F2-B visual design).
- **Verified Post-Final-Edit Frontend Test Coverage:**
  - `pnpm --filter @navisure/web exec next typegen`: **Passed** (`✓ Types generated successfully`)
  - `pnpm typecheck`: **Passed** (`0` errors across all 5 packages + `apps/web`)
  - `pnpm lint`: **Passed** (`$ eslint .` — `0` errors, `0` warnings)
  - Vitest (`pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=20000`): **Passed 21/21 files, 81/81 tests** (`financial-intelligence-f3a.test.tsx` `7/7`, `financial-needs-f3b.test.tsx` `3/3`, `financial-scenarios-f3c.test.tsx` `2/2`, `futureshield-f3d.test.tsx` `2/2`, `customer-dashboard.test.tsx` `3/3`, plus `64` frozen F0–F4-D / F2-C tests)
  - `pnpm build`: **Passed** (Next.js `16.5.1` Turbopack, `16` App Router routes)
  - Playwright E2E + WCAG 2.2 AA (`pnpm --filter @navisure/web exec playwright test --workers=1`): **Passed 36/36 tests (4.5m)** — `customer-financial.spec.ts` (`3/3`), `customer-dashboard.spec.ts` (`3/3`), `customer-settings.spec.ts` (`2/2`), plus all `28` F1–F4 regression suites, `@axe-core/playwright` `0` violations across Light & Dark mode, and zero horizontal overflow across `1440×900`, `768×1024`, and `390×844`.
- **Responsive Visual Evidence:** [`docs/design/demos/financial-intelligence-f3/README.md`](../design/demos/financial-intelligence-f3/README.md) (`20` visually inspected captures across Desktop `1440×900`, Tablet `768×1024`, and Mobile `390×844` in Light & Dark modes).
- **Outstanding Backend, Database, Python Engine & Production Dependencies (`ramaraju-backend`, `nikhil-database`, Stages 2 / 3 / 7 / F8):**
  - **Deterministic Python Financial Engine (`ramaraju-backend`, Stage 3 / Stage 7):** Authoritative FastAPI endpoints (`POST /api/v1/financial-engine/runs`, `GET /api/v1/financial-engine/runs`, `GET /api/v1/financial-engine/runs/{run_id}`, `POST /api/v1/financial-engine/scenarios/compare`, `POST /api/v1/future-shield/simulate`) returning verified `CalculationProvenance` (`computedBy: "python_deterministic_engine"`, `dataOrigin: "live_verified"`, non-mock `engineVersion`).
  - **PostgreSQL / Supabase Schema, Persistence & RLS (`nikhil-database`, Stages 2 / 3 / 7):** Migrations, constraints, and row-level security policies for `calculation_runs`, `scenario_runs`, `assets`, `liabilities`, `goals`, and `consents` (replacing in-memory session storage across browser reloads).
  - **Production Integration (`Stage 2 / F8`):** Authenticated JWT session propagation, server-side `financial_analysis` consent verification, advisor read-only scoped access to customer runs, and environment activation of `NEXT_PUBLIC_SERVICE_MODE=live` with `NEXT_PUBLIC_API_BASE_URL`.
