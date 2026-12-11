-- 0007 memories: the shared vault of moments, with photos.
--
-- Rules that matter (docs/database/schema.md §2.3, §4):
--  * Either partner can read and edit the words of a memory; only the person who made it can delete it or change its
--    photos, because the files live in their own storage folder and only they may remove them.
--  * Deleting is deleting: the row, its photo records and its favourites go at once. The app removes the files first.
--  * Each row carries its relationship_id, tied to the parent by a composite foreign key, so policies need no joins and
--    a record can never point at one couple's memory while claiming another couple's id.
--  * A memory is created in one step by create_memory(), so it can never exist half-built (a memory with some of its
--    photos missing). The function runs with the caller's own permissions: every row it writes passes the same policies.
--  * When the author's account is purged the memory stays for their partner, no longer attributed to anyone.
-- Albums, comments, search and recaps arrive with their own screens later.

create table public.memories (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid references public.profiles (id) on delete set null,
  title           text check (title is null or char_length(btrim(title)) between 1 and 120),
  caption         text check (caption is null or char_length(caption) <= 4000),
  happened_on     date not null default current_date,
  place_name      text check (place_name is null or char_length(btrim(place_name)) between 1 and 120),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, relationship_id)
);
create index memories_timeline_idx on public.memories (relationship_id, happened_on desc, created_at desc);
create index memories_author_idx on public.memories (author_id);

create table public.memory_media (
  id              uuid primary key default gen_random_uuid(),
  memory_id       uuid not null,
  relationship_id uuid not null,
  position        smallint not null check (position between 0 and 9),        -- at most ten per memory
  storage_path    text not null,
  thumb_path      text,
  kind            text not null default 'image' check (kind in ('image', 'video')),
  mime_type       text not null check (mime_type ~ '^(image|video)/[a-z0-9.+-]+$'),
  size_bytes      integer not null check (size_bytes between 1 and 104857600),
  width           integer check (width > 0),
  height          integer check (height > 0),
  duration_ms     integer check (duration_ms >= 0),
  created_at      timestamptz not null default now(),
  foreign key (memory_id, relationship_id) references public.memories (id, relationship_id) on delete cascade,
  unique (memory_id, position),
  -- Files live under {relationship_id}/{uploader_id}/..., so a path can only point into this couple's own folder.
  check (storage_path like relationship_id::text || '/%/%'),
  check (thumb_path is null or thumb_path like relationship_id::text || '/%/%')
);
create index memory_media_memory_idx on public.memory_media (memory_id, position);

create table public.memory_favourites (
  memory_id       uuid not null,
  relationship_id uuid not null,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (memory_id, user_id),
  foreign key (memory_id, relationship_id) references public.memories (id, relationship_id) on delete cascade
);
create index memory_favourites_user_idx on public.memory_favourites (user_id);

-- Triggers ----------------------------------------------------------------------------------------------------------

-- A memory can be dated today or any day in the past. One day of slack covers time zones ahead of the server's.
create function private.memories_check_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.happened_on > current_date + 1 then raise exception 'invalid_date'; end if;
  return new;
end $$;
create trigger memories_check_date before insert or update of happened_on on public.memories
  for each row execute function private.memories_check_date();

create trigger memories_updated before update on public.memories for each row execute function public.set_updated_at();
create trigger memories_immutable before update on public.memories for each row
  execute function public.forbid_column_change('id', 'relationship_id', '~author_id', 'created_at');

revoke all on function private.memories_check_date() from public, anon, authenticated;

-- Row level security ------------------------------------------------------------------------------------------------

alter table public.memories          enable row level security;
alter table public.memory_media      enable row level security;
alter table public.memory_favourites enable row level security;

create policy memories_select on public.memories for select to authenticated using (public.can_read_relationship(relationship_id));
create policy memories_insert on public.memories for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy memories_update on public.memories for update to authenticated
  using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
create policy memories_delete_own on public.memories for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id));

