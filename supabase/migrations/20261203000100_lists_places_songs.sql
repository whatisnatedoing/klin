-- Plan together, part two: shared checklists (ticked off live by either of you), places to go and places been, and songs.
-- Everything here is shared planning. Either partner can add and tick; what a person wrote stays theirs to remove.

-- Shared lists ---------------------------------------------------------------------------------------------------------------------------------
create table public.shared_lists (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid references public.profiles (id) on delete set null,
  title           text not null check (char_length(btrim(title)) between 1 and 80),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, relationship_id)
);
create index shared_lists_rel_idx on public.shared_lists (relationship_id, created_at desc);
create index shared_lists_author_idx on public.shared_lists (author_id);

create table public.shared_list_items (
  id              uuid primary key default gen_random_uuid(),
  list_id         uuid not null,
  relationship_id uuid not null,
  author_id       uuid references public.profiles (id) on delete set null,
  body            text not null check (char_length(btrim(body)) between 1 and 200),
  checked_at      timestamptz,
  checked_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (list_id, relationship_id) references public.shared_lists (id, relationship_id) on delete cascade,
  check (checked_by is null or checked_at is not null)
);
create index shared_list_items_list_idx on public.shared_list_items (list_id, created_at);
create index shared_list_items_rel_idx on public.shared_list_items (relationship_id);
create index shared_list_items_author_idx on public.shared_list_items (author_id);
create index shared_list_items_checker_idx on public.shared_list_items (checked_by);

create trigger shared_lists_updated before update on public.shared_lists for each row execute function public.set_updated_at();
create trigger shared_lists_immutable before update on public.shared_lists for each row
  execute function public.forbid_column_change('id', 'relationship_id', '~author_id', 'created_at');
create trigger shared_list_items_updated before update on public.shared_list_items for each row execute function public.set_updated_at();
create trigger shared_list_items_immutable before update on public.shared_list_items for each row
  execute function public.forbid_column_change('id', 'list_id', 'relationship_id', '~author_id', 'created_at');

-- Who ticked an item is recorded by the database, never taken from the app, and is let go when it is unticked.
create function private.shared_list_items_checker() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.checked_at is null then
    new.checked_by := null;
  elsif old.checked_at is null then
    new.checked_by := (select auth.uid());
  else
    new.checked_at := old.checked_at; new.checked_by := old.checked_by;
  end if;
  return new;
end $$;
create trigger shared_list_items_checker before update of checked_at on public.shared_list_items for each row execute function private.shared_list_items_checker();
revoke all on function private.shared_list_items_checker() from public, anon, authenticated;

-- A sensible ceiling, so a runaway app cannot fill a space.
create function private.shared_lists_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'shared_lists' then
    if (select count(*) from public.shared_lists where relationship_id = new.relationship_id) >= 30 then raise exception 'limit_reached' using errcode = '23514'; end if;
  else
    if (select count(*) from public.shared_list_items where list_id = new.list_id) >= 300 then raise exception 'limit_reached' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger shared_lists_cap before insert on public.shared_lists for each row execute function private.shared_lists_limit();
create trigger shared_list_items_cap before insert on public.shared_list_items for each row execute function private.shared_lists_limit();
revoke all on function private.shared_lists_limit() from public, anon, authenticated;

alter table public.shared_lists enable row level security;
create policy lists_select on public.shared_lists for select to authenticated using (public.can_read_relationship(relationship_id));
create policy lists_insert on public.shared_lists for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy lists_update on public.shared_lists for update to authenticated using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
create policy lists_delete on public.shared_lists for delete to authenticated
  using (public.is_member(relationship_id) and (author_id is null or author_id = (select auth.uid())));
revoke all on public.shared_lists from anon, authenticated;
grant select on public.shared_lists to authenticated;
grant insert (relationship_id, author_id, title) on public.shared_lists to authenticated;
grant update (title) on public.shared_lists to authenticated;
grant delete on public.shared_lists to authenticated;
grant select, insert, update, delete on public.shared_lists to service_role;

alter table public.shared_list_items enable row level security;
create policy list_items_select on public.shared_list_items for select to authenticated using (public.can_read_relationship(relationship_id));
create policy list_items_insert on public.shared_list_items for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy list_items_update on public.shared_list_items for update to authenticated using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
-- Anyone in the space can clear an item: it is a checklist for the two of you.
create policy list_items_delete on public.shared_list_items for delete to authenticated using (public.is_member(relationship_id));
revoke all on public.shared_list_items from anon, authenticated;
grant select on public.shared_list_items to authenticated;
grant insert (list_id, relationship_id, author_id, body) on public.shared_list_items to authenticated;
grant update (body, checked_at) on public.shared_list_items to authenticated;
grant delete on public.shared_list_items to authenticated;
grant select, insert, update, delete on public.shared_list_items to service_role;

