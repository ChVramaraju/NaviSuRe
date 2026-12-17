<div align="center">

# NaviSuRe — Frontend Monorepo, Design System & Deployment

**Branch:** `sanjit-frontend-deployment` · **Lead:** Sanjit · **ZENITH 2K26 · Team SyNtRax (BFSI-02)**  
**Production Frontend:** `https://syntraxapp.xyz` · `https://www.syntraxapp.xyz` (Vercel · Next.js 16 + pnpm Workspaces)

[![Next.js 16](https://img.shields.io/badge/Next.js-16_App_Router-713B4A?style=for-the-badge)](apps/web/README.md)
[![React 19](https://img.shields.io/badge/React-19_&_TS_5-80617C?style=for-the-badge)](apps/web/package.json)
[![Workspaces](https://img.shields.io/badge/pnpm-5_Shared_Packages-D8B991?style=for-the-badge)](pnpm-workspace.yaml)
[![i18n](https://img.shields.io/badge/next--intl-9_Indian_Locales-463A39?style=for-the-badge)](apps/web/messages)

</div>

---

## Frontend Workstream Responsibility (`sanjit-frontend-deployment`)

This owner branch contains the complete **NaviSuRe user interface, monorepo package architecture, ADR-001 visual design system, autonomous WebGL particle intro, 9-language localization parity, dual API/Mock adapter layer, and Vercel deployment configuration** (`apps/web/` + `packages/*`).

---

## Monorepo Frontend Architecture & Workspace Graph

```mermaid
flowchart TB
  subgraph Workspaces["Shared Monorepo Packages (packages/*)"]
    TOK["@navisure/design-tokens\nADR-001 Light & Dark Tokens\nWCAG 2.2 AA Contrast Verified"]
    CFG["@navisure/shared-config\nRole Route Groups · Locale Map\nService Mode Resolvers"]
    TYP["@navisure/shared-types\nStrict TS Domain Contracts\nCustomer · Advisor · Admin · PolicyLens"]
    SCH["@navisure/shared-schemas\nZod Validation · Form & API Schemas"]
    CLI["@navisure/api-client\nTyped HTTP / Auth / Retry Bridge"]
  end

  subgraph WebApp["Next.js 16 App Router (apps/web)"]
    APP["66 App Router Pages (+2 Handlers)\nPublic · Auth · Customer · Advisor · Admin"]
    FEAT["Modular Feature Workbenches\nFinancial Intelligence · Discovery · PolicyLens\nAdvisor AI · Voice · Admin Governance"]
    ADP["Live / Mock Adapter Layer\nNEXT_PUBLIC_SERVICE_MODE=live | mock"]
    I18N["next-intl Reactive Locale Switcher\nen · hi · te · ta · kn · ml · bn · mr · gu"]
  end

  TOK & CFG & TYP & SCH & CLI --> WebApp
  ADP -->|"Live Mode (HTTP Bearer + Supabase SSR)"| API["FastAPI Backend Gateway\napi.syntraxapp.xyz"]
  ADP -->|"Preview Mode (100% Clearly Labeled Synthetic Fixtures)"| MOCK["Synthetic Fixtures\n14 Plans · 200 Profiles · 15 Advisors"]
```

---

## Brand Identity & ADR-001 Palette Governance

- **Permanent Emblems:** The `NaviSuRe` wordmark and `NSR` standalone mark retain their permanent blue, purple, and gold brand gradients across all Light and Dark views (`NSR` / `NaviSuRe`).
- **Light Mode Surface System:** Warm Ivory (`#F7F1EB`), Elevated Card (`#FFFDFB`), Dusty Rose (`#E9DCD5`), Warm Espresso text (`#463A39`), Muted text (`#635453`), Deep Burgundy primary (`#713B4A`), Muted Plum secondary (`#80617C`), Champagne Gold accent (`#D8B991`).
- **Approved Dark Mode System (`ADR-001`):** Canvas (`#171213`), Surface (`#211A1C`), Card (`#2A2124`), Elevated (`#33282B`), Primary Text (`#F7F1EB`), Muted Text (`#D3C3BE`), Primary Fill (`#9E566A`), Focus Ring (`#E5C8A3`), and WCAG-verified status tokens.
- **Autonomous Atmospheric WebGL (`THREE` + GSAP + ScrollTrigger):** Autonomous ambient navigation particles honoring `prefers-reduced-motion`, skip actions, replay guard, and WebGL-unavailable fallbacks (zero webcam or hand tracking).

---

## Curated Visual Verification Showcase (`docs/design/demos/`)

<div align="center">
<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/demos/customer-workspace-redesign/assets/dashboard-desktop-light.png" alt="Customer Dashboard Light Mode" /><br/>
      <sub><b>Customer Dashboard — Light</b> (<code>/dashboard</code>)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/demos/customer-workspace-redesign/assets/dashboard-desktop-dark.png" alt="Customer Dashboard Dark Mode" /><br/>
      <sub><b>Customer Dashboard — Dark</b> (<code>/dashboard</code>)</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/demos/financial-intelligence-f3/assets/needs-analysis-desktop-light.png" alt="Needs Analysis Financial Intelligence" /><br/>
      <sub><b>Financial Needs Analysis</b> (<code>/needs-analysis</code>)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/demos/insurance-discovery-f4/assets/recommendations-desktop-dark.png" alt="Personalized Suitability Recommendations" /><br/>
      <sub><b>Suitability Recommendations</b> (<code>/recommendations</code>)</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/demos/advisor-portal-f6/assets/03-calendar-desktop-light.png" alt="Advisor Availability Calendar" /><br/>
      <sub><b>Advisor Calendar & Slots</b> (<code>/advisor/calendar</code>)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/demos/admin-portal-f7/assets/05-models-registry-desktop-dark.png" alt="Admin ML Model Constellation" /><br/>
      <sub><b>Admin ML Model Registry</b> (<code>/admin/models</code>)</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/demos/i18n-multilang/assets/dashboard-hi-desktop.png" alt="Hindi Localized Dashboard" /><br/>
      <sub><b>9-Language Parity — Hindi</b> (<code>LocaleSwitcher</code>)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/demos/i18n-multilang/assets/dashboard-te-desktop.png" alt="Telugu Localized Dashboard" /><br/>
      <sub><b>9-Language Parity — Telugu</b> (<code>LocaleSwitcher</code>)</sub>
    </td>
  </tr>
</table>
</div>

---

## Route Architecture Overview (`apps/web/src/app/` — 66 Pages)

| Route Group | Page Count | Highlights |
|---|---|---|
| `(public)` | `1` | Autonomous intro + full landing journey (`/`) |
| `(auth-login)` & `(auth-register)` | `5` (+callback) | Split-screen particle auth (`/login`), Pre-Consent OTP Gate (`/register`), `/verify-otp`, `/forgot-password`, `/reset-password` |
| `(customer)` & `(customer-settings)` | `9` | Voice-First & Tri-State Onboarding (`/onboarding`, `/discovery`, `/discovery/review`, `/profile`), Consent & Privacy Rights (`/onboarding/consent`, `/settings/*`) |
| `(customer-dashboard)`, `(customer-financial)`, `(customer-discovery)`, `(customer-workspace)` | `17` | `/dashboard`, `/needs-analysis`, `/needs-analysis/scenarios`, `/future-shield`, `/products`, `/compare`, `/recommendations`, `/policy-lens*`, `/advisor-ai`, `/advisors`, `/appointments`, `/voice`, `/notifications`, `/education`, `/faq` |
| `(advisor)` | `16` | Dedicated `AdvisorWorkspaceShell` with verified vs pending KYC boundaries (`/advisor/*`) |
| `(admin)` | `18` | Admin Governance Command Centre (`/admin/*` — advisors, insurers, products, ingestion, rules, models, monitoring, RBAC, audit) |

---

## Quality Checks & Deployment (`Vercel`)

```mermaid
flowchart LR
  PUSH["Push / PR\nsanjit-frontend-deployment | develop | main"] --> CI["GitHub Actions: frontend-quality\npnpm install --frozen-lockfile\npnpm typecheck -> pnpm lint -> vitest"]
  PUSH --> VERCEL["Vercel Build (Root: apps/web)\napps/web/vercel.json ignoreCommand:\nBuilds when package.json present; skips owner non-FE branches"]
```

### Local Development

```bash
cp apps/web/.env.example apps/web/.env.local
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=30000
pnpm --filter @navisure/web dev
```

> Configure public runtime variables (`NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_SERVICE_MODE`, `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`) in [`apps/web/.env.local`](apps/web/.env.example). Never place privileged server secrets in `NEXT_PUBLIC_*` keys.
