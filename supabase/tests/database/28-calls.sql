-- Calls: one at a time, only between the two of you, only through four functions.
begin;
select plan(31);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.cid(n integer) returns uuid language sql as $$ select md5('klin-call:' || n)::uuid $$;
create function pg_temp.start(n integer, p_kind text default 'audio') returns text language sql as $$ select format($q$select public.start_call(%L, %L, %L)$q$, pg_temp.cid(n), pg_temp.rel('A'), p_kind) $$;
create function pg_temp.call(fn text, n integer) returns text language sql as $$ select format($q$select public.%s(%L)$q$, fn, pg_temp.cid(n)) $$;
create function pg_temp.status(n integer) returns text language sql as $$ select status from public.calls where id = pg_temp.cid(n) $$;
grant execute on function pg_temp.rel(text), pg_temp.cid(integer), pg_temp.start(integer, text), pg_temp.call(text, integer), pg_temp.status(integer) to public;
select tests.as_user(tests.uid('a2')); select public.register_device('ExponentPushToken[a2phone0123456789]', 'ios'); select tests.reset();
select tests.as_user(tests.uid('a1')); select public.register_device('ExponentPushToken[a1phone0123456789]', 'ios'); select tests.reset();
select tests.sudo('delete from public.push_outbox');

-- Starting --------------------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.start(1)), 'ok', 'you can call your partner');
select is(pg_temp.status(1), 'ringing', 'and it rings');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.calls'), 1::bigint, 'your partner can see it');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.calls'), 0::bigint, 'another couple cannot');
select is((select count(*) from public.push_outbox where kind = 'call_incoming' and user_id = tests.uid('a2')), 1::bigint, 'your partner''s phone is woken');
select is((select body from public.push_outbox where kind = 'call_incoming'), 'Voice call', 'and says what kind of call it is, nothing more');
select is(tests.try_as(tests.uid('a1'), pg_temp.start(1)), 'ok', 'sending the same call again is fine');
select is((select count(*) from public.calls), 1::bigint, '...and it is one call');
select alike(tests.try_as(tests.uid('a2'), pg_temp.start(2)), '%call_in_progress%', 'only one call at a time');
select alike(tests.try_as(tests.uid('s'), pg_temp.start(3)), '%not_found%', 'a stranger cannot ring you');
select alike(tests.try_as(tests.uid('a1'), pg_temp.start(4, 'hologram')), '%bad_call%', 'a call is audio or video');
select alike(tests.try_as(tests.uid('a1'), format($q$insert into public.calls (relationship_id, caller_id, callee_id, kind) values (%L, %L, %L, 'audio')$q$, pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2'))), '%permission denied%', 'the table cannot be written directly');
select alike(tests.try_as(tests.uid('a1'), format($q$update public.calls set status = 'answered' where id = %L$q$, pg_temp.cid(1))), '%permission denied%', 'nor changed directly');

-- Answering and ending ------------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), pg_temp.call('answer_call', 1)), '%not_found%', 'you cannot answer your own call');
select alike(tests.try_as(tests.uid('b1'), pg_temp.call('answer_call', 1)), '%not_found%', 'another couple cannot answer it');
select is(tests.try_as(tests.uid('a2'), pg_temp.call('answer_call', 1)), 'ok', 'your partner can answer');
select is(pg_temp.status(1), 'answered', '...and it is answered');
select is(tests.try_as(tests.uid('a2'), pg_temp.call('answer_call', 1)), 'ok', 'answering twice is fine');
select is(tests.try_as(tests.uid('a1'), pg_temp.call('end_call', 1)), 'ok', 'either of you can hang up');
select is(pg_temp.status(1), 'ended', '...and it is ended');
select is(tests.try_as(tests.uid('a1'), pg_temp.call('end_call', 1)), 'ok', 'hanging up twice is fine');

-- Declining, cancelling, missing -------------------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('a1'), pg_temp.start(5));
select tests.try_as(tests.uid('a2'), pg_temp.call('end_call', 5));
select is(pg_temp.status(5), 'declined', 'declining a ringing call');
select tests.try_as(tests.uid('a1'), pg_temp.start(6, 'video'));
select tests.try_as(tests.uid('a1'), pg_temp.call('end_call', 6));
select is(pg_temp.status(6), 'cancelled', 'cancelling before it is answered');
select tests.try_as(tests.uid('a1'), pg_temp.start(7));
select tests.try_as(tests.uid('a1'), pg_temp.call('miss_call', 7));
select is(pg_temp.status(7), 'ringing', 'the caller''s phone cannot give up too early');
select tests.sudo(format($q$update public.calls set created_at = now() - interval '45 seconds' where id = %L$q$, pg_temp.cid(7)));
select tests.try_as(tests.uid('a1'), pg_temp.call('miss_call', 7));
select is(pg_temp.status(7), 'missed', 'after 40 seconds or so it becomes a missed call');
select is((select count(*) from public.push_outbox where kind = 'call_missed' and user_id = tests.uid('a2')), 1::bigint, '...and your partner is told');

-- A phone that died mid-ring --------------------------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('a1'), pg_temp.start(8));
select tests.sudo(format($q$update public.calls set created_at = now() - interval '90 seconds' where id = %L$q$, pg_temp.cid(8)));
select tests.try_as(tests.uid('a2'), pg_temp.call('answer_call', 8));
select is(pg_temp.status(8), 'missed', 'a call that rang for over a minute cannot be answered: it is settled as missed');
select is((select count(*) from public.push_outbox where kind = 'call_missed' and dedupe_key = 'call-missed:' || pg_temp.cid(8)::text), 1::bigint, '...and your partner is told once');

-- The sender's tidy-up ------------------------------------------------------------------------------------------------------------------------
select tests.sudo('delete from public.calls');
select tests.sudo(format($q$insert into public.calls (id, relationship_id, caller_id, callee_id, kind, status, created_at) values (%L, %L, %L, %L, 'audio', 'ringing', now() - interval '2 minutes')$q$, pg_temp.cid(20), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2')));
select public.settle_calls();
select is(pg_temp.status(20), 'missed', 'settle_calls turns a stale ring into a missed call');
select tests.sudo(format($q$insert into public.calls (id, relationship_id, caller_id, callee_id, kind, status, created_at, answered_at) values (%L, %L, %L, %L, 'video', 'answered', now() - interval '8 hours', now() - interval '8 hours')$q$, pg_temp.cid(21), pg_temp.rel('A'), tests.uid('a1'), tests.uid('a2')));
select public.settle_calls();
select is(pg_temp.status(21), 'ended', 'and a call never hung up ends after six hours');

-- Quiet switches -------------------------------------------------------------------------------------------------------------------------------
select tests.sudo(format($q$update public.user_preferences set notifications = '{"messages": false}'::jsonb where user_id = %L$q$, tests.uid('a2')));
select tests.sudo('delete from public.push_outbox');
select tests.try_as(tests.uid('a1'), pg_temp.start(22));
select is((select count(*) from public.push_outbox), 0::bigint, 'with messages switched off, a call does not push either');
select * from finish();
rollback;
