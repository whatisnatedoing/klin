-- Calls: one voice or video call at a time between the two of you.
--
-- This table is only the ringing and the record. The audio and video themselves go through LiveKit (see supabase/functions/call-token): nothing about
-- the media passes through the database, and nothing is recorded. A row says who called, who was called, what kind of call, and how it ended.
--
-- Nobody writes the table directly. Four functions are the only way in, and each one checks that you are one of the two people on the call:
--   start_call   rings your partner (and queues the push that wakes their phone)
--   answer_call  picks up (too late, it hands back the call as it ended, and the app says so)
--   end_call     hangs up; before it is answered, the caller cancelling and the other side declining both end here
--   miss_call    the caller's phone gives up after about 40 seconds with no answer; your partner gets "missed call"
-- A call nobody settled (a phone that died mid-ring) is settled the next time anyone touches the space, or by settle_calls() on the sender's schedule.

create table public.calls (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  caller_id       uuid not null references public.profiles (id) on delete cascade,
  callee_id       uuid not null references public.profiles (id) on delete cascade,
  kind            text not null check (kind in ('audio', 'video')),
  status          text not null default 'ringing' check (status in ('ringing', 'answered', 'declined', 'cancelled', 'missed', 'ended')),
  created_at      timestamptz not null default now(),
  answered_at     timestamptz,
  ended_at        timestamptz,
  check (caller_id <> callee_id),
  check ((status = 'ringing') = (ended_at is null and answered_at is null) or status = 'answered'),
  unique (id, relationship_id)
);
-- One live call a space. A second person cannot start one while the first is ringing or going.
create unique index calls_one_live on public.calls (relationship_id) where status in ('ringing', 'answered');
create index calls_history_idx on public.calls (relationship_id, created_at desc);

alter table public.calls enable row level security;
create policy calls_select on public.calls for select to authenticated
  using (public.can_read_relationship(relationship_id) and (select auth.uid()) in (caller_id, callee_id));
revoke all on public.calls from anon, authenticated;
grant select on public.calls to authenticated;
grant select, insert, update, delete on public.calls to service_role;
alter publication supabase_realtime add table public.calls;

-- Notifications: calls are direct communication, so they follow the "messages" switch rather than the quieter "activity" one.
alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment', 'letter_delivered', 'bucket_new', 'bucket_done', 'song_new', 'surprise_delivered', 'call_incoming', 'call_missed'));

create or replace function private.wants_push(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select (up.notifications ->> case p_kind when 'message' then 'messages' when 'call_incoming' then 'messages' when 'call_missed' then 'messages'
                                              when 'reminder' then 'reminders' else 'activity' end) is distinct from 'false'
       from public.user_preferences up where up.user_id = p_user), true)
$$;

