# Edge Functions

Edge Functions. All are Deno, both keep their logic in a `handler.ts` that the tests import directly, and `index.ts` only wires in the real clients.

| Function | Who calls it | What it does |
|---|---|---|
| `delete-account` | the app, with the person's own token | Calls `request_account_deletion` (re-authentication check, ends the space, disables devices, schedules the purge 14 days out), then signs the person out on every device. |
| `send-push` | the database (the moment something is queued) and the scheduler (every minute), with a shared secret | Sends the notifications waiting in `push_outbox` through Expo, queues calendar reminders that have come due, checks Expo's receipts, and switches off device tokens that Expo reports as gone. Returns counts only. |
| `call-token` | the app, with the person's own token | Signs the ticket that lets one of the two people on a call into that call's LiveKit room, only while the call is ringing or answered. Reads the call as the caller, so the database decides who may ask. Needs `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. |
| `revenuecat-webhook` | RevenueCat, with a shared secret in the Authorization header | Turns a subscription event (purchase, renewal, cancellation, refund, billing problem, expiry) into one call to `apply_subscription_event`. Events it does not use are answered with success so they are not resent; a database failure answers 500 so RevenueCat tries again. Needs `REVENUECAT_WEBHOOK_SECRET`. |
| `assistant` | the app, with the person's own token | One message in, one short reply out, for the private assistant. Checks the person is signed in, has switched the assistant on and is in a space; reads anything they attached as them (own diary entries, memories and letters only); takes one message from the plan's daily allowance (`ai_reserve`); answers a distress message with a fixed reply without calling OpenAI; otherwise calls OpenAI Chat Completions with `store: false`, stores the reply (`ai_complete`) or gives the message back (`ai_release`). Needs `OPENAI_API_KEY`, `OPENAI_MODEL`. |
| `purge-deleted` | the scheduler, with a shared secret | Removes accounts past their grace period and spaces past their read-only window: **files first, then the records**. Also expires old invitations and discards spaces nobody joined. Returns counts only. |

## Environment

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to every function. One more you set yourself:

```bash
supabase secrets set PURGE_SECRET="$(openssl rand -hex 32)"
```

With no `PURGE_SECRET` the purge refuses every request. It never runs open.

`send-push` has its own secret, the same way:

```bash
supabase secrets set PUSH_SECRET="$(openssl rand -hex 32)"
# optional, only if you turn on "enhanced push security" in the Expo dashboard:
supabase secrets set EXPO_ACCESS_TOKEN="<token from expo.dev>"
```

## Scheduling the purge (once per project)

Run in the SQL editor of the hosted project, after the function is deployed. Store the same secret in Vault first.

```sql
select vault.create_secret('<the PURGE_SECRET value>', 'purge_secret');

select cron.schedule('klin-purge-deleted', '30 2 * * *', $$
  select net.http_post(
    url     := 'https://<project-ref>.supabase.co/functions/v1/purge-deleted',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'purge_secret')),
    body    := '{}'::jsonb)
$$);

select cron.schedule('klin-purge-rate-limits', '*/30 * * * *', 'select private.purge_rate_limits()');
```

02:30 UTC is 03:30 in Abuja, when almost nobody is using the app.

## Setting up notifications (once per project)

1. Deploy the function: `supabase functions deploy send-push --no-verify-jwt` (it checks its own secret, and the database calls it without a user token).
2. Set `PUSH_SECRET` as above.
3. In the SQL editor, store the address and the same secret in Vault, then schedule the minute-by-minute run and the weekly clean-up. The two Vault names matter: the database reads `push_url` and `push_secret` to wake the sender the moment a message is sent. With either missing it does nothing and the schedule still sends everything within a minute.

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push', 'push_url');
select vault.create_secret('<the PUSH_SECRET value>', 'push_secret');

select cron.schedule('klin-send-push', '* * * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'push_url'),
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret')),
    body    := '{}'::jsonb)
$$);

select cron.schedule('klin-purge-push-outbox', '15 3 * * 0', 'select private.purge_push_outbox()');

-- Calls nobody settled (a phone that died mid-ring) become missed calls, and your partner is told.
select cron.schedule('klin-settle-calls', '* * * * *', 'select private.settle_calls()');

-- Anniversary reminders: each person gets one on the morning (08:00 their time) of the day you got together.
select cron.schedule('klin-anniversaries', '5 * * * *', 'select private.enqueue_anniversaries()');

-- Where we are: a position nobody has refreshed for 12 hours is deleted (it is already hidden from the partner the moment it is that old).
select cron.schedule('klin-purge-locations', '*/10 * * * *', 'select private.purge_stale_locations()');
```

What the sender does on each run, in order: queue reminders that are due (one per person, a fixed key per event, occurrence and lead time, so running twice never sends twice), take the next waiting notifications, send them to Expo in batches of 100, then ask Expo for receipts of notifications sent more than 15 minutes ago. A row that Expo cannot take is tried again on the next run, up to five times. A person with no working device left has their row closed, not retried.

Reminders are worked out here and not in SQL because they need repeats and time zones: a timed event fires at its start minus the lead time in the event's own zone, an all-day event at 09:00 in its zone, whole days before. A reminder whose moment came before the event was made or last changed is skipped.

