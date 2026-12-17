# Klin — Screen Inventory (Phase 1)

> Note (December 2026): the assistant screens (chat, attach, settings) were removed along with the feature.

Every screen in the mobile app, grouped by module. Route paths follow Expo Router conventions. Each screen must ship with the states listed in the brief (loading, empty, error, offline), so only *notable* states are called out below.

Legend: **S** = screen · **Sh** = bottom sheet · **M** = modal / dialog · **Plus** = Klin Plus feature or limit applies

## 1. Navigation map

```mermaid
flowchart TB
  subgraph Auth["(auth)"]
    WEL[Welcome] --> REG[Create account]
    WEL --> LOGIN[Log in]
    LOGIN --> FORGOT[Forgot password]
    REG --> VERIFY[Verify email]
  end
  subgraph Onb["(onboarding)"]
    O1[Name + photo] --> O2[Date of birth]
    O2 --> O3[Time zone]
    O3 --> O4[Relationship]
    O4 --> O5[Partner's name]
    O5 --> O6[Notifications]
  end
  subgraph Pair["(pairing)"]
    P0[Create or join] --> P1[Create space + share invite]
    P0 --> P2[Enter code]
    P2 --> P3[Review invitation]
    P1 --> P4[Waiting for partner]
  end
  subgraph Tabs["(tabs)"]
    H[Home]
    C[Chat]
    ME[Memories]
    T[Together]
    PR[Profile]
  end
  Auth --> Onb --> Pair --> Tabs
  T --> TT[11 Together modules]
  PR --> PS[Settings screens]
  H -. quick access .-> C & ME
```

Bottom tabs: **Home · Chat · Memories · Together · Profile**. Calls, AI assistant and the composer for letters/diary sit **above** the tab bar as full-screen routes (no tab bar), so writing and calling are distraction-free.

The AI assistant is reached from Together ("A little help finding the right words") and from the chat composer; it is not a sixth tab.

## 2. Entry and account

| # | Screen | Route | Notes |
|---|---|---|---|
| 1 | Welcome | `/(auth)/welcome` | Wordmark, tagline, two actions. Apple / Google / email |
| 2 | Create account | `/(auth)/register` | Email + password, Apple, Google. Inline validation, password strength |
| 3 | Log in | `/(auth)/login` | Email/password, social, forgot link |
| 4 | Forgot password | `/(auth)/forgot` | Sent state, rate-limit state |
| 5 | Reset password | `/(auth)/reset` | Opened from email deep link; expired-link state |
| 6 | Verify email | `/(auth)/verify` | Resend with cooldown; deep link auto-continues |
| 7 | Age gate (error) | `/(onboarding)/age` | Shown if DOB < 18: kind explanation, no data kept |

## 3. Onboarding (short, skippable where optional)

| # | Screen | Route | Required | Notes |
|---|---|---|---|---|
| 8 | Your name and photo | `/(onboarding)/you` | name yes, photo no | Camera / library permission explained before asking |
| 9 | Date of birth | `/(onboarding)/birthday` | yes | Used for eligibility and birthday reminders; plain-language reason |
| 10 | Time zone | `/(onboarding)/timezone` | yes (pre-filled) | Confirm detected zone; searchable change |
| 11 | About you two | `/(onboarding)/relationship` | status yes, start date no | Chips: dating, engaged, married, long-distance, it's complicated → "other" |
| 12 | Your person | `/(onboarding)/partner-name` | yes | "What do you call them?" nickname/preferred name |
| 13 | Notifications | `/(onboarding)/notifications` | no | Choose categories; system permission prompt only after the user opts in |

Progress shown as a thin line, not "step 3 of 6" counters. Back always available. Everything optional can be done later from Profile.

## 4. Pairing

| # | Screen | Route | Notes |
|---|---|---|---|
| 14 | Create or join | `/(pairing)/start` | "Start a space" or "I have a code" |
| 15 | Invite your person | `/(pairing)/invite` | Code + link, share sheet, copy; expiry shown; regenerate |
| 16 | Waiting | `/(pairing)/waiting` | Realtime; user can already explore Home in a limited state |
| 17 | Enter code | `/(pairing)/code` | 10-char input, paste detection, generic failure copy |
| 18 | Review invitation | `/(pairing)/review` | Who invited you, what pairing means, explicit "Join" and "Not now" |
| 19 | Invitation problem | `/(pairing)/problem` | Expired / already used / you're already in a space — each with its own next step |
| 20 | Welcome to your space | `/(pairing)/welcome` | First-run moment; leads to Home with starter suggestions |
| 21 | Deep link handler | `/join/[code]` | Routes to 17/18, or to register/login first, then back |

## 5. Home

| # | Screen | Route | Notes |
|---|---|---|---|
| 22 | Home | `/(tabs)/home` | Greeting, both avatars, "One year together", today's question, next event, recent memory, pending items, quick actions. Calm: max ~5 blocks |
| 23 | Home — just paired | same | Empty-friendly variant with 2–3 gentle first steps |
| 24 | Home — waiting for partner | same | Limited variant, invite reminder |
| 25 | Home — space ended (read-only) | same | Banner with export + countdown; see §13 |
| 26 | Notifications inbox | `/notifications` | Optional list; unread dot; mark all read |

