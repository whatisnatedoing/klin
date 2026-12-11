# Klin — Security Architecture

Relationship data is among the most sensitive data a consumer app holds. Security here is a product requirement, not a hardening pass.

## 1. What we protect, and from whom

| Asset | Examples | Main threats |
|---|---|---|
| Private content | Messages, diary, mood notes, letters, media | Other users, curious admins, leaked keys, bad RLS |
| Identity | Email, DOB, profile photo, time zone | Account takeover, enumeration |
| Relationship graph | Who is paired with whom | Unauthorised pairing, invitation guessing, stalking |
| Payments state | Subscription status | Entitlement spoofing |
| Third-party credentials | Service-role key, OpenAI, LiveKit, RevenueCat | Client leakage, repo leakage |

Threat actors worth designing against explicitly:

1. **A curious or controlling partner**: Klin is a shared space, so the product must not give one partner more access than the other agreed to (private diary, private mood notes, private events).
2. **A former partner** trying to retain access after leaving.
3. **A stranger** guessing invitation codes or probing IDs.
4. **A malicious or careless admin.**
5. **An attacker with a stolen device or session.**

## 2. Trust boundaries

```mermaid
flowchart TB
  subgraph Untrusted
    C[Mobile / Web client]
  end
  subgraph Semi[Enforced by Postgres]
    RLS[RLS policies + constraints<br/>security-definer RPCs]
  end
  subgraph Trusted[Server only]
    EF[Edge Functions<br/>service role + secrets]
  end
  C -- anon key + user JWT --> RLS
  C -- JWT --> EF
  EF -- service role --> RLS
```

- The client holds only the **anon key** and the user's JWT.
- The **service-role key** exists only in Edge Function and admin server environments.
- Every Edge Function verifies the JWT and re-checks membership itself; it does not rely on the caller's claims.

## 3. Row Level Security strategy

**Rule: no table in `public` ships without RLS enabled and at least one policy. No policy, no access.**

### 3.1 Helper functions

```sql
-- sketch; real versions arrive in Phase 3 migrations
create function public.my_relationship_id() returns uuid
  language sql stable security definer set search_path = '' as $$
  select relationship_id from public.relationship_members
  where user_id = (select auth.uid()) and left_at is null
$$;

create function public.is_member(rel uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.relationship_members
    where relationship_id = rel and user_id = (select auth.uid()) and left_at is null
  )
$$;
```

- `security definer` + empty `search_path` so policies can read membership without granting table access and without search-path hijacking.
- `(select auth.uid())` form so Postgres evaluates it once per statement.
- Membership checks require `left_at is null`, so leaving a space instantly removes access.

### 3.2 Policy patterns

| Pattern | Used for | Rule |
|---|---|---|
| **Own** | profiles (write), user_preferences, personal diary, AI chats, device tokens | `user_id = auth.uid()` |
| **Space** | messages, memories, albums, calendar (shared), bucket list, lists, places, milestones, songs | `is_member(relationship_id)` |
| **Space + visibility** | mood, diary, events | `author = auth.uid() OR (visibility = 'shared' AND is_member(relationship_id))` |
| **Revealed-after-answer** | question responses | Author always; partner only if partner has submitted their own response for the same assignment, or the author revealed |
| **Recipient-after-delivery** | love letters, surprises | Author always; recipient only when `delivered_at is not null` |
| **Write-restricted** | subscriptions, entitlements, admin tables, audit logs | No client write policy; service role only |

### 3.3 Hard rules

- `INSERT`/`UPDATE` policies use `WITH CHECK` so users cannot write a row into someone else's space or reassign ownership.
- `author_id` and `relationship_id` are immutable after insert (trigger).
- No policy references a client-supplied flag to grant elevated access.
- Views run with `security_invoker = true`.
- Storage and Realtime have their own policies (below); RLS on tables alone does not protect them.

## 4. Pairing and invitations

