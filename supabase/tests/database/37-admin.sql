-- Admin dashboard: who may call what, MFA, the audit trail, and that no admin function or table reaches a couple's private life.
-- Admins in this file: sa (super_admin), sup (support), mod (moderator), ed (content_editor), fin (finance_readonly). x is a signed-in person who is not an admin.
begin;
select plan(217);
select tests.create_world();
select tests.create_user(n) from unnest(array['sa', 'sa2', 'sup', 'mod', 'ed', 'fin', 'x']) n;
insert into public.admin_users (user_id, role) values
  (tests.uid('sa'), 'super_admin'), (tests.uid('sup'), 'support'), (tests.uid('mod'), 'moderator'), (tests.uid('ed'), 'content_editor'), (tests.uid('fin'), 'finance_readonly');

-- Helpers -------------------------------------------------------------------------------------------------------------------------------------------
-- Run a statement as an admin with a token at the given assurance level: 'ok' or the error text.
create function pg_temp.run(p_who text, p_aal text, p_sql text) returns text language plpgsql as $$
begin
  perform tests.as_aal(tests.uid(p_who), p_aal);
  begin
    execute p_sql;
  exception when others then
    perform tests.reset();
    return sqlerrm;
  end;
  perform tests.reset();
  return 'ok';
end $$;
-- Call an RPC as an aal2 admin and return its jsonb.
create function pg_temp.j(p_who text, p_sql text) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform tests.as_aal(tests.uid(p_who), 'aal2');
  execute p_sql into v;
  perform tests.reset();
  return v;
end $$;
-- The roles (of the five) that get past the role check for a statement; the others are told not_authorized.
create function pg_temp.allowed(p_sql text) returns text[] language sql as $$
  select coalesce(array_agg(r order by r), '{}') from unnest(array['sa', 'sup', 'mod', 'ed', 'fin']) r where pg_temp.run(r, 'aal2', p_sql) <> 'not_authorized'
$$;
create function pg_temp.audits(p_action text) returns bigint language sql as $$ select count(*) from public.admin_audit_logs where action = p_action $$;
create function pg_temp.keys(p jsonb) returns text[] language sql as $$ select coalesce(array_agg(k order by k), '{}') from jsonb_object_keys(p) k $$;
grant execute on function pg_temp.run(text, text, text), pg_temp.j(text, text), pg_temp.allowed(text), pg_temp.audits(text), pg_temp.keys(jsonb) to public;

create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('nil', '00000000-0000-0000-0000-000000000000');

-- Private content that no admin function may ever return, and one fixture of each admin-visible thing.
select tests.sudo(format($q$insert into public.messages (conversation_id, relationship_id, sender_id, client_id, body)
  select c.id, c.relationship_id, %L, gen_random_uuid(), 'CANARY-MESSAGE' from public.conversations c where c.relationship_id = %L$q$, tests.uid('a1'), (select id from ids where name = 'A')));
