# Klin — User Journeys (Phase 1)

Diagrams for the journeys that carry the most risk or the most emotion. They double as the source for the end-to-end tests in Phase 8 (the 20 journeys from the brief map to these plus the module tests).

## J1. Sign up, onboard, create a space, invite

```mermaid
flowchart TD
  A[Open Klin] --> B{Have an account?}
  B -- No --> C[Create account<br/>email / Apple / Google]
  B -- Yes --> L[Log in]
  C --> V[Verify email]
  V --> O[Onboarding: name, birthday, time zone,<br/>relationship, partner's name, notifications]
  L --> S{Session state}
  S -- onboarded + in space --> HOME
  S -- onboarded, no space --> PAIR
  S -- not onboarded --> O
  O --> AG{18 or over?}
  AG -- No --> X[Kind decline,<br/>data discarded]
  AG -- Yes --> PAIR[Start a space or enter a code]
  PAIR -- Start --> INV[Invite your person<br/>code + link]
  INV --> WAIT[Waiting; Home is usable]
  WAIT -- partner accepts --> WEL[Welcome to your space]
  WEL --> HOME[Home]
```

## J2. Receive an invitation and join (the most security-sensitive flow)

```mermaid
sequenceDiagram
  autonumber
  participant P as Partner (invitee)
  participant App as Klin app
  participant DB as Postgres RPCs
  participant I as Inviter

  P->>App: Opens link /join/CODE or types code
  alt not signed in
    App->>P: Register or log in (code kept in secure memory)
  end
  App->>DB: preview_invitation(code)
  Note over DB: rate limited · hash compare · checks status, expiry,<br/>self-invite, invitee already in a space
  alt invalid / expired / used
    DB-->>App: generic failure
    App->>P: "This invite isn't working." + what to do next
  else valid
    DB-->>App: inviter first name + avatar only
    App->>P: Review screen: "Maya invited you. Join her space?"
    P->>App: Join
    App->>DB: accept_invitation(code)
    Note over DB: single transaction: lock invitation row,<br/>check two-slot + one-active-space invariants,<br/>insert member, activate relationship, mark invitation accepted
    DB-->>App: success
    DB-->>I: Realtime event + push "Your person joined"
    App->>P: Welcome to your space
  end
```

Failure branches that need their own copy and tests: wrong code, expired, already used, revoked, inviter left, invitee already in an active space, invitee is the inviter, network failure mid-accept (idempotent retry).

## J3. Send a message on a bad connection

```mermaid
flowchart TD
  A[Tap send] --> B[Write to local outbox<br/>client_id = uuid]
  B --> C[Show bubble: sending]
  C --> D{Online?}
  D -- No --> W[Wait; banner shown]
  W --> D
  D -- Yes --> E[POST insert message]
  E --> F{Result}
  F -- ok --> G[sent → delivered → read]
  F -- duplicate client_id --> G
  F -- network error --> H[Backoff retry x N]
  H --> I{Still failing?}
  I -- No --> E
  I -- Yes --> J[Failed: Tap to retry<br/>kept across restarts]
  F -- rejected: not a member --> K[Failed permanently,<br/>explain space ended]
```

## J4. Upload media (chat or memory)

```mermaid
flowchart LR
  A[Pick] --> B[Validate type + size]
  B -- too large --> B1[Offer trimming / compress]
  B --> C[Compress on device<br/>strip EXIF unless location chosen]
  C --> D[Resumable upload]
  D -- interrupted --> E[Resume with backoff]
  E --> D
  D -- done --> F[Create DB row + thumbnail]
  F --> G[Show in place; background thumb generated]
  D -- permanent fail --> H[Keep draft, retry action]
```

## J5. Daily question: independent answer, then reveal

```mermaid
stateDiagram-v2
  [*] --> Unanswered: prompt assigned at local prompt hour
  Unanswered --> YouAnswered: you submit
  Unanswered --> PartnerAnswered: partner submits
  YouAnswered --> BothAnswered: partner submits
  PartnerAnswered --> BothAnswered: you submit
  BothAnswered --> [*]: answers shown side by side
  Unanswered --> Skipped: day passes (no penalty)
  YouAnswered --> Skipped: day passes, partner never answered
```

Rules: nothing is compulsory; a skipped day carries no guilt copy. A partner's answer is invisible (enforced by RLS) until the reader has answered. A writer may choose to reveal theirs early.

## J6. Love letter: write, schedule, deliver, read

```mermaid
flowchart TD
  A[Write letter] --> B{Action}
  B -- Save --> D[Draft]
  B -- Send now --> F[Delivered]
  B -- Schedule --> C[Pick date, time, occasion]
  C --> S[Scheduled<br/>author can still edit or cancel]
  S -- due time --> J[deliver-scheduled job<br/>claims row once]
  J --> F
  F --> N[Push: A letter from Maya]
  N --> R[Recipient opens]
  R --> RD[Read; read_at set]
  RD --> AR[Archive]
```

Recipient sees nothing, not even a count, until delivery (RLS). Authors see scheduled letters in their own Scheduled tab.

## J7. Make and receive a call

