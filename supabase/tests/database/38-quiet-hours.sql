-- Quiet hours: the shape of the setting, whose clock it follows, and that held notifications stay queued and go out afterwards.
begin;
select plan(29);
select tests.create_world();
create function pg_temp.prefs(p_who text, p_json text) returns text language sql as $$
  select format($f$update public.user_preferences set notifications = %L::jsonb where user_id = %L$f$, p_json, tests.uid(p_who))
$$;
create function pg_temp.at(p_who text, p_utc text) returns boolean language sql as $$
  select private.in_quiet_hours(tests.uid(p_who), p_utc::timestamptz)
$$;
-- The local clock of a person right now, in minutes after midnight, so a window can be put around "now" whatever the time of the test run.
create function pg_temp.minute_now(p_who text) returns integer language sql as $$
  select (extract(hour from (now() at time zone (select timezone from public.profiles where id = tests.uid(p_who))))::integer * 60
        + extract(minute from (now() at time zone (select timezone from public.profiles where id = tests.uid(p_who))))::integer)
$$;
grant execute on function pg_temp.prefs(text, text), pg_temp.at(text, text), pg_temp.minute_now(text) to public;

update public.profiles set timezone = 'Africa/Lagos' where id = tests.uid('a1');
update public.profiles set timezone = 'America/New_York' where id = tests.uid('a2');

-- Shape -------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet": true, "quiet_from": 1320, "quiet_to": 420}')), 'ok', 'a person can switch quiet hours on and choose the times');
select is(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet": true}')), 'ok', 'the times are optional: the defaults are 22:00 to 07:00');
select is(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet_from": 0, "quiet_to": 1439}')), 'ok', 'the edges of the day are accepted');
select alike(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet_from": 1440}')), '%check%', 'a time past the end of the day is refused');
select alike(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet_from": -5}')), '%check%', 'a negative time is refused');
select alike(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet_to": 1.5}')), '%check%', 'a part of a minute is refused');
select alike(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet_from": "22:00"}')), '%check%', 'a time is a number of minutes, not text');
select alike(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet": 1}')), '%check%', 'the switch is true or false');
select alike(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"messages": 5}')), '%check%', 'the other switches are still true or false');
select alike(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"quiet_start": 1}')), '%check%', 'an unknown setting is still refused');

-- Whose clock, and when ---------------------------------------------------------------------------------------------------------------
select tests.reset();
update public.user_preferences set notifications = '{"quiet": true}' where user_id = tests.uid('a1');
select is(pg_temp.at('a1', '2026-12-20 21:30+00'), true, '22:30 in Lagos is quiet');
select is(pg_temp.at('a1', '2026-12-20 21:00+00'), true, 'the start is quiet: 22:00 exactly');
select is(pg_temp.at('a1', '2026-12-20 20:59+00'), false, 'a minute before it is not');
select is(pg_temp.at('a1', '2026-12-20 05:59+00'), true, '06:59 is still quiet');
select is(pg_temp.at('a1', '2026-12-20 06:00+00'), false, 'the end is not quiet: 07:00 exactly');
select is(pg_temp.at('a1', '2026-12-20 12:00+00'), false, 'and midday is not');
select is(pg_temp.at('a2', '2026-12-20 21:30+00'), false, 'a partner who has not turned it on is never held, whatever the time');
update public.user_preferences set notifications = '{"quiet": false, "quiet_from": 0, "quiet_to": 1000}' where user_id = tests.uid('a1');
select is(pg_temp.at('a1', '2026-12-20 12:00+00'), false, 'times without the switch do nothing');
update public.user_preferences set notifications = '{"quiet": true, "quiet_from": 600, "quiet_to": 600}' where user_id = tests.uid('a1');
select is(pg_temp.at('a1', '2026-12-20 09:30+00'), false, 'the same start and end is no window at all');
update public.user_preferences set notifications = '{"quiet": true, "quiet_from": 780, "quiet_to": 900}' where user_id = tests.uid('a1');
select is(pg_temp.at('a1', '2026-12-20 13:30+00'), true, 'a window inside one day works: 14:30 in Lagos is inside 13:00 to 15:00');
select is(pg_temp.at('a1', '2026-12-20 15:00+00'), false, 'and 16:00 is outside it');
update public.user_preferences set notifications = '{"quiet": true}' where user_id in (tests.uid('a1'), tests.uid('a2'));
select is(pg_temp.at('a1', '2026-12-20 23:00+00'), true, 'it is midnight in Lagos: quiet');
select is(pg_temp.at('a2', '2026-12-20 23:00+00'), false, 'and 18:00 in New York for their partner: not quiet. Each follows their own clock');

-- The queue ---------------------------------------------------------------------------------------------------------------------------
-- Put a window around now for the first person, and one well away from now for the second.
update public.user_preferences set notifications = jsonb_build_object('quiet', true,
  'quiet_from', (pg_temp.minute_now('a1') + 1440 - 60) % 1440, 'quiet_to', (pg_temp.minute_now('a1') + 60) % 1440) where user_id = tests.uid('a1');
update public.user_preferences set notifications = jsonb_build_object('quiet', true,
  'quiet_from', (pg_temp.minute_now('a2') + 120) % 1440, 'quiet_to', (pg_temp.minute_now('a2') + 180) % 1440) where user_id = tests.uid('a2');
insert into public.push_outbox (user_id, kind, title) values
  (tests.uid('a1'), 'message', 'held-message'), (tests.uid('a1'), 'call_missed', 'held-missed'), (tests.uid('a1'), 'call_incoming', 'ringing-call'),
  (tests.uid('a2'), 'message', 'free-message');
select tests.as_service();
select is((select count(*)::int from public.claim_push(100) c where c.title in ('held-message', 'held-missed', 'ringing-call', 'free-message')), 2, 'the sender takes two of the four');
select is((select string_agg(title, ',' order by title) from public.push_outbox where claimed_at is not null and title in ('held-message', 'held-missed', 'ringing-call', 'free-message')), 'free-message,ringing-call', 'a ringing call and someone not in quiet hours');
select is((select count(*)::int from public.push_outbox where title in ('held-message', 'held-missed') and attempts = 0 and sent_at is null), 2, 'held notifications are left alone: no attempt counted, not marked sent');
select tests.reset();
update public.user_preferences set notifications = '{"quiet": false}' where user_id = tests.uid('a1');
select tests.as_service();
select is((select count(*)::int from public.claim_push(100) c where c.title in ('held-message', 'held-missed')), 2, 'when quiet hours end (here: switched off) the held ones go out');
select is(has_function_privilege('authenticated', 'public.claim_push(integer)', 'execute'), false, 'a signed-in person still cannot take from the queue');
select is(has_function_privilege('authenticated', 'private.in_quiet_hours(uuid, timestamptz)', 'execute'), false, 'nor read anyone''s quiet hours');
select * from finish();
rollback;