select tests.sudo(format($q$insert into public.diary_entries (relationship_id, author_id, visibility, body, entry_on) values (%L, %L, 'shared', 'CANARY-DIARY', current_date)$q$, (select id from ids where name = 'A'), tests.uid('a1')));
select tests.sudo(format($q$insert into public.letters (relationship_id, author_id, recipient_id, body, deliver_at) values (%L, %L, %L, 'CANARY-LETTER', now() - interval '1 hour')$q$, (select id from ids where name = 'A'), tests.uid('a1'), tests.uid('a2')));
select tests.sudo(format($q$insert into public.memories (relationship_id, author_id, title) values (%L, %L, 'CANARY-MEMORY')$q$, (select id from ids where name = 'A'), tests.uid('a1')));
-- Three reports. The reporter chose their evidence; it does not contain the canary words (the message itself does).
insert into public.user_reports (id, reporter_id, relationship_id, reported_user_id, target_kind, target_id, reason, note, evidence, created_at) values
  (md5('r1')::uuid, tests.uid('a2'), (select id from ids where name = 'A'), tests.uid('a1'), 'message', md5('t1')::uuid, 'harassment', 'again', '{"v":1,"text":"you are rubbish"}', now() - interval '2 hours'),
  (md5('r2')::uuid, tests.uid('a2'), (select id from ids where name = 'A'), tests.uid('a1'), 'photo', md5('t2')::uuid, 'private_image_shared', null,
     jsonb_build_object('v', 1, 'media', jsonb_build_array(jsonb_build_object('bucket', 'chat-media', 'path', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/p.jpg', 'kind', 'image'))), now() - interval '1 hour'),
  (md5('r3')::uuid, tests.uid('b2'), tests.space_of('b1'), tests.uid('b1'), 'other', null, 'spam_or_scam', null, '{"v":1,"text":"buy my thing"}', now());
insert into auth.sessions (user_id) values (tests.uid('a2')), (tests.uid('a2'));
insert into public.devices (user_id, expo_push_token, platform) values (tests.uid('a1'), 'ExponentPushToken[abcdefghij1]', 'ios'), (tests.uid('a2'), 'ExponentPushToken[abcdefghij2]', 'android');
insert into public.subscriptions (user_id, product_id, store, status, current_period_end, last_event_id, last_event_type, last_event_at) values
  (tests.uid('a1'), 'klin_plus_monthly', 'app_store', 'active', now() + interval '30 days', 'e1', 'INITIAL_PURCHASE', now() - interval '1 day'),
  (tests.uid('b1'), 'klin_plus_monthly', 'play_store', 'expired', now() - interval '1 day', 'e2', 'EXPIRATION', now()),
  (tests.uid('s'), 'klin_plus_yearly', 'app_store', 'refunded', now() - interval '5 days', 'e3', 'CANCELLATION', now() - interval '2 days');
insert into public.waitlist_signups (email, created_at) values ('w1@example.test', now() - interval '3 days'), ('w2@example.test', now() - interval '2 days'), ('w3@example.test', now() - interval '1 day');
insert into public.push_outbox (user_id, kind, title, attempts) values (tests.uid('a1'), 'reminder', 'x', 5);

-- Which roles may call what -------------------------------------------------------------------------------------------------------------------------
-- Every statement uses arguments that find nothing, so the ones that get past the role check stop at not_found and change nothing.
create temp table rpcs (name text primary key, sql text not null, allowed text[] not null);
grant all on rpcs to public;
insert into rpcs values
  ('admin_me',                       'select public.admin_me()',                                                                                    array['ed', 'fin', 'mod', 'sa', 'sup']),
  ('admin_overview',                 'select public.admin_overview()',                                                                              array['ed', 'fin', 'mod', 'sa', 'sup']),
  ('admin_list_reports',             'select public.admin_list_reports()',                                                                          array['mod', 'sa', 'sup']),
  ('admin_get_report',               $$select public.admin_get_report('00000000-0000-0000-0000-000000000000')$$,                                   array['mod', 'sa', 'sup']),
  ('admin_log_evidence_access',      $$select public.admin_log_evidence_access('00000000-0000-0000-0000-000000000000')$$,                          array['mod', 'sa']),
  ('admin_resolve_report',           $$select public.admin_resolve_report('00000000-0000-0000-0000-000000000000', 'in_review')$$,                  array['mod', 'sa']),
  ('admin_find_user',                $$select public.admin_find_user('nobody@example.test')$$,                                                      array['sa', 'sup']),
  ('admin_set_user_disabled',        $$select public.admin_set_user_disabled('00000000-0000-0000-0000-000000000000', true, 'x')$$,                  array['sa', 'sup']),
  ('admin_list_entitlements',        'select public.admin_list_entitlements()',                                                                     array['fin', 'sa', 'sup']),
  ('admin_get_entitlement',          $$select public.admin_get_entitlement('00000000-0000-0000-0000-000000000000')$$,                              array['fin', 'sa', 'sup']),
  ('admin_list_waitlist',            'select public.admin_list_waitlist()',                                                                         array['sa', 'sup']),
  ('admin_list_content',             $$select public.admin_list_content('daily_question')$$,                                                       array['ed', 'sa']),
  ('admin_upsert_daily_question',    $$select public.admin_upsert_daily_question('00000000-0000-0000-0000-000000000000', 'question', 'What made you smile today?', 'us')$$, array['ed', 'sa']),
  ('admin_set_active_daily_question', $$select public.admin_set_active_daily_question('00000000-0000-0000-0000-000000000000', false)$$,            array['ed', 'sa']),
  ('admin_upsert_date_idea',         $$select public.admin_upsert_date_idea('00000000-0000-0000-0000-000000000000', 'Picnic', 'Bring snacks.', 'outdoors')$$, array['ed', 'sa']),
  ('admin_set_active_date_idea',     $$select public.admin_set_active_date_idea('00000000-0000-0000-0000-000000000000', false)$$,                   array['ed', 'sa']),
  ('admin_list_admins',              'select public.admin_list_admins()',                                                                           array['sa']),
  ('admin_grant_role',               $$select public.admin_grant_role('00000000-0000-0000-0000-000000000000', 'support')$$,                        array['sa']),
  ('admin_revoke_role',              $$select public.admin_revoke_role('00000000-0000-0000-0000-000000000000')$$,                                  array['sa']),
  ('admin_list_audit',               'select public.admin_list_audit()',                                                                            array['sa']);

select is(pg_temp.allowed((select sql from rpcs where name = 'admin_me')), (select allowed from rpcs where name = 'admin_me'), 'admin_me: every admin role');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_overview')), (select allowed from rpcs where name = 'admin_overview'), 'admin_overview: every admin role');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_list_reports')), (select allowed from rpcs where name = 'admin_list_reports'), 'admin_list_reports: moderator, super_admin, and support to read');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_get_report')), (select allowed from rpcs where name = 'admin_get_report'), 'admin_get_report: moderator, super_admin, support');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_log_evidence_access')), (select allowed from rpcs where name = 'admin_log_evidence_access'), 'admin_log_evidence_access: moderator and super_admin only');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_resolve_report')), (select allowed from rpcs where name = 'admin_resolve_report'), 'admin_resolve_report: moderator and super_admin only (support is read-only)');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_find_user')), (select allowed from rpcs where name = 'admin_find_user'), 'admin_find_user: support and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_set_user_disabled')), (select allowed from rpcs where name = 'admin_set_user_disabled'), 'admin_set_user_disabled: support and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_list_entitlements')), (select allowed from rpcs where name = 'admin_list_entitlements'), 'admin_list_entitlements: finance_readonly, support, super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_get_entitlement')), (select allowed from rpcs where name = 'admin_get_entitlement'), 'admin_get_entitlement: finance_readonly, support, super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_list_waitlist')), (select allowed from rpcs where name = 'admin_list_waitlist'), 'admin_list_waitlist: support and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_list_content')), (select allowed from rpcs where name = 'admin_list_content'), 'admin_list_content: content_editor and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_upsert_daily_question')), (select allowed from rpcs where name = 'admin_upsert_daily_question'), 'admin_upsert_daily_question: content_editor and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_set_active_daily_question')), (select allowed from rpcs where name = 'admin_set_active_daily_question'), 'admin_set_active_daily_question: content_editor and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_upsert_date_idea')), (select allowed from rpcs where name = 'admin_upsert_date_idea'), 'admin_upsert_date_idea: content_editor and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_set_active_date_idea')), (select allowed from rpcs where name = 'admin_set_active_date_idea'), 'admin_set_active_date_idea: content_editor and super_admin');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_list_admins')), (select allowed from rpcs where name = 'admin_list_admins'), 'admin_list_admins: super_admin only');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_grant_role')), (select allowed from rpcs where name = 'admin_grant_role'), 'admin_grant_role: super_admin only');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_revoke_role')), (select allowed from rpcs where name = 'admin_revoke_role'), 'admin_revoke_role: super_admin only');
select is(pg_temp.allowed((select sql from rpcs where name = 'admin_list_audit')), (select allowed from rpcs where name = 'admin_list_audit'), 'admin_list_audit: super_admin only');

-- Everyone else ---------------------------------------------------------------------------------------------------------------------------------------
select is((select count(*)::int from rpcs r, unnest(array['sa', 'sup', 'mod', 'ed', 'fin']) w where pg_temp.run(w, 'aal1', r.sql) is distinct from 'mfa_required'), 0,
  'an admin whose token is aal1 (password only) is refused by every function, whatever their role');
select is((select count(*)::int from rpcs r where pg_temp.run('x', 'aal2', r.sql) is distinct from 'not_authorized'), 0,
  'a signed-in person who is not an admin is refused by every function (even with a second factor)');
select is((select count(*)::int from rpcs r where pg_temp.run('x', 'aal1', r.sql) is distinct from 'mfa_required'), 0,
  'a non-admin at aal1 gets the same answer as an admin at aal1, so the answer does not say who is an admin');
select is((select count(*)::int from rpcs r where tests.try_as(tests.uid('sa'), r.sql) is distinct from 'mfa_required'), 0,
  'a token with no aal claim at all counts as not having done MFA');
create function pg_temp.run_anon(p_sql text) returns text language plpgsql as $$
begin
  perform tests.as_anon();
  begin execute p_sql; exception when others then perform tests.reset(); return sqlerrm; end;
  perform tests.reset();
  return 'ok';
end $$;
create function pg_temp.run_service(p_sql text) returns text language plpgsql as $$
begin
  perform tests.as_service();
  begin execute p_sql; exception when others then perform tests.reset(); return sqlerrm; end;
  perform tests.reset();
  return 'ok';
