-- Admin dashboard: the database layer (docs/architecture/01-security-architecture.md section 9).
--
-- Principle: admins operate the platform, they do not read couples' lives. Everything here is metadata, curated content, and the reports a user chose to send
-- with their own evidence. There is no function that returns a message, diary entry, letter, memory, mood note or media file, and the admin roles hold no
-- table privilege on any private table (RLS is on for all of them and none of them has an admin policy).
--
--   admin_users        who is an admin and in which role. Closed to every API role (RLS on, no policy, no grant); only the functions below read or write it.
--   admin_audit_logs   append-only record of everything an admin did. Written inside the same transaction as the action, so no action exists without its
--                      row and a rolled-back action leaves no row. A trigger refuses update, delete and truncate for every role, the server key included.
--
-- Identity. The admin app signs in as the admin (a normal Supabase user) and calls the functions below with that person's token. Each function finds out who is
-- calling from the verified token (auth.uid() and the `aal` claim), never from an argument, and refuses unless
--   1. the token is aal2, i.e. the person completed a second factor in this session (`mfa_required`, 42501), and
--   2. admin_users holds an enabled row for them whose role is one the function allows (`not_authorized`, 42501).
-- A signed-in person who is not an admin gets exactly the same `not_authorized` as an admin whose role is too weak, so the answer reveals nothing.
-- The functions are granted to `authenticated` only; anon, public and service_role cannot execute them.
--
-- Roles:  super_admin (everything)  support (users, entitlements, waitlist, reports read-only)  moderator (reports)  content_editor (content library)
--         finance_readonly (entitlements)   every role: admin_me, admin_overview.
--
-- Reports. A report carries its own evidence (20261222000200_reports.sql). admin_get_report returns that snapshot only; for media it returns the storage
-- reference and nothing else. The admin app signs the file server-side with the service key, after calling admin_log_evidence_access, which writes the audit row.
--
-- Disabling an account: admin_set_user_disabled sets auth.users.banned_until (Supabase Auth refuses sign-in and token refresh for a banned user), removes
-- the person's auth sessions (so refresh tokens stop working) and switches off their push devices. Limit: an access token already issued keeps working
-- until it expires (the project's JWT expiry, 1 hour by default), because the database cannot tell a ban from a valid signature. See docs/database/schema.md.

-- Tables ---------------------------------------------------------------------------------------------------------------------------------------------
create table public.admin_users (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in ('super_admin', 'support', 'moderator', 'content_editor', 'finance_readonly')),
  created_by  uuid references auth.users (id) on delete set null,
  disabled_at timestamptz,                    -- a revoked admin keeps their row (the history) with this set; granting again clears it
  created_at  timestamptz not null default now()
);
alter table public.admin_users enable row level security;   -- no policy and no grant: only the functions below reach it
revoke all on public.admin_users from anon, authenticated, service_role;   -- Supabase grants the server key everything by default; take it back
grant select on public.admin_users to service_role;

-- No foreign keys on actor_id or target_id: a purged account must never be blocked by, or rewrite, the log.
create table public.admin_audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid not null,
  action      text not null check (char_length(action) between 3 and 60),
  target_kind text not null check (target_kind in ('report', 'user', 'entitlement', 'waitlist', 'daily_question', 'date_idea', 'admin', 'audit')),
  target_id   uuid,
  before_meta jsonb check (before_meta is null or (jsonb_typeof(before_meta) = 'object' and octet_length(before_meta::text) <= 4096)),
  after_meta  jsonb check (after_meta is null or (jsonb_typeof(after_meta) = 'object' and octet_length(after_meta::text) <= 4096)),
  ip          inet,
  user_agent  text check (user_agent is null or char_length(user_agent) <= 300),
  created_at  timestamptz not null default now()
);
create index admin_audit_logs_actor_idx on public.admin_audit_logs (actor_id, id desc);
create index admin_audit_logs_target_idx on public.admin_audit_logs (target_kind, target_id, id desc);
alter table public.admin_audit_logs enable row level security;   -- no policy
revoke all on public.admin_audit_logs from anon, authenticated, service_role;
grant select on public.admin_audit_logs to service_role;          -- read only: even the server key cannot write or change a row by hand

