# NaviSuRe — ADR-002 Stage INS-F4 Visual & Integration Gallery (`B` through `E`)

**Stage Coverage:** `INS-F4-A` (Foundation + `D2 Option A` Consent Amendment), `INS-F4-B` (`/products`, `/products?plan=<id>`, `/compare`), `INS-F4-C` (`/recommendations`), `INS-F4-D` (`/policy-lens`, `/policy-lens/[id]`, `/policy-lens/compare`), `INS-F4-E` (`/dashboard` wiring, responsive WCAG 2.2 AA QA)  
**Service Mode:** `NEXT_PUBLIC_SERVICE_MODE=mock` (Local Preview Simulation — zero live insurer feeds, Python ranker/LLM, cloud OCR workers, or database writes active)

---

## Visual Captures Overview

| Capture | Viewport | Theme | Route Covered |
|---|---|---|---|
| [products-desktop-light.png](./assets/products-desktop-light.png) | `1440×900` | Light Mode | `/products` (Editorial Hero, 4 Category Cards, `D1` Public Mode, Insurer Readiness Registry & Filters, 14 Synthetic Plans) |
| [products-tablet-light.png](./assets/products-tablet-light.png) | `768×1024` | System (Light) | `/products` (Tablet Responsive Grid, Insurer Pills & Category Artworks) |
| [compare-desktop-dark.png](./assets/compare-desktop-dark.png) | `1440×900` | Dark Mode | `/compare` (Dual Folios Hero, Summary Digest, Cover vs Outlay Bars, Sticky Matrix, `Ask NaviSuRe AI`) |
| [compare-mobile-light.png](./assets/compare-mobile-light.png) | `390×844` | Light Mode | `/compare` (Paired Plan A / Plan B Mobile Switcher, Summary Digest, Mobile AI Sheet Trigger, Zero Overflow) |
| [recommendations-desktop-light.png](./assets/recommendations-desktop-light.png) | `1440×900` | Light Mode | `/recommendations` (Hard Filter Audit Before Ranking, 4 Factor Bars, **NaviSuRe AI + Voice Orb**, Challenge Flow) |
| [recommendations-desktop-dark.png](./assets/recommendations-desktop-dark.png) | `1440×900` | Dark Mode | `/recommendations` (Full Nocturnal Theme Consistency with NaviSuRe AI & Hard Filter Audit) |
| [policylens-desktop-light.png](./assets/policylens-desktop-light.png) | `1440×900` | Light Mode | `/policy-lens` (Optical Lens Hero, Consent-Gated Dropzone, Job Tracker & Document Library) |
| [policylens-workbench-desktop-dark.png](./assets/policylens-workbench-desktop-dark.png) | `1440×900` | Dark Mode | `/policy-lens/syn-policylens-002` (Synchronized Document Preview, Insights Digest, Isolated **PolicyLens AI + Voice**, 4-Layer Evidence & Claim Verifier) |
| [policylens-workbench-mobile-dark.png](./assets/policylens-workbench-mobile-dark.png) | `390×844` | Dark Mode | `/policy-lens/syn-policylens-001` (Mobile Document Preview, 4-Layer Trust Stack & PolicyLens AI Trigger) |
| [policylens-compare-desktop-light.png](./assets/policylens-compare-desktop-light.png) | `1440×900` | Light Mode | `/policy-lens/compare` (Two-Document Policy Comparison, Conflict Tags & `Ask PolicyLens AI`) |
