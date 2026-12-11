-- Isolation between couples, what a member may change, and leaving a space (read-only for 30 days, then gone).
begin;
select plan(63);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

-- Who sees which space -------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.relationships'), 1::bigint, 'a member sees their own space');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.relationships where id = %L', (select id from ids where name = 'B'))), 0::bigint, 'and not another couple''s');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.relationships'), 0::bigint, 'a stranger sees no space');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.relationship_members'), 2::bigint, 'a member sees both members of their space');
select is(tests.count_as(tests.uid('b1'), format('select 1 from public.relationship_members where relationship_id = %L', (select id from ids where name = 'A'))), 0::bigint, 'another couple sees no members');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.relationship_members'), 0::bigint, 'a stranger sees no members');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.invitations'), 0::bigint, 'the partner who joined cannot see the invitation that brought them in');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.conversations'), 1::bigint, 'a member sees their conversation');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.conversations'), 0::bigint, 'a stranger does not');
select tests.as_anon();
select throws_ok('select * from public.relationships', '42501', null, 'an anonymous visitor cannot read spaces');
select throws_ok('select * from public.relationship_members', '42501', null, 'nor members');
select tests.reset();

-- Access helpers ------------------------------------------------------------------------------------------------------
select is(tests.call_as(tests.uid('a1'), format($$select to_jsonb(public.is_member(%L))$$, (select id from ids where name = 'A'))), 'true'::jsonb, 'is_member: yes for your own space');
select is(tests.call_as(tests.uid('a1'), format($$select to_jsonb(public.is_member(%L))$$, (select id from ids where name = 'B'))), 'false'::jsonb, 'no for another couple''s');
select is(tests.call_as(tests.uid('s'), format($$select to_jsonb(public.is_member(%L))$$, (select id from ids where name = 'A'))), 'false'::jsonb, 'no for a stranger');
select is(tests.call_as(tests.uid('a1'), 'select to_jsonb(public.is_member(null))'), 'false'::jsonb, 'no for nothing at all');
select is(tests.call_as(tests.uid('a1'), format($$select to_jsonb(public.shares_space_with(%L))$$, tests.uid('a2'))), 'true'::jsonb, 'shares_space_with: yes for a partner');
select is(tests.call_as(tests.uid('a1'), format($$select to_jsonb(public.shares_space_with(%L))$$, tests.uid('b1'))), 'false'::jsonb, 'no for someone in another space');
select is(tests.call_as(tests.uid('a1'), format($$select to_jsonb(public.shares_space_with(%L))$$, tests.uid('a1'))), 'false'::jsonb, 'and not for yourself');
select is(tests.call_as(tests.uid('a1'), 'select to_jsonb(public.my_relationship_id())'), to_jsonb((select id from ids where name = 'A')), 'my_relationship_id finds your current space');
select is(tests.call_as(tests.uid('s'), 'select to_jsonb(public.my_relationship_id())'), null::jsonb, 'and nothing for a stranger');

-- What a member can change --------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$update public.relationships set relationship_kind = 'married', long_distance_mode = true where id = %L$$, (select id from ids where name = 'A'))), 'ok', 'a member can change the relationship details');
select is((select relationship_kind from public.relationships where id = (select id from ids where name = 'A')), 'married', 'and it took effect');
select tests.try_as(tests.uid('b1'), format($$update public.relationships set relationship_kind = 'other' where id = %L$$, (select id from ids where name = 'A')));
select is((select relationship_kind from public.relationships where id = (select id from ids where name = 'A')), 'married', 'another couple cannot change them');
select tests.try_as(tests.uid('s'), format($$update public.relationships set relationship_kind = 'other' where id = %L$$, (select id from ids where name = 'A')));
select is((select relationship_kind from public.relationships where id = (select id from ids where name = 'A')), 'married', 'nor can a stranger');
-- The day they got together, set from Home by either partner and cleared again.
select is(tests.try_as(tests.uid('a2'), format($$update public.relationships set started_on = date '2022-02-14' where id = %L$$, (select id from ids where name = 'A'))), 'ok', 'the second partner can set the day they got together');
select is((select started_on::text from public.relationships where id = (select id from ids where name = 'A')), '2022-02-14', 'and both of them see it');
select tests.try_as(tests.uid('b2'), format($$update public.relationships set started_on = null where id = %L$$, (select id from ids where name = 'A')));
select is((select started_on::text from public.relationships where id = (select id from ids where name = 'A')), '2022-02-14', 'another couple cannot clear it');
select is(tests.try_as(tests.uid('a1'), format($$update public.relationships set started_on = null where id = %L$$, (select id from ids where name = 'A'))), 'ok', 'either partner can remove it');
select alike(tests.try_as(tests.uid('a1'), format($$update public.relationships set status = 'ended' where id = %L$$, (select id from ids where name = 'A'))), 'permission denied%', 'a member cannot end a space by editing it');
select alike(tests.try_as(tests.uid('a1'), format($$delete from public.relationships where id = %L$$, (select id from ids where name = 'A'))), 'permission denied%', 'or delete it');
select alike(tests.try_as(tests.uid('a1'), $$insert into public.relationships (status) values ('active')$$), 'permission denied%', 'or create one directly');
select alike(tests.try_as(tests.uid('s'), format($$insert into public.relationship_members (relationship_id, user_id, role) values (%L, %L, 'partner')$$, (select id from ids where name = 'A'), tests.uid('s'))), 'permission denied%', 'a stranger cannot add themselves to a space');
select alike(tests.try_as(tests.uid('a1'), format($$update public.relationship_members set role = 'creator' where user_id = %L$$, tests.uid('a2'))), 'permission denied%', 'roles cannot be changed');
select is(tests.try_as(tests.uid('a1'), format($$update public.relationship_members set nickname_for_partner = 'Mine' where user_id = %L$$, tests.uid('a1'))), 'ok', 'a member can set what they call their partner');
select tests.try_as(tests.uid('a1'), format($$update public.relationship_members set nickname_for_partner = 'Hijack' where user_id = %L$$, tests.uid('a2')));
select isnt((select nickname_for_partner from public.relationship_members where user_id = tests.uid('a2')), 'Hijack', 'but cannot set it for their partner');

