-- Deleting an account: re-authentication, the 14 day grace period, restoring, what the purge job sees, and what a purge removes.
begin;
select plan(35);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

-- Who may ask ---------------------------------------------------------------------------------------------------------------
select tests.as_anon();
select throws_ok('select public.request_account_deletion()', '42501', null, 'an anonymous visitor cannot request deletion');
select tests.reset();
select tests.sudo(format($$update auth.users set last_sign_in_at = now() - interval '2 hours' where id = %L$$, tests.uid('a1')));
select is(tests.try_as(tests.uid('a1'), 'select public.request_account_deletion()'), 'reauth_required', 'deleting needs a sign-in from the last ten minutes');
select is((select deletion_requested_at from public.profile_private where user_id = tests.uid('a1')), null, 'and nothing happened');
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('a1')));

-- Asking ---------------------------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('a1'), $$select public.register_device('ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]', 'ios')$$);
create temp table req (r jsonb);
grant all on req to public;
insert into req select tests.call_as(tests.uid('a1'), 'select public.request_account_deletion()');
select is((select r ->> 'ok' from req), 'true', 'a signed-in person can ask to delete their account');
select cmp_ok((select (r ->> 'scheduled_for')::timestamptz from req), '>', now() + interval '13 days 23 hours', 'it is scheduled about 14 days ahead');
select cmp_ok((select (r ->> 'scheduled_for')::timestamptz from req), '<', now() + interval '14 days 1 hour', 'and no later than that');
select is((select status::text from public.relationships where id = (select id from ids where name = 'A')), 'ended', 'their space ends at once');
select is((select count(*)::int from public.devices where user_id = tests.uid('a1') and disabled_at is not null), 1, 'their devices stop receiving notifications');
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.relationships where id = %L', (select id from ids where name = 'A'))), 1::bigint, 'their partner can still read the space for the export window');
select is(tests.call_as(tests.uid('a1'), 'select public.request_account_deletion()') ->> 'scheduled_for', (select r ->> 'scheduled_for' from req), 'asking twice changes nothing');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.profile_private'), 1::bigint, 'the partner sees only their own private row, never the other''s deletion status');

-- Changing your mind -------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), 'select public.cancel_account_deletion()'), 'ok', 'during the grace period the account can be restored');
select is((select deletion_requested_at from public.profile_private where user_id = tests.uid('a1')), null, 'the request is cleared');
select is((select deletion_scheduled_for from public.profile_private where user_id = tests.uid('a1')), null, 'and so is the date');
select is((select status::text from public.relationships where id = (select id from ids where name = 'A')), 'ended', 'but the space that ended stays ended');
select is(tests.try_as(tests.uid('a1'), 'select public.cancel_account_deletion()'), 'not_deleting', 'cancelling when nothing is scheduled is an error');
select is(tests.try_as(tests.uid('s'), 'select public.cancel_account_deletion()'), 'not_deleting', 'for anyone');

-- Once the date has passed it cannot be undone ------------------------------------------------------------------------------
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('b1')));
select tests.call_as(tests.uid('b1'), 'select public.request_account_deletion()');
select tests.sudo(format($$update public.profile_private set deletion_scheduled_for = now() - interval '1 minute' where user_id = %L$$, tests.uid('b1')));
select is(tests.try_as(tests.uid('b1'), 'select public.cancel_account_deletion()'), 'not_deleting', 'after the date, the account can no longer be restored');

-- An account that never finished onboarding is discarded at once ----------------------------------------------------------
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('n')));
select cmp_ok((tests.call_as(tests.uid('n'), 'select public.request_account_deletion()') ->> 'scheduled_for')::timestamptz, '<=', now(), 'an unfinished sign-up has no grace period');

-- The purge job's lists -----------------------------------------------------------------------------------------------------
select tests.as_anon();
select throws_ok('select * from public.accounts_due_for_purge()', '42501', null, 'the purge list is not available to an anonymous visitor');
select tests.reset();
select tests.as_user(tests.uid('b1'));
select throws_ok('select * from public.accounts_due_for_purge()', '42501', null, 'nor to a signed-in person');
select throws_ok('select public.purge_space(gen_random_uuid())', '42501', null, 'nor can they purge a space');
select tests.reset();
select tests.as_service();
create temp table due as select * from public.accounts_due_for_purge();
select tests.reset();
select is((select count(*)::int from due where user_id = tests.uid('b1')), 1, 'the service role sees an account whose date has passed');
select is((select count(*)::int from due where user_id = tests.uid('n')), 1, 'and the unfinished sign-up');
select is((select count(*)::int from due where user_id = tests.uid('a1')), 0, 'but not one still inside its grace period (or restored)');
select is((select relationship_ids from due where user_id = tests.uid('b1')), array[(select id from ids where name = 'B')], 'it also lists the spaces whose files must be removed first');

-- What a purge removes ----------------------------------------------------------------------------------------------------
insert into public.messages (id, conversation_id, relationship_id, sender_id, client_id, body)
select tests.uid('bm'), c.id, c.relationship_id, tests.uid('b1'), tests.uid('client-bm'), 'goodnight'
  from public.conversations c where c.relationship_id = (select id from ids where name = 'B');
delete from auth.users where id = tests.uid('b1');
select is((select count(*)::int from public.profiles where id = tests.uid('b1')), 0, 'deleting the sign-in removes the profile');
select is((select count(*)::int from public.profile_private where user_id = tests.uid('b1')), 0, 'and the private details');
select is((select count(*)::int from public.devices where user_id = tests.uid('b1')), 0, 'and anything else that was theirs');
select is((select sender_id from public.messages where id = tests.uid('bm')), null::uuid, 'a message they sent stays for their partner, no longer attributed to anyone');

-- Spaces nobody joined and stale counters --------------------------------------------------------------------------------
select tests.call_as(tests.uid('s'), 'select public.create_invitation()');
select is(public.purge_abandoned_spaces(), 0, 'a space started today is not abandoned');
select tests.sudo(format($$update public.relationships set created_at = now() - interval '31 days' where created_by = %L$$, tests.uid('s')));
select is(public.purge_abandoned_spaces(), 0, 'nor one whose invitation is still open');
select tests.sudo(format($$update public.invitations set status = 'expired' where created_by = %L$$, tests.uid('s')));
select is(public.purge_abandoned_spaces(), 1, 'but one that is old with nothing left that could join it goes');
select is((select count(*)::int from public.relationships where created_by = tests.uid('s')), 0, 'and leaves nothing behind');
select tests.sudo($$insert into private.rate_limits (key, window_start, hits) values ('old:key', now() - interval '2 days', 5)$$);
select cmp_ok(private.purge_rate_limits(), '>=', 1, 'old rate-limit counters are cleaned up');

select * from finish();
rollback;
