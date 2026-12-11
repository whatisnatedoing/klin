-- Messages and their attachments, reactions and read state: isolation, spoofing, retries, edits, deletes, ended spaces.
begin;
select plan(57);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
insert into ids select 'cA', id from public.conversations where relationship_id = (select id from ids where name = 'A');
insert into ids select 'cB', id from public.conversations where relationship_id = (select id from ids where name = 'B');

-- helper: the SQL for "this person sends this text into this couple's conversation"
create function pg_temp.send(p_msg text, p_as text, p_couple text, p_body text, p_extra text default '') returns text language sql as $$
  select format($f$insert into public.messages (id, conversation_id, relationship_id, sender_id, client_id, body %s)
                   values (%L, %L, %L, %L, %L, %L %s)$f$,
                case when p_extra = '' then '' else ', ' || split_part(p_extra, '|', 1) end,
                tests.uid(p_msg), (select id from ids where name = 'c' || p_couple), (select id from ids where name = p_couple),
                tests.uid(p_as), tests.uid('client-' || p_msg), p_body,
                case when p_extra = '' then '' else ', ' || split_part(p_extra, '|', 2) end)
$$;
grant execute on function pg_temp.send(text, text, text, text, text) to public;

-- Sending and who can read ------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.send('m1', 'a1', 'A', 'Dinner at 7?')), 'ok', 'a member can send a message');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.messages'), 1::bigint, 'their partner sees it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.messages'), 0::bigint, 'another couple does not');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.messages'), 0::bigint, 'a stranger does not');
select tests.as_anon();
select throws_ok('select * from public.messages', '42501', null, 'an anonymous visitor cannot read messages');
select tests.reset();
select isnt((select last_message_at from public.conversations where id = (select id from ids where name = 'cA')), null, 'the conversation remembers when it last moved');
select is((select count(*)::int from public.messages where body_tsv @@ plainto_tsquery('simple', 'dinner')), 1, 'messages are searchable');

-- Things a sender must not be able to do ------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('x1', 'a2', 'A', 'as my partner')), '%row-level security%', 'cannot send as someone else');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('x2', 'a1', 'B', 'into their chat')), '%row-level security%', 'cannot send into another couple''s conversation');
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.messages (conversation_id, relationship_id, sender_id, client_id, body) values (%L, %L, %L, gen_random_uuid(), 'mixed')$$,
  (select id from ids where name = 'cB'), (select id from ids where name = 'A'), tests.uid('a1'))), '%foreign key%', 'cannot pair their own space id with another couple''s conversation');
select alike(tests.try_as(tests.uid('s'), pg_temp.send('x3', 's', 'A', 'hello?')), '%row-level security%', 'a stranger cannot send');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('x4', 'a1', 'A', 'server says', 'kind|''system''')), '%row-level security%', 'a client cannot write a system message');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('x5', 'a1', 'A', '   ')), '%violates check constraint%', 'an empty text message is rejected');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('x6', 'a1', 'A', repeat('x', 4001))), '%violates check constraint%', 'a message over 4000 characters is rejected');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('x7', 'a1', 'A', 'back-dated', 'created_at|now() - interval ''1 year''')), '%permission denied%', 'a client cannot set the creation time');
select alike(tests.try_as(tests.uid('a1'), format($$update public.messages set sender_id = %L where id = %L$$, tests.uid('a2'), tests.uid('m1'))), 'permission denied%', 'the sender cannot be changed');
select alike(tests.try_as(tests.uid('a1'), format($$update public.messages set created_at = now() where id = %L$$, tests.uid('m1'))), 'permission denied%', 'nor the creation time');
select alike(tests.try_as(tests.uid('a1'), format($$delete from public.messages where id = %L$$, tests.uid('m1'))), 'permission denied%', 'messages are deleted by marking them, never by removing the row');