-- Leaving --------------------------------------------------------------------------------------------------------------
select tests.sudo(format($$update auth.users set last_sign_in_at = now() - interval '11 minutes' where id = %L$$, tests.uid('a1')));
select is(tests.try_as(tests.uid('a1'), 'select public.leave_relationship()'), 'reauth_required', 'leaving needs a sign-in from the last ten minutes');
select is((select status::text from public.relationships where id = (select id from ids where name = 'A')), 'active', 'and nothing happens without it');
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('a1')));
select is(tests.call_as(tests.uid('a1'), 'select public.leave_relationship()') ->> 'state', 'ended', 'after signing in again, leaving ends the space');
select is((select status::text from public.relationships where id = (select id from ids where name = 'A')), 'ended', 'the space is ended');
select is((select ended_by from public.relationships where id = (select id from ids where name = 'A')), tests.uid('a1'), 'and records who left');
select is((select count(*)::int from public.relationship_members where relationship_id = (select id from ids where name = 'A') and left_at is not null), 2, 'both members are marked as having left');
select is(tests.call_as(tests.uid('a2'), format($$select to_jsonb(public.is_member(%L))$$, (select id from ids where name = 'A'))), 'false'::jsonb, 'neither can write any more');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.relationships'), 1::bigint, 'but both can still read it (the 30-day export window)');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.relationship_members'), 2::bigint, 'including who was in it');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.profiles'), 2::bigint, 'and each other''s name');
select tests.try_as(tests.uid('a2'), format($$update public.relationships set relationship_kind = 'other' where id = %L$$, (select id from ids where name = 'A')));
select isnt((select relationship_kind from public.relationships where id = (select id from ids where name = 'A')), 'other', 'an ended space cannot be edited');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.relationships'), 1::bigint, 'the other couple is untouched');
select is((select status::text from public.relationships where id = (select id from ids where name = 'B')), 'active', 'still active');
select throws_ok(format($$update public.relationships set status = 'active' where id = %L$$, (select id from ids where name = 'A')), '42501', 'invalid_status_change', 'an ended space can never be reopened');
select throws_ok(format($$insert into public.relationship_members (relationship_id, user_id, role) values (%L, %L, 'partner')$$, (select id from ids where name = 'A'), tests.uid('s')), 'P0001', 'space_ended', 'nobody can be added to an ended space');
select is(tests.call_as(tests.uid('a1'), 'select public.create_invitation()') ->> 'ok', 'true', 'after leaving, a person can start a new space');
select is(tests.call_as(tests.uid('a2'), 'select public.create_invitation()') ->> 'ok', 'true', 'and so can their former partner');

-- After 30 days ---------------------------------------------------------------------------------------------------------
select tests.sudo(format($$update public.relationships set ended_at = now() - interval '31 days' where id = %L$$, (select id from ids where name = 'A')));
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.relationships where id = %L', (select id from ids where name = 'A'))), 0::bigint, 'once the window closes the old space is unreadable');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.profiles'), 1::bigint, 'and the former partner''s name is no longer visible');
select is((select count(*)::int from public.spaces_due_for_purge() where relationship_id = (select id from ids where name = 'A')), 1, 'it is on the purge list');
select is((select count(*)::int from public.spaces_due_for_purge() where relationship_id = (select id from ids where name = 'B')), 0, 'an active space never is');
select is(public.purge_space((select id from ids where name = 'B')), false, 'purging an active space does nothing');
select is(public.purge_space((select id from ids where name = 'A')), true, 'purging a lapsed space removes it');
select is((select count(*)::int from public.conversations where relationship_id = (select id from ids where name = 'A')), 0, 'with its conversation');

-- A space nobody joined -----------------------------------------------------------------------------------------------
select tests.call_as(tests.uid('s'), 'select public.create_invitation()');
select is(tests.call_as(tests.uid('s'), 'select public.leave_relationship()') ->> 'state', 'cancelled', 'leaving a space nobody joined simply removes it');
select is((select count(*)::int from public.relationships where created_by = tests.uid('s')), 0, 'leaving it leaves nothing behind');
select is(tests.try_as(tests.uid('s'), 'select public.leave_relationship()'), 'not_in_space', 'leaving when there is no space is an error');
select tests.as_anon();
select throws_ok('select public.leave_relationship()', '42501', null, 'an anonymous visitor cannot leave anything');
select tests.reset();

select * from finish();
rollback;
