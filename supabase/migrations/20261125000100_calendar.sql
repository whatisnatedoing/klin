-- 0008 calendar: the shared calendar, private events, and answers to "can you make it?".
--
-- Rules that matter (docs/database/schema.md §2.5, docs/architecture/00-technical-specification.md §5.9):
--  * An event is shared (both partners see it, either can edit it) or private (only its author sees it; the partner
--    cannot tell it exists). Only the author can delete an event or change who can see it. Only the author can move
--    a private event back to shared; a partner can never turn a shared event private.
--  * When is stored the way people think of it: a local date, an optional local time, and the time zone it was set in.
--    No instant is stored, so a birthday never drifts a day when someone travels. Anything that needs an instant later
--    (reminders) works it out from these with the zone.
--  * Repeats are deliberately simple: weekly, monthly or yearly. They apply to the whole series; there are no
--    single-occurrence exceptions yet. Only single-day events repeat. Multi-day events must be all-day.
--  * Answers (going / maybe / can't) exist only on shared events and only from the person answering for themselves.
--    Making an event private clears them.
--  * When an author's account is purged their private events go with them; shared events stay for their partner.

create table public.calendar_events (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid references public.profiles (id) on delete set null,
  visibility      text not null default 'shared' check (visibility in ('shared', 'private')),
  kind            text not null default 'other' check (kind in ('date_night', 'travel', 'birthday', 'anniversary', 'personal', 'other')),
  title           text not null check (char_length(btrim(title)) between 1 and 120),
  description     text check (description is null or char_length(description) <= 2000),
  location        text check (location is null or char_length(btrim(location)) between 1 and 120),
  all_day         boolean not null default true,
  starts_on       date not null check (starts_on between date '1900-01-01' and date '2199-12-31'),
  ends_on         date not null,
  start_time      time,
  end_time        time,
  timezone        text not null default 'UTC',
  recurrence      text check (recurrence in ('weekly', 'monthly', 'yearly')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, relationship_id),
  check (ends_on >= starts_on and ends_on <= starts_on + 90),
  check (
    (all_day and start_time is null and end_time is null)
    or (not all_day and start_time is not null and ends_on = starts_on and (end_time is null or end_time >= start_time))
  ),
  check (recurrence is null or ends_on = starts_on)
);
create index calendar_events_when_idx on public.calendar_events (relationship_id, starts_on);
create index calendar_events_repeating_idx on public.calendar_events (relationship_id) where recurrence is not null;
create index calendar_events_author_idx on public.calendar_events (author_id);

create table public.event_responses (
  event_id        uuid not null,
  relationship_id uuid not null,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  status          text not null check (status in ('going', 'maybe', 'declined')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (event_id, user_id),
  foreign key (event_id, relationship_id) references public.calendar_events (id, relationship_id) on delete cascade
);
create index event_responses_user_idx on public.event_responses (user_id);

-- Triggers ----------------------------------------------------------------------------------------------------------

create function private.calendar_events_check_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then raise exception 'invalid_timezone'; end if;
  return new;
end $$;
create trigger calendar_events_check_zone before insert or update of timezone on public.calendar_events
  for each row execute function private.calendar_events_check_zone();

create trigger calendar_events_updated before update on public.calendar_events for each row execute function public.set_updated_at();
create trigger calendar_events_immutable before update on public.calendar_events for each row
  execute function public.forbid_column_change('id', 'relationship_id', '~author_id', 'created_at');
create trigger event_responses_updated before update on public.event_responses for each row execute function public.set_updated_at();
create trigger event_responses_immutable before update on public.event_responses for each row
  execute function public.forbid_column_change('event_id', 'relationship_id', 'user_id', 'created_at');

-- Making an event private forgets any answers to it. Runs with the owner's rights because the author cannot delete
-- their partner's answers directly.
create function private.calendar_events_forget_answers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.event_responses where event_id = new.id;
  return new;
end $$;
create trigger calendar_events_forget_answers after update of visibility on public.calendar_events
  for each row when (new.visibility = 'private' and old.visibility <> 'private') execute function private.calendar_events_forget_answers();

-- When an account is purged, their private events go with it instead of lingering with no owner.
create function private.profiles_purge_private_events() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.calendar_events where author_id = old.id and visibility = 'private';
  return old;
end $$;
create trigger profiles_purge_private_events before delete on public.profiles
  for each row execute function private.profiles_purge_private_events();

revoke all on function private.calendar_events_check_zone(), private.calendar_events_forget_answers(), private.profiles_purge_private_events()
  from public, anon, authenticated;

-- Row level security ------------------------------------------------------------------------------------------------

alter table public.calendar_events enable row level security;
alter table public.event_responses enable row level security;

-- Private means private: the partner's queries simply do not return these rows.
create policy calendar_events_select on public.calendar_events for select to authenticated
  using (public.can_read_relationship(relationship_id) and (visibility = 'shared' or author_id = (select auth.uid())));
create policy calendar_events_insert on public.calendar_events for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
-- Either partner may edit a shared event. The check means a partner cannot make someone else's shared event private.
create policy calendar_events_update on public.calendar_events for update to authenticated
  using (public.is_member(relationship_id) and (visibility = 'shared' or author_id = (select auth.uid())))
  with check (public.is_member(relationship_id) and (visibility = 'shared' or author_id = (select auth.uid())));
-- Only the author deletes. A shared event whose author's account is gone can be deleted by either partner.
create policy calendar_events_delete on public.calendar_events for delete to authenticated
  using (public.is_member(relationship_id)
         and (author_id = (select auth.uid()) or (author_id is null and visibility = 'shared')));

-- Answers are visible wherever the event is (the event's own policy applies inside these checks).
create policy event_responses_select on public.event_responses for select to authenticated
  using (public.can_read_relationship(relationship_id)
         and exists (select 1 from public.calendar_events e where e.id = event_id));
create policy event_responses_insert on public.event_responses for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id)
              and exists (select 1 from public.calendar_events e
                           where e.id = event_id and e.visibility = 'shared' and e.author_id is distinct from (select auth.uid())));
create policy event_responses_update on public.event_responses for update to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy event_responses_delete on public.event_responses for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id));

revoke all on public.calendar_events, public.event_responses from anon, authenticated;
grant select on public.calendar_events, public.event_responses to authenticated;
grant insert (id, relationship_id, author_id, visibility, kind, title, description, location, all_day, starts_on, ends_on,
              start_time, end_time, timezone, recurrence) on public.calendar_events to authenticated;
grant update (visibility, kind, title, description, location, all_day, starts_on, ends_on, start_time, end_time, timezone, recurrence)
  on public.calendar_events to authenticated;
grant delete on public.calendar_events to authenticated;
grant insert (event_id, relationship_id, user_id, status) on public.event_responses to authenticated;
grant update (status) on public.event_responses to authenticated;
grant delete on public.event_responses to authenticated;

-- Live updates: an event from your partner, or their answer, appears without a refresh. Postgres Changes respect RLS.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.calendar_events, public.event_responses;
  end if;
end $$;