end $$;
grant execute on function pg_temp.run_anon(text), pg_temp.run_service(text) to public;
select is((select count(*)::int from rpcs r where pg_temp.run_anon(r.sql) not like 'permission denied for function%'), 0, 'an anonymous visitor cannot execute any admin function');
select is((select count(*)::int from rpcs r where pg_temp.run_service(r.sql) not like 'permission denied for function%'), 0, 'the server key cannot execute any admin function either (the admin app calls them as the admin)');
select is_empty($$select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
  and (not p.prosecdef or not has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute'))$$,
  'every admin function is security definer, executable by signed-in users and by nobody else');
select is_empty($$select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=""')$$, 'every admin function pins an empty search_path');
select is(pg_temp.run('x', 'aal2', 'select private.admin_actor(array[''super_admin''])'), 'permission denied for schema private', 'the admin helpers in private are unreachable from the API');

-- A revoked admin is refused ----------------------------------------------------------------------------------------------------------------------------
insert into public.admin_users (user_id, role, disabled_at) values (tests.uid('sa2'), 'super_admin', now());
select is(pg_temp.run('sa2', 'aal2', 'select public.admin_me()'), 'not_authorized', 'an admin whose access was revoked (disabled_at set) is refused');
delete from public.admin_users where user_id = tests.uid('sa2');

-- No access to anything private ---------------------------------------------------------------------------------------------------------------------
create function pg_temp.seen(p_who text, p_table text) returns bigint language plpgsql as $$
declare v bigint;
begin
  perform tests.as_aal(tests.uid(p_who), 'aal2');
  begin
    execute format('select count(*) from public.%I', p_table) into v;
  exception when insufficient_privilege then v := 0;
  end;
  perform tests.reset();
  return v;
end $$;
grant execute on function pg_temp.seen(text, text) to public;
select is((select coalesce(sum(pg_temp.seen(w, t)), 0)::int from unnest(array['sa', 'sup', 'mod', 'ed', 'fin']) w,
            unnest(array['messages', 'message_attachments', 'diary_entries', 'diary_media', 'letters', 'letter_media', 'memories', 'memory_media', 'mood_entries', 'conversations',
                         'calendar_events', 'surprises', 'bucket_list_items', 'relationships', 'relationship_members', 'relationship_prompts', 'question_responses', 'user_reports',
                         'push_outbox', 'waitlist_signups', 'admin_users', 'admin_audit_logs', 'places', 'location_shares', 'invitations']) t), 0,
  'every admin role reads zero rows of a couple''s data, of reports, the waitlist and the admin tables through the API (no grant, or RLS shows nothing)');
select is((select count(*)::int from unnest(array['sa', 'mod']) w where pg_temp.seen(w, 'subscriptions') + pg_temp.seen(w, 'profile_private') + pg_temp.seen(w, 'devices') > 3), 0,
  'admins see no more of the subscription, profile and device tables than an ordinary person sees of their own rows');
select is(pg_temp.run('sa', 'aal2', 'select * from public.admin_users'), 'permission denied for table admin_users', 'admin_users cannot be read directly, even by a super_admin');
select is(pg_temp.run('sa', 'aal2', $$update public.user_reports set status = 'dismissed'$$), 'permission denied for table user_reports', 'a moderator-grade admin cannot touch user_reports directly either');
select is(pg_temp.run('sa', 'aal2', $$insert into public.admin_users (user_id, role) values (gen_random_uuid(), 'super_admin')$$), 'permission denied for table admin_users', 'nobody can grant themselves a role by writing the table');

-- The tests above only mean something if the data is really there: the canary text is in the tables.
select is((select count(*)::int from public.messages where body = 'CANARY-MESSAGE') + (select count(*)::int from public.diary_entries where body = 'CANARY-DIARY')
        + (select count(*)::int from public.letters where body = 'CANARY-LETTER') + (select count(*)::int from public.memories where title = 'CANARY-MEMORY'), 4, 'the private canary rows exist');
create temp table everything (n serial, r jsonb);
grant all on everything to public;
insert into everything (r) select pg_temp.j('sa', 'select public.admin_overview()');
insert into everything (r) select pg_temp.j('sa', 'select public.admin_list_reports(''open'')');
insert into everything (r) select pg_temp.j('sa', format('select public.admin_get_report(%L)', md5('r' || g)::uuid)) from generate_series(1, 3) g;
insert into everything (r) select pg_temp.j('mod', format('select public.admin_log_evidence_access(%L)', md5('r2')::uuid));
insert into everything (r) select pg_temp.j('sa', format('select public.admin_find_user(%L)', tests.uid(n) )) from unnest(array['a1', 'a2', 'b1', 's']) n;
insert into everything (r) select pg_temp.j('sa', format('select public.admin_get_entitlement(%L)', tests.uid(n))) from unnest(array['a1', 'a2', 's']) n;
insert into everything (r) select pg_temp.j('sa', 'select public.admin_list_entitlements()');
insert into everything (r) select pg_temp.j('sa', 'select public.admin_list_waitlist()');
insert into everything (r) select pg_temp.j('sa', 'select public.admin_list_admins()');
insert into everything (r) select pg_temp.j('sa', 'select public.admin_list_audit(100)');
insert into everything (r) select pg_temp.j('sa', $$select public.admin_list_content('daily_question', 100)$$);
insert into everything (r) select pg_temp.j('sa', $$select public.admin_list_content('date_idea', 100)$$);
select is((select count(*)::int from everything where r::text like '%CANARY%'), 0, 'no admin function returns a message, diary entry, letter or memory (canary text never appears in any result)');
select is((select count(*)::int from everything where r::text ~* '"first_name"|"nickname|partner_name'), 0, 'nor a name or a nickname');

-- Overview ------------------------------------------------------------------------------------------------------------------------------------------------
select is(pg_temp.keys(pg_temp.j('fin', 'select public.admin_overview()')),
  array['active_spaces', 'disabled_users', 'failed_push', 'generated_at', 'open_reports', 'pending_deletions', 'plus_subscriptions', 'reports_in_review', 'signups_30d', 'signups_7d', 'users_total', 'waitlist'],
  'the overview is a fixed set of counts');
select is((pg_temp.j('mod', 'select public.admin_overview()') ->> 'open_reports')::int, 3, 'the overview counts open reports');
select is((pg_temp.j('mod', 'select public.admin_overview()') ->> 'active_spaces')::int, 2, 'and active spaces');
select is((pg_temp.j('mod', 'select public.admin_overview()') ->> 'failed_push')::int, 1, 'and pushes that ran out of attempts');
select is((pg_temp.j('mod', 'select public.admin_overview()') ->> 'plus_subscriptions')::int, 1, 'and live subscriptions');
select is((pg_temp.j('mod', 'select public.admin_overview()') ->> 'signups_7d')::int, (select count(*)::int from public.profiles where created_at > now() - interval '7 days'), 'and recent signups');

-- Reports -------------------------------------------------------------------------------------------------------------------------------------------------
create temp table page1 as select pg_temp.j('mod', 'select public.admin_list_reports(null, 2)') as r;
create temp table page2 as select pg_temp.j('mod', format('select public.admin_list_reports(null, 2, %L)', (select r ->> 'next_cursor' from page1))) as r;
grant all on page1, page2 to public;
select is(jsonb_array_length((select r -> 'items' from page1)), 2, 'the queue comes in pages: two on the first');
select is((select r -> 'items' -> 0 ->> 'id' from page1), md5('r3')::uuid::text, 'newest first');
select is(jsonb_array_length((select r -> 'items' from page2)) || ',' || coalesce((select r ->> 'next_cursor' from page2), 'end'), '1,end', 'the second page has the rest and no further cursor');
select is(pg_temp.keys((select r -> 'items' -> 0 from page1)), array['created_at', 'has_media', 'id', 'reason', 'resolved_at', 'status', 'target_kind'], 'the list shows no evidence, note, or names');
select is((pg_temp.j('sup', 'select public.admin_list_reports(''resolved'')') -> 'items'), '[]'::jsonb, 'filtering by status works (nothing resolved yet)');
select is(pg_temp.run('mod', 'aal2', $$select public.admin_list_reports('closed')$$), 'invalid_status', 'an unknown status is refused');
select is(pg_temp.run('mod', 'aal2', $$select public.admin_list_reports(null, 2, '00000000-0000-0000-0000-000000000000')$$), 'invalid_cursor', 'and an unknown cursor');

select is((pg_temp.j('mod', format('select public.admin_get_report(%L)', md5('r1')::uuid)) -> 'evidence' ->> 'text'), 'you are rubbish', 'a report shows the evidence the reporter chose');
select is(pg_temp.keys(pg_temp.j('mod', format('select public.admin_get_report(%L)', md5('r1')::uuid))),
  array['created_at', 'evidence', 'id', 'note', 'reason', 'reported_user_id', 'reporter_id', 'resolution_note', 'resolved_at', 'resolved_by', 'status', 'target_id', 'target_kind'],
  'and the report''s own fields; no space id, so no route into the space');
select is(pg_temp.audits('report.view'), 5::bigint, 'opening a report is audited, once per opening (three in the canary sweep, two above)');
select is((pg_temp.j('mod', format('select public.admin_get_report(%L)', md5('r2')::uuid)) -> 'evidence' -> 'media' -> 0) ?& array['bucket', 'path', 'kind'], true, 'media is a reference: bucket, path and kind');

-- Evidence access: the audit row comes first, and only for files in the report.
create temp table ev as select pg_temp.audits('report.evidence_access') as n;
grant all on ev to public;
select is(pg_temp.run('mod', 'aal2', format('select public.admin_log_evidence_access(%L, %L)', md5('r2')::uuid, 'other/path.jpg')), 'not_found', 'evidence access for a file that is not in the report is refused');
select is(pg_temp.run('mod', 'aal2', format('select public.admin_log_evidence_access(%L)', md5('r1')::uuid)), 'not_found', 'and for a report with no media');
select is(pg_temp.audits('report.evidence_access') - (select n from ev), 0::bigint, 'refusals write no audit row');
select is(jsonb_array_length(pg_temp.j('mod', format('select public.admin_log_evidence_access(%L)', md5('r2')::uuid)) -> 'media'), 1, 'access returns the references that may be signed');
select is((select after_meta -> 'paths' ->> 0 from public.admin_audit_logs where action = 'report.evidence_access' order by id desc limit 1) like '%/p.jpg', true, 'the audit row names the file');
select is(pg_temp.audits('report.evidence_access') - (select n from ev), 1::bigint, 'and one row for the successful call');

-- Resolving
select is(pg_temp.run('mod', 'aal2', format('select public.admin_resolve_report(%L, %L)', md5('r1')::uuid, 'resolved')), 'note_required', 'closing a report needs a note');
select is(pg_temp.run('mod', 'aal2', format('select public.admin_resolve_report(%L, %L, %L)', md5('r1')::uuid, 'open', 'x')), 'invalid_status', 'a report cannot be moved back to open');
select is(pg_temp.run('mod', 'aal2', format('select public.admin_resolve_report(%L, %L, %L)', md5('r1')::uuid, 'resolved', repeat('x', 1001))), 'invalid_note', 'a note has a length limit');
select is((pg_temp.j('mod', format('select public.admin_resolve_report(%L, %L)', md5('r1')::uuid, 'in_review')) ->> 'status'), 'in_review', 'a moderator can take a report into review');
select is((select resolved_at is null and resolved_by is null from public.user_reports where id = md5('r1')::uuid), true, 'which closes nothing');
select is((pg_temp.j('mod', format('select public.admin_resolve_report(%L, %L, %L)', md5('r1')::uuid, 'resolved', 'Warned; no further action.')) ->> 'status'), 'resolved', 'and resolve it with a note');
select is((select status || ',' || (resolved_by = tests.uid('mod'))::text || ',' || (resolved_at is not null)::text || ',' || resolution_note from public.user_reports where id = md5('r1')::uuid),
  'resolved,true,true,Warned; no further action.', 'recording who, when and why');
select is(pg_temp.run('mod', 'aal2', format('select public.admin_resolve_report(%L, %L, %L)', md5('r1')::uuid, 'dismissed', 'again')), 'already_closed', 'a closed report is not reopened or changed');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_resolve_report(%L, %L, %L)', md5('r3')::uuid, 'dismissed', 'x')), 'not_authorized', 'support cannot resolve');
select is((select before_meta ->> 'status' || '>' || (after_meta ->> 'status') || ' ' || actor_id::text || ' ' || target_id::text from public.admin_audit_logs where action = 'report.resolved'),
  'in_review>resolved ' || tests.uid('mod') || ' ' || md5('r1')::uuid, 'the audit row says who changed what from what to what');
select is((select count(*)::int from public.admin_audit_logs where action = 'report.resolved' and after_meta ? 'has_note' and not after_meta ? 'note'), 1, 'and keeps the note itself out of the log');

-- The same transaction -------------------------------------------------------------------------------------------------------------------------------------
create function pg_temp.resolve_then_fail() returns void language plpgsql as $$
begin
  perform tests.as_aal(tests.uid('mod'), 'aal2');
  perform public.admin_resolve_report(md5('r2')::uuid, 'dismissed', 'will be rolled back');
  raise exception 'boom';
exception when others then
  perform tests.reset();
end $$;
create temp table before_roll as select pg_temp.audits('report.dismissed') as n, (select status from public.user_reports where id = md5('r2')::uuid) as s;
grant all on before_roll to public;
select pg_temp.resolve_then_fail();
select is((select status from public.user_reports where id = md5('r2')::uuid) || ',' || (pg_temp.audits('report.dismissed') - (select n from before_roll)), (select s from before_roll) || ',0',
  'if the action rolls back, its audit row rolls back with it');
select is(pg_temp.run('mod', 'aal2', format('select public.admin_resolve_report(%L, %L, %L)', md5('r2')::uuid, 'dismissed', 'Not a violation.')), 'ok', 'and when it commits, so does the row');
select is(pg_temp.audits('report.dismissed') - (select n from before_roll), 1::bigint, 'exactly one row for it');

-- Users: metadata only ------------------------------------------------------------------------------------------------------------------------------------
create temp table fu as select pg_temp.j('sup', format('select public.admin_find_user(%L)', tests.uid('a1'))) as r;
grant all on fu to public;
select is(pg_temp.keys((select r from fu)),
  array['created_at', 'deletion_requested_at', 'deletion_scheduled_for', 'device_count', 'device_platforms', 'disabled', 'email', 'email_confirmed', 'id', 'is_admin', 'last_device_seen_at', 'last_sign_in_at',
        'onboarded', 'plan', 'space_created_at', 'space_members', 'space_status'],
  'a user lookup returns a fixed set of account facts: no name, no partner, no content');
select is((select r ->> 'email' from fu), 'a1@example.test', 'it finds a person by exact email');
select is(pg_temp.j('sup', format('select public.admin_find_user(%L)', upper(tests.uid('a1')::text))) ->> 'id', tests.uid('a1')::text, 'or by id');
select is((select (r ->> 'onboarded') || ',' || (r ->> 'space_status') || ',' || (r ->> 'space_members') || ',' || (r ->> 'device_count') || ',' || (r -> 'plan' ->> 'plan') || ',' || (r ->> 'disabled')
             || ',' || (r ->> 'is_admin') from fu), 'true,active,2,1,plus,false,false', 'onboarding, space, members, devices, plan and disabled flag');
select is(pg_temp.j('sup', format('select public.admin_find_user(%L)', tests.uid('a2'))) -> 'plan' ->> 'source', 'partner', 'a partner covered by the other''s Plus shows as covered, without naming anyone');
select is(pg_temp.j('sup', format('select public.admin_find_user(%L)', tests.uid('n'))) ->> 'onboarded', 'false', 'a person who has not finished onboarding says so');
select is(pg_temp.j('sup', format('select public.admin_find_user(%L)', tests.uid('s'))) ->> 'space_status', 'none', 'a person in no space has none');
select is(pg_temp.j('sup', format('select public.admin_find_user(%L)', tests.uid('mod'))) ->> 'is_admin', 'true', 'an admin account is marked as one');
select is(pg_temp.run('sup', 'aal2', $$select public.admin_find_user('a')$$), 'not_found', 'no searching by part of an email, so no browsing');
select is(pg_temp.run('sup', 'aal2', $$select public.admin_find_user('')$$), 'not_found', 'and an empty query finds nothing');
select is(pg_temp.audits('user.lookup') > 0 and (select count(*) from public.admin_audit_logs where action = 'user.lookup' and actor_id = tests.uid('sup') and target_kind = 'user') >= 3, true, 'lookups are audited');

-- Disabling -------------------------------------------------------------------------------------------------------------------------------------------------
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true)', tests.uid('a2'))), 'reason_required', 'disabling needs a reason');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('sup'), 'oops')), 'cannot_disable_self', 'nobody can disable themselves');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('mod'), 'x')), 'not_authorized', 'support cannot disable another admin');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('a2'), repeat('x', 501))), 'invalid_reason', 'the reason has a length limit');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('a2'), 'Repeated abuse reports.')), 'ok', 'support can disable an account');
select is((select (banned_until > now() + interval '50 years')::text from auth.users where id = tests.uid('a2')), 'true', 'which bans it in Auth (sign-in and token refresh refused)');
select is((select count(*)::int from auth.sessions where user_id = tests.uid('a2')), 0, 'removes its sessions');
select is((select count(*)::int from public.devices where user_id = tests.uid('a2') and disabled_at is null), 0, 'and switches off its push devices');
select is((select count(*)::int from public.devices where user_id = tests.uid('a1') and disabled_at is null), 1, 'leaving other people''s devices alone');
select is((select count(*)::int from public.profiles where id = tests.uid('a2')) + (select count(*)::int from public.relationship_members where user_id = tests.uid('a2') and left_at is null), 2, 'their data and their place in the space are untouched');
select is(pg_temp.j('sup', format('select public.admin_find_user(%L)', tests.uid('a2'))) ->> 'disabled', 'true', 'the lookup now shows the account as disabled');
select is((select before_meta ->> 'disabled' || '>' || (after_meta ->> 'disabled') || ' ' || (after_meta ->> 'reason') from public.admin_audit_logs where action = 'user.disable' and target_id = tests.uid('a2')),
  'false>true Repeated abuse reports.', 'with an audit row holding the reason');
select is((select count(*)::int from public.admin_audit_logs where action = 'user.disable' and actor_id = tests.uid('sup') and target_kind = 'user'), 1, 'and exactly one');
select is(tests.count_as(tests.uid('a2'), format('select 1 from public.profiles where id = %L', tests.uid('a2'))), 1::bigint,
  'documented limit: a token issued before the ban still passes row level security until it expires (one hour by default); only Auth can refuse it earlier');
select is((pg_temp.j('sa', format('select public.admin_set_user_disabled(%L, false)', tests.uid('a2'))) ->> 'disabled'), 'false', 'a super_admin can re-enable (no reason needed)');
select is((select banned_until is null from auth.users where id = tests.uid('a2')), true, 'which lifts the ban');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('mod'), 'compromised laptop')), 'ok', 'a super_admin can disable an admin');
select is(pg_temp.run('mod', 'aal2', 'select public.admin_me()'), 'not_authorized', 'who is then refused by every admin function until re-enabled');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_set_user_disabled(%L, false)', tests.uid('mod'))), 'ok', 'restored');
select is(pg_temp.j('mod', 'select public.admin_me()') ->> 'role', 'moderator', 'and working again');