## Running the checks

The reminder and sending logic have no Deno-only code in them, so they are also tested with the app's test runner (`pnpm --filter mobile test`, files `tests/reminders.test.ts` and `tests/push.test.ts`).

```bash
cd supabase/functions
deno check --config deno.json tests/purge_test.ts tests/push_test.ts delete-account/index.ts purge-deleted/index.ts send-push/index.ts call-token/index.ts revenuecat-webhook/index.ts
deno test  --config deno.json --allow-env tests/
```

The tests use in-memory fakes, so they need no database or network. They cover the order of operations (files, then attachment records, then the user), that a failed file removal keeps the account for tomorrow, the per-run limit, and that the purge secret is checked and nothing identifying is returned.

## Known limits

- Notifications are at-least-once. If Expo accepts part of a batch and the rest fails, the row is sent again, so a person with two phones can very rarely see one notification twice.
- A purge run handles up to 25 accounts and 25 spaces by default (`{"limit": n}` in the body, capped at 100) and reports how many are still due. A backlog clears over several days.
- If an account is removed, messages it sent stay for the partner until the space itself is purged, shown without a name. The attachment records pointing at the removed person's files are deleted with the files.


## Calls (LiveKit)

Calls use LiveKit for the audio and video. Nothing passes through Supabase except the ringing and the record that a call happened.

1. Create a project at livekit.io (LiveKit Cloud has a free tier) or run LiveKit yourself. Note its WebSocket address (`wss://<project>.livekit.cloud`) and make an API key and secret.
2. `supabase secrets set LIVEKIT_URL="wss://<project>.livekit.cloud" LIVEKIT_API_KEY="<key>" LIVEKIT_API_SECRET="<secret>"`
3. `supabase functions deploy call-token` (this one keeps JWT verification on: it needs the signed-in person).
4. Schedule `klin-settle-calls` (above).
5. Choose a LiveKit region close to your people. Media is end-to-end encrypted in transit (DTLS-SRTP) between each phone and LiveKit, not between the two phones: LiveKit's servers can in principle see it, which the privacy notice must say before launch.

The tests for the ticket and the function run with the app's tests (`apps/mobile/tests/callToken.test.ts`).


## Klin Plus (RevenueCat)

1. In App Store Connect and Google Play Console, make the subscription products (for example `klin_plus_monthly` and `klin_plus_yearly`) and set the prices there, per country. Nothing about price is stored in Klin.
2. In RevenueCat: make a project, add the iOS and Android apps, add the products, make an **entitlement named exactly `plus`** with those products attached, and an offering marked current containing them as packages.
3. Copy the two public SDK keys into `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
4. `supabase secrets set REVENUECAT_WEBHOOK_SECRET="$(openssl rand -hex 32)"`, then `supabase functions deploy revenuecat-webhook --no-verify-jwt` (it checks its own secret).
5. In RevenueCat, Integrations, Webhooks: add `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook` and set the Authorization header value to the same secret. Send a test event: the function answers success and ignores it.
6. The app tells RevenueCat each person's Klin user id when they sign in, which is how the webhook knows whose purchase it is. Anonymous ids are ignored.
7. Test with a sandbox tester (App Store) or a licence tester (Google Play) in a development build before any real money moves. Sandbox purchases are recorded as such.

Not handled yet, and to do before launch: a RevenueCat `TRANSFER` event (a store account moving between app users) is ignored, so a restore onto a different Klin account would need a manual look; and deleting a Klin account does not yet delete that person's RevenueCat customer record, which the deletion flow should do through RevenueCat's API.


## Assistant (OpenAI)

The assistant is private to each person and nothing goes to OpenAI unless the person typed it or attached it. The key and the call live only in this function.

1. Create an API key in the OpenAI dashboard for this project only, with a spend limit. Pick the model you want; it is configuration, not code.
2. `supabase secrets set OPENAI_API_KEY="<key>" OPENAI_MODEL="<model name>"`. With either missing, the function answers `assistant_not_set_up` (503) and calls nothing. Changing the model later is another `secrets set`, with no redeploy of the app.
3. `supabase functions deploy assistant` (no flag): **JWT verification stays on**, because the function needs the signed-in person. It also checks the token again itself (`auth.getUser`), so a leaked anon key alone gets nothing.
4. Nothing to schedule. The daily allowance comes from `plan_limits.ai_messages_per_day` (10 on Free, 100 on Plus) and resets on the person's own calendar day.
5. Requests go to `https://api.openai.com/v1/chat/completions` with `store: false`. 20 second timeout per attempt; a 5xx or timeout is tried once more, a 4xx never is. If the call fails the message is given back (`ai_release`), so a failure costs the person nothing.
6. Logs carry short codes only (never a message, an attachment or a reply). Keep it that way when editing, and do not turn on request logging for this function in any proxy in front of it.

The tests (`apps/mobile/tests/assistant.test.ts`) use a fake `fetch` and fake clients. Nothing in the repo has been run against the real OpenAI API: do one real call with a test account before launch.