create policy memory_media_select on public.memory_media for select to authenticated using (public.can_read_relationship(relationship_id));
create policy memory_media_insert on public.memory_media for insert to authenticated
  with check (public.is_member(relationship_id)
              and split_part(storage_path, '/', 2) = (select auth.uid())::text
              and (thumb_path is null or split_part(thumb_path, '/', 2) = (select auth.uid())::text)
              and exists (select 1 from public.memories m where m.id = memory_id and m.author_id = (select auth.uid())));
create policy memory_media_delete_own on public.memory_media for delete to authenticated
  using (public.is_member(relationship_id)
         and exists (select 1 from public.memories m where m.id = memory_id and m.author_id = (select auth.uid())));

create policy memory_favourites_select on public.memory_favourites for select to authenticated using (public.can_read_relationship(relationship_id));
create policy memory_favourites_insert on public.memory_favourites for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy memory_favourites_delete_own on public.memory_favourites for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id));

revoke all on public.memories, public.memory_media, public.memory_favourites from anon, authenticated;
grant select on public.memories, public.memory_media, public.memory_favourites to authenticated;
-- Column grants: a client can never set created_at or updated_at, and cannot move a memory to another space.
grant insert (id, relationship_id, author_id, title, caption, happened_on, place_name) on public.memories to authenticated;
grant update (title, caption, happened_on, place_name) on public.memories to authenticated;
grant delete on public.memories to authenticated;
grant insert (id, memory_id, relationship_id, position, storage_path, thumb_path, kind, mime_type, size_bytes, width, height, duration_ms)
  on public.memory_media to authenticated;
grant delete on public.memory_media to authenticated;
grant insert (memory_id, relationship_id, user_id) on public.memory_favourites to authenticated;
grant delete on public.memory_favourites to authenticated;

-- Creating a memory ------------------------------------------------------------------------------------------------
--
-- p_media is an array like [{"storage_path": "...", "thumb_path": "...", "mime_type": "image/jpeg", "size_bytes": 123,
-- "width": 1600, "height": 1200}], in the order to show them. Sending the same p_id again after a dropped connection
-- fails on the primary key; the app treats that as "already saved".

create function public.create_memory(
  p_id          uuid,
  p_title       text,
  p_caption     text,
  p_happened_on date,
  p_place_name  text,
  p_media       jsonb default '[]'::jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid     uuid := (select auth.uid());
  v_rel     uuid;
  v_id      uuid := coalesce(p_id, gen_random_uuid());
  v_media   jsonb := coalesce(p_media, '[]'::jsonb);
  v_title   text := nullif(btrim(p_title), '');
  v_caption text := nullif(btrim(p_caption), '');
  v_place   text := nullif(btrim(p_place_name), '');
  m         jsonb;
  i         integer := 0;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  v_rel := public.my_relationship_id();
  if v_rel is null then raise exception 'not_in_space'; end if;
  if jsonb_typeof(v_media) <> 'array' or jsonb_array_length(v_media) > 10 then raise exception 'too_many_photos'; end if;
  if v_title is null and v_caption is null and jsonb_array_length(v_media) = 0 then raise exception 'empty_memory'; end if;

  insert into public.memories (id, relationship_id, author_id, title, caption, happened_on, place_name)
  values (v_id, v_rel, v_uid, v_title, v_caption, coalesce(p_happened_on, current_date), v_place);

  for m in select * from jsonb_array_elements(v_media) loop
    insert into public.memory_media (memory_id, relationship_id, position, storage_path, thumb_path, mime_type, size_bytes, width, height)
    values (v_id, v_rel, i, m ->> 'storage_path', nullif(m ->> 'thumb_path', ''), m ->> 'mime_type',
            (m ->> 'size_bytes')::integer, (m ->> 'width')::integer, (m ->> 'height')::integer);
    i := i + 1;
  end loop;
  return v_id;
end $$;

revoke all on function public.create_memory(uuid, text, text, date, text, jsonb) from public, anon;
grant execute on function public.create_memory(uuid, text, text, date, text, jsonb) to authenticated;

-- Live updates: a new memory from your partner appears without a refresh. Postgres Changes respect row level security.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.memories, public.memory_media, public.memory_favourites;
  end if;
end $$;
