# NaviSuRe Web Application (`apps/web`)

Next.js 16 App Router frontend (`React 19`, `TypeScript 5`, `Tailwind CSS v4`) serving Public Landing & Auth, Customer Workspace, Advisor Portal, and Admin Command Centre across 66 routes and 9 Indian languages.

## Highlights
- **Design System (`@navisure/design-tokens`):** Enforces `ADR-001` Deep Burgundy (`#713B4A`), Warm Ivory (`#F7F1EB`), Champagne Gold (`#D8B991`), Muted Plum (`#80617C`) in Light Mode and `#171213`..`#9E566A` in Dark Mode, while preserving `NSR`/`NaviSuRe` gradients.
- **9-Language Parity (`apps/web/messages/`):** Reactive `next-intl` catalogs for `en`, `hi`, `te`, `ta`, `kn`, `ml`, `bn`, `mr`, and `gu`.
- **Dual Mode Adapter (`NEXT_PUBLIC_SERVICE_MODE`):** Connects live to `apps/api` + Supabase SSR (`live`) or strictly labeled synthetic preview fixtures (`mock`).
- **Vercel Build Isolation (`vercel.json`):** Skips Vercel build steps on non-frontend branches lacking `package.json` while building `sanjit-frontend-deployment`, `develop`, and `main`.

## Commands
```bash
cp .env.example .env.local
pnpm typecheck
pnpm lint
pnpm --filter @navisure/web exec vitest run --maxWorkers=1 --testTimeout=30000
```
