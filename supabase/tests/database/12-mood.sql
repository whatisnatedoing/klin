-- Mood: private by default, shared only by choice, never selectable by a partner, fixed once the day is past.
begin;
select plan(36);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create temp table day (name text primary key, d date);
grant all on day to public;
insert into day values ('today', (now() at time zone 'utc')::date), ('yesterday', (now() at time zone 'utc')::date - 1), ('old', (now() at time zone 'utc')::date - 5);

create function pg_temp.mood(p_by text, p_couple text, p_day text, p_mood text, p_note text default null, p_share boolean default false, p_share_note boolean default false) returns text language sql as $$
  select format('insert into public.mood_entries (relationship_id, user_id, entry_on, mood_key, note, share_mood, share_note) values (%L, %L, %L, %L, %L, %L, %L)',
    (select id from ids where name = p_couple), tests.uid(p_by), (select d from day where name = p_day), p_mood, p_note, p_share, p_share_note)
$$;
create function pg_temp.token(p text) returns text language sql as $$ select 'ExponentPushToken[' || p || '0123456789]' $$;
grant execute on function pg_temp.mood(text, text, text, text, text, boolean, boolean), pg_temp.token(text) to public;

select tests.as_user(tests.uid('a2')); select public.register_device(pg_temp.token('a2phone'), 'ios'); select tests.reset();

-- Making a check-in --------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.mood('a1', 'A', 'today', 'tired', 'Long day, mostly meetings.')), 'ok', 'a check-in with a note');
select is((select share_mood or share_note from public.mood_entries where user_id = tests.uid('a1')), false, 'is private unless said otherwise');
select alike(tests.try_as(tests.uid('a1'), pg_temp.mood('a1', 'A', 'today', 'calm')), '%duplicate key%', 'one check-in per person per day');
select alike(tests.try_as(tests.uid('a2'), pg_temp.mood('a2', 'A', 'today', 'sparkly')), '%check%', 'only the named feelings are allowed');
select alike(tests.try_as(tests.uid('a2'), pg_temp.mood('a2', 'A', 'today', 'calm', repeat('x', 501))), '%check%', 'a note has a limit');
select alike(tests.try_as(tests.uid('a2'), pg_temp.mood('a2', 'A', 'today', 'calm', null, false, true)), '%check%', 'a note cannot be shared without sharing the mood');
select alike(tests.try_as(tests.uid('a2'), pg_temp.mood('a2', 'A', 'today', 'calm', null, true, true)), '%check%', 'or when there is no note');
select alike(tests.try_as(tests.uid('a2'), pg_temp.mood('a2', 'A', 'old', 'calm')), '%mood_locked%', 'a check-in cannot be made up for an old day');
select is(tests.try_as(tests.uid('a2'), pg_temp.mood('a2', 'A', 'yesterday', 'okay')), 'ok', 'but yesterday is allowed, for people the other side of the date line');
select alike(tests.try_as(tests.uid('a2'), pg_temp.mood('a1', 'A', 'yesterday', 'okay')), '%row-level security%', 'nobody can check in as someone else');
select alike(tests.try_as(tests.uid('b1'), pg_temp.mood('b1', 'A', 'today', 'okay')), '%row-level security%', 'or into another couple''s space');

-- Private means private -------------------------------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.mood_entries'), 1::bigint, 'you can read your own');
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.mood_entries where user_id = %L', tests.uid('a1'))), 0::bigint, 'your partner cannot select it from the table');
select is(tests.count_as(tests.uid('a2'), format('select * from public.partner_moods(%L)', (select id from ids where name = 'A'))), 0::bigint, 'and it is not offered to them as shared');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2')), 0, 'a private check-in sends no notification');

