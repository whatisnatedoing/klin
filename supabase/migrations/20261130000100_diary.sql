-- 0012 diary: a private diary and a shared one, in the same place.
--
-- Rules that matter (docs/KLIN-master-prompt.md 7.8, claims register row 2):
--  * An entry is private (only its author can ever see it) or shared (both partners can read it, only its author can change it).
--    Private is the default. Your partner cannot tell a private entry exists.
--  * The author can share a private entry and can take a shared one back. Taking it back removes the comments on it.
--  * Comments exist only on shared entries, from either partner. A comment's writer can delete it; so can the entry's author.
--  * "Deleted" means deleted: no soft-delete column, no trash. The row goes at once (and its comments with it).
--  * Entries are deleted with their author's account. A shared entry does not outlive the person who wrote it.
--  * Photos are not part of this migration. They need their own storage rules so a private photo is never reachable
--    by a partner, and they come next (step 5.3b).
--  * A notification tells your partner that you shared an entry, or commented, never what it says.

create table public.diary_entries (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  visibility      text not null default 'private' check (visibility in ('private', 'shared')),
  title           text check (title is null or char_length(btrim(title)) between 1 and 120),
  body            text not null check (char_length(btrim(body)) between 1 and 10000),
  entry_on        date not null,
  favourite       boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, relationship_id)
);
create index diary_entries_author_idx on public.diary_entries (author_id, entry_on desc);
create index diary_entries_shared_idx on public.diary_entries (relationship_id, entry_on desc) where visibility = 'shared';

create table public.diary_comments (
  id              uuid primary key default gen_random_uuid(),
  entry_id        uuid not null,
  relationship_id uuid not null,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at      timestamptz not null default now(),
  foreign key (entry_id, relationship_id) references public.diary_entries (id, relationship_id) on delete cascade
);
create index diary_comments_entry_idx on public.diary_comments (entry_id, created_at);
create index diary_comments_author_idx on public.diary_comments (author_id);

create trigger diary_entries_updated before update on public.diary_entries for each row execute function public.set_updated_at();
create trigger diary_entries_immutable before update on public.diary_entries for each row
  execute function public.forbid_column_change('id', 'relationship_id', 'author_id', 'created_at');
create trigger diary_comments_immutable before update on public.diary_comments for each row
  execute function public.forbid_column_change('id', 'entry_id', 'relationship_id', 'author_id', 'body', 'created_at');

-- An entry is dated by the person's own day. Not far in the future, not before the app existed.
create function private.diary_entries_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.entry_on > (now() at time zone 'utc')::date + 1 or new.entry_on < date '2000-01-01' then raise exception 'invalid_date' using errcode = '23514'; end if;
  return new;
end $$;
create trigger diary_entries_date before insert or update of entry_on on public.diary_entries for each row execute function private.diary_entries_date();
revoke all on function private.diary_entries_date() from public, anon, authenticated;

-- Taking an entry back to private removes what was said under it. A partner's comments were for a shared page.
create function private.diary_entries_unshare() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visibility = 'shared' and new.visibility = 'private' then delete from public.diary_comments where entry_id = old.id; end if;
  return new;
end $$;
create trigger diary_entries_unshare after update of visibility on public.diary_entries for each row execute function private.diary_entries_unshare();
revoke all on function private.diary_entries_unshare() from public, anon, authenticated;

alter table public.diary_entries enable row level security;
alter table public.diary_comments enable row level security;

create policy diary_entries_select on public.diary_entries for select to authenticated
  using (public.can_read_relationship(relationship_id) and (author_id = (select auth.uid()) or visibility = 'shared'));
create policy diary_entries_insert on public.diary_entries for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy diary_entries_update on public.diary_entries for update to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy diary_entries_delete on public.diary_entries for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id));

-- Comments are visible exactly when their (shared) entry is. The subquery runs under the entry's own policy.
create policy diary_comments_select on public.diary_comments for select to authenticated
  using (public.can_read_relationship(relationship_id)
    and exists (select 1 from public.diary_entries e where e.id = entry_id and e.visibility = 'shared'));
create policy diary_comments_insert on public.diary_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id)
    and exists (select 1 from public.diary_entries e where e.id = entry_id and e.visibility = 'shared'));
create policy diary_comments_delete on public.diary_comments for delete to authenticated
  using (public.is_member(relationship_id)
    and (author_id = (select auth.uid()) or exists (select 1 from public.diary_entries e where e.id = entry_id and e.author_id = (select auth.uid()))));

revoke all on public.diary_entries, public.diary_comments from anon, authenticated;
grant select on public.diary_entries, public.diary_comments to authenticated;
grant insert (relationship_id, author_id, visibility, title, body, entry_on, favourite) on public.diary_entries to authenticated;
grant update (visibility, title, body, entry_on, favourite) on public.diary_entries to authenticated;
grant delete on public.diary_entries, public.diary_comments to authenticated;
grant insert (entry_id, relationship_id, author_id, body) on public.diary_comments to authenticated;
grant select, insert, update, delete on public.diary_entries, public.diary_comments to service_role;

-- Search ---------------------------------------------------------------------------------------------------------------------
-- Entries you can see that contain the words, anywhere in the title or text, ignoring case. Runs with the caller's rights, so it can
-- only ever find what a plain select could. A few hundred entries is small enough that a scan is the honest, simple answer.
create function public.search_diary(p_relationship uuid, p_query text)
returns table (id uuid, title text, body text, entry_on date, visibility text, favourite boolean, author_id uuid)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.title, e.body, e.entry_on, e.visibility, e.favourite, e.author_id
    from public.diary_entries e
   where e.relationship_id = p_relationship
     and char_length(btrim(p_query)) >= 2
     and (strpos(lower(e.body), lower(btrim(p_query))) > 0 or strpos(lower(coalesce(e.title, '')), lower(btrim(p_query))) > 0)
   order by e.entry_on desc, e.created_at desc
   limit 60
$$;
revoke all on function public.search_diary(uuid, text) from public, anon;
grant execute on function public.search_diary(uuid, text) to authenticated;

-- Telling your partner, never what ------------------------------------------------------------------------------------------------
alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment'));

create function private.push_on_diary() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  if new.visibility <> 'shared' or (tg_op = 'UPDATE' and old.visibility = 'shared') then return new; end if;
  v_to := private.partner_of(new.relationship_id, new.author_id);
  if v_to is null then return new; end if;
  perform private.enqueue_push(v_to, 'diary_shared', private.name_for(v_to, new.author_id, new.relationship_id), 'Shared a diary entry with you.',
    jsonb_build_object('t', 'diary', 'id', new.id), 'diary:' || new.id::text);
  return new;
end $$;
create trigger push_on_diary after insert or update of visibility on public.diary_entries for each row execute function private.push_on_diary();
revoke all on function private.push_on_diary() from public, anon, authenticated;

create function private.push_on_diary_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  select e.author_id into v_to from public.diary_entries e where e.id = new.entry_id;
  if v_to is null or v_to = new.author_id then return new; end if;        -- you are not told about your own replies
  perform private.enqueue_push(v_to, 'diary_comment', private.name_for(v_to, new.author_id, new.relationship_id), 'Commented on your diary entry.',
    jsonb_build_object('t', 'diary', 'id', new.entry_id));
  return new;
end $$;
create trigger push_on_diary_comment after insert on public.diary_comments for each row execute function private.push_on_diary_comment();
revoke all on function private.push_on_diary_comment() from public, anon, authenticated;
