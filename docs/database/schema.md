# Klin — Database Design (Phase 1)

PostgreSQL on Supabase. This document is the design; executable SQL arrives as migrations in Phase 3.

## 1. Conventions

| Topic | Rule |
|---|---|
| Keys | `uuid` primary keys, `gen_random_uuid()` default. `profiles.id` = `auth.users.id` |
| Timestamps | `created_at timestamptz not null default now()`; `updated_at` maintained by a shared trigger |
| Soft delete | `deleted_at timestamptz` on user-authored content (messages, memories, diary, letters, comments, events, list items). Purged by cron after the retention window |
| Ownership | `author_id` (who wrote it) and `relationship_id` (which space it lives in) on shared content. Both immutable after insert |
| Visibility | `visibility visibility_enum not null` (`private` \| `shared`) where a row can be either |
| Enums | Postgres enums for closed sets (status, kind); lookup tables for admin-editable sets |
| Naming | snake_case, plural table names, `*_id` FKs, `*_at` timestamps, `*_on` for calendar dates |
| FKs | `on delete cascade` from relationship → its content; `on delete set null` on author for content that must survive account deletion in a shared archive (decision D3) |
| Indexes | Every FK; every `(relationship_id, created_at desc)` access path; partial indexes for `deleted_at is null` and `status = 'pending'`; GIN on `tsvector` columns |
| RLS | Enabled on every table in `public`. See access matrix (§4) |
| Spelling | `favourite` in user-facing names; column names use `favorite` only if a library demands. Decision: follow the brief and use `favourite` in table names |

### Mapping to the brief's required table list

Every table named in the brief exists, except where a better structure replaces it:

| Brief | Here | Why |
|---|---|---|
| `call_history` | **View** over `calls` | A second table would duplicate data |
| `relationship_streaks` | `streak_state` (current/best count, enabled) + `streak_events` (what counted, per day) | Lets couples customise what counts and lets the streak be recomputed |
| `memory_favourites`, `memory_comments`, `memory_albums` | As named | Plus `memory_media` and `memory_album_items` |
| `daily_questions`, `question_responses` | As named | Plus `relationship_prompts` (assignment per couple per day), which independent answering needs |
| `notifications` | As named | Plus `notification_deliveries` for delivery tracking and retries |
| `subscriptions` | As named | Plus `relationship_entitlements` (derived) and `plan_limits` (configurable) |
| `support_tickets`, `user_reports`, `admin_users`, `admin_audit_logs` | As named | Plus `support_ticket_notes` |

Tables added beyond the brief: `devices`, `consents`, `conversation_members`, `event_responses`, `calendar_event_exceptions`, `recaps`, `surprises`, `date_ideas`, `shared_list_items`. (`ai_conversations`, `ai_messages` and `ai_usage` were designed for the assistant, which was removed in December 2026 before its migration was ever applied; they do not exist.)

## 2. Entity-relationship diagrams

Split by domain so each stays readable. Foreign keys to `profiles` and `relationships` recur everywhere; they are drawn once per diagram.

### 2.1 Identity and pairing

```mermaid
erDiagram
  profiles ||--|| user_preferences : has
  profiles ||--o{ relationship_members : joins
  relationships ||--o{ relationship_members : has
  relationships ||--o{ invitations : issues
  profiles ||--o{ invitations : creates
  profiles ||--o{ devices : registers
  profiles ||--o{ consents : records

  profiles {
    uuid id PK "= auth.users.id"
    text first_name
    text avatar_path
    date date_of_birth
    text timezone "IANA"
    text locale
    timestamptz onboarded_at
    timestamptz deleted_at
  }
  user_preferences {
    uuid user_id PK,FK
    jsonb notifications
    boolean ai_enabled "unused since the assistant was removed"
    boolean app_lock_enabled
    text theme "system|light|dark"
    text analytics_consent
  }
  relationships {
    uuid id PK
    relationship_status status "pending|active|ended"
    text relationship_kind "dating|engaged|married|long_distance|other"
    date started_on
    text partner_names_hint
    jsonb streak_rules
    boolean long_distance_mode
    timestamptz ended_at
  }
  relationship_members {
    uuid relationship_id PK,FK
    uuid user_id PK,FK
    text role "creator|partner"
    text nickname_for_partner
    timestamptz joined_at
    timestamptz left_at
  }
  invitations {
    uuid id PK
    uuid relationship_id FK
    uuid created_by FK
    text code_hash UK
    invitation_status status "pending|accepted|expired|revoked"
    timestamptz expires_at
    uuid accepted_by FK
    timestamptz accepted_at
  }
  devices {
    uuid id PK
    uuid user_id FK
    text expo_push_token UK
    text platform
    timestamptz last_seen_at
    timestamptz disabled_at
  }
  consents {
    uuid id PK
    uuid user_id FK
    text kind "terms|privacy|ai|analytics|location"
    text version
    timestamptz granted_at
    timestamptz withdrawn_at
  }
```

Key constraints
- `relationship_members`: `unique (user_id) where left_at is null` (one active space per person); trigger rejects a third active member.
- `invitations`: partial unique `(relationship_id) where status = 'pending'` (one live invite per space); `code_hash` unique.
- `profiles.date_of_birth` + check ensures age ≥ 18 at write time.

### 2.2 Communication

```mermaid
erDiagram
  relationships ||--|| conversations : has
  conversations ||--o{ messages : contains
  messages ||--o{ message_attachments : has
  messages ||--o{ message_reactions : receives
  messages ||--o{ messages : replies_to
  conversations ||--o{ conversation_members : tracks
  relationships ||--o{ calls : hosts

  conversations {
    uuid id PK
    uuid relationship_id FK,UK
    timestamptz last_message_at
  }
  conversation_members {
    uuid conversation_id PK,FK
    uuid user_id PK,FK
    uuid last_read_message_id FK
    timestamptz last_read_at
    boolean muted
  }
  messages {
    uuid id PK
    uuid conversation_id FK
    uuid sender_id FK
    uuid client_id "idempotency key"
    message_kind kind "text|image|video|voice|system"
    text body
    tsvector body_tsv
    uuid reply_to_id FK
    timestamptz edited_at
    timestamptz deleted_at
    timestamptz created_at
  }
  message_attachments {
    uuid id PK
    uuid message_id FK
    text storage_path
    text mime_type
    int size_bytes
    int width
    int height
    int duration_ms
    text blurhash
    text thumb_path
  }
  message_reactions {
    uuid message_id PK,FK
    uuid user_id PK,FK
    text emoji PK
    timestamptz created_at
  }
  calls {
    uuid id PK
    uuid relationship_id FK
    uuid caller_id FK
    uuid callee_id FK
    call_kind kind "audio|video"
    call_status status "ringing|accepted|declined|missed|ended|failed"
    text livekit_room
    timestamptz started_at
    timestamptz answered_at
    timestamptz ended_at
    int duration_seconds
  }
```

- `unique (conversation_id, sender_id, client_id)` makes retries idempotent.
- `call_history` is a **view** over `calls` for the current relationship (no duplicate table).
- Read receipts are `conversation_members.last_read_message_id`, not per-message rows.

### 2.3 Memories

