# Database tests

pgTAP tests for everything in `migrations/`. Each file builds the same small world (two couples, a stranger, and two unfinished accounts) with the real functions, then tries to do things it should and should not be allowed to. Every file runs inside a transaction that rolls back.

| File | Covers |
|---|---|
| `00000-helpers.sql` | the `tests.*` helpers (acting as a person, as an anonymous visitor, as the server) |
| `01-structure.sql` | every table has RLS and a policy; anonymous visitors hold no privileges; job and trigger functions are not callable by clients; the `private` schema is unreachable; every security-definer function pins its search path; buckets are private |
| `02-identity.sql` | sign-up trigger, onboarding and the 18+ rule, devices, consents, what a partner can and cannot read |
| `03-invitations.sql` | creating, previewing, accepting and revoking invitations; expiry; lockout after wrong codes; rate limits |
| `04-spaces.sql` | the space lifecycle: leaving, the 30-day read-only window, purging, abandoned spaces |
| `05-chat.sql` | isolation, spoofing, retries, edits, deletes, attachments, reactions, read state, ended spaces |
| `06-storage-realtime.sql` | bucket settings, who can read and write each path, and who can join a space's live channel |
| `07-account-lifecycle.sql` | deletion with re-authentication, the grace period, restoring, the purge lists, what a purge removes |
| `36-reports.sql` | creating a report with its evidence, what the reporter and the reported person can see, retention |
| `37-admin.sql` | the admin dashboard layer: every admin function against every role (allow/deny matrix), aal1 and non-admin and anonymous callers refused, audit rows in the same transaction and append-only even for the server key, last super_admin protection, reports as evidence only, no admin reach into private tables, account disabling |

## Run them

**Without Docker** (what runs in CI here and in the sandbox). Needs `psql`, a PostgreSQL 15+ server where your user is a superuser, and the `pgtap` extension installed on it:

```bash
supabase/tests/run-local.sh
```

It creates a throwaway database, loads `support/supabase_shim.sql` (a minimal stand-in for Supabase's `auth`, `storage` and `realtime` schemas and roles), applies every migration, runs every file and drops the database.

**Against the real stack** (authoritative, needs Docker):

```bash
supabase start
supabase test db
```

The shim is only as good as its fidelity. Anything involving storage or realtime internals should be re-run against `supabase test db` before launch.

## Writing a test

- Use `tests.try_as(person, sql)` to run a statement as a person and get back `'ok'` or the error text. A refused statement never aborts the file.
- Use `tests.count_as(person, sql)` to count what a person can see. RLS hides rows rather than erroring, so a count is how you test reads.
- To act as an admin, use `tests.as_aal(person, 'aal2')` (a token that completed a second factor) or `'aal1'` (password only). `as_user` sets no `aal` claim, which the admin functions treat as not having done MFA. Admin accounts are rows in `admin_users`; insert them as the test owner.
- Use `tests.sudo(sql)` only to set up a state a client could not reach (backdating a row). Never use it on the thing under test.
- Keep `plan(n)` equal to the number of assertions. A bare `select tests.try_as(...)` is setup, not an assertion.
