# Klin — Development Roadmap

Eight phases, as set out in the brief. Each phase ends with a short implementation report (what works, what remains, known issues, what's needed to proceed). Exit criteria are the gate: a phase isn't done because screens render, it's done when the criteria are verified.

Sizes are rough engineering effort for one experienced full-stack developer working with Claude; they are planning aids, not promises.

| Phase | Scope | Rough size | Needs from you |
|---|---|---|---|
| 1 | Architecture, database design, design system, IA, roadmap, security (this document set) | done | Review; answer open decisions D1–D7 |
| 2 | Brand artwork, tokens into code, component playground, marketing website | 3–4 weeks | Name clearance result; photography direction; domain |
| 3 | Supabase, migrations, auth, onboarding, pairing, RLS + tests | 3–4 weeks | Supabase projects, Apple/Google sign-in setup, SMTP |
| 4 | Core app: home, profiles, chat, memories, calendar, notifications, settings | 6–8 weeks | Push credentials, a physical iOS and Android device |
| 5 | Relationship features (12 modules) | 6–8 weeks | Content for question/idea banks (I draft, you edit) |
| 6 | Calls, AI assistant, subscriptions | 4–6 weeks | LiveKit, OpenAI, RevenueCat, store products |
| 7 | Admin dashboard | 3–4 weeks | Admin staff list and roles |
| 8 | Testing, hardening, store preparation | 3–4 weeks | Legal review, store accounts |

## Phase 1 — Architecture and creative direction (this)

Exit criteria (all met except review):
- [x] Technical specification, with decisions and risks
- [x] ERDs for every domain, access matrix and retention rules
- [x] Security architecture and test plan
- [x] Screen inventory and navigation map
- [x] Journey diagrams for the highest-risk flows
- [x] Tokens, type, voice; contrast checked by script (78/78 pass)
- [x] Website IA
- [x] Integration and cost model with sources
- [ ] **You review and answer D1–D7** (defaults are assumed meanwhile)

## Phase 2 — Brand and website

Build: trademark/domain check first; logo routes A–C drawn and one selected; full logo set and app icon; token generator (JSON → RN theme, Tailwind preset, CSS variables); component playground; website with all routes in the IA; SEO, structured data, consent banner, analytics; `/join/[code]` page; screenshot slot manifest.
Exit: Lighthouse ≥ 95 (performance, accessibility, SEO) on mobile profile; axe clean; contrast CI green; the site builds with every screenshot slot filled but is **not** published while any slot is `preview`.

## Phase 3 — Backend, authentication, pairing

Build: migrations 0001–0005 and 0010–0011 subset needed for auth and pairing; email, Apple, Google auth; onboarding; invitation RPCs; helper functions; storage buckets and policies; Edge Function scaffolding (`_shared`); Sentry and PostHog wiring; first EAS development builds.
Exit: pgTAP suite passes for the two-couples-plus-stranger matrix on every table that exists; all invitation edge cases tested; account deletion and leave-space flows work end to end; secret scan clean; journeys 1–6, 18 and 19 pass on both platforms.

## Phase 4 — Core mobile

Build: Home, profiles, chat (full feature list, outbox, TUS uploads), memories (albums, search, thumbnails), calendar with recurrence, push infrastructure with delivery tracking and receipts, settings, offline handling, light/dark.
Exit: chat survives airplane-mode, dropped-connection and app-kill tests; storage policy tests pass; 50-photo upload test on throttled network; journeys 7–10 pass; accessibility pass on core screens.

## Phase 5 — Relationship features

Build: daily connection, mood, personal/shared diary, letters (scheduled delivery), streaks, bucket list, milestones, date ideas, songs, places, shared lists, surprises, timeline, long-distance mode, anniversary experiences (Plus).
Exit: RLS tests for reveal-after-answer, recipient-after-delivery and visibility rules pass; scheduled delivery is idempotent under concurrent runs; journeys 11–13 pass. **Website screenshots are replaced with real captures** at the end of this phase.

## Phase 6 — Calls, AI, subscriptions

Build: LiveKit token function, call signalling, in-app ringing, then native call UI (CallKit / Android full-screen intent); AI assistant with consent, scoped context, quotas and crisis handling; RevenueCat integration, webhook, entitlements, paywall, restore.
Exit: calls work on real devices over throttled and switching networks; AI never sees unselected content (tested); entitlement changes propagate within a minute; journeys 14–17 pass. Native call UI may ship in 1.1 (see spec risk R1) if not stable.

## Phase 7 — Admin dashboard

Build: all areas in the IA; role-based access; audit logging; reports with reporter-chosen evidence; content management; subscription views; service health.
Exit: every admin action is audit-logged in the same transaction; role tests prove no role can read private content; MFA enforced.

## Phase 8 — Testing and production

Build: full journey suite in Maestro and Playwright; multi-device matrix; performance profiling; external security review (recommended); load test of chat and uploads; backup restore drill; store listings, privacy labels, data-safety form, review notes; production deployments; runbooks.
Exit: all 20 journeys pass on iOS and Android across the device matrix; restore drill completed; store submission checklist complete; legal documents reviewed by counsel.

## Release slicing recommendation

Ship 1.0 when Phases 1–5 are stable plus subscriptions and in-app ringing; hold native call UI, AI assistant and anniversary recaps for 1.1 if they would delay launch. Every phase is still built; this only changes which release carries them.

## Test matrix (Phase 8)

| Dimension | Coverage |
|---|---|
| iOS | Small (iPhone SE class), standard, large; current and previous major OS |
| Android | Low-end (3 GB RAM), mid-range, large/foldable aspect; Android 10 and current |
| Network | Offline, 2G/3G throttled, flaky Wi-Fi ↔ mobile switching |
| Accessibility | Screen reader, 200% font scale, reduced motion, high contrast |
| Locale | English UK; time-zone extremes for long-distance (UTC+13 ↔ UTC−11) |

Removed December 2026: AI assistant (cost); schema leftovers noted (the `ai` consent kind and `plan_limits.ai_messages_per_day`, both unused, see `docs/database/schema.md`).
