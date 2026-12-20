# Creating the first super_admin

Nobody can make the first admin from inside the app: `admin_grant_role` needs an existing super_admin, and `admin_users` is closed to every API role. The first one is created once, by hand, in the SQL editor (or `psql`) as the project owner. After that, super_admins manage everyone else with `admin_grant_role` and `admin_revoke_role`.

## 1. The person signs up first

They need an ordinary Klin account (or a plain Supabase Auth user) with a confirmed email. Use a personal account with a strong, unique password; do not reuse the one used inside the Klin app if you also use Klin as a couple. The function below fails if the email has no account.

## 2. Run this once

Replace the email. Run it as the database owner (`postgres`); it does nothing for anyone else.

```sql
with u as (select id from auth.users where lower(email) = lower('you@example.com'))
insert into public.admin_users (user_id, role, created_by)
select id, 'super_admin', id from u
on conflict (user_id) do update set role = 'super_admin', disabled_at = null
returning user_id, role;   -- must return exactly one row; zero rows means no such account
```

Record the bootstrap in the log too, so the history starts with it (the table is append-only, so this cannot be undone or edited):

```sql
insert into public.admin_audit_logs (actor_id, action, target_kind, target_id, after_meta)
select id, 'admin.bootstrap', 'admin', id, jsonb_build_object('role', 'super_admin', 'by', 'sql editor')
from auth.users where lower(email) = lower('you@example.com');
```

## 3. Enrol a second factor before first use

Every admin function refuses a token that is not `aal2` (error `mfa_required`), including for a super_admin. So the account must have a verified TOTP factor and sign in with it:

1. In the Supabase dashboard, Authentication, enable multi-factor authentication (TOTP). Keep it enabled; the admin app depends on it.
2. In the admin app: sign in with email and password, call `supabase.auth.mfa.enroll({ factorType: 'totp' })`, scan the QR code in an authenticator app, then `mfa.challenge` and `mfa.verify` with the six-digit code. The session upgrades to `aal2`; the token's `aal` claim reads `aal2`.
3. On every later sign-in the app must run `mfa.challenge` and `mfa.verify` again; a password-only session stays `aal1` and gets `mfa_required` from every admin function.
4. Check with `select public.admin_me()` as that session: it returns your role. `not_authorized` means no enabled `admin_users` row; `mfa_required` means the session is still `aal1`.

Save the authenticator's recovery method (a second device, or the codes your authenticator offers). Losing the factor locks you out; recovery is `delete from auth.mfa_factors where user_id = ...` as the database owner, then enrol again.

## 4. Afterwards

- Add a second super_admin as soon as possible (`admin_grant_role`). The last working super_admin cannot be revoked or demoted, and a banned account does not count as working.
- Give each person the weakest role that does their job: moderator for reports, support for users and the waitlist, content_editor for questions and date ideas, finance_readonly for subscriptions.
- Keep the JWT expiry short (Authentication, Sessions). Disabling an account stops sign-in and refresh at once, but an access token already issued works until it expires; admin functions also check the ban themselves, so a disabled admin is refused immediately.
