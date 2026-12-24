# Setup checklist: everything that is yours to do

The build is finished. What follows needs your accounts, your money or your phone, so it cannot be done from the code. Work down in order; each part says how you know it worked. The detail for each lives in the files named in brackets.

## A. Get the code and database in sync (10 minutes)

1. From the repo root (not from inside `apps/mobile`), unzip every delivered zip in the order they were sent, then `pnpm install`.
2. `npx supabase@latest db push --remote --include-all`. Never run `migration repair` or `db pull`.
3. Commit and push. Vercel redeploys the website.
4. Done when: the push ends without errors and `npx supabase@latest migration list` shows local and remote matching.

## B. Scheduled jobs (5 minutes) [supabase/functions/README.md]

Run the `cron.schedule` lines in the SQL editor. The ones that need no secret:

```sql
select cron.schedule('klin-settle-calls', '* * * * *', 'select private.settle_calls()');
select cron.schedule('klin-anniversaries', '5 * * * *', 'select private.enqueue_anniversaries()');
select cron.schedule('klin-purge-locations', '*/10 * * * *', 'select private.purge_stale_locations()');
select cron.schedule('klin-purge-reports', '30 3 * * *', 'select private.purge_old_reports()');
select cron.schedule('klin-purge-rate-limits', '*/30 * * * *', 'select private.purge_rate_limits()');
select cron.schedule('klin-purge-push-outbox', '15 3 * * 0', 'select private.purge_push_outbox()');
```

`klin-purge-deleted` and `klin-send-push` need their functions deployed and a secret first (parts D and E). Done when: `select jobname from cron.job;` lists them all.

## C. Admin site (30 minutes) [docs/deployment/admin-app.md, admin-first-super-admin.md]

1. Supabase, Authentication, Multi-factor: turn on TOTP.
2. Create your own Klin account and confirm its email.
3. Run the two SQL blocks in `admin-first-super-admin.md` with your email.
4. Vercel: add a second project from the same repo, Root Directory `apps/admin`. Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (secret, server only), optional `NEXT_PUBLIC_ADMIN_URL`.
5. Open the admin address, sign in, scan the QR code on the second-factor page, enter the six digits.
6. Done when: the Overview page opens. Then add a second super admin so one lost phone cannot lock you out.

## D. Edge functions and push [supabase/functions/README.md]

1. Deploy: `npx supabase@latest functions deploy <name> --project-ref oimaqxstmpjpgtdntckc` for `delete-account`, `call-token`, `purge-deleted`. Add `--no-verify-jwt` for `send-push` and `revenuecat-webhook`.
2. Set secrets: `PURGE_SECRET`, `PUSH_SECRET` (commands in the README), then store them in Vault and schedule `klin-purge-deleted` and `klin-send-push` as shown there.
3. `eas init` in `apps/mobile`, and put the id in `EAS_PROJECT_ID`.
4. Done when: two phones on a dev build get a push for a chat message.

## E. Calls (LiveKit)

1. Create a LiveKit Cloud project. Set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` as function secrets and `EXPO_PUBLIC_LIVEKIT_URL` in the app.
2. Done when: a call rings, connects and ends on two real phones. Calls need a dev build, not Expo Go.

## F. Payments (RevenueCat)

1. Apple Developer account (about US$99 a year) and Google Play (about US$25 once).
2. Create the monthly and yearly products in both stores, then in RevenueCat. Put your real prices in; the website shows `[YOUR PRICE]` until you do.
3. Set `REVENUECAT_WEBHOOK_SECRET`, point RevenueCat's webhook at the `revenuecat-webhook` function with the same value as the Authorization header, and put the two public SDK keys in the app's `.env`.
4. Done when: a sandbox purchase on one phone shows Plus on the other.

## G. Sign-in providers and email

1. Google and Apple sign-in in Supabase Authentication, with the client ids in the app's `.env`.
2. Production email: a sender such as Resend or Postmark on your domain, entered under Supabase SMTP settings. Supabase's built-in sender is for testing only.

## H. Production project

Create a second Supabase project in an EU region for production (decision D4), push the migrations to it, and repeat parts B to G against it. Keep `klin-dev` for testing. Vercel Production variables point at the production project; Preview can keep pointing at dev.

## I. Website

1. Vercel variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`.
2. Replace every phone picture on the site with a real screenshot from your own build. The build refuses to go live while design previews remain.
3. Have a lawyer read the privacy policy and terms, including the lines on location, shared playlists and reporting (notes in `docs/*-privacy-notes.md`). Then set `NEXT_PUBLIC_LEGAL_REVIEWED`.

## J. Test on real phones before any store submission

A development build on two phones (not Expo Go) covers: sign-up and pairing, chat and photos, a call, memories, calendar and reminders, location sharing on and off, a playlist with the Spotify player, reporting a message, Plus purchase and restore, leaving the space, deleting the account. Android needs `GOOGLE_MAPS_ANDROID_API_KEY` as an EAS secret for the map.

Run `supabase test db` against a real stack and the Deno function tests (`deno test` in `supabase/functions`) once. An outside security review before launch is worth the money for an app holding people's private lives.

## K. Store listings

Apple privacy labels and Google's data-safety form (the data inventory is in `docs/`), age rating 18+, screenshots, support and privacy addresses.

## Not built, on purpose

The full-screen native call screen (CallKit and Android full-screen intent) is planned for 1.1. Reports do not attach voice-note audio yet.