```mermaid
erDiagram
  relationships ||--o{ memory_albums : has
  relationships ||--o{ memories : has
  memory_albums ||--o{ memory_album_items : groups
  memories ||--o{ memory_album_items : in
  memories ||--o{ memory_media : has
  memories ||--o{ memory_favourites : favourited_by
  memories ||--o{ memory_comments : discussed_in
  relationships ||--o{ recaps : generates

  memories {
    uuid id PK
    uuid relationship_id FK
    uuid author_id FK
    text title
    text caption
    date happened_on
    text place_name
    numeric lat "optional, user-chosen"
    numeric lng "optional, user-chosen"
    text event_label
    tsvector search_tsv
    timestamptz deleted_at
  }
  memory_media {
    uuid id PK
    uuid memory_id FK
    int position
    text storage_path
    text kind "image|video"
    text mime_type
    int size_bytes
    int width
    int height
    int duration_ms
    text blurhash
    text thumb_path
  }
  memory_albums {
    uuid id PK
    uuid relationship_id FK
    text title
    uuid cover_media_id FK
  }
  memory_album_items {
    uuid album_id PK,FK
    uuid memory_id PK,FK
    int position
  }
  memory_favourites {
    uuid memory_id PK,FK
    uuid user_id PK,FK
  }
  memory_comments {
    uuid id PK
    uuid memory_id FK
    uuid author_id FK
    text body
    timestamptz deleted_at
  }
  recaps {
    uuid id PK
    uuid relationship_id FK
    text kind "monthly|anniversary"
    date period_start
    date period_end
    jsonb payload "selected memory ids + stats"
    timestamptz generated_at
  }
```

**As built (migration `20261124000100_memories.sql`).** Tables: `memories`, `memory_media`, `memory_favourites`. Albums, comments, search and recaps are not built yet. Two deliberate differences from the diagram above: (1) deleting a memory is a **hard delete** (the row, its photo records and its favourites go at once; the app removes the files first), so there is no `deleted_at`; (2) either partner can edit the words, but only the author can delete the memory or change its photos, because the files sit in the author's own storage folder. A memory is created through `create_memory()`, which runs with the caller's own permissions and writes the memory and its photo records in one transaction. Photos: at most ten per memory, each with a full-size and a thumbnail path inside `{relationship_id}/{uploader_id}/`.

**As built, calendar (migration `20261125000100_calendar.sql`).** Tables: `calendar_events`, `event_responses`. Differences from the diagram above: (1) when is stored as local `starts_on` / `ends_on` dates, optional `start_time` / `end_time` and an IANA `timezone`, not as `timestamptz` instants, so a date never drifts across zones; reminders will compute an instant from these; (2) `recurrence` is `weekly`, `monthly` or `yearly` rather than an RFC 5545 string, applies to the whole series, and only to single-day events (no `calendar_event_exceptions` yet); (3) all-day is the default, multi-day events must be all-day and last at most 90 days; (4) private means the partner's queries do not return the row at all, so `show_as_busy` is not built; (5) either partner can edit a shared event but only the author can delete it or change its visibility, and a partner can never make someone else's shared event private; (6) `event_responses` hold `going` / `maybe` / `declined`, exist only on shared events, never for the author, and are cleared when an event becomes private; (7) hard delete, no `deleted_at`; (8) when an account is purged its private events are deleted and its shared events stay with no author. `remind_before_minutes` arrived with notifications (below).

Additions to the brief's list: `memory_media` (a memory can hold several photos/videos), `memory_album_items` (many-to-many), `recaps`. Albums and "by year / by event" are queries and labels, not extra tables.

### 2.4 Shared experiences

```mermaid
erDiagram
  relationships ||--o{ calendar_events : has
  calendar_events ||--o{ event_responses : confirms
  calendar_events ||--o{ calendar_event_exceptions : overrides
  relationships ||--o{ relationship_prompts : assigns
  daily_questions ||--o{ relationship_prompts : used_by
  relationship_prompts ||--o{ question_responses : answered_by
  relationships ||--o{ mood_entries : has
  relationships ||--o{ diary_entries : has
  relationships ||--o{ love_letters : has
  relationships ||--o{ streak_state : tracks
  relationships ||--o{ streak_events : logs
  relationships ||--o{ bucket_list_items : has
  relationships ||--o{ milestones : has
  relationships ||--o{ shared_songs : has
  relationships ||--o{ saved_places : has
  relationships ||--o{ shared_lists : has
  shared_lists ||--o{ shared_list_items : contains
  relationships ||--o{ surprises : has
  date_ideas ||--o{ bucket_list_items : saved_as

  calendar_events {
    uuid id PK
    uuid relationship_id FK
    uuid author_id FK
    visibility visibility
    event_kind kind "date_night|travel|birthday|anniversary|personal|other"
    text title
    text description
    text location
    boolean all_day
    timestamptz starts_at
    timestamptz ends_at
    text timezone
    text rrule
    int remind_before_minutes
    boolean show_as_busy "private events"
    timestamptz deleted_at
  }
  event_responses {
    uuid event_id PK,FK
    uuid user_id PK,FK
    text status "invited|going|maybe|declined"
  }
  daily_questions {
    uuid id PK
    text kind "question|starter|affirmation|gratitude|reflection|challenge|activity"
    text body
    text category
    text tier "free|plus"
    boolean active
    text locale
  }
  relationship_prompts {
    uuid id PK
    uuid relationship_id FK
    uuid question_id FK
    date prompt_on
    timestamptz revealed_at
  }
  question_responses {
    uuid id PK
    uuid prompt_id FK
    uuid user_id FK
    text body
    boolean revealed_early
    timestamptz answered_at
  }
  mood_entries {
    uuid id PK
    uuid relationship_id FK
    uuid user_id FK
    text mood_key "named set of eight"
    text note
    boolean share_mood "default false"
    boolean share_note "default false"
    date entry_on
  }
  diary_entries {
    uuid id PK
    uuid relationship_id FK "null for pre-pairing personal"
    uuid author_id FK
    visibility visibility "default private"
    text title
    text body
    tsvector search_tsv
    boolean favourite
    date entry_on
    timestamptz deleted_at
  }
  love_letters {
    uuid id PK
    uuid relationship_id FK
    uuid author_id FK
    uuid recipient_id FK
    letter_status status "draft|scheduled|delivered|archived"
    text subject
    text body
    timestamptz deliver_at
    timestamptz delivered_at
    timestamptz read_at
    text occasion
  }
  surprises {
    uuid id PK
    uuid relationship_id FK
    uuid author_id FK
    uuid recipient_id FK
    text kind "note|reminder|message"
    text body
    timestamptz deliver_at
    timestamptz delivered_at
  }
  streak_state {
    uuid relationship_id PK,FK
    int current_count
    int best_count
    date last_counted_on
    boolean enabled
  }
  streak_events {
    uuid id PK
    uuid relationship_id FK
    uuid user_id FK
    text activity "checkin|question|appreciation|challenge|memory"
    date occurred_on
  }
  bucket_list_items {
    uuid id PK
    uuid relationship_id FK
    uuid author_id FK
    text title
    text description
    text category
    date target_on
    text inspiration_path
    uuid date_idea_id FK
    timestamptz completed_at
    uuid completion_memory_id FK
    int sort_order
  }
  date_ideas {
    uuid id PK
    text title
    text description
    text category
    text tier "free|plus"
    boolean long_distance_friendly
    boolean active
  }
  milestones {
    uuid id PK
    uuid relationship_id FK
    text kind "anniversary|first_date|first_trip|birthday|engagement|wedding|achievement|custom"
    text title
    date occurs_on
    boolean repeats_yearly
    int remind_days_before
    uuid owner_id FK "for personal birthdays"
  }
  shared_songs {
    uuid id PK
    uuid relationship_id FK
    uuid added_by FK
    text title
    text artist
    text service "spotify|apple_music|youtube_music|other"
    text external_url
    text dedication
    text collection
  }
  saved_places {
    uuid id PK
    uuid relationship_id FK
    uuid added_by FK
    text name
    text note
    numeric lat
    numeric lng
    text kind "been|want_to_go|special"
    uuid memory_id FK
  }
  shared_lists {
    uuid id PK
    uuid relationship_id FK
    text title
    text kind "shopping|packing|activities|other"
  }
  shared_list_items {
    uuid id PK
    uuid list_id FK
    text body
    boolean done
    uuid done_by FK
    int sort_order
  }
```

