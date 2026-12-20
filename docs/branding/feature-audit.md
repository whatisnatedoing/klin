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
| Anniversary reminder and "On this day" | Built | Phase 6.3. The site no longer lists "Anniversary experiences" as a Plus feature (removed December 2026): all of this works on Free, and Plus changes only the recap length. A morning reminder on the together-since date (in each person's own time zone), a card on Home the week before, "On this day" memories from earlier years, and with Plus the year before in numbers. Only the together-since date is pushed; other milestones are not. Needs the `klin-anniversaries` job scheduled |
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
| Letters: photos | Built | December 2026. Up to four per letter, added by the author in the write screen (a new letter's photos go up right after its first save; a sealed letter can be edited until it arrives). The recipient sees them only once the letter has arrived and they have opened it; the author always sees them; none can be added or removed after arrival. Deleting a letter removes its files. If an upload fails the letter stays saved and the screen offers a retry rather than sending it without them. Migration `20261222000100_letter_photos.sql` (pgTAP `35-letter-photos.sql`). Not run on a device |
| Personal diary: text | Built | |
| Personal diary: photos | Built | Phase 5.9. Up to four per entry; visible to your partner only while the entry is shared. Since December 2026 they can also be picked on the write screen of a new entry and go up right after the first save; if an upload fails the entry is still saved, with a message and a retry. Not run on a device |
| Shared diary, with replies | Built | |
| Little surprises | Built | Phase 5.7 |

## Reflect

| Site says | State | Notes |
|---|---|---|
| Daily question | Built | Reveal after you both answer |
| Mood check-ins | Built | Notes private unless shared |
| Streaks, off by default | Built | Both must opt in; either-of-us or both-of-us |
| ~~The assistant~~ | Removed (December 2026) | Dropped to save running costs. Taken off the site; no screens, function or tables remain (the unused `ai` consent kind and `plan_limits.ai_messages_per_day` column are left in the database) |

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
| Free vs Plus rows; Plus covers both of you | Built | Phase 6.2. Free is storage 1 GB, 5 albums, recaps up to about 2 months; Plus is 25 GB, 20 albums, recaps up to a year. Everything else works on Free. **The site's feature matrix and Plus FAQ now show exactly these numbers and promise nothing else.** Buying needs RevenueCat and store products, not set up yet |
| Anniversary experiences (Plus) | Removed from the site | Never a Plus feature. Plus is exactly 25 GB of memory storage (Free 1 GB), 20 albums (Free 5) and recaps up to a year (Free about two months); the matrix and the FAQ now say only that. The old rows for advanced reminders, premium activities, an extended diary and custom themes were removed for the same reason: none exists |

## Safety

| Site says | State | Notes |
|---|---|---|
| Report something your partner sent or wrote (not yet on the site; see `docs/reporting-privacy-notes.md` for what the policy must say) | Built | December 2026. From a message, memory, shared diary entry, delivered letter, or a photo or video, with a reason and an optional note. The app shows exactly what will be sent (a text excerpt and up to four media references); your partner is never told. Migration `20261222000200_reports.sql` (pgTAP `36-reports.sql`); the moderator side is in the admin app and is not part of this audit. Not run on a device |

## Not on the site yet

The real screenshots for the site (every phone image on the site is a design preview; the build refuses to go live while any is).

## To decide

Each *Not built* row is either built before launch or taken off the site. Suggested split, by size of work and by how much it changes the product:

- **Built in 5.9 (the small group):** chat search, photos on diary entries and bucket items, memory videos, read-only mode for ended spaces, an unread dot, little appreciations.
- **Built in 6.2:** Plus and the paywall (limits, subscriptions, webhook, screen).
- **Phase 6:** the anniversary reminder was built; "anniversary experiences" as a Plus feature was dropped from the site. (The assistant's screens were dropped in December 2026.)
- **Built in 5.10 and 5.11:** voice notes, albums.
- **Built in 5.12:** recaps (counts, not a written story).
