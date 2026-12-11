-- Creating, previewing and accepting an invitation, and everything that must NOT work.
begin;
select plan(57);
select tests.create_world();
select tests.create_user('s2');
select tests.create_user(n) from unnest(array['c1','c2','c3','c4','c5','p1']) n;

create temp table codes (name text primary key, code text);
grant all on codes to public;

-- Creating a code ---------------------------------------------------------------------------------------------------
insert into codes select 's', tests.call_as(tests.uid('s'), $$select public.create_invitation('dating', date '2024-02-14', 'Love')$$) ->> 'code';
select matches((select code from codes where name = 's'), '^[2-9A-HJKMNP-TV-Z]{10}$', 'a code is 10 characters with no look-alike letters or digits');
select is((select count(*)::int from public.relationships where created_by = tests.uid('s') and status = 'pending'), 1, 'creating an invitation starts a pending space');
select is((select relationship_kind || ' ' || started_on::text from public.relationships where created_by = tests.uid('s')), 'dating 2024-02-14', 'the relationship details are saved');
select is((select nickname_for_partner from public.relationship_members where user_id = tests.uid('s')), 'Love', 'what the creator calls their partner is saved');
select is((select count(*)::int from public.invitations where code_hash = (select code from codes where name = 's')), 0, 'the plain code is never stored');
select is((select code_hash from public.invitations where created_by = tests.uid('s') and status = 'pending'),
  encode(sha256(convert_to((select code from codes where name = 's'), 'utf8')), 'hex'), 'only its SHA-256 hash is stored');
select hasnt_column('public', 'invitations', 'code', 'the invitations table has no column that could hold a code');
select ok((select expires_at from public.invitations where created_by = tests.uid('s') and status = 'pending') between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour', 'a code lasts seven days');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.invitations'), 1::bigint, 'the creator can see their invitation (but not its code)');
select is(tests.count_as(tests.uid('s2'), 'select 1 from public.invitations'), 0::bigint, 'nobody else can see it');

-- Who may pair at all -----------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('u'), $$select public.create_invitation()$$), 'email_not_verified', 'an unverified email cannot create an invitation');
select is(tests.try_as(tests.uid('n'), $$select public.create_invitation()$$), 'not_onboarded', 'someone who has not finished onboarding cannot either');
select is(tests.try_as(tests.uid('a1'), $$select public.create_invitation()$$), 'already_in_space', 'someone already in a space cannot start another');
select is(tests.try_as(tests.uid('a1'), $$select public.preview_invitation('ABCDEFGHJK')$$), 'already_in_space', 'nor look at another invitation');
select is(tests.try_as(tests.uid('u'), $$select public.accept_invitation('ABCDEFGHJK')$$), 'email_not_verified', 'an unverified email cannot accept');
select tests.as_anon();
select throws_ok($$select public.create_invitation()$$, '42501', null, 'an anonymous visitor cannot create an invitation');
select throws_ok($$select public.accept_invitation('ABCDEFGHJK')$$, '42501', null, 'nor accept one');
select tests.reset();

-- The preview step ----------------------------------------------------------------------------------------------------
select is(tests.call_as(tests.uid('c1'), format($$select public.preview_invitation(%L)$$, lower(substr((select code from codes where name = 's'), 1, 5)) || '-' || substr((select code from codes where name = 's'), 6))) ->> 'inviter_first_name',
  'S', 'a code typed in lower case with a hyphen still works, and shows who invited you');
select is((select status::text from public.invitations where created_by = tests.uid('s') order by created_at desc limit 1), 'pending', 'previewing does not use the code up');
select is(tests.call_as(tests.uid('s'), format($$select public.preview_invitation(%L)$$, (select code from codes where name = 's'))) ->> 'reason', 'own_code', 'the person who made a code is told it is their own');

-- A wrong, expired, used or revoked code all look the same ---------------------------------------------------------------
select is(tests.call_as(tests.uid('p1'), $$select public.preview_invitation('ZZZZZZZZZZ')$$), '{"ok": false, "reason": "invalid"}'::jsonb, 'a code that never existed');
select is(tests.call_as(tests.uid('p1'), $$select public.preview_invitation('not a code')$$), '{"ok": false, "reason": "invalid"}'::jsonb, 'text that cannot be a code');

