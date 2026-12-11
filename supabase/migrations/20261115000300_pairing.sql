-- 0003 pairing: relationships, members, invitations, access helpers, and the RPCs that create, join and leave a space.
--
-- Access model (docs/architecture/01-security-architecture.md §3-4, decisions D2, D3, D6):
--   is_member(rel)             an active member of a pending or active space. Gate for every WRITE.
--   can_read_relationship(rel) is_member, plus the read-only window: after a space ends, both people can still read
--                              shared content for 30 days (D3) and then lose access.
--   shares_space_with(user)    the two people in a readable space can see each other's name and avatar.
--
-- Nothing here writes to the pairing tables from the client. Creating, joining and leaving go through the functions
-- at the bottom, which check eligibility, take locks and keep the invariants (two people per space, one active
-- space per person) true even under concurrent requests.

create table public.relationships (
  id                 uuid primary key default gen_random_uuid(),
  status             public.relationship_status not null default 'pending',
  relationship_kind  text check (relationship_kind in ('dating', 'engaged', 'married', 'long_distance', 'other')),
  started_on         date check (started_on >= date '1900-01-01'),
  long_distance_mode boolean not null default false,
  created_by         uuid references public.profiles (id) on delete set null,
  ended_at           timestamptz,
  ended_by           uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check ((status = 'ended') = (ended_at is not null))
);
create index relationships_ended_at_idx on public.relationships (ended_at) where status = 'ended';

create table public.relationship_members (
  relationship_id      uuid not null references public.relationships (id) on delete cascade,
  user_id              uuid not null references public.profiles (id) on delete cascade,
  role                 text not null check (role in ('creator', 'partner')),
  nickname_for_partner text check (nickname_for_partner is null or char_length(btrim(nickname_for_partner)) between 1 and 40),
  joined_at            timestamptz not null default now(),
  left_at              timestamptz,
  primary key (relationship_id, user_id)
);
-- One active space per person (a person may still hold an ended, read-only one).
create unique index relationship_members_one_active_space on public.relationship_members (user_id) where left_at is null;
create unique index relationship_members_one_creator on public.relationship_members (relationship_id) where role = 'creator';

create table public.invitations (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  created_by      uuid not null references public.profiles (id) on delete cascade,
  code_hash       text not null unique,   -- SHA-256 of the code. The code itself is shown once and never stored.
  status          public.invitation_status not null default 'pending',
  expires_at      timestamptz not null,
  accepted_by     uuid references public.profiles (id) on delete set null,
  accepted_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (status <> 'accepted' or accepted_at is not null)
);
create unique index invitations_one_pending on public.invitations (relationship_id) where status = 'pending';
create index invitations_expiry_idx on public.invitations (expires_at) where status = 'pending';
create index invitations_created_by_idx on public.invitations (created_by);

-- Guards ------------------------------------------------------------------------------------------------------------

create trigger relationships_updated   before update on public.relationships for each row execute function public.set_updated_at();
create trigger relationships_immutable before update on public.relationships for each row execute function public.forbid_column_change('id', '~created_by', 'created_at');
create trigger invitations_updated     before update on public.invitations for each row execute function public.set_updated_at();
create trigger invitations_immutable   before update on public.invitations for each row execute function public.forbid_column_change('id', 'relationship_id', 'created_by', 'code_hash', 'created_at');
create trigger members_immutable       before update on public.relationship_members for each row
  execute function public.forbid_column_change('relationship_id', 'user_id', 'role', 'joined_at');

-- A space only ever moves forward: pending -> active -> ended. An ended space never comes back.
create function private.guard_relationship_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and not ((old.status = 'pending' and new.status in ('active', 'ended')) or (old.status = 'active' and new.status = 'ended')) then
    raise exception 'invalid_status_change' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger relationships_status_guard before update on public.relationships for each row execute function private.guard_relationship_status();

-- Two people per space (D6). The advisory lock serialises concurrent inserts into the same space, so two requests
-- cannot both see "one member" and both add a second.
create function private.guard_member_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.relationship_status;
begin
  perform pg_advisory_xact_lock(hashtextextended('klin:space:' || new.relationship_id::text, 0));
  select status into v_status from public.relationships where id = new.relationship_id;
  if v_status is null or v_status = 'ended' then raise exception 'space_ended'; end if;
  if (select count(*) from public.relationship_members where relationship_id = new.relationship_id and left_at is null) >= 2 then
    raise exception 'space_full';
  end if;
  return new;
