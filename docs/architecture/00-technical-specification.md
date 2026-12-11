# Klin — Technical Specification (Phase 1)

Status: Phase 1 draft · 12 Nov 2026
Product name: **Klin** · Tagline: *Love, in all the little things.*

This is the concise spec the build follows. Detail lives in the sibling documents:

| Document | Contents |
|---|---|
| `01-security-architecture.md` | Threat model, RLS strategy, storage, admin access, encryption decision |
| `02-screen-inventory.md` | Every screen, grouped by module, with states |
| `03-user-journeys.md` | Journey diagrams (pairing, messaging, leave, subscription, AI consent) |
| `04-website-information-architecture.md` | Site map and section compositions |
| `05-roadmap.md` | Phases, exit criteria, sizing |
| `../database/schema.md` | ERDs, conventions, access matrix |
| `../branding/design-system.md` | Brand, tokens, type, voice, components |
| `../deployment/integrations.md` | Third-party requirements, credentials, cost categories |

---

## 1. System overview

Three products, one backend, shared packages.

```mermaid
flowchart LR
  subgraph Clients
    M[Mobile app<br/>Expo / React Native]
    W[Website<br/>Next.js]
    A[Admin dashboard<br/>Next.js]
  end
  subgraph Supabase
    AUTH[Auth]
    DB[(Postgres + RLS)]
    RT[Realtime]
    ST[Storage<br/>private buckets]
    EF[Edge Functions]
    CRON[pg_cron + pg_net]
  end
  subgraph Services
    LK[LiveKit Cloud]
    OAI[OpenAI API]
    RC[RevenueCat]
    EXP[Expo Push]
    SEN[Sentry]
    PH[PostHog]
  end
  M --> AUTH & DB & RT & ST
  M -->|token, AI, delete-account| EF
  W -->|public, static| W
  A -->|server-side only| EF
  A --> DB
  EF --> LK & OAI & EXP
  RC -->|webhook| EF
  M --> RC
  CRON --> EF
  M & W & A --> SEN & PH
```

Principles:

1. **The database is the authority.** Every access rule is enforced in Postgres (RLS, constraints, security-definer RPCs). The client is never trusted.
2. **Privileged work happens in Edge Functions.** Anything needing a secret or the service role (LiveKit tokens, OpenAI, push sending, RevenueCat webhooks, account deletion, admin actions) runs server-side only.
3. **Offline-tolerant by default.** The primary audience will often be on unreliable mobile networks. Writes go through an outbox with idempotency keys; reads are cached.
4. **Privacy is a feature.** Admins see metadata, not content. The AI sees only what the user explicitly hands it.

---

## 2. Monorepo

pnpm workspaces + Turborepo.

```
klin/
├── apps/
│   ├── mobile/    Expo (SDK current), Expo Router, TypeScript
│   ├── web/       Next.js App Router, marketing site
│   └── admin/     Next.js App Router, separate deployment + domain
├── packages/
│   ├── config/    design tokens (JSON → TS + Tailwind preset + RN theme), tsconfig, eslint
│   ├── types/     generated Supabase types + domain types
│   ├── validation/  Zod schemas shared by app, admin and Edge Functions
│   ├── ui/        web-only shared components (web + admin); mobile components live in apps/mobile
│   └── utilities/ dates, time zones, recurrence, formatting, copy helpers
├── supabase/
│   ├── migrations/  timestamped SQL, forward-only
│   ├── functions/   Deno Edge Functions
│   ├── tests/       pgTAP security tests
│   └── seed.sql
└── docs/
```

Decision: `packages/ui` is web-only. React Native and React DOM components are not realistically shared without a compatibility layer (NativeWind/react-native-web) that adds complexity for little gain. What *is* shared is the token source, validation and types.

---

## 3. Mobile app

| Concern | Choice |
|---|---|
| Framework | Expo + React Native, TypeScript strict |
| Routing | Expo Router (file-based, typed routes, deep links) |
| Builds | **Development builds** via EAS (not Expo Go) |
| Server state | TanStack Query, with persisted cache (MMKV) |
| Client state | Zustand: session UI state, outbox queue, draft state only |
| Forms | React Hook Form + Zod resolvers |
| Animation | Reanimated 3 + Gesture Handler |
| Lists | FlashList for chat, gallery, timeline |
| Images | expo-image (disk cache, blurhash placeholders) |
| Local storage | MMKV for cache and outbox; expo-secure-store for tokens |
| Styling | StyleSheet + theme object generated from tokens (no heavy styling runtime) |

