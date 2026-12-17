# NaviSuRe — Stage F6 Advisor Portal Master Architecture & Implementation Plan

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **Competition:** ZENITH 2K26 · **Problem Statement:** BFSI-02  
**Milestone:** `ADR-002 Stage F6 — Advisor Portal` (`ADV-002`, `ADV-003`)  
**Execution Status:** **APPROVED AND FROZEN — OWNER APPROVED (`13 December 2026` · Visual Refinement Complete & Verified)**  
**Approved Owner Decisions Incorporated:** `ADV-Q1` (Read-Only Customer Booking Projection + Dedicated Store), `ADV-Q2` (Independent `AdvisorWorkspaceShell`), `ADV-Q3` (Dev/Local-Preview-Only Persona & `403` Switcher + Strict Production Server RBAC), `ADV-Q4` (Full 9-Language `advisorPortal` Parity Across `en..gu`)

---

## Clear Layer Classification Across NaviSuRe

| Layer | Exact Scope & Boundary | Modification Policy |
|---|---|---|
| **A. Existing Implemented Functionality (Frozen)** | Customer Workspace (`F0`, `F1`, `F2`, `F3`, `F4-A..D`, `F2-A..C`, `F3 FIN-001..003`, `INS-F4`, `CW-1..CW-6 + 9-Language I18N UI-005`), including customer-side `/advisors` & `/appointments` (`ADV-001`), `useAdvisorConnectionStore`, `PolicyLens`, and `UnifiedAiAdvisor`. | **FROZEN READ-ONLY** — Zero edits to existing Customer Workspace UI, business logic, stores, or tests. |
| **B. Existing Reusable Infrastructure** | `@navisure/design-tokens` (`ADR-001` Light & Dark tokens), `@navisure/shared-config` (`ROUTE_GROUPS.advisor`, `SUPPORTED_LOCALES`, `APP_ROLES`), `@navisure/shared-types` (`AdvisorDirectoryEntry`, `AvailabilitySlot`, `AppointmentRecord`, `ConsentPurpose`, `DataOrigin`), `@navisure/shared-schemas`, `@navisure/api-client` (`ApiConflictError`, `ApiForbiddenError`, `apiFetchJson`), `Button`, `Card`, `StatusBadge`, `BrandEmblem`, `ThemeToggle`, `LocaleSwitcher`, `useAppMessages`, `locale-formatting.ts`, `WorkspaceAmbientParticlesCanvas`, `SidebarLighthouseVisual`, `SettingsHeroSparkleLayer`, `SYNTHETIC_ADVISORS` (15 fixtures), `MOCK_ADVISOR_SLOTS`. | **REUSE AS-IS** (additive shared schemas/messages permitted without breaking customer contracts). |
| **C. New Functionality to Build (`Stage F6`)** | Dedicated `(advisor)` workspace shell (`AdvisorWorkspaceShell`), 5 Advisor routes (`/advisor/dashboard`, `/advisor/onboarding`, `/advisor/profile`, `/advisor/calendar`, `/advisor/appointments`), `useAdvisorPortalStore` + `advisorPortalAdapter`, strictly consented read-only customer brief projection (`buildConsentedCustomerBrief`), dev/mock-only persona & `403` RBAC preview control, overlap-safe IST calendar editor, appointment triage & alternative-slot workflow, structured follow-up composer, `advisorPortal` i18n keys (`9` locales), Vitest + Playwright E2E + visual gallery. | **NEW UNDER STAGE F6 (`ADV-F6-A`..`ADV-F6-E`)** — Pending owner authorization to start `ADV-F6-A`. |
| **D. Future Live Integrations (Out of Frontend Scope)** | Admin Portal Verification Queue (`Stage F7` / `OPS-002`), FastAPI + PostgreSQL RLS & transactional `SELECT FOR UPDATE` / `EXCLUDE USING gist` slot locks (`Stage 2` & `Stage 8`), Google Calendar OAuth sync (`Stage 8`), real PolicyLens OCR review escalation queues (`Stage 4/6`), live LangGraph `Appointment & Follow-up Agent` (`Stage 7`), cloud telephony Voice AI & Resend/Twilio/n8n transactional outbox (`Stage 9`). | **EXPLICITLY GATED & HONESTLY LABELLED** (`Pending Stage 2/4/6/7/8/9 Integration`). |

---

## 1. Full Feature & Screen Inventory