-- Subscriptions ---------------------------------------------------------------------------------------------------------------------------------------------
select is(jsonb_array_length(pg_temp.j('fin', $$select public.admin_list_entitlements('live')$$) -> 'items'), 1, 'finance sees the live subscriptions');
select is(jsonb_array_length(pg_temp.j('fin', $$select public.admin_list_entitlements('ended')$$) -> 'items'), 2, 'and the ended ones');
select is(jsonb_array_length(pg_temp.j('fin', $$select public.admin_list_entitlements('refunded')$$) -> 'items'), 1, 'or one status');
select is(jsonb_array_length(pg_temp.j('fin', 'select public.admin_list_entitlements(null, 2)') -> 'items') || ',' || (pg_temp.j('fin', 'select public.admin_list_entitlements(null, 2)') ->> 'next_cursor' is not null)::text, '2,true', 'with paging');
select is(pg_temp.keys(pg_temp.j('fin', 'select public.admin_list_entitlements()') -> 'items' -> 0),
  array['cancelled_at', 'current_period_end', 'entitlement', 'environment', 'id', 'last_event_at', 'last_event_type', 'live', 'product_id', 'status', 'store', 'updated_at', 'user_id'],
  'each row is store metadata: no email, no name, no event id');
select is(pg_temp.run('fin', 'aal2', $$select public.admin_list_entitlements('gold')$$), 'invalid_filter', 'an unknown filter is refused');
select is(pg_temp.j('fin', format('select public.admin_get_entitlement(%L)', tests.uid('a1'))) -> 'subscription' ->> 'status', 'active', 'one person''s subscription record');
select is(pg_temp.j('fin', format('select public.admin_get_entitlement(%L)', tests.uid('a2'))) -> 'effective' ->> 'source', 'partner', 'and the plan they effectively have');
select is(pg_temp.j('fin', format('select public.admin_get_entitlement(%L)', tests.uid('b2'))) -> 'effective' ->> 'plan', 'free', 'free when nothing covers them');
select is(pg_temp.run('fin', 'aal2', $$select public.admin_get_entitlement('00000000-0000-0000-0000-000000000000')$$), 'not_found', 'and an unknown person is not found');