create function private.admin_audit_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log_is_append_only' using errcode = '42501';
end $$;
create trigger admin_audit_logs_no_change before update or delete on public.admin_audit_logs for each row execute function private.admin_audit_append_only();
create trigger admin_audit_logs_no_truncate before truncate on public.admin_audit_logs for each statement execute function private.admin_audit_append_only();
revoke all on function private.admin_audit_append_only() from public, anon, authenticated;
-- ENABLE ALWAYS: the triggers also fire when a session runs with session_replication_role = replica (the usual way to switch triggers off).
alter table public.admin_audit_logs enable always trigger admin_audit_logs_no_change;
alter table public.admin_audit_logs enable always trigger admin_audit_logs_no_truncate;

-- Helpers (private: unreachable for API roles) ---------------------------------------------------------------------------------------------------
-- Who is calling, and are they allowed? Returns the caller's id or raises. p_roles is the list of roles the function allows.
create function private.admin_actor(p_roles text[]) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_authorized' using errcode = '42501'; end if;
  if (select auth.jwt()) ->> 'aal' is distinct from 'aal2' then raise exception 'mfa_required' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.admin_users a join auth.users u on u.id = a.user_id
     where a.user_id = v_uid and a.disabled_at is null and a.role = any (p_roles)
       and (u.banned_until is null or u.banned_until <= now())
  ) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return v_uid;
end $$;