Notes
- **Daily questions** are split: `daily_questions` is the editable content bank (admin-managed); `relationship_prompts` assigns one to a couple for a date; `question_responses` holds each partner's answer. This is what makes independent answering and reveal rules possible.
- **Relationship timeline** needs no table: it is a union view over `memories`, `milestones`, `calendar_events` (past, shared), `bucket_list_items` (completed).
- **Daily appreciation** is a chat message of kind `appreciation` (extends `message_kind`) plus a `streak_events` row; no separate table.
- **Streaks** are opt-in per couple: `streak_state.enabled` and `relationships.streak_rules` (which activities count, grace days).
- **Long-distance mode** is a flag on `relationships` plus `profiles.timezone`; no extra table. Shared countdowns are milestones.
- **Diary** keeps `relationship_id` nullable so a user can start a personal diary before pairing; RLS handles both.
- Mood **notes** are only visible to the partner when `share_mood` *and* `share_note` are both true; the mood alone can be shared without the note.

### 2.5 Platform operations

```mermaid
erDiagram
  profiles ||--o{ notifications : receives
  notifications ||--o{ notification_deliveries : sent_as
  profiles ||--o{ subscriptions : buys
  relationships ||--|| relationship_entitlements : derives
  profiles ||--o{ user_reports : files
  profiles ||--o{ support_tickets : opens
  support_tickets ||--o{ support_ticket_notes : has
  admin_users ||--o{ admin_audit_logs : performs

  notifications {
    uuid id PK
    uuid user_id FK
    text kind "message|call|missed_call|event|anniversary|birthday|letter|prompt|activity"
    jsonb payload
    timestamptz send_after
    timestamptz read_at
  }
  notification_deliveries {
    uuid id PK
    uuid notification_id FK
    uuid device_id FK
    text status "queued|sent|delivered|failed|token_invalid"
    text expo_ticket_id
    text error
    int attempts
    timestamptz last_attempt_at
  }
  subscriptions {
    uuid id PK
    uuid user_id FK
    text provider "revenuecat"
    text rc_app_user_id
    text product_id
    text entitlement "plus"
    text store "app_store|play_store"
    text status "trial|active|grace|billing_retry|cancelled|expired|refunded"
    timestamptz current_period_end
    timestamptz cancelled_at
    jsonb last_event
  }
  relationship_entitlements {
    uuid relationship_id PK
    boolean plus_active
    timestamptz plus_until
    uuid source_subscription_id FK
  }
  plan_limits {
    text plan PK "free|plus"
    int memory_storage_mb
    int ai_messages_per_day "unused since the assistant was removed"
    int video_max_mb
    jsonb features
  }
  user_reports {
    uuid id PK
    uuid reporter_id FK
    uuid relationship_id FK
    text target_kind "message|memory|comment|profile|other"
    uuid target_id
    text reason
    jsonb evidence "reporter-selected snapshot"
    text status "open|in_review|actioned|dismissed"
    uuid assigned_to FK
    text resolution
    timestamptz resolved_at
  }
  support_tickets {
    uuid id PK
    uuid user_id FK
    text subject
    text body
    text status "open|pending|resolved|closed"
    text priority
    uuid assigned_to FK
  }
  support_ticket_notes {
    uuid id PK
    uuid ticket_id FK
    uuid admin_id FK
    text body
    boolean internal
  }
  admin_users {
    uuid user_id PK,FK
    admin_role role "super_admin|support|moderator|content_editor|finance_readonly"
    boolean active
    timestamptz mfa_enrolled_at
  }
  admin_audit_logs {
    uuid id PK
    uuid admin_id FK
    text action
    text target_kind
    uuid target_id
    jsonb detail
    inet ip
    timestamptz created_at
  }
```

Notes
- `notifications` are per-user rows; `notification_deliveries` give the delivery tracking the brief asks for (tickets, receipts, retries, dead tokens).
- `subscriptions` is written only by the RevenueCat webhook. `relationship_entitlements` is derived (materialised on each webhook and by a nightly reconciler) so RLS and feature gates read one row.
- **Removed December 2026: the AI assistant** (cost). Its tables (`ai_conversations`, `ai_messages`, `ai_usage`) and functions were never created in the live database, because the migration was deleted before it was applied. Two leftovers remain in the schema and are **unused**: the `ai` consent kind (and `user_preferences.ai_enabled`, which it switches) and `plan_limits.ai_messages_per_day`. They are harmless and were left alone so no already-applied migration had to change.
- `admin_audit_logs` is append-only (as built: triggers, no grants, see 6.1).

## 3. Retention

| Data | Rule |
|---|---|
| Soft-deleted content | Purged 30 days after `deleted_at` |
| Deleted messages | Body and media removed immediately, tombstone row kept 30 days |
| Ended relationship | Shared content readable 30 days (read-only), then purged per decision D3 |
| Account deletion | 14-day grace, then personal data purged; shared content authored by the user handled per D3 |
| Notifications and deliveries | 90 days |
| Calls | Metadata 12 months |
| Reports | 24 months after resolution; evidence snapshots purged earlier (6 months) |
| Support tickets | 24 months after closure |
| Audit logs | 7 years (accountability); contain no user content |
| Analytics | PostHog retention set to 12 months |

## 4. Access matrix (RLS summary)

Legend: **R** read, **W** write (insert/update), **D** delete. "Partner" = the other active member. "A" = the row's author.

| Table | Author | Partner | Other users | Admin (via function) |
|---|---|---|---|---|
| profiles | R/W own | R basic fields (name, avatar, timezone) | none | metadata only |
| user_preferences, devices, consents | R/W own | none | none | consents R (audit) |
| relationships | R members; W limited fields by members | R | none | metadata |
| relationship_members | R both rows; W own `nickname`, leave via RPC | R | none | metadata |
| invitations | R/W creator | none (redeem via RPC) | none (redeem via RPC) | metadata |
| conversations, conversation_members | R/W members | R/W own receipt row | none | none |
| messages, message_attachments | R/W/D(soft) own; edit window | R | none | **none** |
| message_reactions | R/W own | R | none | none |
| calls | R members | R | none | metadata |
| memories, memory_media, albums, favourites, comments | R/W members | R/W members | none | **none** |
| calendar_events (shared) | R/W members | R/W members | none | none |
| calendar_events (private) | R/W author | at most "busy" block if allowed | none | none |
| daily_questions, date_ideas | none | none | R active (authenticated) | W content_editor |
| relationship_prompts | R members | R | none | metadata |
| question_responses | R/W own | R only after partner answered or revealed | none | none |
| mood_entries | R/W own | via `partner_moods()` only: shared days, note only if `share_note` | none | none |
| diary_entries (private) | R/W author | none | none | none |
| diary_entries (shared) | R/W author | R (+ comments by either) | none | none |
| love_letters | R/W author | R only when delivered | none | none |
| surprises | R/W author | R only when delivered | none | none |
| streak_*, bucket_list_items, milestones, shared_songs, saved_places, shared_lists(+items) | R/W members | R/W members | none | none |
| playlist_links | R members (read-only window included) | R members | none | none; written only by `add_playlist_link` / `remove_playlist_link` |
| notifications | R own | none | none | metadata |
| subscriptions | R own | none | none | finance_readonly R |
| relationship_entitlements | R members | R | none | R |
| user_reports | C own (reporter) | none | none | R/W moderator |
| support_tickets | R/W own | none | none | R/W support |
| admin_users, admin_audit_logs | none | none | none | Via `admin_*` functions only, by role; logs append-only |

