-- Reporting: only about something your partner made that you can see, never visible to the partner, carries its own evidence, and is cleaned up on schedule.
begin;
select plan(55);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
insert into ids select 'cA', id from public.conversations where relationship_id = (select id from ids where name = 'A');
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.id(n integer) returns uuid language sql as $$ select md5('klin-report:' || n)::uuid $$;
create function pg_temp.path(p_who text, p_file text) returns text language sql as $$ select pg_temp.rel('A') || '/' || tests.uid(p_who) || '/' || p_file $$;
grant execute on function pg_temp.rel(text), pg_temp.id(integer), pg_temp.path(text, text) to public;

-- Things a1 made: 1 a message, 2 a deleted message, 3 a message by a2, 4 a memory, 5 a private diary entry, 6 a shared one, 7 a sealed letter, 8 a delivered one.
-- Photos and videos: 11 on message 1, 12 on memory 4 (a photo), 13 on memory 4 (a video), 14 on shared entry 6, 15 on private entry 5, 16 on letter 8, 17 on letter 7, 18 on a bucket item.
select tests.sudo(format($q$insert into public.messages (id, conversation_id, relationship_id, sender_id, client_id, body, deleted_at) values
  (%L, %L, %L, %L, gen_random_uuid(), 'you are rubbish', null),
  (%L, %L, %L, %L, gen_random_uuid(), null, now()),
  (%L, %L, %L, %L, gen_random_uuid(), 'my own words', null)$q$,
  pg_temp.id(1), (select id from ids where name = 'cA'), pg_temp.rel('A'), tests.uid('a1'),
  pg_temp.id(2), (select id from ids where name = 'cA'), pg_temp.rel('A'), tests.uid('a1'),
  pg_temp.id(3), (select id from ids where name = 'cA'), pg_temp.rel('A'), tests.uid('a2')));
select tests.sudo(format($q$insert into public.message_attachments (id, message_id, relationship_id, storage_path, mime_type, size_bytes) values (%L, %L, %L, %L, 'image/jpeg', 1000)$q$,
  pg_temp.id(11), pg_temp.id(1), pg_temp.rel('A'), pg_temp.path('a1', 'm.jpg')));
select tests.sudo(format($q$insert into public.memories (id, relationship_id, author_id, title) values (%L, %L, %L, 'Lagos')$q$, pg_temp.id(4), pg_temp.rel('A'), tests.uid('a1')));
select tests.sudo(format($q$insert into public.memory_media (id, memory_id, relationship_id, position, kind, storage_path, thumb_path, duration_ms, mime_type, size_bytes) values
  (%L, %L, %L, 0, 'image', %L, null, null, 'image/jpeg', 1000), (%L, %L, %L, 1, 'video', %L, %L, 5000, 'video/mp4', 1000)$q$,
  pg_temp.id(12), pg_temp.id(4), pg_temp.rel('A'), pg_temp.path('a1', 'p.jpg'), pg_temp.id(13), pg_temp.id(4), pg_temp.rel('A'), pg_temp.path('a1', 'v.mp4'), pg_temp.path('a1', 'v.jpg')));
select tests.sudo(format($q$insert into public.diary_entries (id, relationship_id, author_id, visibility, body, entry_on) values
  (%L, %L, %L, 'private', 'secret', current_date), (%L, %L, %L, 'shared', 'shared words', current_date)$q$,
  pg_temp.id(5), pg_temp.rel('A'), tests.uid('a1'), pg_temp.id(6), pg_temp.rel('A'), tests.uid('a1')));
