-- Voice notes: stored with their message, limited in length and size, private to the two of you.
begin;
select plan(13);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.mid(n integer) returns uuid language sql as $$ select md5('klin-voice:' || n)::uuid $$;
-- Send as a person: n is the message, ms its length, bytes its size, mime its type.
create function pg_temp.say(p_n integer, p_ms integer default 12000, p_bytes integer default 90000, p_mime text default 'audio/mp4') returns text language sql as $$
  select format($q$select public.send_voice_message(%L, %L, null, %L, %L, %s, %s)$q$, pg_temp.mid(p_n), pg_temp.rel('A'),
    pg_temp.rel('A') || '/' || tests.uid('a1') || '/' || p_n || '.m4a', p_mime, p_bytes, p_ms)
$$;
grant execute on function pg_temp.rel(text), pg_temp.mid(integer), pg_temp.say(integer, integer, integer, text) to public;
select tests.as_user(tests.uid('a2')); select public.register_device('ExponentPushToken[a2phone0123456789]', 'ios'); select tests.reset();
select tests.sudo('delete from public.push_outbox');

select is(tests.try_as(tests.uid('a1'), pg_temp.say(1)), 'ok', 'you can send a voice note');
select is((select kind::text from public.messages where id = pg_temp.mid(1)), 'voice', 'it is a message of its own kind');
select is(tests.count_as(tests.uid('a2'), format($$select 1 from public.message_attachments where message_id = %L and duration_ms = 12000 and mime_type = 'audio/mp4'$$, pg_temp.mid(1))), 1::bigint, 'your partner sees the recording and its length');
select is(tests.count_as(tests.uid('b1'), format($$select 1 from public.messages where id = %L$$, pg_temp.mid(1))), 0::bigint, 'another couple does not');
select is(tests.try_as(tests.uid('a1'), pg_temp.say(1)), 'ok', 'sending the same one again is fine');
select is((select count(*) from public.message_attachments where message_id = pg_temp.mid(1)), 1::bigint, 'and it is stored once');
select alike(tests.try_as(tests.uid('a1'), pg_temp.say(2, 400)), '%bad_media%', 'under half a second is refused');
select alike(tests.try_as(tests.uid('a1'), pg_temp.say(3, 301000)), '%bad_media%', 'over five minutes is refused');
select is(tests.try_as(tests.uid('a1'), pg_temp.say(4, 300000)), 'ok', 'exactly five minutes is fine');
select alike(tests.try_as(tests.uid('a1'), pg_temp.say(5, 12000, 20971521)), '%bad_media%', 'over 20 MB is refused');
select alike(tests.try_as(tests.uid('a1'), pg_temp.say(6, 12000, 90000, 'video/mp4')), '%bad_media%', 'it must be audio');
select alike(tests.try_as(tests.uid('s'), pg_temp.say(7)), '%not_found%', 'a stranger cannot send one into your chat');
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'message' order by ctid limit 1), 'Sent you a voice note', 'the push says what it is, never more');
select * from finish();
rollback;
