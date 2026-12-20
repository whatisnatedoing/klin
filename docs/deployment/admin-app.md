# Admin dashboard (apps/admin)

A separate Next.js app, deployed on its own domain (for example `admin.<your domain>`). It is for the people who run Klin. It does not show anyone's messages, diary, letters, memories or mood: admins see account facts, subscription state, the waitlist and the evidence a reporter chose to send with a report.

## Vercel

1. New project from the same GitHub repo. **Root Directory: `apps/admin`**. The framework is detected as Next.js; `apps/admin/vercel.json` already sets the install and build commands for the pnpm monorepo (install from the repo root with `--frozen-lockfile`).
2. Environment variables (Production and Preview):

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The anon (public) key. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only.** Used in one place: signing report evidence for 60 seconds after the access has been written to the audit log. Never prefix it with `NEXT_PUBLIC_`. |

3. Attach a separate domain, and keep it off the marketing site's domain. The app sends `noindex`, a strict content security policy and no analytics.

## Supabase

- Authentication → Multi-factor: turn on **TOTP**. Every admin must enrol an authenticator app at first sign-in; every admin action requires an MFA-verified session (the database refuses anything else).
- Create the first super_admin by following `docs/deployment/admin-first-super-admin.md`. Further admins are added from **Admins** inside the dashboard by a super_admin.
- Keep admin accounts separate from personal Klin accounts.

## Roles

| Role | Can do |
|---|---|
| super_admin | Everything below, plus Admins and the Audit log |
| moderator | Review and resolve reports |
| support | Read reports, look up an account, disable or re-enable an account, read subscriptions and the waitlist |
| content_editor | Edit the curated daily questions and date ideas |
| finance_readonly | Read subscriptions |

Every change an admin makes is written to the audit log in the same database transaction, and the log cannot be edited or deleted.

## Not verified

The dashboard has been type-checked, unit-tested and built. It has not been run against a real Supabase project or in a browser past the sign-in page.
