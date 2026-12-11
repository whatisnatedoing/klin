-- Streaks: opt-in from both, chosen by the couple, forgiving, and never saying who did what.
begin;
select plan(43);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.mem(p_by text, p_days_ago integer) returns text language sql as $$
  select format('insert into public.memories (relationship_id, author_id, title, created_at) values (%L, %L, ''m'', (now() at time zone ''utc'')::date::timestamptz - %s * interval ''1 day'' + interval ''12 hours'')', pg_temp.rel('A'), tests.uid(p_by), p_days_ago)
$$;
grant execute on function pg_temp.rel(text), pg_temp.mem(text, integer) to public;

-- Opting in -------------------------------------------------------------------------------------------------------------------------------------------

select is(tests.try_as(tests.uid('a1'), format('insert into public.streak_optins (relationship_id, user_id) values (%L, %L)', pg_temp.rel('A'), tests.uid('a1'))), 'ok', 'you can say yes for yourself');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.streak_optins (relationship_id, user_id) values (%L, %L)', pg_temp.rel('A'), tests.uid('a2'))), '%row-level security%', 'but not for your partner');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.streak_optins (relationship_id, user_id) values (%L, %L)', pg_temp.rel('B'), tests.uid('a1'))), '%row-level security%', 'or in a space that is not yours');
select alike(tests.try_as(tests.uid('s'), format('insert into public.streak_optins (relationship_id, user_id) values (%L, %L)', pg_temp.rel('A'), tests.uid('s'))), '%row-level security%', 'and a stranger cannot');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.streak_optins'), 1::bigint, 'your partner can see that you have said yes');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.streak_optins'), 0::bigint, 'another couple cannot');
select is(tests.try_as(tests.uid('a2'), 'delete from public.streak_optins'), 'ok', 'your partner cannot withdraw your yes: the delete runs but...');
select is((select count(*)::int from public.streak_optins), 1, '...changes nothing');
select is(tests.try_as(tests.uid('a1'), 'delete from public.streak_optins'), 'ok', 'you can take your own yes back');
select is((select count(*)::int from public.streak_optins), 0, 'and it is gone');
select tests.sudo(format('insert into public.streak_optins (relationship_id, user_id) values (%L, %L), (%L, %L)', pg_temp.rel('A'), tests.uid('a1'), pg_temp.rel('A'), tests.uid('a2')));
-- Settings ----------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format('insert into public.streak_settings (relationship_id, counts, grace_days) values (%L, array[''memory''], 0)', pg_temp.rel('A'))), 'ok', 'a couple can choose what counts'); 
select alike(tests.try_as(tests.uid('a2'), format('update public.streak_settings set counts = array[''diary''] where relationship_id = %L', pg_temp.rel('A'))), '%check%', 'only the known activities can count');
select alike(tests.try_as(tests.uid('a2'), format('update public.streak_settings set counts = array[]::text[] where relationship_id = %L', pg_temp.rel('A'))), '%check%', 'something has to count');
select alike(tests.try_as(tests.uid('a2'), format('update public.streak_settings set grace_days = 5 where relationship_id = %L', pg_temp.rel('A'))), '%check%', 'grace stops at three days');
select alike(tests.try_as(tests.uid('a2'), format('update public.streak_settings set paused_from = current_date where relationship_id = %L', pg_temp.rel('A'))), '%check%', 'a pause needs both its dates');
select alike(tests.try_as(tests.uid('a2'), format('update public.streak_settings set paused_from = current_date, paused_until = current_date + 90 where relationship_id = %L', pg_temp.rel('A'))), '%check%', 'and lasts at most sixty days');
select is(tests.try_as(tests.uid('a2'), format('update public.streak_settings set grace_days = 2 where relationship_id = %L', pg_temp.rel('A'))), 'ok', 'either partner can change the settings');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.streak_settings'), 0::bigint, 'another couple cannot read them');
select alike(tests.try_as(tests.uid('a1'), format('update public.streak_settings set relationship_id = %L', pg_temp.rel('B'))), '%permission denied%', 'they cannot be moved to another space');
select tests.sudo(format('update public.streak_settings set counts = array[''memory''], grace_days = 0 where relationship_id = %L', pg_temp.rel('A')));
-- The run -----------------------------------------------------------------------------------------------------------------------------------------------
select tests.as_user(tests.uid('a1'));
create temp table s0 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s0), 0, 'with nothing counted yet the run is zero');
select is((select mine and partner from s0), true, 'and it says both of you have said yes');
select tests.sudo(pg_temp.mem('a1', 0)); select tests.sudo(pg_temp.mem('a2', 1)); select tests.sudo(pg_temp.mem('a1', 2));
select tests.as_user(tests.uid('a1'));
create temp table s1 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s1), 3, 'three days in a row, whoever did them, make a run of three');
select is((select best_run from s1), 3, 'and that is the best so far');
select is((select counted_today from s1), true, 'today is counted');
select tests.sudo(pg_temp.mem('a1', 4));
select tests.as_user(tests.uid('a1'));
create temp table s2 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s2), 3, 'with no grace a skipped day ends the run, so the older day does not join it');
select tests.sudo(format('update public.streak_settings set grace_days = 1 where relationship_id = %L', pg_temp.rel('A')));
select tests.as_user(tests.uid('a1'));
create temp table s3 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s3), 4, 'with a day of grace the same gap is forgiven');
select tests.sudo(pg_temp.mem('a1', 10)); select tests.sudo(pg_temp.mem('a1', 25));
select tests.as_user(tests.uid('a1'));
create temp table s4 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s4), 4, 'a long gap starts a new run');
select is((select best_run from s4), 4, 'and the older, shorter run does not change the best');
select is((select cardinality(recent) from s4), 5, 'the little row of cells holds only the last three weeks');
select tests.sudo('delete from public.memories');
select tests.sudo(pg_temp.mem('a1', 5)); select tests.sudo(pg_temp.mem('a1', 6)); select tests.sudo(pg_temp.mem('a1', 7));
select tests.as_user(tests.uid('a1'));
create temp table s5 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s5), 0, 'after more quiet days than the grace allows the run is paused at zero');
select is((select best_run from s5), 3, 'but nothing is lost: the best run is still there');
select tests.sudo(format('update public.streak_settings set paused_from = (now() at time zone ''utc'')::date - 4, paused_until = (now() at time zone ''utc'')::date - 1 where relationship_id = %L', pg_temp.rel('A')));
select tests.as_user(tests.uid('a1'));
create temp table s6 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s6), 3, 'days inside a pause are forgiven, so the run is still alive after it');
select tests.sudo(format('update public.streak_settings set paused_from = (now() at time zone ''utc'')::date - 1, paused_until = (now() at time zone ''utc'')::date + 3 where relationship_id = %L', pg_temp.rel('A')));
select tests.sudo('delete from public.memories'); select tests.sudo(pg_temp.mem('a1', 2)); select tests.sudo(pg_temp.mem('a1', 3));
select tests.as_user(tests.uid('a1'));
create temp table s7 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s7), 2, 'during a pause the run is held where it was');
select tests.sudo(format('update public.streak_settings set paused_from = null, paused_until = null where relationship_id = %L', pg_temp.rel('A')));
select tests.sudo(format('update public.streak_settings set counts = array[''mood''] where relationship_id = %L', pg_temp.rel('A')));
select tests.as_user(tests.uid('a1'));
create temp table s8 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s8), 0, 'memories do not count when only mood is chosen');
select tests.sudo(format('insert into public.mood_entries (relationship_id, user_id, entry_on, mood_key) values (%L, %L, (now() at time zone ''utc'')::date, ''calm'')', pg_temp.rel('A'), tests.uid('a2')));
select tests.as_user(tests.uid('a1'));
create temp table s9 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s9), 1, 'a mood check-in by your partner counts, without saying whose it was');
select tests.sudo(format('update public.streak_settings set counts = array[''question''] where relationship_id = %L', pg_temp.rel('A')));
select tests.sudo(format('insert into public.relationship_prompts (id, relationship_id, question_id, prompt_on) select gen_random_uuid(), %L, id, (now() at time zone ''utc'')::date from public.daily_questions limit 1', pg_temp.rel('A')));
select tests.sudo(format('insert into public.question_responses (prompt_id, relationship_id, user_id, body) select id, relationship_id, %L, ''x'' from public.relationship_prompts where relationship_id = %L', tests.uid('a1'), pg_temp.rel('A')));
select tests.as_user(tests.uid('a1'));
create temp table s10 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s10), 1, 'an answered daily question counts');
select tests.sudo(format('delete from public.streak_optins where user_id = %L', tests.uid('a2')));
select tests.as_user(tests.uid('a1'));
create temp table s11 on commit drop as select * from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date + 0);
select tests.reset();

