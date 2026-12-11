-- Profiles, the 18+ gate, onboarding, preferences, consents and devices.
begin;
select plan(48);
select tests.create_world();

-- Sign-up creates the three rows, and takes a name hint from sign-up metadata without trusting it ------------------
insert into auth.users (id, email, raw_user_meta_data)
values (tests.uid('hint'), 'hint@example.test', jsonb_build_object('first_name', '   ' || repeat('x', 80)));
select is((select char_length(first_name) from public.profiles where id = tests.uid('hint')), 50, 'a name hint from sign-up is trimmed to 50 characters');
select is((select count(*)::int from public.profile_private where user_id = tests.uid('hint')), 1, 'sign-up creates the private profile row');
select is((select count(*)::int from public.user_preferences where user_id = tests.uid('hint')), 1, 'sign-up creates the preferences row');
select is((select ai_enabled from public.user_preferences where user_id = tests.uid('hint')), false, 'the assistant is off until the person turns it on');

-- Who can read which profile ------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.profiles'), 2::bigint, 'a person sees themselves and their partner');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.profiles where id = %L', tests.uid('b1'))), 0::bigint, 'a person cannot see another couple');
select is(tests.count_as(tests.uid('s'), 'select 1 from public.profiles'), 1::bigint, 'a person in no space sees only themselves');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.profile_private'), 1::bigint, 'the private profile is visible to its owner only');
select is(tests.count_as(tests.uid('a1'), format('select 1 from public.profile_private where user_id = %L', tests.uid('a2'))), 0::bigint,
  'a partner cannot read the other partner''s birthday or deletion status');

select tests.as_anon();
select throws_ok('select * from public.profiles', '42501', null, 'an anonymous visitor cannot read profiles');
select tests.reset();

-- What a person may change --------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$update public.profiles set first_name = 'Ada B' where id = %L$$, tests.uid('a1'))), 'ok', 'a person can rename themselves');
select is((select first_name from public.profiles where id = tests.uid('a1')), 'Ada B', 'the rename took effect');
select tests.try_as(tests.uid('a1'), format($$update public.profiles set first_name = 'Hacked' where id = %L$$, tests.uid('a2')));
select is((select first_name from public.profiles where id = tests.uid('a2')), 'A2', 'a person cannot rename their partner (the row is invisible to the update)');
select alike(tests.try_as(tests.uid('a1'), format($$update public.profiles set id = %L where id = %L$$, tests.uid('hint'), tests.uid('a1'))),
  'permission denied%', 'the profile id cannot be changed');
select alike(tests.try_as(tests.uid('a1'), format($$update public.profiles set avatar_path = %L where id = %L$$, 'someone-else/x.jpg', tests.uid('a1'))),
  '%violates check constraint%', 'an avatar path must sit in the person''s own folder');
select is(tests.try_as(tests.uid('a1'), format($$update public.profiles set avatar_path = %L where id = %L$$, tests.uid('a1') || '/me.jpg', tests.uid('a1'))), 'ok', 'an avatar in the person''s own folder is accepted');
select is(tests.try_as(tests.uid('a1'), format($$update public.profiles set timezone = 'Africa/Lagos' where id = %L$$, tests.uid('a1'))), 'ok', 'a real time zone is accepted');
select is(tests.try_as(tests.uid('a1'), format($$update public.profiles set timezone = 'Mars/Olympus' where id = %L$$, tests.uid('a1'))), 'invalid_timezone', 'an invented time zone is rejected');
select alike(tests.try_as(tests.uid('a1'), format($$update public.profile_private set date_of_birth = date '1980-01-01' where user_id = %L$$, tests.uid('a1'))),
  'permission denied%', 'a person cannot write the private profile directly');
select alike(tests.try_as(tests.uid('a1'), format($$delete from public.profiles where id = %L$$, tests.uid('a1'))), 'permission denied%', 'a profile cannot be deleted through the API');

-- The age gate ----------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('n'), $$select public.complete_onboarding('Nia', (current_date - interval '18 years' + interval '1 day')::date, 'UTC')$$),
  'under_age', 'one day short of 18 is rejected');
select is((select date_of_birth from public.profile_private where user_id = tests.uid('n')), null, 'a rejected birthday is not stored');
select is((select onboarded_at from public.profile_private where user_id = tests.uid('n')), null, 'a rejected sign-up is not marked onboarded');
select is(tests.try_as(tests.uid('n'), $$select public.complete_onboarding('Nia', current_date + 1, 'UTC')$$), 'invalid_birthday', 'a birthday in the future is rejected');
select is(tests.try_as(tests.uid('n'), $$select public.complete_onboarding('   ', date '1990-05-05', 'UTC')$$), 'invalid_name', 'a blank name is rejected');
select is(tests.try_as(tests.uid('n'), $$select public.complete_onboarding('Nia', date '1990-05-05', 'Nowhere/Land')$$), 'invalid_timezone', 'a bad time zone stops onboarding');
select is(tests.try_as(tests.uid('n'), $$select public.complete_onboarding('Nia', (current_date - interval '18 years')::date, 'Africa/Lagos', 'en-NG')$$),
  'ok', 'turning 18 today is accepted');
