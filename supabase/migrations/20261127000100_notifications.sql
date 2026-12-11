-- 0009 notifications: what gets sent to a phone, when, and what each person has asked for.
--
-- Shape of it (docs/database/schema.md, "As built, notifications"):
--  * Nothing in the app writes a notification. A message, a shared event, an answer or a memory being saved queues one for
--    the other person in the same transaction, by trigger. The send itself is the `send-push` Edge Function, which reads this
--    queue with the service role. People never read the queue: there is no policy and no grant.
--  * A notification is queued only if the person has a device registered AND has not switched that kind off. Nothing piles up
--    for someone who never turned notifications on.
--  * Privacy: a push travels through Apple or Google. By default it carries only who it is from and what kind of thing it is
--    ("Ada sent you a message"). Text, titles and place names are added only when that person turned on `preview`.
--  * Reminders are chosen per event (`remind_before_minutes`). The function works out when each one is due from the local date,
--    time and zone, and queues one per person with a dedupe key so a retry can never send twice.

-- Reminder choice on an event ------------------------------------------------------------------------------------------------
-- All-day events remind at 09:00 local time, so for them only whole days make sense.
alter table public.calendar_events
  add column remind_before_minutes smallint
    check (remind_before_minutes in (0, 15, 30, 60, 120, 1440, 2880, 10080)),
  add constraint calendar_events_remind_all_day check (remind_before_minutes is null or not all_day or remind_before_minutes in (0, 1440, 2880, 10080));
grant insert (remind_before_minutes) on public.calendar_events to authenticated;
grant update (remind_before_minutes) on public.calendar_events to authenticated;
create index calendar_events_remind_idx on public.calendar_events (starts_on) where remind_before_minutes is not null;

-- What each person asked for -------------------------------------------------------------------------------------------------
-- user_preferences.notifications is an object of true/false switches. A missing switch means on, except `preview`, which means off.
--   messages   a new message from your partner
--   reminders  reminders you set on calendar events
--   activity   a new shared event, a new memory, an answer to an event of yours
--   preview    show the words (message text, event and memory titles) in the notification itself
create function public.notification_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each(p) e
        where e.key not in ('messages', 'reminders', 'activity', 'preview') or jsonb_typeof(e.value) <> 'boolean')
$$;
alter table public.user_preferences
  add constraint user_preferences_notifications_shape check (public.notification_prefs_ok(notifications));

create function private.wants_push(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select (up.notifications ->> case p_kind when 'message' then 'messages' when 'reminder' then 'reminders' else 'activity' end) is distinct from 'false'
       from public.user_preferences up where up.user_id = p_user), true)
$$;

create function private.wants_preview(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select up.notifications ->> 'preview' = 'true' from public.user_preferences up where up.user_id = p_user), false)
$$;

-- A CHECK runs as the person writing the row, so this one pure function has to be callable by them. It reads nothing.
revoke all on function public.notification_prefs_ok(jsonb) from public, anon;
grant execute on function public.notification_prefs_ok(jsonb) to authenticated, service_role;

-- The queue ----------------------------------------------------------------------------------------------------------------------
create table public.push_outbox (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete cascade,
  kind                text not null check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder')),
  title               text not null check (char_length(title) between 1 and 120),
  body                text check (body is null or char_length(body) <= 200),
  data                jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 1024),
  dedupe_key          text check (dedupe_key is null or char_length(dedupe_key) <= 200),
  send_at             timestamptz not null default now(),
  sent_at             timestamptz,
  attempts            smallint not null default 0,
  claimed_at          timestamptz,
  last_error          text check (last_error is null or char_length(last_error) <= 300),
  tickets             jsonb,
  receipts_checked_at timestamptz,
  created_at          timestamptz not null default now()
);
create unique index push_outbox_dedupe on public.push_outbox (user_id, dedupe_key) where dedupe_key is not null;
create index push_outbox_due_idx on public.push_outbox (send_at) where sent_at is null;
create index push_outbox_receipts_idx on public.push_outbox (sent_at) where tickets is not null and receipts_checked_at is null;

alter table public.push_outbox enable row level security;       -- no policies: the server reads it, nobody else
revoke all on public.push_outbox from anon, authenticated;

-- Wake the sender. Needs pg_net and two Vault secrets (push_url, push_secret); with either missing it does nothing, and the
-- once-a-minute schedule picks the row up instead. It must never stop the write that caused it.
create function private.kick_push() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'push_url'$q$ into v_url;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'push_secret'$q$ into v_secret;
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(url := v_url,
                        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
                        body := '{}'::jsonb);