| Screen / Feature Module | Req ID | Core Capabilities | Status Distinction |
|---|---|---|---|
| **Advisor Dashboard & Workspace Home** | `ADV-003` | Advisor identity/verification status banner, KPI cards (`Open Requests`, `Confirmed Today IST`, `Open IST Slots`, `Follow-Ups Logged`, `Pending Consultations`), Incoming Consultation Requests triage queue, Today's IST Schedule, Consented Customer Brief slide-over drawer, Advisor Notification feed, and honest `403` Unauthorized boundary screen when non-advisor role active. | **New UI (`F6`)** · Powered by mock fixtures + read-only session projection until Stage 8 live DB. |
| **Advisor Onboarding & Credential Intake** | `ADV-002` | Structured registration form: full name, IRDAI/RIA/cert reference field (explicitly labelled demonstration/pending admin verification), license validity dates, city/region, experience (`0–60` years), `SpecializationTagPicker`, `LanguageCoveragePicker` (9 locales), advisory philosophy, and Verification Lifecycle Tracker (`Draft -> Submitted -> Pending Admin Review (OPS-002) -> Verified / Suspended`). Enforces self-verification lock (`verificationStatus` cannot be changed by advisor). | **New UI (`F6`)** · Replaces planned onboarding screen; Admin approval connects in Stage F7/Stage 8. |
| **Advisor Profile & Directory Preview** | `ADV-002` | Edit bio, city/region, guidance approach, spoken languages, and specializations; live read-only `CustomerDirectoryCardPreview` showing exactly how verified vs. unverified advisors appear in Customer `/advisors` directory (`isBooked` lock notice when pending verification). | **New UI (`F6`)** · Previews customer card visually using same metadata structure without altering customer components. |
| **Availability Calendar & IST Slot Manager** | `ADV-003` | Day/week IST calendar view (`Asia/Kolkata`), add custom 30/45/60-min IST slot form, quick recurring IST window generator (e.g., Tue/Thu morning block), strict overlap validation (`startsAt < existingEnd && endsAt > existingStart`), lock preventing deletion of already-booked slots without reschedule/cancel, simulated HTTP `409 Conflict` contention alert, and honest `Google Calendar API Sync: Pending Stage 8/9` status card. | **New UI (`F6`)** · Transactional DB exclusion constraints connect in Stage 8. |
| **Appointments, Triage & Follow-Up Workspace** | `ADV-003` | Multi-tab lifecycle queue (`All`, `Requested`, `Confirmed`, `Rescheduled`, `Completed`, `Cancelled`), `Accept & Confirm` (only if `verificationStatus === "verified"`), `Decline` (requires reason), `Suggest Alternative IST Slot` (sends non-destructive `alternative_suggested` update + open slot list), `Reschedule` (with `409` auto-refresh recovery), `Cancel with Reason`, and **Post-Consultation Follow-Up Composer** (structured consultation summary, discussed product notes, next-step action items — zero financial recalculation or binding quotes). | **New UI (`F6`)** · Reuses `CustomerAppointmentItem` shape read-only; outbox email/calendar notifications connect in Stage 9. |
| **Advisor AI & PolicyLens Handoff Panels** | `AI-001`, `POL-002`, `VOICE-001` | Read-only contextual summary of customer-shared AI handoff topic (only if shared) + explicit boundary card explaining Supervisor AI / Appointment & Follow-up Agent tools (`Stage 7`), PolicyLens Advisor Review boundary (`Stage 4/6` — no unconsented customer uploads exposed), and Telephony/Voice Call boundary (`Stage 9` compliance lock). | **New Boundary UI (`F6`)** · Honest non-operational / Stage 7–9 gated disclosures matching `AGENTS.md §2.5–2.6`. |

---

## 2. Exact Proposed App Router Route Tree

```text
apps/web/src/app/
└── (advisor)/
    ├── layout.tsx                        # MODIFIED (Stage F6-B): wraps in AdvisorWorkspaceShell instead of Stage F0 AppShell
    └── advisor/
        ├── page.tsx                      # NEW (optional clean redirect to /advisor/dashboard for convenience)
        ├── dashboard/
        │   └── page.tsx                  # REPLACED Stage F0 placeholder -> AdvisorDashboardExperience
        ├── onboarding/
        │   └── page.tsx                  # NEW -> AdvisorOnboardingExperience (ADV-002)
        ├── profile/
        │   └── page.tsx                  # NEW -> AdvisorProfileExperience (ADV-002)
        ├── calendar/
        │   └── page.tsx                  # NEW -> AdvisorCalendarExperience (ADV-003)
        └── appointments/
            └── page.tsx                  # NEW -> AdvisorAppointmentsExperience (ADV-003)
```

All 5 primary routes align 1:1 with `ROUTE_GROUPS.advisor` in [shared-config/src/index.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/packages/shared-config/src/index.ts). None intersect customer routes under `(customer*)`.

---

## 3. Advisor Role, Verification & Permission Model (`ADV-Q3` Security Rules)

