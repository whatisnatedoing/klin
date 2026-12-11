-- 0011 mood: one quick check-in a day, private by default, shared only when the person says so.
--
-- Rules that matter (docs/KLIN-master-prompt.md 7.7, claims register row 2):
--  * One check-in per person per day: a named feeling (not a score, and nothing here is a diagnosis) and an optional note.
--  * Private is the default. Your partner can never select from this table. What they may see of yours comes through
--    `partner_moods`, which returns only the days you chose to share, and the note only on days you also chose to share the note.
--  * Sharing is a choice you make each time, with a default you set (`user_preferences.mood_share`). Nothing is shared by accident.
--  * You can reword today's check-in (and yesterday's, for people on the other side of the world). Older ones are fixed, so history is true.
--  * A check-in is deleted with the account. It never goes into a notification: your partner is told that you shared, not what.

alter table public.user_preferences
  add column mood_share text not null default 'private' check (mood_share in ('private', 'mood', 'mood_and_note'));
grant update (mood_share) on public.user_preferences to authenticated;

create table public.mood_entries (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  entry_on        date not null,
  mood_key        text not null check (mood_key in ('joyful', 'loved', 'calm', 'okay', 'tired', 'stressed', 'low', 'overwhelmed')),
  note            text check (note is null or char_length(btrim(note)) between 1 and 500),
  share_mood      boolean not null default false,
  share_note      boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, entry_on),
  check (not share_note or share_mood),
  check (not share_note or note is not null)
);
create index mood_entries_rel_idx on public.mood_entries (relationship_id, entry_on desc);

create trigger mood_entries_updated before update on public.mood_entries for each row execute function public.set_updated_at();
create trigger mood_entries_immutable before update on public.mood_entries for each row
  execute function public.forbid_column_change('id', 'relationship_id', 'user_id', 'entry_on', 'created_at');

-- A check-in is for today (or yesterday, for the other side of the date line). Older ones cannot be made up or rewritten.
create function private.mood_entries_window() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_day date := case when tg_op = 'INSERT' then new.entry_on else old.entry_on end;
begin
  if v_day not between v_today - 1 and v_today + 1 then raise exception 'mood_locked' using errcode = '23514'; end if;
  return new;
end $$;
create trigger mood_entries_window before insert or update on public.mood_entries for each row execute function private.mood_entries_window();
revoke all on function private.mood_entries_window() from public, anon, authenticated;

alter table public.mood_entries enable row level security;
-- Only ever your own. There is no policy for a partner, on purpose.
create policy mood_entries_select on public.mood_entries for select to authenticated
  using (user_id = (select auth.uid()) and public.can_read_relationship(relationship_id));
create policy mood_entries_insert on public.mood_entries for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy mood_entries_update on public.mood_entries for update to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy mood_entries_delete on public.mood_entries for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id));

revoke all on public.mood_entries from anon, authenticated;
grant select on public.mood_entries to authenticated;
grant insert (relationship_id, user_id, entry_on, mood_key, note, share_mood, share_note) on public.mood_entries to authenticated;
grant update (mood_key, note, share_mood, share_note) on public.mood_entries to authenticated;
grant delete on public.mood_entries to authenticated;
grant select, insert, update, delete on public.mood_entries to service_role;

-- What your partner chose to show you -------------------------------------------------------------------------------------------
-- Their shared days, newest first. The note is there only if they shared it too. Never your own rows, never private days.
create function public.partner_moods(p_relationship uuid, p_from date default null)
returns table (entry_on date, mood_key text, note text)
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.can_read_relationship(p_relationship) then raise exception 'not_a_member' using errcode = '42501'; end if;
  return query
    select m.entry_on, m.mood_key, case when m.share_note then m.note else null end
      from public.mood_entries m
     where m.relationship_id = p_relationship and m.user_id <> v_uid and m.share_mood
       and m.entry_on >= coalesce(p_from, (now() at time zone 'utc')::date - 120)
     order by m.entry_on desc
     limit 130;
end $$;
revoke all on function public.partner_moods(uuid, date) from public, anon;
grant execute on function public.partner_moods(uuid, date) to authenticated;

-- Telling your partner that you shared, never what ---------------------------------------------------------------------------------
alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared'));

create function private.push_on_mood() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  if not new.share_mood or (tg_op = 'UPDATE' and old.share_mood) then return new; end if;
  v_to := private.partner_of(new.relationship_id, new.user_id);
  if v_to is null then return new; end if;
  perform private.enqueue_push(v_to, 'mood_shared', private.name_for(v_to, new.user_id, new.relationship_id), 'Shared how they are feeling today.',
    jsonb_build_object('t', 'mood'), 'mood:' || new.user_id::text || ':' || new.entry_on::text);
  return new;
end $$;
create trigger push_on_mood after insert or update of share_mood on public.mood_entries for each row execute function private.push_on_mood();
revoke all on function private.push_on_mood() from public, anon, authenticated;