select tests.sudo(format($q$insert into public.diary_media (id, entry_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes) values
  (%L, %L, %L, %L, 0, %L, 'image/jpeg', 1000), (%L, %L, %L, %L, 0, %L, 'image/jpeg', 1000)$q$,
  pg_temp.id(14), pg_temp.id(6), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a1') || '/d6.jpg',
  pg_temp.id(15), pg_temp.id(5), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a1') || '/d5.jpg'));
select tests.sudo(format($q$insert into public.letters (id, relationship_id, author_id, recipient_id, body, deliver_at) values
  (%L, %L, %L, %L, 'sealed words', now() + interval '3 days'), (%L, %L, %L, %L, 'arrived words', now() - interval '1 hour')$q$,
  pg_temp.id(7), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2'), pg_temp.id(8), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2')));
select tests.sudo(format($q$insert into public.letter_media (id, letter_id, relationship_id, author_id, position, storage_path, mime_type, size_bytes) values
  (%L, %L, %L, %L, 0, %L, 'image/jpeg', 1000), (%L, %L, %L, %L, 0, %L, 'image/jpeg', 1000)$q$,
  pg_temp.id(16), pg_temp.id(8), pg_temp.rel('A'), tests.uid('a1'), pg_temp.path('a1', 'l8.jpg'),
  pg_temp.id(17), pg_temp.id(7), pg_temp.rel('A'), tests.uid('a1'), pg_temp.path('a1', 'l7.jpg')));
select tests.sudo(format($q$insert into public.bucket_list_items (id, relationship_id, author_id, title) values (%L, %L, %L, 'Sunrise')$q$, pg_temp.id(9), pg_temp.rel('A'), tests.uid('a1')));
select tests.sudo(format($q$insert into public.bucket_item_media (id, item_id, relationship_id, uploader_id, position, storage_path, mime_type, size_bytes) values (%L, %L, %L, %L, 0, %L, 'image/jpeg', 1000)$q$,
  pg_temp.id(18), pg_temp.id(9), pg_temp.rel('A'), tests.uid('a1'), pg_temp.path('a1', 'b.jpg')));

-- A report as a person; returns what create_report gave back.
create function pg_temp.rep(p_who text, p_kind text, p_target uuid, p_reason text default 'harassment', p_note text default null, p_ev jsonb default null, p_couple text default 'A') returns jsonb language sql as $$
  select tests.call_as(tests.uid(p_who), format('select public.create_report(%L, %L, %L, %L, %L, %L::jsonb)', pg_temp.rel(p_couple), p_kind, p_target, p_reason, p_note, p_ev))
$$;
create function pg_temp.err(p_who text, p_kind text, p_target uuid, p_reason text default 'harassment', p_note text default null, p_ev jsonb default null, p_couple text default 'A') returns text language sql as $$
  select tests.try_as(tests.uid(p_who), format('select public.create_report(%L, %L, %L, %L, %L, %L::jsonb)', pg_temp.rel(p_couple), p_kind, p_target, p_reason, p_note, p_ev))
$$;
grant execute on function pg_temp.rep(text, text, uuid, text, text, jsonb, text), pg_temp.err(text, text, uuid, text, text, jsonb, text) to public;
create temp table before_push as select count(*) as n from public.push_outbox;
grant all on before_push to public;

-- Making a report -----------------------------------------------------------------------------------------------------------------------------------
select is((pg_temp.rep('a2', 'message', pg_temp.id(1), 'harassment', 'It keeps happening.', '{"v":1,"text":"you are rubbish"}') ->> 'ok')::boolean, true, 'you can report your partner''s message');
create temp table first_report as select (pg_temp.rep('a2', 'message', pg_temp.id(1), 'harassment', null, '{"v":1,"text":"you are rubbish"}') ->> 'id')::uuid as id;
grant all on first_report to public;
select is((select count(*)::int from public.user_reports), 1, 'sending the same report again while it is open makes no second one');
select is((select id from first_report), (select id from public.user_reports), 'and hands back the first');
select is((pg_temp.rep('a2', 'message', pg_temp.id(1), 'threats_or_abuse', null, '{"v":1,"text":"you are rubbish"}') ->> 'deduped')::boolean, false, 'a different reason for the same message is a new report');
select is((select reported_user_id from public.user_reports where id = (select id from first_report)), tests.uid('a1'), 'the report records who it is about (the partner)');
select is((select reporter_id from public.user_reports where id = (select id from first_report)), tests.uid('a2'), 'and who made it (a server-side fact, not something the app says)');
select is((select note from public.user_reports where id = (select id from first_report)), 'It keeps happening.', 'the optional note is kept');

-- Only what you can see, only your partner's ---------------------------------------------------------------------------------------------------
select alike(pg_temp.err('a2', 'message', pg_temp.id(3), 'harassment', null, '{"v":1,"text":"my own words"}'), '%not_found%', 'you cannot report your own message');
select alike(pg_temp.err('a2', 'message', pg_temp.id(2), 'harassment', null, '{"v":1,"text":"x"}'), '%not_found%', 'nor one that was deleted');
select alike(pg_temp.err('a2', 'message', gen_random_uuid(), 'harassment', null, '{"v":1,"text":"x"}'), '%not_found%', 'nor one that does not exist');
select alike(pg_temp.err('b1', 'message', pg_temp.id(1), 'harassment', null, '{"v":1,"text":"x"}', 'A'), '%not_found%', 'someone outside the space cannot report into it');
select alike(pg_temp.err('b1', 'message', pg_temp.id(1), 'harassment', null, '{"v":1,"text":"x"}', 'B'), '%not_found%', 'nor point their own space at another couple''s message');
select alike(pg_temp.err('s', 'message', pg_temp.id(1), 'harassment', null, '{"v":1,"text":"x"}'), '%not_found%', 'a stranger with no space cannot either');
select alike(pg_temp.err('a2', 'diary_entry', pg_temp.id(5), 'harassment', null, '{"v":1,"text":"secret"}'), '%not_found%', 'a private diary entry cannot be reported (you cannot see it)');
select is((pg_temp.rep('a2', 'diary_entry', pg_temp.id(6), 'harassment', null, '{"v":1,"text":"shared words"}') ->> 'ok')::boolean, true, 'a shared one can');
select alike(pg_temp.err('a2', 'letter', pg_temp.id(7), 'harassment', null, '{"v":1,"text":"sealed words"}'), '%not_found%', 'a sealed letter cannot be reported (it has not arrived)');
select is((pg_temp.rep('a2', 'letter', pg_temp.id(8), 'harassment', null, '{"v":1,"text":"arrived words"}') ->> 'ok')::boolean, true, 'a delivered letter can');
select is((pg_temp.rep('a2', 'memory', pg_temp.id(4), 'harassment', null, '{"v":1,"text":"Lagos"}') ->> 'ok')::boolean, true, 'a memory can');
select tests.sudo(format($q$insert into public.memories (id, relationship_id, author_id, title) values (%L, %L, %L, 'Mine')$q$, pg_temp.id(19), pg_temp.rel('A'), tests.uid('a2')));
select alike(pg_temp.err('a2', 'memory', pg_temp.id(19), 'harassment', null, '{"v":1,"text":"Mine"}'), '%not_found%', 'a memory you wrote yourself is not your partner''s to be reported');

-- Evidence -------------------------------------------------------------------------------------------------------------------------------------------------
select alike(pg_temp.err('a2', 'message', pg_temp.id(1), 'hate'), '%invalid_evidence%', 'a report about something carries evidence');
select alike(pg_temp.err('a2', 'message', pg_temp.id(1), 'hate', null, '{"v":1,"text":"x","extra":"y"}'), '%invalid_evidence%', 'evidence with anything extra is refused');
select alike(pg_temp.err('a2', 'message', pg_temp.id(1), 'hate', null, jsonb_build_object('v', 1, 'text', repeat('x', 2001))), '%invalid_evidence%', 'and so is too much text');
select alike(pg_temp.err('a2', 'message', pg_temp.id(1), 'hate', null, '{"v":2,"text":"x"}'), '%invalid_evidence%', 'or an unknown version');
select alike(pg_temp.err('a2', 'photo', pg_temp.id(11), 'private_image_shared', null, '{"v":1,"text":"a photo"}'), '%invalid_evidence%', 'a photo report must hold the file');
select alike(pg_temp.err('a2', 'photo', pg_temp.id(11), 'private_image_shared', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'chat-media', 'path', pg_temp.path('a1', 'other.jpg'), 'kind', 'image')))), '%invalid_evidence%', 'and it must be that photo''s file, not some other path');
select alike(pg_temp.err('a2', 'photo', pg_temp.id(11), 'private_image_shared', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'memories', 'path', pg_temp.path('a1', 'm.jpg'), 'kind', 'image')))), '%invalid_evidence%', 'in its own bucket');
select is((pg_temp.rep('a2', 'photo', pg_temp.id(11), 'private_image_shared', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'chat-media', 'path', pg_temp.path('a1', 'm.jpg'), 'kind', 'image')))) ->> 'ok')::boolean, true, 'a chat photo is reported with its path');
select is((select evidence -> 'media' -> 0 ->> 'path' from public.user_reports where target_id = pg_temp.id(11)), pg_temp.path('a1', 'm.jpg'), 'and the path is kept so a moderator tool can sign it for that one review');
select alike(pg_temp.err('a2', 'video', pg_temp.id(12), 'harassment', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'memories', 'path', pg_temp.path('a1', 'p.jpg'), 'kind', 'video')))), '%not_found%', 'a photo cannot be reported as a video');
select is((pg_temp.rep('a2', 'video', pg_temp.id(13), 'harassment', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'memories', 'path', pg_temp.path('a1', 'v.mp4'), 'kind', 'video')))) ->> 'ok')::boolean, true, 'a memory video can');
select is((pg_temp.rep('a2', 'photo', pg_temp.id(16), 'unwanted_sexual_content', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'letter-media', 'path', pg_temp.path('a1', 'l8.jpg'), 'kind', 'image')))) ->> 'ok')::boolean, true, 'a photo on a delivered letter can');
select alike(pg_temp.err('a2', 'photo', pg_temp.id(17), 'harassment', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'letter-media', 'path', pg_temp.path('a1', 'l7.jpg'), 'kind', 'image')))), '%not_found%', 'one on a sealed letter cannot');
select alike(pg_temp.err('a2', 'photo', pg_temp.id(15), 'harassment', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'diary-media', 'path', tests.uid('a1') || '/d5.jpg', 'kind', 'image')))), '%not_found%', 'nor one on a private diary entry');
select is((pg_temp.rep('a2', 'photo', pg_temp.id(14), 'harassment', null, jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'diary-media', 'path', tests.uid('a1') || '/d6.jpg', 'kind', 'image')))) ->> 'ok')::boolean, true, 'but one on a shared entry can');
select alike(pg_temp.err('a2', 'message', pg_temp.id(1), 'harassment', repeat('x', 501), '{"v":1,"text":"x"}'), '%invalid_note%', 'a note has a limit');
select alike(pg_temp.err('a2', 'message', pg_temp.id(1), 'being_rude', null, '{"v":1,"text":"x"}'), '%invalid_reason%', 'and the reason must be one from the list');