### 3.1 Live Production Authorization (Strict Server-Enforced Boundary)
- **Role Source:** Derived exclusively from verified server session (`getNaviSureService().getCurrentSession()` / Supabase JWT + PostgreSQL `users`/`user_roles`/`advisor_profiles` RLS in Stage 2/8). Never trust client `localStorage`, query params, or UI headers for role authorization.
- **Guard Behavior on `(advisor)` Routes:**
  - If `serviceMode === "live"`:
    - Unauthenticated session -> redirect / `401` sign-in prompt (`/login`).
    - Authenticated `session.role` is `"customer"` (anything other than `"advisor"` / `"admin"` ops override) -> render **`AdvisorAccessForbiddenState` (`403 Forbidden`)** and return `ApiForbiddenError` on every advisor API call; zero advisor or customer records fetched.
    - Every route (`/advisor/dashboard`, `/advisor/onboarding`, `/advisor/profile`, `/advisor/calendar`, `/advisor/appointments`) and every sensitive read/mutation adapter (`getConsentedCustomerBrief`, `confirmAppointment`, `createAvailabilitySlot`, `saveFollowUpNote`) re-checks advisor ownership (`appointment.advisorId === sessionAdvisorId`) independently.

### 3.2 Dev / Local Preview Persona Switcher (Strictly Guarded per `ADV-Q3`)
- **Hard Guard:** Persona switcher UI and preview-role switching function **only** when `process.env.NEXT_PUBLIC_SERVICE_MODE !== "live"` AND `process.env.NODE_ENV !== "production"` (or explicit Local Preview flag verified off in live builds: never compiled/activated when `serviceMode === "live"`!).
- Notice: Wait — Playwright runs `next start` (`NODE_ENV === "production"`) with `NEXT_PUBLIC_SERVICE_MODE=mock`! Therefore, to honor **`ADV-Q3`** safely across Playwright tests **and** real production deployments:
  - Gate Local Preview persona switcher behind **`serviceMode === "mock"`** (when `NEXT_PUBLIC_SERVICE_MODE !== "live"`) while adding a prominent non-closable badge `"LOCAL PREVIEW TEST FIXTURE — DISABLED IN LIVE MODE · NEVER GRANTS REAL AUTH"`.
  - When `NEXT_PUBLIC_SERVICE_MODE === "live"` (production API mode), **completely disable and hide** the preview persona switcher at both UI and adapter layers so it can never override or grant any role in production.
- **Supported Test Personas (`mock` preview only):**
  1. **Verified Advisor (`syn-adv-01`):** Full access to `/advisor/dashboard`, `/advisor/profile`, `/advisor/calendar`, `/advisor/appointments`, and consented customer briefs for assigned appointments only.
  2. **Pending Verification Advisor (`syn-adv-14`):** Can access `/advisor/onboarding` & `/advisor/profile`, sees `Pending Admin Verification` warning banner across Dashboard/Calendar/Appointments, **blocked** from accepting/confirming bookings or viewing customer consultation briefs (`bookingCapabilitiesLocked: true`).
  3. **Unauthorized Non-Advisor Role (`customer` -> `403` Gate):** Immediately renders `403 Forbidden — Advisor Role Required` across all `/advisor/*` routes with zero customer/advisor payload exposure and a safe link back to `/dashboard` or `/login`.

---

## 4. Customer-to-Advisor Connection Lifecycle

Cross-role state machine synchronizing cleanly with Customer `AdvisorConnectionStatus` and `AppointmentRecord["status"]`:

```text
[Customer /advisors]
  ├─ Direct Booking (verified advisor + open slot)
  │     └──▶ status: "requested" | "confirmed" (connectionStatus: "request_submitted" | "awaiting_advisor_response")
  └─ Request Mode Only
        └──▶ status: "requested" (connectionStatus: "request_submitted")
              │
              ▼
[Advisor /advisor/appointments & /advisor/dashboard] (Requires verificationStatus === "verified")
  ├─ Confirm Session         ──▶ status: "confirmed",   connectionStatus: "connection_confirmed", slot.isBooked = true
  ├─ Decline / Unavailable   ──▶ status: "cancelled",   connectionStatus: "advisor_declined" | "advisor_unavailable", slot.isBooked = false (reason required)
  ├─ Suggest Alternative     ──▶ status: "requested",   connectionStatus: "alternative_suggested", suggestedSlotId attached (customer chooses)
  ├─ Reschedule (Open Slot)  ──▶ status: "rescheduled", connectionStatus: "connection_confirmed", old slot freed + new slot locked (or 409 conflict auto-refresh)
  └─ Complete + Follow-Up    ──▶ status: "completed",   connectionStatus: "completed", structured followUpNote + consultationSummary persisted
```

- **Pending Advisor Guard:** If advisor persona has `verificationStatus !== "verified"`, Accept/Confirm/Reschedule actions remain disabled with explicit reason `"Requires Admin Verification (OPS-002 / Stage 8) before confirming customer consultations."`

---

## 5. Customer Data Projection & Consent Boundaries (`ADV-Q1`)

