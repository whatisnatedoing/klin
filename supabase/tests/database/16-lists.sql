-- Shared lists, places and songs: shared planning for the two of them, closed to everyone else.
begin;
select plan(58);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.token(p text) returns text language sql as $$ select 'ExponentPushToken[' || p || '0123456789]' $$;
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.mklist(p_by text, p_title text, p_couple text default 'A') returns text language sql as $$
  select format('insert into public.shared_lists (relationship_id, author_id, title) values (%L, %L, %L)', pg_temp.rel(p_couple), tests.uid(p_by), p_title)
$$;
create function pg_temp.lid(p text) returns uuid language sql as $$ select id from public.shared_lists where title = p $$;
create function pg_temp.mkitem(p_by text, p_list text, p_body text, p_couple text default 'A') returns text language sql as $$
  select format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) values (%L, %L, %L, %L)', pg_temp.lid(p_list), pg_temp.rel(p_couple), tests.uid(p_by), p_body)
$$;
create function pg_temp.mkplace(p_by text, p_name text, p_couple text default 'A') returns text language sql as $$
  select format('insert into public.places (relationship_id, author_id, name, category) values (%L, %L, %L, ''food'')', pg_temp.rel(p_couple), tests.uid(p_by), p_name)
$$;
create function pg_temp.mksong(p_by text, p_title text, p_link text default null, p_couple text default 'A') returns text language sql as $$
  select format('insert into public.songs (relationship_id, author_id, title, link) values (%L, %L, %L, %L)', pg_temp.rel(p_couple), tests.uid(p_by), p_title, p_link)
$$;
grant execute on function pg_temp.token(text), pg_temp.rel(text), pg_temp.mklist(text, text, text), pg_temp.lid(text), pg_temp.mkitem(text, text, text, text),
  pg_temp.mkplace(text, text, text), pg_temp.mksong(text, text, text, text) to public;
select tests.as_user(tests.uid('a2')); select public.register_device(pg_temp.token('a2phone'), 'ios'); select tests.reset();

-- Lists -----------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.mklist('a1', 'Packing for Obudu')), 'ok', 'a list can be made');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mklist('a1', '  ')), '%check%', 'it needs a title');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mklist('a2', 'In their name')), '%row-level security%', 'nobody can make one in their partner''s name');
select alike(tests.try_as(tests.uid('b1'), pg_temp.mklist('b1', 'Elsewhere', 'A')), '%row-level security%', 'or in another couple''s space');
select alike(tests.try_as(tests.uid('s'), pg_temp.mklist('s', 'Nowhere')), '%row-level security%', 'or with no space');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.shared_lists'), 1::bigint, 'the partner sees it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.shared_lists'), 0::bigint, 'another couple does not');
select is(tests.try_as(tests.uid('a2'), 'update public.shared_lists set title = ''Packing for Obudu, rain edition'' where title = ''Packing for Obudu'''), 'ok', 'either of them can rename it');
select alike(tests.try_as(tests.uid('a1'), 'update public.shared_lists set author_id = ' || quote_literal(tests.uid('a2')) || ' where title like ''Packing%'''), '%permission denied%', 'it cannot be handed to someone else');
select is(tests.try_as(tests.uid('a2'), 'delete from public.shared_lists where title like ''Packing%'''), 'ok', 'a delete by the partner runs but...');
select is((select count(*)::int from public.shared_lists where title like 'Packing%'), 1, '...changes nothing: only the person who made the list can remove it');