end $$;
create trigger members_guard_insert before insert on public.relationship_members for each row execute function private.guard_member_insert();

-- Access helpers ----------------------------------------------------------------------------------------------------

-- Decision D3: how long shared content stays readable after a space ends.
create function private.read_only_window() returns interval
language sql immutable set search_path = '' as $$ select interval '30 days' $$;

create function public.is_member(rel uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.relationship_members m
      join public.relationships r on r.id = m.relationship_id
     where m.relationship_id = rel
       and m.user_id = (select auth.uid())
       and m.left_at is null
       and r.status in ('pending', 'active')
  )
$$;

create function public.can_read_relationship(rel uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.relationship_members m
      join public.relationships r on r.id = m.relationship_id
     where m.relationship_id = rel
       and m.user_id = (select auth.uid())
       and (r.status in ('pending', 'active')
            or (r.status = 'ended' and r.ended_at > now() - private.read_only_window()))
  )
$$;

-- The caller's current (pending or active) space, or null.
create function public.my_relationship_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.relationship_id
    from public.relationship_members m
    join public.relationships r on r.id = m.relationship_id
   where m.user_id = (select auth.uid()) and m.left_at is null and r.status in ('pending', 'active')
$$;

-- True when `other` is the other person in a space the caller can read.
create function public.shares_space_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.relationship_members a
      join public.relationship_members b on b.relationship_id = a.relationship_id
     where a.user_id = (select auth.uid())
       and b.user_id = other
       and a.user_id <> b.user_id
       and public.can_read_relationship(a.relationship_id)
  )
$$;

revoke all on function public.is_member(uuid), public.can_read_relationship(uuid), public.my_relationship_id(), public.shares_space_with(uuid)
  from public, anon;
grant execute on function public.is_member(uuid), public.can_read_relationship(uuid), public.my_relationship_id(), public.shares_space_with(uuid)
  to authenticated, service_role;
revoke all on function private.read_only_window(), private.guard_relationship_status(), private.guard_member_insert() from public, anon, authenticated;

-- Row level security ------------------------------------------------------------------------------------------------

alter table public.relationships        enable row level security;
alter table public.relationship_members enable row level security;
alter table public.invitations          enable row level security;

create policy relationships_select on public.relationships for select to authenticated using (public.can_read_relationship(id));
create policy relationships_update on public.relationships for update to authenticated
  using (public.is_member(id)) with check (public.is_member(id));

create policy members_select on public.relationship_members for select to authenticated using (public.can_read_relationship(relationship_id));
create policy members_update_own on public.relationship_members for update to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));

-- Only the person who made an invitation sees it, and never its code.
create policy invitations_select_own on public.invitations for select to authenticated using (created_by = (select auth.uid()));

-- A partner's name and avatar (policy on profiles, which was created before this helper existed).
create policy profiles_select_partner on public.profiles for select to authenticated using (public.shares_space_with(id));

revoke all on public.relationships, public.relationship_members, public.invitations from anon, authenticated;
grant select on public.relationships, public.relationship_members, public.invitations to authenticated;
grant update (relationship_kind, started_on, long_distance_mode) on public.relationships to authenticated;
grant update (nickname_for_partner) on public.relationship_members to authenticated;

-- Pairing internals -------------------------------------------------------------------------------------------------

create table private.invitation_attempts (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  failures        integer not null default 0,
  last_failure_at timestamptz,
  locked_until    timestamptz
);
alter table private.invitation_attempts enable row level security;

-- 10 characters from a 30-symbol alphabet with no look-alikes (no 0 O 1 I L U): 30^10 is about 2^49. Bytes are
-- rejected above 239 so each symbol is equally likely (240 = 8 x 30).
create function private.generate_invite_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  c_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_code text := '';
  v_bytes bytea;
  v_i integer;
  v_n integer;
begin
  while char_length(v_code) < 10 loop
    v_bytes := extensions.gen_random_bytes(32);
    for v_i in 0..31 loop
      v_n := get_byte(v_bytes, v_i);
      if v_n < 240 then
        v_code := v_code || substr(c_alphabet, (v_n % 30) + 1, 1);
        exit when char_length(v_code) = 10;
      end if;
    end loop;
  end loop;
  return v_code;
end $$;