**Why development builds from day one:** LiveKit, RevenueCat, native Google sign-in, MMKV and call-UI modules are native code. Expo Go will not run them. EAS development builds and config plugins are the baseline.

### Feature folder convention

```
apps/mobile/features/<feature>/
  api/          query + mutation hooks (the only place that touches Supabase)
  components/
  screens/      composed by thin route files in app/
  schema.ts     Zod forms
  copy.ts       all user-facing strings for the feature (voice reviewed in one place)
```

Route files in `app/` stay thin; screens live in features. User-facing strings sit in `copy.ts` per feature so tone can be reviewed and later localised.

### Offline and reliability model

- **Outbox:** every write that can fail on a bad network (messages, reactions, check-ins, list edits) is first written to a local outbox with a client-generated UUID (`client_id`), then flushed. The server enforces `unique(conversation_id, sender_id, client_id)` so retries are idempotent.
- **Message states:** `sending → sent → delivered → read`, plus `failed` with a visible retry action.
- **Media:** compress on-device (expo-image-manipulator; video via a capped preset), upload with **resumable (TUS) uploads**, retry with backoff, show progress. Limits: images ≤ 10 MB after compression, videos ≤ 100 MB / 3 min in Free (revisit for Plus), voice notes ≤ 5 min.
- **Connectivity:** NetInfo-driven banner; queries refetch on reconnect; Realtime channel resubscribes and backfills from the last seen `created_at`.

---

## 4. Backend

### 4.1 Services in use

| Supabase feature | Used for |
|---|---|
| Auth | Email/password, Google, Apple (`signInWithIdToken`), email verification, password reset |
| Postgres | All durable data. Migrations in `supabase/migrations` |
| Realtime | Postgres Changes for messages/events; **Broadcast + Presence** (private channels) for typing and online state |
| Storage | Private buckets; signed URLs only |
| Edge Functions | Privileged operations (list below) |
| pg_cron + pg_net | Scheduled jobs that invoke Edge Functions or run SQL directly |

### 4.2 Edge Functions

| Function | Purpose | Auth |
|---|---|---|
| `livekit-token` | Verify caller is in the relationship and the call is theirs, issue short-lived LiveKit token | User JWT |
| `assistant-chat` | Streamed AI replies; enforces consent, scope, quota, moderation | User JWT |
| `send-push` | Fan out notifications via Expo Push, record tickets/receipts, prune dead tokens | Service (internal) |
| `process-receipts` | Poll Expo push receipts; retry or disable tokens | Cron |
| `revenuecat-webhook` | Verify shared secret, upsert `subscriptions`, recompute relationship entitlement | Webhook secret |
| `deliver-scheduled` | Release scheduled letters / little surprises / reminders | Cron |
| `delete-account` | Re-auth check, begin deletion workflow | User JWT |
| `export-data` | Assemble a user data export (JSON + media manifest) | User JWT |
| `admin-*` | Admin dashboard actions (suspend, resolve report, etc.), each writes an audit log row | Admin JWT + role check |

Shared code (CORS, auth, Zod validation, rate limiting, logging) lives in `supabase/functions/_shared`.

### 4.3 Scheduled jobs (pg_cron)

| Job | Cadence | What it does |
|---|---|---|
| expire-invitations | every 5 min | Marks `pending` invitations past `expires_at` as `expired` |
| deliver-scheduled | every minute | Releases due letters/surprises, enqueues notifications |
| event-reminders | every 5 min | Enqueues reminders whose `remind_at` has passed |
| daily-prompt | hourly | For each relationship where local time is the prompt hour, assigns the day's question |
| streak-evaluate | hourly | Rolls the streak forward/pauses it based on the couple's own rules (grace, "streak freeze") |
| push-receipts | every 10 min | Polls Expo receipts |
| purge-deleted | daily | Hard-deletes soft-deleted rows and accounts past retention |

One-minute granularity is enough for this product (pg_cron can run more often, but nothing here needs it).

---

## 5. Key design decisions

### 5.1 Relationship model

- A `relationships` row is the **space**. `relationship_members` joins users to it with `role`, `joined_at`, `left_at`.
- **Exactly two active members**: enforced by a trigger that rejects a third active member, not by the client.
- **One active relationship per user**: partial unique index `unique (user_id) where left_at is null`.
- A space starts as `pending` (creator only), becomes `active` when the second member accepts, and `ended` when either leaves.
- Invitation codes are random, stored **hashed**, single-use, expire (default 7 days), and are redeemed through a security-definer function so the invitee never needs read access to `relationships`.

