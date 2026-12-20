-- Photos on letters.
--
--   letter_media   up to four photos on a letter, added by its author while the letter is still a draft or sealed. The photos follow the words:
--                  the recipient can see a photo exactly when they can see its letter, so a draft or a sealed letter shows nothing to anyone
--                  but its author, and from the moment the letter arrives (deliver_at <= now(), the same clock the letter itself uses) it
--                  shows all of them. Once a letter has arrived its photos cannot be added to or taken away, like its words.
--
-- The files live in the existing letter-media bucket under {space}/{author}/ . Until now only the author could open a file there; the partner
-- policy below lets the recipient open the file of a photo they can see a row for, and no other file.
-- Photos only: nothing here records where a photo was taken. The app removes location data from a photo before it is uploaded.

alter table public.letters add constraint letters_id_rel_key unique (id, relationship_id);

create table public.letter_media (
  id              uuid primary key default gen_random_uuid(),
  letter_id       uuid not null,
  relationship_id uuid not null,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  position        smallint not null check (position between 0 and 3),
  storage_path    text not null unique,
  mime_type       text not null check (mime_type ~ '^image/[a-z0-9.+-]+$'),
  size_bytes      integer not null check (size_bytes between 1 and 20971520),
  width           integer check (width > 0),
  height          integer check (height > 0),
  created_at      timestamptz not null default now(),
  foreign key (letter_id, relationship_id) references public.letters (id, relationship_id) on delete cascade,
  unique (letter_id, position),
  check (storage_path like relationship_id::text || '/' || author_id::text || '/%' and storage_path not like relationship_id::text || '/' || author_id::text || '/%/%')
);
create index letter_media_author_idx on public.letter_media (author_id);

create function private.letter_media_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.letter_media m where m.letter_id = new.letter_id) >= 4 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.letter_media_limit() from public, anon, authenticated;
create trigger letter_media_limit before insert on public.letter_media for each row execute function private.letter_media_limit();

alter table public.letter_media enable row level security;
-- The subquery runs under the letter's own policy: you can see a photo exactly when you can see its letter (the recipient only once it has arrived).
create policy letter_media_select on public.letter_media for select to authenticated
  using (public.can_read_relationship(relationship_id) and exists (select 1 from public.letters l where l.id = letter_id));
-- Only the author, only on a letter that has not arrived.
create policy letter_media_insert on public.letter_media for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id)
              and exists (select 1 from public.letters l
                           where l.id = letter_id and l.author_id = (select auth.uid()) and (l.deliver_at is null or l.deliver_at > now())));
create policy letter_media_delete on public.letter_media for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id)
         and exists (select 1 from public.letters l
                      where l.id = letter_id and (l.deliver_at is null or l.deliver_at > now())));
revoke all on public.letter_media from anon, authenticated;
grant select on public.letter_media to authenticated;
grant insert (id, letter_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes, width, height) on public.letter_media to authenticated;
grant delete on public.letter_media to authenticated;
grant select, insert, update, delete on public.letter_media to service_role;

-- The recipient can open the file of a photo they can see a row for (a delivered letter). Policies combine, so the author's own folder still works.
create policy klin_letter_media_partner_select on storage.objects for select to authenticated
  using (bucket_id = 'letter-media' and exists (select 1 from public.letter_media d where d.storage_path = name));

alter publication supabase_realtime add table public.letter_media;