-- Write one audit row. Called from inside the action, so it commits or rolls back with it.
create function private.admin_log(p_actor uuid, p_action text, p_kind text, p_target uuid, p_before jsonb default null, p_after jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ip inet;
  v_ua text;
begin
  begin v_ip := private.client_ip()::inet; exception when others then v_ip := null; end;
  begin v_ua := left(nullif(btrim((nullif(current_setting('request.headers', true), '')::jsonb) ->> 'user-agent'), ''), 300);
  exception when others then v_ua := null; end;
  insert into public.admin_audit_logs (actor_id, action, target_kind, target_id, before_meta, after_meta, ip, user_agent)
  values (p_actor, p_action, p_kind, p_target, p_before, p_after, v_ip, v_ua);
end $$;

-- True when some super_admin other than p_user can still act: enabled in admin_users and not banned in Auth. The last-super_admin rule counts only these,
-- so disabling the other super_admin's account cannot leave the platform with nobody able to manage admins.
create function private.admin_other_super(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_users a join auth.users u on u.id = a.user_id
     where a.role = 'super_admin' and a.disabled_at is null and a.user_id <> p_user and (u.banned_until is null or u.banned_until <= now()))
$$;

-- Page size: 1 to 100, default 50.
create function private.admin_limit(p_limit integer) returns integer
language sql immutable set search_path = '' as $$ select greatest(1, least(coalesce(p_limit, 50), 100)) $$;

-- The plan a person is on, from the subscription tables only: {plan, source: own|partner|none, status, current_period_end}.
create function private.admin_user_plan(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_sub record;
  v_rel uuid;
begin
  select s.status, s.current_period_end into v_sub from public.subscriptions s where s.user_id = p_user;
  if found and private.sub_live(v_sub.status, v_sub.current_period_end) then
    return jsonb_build_object('plan', 'plus', 'source', 'own', 'status', v_sub.status, 'current_period_end', v_sub.current_period_end);
  end if;
  select m.relationship_id into v_rel from public.relationship_members m join public.relationships r on r.id = m.relationship_id
   where m.user_id = p_user and m.left_at is null and r.status <> 'ended' order by m.joined_at desc limit 1;
  if v_rel is not null and private.is_plus(v_rel) then
    return jsonb_build_object('plan', 'plus', 'source', 'partner', 'status', null, 'current_period_end', null);
  end if;
  return jsonb_build_object('plan', 'free', 'source', 'none', 'status', v_sub.status, 'current_period_end', v_sub.current_period_end);
end $$;

revoke all on function private.admin_actor(text[]), private.admin_other_super(uuid), private.admin_log(uuid, text, text, uuid, jsonb, jsonb), private.admin_limit(integer), private.admin_user_plan(uuid)
  from public, anon, authenticated;

-- Who am I, and the numbers ------------------------------------------------------------------------------------------------------------------------
-- Any admin role. {user_id, role}.
create function public.admin_me() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin', 'support', 'moderator', 'content_editor', 'finance_readonly']);
begin
  return (select jsonb_build_object('user_id', a.user_id, 'role', a.role) from public.admin_users a where a.user_id = v_uid);
end $$;

-- Counts only. Any admin role.
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin', 'support', 'moderator', 'content_editor', 'finance_readonly']);
begin
  return jsonb_build_object(
    'users_total',        (select count(*) from public.profiles),
    'signups_7d',         (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'signups_30d',        (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'active_spaces',      (select count(*) from public.relationships where status = 'active'),
    'open_reports',       (select count(*) from public.user_reports where status = 'open'),
    'reports_in_review',  (select count(*) from public.user_reports where status = 'in_review'),
    'pending_deletions',  (select count(*) from public.profile_private where deletion_requested_at is not null),
    'failed_push',        (select count(*) from public.push_outbox where sent_at is null and attempts >= 5),
    'plus_subscriptions', (select count(*) from public.subscriptions s where private.sub_live(s.status, s.current_period_end)),
    'disabled_users',     (select count(*) from auth.users where banned_until > now()),
    'waitlist',           (select count(*) from public.waitlist_signups),
    'generated_at',       now());
end $$;

-- Reports (moderator, super_admin; support may read) ---------------------------------------------------------------------------------------------------
-- p_status null means the open queue (open and in review). Newest first. p_cursor is the id of the last report of the previous page.
-- Returns {items: [{id, target_kind, reason, status, created_at, resolved_at, has_media}], next_cursor}. No evidence, no names.
create function public.admin_list_reports(p_status text default null, p_limit integer default 50, p_cursor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin', 'moderator', 'support']);
  v_lim  integer := private.admin_limit(p_limit);
  v_at   timestamptz;
  v_rows jsonb;
begin
  if p_status is not null and p_status not in ('open', 'in_review', 'resolved', 'dismissed') then raise exception 'invalid_status' using errcode = '22023'; end if;
  if p_cursor is not null then
    select r.created_at into v_at from public.user_reports r where r.id = p_cursor;
    if v_at is null then raise exception 'invalid_cursor' using errcode = '22023'; end if;
  end if;
  select coalesce(jsonb_agg(x order by x.created_at desc, x.id desc), '[]') into v_rows from (
    select r.id, r.target_kind, r.reason, r.status, r.created_at, r.resolved_at,
           jsonb_array_length(coalesce(r.evidence -> 'media', '[]')) > 0 as has_media
      from public.user_reports r
     where (case when p_status is null then r.status in ('open', 'in_review') else r.status = p_status end)
       and (p_cursor is null or (r.created_at, r.id) < (v_at, p_cursor))
     order by r.created_at desc, r.id desc
     limit v_lim + 1
  ) x;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(e), '[]') from (select e from jsonb_array_elements(v_rows) with ordinality t(e, n) where n <= v_lim order by n) q),
    'next_cursor', case when jsonb_array_length(v_rows) > v_lim then v_rows -> (v_lim - 1) ->> 'id' end);
end $$;

-- One report with the evidence the reporter chose, and nothing else. The ids let a moderator hand an account to support; they are not names.
-- Media is a reference (bucket, path, kind). Opening a report is itself audited.
create function public.admin_get_report(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin', 'moderator', 'support']);
  v_r   public.user_reports;
begin
  select * into v_r from public.user_reports r where r.id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.admin_log(v_uid, 'report.view', 'report', p_id, null, jsonb_build_object('status', v_r.status));
  return jsonb_build_object(
    'id', v_r.id, 'target_kind', v_r.target_kind, 'target_id', v_r.target_id, 'reason', v_r.reason, 'note', v_r.note, 'evidence', v_r.evidence,
    'status', v_r.status, 'resolution_note', v_r.resolution_note, 'resolved_by', v_r.resolved_by, 'resolved_at', v_r.resolved_at,
    'reporter_id', v_r.reporter_id, 'reported_user_id', v_r.reported_user_id, 'created_at', v_r.created_at);
end $$;

-- Call this, and only this, before signing a report's media for review. Returns the references that may be signed ({bucket, path, kind}); with p_path, only
-- that one, and it must be one of the report's own. The audit row is written here, so the signing step cannot happen without a record.
create function public.admin_log_evidence_access(p_report uuid, p_path text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := private.admin_actor(array['super_admin', 'moderator']);
  v_media jsonb;
begin
  select coalesce(r.evidence -> 'media', '[]') into v_media from public.user_reports r where r.id = p_report;
  if v_media is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_path is not null then
    select coalesce(jsonb_agg(m), '[]') into v_media from jsonb_array_elements(v_media) m where m ->> 'path' = p_path;
  end if;
  if jsonb_array_length(v_media) = 0 then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.admin_log(v_uid, 'report.evidence_access', 'report', p_report, null,
                            jsonb_build_object('paths', (select jsonb_agg(m ->> 'path') from jsonb_array_elements(v_media) m)));
  return jsonb_build_object('ok', true, 'media', v_media);
end $$;

-- Move a report along: in_review, resolved or dismissed. A closed report is not reopened. A note (up to 1000 characters) is required to close one.
create function public.admin_resolve_report(p_id uuid, p_status text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin', 'moderator']);
  v_note text := nullif(btrim(p_note), '');
  v_r    public.user_reports;
begin
  if p_status is null or p_status not in ('in_review', 'resolved', 'dismissed') then raise exception 'invalid_status' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 1000 then raise exception 'invalid_note' using errcode = '22023'; end if;
  if p_status in ('resolved', 'dismissed') and v_note is null then raise exception 'note_required' using errcode = '22023'; end if;
  select * into v_r from public.user_reports r where r.id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_r.status in ('resolved', 'dismissed') then raise exception 'already_closed' using errcode = '22023'; end if;
  update public.user_reports r set status = p_status, resolution_note = coalesce(v_note, r.resolution_note),
         resolved_by = case when p_status = 'in_review' then null else v_uid end,
         resolved_at = case when p_status = 'in_review' then null else now() end
   where r.id = p_id;
  perform private.admin_log(v_uid, 'report.' || p_status, 'report', p_id, jsonb_build_object('status', v_r.status), jsonb_build_object('status', p_status, 'has_note', v_note is not null));
  return jsonb_build_object('ok', true, 'id', p_id, 'status', p_status);
end $$;

-- Users, metadata only (support, super_admin) ------------------------------------------------------------------------------------------------------
-- p_query is a user id or an exact email address (no searching, so no browsing). Returns account facts and nothing a person wrote: no names, no partner,
-- no content. Looking someone up is audited.
create function public.admin_find_user(p_query text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin', 'support']);
  v_q    text := lower(btrim(coalesce(p_query, '')));
  v_id   uuid;
  v_u    record;
  v_p    record;
  v_m    record;
begin
  if v_q = '' then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_q ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select u.id into v_id from auth.users u where u.id = v_q::uuid;
  else
    select u.id into v_id from auth.users u where lower(u.email) = v_q;
  end if;
  if v_id is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  select u.id, u.email, u.email_confirmed_at, u.created_at, u.last_sign_in_at, u.banned_until into v_u from auth.users u where u.id = v_id;
  select pp.onboarded_at, pp.deletion_requested_at, pp.deletion_scheduled_for into v_p from public.profile_private pp where pp.user_id = v_id;
  select r.status::text as status, r.created_at, m.left_at,
         (select count(*) from public.relationship_members x where x.relationship_id = r.id and x.left_at is null) as members
    into v_m
    from public.relationship_members m join public.relationships r on r.id = m.relationship_id
   where m.user_id = v_id order by m.joined_at desc limit 1;

  perform private.admin_log(v_uid, 'user.lookup', 'user', v_id);
  return jsonb_build_object(
    'id', v_u.id,
    'email', v_u.email,
    'email_confirmed', v_u.email_confirmed_at is not null,
    'created_at', v_u.created_at,
    'last_sign_in_at', v_u.last_sign_in_at,
    'onboarded', coalesce(v_p.onboarded_at is not null, false),
    'deletion_requested_at', v_p.deletion_requested_at,
    'deletion_scheduled_for', v_p.deletion_scheduled_for,
    'space_status', case when v_m.status is null then 'none' when v_m.left_at is not null then 'left' else v_m.status end,
    'space_members', coalesce(v_m.members, 0),
    'space_created_at', v_m.created_at,
    'plan', private.admin_user_plan(v_id),
    'device_count', (select count(*) from public.devices d where d.user_id = v_id and d.disabled_at is null),
    'device_platforms', (select coalesce(jsonb_agg(distinct d.platform), '[]') from public.devices d where d.user_id = v_id and d.disabled_at is null),
    'last_device_seen_at', (select max(d.last_seen_at) from public.devices d where d.user_id = v_id),
    'disabled', v_u.banned_until is not null and v_u.banned_until > now(),
    'is_admin', exists (select 1 from public.admin_users a where a.user_id = v_id and a.disabled_at is null));
end $$;

-- Disable or re-enable an account. Disabling needs a reason (up to 500 characters). Nobody can disable themselves, and only a super_admin can disable another
-- admin. It bans the account in Supabase Auth (no sign-in, no token refresh), deletes the person's sessions and switches off their push devices.
-- Their data is untouched. Re-enabling lifts the ban; devices register again on the next sign-in.
create function public.admin_set_user_disabled(p_user uuid, p_disabled boolean, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := private.admin_actor(array['super_admin', 'support']);
  v_reason text := nullif(btrim(p_reason), '');
  v_was    boolean;
  v_target text;
begin
  if p_user is null or p_disabled is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  if v_reason is not null and char_length(v_reason) > 500 then raise exception 'invalid_reason' using errcode = '22023'; end if;
  if p_disabled and v_reason is null then raise exception 'reason_required' using errcode = '22023'; end if;
  if p_user = v_uid then raise exception 'cannot_disable_self' using errcode = '22023'; end if;
  select u.banned_until is not null and u.banned_until > now() into v_was from auth.users u where u.id = p_user for update;
  if v_was is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  select a.role into v_target from public.admin_users a where a.user_id = p_user and a.disabled_at is null;
  if v_target is not null and not exists (select 1 from public.admin_users a where a.user_id = v_uid and a.role = 'super_admin' and a.disabled_at is null) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if p_disabled then
    update auth.users set banned_until = now() + interval '100 years' where id = p_user;
    delete from auth.sessions where user_id = p_user;
    update public.devices set disabled_at = coalesce(disabled_at, now()) where user_id = p_user;
  else
    update auth.users set banned_until = null where id = p_user;
  end if;
  perform private.admin_log(v_uid, case when p_disabled then 'user.disable' else 'user.enable' end, 'user', p_user,
                            jsonb_build_object('disabled', v_was), jsonb_build_object('disabled', p_disabled, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'id', p_user, 'disabled', p_disabled);
end $$;

-- Subscriptions (finance_readonly, super_admin, support) ----------------------------------------------------------------------------------------------
-- p_filter: null (all), 'live' (gives access now), 'ended' (does not), or one status. Newest change first. Returns metadata of the store record only.
create function public.admin_list_entitlements(p_filter text default null, p_limit integer default 50, p_cursor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin', 'support', 'finance_readonly']);
  v_lim  integer := private.admin_limit(p_limit);
  v_at   timestamptz;
  v_rows jsonb;
begin
  if p_filter is not null and p_filter not in ('live', 'ended', 'trial', 'active', 'grace', 'billing_retry', 'cancelled', 'expired', 'refunded') then
    raise exception 'invalid_filter' using errcode = '22023';
  end if;
  if p_cursor is not null then
    select s.updated_at into v_at from public.subscriptions s where s.id = p_cursor;
    if v_at is null then raise exception 'invalid_cursor' using errcode = '22023'; end if;
  end if;
  select coalesce(jsonb_agg(x order by x.updated_at desc, x.id desc), '[]') into v_rows from (
    select s.id, s.user_id, s.entitlement, s.product_id, s.store, s.status, s.current_period_end, s.cancelled_at, s.environment,
           s.last_event_type, s.last_event_at, s.updated_at, private.sub_live(s.status, s.current_period_end) as live
      from public.subscriptions s
     where (p_filter is null
            or (p_filter = 'live' and private.sub_live(s.status, s.current_period_end))
            or (p_filter = 'ended' and not private.sub_live(s.status, s.current_period_end))
            or s.status = p_filter)
       and (p_cursor is null or (s.updated_at, s.id) < (v_at, p_cursor))
     order by s.updated_at desc, s.id desc
     limit v_lim + 1
  ) x;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(e), '[]') from (select e from jsonb_array_elements(v_rows) with ordinality t(e, n) where n <= v_lim order by n) q),
    'next_cursor', case when jsonb_array_length(v_rows) > v_lim then v_rows -> (v_lim - 1) ->> 'id' end);
end $$;

-- One person's subscription record and the plan they are effectively on (their own, or covered by their partner; never who the partner is).
create function public.admin_get_entitlement(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin', 'support', 'finance_readonly']);
  v_s   public.subscriptions;
begin
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into v_s from public.subscriptions s where s.user_id = p_user;
  return jsonb_build_object(
    'user_id', p_user,
    'effective', private.admin_user_plan(p_user),
    'subscription', case when v_s.id is null then null else jsonb_build_object(
      'id', v_s.id, 'entitlement', v_s.entitlement, 'product_id', v_s.product_id, 'store', v_s.store, 'status', v_s.status,
      'current_period_end', v_s.current_period_end, 'cancelled_at', v_s.cancelled_at, 'environment', v_s.environment,
      'last_event_type', v_s.last_event_type, 'last_event_at', v_s.last_event_at, 'created_at', v_s.created_at, 'updated_at', v_s.updated_at,
      'live', private.sub_live(v_s.status, v_s.current_period_end)) end);
end $$;

-- Waitlist (support, super_admin) ----------------------------------------------------------------------------------------------------------------------
-- Oldest first. {total, items: [{id, email, source, created_at}], next_cursor}. Opening the first page is audited (it is a list of email addresses).
create function public.admin_list_waitlist(p_limit integer default 50, p_cursor uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin', 'support']);
  v_lim  integer := private.admin_limit(p_limit);
  v_at   timestamptz;
  v_rows jsonb;
begin
  if p_cursor is not null then
    select w.created_at into v_at from public.waitlist_signups w where w.id = p_cursor;
    if v_at is null then raise exception 'invalid_cursor' using errcode = '22023'; end if;
  else
    perform private.admin_log(v_uid, 'waitlist.list', 'waitlist', null);
  end if;
  select coalesce(jsonb_agg(x order by x.created_at, x.id), '[]') into v_rows from (
    select w.id, w.email, w.source, w.created_at from public.waitlist_signups w
     where p_cursor is null or (w.created_at, w.id) > (v_at, p_cursor)
     order by w.created_at, w.id
     limit v_lim + 1
  ) x;
  return jsonb_build_object(
    'total', (select count(*) from public.waitlist_signups),
    'items', (select coalesce(jsonb_agg(e), '[]') from (select e from jsonb_array_elements(v_rows) with ordinality t(e, n) where n <= v_lim order by n) q),
    'next_cursor', case when jsonb_array_length(v_rows) > v_lim then v_rows -> (v_lim - 1) ->> 'id' end);
end $$;

-- Content library (content_editor, super_admin) --------------------------------------------------------------------------------------------------------
-- Only the curated banks: daily_questions and date_ideas. relationship_prompts is not here: it is the per-couple record of which question a couple was given
-- on which day, so it is couple data, not content. Rows are never deleted (couples' history points at them); a row is switched off instead.
create function public.admin_list_content(p_kind text, p_limit integer default 50, p_cursor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin', 'content_editor']);
  v_lim  integer := private.admin_limit(p_limit);
  v_at   timestamptz;
  v_rows jsonb;
begin
  if p_kind is null or p_kind not in ('daily_question', 'date_idea') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_kind = 'daily_question' then
    if p_cursor is not null then select q.created_at into v_at from public.daily_questions q where q.id = p_cursor; end if;
    if p_cursor is not null and v_at is null then raise exception 'invalid_cursor' using errcode = '22023'; end if;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc), '[]') into v_rows from (
      select q.id, q.kind, q.body, q.category, q.tier, q.locale, q.active, q.created_at from public.daily_questions q
       where p_cursor is null or (q.created_at, q.id) < (v_at, p_cursor) order by q.created_at desc, q.id desc limit v_lim + 1) x;
  else
    if p_cursor is not null then select d.created_at into v_at from public.date_ideas d where d.id = p_cursor; end if;
    if p_cursor is not null and v_at is null then raise exception 'invalid_cursor' using errcode = '22023'; end if;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc), '[]') into v_rows from (
      select d.id, d.title, d.description, d.category, d.tier, d.long_distance_friendly, d.active, d.created_at from public.date_ideas d
       where p_cursor is null or (d.created_at, d.id) < (v_at, p_cursor) order by d.created_at desc, d.id desc limit v_lim + 1) x;
  end if;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(e), '[]') from (select e from jsonb_array_elements(v_rows) with ordinality t(e, n) where n <= v_lim order by n) q),
    'next_cursor', case when jsonb_array_length(v_rows) > v_lim then v_rows -> (v_lim - 1) ->> 'id' end);
end $$;

-- Create (p_id null) or edit a daily question. The table's own checks apply (body 8 to 200 characters, known kind, category, tier).
create function public.admin_upsert_daily_question(p_id uuid, p_kind text, p_body text, p_category text, p_tier text default 'free', p_locale text default 'en', p_active boolean default true)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := private.admin_actor(array['super_admin', 'content_editor']);
  v_before jsonb;
  v_row    public.daily_questions;
begin
  if p_id is null then
    insert into public.daily_questions (kind, body, category, tier, locale, active)
    values (coalesce(p_kind, 'question'), btrim(p_body), p_category, coalesce(p_tier, 'free'), coalesce(p_locale, 'en'), coalesce(p_active, true))
    returning * into v_row;
  else
    select to_jsonb(q) - 'created_at' into v_before from public.daily_questions q where q.id = p_id for update;
    if v_before is null then raise exception 'not_found' using errcode = 'P0002'; end if;
    update public.daily_questions q set kind = coalesce(p_kind, q.kind), body = btrim(p_body), category = p_category, tier = coalesce(p_tier, q.tier),
           locale = coalesce(p_locale, q.locale), active = coalesce(p_active, q.active)
     where q.id = p_id returning * into v_row;
  end if;
  perform private.admin_log(v_uid, case when p_id is null then 'daily_question.create' else 'daily_question.update' end, 'daily_question', v_row.id,
                            v_before, to_jsonb(v_row) - 'created_at');
  return jsonb_build_object('ok', true, 'id', v_row.id);
end $$;

create function public.admin_set_active_daily_question(p_id uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin', 'content_editor']);
  v_was boolean;
begin
  if p_active is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select q.active into v_was from public.daily_questions q where q.id = p_id for update;
  if v_was is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.daily_questions set active = p_active where id = p_id;
  perform private.admin_log(v_uid, case when p_active then 'daily_question.activate' else 'daily_question.deactivate' end, 'daily_question', p_id,
                            jsonb_build_object('active', v_was), jsonb_build_object('active', p_active));
  return jsonb_build_object('ok', true, 'id', p_id, 'active', p_active);
end $$;

create function public.admin_upsert_date_idea(p_id uuid, p_title text, p_description text, p_category text, p_tier text default 'free',
                                              p_long_distance_friendly boolean default false, p_active boolean default true)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := private.admin_actor(array['super_admin', 'content_editor']);
  v_before jsonb;
  v_row    public.date_ideas;
begin
  if p_id is null then
    insert into public.date_ideas (title, description, category, tier, long_distance_friendly, active)
    values (btrim(p_title), btrim(p_description), p_category, coalesce(p_tier, 'free'), coalesce(p_long_distance_friendly, false), coalesce(p_active, true))
    returning * into v_row;
  else
    select to_jsonb(d) - 'created_at' into v_before from public.date_ideas d where d.id = p_id for update;
    if v_before is null then raise exception 'not_found' using errcode = 'P0002'; end if;
    update public.date_ideas d set title = btrim(p_title), description = btrim(p_description), category = p_category, tier = coalesce(p_tier, d.tier),
           long_distance_friendly = coalesce(p_long_distance_friendly, d.long_distance_friendly), active = coalesce(p_active, d.active)
     where d.id = p_id returning * into v_row;
  end if;
  perform private.admin_log(v_uid, case when p_id is null then 'date_idea.create' else 'date_idea.update' end, 'date_idea', v_row.id,
                            v_before, to_jsonb(v_row) - 'created_at');
  return jsonb_build_object('ok', true, 'id', v_row.id);
end $$;

create function public.admin_set_active_date_idea(p_id uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin', 'content_editor']);
  v_was boolean;
begin
  if p_active is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select d.active into v_was from public.date_ideas d where d.id = p_id for update;
  if v_was is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.date_ideas set active = p_active where id = p_id;
  perform private.admin_log(v_uid, case when p_active then 'date_idea.activate' else 'date_idea.deactivate' end, 'date_idea', p_id,
                            jsonb_build_object('active', v_was), jsonb_build_object('active', p_active));
  return jsonb_build_object('ok', true, 'id', p_id, 'active', p_active);
end $$;

-- Admin management (super_admin only) -------------------------------------------------------------------------------------------------------------------
create function public.admin_list_admins() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin']);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'email', u.email, 'role', a.role, 'disabled_at', a.disabled_at,
                                                       'created_by', a.created_by, 'created_at', a.created_at) order by a.created_at, a.user_id), '[]')
            from public.admin_users a join auth.users u on u.id = a.user_id);
end $$;

-- Give someone a role, or change it, or restore a revoked admin. The person must already have an account. The last working super_admin (enabled, and not banned) cannot be demoted.
create function public.admin_grant_role(p_user uuid, p_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin']);
  v_old  public.admin_users;
begin
  if p_role is null or p_role not in ('super_admin', 'support', 'moderator', 'content_editor', 'finance_readonly') then raise exception 'invalid_role' using errcode = '22023'; end if;
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform 1 from public.admin_users a where a.role = 'super_admin' and a.disabled_at is null for update;   -- serialises concurrent changes to the set of super admins
  select * into v_old from public.admin_users a where a.user_id = p_user;
  if v_old.user_id is not null and v_old.disabled_at is null and v_old.role = 'super_admin' and p_role <> 'super_admin'
     and not private.admin_other_super(p_user) then
    raise exception 'last_super_admin' using errcode = '22023';
  end if;
  insert into public.admin_users (user_id, role, created_by) values (p_user, p_role, v_uid)
  on conflict (user_id) do update set role = excluded.role, disabled_at = null;
  perform private.admin_log(v_uid, 'admin.grant', 'admin', p_user,
                            case when v_old.user_id is null then null else jsonb_build_object('role', v_old.role, 'disabled', v_old.disabled_at is not null) end,
                            jsonb_build_object('role', p_role, 'disabled', false));
  return jsonb_build_object('ok', true, 'user_id', p_user, 'role', p_role);
end $$;

-- Take an admin's access away (the row stays, switched off, as the history). The last working super_admin cannot be revoked.
create function public.admin_revoke_role(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.admin_actor(array['super_admin']);
  v_old public.admin_users;
begin
  perform 1 from public.admin_users a where a.role = 'super_admin' and a.disabled_at is null for update;
  select * into v_old from public.admin_users a where a.user_id = p_user and a.disabled_at is null;
  if v_old.user_id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_old.role = 'super_admin' and not private.admin_other_super(p_user) then
    raise exception 'last_super_admin' using errcode = '22023';
  end if;
  update public.admin_users set disabled_at = now() where user_id = p_user;
  perform private.admin_log(v_uid, 'admin.revoke', 'admin', p_user, jsonb_build_object('role', v_old.role, 'disabled', false), jsonb_build_object('role', v_old.role, 'disabled', true));
  return jsonb_build_object('ok', true, 'user_id', p_user);
end $$;

-- Read the audit log (super_admin). Newest first; p_cursor is the id of the last row of the previous page. Optional filters by actor and by action.
create function public.admin_list_audit(p_limit integer default 50, p_cursor bigint default null, p_actor uuid default null, p_action text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid  uuid := private.admin_actor(array['super_admin']);
  v_lim  integer := private.admin_limit(p_limit);
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') into v_rows from (
    select l.id, l.actor_id, l.action, l.target_kind, l.target_id, l.before_meta, l.after_meta, l.ip::text as ip, l.user_agent, l.created_at
      from public.admin_audit_logs l
     where (p_cursor is null or l.id < p_cursor) and (p_actor is null or l.actor_id = p_actor) and (p_action is null or l.action = p_action)
     order by l.id desc limit v_lim + 1) x;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(e), '[]') from (select e from jsonb_array_elements(v_rows) with ordinality t(e, n) where n <= v_lim order by n) q),
    'next_cursor', case when jsonb_array_length(v_rows) > v_lim then v_rows -> (v_lim - 1) ->> 'id' end);