-- Sending twice is harmless -------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('m1', 'a1', 'A', 'Dinner at 7?')), '%duplicate key%', 'resending the same message id is refused');
select is(tests.try_as(tests.uid('a1'), format($$insert into public.messages (conversation_id, relationship_id, sender_id, client_id, body)
  values (%L, %L, %L, %L, 'Dinner at 7? (retry)') on conflict (conversation_id, sender_id, client_id) do nothing$$,
  (select id from ids where name = 'cA'), (select id from ids where name = 'A'), tests.uid('a1'), tests.uid('client-m1'))), 'ok', 'a retry with the same client id is accepted quietly');
select is((select count(*)::int from public.messages where relationship_id = (select id from ids where name = 'A')), 1, 'and still only one message exists');

-- Edits ---------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$update public.messages set body = 'Dinner at 8?' where id = %L$$, tests.uid('m1'))), 'ok', 'the sender can edit within the window');
select is((select body from public.messages where id = tests.uid('m1')), 'Dinner at 8?', 'the new text is saved');
select isnt((select edited_at from public.messages where id = tests.uid('m1')), null, 'and the message is marked as edited');
select tests.try_as(tests.uid('a2'), format($$update public.messages set body = 'rewritten' where id = %L$$, tests.uid('m1')));
select is((select body from public.messages where id = tests.uid('m1')), 'Dinner at 8?', 'a partner cannot edit someone else''s message');
select tests.sudo(format($$update public.messages set created_at = now() - interval '20 minutes' where id = %L$$, tests.uid('m1')));
select is(tests.try_as(tests.uid('a1'), format($$update public.messages set body = 'too late' where id = %L$$, tests.uid('m1'))), 'edit_window_closed', 'after 15 minutes the text can no longer be edited');

-- Replies -------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), pg_temp.send('m2', 'a2', 'A', 'Yes please', 'reply_to_id|' || quote_literal(tests.uid('m1')))), 'ok', 'a message can reply to another in the same chat');
select is(tests.try_as(tests.uid('b1'), pg_temp.send('mb', 'b1', 'B', 'our own')), 'ok', 'the other couple chats too');
select is(tests.try_as(tests.uid('a2'), pg_temp.send('m3', 'a2', 'A', 'sneaky', 'reply_to_id|' || quote_literal(tests.uid('mb')))), 'invalid_reply', 'a reply cannot point into another couple''s chat');

-- Attachments ---------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), format($$insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes) values (%L, %L, %L, 'image/jpeg', 1000)$$,
  tests.uid('m2'), (select id from ids where name = 'A'), (select id from ids where name = 'A') || '/' || tests.uid('a2') || '/pic.jpg')), 'ok', 'the sender can attach a file from their own folder');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes) values (%L, %L, %L, 'image/jpeg', 1000)$$,
  tests.uid('m2'), (select id from ids where name = 'A'), (select id from ids where name = 'B') || '/' || tests.uid('a2') || '/pic.jpg')), '%violates check constraint%', 'a path that points into another couple''s folder is refused');
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes) values (%L, %L, %L, 'image/jpeg', 1000)$$,
  tests.uid('m2'), (select id from ids where name = 'A'), (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/pic.jpg')), '%row-level security%', 'nobody can attach to a message that is not theirs');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes) values (%L, %L, %L, 'image/jpeg', 1000)$$,
  tests.uid('m2'), (select id from ids where name = 'A'), (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/pic.jpg')), '%row-level security%', 'or point at a file in their partner''s folder');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes) values (%L, %L, %L, 'application/pdf', 1000)$$,
  tests.uid('m2'), (select id from ids where name = 'A'), (select id from ids where name = 'A') || '/' || tests.uid('a2') || '/doc.pdf')), '%violates check constraint%', 'only image, video and audio types are accepted');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.message_attachments'), 1::bigint, 'the partner sees the attachment');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.message_attachments'), 0::bigint, 'a stranger does not');

-- Deleting ------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), format($$update public.messages set deleted_at = now() where id = %L$$, tests.uid('m2'))), 'ok', 'the sender can delete their message');
select is((select body from public.messages where id = tests.uid('m2')), null, 'the text is blanked straight away');
select is((select count(*)::int from public.message_attachments where message_id = tests.uid('m2')), 0, 'and its attachments are dropped');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.messages where id = %L and deleted_at is not null', tests.uid('m2'))), 1::bigint, 'the partner still sees that something was deleted');
select is(tests.try_as(tests.uid('a2'), format($$update public.messages set body = 'undo' where id = %L$$, tests.uid('m2'))), 'message_deleted', 'a deleted message cannot be brought back');