| Control | Implementation |
|---|---|
| Unguessable codes | 10 characters, ~50 bits from a CSPRNG, no ambiguous characters; **only the SHA-256 hash is stored** |
| Expiry | Default 7 days; `expires_at` checked inside the redeem function |
| Single use | Atomic `UPDATE … WHERE status='pending' RETURNING` |
| Brute-force resistance | Rate limit on redeem (per user and per IP), exponential lockout after repeated failures |
| No enumeration | Wrong, expired and used codes return the same generic response to the *client*; the specific reason is logged server-side |
| Explicit consent | Redeem shows a review screen (who invited you); the join happens only on explicit accept (`accept_invitation`) |
| Two-slot invariant | Trigger rejects a third active member; unique index rejects a second active space per user |
| Self-pairing | Rejected |
| Link validation | Universal/App Links carry the code; the app never trusts link parameters beyond passing the code to the redeem function |

## 5. Storage security

- Private buckets: `chat-media`, `memories`, `avatars`, `diary-media`, `letter-media`.
- **Path convention:** `{relationship_id}/{owner_id}/{uuid}.{ext}` (personal diary media: `{user_id}/{uuid}.{ext}`).
- Storage RLS parses the first path segment and checks `is_member(...)`; personal buckets check `auth.uid()`.
- Clients receive **signed URLs** with short expiry (e.g. 1 hour; re-signed on demand), never public URLs.
- Server-side limits per bucket: MIME allow-list, max size. Client checks are UX only.
- Avatars may be in a bucket with a slightly longer signed-URL lifetime but are still not public.
- EXIF/GPS stripped from images on-device before upload unless the user chose "Add location" for a memory.

## 6. Realtime security

- Postgres Changes respect RLS, so only authorised rows reach a client.
- Typing and presence use **private** Broadcast/Presence channels named `rel:{relationship_id}`; `realtime.messages` policies authorise only active members.
- Channel names are never trusted as a secret.

## 7. Authentication and sessions

- Email verification required before pairing or media upload.
- Password rules: minimum length 10, breached-password check enabled in Supabase Auth.
- Apple and Google via ID-token exchange; nonce verified.
- Tokens in `expo-secure-store`; Supabase client configured with secure storage adapter, auto-refresh.
- Session list and "sign out everywhere" in Profile → Account.
- Optional app lock (biometric / device PIN) in Privacy settings; locks on background after a chosen interval. Cheap, high-value for this product.
- Sensitive actions (delete account, change email, leave space) require recent re-authentication.
- Sign-in notification email on new device (Phase 8 stretch).

## 8. Rate limiting and abuse controls

| Surface | Control |
|---|---|
| Auth | Supabase Auth limits + CAPTCHA on repeated failures |
| Invitation redeem | Per-user and per-IP limits |
| Edge Functions | Shared limiter (table-based token bucket keyed by user/IP; Upstash Redis if volume requires) |
| AI | Per-user daily quota, per-minute burst limit, max input size |
| Media | Per-user daily upload cap |
| Messages | Per-user burst limit to blunt spam/automation |

Blocking and reporting: any message, memory or shared item has "Report". Reporting never reveals the reporter to the other partner. "Leave this space" is always one confirmation away.

## 9. Admin access model

Principle: **admins operate the platform, they don't read couples' lives.**

| Admin can | Admin cannot |
|---|---|
| See account metadata: email, created, status, plan, last active, device platform | Read messages, diary, mood notes, letters, private events, AI chats |
| See relationship metadata: status, member count, created/ended | Browse any user's media |
| Suspend / reinstate accounts, process deletions | Impersonate users |
| Manage content libraries (questions, prompts, date ideas) | Edit user-generated content |
| Review **reports** | See anything beyond the report's evidence |

**Reports carry their own evidence.** When a user reports something, the app snapshots the reported item (text and a signed reference to media) into `user_reports.evidence`, *chosen by the reporter*. Moderators review that evidence only. This avoids giving moderators standing access to private spaces and keeps the privacy statement honest.

Implementation:

- `admin_users` table with roles: `super_admin`, `support`, `moderator`, `content_editor`, `finance_readonly`.
- The admin app uses a separate Supabase client authenticated as an admin user; privileged actions go through `admin-*` Edge Functions that check role, then write to `admin_audit_logs` (actor, action, target, before/after metadata, IP, time) **in the same transaction**.
- Audit logs are append-only (no update/delete policy, revoke privileges, trigger blocks modification).
- Admin domain separate from marketing site; mandatory MFA; IP allow-listing optional; short sessions.
- No service-role key in the admin browser. Server components and route handlers only.

