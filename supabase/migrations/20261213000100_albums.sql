-- Albums: a way to gather memories that belong together (a trip, a year, a place).
--
--   albums          a name for a group of memories. Either of you can make one, rename it, add to it and take memories out. Only the one who made it can delete it.
--   album_memories  which memories are in which album. A memory can be in several albums.
--
-- An album holds no files of its own and nothing is copied: it only points at memories that already exist in the space. Deleting an album, or
-- taking a memory out of one, never deletes the memory. Deleting a memory takes it out of every album.

create table public.albums (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 60),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, relationship_id)
);
create index albums_relationship_idx on public.albums (relationship_id, created_at desc);
create trigger albums_updated before update on public.albums for each row execute function public.set_updated_at();

create table public.album_memories (
  album_id        uuid not null,
  memory_id       uuid not null,
  relationship_id uuid not null,
  added_by        uuid not null references public.profiles (id) on delete cascade,
  added_at        timestamptz not null default now(),
  primary key (album_id, memory_id),
  foreign key (album_id, relationship_id) references public.albums (id, relationship_id) on delete cascade,
  foreign key (memory_id, relationship_id) references public.memories (id, relationship_id) on delete cascade
);
create index album_memories_memory_idx on public.album_memories (memory_id);

-- Twenty albums a space, and two hundred memories in an album: far more than anyone needs, and it keeps the list quick to open.
create function private.albums_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.albums a where a.relationship_id = new.relationship_id) >= 20 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.albums_limit() from public, anon, authenticated;
create trigger albums_limit before insert on public.albums for each row execute function private.albums_limit();

create function private.album_memories_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.album_memories m where m.album_id = new.album_id) >= 200 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.album_memories_limit() from public, anon, authenticated;
create trigger album_memories_limit before insert on public.album_memories for each row execute function private.album_memories_limit();

alter table public.albums enable row level security;
create policy albums_select on public.albums for select to authenticated using (public.can_read_relationship(relationship_id));
create policy albums_insert on public.albums for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy albums_update on public.albums for update to authenticated using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
create policy albums_delete on public.albums for delete to authenticated using (author_id = (select auth.uid()) and public.is_member(relationship_id));
revoke all on public.albums from anon, authenticated;
grant select on public.albums to authenticated;
grant insert (id, relationship_id, author_id, title) on public.albums to authenticated;
grant update (title) on public.albums to authenticated;
grant delete on public.albums to authenticated;
grant select, insert, update, delete on public.albums to service_role;

alter table public.album_memories enable row level security;
create policy album_memories_select on public.album_memories for select to authenticated using (public.can_read_relationship(relationship_id));
create policy album_memories_insert on public.album_memories for insert to authenticated with check (added_by = (select auth.uid()) and public.is_member(relationship_id));
create policy album_memories_delete on public.album_memories for delete to authenticated using (public.is_member(relationship_id));
revoke all on public.album_memories from anon, authenticated;
grant select on public.album_memories to authenticated;
grant insert (album_id, memory_id, relationship_id, added_by) on public.album_memories to authenticated;
grant delete on public.album_memories to authenticated;
grant select, insert, update, delete on public.album_memories to service_role;

alter publication supabase_realtime add table public.albums, public.album_memories;