-- Settling -----------------------------------------------------------------------------------------------------------------------------------
-- A ringing call older than a minute is a missed call. An answered call that was never hung up (a phone that lost power) ends after six hours.
create function private.settle_calls(p_relationship uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    with m as (
      update public.calls c set status = 'missed', ended_at = c.created_at + interval '60 seconds'
       where c.status = 'ringing' and c.created_at < now() - interval '60 seconds' and (p_relationship is null or c.relationship_id = p_relationship)
      returning c.id, c.relationship_id, c.caller_id, c.callee_id, c.kind)
    select * from m
  loop
    perform private.enqueue_push(r.callee_id, 'call_missed', private.name_for(r.callee_id, r.caller_id, r.relationship_id),
      case r.kind when 'video' then 'Missed video call' else 'Missed call' end, jsonb_build_object('t', 'call', 'id', r.id), 'call-missed:' || r.id::text);
  end loop;
  update public.calls c set status = 'ended', ended_at = coalesce(c.answered_at, c.created_at) + interval '6 hours'
   where c.status = 'answered' and c.answered_at < now() - interval '6 hours' and (p_relationship is null or c.relationship_id = p_relationship);
end $$;

create function public.settle_calls() returns void language sql security definer set search_path = '' as $$ select private.settle_calls(null) $$;
revoke all on function private.settle_calls(uuid), public.settle_calls() from public, anon, authenticated;
grant execute on function public.settle_calls() to service_role;

-- The four ways in -----------------------------------------------------------------------------------------------------------------------------
create function public.start_call(p_id uuid, p_relationship uuid, p_kind text) returns public.calls
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_to uuid;
  v_row public.calls;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_kind is null or p_kind not in ('audio', 'video') or p_id is null then raise exception 'bad_call' using errcode = '22023'; end if;
  if not public.is_member(p_relationship) then raise exception 'not_found' using errcode = '42501'; end if;
  -- Sending the same call again (a retry after a bad connection) gives back the first one.
  select * into v_row from public.calls c where c.id = p_id;
  if found then
    if v_row.caller_id <> v_uid then raise exception 'not_found' using errcode = '42501'; end if;
    return v_row;
  end if;
  v_to := private.partner_of(p_relationship, v_uid);
  if v_to is null then raise exception 'not_found' using errcode = '42501'; end if;
  perform private.settle_calls(p_relationship);
  begin
    insert into public.calls (id, relationship_id, caller_id, callee_id, kind) values (p_id, p_relationship, v_uid, v_to, p_kind) returning * into v_row;
  exception when unique_violation then
    raise exception 'call_in_progress' using errcode = '23505';
  end;
  perform private.enqueue_push(v_to, 'call_incoming', private.name_for(v_to, v_uid, p_relationship),
    case p_kind when 'video' then 'Video call' else 'Voice call' end, jsonb_build_object('t', 'call', 'id', p_id, 'k', p_kind), 'call:' || p_id::text);
  return v_row;
end $$;

create function public.answer_call(p_id uuid) returns public.calls
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.calls;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_row from public.calls c where c.id = p_id for update;
  if not found or v_row.callee_id <> v_uid or not public.is_member(v_row.relationship_id) then raise exception 'not_found' using errcode = '42501'; end if;
  if v_row.status = 'answered' then return v_row; end if;
  -- Too late: the call was cancelled, declined, or rang for over a minute. The row is handed back as it now stands (an error would undo the settling),
  -- and the app reads its status.
  if v_row.status <> 'ringing' or v_row.created_at < now() - interval '60 seconds' then
    perform private.settle_calls(v_row.relationship_id);
    select * into v_row from public.calls c where c.id = p_id;
    return v_row;
  end if;
  update public.calls c set status = 'answered', answered_at = now() where c.id = p_id returning * into v_row;
  return v_row;
end $$;

create function public.end_call(p_id uuid) returns public.calls
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.calls;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_row from public.calls c where c.id = p_id for update;
  if not found or v_uid not in (v_row.caller_id, v_row.callee_id) or not public.can_read_relationship(v_row.relationship_id) then raise exception 'not_found' using errcode = '42501'; end if;
  if v_row.status not in ('ringing', 'answered') then return v_row;       -- already over: hanging up twice is fine
  end if;
  update public.calls c set ended_at = now(),
    status = case when v_row.status = 'answered' then 'ended' when v_uid = v_row.caller_id then 'cancelled' else 'declined' end
   where c.id = p_id returning * into v_row;
  return v_row;
end $$;

create function public.miss_call(p_id uuid) returns public.calls
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.calls;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_row from public.calls c where c.id = p_id for update;
  if not found or v_row.caller_id <> v_uid or not public.is_member(v_row.relationship_id) then raise exception 'not_found' using errcode = '42501'; end if;
  if v_row.status <> 'ringing' or v_row.created_at > now() - interval '30 seconds' then return v_row; end if;     -- too early, or already settled
  update public.calls c set status = 'missed', ended_at = now() where c.id = p_id returning * into v_row;
  perform private.enqueue_push(v_row.callee_id, 'call_missed', private.name_for(v_row.callee_id, v_row.caller_id, v_row.relationship_id),
    case v_row.kind when 'video' then 'Missed video call' else 'Missed call' end, jsonb_build_object('t', 'call', 'id', v_row.id), 'call-missed:' || v_row.id::text);
  return v_row;
end $$;

revoke all on function public.start_call(uuid, uuid, text), public.answer_call(uuid), public.end_call(uuid), public.miss_call(uuid) from public, anon;
grant execute on function public.start_call(uuid, uuid, text), public.answer_call(uuid), public.end_call(uuid), public.miss_call(uuid) to authenticated;
