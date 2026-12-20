-- Photos on letters: the author's alone until the letter arrives, then the recipient's too; frozen once delivered.
begin;
select plan(23);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.id(n integer) returns uuid language sql as $$ select md5('klin-letter-photo:' || n)::uuid $$;
grant execute on function pg_temp.rel(text), pg_temp.id(integer) to public;

-- Letter 1 is a draft, 2 is sealed for next week, 3 has arrived; all from a1 to a2.
select tests.sudo(format($q$insert into public.letters (id, relationship_id, author_id, recipient_id, body, deliver_at) values
  (%L, %L, %L, %L, 'draft', null),
  (%L, %L, %L, %L, 'sealed', now() + interval '7 days'),
  (%L, %L, %L, %L, 'arrived', now() - interval '1 hour')$q$,
  pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2'),
  pg_temp.id(2), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2'),
  pg_temp.id(3), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2')));
create function pg_temp.lphoto(p_who text, p_letter integer, p_pos integer, p_path text default null) returns text language sql as $$
  select format($q$insert into public.letter_media (id, letter_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes, width, height)
                    values (gen_random_uuid(), %L, %L, %L, %s, %L, 'image/jpeg', 120000, 800, 600)$q$,
    pg_temp.id(p_letter), pg_temp.rel('A'), tests.uid(p_who), p_pos,
    coalesce(p_path, pg_temp.rel('A') || '/' || tests.uid(p_who) || '/l' || p_letter || '-' || p_pos || '.jpg'))
$$;
grant execute on function pg_temp.lphoto(text, integer, integer, text) to public;

-- Adding -----------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 1, 0)), 'ok', 'the author can put a photo on a draft');
select is(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 2, 0)), 'ok', 'and on a sealed letter');
select alike(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 3, 0)), '%row-level security%', 'but not on one that has arrived');
select alike(tests.try_as(tests.uid('a2'), pg_temp.lphoto('a2', 1, 1)), '%row-level security%', 'the recipient cannot add a photo to someone else''s letter');
select alike(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 1, 1, pg_temp.rel('A') || '/' || tests.uid('a2') || '/theirs.jpg')), '%letter_media_check%', 'a photo must be in your own folder');
select alike(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 1, 1, pg_temp.rel('A') || '/' || tests.uid('a1') || '/x/y.jpg')), '%letter_media_check%', 'and directly in it');
select alike(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 1, 1, pg_temp.rel('B') || '/' || tests.uid('a1') || '/z.jpg')), '%letter_media_check%', 'and in this space''s folder');
select is(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 1, 1)), 'ok', 'a second photo goes in');
select is(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 1, 2)), 'ok', 'and a third');
select is(tests.try_as(tests.uid('a1'), pg_temp.lphoto('a1', 1, 3)), 'ok', 'and a fourth');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.letter_media (letter_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes)
   values (%L, %L, %L, 0, %L, 'image/jpeg', 1)$q$, pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'), pg_temp.rel('A') || '/' || tests.uid('a1') || '/fifth.jpg')), '%limit_reached%', 'a fifth is refused');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.letter_media (letter_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes)
   values (%L, %L, %L, 0, %L, 'video/mp4', 1)$q$, pg_temp.id(2), pg_temp.rel('A'), tests.uid('a1'), pg_temp.rel('A') || '/' || tests.uid('a1') || '/v.mp4')), '%letter_media_mime_type_check%', 'photos only');

-- Not before delivery ------------------------------------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.letter_media'), 5::bigint, 'the author sees all of them');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.letter_media'), 0::bigint, 'the recipient sees none while the letters are a draft or sealed');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.letter_media'), 0::bigint, 'another couple sees none');
insert into storage.objects (bucket_id, name, owner) values ('letter-media', pg_temp.rel('A') || '/' || tests.uid('a1') || '/l2-0.jpg', tests.uid('a1'));
select is(tests.count_as(tests.uid('a2'), $$select 1 from storage.objects where bucket_id = 'letter-media'$$), 0::bigint, 'nor can they open the file of a sealed letter');
select is(tests.count_as(tests.uid('a1'), $$select 1 from storage.objects where bucket_id = 'letter-media'$$), 1::bigint, 'the author can');

-- Delivery ----------------------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo(format($q$update public.letters set deliver_at = now() - interval '1 minute' where id = %L$q$, pg_temp.id(2)));
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.letter_media'), 1::bigint, 'the moment a letter arrives its photo is the recipient''s to see');
select is(tests.count_as(tests.uid('a2'), $$select 1 from storage.objects where bucket_id = 'letter-media'$$), 1::bigint, 'and its file to open');
select is(tests.try_as(tests.uid('a1'), format($q$delete from public.letter_media where letter_id = %L$q$, pg_temp.id(2))), 'ok', 'the author cannot take it back...');
select is((select count(*)::int from public.letter_media where letter_id = pg_temp.id(2)), 1, '...it stays');

-- Taking photos off an undelivered letter ----------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('a2'), format($q$delete from public.letter_media where letter_id = %L$q$, pg_temp.id(1)));
select tests.try_as(tests.uid('a1'), format($q$delete from public.letter_media where letter_id = %L and position = 3$q$, pg_temp.id(1)));
select is((select count(*)::int from public.letter_media where letter_id = pg_temp.id(1)), 3, 'the author can remove their own from a draft; nobody else can');
select tests.try_as(tests.uid('a1'), format($q$delete from public.letters where id = %L$q$, pg_temp.id(1)));
select is((select count(*)::int from public.letter_media where letter_id = pg_temp.id(1)), 0, 'throwing a letter away deletes its photo rows');
select * from finish();
rollback;
