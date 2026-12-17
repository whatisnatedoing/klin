-- The assistant: private to each person, switched on and off by consent, a daily allowance that cannot be overspent, and nothing that a
-- client can write directly. The server function is the only writer, through four service-role functions.
begin;
select plan(126);
select tests.create_world();

-- Helpers. "svc" and "rsv" act as the server key (the assistant function); people act as themselves.
create function pg_temp.svc(p_sql text) returns text language plpgsql as $$
begin
  perform tests.as_service();
  begin execute p_sql; exception when others then perform tests.reset(); return sqlerrm; end;
  perform tests.reset();
  return 'ok';
end $$;
create function pg_temp.rsv(p_user text, p_conv uuid, p_body text, p_ctx jsonb default null) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform tests.as_service();
  begin
    select to_jsonb(r) into v from public.ai_reserve(tests.uid(p_user), p_conv, p_body, p_ctx) r;
  exception when others then perform tests.reset(); return jsonb_build_object('error', sqlerrm); end;
  perform tests.reset();
  return v;
end $$;
create function pg_temp.cmp(p_user text, p_msg uuid, p_reply text, p_in integer default 10, p_out integer default 20) returns text language sql as $$
  select pg_temp.svc(format('select public.ai_complete(%L, %L, %L, %s, %s)', tests.uid(p_user), p_msg, p_reply, p_in, p_out)) $$;
create function pg_temp.rel(p_user text, p_msg uuid) returns text language sql as $$
  select pg_temp.svc(format('select public.ai_release(%L, %L)', tests.uid(p_user), p_msg)) $$;
create function pg_temp.n(p_user text, p_table text) returns bigint language sql as $$
  select tests.count_as(tests.uid(p_user), 'select 1 from public.' || p_table) $$;
create function pg_temp.today(p_user text) returns jsonb language sql as $$
  select tests.call_as(tests.uid(p_user), 'select to_jsonb(t) from public.ai_today() t') $$;
create function pg_temp.consent(p_user text) returns void language sql as $$
  select tests.call_as(tests.uid(p_user), $c$select to_jsonb(public.record_consent('ai', '2026-12'))$c$) $$;
create function pg_temp.used(p_user text) returns integer language sql as $$
  select coalesce(sum(messages), 0)::integer from public.ai_usage where user_id = tests.uid(p_user) $$;
