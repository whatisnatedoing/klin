-- Where we are: consent, the request, mutual-only visibility, one latest position, 12-hour staleness, the rate limit, and everything going when
-- someone stops, withdraws, leaves or deletes their account.
begin;
select plan(83);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.call(p text, q text) returns jsonb language sql as $$ select tests.call_as(tests.uid(p), q) $$;
create function pg_temp.status(p text) returns jsonb language sql as $$ select tests.call_as(tests.uid(p), 'select public.location_status()') $$;
create function pg_temp.shares(p text) returns bigint language sql as $$ select count(*) from public.location_shares where relationship_id = pg_temp.rel(p) $$;
create function pg_temp.sees(p text) returns bigint language sql as $$ select tests.count_as(tests.uid(p), 'select 1 from public.location_partner()') $$;
grant execute on function pg_temp.rel(text), pg_temp.call(text, text), pg_temp.status(text), pg_temp.shares(text), pg_temp.sees(text) to public;

-- Consent comes first ---------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), 'select public.location_request()'), 'consent_required', 'asking to share needs consent first');
select is(tests.try_as(tests.uid('a1'), 'select public.location_set_sharing(true)'), 'consent_required', 'so does switching on');
select is(tests.try_as(tests.uid('a1'), $$select public.record_consent('location', '2026-12')$$), 'ok', 'location is a consent a person can give');
select is((select count(*)::int from public.consents where user_id = tests.uid('a1') and kind = 'location' and withdrawn_at is null), 1, '...and it is recorded');
select is(tests.try_as(tests.uid('s'), $$select public.record_consent('location', '2026-12')$$), 'ok', 'a person with no partner can consent too');
select is(tests.try_as(tests.uid('s'), 'select public.location_request()'), 'not_in_space', 'but there is no one to ask');
select tests.call_as(tests.uid('s'), 'select public.create_invitation()');
select is(tests.try_as(tests.uid('s'), 'select public.location_request()'), 'not_in_space', 'a space still waiting for the second person does not count: two people, active space only');

-- Request, decline, ask again -------------------------------------------------------------------------------------------
select is(pg_temp.call('a1', 'select public.location_request()') ->> 'ok', 'true', 'a1 asks to share');
select is(pg_temp.status('a1') ->> 'request', 'sent', 'a1 is waiting');
select is(pg_temp.status('a2') ->> 'request', 'received', 'a2 is being asked');
select is(pg_temp.status('b1') ->> 'request', 'none', 'another couple sees nothing of it');
select is(pg_temp.status('a1') ->> 'i_share', 'false', 'asking does not switch anyone on');
select is(pg_temp.call('a1', 'select public.location_request()') ->> 'reason', 'already_asked', 'asking twice changes nothing');
select is(tests.try_as(tests.uid('a2'), 'select public.location_request()'), 'consent_required', 'a2 cannot ask back without consent either');
select is(pg_temp.call('a1', 'select public.location_respond(true)') ->> 'reason', 'no_request', 'you cannot accept your own request');
select is(pg_temp.call('b2', 'select public.location_respond(true)') ->> 'reason', 'no_request', 'another couple cannot answer it');
select is(tests.try_as(tests.uid('a2'), 'select public.location_respond(true)'), 'consent_required', 'accepting needs the answerer''s consent');
select is(pg_temp.shares('A'), 0::bigint, 'and nothing was switched on');
select tests.try_as(tests.uid('a2'), $$select public.record_consent('location', '2026-12')$$);
select is(pg_temp.call('a2', 'select public.location_request()') ->> 'reason', 'partner_asked', 'a2 is told to answer the request that is waiting');
select is(pg_temp.call('a2', 'select public.location_respond(false)') ->> 'accepted', 'false', 'a2 declines');
select is(pg_temp.status('a1') ->> 'request', 'declined', 'a1 is told');
select is(pg_temp.status('a2') ->> 'request', 'none', 'a2 has nothing left to answer');
select is(pg_temp.call('a1', 'select public.location_request()') ->> 'reason', 'declined_recently', 'a1 cannot ask again the same day');
select is(pg_temp.shares('A'), 0::bigint, 'a decline switches nobody on');
select is(pg_temp.call('a2', 'select public.location_request()') ->> 'ok', 'true', 'a2 can ask for themselves, and it replaces the old answer');
select tests.sudo(format($q$update public.location_requests set created_at = now() - interval '8 days' where relationship_id = %L$q$, pg_temp.rel('A')));
select is(pg_temp.status('a1') ->> 'request', 'none', 'a request nobody answered for a week is gone');
select is(pg_temp.call('a1', 'select public.location_respond(true)') ->> 'reason', 'no_request', '...and cannot be accepted');
select is(pg_temp.call('a2', 'select public.location_request()') ->> 'ok', 'true', 'it can be asked again');