-- Waitlist --------------------------------------------------------------------------------------------------------------------------------------------------
create temp table wl_before as select pg_temp.audits('waitlist.list') as n;
create temp table wl1 as select pg_temp.j('sup', 'select public.admin_list_waitlist(2)') as r;
create temp table wl2 as select pg_temp.j('sup', format('select public.admin_list_waitlist(2, %L)', (select r ->> 'next_cursor' from wl1))) as r;
grant all on wl_before, wl1, wl2 to public;
select is((select (r ->> 'total')::int from wl1), (select count(*)::int from public.waitlist_signups), 'the waitlist page carries the total');
select is((select r -> 'items' -> 0 ->> 'email' from wl1) || ',' || jsonb_array_length((select r -> 'items' from wl1)), 'w1@example.test,2', 'oldest first, in pages');
select is((select r -> 'items' -> 0 ->> 'email' from wl2) || ',' || coalesce((select r ->> 'next_cursor' from wl2), 'end'), 'w3@example.test,end', 'to the end');
select is(pg_temp.audits('waitlist.list') - (select n from wl_before), 1::bigint, 'opening the list is audited once, not once per page');

-- Content ---------------------------------------------------------------------------------------------------------------------------------------------------
create temp table dq as select (pg_temp.j('ed', $$select public.admin_upsert_daily_question(null, 'question', 'What is a small thing I do that you love?', 'little things', 'free')$$) ->> 'id')::uuid as id;
create temp table di as select (pg_temp.j('ed', $$select public.admin_upsert_date_idea(null, 'Sunset picnic', 'Bring snacks and watch the sky change.', 'outdoors', 'free', false)$$) ->> 'id')::uuid as id;
grant all on dq, di to public;
select is((select category || ',' || active::text from public.daily_questions where id = (select id from dq)), 'little things,true', 'a content editor adds a daily question');
select is((select title || ',' || active::text from public.date_ideas where id = (select id from di)), 'Sunset picnic,true', 'and a date idea');
select is((select after_meta ->> 'body' from public.admin_audit_logs where action = 'daily_question.create' and target_id = (select id from dq)), 'What is a small thing I do that you love?', 'creation is audited with the curated text');
select is(pg_temp.run('ed', 'aal2', format($q$select public.admin_upsert_daily_question(%L, 'question', 'What is a small thing I do that you adore?', 'little things')$q$, (select id from dq))), 'ok', 'a question can be edited');
select is((select before_meta ->> 'body' || ' > ' || (after_meta ->> 'body') from public.admin_audit_logs where action = 'daily_question.update' and target_id = (select id from dq)),
  'What is a small thing I do that you love? > What is a small thing I do that you adore?', 'with before and after in the audit row');
