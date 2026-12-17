# Klin — Integrations, Credentials and Operating Costs (Phase 1)

Vendor prices were read from the vendors' own pages on **13 Nov 2026**. Prices change, so confirm each one before committing budget. Items I could not verify are marked **⚠ unverified**.

## 1. Integration register

| Service | Purpose | Where it runs | Credentials needed | Secret? | Status in Phase 1 |
|---|---|---|---|---|---|
| **Supabase** | Auth, Postgres, Realtime, Storage, Edge Functions, cron | Cloud (pick EU region) | Project URL, anon key (public), service-role key, DB password | Service-role: **secret** | Needs two projects: `klin-staging`, `klin-prod` |
| **Expo EAS** | Builds, submit, OTA updates | Cloud | Expo account + access token (CI) | Token: secret | Free plan fine until launch |
| **Expo Push** | Push delivery | Cloud | FCM server credentials (Android), APNs key (iOS) uploaded to EAS | Keys: secret | Needs Apple + Firebase accounts |
| **LiveKit Cloud** | Audio/video calls | Cloud | API key + secret, WebSocket URL | Key/secret: **secret** (in Edge Functions only) | Needs account; native call UI needs Apple VoIP/PushKit setup |
| **OpenAI API** | AI assistant | Cloud | API key | **secret** (Edge Functions only) | Needs billing enabled; model name in env var. A **processor** of what people type or attach to the assistant (see `docs/assistant-privacy-notes.md`); requests sent with `store: false` |
| **RevenueCat** | Subscriptions and entitlements | Cloud | Project, public SDK keys (iOS/Android), webhook secret, secret API key | SDK keys public; webhook + API key secret | Needs App Store Connect + Play Console products first |
| **Sentry** | Errors | Cloud | DSNs (public), auth token for source maps | Token: secret | Free for dev |
| **PostHog** | Product analytics | Cloud (EU host) | Project key (public) | Public | Free tier covers launch |
| **Vercel** | Website + admin hosting | Cloud | Team, project links, env vars | n/a | Pro plan once public (Hobby is non-commercial only) |
| **Apple Maps / Google Maps** | Map picture in "Where we are" | Device (Apple Maps on iPhone, no key; Google Maps SDK on Android) | `GOOGLE_MAPS_ANDROID_API_KEY` (Maps SDK for Android only, restricted to package and signing certificate) | Restricted key; ships in the manifest | Optional: without it Android shows the distance in words only. Both providers receive the map area on screen, so list them as processors |
| **Spotify embedded player** (open.spotify.com/embed) | Plays a Spotify link inside Klin | Device (a WebView on the phone, loaded only after the person taps "Load the Spotify player") | None. No API, no app registration, no login. Spotify's Web API is not used because Development Mode is capped at five users | n/a | Nothing to set up. Third party: Spotify sees the phone's IP address and may set cookies once the player loads. Apple Music and YouTube Music links are only stored and opened in their own app or site |
| **Google Sign-In** | Auth | Google Cloud | OAuth client IDs: Web, iOS, Android | Client secret (web): secret | Needs Google Cloud project + consent screen |
| **Sign in with Apple** | Auth | Apple | Services ID, key (`.p8`), team ID | Key: secret | Needs paid Apple Developer account |
| **Transactional email (SMTP)** | Verification and reset emails | Provider of choice (e.g. Resend, Postmark) | SMTP creds, verified sending domain (SPF/DKIM/DMARC) | secret | **Required for production**: Supabase's default sender is not for production use |
| **Domain + DNS** | Website, admin, deep links, email | Registrar | n/a | n/a | Needed before store listings (support URL, privacy URL, Universal Links) |
| **Apple Developer Program** | iOS distribution, Sign in with Apple, push, IAP | Apple | Membership | n/a | See §4 |
| **Google Play Console** | Android distribution, IAP | Google | Account | n/a | See §4 |

Rules for all of them (from the brief): integrations are called only through backend functions or official client SDKs holding **public** keys; nothing secret ships in a client; any integration that isn't live is documented as inactive, never faked.

## 2. Environment variables

`.env.example` at the repo root carries the same list.

