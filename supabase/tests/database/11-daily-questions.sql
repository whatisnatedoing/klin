-- Daily question: the same question for both, answers hidden until you have answered, locked once both are in, no repeats.
begin;
select plan(39);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create temp table day (name text primary key, d date);
grant all on day to public;
insert into day values ('today', (now() at time zone 'utc')::date), ('yesterday', (now() at time zone 'utc')::date - 1), ('tomorrow', (now() at time zone 'utc')::date + 1);

create function pg_temp.ask(p_couple text, p_day text) returns text language sql as $$
  select format('select * from public.todays_prompt(%L, %L)', (select id from ids where name = p_couple), (select d from day where name = p_day))
$$;
create function pg_temp.prompt(p_day text) returns uuid language sql as $$
  select id from public.relationship_prompts where relationship_id = (select id from ids where name = 'A') and prompt_on = (select d from day where name = p_day)
$$;
create function pg_temp.answer(p_by text, p_day text, p_body text) returns text language sql as $$
  select format('insert into public.question_responses (prompt_id, relationship_id, user_id, body) values (%L, %L, %L, %L)',
                pg_temp.prompt(p_day), (select id from ids where name = 'A'), tests.uid(p_by), p_body)
$$;
create function pg_temp.seen(p_by text, p_day text) returns bigint language sql as $$
  select tests.count_as(tests.uid(p_by), format('select 1 from public.question_responses where prompt_id = %L', pg_temp.prompt(p_day)))
$$;
create function pg_temp.token(p text) returns text language sql as $$ select 'ExponentPushToken[' || p || '0123456789]' $$;
grant execute on function pg_temp.ask(text, text), pg_temp.prompt(text), pg_temp.answer(text, text, text), pg_temp.seen(text, text), pg_temp.token(text) to public;

-- Both have a phone, so the notifications that answers cause can be checked.
select tests.as_user(tests.uid('a1')); select public.register_device(pg_temp.token('a1phone'), 'ios'); select tests.reset();
select tests.as_user(tests.uid('a2')); select public.register_device(pg_temp.token('a2phone'), 'ios'); select tests.reset();

-- Today's question --------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.ask('A', 'today')), 'ok', 'a member can ask for today''s question');
select is((select count(*)::int from public.relationship_prompts where relationship_id = (select id from ids where name = 'A')), 1, 'which is made once for the couple');
select is(tests.try_as(tests.uid('a2'), pg_temp.ask('A', 'today')), 'ok', 'and the partner gets one too');
select is((select count(*)::int from public.relationship_prompts where relationship_id = (select id from ids where name = 'A')), 1, 'the same one, not a second');
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.relationship_prompts where id = %L', pg_temp.prompt('today'))), 1::bigint, 'both can read it');
select is(tests.count_as(tests.uid('b1'), format('select 1 from public.relationship_prompts where id = %L', pg_temp.prompt('today'))), 0::bigint, 'another couple cannot');
select is(tests.count_as(tests.uid('s'), format('select 1 from public.relationship_prompts where id = %L', pg_temp.prompt('today'))), 0::bigint, 'nor can a stranger');
select alike(tests.try_as(tests.uid('s'), pg_temp.ask('A', 'today')), '%not_a_member%', 'a stranger cannot ask for a couple''s question');
select alike(tests.try_as(tests.uid('b1'), pg_temp.ask('A', 'today')), '%not_a_member%', 'and neither can another couple');
select alike(tests.try_as(null, pg_temp.ask('A', 'today')), '%not_a_member%', 'nor anyone signed out');
select alike(tests.try_as(tests.uid('a1'), format('select * from public.todays_prompt(%L, %L)', (select id from ids where name = 'A'), (select d - 3 from day where name = 'today'))), '%bad_date%', 'only a day either side of today is allowed');
select is(tests.try_as(tests.uid('b1'), pg_temp.ask('B', 'today')), 'ok', 'another couple gets their own');

-- Hidden until you answer ------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), pg_temp.answer('a2', 'today', 'Your laugh when you think no one is listening.')), 'ok', 'one of them answers');
select is(pg_temp.seen('a1', 'today'), 0::bigint, 'the other cannot see it, however they ask');
select is(tests.call_as(tests.uid('a1'), format('select to_jsonb(t) from public.todays_prompt(%L, %L) t', (select id from ids where name = 'A'), (select d from day where name = 'today'))) -> 'partner_answered', 'true'::jsonb, 'they can be told that their partner has answered');
select is(tests.call_as(tests.uid('a1'), format('select to_jsonb(t) from public.todays_prompt(%L, %L) t', (select id from ids where name = 'A'), (select d from day where name = 'today'))) -> 'i_answered', 'false'::jsonb, 'and that they have not');
select is(tests.call_as(tests.uid('a1'), format('select to_jsonb(public.partner_answered(%L))', pg_temp.prompt('today'))), 'true'::jsonb, 'the history can say the same');
select is((select body from public.push_outbox where user_id = tests.uid('a1') and kind = 'question_answer'), 'Answered today''s question. Your turn.', 'and the notification says it is their turn, not what was written');
select is(pg_temp.seen('s', 'today'), 0::bigint, 'a stranger sees nothing');
select is(pg_temp.seen('b1', 'today'), 0::bigint, 'nor does another couple');

