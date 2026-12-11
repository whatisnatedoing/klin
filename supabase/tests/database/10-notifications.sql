-- Notifications: who gets queued what, what they said they want, how much is said, and that nobody but the server can touch the queue.
begin;
select plan(61);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

create function pg_temp.token(p text) returns text language sql as $$ select 'ExponentPushToken[' || p || '0123456789]' $$;
create function pg_temp.out(p_who text) returns bigint language sql as $$ select count(*) from public.push_outbox where user_id = tests.uid(p_who) $$;
create function pg_temp.say(p_who text, p_kind text) returns text language sql as $$
  select title || ' | ' || coalesce(body, '') from public.push_outbox where user_id = tests.uid(p_who) and kind = p_kind and sent_at is null order by ctid desc limit 1
$$;
create function pg_temp.send(p_by text, p_body text) returns text language sql as $$
  select format($f$insert into public.messages (conversation_id, relationship_id, sender_id, client_id, body) values (%L, %L, %L, gen_random_uuid(), %L)$f$,
    (select id from public.conversations where relationship_id = (select id from ids where name = 'A')), (select id from ids where name = 'A'), tests.uid(p_by), p_body)
$$;
grant execute on function pg_temp.token(text), pg_temp.out(text), pg_temp.say(text, text), pg_temp.send(text, text) to public;
create function pg_temp.prefs(p_who text, p_json text) returns text language sql as $$
  select format($f$update public.user_preferences set notifications = %L::jsonb where user_id = %L$f$, p_json, tests.uid(p_who))
$$;
grant execute on function pg_temp.prefs(text, text) to public;

-- Shape of the settings ----------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{"messages": false, "preview": true}')), 'ok', 'a person can switch kinds on and off');
select alike(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{"shouting": true}')), '%check%', 'an unknown setting is refused');
select alike(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{"messages": "no"}')), '%check%', 'a setting is true or false, nothing else');
select alike(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '[true]')), '%check%', 'and the whole thing is an object');
select is(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{}')), 'ok', 'an empty object is fine: everything is then on, except showing the words');

-- Nothing queued for a person with nowhere to receive it ----------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', 'are you home?')), 'ok', 'a message is sent');
select is(pg_temp.out('a2'), 0::bigint, 'with no device registered, nothing is queued for the partner');
select is(pg_temp.out('a1'), 0::bigint, 'and nothing is ever queued for the sender');

-- Messages -------------------------------------------------------------------------------------------------------------------------------
select tests.as_user(tests.uid('a2'));
select public.register_device(pg_temp.token('a2phone'), 'ios');
select tests.reset();
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', 'dinner at eight?')), 'ok', 'a message to a partner with a device');
select is(pg_temp.say('a2', 'message'), 'A1 | Sent you a message', 'is queued saying who it is from, and not what it says');
select is((select data from public.push_outbox where user_id = tests.uid('a2') and kind = 'message'), '{"t": "message"}'::jsonb, 'and carries only where to go');
select is(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{"preview": true}')), 'ok', 'preview switched on');
select tests.sudo(format($$update public.push_outbox set sent_at = now() where user_id = %L$$, tests.uid('a2')));
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', 'bring the keys')), 'ok', 'another message');
select is(pg_temp.say('a2', 'message'), 'A1 | bring the keys', 'with preview on, the words are in the notification');
select is(tests.try_as(tests.uid('a2'), format($$update public.relationship_members set nickname_for_partner = 'Sunshine' where relationship_id = %L and user_id = %L$$, (select id from ids where name = 'A'), tests.uid('a2'))), 'ok', 'a person names their partner');
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', 'on my way')), 'ok', 'a message');
select is(pg_temp.say('a2', 'message'), 'Sunshine | on my way', 'the notification uses the name they chose');
select is(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{"messages": false}')), 'ok', 'messages switched off');
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', 'not shown')), 'ok', 'a message');
select is(pg_temp.out('a2'), 3::bigint, 'queues nothing');
select is(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{}')), 'ok', 'back to the defaults');
select tests.sudo(format($$update public.devices set disabled_at = now() where user_id = %L$$, tests.uid('a2')));
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', 'still not')), 'ok', 'a message');
select is(pg_temp.out('a2'), 3::bigint, 'a disabled device receives nothing');
select tests.as_user(tests.uid('a2'));
select public.register_device(pg_temp.token('a2phone'), 'ios');
select tests.reset();
select is((select disabled_at from public.devices where user_id = tests.uid('a2')), null, 'registering again brings the device back');

select is(tests.try_as(tests.uid('a2'), pg_temp.prefs('a2', '{"preview": true}')), 'ok', 'preview back on for the next part');

-- Calendar -------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$insert into public.calendar_events (id, relationship_id, author_id, title, starts_on, ends_on, visibility) values (%L, %L, %L, 'Surprise', date '2026-12-05', date '2026-12-05', 'private')$$, tests.uid('ev-private'), (select id from ids where name = 'A'), tests.uid('a1'))), 'ok', 'a private event is made');
select is(pg_temp.out('a2'), 3::bigint, 'and tells no one');
select is(tests.try_as(tests.uid('a1'), format($$insert into public.calendar_events (id, relationship_id, author_id, title, starts_on, ends_on) values (%L, %L, %L, 'Dinner at Nkoyo', date '2026-12-06', date '2026-12-06')$$, tests.uid('ev-shared'), (select id from ids where name = 'A'), tests.uid('a1'))), 'ok', 'a shared event is made');
select is(pg_temp.say('a2', 'event_new'), 'Sunshine | Added Dinner at Nkoyo to the calendar', 'the partner is told (with preview on)');
select is(tests.try_as(tests.uid('a1'), format($$update public.calendar_events set visibility = 'shared' where id = %L$$, tests.uid('ev-private'))), 'ok', 'a private event is shared');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'event_new'), 2, 'and the partner is told then');
select is(tests.try_as(tests.uid('a1'), format($$update public.calendar_events set title = 'Surprise!' where id = %L$$, tests.uid('ev-private'))), 'ok', 'editing it later');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'event_new'), 2, 'tells no one again');

