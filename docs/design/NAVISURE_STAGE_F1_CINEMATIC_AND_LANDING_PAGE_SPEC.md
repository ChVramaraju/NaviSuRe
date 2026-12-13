# NaviSuRe Stage F1 — Master Development Specification
## Cinematic Particle Reveal & Original Landing Page

- **Status:** Final Planning Blueprint — Pending Explicit User Approval (including Logo Asset Previews)
- **Date:** 2026-12-10
- **Branch:** `sanjit-frontend-deployment` (Base commit: `2ce1f76`; Stage F0 local work preserved)
- **Authoritative Inputs:** `AGENTS.md`, `docs/architecture/adr/ADR-001-approved-visual-palette-and-theme-strategy.md`, `docs/architecture/adr/ADR-002-frontend-and-master-roadmap-stage-mapping.md`, `docs/design/NAVISURE_UI_UX_SPECIFICATION.md`, `docs/product/NAVISURE_FRONTEND_TRACEABILITY_MATRIX.md`

---

## 1. Authoritative Role Separation of Visual Assets

| Asset File (`docs/design/references/`) | Format & Size | Alpha Channel | Authoritative Role | Usage Rule |
|---|---|---|---|---|
| `Glossy NSR Family Shield Emblem (1).png` | PNG (`1,620,867` bytes), `1536 × 1024`, 8-bit `RGB` | None (`tRNS=False`) | **Official Standalone `NSR` Emblem** | Used wherever the standalone NaviSuRe brand emblem is required (landing header, hero brand mark, favicon/brand lockups). Never embed the tagline inside it. |
| `NaviSuRe_ Guiding Life Forward (1).png` | PNG (`1,788,350` bytes), `1536 × 1024`, 8-bit `RGB` | None (`tRNS=False`) | **Complete Final Particle-Animation Target** | Defines the complete Scene 5–6 particle destination: top `NSR` emblem + middle `NaviSuRe` wordmark (paper-plane `i`-dot) + bottom tagline + original relative positioning and proportions. |
| `WhatsApp Video 2026-12-08 at 6.45.36 PM.mp4` | MP4 (`29,738,233` bytes), `1920 × 1200`, `24.10s`, `avc1` + `mp4a` | N/A | **Landing Motion & Interaction Reference** | Inspiration for staggered entrance, calm negative space, mouse-responsive spline/node/ripple background, and continuous canvas transitions. Not a layout/brand template. |
| Instagram Reel (`DfI4GnnCdfn`) | Publicly accessible Reel (`@saimon_jaman`) | N/A | **Particle Motion Reference** | Inspiration for 3D perspective depth, luminous convergence trails, and multi-stage particle transitions. Hand tracking, gestures, webcam input, and sword motifs are strictly rejected. |

### 1.1 Approved Asset Extraction & Theme Rules (User-Confirmed)
1. **Image 1 (`NSR` Emblem):**
   - **Light Mode:** Uses the approved non-destructive transparent `RGBA` derivative (`apps/web/public/branding/nsr-emblem-light.png`, `1186 × 906` tight artwork bounds inside `1536 × 1024`).
   - **Dark Mode:** Transparent extraction is **not** used on Dark Mode; instead, Dark Mode renders the **unaltered original** `Glossy NSR Family Shield Emblem (1).png` (`apps/web/public/branding/nsr-emblem-original.png`) inside a Warm Ivory (`#F7F1EB`) contained surface/backing with subtle Champagne Gold (`#D8B991`) framing.
2. **Image 2 (Complete Particle Target):**
   - Uses weighted stratified particle sampling across all three zones (**NSR emblem + NaviSuRe wordmark + complete tagline**, baked into `apps/web/public/branding/logo-particle-targets.json`). Sampling-zone boundaries are strictly internal to the build-time sampler and never appear visually.
   - Scene 6 crisp final reveal uses the **unaltered original Image 2 artwork** (`apps/web/public/branding/navisure-full-reveal.png`) in both Light Mode and Dark Mode (framed on a clean Warm Ivory stage surface with subtle Champagne Gold border in Dark Mode so the original artwork remains completely unmodified).