select is(pg_temp.run('ed', 'aal2', $$select public.admin_upsert_daily_question(null, 'question', 'short', 'us')$$) like '%violates check constraint%', true, 'the table''s own rules still apply (body length)');
select is(pg_temp.run('ed', 'aal2', $$select public.admin_upsert_date_idea(null, 'Bad one', 'Fine text.', 'skydiving')$$) like '%violates check constraint%', true, 'and its categories');
select is((pg_temp.j('ed', format('select public.admin_set_active_daily_question(%L, false)', (select id from dq))) ->> 'active'), 'false', 'a question can be switched off');
select is((select active::text from public.daily_questions where id = (select id from dq)), 'false', 'which sets the flag');
select is((select before_meta ->> 'active' || '>' || (after_meta ->> 'active') from public.admin_audit_logs where action = 'daily_question.deactivate' and target_id = (select id from dq)), 'true>false', 'and is audited');
select is((pg_temp.j('ed', format('select public.admin_set_active_date_idea(%L, false)', (select id from di))) ->> 'active'), 'false', 'likewise a date idea');
select is(jsonb_array_length(pg_temp.j('ed', $$select public.admin_list_content('date_idea')$$) -> 'items') >= 1, true, 'the editor can list the content bank');
select is(pg_temp.run('ed', 'aal2', $$select public.admin_list_content('relationship_prompt')$$), 'invalid_kind', 'but only the curated banks: couples'' own question history is not content');
select is(pg_temp.run('ed', 'aal2', format('select public.admin_set_active_daily_question(%L, null)', (select id from dq))), 'invalid_input', 'a missing flag is refused');
select is((select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '^admin_.*(delete|remove)'), 0, 'there is no admin function that deletes content (couples'' history points at it)');
select is(pg_temp.run('fin', 'aal2', $$select public.admin_set_active_date_idea(gen_random_uuid(), true)$$), 'not_authorized', 'finance cannot touch content');

