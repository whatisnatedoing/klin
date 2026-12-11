-- Calendar: shared and private events, who can edit and delete, answers, the shape of an event, purges, ended spaces.
begin;
select plan(59);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

-- An insert by a given person into a given couple's calendar. p_cols / p_vals are the rest of the columns.
create function pg_temp.ins(p_by text, p_couple text, p_id text, p_cols text, p_vals text) returns text language sql as $$
  select format('insert into public.calendar_events (id, relationship_id, author_id, %s) values (%L, %L, %L, %s)',
                p_cols, tests.uid(p_id), (select id from ids where name = p_couple), tests.uid(p_by), p_vals)
$$;
grant execute on function pg_temp.ins(text, text, text, text, text) to public;
-- The common case: a one-day all-day event on 5 December, with any extra columns appended.
create function pg_temp.day(p_by text, p_couple text, p_id text, p_extra_cols text default '', p_extra_vals text default '') returns text language sql as $$
  select pg_temp.ins(p_by, p_couple, p_id, 'title, starts_on, ends_on' || p_extra_cols, '''Dinner'', date ''2026-12-05'', date ''2026-12-05''' || p_extra_vals)
$$;
grant execute on function pg_temp.day(text, text, text, text, text) to public;

-- Making events ---------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'ev-shared', ', location, kind', ', ''Ikoyi'', ''date_night''')), 'ok', 'a member can add a shared event');
select is(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'ev-private', ', visibility', ', ''private''')), 'ok', 'and a private one');
select is((select all_day from public.calendar_events where id = tests.uid('ev-shared')), true, 'events are all-day unless a time is given');
select is(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'ev-timed', ', all_day, start_time, end_time, timezone', ', false, ''19:30'', ''21:00'', ''Africa/Lagos''')), 'ok', 'a timed event with a start, an end and a zone is fine');
select is(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'ev-repeat', ', recurrence', ', ''yearly''')), 'ok', 'a one-day event can repeat yearly');
select is(tests.try_as(tests.uid('a1'), pg_temp.ins('a1', 'A', 'ev-trip', 'title, kind, starts_on, ends_on', '''Abuja trip'', ''travel'', date ''2026-12-20'', date ''2026-12-27''')), 'ok', 'an all-day event can span several days');

-- The shape of an event ---------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), pg_temp.ins('a1', 'A', 'bad-1', 'title, starts_on, ends_on', '''   '', date ''2026-12-05'', date ''2026-12-05''')), '%check%', 'an event needs a title');
select alike(tests.try_as(tests.uid('a1'), pg_temp.ins('a1', 'A', 'bad-2', 'title, starts_on, ends_on', '''x'', date ''2026-12-05'', date ''2026-12-04''')), '%check%', 'it cannot end before it starts');
select alike(tests.try_as(tests.uid('a1'), pg_temp.ins('a1', 'A', 'bad-3', 'title, starts_on, ends_on', '''x'', date ''2026-12-05'', date ''2027-06-05''')), '%check%', 'or run for more than ninety days');
select alike(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'bad-4', ', all_day', ', false')), '%check%', 'a timed event must say when it starts');
select alike(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'bad-5', ', all_day, start_time', ', true, ''10:00''')), '%check%', 'an all-day event cannot have a time');
select alike(tests.try_as(tests.uid('a1'), pg_temp.ins('a1', 'A', 'bad-6', 'title, all_day, start_time, starts_on, ends_on', '''x'', false, ''10:00'', date ''2026-12-05'', date ''2026-12-06''')), '%check%', 'a timed event stays within one day');
select alike(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'bad-7', ', all_day, start_time, end_time', ', false, ''10:00'', ''09:00''')), '%check%', 'and cannot end before it starts');
select alike(tests.try_as(tests.uid('a1'), pg_temp.ins('a1', 'A', 'bad-8', 'title, starts_on, ends_on, recurrence', '''x'', date ''2026-12-05'', date ''2026-12-07'', ''weekly''')), '%check%', 'a repeating event is a single day');
select alike(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'bad-9', ', recurrence', ', ''daily''')), '%check%', 'repeats are weekly, monthly or yearly');
select alike(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'bad-10', ', timezone', ', ''Mars/Olympus''')), '%invalid_timezone%', 'the time zone has to be a real one');
select alike(tests.try_as(tests.uid('a1'), pg_temp.day('a1', 'A', 'bad-11', ', kind', ', ''party''')), '%check%', 'and the kind one we know');
select is((select count(*)::int from public.calendar_events where title in ('x', '   ')), 0, 'a refused event leaves nothing behind');