---

## 2. Retain / Adapt / Reject Analysis

### 2.1 Instagram Particle Reel (`DfI4GnnCdfn`)

| Retain | Adapt | Reject |
|---|---|---|
| True 3D perspective depth with near/far particle scaling and luminous additive trails. | Express NaviSuRe's coherent narrative: **Family → Financial Connections → Protection → Guidance → NaviSuRe Identity**. | **All** webcam, hand tracking, finger tracking, and camera-based gesture control. |
| Smooth velocity easing and distinct choreography phases culminating in symmetric convergence. | Autonomous ~10s timeline starting in `ADR-001` tones (Warm Ivory `#F7F1EB`, Champagne Gold `#D8B991`, Muted Plum `#80617C`, Burgundy `#713B4A`) and shifting into Image 2's exact RGB gradients on assembly. | Green/orange sword shapes, fantasy `MagicCircle` aesthetic, and creator identity. |

### 2.2 WhatsApp Landing Video (`WhatsApp Video 2026-12-08 at 6.45.36 PM.mp4`)

| Retain | Adapt | Reject |
|---|---|---|
| Generous negative space, staggered entrance (`brand` → `headline` → `CTA`), and unhurried rhythm. | Warm Ivory (`#F7F1EB`) Light Mode and intentional Espresso-Plum (`#171213`) Dark Mode surfaces with Deep Burgundy & Champagne Gold accents (`ADR-001`). | `RELAY` brand, dark-green pill CTA, monospace enterprise aesthetic, or copying exact layout/text. |
| Full-bleed ambient spline/node network with smooth cursor deflection, transient constellation triangles, and soft concentric ripples. | NaviSuRe guidance-trajectory mesh (`AmbientNavigationCanvas`) strictly behind readable content (`pointer-events: none`), with autonomous touch drift on mobile and static freeze for `prefers-reduced-motion`. | Redesigning `/login` or `/register` (explicitly out of scope for Stage F1; links connect to Stage F0 auth shells). |

---

## 3. Part A — Seven-Scene Cinematic Particle Storyboard (~14.2s Total with 3.7s Brand Hold)

- **Narrative Arc:** **Family → Financial Connections → Protection → Guidance → NaviSuRe Identity**
- **Controls & Guards:** Immediate `"Skip Intro"` button (keyboard & screen-reader accessible throughout); `sessionStorage` replay guard prevents forced replay during internal navigation (`?intro=replay` or header trigger allows manual replay); `prefers-reduced-motion: reduce` and WebGL-unavailable contexts render an immediate crisp static brand reveal with direct entry to the landing page.
- **Particle Budget:** `18,000` points (desktop high), `11,000` points (standard laptop/tablet), `6,000` points (mobile `<768px`).

