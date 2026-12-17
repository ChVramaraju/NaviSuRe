# NaviSuRe — Stage F2-C Customer Account Settings, Post-Auth Consent & Privacy Rights

**Stage:** ADR-002 F2-C (Option C Independent Settings Shell + F2-B Workspace Navigation Integration)  
**Status:** **APPROVED AND FROZEN — OWNER APPROVED** (`12 December 2026`)  
**Branch:** `sanjit-frontend-deployment`  
**Service Mode:** `NEXT_PUBLIC_SERVICE_MODE=mock` (Browser-Session Preview; Live Backend & Audit DB Pending Stage 2)

---

## 1. Option C Architecture & Preserved Freezes

- **Independent Settings Route Group:** [`apps/web/src/app/(customer-settings)/`](../../../../apps/web/src/app/(customer-settings)) (`layout.tsx`, `onboarding/consent/page.tsx`, `settings/privacy/page.tsx`, `settings/account/page.tsx`).
- **Frozen Stages & Authorized Navigation Wiring:** F0, F1 (`F1.1–F1.4`), F2 (`/login`), F3 (`/register`), F4 (`F4-A..F4-D /onboarding`), F2-A schemas/adapters/store (`customerSettingsSchemas.ts`, `customerWorkspaceAdapter.ts`, `useCustomerWorkspaceStore.ts`, `CustomerWorkspaceNav.tsx`), and F2-B `/dashboard` layout, hero, particles, styling, and card visuals remain completely preserved; only authorized F2-B workspace navigation entry points (`CustomerWorkspaceShell.tsx`, `SecondaryWorkspaceRow.tsx`, `TopBarPopovers.tsx`, `FeaturePreviewModal.tsx`) were wired to route directly into `/settings/privacy`, `/settings/account`, and `/onboarding/consent`.
- **Workspace Integration & Navigation Correction (Verified & Approved):** Connected `/dashboard` desktop sidebar, mobile navigation drawer (`CustomerWorkspaceShell.tsx`), bottom `Privacy & Consent` card (`SecondaryWorkspaceRow.tsx`), top-right `Account and session menu` (`TopBarPopovers.tsx`), and fallback links (`FeaturePreviewModal.tsx`) directly to `/settings/privacy`, `/settings/account`, and `/onboarding/consent`, eliminating obsolete `"F2-C Upcoming"` modal openings and confirming clean return via `Back to Dashboard` and browser history.
- **Visual & Ambient Reuse:** `CustomerSettingsShell` reuses the seamless burgundy-to-ivory Light and nocturnal Dark atmospheric sweeps, `WorkspaceAmbientParticlesCanvas`, `SidebarLighthouseVisual`, `ThemeToggle`, `LocaleSwitcher`, `BrandEmblem`, and three bespoke ADR-001 watercolor hero illustrations (`apps/web/public/branding/settings/*.jpg`) paired with `SettingsHeroSparkleLayer`.

---

## 2. Implemented Features & Honest Boundaries

1. **Post-Authentication Consent (`/onboarding/consent` · `PostAuthConsentPanel`):**
   - Strictly separates `CONSENT_PLATFORM_BASELINES` (`terms_privacy_ack` interactive required checkbox via `consentSubmissionSchema` + non-toggleable informational `session_draft_notice`).
   - All 6 `CONSENT_CATALOG_ITEMS` display enabling permissions, declining consequences, current grant status, and accessible `role="switch"` controls.
   - `voice_calling` and `whatsapp_notifications` remain capability-locked & disabled via `isConsentPurposeEnabledByCapability` and `sanitizeConsentsForCapabilities` whenever providers are unconfigured.
2. **Privacy & Data Rights (`/settings/privacy` · `PrivacyRightsPanel`):**
   - Full-width **Consent Ledger & Revocation** synced via `useCustomerWorkspaceStore` (`Granted`, `Revoked`, `Provider Unavailable`), saving locally with explicit disclosure that server audit tables connect in Stage 2.
   - **Privacy Data Export (`generatePrivacyExport` -> `buildCustomerPreviewExport`)** conspicuously labelled a **`partial Local Preview session snapshot`**, separating exact included keys (`exportedAt`, `dataOrigin`, `disclaimer`, `accountProfile`, `platformAcknowledged`, `consents`) from 8 excluded/unconnected modules (Onboarding Cat A–D, Auth tokens, Audit logs, PolicyLens documents/OCR, Financial Engine runs, AI history, Voice transcripts, Advisor appointments), supporting JSON download and safe live-mode errors.
   - **Account Deletion Safeguards** enforcing `DELETION_REASON_OPTIONS`, explicit consequence acknowledgment, and `"DELETE MY ACCOUNT"` confirmation (`accountDeletionRequestSchema`), emitting `preview-del-*` simulated receipts with `"Withdraw Simulated Deletion Request"` (`withdrawSimulatedDeletion`), and retaining form inputs safely on unconfigured live errors.
3. **Account Settings (`/settings/account` · `AccountSettingsPanel`):**
   - React Hook Form profile editor validated against `customerAccountProfileSchema` (`retirementAge` 40–85, `preferredPolicyDurationYears` 5–50), reflecting updated names immediately across `CustomerSettingsShell` & `/dashboard`.
   - Houses authoritative `ThemeToggle` and `LocaleSwitcher` (explicitly disclosing English baseline active with 8 Indian languages pending F5) plus read-only Stage 2 Security Boundaries (`Password Management`, `OTP Channels`, `Session Revocation`, `MFA`).

---

## 3. Visual Verification Gallery (10 Captured Views)

### Desktop (`1440×900`) — Light & Dark Modes
![Consent Page — Desktop Light](./assets/consent-desktop-light.png)
![Consent Page — Desktop Dark](./assets/consent-desktop-dark.png)
![Privacy & Data Rights — Desktop Light](./assets/privacy-desktop-light.png)
![Privacy & Data Rights — Desktop Dark](./assets/privacy-desktop-dark.png)
![Account Settings — Desktop Light](./assets/account-desktop-light.png)
![Account Settings — Desktop Dark](./assets/account-desktop-dark.png)

### Mobile (`390×844`) & Slide-Over Navigation Drawer
![Consent Page — Mobile Light](./assets/consent-mobile-light.png)
![Privacy & Data Rights — Mobile Dark](./assets/privacy-mobile-dark.png)
![Account Settings — Mobile Light](./assets/account-mobile-light.png)
![Settings Mobile Drawer — Dark](./assets/settings-mobile-drawer-dark.png)

---

## 4. Verification Summary (Observed After Final Edit)

- `next typegen` & `pnpm typecheck`: **Passed** (`0` errors across all 5 packages + `apps/web`)
- `pnpm lint`: **Passed** (`0` errors/warnings)
- `pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=20000`: **17 passed (17)** files · **67 passed (67)** tests (`4/4` in `customer-f2c.test.tsx`)
- `pnpm build`: **Passed** (Next.js `16.5.1` Turbopack)
- `pnpm --filter @navisure/web exec playwright test --workers=1`: **33 passed (33)** (including F2-B `<->` F2-C desktop/mobile navigation from `/dashboard` sidebar, bottom privacy card, and profile menu without preview modals, Light/Dark `axe-core` WCAG 2.2 AA scans on all 3 F2-C pages, `1440×900` / `768×1024` / `390×844` zero overflow, reduced motion, mobile drawer, cross-route sync, and `/dashboard` return)