"Admin (via function)" means no direct table access from a client at all. As built, the admin app calls the `admin_*` database functions as the signed-in admin (aal2 token); no Edge Function and no service key is involved (see the admin section in 6.1).

## 5. Indexing starting set

- `messages (conversation_id, created_at desc)` partial where `deleted_at is null`; GIN on `body_tsv`.
- `memories (relationship_id, happened_on desc)`; GIN on `search_tsv`.
- `calendar_events (relationship_id, starts_at)`; partial for `rrule is not null`.
- `relationship_prompts (relationship_id, prompt_on desc)`.
- `question_responses unique (prompt_id, user_id)`.
- `love_letters (deliver_at) where status = 'scheduled'`; same for `surprises`.
- `notifications (user_id, created_at desc)`; `notification_deliveries (status) where status in ('queued','sent')`.
- `invitations (expires_at) where status = 'pending'`.
- `subscriptions (user_id)`, `(rc_app_user_id)`.

## 6. Migration plan (Phase 3)

Phase 3 shipped the first part of the plan below. What exists in `supabase/migrations/` today:

| File | Contents |
|---|---|
| `20261114000000_waitlist` | website waitlist (pre-launch) |
| `20261115000100_foundation` | extensions, enums, `set_updated_at`, `forbid_column_change`, `try_uuid`, the `private` schema, rate limiting |
| `20261115000200_identity` | profiles, profile_private, user_preferences, devices, consents; sign-up trigger; onboarding, device and consent RPCs |
| `20261115000300_pairing` | relationships, members, invitations; membership helpers; create / preview / accept / revoke / leave RPCs; attempt lockout |
| `20261115000400_account_lifecycle` | request and cancel deletion, and the lists and functions the purge job uses |
| `20261115000500_chat` | conversations, messages, members, attachments, reactions; realtime publication |
| `20261115000600_storage_realtime` | five private buckets and their policies; private realtime channels |

### 6.1 Where the built schema differs from the diagrams above

These were deliberate, made while writing the migrations, and the tests in `supabase/tests/database/` pin them down.

**As built, notifications (migration `20261127000100_notifications.sql`).** Table: `push_outbox`, a send queue that only the server can read or write (RLS on, no policy, no grant to the API roles). Devices and `user_preferences.notifications` already existed. (1) A message, a shared event (when it is made, or when a private one becomes shared), an answer to an event, or a memory queues one notification for the *other* member of an active space, in the same transaction, by trigger; nothing for the sender, for a private event, for a deleted or system message, or for someone with no enabled device. (2) `user_preferences.notifications` is checked to be an object of true/false switches: `messages`, `reminders`, `activity`, and `preview`. A missing switch means on, except `preview`, which means off. (3) What a notification says: by default only who and what kind ("Ada · Sent you a message"); the words (message text, event or memory title) only when the recipient has turned on `preview`, because a push passes through Apple or Google. The name is the recipient's own nickname for their partner, else the partner's first name. (4) `calendar_events.remind_before_minutes` is null or one of 0, 15, 30, 60, 120, 1440, 2880, 10080 (all-day events: whole days only). The `send-push` function works out when each reminder is due from the local date, time and zone, and queues one per person under a unique `(user_id, dedupe_key)`, so a retry cannot double-send. (5) Functions for the sender are `service_role` only: `claim_push` (skip-locked, counts attempts, stops at five), `push_devices`, `disable_push_tokens`, `reminder_candidates`, `queue_push`, `push_preview`. The trigger-time wake-up (`private.kick_push`) uses `pg_net` and two Vault secrets and does nothing when they are absent, so a missing setting never blocks a message from being sent. (6) Rows are kept 90 days (`private.purge_push_outbox`). Notification rows are deleted with the account (cascade).

**As built, daily question (migration `20261128000100_daily_questions.sql`).** Tables `daily_questions` (the bank: 86 questions seeded, kinds question / gratitude / reflection / activity, readable by anyone signed in, editable only by the service role until the admin dashboard exists), `relationship_prompts` (one per couple per day, unique `(relationship_id, prompt_on)`) and `question_responses` (unique `(prompt_id, user_id)`, 1 to 1000 characters). (1) `todays_prompt(relationship, date)` makes the day's prompt on first ask and returns it with two booleans, `i_answered` and `partner_answered`, so the app can say "Ada has answered" without ever seeing what she wrote. The date is the caller's local date, allowed one day either side of UTC today. A couple is given a question it has not had before; when the bank runs out, the one it saw longest ago. (2) Reveal-after-answer is a read policy: your own answer always; your partner's only once you have answered the same prompt (`public.i_answered`, a definer function so the policy does not call itself). Another couple or a stranger sees neither. (3) Once both have answered, neither answer can be edited (`answers_locked`); before that you can reword yours. No deletes from the app. (4) An answer notifies the partner (`question_answer`, under the "calendar and memories" switch), saying whose turn it is, never the words. (5) Answers cascade away with the account; the partner keeps their own. The streak for answering daily is a later step and stays off by default.

**As built, mood (migration `20261129000100_mood.sql`).** Table `mood_entries`, one row per person per day (unique `(user_id, entry_on)`). Differences from the diagram above: (1) a named set of eight feelings in `mood_key` (joyful, loved, calm, okay, tired, stressed, low, overwhelmed), no numeric scale and no `mood` column, so nothing can be averaged into a score; (2) two booleans, `share_mood` and `share_note`, replace `visibility` and `note_shared`; a note can only be shared if the mood is shared and a note exists (CHECKs); (3) **a partner can never select from the table**: the only select policy is your own rows. What your partner may see comes through `partner_moods(relationship, from)`, a definer function that returns only the other member's days where `share_mood` is true, with the note blanked unless `share_note`; (4) a check-in can be created or changed only for today or yesterday (UTC today ± 1; trigger `mood_locked`), so history is true; no back-filling; (5) `user_preferences.mood_share` (`private` default, `mood`, `mood_and_note`) is the person's usual choice for new check-ins; the app applies it, the database does not; (6) sharing queues one notification to the partner, once per day per person (`mood_shared`, under the "activity" switch), saying only that they shared, never the feeling or the note; (7) check-ins are deleted with the account; the person can also delete today's from the app. There is no weekly/monthly summary table: summaries are worked out on the phone from the last 30 days, in plain sentences, with no streaks and no scores.