| Scene | Time | Particle Behavior & Storytelling | Target Geometry & Color Transition |
|---|---|---|---|
| **1. Emergence** | `0.0s – 1.6s` | Independent luminous particles fade into 3D space (`z ∈ [-6, +4]`), drifting smoothly along curl-noise currents to evoke individual lives and horizons. | Warm Ivory (`#F7F1EB`) & Champagne Gold (`#D8B991`) motes with soft radial shader glow. |
| **2. Connection (Family & Financial Links)** | `1.6s – 3.5s` | Particles organize into subtle human/family-scale clusters linked by dynamic constellation lines (`LineSegments` capped `<= 280`), illustrating dependents, goals, and shared responsibilities. | Muted Plum (`#80617C`) and Champagne Gold (`#D8B991`) filaments pulsing softly between nodes. |
| **3. Protection & Guidance** | `3.5s – 5.4s` | Constellation arcs sweep upward into a protective shield-inspired canopy while golden leading particles trace an ascending `S`-shaped guidance trajectory through the center. | Transitioning toward Deep Burgundy (`#713B4A`), Champagne Gold, and luminous sapphire-gold accents. |
| **4. Convergence** | `5.4s – 7.3s` | All active particles accelerate smoothly via cubic-in-out spring interpolation toward pre-baked normalized `(x, y, z, r, g, b)` positions sampled across **Image 2** (`1:1` matched to viewport reveal footprint). | Individual particle colors interpolate from interface warmth to luminous Image 2 target colors. |
| **5. Complete Particle Assembly (Image 2)** | `7.3s – 8.7s` | Particles lock cleanly onto Image 2's full layout (`82vh` height / `3:2` aspect) by `7.9s` and hold settled as recognizable luminous particles: **NSR emblem at top**, **NaviSuRe wordmark underneath**, and **2-line tagline + gold rules below**. | Crisp settled silhouette across all three zones of `NaviSuRe_ Guiding Life Forward (1).png` before cross-fade. |
| **6. Crisp Brand Reveal + 3.7s Hold** | `8.7s – 13.2s` | Cross-fade (`8.7s–9.5s`) into unaltered **Image 2** artwork, followed by **3.7 seconds (`9.5s–13.2s`) of uninterrupted hold** (no fade-out, no zoom, tagline 100% readable) in both Light (`#F7F1EB`) and Dark (`#171213`) modes. | Full-resolution unaltered Image 2 reveal; tagline text also exposed via `sr-only` for screen readers. |
| **7. Landing-Page Transition** | `13.2s – 14.2s` | After the full brand hold completes, particles relax outward and the intro stage fades cleanly into the landing page on the active theme. | Three.js `BufferGeometry`, `ShaderMaterial`, textures, and GSAP timeline dispose cleanly on completion. |

---

## 4. Part B — Original NaviSuRe Landing Page Specification

### 4.1 Responsive Navigation (`LandingHeader`)
- **Brand Left:** Official standalone **Image 1 (`NSR` emblem)** + clean `NaviSuRe` wordmark + subtle `"Replay Intro"` trigger.
- **Links Center:** `Home` (`#hero`), `About` (`#about`), `Features` (`#features`), `How It Works` (`#how-it-works`), `Trust and Transparency` (`#trust`).
- **Actions Right:** `LocaleSwitcher` (9 planned languages), `ThemeToggle` (`Light` / `Dark` / `System`), `Sign In` (`/login`), and primary `Get Started` (`/register`).
- **Mobile (`< 1024px`):** Accessible Radix `Dialog`/Drawer menu with keyboard focus trap and Escape dismissal.

### 4.2 Mouse-Responsive & Touch Ambient Background (`AmbientNavigationCanvas`)
- **Desktop (`pointer: fine`):** 2D Canvas rendering subtle `Champagne Gold #D8B991` and `Muted Plum #80617C` flowing trajectory splines and financial-waypoint nodes (`fixed inset-0 z-0 pointer-events-none aria-hidden="true"`):
  - `lerp` (`0.08`) 3-layer cursor parallax (`±6px / ±12px / ±18px`).
  - Gentle radial node deflection (`radius: 160px`, `maxOffset: 14px`) + transient local micro-connections near the pointer.
  - Soft expanding concentric ripple (`opacity <= 0.14`, `1.4s` decay) on cursor sweeps/clicks.
- **Mobile / Touch (`pointer: coarse`) & Reduced Motion:** Autonomous slow wave drift + subtle scroll parallax on touch; static frozen composition under `prefers-reduced-motion: reduce`. Pauses automatically when `document.hidden === true`.

