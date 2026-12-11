-- Photos on diary entries and on bucket list items.
begin;
select plan(25);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.id(n integer) returns uuid language sql as $$ select md5('klin-photo:' || n)::uuid $$;
grant execute on function pg_temp.rel(text), pg_temp.id(integer) to public;

-- A private entry (1), a shared one (2) and a bucket item (3), all by a1.
select tests.sudo(format($q$insert into public.diary_entries (id, relationship_id, author_id, visibility, body, entry_on) values
  (%L, %L, %L, 'private', 'just for me', current_date), (%L, %L, %L, 'shared', 'for us', current_date)$q$,
  pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'), pg_temp.id(2), pg_temp.rel('A'), tests.uid('a1')));
select tests.sudo(format($q$insert into public.bucket_list_items (id, relationship_id, author_id, title) values (%L, %L, %L, 'See the sunrise')$q$,
  pg_temp.id(3), pg_temp.rel('A'), tests.uid('a1')));

-- A diary photo, as a person. n is its own id and position; the file sits in the person's own folder unless p_path says otherwise.
create function pg_temp.dphoto(p_who text, p_entry integer, p_pos integer, p_path text default null) returns text language sql as $$
  select format($q$insert into public.diary_media (id, entry_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes, width, height)
                    values (gen_random_uuid(), %L, %L, %L, %s, %L, 'image/jpeg', 120000, 800, 600)$q$,
    pg_temp.id(p_entry), pg_temp.rel('A'), tests.uid(p_who), p_pos, coalesce(p_path, tests.uid(p_who) || '/p' || p_entry || '-' || p_pos || '.jpg'))
$$;
create function pg_temp.bphoto(p_who text, p_pos integer, p_path text default null) returns text language sql as $$
  select format($q$insert into public.bucket_item_media (id, item_id, relationship_id, uploader_id, position, storage_path, mime_type, size_bytes)
                    values (gen_random_uuid(), %L, %L, %L, %s, %L, 'image/jpeg', 90000)$q$,
    pg_temp.id(3), pg_temp.rel('A'), tests.uid(p_who), p_pos, coalesce(p_path, pg_temp.rel('A') || '/' || tests.uid(p_who) || '/b' || p_pos || '.jpg'))
$$;
grant execute on function pg_temp.dphoto(text, integer, integer, text), pg_temp.bphoto(text, integer, text) to public;

-- Diary ------------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 1, 0)), 'ok', 'you can put a photo on your own private entry');
select is(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 2, 0)), 'ok', 'and on a shared one');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.diary_media'), 1::bigint, 'your partner sees only the photo on the shared entry');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.diary_media'), 2::bigint, 'you see both');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.diary_media'), 0::bigint, 'another couple sees neither');
select alike(tests.try_as(tests.uid('a2'), pg_temp.dphoto('a2', 2, 1)), '%row-level security%', 'your partner cannot add a photo to your entry');
select alike(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 2, 1, tests.uid('a2') || '/theirs.jpg')), '%diary_media_check%', 'a photo must be in your own folder');
select alike(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 2, 1, tests.uid('a1') || '/x/y.jpg')), '%diary_media_check%', 'and directly in it');
select is(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 2, 1)), 'ok', 'a second photo goes in');
select is(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 2, 2)), 'ok', 'and a third');
select alike(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 2, 2, tests.uid('a1') || '/more.jpg')), '%unique%', 'a position holds one photo');
select is(tests.try_as(tests.uid('a1'), pg_temp.dphoto('a1', 2, 3)), 'ok', 'and a fourth');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.diary_media (entry_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes)
   values (%L, %L, %L, 0, %L, 'image/jpeg', 1)$q$, pg_temp.id(2), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a1') || '/fifth.jpg')), '%limit_reached%', 'a fifth photo is refused, whichever position it asks for');
select tests.try_as(tests.uid('a1'), format($q$update public.diary_entries set visibility = 'private' where id = %L$q$, pg_temp.id(2)));
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.diary_media'), 0::bigint, 'making an entry private again hides its photos from your partner');
select tests.try_as(tests.uid('a1'), format($q$update public.diary_entries set visibility = 'shared' where id = %L$q$, pg_temp.id(2)));
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.diary_media'), 4::bigint, 'and sharing it again shows them');
select is(tests.try_as(tests.uid('a2'), format($q$delete from public.diary_media where entry_id = %L$q$, pg_temp.id(2))), 'ok', 'your partner trying to delete one changes nothing...');
select is((select count(*) from public.diary_media where entry_id = pg_temp.id(2)), 4::bigint, '...it is still there');
select tests.try_as(tests.uid('a1'), format($q$delete from public.diary_media where entry_id = %L and position = 3$q$, pg_temp.id(2)));
select is((select count(*) from public.diary_media where entry_id = pg_temp.id(2)), 3::bigint, 'you can remove your own');
select tests.try_as(tests.uid('a1'), format($q$delete from public.diary_entries where id = %L$q$, pg_temp.id(2)));
select is((select count(*) from public.diary_media where entry_id = pg_temp.id(2)), 0::bigint, 'deleting an entry deletes its photo rows');

-- Files ------------------------------------------------------------------------------------------------------------------------------------------------
insert into storage.objects (bucket_id, name, owner) values ('diary-media', tests.uid('a1') || '/p1-0.jpg', tests.uid('a1')), ('diary-media', tests.uid('a1') || '/p2-0.jpg', tests.uid('a1'));
select is(tests.count_as(tests.uid('a2'), $$select 1 from storage.objects where bucket_id = 'diary-media'$$), 0::bigint, 'your partner cannot open a file on a private entry (or one whose entry is gone)');
select is(tests.count_as(tests.uid('a1'), $$select 1 from storage.objects where bucket_id = 'diary-media'$$), 2::bigint, 'you can open your own');

-- Bucket list ------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), pg_temp.bphoto('a2', 0)), 'ok', 'either of you can add a photo to a bucket item');
select is(tests.try_as(tests.uid('a1'), pg_temp.bphoto('a1', 1)), 'ok', 'and the other can too');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.bucket_item_media'), 2::bigint, 'both see both');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.bucket_item_media'), 0::bigint, 'another couple sees none');
select * from finish();
rollback;