### 5.1 Read-Only Snapshot Architecture (Zero Frozen Store Mutation)
- `useAdvisorPortalStore` **never modifies** frozen `useAdvisorConnectionStore`, `useOnboardingStore`, `useFinancialIntelligenceStore`, `usePolicyLensStore`, or `useAiAssistantStore`.
- At initialization / refresh in `mock` mode, `buildAdvisorPortalSnapshot()` combines:
  1. Curated **synthetic advisor inbox fixtures** (`SYNTHETIC_ADVISOR_APPOINTMENTS` — 4 realistic customer consultations assigned strictly to `syn-adv-01` demonstrating mixed `AdvisorSharingPreference` flags, so all 3 redaction states can be inspected immediately without requiring a user to book first), **PLUS**
  2. A **read-only projection** of any appointments created in the current browser session inside `useAdvisorConnectionStore.getState().appointments` whose `advisorId === activeAdvisorId`.
- **No Unassigned Customer Visibility:** Advisor `adv-01` cannot view `adv-02`'s appointments or customer briefs (`advisorId` scoping enforced inside adapter selector).

### 5.2 Strict Field-Level Consent Filtering (`AdvisorConsentedCustomerBrief`)
Every customer brief rendered inside `CustomerContextSummaryDrawer` passes through a pure sanitizing projector `projectConsentedCustomerBrief(item)`:
- **Always Shown (Necessary Scheduling Metadata):** Appointment ID, anonymized/first-name display or session label, scheduled IST window, requested `topic`, `preferredLanguage`, `meetingMode`, customer's explicit scheduling `customerNotes`.
- **If `sharingPreferences.shareFinancialGapSummary === true`:** Shows **only** summary protection-gap & affordability bracket string captured at booking time — **never** full line-item income, assets, bank/PF details, or raw F4 inputs. If `false`, displays locked shield notice: `"Redacted — Customer declined financial snapshot sharing."`
- **If `sharingPreferences.sharePreferredHorizonAndDependents === true`:** Shows **only** approved summary phrase (e.g., `"25-year horizon · family protection priority"`). If `false`, displays redacted notice.
- **If `sharingPreferences.shareShortlistedPlans === true`:** Shows shortlisted plan names/IDs only. If `false`, shows redacted notice.
- **Explicitly Excluded Forever From Advisor View Without Separate Policy Share Flow:** Raw onboarding personal IDs, dependent ages/details beyond summary, uploaded PolicyLens PDFs/DOCX files, full PolicyLens clause extracts, Voice recordings, and private Unified AI chat logs.

---

## 6. Appointment & Calendar Architecture (`ADV-003`)

- **Timezone Standard:** Canonical IST (`Asia/Kolkata`, `+05:30`) via [locale-formatting.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/lib/locale-formatting.ts) and explicit `timeZone: "Asia/Kolkata"` formatting helpers (deterministic SSR/client output — zero `#418` hydration drift!).
- **Slot Validation & Overlap Prevention:**
  - `availabilitySlotInputSchema` enforces valid ISO IST timestamps (`startsAt < endsAt`), minimum 15-minute / maximum 120-minute duration, and cannot create slots in the past (relative to baseline schedule or configurable window).
  - Pure helper `hasSlotOverlap(existingSlots, candidateSlot)` checks `candidateStart < existingEnd && candidateEnd > existingStart` across all non-cancelled slots for the advisor and blocks overlapping creation with localized inline error.
- **Booked Slot Protection:** Deleting or editing an `isBooked === true` slot is blocked until the linked appointment is rescheduled or cancelled.
- **Concurrent Booking Contention (`HTTP 409 Conflict`):** Simulated `409 Conflict` toggle in Advisor Calendar / Reschedule flows throws `ApiConflictError` from `api-client`, refreshes advisor slot state, pushes an in-app alert, and preserves user form state cleanly.
- **External Calendar Boundary (`Stage 8 / Stage 9`):** Honest card on `/advisor/calendar`: `"Google Calendar two-way webhook sync & ARQ outbox reminders activate in Stage 8/9 after OAuth credentials and transactional DB constraints are deployed."`

---

## 7. Advisor AI & Voice Architecture

- **Authoritative Rule (`AGENTS.md §2.2 & §2.6`):** Advisors do **not** run separate ad-hoc LLMs or client-side financial arithmetic.
- **Consultation Handoff Context:** If a customer originated via Customer `/advisor-ai` (`AdvisorHandoffBrief`), only the customer-approved brief string renders read-only inside the consultation drawer; raw AI conversation history remains private to the customer.
- **Future Stage 7 Supervisor Integration:** The plan reserves typed integration hooks for **Specialist Agent #6 — Appointment & Follow-up Agent** (`find_advisor_slots`, `book_appointment`, `reschedule_appointment`, `dispatch_followup` from [NAVISURE_AI_AGENT_ARCHITECTURE.md](file:///C:/Users/Cheku/Projects/NaviSuRe/docs/ai-ml/NAVISURE_AI_AGENT_ARCHITECTURE.md)) cleanly marked `"Mock / Local Preview — Stage 7 LangGraph Integration Pending"`.
- **Voice AI Consultation Boundary:** Reuses NaviSuRe's non-operational telephony disclosure (`VOICE-001` / [MOCK_VOICE_STATUS](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/services/mock-data.ts)): `"Production PSTN/WebRTC calling & Indian telecom consent verification remain locked pending Stage 9 Voice Service deployment."` Optional `"Voice Call Preference"` / `"Video Call Preference"` labels are explicitly marked `"Local Preview Scheduling Label Only"`.

