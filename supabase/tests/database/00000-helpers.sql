-- Test helpers, installed once and kept for the files that follow (run first because of its name).
-- Cast of the test world, used in every file:
--   A1, A2  a couple (space A)           B1, B2  another couple (space B)
--   S       a stranger: signed up, onboarded, in no space
--   U       a person who has not verified their email, and N one who has not finished onboarding

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;

-- A stable id per name, so a test can say tests.uid('a1') anywhere.
create or replace function tests.uid(p_name text) returns uuid language sql immutable as $$ select md5('klin-test:' || p_name)::uuid $$;

create or replace function tests.create_user(p_name text, p_verified boolean default true, p_onboarded boolean default true)
returns uuid language plpgsql as $$
declare v_id uuid := tests.uid(p_name);
begin
  insert into auth.users (id, email, email_confirmed_at, last_sign_in_at, raw_user_meta_data)
  values (v_id, p_name || '@example.test', case when p_verified then now() end, now(), jsonb_build_object('first_name', initcap(p_name)));
  if p_onboarded then
    update public.profile_private set date_of_birth = date '1994-03-10', onboarded_at = now() where user_id = v_id;
  end if;
  return v_id;
end $$;

-- Act as a signed-in person for the rest of the transaction, or as an anonymous visitor, or as the server.
create or replace function tests.as_user(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
end $$;
-- Act as a signed-in person whose token carries an authenticator assurance level ('aal1' = password only, 'aal2' = second factor done).
create or replace function tests.as_aal(p_id uuid, p_aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('request.jwt.claim.sub', p_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
end $$;
create or replace function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  execute 'set local role anon';
end $$;
create or replace function tests.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role service_role';
end $$;
create or replace function tests.reset() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.headers', '', true);
  execute 'reset role';
end $$;
create or replace function tests.set_ip(p_ip text) returns void language sql as $$
  select set_config('request.headers', json_build_object('cf-connecting-ip', p_ip)::text, true)
$$;

-- Run a statement as a person and say what happened: 'ok' or the error text. The statement runs in a sub-transaction,
-- so a failure inside it never aborts the test.
create or replace function tests.try_as(p_id uuid, p_sql text) returns text language plpgsql as $$
begin
  perform tests.as_user(p_id);
  begin
    execute p_sql;
  exception when others then
    perform tests.reset();
    return sqlerrm;
  end;
  perform tests.reset();
  return 'ok';
end $$;

-- How many rows a person can see through a query.
create or replace function tests.count_as(p_id uuid, p_sql text) returns bigint language plpgsql as $$
declare v bigint;
begin
  perform tests.as_user(p_id);
  execute 'select count(*) from (' || p_sql || ') q' into v;
  perform tests.reset();
  return v;
end $$;

-- Call an RPC that returns jsonb as a person.
create or replace function tests.call_as(p_id uuid, p_sql text) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform tests.as_user(p_id);
  execute p_sql into v;
  perform tests.reset();
  return v;
end $$;

-- Build two couples, a stranger, and the two unfinished accounts, using the real functions end to end.
create or replace function tests.create_world() returns void language plpgsql as $$
declare v_code text;
begin
  perform tests.create_user(n) from unnest(array['a1','a2','b1','b2','s']) n;
  perform tests.create_user('u', p_verified => false);
  perform tests.create_user('n', p_onboarded => false);

  v_code := (tests.call_as(tests.uid('a1'), 'select public.create_invitation()') ->> 'code');
  perform tests.call_as(tests.uid('a2'), format('select public.accept_invitation(%L)', v_code));
  v_code := (tests.call_as(tests.uid('b1'), 'select public.create_invitation()') ->> 'code');
  perform tests.call_as(tests.uid('b2'), format('select public.accept_invitation(%L)', v_code));
end $$;

create or replace function tests.space_of(p_name text) returns uuid language sql as $$
  select relationship_id from public.relationship_members where user_id = tests.uid(p_name) order by joined_at desc limit 1
$$;

-- Fixture surgery as the server: runs with triggers switched off, so a test can backdate a row or force a state that
-- no client could reach. Never used to bypass the thing under test.
create or replace function tests.sudo(p_sql text) returns void language plpgsql as $$
begin
  perform set_config('session_replication_role', 'replica', true);
  execute p_sql;
  perform set_config('session_replication_role', 'origin', true);
end $$;

grant execute on all functions in schema tests to anon, authenticated, service_role;

select plan(1);
select pass('helpers installed');
select * from finish();