create function pg_temp.attempt(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlerrm; end $$;
grant execute on function pg_temp.attempt(text) to public;
grant execute on function pg_temp.svc(text), pg_temp.rsv(text, uuid, text, jsonb), pg_temp.cmp(text, uuid, text, integer, integer), pg_temp.rel(text, uuid),
  pg_temp.n(text, text), pg_temp.today(text), pg_temp.consent(text), pg_temp.used(text) to public;

-- Consent: off until asked for, and off again when withdrawn ------------------------------------------------------------------
select is(pg_temp.today('a1') ->> 'enabled', 'false', 'the assistant starts switched off');
select is(pg_temp.rsv('a1', null, 'hello')->>'error', 'assistant_off', 'and the server refuses to take a message while it is off');
select is(pg_temp.used('a1'), 0, 'a refused message costs nothing');
select pg_temp.consent('a1'); select pg_temp.consent('a2'); select pg_temp.consent('b1'); select pg_temp.consent('s');
select is(pg_temp.today('a1'), '{"used": 0, "enabled": true, "daily_limit": 10}'::jsonb, 'after consent it is on, nothing used, ten a day on the free plan');
select tests.call_as(tests.uid('b2'), $$select to_jsonb(public.record_consent('ai', '2026-12'))$$);
select tests.call_as(tests.uid('b2'), $$select to_jsonb(public.withdraw_consent('ai'))$$);
select is(pg_temp.rsv('b2', null, 'hello')->>'error', 'assistant_off', 'withdrawing consent stops the assistant');
select is(pg_temp.today('b2') ->> 'enabled', 'false', 'and the screen can tell');
select tests.call_as(tests.uid('b2'), $$select to_jsonb(public.record_consent('ai', '2026-12'))$$);
select is(pg_temp.rsv('b2', null, 'hello again')->>'error', null, 'switching it on again works');

-- A first message, its reply, and a follow-up ---------------------------------------------------------------------------------
create temp table c (k text primary key, conv uuid, msg uuid);
grant all on c to public;
insert into c select 'a1m1', (r->>'conversation_id')::uuid, (r->>'message_id')::uuid from (select pg_temp.rsv('a1', null, E'  Help me   say sorry\nproperly  ', '[{"label":"My diary entry","text":"We argued."}]') r) x;
select is((select conv from c where k = 'a1m1') is not null, true, 'a message starts a conversation');
select is(pg_temp.used('a1'), 1, 'and takes one from today''s allowance');
select is((select title from public.ai_conversations where id = (select conv from c where k = 'a1m1')), 'Help me say sorry properly', 'the title is the opening words, tidied');
select is((select attached_context->0->>'text' from public.ai_messages where id = (select msg from c where k = 'a1m1')), 'We argued.', 'what the person chose to attach is kept beside the message, so they can see what was shared');
select is(pg_temp.cmp('a1', (select msg from c where k = 'a1m1'), 'That sounds hard. Start with what you wish you had said.', 120, 30), 'ok', 'a reply is stored');
select is((select tokens_in || '/' || tokens_out from public.ai_usage where user_id = tests.uid('a1')), '120/30', 'and what it cost is added to today''s tally');
select is(pg_temp.cmp('a1', (select msg from c where k = 'a1m1'), 'again'), 'already_answered', 'a question is answered once');
select is(pg_temp.rsv('a1', (select conv from c where k = 'a1m1'), 'And then?')->'history', jsonb_build_array(jsonb_build_object('role', 'user', 'body', E'  Help me   say sorry\nproperly  '), jsonb_build_object('role', 'assistant', 'body', 'That sounds hard. Start with what you wish you had said.')), 'a follow-up carries what was said before, oldest first, and not the attachment');
select is(pg_temp.used('a1'), 2, 'the follow-up is the second message of the day');
select is((select count(*) from public.ai_messages where conversation_id = (select conv from c where k = 'a1m1')), 3::bigint, 'the conversation holds three messages');

-- Bad input never costs anything -------------------------------------------------------------------------------------------------
select is(pg_temp.rsv('a1', null, '   ')->>'error', 'invalid_message', 'a blank message is refused');
select is(pg_temp.rsv('a1', null, repeat('x', 4001))->>'error', 'invalid_message', 'and one over 4000 characters');
select is(pg_temp.rsv('a1', null, 'hi', '{"a":1}')->>'error', 'invalid_context', 'attachments must be a list');
select is(pg_temp.rsv('a1', null, 'hi', '[1,2,3,4,5,6]')->>'error', 'invalid_context', 'of at most five');
select is(pg_temp.rsv('a1', null, 'hi', jsonb_build_array(jsonb_build_object('label', 'x', 'text', repeat('y', 9000))))->>'error', 'invalid_context', 'and not more than 8 KB');
select is(pg_temp.used('a1'), 2, 'none of that cost a message');
select is(pg_temp.rsv('a1', gen_random_uuid(), 'hi')->>'error', 'not_found', 'a conversation that does not exist is not found');

-- Privacy: nobody else, ever --------------------------------------------------------------------------------------------------------
insert into c select 'a2m1', (r->>'conversation_id')::uuid, (r->>'message_id')::uuid from (select pg_temp.rsv('a2', null, 'A private worry about work') r) x;
select is(pg_temp.n('a1', 'ai_conversations') || '/' || pg_temp.n('a1', 'ai_messages') || '/' || pg_temp.n('a1', 'ai_usage'), '1/3/1', 'a1 sees their own conversation, messages and tally');
select is(pg_temp.n('a2', 'ai_conversations') || '/' || pg_temp.n('a2', 'ai_messages') || '/' || pg_temp.n('a2', 'ai_usage'), '1/1/1', 'a2 sees only their own, never their partner''s');
select is(pg_temp.n('b1', 'ai_messages') + pg_temp.n('s', 'ai_messages') + pg_temp.n('b1', 'ai_conversations') + pg_temp.n('s', 'ai_usage'), 0::bigint, 'another couple and a stranger see none of it');
select tests.as_anon();
select throws_ok('select 1 from public.ai_messages', '42501', null, 'an anonymous visitor cannot read messages');
select throws_ok('select * from public.ai_today()', '42501', null, 'or ask for the count');
select throws_ok('select public.delete_all_assistant_chats()', '42501', null, 'or delete');
select tests.reset();
select is(pg_temp.rsv('a2', (select conv from c where k = 'a1m1'), 'sneaking into my partner''s chat')->>'error', 'not_found', 'a partner cannot add to a conversation that is not theirs');
select is(pg_temp.rsv('b1', (select conv from c where k = 'a1m1'), 'sneaking')->>'error', 'not_found', 'nor can someone in another couple');
select is(pg_temp.rsv('s', null, 'hello')->>'error', 'not_in_space', 'a person who is in no space cannot use it at all');
select is(pg_temp.used('s'), 0, 'and that costs nothing');
select is(pg_temp.today('s') ->> 'daily_limit', '10', 'though the screen still shows them the free allowance');
select is(pg_temp.cmp('a2', (select msg from c where k = 'a1m1'), 'x'), 'not_found', 'a partner cannot attach a reply to your message');
select is(tests.try_as(tests.uid('a1'), $q$delete from public.ai_conversations where user_id = tests.uid('a2')$q$), 'ok', 'deleting a partner''s conversation is quietly a no-op...');
select is(pg_temp.n('a2', 'ai_conversations'), 1::bigint, '...it is still there');
select is(pg_temp.rel('a2', (select msg from c where k = 'a2m1')), 'ok', 'releasing is only ever for your own message...');
select is(pg_temp.n('a2', 'ai_messages'), 0::bigint, '...which removes it');
select is(pg_temp.rel('b1', (select msg from c where k = 'a1m1')), 'ok', 'releasing someone else''s message is a silent no-op...');
select is((select count(*) from public.ai_messages where conversation_id = (select conv from c where k = 'a1m1')), 3::bigint, '...and removes nothing');
select is(pg_temp.used('a2'), 0, 'a2''s release gave their message back');

-- Clients cannot write, and cannot reach the server functions -----------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.ai_messages (conversation_id, user_id, role, body) values (%L, %L, 'assistant', 'I am a therapist')$q$, (select conv from c where k = 'a1m1'), tests.uid('a1'))), 'permission denied%', 'a client cannot write a message, so cannot put words in the assistant''s mouth');
select alike(tests.try_as(tests.uid('a1'), $q$update public.ai_messages set body = 'changed'$q$), 'permission denied%', 'or edit one');
select alike(tests.try_as(tests.uid('a1'), $q$delete from public.ai_messages$q$), 'permission denied%', 'or delete one by one (whole conversations only)');
select alike(tests.try_as(tests.uid('a1'), $q$insert into public.ai_conversations (user_id) values (tests.uid('a1'))$q$), 'permission denied%', 'or start a conversation');
select alike(tests.try_as(tests.uid('a1'), $q$update public.ai_conversations set title = 'x'$q$), 'permission denied%', 'or rename one');
select alike(tests.try_as(tests.uid('a1'), $q$update public.ai_usage set messages = 0$q$), 'permission denied%', 'or reset their own tally to get more messages');
select alike(tests.try_as(tests.uid('a1'), $q$delete from public.ai_usage$q$), 'permission denied%', 'or clear it');
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.ai_reserve(%L, null, 'hi', null)$q$, tests.uid('a1'))), 'permission denied%', 'a client cannot call the reserve function, not even for themselves');
select alike(tests.try_as(tests.uid('a1'), format($q$select * from public.ai_reserve(%L, null, 'hi', null)$q$, tests.uid('a2'))), 'permission denied%', 'nor for someone else');
select alike(tests.try_as(tests.uid('a1'), format($q$select public.ai_complete(%L, %L, 'x', 1, 1)$q$, tests.uid('a1'), (select msg from c where k = 'a1m1'))), 'permission denied%', 'nor complete');
select alike(tests.try_as(tests.uid('a1'), format($q$select public.ai_release(%L, %L)$q$, tests.uid('a1'), (select msg from c where k = 'a1m1'))), 'permission denied%', 'nor release');
select alike(tests.try_as(tests.uid('a1'), format($q$select public.ai_rate_ok(%L)$q$, tests.uid('a1'))), 'permission denied%', 'nor reset the burst counter');
select is_empty($$select p.oid::regprocedure::text from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname in ('ai_reserve', 'ai_complete', 'ai_release', 'ai_rate_ok', 'ai_limit_for', 'ai_day_for')
   and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('service_role', p.oid, 'execute') and p.pronamespace = 'public'::regnamespace)$$, 'the server functions are for the server key only, and the helpers behind them for nobody');

