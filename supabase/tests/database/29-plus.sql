-- Klin Plus: who has it, what it covers, and the limits on each plan. Money is handled elsewhere; the database only hears the result.
begin;
select plan(39);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.id(n integer) returns uuid language sql as $$ select md5('klin-plus:' || n)::uuid $$;
-- Apply an event for a user: status, days left (negative = already over), event number (later number = later event).
create function pg_temp.sub(u text, st text, days integer, n integer) returns boolean language sql as $$
  select public.apply_subscription_event(tests.uid(u), 'klin_plus_monthly', 'app_store', st, now() + make_interval(days => days), null, 'evt-' || n, 'TEST', timestamptz '2026-12-01 00:00+00' + make_interval(mins => n), 'sandbox')
$$;
create function pg_temp.plan_of(u text) returns text language sql as $$ select plan from (select (public.my_plan(pg_temp.rel('A'))).*) x $$;
grant execute on function pg_temp.rel(text), pg_temp.id(integer), pg_temp.sub(text, text, integer, integer), pg_temp.plan_of(text) to public;

-- The two plans -----------------------------------------------------------------------------------------------------------------------------
select is((select count(*) from public.plan_limits), 2::bigint, 'there are two plans');
select is((select memory_storage_mb from public.plan_limits where plan = 'free'), 1024, 'free has 1 GB of memories');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.plan_limits'), 2::bigint, 'anyone signed in can read what the plans include');
select alike(tests.try_as(tests.uid('a1'), $q$update public.plan_limits set memory_storage_mb = 99999 where plan = 'free'$q$), '%permission denied%', 'but nobody can change them from the app');

-- Starting on free ---------------------------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'free' and p.covered_by is null and p.albums_max = 5 and p.recap_days_max = 62 and p.memory_limit_bytes = 1073741824$q$, pg_temp.rel('A'))), 1::bigint, 'a new space is on free');
select alike(tests.try_as(tests.uid('b1'), format($q$select * from public.my_plan(%L)$q$, pg_temp.rel('A'))), '%not_found%', 'another couple cannot ask about your plan');
select alike(tests.try_as(tests.uid('s'), format($q$select * from public.my_plan(%L)$q$, pg_temp.rel('A'))), '%not_found%', 'nor can a stranger');

-- Buying -------------------------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), format($q$select public.apply_subscription_event(%L, 'p', 'app_store', 'active', now() + interval '30 days', null, 'x', 'TEST', now(), 'production')$q$, tests.uid('a1'))), '%permission denied%', 'nobody can give themselves Plus from the app');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.subscriptions (user_id, product_id, store, status, current_period_end, last_event_id, last_event_type, last_event_at) values (%L, 'p', 'app_store', 'active', now() + interval '30 days', 'x', 'T', now())$q$, tests.uid('a1'))), '%permission denied%', 'or write the table directly');
select is(pg_temp.sub('a1', 'active', 30, 1), true, 'the webhook records a purchase');
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'plus' and p.covered_by = 'you' and p.albums_max = 20 and p.recap_days_max = 366 and p.memory_limit_bytes = 26843545600$q$, pg_temp.rel('A'))), 1::bigint, 'the buyer is on Plus');
select is(tests.count_as(tests.uid('a2'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'plus' and p.covered_by = 'partner'$q$, pg_temp.rel('A'))), 1::bigint, 'and their partner is covered too');
select is(tests.count_as(tests.uid('b1'), format($q$select 1 from public.my_plan(%L) p$q$, pg_temp.rel('B'))), 1::bigint, 'another couple is unaffected...');
select is(tests.count_as(tests.uid('b1'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'free'$q$, pg_temp.rel('B'))), 1::bigint, '...and still on free');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.subscriptions'), 1::bigint, 'you can see your own subscription');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.subscriptions'), 0::bigint, 'your partner cannot see what you bought');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.subscriptions'), 0::bigint, 'nor can anyone else');

-- Events out of order, twice, or for nobody ------------------------------------------------------------------------------------------------
select is(pg_temp.sub('a1', 'active', 30, 1), false, 'the same event again changes nothing');
select is(pg_temp.sub('a1', 'expired', -1, 0), false, 'an older event that arrives late changes nothing');
select is((select status from public.subscriptions where user_id = tests.uid('a1')), 'active', '...so it is still active');
select is(public.apply_subscription_event(gen_random_uuid(), 'p', 'app_store', 'active', now() + interval '30 days', null, 'z', 'TEST', now(), 'production'), false, 'an event for someone who does not exist is ignored');

