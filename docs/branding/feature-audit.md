# Feature audit: what the website says, against what the app does

Written at the end of Phase 5 (7 December 2026). "Built" means the screens and the database rules exist and their tests pass; **none of it has yet been run on a real phone**, so nothing here is "Verified" in the claims-register sense. The website's rule is that it describes only what ships: every row marked *Not built* or *Partly* has to be built, or removed from the site, before launch.

## Talk

| Site says | State | Notes |
|---|---|---|
| Private chat: messages, replies, reactions, edits, read receipts | Built | Edits within the window; seen marks |
| Chat: photos and video | Built | Phase 5.6c. Up to 50 MB, video up to a minute, save to phone |
| Chat: voice notes | Built | Phase 5.10. Up to five minutes, recorded in the app, played from the bubble; not transcribed. Needs a microphone permission, which only a real build shows |
| Chat: search | Built | Phase 5.9. A plain "contains" over your own text messages and thank-yous; tap a result to read the lines around it. Photos, videos are not searched |
| Chat: unread dot on the tab | Built | Phase 5.9. A dot, not a number; counts up to 100 |
| Calls, with a call history | Partly built | Phase 6.1a. Voice and video, ringing by push and in the app, history. Needs a development build and a LiveKit account. Native phone-style ringing on a locked screen is 6.1b |
| Little appreciations | Built | Phase 5.9. A thank-you of up to 280 characters from a heart on Home; it lands in the chat as a message of its own and cannot be edited |

## Keep

| Site says | State | Notes |
|---|---|---|
| Memory vault: photos with captions, dates, places | Built | Photos only |
| Memory vault: videos | Built | Phase 5.9. Up to a minute and 50 MB each, three per memory (ten items in all); plays inside the memory |
| Memory vault: albums | Built | Phase 5.11. A name and a set of memories; nothing is copied. Twenty a space, two hundred memories each. Not grouped by year automatically |
| Recaps, monthly and on your anniversary | Built | Phase 5.12. Counts only, for this month, last month, the past year, or the year before your last anniversary. No written summary, no "highlights reel" |
| Anniversary experiences | Built | Phase 6.3. A morning reminder on the together-since date (in each person's own time zone), a card on Home the week before, "On this day" memories from earlier years, and with Plus the year before in numbers. Only the together-since date is pushed; other milestones are not. Needs the `klin-anniversaries` job scheduled |
| Timeline | Built | Memories, milestones, finished bucket items, shared past events |
| Our places | Built | |

## Plan

| Site says | State | Notes |
|---|---|---|
| Shared calendar, with reminders | Built | |
| Milestones, countdowns to the next visit | Built | A visit is a kind of milestone |
| Shared lists | Built | |
| Bucket list: target dates | Built | |
| Bucket list: photos | Built | Phase 5.9. Up to four per item; either of you can add, you remove your own. Memory attach is also built |

## Write

| Site says | State | Notes |
|---|---|---|
| Love letters: write now, schedule, archive | Built | |
| Letters: **photos** | Not built | |
| Personal diary: text | Built | |
| Personal diary: photos | Built | Phase 5.9. Up to four per entry, added by the author after the entry is saved; visible to your partner only while the entry is shared |
| Shared diary, with replies | Built | |
| Little surprises | Built | Phase 5.7 |

## Reflect

| Site says | State | Notes |
|---|---|---|
| Daily question | Built | Reveal after you both answer |
| Mood check-ins | Built | Notes private unless shared |
| Streaks, off by default | Built | Both must opt in; either-of-us or both-of-us |
| **The assistant** | Backend built and tested; no screen yet | Database, Edge Function and the app's data layer are done and unit-tested (not run against real OpenAI). Needs the chat screen, consent and delete controls, and the secrets. Say "coming" on the site until the screen ships |

## Discover

| Site says | State | Notes |
|---|---|---|
| Date ideas | Built | |
| Shared music | Built | Links, not playback |
| Shared playlists (Songs) | Built | No Spotify, Apple Music or YouTube Music login anywhere (Spotify's API is capped at five users in Development Mode, so it cannot be used for a public launch). One partner pastes a link; Klin stores the link and an optional name (up to 60 characters), up to ten per space, and both see it. Spotify links can be played in the app through Spotify's embedded player, which is a third party and is only contacted after the person taps "Load the Spotify player". Every link has Open in Spotify / Apple Music / YouTube Music. Plays whatever the person's Spotify allows (often a preview); not listening together, not synced. Not run on a device; the WebView lock-down and Spotify's embed behaviour inside it need a device check |
| Long-distance mode | Built | Phase 5.8 |
| Where we are (live location on a map) | Built | Off until both agree; each person controls only their own switch; latest position only, hidden after 12 hours; foreground only. Needs a development or store build with a Google Maps key on Android (Expo Go works). Not run on a device |

## Plans and money

| Site says | State | Notes |
|---|---|---|
| Free vs Plus rows; Plus covers both of you | Built | Phase 6.2. Free is storage 1 GB, 5 albums, recaps up to about 2 months; Plus is 25 GB, 20 albums, recaps up to a year. Everything else works on Free. **The site's feature matrix must match these exact numbers.** Buying needs RevenueCat and store products, not set up yet |
| Anniversary experiences (Plus) | Not built | Depends on the Plus design |

## Also not built, not on the site

In-app reporting of a photo or video, photos on letters, adding photos while first writing a diary entry (they are added from the saved entry), and the real screenshots for the site (every phone image on the site is a design preview; the build refuses to go live while any is).

## To decide

Each *Not built* row is either built before launch or taken off the site. Suggested split, by size of work and by how much it changes the product:

- **Built in 5.9 (the small group):** chat search, photos on diary entries and bucket items, memory videos, read-only mode for ended spaces, an unread dot, little appreciations.
- **Built in 6.2:** Plus and the paywall (limits, subscriptions, webhook, screen).
- **Build with Phase 6:** the assistant's screens (backend built), anniversary experiences.
- **Built in 5.10 and 5.11:** voice notes, albums.
- **Built in 5.12:** recaps (counts, not a written story).
