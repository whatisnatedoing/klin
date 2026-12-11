-- Chat extras: search, the messages around a result, the unread count, and the thank-you.
begin;
select plan(29);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.mid(n integer) returns uuid language sql as $$ select md5('klin-msg:' || n)::uuid $$;
-- A message written straight into the table (the app cannot set created_at), n minutes ago.
create function pg_temp.say(n integer, p_who text, p_body text, p_mins integer, p_kind text default 'text') returns void language sql as $$
  select tests.sudo(format($q$insert into public.messages (id, conversation_id, relationship_id, sender_id, client_id, kind, body, created_at)
      select %L, c.id, c.relationship_id, %L, %L, %L, %L, now() - %s * interval '1 minute' from public.conversations c where c.relationship_id = %L$q$,
    pg_temp.mid(n), tests.uid(p_who), pg_temp.mid(n), p_kind, p_body, p_mins, pg_temp.rel('A')))
$$;
create function pg_temp.hits(p_who text, p_q text) returns bigint language sql as $$
  select tests.count_as(tests.uid(p_who), format('select * from public.search_messages(%L, %L)', pg_temp.rel('A'), p_q))
$$;

-- Thank-yous ----------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$select public.send_appreciation(%L, %L, 'Thank you for dinner')$$, pg_temp.mid(1), pg_temp.rel('A'))), 'ok', 'you can send a thank-you');
select is(tests.count_as(tests.uid('a2'), format($$select 1 from public.messages where id = %L and kind = 'appreciation' and body = 'Thank you for dinner'$$, pg_temp.mid(1))), 1::bigint, 'your partner receives it as one');
select is(tests.count_as(tests.uid('b1'), format($$select 1 from public.messages where id = %L$$, pg_temp.mid(1))), 0::bigint, 'another couple cannot see it');
select is(tests.try_as(tests.uid('a1'), format($$select public.send_appreciation(%L, %L, 'Thank you for dinner')$$, pg_temp.mid(1), pg_temp.rel('A'))), 'ok', 'sending the same one again is fine');
select is((select count(*) from public.messages where id = pg_temp.mid(1)), 1::bigint, 'and it is stored once');
select alike(tests.try_as(tests.uid('a1'), format($$select public.send_appreciation(gen_random_uuid(), %L, '   ')$$, pg_temp.rel('A'))), '%bad_appreciation%', 'a thank-you with no words is refused');
select alike(tests.try_as(tests.uid('a1'), format($$select public.send_appreciation(gen_random_uuid(), %L, %L)$$, pg_temp.rel('A'), repeat('x', 281))), '%bad_appreciation%', 'and so is one over 280 characters');
select is(tests.try_as(tests.uid('a1'), format($$select public.send_appreciation(gen_random_uuid(), %L, %L)$$, pg_temp.rel('A'), repeat('x', 280))), 'ok', 'exactly 280 is fine');
select alike(tests.try_as(tests.uid('s'), format($$select public.send_appreciation(gen_random_uuid(), %L, 'hi')$$, pg_temp.rel('A'))), '%not_found%', 'a stranger cannot send one into your chat');
select alike(tests.try_as(tests.uid('a1'), format($$update public.messages set body = 'Thanks' where id = %L$$, pg_temp.mid(1))), '%read_only_column%', 'a thank-you cannot be edited');
select is(tests.try_as(tests.uid('a1'), format($$update public.messages set deleted_at = now() where id = %L$$, pg_temp.mid(1))), 'ok', 'but it can be deleted');
select is(tests.try_as(tests.uid('a1'), format($$select public.send_appreciation(gen_random_uuid(), %L, %L)$$, pg_temp.rel('A'), 'ok')), 'ok', 'and you can send another');
select is((select count(*) from public.push_outbox where kind = 'message' and body = 'Sent you a thank-you'), 0::bigint, 'no push says anything about the words when the partner has no device');

-- Search ----------------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo('delete from public.messages');
select pg_temp.say(10, 'a1', 'Dinner at Bukka Hut on Friday?', 50);
select pg_temp.say(11, 'a2', 'Yes! I am 100% sure', 49);
select pg_temp.say(12, 'a1', 'saving the snake_case joke', 48);
select pg_temp.say(13, 'a2', 'Thank you for the flowers', 47, 'appreciation');
select is(pg_temp.hits('a2', 'bukka'), 1::bigint, 'search finds a word, ignoring capitals');
select is(pg_temp.hits('a1', 'FRIDAY'), 1::bigint, 'either of you can search');
select is(pg_temp.hits('a1', '100%'), 1::bigint, 'a percent sign is matched as itself');
select is(pg_temp.hits('a1', '%%'), 0::bigint, 'and is not a wildcard');
select is(pg_temp.hits('a1', 'e_c'), 1::bigint, 'an underscore is matched as itself');
select is(pg_temp.hits('a1', 'd_n'), 0::bigint, 'and is not a wildcard either');
select is(pg_temp.hits('a1', 'flowers'), 1::bigint, 'thank-yous are searched too');
select is(pg_temp.hits('a1', 'b'), 0::bigint, 'one character finds nothing');
select is(pg_temp.hits('b1', 'bukka'), 0::bigint, 'another couple finds nothing in your chat');
select is(tests.count_as(tests.uid('a1'), format($$select * from public.search_messages(%L, 'e', null, 30)$$, pg_temp.rel('A'))), 0::bigint, 'a short query is refused whatever the other arguments');
select is(tests.call_as(tests.uid('a1'), format($$select to_jsonb(x.id) from public.search_messages(%L, 'er') x limit 1$$, pg_temp.rel('A'))) #>> '{}', pg_temp.mid(13)::text, 'newest comes first');

-- Around a result -----------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo('delete from public.messages');
select pg_temp.say(n, case when n % 2 = 0 then 'a1' else 'a2' end, 'line ' || n, 100 - n) from generate_series(1, 9) n;
select is(tests.count_as(tests.uid('a2'), format($$select * from public.message_context(%L, 2)$$, pg_temp.mid(5))), 5::bigint, 'two either side and the message itself');
select is(tests.count_as(tests.uid('a2'), format($$select * from public.message_context(%L, 3)$$, pg_temp.mid(1))), 4::bigint, 'at the start there is nothing before it');
select is(tests.count_as(tests.uid('b1'), format($$select * from public.message_context(%L, 3)$$, pg_temp.mid(5))), 0::bigint, 'another couple gets nothing');

-- Unread --------------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.call_as(tests.uid('a1'), format('select public.chat_unread(%L)::text::jsonb', pg_temp.rel('A'))), '5'::jsonb, 'your own messages never count, only your partner''s');
select is(tests.call_as(tests.uid('a2'), format('select public.chat_unread(%L)::text::jsonb', pg_temp.rel('A'))), '4'::jsonb, 'unread is your partner''s messages after the one you last read (all, if none)');
select * from finish();
rollback;
