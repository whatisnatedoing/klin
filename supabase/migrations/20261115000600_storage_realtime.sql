-- 0006 storage and realtime: private buckets, policies on who may read and write each path, private live channels.
--
-- RLS on tables does not protect files or live channels; these have their own policies
-- (docs/architecture/01-security-architecture.md §5-6).
--
-- Path conventions, enforced by the policies below:
--   chat-media, memories, letter-media   {relationship_id}/{uploader_id}/{file}
--   diary-media, avatars                 {user_id}/{file}
-- Buckets are private. Clients receive short-lived signed URLs and never a public link. Size and MIME limits are
-- enforced by the storage server; any client-side check is for convenience only.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('chat-media',   'chat-media',   false, 52428800,  array['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime','audio/mp4','audio/mpeg','audio/aac','audio/x-m4a','audio/webm']),
  ('memories',     'memories',     false, 104857600, array['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime']),
  ('diary-media',  'diary-media',  false, 52428800,  array['image/jpeg','image/png','image/webp','image/heic','image/heif','audio/mp4','audio/mpeg','audio/aac','audio/x-m4a']),
  ('letter-media', 'letter-media', false, 20971520,  array['image/jpeg','image/png','image/webp','image/heic','image/heif','audio/mp4','audio/mpeg','audio/aac','audio/x-m4a']),
  ('avatars',      'avatars',      false, 5242880,   array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Shared buckets: the first folder is the space, the second is the person who uploaded.
-- Read: anyone who can read that space. Write and delete: an active member, in their own folder only.
-- Nobody updates a file in place; a changed file is a new object.
do $$
declare
  b text;
begin
  foreach b in array array['chat-media', 'memories'] loop
    execute format($f$
      create policy %1$I on storage.objects for select to authenticated
        using (bucket_id = %2$L and public.can_read_relationship(public.try_uuid((storage.foldername(name))[1])));
      create policy %3$I on storage.objects for insert to authenticated
        with check (bucket_id = %2$L
                    and array_length(storage.foldername(name), 1) = 2
                    and public.is_member(public.try_uuid((storage.foldername(name))[1]))
                    and (storage.foldername(name))[2] = (select auth.uid())::text);
      create policy %4$I on storage.objects for delete to authenticated
        using (bucket_id = %2$L
               and public.is_member(public.try_uuid((storage.foldername(name))[1]))
               and (storage.foldername(name))[2] = (select auth.uid())::text);
    $f$, 'klin_' || b || '_select', b, 'klin_' || b || '_insert', 'klin_' || b || '_delete');
  end loop;
end $$;

-- Letters: only the author can reach the files until the letters feature adds "the recipient, once delivered" (Phase 5).
create policy klin_letter_media_select on storage.objects for select to authenticated
  using (bucket_id = 'letter-media' and (storage.foldername(name))[2] = (select auth.uid())::text
         and public.can_read_relationship(public.try_uuid((storage.foldername(name))[1])));
create policy klin_letter_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'letter-media' and array_length(storage.foldername(name), 1) = 2
              and public.is_member(public.try_uuid((storage.foldername(name))[1]))
              and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy klin_letter_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'letter-media' and (storage.foldername(name))[2] = (select auth.uid())::text
         and public.is_member(public.try_uuid((storage.foldername(name))[1])));

-- Personal diary media: the first folder is the person, and only that person.
create policy klin_diary_media_select on storage.objects for select to authenticated
  using (bucket_id = 'diary-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy klin_diary_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'diary-media' and array_length(storage.foldername(name), 1) = 1
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy klin_diary_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'diary-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Avatars: your own, plus your partner's while you share a readable space.
create policy klin_avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars'
         and ((storage.foldername(name))[1] = (select auth.uid())::text
              or public.shares_space_with(public.try_uuid((storage.foldername(name))[1]))));
create policy klin_avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and array_length(storage.foldername(name), 1) = 1
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy klin_avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime: typing indicators and presence use private channels named rel:{relationship_id}. Only an active member of
-- that space may listen or speak on one. The channel name is never treated as a secret.
create function public.topic_relationship_id(p_topic text) returns uuid
language sql immutable parallel safe set search_path = '' as $$
  select case when p_topic like 'rel:%' then public.try_uuid(substr(p_topic, 5)) end
$$;
revoke all on function public.topic_relationship_id(text) from public, anon;
grant execute on function public.topic_relationship_id(text) to authenticated, service_role;

create policy klin_rel_channel_read on realtime.messages for select to authenticated
  using (extension in ('broadcast', 'presence') and public.is_member(public.topic_relationship_id((select realtime.topic()))));
create policy klin_rel_channel_write on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and public.is_member(public.topic_relationship_id((select realtime.topic()))));