-- Accepting turns on both switches, and nothing shows until positions arrive ---------------------------------------------
select tests.try_as(tests.uid('a1'), $$select public.record_consent('location', '2026-12')$$);
select is(pg_temp.call('a1', 'select public.location_respond(true)') ->> 'accepted', 'true', 'a1 accepts');
select is(pg_temp.shares('A'), 2::bigint, 'both switches are on');
select is((select count(*)::int from public.location_requests where relationship_id = pg_temp.rel('A')), 0, 'the request is used up');
select is(pg_temp.call('a1', 'select public.location_request()') ->> 'reason', 'already_sharing', 'there is nothing left to ask');
select is(pg_temp.sees('a1'), 0::bigint, 'a1 sees nothing yet: a2 has not sent a position');
select is(pg_temp.call('a2', 'select public.location_publish(6.4541234, 3.3946789, 12.5)') ->> 'ok', 'true', 'a2 sends a position');
select is(pg_temp.call('a1', 'select to_jsonb(p) from public.location_partner() p') ->> 'lat', '6.45412', 'a1 sees it, kept to five decimal places');
select is(pg_temp.sees('a2'), 0::bigint, 'a2 sees nothing: a1 has not sent one, and a2''s own is never handed back');

-- Isolation and spoofing --------------------------------------------------------------------------------------------------
select is(pg_temp.sees('b1') + pg_temp.sees('b2') + pg_temp.sees('s'), 0::bigint, 'another couple and a stranger see nothing');
select is(tests.try_as(tests.uid('a1'), 'select 1 from public.location_shares'), 'permission denied for table location_shares', 'a table cannot be read directly');
select is(tests.try_as(tests.uid('a1'), format($q$update public.location_shares set lat = 0 where user_id = %L$q$, tests.uid('a2'))), 'permission denied for table location_shares', 'nor changed: nobody can write a partner''s position');
select is(tests.try_as(tests.uid('a1'), format($q$insert into public.location_shares (user_id, relationship_id) values (%L, %L)$q$, tests.uid('s'), pg_temp.rel('A'))), 'permission denied for table location_shares', 'nor can a third person be added');
select is(tests.try_as(tests.uid('b1'), $$select public.location_publish(1, 1)$$), 'ok', 'another couple publishing is refused politely...');
select is(pg_temp.call('b1', 'select public.location_publish(1, 1)') ->> 'reason', 'not_sharing', '...because they are not sharing');
select is((select user_id from public.location_shares where relationship_id = pg_temp.rel('A') and lat is not null), tests.uid('a2'), 'a publish always lands on the caller''s own row');
select is(tests.try_as(tests.uid('a1'), 'select public.location_publish(91, 0)'), 'invalid_location', 'an impossible latitude is refused');
select is(tests.try_as(tests.uid('a1'), 'select public.location_publish(0, 181)'), 'invalid_location', 'and longitude');
select is(tests.try_as(tests.uid('a1'), $$select public.location_publish('NaN'::float8, 0)$$), 'invalid_location', 'and not-a-number');

-- Rate limit and the latest position only ---------------------------------------------------------------------------------
select is(pg_temp.call('a1', 'select public.location_publish(6.5, 3.4)') ->> 'ok', 'true', 'a1 sends a position');
select is(pg_temp.call('a1', 'select public.location_publish(6.6, 3.5)') ->> 'reason', 'too_soon', 'a second one inside 20 seconds is refused');
select tests.sudo(format($q$update public.location_shares set updated_at = now() - interval '25 seconds' where user_id = %L$q$, tests.uid('a1')));
select is(pg_temp.call('a1', 'select public.location_publish(6.6, 3.5)') ->> 'ok', 'true', 'after 20 seconds it goes through');
select is((select count(*)::int from public.location_shares where user_id = tests.uid('a1')), 1, 'and replaces the last one: one row per person, no trail');
select is((select lat from public.location_shares where user_id = tests.uid('a1')), 6.6::float8, '...holding the newest');

-- Twelve hours -------------------------------------------------------------------------------------------------------------
select tests.sudo(format($q$update public.location_shares set updated_at = now() - interval '11 hours 50 minutes' where user_id = %L$q$, tests.uid('a2')));
select is(pg_temp.sees('a1'), 1::bigint, 'a position just under 12 hours old is shown');
select tests.sudo(format($q$update public.location_shares set updated_at = now() - interval '12 hours 5 minutes' where user_id = %L$q$, tests.uid('a2')));
select is(pg_temp.sees('a1'), 0::bigint, 'one over 12 hours old is hidden at once');
select is(private.purge_stale_locations(), 1, 'the job removes it');
select is((select count(*)::int from public.location_shares where user_id = tests.uid('a2') and lat is null and lng is null and updated_at is null), 1, '...the coordinates are gone and the switch is still on');

