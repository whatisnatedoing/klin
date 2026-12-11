-- Anniversary: the morning-of push, and the memories you made on this day in earlier years.
--
-- "Anniversary" here means the day you got together (relationships.started_on), the one Home counts from. Other dates you add as milestones are
-- yours to see in the app and are not pushed. Nothing is stored for this: the push is queued by a job that runs every hour, and the memories
-- are an ordinary read of memories you already have.

alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment', 'letter_delivered', 'bucket_new', 'bucket_done', 'song_new', 'surprise_delivered', 'call_incoming', 'call_missed', 'anniversary'));

-- An anniversary push follows the "reminders" switch: it is a reminder of a date.
create or replace function private.wants_push(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select (up.notifications ->> case p_kind when 'message' then 'messages' when 'call_incoming' then 'messages' when 'call_missed' then 'messages'
                                              when 'reminder' then 'reminders' when 'anniversary' then 'reminders' else 'activity' end) is distinct from 'false'
       from public.user_preferences up where up.user_id = p_user), true)
$$;

-- On the day, at 8 in the morning where each person is: "Happy anniversary. 3 years together."
-- Run every hour. Each person gets one a year (the dedupe key), so a late run or two runs in the same hour send nothing twice.
-- A 29 February anniversary is kept on 28 February in years that have no 29th, which is also what the app does.
create function private.enqueue_anniversaries(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_local timestamp;
  v_years integer;
  v_sent integer := 0;
begin
  for r in
    select rel.id as rel_id, rel.started_on, m.user_id, p.timezone
      from public.relationships rel
      join public.relationship_members m on m.relationship_id = rel.id and m.left_at is null
      join public.profiles p on p.id = m.user_id
     where rel.status = 'active' and rel.started_on is not null
  loop
    v_local := p_now at time zone r.timezone;
    v_years := extract(year from v_local)::integer - extract(year from r.started_on)::integer;
    continue when v_years < 1 or extract(hour from v_local) < 8;
    continue when not (
      (extract(month from v_local) = extract(month from r.started_on) and extract(day from v_local) = extract(day from r.started_on))
      or (extract(month from r.started_on) = 2 and extract(day from r.started_on) = 29 and extract(month from v_local) = 2 and extract(day from v_local) = 28
          and extract(day from (date_trunc('year', v_local) + interval '2 months - 1 day')) = 28));
    if private.enqueue_push(r.user_id, 'anniversary', 'Happy anniversary',
         case v_years when 1 then '1 year together.' else v_years || ' years together.' end,
         jsonb_build_object('t', 'anniversary'), 'anniv:' || r.rel_id::text || ':' || extract(year from v_local)::integer, p_now) then
      v_sent := v_sent + 1;
    end if;
  end loop;
  return v_sent;
end $$;
revoke all on function private.enqueue_anniversaries(timestamptz) from public, anon, authenticated;

-- Memories from the same month and day in earlier years, newest first. An ordinary read: the memories table decides what you can see.
create function public.memories_on_day(p_relationship uuid, p_on date) returns table (id uuid)
language sql stable security invoker set search_path = '' as $$
  select m.id from public.memories m
   where m.relationship_id = p_relationship and m.happened_on < p_on
     and extract(month from m.happened_on) = extract(month from p_on) and extract(day from m.happened_on) = extract(day from p_on)
   order by m.happened_on desc, m.created_at desc limit 12
$$;
revoke all on function public.memories_on_day(uuid, date) from public, anon;
grant execute on function public.memories_on_day(uuid, date) to authenticated;
