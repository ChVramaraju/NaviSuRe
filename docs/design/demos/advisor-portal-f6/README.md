# NaviSuRe Stage F6 — Advisor Portal Visual & Verification Gallery

**Stage:** Stage F6 — Complete Advisor Portal (`ADV-F6-A` through `ADV-F6-E` · `ADV-002`, `ADV-003`)  
**Service Mode:** `NEXT_PUBLIC_SERVICE_MODE=mock` (Local Preview with 15 synthetic advisors `syn-adv-01..15` and read-only session projection from `useAdvisorConnectionStore`)

## Key Design & Privacy Evidence Captured

- **Independent `AdvisorWorkspaceShell`:** Burgundy editorial sanctuary sidebar transitioning cleanly to Warm Ivory (`#F7F1EB`) Light Mode cards and Nocturnal Burgundy (`#171213` / `#211A1C`) Dark Mode surfaces (`ADR-001`).
- **Editorial Hero Illustration:** Custom generated artwork ([`hero-advisor-sanctuary.jpg`](../../../../apps/web/public/branding/advisor-portal/hero-advisor-sanctuary.jpg)) integrated on `/advisor/dashboard`.
- **WCAG 2.2 AA & Responsive Overflow:** `0` axe-core violations across all 15 Advisor Portal routes in Light & Dark Mode across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`) with `<= 1px` horizontal overflow.
- **Strict Isolation & Honesty:** Verified `PolicyLens` PDF isolation (`/advisor/policylens`), isolated Advisor AI (`/advisor/ai`), locked telephony (`complianceVerified: false`), pending verification booking lock (`syn-adv-14`), HTTP `403` boundary screen, and 9-language reactivity.

## Verified Capture Inventory (`assets/`)

- `01-dashboard-desktop-light.png` & `01-dashboard-desktop-dark.png` — `/advisor/dashboard`
- `02-enquiries-desktop-light.png` & `02-enquiries-desktop-dark.png` — `/advisor/enquiries`
- `03-calendar-desktop-light.png` & `03-calendar-desktop-dark.png` — `/advisor/calendar`
- `04-appointments-desktop-light.png` & `04-appointments-desktop-dark.png` — `/advisor/appointments`
- `05-follow-ups-desktop-light.png` & `05-follow-ups-desktop-dark.png` — `/advisor/follow-ups`
- `06-advisory-desktop-light.png` & `06-advisory-desktop-dark.png` — `/advisor/advisory`
- `07-advisor-ai-desktop-light.png` & `07-advisor-ai-desktop-dark.png` — `/advisor/ai`
- `08-voice-desktop-light.png` & `08-voice-desktop-dark.png` — `/advisor/voice`
- `09-policylens-boundary-desktop-light.png` & `09-policylens-boundary-desktop-dark.png` — `/advisor/policylens`
- `10-analytics-desktop-light.png` & `10-analytics-desktop-dark.png` — `/advisor/analytics`
- `11-onboarding-desktop-light.png` & `11-onboarding-desktop-dark.png` — `/advisor/onboarding`
- `12-profile-desktop-light.png` & `12-profile-desktop-dark.png` — `/advisor/profile`
- `13-dashboard-telugu-desktop.png` — Telugu regional locale rendering at `1440×900`
- `14-dashboard-tablet-light.png` & `15-dashboard-tablet-dark.png` — Tablet `768×1024`
- `16-dashboard-mobile-light.png` & `17-dashboard-mobile-dark.png` — Mobile `390×844`
