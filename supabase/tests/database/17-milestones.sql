-- Milestones and the timeline: shared dates for the two of them, and a story read from what they already share.
begin;
select plan(29);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.mk(p_by text, p_title text, p_date text, p_couple text default 'A', p_kind text default 'anniversary') returns text language sql as $$
  select format('insert into public.milestones (relationship_id, author_id, kind, title, on_date, repeats_yearly) values (%L, %L, %L, %L, %L, true)', pg_temp.rel(p_couple), tests.uid(p_by), p_kind, p_title, p_date)
$$;
grant execute on function pg_temp.rel(text), pg_temp.mk(text, text, text, text, text) to public;

-- Milestones ----------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.mk('a1', 'The day we met', '2021-03-20')), 'ok', 'a milestone can be added');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mk('a1', '  ', '2021-03-20')), '%check%', 'it needs a title');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mk('a1', 'Odd kind', '2021-03-20', 'A', 'party')), '%check%', 'its kind must be one of the known ones');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mk('a1', 'Too long ago', '1800-01-01')), '%check%', 'the date has to be a sensible one');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mk('a2', 'In their name', '2021-03-20')), '%row-level security%', 'nobody can add one in their partner''s name');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mk('a1', 'Elsewhere', '2021-03-20', 'B')), '%row-level security%', 'or into another couple''s space');
select alike(tests.try_as(tests.uid('s'), pg_temp.mk('s', 'Nowhere', '2021-03-20')), '%row-level security%', 'or with no space');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.milestones'), 1::bigint, 'the partner sees it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.milestones'), 0::bigint, 'another couple does not');
select is(tests.try_as(tests.uid('a2'), 'update public.milestones set title = ''The day we met, properly'', note = ''Rain.'' where title = ''The day we met'''), 'ok', 'either of them can reword it');
select alike(tests.try_as(tests.uid('a1'), 'update public.milestones set author_id = ' || quote_literal(tests.uid('a2')) || ' where title like ''The day%'''), '%permission denied%', 'it cannot be handed to someone else');
select alike(tests.try_as(tests.uid('a1'), 'update public.milestones set relationship_id = ' || quote_literal(pg_temp.rel('B')) || ' where title like ''The day%'''), '%permission denied%', 'or moved to another space');
select alike(tests.try_as(tests.uid('a1'), 'update public.milestones set note = repeat(''x'', 301) where title like ''The day%'''), '%check%', 'a note has a limit');
select is(tests.try_as(tests.uid('a2'), 'delete from public.milestones where title like ''The day%'''), 'ok', 'a delete by the partner runs but...');
select is((select count(*)::int from public.milestones), 1, '...changes nothing: only the person who added it can remove it');
select is(tests.try_as(tests.uid('a1'), 'delete from public.milestones where title like ''The day%'''), 'ok', 'its author can remove it');
select is((select count(*)::int from public.milestones), 0, 'and it is gone');

select tests.sudo('insert into public.milestones (relationship_id, author_id, kind, title, on_date) select ' || quote_literal(pg_temp.rel('A')) || ', ' || quote_literal(tests.uid('a1')) || ', ''custom'', ''Filler '' || g, date ''2022-01-01'' + g from generate_series(1, 60) g');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mk('a1', 'One too many', '2022-06-01')), '%limit_reached%', 'a space holds sixty, and no more');
select tests.sudo('delete from public.milestones');

-- Author gone: the milestone stays and either of them may tidy it
select tests.sudo('insert into public.milestones (relationship_id, author_id, kind, title, on_date) values (' || quote_literal(pg_temp.rel('A')) || ', null, ''custom'', ''Orphaned'', date ''2022-02-02'')');
select is(tests.try_as(tests.uid('a2'), 'delete from public.milestones where title = ''Orphaned'''), 'ok', 'a milestone whose author has gone can be removed by either partner');
select is((select count(*)::int from public.milestones), 0, 'and it is gone');

-- The timeline ----------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo($q$
  insert into public.milestones (relationship_id, author_id, kind, title, on_date) values (
    $q$ || quote_literal(pg_temp.rel('A')) || $q$, $q$ || quote_literal(tests.uid('a1')) || $q$, 'first_date', 'First date', date '2021-03-20');
  insert into public.memories (relationship_id, author_id, title, happened_on, place_name) values (
    $q$ || quote_literal(pg_temp.rel('A')) || $q$, $q$ || quote_literal(tests.uid('a2')) || $q$, 'The long dinner', date '2026-11-12', 'Lagos');
  insert into public.bucket_list_items (relationship_id, author_id, title, category) values (
    $q$ || quote_literal(pg_temp.rel('A')) || $q$, $q$ || quote_literal(tests.uid('a1')) || $q$, 'See the plateau', 'travel');
  update public.bucket_list_items set completed_at = timestamptz '2026-10-03 12:00+00' where title = 'See the plateau';
  insert into public.calendar_events (relationship_id, author_id, title, starts_on, ends_on, visibility) values
    ($q$ || quote_literal(pg_temp.rel('A')) || $q$, $q$ || quote_literal(tests.uid('a1')) || $q$, 'Dinner at Zuma', date '2026-09-01', date '2026-09-01', 'shared'),
    ($q$ || quote_literal(pg_temp.rel('A')) || $q$, $q$ || quote_literal(tests.uid('a1')) || $q$, 'Surprise for her', date '2026-09-02', date '2026-09-02', 'private'),
    ($q$ || quote_literal(pg_temp.rel('A')) || $q$, $q$ || quote_literal(tests.uid('a1')) || $q$, 'Not yet', current_date + 30, current_date + 30, 'shared');
  insert into public.memories (relationship_id, author_id, title, happened_on) values (
    $q$ || quote_literal(pg_temp.rel('B')) || $q$, $q$ || quote_literal(tests.uid('b1')) || $q$, 'Someone else''s', date '2026-11-13');
$q$);
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.timeline(%L)', pg_temp.rel('A'))), 4::bigint,
  'the timeline holds memories, milestones, finished bucket items and shared past events, and not a private event, a future one or another couple''s');
select tests.as_user(tests.uid('a1'));
create temp table tl as select kind, n from public.timeline(pg_temp.rel('A')) with ordinality t(kind, ref_id, title, detail, on_date, n);
select tests.reset();
select is((select string_agg(kind, ',' order by n) from tl), 'memory,bucket,event,milestone', 'it is newest first');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.timeline(%L) where title = ''Surprise for her''', pg_temp.rel('A'))), 0::bigint, 'your own private event stays out of it');
select is(tests.count_as(tests.uid('b1'), format('select 1 from public.timeline(%L)', pg_temp.rel('A'))), 0::bigint, 'another couple gets nothing, even when they ask for your space');
select is(tests.count_as(tests.uid('s'), format('select 1 from public.timeline(%L)', pg_temp.rel('A'))), 0::bigint, 'and a stranger gets nothing');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.timeline(%L, 2, 0)', pg_temp.rel('A'))), 2::bigint, 'a page can be shorter');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.timeline(%L, 2, 3)', pg_temp.rel('A'))), 1::bigint, 'and the next page picks up where it stopped');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.timeline(%L, 100000, -5)', pg_temp.rel('A'))), 4::bigint, 'silly page sizes are held to sensible ones');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.timeline(%L) where kind = ''bucket'' and on_date = date ''2026-10-03''', pg_temp.rel('A'))), 1::bigint, 'a finished bucket item sits on the day it was done');
select * from finish();
rollback;
