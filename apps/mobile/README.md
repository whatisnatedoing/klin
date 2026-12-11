# Klin mobile app

Expo SDK 58, Expo Router, TypeScript, React Native 0.88 (new architecture). iOS and Android only.

## What is in this version (Phase 3)

Sign up with email and a 6 digit code, sign in, reset a password, three step onboarding (name, an 18+ birthday check, terms and an optional analytics switch), inviting a partner with a code, joining with a code or a `klin://join/CODE` link, leaving a space, deleting and restoring an account. Home greets you, shows you and your partner, and counts the time since the day you got together (either of you can set that date). Profile lets you change your name and photo, set a private nickname for your partner, choose light, dark or match-phone, and manage privacy, sign out, leave the space or delete the account. Photos are shrunk to 512 px and re-saved as plain JPEG before upload, into a private folder only you and your partner can read. Chat (once you are paired) is live text messaging: instant display with retry, replies, six quick reactions, edit for 15 minutes, delete (removes the text for both of you), a quiet "Seen" under your last message and a typing hint. Messages are held in memory only and fetched again next time. Photos in chat, voice notes and push notifications are not built yet. Memories (once you are paired) is a private vault for the two of you: up to 10 photos per memory, a title, a few words, a date and a place, all optional apart from needing at least a photo or some text. Photos are shrunk to 1600 px with a 480 px thumbnail and re-saved as plain JPEG, which removes location and camera details, then kept in a private folder. Either of you can edit the words and date, heart a memory (hearts are per person, and the list can show only yours), and the person who kept a memory can delete it, which removes the photos for both. Calendar (once you are paired) has a month view with a dot on days that have something on, a "Coming up" list for the next three months, and Home shows the next event. An event is shared (both of you see it and can edit it) or private (only you can see it, and your partner cannot tell it exists). It can be all-day, span several days, or have a start and optional end time, and can repeat weekly, monthly or yearly (changes and deleting apply to every repeat). On a shared event your partner can answer going, maybe or can't go. Only the person who added an event can delete it or change who sees it. Times are kept as written plus the zone they were set in, so a birthday never moves a day when someone travels. Not built yet: changing or skipping a single repeat, and inviting anyone but your partner. Tabs: Home, Chat, Memories, Calendar and Profile.

**Notifications.** Profile → Notifications turns them on for this phone (the phone is asked for permission only then, never at launch; Home offers it once, politely) and chooses what to hear about: messages, reminders, calendar and memories. By default a notification says who it is from and what happened ("Ada sent you a message"), not what it says; "Show the words" adds the text. Events have a "Remind us" choice (timed events: at the time, 15 minutes, 1 hour, 1 day or 1 week before; all-day events: on the day, 1 or 2 days or 1 week before, at 9:00). A shared event reminds both of you, a private one only you. Tapping a notification opens the chat, event or memory. While the app is open a message does not pop up as a banner. Signing out removes this phone from the account.

**Daily question.** Home shows today's question on a dark card; tapping it opens the question screen. You write your answer; your partner's stays sealed ("Ada has answered. Yours unlocks theirs.") until you have sent yours. The database enforces that, not the app. Once both are in, the two answers sit side by side and, the first time, your partner's lifts out of its sealed note (skipped with reduced motion). After both have answered, neither can be changed; before that you can reword yours. Past questions lists everything you have both answered. The question is the same for both of you, and a couple does not get a repeat until the bank (86 questions for now) has run out. Your partner is notified when you answer, saying whose turn it is and never what was written.

**Mood.** Home has a short tile: how you are today, and what your partner shared. The check-in is eight named feelings drawn as soft lights (joyful, loved, calm, okay, tired, stressed, low, overwhelmed), an optional note of up to 500 characters, and a choice of who sees it: only you, the feeling, or the feeling and the note. Private is the default until you change your usual choice. You can reword today's check-in, and yesterday's, but not older ones. Your partner can never read your check-ins directly; the database gives them only the days you shared, and the note only if you shared that too. They are told that you shared, never what. History shows this week, thirty days of dots and a few plain sentences (days checked in, what came up most); a missed day stays empty and nothing is scored or streaked. Switch the notification off under Calendar, memories and more.