end $$;

-- Grants: signed-in callers only. The functions check role and MFA themselves. Nothing for anon, public or the server key. ---------------------------------
revoke all on function
  public.admin_me(), public.admin_overview(),
  public.admin_list_reports(text, integer, uuid), public.admin_get_report(uuid), public.admin_log_evidence_access(uuid, text), public.admin_resolve_report(uuid, text, text),
  public.admin_find_user(text), public.admin_set_user_disabled(uuid, boolean, text),
  public.admin_list_entitlements(text, integer, uuid), public.admin_get_entitlement(uuid), public.admin_list_waitlist(integer, uuid),
  public.admin_list_content(text, integer, uuid),
  public.admin_upsert_daily_question(uuid, text, text, text, text, text, boolean), public.admin_set_active_daily_question(uuid, boolean),
  public.admin_upsert_date_idea(uuid, text, text, text, text, boolean, boolean), public.admin_set_active_date_idea(uuid, boolean),
  public.admin_list_admins(), public.admin_grant_role(uuid, text), public.admin_revoke_role(uuid), public.admin_list_audit(integer, bigint, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function
  public.admin_me(), public.admin_overview(),
  public.admin_list_reports(text, integer, uuid), public.admin_get_report(uuid), public.admin_log_evidence_access(uuid, text), public.admin_resolve_report(uuid, text, text),
  public.admin_find_user(text), public.admin_set_user_disabled(uuid, boolean, text),
  public.admin_list_entitlements(text, integer, uuid), public.admin_get_entitlement(uuid), public.admin_list_waitlist(integer, uuid),
  public.admin_list_content(text, integer, uuid),
  public.admin_upsert_daily_question(uuid, text, text, text, text, text, boolean), public.admin_set_active_daily_question(uuid, boolean),
  public.admin_upsert_date_idea(uuid, text, text, text, text, boolean, boolean), public.admin_set_active_date_idea(uuid, boolean),
  public.admin_list_admins(), public.admin_grant_role(uuid, text), public.admin_revoke_role(uuid), public.admin_list_audit(integer, bigint, uuid, text)
  to authenticated;
