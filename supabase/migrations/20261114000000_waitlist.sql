-- Website waitlist. Written to by the website's /api/waitlist route with the service role key only.
-- RLS is on and there are deliberately no policies, so the anon and authenticated roles can neither read nor write it.
create table if not exists public.waitlist_signups (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email) and char_length(email) <= 254),
  source     text not null default 'website',
  created_at timestamptz not null default now()
);

alter table public.waitlist_signups enable row level security;
revoke all on public.waitlist_signups from anon, authenticated;

comment on table public.waitlist_signups is
  'Emails of people who asked to hear when Klin opens. Delete rows once the launch email has gone out, or on request.';
