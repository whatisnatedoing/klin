-- Where we are: two partners can see each other on a map, only while both have chosen to.
--
-- The rules this file enforces:
--   * Each person controls only their own location. Their switch is a row in location_shares: no row, no sharing.
--   * Sharing starts with a request. Either partner can ask; the other accepts or declines. Accepting turns on both switches.
--     After that either person can switch their own off at any time, and the row (with the coordinates on it) is deleted at once.
--   * Seeing a partner needs both switches on. Nobody can watch without being watched. A phone only stores a position while the
--     partner's switch is on too, and when either switch goes off the other person's coordinates are deleted as well.
--   * Only the latest position is kept, one row per person, overwritten each time. There is no history and no trail.
--   * A position nobody has refreshed for 12 hours is hidden from the partner at once and then removed by a job.
--   * Consent: record_consent('location', ...) is required before asking or accepting. withdraw_consent('location') stops sharing.
--   * Everything goes when the person stops, when the space ends (either of you leaving, or deleting the account), or with the account.
--   * Two people per space, and only while the space is active: the 30-day read-only window after a separation allows no publishing.
--   * Publishing is limited to one update every 20 seconds per person.
--
-- Nothing here is readable by the app directly: both tables have RLS on, no policy and no grant. The functions below are the only way in.

-- Consent -----------------------------------------------------------------------------------------------------------

alter table public.consents drop constraint consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in ('terms', 'privacy', 'ai', 'analytics', 'location'));

-- Tables ------------------------------------------------------------------------------------------------------------

-- One row per person who is sharing. The row is the switch; the coordinates are the latest position, null until the first one arrives
-- and again whenever the partner stops sharing. Deleted with the person, with the space, and when the person switches off.
create table public.location_shares (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  shared_since    timestamptz not null default now(),
  lat             double precision check (lat between -90 and 90),
  lng             double precision check (lng between -180 and 180),
  accuracy_m      real check (accuracy_m is null or accuracy_m between 0 and 100000),
  updated_at      timestamptz,
  check ((lat is null) = (lng is null) and (lat is null) = (updated_at is null))
);
create index location_shares_relationship_idx on public.location_shares (relationship_id);
create index location_shares_updated_idx on public.location_shares (updated_at) where updated_at is not null;

-- At most one open request per space: a "Share locations?" waiting for an answer, or one that was declined (so the asker is not left guessing
-- and cannot ask again for a day). It holds no location.
create table public.location_requests (
  relationship_id uuid primary key references public.relationships (id) on delete cascade,
  from_user       uuid not null references public.profiles (id) on delete cascade,
  status          text not null default 'pending' check (status in ('pending', 'declined')),
  created_at      timestamptz not null default now(),
  responded_at    timestamptz
);

alter table public.location_shares   enable row level security;   -- no policies: only the functions below reach them
alter table public.location_requests enable row level security;
revoke all on public.location_shares, public.location_requests from anon, authenticated;

-- Helpers -----------------------------------------------------------------------------------------------------------

create function private.location_consented(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.consents where user_id = p_uid and kind = 'location' and withdrawn_at is null and superseded_at is null)
$$;

-- The caller's active space and the one other person in it. Nothing for a pending or ended space, or for someone in none.
create function private.location_pair(p_uid uuid) returns table (relationship_id uuid, partner_id uuid)
language sql stable security definer set search_path = '' as $$
  select m.relationship_id, o.user_id
    from public.relationship_members m
    join public.relationships r on r.id = m.relationship_id and r.status = 'active'
    join public.relationship_members o on o.relationship_id = m.relationship_id and o.user_id <> m.user_id and o.left_at is null
   where m.user_id = p_uid and m.left_at is null
$$;

