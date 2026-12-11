# ADR-001: Approved Visual Palette and Theme Strategy

- **Status:** Accepted (Light Mode & Approved Dark Mode Palettes)
- **Date:** 2026-12-10
- **Workstream:** Frontend & Design (`sanjit-frontend-deployment`)
- **Supersedes Provisional Wording In:** `NAVISURE_MASTER_FOUNDATION_SPEC.md` (§8), `docs/design/NAVISURE_UI_UX_SPECIFICATION.md`

---

## 1. Context
Earlier foundation specifications (`NAVISURE_MASTER_FOUNDATION_SPEC.md` §8 and `docs/design/NAVISURE_UI_UX_SPECIFICATION.md`) described *"Burgundy/mulberry + antique/champagne gold + warm neutrals"* as provisional and pending explicit approval. The user has now confirmed the exact six-color interface palette, preserved the permanent logo identity, and mandated Light Mode, intentional Dark Mode, and System preference compliant with WCAG 2.2 AA.

## 2. Decision — Approved Brand & Interface Palette

### 2.1 Permanent Logo Independence
- **Wordmark:** `NaviSuRe` · **Standalone Emblem:** `NSR`
- **Logo colors:** Approved blue, purple, and gold gradients remain **unchanged** and independent of the interface palette.
- **Tagline rule:** *"A platform that guides people towards suitable life protection and more confident decisions."* appears during the cinematic title sequence only — never inside the permanent logo.

### 2.2 Approved Interface Color Palette (Exact Hex Values)
| Token Name | Hex | Role in Interface |
|---|---|---|
| **Deep Burgundy** | `#713B4A` | Primary brand accent, primary CTAs (Light Mode), key headings/active indicators |
| **Warm Ivory** | `#F7F1EB` | Primary page canvas (Light Mode), primary foreground text (Dark Mode) |
| **Champagne Gold** | `#D8B991` | Secondary warm highlight, badges, subtle dividers, Dark Mode interactive accent |
| **Muted Plum** | `#80617C` | Secondary brand accent, secondary tags, analytical series accent |
| **Dusty Rose** | `#E9DCD5` | Elevated secondary surfaces, subtle callout cards, hover tints (Light Mode) |
| **Warm Espresso** | `#463A39` | Primary body text & high-contrast ink (Light Mode), subtle structural ink |

**Guardrails:**
- Avoid generic blue fintech styling and green-dominant brand identity.
- Avoid excessive glassmorphism and overused background gradients.

### 2.3 Light Mode Semantic & Accessibility Tokens (WCAG 2.2 AA Verified)
| Token | Hex | Paired Against | Computed Contrast Ratio |
|---|---|---|---|
| `bg.canvas` | `#F7F1EB` (Warm Ivory) | — | — |
| `bg.surface` | `#FFFDFB` | — | — |
| `bg.subtle` | `#E9DCD5` (Dusty Rose) | — | — |
| `text.primary` | `#463A39` (Warm Espresso) | `#F7F1EB` / `#FFFDFB` / `#E9DCD5` | `9.73:1` / `10.75:1` / `8.14:1` |
| `text.muted` | `#635453` | `#F7F1EB` | `6.41:1` |
| `interactive.primary` | `#713B4A` (Deep Burgundy) | `#F7F1EB` (text on fill: `#F7F1EB`) | `7.72:1` |
| `interactive.secondary` | `#80617C` (Muted Plum) | `#F7F1EB` (text on fill: `#F7F1EB`) | `4.78:1` |
| `accent.gold` | `#D8B991` (Champagne Gold) | `#463A39` (ink on gold) | `5.85:1` |
| `border.interactive` | `#8E7977` | `#F7F1EB` | `3.64:1` (>= 3:1 UI) |
| `focus.ring` | `#713B4A` (Deep Burgundy) | `#F7F1EB` | `7.72:1` |
| `status.success` | `#166534` on `#ECFDF5` | `#ECFDF5` / `#F7F1EB` | `6.77:1` / `6.36:1` |
| `status.warning` | `#854D0E` on `#FEFCE8` | `#FEFCE8` / `#F7F1EB` | `6.62:1` / `6.11:1` |
| `status.error` | `#9F1239` on `#FFF1F2` | `#FFF1F2` / `#F7F1EB` | `7.30:1` / `7.15:1` |
| `status.info` | `#5B21B6` on `#F5F3FF` | `#F5F3FF` / `#F7F1EB` | `8.19:1` / `8.01:1` |

---

## 3. Approved Dark Mode Token Palette (WCAG 2.2 AA Verified)