## 6. Chat

| # | Screen | Route | Notes |
|---|---|---|---|
| 27 | Conversation | `/(tabs)/chat` | Bubbles, replies, reactions, edit/delete, read receipts, typing, date separators, failed/retry state, offline banner |
| 28 | Composer extras | Sh | Camera, library, voice, "send appreciation" |
| 29 | Message actions | Sh | React, reply, edit, copy, delete, report |
| 30 | Media viewer | `/chat/media/[id]` | Pinch-zoom, swipe, save, share, video playback |
| 31 | Voice note recorder | inline | Hold/lock, waveform, cancel gesture |
| 32 | Chat search | `/chat/search` | Full-text with highlights, jump to message |
| 33 | Chat shared media | `/chat/media` | Grid of photos/videos from the conversation |
| 34 | Chat settings | `/chat/settings` | Mute, notification sound |

## 7. Calls

| # | Screen | Route | Notes |
|---|---|---|---|
| 35 | Start call | Sh | Audio or video |
| 36 | Outgoing call | `/call/outgoing` | Ringing state, cancel |
| 37 | Incoming call | `/call/incoming` | Accept / decline; shown over lock screen where platform allows |
| 38 | Active call | `/call/[id]` | Mic, camera, speaker, flip, connection quality, reconnecting state |
| 39 | Call ended / missed | M | Duration, "Call back", "Leave a note" |
| 40 | Call permissions | Sh | Mic/camera explained, route to settings if denied |
| 41 | Call history | `/calls` | Placed, received, missed; reached from Chat header |

## 8. Memories

| # | Screen | Route | Notes |
|---|---|---|---|
| 42 | Memories | `/(tabs)/memories` | Photo-journal layout; year / event / album switcher; search; favourites filter |
| 43 | Memory detail | `/memory/[id]` | Media pager, caption, date, place, comments, favourite, share |
| 44 | New memory | `/memory/new` | Multi-pick media, upload progress, caption, date, place; retry on failure |
| 45 | Edit memory | `/memory/[id]/edit` | |
| 46 | Albums | `/memories/albums` | |
| 47 | Album detail / edit | `/memories/albums/[id]` | |
| 48 | Memory search | `/memories/search` | By caption, place, date |
| 49 | Recaps | `/memories/recaps` | Monthly list; Plus: advanced recaps |
| 50 | Recap viewer | `/memories/recaps/[id]` | Paged, restrained motion |
| 51 | Storage usage | Sh | Used / limit; Plus upsell without nagging |
| 52 | Share memory | Sh | Export image / save to device (not public links) |

## 9. Together hub

| # | Screen | Route | Notes |
|---|---|---|---|
| 53 | Together | `/(tabs)/together` | Editorial index of the 11 modules; not a grid of identical cards (varied list/row treatments) |

### 9.1 Calendar

| # | Screen | Route |
|---|---|---|
| 54 | Calendar (month / agenda) | `/together/calendar` |
| 55 | Event detail | `/together/calendar/[id]` |
| 56 | New / edit event | `/together/calendar/new` — private vs shared, reminder, recurrence, invite |
| 57 | Recurrence editor | Sh |
| 58 | Respond to event | Sh — going / maybe / can't |

### 9.2 Daily connection

| # | Screen | Route | Notes |
|---|---|---|---|
| 59 | Today | `/together/daily` | Today's prompt; states: not answered, you answered (waiting), both answered |
| 60 | Answer | `/together/daily/answer` | Distraction-free |
| 61 | Reveal | `/together/daily/reveal` | Both answers side by side |
| 62 | Past prompts | `/together/daily/history` | |
| 63 | Appreciation | Sh | Send a small thank-you without opening chat |
| 64 | Challenges and activities | `/together/daily/challenges` | Small, optional |
| 65 | Streak settings | `/together/daily/streaks` | Off by default; what counts; grace; pause |

### 9.3 Mood

| # | Screen | Route |
|---|---|---|
| 66 | Check in | `/together/mood` |
| 67 | Mood history | `/together/mood/history` |
| 68 | Weekly / monthly summary | `/together/mood/summary` |
| 69 | Mood sharing settings | `/together/mood/privacy` — explicit, per-entry and default |

### 9.4 Diary

| # | Screen | Route |
|---|---|---|
| 70 | Diary (Mine / Ours) | `/together/diary` |
| 71 | Entry editor | `/together/diary/write` |
| 72 | Entry reader | `/together/diary/[id]` — comments only on shared |
| 73 | Diary search | `/together/diary/search` |

### 9.5 Letters

| # | Screen | Route |
|---|---|---|
| 74 | Letters (Received / Sent / Drafts / Scheduled / Archive) | `/together/letters` |
| 75 | Write letter | `/together/letters/write` — full-screen, serif |
| 76 | Schedule sheet | Sh — date/time, occasion (anniversary, surprise) |
| 77 | Letter reader | `/together/letters/[id]` — unsealing moment, restrained |
| 78 | Little surprises | `/together/surprises` — list + composer |

