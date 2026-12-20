-- LOCAL TEST SHIM. Not a migration; never applied to a real Supabase project.
--
-- `supabase start` needs Docker. This file lets the migrations and the pgTAP suite run on a plain PostgreSQL 15+
-- server (CI without Docker, or a quick local check) by recreating the small part of Supabase that Klin touches:
-- the API roles, auth.users / auth.uid(), the storage and realtime tables the policies attach to, and the
-- default privileges Supabase gives new objects in `public` (which is why every migration revokes them explicitly).
-- The authoritative run is `supabase test db` against the real local stack; see supabase/tests/README.md.

do $$
begin
  if not exists (select from pg_roles where rolname = 'anon')          then create role anon nologin noinherit; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select from pg_roles where rolname = 'service_role')  then create role service_role nologin noinherit bypassrls; end if;
end $$;

create schema if not exists extensions;
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists realtime;

grant usage on schema public, extensions to anon, authenticated, service_role;
-- Supabase gives the API roles usage on schema auth so auth.uid() works inside functions; they get no table privileges, so
-- auth.users stays unreadable to clients (the table grants below are what keep it private).
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema storage, realtime to anon, authenticated, service_role;

-- Supabase's default privileges on objects created in public (the behaviour the migrations must not rely on).
alter default privileges for role current_user in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges for role current_user in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role current_user in schema public grant all on sequences to anon, authenticated, service_role;

create table auth.users (
  id                 uuid primary key default gen_random_uuid(),
  aud                text default 'authenticated',
  role               text default 'authenticated',
  email              text unique,
  email_confirmed_at timestamptz,
  last_sign_in_at    timestamptz,
  banned_until       timestamptz,
  raw_app_meta_data  jsonb not null default '{}',
  raw_user_meta_data jsonb not null default '{}',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Real Supabase Auth keeps one row per signed-in session (refresh tokens hang off it); the admin "disable account" function deletes them.
create table auth.sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')
  )::uuid
$$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'))::text
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pgtap with schema extensions;

-- Like Supabase, make `extensions` visible by default so pgTAP functions resolve in test files.
do $$ begin execute format('alter database %I set search_path = "$user", public, extensions', current_database()); end $$;

-- storage
create table storage.buckets (
  id                 text primary key,
  name               text not null unique,
  public             boolean default false,
  file_size_limit    bigint,
  allowed_mime_types text[],
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);
create table storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets(id),
  name       text,
  owner      uuid,
  owner_id   text,
  metadata   jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (bucket_id, name)
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;

create function storage.foldername(name text) returns text[] language plpgsql immutable as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end $$;
create function storage.filename(name text) returns text language plpgsql immutable as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[array_length(_parts, 1)];
end $$;
grant execute on function storage.foldername(text), storage.filename(text) to anon, authenticated, service_role;

-- realtime
create table realtime.messages (
  id          uuid primary key default gen_random_uuid(),
  topic       text not null,
  extension   text not null,
  payload     jsonb,
  event       text,
  private     boolean default false,
  inserted_at timestamptz not null default now()
);
alter table realtime.messages enable row level security;
grant select, insert on realtime.messages to anon, authenticated, service_role;
create function realtime.topic() returns text language sql stable as $$
  select nullif(current_setting('realtime.topic', true), '')::text
$$;
grant execute on function realtime.topic() to anon, authenticated, service_role;
create publication supabase_realtime;