-- Places ------------------------------------------------------------------------------------------------------------------------------------------
create table public.places (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid references public.profiles (id) on delete set null,
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  address         text check (address is null or char_length(address) <= 200),
  note            text check (note is null or char_length(note) <= 1000),
  category        text not null default 'other' check (category in ('food', 'drinks', 'outdoors', 'trip', 'stay', 'culture', 'other')),
  status          text not null default 'want' check (status in ('want', 'been')),
  visited_on      date check (visited_on is null or visited_on between date '2000-01-01' and date '2199-12-31'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (visited_on is null or status = 'been')
);
create index places_rel_idx on public.places (relationship_id, created_at desc);
create index places_author_idx on public.places (author_id);

create trigger places_updated before update on public.places for each row execute function public.set_updated_at();
create trigger places_immutable before update on public.places for each row
  execute function public.forbid_column_change('id', 'relationship_id', '~author_id', 'created_at');

-- Moving a place back to "want to go" forgets the day you went.
create function private.places_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'want' then new.visited_on := null; end if;
  return new;
end $$;
create trigger places_status before update on public.places for each row execute function private.places_status();
revoke all on function private.places_status() from public, anon, authenticated;

alter table public.places enable row level security;
create policy places_select on public.places for select to authenticated using (public.can_read_relationship(relationship_id));
create policy places_insert on public.places for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy places_update on public.places for update to authenticated using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
create policy places_delete on public.places for delete to authenticated
  using (public.is_member(relationship_id) and (author_id is null or author_id = (select auth.uid())));
revoke all on public.places from anon, authenticated;
grant select on public.places to authenticated;
grant insert (relationship_id, author_id, name, address, note, category) on public.places to authenticated;
grant update (name, address, note, category, status, visited_on) on public.places to authenticated;
grant delete on public.places to authenticated;
grant select, insert, update, delete on public.places to service_role;

-- Songs -------------------------------------------------------------------------------------------------------------------------------------------
create table public.songs (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid references public.profiles (id) on delete set null,
  title           text not null check (char_length(btrim(title)) between 1 and 120),
  artist          text check (artist is null or char_length(artist) <= 120),
  link            text check (link is null or (char_length(link) <= 500 and link ~* '^https://[^[:space:]]+$')),
  note            text check (note is null or char_length(note) <= 500),
  ours            boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index songs_rel_idx on public.songs (relationship_id, created_at desc);
create index songs_author_idx on public.songs (author_id);

create trigger songs_updated before update on public.songs for each row execute function public.set_updated_at();
create trigger songs_immutable before update on public.songs for each row
  execute function public.forbid_column_change('id', 'relationship_id', '~author_id', 'created_at');

alter table public.songs enable row level security;
create policy songs_select on public.songs for select to authenticated using (public.can_read_relationship(relationship_id));
create policy songs_insert on public.songs for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
-- What someone wrote about a song is theirs to change. Either of you can still say "this is ours", through set_song_ours.
create policy songs_update on public.songs for update to authenticated
  using (public.is_member(relationship_id) and (author_id is null or author_id = (select auth.uid())))
  with check (public.is_member(relationship_id));
create policy songs_delete on public.songs for delete to authenticated
  using (public.is_member(relationship_id) and (author_id is null or author_id = (select auth.uid())));
revoke all on public.songs from anon, authenticated;
grant select on public.songs to authenticated;
grant insert (relationship_id, author_id, title, artist, link, note) on public.songs to authenticated;
grant update (title, artist, link, note) on public.songs to authenticated;
grant delete on public.songs to authenticated;
grant select, insert, update, delete on public.songs to service_role;

create function public.set_song_ours(p_song uuid, p_ours boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rel uuid;
begin
  select relationship_id into v_rel from public.songs where id = p_song;
  if v_rel is null or not public.is_member(v_rel) then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.songs set ours = coalesce(p_ours, false) where id = p_song;
end $$;
revoke all on function public.set_song_ours(uuid, boolean) from public, anon;
grant execute on function public.set_song_ours(uuid, boolean) to authenticated;

-- Telling your partner a song is waiting, never which one ------------------------------------------------------------------------------------
alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment', 'letter_delivered', 'bucket_new', 'bucket_done', 'song_new'));

create function private.push_on_song() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); v_to uuid;
begin
  if v_actor is null then return new; end if;
  v_to := private.partner_of(new.relationship_id, v_actor);
  if v_to is null then return new; end if;
  perform private.enqueue_push(v_to, 'song_new', private.name_for(v_to, v_actor, new.relationship_id), 'Shared a song with you.',
    jsonb_build_object('t', 'song', 'id', new.id), 'song:' || new.id::text);
  return new;
end $$;
create trigger push_on_song after insert on public.songs for each row execute function private.push_on_song();
revoke all on function private.push_on_song() from public, anon, authenticated;

-- Live: a tick from your partner appears without a refresh. Postgres Changes respect RLS.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.shared_lists, public.shared_list_items;
  end if;
end $$;
