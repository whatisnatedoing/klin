# Klin

*Love, in all the little things.*

Klin is a private home for two people: a place for couples to talk, keep memories, plan, write to each other and stay close.

This repository holds three products on one backend:

| Product | Path | Stack |
|---|---|---|
| Mobile app (iOS + Android) | `apps/mobile` | Expo, React Native, TypeScript, Expo Router |
| Marketing website | `apps/web` | Next.js, TypeScript, Tailwind (CSS-only motion) |
| Admin dashboard | `apps/admin` | Next.js, TypeScript, Tailwind (separate deployment) |
| Backend | `supabase/` | Postgres + RLS, Auth, Realtime, Storage, Edge Functions |

## Status

**Phases 1 and 2 of 8 complete: architecture, creative direction, brand and marketing website.** Backend and auth start in Phase 3. The website runs (`pnpm --filter @klin/web dev`), but its phone screens are design previews, not captures of a working app, and the legal pages are drafts. Nothing here is a working product yet. See `docs/branding/` for the logo, design system and claims register.

## Run the website on its own

The repo holds three apps, but the website needs only `apps/web`. It does not depend on the mobile app or the admin.

**With npm** (nothing else to install):

```bash
cd apps/web
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run start      # serve the build on http://localhost:3000
```

**With pnpm** (the repo's package manager, run from the repo root):

```bash
corepack enable                      # once, makes pnpm available
pnpm install --filter @klin/web...   # installs only what the website needs
pnpm web:dev                         # or: pnpm --filter @klin/web dev
pnpm web:build
pnpm web:start
```

`apps/web` is self-contained: it keeps its own copy of the design tokens in `apps/web/styles/` (written by `pnpm tokens`, checked in CI), so the folder builds the same inside this monorepo or as a repository of its own, such as a Vercel project that points at only the website. After changing `packages/config/src/tokens.json`, run `node packages/config/scripts/generate-tokens.mjs` and commit both outputs.

Needs Node 20 or newer. A plain `npm run build` in the repo root builds everything through Turborepo, so use one of the commands above for the website alone. Settings go in `apps/web/.env.local` (copy the `NEXT_PUBLIC_*` lines from `.env.example`); with none set it runs in pre-launch mode.

### The waitlist form

The form on the home page posts to `apps/web/app/api/waitlist/route.ts`. Where the email goes:

1. **Supabase** (recommended): run `supabase/migrations/20261114000000_waitlist.sql`, then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the host. Emails land in the `waitlist_signups` table, which only the service role can read.
2. **A webhook**: set `WAITLIST_WEBHOOK_URL` to receive `{email, source, at}`, for example from your email provider.
3. **Local development**: with neither set, `npm run dev` saves to `apps/web/.data/waitlist.jsonl` so you can try the form.

In production with none of them set, the form shows "Sign-ups are not open just yet" instead of pretending to save. Set one before you deploy.

If you change the logo geometry (`docs/branding/logo/geom.mjs`), run `pnpm logo` to regenerate the SVGs and the website's path data.

## Read in this order

| # | Document | What it answers |
|---|---|---|
| 1 | [`docs/architecture/00-technical-specification.md`](docs/architecture/00-technical-specification.md) | How it fits together, key decisions, risks, **open decisions D1–D7** |
| 2 | [`docs/architecture/01-security-architecture.md`](docs/architecture/01-security-architecture.md) | RLS strategy, pairing security, storage, admin limits, privacy compliance |
| 3 | [`docs/database/schema.md`](docs/database/schema.md) | ER diagrams, retention, who can read what |
| 4 | [`docs/architecture/02-screen-inventory.md`](docs/architecture/02-screen-inventory.md) | All 125 screens and edge states |
| 5 | [`docs/architecture/03-user-journeys.md`](docs/architecture/03-user-journeys.md) | The twelve riskiest flows as diagrams |
| 6 | [`docs/branding/design-system.md`](docs/branding/design-system.md) | Brand, colour, type, voice, components |
| 7 | [`docs/architecture/04-website-information-architecture.md`](docs/architecture/04-website-information-architecture.md) | Site map, section compositions, launch states |
| 8 | [`docs/deployment/integrations.md`](docs/deployment/integrations.md) | Third-party accounts, credentials, costs |
| 9 | [`docs/architecture/05-roadmap.md`](docs/architecture/05-roadmap.md) | Phases, exit criteria, release slicing |

The original brief is kept at [`docs/KLIN-master-prompt.md`](docs/KLIN-master-prompt.md).

## Working in the repo

```bash
pnpm install                 # when apps exist
pnpm check:contrast          # verifies every design-token colour pair (WCAG); runs in CI
python3 docs/deployment/cost-model.py   # operating-cost estimate; edit assumptions at the top
```

Design tokens live in `packages/config/src/tokens.json` and are the single source for the mobile theme, the Tailwind preset and CSS variables.

## Principles that apply to every change

1. **Row Level Security first.** No table ships without RLS and a test showing another couple cannot read it.
2. **No secrets in clients.** See `.env.example` for which variables are public and which are not.
3. **No fake features.** If an integration isn't live it is documented as inactive, and it never appears in marketing or screenshots.
4. **Real screens only** in marketing material.
5. **Copy is part of the design.** Strings sit in per-feature `copy.ts` files and follow the voice guide.
# klin
# klin