exception when others then
  null;
end $$;

-- Queue one notification for one person, if they want it and have somewhere to receive it.
create function private.enqueue_push(
  p_user uuid, p_kind text, p_title text, p_body text, p_data jsonb default '{}', p_dedupe text default null, p_send_at timestamptz default now()
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_rows integer;
begin
  if p_user is null or not private.wants_push(p_user, p_kind) then return false; end if;
  if not exists (select 1 from public.devices d where d.user_id = p_user and d.disabled_at is null) then return false; end if;
  insert into public.push_outbox (user_id, kind, title, body, data, dedupe_key, send_at)
  values (p_user, p_kind, left(p_title, 120), left(p_body, 200), p_data, p_dedupe, p_send_at)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 and p_send_at <= now() then perform private.kick_push(); end if;
  return v_rows > 0;
end $$;

-- The other person in an active space, and the name the recipient knows the actor by.
create function private.partner_of(p_rel uuid, p_actor uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id
    from public.relationship_members m join public.relationships r on r.id = m.relationship_id
   where m.relationship_id = p_rel and m.user_id <> p_actor and m.left_at is null and r.status = 'active'
   limit 1
$$;

create function private.name_for(p_recipient uuid, p_actor uuid, p_rel uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.nickname_for_partner from public.relationship_members m where m.relationship_id = p_rel and m.user_id = p_recipient),
    (select p.first_name from public.profiles p where p.id = p_actor),
    'Your partner')
$$;

-- Triggers: the things that happen between the two of them -----------------------------------------------------------------------
create function private.push_on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  if new.sender_id is null or new.kind = 'system' or new.deleted_at is not null then return new; end if;
  v_to := private.partner_of(new.relationship_id, new.sender_id);
  if v_to is null then return new; end if;
  perform private.enqueue_push(
    v_to, 'message', private.name_for(v_to, new.sender_id, new.relationship_id),
    case when new.kind = 'text' and private.wants_preview(v_to) then left(new.body, 140) else 'Sent you a message' end,
    jsonb_build_object('t', 'message'));
  return new;
end $$;
create trigger push_on_message after insert on public.messages for each row execute function private.push_on_message();

create function private.push_on_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  if new.visibility <> 'shared' or new.author_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.visibility = 'shared' then return new; end if;     -- only the moment it becomes shared
  v_to := private.partner_of(new.relationship_id, new.author_id);
  if v_to is null then return new; end if;
  perform private.enqueue_push(
    v_to, 'event_new', private.name_for(v_to, new.author_id, new.relationship_id),
    case when private.wants_preview(v_to) then 'Added ' || new.title || ' to the calendar' else 'Added something to the calendar' end,
    jsonb_build_object('t', 'event', 'id', new.id));
  return new;
end $$;
create trigger push_on_event after insert or update of visibility on public.calendar_events for each row execute function private.push_on_event();

create function private.push_on_answer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_title text;
begin
  if tg_op = 'UPDATE' and old.status = new.status then return new; end if;
  select e.author_id, e.title into v_author, v_title from public.calendar_events e where e.id = new.event_id;
  if v_author is null or v_author = new.user_id then return new; end if;
  perform private.enqueue_push(
    v_author, 'event_answer', private.name_for(v_author, new.user_id, new.relationship_id),
    case when private.wants_preview(v_author)
         then case new.status when 'going' then 'Is going to ' when 'maybe' then 'Might come to ' else 'Can''t make ' end || v_title
         else 'Answered an event of yours' end,
    jsonb_build_object('t', 'event', 'id', new.event_id));
  return new;
end $$;
create trigger push_on_answer after insert or update of status on public.event_responses for each row execute function private.push_on_answer();

create function private.push_on_memory() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  if new.author_id is null then return new; end if;
  v_to := private.partner_of(new.relationship_id, new.author_id);
  if v_to is null then return new; end if;
  perform private.enqueue_push(
    v_to, 'memory_new', private.name_for(v_to, new.author_id, new.relationship_id),
    case when private.wants_preview(v_to) and new.title is not null then 'Kept a memory: ' || new.title else 'Kept a memory' end,
    jsonb_build_object('t', 'memory', 'id', new.id));
  return new;
end $$;
create trigger push_on_memory after insert on public.memories for each row execute function private.push_on_memory();

revoke all on function private.wants_push(uuid, text), private.wants_preview(uuid), private.kick_push(),
  private.enqueue_push(uuid, text, text, text, jsonb, text, timestamptz), private.partner_of(uuid, uuid), private.name_for(uuid, uuid, uuid),
  private.push_on_message(), private.push_on_event(), private.push_on_answer(), private.push_on_memory() from public, anon, authenticated;

-- What the sender function may call ------------------------------------------------------------------------------------------------
-- Reminders are queued by the function (it understands repeats and time zones); the rules about who wants what stay here.
create function public.queue_push(
  p_user uuid, p_kind text, p_title text, p_body text, p_data jsonb, p_dedupe text, p_send_at timestamptz default now()
) returns boolean
language sql security definer set search_path = '' as $$
  select private.enqueue_push(p_user, p_kind, p_title, p_body, coalesce(p_data, '{}'), p_dedupe, coalesce(p_send_at, now()))
$$;
-- The preview setting, so the sender can decide how much of a reminder to say.
create function public.push_preview(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select private.wants_preview(p_user) $$;

revoke all on function public.queue_push(uuid, text, text, text, jsonb, text, timestamptz), public.push_preview(uuid) from public, anon, authenticated;
grant execute on function public.queue_push(uuid, text, text, text, jsonb, text, timestamptz), public.push_preview(uuid) to service_role;
grant select, insert, update, delete on public.push_outbox to service_role;

-- Sending support: every function here is for the sender (service role) only --------------------------------------------------------
-- Take the next due notifications. Two senders running at once (the wake-up and the once-a-minute schedule) never get the same row:
-- a taken row is skipped for two minutes, and each take counts as an attempt, so a row that keeps failing stops after five.
create function public.claim_push(p_limit integer default 100)
returns table (id uuid, user_id uuid, kind text, title text, body text, data jsonb)
language sql security definer set search_path = '' as $$
  update public.push_outbox o set attempts = o.attempts + 1, claimed_at = now()
   where o.id in (
     select q.id from public.push_outbox q
      where q.sent_at is null and q.send_at <= now() and q.attempts < 5
        and (q.claimed_at is null or q.claimed_at < now() - interval '2 minutes')
      order by q.send_at limit greatest(1, least(p_limit, 500))
      for update skip locked)
  returning o.id, o.user_id, o.kind, o.title, o.body, o.data
$$;

-- Where a person's notifications can go. Disabled devices are left out.
create function public.push_devices(p_users uuid[])
returns table (user_id uuid, expo_push_token text)
language sql stable security definer set search_path = '' as $$
  select d.user_id, d.expo_push_token from public.devices d where d.user_id = any (p_users) and d.disabled_at is null
$$;

-- Expo said a token is dead (the app was removed, or notifications were turned off at the system level).
create function public.disable_push_tokens(p_tokens text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.devices set disabled_at = now() where expo_push_token = any (p_tokens) and disabled_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- Events that have a reminder, with who should get it: both people for a shared event, only the author for a private one.
-- The caller says which dates to look at; repeating events are returned whatever their first date, and the sender works out which
-- occurrence is due. Spaces that have ended, and authors who have left, get nothing.
create function public.reminder_candidates(p_from date, p_to date)
returns table (
  id uuid, relationship_id uuid, author_id uuid, visibility text, title text, all_day boolean, starts_on date, ends_on date,
  start_time time, timezone text, recurrence text, remind_before_minutes smallint, created_at timestamptz, updated_at timestamptz,
  recipients uuid[]
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.relationship_id, e.author_id, e.visibility::text, e.title, e.all_day, e.starts_on, e.ends_on, e.start_time, e.timezone,
         e.recurrence, e.remind_before_minutes, e.created_at, e.updated_at,
         case when e.visibility = 'shared'
              then (select array_agg(m.user_id) from public.relationship_members m where m.relationship_id = e.relationship_id and m.left_at is null)
              else array[e.author_id] end
    from public.calendar_events e
    join public.relationships r on r.id = e.relationship_id and r.status = 'active'
   where e.remind_before_minutes is not null and e.author_id is not null
     and ((e.recurrence is null and e.starts_on between p_from and p_to) or (e.recurrence is not null and e.starts_on <= p_to))
$$;

revoke all on function public.claim_push(integer), public.push_devices(uuid[]), public.disable_push_tokens(text[]),
  public.reminder_candidates(date, date) from public, anon, authenticated;
grant execute on function public.claim_push(integer), public.push_devices(uuid[]), public.disable_push_tokens(text[]),
  public.reminder_candidates(date, date) to service_role;

-- Housekeeping: delivered rows are kept for 90 days (docs/database/schema.md retention table), then go.
create function private.purge_push_outbox() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.push_outbox where created_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.purge_push_outbox() from public, anon, authenticated;
