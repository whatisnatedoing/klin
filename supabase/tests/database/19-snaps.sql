-- Snaps: photos and videos in the chat, kept there, and streaks that can need both of you.
begin;
select plan(47);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
-- Send one photo or video as a person, through the same function the app calls.
create function pg_temp.send(p_who text, p_id uuid, p_kind text, p_mime text, p_size integer default 2000, p_ms integer default null, p_folder text default null) returns text language sql as $$
  select format('select public.send_media_message(%L, %L, %L, null, %L, %L, %s, 800, 600, %s, null)',
    p_id, pg_temp.rel('A'), p_kind, pg_temp.rel('A') || '/' || coalesce(p_folder, tests.uid(p_who)::text) || '/' || p_id || '.bin', p_mime, p_size, coalesce(p_ms::text, 'null'))
$$;
-- A snap from some days ago, written straight into the tables (the app cannot set created_at).
create function pg_temp.past(p_who text, p_days_ago integer, p_kind text default 'image', p_file boolean default true) returns text language sql as $$
  select format($q$with m as (insert into public.messages (conversation_id, relationship_id, sender_id, client_id, kind, created_at)
      select c.id, c.relationship_id, %L, gen_random_uuid(), %L, (now() at time zone 'utc')::date::timestamptz - %s * interval '1 day' + interval '12 hours'
        from public.conversations c where c.relationship_id = %L returning id)
    insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes)
      select m.id, %L, %L || '/' || %L || '/' || m.id || '.bin', 'image/jpeg', 1000 from m where %L::boolean$q$,
    tests.uid(p_who), p_kind, p_days_ago, pg_temp.rel('A'), pg_temp.rel('A'), pg_temp.rel('A'), tests.uid(p_who), p_file)
$$;
create function pg_temp.text_msg(p_who text) returns text language sql as $$
  select format($q$insert into public.messages (conversation_id, relationship_id, sender_id, client_id, kind, body)
      select c.id, c.relationship_id, %L, gen_random_uuid(), 'text', 'hello' from public.conversations c where c.relationship_id = %L$q$, tests.uid(p_who), pg_temp.rel('A'))
$$;
create function pg_temp.mem(p_by text) returns text language sql as $$
  select format('insert into public.memories (relationship_id, author_id, title) values (%L, %L, ''m'')', pg_temp.rel('A'), tests.uid(p_by))
$$;
create function pg_temp.clear() returns void language plpgsql as $$
begin
  perform tests.sudo('delete from public.message_attachments');
  perform tests.sudo('delete from public.messages');
  perform tests.sudo('delete from public.memories');