---

## 8. PolicyLens Advisor Integration (`POL-001` / `POL-002`)

- **Strict Evidence Boundary:** Advisors must **never** receive raw customer-uploaded PDFs/DOCX documents or private PolicyLens claim audits automatically.
- **Future Human-Review Queue Separation:**
  - Claims flagged as `Unknown / Requires Human Review` by Customer PolicyLens (`POL-002`) route through controlled review workflows anchored in Stage 4/6/OPS-002 once consent + RBAC + signed audit trails exist.
  - Inside Advisor Portal (`/advisor/appointments`), display a clear **"PolicyLens & Document Evidence Boundary"** panel confirming:
    - Advisors only see whether a customer selected `"Existing Policy Clarification"` as consultation topic.
    - Any policy clause discussion cites statutory insurer brochures (`6-tier` evidence provenance) rather than unverified memory, with `"Live PolicyLens Shared Document Vault Pending Stage 4/6 RBAC"` clearly stated.

---

## 9. Advisor Communication & Follow-Up Workflows

- **Follow-Up Composition (`/advisor/appointments`):** Structured form validated by `advisorFollowUpNoteSchema`:
  - `consultationOutcome` (`"guidance_completed" | "follow_up_needed" | "refer_to_needs_recheck" | "policy_review_pending"`)
  - `summaryText` (30–1,200 chars, plain-text advisory observation; explicit reminder disclaimer: *"Advisory notes summarize educational discussion points — never bind coverage or substitute deterministic F3 math."*)
  - `recommendedCustomerAction` (e.g., `"Complete Unknown Employer Cover in Onboarding"`, `"Revisit Scenarios with Updated Budget"`, `"Inspect PolicyLens Wording"`, `"Custom Action"`)
  - `customNextStep` (optional, max 240 chars)
  - `shareFollowUpWithCustomer` (boolean flag clearly marked `"Local Preview Draft — Outbox Notification Pending Stage 9"`).
- **Advisor Notification Center (Top Bar + Dashboard Card):**
  - Displays new booking requests, customer cancellations, HTTP 409 slot contentions, and verification lifecycle updates with mark-read / mark-all-read actions (separate `advisorNotifications` state in `useAdvisorPortalStore` so frozen customer `useNotificationStore` is untouched).

---

## 10. Advisor Onboarding & Verification Lifecycle (`ADV-002`)

```text
[Not Submitted / New Advisor]
       │  (Fill /advisor/onboarding: Full Name, City, Exp, Languages, Specializations, Bio, Mock Credential Ref)
       ▼
[pending_verification]  ──(Immutable in Advisor Portal; editable profile drafts keep status pending_verification)──┐
       │                                                                                                         │
       ├─▶ [Admin Portal Stage F7 / OPS-002 verifies credentials] ──▶ "verified" (Public bookings unlocked)      │
       └─▶ [Admin suspends / rejects]                            ──▶ "suspended" (Slots locked, alert banner) ───┘
```

- **UI Rules:**
  - Verification badge (`Verified`, `Pending Admin Verification`, `Suspended`) is prominently anchored in the header + dashboard + onboarding status card.
  - Clearly distinguishes synthetic/demonstration credential fields (`"Local Preview Demonstration Field — Real IRDAI / License Validation Executes in Stage 8 + Admin OPS-002"`).

---

## 11. Advisor Dashboard & Analytics (`/advisor/dashboard`)

Cohesive executive workspace layout inspired by NaviSuRe's editorial card language (without generic blue SaaS charts):
1. **Masthead Hero (`AdvisorHeroBanner`):** Personalized greeting (`m.advisorPortal`), active persona indicator (`Synthetic Advisor 1 (Demo)`), verification status badge, `9-language` welcome, and quick CTA to `Manage IST Calendar` or `Review Open Requests`.
2. **KPI Metric Strip (4 Cards):**
   - Pending Consultation Requests (count + urgent review shortcut)
   - Upcoming Confirmed Sessions (IST next-session countdown / date)
   - Available Open IST Slots (count of unbooked future slots)
   - Completed Sessions & Follow-Up Coverage (ratio + honest `Synthetic Demo Session Metrics` footnote — zero fabricated ratings, NPS scores, or commission/sales revenue!).
3. **Two-Column Operational Stage:**
   - **Left (Priority Triage):** Pending Consultation Requests Queue with 1-click `Open Brief`, `Accept`, `Suggest Alternate Slot`, and `Decline`.
   - **Right (Schedule & Governance):** Today's Confirmed IST Slots timeline + Upcoming Open Slots + Honest Stage 7/8/9 External Provider Readiness card (Calendar sync, Video/Voice telephony, Outbox).

---

## 12. Nine-Language (`ui-005`) Implementation Approach (`ADV-Q4`)

