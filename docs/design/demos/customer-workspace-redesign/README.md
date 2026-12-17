# NaviSuRe — Stage F2-B Redesigned Customer Workspace (`PROD-006`)

**Stage:** Stage F2-B Visual Redesign (ADR-002 F2 Completion · `/dashboard`)  
**Status:** **APPROVED AND FROZEN — OWNER APPROVED** (`12 December 2026`)  
**Branch:** `sanjit-frontend-deployment`  
**Service Mode:** `NEXT_PUBLIC_SERVICE_MODE=mock` (Synthetic Demo / Local Preview Only)  
**Target Reference:** *NaviSuRe Family Finance Dashboard* (Target Image 2)

---

## 1. Visual Architecture & Preserved Scope Decisions

1. **Decision 1 (Onboarding Frozen):** `/onboarding` (`F4-A..F4-D`) remains 100% untouched inside `(customer)/layout.tsx` (`AppShell`). The redesigned deep-burgundy sidebar shell (`CustomerWorkspaceShell`) is isolated strictly to `/dashboard` via `(customer-dashboard)/layout.tsx` + `(customer-dashboard)/dashboard/page.tsx`.
2. **Decision 2 (F2-C Excluded):** `/onboarding/consent`, `/settings/privacy`, and `/settings/account` were **not** created. Sidebar entries remain visible with honest `F2-C` badges triggering an informative `FeaturePreviewModal` (`0` broken `404` anchors). All `F2-A` schemas, consent definitions (`6` purposes), and workspace store remain preserved.
3. **Decision 3 (Auth Pages Untouched):** `/login` (`F2`) and `/register` (`F3`) were not modified; fresh desktop captures are included below alongside the redesigned workspace.
4. **Decision 4 (Hybrid Artwork & Coordinated Ambient Motion):** Six custom, text-free illustrations matching ADR-001 palettes were generated in `apps/web/public/branding/dashboard/` and paired with coordinated reduced-motion-safe HTML5 2D Canvas layers (`WorkspaceAmbientParticlesCanvas`, `HeroRoadParticlesCanvas`, `SidebarLighthouseVisual`, and context-aware `ExploreIllustrationParticles` per Explore card) reusing `hexToRgba` and `resolveAmbientPalette` from `ambientField.ts`.
5. **Final F2-B Polish Refinements:** Hidden sidebar scrollbar (`nsr-scrollbar-none`, preserving wheel/trackpad/touch/keyboard scrolling), seamless edge-blended sidebar-to-workspace shell without harsh borders or outer inset gap, and unified Light/Dark ambient workspace atmosphere behind all interactive content (`pointer-events-none`).

---

## 2. Visual Verification Gallery

### Desktop (`1440×900`) — Light & Dark Modes
![Redesigned Customer Dashboard — Desktop Light](./assets/dashboard-desktop-light.png)
![Redesigned Customer Dashboard — Desktop Dark](./assets/dashboard-desktop-dark.png)

### Frozen Auth Sibling Checks (`/login` & `/register` — Untouched)
![Frozen Login Experience — Desktop Light](./assets/login-desktop-light.png)
![Frozen Registration Experience — Desktop Light](./assets/register-desktop-light.png)

### Tablet (`768×1024`) & Mobile (`390×844`) + Slide-Over Burgundy Drawer
![Redesigned Customer Dashboard — Tablet Light](./assets/dashboard-tablet-light.png)
![Redesigned Customer Dashboard — Mobile Light](./assets/dashboard-mobile-light.png)
![Redesigned Customer Dashboard — Mobile Dark](./assets/dashboard-mobile-dark.png)
![Redesigned Customer Dashboard — Mobile Burgundy Drawer Dark](./assets/dashboard-mobile-sidebar-dark.png)

---

## 3. Complete 21-Capability Customer Workspace Mapping

Every approved customer capability is represented cleanly in `CustomerWorkspaceShell`, `/dashboard` widgets, popovers, and `FeaturePreviewModal` without cluttering the Image 2 hierarchy or introducing `404` routes:

| # | Product Capability | Workspace Entry / Surface | Honest Stage / Boundary |
|---|---|---|---|
| 1 | Customer Dashboard Overview (`PROD-006`) | Active `/` Customer Dashboard canvas & sidebar item | Live (`F2-B`) · Labelled Synthetic Baseline |
| 2 | Guided Onboarding Entry | Hero primary CTA (`Continue Onboarding`), sidebar link, `Discovery Progress` card | Live (`F4-A..F4-D`) · Frozen `/onboarding` |
| 3 | Discovery Readiness & Field Sync | `CustomerHeroBanner` overlapping `Discovery Progress` panel | Live in-session sync (`Unknown ≠ ₹0` preserved) |
| 4 | Personal & Dependent Summary (`Cat A–B`) | Checklist status + `Discovery Progress` breakdown & topbar profile popover | Session sync or `MOCK_DISCOVERY_PROFILE` (`85%`) |
| 5 | HLV & Needs Approach Snapshot | `ProtectionSnapshotBar` (`₹2.15 Cr` / `₹2.04 Cr` / `₹1.83 Cr`) | `Engine 0.0.0-f0-mock-fixture` · `Stage F3` upcoming |
| 6 | Protection Gap & Anti-Double-Counting | `Estimated Protection Gap` tile + `View Full Analysis` modal | Discloses life cover ≠ health/job-loss cover |
| 7 | Financial Health & Cashflow Goals | `My Financial Health` explore card + sidebar link -> detail modal | `Stage F3 · Upcoming` |
| 8 | FutureShield What-If Sensitivity | `FutureShield` explore card + sidebar link -> hypothetical scenarios modal | `Stage F3 · Upcoming` (never a guarantee/forecast) |
| 9 | PolicyLens Evidence & Provenance | `PolicyLens` explore card + sidebar link -> clause/provenance modal | `Stage F4 · Upcoming` · `Unknown / Requires Human Review` |
| 10 | Suitable Insurance Discovery | `Find My Insurance` explore card + `14` synthetic fixtures preview | `Stage F4 · Upcoming` |
| 11 | Plan Comparison Matrix | `Compare Plans` sidebar entry -> comparison preview modal | `Stage F4 · Upcoming` |
| 12 | Advisors & Appointments (`15` Synthetic) | `Advisors & Appointments` bottom panel & sidebar entry -> modal | `Stage F6 · Upcoming` (`15 Synthetic Advisors`) |
| 13 | Unified AI Advisor (`AI-001`) | `Unified AI Advisor` sidebar item -> grounded advisor modal | `Stage F5 · Upcoming` |
| 14 | Voice AI Sessions (`VOICE-001`) | `Voice AI Sessions` sidebar item -> provider gate (`providerConfigured: false`) | `Stage F5 · Upcoming` |
| 15 | Notifications & Channel Preferences | Top-bar bell popover + bottom `Notifications` panel + sidebar entry | `Mock Preferences` (`Email: On \| WhatsApp: Off`) |
| 16 | Consent & Privacy Governance (`SEC-003`) | Bottom `Privacy & Consent` panel (`3 of 6 Consents Granted`) + sidebar item | `F2-C · Upcoming` (deferred per Decision 2) |
| 17 | Account & Security Controls (`PROD-006`) | Top-bar profile popover + sidebar `Account Settings` (`F2-C`) | `F2-C · Upcoming` (deferred per Decision 2) |
| 18 | Insurance Education & FAQ | Sidebar `Education & FAQ` + top-bar `?` help popover | Glossary & support guidance preview |
| 19 | Language Switching (`next-intl`) | Top-bar `LocaleSwitcher` (`English` + honest fallback state) | Interactive header control |
| 20 | Light / Dark / System Themes | Top-bar `ThemeToggle` (`#F7F1EB` Light / `#171213` Dark) | ADR-001 verified (`0` axe WCAG 2.2 AA violations) |
| 21 | Local Preview Transparency & Mode Switch | `Local Preview (Mock Mode) ⓘ` top-bar popover + persistent footer notice | Clear synthetic vs. live boundary disclosure |

---

## 4. Honest Comparison vs. Target Reference Image 2

- **Faithfully Recreated:** Deep-burgundy left sidebar with golden top illumination, grouped sidebar links with stage pills, anchored bottom lighthouse + winding golden road particle visual, rounded Warm Ivory (`#F7F1EB`) floating workspace container (`#171213` Dark canvas), single-row utility header, `Newsreader` welcome hero blended into the custom family sunrise/shield road artwork, overlapping `Discovery Progress` card, horizontal `Your Protection Snapshot` bar, 4 illustrated `Explore NaviSuRe` cards, and 3-column bottom operational row.
- **Deliberate Product/Integrity Adjustments:**
  - `Estimated Protection Gap` displays **`₹1.83 Cr`** (`₹1,83,50,000`) directly computed from `MOCK_CALCULATION_RUN` (`₹2,03,50,000 - ₹20,00,000`) rather than Target Image 2's static placeholder `₹1.84 Cr`.
  - Replaced Target Image 2's emoji hand icon and generic labels with accessible iconography, explicit `Synthetic Demo` / `Local Preview (Mock Mode)` / `Stage F2-C..F6` indicators, and working preview/onboarding inspection triggers.

---

## 5. Verification Evidence (Latest Run After Final Edit)

| Check | Command | Observed Result |
|---|---|---|
| Route typegen & TypeScript | `pnpm --filter @navisure/web exec next typegen` & `pnpm typecheck` | **Passed** (`0` errors across all 5 packages + `apps/web`) |
| ESLint | `pnpm lint` | **Passed** (`0` errors, `0` warnings) |
| Unit & Integration | `pnpm --filter @navisure/web exec vitest run --maxWorkers=1` | **16 passed (16)** files · **63 passed (63)** tests (`3/3` in `customer-dashboard.test.tsx`) |
| Production Build | `pnpm build` | **Passed** (Next.js `16.5.1` Turbopack) |
| Playwright E2E + WCAG 2.2 AA | `pnpm --filter @navisure/web exec playwright test --workers=1` | **30 passed (30)** (including Light/Dark `/dashboard` axe WCAG 2.2 AA, `1440×900` / `768×1024` / `390×844` zero overflow, and full `F0–F4-D` suite) |