-- Cancelling lasts to the end of what was paid for ---------------------------------------------------------------------------------------
select is(pg_temp.sub('a1', 'cancelled', 10, 2), true, 'cancelling is recorded');
select is(tests.count_as(tests.uid('a2'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'plus'$q$, pg_temp.rel('A'))), 1::bigint, 'and Plus lasts until the paid time is up');
select is(pg_temp.sub('a1', 'billing_retry', 3, 3), true, 'a failed payment is recorded');
select is(tests.count_as(tests.uid('a2'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'plus'$q$, pg_temp.rel('A'))), 1::bigint, 'and the grace period keeps Plus');
select is(pg_temp.sub('a1', 'expired', -1, 4), true, 'then it expires');
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'free'$q$, pg_temp.rel('A'))), 1::bigint, 'and the space is back on free');
select is(pg_temp.sub('a2', 'active', 30, 5), true, 'your partner can buy it instead');
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'plus' and p.covered_by = 'partner'$q$, pg_temp.rel('A'))), 1::bigint, 'and it covers you');
select is(pg_temp.sub('a2', 'refunded', 30, 6), true, 'a refund is recorded');
select is(tests.count_as(tests.uid('a1'), format($q$select 1 from public.my_plan(%L) p where p.plan = 'free'$q$, pg_temp.rel('A'))), 1::bigint, 'a refund ends Plus straight away, whatever time was left');

-- The limits -----------------------------------------------------------------------------------------------------------------------------------
-- Ten memories of 100 MB fit in 1 GB; the eleventh does not.
insert into public.memories (id, relationship_id, author_id, happened_on)
  select pg_temp.id(100 + g), pg_temp.rel('A'), tests.uid('a1'), current_date from generate_series(1, 11) g;
insert into public.memory_media (memory_id, relationship_id, position, kind, storage_path, mime_type, size_bytes)
  select pg_temp.id(100 + g), pg_temp.rel('A'), 0, 'image', pg_temp.rel('A')::text || '/x/' || g || '.jpg', 'image/jpeg', 104857600 from generate_series(1, 10) g;
select throws_ok(format($q$insert into public.memory_media (memory_id, relationship_id, position, kind, storage_path, mime_type, size_bytes) values (%L, %L, 0, 'image', %L, 'image/jpeg', 104857600)$q$, pg_temp.id(111), pg_temp.rel('A'), pg_temp.rel('A')::text || '/x/11.jpg'), '23514', 'storage_full', 'free stops at 1 GB of memories');
select pg_temp.sub('a1', 'active', 30, 7);
select lives_ok(format($q$insert into public.memory_media (memory_id, relationship_id, position, kind, storage_path, mime_type, size_bytes) values (%L, %L, 0, 'image', %L, 'image/jpeg', 104857600)$q$, pg_temp.id(111), pg_temp.rel('A'), pg_temp.rel('A')::text || '/x/11.jpg'), 'and Plus goes on');
select is(tests.count_as(tests.uid('a2'), format($q$select 1 from public.my_plan(%L) p where p.memory_used_bytes = 1153433600$q$, pg_temp.rel('A'))), 1::bigint, 'the Plus screen counts what you have used');

select pg_temp.sub('a1', 'expired', -1, 8);
insert into public.albums (relationship_id, author_id, title) select pg_temp.rel('A'), tests.uid('a1'), 'Album ' || g from generate_series(1, 5) g;
select throws_ok(format($q$insert into public.albums (relationship_id, author_id, title) values (%L, %L, 'One more')$q$, pg_temp.rel('A'), tests.uid('a1')), '23514', 'albums_full', 'free holds five albums');
select pg_temp.sub('a1', 'active', 30, 9);
select lives_ok(format($q$insert into public.albums (relationship_id, author_id, title) values (%L, %L, 'One more')$q$, pg_temp.rel('A'), tests.uid('a1')), 'and Plus holds twenty');

select pg_temp.sub('a1', 'expired', -1, 10);
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, date '2026-01-01', date '2026-06-30')$q$, pg_temp.rel('A'))), '%plus_required%', 'a recap longer than two months is Plus');
select is(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, date '2026-10-01', date '2026-11-30')$q$, pg_temp.rel('A'))), 'ok', 'two months are free');
select pg_temp.sub('a1', 'active', 30, 11);
select is(tests.try_as(tests.uid('a1'), format($q$select * from public.recap(%L, date '2026-01-01', date '2026-06-30')$q$, pg_temp.rel('A'))), 'ok', 'and a long one works on Plus');
select * from finish();
rollback;