**As built, diary (migration `20261130000100_diary.sql`).** Tables `diary_entries` and `diary_comments`. Differences from the diagram above: (1) `relationship_id` is not null, so the diary lives in a space; a person without one has no diary yet; (2) **hard delete**, no `deleted_at`: deleting an entry removes it and its comments at once; (3) no `search_tsv`: `search_diary(relationship, text)` is a plain case-insensitive substring scan that runs with the caller's rights (so it can only find what a select could), from two letters up, 60 results; (4) visibility is `private` (default) or `shared`. A private entry is selectable only by its author, so a partner cannot tell it exists. A shared entry is readable by both and changeable only by its author; a partner trying to edit or delete one changes nothing; (5) the author can share a private entry or take a shared one back; taking it back deletes its comments (trigger); (6) `diary_comments` exist only on shared entries (the policy checks the entry is shared), 1 to 1000 characters, no editing; the comment's writer can delete it and so can the entry's author; (7) an entry's date cannot be more than a day ahead of UTC today or before 2000; (8) `favourite` is the author's own flag; (9) sharing queues `diary_shared` once per entry, a comment queues `diary_comment` for the entry's author (never for your own reply); both say only that it happened, never the words, and sit under the "activity" switch; (10) entries and comments go with the author's account, shared ones included. **Photos are not built**: they need storage rules so a private photo is never reachable by a partner (the memories bucket lets both partners read a space's folder), and come next as step 5.3b.

**As built, letters (migration `20261201000100_letters.sql`).** Tables `letters` and `letter_marks`. Differences from the diagram above: (1) **no `status` column and no `delivered_at`**: a draft has `deliver_at` null, a sealed letter has a future `deliver_at`, and a delivered letter is simply one whose `deliver_at <= now()`. The recipient's read policy checks that clock, so a letter appears on time even if every scheduled job is down; (2) the recipient cannot tell a draft or sealed letter exists, and a letter cannot be created already delivered; (3) `deliver_at` is not writable by clients. `seal_letter(letter, at)` sets it from the database clock (a past time means now, over ten years ahead is refused) and `unseal_letter(letter)` returns it to a draft; both are author-only and fail with `letter_delivered` once it has arrived; (4) after delivery subject, body and occasion cannot change (trigger `letter_delivered`) and the letter cannot be deleted; before it, the author can edit, move the date, unseal or delete it; (5) `read_at` and archiving live in `letter_marks`, one private row per person per letter, so **the author never learns whether or when a letter was opened**; (6) `recipient_id` must be the other member of the same space (composite FKs to `relationship_members`), and cannot be the author; (7) sealing queues one notification for the recipient at the delivery time (`letter_delivered`, "Sent you a letter.", under the "activity" switch); moving the date replaces it and unsealing removes it. Whether the recipient wants it is decided when the letter is sealed, not at delivery, so someone who registers a device after that gets the letter in the app but no push; (8) letters are deleted with either person's account; (9) `occasion` is one of anniversary, birthday, thank_you, sorry, just_because; a "surprise" is not a type, it is any letter sealed for later, which the recipient cannot see coming; (10) **photos and surprise reminders are not built** (photos need their own private storage rules, as for the diary).

**As built, bucket list and date ideas (migration `20261202000100_bucket_list.sql`).** Tables `date_ideas` and `bucket_list_items`. (1) `date_ideas` is a read-only catalogue: 60 ideas across ten kinds (at home, outdoors, on a budget, long distance, movie night, cooking, games, conversation, weekend, special occasion), a `long_distance_friendly` flag, and a `tier`. The read policy shows only active ideas of tier `free`, so a Plus tier can be added later without a migration of the app. Nothing writes to it from the app. (2) `bucket_list_items` is shared planning, not personal writing: **either partner can add, edit and tick off any item**, both can read all of them, and nobody outside the space can see that they exist. Only the author can delete an item, or either partner when the author's account is gone (`author_id` is `set null`, like calendar events, so the other person's plan survives). (3) Categories are the ten idea kinds plus `travel` and `other`; an item saved from an idea keeps `date_idea_id` (also cleared on idea deletion, never changeable otherwise). (4) `target_on` is an optional date, never a deadline: the database does not mark anything late. (5) Ticking an item sets `completed_at`; it can optionally point at a memory through `completion_memory_id`, a composite FK to `memories` so it can only name a memory in the same space. Deleting that memory clears the link and leaves the item done; unticking an item also clears the link (trigger). (6) Adding an item and completing one each queue one notification to the other partner (`bucket_new`, `bucket_done`, under the "activity" switch), once per item, saying only that it happened, never the title. (7) Items go with the space when the space is deleted. **Photos for inspiration are not built** (same private-storage rules as the diary).

