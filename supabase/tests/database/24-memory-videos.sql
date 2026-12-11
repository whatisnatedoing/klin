-- Videos in memories: stored with their length and a still, limited to a minute and three per memory.
begin;
select plan(11);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1'));
create function pg_temp.clip(p_name text, p_ms integer default 12000, p_still boolean default true, p_mime text default 'video/mp4') returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'kind', 'video', 'storage_path', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/' || p_name || '.mp4',
    'thumb_path', case when p_still then (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/' || p_name || '-t.jpg' end,
    'mime_type', p_mime, 'size_bytes', 8000000, 'width', 1080, 'height', 1920, 'duration_ms', p_ms))
$$;
create function pg_temp.pic(p_name text) returns jsonb language sql as $$
  select jsonb_build_object('storage_path', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/' || p_name || '.jpg',
    'thumb_path', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/' || p_name || '-t.jpg', 'mime_type', 'image/jpeg', 'size_bytes', 90000, 'width', 1600, 'height', 1200)
$$;
grant execute on function pg_temp.clip(text, integer, boolean, text), pg_temp.pic(text) to public;

select is(tests.try_as(tests.uid('a1'), format($$select public.create_memory(%L, 'Sunrise', null, null, null, jsonb_build_array(pg_temp.pic('p1'), pg_temp.clip('v1')))$$, tests.uid('mem-a'))), 'ok', 'a memory can hold a photo and a video');
select is((select kind || ':' || duration_ms from public.memory_media where memory_id = tests.uid('mem-a') and position = 1), 'video:12000', 'the video is stored as a video, with its length');
select is((select kind from public.memory_media where memory_id = tests.uid('mem-a') and position = 0), 'image', 'and the photo as an image');
select alike(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.clip('v2', 61000)))$$)), '%memory_media_video_length%', 'a video over a minute is refused');
select is(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.clip('v3', 60000)))$$)), 'ok', 'exactly a minute is fine');
select alike(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.clip('v4', 5000, false)))$$)), '%memory_media_video_has_still%', 'a video needs a still to show first');
select alike(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.clip('v5', 5000, true, 'image/jpeg')))$$)), '%memory_media_kind_matches_type%', 'a video must have a video type');
select is(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.clip('a'), pg_temp.clip('b'), pg_temp.clip('c')))$$)), 'ok', 'three videos are fine');
select alike(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.clip('a'), pg_temp.clip('b'), pg_temp.clip('c'), pg_temp.clip('d')))$$)), '%too_many_videos%', 'a fourth is not');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.memory_media where kind = $$video$$'), 5::bigint, 'your partner sees the videos in your space');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.memory_media where kind = $$video$$'), 0::bigint, 'another couple sees none');
select * from finish();
rollback;