-- What people type: any case, spaces or hyphens allowed. Null if it cannot be a code.
create function private.normalise_invite_code(p_code text) returns text
language sql immutable set search_path = '' as $$
  select case when c ~ '^[2-9A-HJKMNP-TV-Z]{10}$' then c end
    from (select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) as c) s
$$;

create function private.hash_invite_code(p_code text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p_code, 'utf8')), 'hex') $$;

-- Seconds the caller must wait before another attempt (0 = go ahead). Applies a per-person lockout that grows with
-- repeated failures, plus a per-person and a per-IP rate limit.
create function private.attempt_gate(p_uid uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_locked timestamptz;
  v_ip text := private.client_ip();
begin
  select locked_until into v_locked from private.invitation_attempts where user_id = p_uid;
  if v_locked is not null and v_locked > now() then
    return ceil(extract(epoch from v_locked - now()))::integer;
  end if;
  if not private.rate_limit_hit('invite_user:' || p_uid, 20, interval '10 minutes') then return 600; end if;
  if v_ip is not null and not private.rate_limit_hit('invite_ip:' || v_ip, 60, interval '10 minutes') then return 600; end if;
  return 0;
end $$;

-- Five failures in a row lock the person out for a minute, then two, four, eight... up to a day.
create function private.record_failed_attempt(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_failures integer;
begin
  insert into private.invitation_attempts as a (user_id, failures, last_failure_at)
  values (p_uid, 1, now())
  on conflict (user_id) do update
    set failures = case when a.last_failure_at < now() - interval '24 hours' then 1 else a.failures + 1 end,
        last_failure_at = now()
  returning failures into v_failures;
  if v_failures >= 5 then
    update private.invitation_attempts
       set locked_until = now() + make_interval(mins => least(1440, power(2, least(v_failures - 5, 11))::integer))
     where user_id = p_uid;
  end if;
end $$;

create function private.reset_failed_attempts(p_uid uuid) returns void
language sql security definer set search_path = '' as $$
  update private.invitation_attempts set failures = 0, locked_until = null where user_id = p_uid
$$;

-- Who may pair at all: signed in, email verified, onboarded (which includes the 18+ check), not leaving.
create function private.assert_can_pair() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_priv public.profile_private;
  v_verified timestamptz;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select email_confirmed_at into v_verified from auth.users where id = v_uid;
  if v_verified is null then raise exception 'email_not_verified'; end if;
  select * into v_priv from public.profile_private where user_id = v_uid;
  if not found or v_priv.onboarded_at is null then raise exception 'not_onboarded'; end if;
  if v_priv.deletion_requested_at is not null then raise exception 'account_deleting'; end if;
  return v_uid;
end $$;

-- Sensitive actions (leave a space, delete the account) need a sign-in from the last ten minutes. last_sign_in_at is
-- set by Supabase Auth on every password, Apple, Google or magic-link sign-in and not by a token refresh, so it
-- works for every provider.
create function private.require_recent_auth() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_last timestamptz;
begin
  select last_sign_in_at into v_last from auth.users where id = (select auth.uid());
  if v_last is null or v_last < now() - interval '10 minutes' then raise exception 'reauth_required'; end if;
end $$;

-- Ends the person's current space. A space that never got a second person is simply removed; an active one becomes
-- read-only for both people and keeps its history until the window closes.
create function private.end_membership(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_rel uuid;
  v_status public.relationship_status;
begin
  select m.relationship_id, r.status into v_rel, v_status
    from public.relationship_members m
    join public.relationships r on r.id = m.relationship_id
   where m.user_id = p_uid and m.left_at is null
     for update of r;
  if not found then return null; end if;

  if v_status = 'pending' then
    delete from public.relationships where id = v_rel;   -- members and invitations go with it
    return jsonb_build_object('state', 'cancelled');
  end if;

  update public.relationships set status = 'ended', ended_at = now(), ended_by = p_uid where id = v_rel;
  update public.relationship_members set left_at = now() where relationship_id = v_rel and left_at is null;
  update public.invitations set status = 'revoked' where relationship_id = v_rel and status = 'pending';
  return jsonb_build_object('state', 'ended', 'relationship_id', v_rel, 'read_only_until', now() + private.read_only_window());
end $$;

revoke all on function private.generate_invite_code(), private.normalise_invite_code(text), private.hash_invite_code(text),
  private.attempt_gate(uuid), private.record_failed_attempt(uuid), private.reset_failed_attempts(uuid),
  private.assert_can_pair(), private.require_recent_auth(), private.end_membership(uuid) from public, anon, authenticated;

-- Pairing RPCs ------------------------------------------------------------------------------------------------------
-- Every one returns jsonb. Expected outcomes (a wrong code, a rate limit) come back as {ok:false, reason} rather than
-- an exception, because an exception would roll back the failure counter that the lockout depends on.

-- Starts a space if the caller has none, then issues a fresh code for it. Any earlier code stops working. The code is
-- in this response and nowhere else: only its hash is stored.
create function public.create_invitation(
  p_relationship_kind   text default null,
  p_started_on          date default null,
  p_nickname_for_partner text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.assert_can_pair();
  v_rel uuid;
  v_status public.relationship_status;
  v_code text;
  v_inv public.invitations;
  v_tries integer := 0;
  v_nick text := nullif(btrim(p_nickname_for_partner), '');
begin
  perform pg_advisory_xact_lock(hashtextextended('klin:pair:' || v_uid::text, 0));
  if not private.rate_limit_hit('invite_create:' || v_uid, 10, interval '1 hour') then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  select m.relationship_id, r.status into v_rel, v_status
    from public.relationship_members m
    join public.relationships r on r.id = m.relationship_id
   where m.user_id = v_uid and m.left_at is null;

  if found and v_status = 'active' then raise exception 'already_in_space'; end if;

  if not found then
    insert into public.relationships (status, created_by, relationship_kind, started_on)
    values ('pending', v_uid, p_relationship_kind, p_started_on) returning id into v_rel;
    insert into public.relationship_members (relationship_id, user_id, role, nickname_for_partner)
    values (v_rel, v_uid, 'creator', v_nick);
  else
    update public.relationships
       set relationship_kind = coalesce(p_relationship_kind, relationship_kind), started_on = coalesce(p_started_on, started_on)
     where id = v_rel;
    if v_nick is not null then
      update public.relationship_members set nickname_for_partner = v_nick where relationship_id = v_rel and user_id = v_uid;
    end if;
    update public.invitations set status = 'revoked' where relationship_id = v_rel and status = 'pending';
  end if;

  loop
    v_code := private.generate_invite_code();
    begin
      insert into public.invitations (relationship_id, created_by, code_hash, expires_at)
      values (v_rel, v_uid, private.hash_invite_code(v_code), now() + interval '7 days')
      returning * into v_inv;
      exit;
    exception when unique_violation then
      v_tries := v_tries + 1;
      if v_tries >= 5 then raise exception 'try_again'; end if;
    end;
  end loop;

  return jsonb_build_object('ok', true, 'invitation_id', v_inv.id, 'relationship_id', v_rel, 'code', v_code, 'expires_at', v_inv.expires_at);
end $$;

-- Step one of joining: "who invited me?". Changes nothing. A wrong, expired, used or revoked code all give the same
-- answer, so the response cannot be used to learn which codes exist.
create function public.preview_invitation(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.assert_can_pair();
  v_wait integer;
  v_norm text;
  v_inv public.invitations;
  v_inviter text;
  v_cur public.relationship_status;
begin
  select r.status into v_cur
    from public.relationship_members m join public.relationships r on r.id = m.relationship_id
   where m.user_id = v_uid and m.left_at is null;
  if found and v_cur = 'active' then raise exception 'already_in_space'; end if;

  v_wait := private.attempt_gate(v_uid);
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited', 'retry_after_seconds', v_wait);
  end if;

  v_norm := private.normalise_invite_code(p_code);
  if v_norm is not null then
    select * into v_inv from public.invitations
     where code_hash = private.hash_invite_code(v_norm) and status = 'pending' and expires_at > now();
  end if;
  if v_inv.id is null then
    perform private.record_failed_attempt(v_uid);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if v_inv.created_by = v_uid then
    return jsonb_build_object('ok', false, 'reason', 'own_code');
  end if;

  select p.first_name into v_inviter
    from public.profiles p
    join public.profile_private pp on pp.user_id = p.id
   where p.id = v_inv.created_by and pp.deletion_requested_at is null;
  if not found then
    perform private.record_failed_attempt(v_uid);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  return jsonb_build_object('ok', true, 'inviter_first_name', v_inviter, 'expires_at', v_inv.expires_at,
                            'replaces_pending_space', v_cur is not null);
end $$;

-- Step two: the person has seen who invited them and chose to join. One transaction: lock the invitation, check the
-- invariants, add the member, activate the space, mark the code used. Retrying after a dropped connection is safe.
create function public.accept_invitation(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.assert_can_pair();
  v_wait integer;
  v_norm text;
  v_hash text;
  v_inv public.invitations;
  v_cur_rel uuid;
  v_cur_status public.relationship_status;
begin
  perform pg_advisory_xact_lock(hashtextextended('klin:pair:' || v_uid::text, 0));

  v_wait := private.attempt_gate(v_uid);
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited', 'retry_after_seconds', v_wait);
  end if;

  v_norm := private.normalise_invite_code(p_code);
  if v_norm is null then
    perform private.record_failed_attempt(v_uid);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  v_hash := private.hash_invite_code(v_norm);

  -- A retry of a join that already went through.
  select i.* into v_inv
    from public.invitations i
   where i.code_hash = v_hash and i.status = 'accepted' and i.accepted_by = v_uid
     and exists (select 1 from public.relationship_members m
                  where m.relationship_id = i.relationship_id and m.user_id = v_uid and m.left_at is null);
  if found then
    return jsonb_build_object('ok', true, 'relationship_id', v_inv.relationship_id, 'already_joined', true);
  end if;

  select m.relationship_id, r.status into v_cur_rel, v_cur_status
    from public.relationship_members m join public.relationships r on r.id = m.relationship_id
   where m.user_id = v_uid and m.left_at is null;
  -- This check does not depend on the code, so it reveals nothing about it.
  if found and v_cur_status = 'active' then raise exception 'already_in_space'; end if;

  select * into v_inv from public.invitations where code_hash = v_hash for update;
  if not found or v_inv.status <> 'pending' or v_inv.expires_at <= now() then
    perform private.record_failed_attempt(v_uid);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if v_inv.created_by = v_uid then
    return jsonb_build_object('ok', false, 'reason', 'own_code');
  end if;
  if not exists (
    select 1
      from public.relationships r
      join public.relationship_members m on m.relationship_id = r.id and m.user_id = v_inv.created_by and m.left_at is null
      join public.profile_private pp on pp.user_id = v_inv.created_by and pp.deletion_requested_at is null
     where r.id = v_inv.relationship_id and r.status = 'pending'
  ) then
    perform private.record_failed_attempt(v_uid);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  -- If this person had started a space of their own and nobody joined it, it makes way for the one they chose.
  if v_cur_rel is not null then
    delete from public.relationships where id = v_cur_rel;
  end if;

  update public.invitations set status = 'accepted', accepted_by = v_uid, accepted_at = now()
   where id = v_inv.id and status = 'pending';
  insert into public.relationship_members (relationship_id, user_id, role) values (v_inv.relationship_id, v_uid, 'partner');
  update public.relationships set status = 'active' where id = v_inv.relationship_id;

  perform private.reset_failed_attempts(v_uid);
  return jsonb_build_object('ok', true, 'relationship_id', v_inv.relationship_id);
end $$;

create function public.revoke_invitation() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  update public.invitations set status = 'revoked'
   where created_by = v_uid and status = 'pending'
     and relationship_id = (select m.relationship_id from public.relationship_members m where m.user_id = v_uid and m.left_at is null);
  get diagnostics v_count = row_count;
  return v_count > 0;
end $$;

-- Leaving is always available to a signed-in person, but needs a recent sign-in (J8).
create function public.leave_relationship() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  perform private.require_recent_auth();
  v_result := private.end_membership(v_uid);
  if v_result is null then raise exception 'not_in_space'; end if;
  return v_result;
end $$;

-- For the scheduled job (service role only).
create function public.expire_invitations() returns integer
language sql security definer set search_path = '' as $$
  with gone as (
    update public.invitations set status = 'expired' where status = 'pending' and expires_at <= now() returning 1
  ) select count(*)::integer from gone
$$;

revoke all on function public.create_invitation(text, date, text), public.preview_invitation(text), public.accept_invitation(text),
  public.revoke_invitation(), public.leave_relationship(), public.expire_invitations() from public, anon, authenticated;
grant execute on function public.create_invitation(text, date, text), public.preview_invitation(text), public.accept_invitation(text),
  public.revoke_invitation(), public.leave_relationship() to authenticated;
grant execute on function public.expire_invitations() to service_role;
