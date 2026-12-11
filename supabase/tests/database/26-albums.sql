-- Albums: shared by the two of you, never copying a memory, and never deleting one.
begin;
select plan(21);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.id(n integer) returns uuid language sql as $$ select md5('klin-album:' || n)::uuid $$;
grant execute on function pg_temp.rel(text), pg_temp.id(integer) to public;
-- Memory 1 and 2 in space A, memory 3 in space B.
select tests.sudo(format($q$insert into public.memories (id, relationship_id, author_id, title, happened_on) values
  (%L, %L, %L, 'Lagos', current_date), (%L, %L, %L, 'Jos', current_date), (%L, %L, %L, 'Elsewhere', current_date)$q$,
  pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'), pg_temp.id(2), pg_temp.rel('A'), tests.uid('a2'), pg_temp.id(3), pg_temp.rel('B'), tests.uid('b1')));

select is(tests.try_as(tests.uid('a1'), format($q$insert into public.albums (id, relationship_id, author_id, title) values (%L, %L, %L, 'Trips')$q$, pg_temp.id(10), pg_temp.rel('A'), tests.uid('a1'))), 'ok', 'you can make an album');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.albums'), 1::bigint, 'your partner sees it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.albums'), 0::bigint, 'another couple does not');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.albums (relationship_id, author_id, title) values (%L, %L, '   ')$q$, pg_temp.rel('A'), tests.uid('a1'))), '%albums_title_check%', 'an album needs a name');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.albums (relationship_id, author_id, title) values (%L, %L, %L)$q$, pg_temp.rel('A'), tests.uid('a1'), repeat('x', 61))), '%albums_title_check%', 'and a name of 60 characters or fewer');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.albums (relationship_id, author_id, title) values (%L, %L, 'Forged')$q$, pg_temp.rel('A'), tests.uid('a2'))), '%row-level security%', 'you cannot make one in your partner''s name');
select alike(tests.try_as(tests.uid('s'), format($q$insert into public.albums (relationship_id, author_id, title) values (%L, %L, 'Nope')$q$, pg_temp.rel('A'), tests.uid('s'))), '%row-level security%', 'a stranger cannot make one in your space');
select is(tests.try_as(tests.uid('a2'), format($q$update public.albums set title = 'Our trips' where id = %L$q$, pg_temp.id(10))), 'ok', 'either of you can rename it');
select is((select title from public.albums where id = pg_temp.id(10)), 'Our trips', '...and the new name is kept');

select is(tests.try_as(tests.uid('a1'), format($q$insert into public.album_memories (album_id, memory_id, relationship_id, added_by) values (%L, %L, %L, %L)$q$, pg_temp.id(10), pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'))), 'ok', 'you can add a memory');
select is(tests.try_as(tests.uid('a2'), format($q$insert into public.album_memories (album_id, memory_id, relationship_id, added_by) values (%L, %L, %L, %L)$q$, pg_temp.id(10), pg_temp.id(2), pg_temp.rel('A'), tests.uid('a2'))), 'ok', 'your partner can add one too');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.album_memories (album_id, memory_id, relationship_id, added_by) values (%L, %L, %L, %L)$q$, pg_temp.id(10), pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'))), '%album_memories_pkey%', 'a memory goes in an album once');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.album_memories (album_id, memory_id, relationship_id, added_by) values (%L, %L, %L, %L)$q$, pg_temp.id(10), pg_temp.id(3), pg_temp.rel('A'), tests.uid('a1'))), '%foreign key%', 'a memory from another couple cannot be added');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.album_memories'), 2::bigint, 'you both see what is in it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.album_memories'), 0::bigint, 'another couple sees nothing');

select is(tests.try_as(tests.uid('a2'), format($q$delete from public.album_memories where album_id = %L and memory_id = %L$q$, pg_temp.id(10), pg_temp.id(1))), 'ok', 'either of you can take a memory out');
select is((select count(*) from public.memories where id = pg_temp.id(1)), 1::bigint, '...and the memory itself is still there');
select tests.try_as(tests.uid('a2'), format($q$delete from public.albums where id = %L$q$, pg_temp.id(10)));
select is((select count(*) from public.albums where id = pg_temp.id(10)), 1::bigint, 'only the one who made an album can delete it');
select tests.try_as(tests.uid('a2'), format($q$delete from public.memories where id = %L$q$, pg_temp.id(2)));
select is((select count(*) from public.album_memories where memory_id = pg_temp.id(2)), 0::bigint, 'deleting a memory takes it out of its albums');
select tests.try_as(tests.uid('a1'), format($q$delete from public.albums where id = %L$q$, pg_temp.id(10)));
select is((select count(*) from public.albums where id = pg_temp.id(10)), 0::bigint, 'the maker can delete the album');
select is((select count(*) from public.memories where id = pg_temp.id(1)), 1::bigint, '...and deleting an album never deletes a memory');
select * from finish();
rollback;