-- Sharing the mood but not the note ------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format('update public.mood_entries set share_mood = true where user_id = %L and entry_on = %L', tests.uid('a1'), (select d from day where name = 'today'))), 'ok', 'a person shares today''s mood');
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.mood_entries where user_id = %L', tests.uid('a1'))), 0::bigint, 'the partner still cannot read the table');
select is(tests.call_as(tests.uid('a2'), format('select to_jsonb(p) from public.partner_moods(%L) p', (select id from ids where name = 'A'))) ->> 'mood_key', 'tired', 'they see the mood');
select is(tests.call_as(tests.uid('a2'), format('select to_jsonb(p) from public.partner_moods(%L) p', (select id from ids where name = 'A'))) -> 'note', 'null'::jsonb, 'and not the note');
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'mood_shared'), 'Shared how they are feeling today.', 'they are told that it was shared, not what it was');

-- Sharing the note too --------------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format('update public.mood_entries set share_note = true where user_id = %L and entry_on = %L', tests.uid('a1'), (select d from day where name = 'today'))), 'ok', 'then the note as well');
select is(tests.call_as(tests.uid('a2'), format('select to_jsonb(p) from public.partner_moods(%L) p', (select id from ids where name = 'A'))) ->> 'note', 'Long day, mostly meetings.', 'now they see the note');
select is(tests.try_as(tests.uid('a1'), format('update public.mood_entries set share_mood = false, share_note = false where user_id = %L and entry_on = %L', tests.uid('a1'), (select d from day where name = 'today'))), 'ok', 'sharing can be taken back');
select is(tests.count_as(tests.uid('a2'), format('select * from public.partner_moods(%L)', (select id from ids where name = 'A'))), 0::bigint, 'and the day goes private again');
select is(tests.try_as(tests.uid('a1'), format('update public.mood_entries set share_mood = true where user_id = %L and entry_on = %L', tests.uid('a1'), (select d from day where name = 'today'))), 'ok', 'sharing again');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'mood_shared'), 1, 'does not notify twice for the same day');

-- Nobody else ------------------------------------------------------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('s'), format('select * from public.partner_moods(%L)', (select id from ids where name = 'A'))), '%not_a_member%', 'a stranger cannot ask for a couple''s shared moods');
select alike(tests.try_as(tests.uid('b1'), format('select * from public.partner_moods(%L)', (select id from ids where name = 'A'))), '%not_a_member%', 'nor can another couple');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.mood_entries'), 0::bigint, 'another couple sees none of it');
select is(tests.try_as(tests.uid('a2'), format('update public.mood_entries set mood_key = ''low'' where user_id = %L', tests.uid('a1'))), 'ok', 'a partner''s attempt to change your check-in (affects nothing)');
select is((select mood_key from public.mood_entries where user_id = tests.uid('a1') and entry_on = (select d from day where name = 'today')), 'tired', 'and indeed changed nothing');

-- Old days are fixed ------------------------------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo(format($$insert into public.mood_entries (relationship_id, user_id, entry_on, mood_key) values (%L, %L, %L, 'calm')$$, (select id from ids where name = 'A'), tests.uid('a1'), (select d from day where name = 'old')));
select alike(tests.try_as(tests.uid('a1'), format('update public.mood_entries set mood_key = ''joyful'' where user_id = %L and entry_on = %L', tests.uid('a1'), (select d from day where name = 'old'))), '%mood_locked%', 'an old check-in cannot be rewritten');

-- Default sharing -------------------------------------------------------------------------------------------------------------------------------------------------------------------
select is((select mood_share from public.user_preferences where user_id = tests.uid('a1')), 'private', 'sharing is off until a person turns it on');
select is(tests.try_as(tests.uid('a1'), format('update public.user_preferences set mood_share = ''mood'' where user_id = %L', tests.uid('a1'))), 'ok', 'and the default can be changed');
select alike(tests.try_as(tests.uid('a1'), format('update public.user_preferences set mood_share = ''everything'' where user_id = %L', tests.uid('a1'))), '%check%', 'but only to the choices that exist');

-- Going away --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
delete from public.profiles where id = tests.uid('a1');
select is((select count(*)::int from public.mood_entries where user_id = tests.uid('a1')), 0, 'check-ins go with the account');

select * from finish();
rollback;
