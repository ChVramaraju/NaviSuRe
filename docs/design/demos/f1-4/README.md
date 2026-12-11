# NaviSuRe Stage F1.4 — Integration, Responsiveness, Accessibility & Performance Verification

Verified against the production Next.js 16.5.1 build (`pnpm --filter @navisure/web build`) on branch `sanjit-frontend-deployment` with frozen **F1.1 `IntroGate`**, frozen **F1.2.1 `AmbientNavigationCanvas`**, **F1.2.2 `PublicShell`**, **F1.3 `LandingPageExperience`**, and non-destructively derived multi-size `/favicon.ico` (`apps/web/public/branding/nsr-favicon.ico`).

## Measured Production Telemetry (`1280×720`)

Observed via Chromium PerformanceObserver & ResourceTiming inside `apps/web/e2e/f1-4-qa.spec.ts`:

- **Returning Visit (`nsr_intro_seen_v1=true`, intro WebGL skipped):**
  - `FCP`: `668 ms`
  - `LCP`: `928 ms`
  - `CLS`: `0.044` (`<= 0.05`)
  - Transferred JS: `283.8 KB` (Three.js intro chunk excluded; `introCanvasMounted === false`)
  - Transferred Images: `4 KB` (`BrandEmblem` `sizes` optimization)
  - Failed network requests (`>= 400`): `0`
- **First Visit (lazy Three.js intro active -> Skip Intro):**
  - Transferred JS: `555.6 KB` (`+271.8 KB` lazy-loaded Three.js intro bundle)
  - Transferred Images: `4 KB`
  - Failed network requests (`>= 400`): `0`

## Responsive Verification Matrix

| Laptop (`1280×720`) Light | Laptop (`1280×720`) Dark |
| :---: | :---: |
| ![Laptop 1280 Light](./assets/f1-4-laptop-1280-light.png) | ![Laptop 1280 Dark](./assets/f1-4-laptop-1280-dark.png) |

| Tablet Landscape (`1024×768`) Light | Mobile (`390×844`) Light |
| :---: | :---: |
| ![Tablet 1024 Light](./assets/f1-4-tablet-1024-light.png) | ![Mobile 390 Light](./assets/f1-4-mobile-390-light.png) |

| Tablet Portrait (`768×1024`) Light | Tablet Portrait (`768×1024`) Dark |
| :---: | :---: |
| ![Tablet 768 Light](./assets/f1-4-tablet-768-light.png) | ![Tablet 768 Dark](./assets/f1-4-tablet-768-dark.png) |
