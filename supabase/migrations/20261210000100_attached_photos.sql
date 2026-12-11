-- Photos on diary entries and on bucket list items.
--
--   diary_media         up to four photos on a diary entry. A photo is visible exactly when its entry is: private entries stay private,
--                       and a shared entry shows its photos to your partner. The files live in diary-media under {your id}/.
--   bucket_item_media   up to four photos on a bucket list item (the ticket, the view, the plate). Either of you can add one; you remove your own.
--                       The files live in the new plan-media bucket, under {space}/{your id}/ like the other shared buckets.
--
-- Photos only: nothing here records where a photo was taken. The app removes location data from a photo before it is uploaded.

-- Diary ---------------------------------------------------------------------------------------------------------------------------------------------
create table public.diary_media (
  id              uuid primary key default gen_random_uuid(),
  entry_id        uuid not null,
  relationship_id uuid not null,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  position        smallint not null check (position between 0 and 3),
  storage_path    text not null unique,
  mime_type       text not null check (mime_type ~ '^image/[a-z0-9.+-]+$'),
  size_bytes      integer not null check (size_bytes between 1 and 20971520),
  width           integer check (width > 0),
  height          integer check (height > 0),
  created_at      timestamptz not null default now(),
  foreign key (entry_id, relationship_id) references public.diary_entries (id, relationship_id) on delete cascade,
  unique (entry_id, position),
  check (storage_path like author_id::text || '/%' and storage_path not like author_id::text || '/%/%')
);
create index diary_media_author_idx on public.diary_media (author_id);

create function private.diary_media_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.diary_media m where m.entry_id = new.entry_id) >= 4 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.diary_media_limit() from public, anon, authenticated;
create trigger diary_media_limit before insert on public.diary_media for each row execute function private.diary_media_limit();

alter table public.diary_media enable row level security;
-- The subquery runs under the entry's own policy: you can see a photo exactly when you can see its entry.
create policy diary_media_select on public.diary_media for select to authenticated
  using (public.can_read_relationship(relationship_id) and exists (select 1 from public.diary_entries e where e.id = entry_id));
create policy diary_media_insert on public.diary_media for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id)
              and exists (select 1 from public.diary_entries e where e.id = entry_id and e.author_id = (select auth.uid())));
create policy diary_media_delete on public.diary_media for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id));
revoke all on public.diary_media from anon, authenticated;
grant select on public.diary_media to authenticated;
grant insert (id, entry_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes, width, height) on public.diary_media to authenticated;
grant delete on public.diary_media to authenticated;
grant select, insert, update, delete on public.diary_media to service_role;

-- Your partner can open the file of a photo they can see a row for (a shared entry). Policies combine, so your own folder still works as before.
create policy klin_diary_media_partner_select on storage.objects for select to authenticated
  using (bucket_id = 'diary-media' and exists (select 1 from public.diary_media d where d.storage_path = name));

-- Bucket list ---------------------------------------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('plan-media', 'plan-media', false, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy klin_plan_media_select on storage.objects for select to authenticated
  using (bucket_id = 'plan-media' and public.can_read_relationship(public.try_uuid((storage.foldername(name))[1])));
create policy klin_plan_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'plan-media' and array_length(storage.foldername(name), 1) = 2
              and public.is_member(public.try_uuid((storage.foldername(name))[1]))
              and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy klin_plan_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'plan-media' and public.is_member(public.try_uuid((storage.foldername(name))[1]))
         and (storage.foldername(name))[2] = (select auth.uid())::text);

alter table public.bucket_list_items add constraint bucket_list_items_id_rel_key unique (id, relationship_id);

create table public.bucket_item_media (
  id              uuid primary key default gen_random_uuid(),
  item_id         uuid not null,
  relationship_id uuid not null,
  uploader_id     uuid not null references public.profiles (id) on delete cascade,
  position        smallint not null check (position between 0 and 3),
  storage_path    text not null unique,
  mime_type       text not null check (mime_type ~ '^image/[a-z0-9.+-]+$'),
  size_bytes      integer not null check (size_bytes between 1 and 20971520),
  width           integer check (width > 0),
  height          integer check (height > 0),
  created_at      timestamptz not null default now(),
  foreign key (item_id, relationship_id) references public.bucket_list_items (id, relationship_id) on delete cascade,
  unique (item_id, position),
  check (storage_path like relationship_id::text || '/' || uploader_id::text || '/%')
);
create index bucket_item_media_uploader_idx on public.bucket_item_media (uploader_id);

create function private.bucket_item_media_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.bucket_item_media m where m.item_id = new.item_id) >= 4 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.bucket_item_media_limit() from public, anon, authenticated;
create trigger bucket_item_media_limit before insert on public.bucket_item_media for each row execute function private.bucket_item_media_limit();

alter table public.bucket_item_media enable row level security;
create policy bucket_item_media_select on public.bucket_item_media for select to authenticated using (public.can_read_relationship(relationship_id));
create policy bucket_item_media_insert on public.bucket_item_media for insert to authenticated
  with check (uploader_id = (select auth.uid()) and public.is_member(relationship_id));
create policy bucket_item_media_delete on public.bucket_item_media for delete to authenticated
  using (uploader_id = (select auth.uid()) and public.is_member(relationship_id));
revoke all on public.bucket_item_media from anon, authenticated;
grant select on public.bucket_item_media to authenticated;
grant insert (id, item_id, relationship_id, uploader_id, position, storage_path, mime_type, size_bytes, width, height) on public.bucket_item_media to authenticated;
grant delete on public.bucket_item_media to authenticated;
grant select, insert, update, delete on public.bucket_item_media to service_role;

alter publication supabase_realtime add table public.diary_media, public.bucket_item_media;