-- Items --------------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) values (%L, %L, %L, %L)', (select id from public.shared_lists limit 1), pg_temp.rel('A'), tests.uid('a1'), 'Rain jackets')), 'ok', 'an item can be added');
select is(tests.try_as(tests.uid('a2'), format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) values (%L, %L, %L, %L)', (select id from public.shared_lists limit 1), pg_temp.rel('A'), tests.uid('a2'), 'Chargers')), 'ok', 'so can the partner');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) values (%L, %L, %L, %L)', (select id from public.shared_lists limit 1), pg_temp.rel('A'), tests.uid('a1'), ' ')), '%check%', 'an item needs words');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) values (%L, %L, %L, %L)', (select id from public.shared_lists limit 1), pg_temp.rel('A'), tests.uid('a2'), 'Forged')), '%row-level security%', 'nobody can add in their partner''s name');
select alike(tests.try_as(tests.uid('b1'), format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) values (%L, %L, %L, %L)', (select id from public.shared_lists limit 1), pg_temp.rel('B'), tests.uid('b1'), 'Sneaked in')), '%foreign key%', 'an item cannot point at another couple''s list');
select alike(tests.try_as(tests.uid('b1'), format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) values (%L, %L, %L, %L)', (select id from public.shared_lists limit 1), pg_temp.rel('A'), tests.uid('b1'), 'Sneaked in')), '%row-level security%', 'or claim to be in it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.shared_list_items'), 0::bigint, 'another couple sees no items');
select is(tests.try_as(tests.uid('a1'), 'update public.shared_list_items set body = ''Two rain jackets'' where body = ''Rain jackets'''), 'ok', 'an item can be reworded by either');
select alike(tests.try_as(tests.uid('a1'), 'update public.shared_list_items set list_id = gen_random_uuid() where body = ''Chargers'''), '%permission denied%', 'but not moved to another list');

-- Ticking: who and when come from the database ------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), 'update public.shared_list_items set checked_at = now() where body = ''Two rain jackets'''), 'ok', 'either can tick an item');
select is((select checked_by from public.shared_list_items where body = 'Two rain jackets'), tests.uid('a2'), 'the database records who ticked it');
select alike(tests.try_as(tests.uid('a1'), 'update public.shared_list_items set checked_by = ' || quote_literal(tests.uid('a1')) || ' where body = ''Chargers'''), '%permission denied%', 'the app cannot say someone else ticked it');
select is(tests.try_as(tests.uid('a1'), 'update public.shared_list_items set checked_at = now() + interval ''1 hour'' where body = ''Two rain jackets'''), 'ok', 'ticking again is harmless');
select is((select checked_by from public.shared_list_items where body = 'Two rain jackets'), tests.uid('a2'), 'and it keeps the first tick');
select is(tests.try_as(tests.uid('a1'), 'update public.shared_list_items set checked_at = null where body = ''Two rain jackets'''), 'ok', 'unticking works');
select is((select checked_by from public.shared_list_items where body = 'Two rain jackets'), null, 'and lets go of who ticked it');
select is(tests.try_as(tests.uid('a1'), 'delete from public.shared_list_items where body = ''Chargers'''), 'ok', 'either of them can clear an item');
select is((select count(*)::int from public.shared_list_items where body = 'Chargers'), 0, 'and it is gone');
select is((select count(*)::int from public.push_outbox where kind not in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment', 'letter_delivered', 'bucket_new', 'bucket_done', 'song_new')), 0, 'lists send no notifications of their own');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and body ilike '%list%'), 0, 'a tick on a list never pings anyone');

-- Ceiling ------------------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo(format('insert into public.shared_list_items (list_id, relationship_id, author_id, body) select %L, %L, %L, ''Filler '' || g from generate_series(1, 299) g', pg_temp.lid('Packing for Obudu, rain edition'), pg_temp.rel('A'), tests.uid('a1')));
select alike(tests.try_as(tests.uid('a1'), pg_temp.mkitem('a1', 'Packing for Obudu, rain edition', 'One too many')), '%limit_reached%', 'a list stops at 300 items');
select tests.sudo(format('insert into public.shared_lists (relationship_id, author_id, title) select %L, %L, ''Extra '' || g from generate_series(1, 29) g', pg_temp.rel('A'), tests.uid('a1')));
select alike(tests.try_as(tests.uid('a1'), pg_temp.mklist('a1', 'One too many')), '%limit_reached%', 'a space stops at 30 lists');

-- Deleting a list takes its items ------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), 'delete from public.shared_lists where title like ''Packing%'''), 'ok', 'the person who made it can delete the list');
select is((select count(*)::int from public.shared_list_items where body like 'Filler%' or body = 'Two rain jackets'), 0, 'and its items go with it');

-- Places ------------------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.mkplace('a1', 'The rooftop at Transcorp')), 'ok', 'a place can be added');
select alike(tests.try_as(tests.uid('a1'), 'insert into public.places (relationship_id, author_id, name, category) values (' || quote_literal(pg_temp.rel('A')) || ', ' || quote_literal(tests.uid('a1')) || ', ''x'', ''museum'')'), '%check%', 'its kind must be one we know');
select alike(tests.try_as(tests.uid('a1'), 'insert into public.places (relationship_id, author_id, name, status) values (' || quote_literal(pg_temp.rel('A')) || ', ' || quote_literal(tests.uid('a1')) || ', ''x'', ''been'')'), '%permission denied%', 'it starts as somewhere you want to go');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.places'), 1::bigint, 'the partner sees it');
select is(tests.count_as(tests.uid('b2'), 'select 1 from public.places'), 0::bigint, 'another couple does not');
select is(tests.try_as(tests.uid('a2'), 'update public.places set status = ''been'', visited_on = ''2026-11-28'' where name like ''The rooftop%'''), 'ok', 'either of them can mark it as been');
select alike(tests.try_as(tests.uid('a2'), 'update public.places set status = ''want'', visited_on = ''2026-11-28'' where name like ''The rooftop%'''), 'ok', 'moving it back runs...');
select is((select visited_on from public.places where name like 'The rooftop%'), null, '...and forgets the day you went');
select is(tests.try_as(tests.uid('a2'), 'delete from public.places where name like ''The rooftop%'''), 'ok', 'a delete by the partner runs but...');
select is((select count(*)::int from public.places), 1, '...only the person who added a place can remove it');

-- Songs --------------------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.mksong('a1', 'Slow Dancing in a Burning Room', 'https://music.example.com/track/123')), 'ok', 'a song can be shared with a link');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mksong('a1', 'Bad link', 'javascript:alert(1)')), '%check%', 'a link has to be https');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mksong('a1', 'Bad link', 'https://a b')), '%check%', 'with no spaces in it');
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'song_new'), 'Shared a song with you.', 'the partner is told a song is waiting, not which');
select is(tests.try_as(tests.uid('a2'), 'update public.songs set note = ''Mine now'''), 'ok', 'an edit by the partner runs but...');
select is((select note from public.songs), null, '...what the other wrote is theirs: it changed nothing');
select is(tests.try_as(tests.uid('a2'), 'select public.set_song_ours(id, true) from public.songs'), 'ok', 'either of them can say a song is ours');
select is((select ours from public.songs), true, 'and it is');
select alike(tests.try_as(tests.uid('b1'), 'select public.set_song_ours(' || quote_literal((select id from public.songs)) || ', true)'), '%not_found%', 'another couple cannot touch it');
select alike(tests.try_as(tests.uid('a1'), 'update public.songs set ours = false'), '%permission denied%', 'ours is not set by a plain update');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.songs'), 0::bigint, 'another couple sees no songs');

-- When someone leaves --------------------------------------------------------------------------------------------------------------------------------------
delete from public.profiles where id = tests.uid('a1');
select is((select count(*)::int from public.songs) + (select count(*)::int from public.places), 2, 'songs and places stay when the author''s account is removed');
select is(tests.try_as(tests.uid('a2'), 'delete from public.songs'), 'ok', 'and then either of the two can remove them');

select * from finish();
rollback;