-- Who can see what ------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.calendar_events'), 5::bigint, 'the author sees all their events, shared and private');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.calendar_events'), 4::bigint, 'the partner sees the shared ones');
select is(tests.count_as(tests.uid('a2'), $$select 1 from public.calendar_events where visibility = 'private'$$), 0::bigint, 'and none of the private ones');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.calendar_events'), 0::bigint, 'another couple sees nothing');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.calendar_events'), 0::bigint, 'nor does a stranger');
select tests.as_anon();
select throws_ok('select * from public.calendar_events', '42501', null, 'a signed-out visitor cannot read the calendar');
select tests.reset();

-- Spoofing -----------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), pg_temp.ins('a2', 'A', 'sp-1', 'title, starts_on, ends_on', '''x'', current_date, current_date')), '%row-level security%', 'nobody can add an event in their partner''s name');
select alike(tests.try_as(tests.uid('a1'), pg_temp.ins('a1', 'B', 'sp-2', 'title, starts_on, ends_on', '''x'', current_date, current_date')), '%row-level security%', 'or into a space they are not in');

-- Editing ---------------------------------------------------------------------------------------------------------------------
-- (a test runs in one transaction, so time stands still: step the times back to see the edit time move on)
select tests.sudo(format($$update public.calendar_events set created_at = now() - interval '1 day', updated_at = now() - interval '1 day' where id = %L$$, tests.uid('ev-shared')));
select is(tests.try_as(tests.uid('a2'), format($$update public.calendar_events set title = 'Dinner at Nkoyo' where id = %L$$, tests.uid('ev-shared'))), 'ok', 'either partner can edit a shared event');
select is((select title from public.calendar_events where id = tests.uid('ev-shared')), 'Dinner at Nkoyo', 'and the change is saved');
select cmp_ok((select updated_at from public.calendar_events where id = tests.uid('ev-shared')), '>', (select created_at from public.calendar_events where id = tests.uid('ev-shared')), 'the edit time moves on');
select alike(tests.try_as(tests.uid('a2'), format($$update public.calendar_events set visibility = 'private' where id = %L$$, tests.uid('ev-shared'))), '%row-level security%', 'a partner cannot make the other''s shared event private');
select alike(tests.try_as(tests.uid('a2'), format($$update public.calendar_events set author_id = %L where id = %L$$, tests.uid('a2'), tests.uid('ev-shared'))), '%permission denied%', 'authorship cannot be taken over');
select alike(tests.try_as(tests.uid('a2'), format($$update public.calendar_events set relationship_id = %L where id = %L$$, (select id from ids where name = 'B'), tests.uid('ev-shared'))), '%permission denied%', 'an event cannot be moved to another space');
select tests.try_as(tests.uid('a2'), format($$update public.calendar_events set title = 'hijacked' where id = %L$$, tests.uid('ev-private')));
select is((select title from public.calendar_events where id = tests.uid('ev-private')), 'Dinner', 'a partner cannot edit a private event they cannot see');
select tests.try_as(tests.uid('b1'), format($$update public.calendar_events set title = 'hijacked' where id = %L$$, tests.uid('ev-shared')));
select is((select title from public.calendar_events where id = tests.uid('ev-shared')), 'Dinner at Nkoyo', 'another couple''s edit changes nothing');
select is(tests.try_as(tests.uid('a1'), format($$update public.calendar_events set visibility = 'private' where id = %L$$, tests.uid('ev-trip'))), 'ok', 'the author can make a shared event private');
select is(tests.count_as(tests.uid('a2'), format($$select 1 from public.calendar_events where id = %L$$, tests.uid('ev-trip'))), 0::bigint, 'and it disappears for their partner');
select is(tests.try_as(tests.uid('a1'), format($$update public.calendar_events set visibility = 'shared' where id = %L$$, tests.uid('ev-trip'))), 'ok', 'or share it again');
select is(tests.count_as(tests.uid('a2'), format($$select 1 from public.calendar_events where id = %L$$, tests.uid('ev-trip'))), 1::bigint, 'when it reappears');

-- Answering --------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), format($$insert into public.event_responses (event_id, relationship_id, user_id, status) values (%L, %L, %L, 'going')$$, tests.uid('ev-shared'), (select id from ids where name = 'A'), tests.uid('a2'))), 'ok', 'a partner can say they are going');
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.event_responses (event_id, relationship_id, user_id, status) values (%L, %L, %L, 'going')$$, tests.uid('ev-shared'), (select id from ids where name = 'A'), tests.uid('a1'))), '%row-level security%', 'the person who made the event does not answer their own');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.event_responses (event_id, relationship_id, user_id, status) values (%L, %L, %L, 'going')$$, tests.uid('ev-timed'), (select id from ids where name = 'A'), tests.uid('a1'))), '%row-level security%', 'nobody answers on someone else''s behalf');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.event_responses (event_id, relationship_id, user_id, status) values (%L, %L, %L, 'going')$$, tests.uid('ev-private'), (select id from ids where name = 'A'), tests.uid('a2'))), '%row-level security%', 'a private event cannot be answered, or even found');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.event_responses (event_id, relationship_id, user_id, status) values (%L, %L, %L, 'definitely')$$, tests.uid('ev-timed'), (select id from ids where name = 'A'), tests.uid('a2'))), '%check%', 'an answer is going, maybe or declined');
select is(tests.try_as(tests.uid('a2'), format($$update public.event_responses set status = 'maybe' where event_id = %L$$, tests.uid('ev-shared'))), 'ok', 'an answer can be changed');
select is((select status from public.event_responses where event_id = tests.uid('ev-shared')), 'maybe', 'and the change is saved');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.event_responses'), 1::bigint, 'the author sees their partner''s answer');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.event_responses'), 0::bigint, 'another couple sees none');
select tests.try_as(tests.uid('a1'), format($$update public.event_responses set status = 'declined' where event_id = %L$$, tests.uid('ev-shared')));
select is((select status from public.event_responses where event_id = tests.uid('ev-shared')), 'maybe', 'nobody changes their partner''s answer');
select tests.try_as(tests.uid('a1'), format($$update public.calendar_events set visibility = 'private' where id = %L$$, tests.uid('ev-shared')));
select is((select count(*)::int from public.event_responses where event_id = tests.uid('ev-shared')), 0, 'making an event private forgets the answers to it');
select tests.try_as(tests.uid('a1'), format($$update public.calendar_events set visibility = 'shared' where id = %L$$, tests.uid('ev-shared')));

