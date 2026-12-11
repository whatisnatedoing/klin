-- Memories: who can read, make, edit and delete them and their photos, favourites, atomic creation, ended spaces, purges.
begin;
select plan(44);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

-- the JSON for a photo in a given couple's folder, uploaded by a given person
create function pg_temp.photo(p_couple text, p_by text, p_name text) returns jsonb language sql as $$
  select jsonb_build_object(
    'storage_path', (select id from ids where name = p_couple) || '/' || tests.uid(p_by) || '/' || p_name || '.jpg',
    'thumb_path',   (select id from ids where name = p_couple) || '/' || tests.uid(p_by) || '/' || p_name || '-t.jpg',
    'mime_type', 'image/jpeg', 'size_bytes', 123456, 'width', 1600, 'height', 1200)
$$;
grant execute on function pg_temp.photo(text, text, text) to public;

-- Making one ---------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$select public.create_memory(%L, 'Lagos weekend', 'The beach, finally.', date '2026-11-14', 'Landmark Beach', jsonb_build_array(pg_temp.photo('A','a1','one'), pg_temp.photo('A','a1','two')))$$, tests.uid('mem-a'))), 'ok', 'a member can save a memory with photos in one step');
select is((select count(*)::int from public.memory_media where memory_id = tests.uid('mem-a')), 2, 'and both photos are recorded');
select is((select array_agg(position::int order by position) from public.memory_media where memory_id = tests.uid('mem-a')), array[0, 1], 'in the order they were given');
select is((select author_id from public.memories where id = tests.uid('mem-a')), tests.uid('a1'), 'it is attributed to its maker');
select is(tests.try_as(tests.uid('s'), $$select public.create_memory(null, 'x', null, null, null, '[]')$$), 'not_in_space', 'someone in no space cannot save one');
select is(tests.try_as(tests.uid('a1'), $$select public.create_memory(null, '  ', '', null, null, '[]')$$), 'empty_memory', 'a memory needs words or a photo');
select is(tests.try_as(tests.uid('a1'), $$select public.create_memory(null, 'x', null, current_date + 10, null, '[]')$$), 'invalid_date', 'it cannot be dated in the future');
select is(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, (select jsonb_agg(pg_temp.photo('A','a1','p' || n)) from generate_series(1, 11) n))$$)), 'too_many_photos', 'at most ten photos');
select alike(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.photo('B','a1','sneaky')))$$)), '%violates%', 'a photo cannot point into another couple''s folder');
select alike(tests.try_as(tests.uid('a1'), format($$select public.create_memory(null, 'x', null, null, null, jsonb_build_array(pg_temp.photo('A','a2','borrowed')))$$)), '%row-level security%', 'nor into the partner''s own folder');
select is((select count(*)::int from public.memories where title = 'x'), 0, 'and a failed save leaves nothing half-made behind');
select alike(tests.try_as(tests.uid('a1'), format($$select public.create_memory(%L, 'again', null, null, null, '[]')$$, tests.uid('mem-a'))), '%duplicate key%', 'saving the same id twice is refused, so a retry cannot double up');

-- Who can see it ----------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.memories'), 1::bigint, 'the partner sees it');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.memory_media'), 2::bigint, 'and its photos');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.memories'), 0::bigint, 'another couple does not');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.memory_media'), 0::bigint, 'nor a stranger, for photos either');
select tests.as_anon();
select throws_ok('select * from public.memories', '42501', null, 'a signed-out visitor cannot read memories');
select tests.reset();

-- Spoofing --------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.memories (relationship_id, author_id, title) values (%L, %L, 'in their name')$$, (select id from ids where name = 'A'), tests.uid('a2'))), '%row-level security%', 'nobody can write a memory in their partner''s name');
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.memories (relationship_id, author_id, title) values (%L, %L, 'elsewhere')$$, (select id from ids where name = 'B'), tests.uid('a1'))), '%row-level security%', 'or into a space they are not in');

-- Editing the words -----------------------------------------------------------------------------------------------------------
-- (a test runs in one transaction, so time stands still: step the creation time back to see the edit time move on)
select tests.sudo(format($$update public.memories set created_at = now() - interval '1 day', updated_at = now() - interval '1 day' where id = %L$$, tests.uid('mem-a')));
select is(tests.try_as(tests.uid('a2'), format($$update public.memories set caption = 'Best day. (a2)', place_name = 'Landmark' where id = %L$$, tests.uid('mem-a'))), 'ok', 'either partner can edit the words');
select is((select caption from public.memories where id = tests.uid('mem-a')), 'Best day. (a2)', 'and the change is saved');
select cmp_ok((select updated_at from public.memories where id = tests.uid('mem-a')), '>', (select created_at from public.memories where id = tests.uid('mem-a')), 'the edit time moves on');
select alike(tests.try_as(tests.uid('a2'), format($$update public.memories set author_id = %L where id = %L$$, tests.uid('a2'), tests.uid('mem-a'))), '%permission denied%', 'authorship cannot be taken over');
select alike(tests.try_as(tests.uid('a2'), format($$update public.memories set relationship_id = %L where id = %L$$, (select id from ids where name = 'B'), tests.uid('mem-a'))), '%permission denied%', 'a memory cannot be moved to another space');
select tests.try_as(tests.uid('b1'), format($$update public.memories set caption = 'hijacked' where id = %L$$, tests.uid('mem-a')));
select is((select caption from public.memories where id = tests.uid('mem-a')), 'Best day. (a2)', 'another couple''s edit changes nothing');

