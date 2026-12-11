-- Little surprises: a note that arrives later for your partner, or a reminder for yourself.
begin;
select plan(33);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
-- Schedule one as a person. p_for_me is for a reminder; p_in is how far ahead.
create function pg_temp.plan(p_who text, p_for_me boolean, p_body text, p_in interval) returns text language sql as $$
  select format('select public.schedule_surprise(%L, %L, %L, now() + %L::interval)', pg_temp.rel('A'), p_for_me, p_body, p_in)
$$;
create function pg_temp.said(p_who text, p_kind text) returns text language sql as $$
  select title || ' | ' || coalesce(body, '') from public.push_outbox where user_id = tests.uid(p_who) and kind = p_kind and sent_at is null order by ctid desc limit 1
$$;
grant execute on function pg_temp.rel(text), pg_temp.plan(text, boolean, text, interval), pg_temp.said(text, text) to public;

-- Both of them can receive a push.
select tests.as_user(tests.uid('a1')); select public.register_device('ExponentPushToken[a1phone0123456789]', 'ios'); select tests.reset();
select tests.as_user(tests.uid('a2')); select public.register_device('ExponentPushToken[a2phone0123456789]', 'ios'); select tests.reset();
select tests.sudo('delete from public.push_outbox');

-- A note for your partner -------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.plan('a1', false, 'Look in your coat pocket', '1 day')), 'ok', 'you can leave a note for your partner');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.surprises'), 1::bigint, 'you can see it');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.surprises'), 0::bigint, 'your partner cannot tell it is there');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.surprises'), 0::bigint, 'another couple cannot either');
select is((select recipient_id from public.surprises where body like 'Look in%'), tests.uid('a2'), 'it is addressed to your partner');
select is(pg_temp.said('a2', 'surprise_delivered'), 'A1 | Left you a little surprise.', 'they will be told that one is waiting, never what it says');
select is((select send_at > now() + interval '23 hours' from public.push_outbox where kind = 'surprise_delivered'), true, 'at the time it arrives, not before');
select tests.sudo($$update public.surprises set deliver_at = now() - interval '1 minute'$$);
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.surprises'), 1::bigint, 'when its time comes your partner can read it');
select is(tests.try_as(tests.uid('a2'), $$delete from public.surprises$$), 'ok', 'they cannot throw it away: the delete runs but...');
select is((select count(*)::int from public.surprises), 1, '...removes nothing');
select is(tests.try_as(tests.uid('a1'), $$delete from public.surprises$$), 'ok', 'and neither can you once it has arrived: the delete runs but...');
select is((select count(*)::int from public.surprises), 1, '...removes nothing');

-- Taking one back --------------------------------------------------------------------------------------------------------------------------------
select tests.sudo('delete from public.push_outbox');
select tests.try_as(tests.uid('a1'), pg_temp.plan('a1', false, 'Dinner is on me', '2 days'));
select is((select count(*)::int from public.push_outbox where kind = 'surprise_delivered'), 1, 'a second one is queued');
select is(tests.try_as(tests.uid('a1'), $$delete from public.surprises where body = 'Dinner is on me'$$), 'ok', 'before it arrives you can take it back');
select is((select count(*)::int from public.surprises where body = 'Dinner is on me'), 0, 'and it is gone');
select is((select count(*)::int from public.push_outbox where kind = 'surprise_delivered'), 0, 'with its notification');

-- A reminder for yourself -------------------------------------------------------------------------------------------------------------------------
select tests.sudo('delete from public.surprises');
select tests.sudo('delete from public.push_outbox');
select is(tests.try_as(tests.uid('a1'), pg_temp.plan('a1', true, 'Call the plumber', '3 hours')), 'ok', 'you can set a reminder for yourself');
select is((select recipient_id = author_id from public.surprises), true, 'it is addressed to you');
select is(pg_temp.said('a1', 'reminder'), 'Reminder | A reminder you set.', 'it does not show its words on the lock screen unless you have previews on');
select tests.sudo($$update public.surprises set deliver_at = now() - interval '1 minute'$$);
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.surprises'), 0::bigint, 'your partner never sees it, even once it is due');
select is(tests.try_as(tests.uid('a1'), $$delete from public.surprises$$), 'ok', 'you can clear it once it is done');
select is((select count(*)::int from public.surprises), 0, 'and it goes');

-- What is refused ---------------------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), format('select public.schedule_surprise(%L, false, ''x'', now() - interval ''1 minute'')', pg_temp.rel('A'))), '%invalid_date%', 'a time that has passed is refused');
select alike(tests.try_as(tests.uid('a1'), format('select public.schedule_surprise(%L, false, ''x'', now() + interval ''2 years'')', pg_temp.rel('A'))), '%invalid_date%', 'so is one over a year away');
select alike(tests.try_as(tests.uid('a1'), format('select public.schedule_surprise(%L, false, ''x'', null)', pg_temp.rel('A'))), '%invalid_date%', 'and no time at all');
select alike(tests.try_as(tests.uid('a1'), pg_temp.plan('a1', false, '   ', '1 day')), '%violates check constraint%', 'an empty note is refused');
select alike(tests.try_as(tests.uid('a1'), pg_temp.plan('a1', false, repeat('x', 281), '1 day')), '%violates check constraint%', 'and one over 280 characters');
select alike(tests.try_as(tests.uid('s'), pg_temp.plan('s', false, 'hello', '1 day')), '%not_found%', 'a stranger cannot leave one in your space');
select alike(tests.try_as(tests.uid('b1'), pg_temp.plan('b1', true, 'hello', '1 day')), '%not_found%', 'nor can another couple');
select alike(tests.try_as(tests.uid('a1'), $$insert into public.surprises (relationship_id, author_id, recipient_id, body, deliver_at) values (null, null, null, 'x', now())$$), '%permission denied%', 'the table cannot be written to directly');
select alike(tests.try_as(tests.uid('a1'), $$update public.surprises set body = 'x'$$), '%permission denied%', 'and nothing is edited');
select tests.sudo(format($$insert into public.surprises (relationship_id, author_id, recipient_id, body, deliver_at)
  select %L, %L, %L, 'n' || g, now() + interval '1 day' from generate_series(1, 30) g$$, pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2')));
select alike(tests.try_as(tests.uid('a1'), pg_temp.plan('a1', false, 'one too many', '1 day')), '%limit_reached%', 'thirty waiting at once is the most');
select is(tests.try_as(tests.uid('a2'), pg_temp.plan('a2', false, 'mine', '1 day')), 'ok', 'and your partner has their own thirty');
select * from finish();
rollback;