```mermaid
sequenceDiagram
  autonumber
  participant A as Caller
  participant DB as calls table
  participant EF as livekit-token
  participant B as Callee
  A->>DB: insert call (status ringing)
  DB-->>B: Realtime + high-priority push
  A->>EF: request token (room = call id)
  EF-->>A: short-lived token (verified membership)
  alt callee accepts within 45s
    B->>DB: status accepted
    B->>EF: request token
    EF-->>B: token
    A-->B: LiveKit media
    A->>DB: ended + duration on hangup
  else declines
    B->>DB: status declined
    DB-->>A: "Not right now"
  else no answer
    Note over DB: job sets missed at 45s
    DB-->>B: missed-call notification
    DB-->>A: "No answer. Leave a note?"
  end
  Note over A,B: connection drops → Reconnecting state, auto-rejoin,<br/>give up after 30s and mark failed
```

## J8. Leave a space

```mermaid
flowchart TD
  A[Profile → Relationship → Leave] --> B[Consequences screen:<br/>- chat and shared items become read-only for 30 days<br/>- you can export<br/>- your private diary and mood stay yours<br/>- your partner is told you left, not why]
  B --> C{Continue?}
  C -- Not now --> Z[Back]
  C -- Continue --> D[Re-authenticate]
  D --> E[leave_relationship RPC: set left_at, space → ended]
  E --> F[Partner notified gently]
  E --> G[Both: read-only banner + export + countdown]
  G -- 30 days --> H[Shared data purged per policy D3]
  G -- anyone starts a new space --> I[Old space stays read-only until purge]
```

A person may start or join a new space while the old one is read-only (the one-active-space index only counts `left_at is null`).

## J9. Buy, restore and lose Plus

```mermaid
flowchart TD
  A[Paywall] --> B[Show plans from RevenueCat offerings<br/>store-localised price]
  B --> C[User taps plan]
  C --> D[Store confirmation sheet<br/>explicit confirmation]
  D -- cancelled --> A
  D -- paid --> E[RevenueCat entitlement active]
  E --> F[Webhook → subscriptions → relationship_entitlements]
  F --> G[App refetch: Plus unlocked for both partners]
  G -- period ends / cancelled --> H[Grace or billing retry states shown honestly]
  H -- lapses --> I[Downgrade: nothing deleted;<br/>Plus-only creation locks; over-limit storage read-only]
  A --> R[Restore purchases]
  R --> E
```

Entitlement is checked **server-side** (RLS/functions read `relationship_entitlements`); the client check is only for UI.

## J10. Use the AI assistant with explicit consent

```mermaid
flowchart TD
  A[Open assistant] --> B{AI enabled and disclosure accepted?}
  B -- No --> C[Disclosure: what it is,<br/>what it can see, not a therapist]
  C -- Accept --> D[Consent recorded]
  C -- Decline --> Z[Close; feature stays off]
  B -- Yes --> E[Chat]
  D --> E
  E --> F{Attach context?}
  F -- Yes --> G[Pick items;<br/>preview exactly what will be sent]
  G --> H
  F -- No --> H[Send]
  H --> I[assistant-chat function:<br/>checks consent, quota, size,<br/>moderation, then calls model]
  I --> J{Distress signals?}
  J -- Yes --> K[Reply with care +<br/>crisis guidance card]
  J -- No --> L[Streamed reply]
```

## J11. Delete account

```mermaid
flowchart TD
  A[Account → Delete] --> B["Explain:<br/>- what is deleted<br/>- what your partner keeps (D3)<br/>- subscriptions must be cancelled in the store"]
  B --> C[Re-authenticate]
  C --> D[Type to confirm]
  D --> E[Account disabled immediately,<br/>14-day grace]
  E -- signs in within 14 days --> R[Offer to restore]
  E -- 14 days pass --> P[Purge job: personal data, storage objects,<br/>auth user; shared content per D3]
```

## J12. Report content (moderation)

```mermaid
flowchart LR
  A[Long-press item → Report] --> B[Choose reason]
  B --> C[App shows exactly what will be attached]
  C --> D[submit report with reporter-chosen evidence snapshot]
  D --> E[Moderator queue]
  E --> F{Decision}
  F -- action --> G[Warn / suspend, audit-logged]
  F -- dismiss --> H[Close]
  G & H --> I[Reporter told outcome, not details]
```

## Coverage against the brief's 20 test journeys

| Brief # | Journey | Covered by |
|---|---|---|
| 1–3 | Register, log in, reset password | J1 + auth tests |
| 4–6 | Create space, invite, accept | J1, J2 |
| 7 | Messages | J3 |
| 8–9 | Upload media, create memory | J4 |
| 10 | Calendar event | module test |
| 11 | Daily questions | J5 |
| 12 | Diary | module test |
| 13 | Love letter | J6 |
| 14–15 | Audio / video call | J7 |
| 16–17 | Purchase / restore | J9 |
| 18 | Delete account | J11 |
| 19 | Leave space | J8 |
| 20 | Privacy restrictions | pgTAP matrix in `01-security-architecture.md` §13 |