-- Replies are tied to their question, and the allowance goes back to the day it came from ---------------------------------------------------
select is(pg_temp.attempt(format($q$insert into public.ai_messages (conversation_id, user_id, role, body) values (%L, %L, 'assistant', 'orphan')$q$, (select conv from c where k = 'a1m1'), tests.uid('a1'))) like '%check%', true, 'a reply must say which message it answers');
create temp table q (k text primary key, conv uuid, msg uuid);
grant all on q to public;
insert into q select 'q1', (r->>'conversation_id')::uuid, (r->>'message_id')::uuid from (select pg_temp.rsv('a2', null, 'first question') r) x;
insert into q select 'q2', (r->>'conversation_id')::uuid, (r->>'message_id')::uuid from (select pg_temp.rsv('a2', (select conv from q where k = 'q1'), 'second question, sent before the first was answered') r) x;
select is(pg_temp.cmp('a2', (select msg from q where k = 'q2'), 'Answer to the second.'), 'ok', 'two questions in flight: the second is answered first...');
select is(pg_temp.cmp('a2', (select msg from q where k = 'q1'), 'Answer to the first.'), 'ok', '...and the first can still be answered afterwards');
select is(pg_temp.cmp('a2', (select msg from q where k = 'q1'), 'A second answer to the first.'), 'already_answered', 'but no question gets two answers');
select is(pg_temp.rel('a2', (select msg from q where k = 'q1')), 'ok', 'an answered question cannot be released even when a later reply exists...');
select is((select count(*) from public.ai_messages where conversation_id = (select conv from q where k = 'q1')), 4::bigint, '...all four messages are still there');
select is(pg_temp.attempt(format($q$insert into public.ai_messages (conversation_id, user_id, role, body, in_reply_to) values (%L, %L, 'assistant', 'again', %L)$q$, (select conv from q where k = 'q1'), tests.uid('a2'), (select msg from q where k = 'q1'))) like '%one_reply%', true, 'the database itself allows one reply per question');

