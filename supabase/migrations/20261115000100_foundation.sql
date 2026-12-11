-- 0001 foundation: extensions, enums, shared helpers, the private schema.
--
-- Conventions used by every migration after this one (docs/database/schema.md §1, docs/architecture/01-security-architecture.md §3):
--  * Every table in public has RLS enabled and at least one policy. No policy, no access.
--  * Supabase gives new tables and functions in public to anon/authenticated/service_role by default. Each migration
--    therefore revokes that and grants back exactly what is needed (tables: column-level where it matters).
--  * Every security definer function sets search_path = '' and is revoked from public and anon.
--  * Errors that the app needs to react to are raised as plain machine codes ('under_age', 'already_in_space'), so the
--    client can switch on error.message. Detail never includes another person's data.

create extension if not exists pgcrypto with schema extensions;

-- Internal tables and functions that clients must never reach. The API does not expose this schema and the
-- API roles have no usage on it; security definer functions in public call into it as their owner.
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;
grant usage on schema private to service_role;

create type public.relationship_status as enum ('pending', 'active', 'ended');
create type public.invitation_status   as enum ('pending', 'accepted', 'expired', 'revoked');
create type public.message_kind        as enum ('text', 'image', 'video', 'voice', 'system', 'appreciation');

-- Shared triggers ---------------------------------------------------------------------------------------------------

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Immutability guard: `execute function public.forbid_column_change('author_id', 'relationship_id')`.
-- A name prefixed with ~ ('~sender_id') may still be cleared to null, which is what `on delete set null` does when
-- the referenced account is purged, but can never be changed to a different value.
create function public.forbid_column_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  arg       text;
  col       text;
  clearable boolean;
  old_j     jsonb := to_jsonb(old);
  new_j     jsonb := to_jsonb(new);
begin
  foreach arg in array tg_argv loop
    clearable := left(arg, 1) = '~';
    col := case when clearable then substr(arg, 2) else arg end;
    if old_j -> col is distinct from new_j -> col and not (clearable and new_j -> col = 'null'::jsonb) then
      raise exception 'read_only_column' using errcode = '42501', detail = col;
    end if;
  end loop;
  return new;
end $$;

revoke all on function public.set_updated_at(), public.forbid_column_change() from public, anon, authenticated;

-- A uuid parse that returns null instead of raising. Policies parse storage paths and channel names with it,
-- so a malformed name is simply "not mine" rather than an error that reveals how the check works.
create function public.try_uuid(v text) returns uuid
language sql immutable parallel safe set search_path = '' as $$
  select case when v ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then v::uuid end
$$;
revoke all on function public.try_uuid(text) from public, anon;
grant execute on function public.try_uuid(text) to authenticated, service_role;

-- Rate limiting -----------------------------------------------------------------------------------------------------
-- A small fixed-window counter keyed by a string ('invite_user:<uuid>', 'invite_ip:<ip>'). Edge Functions use it
-- through the service role; SQL functions call it directly. Move to Redis if volume ever needs it.

create table private.rate_limits (
  key          text primary key,
  window_start timestamptz not null default now(),
  hits         integer     not null default 0
);

-- True while the caller is within the limit. A denied call still counts, so hammering never resets the window.
create function private.rate_limit_hit(p_key text, p_max integer, p_window interval) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_hits integer;
begin
  insert into private.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set window_start = case when r.window_start <= now() - p_window then now() else r.window_start end,
        hits         = case when r.window_start <= now() - p_window then 1     else r.hits + 1     end
  returning hits into v_hits;
  return v_hits <= p_max;
end $$;

create function private.purge_rate_limits() returns integer
language sql security definer set search_path = '' as $$
  with gone as (delete from private.rate_limits where window_start < now() - interval '1 day' returning 1)
  select count(*)::integer from gone
$$;

-- The caller's IP as the API gateway reports it. Null when there is no request context (tests, psql).
create function private.client_ip() returns text
language plpgsql stable set search_path = '' as $$
declare
  h jsonb;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return null;
  end;
  return nullif(btrim(coalesce(h ->> 'cf-connecting-ip', split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1))), '');
end $$;

revoke all on function private.rate_limit_hit(text, integer, interval), private.purge_rate_limits(), private.client_ip()
  from public, anon, authenticated;
grant execute on function private.rate_limit_hit(text, integer, interval) to service_role;

alter table private.rate_limits enable row level security;  -- no policies: only the owner and service role can touch it