-- Admin management --------------------------------------------------------------------------------------------------------------------------------------------
select is(jsonb_array_length(pg_temp.j('sa', 'select public.admin_list_admins()')), 5, 'a super_admin lists the admins');
select is(pg_temp.keys(pg_temp.j('sa', 'select public.admin_list_admins()') -> 0), array['created_at', 'created_by', 'disabled_at', 'email', 'role', 'user_id'], 'with email and role');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('x'), 'janitor')), 'invalid_role', 'an unknown role is refused');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', gen_random_uuid(), 'support')), 'not_found', 'and an unknown person');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('x'), 'moderator')), 'ok', 'a super_admin grants a role');
select is((select role || ',' || (created_by = tests.uid('sa'))::text from public.admin_users where user_id = tests.uid('x')), 'moderator,true', 'recording who granted it');
select is((select after_meta ->> 'role' from public.admin_audit_logs where action = 'admin.grant' and target_id = tests.uid('x')), 'moderator', 'with an audit row');
select is(pg_temp.run('x', 'aal2', 'select public.admin_list_reports()'), 'ok', 'the new moderator can work reports');
select is(pg_temp.run('x', 'aal2', 'select public.admin_list_admins()'), 'not_authorized', 'but not manage admins');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('x'), 'support')), 'ok', 'a role can be changed');
select is((select before_meta ->> 'role' || '>' || (after_meta ->> 'role') from public.admin_audit_logs where action = 'admin.grant' and target_id = tests.uid('x') order by id desc limit 1), 'moderator>support', 'with before and after');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_revoke_role(%L)', tests.uid('x'))), 'ok', 'and revoked');
select is(pg_temp.run('x', 'aal2', 'select public.admin_me()'), 'not_authorized', 'which ends their access at once');
select is((select (disabled_at is not null)::text from public.admin_users where user_id = tests.uid('x')), 'true', 'while the row stays as history');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_revoke_role(%L)', tests.uid('x'))), 'not_found', 'revoking twice finds nothing to revoke');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('x'), 'finance_readonly')), 'ok', 'a revoked admin can be granted a role again');
select is(pg_temp.j('x', 'select public.admin_me()') ->> 'role', 'finance_readonly', 'and is back');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_revoke_role(%L)', tests.uid('sa'))), 'last_super_admin', 'the last super_admin cannot be revoked');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sa'), 'support')), 'last_super_admin', 'or demoted');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sa2'), 'super_admin')), 'ok', 'a second super_admin is added');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sa'), 'support')), 'ok', 'after which the first can step down');
select is(pg_temp.run('sa2', 'aal2', format('select public.admin_revoke_role(%L)', tests.uid('sa2'))), 'last_super_admin', 'and the remaining one is protected in turn');
select is(pg_temp.run('sa2', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sa'), 'super_admin')), 'ok', 'a super_admin can restore the other');

-- The audit log --------------------------------------------------------------------------------------------------------------------------------------------
select is(pg_temp.run('sa2', 'aal2', 'select public.admin_list_audit(5)'), 'ok', 'a super_admin reads the log');
select is(jsonb_array_length(pg_temp.j('sa2', 'select public.admin_list_audit(5)') -> 'items'), 5, 'in pages');
select is(jsonb_array_length(pg_temp.j('sa2', format('select public.admin_list_audit(100, null, %L)', tests.uid('mod'))) -> 'items') = (select count(*)::int from public.admin_audit_logs where actor_id = tests.uid('mod')), true, 'filtered by who did it');
select is((select count(*)::int from public.admin_audit_logs where actor_id is null or action is null or target_kind is null), 0, 'every row says who did what to what kind of thing');
select is(pg_temp.run('sa', 'aal2', $$insert into public.admin_audit_logs (actor_id, action, target_kind) values (gen_random_uuid(), 'fake.entry', 'user')$$), 'permission denied for table admin_audit_logs', 'an admin cannot write an audit row by hand');
select is(pg_temp.run('sa', 'aal2', 'select * from public.admin_audit_logs'), 'permission denied for table admin_audit_logs', 'or read the table around the function');
select is(pg_temp.run_service('update public.admin_audit_logs set action = ''x'''), 'permission denied for table admin_audit_logs', 'the server key cannot update the log');
select is(pg_temp.run_service('delete from public.admin_audit_logs'), 'permission denied for table admin_audit_logs', 'or delete from it');
select is(pg_temp.run_service('insert into public.admin_audit_logs (actor_id, action, target_kind) values (gen_random_uuid(), ''fake.entry'', ''user'')'), 'permission denied for table admin_audit_logs', 'or add to it');
-- Even the table's owner (the superuser running this file) is stopped by the trigger.
select throws_ok($$update public.admin_audit_logs set action = 'tampered'$$, '42501', 'audit_log_is_append_only', 'the trigger refuses an update, even from the owner');
select throws_ok($$delete from public.admin_audit_logs$$, '42501', 'audit_log_is_append_only', 'a delete');
select throws_ok($$truncate public.admin_audit_logs$$, '42501', 'audit_log_is_append_only', 'and a truncate');
select is((select count(*)::int from public.admin_audit_logs where action = 'tampered'), 0, 'nothing was changed');

-- Hardening -------------------------------------------------------------------------------------------------------------------------------------------
-- Every admin function in public is in the matrix above, so a new one cannot ship without its allow/deny row.
select is_empty($$select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' and p.proname not in (select name from rpcs)$$,
  'every admin function in public has a row in the role matrix');
select is((select count(*)::int from rpcs), 20, 'and the matrix covers all twenty');
select is_empty($$select 1 where has_table_privilege('service_role', 'public.admin_audit_logs', 'insert,update,delete,truncate') or has_table_privilege('service_role', 'public.admin_users', 'insert,update,delete,truncate')
  or not has_table_privilege('service_role', 'public.admin_audit_logs', 'select')$$, 'the server key can only read the admin tables, and the audit log in particular is read-only to it');
select is_empty($$select tablename from pg_publication_tables where tablename in ('admin_users', 'admin_audit_logs')$$, 'the admin tables are not in any realtime publication');
select is_empty($$select polname from pg_policy where pg_get_expr(polqual, polrelid) ilike '%admin%' or pg_get_expr(polwithcheck, polrelid) ilike '%admin%'$$,
  'no row level security policy anywhere mentions an admin: a role gives no extra reading right on any table');
select is((select count(*)::int from pg_trigger where tgrelid = 'public.admin_audit_logs'::regclass and tgname like 'admin_audit_logs_no_%' and tgenabled = 'A'), 2, 'both append-only triggers are ENABLE ALWAYS');
select throws_ok($$select tests.sudo($q$update public.admin_audit_logs set action = 'tampered'$q$)$$, '42501', 'audit_log_is_append_only', 'so switching triggers off for the session (replica mode) does not unlock the log');
select throws_ok($$select tests.sudo($q$delete from public.admin_audit_logs$q$)$$, '42501', 'audit_log_is_append_only', 'for a delete either');
-- If a grant were ever added by mistake, the trigger still holds for the server key.
grant update, delete, truncate on public.admin_audit_logs to service_role;
select is(pg_temp.run_service('update public.admin_audit_logs set action = ''x'''), 'audit_log_is_append_only', 'even with a mistaken UPDATE grant the server key is stopped by the trigger');
select is(pg_temp.run_service('delete from public.admin_audit_logs'), 'audit_log_is_append_only', 'and a DELETE grant');
select is(pg_temp.run_service('truncate public.admin_audit_logs'), 'audit_log_is_append_only', 'and a TRUNCATE grant');
revoke update, delete, truncate on public.admin_audit_logs from service_role;

-- Paging bounds ---------------------------------------------------------------------------------------------------------------------------------------
select is(private.admin_limit(0) || ',' || private.admin_limit(-5) || ',' || private.admin_limit(1000) || ',' || private.admin_limit(null) || ',' || private.admin_limit(7), '1,1,100,50,7', 'a page is 1 to 100 rows, 50 by default');
select is(jsonb_array_length(pg_temp.j('mod', 'select public.admin_list_reports(null, 0)') -> 'items'), 1, 'a page size of zero gives one row, not all of them');
select is(jsonb_array_length(pg_temp.j('mod', 'select public.admin_list_reports(null, -3)') -> 'items'), 1, 'and a negative one the same');
select is(jsonb_array_length(pg_temp.j('mod', 'select public.admin_list_reports(null, 100000)') -> 'items') <= 100, true, 'a huge page size is capped at 100');
select is(pg_temp.run('fin', 'aal2', $$select public.admin_list_entitlements(null, 50, '00000000-0000-0000-0000-000000000000')$$), 'invalid_cursor', 'an unknown cursor is refused on the subscription list');
select is(pg_temp.run('sup', 'aal2', $$select public.admin_list_waitlist(50, '00000000-0000-0000-0000-000000000000')$$), 'invalid_cursor', 'on the waitlist');
select is(pg_temp.run('ed', 'aal2', $$select public.admin_list_content('date_idea', 50, '00000000-0000-0000-0000-000000000000')$$), 'invalid_cursor', 'and the content list');
select is(pg_temp.run('ed', 'aal2', $$select public.admin_list_content(null)$$), 'invalid_kind', 'a missing content kind is refused');
select is(pg_temp.run('sa', 'aal2', $$select public.admin_list_audit(50, 0)$$), 'ok', 'an audit cursor past the end is just an empty page');
select is(jsonb_array_length(pg_temp.j('sa', $$select public.admin_list_audit(100, null, null, 'user.disable')$$) -> 'items'), 2, 'the log filters by action (two accounts were disabled so far)');

-- Disabled accounts, more closely ------------------------------------------------------------------------------------------------------------------------
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', gen_random_uuid(), 'x')), 'not_found', 'disabling an unknown account finds nothing');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(null, true, %L)', 'x')), 'invalid_input', 'a missing account id is refused');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, null)', tests.uid('a2'))), 'invalid_input', 'and a missing flag');
create function pg_temp.disable_then_fail() returns void language plpgsql as $$
begin
  perform tests.as_aal(tests.uid('sup'), 'aal2');
  perform public.admin_set_user_disabled(tests.uid('a1'), true, 'will be rolled back');
  raise exception 'boom';