-- Deleting and photos --------------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('a2'), format($$delete from public.memories where id = %L$$, tests.uid('mem-a')));
select is((select count(*)::int from public.memories where id = tests.uid('mem-a')), 1, 'the partner cannot delete a memory they did not make');
select tests.try_as(tests.uid('a2'), format($$delete from public.memory_media where memory_id = %L$$, tests.uid('mem-a')));
select is((select count(*)::int from public.memory_media where memory_id = tests.uid('mem-a')), 2, 'nor remove its photos');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.memory_media (memory_id, relationship_id, position, storage_path, mime_type, size_bytes) values (%L, %L, 5, %L, 'image/jpeg', 10)$$, tests.uid('mem-a'), (select id from ids where name = 'A'), (select id from ids where name = 'A') || '/' || tests.uid('a2') || '/add.jpg')), '%row-level security%', 'nor add photos to it');
select is(tests.try_as(tests.uid('a1'), format($$delete from public.memory_media where memory_id = %L and position = 1$$, tests.uid('mem-a'))), 'ok', 'the maker can remove one of their photos');
select is((select count(*)::int from public.memory_media where memory_id = tests.uid('mem-a')), 1, 'and one is left');

-- Favourites ----------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$insert into public.memory_favourites (memory_id, relationship_id, user_id) values (%L, %L, %L)$$, tests.uid('mem-a'), (select id from ids where name = 'A'), tests.uid('a1'))), 'ok', 'a member can favourite a memory');
select is(tests.try_as(tests.uid('a2'), format($$insert into public.memory_favourites (memory_id, relationship_id, user_id) values (%L, %L, %L)$$, tests.uid('mem-a'), (select id from ids where name = 'A'), tests.uid('a2'))), 'ok', 'so can the partner, independently');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.memory_favourites (memory_id, relationship_id, user_id) values (%L, %L, %L)$$, tests.uid('mem-a'), (select id from ids where name = 'A'), tests.uid('a1'))), '%row-level security%', 'but nobody can favourite as someone else');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.memory_favourites'), 2::bigint, 'both see both hearts');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.memory_favourites'), 0::bigint, 'another couple sees none');
select tests.try_as(tests.uid('a1'), format($$delete from public.memory_favourites where memory_id = %L and user_id = %L$$, tests.uid('mem-a'), tests.uid('a2')));
select is((select count(*)::int from public.memory_favourites), 2, 'nobody removes their partner''s heart');
select tests.try_as(tests.uid('a1'), format($$delete from public.memory_favourites where memory_id = %L and user_id = %L$$, tests.uid('mem-a'), tests.uid('a1')));
select is((select count(*)::int from public.memory_favourites), 1, 'but you can remove your own');

-- Deleting takes everything with it --------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('b1'), format($$select public.create_memory(%L, 'Gone soon', 'x', null, null, jsonb_build_array(pg_temp.photo('B','b1','g')))$$, tests.uid('mem-b')));
select tests.try_as(tests.uid('b2'), format($$insert into public.memory_favourites (memory_id, relationship_id, user_id) values (%L, %L, %L)$$, tests.uid('mem-b'), (select id from ids where name = 'B'), tests.uid('b2')));
select is(tests.try_as(tests.uid('b1'), format($$delete from public.memories where id = %L$$, tests.uid('mem-b'))), 'ok', 'the maker can delete a memory');
select is((select count(*)::int from public.memories where id = tests.uid('mem-b')) + (select count(*)::int from public.memory_media where memory_id = tests.uid('mem-b')) + (select count(*)::int from public.memory_favourites where memory_id = tests.uid('mem-b')), 0, 'and its photos and hearts go with it');

-- When the maker's account is deleted, the memory stays for their partner ---------------------------------------------------
select tests.try_as(tests.uid('b2'), format($$select public.create_memory(%L, 'Ours', null, null, null, '[]')$$, tests.uid('mem-b2')));
delete from auth.users where id = tests.uid('b2');
select is((select count(*)::int from public.memories where id = tests.uid('mem-b2')), 1, 'a memory outlives its maker''s account');
select is((select author_id from public.memories where id = tests.uid('mem-b2')), null::uuid, 'no longer attributed to anyone');

-- Ended spaces: readable for a while, never writable ---------------------------------------------------------------------------
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('a1')));
select tests.call_as(tests.uid('a1'), 'select public.leave_relationship()');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.memories'), 1::bigint, 'after the space ends the partner can still read the memories');
select tests.try_as(tests.uid('a2'), format($$update public.memories set caption = 'after the end' where id = %L$$, tests.uid('mem-a')));
select is((select caption from public.memories where id = tests.uid('mem-a')), 'Best day. (a2)', 'but cannot change them');
select is(tests.try_as(tests.uid('a2'), $$select public.create_memory(null, 'new', null, null, null, '[]')$$), 'not_in_space', 'or make new ones');

select * from finish();
rollback;