**Diary.** Home has a Diary tile that is only a door: it says when you last wrote and how many entries your partner has shared, and never shows any of the words, not even a title. The diary has two sides, Mine (everything you wrote) and Ours (everything shared by either of you), with entries grouped by month. An entry has an optional title, text up to 10,000 characters, a date you can set back as far as you like, and a choice of who reads it. Private is the default. You can share an entry later and take it back; taking it back removes the comments on it. A partner can read a shared entry and comment on it but cannot change or delete it. You can mark your own entries as favourites and filter to them, and search looks through what you can see. Your partner is told that you shared or that someone commented, never what it says. **No photos yet** (step 5.3b), and no draft is kept if you leave the writing page, so the app asks before you leave with unsaved words.

**Letters.** A letter has an optional subject, words up to 20,000 characters, and an optional occasion (just because, thank you, I'm sorry, anniversary, birthday). You save it as a draft, send it now, or seal it for a time: this evening, tomorrow morning, your next anniversary (from the date you set when you started the space), or any day and time within ten years. The other person cannot see a draft or a sealed letter, and is told nothing until it arrives; then they get one notification that says only that a letter arrived. Delivery is decided by the clock in the database, so a letter appears on time even if no job runs. Until it arrives you can edit it, move the day, take it back to a draft or delete it; after, it cannot be changed or recalled. A letter waiting to be opened shows no words at all, on the list or on Home: opening it is one slow moment, and still if the phone asks for reduced motion. Whether and when someone opened a letter is private to them. Sender and receiver can each archive their own copy. **No photos yet.**

**Plan together.** One door on Home opens a hub with five parts. *Date ideas* is a catalogue of 60 small ideas in ten kinds (at home, outdoors, on a budget, long distance, movie night, cooking, games, conversation, weekend, special occasion), filterable, with a long-distance switch and a "Surprise us" button that picks one you have not saved. From an idea you can save it to your bucket list or put it in the calendar (the title is filled in). *Bucket list* is a shared list, either of you can add, edit and tick off anything. Items have a name, an optional note, a kind (the ten plus travel and other) and an optional date, which reads "By Saturday 5 December" and, once passed, "Aimed for…", never "late". Progress is "3 of 8 done", with no percentage and no streak. "We did it" ticks an item and can link a memory you already saved, picked from a list. Only the person who added an item can delete it. Your partner gets one notification when you add something and one when you finish something, with no words in it. **No photos yet.**

Also behind the same door: **Lists** (a shared checklist, one per trip or errand, up to 30 lists and 300 items each). Either of you can add, reword, tick and clear items; a tick from your partner appears on your screen while the list is open, and the tick shows at once on yours. Several items can be added in one go, one per line. Each ticked item says who ticked it. Only the person who made a list can delete it. **Places** is somewhere to keep where you want to go and where you have been, with a kind (food, drinks, outdoors, trip, a place to stay, art and culture) and "We went" to move it across with the day. There is no map and no location is stored: "Open in Maps" gives the name and address to your maps app. **Songs** holds songs for each other: a name, an artist, an https link from any music app and a few words. Klin never looks the link up, so a music service learns nothing until someone taps it. Either of you can mark a song as "ours", and those sit first. Your partner gets one notification when you share a song, and it does not say which.

**Push needs a real build.** Expo Go cannot receive remote notifications and the iOS simulator has no push service, so the screen says so there instead of failing. To try it: an EAS development build on a real phone (`eas build --profile development-device`; the plain `development` profile builds for the simulator, which cannot receive push), with `EAS_PROJECT_ID` set, the Apple push key and the Firebase (FCM V1) key uploaded to EAS, and the backend steps in `supabase/functions/README.md`. The reminder and sending logic is covered by tests that run anywhere.

Not here yet: Sign in with Apple and Google (needs the provider credentials).

## Photos and videos in the chat

The camera button beside the message box sends a photo or a video (up to 50 MB; videos up to a minute). Take one or choose one from your library; the library needs no permission. Photos are shrunk to 1600 px and re-encoded, which also drops location and camera details; videos are sent as they are, with a still taken from the first frame. Both go to the private `chat-media` bucket in your own folder, with a small preview next to them, and the message and its file are stored in one step (`send_media_message`), so your partner never sees an empty message. Nothing disappears: they stay in the chat like any message until the person who sent one deletes it, which removes it for both of you and takes the files off storage. Tapping one opens it full screen. A failed send keeps the photo and can be tried again; a retry reuses the same file name, so it is never uploaded twice. Open one and tap the download button to **save it to your phone**. Klin asks only to add to your photos, never to read them.

## Search, unread and thank-yous

The magnifier in the chat header searches your own chat (a plain "contains", ignoring capitals; photos and videos are not searched). Tap a result to read the few lines around it. The Chat tab shows a small dot while your partner has messages you have not read; it counts in the database (`chat_unread`, up to 100) and updates live. The heart on Home opens **Say thank you**: a few words (up to 280 characters) sent into your chat as a message of its own kind that looks a little different and cannot be edited.

## Photos on diary entries and bucket items

Open a diary entry you wrote or a bucket item and add up to four photos from your library. Photos are shrunk to 1600 px and re-encoded (location and camera details dropped). Diary photos live in the private `diary-media` bucket in your own folder and your partner can see them only while the entry is shared; bucket photos live in `plan-media`, in your own folder in the space, and either of you can add one and you remove your own. Deleting an entry or item removes the files you own.

## Videos in memories

A memory can hold videos next to photos: up to a minute and 50 MB each, three per memory, ten items in all. The first frame is used as the still, and a video plays inside the memory when tapped. Files go to the private `memories` bucket in your own folder.

## Voice notes

In Chat, when the box is empty the send button becomes a microphone. Tap it to record (mono, speech quality, about 0.5 MB a minute), tap send to send or the bin to throw it away. A note is 1 second to 5 minutes and sends itself at 5:00. It plays from the bubble with a line that fills as it plays; only one plays at a time. Files go to the private `chat-media` bucket in your own folder as `.m4a`. The microphone is asked for the first time you record, and the app records only while the bar is open. Notes are not transcribed and nothing listens to them.

## Albums

Memories, then Albums. An album is a name for memories that belong together. It copies nothing and deletes nothing: taking a memory out of an album, or deleting the album, leaves the memories where they are. Either of you can make an album (twenty a space), rename it and change what is in it (two hundred memories each); only the one who made it can delete it. In the archive after a space ends, albums can be read and not changed.

## Looking back

Plan, then Looking back. Pick this month, last month, the past year, or (once a whole year has passed since you began) the twelve months before your last anniversary. The screen shows only counts of what you kept and did together: memories, photos and videos, things ticked off the bucket list, places you went, shared plans, milestones, and how many messages across how many days. It shows the memory with the most hearts, if any. It never reads what you wrote and does not say who wrote more. It is worked out when you open it and nothing is stored. Dates are counted in UTC, so a message sent just after midnight in Abuja can fall on the day before.

## Calls

In Chat, the phone button opens Voice call, Video call or Call history. Your partner's phone rings through a push notification, and when the app is open the call screen comes up on its own. One call at a time. The caller's phone stops ringing after about 40 seconds and it becomes a missed call; your partner is told. While a call is going you can mute, turn the camera off, switch camera and choose speaker or earpiece. If the other phone drops out for 25 seconds the call hangs up. Nothing is recorded or transcribed, and the history keeps only who called, when, and how it ended.

Calls use LiveKit (see `supabase/functions/README.md` for the account and secrets). They carry native audio and video code, so **they need a development build, not Expo Go**. In Expo Go the phone button says so and shows the history only. To make one:

    cd apps/mobile
    npx expo prebuild --clean
    npx expo run:ios            # or: npx expo run:android, or an EAS development build

(iOS needs the Xcode command line tools and CocoaPods for this; the Expo Go route used so far did not. An EAS cloud build avoids both: `eas build --profile development --platform ios`.)

**Not built yet:** native ringing, so the call arrives like a phone call (CallKit on iOS, a full-screen incoming-call screen on Android) with a ringtone on a locked screen. Today it arrives as a notification you tap. That is the next piece (6.1b).

## Anniversary

Plan together, then Our anniversary. It counts down to the day you got together (set in "Together since"), shows a card on Home in the week before and on the day, lists the memories you kept on that day in earlier years, and, with Plus, shows the year before in numbers. On the morning (08:00 in each person's own time zone) both of you get one reminder, under the Reminders switch. That reminder needs the `klin-anniversaries` job scheduled (`supabase/functions/README.md`). Only this date is pushed; other milestones are not.

## Klin Plus

Profile, then Klin Plus. One subscription covers both of you, whoever buys it. Free works fully; Plus raises three limits: memory storage (1 GB to 25 GB), albums (5 to 20) and how long a recap can be (about two months to a year). The numbers live in the `plan_limits` table, and the Plus screen reads them, so changing a limit changes the screen. Prices are never in the app: they come from the App Store or Google Play through RevenueCat, in the person's own currency. The store asks for confirmation before anything is charged, there is a Restore button, and subscriptions are changed or cancelled in the store account.

How access works: the store tells RevenueCat, RevenueCat calls the `revenuecat-webhook` function, and the function writes the subscription. The app never decides whether you have Plus. It asks the database (`my_plan`), so a bought or expired subscription shows up within seconds, whoever bought it. In Expo Go and without the store keys, the screen explains Plus and cannot sell it. To turn selling on: set `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`, make a development build, and follow `supabase/functions/README.md`.

## When a space ends

Both people can still read the chat and the memories for 30 days (the database allows reads and refuses writes). The app shows a quiet **archive**: Home explains what has happened and until when, Chat and Memories can be read with no composer and no add buttons, and "Start something new" leads back to inviting someone. Photos and videos in the chat can still be saved to the phone. After 30 days everything is removed.

## Milestones and the timeline

Behind Plan together there are two more doors. **Milestones** are dates that matter (anniversary, first date, birthday, wedding and so on) with the next one as a big countdown; the day you got together is shown as an anniversary without being saved twice. **Timeline** reads memories, milestones, things you ticked off together and shared past events into one story, a page at a time. Nothing private is in it. There are no reminders yet.

## Long distance

Either of you can switch **Long distance** on in Profile. Plan together then shows a **Long distance** door with both clocks (yours and your partner's, with the part of the day and whether it is already tomorrow or still yesterday there), how many hours ahead or behind they are, and a countdown to the **next visit**, which is an ordinary milestone of the kind "A visit". Date ideas that work apart are one tap away. Klin uses the time zone each phone reports, never a location, and while the mode is on it keeps your own zone current when you travel; it stops when the mode is off. Your partner's time zone is something they could already read from your profile row (the database allows it for the two of you); the switch only decides whether the app shows it.

## Little surprises

Plan together has a last door, **Little surprises**: a short note (up to 280 characters) that arrives for your partner at a time you choose (this evening, tomorrow morning, in a week, or a day you pick), or a reminder for yourself. Your partner cannot tell one is waiting; at the time it arrives they get a notification that says only "Left you a little surprise." You can take one back until it arrives. Notes cannot be edited, and a reminder is never visible to your partner. Up to 30 waiting at once. Notifications for a reminder to yourself show its words only if you have previews on.

## Streaks

Off until both of you turn them on (Profile, then Streaks). You choose what counts (the daily question, a mood check-in, a saved memory, a message), how many quiet days will not end the run, and you can pause for a week or two. A day counts if either of you did one of those things; Klin never shows who. A **photo or video** in the chat can count too. To make it work like Snapchat, switch on **Both of us** (a day counts only when each of you has done something), or tap **Like Snapchat** for the whole setup in one go: a photo or video from each of you, every day, no quiet days. With Both of us, you can see whether your partner has done today's and they can see yours (the screen says so), and mood is not available, because it is private. The chat header shows the run and whose turn it is. A missed day pauses the run and never takes your best away. When both are in, Home shows a small streak tile; otherwise Home says nothing about streaks and Klin sends no streak notifications.

## How the app looks

Light mode is white, with a hairline round each surface; dark mode is unchanged. The unit of the design is the **cell**: a surface with one chamfered corner, taken from the logo (`components/Cell`, small ones in `components/Pip`, progress in `components/CellMeter`). Titles are set large and tight in **Outfit** (`components/Display`); body text stays DM Sans. Everything is flat: no shadows, bevels or gloss. One loud wash cell per screen at most. The website and admin still use the brand tokens (DM Serif Display); only the app has moved to Outfit so far.

## Run it

```bash
pnpm install                        # at the repo root
cp apps/mobile/.env.example apps/mobile/.env   # then fill in the two Supabase values
cd apps/mobile
pnpm start                          # scan the QR code with Expo Go (iOS/Android) to try it fast
```

If Expo Go refuses to open it (an SDK mismatch, or a native module it lacks), make a development build instead: `eas build --profile development --platform ios` (or `pnpm ios` / `pnpm android` with Xcode / Android Studio installed). The app shows a plain "not connected" screen if the Supabase values are missing.

## Checks

```bash
pnpm typecheck        # TypeScript
pnpm test             # state machine and error copy
pnpm export:check     # bundles for iOS and Android; catches every missing import
```

## How it is put together

| Folder | What |
|---|---|
| `app/` | Expo Router screens. `(auth)`, `(onboarding)`, `(pairing)`, `(tabs)` are guarded groups: the root layout only mounts the group that matches where the person is. `app/index.tsx` is the front door that sends everyone to the right place. |
| `features/session` | The one place that works out where someone belongs (`state.ts`, pure and tested) and loads their profile and space. |
| `features/*` | API calls and copy for each flow. Screens call these, never `supabase` directly. |
| `components/` | The small UI kit: Text, Button, Field, Screen, Notice, KMark. Colours and type come from `@klin/config` (generated from the brand tokens), so nothing hard-codes a colour. |
| `lib/` | Supabase client with an encrypted session store, error copy, analytics, crash reporting, env. |

Shared with the rest of the monorepo: `@klin/validation` (the same rules the database enforces, so people see a clear message first), `@klin/types` (RPC results and error codes), `@klin/config` (design tokens).

## Privacy choices that live in this code

- The login session is encrypted; only the key sits in the keychain/keystore (`lib/secure-session.ts`). Backups are off on Android.
- Crash reports (Sentry) carry no user, no breadcrumbs from the network or console, no screenshots (`lib/observability.ts`). Off in development.
- Analytics (PostHog) never starts unless the person turns it on, uses a fixed list of events with fixed shapes and no free text, and records no screens automatically (`lib/analytics.ts`).
- The birthday is held in memory during onboarding and only ever sent to the database at the end. Under-18s get an explanation and an offer to delete their sign-up.
- Join codes arriving by link are kept in memory only.

## Before the first store build

- Confirm the bundle identifier and Android package (`KLIN_IOS_BUNDLE_ID`, `KLIN_ANDROID_PACKAGE`). The placeholders are `app.klin.mobile`, and they cannot be changed after release.
- Set `EXPO_PUBLIC_WEB_URL` once the website domain exists, so the Terms and Privacy links appear. The legal pages are still drafts for counsel to review, and `LEGAL_VERSION` in `lib/legal.ts` is marked `draft` until they are.
- Create the Sentry and PostHog projects (EU region) and add their keys as EAS secrets.
- `eas init` to get the project id.