### 4.3 Landing Sections & Content Hierarchy
1. **Hero (`#hero`):** Official **Image 1 (`NSR` emblem)** + `NaviSuRe` wordmark, plain-language family headline, concise value summary, animated cursor-responsive background, primary `"Get Started"` (`/register`), secondary `"Sign In"` (`/login`), and honest synthetic/demo platform indicator.
2. **About NaviSuRe (`#about`):** Explains Navigation + Assurance, why generic income-multiplier shortcuts fail families with loans, dependents, and goals, and how NaviSuRe delivers structured, explainable guidance.
3. **Product Features (`#features`):**
   - **Financial Discovery:** Income, expenses, savings/assets (separating liquid vs. illiquid), liabilities, dependents, financial goals, and existing insurance.
   - **Protection Analysis:** Deterministic Human Life Value (HLV), Needs Approach, required cover, existing cover, protection gap, and **affordability considerations** (no crisis-proof affordability promises; distinct from health/job-loss cover).
   - **FutureShield:** Hypothetical financial scenario simulator for income shocks, expense spikes, coverage levels, and policy durations (labelled sensitivity analysis, not guaranteed forecast).
   - **PolicyLens:** Independent policy document evaluator for benefits, conditions, exclusions, side-by-side comparisons, and evidence-backed explanations (explicitly states `Unknown` where evidence is insufficient; no fabricated insurer integrations).
4. **How It Works (`#how-it-works`):** 5-step ScrollTrigger-paced visual journey: (1) Understand financial circumstances → (2) Calculate protection requirements → (3) Discover potentially suitable options → (4) Evaluate and compare policies → (5) Connect with an advisor when required.
5. **Trust & Transparency (`#trust`):** Explainable deterministic calculations, transparent assumptions, evidence-backed recommendations, privacy & granular consent/RLS, clear limitations, human advisor support, and planned 9-language accessibility (`en, hi, te, ta, kn, ml, bn, mr, gu` with parity testing notice). Zero fabricated testimonials, partnerships, or metrics.
6. **Final CTA & Footer (`#cta`):** Clear invitation linking `"Get Started"` (`/register`) and `"Sign In"` (`/login`) to existing Stage F0 routes without altering auth screens.

---

## 5. Technical Architecture & State Boundaries

- **Strict Separation:** WebGL/Three.js (`ParticleSwarmMesh`) and 2D Canvas (`AmbientNavigationCanvas`) run inside `useRef` + `useFrame` / `requestAnimationFrame` loops with **zero per-frame React `setState`**.
- **Lazy Loading:** `ParticleStageCanvas` loads via `next/dynamic(..., { ssr: false })` only when the intro plays; returning visitors skip loading Three.js entirely unless replaying manually.
- **Asset Pipeline:** `targetSampler.ts` consumes pre-baked normalized `(x, y, z, r, g, b)` typed arrays derived from `NaviSuRe_ Guiding Life Forward (1).png` (Image 2), while UI brand slots reference the approved Image 1 `NSR` derivative.
- **Lifecycle & Disposal:** Every Three.js geometry/material/texture, GSAP `gsap.context()`, `ScrollTrigger`, `MediaQueryList`, `ResizeObserver`, and `visibilitychange` listener disposes deterministically on unmount.

---

## 6. Measurable Acceptance Criteria

- **Functional:** 7-scene intro runs autonomously without camera/webcam prompts; `"Skip Intro"` exits immediately; `sessionStorage` prevents unwanted replay; all nav links, `/login`, and `/register` transitions work cleanly.
- **Visual & Brand:** Image 1 standalone `NSR` emblem and Image 2 full target preserve exact proportions, typography, and blue/purple/gold gradients; Light (`ADR-001`), Dark (`ADR-001`), and System themes apply seamlessly.
- **Accessibility (WCAG 2.2 AA):** `prefers-reduced-motion` and WebGL-fallback paths verified; keyboard Tab/Escape focus traps and `:focus-visible` outlines verified; `@axe-core/playwright` (`wcag2a/aa`, `wcag21a/aa`, `wcag22aa`) reports `0` violations in both Light and Dark Mode.
- **Performance & Runtime:** `0` console errors, `0` uncaught `pageerror`, `0` 4xx/5xx asset requests; CLS `<= 0.05`; mobile `390 × 844` horizontal overflow `=== 0`; `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` all pass after final edits.