insert into codes select 'old', tests.call_as(tests.uid('c5'), $$select public.create_invitation()$$) ->> 'code';
select tests.sudo($$update public.invitations set expires_at = now() - interval '1 hour' where created_by = tests.uid('c5')$$);
select is(tests.call_as(tests.uid('p1'), format($$select public.preview_invitation(%L)$$, (select code from codes where name = 'old'))), '{"ok": false, "reason": "invalid"}'::jsonb, 'an expired code');

insert into codes select 'rev', tests.call_as(tests.uid('c4'), $$select public.create_invitation()$$) ->> 'code';
select is(tests.call_as(tests.uid('c4'), $$select to_jsonb(public.revoke_invitation())$$), 'true'::jsonb, 'an invitation can be withdrawn');
select is(tests.call_as(tests.uid('p1'), format($$select public.preview_invitation(%L)$$, (select code from codes where name = 'rev'))), '{"ok": false, "reason": "invalid"}'::jsonb, 'a withdrawn code');

-- A new code replaces the old one -----------------------------------------------------------------------------------
insert into codes select 'c3first', tests.call_as(tests.uid('c3'), $$select public.create_invitation()$$) ->> 'code';
insert into codes select 'c3second', tests.call_as(tests.uid('c3'), $$select public.create_invitation()$$) ->> 'code';
select is(tests.call_as(tests.uid('p1'), format($$select public.preview_invitation(%L)$$, (select code from codes where name = 'c3first'))), '{"ok": false, "reason": "invalid"}'::jsonb, 'asking for a new code kills the old one');
select is((select count(*)::int from public.invitations where created_by = tests.uid('c3') and status = 'pending'), 1, 'only one invitation is ever pending per space');
select is((select count(*)::int from public.relationships where created_by = tests.uid('c3')), 1, 'and the same space is reused');

-- Joining -------------------------------------------------------------------------------------------------------------
select is(tests.call_as(tests.uid('c1'), format($$select public.accept_invitation(%L)$$, (select code from codes where name = 's'))) ->> 'ok', 'true', 'accepting a valid code works');
select is((select status::text from public.relationships where created_by = tests.uid('s')), 'active', 'the space becomes active');
select is((select count(*)::int from public.relationship_members where relationship_id = tests.space_of('s') and left_at is null), 2, 'with exactly two members');
select is((select role from public.relationship_members where user_id = tests.uid('c1')), 'partner', 'the joiner is the partner');
select is((select count(*)::int from public.conversations where relationship_id = tests.space_of('s')), 1, 'the conversation is created');
select is((select count(*)::int from public.conversation_members where relationship_id = tests.space_of('s')), 2, 'and both people get their read state');
select is((select status::text from public.invitations where created_by = tests.uid('s')), 'accepted', 'the invitation is marked used');
select is((select accepted_by from public.invitations where created_by = tests.uid('s')), tests.uid('c1'), 'by whom');
select is(tests.call_as(tests.uid('c1'), format($$select public.accept_invitation(%L)$$, (select code from codes where name = 's'))) ->> 'already_joined', 'true', 'retrying after a dropped connection is safe');
select is((select count(*)::int from public.relationship_members where relationship_id = tests.space_of('s')), 2, 'and adds nobody');
select is(tests.call_as(tests.uid('c2'), format($$select public.accept_invitation(%L)$$, (select code from codes where name = 's'))), '{"ok": false, "reason": "invalid"}'::jsonb, 'a used code cannot be used by a third person');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.profiles'), 2::bigint, 'the two people can now see each other''s profile');

-- Structural guarantees hold even for the server --------------------------------------------------------------------
select throws_ok(format($$insert into public.relationship_members (relationship_id, user_id, role) values (%L, %L, 'partner')$$, tests.space_of('s'), tests.uid('c2')),
  'P0001', 'space_full', 'a third person cannot be added to a space');