-- Nobody else sees any of it -------------------------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.my_reports()'), (select count(*) from public.user_reports where reporter_id = tests.uid('a2')), 'you see your own reports through my_reports()');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.my_reports()'), 0::bigint, 'the person reported sees nothing');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.my_reports()'), 0::bigint, 'nor does anyone else');
select alike(tests.try_as(tests.uid('a1'), 'select 1 from public.user_reports'), '%permission denied%', 'the reported partner cannot read the table');
select alike(tests.try_as(tests.uid('a2'), 'select 1 from public.user_reports'), '%permission denied%', 'and the reporter cannot either: they use my_reports()');
select alike(tests.try_as(tests.uid('a2'), format($q$insert into public.user_reports (reporter_id, target_kind, reason, evidence) values (%L, 'other', 'other', '{"v":1}')$q$, tests.uid('a2'))), '%permission denied%', 'nobody writes to it directly');
select is(array(select jsonb_object_keys(to_jsonb(r)) from public.my_reports() r limit 0), '{}'::text[], 'my_reports() is queried without error');
select is((select count(*)::int from public.push_outbox) - (select n::int from before_push), 0, 'the partner is not notified in any way');

-- Limits ----------------------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo('delete from private.rate_limits');
select is((pg_temp.rep('a2', 'other', null, 'other', null, '{"v":1,"text":"something else"}') ->> 'ok')::boolean, true, 'a report about something else needs no item');
select alike(pg_temp.err('a2', 'other', pg_temp.id(1), 'other', null, '{"v":1,"text":"x"}'), '%invalid_evidence%', 'but it cannot name one, nor carry files');
select tests.sudo('delete from private.rate_limits');
select count(pg_temp.rep('a2', 'other', null, 'other', null, jsonb_build_object('v', 1, 'text', 'report ' || n))) from generate_series(1, 10) n;
select is(pg_temp.rep('a2', 'other', null, 'other', null, '{"v":1,"text":"one too many"}') ->> 'reason', 'rate_limited', 'there are at most ten a day');
select is(pg_temp.rep('a2', 'other', null, 'other', null, '{"v":1,"text":"report 3"}') ->> 'deduped', 'true', 'repeating one that exists is still not an error');