select is((select current_run from s11), 0, 'with only one of you in there is no run, however much you did');
select is((select partner from s11), false, 'and it says your partner has not said yes');
select is((select cardinality(recent) from s11), 0, 'and no days are listed');
select tests.sudo(format('insert into public.streak_optins (relationship_id, user_id) values (%L, %L)', pg_temp.rel('A'), tests.uid('a2')));
select alike(tests.try_as(tests.uid('a1'), format('select * from public.streak_status(%L, (now() at time zone ''utc'')::date + 5)', pg_temp.rel('A'))), '%bad_date%', 'a date far from today is refused');
select is(tests.count_as(tests.uid('b1'), format('select 1 from public.streak_status(%L, (now() at time zone ''utc'')::date)', pg_temp.rel('A'))), 0::bigint, 'another couple gets nothing for your space');
select is(tests.count_as(tests.uid('s'), format('select 1 from public.streak_status(%L, (now() at time zone ''utc'')::date)', pg_temp.rel('A'))), 0::bigint, 'and a stranger gets nothing');
update public.relationship_members set left_at = now() where user_id = tests.uid('a2');
select is((select count(*)::int from public.streak_optins where user_id = (select tests.uid('a2'))), 0, 'when someone leaves the space their yes goes with them');
select * from finish();
rollback;