-- A message taken just before midnight and released after it refunds yesterday, not today
insert into q select 'q3', (r->>'conversation_id')::uuid, (r->>'message_id')::uuid from (select pg_temp.rsv('b1', null, 'sent just before midnight') r) x;
select tests.sudo(format($$update public.ai_messages set charged_day = charged_day - 1 where id = %L$$, (select msg from q where k = 'q3')));
select tests.sudo(format($$insert into public.ai_usage (user_id, day, messages) values (%L, private.ai_day_for(%L) - 1, 4)$$, tests.uid('b1'), tests.uid('b1')));
select is(pg_temp.rel('b1', (select msg from q where k = 'q3')), 'ok', 'the provider failed after midnight, so the message is released');
select is((select messages from public.ai_usage where user_id = tests.uid('b1') and day = private.ai_day_for(tests.uid('b1')) - 1), 3, 'yesterday gets its message back');
select is((select messages from public.ai_usage where user_id = tests.uid('b1') and day = private.ai_day_for(tests.uid('b1'))), 1, 'and today is not charged for it twice or refunded for something it never spent');
select tests.sudo(format($$delete from public.ai_usage where user_id = %L$$, tests.uid('b1')));

-- Nobody has table access, not even the server key --------------------------------------------------------------------------------------------
select tests.as_service();
select throws_ok('select 1 from public.ai_messages', '42501', null, 'the server key cannot read chats directly, only through the four functions');
select throws_ok('select 1 from public.ai_conversations', '42501', null, 'or conversations');
select throws_ok('delete from public.ai_usage', '42501', null, 'or edit the tally');
select tests.reset();
select is_empty($$select table_name from information_schema.role_table_grants where table_schema = 'public' and table_name in ('ai_messages', 'ai_conversations', 'ai_usage')
   and (grantee in ('anon', 'service_role', 'PUBLIC') or (grantee = 'authenticated' and privilege_type not in ('SELECT', 'DELETE')))$$, 'grants: nothing for anon, the server key or PUBLIC, and signed-in people can only read (and delete whole conversations)');