-- Mutual only: one switch off, and nobody sees anybody -------------------------------------------------------------------
select is(pg_temp.call('a2', 'select public.location_publish(6.45, 3.39)') ->> 'ok', 'true', 'a2 is back');
select is(pg_temp.sees('a1'), 1::bigint, 'a1 sees a2');
select is(pg_temp.call('a2', 'select public.location_set_sharing(false)') ->> 'sharing', 'false', 'a2 switches off with one call');
select is((select count(*)::int from public.location_shares where user_id = tests.uid('a2')), 0, 'a2''s row, and the position on it, is deleted at once');
select is((select count(*)::int from public.location_shares where user_id = tests.uid('a1') and lat is null), 1, 'a1''s position goes too: with one switch off, nothing is kept');
select is(pg_temp.sees('a1') + pg_temp.sees('a2'), 0::bigint, 'and neither sees the other');
select is(pg_temp.call('a1', 'select public.location_publish(6.7, 3.6)') ->> 'reason', 'partner_not_sharing', 'a1 cannot publish while a2 is off');
select is(pg_temp.status('a1') ->> 'partner_shares', 'false', 'a1 is told the partner is not sharing');
select is(pg_temp.status('a1') ->> 'i_share', 'true', '...and a1''s own switch stays as a1 set it');
select is(pg_temp.call('a2', 'select public.location_set_sharing(true)') ->> 'sharing', 'true', 'a2 can switch back on, because a1 is still on');
select pg_temp.call('a1', 'select public.location_set_sharing(false)');
select pg_temp.call('a2', 'select public.location_set_sharing(false)');
select is(pg_temp.call('a1', 'select public.location_set_sharing(true)') ->> 'reason', 'ask_first', 'with both off, switching on alone needs a request first');
select is(tests.try_as(tests.uid('b2'), 'select public.location_set_sharing(true)'), 'consent_required', 'and no one can switch on without consent');
select is(tests.try_as(tests.uid('b1'), 'select public.location_set_sharing(false)'), 'ok', 'switching off is always allowed');

-- Withdrawing consent ------------------------------------------------------------------------------------------------------
select pg_temp.call('a1', 'select public.location_request()');
select pg_temp.call('a2', 'select public.location_respond(true)');
select pg_temp.call('a1', 'select public.location_publish(6.5, 3.4)');
select pg_temp.call('a2', 'select public.location_publish(6.4, 3.3)');
select is(pg_temp.sees('a1'), 1::bigint, 'sharing again');
select tests.call_as(tests.uid('a1'), $$select to_jsonb(public.withdraw_consent('location'))$$);
select is((select count(*)::int from public.location_shares where user_id = tests.uid('a1')), 0, 'withdrawing consent stops a1 sharing and deletes the position');
select is((select count(*)::int from public.location_shares where user_id = tests.uid('a2') and lat is not null), 0, '...and a2''s position goes with it');
select is(pg_temp.status('a1') ->> 'consent', 'false', 'the record says consent is withdrawn');
select is(tests.try_as(tests.uid('a1'), 'select public.location_set_sharing(true)'), 'consent_required', 'and it cannot be switched on again without agreeing again');

-- Leaving the space ----------------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('a1'), $$select public.record_consent('location', '2026-12')$$);
select pg_temp.call('a2', 'select public.location_request()');
select pg_temp.call('a1', 'select public.location_respond(true)');
select pg_temp.call('a1', 'select public.location_publish(6.5, 3.4)');
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('a1')));
select pg_temp.call('a1', 'select public.leave_relationship()');
select is(pg_temp.shares('A'), 0::bigint, 'when the space ends, every position and switch in it is deleted');
select is(pg_temp.call('a2', 'select public.location_publish(6.4, 3.3)') ->> 'reason', 'not_sharing', 'in the 30-day read-only window nobody can publish');
select is(tests.try_as(tests.uid('a2'), 'select public.location_set_sharing(true)'), 'not_in_space', 'or switch on');
select is(tests.try_as(tests.uid('a2'), 'select public.location_request()'), 'not_in_space', 'or ask');
select is(pg_temp.status('a2') ->> 'in_space', 'false', 'the app is told there is no space');

-- Deleting an account ----------------------------------------------------------------------------------------------------
select tests.try_as(tests.uid('b1'), $$select public.record_consent('location', '2026-12')$$);
select tests.try_as(tests.uid('b2'), $$select public.record_consent('location', '2026-12')$$);
select pg_temp.call('b1', 'select public.location_request()');
select pg_temp.call('b2', 'select public.location_respond(true)');
select pg_temp.call('b1', 'select public.location_publish(9, 7)');
select is(pg_temp.shares('B'), 2::bigint, 'couple B is sharing');
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('b1')));
select pg_temp.call('b1', 'select public.request_account_deletion()');
select is(pg_temp.shares('B'), 0::bigint, 'asking to delete an account removes both people''s positions at once');
insert into public.location_shares (user_id, relationship_id) values (tests.uid('s'), pg_temp.rel('B'));
delete from public.profiles where id = tests.uid('s');
select is((select count(*)::int from public.location_shares where user_id = tests.uid('s')), 0, 'and deleting the account itself removes the row');

-- Not for anonymous visitors -----------------------------------------------------------------------------------------------
select tests.as_anon();
select throws_ok('select public.location_publish(1, 1)', '42501', null, 'an anonymous visitor cannot publish');
select throws_ok('select public.location_partner()', '42501', null, 'or look');
select tests.reset();

select * from finish();
rollback;