- Add an `advisorPortal` namespace to **all 9** existing files under `apps/web/messages/{en,hi,te,ta,kn,ml,bn,mr,gu}.json`:
  - Navigation labels (`navDashboard`, `navOnboarding`, `navProfile`, `navCalendar`, `navAppointments`, `backToLanding`, `roleSwitcherLabel`)
  - Verification badges (`statusVerified`, `statusPending`, `statusSuspended`) & RBAC messages (`forbiddenTitle`, `forbiddenBody`)
  - Dashboard hero, 4 KPI card titles, queue headings, empty/error states
  - Onboarding / Profile form labels, validation summaries, submit CTAs
  - Calendar IST slot form labels, overlap error copy, 409 conflict alerts, booked-slot lock copy
  - Appointments filter tabs, action buttons (`Accept`, `Decline`, `Suggest Alternative`, `Reschedule`, `Cancel`, `Log Follow-Up`), Consent Brief redaction labels, and statutory disclaimer notes.
- Consume exclusively via **`useAppMessages()`** (`apps/web/src/i18n/useAppMessages.ts`) so:
  - Switching languages via `LocaleSwitcher` updates all Advisor Portal routes immediately without reload;
  - SSR + reload persistence via `nsr_locale` cookie and `nsr-ui-preferences` works identically to Customer Workspace;
  - Automated `customer-cw-f6-i18n.test.tsx` (key parity + non-English divergence) validates every single `advisorPortal` key automatically across all 9 locales!

---

## 13. Component, Schema & Store Architecture

```text
apps/web/src/features/advisor-portal/
├── components/
│   ├── AdvisorWorkspaceShell.tsx         # Dedicated responsive sidebar + topbar shell (ADR-001 Light/Dark/System, a11y skip link, preview persona badge, LocaleSwitcher, ThemeToggle)
│   ├── AdvisorAccessForbiddenState.tsx   # Clean 403 unauthorized role boundary card + safe redirect links
│   ├── VerificationStatusBanner.tsx      # Verified / Pending Verification / Suspended disclosure + Admin OPS-002 lock note
│   ├── CustomerContextSummaryDrawer.tsx  # Strict field-level consent brief drawer (redacted vs shared badges, PolicyLens/AI isolation note)
│   ├── AdvisorNotificationPopover.tsx    # Advisor-scoped inbox bell & dropdown
│   ├── dashboard/
│   │   └── AdvisorDashboardExperience.tsx
│   ├── onboarding/
│   │   ├── AdvisorOnboardingExperience.tsx
│   │   └── SpecializationLanguagePickers.tsx
│   ├── profile/
│   │   └── AdvisorProfileExperience.tsx  # Includes read-only PublicDirectoryPreviewCard matching Customer directory visual card
│   ├── calendar/
│   │   └── AdvisorCalendarExperience.tsx # IST Weekly/Daily slot grid, overlap guard, create/delete/409 simulation + Google Calendar boundary
│   └── appointments/
│       ├── AdvisorAppointmentsExperience.tsx
│       ├── AlternativeSlotSuggestModal.tsx
│       └── FollowUpNotesForm.tsx
├── model/
│   ├── advisorPortalTypes.ts             # Strongly typed portal projections, persona states, follow-up records, notifications
│   ├── advisorPortalSchemas.ts           # Zod schemas for onboarding, profile, IST slot creation & overlap, triage actions, follow-ups
│   └── projectConsentedCustomerBrief.ts  # Pure sanitization projector + slot overlap detector
├── services/
│   └── advisorPortalAdapter.ts           # Explicit mock vs live adapter enforcing fail-safe (zero mock fallback in live mode) + 403/409 error contracts
└── store/
    └── useAdvisorPortalStore.ts          # Zustand store hydrated safely from synthetic fixtures + read-only customer booking snapshot
```

---

## 14. Existing Files to Reuse Directly (Zero Modification Needed)