-- Reactions ------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), format($$insert into public.message_reactions (message_id, relationship_id, user_id, emoji) values (%L, %L, %L, '❤️')$$, tests.uid('m1'), (select id from ids where name = 'A'), tests.uid('a2'))), 'ok', 'a member can react');
select alike(tests.try_as(tests.uid('s'), format($$insert into public.message_reactions (message_id, relationship_id, user_id, emoji) values (%L, %L, %L, '👍')$$, tests.uid('m1'), (select id from ids where name = 'A'), tests.uid('s'))), '%row-level security%', 'a stranger cannot');
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.message_reactions (message_id, relationship_id, user_id, emoji) values (%L, %L, %L, '👍')$$, tests.uid('m1'), (select id from ids where name = 'A'), tests.uid('a2'))), '%row-level security%', 'nobody can react on someone else''s behalf');
select tests.try_as(tests.uid('a1'), format($$delete from public.message_reactions where user_id = %L$$, tests.uid('a2')));
select is((select count(*)::int from public.message_reactions), 1, 'a partner cannot remove someone else''s reaction');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.message_reactions'), 0::bigint, 'other couples cannot see reactions');

-- Read state ----------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$update public.conversation_members set last_read_message_id = %L, last_read_at = now() where user_id = %L$$, tests.uid('m2'), tests.uid('a1'))), 'ok', 'a person can mark messages as read');
select is(tests.try_as(tests.uid('a1'), format($$update public.conversation_members set last_read_message_id = %L where user_id = %L$$, tests.uid('mb'), tests.uid('a1'))), 'invalid_read_pointer', 'but not point at another couple''s message');
select tests.try_as(tests.uid('a1'), format($$update public.conversation_members set muted = true where user_id = %L$$, tests.uid('a2')));
select is((select muted from public.conversation_members where user_id = tests.uid('a2')), false, 'and cannot change their partner''s read state');

-- Server messages and live updates -------------------------------------------------------------------------------------
select tests.as_service();
select lives_ok(format($$insert into public.messages (conversation_id, relationship_id, sender_id, client_id, kind, body) values (%L, %L, null, gen_random_uuid(), 'system', 'You two have been together a year')$$,
  (select id from ids where name = 'cA'), (select id from ids where name = 'A')), 'the server can write a system message');
select tests.reset();
select is((select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'), 1, 'messages are published for live updates');

-- When the space ends ----------------------------------------------------------------------------------------------------
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('a1')));
select tests.call_as(tests.uid('a1'), 'select public.leave_relationship()');
select alike(tests.try_as(tests.uid('a1'), pg_temp.send('late', 'a1', 'A', 'one more thing')), '%row-level security%', 'neither person can send once the space has ended');
select alike(tests.try_as(tests.uid('a2'), format($$insert into public.message_reactions (message_id, relationship_id, user_id, emoji) values (%L, %L, %L, '😢')$$, tests.uid('m1'), (select id from ids where name = 'A'), tests.uid('a2'))), '%row-level security%', 'or react');
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.messages where relationship_id = %L', (select id from ids where name = 'A'))), 3::bigint, 'but both can still read the history');
select tests.try_as(tests.uid('a1'), format($$update public.messages set deleted_at = now() where id = %L$$, tests.uid('m1')));
select is((select deleted_at from public.messages where id = tests.uid('m1')), null, 'and cannot delete from it');

-- When an account is purged --------------------------------------------------------------------------------------------
delete from auth.users where id = tests.uid('a1');
select is((select count(*)::int from public.messages where relationship_id = (select id from ids where name = 'A') and sender_id is null), 2, 'the purged person''s messages stay, no longer tied to anyone');
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.messages where relationship_id = %L', (select id from ids where name = 'A'))), 3::bigint, 'and the partner can still read them for the rest of the window');

select * from finish();
rollback;