select is(tests.try_as(tests.uid('a1'), pg_temp.answer('a1', 'today', 'The way you hum while cooking.')), 'ok', 'the second person answers');
select is(pg_temp.seen('a1', 'today'), 2::bigint, 'now they see both');
select is(pg_temp.seen('a2', 'today'), 2::bigint, 'and so does the first');
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'question_answer'), 'Both answers are in. Take a look.', 'the first is told both are in');

-- Locked once both are in -------------------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a2'), format('update public.question_responses set body = ''changed my mind'' where prompt_id = %L and user_id = %L', pg_temp.prompt('today'), tests.uid('a2'))), '%answers_locked%', 'once both have answered, neither can reword theirs');
select alike(tests.try_as(tests.uid('a1'), format('update public.question_responses set body = ''changed my mind'' where prompt_id = %L and user_id = %L', pg_temp.prompt('today'), tests.uid('a1'))), '%answers_locked%', 'including the one who answered second');

-- Before then, you can reword yours -------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.ask('A', 'yesterday')), 'ok', 'yesterday has its own question');
select is(tests.try_as(tests.uid('a1'), pg_temp.answer('a1', 'yesterday', 'first thought')), 'ok', 'answered');
select is(tests.try_as(tests.uid('a1'), format('update public.question_responses set body = ''better wording'' where prompt_id = %L and user_id = %L', pg_temp.prompt('yesterday'), tests.uid('a1'))), 'ok', 'and reworded while the partner has not answered');

-- What nobody can do --------------------------------------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a2'), pg_temp.answer('a1', 'yesterday', 'speaking for them')), '%row-level security%', 'answering as someone else');
select alike(tests.try_as(tests.uid('b1'), format('insert into public.question_responses (prompt_id, relationship_id, user_id, body) values (%L, %L, %L, ''x'')', pg_temp.prompt('yesterday'), (select id from ids where name = 'A'), tests.uid('b1'))), '%row-level security%', 'answering another couple''s question');
select alike(tests.try_as(tests.uid('a2'), pg_temp.answer('a2', 'yesterday', '   ')), '%check%', 'an empty answer');
select alike(tests.try_as(tests.uid('a2'), pg_temp.answer('a2', 'yesterday', repeat('x', 1001))), '%check%', 'or one over a thousand characters');
select alike(tests.try_as(tests.uid('a1'), 'insert into public.daily_questions (body, category) values (''A question of my own, please?'', ''us'')'), '%permission denied%', 'the bank is not editable from the app');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.relationship_prompts (relationship_id, question_id, prompt_on) select %L, id, date ''2020-01-01'' from public.daily_questions limit 1', (select id from ids where name = 'A'))), '%permission denied%', 'and a couple cannot pick their own prompts');

-- Never the same question twice until the bank has run out ------------------------------------------------------------------------------------------------------------
select tests.sudo(format($$
  insert into public.relationship_prompts (relationship_id, question_id, prompt_on)
  select %L, q.id, date '2020-01-01' + (row_number() over ())::int
    from public.daily_questions q
   where q.active and q.tier = 'free' and q.locale = 'en'
     and q.id not in (select question_id from public.relationship_prompts where relationship_id = %L)
     and q.body <> 'Thank me for something small.'
$$, (select id from ids where name = 'A'), (select id from ids where name = 'A')));
select is(tests.try_as(tests.uid('a1'), pg_temp.ask('A', 'tomorrow')), 'ok', 'tomorrow gets a question');
select is((select q.body from public.relationship_prompts rp join public.daily_questions q on q.id = rp.question_id where rp.relationship_id = (select id from ids where name = 'A') and rp.prompt_on = (select d from day where name = 'tomorrow')), 'Thank me for something small.', 'and it is the only one this couple has not had');

-- Going away ---------------------------------------------------------------------------------------------------------------------------------------------------------------
delete from public.profiles where id = tests.uid('a2');
select is((select count(*)::int from public.question_responses where user_id = tests.uid('a2')), 0, 'an account''s answers go with it');
select is((select count(*)::int from public.question_responses where user_id = tests.uid('a1') and prompt_id = pg_temp.prompt('today')), 1, 'and their partner keeps their own');

select * from finish();
rollback;