-- Answers and memories -----------------------------------------------------------------------------------------------------------------------------
select tests.as_user(tests.uid('a1'));
select public.register_device(pg_temp.token('a1phone'), 'android');
select tests.reset();
select is(tests.try_as(tests.uid('a2'), format($$insert into public.event_responses (event_id, relationship_id, user_id, status) values (%L, %L, %L, 'going')$$, tests.uid('ev-shared'), (select id from ids where name = 'A'), tests.uid('a2'))), 'ok', 'a partner answers');
select is(pg_temp.say('a1', 'event_answer'), 'A2 | Answered an event of yours', 'the author hears about it, without the event name while preview is off for them');
select is(tests.try_as(tests.uid('a1'), pg_temp.prefs('a1', '{"preview": true}')), 'ok', 'the author turns preview on');
select is(tests.try_as(tests.uid('a2'), format($$update public.event_responses set status = 'maybe' where event_id = %L and user_id = %L$$, tests.uid('ev-shared'), tests.uid('a2'))), 'ok', 'the partner changes their answer');
select is(pg_temp.say('a1', 'event_answer'), 'A2 | Might come to Dinner at Nkoyo', 'and the author hears the new one, in words this time');
select is(tests.try_as(tests.uid('a2'), format($$insert into public.memories (relationship_id, author_id, title) values (%L, %L, 'Lagos')$$, (select id from ids where name = 'A'), tests.uid('a2'))), 'ok', 'a memory is kept');
select is(pg_temp.say('a1', 'memory_new'), 'A2 | Kept a memory: Lagos', 'the partner hears about it, with the title because they turned preview on');

