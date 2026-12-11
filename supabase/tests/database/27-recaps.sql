-- Recaps: counts of what you share, over a range of days. Never what was said, never anything private.
begin;
select plan(19);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.id(n integer) returns uuid language sql as $$ select md5('klin-recap:' || n)::uuid $$;
grant execute on function pg_temp.rel(text), pg_temp.id(integer) to public;
-- What a1 gets back for October 2026. "where" says what must be true of the one row.
create function pg_temp.october(p_where text, p_as text default 'a1') returns text language sql as $$
  select format($q$select 1 from public.recap(%L, date '2026-10-01', date '2026-10-31') r where %s$q$, pg_temp.rel('A'), p_where)
$$;
grant execute on function pg_temp.october(text, text) to public;

-- Space A: two memories in October (one outside), photos, a video, hearts.
select tests.sudo(format($q$insert into public.memories (id, relationship_id, author_id, title, happened_on) values
  (%L, %L, %L, 'Lagos', date '2026-10-05'), (%L, %L, %L, null, date '2026-10-20'), (%L, %L, %L, 'September', date '2026-09-20')$q$,
  pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'), pg_temp.id(2), pg_temp.rel('A'), tests.uid('a2'), pg_temp.id(3), pg_temp.rel('A'), tests.uid('a1')));
select tests.sudo(format($q$insert into public.memory_media (memory_id, relationship_id, position, kind, storage_path, thumb_path, duration_ms, mime_type, size_bytes) values
  (%1$L, %2$L, 0, 'image', %2$L::text || '/x/1.jpg', null, null, 'image/jpeg', 1000), (%1$L, %2$L, 1, 'image', %2$L::text || '/x/2.jpg', null, null, 'image/jpeg', 1000),
  (%1$L, %2$L, 2, 'video', %2$L::text || '/x/3.mp4', %2$L::text || '/x/3.jpg', 9000, 'video/mp4', 1000), (%3$L, %2$L, 0, 'image', %2$L::text || '/x/4.jpg', null, null, 'image/jpeg', 1000)$q$,
  pg_temp.id(1), pg_temp.rel('A'), pg_temp.id(3)));
select tests.sudo(format($q$insert into public.memory_favourites (memory_id, relationship_id, user_id) values
  (%1$L, %2$L, %3$L), (%1$L, %2$L, %4$L), (%5$L, %2$L, %3$L)$q$, pg_temp.id(1), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2'), pg_temp.id(2)));
-- Bucket list, places, events, a milestone.
select tests.sudo(format($q$insert into public.bucket_list_items (relationship_id, title, completed_at) values
  (%1$L, 'Done in October', timestamptz '2026-10-10 12:00+00'), (%1$L, 'Done in November', timestamptz '2026-11-02 12:00+00'), (%1$L, 'Not done', null)$q$, pg_temp.rel('A')));
select tests.sudo(format($q$insert into public.places (relationship_id, name, status, visited_on) values
  (%1$L, 'Jos', 'been', date '2026-10-12'), (%1$L, 'Obudu', 'want', null)$q$, pg_temp.rel('A')));
select tests.sudo(format($q$insert into public.calendar_events (relationship_id, title, visibility, starts_on, ends_on, recurrence) values
  (%1$L, 'Dinner', 'shared', date '2026-10-08', date '2026-10-08', null), (%1$L, 'Secret', 'private', date '2026-10-09', date '2026-10-09', null),
  (%1$L, 'Weekly', 'shared', date '2026-10-03', date '2026-10-03', 'weekly'), (%1$L, 'Hike', 'shared', date '2026-10-15', date '2026-10-15', null)$q$, pg_temp.rel('A')));
select tests.sudo(format($q$insert into public.milestones (relationship_id, title, on_date) values (%L, 'A day', date '2026-10-14')$q$, pg_temp.rel('A')));
-- Messages: three live ones on two days, one deleted, one system, one outside the range.
select tests.sudo(format($q$insert into public.messages (client_id, conversation_id, relationship_id, kind, body, created_at)
  select gen_random_uuid(), c.id, c.relationship_id, v.k::public.message_kind, v.b, v.t::timestamptz
    from public.conversations c, (values ('text', 'hello', '2026-10-05 08:00+00'), ('text', 'hi', '2026-10-05 09:00+00'), ('text', 'again', '2026-10-06 09:00+00'),
         ('system', 'You are connected', '2026-10-07 09:00+00'), ('text', 'old', '2026-09-30 09:00+00')) v (k, b, t) where c.relationship_id = %L$q$, pg_temp.rel('A')));
select tests.sudo(format($q$insert into public.messages (client_id, conversation_id, relationship_id, kind, body, deleted_at, created_at)
  select gen_random_uuid(), c.id, c.relationship_id, 'text', null, now(), timestamptz '2026-10-06 10:00+00' from public.conversations c where c.relationship_id = %L$q$, pg_temp.rel('A')));
-- Space B has things in October too; they must never show up for A.
select tests.sudo(format($q$insert into public.memories (id, relationship_id, author_id, title, happened_on) values (%L, %L, %L, 'Elsewhere', date '2026-10-06')$q$, pg_temp.id(9), pg_temp.rel('B'), tests.uid('b1')));

select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.memories = 2')), 1::bigint, 'counts the memories in the range, not outside it');
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.photos = 2 and r.videos = 1')), 1::bigint, 'counts photos and videos of those memories');
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.hearted = 2')), 1::bigint, 'counts memories that have a heart');
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.recap(%L, date '2026-10-01', date '2026-10-31') r where r.top_memory_id = %L and r.top_memory_title = 'Lagos'$q$, pg_temp.rel('A'), pg_temp.id(1))), 1::bigint, 'the most hearted memory is the one to look back on');
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.bucket_done = 1')), 1::bigint, 'counts what you ticked off, by the day you did');
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.places_visited = 1')), 1::bigint, 'counts places you went, not places you want to go');
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.shared_events = 2')), 1::bigint, 'counts shared events that happened, not private or repeating ones');
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.milestones = 1')), 1::bigint, 'counts milestones');
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.messages = 3 and r.days_talked = 2')), 1::bigint, 'counts messages and days, leaving out deleted and system ones');
select is(tests.count_as(tests.uid('a2'), pg_temp.october('r.memories = 2 and r.messages = 3')), 1::bigint, 'your partner sees the same recap');

select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.recap(%L, date '2026-01-01', date '2026-01-31') r where r.memories = 0 and r.messages = 0 and r.top_memory_id is null$q$, pg_temp.rel('A'))), 1::bigint, 'a quiet stretch is zeros, not an error');
select alike(tests.try_as(tests.uid('b1'), format($q$select * from public.recap(%L, date '2026-10-01', date '2026-10-31')$q$, pg_temp.rel('A'))), '%not_found%', 'another couple cannot recap your space');
select alike(tests.try_as(tests.uid('s'), format($q$select * from public.recap(%L, date '2026-10-01', date '2026-10-31')$q$, pg_temp.rel('A'))), '%not_found%', 'a stranger cannot either');
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, date '2026-10-31', date '2026-10-01')$q$, pg_temp.rel('A'))), '%invalid_date%', 'the end cannot come before the start');
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, date '2024-01-01', date '2026-01-01')$q$, pg_temp.rel('A'))), '%invalid_date%', 'a range is a year at most');
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, current_date, current_date + 30)$q$, pg_temp.rel('A'))), '%invalid_date%', 'it cannot look into the future');
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, null, date '2026-10-31')$q$, pg_temp.rel('A'))), '%invalid_date%', 'it needs both dates');

-- A space that has ended can still be recapped while it can be read.
select tests.sudo(format($q$update public.relationships set status = 'ended', ended_at = now() where id = %L$q$, pg_temp.rel('A')));
select is(tests.count_as(tests.uid('a1'), pg_temp.october('r.memories = 2')), 1::bigint, 'during the 30 days of reading, the recap still opens');
select tests.sudo(format($q$update public.relationships set ended_at = now() - interval '31 days' where id = %L$q$, pg_temp.rel('A')));
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, date '2026-10-01', date '2026-10-31')$q$, pg_temp.rel('A'))), '%not_found%', 'after the 30 days it is gone');
select * from finish();
rollback;