exception when others then
  perform tests.reset();
end $$;
create temp table dis_before as select pg_temp.audits('user.disable') as n;
grant all on dis_before to public;
select pg_temp.disable_then_fail();
select is((select (banned_until is null)::text from auth.users where id = tests.uid('a1')) || ',' || (select count(*)::int from public.devices where user_id = tests.uid('a1') and disabled_at is null) || ',' || (pg_temp.audits('user.disable') - (select n from dis_before)),
  'true,1,0', 'a rolled-back disable leaves no ban, keeps the devices, and writes no audit row');
select is((pg_temp.j('sup', 'select public.admin_overview()') ->> 'disabled_users')::int, 0, 'the overview counts disabled accounts (none now)');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('b2'), 'spam')), 'ok', 'a second account is disabled');
select is((pg_temp.j('sup', 'select public.admin_overview()') ->> 'disabled_users')::int, 1, 'and the count follows');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('b2'), 'again')), 'ok', 'disabling twice is harmless');
select is((select before_meta ->> 'disabled' from public.admin_audit_logs where action = 'user.disable' and target_id = tests.uid('b2') order by id desc limit 1), 'true', 'and the audit row records that it already was');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_set_user_disabled(%L, false)', tests.uid('b2'))), 'ok', 'it is lifted again');
select is((select count(*)::int from public.admin_audit_logs where action = 'user.enable' and target_id = tests.uid('b2')), 1, 'with its own audit row');
-- An expired ban does not lock an admin out; a live one does, whatever admin_users says.
update auth.users set banned_until = now() - interval '1 hour' where id = tests.uid('mod');
select is(pg_temp.run('mod', 'aal2', 'select public.admin_me()'), 'ok', 'a ban that has run out no longer blocks an admin');
update auth.users set banned_until = now() + interval '1 day' where id = tests.uid('mod');
select is(pg_temp.run('mod', 'aal2', 'select public.admin_me()'), 'not_authorized', 'a live ban blocks an admin even though their admin row is still enabled');
update auth.users set banned_until = null where id = tests.uid('mod');
-- The last-super_admin rule counts working super_admins only.
select is(pg_temp.run('sa', 'aal2', format('select public.admin_set_user_disabled(%L, true, %L)', tests.uid('sa2'), 'lost phone')), 'ok', 'a super_admin disables the other super_admin''s account');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_revoke_role(%L)', tests.uid('sa'))), 'last_super_admin', 'who no longer counts, so the remaining one is the last and cannot be revoked');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sa'), 'support')), 'last_super_admin', 'or demoted');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_set_user_disabled(%L, false)', tests.uid('sa2'))), 'ok', 'and the account is restored');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sa'), 'support')), 'ok', 'after which the first can step down again');
select is(pg_temp.run('sa2', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sa'), 'super_admin')), 'ok', 'and be restored');

-- Role changes rolled back with their audit row, and nobody can slip a role in through a bad argument.
create function pg_temp.grant_then_fail() returns void language plpgsql as $$
begin
  perform tests.as_aal(tests.uid('sa'), 'aal2');
  perform public.admin_grant_role(tests.uid('s'), 'support');
  raise exception 'boom';
exception when others then
  perform tests.reset();
end $$;
select pg_temp.grant_then_fail();
select is((select count(*)::int from public.admin_users where user_id = tests.uid('s')) + (select count(*)::int from public.admin_audit_logs where action = 'admin.grant' and target_id = tests.uid('s')), 0,
  'a rolled-back role grant leaves neither the role nor its audit row');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(null, %L)', 'support')), 'not_found', 'granting to nobody is refused');
select is(pg_temp.run('sa', 'aal2', format('select public.admin_grant_role(%L, null)', tests.uid('s'))), 'invalid_role', 'and granting no role');
select is(pg_temp.run('sup', 'aal2', format('select public.admin_grant_role(%L, %L)', tests.uid('sup'), 'super_admin')), 'not_authorized', 'an admin cannot promote themselves');
select is((select role from public.admin_users where user_id = tests.uid('sup')), 'support', 'and their role is unchanged');

select * from finish();
rollback;
