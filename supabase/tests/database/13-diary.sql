-- Diary: private stays private, shared is read-only for the partner, comments only live on shared pages.
begin;
select plan(41);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

create function pg_temp.entry(p_by text, p_vis text default 'private', p_body text default 'Today was long.', p_title text default null, p_day date default (now() at time zone 'utc')::date, p_couple text default 'A') returns text language sql as $$
  select format('insert into public.diary_entries (relationship_id, author_id, visibility, title, body, entry_on) values (%L, %L, %L, %L, %L, %L)',
    (select id from ids where name = p_couple), tests.uid(p_by), p_vis, p_title, p_body, p_day)
$$;
grant execute on function pg_temp.entry(text, text, text, text, date, text) to public;
create function pg_temp.token(p text) returns text language sql as $$ select 'ExponentPushToken[' || p || '0123456789]' $$;
grant execute on function pg_temp.token(text) to public;
select tests.as_user(tests.uid('a2')); select public.register_device(pg_temp.token('a2phone'), 'ios'); select tests.reset();
select tests.as_user(tests.uid('a1')); select public.register_device(pg_temp.token('a1phone'), 'ios'); select tests.reset();

-- Writing -----------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.entry('a1', 'private', 'Told nobody about the interview.', 'Secret')), 'ok', 'an entry can be written');
select is((select visibility from public.diary_entries where title = 'Secret'), 'private', 'private is the default kind');
select alike(tests.try_as(tests.uid('a1'), pg_temp.entry('a1', 'private', '   ')), '%check%', 'an entry needs words');
select alike(tests.try_as(tests.uid('a1'), pg_temp.entry('a1', 'private', repeat('x', 10001))), '%check%', 'and has a limit');
select alike(tests.try_as(tests.uid('a1'), pg_temp.entry('a1', 'public')), '%check%', 'private and shared are the only kinds');
select alike(tests.try_as(tests.uid('a1'), pg_temp.entry('a1', 'private', 'x', null, ((now() at time zone 'utc')::date + 5))), '%invalid_date%', 'it cannot be dated far in the future');
select alike(tests.try_as(tests.uid('a2'), pg_temp.entry('a1')), '%row-level security%', 'nobody can write as someone else');
select alike(tests.try_as(tests.uid('b1'), pg_temp.entry('b1', 'private', 'x', null, (now() at time zone 'utc')::date, 'A')), '%row-level security%', 'or into another couple''s space');
select alike(tests.try_as(tests.uid('s'), pg_temp.entry('s')), '%row-level security%', 'or without a space of their own');

-- Private is private ----------------------------------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.diary_entries'), 1::bigint, 'you can read your own');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.diary_entries'), 0::bigint, 'your partner cannot see that it exists');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.diary_entries'), 0::bigint, 'another couple sees nothing');
select is(tests.count_as(tests.uid('a2'), format('select * from public.search_diary(%L, %L)', (select id from ids where name = 'A'), 'interview')), 0::bigint, 'search does not find it for your partner either');
select is(tests.count_as(tests.uid('a1'), format('select * from public.search_diary(%L, %L)', (select id from ids where name = 'A'), 'INTERVIEW')), 1::bigint, 'but finds it for you, ignoring case');
select is(tests.count_as(tests.uid('a1'), format('select * from public.search_diary(%L, %L)', (select id from ids where name = 'A'), 'i')), 0::bigint, 'search waits for two letters');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2')), 0, 'a private entry sends no notification');

-- Sharing -----------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.entry('a1', 'shared', 'Our Sunday by the river.', 'Sunday')), 'ok', 'a shared entry can be written');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.diary_entries'), 1::bigint, 'your partner reads the shared one and only that');
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'diary_shared'), 'Shared a diary entry with you.', 'they are told that you shared, not what');
select is(tests.try_as(tests.uid('a2'), format('update public.diary_entries set body = ''changed'' where title = ''Sunday''')), 'ok', 'a partner''s attempt to edit (affects nothing)');
select is((select body from public.diary_entries where title = 'Sunday'), 'Our Sunday by the river.', 'and indeed changes nothing');
select is(tests.try_as(tests.uid('a2'), 'delete from public.diary_entries where title = ''Sunday'''), 'ok', 'nor can they delete it');
select is((select count(*)::int from public.diary_entries where title = 'Sunday'), 1, 'and it is still there');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.diary_entries'), 0::bigint, 'another couple still sees nothing');
select is(tests.try_as(tests.uid('a1'), 'update public.diary_entries set visibility = ''shared'' where title = ''Secret'''), 'ok', 'a private entry can be shared later');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'diary_shared'), 2, 'which tells them once');
select is(tests.try_as(tests.uid('a1'), 'update public.diary_entries set body = ''Edited by me.'' where title = ''Secret'''), 'ok', 'the author can keep editing');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'diary_shared'), 2, 'without telling them again');
select alike(tests.try_as(tests.uid('a1'), 'update public.diary_entries set author_id = ' || quote_literal(tests.uid('a2')) || ' where title = ''Secret'''), '%permission denied%', 'an entry cannot be handed to someone else');

-- Comments -----------------------------------------------------------------------------------------------------------------------------------------------
create function pg_temp.comment(p_by text, p_title text, p_body text default 'I loved this.') returns text language sql as $$
  select format('insert into public.diary_comments (entry_id, relationship_id, author_id, body) select id, relationship_id, %L, %L from public.diary_entries where title = %L', tests.uid(p_by), p_body, p_title)
$$;
grant execute on function pg_temp.comment(text, text, text) to public;
select is(tests.try_as(tests.uid('a2'), pg_temp.comment('a2', 'Sunday')), 'ok', 'a partner can comment on a shared entry');
select is((select body from public.push_outbox where user_id = tests.uid('a1') and kind = 'diary_comment'), 'Commented on your diary entry.', 'the author is told, without the words');
select is(tests.try_as(tests.uid('a1'), pg_temp.comment('a1', 'Sunday', 'Me too.')), 'ok', 'the author can reply');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'diary_comment'), 0, 'and does not notify themself or the partner of their own reply');
select alike(tests.try_as(tests.uid('a2'), pg_temp.comment('a2', 'Sunday', '  ')), '%check%', 'a comment needs words');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.diary_comments'), 0::bigint, 'another couple sees no comments');
select is(tests.try_as(tests.uid('a1'), 'delete from public.diary_comments where author_id = ' || quote_literal(tests.uid('a2'))), 'ok', 'the entry''s author can remove a comment');
select is((select count(*)::int from public.diary_comments where author_id = tests.uid('a2')), 0, 'and it is gone');
select tests.sudo(pg_temp.comment('a2', 'Sunday', 'Second thoughts.'));
select is(tests.try_as(tests.uid('a2'), 'delete from public.diary_comments where author_id = ' || quote_literal(tests.uid('a2'))), 'ok', 'a comment''s writer can remove it too');

-- Taking an entry back ---------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo(pg_temp.comment('a2', 'Sunday', 'Still here?'));
select is(tests.try_as(tests.uid('a1'), 'update public.diary_entries set visibility = ''private'' where title = ''Sunday'''), 'ok', 'a shared entry can be taken back');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.diary_entries where title = ''Sunday'''), 0::bigint, 'it disappears for the partner');
select is((select count(*)::int from public.diary_comments), 0, 'and the comments under it go');

select * from finish();
rollback;