**As built, shared lists, places and songs (migration `20261203000100_lists_places_songs.sql`).** Tables `shared_lists`, `shared_list_items`, `places` and `songs`. All four are shared planning, like the bucket list: both partners read everything, nobody outside the space can see that it exists, and the author columns are `set null` so the other person's lists survive an account deletion. (1) **Lists:** either partner can add, rename, reword, tick and clear any item; only a list's author (or anyone, once the author's account is gone) can delete the list, and its items go with it. `shared_list_items` carries `relationship_id` and a composite FK to `(list, relationship)`, so an item cannot point at another couple's list. (2) **Ticking is recorded by the database:** clients may write `checked_at` but not `checked_by`; a trigger sets `checked_by` to the person who made the tick, keeps the first tick if it is ticked again, and clears it on untick. Only `body` and `checked_at` are writable once an item exists. (3) Ceilings, enforced by trigger with `limit_reached`: 30 lists per space, 300 items per list. (4) **Live check-off** uses Postgres Changes on `shared_lists` and `shared_list_items` (added to the `supabase_realtime` publication), subscribed only while a lists screen is open; changes respect RLS. The app also applies a tick at once and puts it back if the database refuses. (5) **Places:** name, optional address and note, one of seven kinds (food, drinks, outdoors, trip, stay, culture, other), status `want` or `been`, and `visited_on` only when `been` (CHECK; a trigger forgets the day when a place goes back to `want`). Either partner can edit and mark a place; only its author can delete it. **No coordinates, no map SDK, no location is stored**: "Open in Maps" builds a search link from the name and address and hands it to the phone's maps app. (6) **Songs:** title, optional artist, optional `https` link (CHECK, no spaces, 500 characters) and an optional note of up to 500 characters. Klin never fetches the link, so a music service learns nothing until someone taps it. What someone wrote about a song is theirs: only the author can edit or delete it, but `ours` is set by either partner through `set_song_ours(song, bool)`, a definer function that checks the caller is in the song's space (`not_found` otherwise). (7) Sharing a song queues one notification for the partner (`song_new`, "Shared a song with you.", under the "activity" switch), once per song, never naming it. Lists and places send nothing. (8) **Not built:** reminders on list items, assignment of an item to a person, links previews or embedded players, coordinates and a map view, photos on places.

- **`profiles` is split in two.** `profiles` holds what a partner may see (name, avatar, timezone, locale). Date of birth, onboarding state and deletion state live in `profile_private`, readable only by the person. The partner policy on `profiles` is column-agnostic, so keeping sensitive columns on another table is what makes it safe.
- **Inserts are granted column by column.** Supabase gives new tables to `anon`, `authenticated` and `service_role` by default. Every migration revokes that and grants back exactly what is needed, so a client cannot set `created_at`, `edited_at`, `deleted_at` or `sender_id` to someone else.
- **Composite foreign keys carry the space.** Messages, attachments and reactions store `relationship_id` and reference `(parent_id, relationship_id)`. A row can never claim one couple's id while pointing at another couple's parent, and policies need no joins.
- **Immutability guard with clear-to-null.** `forbid_column_change('~sender_id')` lets a column be set to null (what `on delete set null` does when an account is purged) but never to a different value.
- **Messages are never deleted by clients.** A delete is an update that sets `deleted_at`, blanks the text and removes attachments, leaving a tombstone.
- **Sending is idempotent.** `(conversation_id, sender_id, client_id)` is unique, so a retry after a dropped connection cannot create a second copy.
- **Pairing errors are machine codes** (`under_age`, `already_in_space`, `reauth_required`, ...) raised as the exception message, so the app switches on `error.message`.
- **Realtime uses channel names `rel:{relationship_id}`** with policies on `realtime.messages`; chat rows themselves arrive through Postgres Changes, which respects RLS.
- **Accounts are purged by an Edge Function, not by SQL.** Storage files must be deleted through the Storage API first; deleting `storage.objects` rows would orphan the files.

### 6.2 Still to build

| Next | Migration |
|---|---|
| Phase 4 | memories domain |
| Phase 5 | calendar and milestones; prompts, questions, mood, diary, letters, surprises; streaks, bucket list, date ideas, songs, places, lists |
| Phase 6 | subscriptions and entitlements; and calls (notifications are built; the AI tables were dropped from the plan in December 2026) |
| Phase 7 | admin and audit logs are built (`20261223000100_admin.sql`); tickets are not |

Order is chosen so each migration ships with its RLS and its pgTAP tests; nothing is merged without both. The scheduled jobs are set up per project from `supabase/functions/README.md`, not in a migration, because they need that project's URL and secret.

**As built, milestones and the timeline (migration `20261204000100_milestones.sql`).** Table `milestones`: eight kinds (anniversary, first date, first trip, birthday, engagement, wedding, achievement, custom), a title of 1 to 80 characters, an optional note of up to 300, a required `on_date` and `repeats_yearly`. Differences from the diagram above: no `remind_days_before` and no `owner_id`. Reminders come with the scheduled sender and need the sender extended, so nothing is stored for them yet and the app does not pretend to remind. (1) Either partner can add, reword or re-date one; the author and date-added cannot be changed from the app; only the author can delete (or either, once the author has left). (2) Sixty per space (`limit_reached`). (3) The countdown, "6 years on" and the next date are worked out on the phone from `on_date`, with a 29 February kept on the 28th in years without one. (4) The day you got together is already on the space (`started_on`), so the app shows it as an anniversary without storing a second copy, and leaves it out when you have added your own anniversary on that day. (5) **The timeline is not a table.** `public.timeline(relationship, limit, offset)` is a *security invoker* function: it reads memories, milestones, finished bucket items (by the UTC day they were ticked) and shared calendar events that are already in the past, newest first, 100 at most a page, and every table underneath applies its own rules. It returns nothing to anyone who cannot read that space, and never includes private events, diary, mood or letters. No new push kind: a milestone your partner adds does not notify you.

**As built, streaks (migration `20261205000100_streaks.sql`).** Off by default (D7) and only on when **both** have said yes. Tables: `streak_optins` (one row per person who has said yes; you can add or remove only your own; your partner can see it so the screen can say who is waiting; leaving the space deletes your row) and `streak_settings` (one row per space: what counts, from `question`, `mood`, `memory`, `message`, at least one; `grace_days` 0 to 3, default 1; an optional pause of up to 60 days; either partner can change it). Nothing is stored about a run. `public.streak_status(relationship, today)` is a *security definer* function that works it out from the real activity (answered daily questions, mood check-ins, memories saved, messages sent) and returns the opt-in flags, the settings, the current run, the best run, whether today counted and the days that counted in the last three weeks. (1) A day counts when **either** of you did one of the chosen things, so a quiet day for one never costs the other; the function returns only whether a day counted, never who did it or which activity, which is the only reason a private mood check-in may count at all. (2) A run holds while the days missed between two counted days are no more than the grace; the days inside a pause are forgiven; during a pause the run is held where it was. (3) A broken run does not erase anything: the best run is recomputed from history each time, so turning streaks off and on again loses nothing. (4) Days are UTC days; the caller's date is accepted within a day of UTC today (`bad_date`). (5) Diary entries and letters are not offered as things that count, because even a combined "either" would hint that one of you wrote privately. (6) No push kind: Klin never sends a streak notification, and does not ask your partner to turn it on.

**As built, snaps and "both of us" (migration `20261206000100_streaks_snaps.sql`).** (1) `public.send_media_message(id, relationship, kind, reply_to, storage_path, mime, size, width, height, duration_ms, thumb_path)` is a *security invoker* function, so every row-level rule on `messages` and `message_attachments` applies to it as if the app had inserted the rows: it stores a photo or video message and its one file record in one transaction, so a partner (and realtime) never sees a message with nothing attached. Only `image` and `video` kinds; the mime type must match the kind; at most 50 MB and, for video, 60 seconds; the file must be in your own folder of this space. The id doubles as the client id, so sending twice stores once. Errors: `bad_media`, `not_found`. (2) The message push now says "Sent you a photo" or "Sent you a video" when the partner has previews on, and the generic line when they do not. (3) Streaks: a new activity `snap` counts a photo or video message *with its file attached* (a deleted one does not count); `message` still counts any message. A new setting `needs_both` (default off): a day then counts only when each person still in the space did a chosen activity that day. `streak_status` gains `needs_both`, `mine_today` and `partner_today`; the last two are filled in only when `needs_both` is on, so with "either of us" the function still never says who did what. (4) `mood` cannot be chosen together with `needs_both` (a check constraint, `streak_settings_no_mood_with_both`): with "both" you can tell whether your partner has done today's, and a private mood check-in must not be something you can see the shape of. Every activity is now read through one private function, `private.streak_acts(relationship, counts)`, returning (UTC day, person) pairs for people still in the space. (5) Files in `chat-media` are already removed by the account purge (`purge-deleted`), and by the sender deleting the message. They are not scanned or moderated; whether to add a way to report one needs deciding before launch.

**As built, long distance (migration `20261208000100_visits.sql`).** No new table: the switch is `relationships.long_distance_mode` (either member can change it) and each person's zone is `profiles.timezone`, which a partner can already read (policy `profiles_select_partner`) and which is validated against the database's list of zones (`invalid_timezone`). The migration only adds the milestone kind `visit` ("A visit") to the `milestones` check constraint (now `milestones_kind_known`); the next visit is the first upcoming milestone of that kind, worked out on the phone. While the mode is on, the app updates the person's own `profiles.timezone` when the phone's zone has changed; when it is off, the zone is left as it was set at sign-up. Nothing about location is stored or shown, only the zone name.

**As built, little surprises (migration `20261207000100_surprises.sql`).** One table, `surprises` (relationship, author, recipient, body 1 to 280 characters, `deliver_at` not null). Differences from the diagram above: (1) **no `kind`, no `delivered_at`**: a *reminder* is a row whose recipient is its author, a *note* is one whose recipient is the other member, and "delivered" is simply `deliver_at <= now()`, checked by the read policy, so it arrives on time even if every scheduled job is down; (2) until then only the author can read it, so the partner cannot tell one is waiting; a reminder is never readable by the partner; (3) rows are made only by `schedule_surprise(relationship, for_me, body, at)`, a definer function: a time already past or over a year ahead is refused (`invalid_date`), a note needs an active partner (`not_found`), and 30 waiting per person per space is the ceiling (`limit_reached`). There is no insert, update or edit grant; (4) the author can delete one before it arrives (its queued notification goes with it, trigger `surprises_unqueue`), and can delete a reminder at any time; a delivered note cannot be deleted by either of you; (5) a note queues `surprise_delivered` for the partner at the arrival time ("Left you a little surprise.", under the "activity" switch), never the words; a reminder queues the existing `reminder` kind for its author at the due time, with its words only if that person has previews on; (6) rows go with either person's account.

**As built, chat extras (migration `20261209000100_chat_extras.sql`).** `search_messages(relationship, query, before, limit)` and `message_context(message, span)` are security-invoker SQL functions, so row-level security decides what can be found; the query is a case-insensitive "contains" with `%`, `_` and `\` matched literally, two to a hundred characters, newest first, at most 50 a page. `chat_unread(relationship)` counts your partner's messages after your read marker, up to 100. `send_appreciation(id, relationship, body)` inserts a message of kind `appreciation` (1 to 280 characters, constraint `messages_appreciation_has_words`); like `system`, it cannot be edited (`messages_before_update`). The push says "Sent you a thank-you" or shows the words when previews are on.

**As built, photos on diary entries and bucket items (migration `20261210000100_attached_photos.sql`).** `diary_media` (up to four per entry; a photo is visible exactly when its entry is, because its select policy asks the entry's own policy; files in `diary-media/{user_id}/`; a storage select policy lets your partner open a file whose row they can see). `bucket_item_media` (up to four per item; `plan-media` bucket with the shared `{space}/{user}/file` layout; either member can add, the uploader removes). Both have a limit trigger that raises `limit_reached`. The `purge-deleted` function now also sweeps `plan-media`. Known gap: files uploaded by your partner stay in storage if you delete a bucket item, until the space is purged, because storage deletes are limited to your own folder.

**As built, memory videos (migration `20261211000100_memory_videos.sql`).** `memory_media` gains checks (a video has a video type, a length of at most 60.5 s and a still), and `create_memory()` now passes `kind` and `duration_ms` through and refuses a fourth video (`too_many_videos`, 23514).

**As built, voice notes (migration `20261212000100_voice_notes.sql`).** `send_voice_message(id, relationship, reply_to, storage_path, mime_type, size_bytes, duration_ms)` is a security-invoker function that inserts a message of kind `voice`: an `audio/*` type, at most 20 MB, 0.5 to 300.5 seconds, sent again with the same `id` it returns the first one, and `not_found` if the space has no conversation. The push says "Sent you a voice note" and never plays anything.

**As built, albums (migration `20261213000100_albums.sql`).** `albums` (title 1 to 60 characters, twenty a space by trigger `limit_reached`) and `album_memories` (album, memory, who added it; two hundred an album). Both are readable while `can_read_relationship` is true and writable only while `is_member` is true, so an ended space is read-only. Either partner can rename, add and remove; only the author can delete an album. Composite foreign keys on `(id, relationship_id)` keep a memory from another space out of an album, and delete cascades go one way only: removing a memory or an album removes the link rows, never the other thing. Both tables are in the realtime publication.

**As built, recaps (migration `20261214000100_recaps.sql`).** `recap(relationship, from, to)` is a security-invoker function that returns one row of counts for the days from `from` to `to`: memories, photos, videos, memories with a heart, bucket list items done, places visited, shared one-off events, milestones, messages and distinct days with messages, plus the most-hearted memory. Deleted and system messages are not counted; private and repeating events are not counted. It reads no message text, diary, mood or letter and gives no per-person figure. It raises `not_found` if the space cannot be read (so it still works in the 30 days after a space ends) and `invalid_date` for a missing, reversed, future or over-366-day range. Nothing is stored.

**As built, calls (migration `20261215000100_calls.sql`).** `calls` (caller, callee, `audio` or `video`, status `ringing`, `answered`, `declined`, `cancelled`, `missed` or `ended`, and when it was answered and ended). Nobody can write the table directly. `start_call(id, relationship, kind)`, `answer_call(id)`, `end_call(id)` and `miss_call(id)` are the only ways in, each checking you are one of the two people on the call. Only one call can be ringing or going in a space (a unique index), `call_in_progress` if a second is started. A call that rang for over a minute is missed whatever anyone's phone says: `private.settle_calls()` settles it (and queues the "missed call" push), and runs by itself whenever either of you starts or answers a call, and every minute on the schedule. `answer_call` hands back the call as it stands rather than raising when it is too late, because an error would undo the settling. Pushes: `call_incoming` and `call_missed`, both following the "messages" switch. Rows are readable by the two people while the space can be read, so call history is part of the 30 days of reading after a space ends, and it is deleted with the space.

**As built, Klin Plus (migration `20261216000100_plus.sql`).** `plan_limits` (free and plus: memory storage MB, albums, longest recap in days, and an assistant messages a day column that nothing uses any more; readable by everyone signed in, changed only by the service role), `subscriptions` (one row per person, readable only by that person, written only by `apply_subscription_event`, which only the service role may call and which ignores an event that is older than or the same as the last one applied), and `my_plan(relationship)` for the Plus screen. **Deviation from the design above:** there is no `relationship_entitlements` table. Whether a space is on Plus is worked out on the spot by `private.is_plus` from the two partners' live subscriptions (trial, active, grace, billing retry, or cancelled with time left, and a period end still in the future), so Plus ends by itself and there is no job to keep a copy fresh. Limits are enforced where the data goes in: a trigger on `memory_media` (`storage_full`), the albums trigger (`albums_full`), and `recap()` (`plus_required` for a stretch longer than the plan allows). Existing rows over a new limit are left alone; only new ones are refused.

**As built, anniversary (migration `20261217000100_anniversary.sql`).** `private.enqueue_anniversaries(now)` is meant to run hourly. For each active member whose own local time (from `profiles.timezone`) has reached 08:00 on the month and day in `relationships.started_on`, and where at least a whole year has passed, it queues one `anniversary` push ("Happy anniversary", "N years together"), keyed by space and year so running it again never sends twice. A 29 February start is kept on 28 February in years with no 29th. The push falls under the "reminders" switch. Only the together-since date is pushed; other milestones are not. `memories_on_day(relationship, date)` is a security-invoker function returning up to 12 ids of memories kept on that month and day in earlier years, which is what "On this day" shows. Nothing is stored.

**Removed, the assistant (December 2026).** The assistant was dropped to save running costs. Its migration (`20261218000100_assistant.sql`) was never applied and has been deleted, so none of its tables or functions exist. The identity migration's `ai` consent kind (with `user_preferences.ai_enabled`) and the plus migration's `plan_limits.ai_messages_per_day` column remain, unused, because those migrations were already applied.

**As built, where we are (migration `20261219000100_location_sharing.sql`).** Tables `location_shares` (one row per person who is sharing: the row is the switch; `lat`, `lng`, `accuracy_m`, `updated_at` hold the latest position only, null until the first one arrives and again when the partner stops) and `location_requests` (at most one per space: a pending "Share locations?" or a declined one, no location). Both have RLS on, no policy and no grant to `anon` or `authenticated`; only these security definer functions (pinned `search_path`, execute for `authenticated` only) reach them: `location_status()` (never contains a coordinate), `location_request()`, `location_respond(accept)`, `location_set_sharing(on)`, `location_publish(lat, lng, accuracy)` and `location_partner()`. No function takes a user id. Rules: consent kind `location` is required to ask, accept or switch on (`record_consent` and `withdraw_consent` now handle it; withdrawing calls `private.location_stop`); accepting turns on both switches; either person switching off deletes their own row at once and clears the other's coordinates, because seeing needs both switches; `location_partner()` returns nothing unless both are sharing, both are in the same *active* space, and the position is under 12 hours old; `location_publish` refuses in the read-only window (space not active) and within 20 seconds of the last update, and rounds to five decimals (about a metre). Everything is deleted when the space ends (trigger `relationships_location_cleanup`, which covers leaving and requesting account deletion) and with the profile (cascade). `private.purge_stale_locations()` clears positions older than 12 hours and requests older than 7 days; schedule it every 10 minutes (`supabase/functions/README.md`). pgTAP: `32-location.sql`, and the closed tables are listed in `01-structure.sql`. Known disclosure: `location_status()` tells each person whether the partner's switch is on (needed for "partner is not sharing"); it never says where anyone is.

**As built, shared playlists (migration `20261220000100_playlists.sql`).** Table `playlist_links` (`id`, `relationship_id` cascading from the space, `added_by` set null when the person's account goes, `provider` `spotify`, `apple_music` or `youtube_music`, `kind` `playlist`, `album` or `track`, `url`, `title`, `created_at`). What is stored is the canonical link and an optional name of up to 60 characters, one line. There is no Spotify (or other music service) account data, no tokens, no track list, no listening history: Klin never calls any music service's API. RLS is on; members read it with `can_read_relationship`, so an ended space stays readable for the 30-day window and then goes with the space (the rows cascade when the space is purged, and `added_by` is cleared when an account is deleted). **Deviation from songs:** nothing is written straight to the table (no insert, update or delete grant to `authenticated`). `add_playlist_link(relationship, url, title)` and `remove_playlist_link(id)` are the only ways in, both security definer with a pinned `search_path` and execute for `authenticated` only. Add requires a current member (`not_found` otherwise, which includes an ended space), works out provider and kind from the link, takes `added_by` from the caller (there is no parameter for it), and raises `invalid_link`, `invalid_title`, `already_added` (same link twice in one space) or `limit_reached` (ten per space, enforced by a trigger and by locking the space row so two people adding at once cannot both pass). Either partner can remove any link. The link check is repeated as a table check constraint, so even the service key cannot store another host: `https://open.spotify.com/{playlist|album|track}/{22 letters and digits}`, `https://music.apple.com/{xx}/{playlist|album}/[{slug}/]{pl.id | digits}`, `https://music.youtube.com/playlist?list={id}`. It mirrors `apps/mobile/features/playlists/parse.ts`, which also strips tracking parameters and locale prefixes and accepts `youtube.com` links by rewriting them to the music.youtube.com form; keep the two in step. pgTAP `33-playlists.sql`.

**As built, photos on letters (migration `20261222000100_letter_photos.sql`).** `letter_media` (up to four per letter: `position` 0 to 3, unique per letter; `letter_id` and `relationship_id` together reference `letters`, which gains a `unique (id, relationship_id)` for it; `author_id`; `storage_path` unique and checked to be `{space}/{author}/file`; `mime_type` an image type; `size_bytes` up to 20 MB; optional `width`, `height`). It cascades with the letter. A limit trigger raises `limit_reached` at four. Select policy: the member can read the space and the letter's own policy shows them the letter, so the recipient sees a photo only once `deliver_at <= now()` and a draft or sealed letter shows nothing to anyone but its author. Insert and delete: the author only, only while the letter has not arrived; after arrival nothing can be added or taken away. Files live in the existing `letter-media` bucket; a storage select policy (`klin_letter_media_partner_select`) lets the recipient open the file of a photo they can see a row for. Added to realtime. No location data is stored: the app re-encodes each photo as a JPEG before upload, which drops it.

**As built, reports (migration `20261222000200_reports.sql`).** `user_reports` is closed to every API role (RLS on, no policy, no grant). `create_report(relationship, kind, target, reason, note, evidence)` and `my_reports()` (the reporter's own list: kind, reason, status, date) are the only paths. Kinds: message, memory, diary entry, letter, photo, video, other. Evidence is `{"v": 1, "text": up to 2,000 characters, "media": up to four {bucket, path, kind}}`, at most 8 KB, each media reference checked against the media tables, and the thing reported must be something the reporter can already see and the partner made. The partner cannot read reports and is never notified. A duplicate open report (same reporter, kind, target, reason) is one report. Retention: see `docs/reporting-privacy-notes.md`.

**As built, admin (migration `20261223000100_admin.sql`, tests `37-admin.sql`).** Admins operate the platform; they do not read couples' lives. Two tables, both closed to every API role (RLS on, no policy; the server key can only read them): `admin_users` (`user_id`, `role` of super_admin / support / moderator / content_editor / finance_readonly, `created_by`, `disabled_at`; revoking sets `disabled_at` and keeps the row as history) and `admin_audit_logs` (`actor_id`, `action`, `target_kind`, `target_id`, `before_meta`, `after_meta` (each an object up to 4 KB, never the free text of a note), `ip`, `user_agent`; no foreign keys, so a purged account never rewrites the log). The log is append-only: triggers refuse update, delete and truncate for every role including the owner, and are `ENABLE ALWAYS`, so replica mode does not switch them off. Every access is a security-definer function in `public`, executable by `authenticated` only (not anon, not the server key), with an empty `search_path`. Each one finds the caller from the verified token, refuses unless the token is `aal2` (`mfa_required`), and refuses unless `admin_users` holds an enabled row, for a caller not banned in Auth, with an allowed role (`not_authorized`, the same answer for a non-admin). Audit rows are written inside the same transaction as the action, so a rolled-back action leaves no row. Lists page by cursor, 1 to 100 rows (50 default).

| Functions | Roles |
|---|---|
| `admin_me`, `admin_overview` (counts only) | every role |
| `admin_list_reports`, `admin_get_report` (the reporter's evidence snapshot and media references only; opening is audited) | moderator, super_admin, support |
| `admin_log_evidence_access` (audits, then returns the media references that may be signed), `admin_resolve_report` (in_review, resolved or dismissed; a note to close; a closed report is final) | moderator, super_admin |
| `admin_find_user` (by exact email or id: account facts, plan, device count, no name, partner or content; audited), `admin_set_user_disabled` | support, super_admin |
| `admin_list_entitlements`, `admin_get_entitlement` | finance_readonly, support, super_admin |
| `admin_list_waitlist` (with total; the first page is audited) | support, super_admin |
| `admin_list_content`, `admin_upsert_daily_question`, `admin_set_active_daily_question`, `admin_upsert_date_idea`, `admin_set_active_date_idea` (before and after in the log; nothing is ever deleted) | content_editor, super_admin |
| `admin_list_admins`, `admin_grant_role`, `admin_revoke_role`, `admin_list_audit` | super_admin |

*Disabling an account.* `admin_set_user_disabled(user, true, reason)` sets `auth.users.banned_until` 100 years ahead (Auth then refuses sign-in and token refresh), deletes the person's `auth.sessions` (their refresh tokens go with them) and sets `disabled_at` on their push devices; their data is untouched, and enabling lifts the ban. Nobody can disable themselves and only a super_admin can disable another admin. **Limit:** an access token issued before the ban stays valid until it expires (the project's JWT expiry, one hour by default), because the database cannot tell a ban from a valid signature, so for up to that long the person can still read their own data through RLS. Set the JWT expiry as short as the apps tolerate. A banned admin is refused by every admin function at once, because those functions check the ban themselves. The last-super_admin rule counts only super_admins who are enabled and not banned.

*Deviations from the spec.* (1) The architecture document describes `admin-*` Edge Functions; the database functions are called directly as the admin instead, so there is no service key anywhere near the admin browser. Only the signing of a report's file is done server-side, after `admin_log_evidence_access`. (2) `relationship_prompts` is not editable here: it is each couple's own record of which question they got on which day, so it is couple data, not content. The curated banks are `daily_questions` and `date_ideas`. (3) Support tickets are not built. (4) Reading the audit log is not itself audited. (5) A lookup that finds nobody is not audited (the failed call rolls back, and the audit row with it). Bootstrapping the first super_admin: `docs/deployment/admin-first-super-admin.md`.