-- The space ending ------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo('delete from private.rate_limits');
select tests.sudo(format($q$update public.relationships set status = 'ended', ended_at = now() - interval '10 days' where id = %L$q$, pg_temp.rel('A')));
select is((pg_temp.rep('a2', 'message', pg_temp.id(1), 'hate', null, '{"v":1,"text":"you are rubbish"}') ->> 'ok')::boolean, true, 'in the 30 days after a space ends you can still report from it');
select tests.sudo(format($q$update public.relationships set ended_at = now() - interval '31 days' where id = %L$q$, pg_temp.rel('A')));
select alike(pg_temp.err('a2', 'message', pg_temp.id(1), 'self_harm', null, '{"v":1,"text":"you are rubbish"}'), '%not_found%', 'and not after');

-- Retention -----------------------------------------------------------------------------------------------------------------------------------------------------
create temp table counts as select count(*) as total from public.user_reports;
grant all on counts to public;
delete from public.profiles where id = tests.uid('a2');
select is((select count(*)::int from public.user_reports where reporter_id is null), (select total::int from counts), 'when the reporter''s account is purged every report loses its reporter');
select is((select count(*)::int from public.user_reports where orphaned_at is not null and evidence is not null), (select total::int from counts), 'and keeps its evidence, with the 90 days starting');
select is(private.purge_old_reports(), 0, 'nothing is deleted straight away');
select tests.sudo(format($q$update public.user_reports set orphaned_at = now() - interval '91 days' where id = %L$q$, (select id from first_report)));
select is(private.purge_old_reports(), 1, 'after 90 days the report goes');
select tests.sudo($q$update public.user_reports set status = 'resolved', resolved_at = now() - interval '13 months', resolution_note = 'done' where target_kind = 'letter'$q$);
select is(private.purge_old_reports(), 1, 'a report closed over a year ago goes too');
select * from finish();
rollback;
