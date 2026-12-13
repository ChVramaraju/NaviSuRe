# Stage F4-C Demo — Financial Responsibilities & Existing Life Insurance Protection

**Stage:** `F4-C` (**Implemented & Verified · Pending Owner Visual/Functional Approval — NOT Frozen Yet**)  
**Branch:** `sanjit-frontend-deployment`  
**Service Mode:** `NEXT_PUBLIC_SERVICE_MODE=mock` (Local Preview · no live Gemini, LangGraph, cloud Voice AI, or database persistence)

---

## 1. Scope Implemented & Approved Decisions Applied

- **Category C — Financial Responsibilities (`FinancialResponsibilitiesForm` + `onboardingF4CSchemas`):**
  - Collects approximate monthly income (INR) and income frequency (`Monthly`, `Annual / Lumpsum`, `Irregular / Variable`), approximate monthly household expenses (INR), **Q1 combined/primary loan summary** (`hasExistingLoans`, `loanType`, `outstandingLoanBalanceInr`, `monthlyEmiInr`), and major future financial responsibilities/goals + horizon (`1–50` years, `None`, or `Unknown`).
  - Enforces explicit `Known Value`, `Explicitly Zero (₹0)`, `Unknown (Not ₹0)`, and `Not Applicable` state discrimination.
- **Category D — Existing Life Insurance Protection (`ExistingProtectionForm` + `onboardingF4CSchemas`):**
  - Collects individual life insurance held, employer-provided life cover, approximate total life coverage (INR), and policy status (`Active`, `Lapsed / Grace Period`, `Paid-Up / Maturing Soon`, `Unknown`, `Not Applicable`).
  - **Q2 Unknown Employer Cover:** Customers carrying employer life cover who do not know the sum assured can mark coverage `Unknown (Never ₹0)` and proceed cleanly without coercing `Unknown` to `₹0`.
- **Dual-Mode AI & Shared Record Sync (`mockExtractionAdapter` + `ConversationalOnboardingShell` + `SharedReviewFoundation`):**
  - Isolated `mockExtractionAdapter.ts` (`Mock Extractor · Review First`) parses Indian-scale currency phrasing (`"sixty thousand"`, `"eighty thousand"`, `"twenty lakhs"`, `"home loan"`, `"employer life cover"`, `"don't know"`) across Categories `A`–`D` into confirmation cards.
  - Authoritative manual answers remain protected behind explicit `Conflict with saved manual answer` confirmation prompts; both Guided Text and Talk to NaviSuRe populate the exact same `useOnboardingStore` record and `SharedReviewFoundation` panel.
- **Q3 Global Stage-Label Correction (Narrowly Scoped):**
  - `Stage F0 Foundation` -> `Local Preview Environment` (`apps/web/src/components/shared/synthetic-notice-banner.tsx`)
  - `Pre-F1 Visual Reference Gate` -> `Synthetic Preview Mode` (`apps/web/src/components/shared/synthetic-notice-banner.tsx`)
  - `Stage F0 Foundation Shell · WCAG 2.2 AA Target` -> `NaviSuRe Workspace Shell · WCAG 2.2 AA Target` (`apps/web/src/components/layout/app-shell.tsx`)
- **Zero Premature Calculations or Scope Creep:** No HLV, Needs Approach, protection-gap, affordability, or insurance recommendation math runs in `F4-C`; Stage `F4-D` remains deferred until explicit approval.

---

## 2. Verification Results

- `pnpm typecheck`: **Passed** (`exit 0`)
- `pnpm lint`: **Passed** (`exit 0`)
- `pnpm --filter @navisure/web exec vitest run --maxWorkers=2`: **Passed** (`13/13` test files, `52/52` tests passed, including controlled A–D `0 -> 7 -> 13 -> 22 -> 26 / 26` Shared Progress tests)
- `pnpm build`: **Passed** (`exit 0`)
- `$env:PLAYWRIGHT_PORT="3100"; $env:NO_PROXY="127.0.0.1,localhost"; pnpm --filter @navisure/web exec playwright test --workers=1`: **Passed** (`28/28` passed, including F4-C Guided Text C & D, Q1 loan, Q2 Unknown employer cover, `0 -> 7 -> 13 -> 22 -> 26 / 26` E2E counter sync across Guided Text / Shared Review / Talk to NaviSuRe, Voice/Text C & D INR extraction & conflict guard, Light & Dark Mode WCAG 2.2 AA `axe-core` `0` violations, and `0` horizontal overflow across desktop/tablet/mobile)

---

## 3. Browser Visual Captures & Shared Progress Before/After Evidence

### Desktop — Light & Dark Mode

- **Category C (Financial Responsibilities) — Light Mode:**  
  ![Category C Responsibilities Desktop Light](./assets/f4-c-responsibilities-desktop-light.png)
- **Category C (Financial Responsibilities) — Dark Mode:**  
  ![Category C Responsibilities Desktop Dark](./assets/f4-c-responsibilities-desktop-dark.png)
- **Shared Progress Audit — Category D BEFORE Save (`9 of 26`, Category C saved only) — Light Mode:**  
  ![Category D Progress Before Save](./assets/f4-c-progress-before-d-save-light.png)
- **Category D AFTER Saving Protection Details (`13 of 26 total fields captured`, Q2 Employer Unknown Cover) — Light Mode:**  
  ![Category D Protection Desktop Light](./assets/f4-c-protection-desktop-light.png)
- **Category D AFTER Saving Protection Details (`13 of 26 total fields captured`) — Dark Mode:**  
  ![Category D Protection Desktop Dark](./assets/f4-c-protection-desktop-dark.png)
- **Controlled Full A–D Journey After Shared Review Reopen (`26 of 26 total fields captured`) — Light Mode:**  
  ![Controlled Full A-D 26 of 26 Progress](./assets/f4-c-progress-full-26-light.png)
- **Shared Review Convergence (Categories A–D in Sync) — Light Mode:**  
  ![Shared Review Desktop Light](./assets/f4-c-review-desktop-light.png)
- **Talk to NaviSuRe C/D Extraction & Conflict Guard — Dark Mode:**  
  ![Voice Extraction & Conflict Guard Dark](./assets/f4-c-voice-extract-desktop-dark.png)

### Mobile (`390×844`) — Light & Dark Mode

- **Category C Mobile — Light Mode:**  
  ![Category C Mobile Light](./assets/f4-c-responsibilities-mobile-light.png)
- **Category D Mobile (Explicitly Zero Cover State) — Dark Mode:**  
  ![Category D Mobile Dark](./assets/f4-c-protection-mobile-dark.png)
