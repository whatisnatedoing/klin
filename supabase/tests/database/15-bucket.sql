-- Bucket list and date ideas: a shared list either of you can tick off, where only the person who added an item can remove it.
begin;
select plan(34);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.token(p text) returns text language sql as $$ select 'ExponentPushToken[' || p || '0123456789]' $$;
create function pg_temp.item(p_by text, p_title text, p_couple text default 'A', p_category text default 'travel') returns text language sql as $$
  select format('insert into public.bucket_list_items (relationship_id, author_id, title, category) values (%L, %L, %L, %L)', (select id from ids where name = p_couple), tests.uid(p_by), p_title, p_category)
$$;
create function pg_temp.bid(p text) returns uuid language sql as $$ select id from public.bucket_list_items where title = p $$;
grant execute on function pg_temp.token(text), pg_temp.item(text, text, text, text), pg_temp.bid(text) to public;
select tests.as_user(tests.uid('a2')); select public.register_device(pg_temp.token('a2phone'), 'ios'); select tests.reset();
select tests.as_user(tests.uid('a1')); select public.register_device(pg_temp.token('a1phone'), 'ios'); select tests.reset();

-- The ideas ------------------------------------------------------------------------------------------------------------------------
select cmp_ok(tests.count_as(tests.uid('a1'), 'select 1 from public.date_ideas'), '>=', 60::bigint, 'there is a shelf of ideas to read');
select is(tests.count_as(tests.uid('a1'), 'select distinct category from public.date_ideas'), 10::bigint, 'across all ten kinds');
select alike(tests.try_as(tests.uid('a1'), 'insert into public.date_ideas (title, description, category) values (''x'', ''y'', ''games'')'), '%permission denied%', 'nobody signed in can add to it');
select alike(tests.try_as(tests.uid('a1'), 'update public.date_ideas set title = ''x'''), '%permission denied%', 'or change it');
select tests.sudo('update public.date_ideas set active = false where title = ''Sunrise walk''');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.date_ideas where title = ''Sunrise walk'''), 0::bigint, 'an idea that is switched off is not shown');

-- Adding -------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.item('a1', 'See the northern lights')), 'ok', 'an item can be added');
select alike(tests.try_as(tests.uid('a1'), pg_temp.item('a1', '  ')), '%check%', 'it needs a title');
select alike(tests.try_as(tests.uid('a1'), pg_temp.item('a1', 'x', 'A', 'revenge')), '%check%', 'and a category that exists');
select alike(tests.try_as(tests.uid('a1'), pg_temp.item('a2', 'In their name')), '%row-level security%', 'nobody can add in their partner''s name');
select alike(tests.try_as(tests.uid('b1'), pg_temp.item('b1', 'Elsewhere', 'A')), '%row-level security%', 'or into another couple''s space');
select alike(tests.try_as(tests.uid('s'), pg_temp.item('s', 'Nowhere')), '%row-level security%', 'or without a space');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.bucket_list_items (relationship_id, author_id, title, completed_at) values (%L, %L, ''Already done'', now())', (select id from ids where name = 'A'), tests.uid('a1'))), '%permission denied%', 'an item starts undone (completion is not set on creation)');
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'bucket_new'), 'Added something to your bucket list.', 'the partner is told something was added, not what');

-- Shared by both ---------------------------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.bucket_list_items'), 1::bigint, 'the partner sees it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.bucket_list_items'), 0::bigint, 'another couple does not');
select is(tests.try_as(tests.uid('a2'), 'update public.bucket_list_items set description = ''Tromsø, in February.'', target_on = ''2027-02-10'' where title = ''See the northern lights'''), 'ok', 'either of them can edit it');
select is((select description from public.bucket_list_items where title = 'See the northern lights'), 'Tromsø, in February.', 'and it took');

-- Ticking off -------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), 'update public.bucket_list_items set completed_at = now() where title = ''See the northern lights'''), 'ok', 'either of them can tick it off');
select is((select body from public.push_outbox where user_id = tests.uid('a1') and kind = 'bucket_done'), 'Ticked something off your bucket list.', 'the other is told, not what');
select is(tests.try_as(tests.uid('a2'), 'update public.bucket_list_items set completed_at = null where title = ''See the northern lights'''), 'ok', 'and untick it');
select is(tests.try_as(tests.uid('a2'), 'update public.bucket_list_items set completed_at = now() where title = ''See the northern lights'''), 'ok', 'and tick it again');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a1') and kind = 'bucket_done'), 1, 'without telling them twice');

-- A memory for it ---------------------------------------------------------------------------------------------------------------------------
select tests.sudo(format($$insert into public.memories (relationship_id, author_id, title) values (%L, %L, 'Tromsø')$$, (select id from ids where name = 'A'), tests.uid('a1')));
select tests.sudo(format($$insert into public.memories (relationship_id, author_id, title) values (%L, %L, 'Elsewhere')$$, (select id from ids where name = 'B'), tests.uid('b1')));
select is(tests.try_as(tests.uid('a1'), format('update public.bucket_list_items set completion_memory_id = %L where title = ''See the northern lights''', (select id from public.memories where title = 'Tromsø'))), 'ok', 'a memory from your space can be attached to a finished item');
select alike(tests.try_as(tests.uid('a1'), format('update public.bucket_list_items set completion_memory_id = %L where title = ''See the northern lights''', (select id from public.memories where title = 'Elsewhere'))), '%foreign key%', 'one from another space cannot');
select is(tests.try_as(tests.uid('a2'), 'update public.bucket_list_items set completed_at = null where title = ''See the northern lights'''), 'ok', 'unticking');
select is((select completion_memory_id from public.bucket_list_items where title = 'See the northern lights'), null, 'lets go of the memory');
select tests.try_as(tests.uid('a1'), format('update public.bucket_list_items set completion_memory_id = %L where title = ''See the northern lights''', (select id from public.memories where title = 'Tromsø')));
select is((select completion_memory_id from public.bucket_list_items where title = 'See the northern lights'), null, 'a memory cannot be attached to an item that is not done');

-- Removing -------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), 'delete from public.bucket_list_items where title = ''See the northern lights'''), 'ok', 'a partner''s attempt to delete your item');
select is((select count(*)::int from public.bucket_list_items where title = 'See the northern lights'), 1, 'removes nothing');
select alike(tests.try_as(tests.uid('a1'), 'update public.bucket_list_items set author_id = ' || quote_literal(tests.uid('a2')) || ' where title = ''See the northern lights'''), '%permission denied%', 'an item cannot be handed to someone else');
select tests.sudo(pg_temp.item('a2', 'Learn to dance'));
select is(tests.try_as(tests.uid('a2'), 'delete from public.bucket_list_items where title = ''Learn to dance'''), 'ok', 'the person who added an item can delete it');
select is((select count(*)::int from public.bucket_list_items where title = 'Learn to dance'), 0, 'and it is gone');

-- When someone leaves --------------------------------------------------------------------------------------------------------------------------------
delete from public.profiles where id = tests.uid('a1');
select is((select count(*)::int from public.bucket_list_items where title = 'See the northern lights'), 1, 'an item stays when its author''s account is removed');
select is(tests.try_as(tests.uid('a2'), 'delete from public.bucket_list_items where title = ''See the northern lights'''), 'ok', 'and then either of the two can delete it');

select * from finish();
rollback;