select is((select count(*) from pg_policies where tablename in ('ai_messages', 'ai_conversations', 'ai_usage') and (cmd not in ('SELECT', 'DELETE') or qual not like '%auth.uid()%')), 0::bigint, 'every policy is "your own rows" and none lets anyone write');

-- The daily allowance --------------------------------------------------------------------------------------------------------------------
select is(pg_temp.cmp('a1', (select (r->>'message_id')::uuid from (select pg_temp.rsv('a1', (select conv from c where k = 'a1m1'), 'one more') r) x), '   '), 'invalid_reply', 'a blank reply is refused');
select is(pg_temp.used('a1'), 3, 'a1 has used three today (the failed reply left its question waiting)');

-- Ten a day on free. b2 is in a free space; their earlier test chats are cleared first so the count starts from nothing.
select tests.sudo(format($$delete from public.ai_messages where user_id = %L$$, tests.uid('b2')));
select tests.sudo(format($$delete from public.ai_conversations where user_id = %L$$, tests.uid('b2')));
select tests.sudo(format($$delete from public.ai_usage where user_id = %L$$, tests.uid('b2')));
create temp table sm (i integer primary key, conv uuid, msg uuid);
grant all on sm to public;
insert into sm select i, (r->>'conversation_id')::uuid, (r->>'message_id')::uuid from generate_series(1, 10) i, lateral (select pg_temp.rsv('b2', null, 'message ' || i) r) x;
select is(pg_temp.used('b2'), 10, 'a person on the free plan can use all ten');
select is(pg_temp.rsv('b2', null, 'the eleventh')->>'error', 'limit_reached', 'the eleventh is refused');
select is(pg_temp.used('b2'), 10, 'and the count stays at ten');
select is((select count(*) from public.ai_messages where user_id = tests.uid('b2')), 10::bigint, 'a refused message is not stored');
select is((select count(*) from public.ai_conversations where user_id = tests.uid('b2')), 10::bigint, 'and starts no conversation');
select is(pg_temp.today('b2'), '{"used": 10, "enabled": true, "daily_limit": 10}'::jsonb, 'the screen shows ten of ten');

-- A failure gives the message back
select is(pg_temp.rel('b2', (select msg from sm where i = 10)), 'ok', 'when the reply never came, the message is released');
select is(pg_temp.used('b2'), 9, 'the allowance is given back');
select is((select count(*) from public.ai_conversations where id = (select conv from sm where i = 10)), 0::bigint, 'and an otherwise empty conversation is removed with it');
select is(pg_temp.rel('b2', (select msg from sm where i = 10)), 'ok', 'releasing twice gives back only once...');
select is(pg_temp.used('b2'), 9, '...it stays at nine');
select is(pg_temp.rsv('b2', null, 'the tenth, again')->>'error', null, 'and the person can use the one they were given back');
select is(pg_temp.rsv('b2', null, 'and then no more')->>'error', 'limit_reached', 'which is the last');
select is(pg_temp.cmp('b2', (select msg from sm where i = 1), 'A reply.'), 'ok', 'a message that was answered...');
select is(pg_temp.rel('b2', (select msg from sm where i = 1)) || pg_temp.used('b2'), 'ok10', '...cannot be released afterwards to get a free message');
select is((select count(*) from public.ai_messages where conversation_id = (select conv from sm where i = 1)), 2::bigint, 'and keeps both its messages');

