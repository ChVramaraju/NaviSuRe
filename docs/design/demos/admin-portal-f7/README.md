# NaviSuRe Stage F7 — Admin Portal (`OPS-002` & `OPS-003`) Visual Evidence Gallery

**Product:** NaviSuRe (Navigation + Assurance) · **Team:** SyNtRax · **ZENITH 2K26** · **BFSI-02**  
**Stage:** `ADR-002 Stage F7` (`ADM-F7-A` through `ADM-F7-E`)  
**Service Mode:** `NEXT_PUBLIC_SERVICE_MODE=mock` (`Local Preview · Synthetic Governance`)  
**Capture Date:** `13 December 2026`

---

## Visual & Interactive Verification Summary

- **18 Canonical Routes Verified:** `/admin`, `/admin/advisors`, `/admin/customers`, `/admin/appointments`, `/admin/feedback`, `/admin/insurers`, `/admin/products`, `/admin/rules`, `/admin/ingestion`, `/admin/recommendations`, `/admin/models`, `/admin/monitoring`, `/admin/consent`, `/admin/communications`, `/admin/audit`, `/admin/rbac`, `/admin/analytics`, `/admin/settings`.
- **Three Coordinated Visual Particle / Diagram Layers:**
  1. **Layer 1 Global Ambient Particles (`workspace-ambient-particles-canvas`):** Shared across all 18 routes behind `AdminWorkspaceShell` + `SidebarLighthouseVisual` + seamless burgundy-to-ivory/nocturnal backdrop.
  2. **Layer 2 Illustration-Integrated Particles (`admin-hero-particles-*`):** Clipped inside 5 bespoke editorial watercolor plates (`hero-admin-command.jpg`, `banner-advisor-verification.jpg`, `banner-customer-privacy.jpg`, `banner-catalog-provenance.jpg`, `banner-ai-monitoring.jpg`).
  3. **Layer 3 Animated System Storytellers (`AdminSystemDiagrams.tsx`):** Advisor verification pipeline, deterministic eligibility hard-filter tree (pre-ML), 8-stage PolicyLens ingestion pipeline, and system integration topology.
- **Accessibility & Responsive Checks:** `0` WCAG 2.2 AA `axe-core` violations across Light & Dark modes on all 18 routes (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`) with `0px` horizontal overflow, `0` console errors, `0` page errors, and `0` HTTP `>=400` responses.

---

## Verified Screenshot Manifest (`20` Captures)

| Filename | Route | Viewport & Theme | Highlights Verified |
|---|---|---|---|
| `assets/01-command-centre-desktop-light.png` | `/admin` | `1440×900` Light | Burgundy-to-ivory seamless workspace, `hero-admin-command.jpg` w/ animated particles, KPIs (`2` pending advisors, `200` scrubbed customers, `6` `not_deployed` HF models), audit summary |
| `assets/01-command-centre-desktop-dark.png` | `/admin` | `1440×900` Dark | Nocturnal burgundy `#171213` dark canvas, `ADR-001` champagne-gold highlights, dual particles |
| `assets/02-advisors-desktop-light.png` | `/admin/advisors` | `1440×900` Light | `banner-advisor-verification.jpg`, Advisor lifecycle pipeline diagram, `syn-adv-14` verification dossier & high-risk confirmation flow |
| `assets/02-advisors-desktop-dark.png` | `/admin/advisors` | `1440×900` Dark | Full dark theme parity across advisor dossier, checklist toggle, and lifecycle action controls |
| `assets/03-products-provenance-desktop-dark.png` | `/admin/products` | `1440×900` Dark | `banner-catalog-provenance.jpg`, 14 synthetic catalog plans, 6-tier provenance badges, `Publish Demo` / `Unpublish` gates |
| `assets/03-products-provenance-desktop-light.png` | `/admin/products` | `1440×900` Light | Light theme catalog cards, provenance URL/version/checksum summaries, draft creator trigger |
| `assets/04-eligibility-rules-desktop-dark.png` | `/admin/rules` | `1440×900` Dark | Deterministic hard-filter tree strictly before ML ranking, age/income thresholds & dry-run audit trail |
| `assets/04-eligibility-rules-desktop-light.png` | `/admin/rules` | `1440×900` Light | Light theme rule editor with min <= max deterministic validation guards |
| `assets/05-models-registry-desktop-light.png` | `/admin/models` | `1440×900` Light | `banner-ai-monitoring.jpg`, 6 mandatory HF model constellation truthfully `not_deployed`, zero fabricated metrics, 9-locale slice readiness |
| `assets/05-models-registry-desktop-dark.png` | `/admin/models` | `1440×900` Dark | Dark theme model registry & Admin rollback gate toggle |
| `assets/06-monitoring-topology-desktop-dark.png` | `/admin/monitoring` | `1440×900` Dark | System topology map, LangGraph 6-specialist matrix, honest Voice/WhatsApp compliance locks |
| `assets/06-monitoring-topology-desktop-light.png` | `/admin/monitoring` | `1440×900` Light | Light theme service readiness map & offline provider disclosures |
| `assets/07-audit-explorer-desktop-light.png` | `/admin/audit` | `1440×900` Light | Append-only WORM session audit table, category/role/search filters, redacted CSV preview, JSON inspector |
| `assets/07-audit-explorer-desktop-dark.png` | `/admin/audit` | `1440×900` Dark | Dark theme immutable session audit ledger & explicit `local_preview_session_only` disclosure |
| `assets/08-rbac-governance-desktop-dark.png` | `/admin/rbac` | `1440×900` Dark | 4-role permission boundary matrix (`customer`, `advisor`, `ops`, `admin`) & anti-self-lockout guard on `syn-admin-01` |
| `assets/08-rbac-governance-desktop-light.png` | `/admin/rbac` | `1440×900` Light | Light theme operator assignment matrix & high-risk RBAC modal trigger |
| `assets/09-command-centre-tablet-light.png` | `/admin` | `768×1024` Light | Clean hamburger navigation trigger, 2-column KPI alignment, `0px` horizontal overflow |
| `assets/09-command-centre-tablet-dark.png` | `/admin` | `768×1024` Dark | Dark tablet responsive harmony across header utility bar & hero cards |
| `assets/10-command-centre-mobile-light.png` | `/admin` | `390×844` Light | Clean mobile drawer toggle, stacked hero illustration w/ glowing particles below actions |
| `assets/10-command-centre-mobile-dark.png` | `/admin` | `390×844` Dark | Mobile Dark accessibility & contrast (`0` WCAG axe violations) |