Dark Mode is an intentional warm espresso-plum dark palette rather than an inverted Light Mode. It keeps `#F7F1EB` (Warm Ivory), `#D8B991` (Champagne Gold), `#80617C` (Muted Plum), and `#463A39` (Warm Espresso) in harmonic roles while lifting burgundy fills (`#9E566A`) and interactive borders (`#866F74`) to meet WCAG 2.2 AA contrast.

| Token Category | Token Name | Approved Hex | Paired Against | Computed Contrast Ratio | WCAG 2.2 AA Target |
|---|---|---|---|---|---|
| **Background** | `dark.bg.canvas` | `#171213` | `dark.text.primary` (`#F7F1EB`) | `16.55:1` | >= 4.5:1 (Text) |
| **Elevated Surface** | `dark.bg.surface` | `#211A1C` | `dark.text.primary` (`#F7F1EB`) | `15.24:1` | >= 4.5:1 (Text) |
| **Card** | `dark.bg.card` | `#2A2124` | `dark.text.primary` (`#F7F1EB`) | `13.97:1` | >= 4.5:1 (Text) |
| **Popover / Modal** | `dark.bg.elevated` | `#33282B` | `dark.text.primary` (`#F7F1EB`) | `12.67:1` | >= 4.5:1 (Text) |
| **Text (Primary)** | `dark.text.primary` | `#F7F1EB` (Warm Ivory) | `#171213` / `#2A2124` | `16.55:1` / `13.97:1` | >= 4.5:1 (Text) |
| **Text (Muted)** | `dark.text.muted` | `#D3C3BE` | `#171213` / `#2A2124` | `10.88:1` / `9.18:1` | >= 4.5:1 (Text) |
| **Border (Subtle Divider)** | `dark.border.subtle` | `#463A39` (Warm Espresso) | Decorative separation only | — | Non-interactive |
| **Border (Interactive/Input)** | `dark.border.interactive` | `#866F74` | `#171213` / `#2A2124` / `#33282B` | `4.01:1` / `3.38:1` / `3.07:1` | >= 3.0:1 (UI) |
| **Interactive Primary** | `dark.interactive.primary` | `#9E566A` (Lightened Burgundy) | Fill vs `#171213` / Ink `#FFFDFB` on fill | `3.53:1` / `5.18:1` | >= 3.0:1 (UI) / >= 4.5:1 (Text) |
| **Interactive Secondary** | `dark.interactive.secondary` | `#80617C` (Muted Plum) | Ink `#F7F1EB` on fill | `4.78:1` | >= 4.5:1 (Text) |
| **Accent / Gold Highlight** | `dark.accent.gold` | `#D8B991` (Champagne Gold) | `#171213` / `#2A2124` / Ink `#171213` on fill | `9.95:1` / `8.40:1` / `9.95:1` | >= 4.5:1 (Text) |
| **Focus Indicator** | `dark.focus.ring` | `#E5C8A3` | `#171213` / `#2A2124` | `11.59:1` / `9.78:1` | >= 3.0:1 (Focus) |
| **Status: Success** | `dark.status.success` | `#6EE7B7` on `#122920` | `#122920` / `#2A2124` | `10.10:1` / `10.27:1` | >= 4.5:1 (Text) |
| **Status: Warning** | `dark.status.warning` | `#FCD34D` on `#2B2111` | `#2B2111` / `#2A2124` | `10.96:1` / `10.86:1` | >= 4.5:1 (Text) |
| **Status: Error** | `dark.status.error` | `#FDA4AF` on `#31151B` | `#31151B` / `#2A2124` | `8.86:1` / `8.28:1` | >= 4.5:1 (Text) |
| **Status: Info** | `dark.status.info` | `#C4B5FD` on `#221C33` | `#221C33` / `#2A2124` | `8.87:1` / `8.48:1` | >= 4.5:1 (Text) |

*Approval Record:* The Dark Mode token palette above was officially approved on 2026-12-10 with all hex values preserved intact and verified in browser-rendered components against WCAG 2.2 AA.

---

## 4. Consequences
- `packages/design-tokens` and `apps/web` expose CSS custom properties and typed tokens supporting `light`, `dark`, and `system` preference via `ThemeProvider`.
- `docs/design/NAVISURE_UI_UX_SPECIFICATION.md` is updated to reference this ADR and remove provisional palette ambiguity.
- Any future change to the approved Light or Dark Mode hex values requires an updated ADR and re-verification across browser-rendered WCAG 2.2 AA contrast checks.
