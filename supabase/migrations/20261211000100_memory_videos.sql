-- Videos in memories.
--
-- memory_media has always had room for a video (kind, duration_ms, a still in thumb_path), and the storage bucket accepts mp4 and quicktime up to 100 MB.
-- What was missing was create_memory() passing those fields through, and a few rules so a "video" is really one:
--   * a video has a video type, an image has an image type;
--   * a video is at most a minute (the same limit as in the chat) and has a still to show before it plays;
--   * a memory holds at most three videos, within its ten items, so a memory stays quick to open.
-- A video in a memory is stored and shown like any other file there: private, in the space's folder, never public.

alter table public.memory_media
  add constraint memory_media_kind_matches_type check ((kind = 'image' and mime_type like 'image/%') or (kind = 'video' and mime_type like 'video/%')),
  add constraint memory_media_video_length check (kind <> 'video' or (duration_ms is not null and duration_ms between 1 and 60500)),
  add constraint memory_media_video_has_still check (kind <> 'video' or thumb_path is not null);

create or replace function public.create_memory(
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
  v_kind    text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  v_rel := public.my_relationship_id();
  if v_rel is null then raise exception 'not_in_space'; end if;
  if jsonb_typeof(v_media) <> 'array' or jsonb_array_length(v_media) > 10 then raise exception 'too_many_photos'; end if;
  if (select count(*) from jsonb_array_elements(v_media) e where e ->> 'kind' = 'video') > 3 then raise exception 'too_many_videos' using errcode = '23514'; end if;
  if v_title is null and v_caption is null and jsonb_array_length(v_media) = 0 then raise exception 'empty_memory'; end if;

  insert into public.memories (id, relationship_id, author_id, title, caption, happened_on, place_name)
  values (v_id, v_rel, v_uid, v_title, v_caption, coalesce(p_happened_on, current_date), v_place);

  for m in select * from jsonb_array_elements(v_media) loop
    v_kind := case when m ->> 'kind' = 'video' then 'video' else 'image' end;
    insert into public.memory_media (memory_id, relationship_id, position, storage_path, thumb_path, kind, mime_type, size_bytes, width, height, duration_ms)
    values (v_id, v_rel, i, m ->> 'storage_path', nullif(m ->> 'thumb_path', ''), v_kind, m ->> 'mime_type',
            (m ->> 'size_bytes')::integer, (m ->> 'width')::integer, (m ->> 'height')::integer, (m ->> 'duration_ms')::integer);
    i := i + 1;
  end loop;
  return v_id;
end $$;

revoke all on function public.create_memory(uuid, text, text, date, text, jsonb) from public, anon;
grant execute on function public.create_memory(uuid, text, text, date, text, jsonb) to authenticated;