select throws_ok(format($$insert into public.relationship_members (relationship_id, user_id, role) values (%L, %L, 'partner')$$, tests.space_of('c5'), tests.uid('s')),
  '23505', null, 'a person cannot be in two active spaces, even if the second one has room');

-- A person with an unjoined space of their own can still join someone else's ------------------------------------------
select is(tests.call_as(tests.uid('c3'), format($$select public.preview_invitation(%L)$$, (select code from codes where name = 'c3second'))) ->> 'reason', 'own_code', 'c3 holds their own pending space');
insert into codes select 'c2', tests.call_as(tests.uid('c2'), $$select public.create_invitation()$$) ->> 'code';
select is(tests.call_as(tests.uid('c3'), format($$select public.preview_invitation(%L)$$, (select code from codes where name = 'c2'))) ->> 'replaces_pending_space', 'true', 'the preview warns that it will replace their own pending space');
select is(tests.call_as(tests.uid('c3'), format($$select public.accept_invitation(%L)$$, (select code from codes where name = 'c2'))) ->> 'ok', 'true', 'and accepting works');
select is((select count(*)::int from public.relationships where created_by = tests.uid('c3')), 0, 'the unjoined space they had started is gone');

-- Guessing is slowed down, then stopped ------------------------------------------------------------------------------
select tests.call_as(tests.uid('c4'), format($$select public.preview_invitation(%L)$$, 'A' || n || 'CDEFGHJK')) from unnest(array['2','3','4','5']) n;
select is((tests.call_as(tests.uid('c4'), $$select public.preview_invitation('ZZZZZZZZZY')$$)) ->> 'reason', 'invalid', 'the fifth wrong guess is still just wrong');
select is((tests.call_as(tests.uid('c4'), $$select public.preview_invitation('ZZZZZZZZZX')$$)) ->> 'reason', 'rate_limited', 'then the person is locked out');
select ok((tests.call_as(tests.uid('c4'), $$select public.preview_invitation('ZZZZZZZZZX')$$) ->> 'retry_after_seconds')::int between 1 and 60, 'for about a minute');
select is((tests.call_as(tests.uid('c4'), format($$select public.accept_invitation(%L)$$, (select code from codes where name = 'c2'))) ->> 'reason'), 'rate_limited', 'a correct code does not get through during a lockout');
select tests.sudo($$update private.invitation_attempts set locked_until = now() - interval '1 second' where user_id = tests.uid('c4')$$);
select tests.call_as(tests.uid('c4'), $$select public.preview_invitation('ZZZZZZZZZW')$$);
select ok((select locked_until > now() + interval '1 minute 30 seconds' from private.invitation_attempts where user_id = tests.uid('c4')), 'the next failure locks for longer (two minutes)');

-- The rate limiter itself -------------------------------------------------------------------------------------------
select is(array(select private.rate_limit_hit('t:k', 2, interval '1 hour') from generate_series(1, 4)), array[true, true, false, false], 'a key is allowed its quota and then refused');
select tests.sudo($$update private.rate_limits set window_start = now() - interval '2 hours' where key = 't:k'$$);
select is(private.rate_limit_hit('t:k', 2, interval '1 hour'), true, 'a new window starts clean');
select is((select private.client_ip()), null, 'with no request there is no client address');
select tests.set_ip('203.0.113.9');
select is(private.client_ip(), '203.0.113.9', 'the client address comes from the gateway header');
select tests.reset();
insert into private.rate_limits (key, hits) values ('invite_ip:198.51.100.7', 60);
select tests.set_ip('198.51.100.7');
select is((tests.call_as(tests.uid('c5'), format($$select public.preview_invitation(%L)$$, (select code from codes where name = 'c2'))) ->> 'reason'), 'rate_limited', 'an address that has made too many attempts is limited whoever it is');
select tests.reset();

-- Creating codes is limited too -------------------------------------------------------------------------------------
select is((select count(*)::int from (select tests.call_as(tests.uid('c5'), $$select public.create_invitation()$$) r from generate_series(1, 11)) x where r ->> 'ok' = 'false'), 2, 'after ten codes in an hour (one was made earlier), the rest are refused');

select * from finish();
rollback;