| Variable | Used by | Public? | Notes |
|---|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | mobile | yes | |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | mobile | yes | RLS is the protection, so treat it as public |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `_ANDROID_KEY` | mobile | yes | RevenueCat public SDK keys |
| `EXPO_PUBLIC_POSTHOG_KEY` / `_HOST` | mobile, web | yes | |
| `EXPO_PUBLIC_SENTRY_DSN` | mobile | yes | |
| `GOOGLE_MAPS_ANDROID_API_KEY` | mobile build (EAS secret) | restricted | Android map in "Where we are"; not `EXPO_PUBLIC`; the app only learns whether it was set |
| `EAS_PROJECT_ID` | mobile build | yes for push | The Expo project id from `eas init`; without it the app cannot register for push |
| `PUSH_SECRET` | Edge Functions secret, and Vault `push_secret` | yes for push | Shared secret between the database, the scheduler and `send-push` |
| `EXPO_ACCESS_TOKEN` | Edge Functions secret | no | Only if Expo's enhanced push security is turned on |
| `EXPO_PUBLIC_LIVEKIT_URL` | mobile | yes | WebSocket URL only |
| `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID` | mobile | yes | |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web, admin | yes | |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SITE_URL` | web, admin | yes | |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions, **admin server only** | **secret** | Never in a browser bundle |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Edge Functions | **secret** | |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Edge Functions | **secret** / config | Model is config, not code |
| `REVENUECAT_WEBHOOK_SECRET`, `REVENUECAT_API_KEY` | Edge Functions | **secret** | |
| `EXPO_ACCESS_TOKEN` | Edge Functions (push), CI | **secret** | |
| `SENTRY_AUTH_TOKEN` | CI | **secret** | Source-map upload |
| `SMTP_*` | Supabase Auth config | **secret** | |
| `TURNSTILE_SECRET_KEY` | web functions | **secret** | Form bot protection |

## 3. What activating each integration involves (for the build phases)

| Integration | Steps you will need to do (I build the code; accounts and credentials are yours) |
|---|---|
| Supabase | Create staging + prod projects in the chosen region; give me the staging URL/keys when we reach Phase 3. Enable PITR on prod before launch |
| Apple / Google sign-in | Apple Developer account → Services ID + key. Google Cloud project → three OAuth client IDs. Add redirect URLs in Supabase Auth |
| Email | Pick a provider, verify the sending domain, add SMTP to Supabase Auth |
| Push | Firebase project (FCM) + APNs key uploaded via `eas credentials` |
| LiveKit | Create project; add key/secret to Edge Function secrets. Native incoming-call UI needs an Apple VoIP certificate/PushKit entitlement |
| RevenueCat | Create products in App Store Connect and Play Console first; map to an entitlement `plus`; point webhook to the Edge Function |
| OpenAI | Billing on; choose a production model (see note below) |
| Store listings | Domain, privacy and support URLs live; Universal Links files served |

## 4. Fixed and per-account costs (verified)

| Item | Cost | Source / note |
|---|---|---|
| Apple Developer Program | US$99 per year | Organisation enrolment also needs a D-U-N-S number and can take time; ⚠ confirm current requirements |
| Google Play Console | US$25 once | ⚠ Confirm current closed-testing requirements for newly created personal accounts before planning launch dates |
| Apple commission | 15% under the Small Business Program (≤ US$1M prior-year proceeds) | ⚠ Standard rate and subscription tiers not re-verified |
| Google Play commission | 15% on subscriptions | As reported on 2026-08-16 by a third-party article; confirm on Google's page |
| Domain | ⚠ unverified, typically low tens of US$ per year | Depends on TLD and availability |

## 5. Service plans and usage rates (verified unless marked)

| Service | Plan used | Price | What it includes / usage rates |
|---|---|---|---|
| Supabase | Free (dev) → **Pro** | $0 → **$25/mo** | Pro: 100k MAU, 8 GB DB, 250 GB egress, 250 GB cached egress, 100 GB storage, $10 compute credit. Overage: MAU $0.00325, DB $0.125/GB, storage $0.0213/GB, egress $0.09/GB, cached $0.03/GB |
| Supabase add-ons | PITR | **from $100/mo** (7-day retention) | Compute: Micro $10, Small $15, Medium $60, Large $110, XL $210 |
| LiveKit Cloud | Build → **Ship** → Scale | $0 → **from $50/mo** → from $500/mo | Build: 5,000 participant-min, 50 GB. Ship: 150,000 min, 250 GB, overage $0.0005/min and $0.12/GB. Scale: 1.5M min, 3 TB, $0.0004/min and $0.10/GB |
| Expo EAS | Free → Starter | $0 → **$19/mo + usage** | Free: 15 Android + 15 iOS builds, low priority. Starter: $45 build credit, high priority. Per build over credit: Android $1–2, iOS $2–4 |
| Sentry | Developer → **Team** | $0 → **$29/mo** ($26 annual) | Developer: 5k errors. Team: 50k errors; per-event overage ⚠ not on page |
| PostHog | Free → usage | $0 for first 1M events/mo | Then $0.00005/event (1–2M), $0.0000343 (2–15M), $0.0000295 (15–50M) and lower tiers |
| Vercel | **Pro** | **$20/mo per developer seat** + $20 usage credit | Hobby is personal/non-commercial only, so Pro is needed for a commercial product |
| OpenAI | Pay-as-you-go | See note | Reference: `gpt-5-mini` $0.25 / $2.00 per 1M input/output tokens, **but the vendor page marks it deprecated** |
| RevenueCat | Usage | **$0 until $2,500 monthly tracked revenue, then 1%** | ⚠ From a 2023 post (updated 2024); the current pricing page did not load, so verify |
| Expo Push | | Free | Delivery through Expo's service |
| Email provider | | ⚠ unverified | Low volume is typically cheap or free; verify chosen provider |

**OpenAI as a processor.** The `assistant` Edge Function sends OpenAI the person's typed message, up to three items they attached, and up to the last twelve turns of that chat, through Chat Completions with `store: false`, a 400-token reply cap and a 20 second timeout (one retry on 5xx or timeout, none on 4xx). No name, email, user id or partner detail is sent. `store: false` stops OpenAI keeping the request as a stored completion; it does **not** by itself promise zero retention, and OpenAI may hold API requests for a short period for abuse monitoring under its own terms. Before launch: read OpenAI's current API data-usage and retention terms, sign its data processing addendum, decide on the region setting if one is offered, and set a monthly spend limit on the key. Do not state a retention period or "never leaves your phone"-style claims until that is done. Secrets: `OPENAI_API_KEY`, `OPENAI_MODEL` (`supabase secrets set`, see `supabase/functions/README.md`).

**OpenAI note.** The page I read says `gpt-5-mini` is deprecated and recommends a newer model whose price I haven't checked. The production model is therefore **not chosen yet** (it is a config value). The cost model below uses the `gpt-5-mini` rate as a reference and a 5× safety margin.

## 6. Operating cost model

Method: a small script (`docs/deployment/cost-model.py`) applies the vendor rates above to three user volumes. **These are estimates built on assumptions I made, not measurements.** The point is to show where the money goes and what to control.

### Assumptions

| Assumption | Value |
|---|---|
| Users per couple | 2 |
| Average stored media per couple | 2 GB |
| Monthly media egress per couple | 2 GB, half served from cache |
| Couples who call in a month | 30% |
| Calls per calling couple per month | 8.7 (about two a week), 15 min each, half video |
| Downstream data per call | 200 MB video / 20 MB audio (both participants) |
| Users of the AI assistant | 15%, 30 messages a month each |
| AI cost per message | ≈ $0.0013 (2,000 in + 400 out tokens at reference rate) |
| Analytics events | 300 per user per month |
| Compute | Micro at launch, Medium at 5,000 couples, Large plus headroom at 50,000 (**my guess**, to be sized from real load) |
| PITR | On from launch |

### Result (US$ per month)

| | **Launch** 500 couples | **Early growth** 5,000 couples | **Scale** 50,000 couples |
|---|---:|---:|---:|
| Supabase (incl. PITR, compute, storage, egress) | 174 | 956 | 8,423 |
| LiveKit | 50 | 313 | 2,602 |
| OpenAI (reference rate) | 6 | 58 | 585 |
| PostHog | 0 | 84 | 938 |
| Sentry (Team, base only) | 29 | 29 | 29 |
| Vercel Pro (1 seat) | 20 | 20 | 20 |
| Expo EAS | 0 | 19 | 19 |
| **Total** | **≈ 280** | **≈ 1,480** | **≈ 12,600** |
| Total with AI at 5× margin | ≈ 300 | ≈ 1,710 | ≈ 15,000 |

Not included: email provider, domain, payment-processor and store commissions, tax, legal, design/photography, customer support, and the cost of people.

### What this says

1. **Media is the cost.** At 5,000 couples, storage and egress overage is about $780 of the $956 Supabase line; at 50,000 it is about $8,100. Voice and video calls are the second biggest cost and grow linearly with usage.
2. **Free tiers are only the launch story.** Costs rise roughly in line with users from here, as the brief warned.
3. **Break-even is demanding.** With an illustrative Plus price of **$4.99/month** (a placeholder, since pricing is configurable) and 15% store commission plus 1% RevenueCat, break-even needs roughly 66 paying couples at launch scale (13% of couples), about 350 at 5,000 couples (7%), and about 3,000 at 50,000 (6%). That is a high bar for a freemium app. The model shows where cost needs to be controlled; it is not a revenue forecast.

### Cost levers, in order of impact

| Lever | Effect | Where it lands |
|---|---|---|
| Compress on-device, generate thumbnails on upload, serve thumbnails in lists | Cuts egress the most | Phase 4 (already in spec) |
| Free-plan caps: storage per couple, video length and size | Bounds the long tail | `plan_limits` (configurable, no release needed) |
| Put media access behind one `media` service interface so storage can move to a zero-egress object store later | Largest structural saving if egress dominates | Decide at the Phase 4 review; I have **not** verified any alternative provider's pricing |
| Limit free video call minutes or make long video calls Plus | Bounds LiveKit | Product decision |
| Event allow-list and sampling in PostHog | Keeps analytics near free | Phase 3 |
| Cap AI usage per plan and pick the production model on cost/quality | Keeps AI small | Phase 6 |

A sensitivity check: halving average storage and egress (1 GB and 1 GB per couple) takes the early-growth total from about $1,480 to about $1,070.

## 7. Open items before launch

| Item | Owner |
|---|---|
| Trademark/domain clearance for "Klin" | You, with counsel |
| Verify RevenueCat current pricing; choose email provider | Me / you |
| Choose OpenAI production model and re-run the AI line | Me, Phase 6 |
| Confirm Apple organisation enrolment path (D-U-N-S) and Google Play new-account testing rules | You |
| Data-protection review of privacy policy, DPIA, processor agreements, regulator registration | You, with counsel |
