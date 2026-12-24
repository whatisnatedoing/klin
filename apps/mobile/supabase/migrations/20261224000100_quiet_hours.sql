-- Quiet hours: a stretch of the night when Klin keeps notifications back instead of sending them, then sends them when it ends.
--
-- Rules that matter (claims register, quiet hours row):
--   * Off by default. Each person sets their own; it never shows to the partner.
--   * The hours are the person's own clock (profiles.timezone), so travelling or a partner in another country changes nothing for the other.
--   * Held notifications are not lost: they stay in the queue and go out when quiet hours end.
--   * A call that is ringing right now is never held, because a call is only worth ringing while it rings.
-- Stored in user_preferences.notifications next to the other switches: quiet (true/false), quiet_from and quiet_to (minutes after midnight, 0 to 1439).

create or replace function public.notification_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each(p) e
        where not (
          (e.key in ('messages', 'reminders', 'activity', 'preview', 'quiet') and jsonb_typeof(e.value) = 'boolean')
          or (e.key in ('quiet_from', 'quiet_to') and jsonb_typeof(e.value) = 'number'
              and case when (e.value #>> '{}') ~ '^[0-9]{1,4}$' then (e.value #>> '{}')::integer between 0 and 1439 else false end)))
$$;

-- Is this person's clock inside their quiet hours at that moment? False when they have not turned it on, or when the two times are equal.
create function private.in_quiet_hours(p_user uuid, p_at timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_prefs jsonb; v_from integer; v_to integer; v_tz text; v_local timestamp; v_min integer;
begin
  select up.notifications into v_prefs from public.user_preferences up where up.user_id = p_user;
  if v_prefs is null or v_prefs ->> 'quiet' is distinct from 'true' then return false; end if;
  v_from := coalesce((v_prefs ->> 'quiet_from')::integer, 1320);   -- 22:00
  v_to   := coalesce((v_prefs ->> 'quiet_to')::integer, 420);      -- 07:00
  if v_from = v_to then return false; end if;
  select coalesce(p.timezone, 'UTC') into v_tz from public.profiles p where p.id = p_user;
  v_local := p_at at time zone coalesce(v_tz, 'UTC');
  v_min := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;
  if v_from < v_to then return v_min >= v_from and v_min < v_to; end if;
  return v_min >= v_from or v_min < v_to;
end $$;
revoke all on function private.in_quiet_hours(uuid, timestamptz) from public, anon, authenticated;

-- The sender skips rows whose person is in quiet hours (they stay queued, and do not count as an attempt), except a call that is ringing.
create or replace function public.claim_push(p_limit integer default 100)
returns table (id uuid, user_id uuid, kind text, title text, body text, data jsonb)
language sql security definer set search_path = '' as $$
  update public.push_outbox o set attempts = o.attempts + 1, claimed_at = now()
   where o.id in (
     select q.id from public.push_outbox q
      where q.sent_at is null and q.send_at <= now() and q.attempts < 5
        and (q.claimed_at is null or q.claimed_at < now() - interval '2 minutes')
        and (q.kind = 'call_incoming' or not private.in_quiet_hours(q.user_id, now()))
      order by q.send_at limit greatest(1, least(p_limit, 500))
      for update skip locked)
  returning o.id, o.user_id, o.kind, o.title, o.body, o.data
$$;
revoke all on function public.claim_push(integer) from public, anon, authenticated;
grant execute on function public.claim_push(integer) to service_role;