end $$;
create function pg_temp.status(p_who text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform tests.as_user(tests.uid(p_who));
  select to_jsonb(x) into r from public.streak_status(pg_temp.rel('A'), (now() at time zone 'utc')::date) x;
  perform tests.reset();
  return r;
end $$;
grant execute on function pg_temp.rel(text), pg_temp.send(text, uuid, text, text, integer, integer, text), pg_temp.past(text, integer, text, boolean),
  pg_temp.text_msg(text), pg_temp.mem(text), pg_temp.clear(), pg_temp.status(text) to public;

-- Sending ---------------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '11111111-1111-4111-8111-111111111111', 'image', 'image/jpeg')), 'ok', 'you can send a photo');
select is(tests.count_as(tests.uid('a2'), $$select 1 from public.messages where kind = 'image'$$), 1::bigint, 'your partner sees it as a message');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.message_attachments'), 1::bigint, 'with its file attached, in the same step');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.message_attachments'), 0::bigint, 'another couple sees neither');
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '11111111-1111-4111-8111-111111111111', 'image', 'image/jpeg')), 'ok', 'sending the same photo again is harmless');
select is((select count(*)::int from public.message_attachments), 1, 'and is stored once');
select is(tests.try_as(tests.uid('a2'), pg_temp.send('a2', '22222222-2222-4222-8222-222222222222', 'video', 'video/mp4', 9000, 12000)), 'ok', 'your partner can send a video');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '33333333-3333-4333-8333-333333333333', 'text', 'image/jpeg')), '%bad_media%', 'only photos and videos go through this door');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '33333333-3333-4333-8333-333333333333', 'video', 'image/jpeg')), '%bad_media%', 'and the file has to be what it says it is');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '33333333-3333-4333-8333-333333333333', 'image', 'image/jpeg', 60000000)), '%bad_media%', 'fifty megabytes is the most');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '33333333-3333-4333-8333-333333333333', 'video', 'video/mp4', 9000, 61000)), '%bad_media%', 'and a video is a minute at most');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '33333333-3333-4333-8333-333333333333', 'image', 'image/jpeg', 2000, null, tests.uid('a2')::text)), '%row-level security%', 'the file has to be in your own folder');
select alike(tests.try_as(tests.uid('a1'), format('select public.send_media_message(%L, %L, ''image'', null, %L, ''image/jpeg'', 2000)', '33333333-3333-4333-8333-333333333333', pg_temp.rel('A'), pg_temp.rel('B') || '/' || tests.uid('a1') || '/x.jpg')), '%check%', 'and in your own space');
select alike(tests.try_as(tests.uid('s'), format('select public.send_media_message(%L, %L, ''image'', null, %L, ''image/jpeg'', 2000)', '44444444-4444-4444-8444-444444444444', pg_temp.rel('A'), pg_temp.rel('A') || '/' || tests.uid('s') || '/x.jpg')), '%not_found%', 'a stranger cannot send into your chat');
select is((select count(*)::int from public.messages where kind in ('image', 'video')), 2, 'none of the refused ones left a message behind');
select is(tests.try_as(tests.uid('a1'), pg_temp.send('a1', '55555555-5555-4555-8555-555555555555', 'image', 'image/png')), 'ok', 'one more, to delete');
select is(tests.try_as(tests.uid('a1'), $$update public.messages set deleted_at = now() where id = '55555555-5555-4555-8555-555555555555'$$), 'ok', 'you can delete your own photo');
select is((select count(*)::int from public.message_attachments where message_id = '55555555-5555-4555-8555-555555555555'), 0, 'and its file record goes with it');
select is(tests.try_as(tests.uid('a2'), $$update public.messages set deleted_at = now() where id = '11111111-1111-4111-8111-111111111111'$$), 'ok', 'your partner cannot delete it: the update runs but...');
select is((select deleted_at is null from public.messages where id = '11111111-1111-4111-8111-111111111111'), true, '...changes nothing');

-- The notification says what it is ------------------------------------------------------------------------------------------------------------------------
select tests.as_user(tests.uid('a2'));
select public.register_device('ExponentPushToken[a2phone0123456789]', 'ios');
select tests.reset();
select tests.sudo(format($$update public.user_preferences set notifications = '{"preview": true}' where user_id = %L$$, tests.uid('a2')));
select tests.sudo('delete from public.push_outbox');
select tests.try_as(tests.uid('a1'), pg_temp.send('a1', '66666666-6666-4666-8666-666666666666', 'image', 'image/jpeg'));
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'message' order by ctid desc limit 1), 'Sent you a photo', 'with previews on, a photo is announced as a photo');
select tests.try_as(tests.uid('a1'), pg_temp.send('a1', '77777777-7777-4777-8777-777777777777', 'video', 'video/mp4', 5000, 3000));
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'message' order by ctid desc limit 1), 'Sent you a video', 'and a video as a video');
select tests.sudo(format($$update public.user_preferences set notifications = '{}' where user_id = %L$$, tests.uid('a2')));
select tests.sudo('delete from public.push_outbox');
select tests.try_as(tests.uid('a1'), pg_temp.send('a1', '88888888-8888-4888-8888-888888888888', 'image', 'image/jpeg'));
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'message' order by ctid desc limit 1), 'Sent you a message', 'with previews off it says nothing about what it is');

-- Streak settings -----------------------------------------------------------------------------------------------------------------------------------
select tests.sudo(format('insert into public.streak_optins (relationship_id, user_id) values (%L, %L), (%L, %L)', pg_temp.rel('A'), tests.uid('a1'), pg_temp.rel('A'), tests.uid('a2')));
select tests.sudo(format('insert into public.streak_settings (relationship_id, counts, grace_days) values (%L, array[''snap''], 0)', pg_temp.rel('A')));
select is(tests.try_as(tests.uid('a1'), format('update public.streak_settings set counts = array[''snap'', ''message''], needs_both = true where relationship_id = %L', pg_temp.rel('A'))), 'ok', 'snaps are something a streak can count, and "both of us" can be switched on');
select alike(tests.try_as(tests.uid('a2'), format('update public.streak_settings set counts = array[''mood'', ''snap''] where relationship_id = %L', pg_temp.rel('A'))), '%no_mood_with_both%', 'mood cannot be counted while both of you have to show up');
select tests.sudo(format('update public.streak_settings set counts = array[''mood'', ''snap''], needs_both = false where relationship_id = %L', pg_temp.rel('A')));
select alike(tests.try_as(tests.uid('a2'), format('update public.streak_settings set needs_both = true where relationship_id = %L', pg_temp.rel('A'))), '%no_mood_with_both%', 'and "both of us" cannot be switched on while mood counts');
select tests.sudo(format('update public.streak_settings set counts = array[''snap''], needs_both = true where relationship_id = %L', pg_temp.rel('A')));