## 10. Secrets and configuration

| Secret | Lives in | Never in |
|---|---|---|
| Supabase service-role key | Edge Function secrets, admin server env on Vercel | Mobile bundle, web client, repo |
| OpenAI key | Edge Function secrets | Anywhere else |
| LiveKit API key/secret | Edge Function secrets | Client (client only gets a short-lived token) |
| RevenueCat webhook secret | Edge Function secrets | Repo |
| RevenueCat public SDK keys | Mobile env (public by design) | n/a |
| Sentry DSN / PostHog public key | Client env (public by design) | n/a |

- `.env.example` documents every variable with public/secret labelling; `.env*` git-ignored; secret scanning (gitleaks) in CI and pre-commit.
- Public-prefixed env vars (`EXPO_PUBLIC_*`, `NEXT_PUBLIC_*`) are reviewed as if published.

## 11. Data protection and privacy

Regimes to address: **Nigeria Data Protection Act 2023 (NDPA)** and **GDPR** (EU/UK users, EU region hosting). This is an engineering plan, not legal advice; a data-protection lawyer should review before launch.

| Requirement | Plan |
|---|---|
| Lawful basis and consent | Explicit consent records (`consents` table: type, version, timestamp) for terms, privacy, AI processing, analytics |
| Transparency | Plain-language privacy explanations in-app at the point of use (AI, location, media), not just a policy page |
| Data minimisation | Onboarding collects only what's needed; DOB used for eligibility; analytics carries no content |
| Special-category-like data | Mood, relationship, and sexuality-adjacent inference are sensitive; treat all as high-sensitivity, no profiling, no ad use, no data sale |
| Rights | In-app export and deletion; correction via profile edits; objection to analytics via a toggle |
| Retention | Defined per table (soft-delete windows, purge jobs); documented in `docs/database/schema.md` |
| Cross-border transfer | Region choice + processor agreements; transfer mechanism documented |
| Processors | List (Supabase, LiveKit, OpenAI, RevenueCat, Sentry, PostHog, Expo, Vercel) in privacy policy with purposes |
| Breach response | Runbook with 72-hour notification workflow (NDPA/GDPR), contact points, log retention |
| DPIA | Written before launch (sensitive data, new technology) |
| Registration/compliance filings | Confirm applicable Nigerian regulator registration/filing obligations with counsel |
| Minors | 18+; age gate at onboarding; no content aimed at under-18s |

PostHog and Sentry configuration: session replay **off** in mobile; mask all text; scrub breadcrumbs and URLs of IDs where practical; `send_default_pii` off.

## 12. Backup and recovery

- Supabase daily backups included on paid plans; **enable Point-in-Time Recovery** before launch (paid add-on).
- Storage objects are not covered by DB backups: schedule an object-storage replication/backup job (Phase 8).
- Recovery runbook with RPO/RTO targets (initial: RPO ≤ 15 min with PITR, RTO ≤ 4 h) and a quarterly restore drill.
- Migrations are forward-only and tested on a staging project before production.

## 13. Security testing

| Test | Tool | Gate |
|---|---|---|
| RLS isolation with two couples + a stranger | pgTAP in Supabase CI | Every PR touching `supabase/` |
| Every public table has RLS + policy | SQL assertion test | Every PR |
| Invitation edge cases (expired, used, wrong, self, third member, second active space) | pgTAP + function tests | Phase 3 exit |
| Storage policy tests | Integration tests with three accounts | Phase 4 exit |
| Edge Function authz (no JWT, wrong couple, wrong role) | Vitest/Deno tests | Per function |
| Dependency and secret scanning | `pnpm audit`, gitleaks, Dependabot | CI |
| Pre-launch review | Manual review checklist + external review recommended | Phase 8 |

Test matrix: **User A1, A2 (couple A), B1, B2 (couple B), S (stranger), Admin (each role).** Every table and bucket gets a test showing A1 can't see B's data, S sees nothing, and visibility rules hold between A1 and A2.