- **Tokens & Theme:** [packages/design-tokens](file:///C:/Users/Cheku/Projects/NaviSuRe/packages/design-tokens/src/index.ts), [ThemeToggle](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/components/navigation/theme-toggle.tsx), [AppProviders](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/components/providers/app-providers.tsx)
- **Shared Packages:** [shared-config](file:///C:/Users/Cheku/Projects/NaviSuRe/packages/shared-config/src/index.ts), [shared-types](file:///C:/Users/Cheku/Projects/NaviSuRe/packages/shared-types/src/index.ts), [shared-schemas](file:///C:/Users/Cheku/Projects/NaviSuRe/packages/shared-schemas/src/index.ts), [api-client](file:///C:/Users/Cheku/Projects/NaviSuRe/packages/api-client/src/index.ts)
- **Shared UI & I18N:** [button.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/components/ui/button.tsx), [card.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/components/ui/card.tsx), [status-badge.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/components/ui/status-badge.tsx), [brand-emblem.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/components/shared/brand-emblem.tsx), [locale-switcher.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/components/navigation/locale-switcher.tsx), [useAppMessages.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/i18n/useAppMessages.ts), [locale-formatting.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/lib/locale-formatting.ts), [service-provider.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/services/service-provider.ts)
- **Ambient Visuals:** [WorkspaceAmbientParticlesCanvas.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/features/customer/components/WorkspaceAmbientParticlesCanvas.tsx), [SidebarLighthouseVisual.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/features/customer/components/SidebarLighthouseVisual.tsx), [SettingsHeroSparkleLayer.tsx](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/features/customer/components/settings/SettingsHeroSparkleLayer.tsx)
- **Fixtures & Read-Only Snapshot Sources:** [mock-data.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/services/mock-data.ts) (`SYNTHETIC_ADVISORS`, `MOCK_ADVISOR_SLOTS`), [advisorConnectionAdapter.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/features/advisor-connection/services/advisorConnectionAdapter.ts) (`buildEnrichedSyntheticAdvisors`, `generateInitialSyntheticSlots`), [useAdvisorConnectionStore.ts](file:///C:/Users/Cheku/Projects/NaviSuRe/apps/web/src/features/advisor-connection/store/useAdvisorConnectionStore.ts) (read-only snapshot read only)

---

## 15. New Files Expected to Be Created (`ADV-F6-A` – `ADV-F6-E`)

- **Feature Modules:** All files listed in Section 13 under `apps/web/src/features/advisor-portal/**`.
- **App Router Pages:**
  - `apps/web/src/app/(advisor)/advisor/page.tsx`
  - `apps/web/src/app/(advisor)/advisor/onboarding/page.tsx`
  - `apps/web/src/app/(advisor)/advisor/profile/page.tsx`
  - `apps/web/src/app/(advisor)/advisor/calendar/page.tsx`
  - `apps/web/src/app/(advisor)/advisor/appointments/page.tsx`
- **Tests & Documentation:**
  - `apps/web/src/test/advisor-portal.test.tsx`
  - `apps/web/e2e/advisor-portal.spec.ts`
  - `docs/design/demos/advisor-portal-f6/README.md` + `assets/*.png` (Desktop/Tablet/Mobile Light & Dark captures + multi-locale capture)

---

## 16. Existing Files Expected to Be Modified

- `apps/web/src/app/(advisor)/layout.tsx` (swap Stage F0 `AppShell` wrapper for dedicated `AdvisorWorkspaceShell`)
- `apps/web/src/app/(advisor)/advisor/dashboard/page.tsx` (replace Stage F0 placeholder with `AdvisorDashboardExperience`)
- `apps/web/messages/{en,hi,te,ta,kn,ml,bn,mr,gu}.json` (additive `advisorPortal` namespace across all 9 files; zero modifications to existing customer/landing/auth keys)
- `packages/shared-schemas/src/index.ts` (optional additive export of shared `advisorProfileInputSchema` / `availabilitySlotCreateSchema` if shared with Stage 8 backend contracts; zero breaking edits to existing schemas)
- `docs/product/NAVISURE_STAGE_STATUS_AND_CHECKLIST.md`, `docs/architecture/NAVISURE_MASTER_IMPLEMENTATION_ROADMAP.md`, `docs/product/NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md` (at Stage F6 closure)
- *Possibly minimal test adjustment ONLY if `smoke.spec.ts` currently asserts Stage F0 placeholder text on `/advisor/dashboard` (`smoke.spec.ts` will be inspected during `ADV-F6-B` before updating!).*

---

## 17. Stage-by-Stage Implementation Sequence

1. **`ADV-F6-A` (Foundation & 9-Locale Contracts):** Types, Zod schemas (`overlap` + bounds), pure consent brief projector, `advisorPortalAdapter`, `useAdvisorPortalStore` (with synthetic seed + read-only customer booking snapshot), and `advisorPortal` keys in all 9 `messages/*.json` + Vitest unit/parity tests.
2. **`ADV-F6-B` (Shell, RBAC Boundary & Dashboard):** `AdvisorWorkspaceShell`, `(advisor)/layout.tsx`, `AdvisorAccessForbiddenState` (`403`), mock-only persona switcher (`Verified`, `Pending`, `403`), and `/advisor/dashboard` (`ADV-003` triage queue, KPIs, today's IST schedule, notification feed).
3. **`ADV-F6-C` (Advisor Onboarding & Profile — `ADV-002`):** `/advisor/onboarding` and `/advisor/profile`, credential/specialization/language forms, public directory card preview, immutable admin-controlled verification lifecycle badge.
4. **`ADV-F6-D` (Availability Calendar & Appointment Lifecycle — `ADV-003`):** `/advisor/calendar` (IST slot creation, overlap prevention, booked-slot delete lock, `409` simulation) & `/advisor/appointments` (Accept, Decline, Suggest Alternative, Reschedule, Cancel, Follow-Up Notes, Consented Customer Brief Drawer).
5. **`ADV-F6-E` (QA, Accessibility, Multi-Locale E2E & Gallery):** Complete `advisor-portal.test.tsx`, `advisor-portal.spec.ts` (`1440×900`, `768×1024`, `390×844` Light & Dark, `axe-core` WCAG 2.2 AA `0` violations, multi-language spot check, `0` console/hydration errors, `0` overflow), full monorepo `typecheck` / `lint` / `Vitest` / `next build` / full `Playwright` regression (ensuring `0` regressions on frozen `CW-1..CW-6`), and visual gallery capture before owner review & freeze.

---

## 18. Testing & Acceptance Criteria

- **Vitest (`advisor-portal.test.tsx` + `customer-cw-f6-i18n.test.tsx`):**
  - Verifies strict consent field redaction (`shareFinancialGapSummary: false` hides financial values completely).
  - Verifies unverified advisor (`syn-adv-14`) cannot accept or confirm appointments.
  - Verifies slot interval validation (`endsAt > startsAt`) and overlap rejection (`hasSlotOverlap`).
  - Verifies booked slot deletion lock and HTTP `409` conflict recovery.
  - Verifies `403 Forbidden` behavior when non-advisor role active OR live mode unauthenticated, and verifies preview switcher cannot activate in live mode.
  - Verifies `advisorPortal` 9-language key parity and non-English divergence across `en..gu`.
- **Playwright E2E (`advisor-portal.spec.ts` + full regression):**
  - Navigates all 5 `/advisor/*` routes cleanly via desktop sidebar and mobile drawer in Light and Dark Mode.
  - Tests Verified -> Pending -> `403` Unauthorized role views in mock preview mode.
  - Verifies zero horizontal overflow across `1440×900`, `768×1024`, and `390×844`, `0` WCAG 2.2 AA `axe-core` violations, `0` console/page/React `#418` hydration errors, and `0` regressions across all `43` frozen Customer/Public Playwright tests.

---

## 19. Dependencies on Future Admin Portal (`Stage F7`) & Backend (`Stages 2, 4, 6, 7, 8, 9`)

| External / Future Stage Dependency | Required For | Honest Interim Behavior in Stage F6 |
|---|---|---|
| **Admin Portal (`F7` · `OPS-002`)** | Promoting `pending_verification` advisors to `verified` / `suspended` via `/admin/advisors` verification queue & audit log. | Advisor UI enforces read-only verification status; Local Preview persona switcher tests both states safely without self-verification. |
| **Database & Identity (`Stages 2 & 8`)** | Supabase JWT role claims, RLS policies scoping advisor rows to `auth.uid()`, `advisor_profiles`, `advisor_availability_slots` exclusion constraints, transactional `SELECT FOR UPDATE` booking, `appointment_events`, and `advisor_notes`. | `advisorPortalAdapter` enforces strict live fail-safe error if `NEXT_PUBLIC_SERVICE_MODE=live` without live APIs; mock preview stores session state locally with explicit synthetic notices. |
| **Document & AI Backends (`Stages 4, 6, 7`)** | Real PolicyLens human-review escalation queues & Appointment/Follow-up LangGraph agent tools. | Honest boundary panels explain isolation & Stage 4/6/7 activation requirements; zero unconsented customer docs shown. |
| **Calendar, Voice & Outbox (`Stage 9`)** | Google Calendar API OAuth two-way sync, Resend/SMS customer notifications, cloud WebRTC/PSTN voice calls. | Video/phone/calendar badges clearly labelled `Local Preview / Pending Stage 8 & Stage 9 Integration`. |

---

## 20. Risks & Unresolved Decisions

| Risk / Open Item | Severity | Mitigation / Status |
|---|---|---|
| **Stage F0 Smoke Test Assertion Drift (`smoke.spec.ts`)** | Low | Inspect `apps/web/e2e/smoke.spec.ts` when starting `ADV-F6-B`; update only if it checks old F0 placeholder wording on `/advisor/dashboard`. |
| **Regional String Fit in Advisor Sidebar / Calendar Pills** | Medium | Apply `truncate` + `title` + flexible wrapping across `AdvisorWorkspaceShell` & IST slot chips, tested across longest Indic strings (`te`, `ta`, `ml`). |
| **Shared Illustration Artwork for Advisor Masthead** | Low (Cosmetic) | Reuse approved existing NaviSuRe editorial illustration `/branding/customer-workspace/hero-advisor-connect.jpg` (or optionally generate a dedicated Advisor Portal hero artwork in `ADV-F6-B` if desired — can confirm with owner or reuse crisp existing asset). |
| **Bi-directional Live Sync Between `/appointments` and `/advisor/appointments`** | Low (Architectural) | In `mock` preview, `ADV-Q1` specifies reading a read-only projection from `useAdvisorConnectionStore` into `useAdvisorPortalStore` so frozen customer files never change; full bidirectional customer ↔ advisor persistence lands automatically when PostgreSQL `appointments` table activates in Stage 8. |