-- Deleting chats never gives the allowance back
select is(tests.try_as(tests.uid('b2'), 'select public.delete_all_assistant_chats()'), 'ok', 'b2 deletes every chat in one go');
select is(pg_temp.n('b2', 'ai_conversations') + pg_temp.n('b2', 'ai_messages'), 0::bigint, 'they are really gone, messages and all');
select is(pg_temp.used('b2'), 10, 'but today''s count is not reset by it');
select is(pg_temp.rsv('b2', null, 'trying again')->>'error', 'limit_reached', 'so deleting is not a way round the limit');
select is(pg_temp.n('a1', 'ai_conversations'), 1::bigint, 'and nobody else''s chats were touched');
select is(pg_temp.n('b2', 'ai_usage'), 1::bigint, 'the person can still see their own count');

-- The day is the person's own day, and old counts are cleared
select tests.sudo(format($$update public.profiles set timezone = 'Pacific/Kiritimati' where id = %L$$, tests.uid('a1')));
select tests.sudo(format($$update public.profiles set timezone = 'Pacific/Pago_Pago' where id = %L$$, tests.uid('a2')));
select isnt(private.ai_day_for(tests.uid('a1')), private.ai_day_for(tests.uid('a2')), 'the day is worked out in the person''s own time zone');
select tests.sudo(format($$update public.profiles set timezone = 'UTC' where id in (%L, %L)$$, tests.uid('a1'), tests.uid('a2')));
select tests.sudo(format($$insert into public.ai_usage (user_id, day, messages) values (%L, private.ai_day_for(%L) - 1, 7), (%L, private.ai_day_for(%L) - 40, 3)$$, tests.uid('b2'), tests.uid('b2'), tests.uid('b2'), tests.uid('b2')));
select is(pg_temp.rsv('b2', null, 'still today')->>'error', 'limit_reached', 'today is still full (yesterday''s seven are not today''s)');
select tests.sudo(format($$delete from public.ai_usage where user_id = %L and day <> private.ai_day_for(%L)$$, tests.uid('b2'), tests.uid('b2')));
select tests.sudo(format($$update public.ai_usage set day = day - 1 where user_id = %L$$, tests.uid('b2')));
select tests.sudo(format($$insert into public.ai_usage (user_id, day, messages) values (%L, private.ai_day_for(%L) - 40, 3)$$, tests.uid('b2'), tests.uid('b2')));
select is(pg_temp.rsv('b2', null, 'a new day')->>'error', null, 'a new day starts again from zero');
select is(pg_temp.used('b2'), 11, 'one row per day (10 yesterday, 1 today) with the stale one cleared...');
select is((select count(*) from public.ai_usage where user_id = tests.uid('b2') and day < private.ai_day_for(tests.uid('b2')) - 35), 0::bigint, '...and counts older than 35 days are removed when the person next uses it');

-- Plus raises the limit, and covers both of you
select tests.sudo(format($$select public.apply_subscription_event(%L, 'klin_plus_monthly', 'app_store', 'active', now() + interval '30 days', null, 'evt-ai-1', 'TEST', now(), 'sandbox')$$, tests.uid('a1')));
select is(pg_temp.today('a1') ->> 'daily_limit', '100', 'on Plus the allowance is 100 a day');
select is(pg_temp.today('a2') ->> 'daily_limit', '100', 'and it covers the partner too');
select is(pg_temp.today('b1') ->> 'daily_limit', '10', 'another couple stays on free');
select tests.sudo(format($$update public.ai_usage set messages = 99 where user_id = %L$$, tests.uid('a1')));
select is(pg_temp.rsv('a1', null, 'the hundredth')->>'error', null, 'the hundredth message goes through');
select is(pg_temp.rsv('a1', null, 'the 101st')->>'error', 'limit_reached', 'and the 101st does not');

-- A limit of nothing really means nothing (the first message of the day is an insert)
select tests.sudo($$update public.plan_limits set ai_messages_per_day = 0 where plan = 'free'$$);
select is(pg_temp.rsv('b1', null, 'first message of the day, limit zero')->>'error', 'limit_reached', 'with a limit of zero even the first message of the day is refused');
select is(pg_temp.used('b1'), 0, 'and nothing is counted');
select tests.sudo($$update public.plan_limits set ai_messages_per_day = 10 where plan = 'free'$$);