-- Stops one person's sharing and takes the other's coordinates away with it, because with one switch off nobody can see anybody.
-- The partner's switch stays as they set it; only the position goes.
create function private.location_stop(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.location_shares where user_id = p_uid;
  update public.location_shares set lat = null, lng = null, accuracy_m = null, updated_at = null
   where user_id in (select m.user_id from public.relationship_members m
                      where m.relationship_id in (select x.relationship_id from public.relationship_members x where x.user_id = p_uid)
                        and m.user_id <> p_uid)
     and updated_at is not null;
  delete from public.location_requests where from_user = p_uid;
end $$;

-- When a space ends, however it ends (leaving, deleting an account), nothing about where anyone was stays behind.
create function private.location_space_ended() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.location_shares   where relationship_id = new.id;
  delete from public.location_requests where relationship_id = new.id;
  return new;
end $$;
create trigger relationships_location_cleanup after update of status on public.relationships
  for each row when (new.status = 'ended' and old.status is distinct from 'ended') execute function private.location_space_ended();

-- Consent kinds: add 'location'. Withdrawing it stops sharing and deletes the stored position. -----------------------

create or replace function public.record_consent(p_kind text, p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_current public.consents;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('terms', 'privacy', 'ai', 'analytics', 'location') then raise exception 'invalid_consent'; end if;

  select * into v_current from public.consents
   where user_id = v_uid and kind = p_kind and withdrawn_at is null and superseded_at is null;
  if found and v_current.version = p_version then return; end if;
  if found then update public.consents set superseded_at = now() where id = v_current.id; end if;

  insert into public.consents (user_id, kind, version) values (v_uid, p_kind, p_version);
  if p_kind = 'ai'        then update public.user_preferences set ai_enabled = true            where user_id = v_uid; end if;
  if p_kind = 'analytics' then update public.user_preferences set analytics_consent = 'granted' where user_id = v_uid; end if;
end $$;

create or replace function public.withdraw_consent(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('ai', 'analytics', 'location') then raise exception 'consent_required'; end if;

  update public.consents set withdrawn_at = now()
   where user_id = v_uid and kind = p_kind and withdrawn_at is null and superseded_at is null;
  if p_kind = 'ai'        then update public.user_preferences set ai_enabled = false            where user_id = v_uid; end if;
  if p_kind = 'analytics' then update public.user_preferences set analytics_consent = 'denied'  where user_id = v_uid; end if;
  if p_kind = 'location'  then perform private.location_stop(v_uid); end if;
end $$;

-- Functions for the app ---------------------------------------------------------------------------------------------

-- Where things stand for the caller. Never contains a coordinate. `request` is 'sent' (waiting for the partner), 'received' (the partner is
-- asking), 'declined' (the partner said no to the caller's request) or 'none'. A request left unanswered for a week is treated as gone.
create function public.location_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_rel uuid;
  v_partner uuid;
  v_req public.location_requests;
  v_request text := 'none';
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select p.relationship_id, p.partner_id into v_rel, v_partner from private.location_pair(v_uid) p;
  if v_rel is null then
    return jsonb_build_object('in_space', false, 'consent', private.location_consented(v_uid), 'i_share', false, 'partner_shares', false, 'request', 'none');
  end if;

  select * into v_req from public.location_requests where relationship_id = v_rel;
  if found then
    if v_req.status = 'declined' then
      v_request := case when v_req.from_user = v_uid then 'declined' else 'none' end;
    elsif v_req.created_at > now() - interval '7 days' then
      v_request := case when v_req.from_user = v_uid then 'sent' else 'received' end;
    end if;
  end if;

  return jsonb_build_object(
    'in_space', true,
    'consent', private.location_consented(v_uid),
    'i_share', exists (select 1 from public.location_shares where user_id = v_uid),
    'partner_shares', exists (select 1 from public.location_shares where user_id = v_partner),
    'request', v_request);
end $$;

-- "Share locations?" Either partner can ask. Needs the caller's consent first. Asking again while one is waiting changes nothing, and a
-- request the partner declined cannot be repeated for a day.
create function public.location_request() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_rel uuid;
  v_partner uuid;
  v_req public.location_requests;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if not private.location_consented(v_uid) then raise exception 'consent_required'; end if;
  select p.relationship_id, p.partner_id into v_rel, v_partner from private.location_pair(v_uid) p;
  if v_rel is null then raise exception 'not_in_space'; end if;
  perform pg_advisory_xact_lock(hashtextextended('klin:location:' || v_rel::text, 0));

  if exists (select 1 from public.location_shares where user_id = v_uid) and exists (select 1 from public.location_shares where user_id = v_partner) then
    return jsonb_build_object('ok', false, 'reason', 'already_sharing');
  end if;

  select * into v_req from public.location_requests where relationship_id = v_rel;
  if found then
    if v_req.status = 'pending' and v_req.created_at > now() - interval '7 days' then
      if v_req.from_user = v_uid then return jsonb_build_object('ok', true, 'reason', 'already_asked'); end if;
      return jsonb_build_object('ok', false, 'reason', 'partner_asked');            -- they asked first: answer theirs
    end if;
    if v_req.status = 'declined' and v_req.from_user = v_uid and v_req.responded_at > now() - interval '1 day' then
      return jsonb_build_object('ok', false, 'reason', 'declined_recently');
    end if;
  end if;

  insert into public.location_requests (relationship_id, from_user, status, created_at, responded_at)
  values (v_rel, v_uid, 'pending', now(), null)
  on conflict (relationship_id) do update set from_user = excluded.from_user, status = 'pending', created_at = now(), responded_at = null;
  return jsonb_build_object('ok', true);
end $$;

-- The partner answers. Accepting needs their consent, and turns both people's sharing on. Declining leaves everything off.
create function public.location_respond(p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_rel uuid;
  v_partner uuid;
  v_req public.location_requests;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_accept is null then raise exception 'invalid_request'; end if;
  select p.relationship_id, p.partner_id into v_rel, v_partner from private.location_pair(v_uid) p;
  if v_rel is null then raise exception 'not_in_space'; end if;
  perform pg_advisory_xact_lock(hashtextextended('klin:location:' || v_rel::text, 0));

  select * into v_req from public.location_requests where relationship_id = v_rel for update;
  if not found or v_req.status <> 'pending' or v_req.from_user = v_uid or v_req.created_at <= now() - interval '7 days' then
    return jsonb_build_object('ok', false, 'reason', 'no_request');                  -- nothing to answer, or it was your own
  end if;

  if not p_accept then
    update public.location_requests set status = 'declined', responded_at = now() where relationship_id = v_rel;
    return jsonb_build_object('ok', true, 'accepted', false);
  end if;

  if not private.location_consented(v_uid) then raise exception 'consent_required'; end if;
  if not private.location_consented(v_partner) then
    delete from public.location_requests where relationship_id = v_rel;              -- the asker has since withdrawn
    return jsonb_build_object('ok', false, 'reason', 'no_request');
  end if;

  insert into public.location_shares (user_id, relationship_id) values (v_uid, v_rel), (v_partner, v_rel) on conflict (user_id) do nothing;
  delete from public.location_requests where relationship_id = v_rel;
  return jsonb_build_object('ok', true, 'accepted', true);
end $$;

-- The caller's own switch. Off always works and deletes the stored position at once. On needs consent, and only rejoins a sharing the partner
-- still has on; otherwise the answer is 'ask_first' and the app uses the request instead.
create function public.location_set_sharing(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_rel uuid;
  v_partner uuid;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_on is null then raise exception 'invalid_request'; end if;

  if not p_on then
    perform private.location_stop(v_uid);
    return jsonb_build_object('ok', true, 'sharing', false);
  end if;

  if not private.location_consented(v_uid) then raise exception 'consent_required'; end if;
  select p.relationship_id, p.partner_id into v_rel, v_partner from private.location_pair(v_uid) p;
  if v_rel is null then raise exception 'not_in_space'; end if;
  perform pg_advisory_xact_lock(hashtextextended('klin:location:' || v_rel::text, 0));
  if not exists (select 1 from public.location_shares where user_id = v_partner) then
    return jsonb_build_object('ok', false, 'reason', 'ask_first');
  end if;
  insert into public.location_shares (user_id, relationship_id) values (v_uid, v_rel) on conflict (user_id) do nothing;
  return jsonb_build_object('ok', true, 'sharing', true);
end $$;

-- The caller's latest position. The person is always the caller: there is no way to say whose it is. Refused unless the caller's switch is on
-- and the partner's is too (so nothing is stored that nobody could be allowed to see), the space is active, and the last update was 20 seconds
-- ago or more. Expected refusals come back as {ok:false, reason}, never as errors; the coordinates are never echoed.
create function public.location_publish(p_lat double precision, p_lng double precision, p_accuracy_m double precision default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_rel uuid;
  v_partner uuid;
  v_updated timestamptz;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_lat is null or p_lng is null or p_lat <> p_lat or p_lng <> p_lng or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_location';
  end if;
  select p.relationship_id, p.partner_id into v_rel, v_partner from private.location_pair(v_uid) p;
  if v_rel is null then return jsonb_build_object('ok', false, 'reason', 'not_sharing'); end if;
  perform pg_advisory_xact_lock(hashtextextended('klin:location:' || v_rel::text, 0));

  select updated_at into v_updated from public.location_shares where user_id = v_uid and relationship_id = v_rel for update;
  if not found or not private.location_consented(v_uid) then return jsonb_build_object('ok', false, 'reason', 'not_sharing'); end if;
  if not exists (select 1 from public.location_shares where user_id = v_partner and relationship_id = v_rel) then
    return jsonb_build_object('ok', false, 'reason', 'partner_not_sharing');
  end if;
  if v_updated is not null and v_updated > now() - interval '20 seconds' then return jsonb_build_object('ok', false, 'reason', 'too_soon'); end if;

  -- About a metre is as fine as a phone can tell, and finer than anyone needs.
  update public.location_shares
     set lat = round(p_lat::numeric, 5), lng = round(p_lng::numeric, 5),
         accuracy_m = case when p_accuracy_m is null or p_accuracy_m <> p_accuracy_m or p_accuracy_m < 0 then null else least(p_accuracy_m, 100000)::real end,
         updated_at = now()
   where user_id = v_uid;
  return jsonb_build_object('ok', true);
end $$;

-- The partner's latest position: one row, or none. None unless both switches are on, both people are in the same active space, the caller has
-- consented, and the position is under 12 hours old.
create function public.location_partner() returns table (lat double precision, lng double precision, accuracy_m real, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  return query
    select s.lat, s.lng, s.accuracy_m, s.updated_at
      from private.location_pair(v_uid) p
      join public.location_shares s on s.user_id = p.partner_id and s.relationship_id = p.relationship_id
     where exists (select 1 from public.location_shares me where me.user_id = v_uid and me.relationship_id = p.relationship_id)
       and private.location_consented(v_uid)
       and s.updated_at is not null and s.updated_at > now() - interval '12 hours';
end $$;

-- For the scheduled job: positions nobody has refreshed for 12 hours are deleted (the switch stays on), and so are old requests.
create function private.purge_stale_locations() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  update public.location_shares set lat = null, lng = null, accuracy_m = null, updated_at = null
   where updated_at is not null and updated_at <= now() - interval '12 hours';
  get diagnostics v_count = row_count;
  delete from public.location_requests where created_at <= now() - interval '7 days';
  return v_count;
end $$;

revoke all on function private.location_consented(uuid), private.location_pair(uuid), private.location_stop(uuid), private.location_space_ended(),
  private.purge_stale_locations() from public, anon, authenticated;
revoke all on function public.location_status(), public.location_request(), public.location_respond(boolean), public.location_set_sharing(boolean),
  public.location_publish(double precision, double precision, double precision), public.location_partner() from public, anon, authenticated;
grant execute on function public.location_status(), public.location_request(), public.location_respond(boolean), public.location_set_sharing(boolean),
  public.location_publish(double precision, double precision, double precision), public.location_partner() to authenticated;