-- Deleting ----------------------------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('a2'), format($$delete from public.calendar_events where id = %L$$, tests.uid('ev-shared')));
select is((select count(*)::int from public.calendar_events where id = tests.uid('ev-shared')), 1, 'the partner cannot delete an event they did not make');
select tests.try_as(tests.uid('b1'), format($$delete from public.calendar_events where id = %L$$, tests.uid('ev-shared')));
select is((select count(*)::int from public.calendar_events where id = tests.uid('ev-shared')), 1, 'nor can another couple');
select tests.try_as(tests.uid('a2'), format($$insert into public.event_responses (event_id, relationship_id, user_id, status) values (%L, %L, %L, 'going')$$, tests.uid('ev-trip'), (select id from ids where name = 'A'), tests.uid('a2')));
select is(tests.try_as(tests.uid('a1'), format($$delete from public.calendar_events where id = %L$$, tests.uid('ev-trip'))), 'ok', 'the author can delete one');
select is((select count(*)::int from public.calendar_events where id = tests.uid('ev-trip')) + (select count(*)::int from public.event_responses where event_id = tests.uid('ev-trip')), 0, 'and the answers to it go with it');
select tests.try_as(tests.uid('a1'), format($$delete from public.calendar_events where id = %L$$, tests.uid('ev-repeat')));

-- When the author's account is deleted ----------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('b1'), pg_temp.day('b1', 'B', 'ev-b-shared'));
select tests.try_as(tests.uid('b1'), pg_temp.day('b1', 'B', 'ev-b-private', ', visibility', ', ''private'''));
delete from auth.users where id = tests.uid('b1');
select is((select count(*)::int from public.calendar_events where id = tests.uid('ev-b-private')), 0, 'private events go with their author''s account');
select is((select author_id from public.calendar_events where id = tests.uid('ev-b-shared')), null::uuid, 'shared events stay, no longer attributed to anyone');
select tests.try_as(tests.uid('b2'), format($$delete from public.calendar_events where id = %L$$, tests.uid('ev-b-shared')));
select is((select count(*)::int from public.calendar_events where id = tests.uid('ev-b-shared')), 0, 'and the remaining partner can delete such an event');

-- Ended spaces: readable for a while, never writable -----------------------------------------------------------------------------------
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('a1')));
select tests.call_as(tests.uid('a1'), 'select public.leave_relationship()');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.calendar_events'), 2::bigint, 'after the space ends the partner can still read the shared events');
select tests.try_as(tests.uid('a2'), format($$update public.calendar_events set title = 'after the end' where id = %L$$, tests.uid('ev-shared')));
select is((select title from public.calendar_events where id = tests.uid('ev-shared')), 'Dinner at Nkoyo', 'but cannot change them');
select alike(tests.try_as(tests.uid('a2'), pg_temp.ins('a2', 'A', 'late', 'title, starts_on, ends_on', '''x'', current_date, current_date')), '%row-level security%', 'or add new ones');

select * from finish();
rollback;