### 9.6 Plan and discover

| # | Screen | Route |
|---|---|---|
| 79 | Date ideas | `/together/ideas` — categories from brief |
| 80 | Idea detail | `/together/ideas/[id]` — save to bucket list, add to calendar |
| 81 | Bucket list | `/together/bucket` — sort, filter, progress |
| 82 | Bucket item | `/together/bucket/[id]` — completion → attach memory |
| 83 | New / edit bucket item | `/together/bucket/new` |
| 84 | Shared lists | `/together/lists` |
| 85 | List detail | `/together/lists/[id]` — realtime checkoff |
| 86 | Our places | `/together/places` — list + map |
| 87 | Place detail / new | `/together/places/[id]` |
| 88 | Shared music | `/together/music` |
| 89 | Add song | Sh — paste link, dedication |
| 90 | Milestones | `/together/milestones` — countdowns |
| 91 | Milestone detail / new | `/together/milestones/[id]` |
| 92 | Relationship timeline | `/together/timeline` — union of memories, milestones, completed bucket items |
| 93 | Anniversary experience | `/together/anniversary` — Plus; letters archive + recap + memory collection |
| 94 | Long-distance | `/together/distance` — both local times, countdown to next visit, virtual date ideas; visible only when mode enabled |

## 10. AI assistant

| # | Screen | Route | Notes |
|---|---|---|---|
| 95 | First-use disclosure | `/assistant/intro` | What it is, what it can see (nothing unless you choose), not a therapist |
| 96 | Assistant | `/assistant` | Chat; prompt starters; usage remaining (Plus) |
| 97 | Attach context | Sh | Explicit picker with preview of exactly what is sent |
| 98 | Assistant history | `/assistant/history` | Delete one / all |
| 99 | Crisis guidance | M | Shown when the conversation suggests distress; local helplines |
| 100 | Assistant off | state | When disabled in settings |

## 11. Profile

| # | Screen | Route |
|---|---|---|
| 101 | Profile | `/(tabs)/profile` |
| 102 | Edit my profile | `/profile/edit` |
| 103 | Partner profile | `/profile/partner` — what they have chosen to show |
| 104 | Relationship settings | `/profile/relationship` — dates, kind, long-distance mode, nickname |
| 105 | Leave this space | `/profile/leave` — consequences screen, then re-auth |
| 106 | Privacy | `/profile/privacy` — defaults for mood/diary, app lock, AI toggle, analytics |
| 107 | App lock setup | `/profile/privacy/lock` |
| 108 | Notification settings | `/profile/notifications` — by category, quiet hours |
| 109 | Subscription | `/profile/plus` — plan, status, restore, manage-in-store link |
| 110 | Klin Plus paywall | `/paywall` — clear free vs Plus; explicit purchase confirmation |
| 111 | Appearance | `/profile/appearance` — system / light / dark; Plus: themes |
| 112 | Help and support | `/profile/help` — FAQ, contact, ticket |
| 113 | New support ticket | `/profile/help/new` |
| 114 | Report a problem / content | Sh |
| 115 | Account | `/profile/account` — email, password, sessions, sign out everywhere |
| 116 | Export my data | `/profile/account/export` |
| 117 | Delete account | `/profile/account/delete` — consequences, re-auth, 14-day grace |
| 118 | Legal | `/profile/legal` — terms, privacy, licences, consent history |

## 12. System-level screens

| # | Screen | Notes |
|---|---|---|
| 119 | Splash | Wordmark; native splash configured for light and dark |
| 120 | App lock | Biometric prompt over blurred-free neutral surface |
| 121 | Force update | Minimum-version gate |
| 122 | Maintenance / outage | |
| 123 | Offline banner | Component, not a screen |
| 124 | Permission explainers | Camera, photos, microphone, notifications, location |
| 125 | Account suspended | Reason (generic), appeal / contact |

## 13. Edge states the app must handle

Mapped to the brief's "do not break when…" list.

| Situation | Behaviour |
|---|---|
| Missing profile photo | Initial on warm neutral circle; never an empty hole |
| No memories | "Nothing here yet. Save a moment together." with a single action |
| Couple just paired | Home variant 23; no empty dashboards, no zero-stat clutter |
| Partner hasn't joined | Home variant 24; solo-usable (diary, memories, letters drafts) |
| Message fails | Inline "Not sent. Tap to retry"; stays in outbox; survives app restart |
| Network drops | Banner; queued writes; queries retained from cache; auto-resume |
| Invitation expires | Screen 19, with "Ask for a new one" |
| Partner leaves | Read-only space, export, countdown (screen 25) |
| Subscription ends | Content stays; Plus-only creation locked; nothing deleted; storage over limit becomes read-only, not removed |
| Account suspended | Screen 125 |
| Partner deletes account | Shared content handled per decision D3; gentle notice, no raw error |

## 14. Count

125 numbered items across 11 groups. Screens that are shared variants (23–25) count once each because they are separately designed states.