### 5.2 Visibility model

Every user-authored row that could be personal or shared carries `visibility`:

| Value | Meaning |
|---|---|
| `private` | Author only |
| `shared` | Both members of the relationship |

Defaults are conservative: diary and mood default to `private`; chat, memories, calendar default to `shared`. Calendar events have a third mode, "private" events show the partner only "busy"-style availability if the author allows it (stored as a flag, off by default).

### 5.3 Daily question reveal

Responses are written independently. A partner's answer becomes readable only after the reader has submitted their own (or the author explicitly reveals early). Enforced in RLS, not the UI.

### 5.4 Entitlements (decision needed, default stated)

**Default:** a Klin Plus subscription bought by *either* partner unlocks Plus for the whole relationship space. A `relationship_entitlements` view derives this from active `subscriptions`. If the buyer leaves, Plus stays until the paid period ends. Rationale: couples are the unit; charging each partner separately feels hostile to the product's tone.

Pricing lives in RevenueCat offerings and store consoles, not in code. Plans, limits and feature flags live in a `plan_limits` table so they can change without a release.

### 5.5 Messaging

- One `conversations` row per relationship (table kept so future features such as per-topic threads don't need a rewrite).
- Edit and delete are soft: edits keep `edited_at`; delete sets `deleted_at` and clears body/attachments (tombstone shown as "Message deleted").
- Search uses Postgres full-text (`tsvector` + GIN) on `body`. This is another reason E2EE is deferred (see §5.8).
- Read receipts: recipient calls `mark_conversation_read(up_to)`; stored as `last_read_message_id` per member, not a column per message.

### 5.6 Calls

LiveKit Cloud handles media. Signalling is a row in `calls` (`ringing → accepted | declined | missed | ended | failed`) observed over Realtime, plus a push for the incoming call. `call_history` is a view over `calls`, not a separate table.

**Known limitation:** reliable ringing when the app is killed requires native call UI (CallKit on iOS, a foreground/full-screen-intent notification or ConnectionService on Android). That is native integration work, covered in Risks.

### 5.7 AI assistant

- Runs only in `assistant-chat`. The OpenAI key never leaves the server.
- **Context is opt-in per request.** The assistant starts with no access to messages, diaries or moods. The user can attach specific things ("use this letter draft", "include my last 5 mood notes") through an explicit picker; attached items are shown to the user before sending.
- First use shows a plain-language disclosure; `user_preferences.ai_enabled` is a hard switch checked server-side.
- Daily quotas per plan in `plan_limits`; usage recorded in `ai_usage`.
- System prompt: warm, plain-spoken, not a therapist, no diagnoses, crisis guidance when distress signals appear. Model name comes from an env var, not code.
- Conversation history with the assistant is stored per user (private), deletable, and excluded from partner access.

### 5.8 End-to-end encryption: decision

**Not in v1. We will not claim it.** v1 offers encryption in transit and at rest, strict RLS and signed media URLs.

Why: E2EE for a two-person chat is tractable with a reviewed protocol, but it conflicts with server-side search, AI features, abuse reporting and account recovery. Key backup and multi-device are the hard parts, and getting them wrong either loses a couple's history or weakens the guarantee. It deserves its own design and review rather than being bolted on.

Evaluation path for v2: libsodium/Signal-style double ratchet for chat only, client-side search, user-held recovery key, explicit "reported content" flow where the reporter attaches decrypted evidence. Until then, privacy copy says exactly what is true.

### 5.9 Time

- Store instants as `timestamptz`; store the IANA zone alongside anything the user *thinks of* in local time (events, daily prompt hour).
- Recurrence stored as an RFC 5545 `rrule` string, expanded on the client with the `rrule` library; exceptions in `calendar_event_exceptions`.
- Anniversaries and birthdays are *dates*, not instants (`date` column), to avoid zone drift.
- Long-distance mode shows partner's local time using `profiles.timezone`.

### 5.10 Account lifecycle

| Event | Behaviour |
|---|---|
| Leave a space | Confirmation screen lists exactly what happens. Space becomes `ended`; both members keep read-only access to **shared** content for 30 days and can export; personal content stays with its author. |
| After 30 days | Shared content is deleted, unless both partners have exported or chosen to keep — final rule is a product decision (see Open decisions) |
| Delete account | Re-authenticate, 14-day grace (reversible by signing in), then personal data purged; subscriptions are *not* cancelled automatically, user is told to cancel in the store |
| Data export | JSON bundle + signed media links, generated server-side |

---

## 6. Technical risks

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| R1 | **Ringing when the app is killed.** Expo push alone cannot ring like a phone call. iOS needs CallKit/PushKit-style handling; Android needs high-priority data push + full-screen intent / ConnectionService. | High | Phase 6 builds calls in two steps: in-app ringing + push notification first, native call UI as a dedicated step with config plugins. Documented limitation until done. |
| R2 | **Native modules everywhere.** No Expo Go; every native dependency forces a dev-build cycle. | Medium | EAS dev builds from Phase 3; pin SDK; keep native deps minimal. |
| R3 | **Poor networks.** Chat and uploads must degrade gracefully. | High | Outbox + idempotency, TUS uploads, aggressive compression, backfill on reconnect, test with network throttling from Phase 4. |
| R4 | **RLS correctness and performance.** A single wrong policy leaks a couple's data; per-row function calls can be slow. | High | Helper functions (`is_member(rel_id)`), `(select auth.uid())` initPlan pattern, indexes on `relationship_id`, pgTAP tests with two couples in CI, no table ships without policies. |
| R5 | **Scope.** 16+ modules plus three apps. | High | Strict phase gates, exit criteria, and a recommended release slicing (below). |
| R6 | **App Store review.** Needs in-app account deletion, Sign in with Apple alongside Google, working report/block for user-generated content, IAP only for digital goods, accurate privacy labels. | Medium | Built into Phase 3 and 6 scope; checklist in Phase 8. |
| R7 | **Cross-border data.** Supabase has no Nigerian region. NDPA transfer rules and GDPR apply to the chosen region. | Medium | Pick region deliberately, document transfer basis, DPIA, legal review before launch. Not legal advice. |
| R8 | **Name clearance.** "Klin" has not been checked for trademark, domain or store-name conflicts. | Medium | Phase 2 starts with trademark search (NG, EU, US classes 9/42/45), domain and handle checks. |
| R9 | **AI privacy and safety.** Sensitive personal content to a third-party model. | Medium | Opt-in context, disclosure, no automatic access, provider data-use settings reviewed, crisis handling, moderation pass. |
| R10 | **Scheduled delivery trust.** A letter delivered late or twice is a visible failure. | Low | Idempotent `deliver-scheduled` using `delivered_at` claim with `FOR UPDATE SKIP LOCKED`. |

### Recommended release slicing (optional)

All phases still get built. For first public release, consider shipping when Phases 1–6 *core* are stable and holding **calls native UI, AI, and anniversary recaps** to a 1.1 release. They carry the highest risk and are not needed for a couple to get value on day one.

---

## 7. Cross-cutting standards

- **TypeScript** strict everywhere; types for the DB generated via `supabase gen types`.
- **Validation:** one Zod schema per boundary, shared between app, admin and Edge Functions.
- **Errors:** typed error codes from the server mapped to human copy on the client (no raw error strings in the UI).
- **Observability:** Sentry in all three apps and Edge Functions; PostHog with an explicit allow-list of events (no content, no free text, no message metadata beyond counts).
- **Testing:** Vitest (unit), pgTAP (RLS), Playwright (web/admin), Maestro (mobile journeys), Supabase local stack in CI.
- **Accessibility:** WCAG AA contrast (verified for tokens), 44×44 pt touch targets, screen-reader labels, Dynamic Type/font scaling up to 200%, reduced motion.
- **Localisation-ready:** strings isolated per feature; English (UK spelling) at launch.

---

## 8. Open product decisions

Defaults are assumed so work isn't blocked; change any and I'll adjust.

| # | Decision | Assumed default |
|---|---|---|
| D1 | Minimum age | **18+** (relationship app with private media and AI). Date of birth stored; eligibility computed |
| D2 | Who gets Plus | Either partner's subscription covers the couple |
| D3 | What happens to shared content after separation | 30-day read-only + export, then deleted |
| D4 | Supabase region | EU (Frankfurt or London) |
| D5 | Launch markets / languages | Global, English first; store pricing localised per country in store consoles |
| D6 | Relationship structure | Two partners per space (a person can only be in one active space) |
| D7 | Streaks | Off by default; couple opts in and chooses what counts |