-- The queue is the server's ---------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), 'select 1 from public.push_outbox'), 'permission denied for table push_outbox', 'a person cannot read the queue, not even their own rows');
select alike(tests.try_as(tests.uid('a2'), $$insert into public.push_outbox (user_id, kind, title) values (tests.uid('a1'), 'message', 'fake')$$), '%permission denied%', 'or write to it');
select alike(tests.try_as(tests.uid('a2'), format($$select public.queue_push(%L, 'reminder', 'x', null, '{}', 'k', now())$$, tests.uid('a1'))), '%permission denied%', 'or call the server''s queue function');

select tests.as_service();
select is((select public.queue_push(tests.uid('a1'), 'reminder', 'Dinner', 'In an hour', '{"t":"event"}', 'rem:1', now())), true, 'the server can queue a reminder');
select is((select public.queue_push(tests.uid('a1'), 'reminder', 'Dinner', 'In an hour', '{"t":"event"}', 'rem:1', now())), false, 'and asking again with the same key queues nothing');
select tests.reset();

-- Reminder choice on an event -------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$update public.calendar_events set remind_before_minutes = 1440 where id = %L$$, tests.uid('ev-shared'))), 'ok', 'an event can ask for a reminder a day before');
select alike(tests.try_as(tests.uid('a1'), format($$update public.calendar_events set remind_before_minutes = 45 where id = %L$$, tests.uid('ev-shared'))), '%check%', 'only the offered times are allowed');
select alike(tests.try_as(tests.uid('a1'), format($$update public.calendar_events set remind_before_minutes = 60 where id = %L$$, tests.uid('ev-shared'))), '%calendar_events_remind_all_day%', 'an all-day event cannot be reminded by the hour');

-- What the sender uses ------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$insert into public.calendar_events (id, relationship_id, author_id, title, starts_on, ends_on, visibility, remind_before_minutes) values (%L, %L, %L, 'Ring shopping', date '2026-12-07', date '2026-12-07', 'private', 0)$$, tests.uid('ev-hidden'), (select id from ids where name = 'A'), tests.uid('a1'))), 'ok', 'a private event can have a reminder too');
select tests.as_service();
select is((select count(*)::int from public.reminder_candidates(date '2026-12-01', date '2026-12-10')), 2, 'the sender sees the two events that have reminders');
select is((select recipients from public.reminder_candidates(date '2026-12-01', date '2026-12-10') where id = tests.uid('ev-hidden')), array[tests.uid('a1')], 'a private event reminds its author only');
select is((select array_length(recipients, 1) from public.reminder_candidates(date '2026-12-01', date '2026-12-10') where id = tests.uid('ev-shared')), 2, 'a shared one reminds both');
select is((select count(*)::int from public.reminder_candidates(date '2027-03-01', date '2027-03-10')), 0, 'and events outside the dates asked for are left out');
select cmp_ok((select count(*) from public.claim_push(100)), '>', 0::bigint, 'the sender can take what is waiting');
select is((select count(*) from public.claim_push(100)), 0::bigint, 'and a second sender at the same moment gets none of it');
select is((select max(attempts)::int from public.push_outbox where claimed_at is not null), 1, 'each take counts as one attempt');
select is((select count(*)::int from public.push_devices(array[tests.uid('a1'), tests.uid('a2'), tests.uid('b1')])), 2, 'devices are listed for the people asked about');
select is(public.disable_push_tokens(array[pg_temp.token('a1phone')]), 1, 'a dead token is switched off');
select is(public.disable_push_tokens(array[pg_temp.token('a1phone')]), 0, 'and only once');
select is((select count(*)::int from public.push_devices(array[tests.uid('a1'), tests.uid('a2')])), 1, 'it then drops out of the list');
select tests.reset();

-- Going away ----------------------------------------------------------------------------------------------------------------------------------------------------------
delete from public.profiles where id = tests.uid('a1');
select is(pg_temp.out('a1'), 0::bigint, 'queued notifications go when the account does');

select * from finish();
rollback;
