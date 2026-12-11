-- Anniversary: one push on the morning, for the right people, once a year; and memories from this day in earlier years.
begin;
select plan(17);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.id(n integer) returns uuid language sql as $$ select md5('klin-anniv:' || n)::uuid $$;
grant execute on function pg_temp.rel(text), pg_temp.id(integer) to public;
select tests.as_user(tests.uid('a1')); select public.register_device('ExponentPushToken[a1phone0123456789]', 'ios'); select tests.reset();
select tests.as_user(tests.uid('a2')); select public.register_device('ExponentPushToken[a2phone0123456789]', 'ios'); select tests.reset();
select tests.sudo('delete from public.push_outbox');
-- Couple A got together on 14 February 2023. a1 is in Lagos (UTC+1), a2 in Los Angeles (UTC-8). Couple B has no date.
select tests.sudo(format($q$update public.relationships set started_on = date '2023-02-14' where id = %L$q$, pg_temp.rel('A')));
select tests.sudo(format($q$update public.profiles set timezone = 'Africa/Lagos' where id = %L$q$, tests.uid('a1')));
select tests.sudo(format($q$update public.profiles set timezone = 'America/Los_Angeles' where id = %L$q$, tests.uid('a2')));

select is(private.enqueue_anniversaries(timestamptz '2026-02-14 06:30+00'), 0, 'at 7:30 in Lagos and the 13th in Los Angeles, nobody is told');
select is(private.enqueue_anniversaries(timestamptz '2026-02-14 07:00+00'), 1, 'at 8 in Lagos, the person in Lagos is told');
select is((select user_id from public.push_outbox where kind = 'anniversary'), tests.uid('a1'), '...and it is a1');
select is((select body from public.push_outbox where kind = 'anniversary'), '3 years together.', '...with the years');
select is((select data ->> 't' from public.push_outbox where kind = 'anniversary'), 'anniversary', '...and it opens the anniversary');
select is(private.enqueue_anniversaries(timestamptz '2026-02-14 07:30+00'), 0, 'running again in the same morning sends nothing twice');
select is(private.enqueue_anniversaries(timestamptz '2026-02-14 16:00+00'), 1, 'at 8 in Los Angeles, the other partner is told');
select is((select count(*) from public.push_outbox where kind = 'anniversary'), 2::bigint, 'each of them once');
select is(private.enqueue_anniversaries(timestamptz '2026-02-15 12:00+00'), 0, 'the next day, nobody is told');
select is(private.enqueue_anniversaries(timestamptz '2027-02-14 17:00+00'), 2, 'and a year later they are told again');
select is((select count(*) from public.push_outbox where kind = 'anniversary' and body = '4 years together.'), 2::bigint, '...with the new count');

-- A date this year or in the future never counts; a person who switched reminders off hears nothing.
select tests.sudo(format($q$update public.relationships set started_on = date '2028-02-14' where id = %L$q$, pg_temp.rel('A')));
select is(private.enqueue_anniversaries(timestamptz '2028-02-14 12:00+00'), 0, 'the day you got together is not its own anniversary');

-- A 29 February anniversary is kept on 28 February in years with no 29th, and on the 29th in leap years.
select tests.sudo(format($q$update public.relationships set started_on = date '2024-02-29' where id = %L$q$, pg_temp.rel('A')));
select is(private.enqueue_anniversaries(timestamptz '2031-02-28 17:00+00'), 2, 'a leap-day anniversary falls on 28 February in a year with no 29th');
select is(private.enqueue_anniversaries(timestamptz '2032-02-28 17:00+00'), 0, 'but not on the 28th of a leap year');
select is(private.enqueue_anniversaries(timestamptz '2032-02-29 17:00+00'), 2, 'it is on the 29th');

-- Memories on this day
select tests.sudo(format($q$insert into public.memories (id, relationship_id, author_id, title, happened_on) values
  (%L, %L, %L, 'Last year', date '2025-02-14'), (%L, %L, %L, 'Two years ago', date '2024-02-14'), (%L, %L, %L, 'Other day', date '2025-02-15'), (%L, %L, %L, 'Elsewhere', date '2025-02-14')$q$,
  pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'), pg_temp.id(2), pg_temp.rel('A'), tests.uid('a2'), pg_temp.id(3), pg_temp.rel('A'), tests.uid('a1'), pg_temp.id(4), pg_temp.rel('B'), tests.uid('b1')));
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.memories_on_day(%L, date '2026-02-14')$q$, pg_temp.rel('A'))), 2::bigint, 'memories from the same day in earlier years, and no others');
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.memories_on_day(%L, date '2025-02-14')$q$, pg_temp.rel('A'))), 1::bigint, 'only earlier years count, not the day itself');
select * from finish();
rollback;