select is((select onboarded_at is not null from public.profile_private where user_id = tests.uid('n')), true, 'onboarding is recorded');
select is((select first_name || ' ' || timezone || ' ' || locale from public.profiles where id = tests.uid('n')), 'Nia Africa/Lagos en-NG', 'onboarding saves name, time zone and locale');
select is(tests.try_as(tests.uid('n'), $$select public.complete_onboarding('Nia', date '1990-05-05', 'UTC')$$), 'already_onboarded', 'onboarding cannot be repeated');
select throws_ok($$update public.profile_private set date_of_birth = date '1970-01-01' where user_id = tests.uid('n')$$, 'P0001', 'birthday_locked',
  'a birthday cannot be changed once set, even by the server');
select tests.as_anon();
select throws_ok($$select public.complete_onboarding('X', date '1990-01-01', 'UTC')$$, '42501', null, 'an anonymous visitor cannot call onboarding');
select tests.reset();

-- Preferences ---------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($$update public.user_preferences set theme = 'dark', app_lock_enabled = true where user_id = %L$$, tests.uid('a1'))), 'ok', 'a person can change their own preferences');
select alike(tests.try_as(tests.uid('a1'), format($$update public.user_preferences set ai_enabled = true where user_id = %L$$, tests.uid('a1'))),
  'permission denied%', 'the assistant switch moves only with a recorded consent');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.user_preferences'), 1::bigint, 'preferences are private to their owner');

-- Consents ------------------------------------------------------------------------------------------------------------
select tests.call_as(tests.uid('a1'), $$select to_jsonb(public.record_consent('ai', '2026-11')) $$);
select is((select ai_enabled from public.user_preferences where user_id = tests.uid('a1')), true, 'granting the assistant consent switches it on');
select tests.call_as(tests.uid('a1'), $$select to_jsonb(public.record_consent('ai', '2026-11')) $$);
select is((select count(*)::int from public.consents where user_id = tests.uid('a1') and kind = 'ai'), 1, 'recording the same consent twice keeps one record');
select tests.call_as(tests.uid('a1'), $$select to_jsonb(public.record_consent('ai', '2027-02')) $$);
select is((select count(*)::int from public.consents where user_id = tests.uid('a1') and kind = 'ai' and superseded_at is null and withdrawn_at is null), 1, 'a new version supersedes the old one');
select tests.call_as(tests.uid('a1'), $$select to_jsonb(public.withdraw_consent('ai')) $$);
select is((select ai_enabled from public.user_preferences where user_id = tests.uid('a1')), false, 'withdrawing consent switches the assistant off');
select isnt((select withdrawn_at from public.consents where user_id = tests.uid('a1') and kind = 'ai' and superseded_at is null), null, 'the withdrawal is dated');
select is(tests.try_as(tests.uid('a1'), $$select public.withdraw_consent('terms')$$), 'consent_required', 'the terms cannot be withdrawn, only by deleting the account');
select is(tests.try_as(tests.uid('a1'), $$select public.record_consent('marketing', '1')$$), 'invalid_consent', 'an unknown consent kind is rejected');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.consents'), 2::bigint, 'a person sees their own consent history and nobody else''s');

-- Devices -------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), $$select public.register_device('ExponentPushToken[abcdefghij1234567]', 'ios', '1.0.0', '19.0')$$), 'ok', 'a device can be registered');
select alike(tests.try_as(tests.uid('a1'), $$select public.register_device('not-a-token', 'ios')$$), '%violates check constraint%', 'a malformed push token is rejected');
select tests.try_as(tests.uid('s'), $$select public.register_device('ExponentPushToken[abcdefghij1234567]', 'android')$$);
select is((select user_id from public.devices where expo_push_token = 'ExponentPushToken[abcdefghij1234567]'), tests.uid('s'), 'a token follows the device to whoever signs in on it');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.devices'), 0::bigint, 'the previous owner no longer sees that device');
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.devices (user_id, expo_push_token, platform) values (%L, 'ExponentPushToken[zzzzzzzzzzzz]', 'ios')$$, tests.uid('a1'))),
  'permission denied%', 'devices are registered through the function, not by direct insert');

select * from finish();
rollback;