-- Both of us ------------------------------------------------------------------------------------------------------------------------------------------
select pg_temp.clear();
select tests.sudo(pg_temp.past('a1', 0));
select is((pg_temp.status('a1') ->> 'current_run')::int, 0, 'one of you sending today is not yet a day');
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, false, 'it does not count as today yet');
select is((pg_temp.status('a1') ->> 'mine_today') || ',' || (pg_temp.status('a1') ->> 'partner_today'), 'true,false', 'you can see that you have sent and your partner has not');
select is((pg_temp.status('a2') ->> 'mine_today') || ',' || (pg_temp.status('a2') ->> 'partner_today'), 'false,true', 'and they see it the other way round');
select tests.sudo(pg_temp.text_msg('a2'));
select is((pg_temp.status('a1') ->> 'partner_today')::boolean, false, 'a text message is not a snap');
select tests.sudo(pg_temp.past('a2', 0, 'image', false));
select is((pg_temp.status('a1') ->> 'partner_today')::boolean, false, 'and neither is a photo message with no file');
select tests.sudo(pg_temp.past('a2', 0));
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, true, 'when you have both sent one, today counts');
select is((pg_temp.status('a1') ->> 'current_run')::int, 1, 'and it is a run of one');
select tests.sudo(pg_temp.past('a1', 1)); select tests.sudo(pg_temp.past('a2', 1, 'video'));
select is((pg_temp.status('a1') ->> 'current_run')::int, 2, 'a photo from one and a video from the other count the same');
select tests.sudo(pg_temp.past('a1', 2)); select tests.sudo(pg_temp.past('a1', 3)); select tests.sudo(pg_temp.past('a2', 3));
select is((pg_temp.status('a1') ->> 'current_run')::int, 2, 'a day when only one of you sent breaks the run, with no grace');
select tests.sudo(format('update public.streak_settings set grace_days = 1 where relationship_id = %L', pg_temp.rel('A')));
select is((pg_temp.status('a1') ->> 'current_run')::int, 3, 'with a day of grace it is only a day missed');
select tests.sudo(format('update public.streak_settings set needs_both = false where relationship_id = %L', pg_temp.rel('A')));
select is((pg_temp.status('a1') ->> 'current_run')::int, 4, 'with "either of us" the day when one of you sent counts');
select is(jsonb_typeof(pg_temp.status('a1') -> 'mine_today') = 'null' and jsonb_typeof(pg_temp.status('a1') -> 'partner_today') = 'null', true, 'and nobody is told who sent today');

-- What counts ------------------------------------------------------------------------------------------------------------------------------------------
select pg_temp.clear();
select tests.sudo(pg_temp.text_msg('a2'));
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, false, 'a text message does not count towards a snap streak');
select tests.sudo(format('update public.streak_settings set counts = array[''message''] where relationship_id = %L', pg_temp.rel('A')));
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, true, 'but counts when messages count');
select pg_temp.clear();
select tests.sudo(pg_temp.past('a1', 0));
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, true, 'and so does a snap, because a snap is a message');
select tests.sudo(format('update public.streak_settings set counts = array[''snap''] where relationship_id = %L', pg_temp.rel('A')));
select is(tests.try_as(tests.uid('a1'), $$update public.messages set deleted_at = now() where kind = 'image'$$), 'ok', 'delete the photo');
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, false, 'and a deleted snap does not count');
select pg_temp.clear();
select tests.sudo(format('update public.streak_settings set counts = array[''memory''], needs_both = true where relationship_id = %L', pg_temp.rel('A')));
select tests.sudo(pg_temp.mem('a1'));
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, false, 'with memories, one of you adding one is not enough either');
select tests.sudo(pg_temp.mem('a2'));
select is((pg_temp.status('a1') ->> 'counted_today')::boolean, true, 'both of you adding one is');
select is((select count(*)::int from public.streak_status(pg_temp.rel('A'), current_date)), 0, 'and with no one signed in the status is empty');
select * from finish();
rollback;