-- Burst protection
select is((select count(*) from generate_series(1, 8) where pg_temp.svc(format('select public.ai_rate_ok(%L)', tests.uid('n'))) = 'ok' and (select true)), 8::bigint, 'the burst limiter can be called');
select is((select r from (select tests.sudo('select 1')) x, lateral (select (select public.ai_rate_ok(tests.uid('n')))) y(r)), false, 'and says no after eight messages in a minute');

-- Leaving a space, and deleting an account ------------------------------------------------------------------------------------------------------
select is(pg_temp.n('a2', 'ai_conversations'), 1::bigint, 'a2 has a chat before leaving');
select is(tests.try_as(tests.uid('a2'), 'select public.leave_relationship()'), 'ok', 'a2 leaves the space');
select is(pg_temp.n('a2', 'ai_conversations'), 1::bigint, 'leaving does not delete their own chats: they were never shared, and are theirs to delete');
select is(pg_temp.n('a1', 'ai_conversations') > 0, true, 'and the partner''s are untouched too');
select is(pg_temp.today('a2') ->> 'daily_limit', '10', 'a person with no space is on the free allowance');
select is(pg_temp.rsv('a2', null, 'now that I have left')->>'error', 'not_in_space', 'and cannot use the assistant until they are in a space again');
select is(pg_temp.rsv('a1', null, 'my partner left')->>'error', 'not_in_space', 'the one left behind in an ended space cannot either');

select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('b1')));
select is(tests.try_as(tests.uid('b1'), 'select public.request_account_deletion()'), 'ok', 'b1 asks to delete their account');
select is(pg_temp.rsv('b1', null, 'I am leaving')->>'error', 'assistant_off', 'the assistant stops for them straight away');
select is(pg_temp.today('b1') ->> 'enabled', 'false', 'and the screen says it is off');
create temp table before_purge as select
  (select count(*) from public.ai_messages where user_id = tests.uid('b2')) as b2_messages,
  (select count(*) from public.ai_messages where user_id = tests.uid('a2')) as a2_messages;
select pg_temp.rsv('b1', null, 'x'); -- refused, stores nothing
insert into c select 'b2m', (r->>'conversation_id')::uuid, (r->>'message_id')::uuid from (select pg_temp.rsv('b2', null, 'b2 keeps this') r) x;
select tests.sudo(format($$insert into public.ai_conversations (user_id, title) values (%L, 'b1 old')$$, tests.uid('b1')));
select tests.sudo(format($$insert into public.ai_messages (conversation_id, user_id, role, body) select id, user_id, 'user', 'b1 old words' from public.ai_conversations where user_id = %L$$, tests.uid('b1')));
select tests.sudo(format($$insert into public.ai_usage (user_id, day, messages) values (%L, current_date, 2)$$, tests.uid('b1')));
select is((select count(*) from public.ai_messages where user_id = tests.uid('b1')), 1::bigint, 'b1 has a stored chat while waiting out the 14 days');
delete from auth.users where id = tests.uid('b1');
select is((select count(*) from public.ai_conversations where user_id = tests.uid('b1')) + (select count(*) from public.ai_messages where user_id = tests.uid('b1')) + (select count(*) from public.ai_usage where user_id = tests.uid('b1')), 0::bigint, 'when the purge removes the account, their conversations, messages and counts go with it');
select is((select count(*) from public.ai_messages where user_id = tests.uid('b2')), 1::bigint, 'and a former partner''s chats stay theirs');

-- Withdrawing consent keeps their own history visible and deletable
select tests.call_as(tests.uid('a1'), $$select to_jsonb(public.withdraw_consent('ai'))$$);
select is(pg_temp.rsv('a1', null, 'after withdrawing')->>'error', 'assistant_off', 'after withdrawing, the assistant is off for a1');
select is(pg_temp.n('a1', 'ai_conversations') > 0, true, 'their history is still theirs to read');
select is(tests.try_as(tests.uid('a1'), 'select public.delete_all_assistant_chats()'), 'ok', 'and to delete in one tap');
select is(pg_temp.n('a1', 'ai_messages'), 0::bigint, 'which removes all of it');

select * from finish();
rollback;
