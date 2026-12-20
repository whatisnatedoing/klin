-- The assistant: a place to get help finding the words. It is private to the person using it.
--
-- What this keeps, and what it never reaches:
--   * The assistant starts with no access to messages, diary entries or mood notes. Nothing in this file reads them. What it sees is
--     what the person types, plus whatever they choose to attach, which arrives with the request and is kept next to it
--     (ai_messages.attached_context) so the person can see exactly what was shared.
--   * Everything here is private to the person: no policy lets a partner or anyone else read it. Only the server function writes it.
--   * It is switched on by consent (record_consent('ai', ...), which sets user_preferences.ai_enabled) and off again with
--     withdraw_consent('ai'). The function refuses while it is off.
--   * The daily limit is the person's plan: plan_limits.ai_messages_per_day, 10 on Free and 100 on Plus. The day is the person's own day.
--   * A conversation, or all of them, can be deleted at any time and is really deleted.
--
--   * Chats belong to the person, not to the space. Leaving a space does not touch them (they were never shared, and the person can
--     delete them in one tap); deleting the account removes them with the account when the purge runs, and the assistant is switched
--     off for that person from the moment deletion is asked for.
--   * Not even the server key has table access to the three tables below: the Edge Function reaches them only through the four
--     functions at the end of this file, so there is no admin read path through the API. (Whoever holds the database owner login
--     can read any table; that is a property of hosting, and is said so in docs/assistant-privacy-notes.md.)
--
-- The OpenAI key and the call to OpenAI live only in the `assistant` Edge Function. ai_reserve, ai_complete, ai_release and ai_rate_ok are for that function alone.

create table public.ai_conversations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title      text not null default '' check (char_length(title) <= 80),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (id, user_id)
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);

create table public.ai_messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  body             text not null check (char_length(body) between 1 and 8000),
  -- Only on the person's own messages: the things they chose to include. An array of {label, text}.
  attached_context jsonb check (attached_context is null or (jsonb_typeof(attached_context) = 'array' and jsonb_array_length(attached_context) <= 5 and octet_length(attached_context::text) <= 8192)),
  -- The person's message that this reply answers (assistant rows only). One reply per message, enforced by the unique index below.
  in_reply_to      uuid references public.ai_messages (id) on delete cascade,
  -- The day (in the person's own time zone) whose allowance this message used, so a refund goes back to the right day. User rows only.
  charged_day      date,
  created_at       timestamptz not null default clock_timestamp(),
  check ((role = 'user' and in_reply_to is null) or (role = 'assistant' and in_reply_to is not null and charged_day is null)),
  -- A message can only sit in one of its own author's conversations.
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);
create index ai_messages_user_idx on public.ai_messages (user_id);
create unique index ai_messages_one_reply on public.ai_messages (in_reply_to) where in_reply_to is not null;

create table public.ai_usage (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  day        date not null,
  messages   integer not null default 0 check (messages >= 0),
  tokens_in  integer not null default 0 check (tokens_in >= 0),
  tokens_out integer not null default 0 check (tokens_out >= 0),
  primary key (user_id, day)
);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages      enable row level security;
alter table public.ai_usage         enable row level security;
-- Yours alone. You can read and delete your own; nobody can write them from the app, and partners and admins have no policy.
create policy ai_conversations_select on public.ai_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy ai_conversations_delete on public.ai_conversations for delete to authenticated using (user_id = (select auth.uid()));
create policy ai_messages_select      on public.ai_messages      for select to authenticated using (user_id = (select auth.uid()));
create policy ai_usage_select         on public.ai_usage         for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.ai_conversations, public.ai_messages, public.ai_usage from anon, authenticated;
grant select, delete on public.ai_conversations to authenticated;
grant select on public.ai_messages, public.ai_usage to authenticated;
-- The server key gets nothing either (Supabase grants it everything by default): it works through the functions below.
revoke all on public.ai_conversations, public.ai_messages, public.ai_usage from service_role;

-- The person's limit today: from the plan of the space they are in, or Free when they are in none.
create function private.ai_limit_for(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select private.limit_of(m.relationship_id, 'ai_messages_per_day')::integer
       from public.relationship_members m join public.relationships r on r.id = m.relationship_id
      where m.user_id = p_user and m.left_at is null and r.status in ('pending', 'active') limit 1),
    (select l.ai_messages_per_day from public.plan_limits l where l.plan = 'free'))
$$;

-- The person's own calendar day, so "a day" starts when theirs does.
create function private.ai_day_for(p_user uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select p.timezone from public.profiles p where p.id = p_user), 'UTC'))::date
$$;
revoke all on function private.ai_limit_for(uuid), private.ai_day_for(uuid) from public, anon, authenticated;

-- What the screen shows: how many messages have been used today and how many there are.
create function public.ai_today() returns table (used integer, daily_limit integer, enabled boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  return query select
    coalesce((select u.messages from public.ai_usage u where u.user_id = v_uid and u.day = private.ai_day_for(v_uid)), 0),
    private.ai_limit_for(v_uid),
    coalesce((select p.ai_enabled from public.user_preferences p where p.user_id = v_uid), false)
      and not exists (select 1 from public.profile_private pp where pp.user_id = v_uid and pp.deletion_requested_at is not null);
end $$;
revoke all on function public.ai_today() from public, anon;
grant execute on function public.ai_today() to authenticated;

-- Delete every conversation you have had with it. Messages go with them.
create function public.delete_all_assistant_chats() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  delete from public.ai_conversations where user_id = v_uid;
end $$;
revoke all on function public.delete_all_assistant_chats() from public, anon;
grant execute on function public.delete_all_assistant_chats() to authenticated;

-- ---- For the assistant-chat function only (service role). The caller has already proven who the person is. ----------------------------

-- Burst protection, separate from the daily allowance: at most 8 messages a minute per person. A refused call still counts.
create function public.ai_rate_ok(p_user uuid) returns boolean
language sql security definer set search_path = '' as $$ select private.rate_limit_hit('ai:' || p_user::text, 8, interval '1 minute') $$;

-- Take one message from today's allowance and store the person's message. All or nothing, and safe when two arrive together:
-- the count only goes up while it is under the limit. Returns the conversation and what was said so far, oldest first.
create function public.ai_reserve(p_user uuid, p_conversation uuid, p_body text, p_context jsonb)
returns table (conversation_id uuid, message_id uuid, used integer, daily_limit integer, history jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer := private.ai_limit_for(p_user);
  v_day date := private.ai_day_for(p_user);
  v_conv uuid := p_conversation;
  v_msg uuid;
  v_used integer;
  v_hist jsonb;
begin
  if p_user is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not coalesce((select p.ai_enabled from public.user_preferences p where p.user_id = p_user), false) then
    raise exception 'assistant_off' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profile_private pp where pp.user_id = p_user and pp.deletion_requested_at is not null) then
    raise exception 'assistant_off' using errcode = 'P0001';
  end if;
  -- The assistant belongs to the space you are in (waiting or active), like the rest of the app.
  if not exists (select 1 from public.relationship_members m join public.relationships r on r.id = m.relationship_id
                  where m.user_id = p_user and m.left_at is null and r.status in ('pending', 'active')) then
    raise exception 'not_in_space' using errcode = 'P0001';
  end if;
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(p_body) > 4000 then raise exception 'invalid_message' using errcode = 'P0001'; end if;
  if p_context is not null and (jsonb_typeof(p_context) <> 'array' or jsonb_array_length(p_context) > 5 or octet_length(p_context::text) > 8192) then
    raise exception 'invalid_context' using errcode = 'P0001';
  end if;
  if v_conv is not null and not exists (select 1 from public.ai_conversations c where c.id = v_conv and c.user_id = p_user) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  -- The first message of a day is an insert, which a "where messages < limit" cannot stop, so a limit of nothing is refused here.
  if v_limit is null or v_limit <= 0 then raise exception 'limit_reached' using errcode = 'P0001'; end if;

  insert into public.ai_usage as u (user_id, day, messages) values (p_user, v_day, 1)
  on conflict (user_id, day) do update set messages = u.messages + 1 where u.messages < v_limit
  returning u.messages into v_used;
  if v_used is null then raise exception 'limit_reached' using errcode = 'P0001'; end if;
  -- Counts older than a month are of no use to anyone: keep the table small.
  delete from public.ai_usage u where u.user_id = p_user and u.day < v_day - 35;

  if v_conv is null then
    insert into public.ai_conversations (user_id, title) values (p_user, left(btrim(regexp_replace(p_body, '\s+', ' ', 'g')), 60)) returning id into v_conv;
  else
    update public.ai_conversations c set updated_at = clock_timestamp() where c.id = v_conv;
  end if;

  -- What was said before this message: the last twelve, oldest first.
  select coalesce(jsonb_agg(jsonb_build_object('role', h.role, 'body', h.body) order by h.created_at, h.id), '[]'::jsonb) into v_hist
    from (select m.id, m.role, m.body, m.created_at from public.ai_messages m where m.conversation_id = v_conv order by m.created_at desc, m.id desc limit 12) h;

  insert into public.ai_messages (conversation_id, user_id, role, body, attached_context, charged_day) values (v_conv, p_user, 'user', p_body, p_context, v_day) returning id into v_msg;
  return query select v_conv, v_msg, v_used, v_limit, v_hist;
end $$;

-- Store the reply and what it cost.
create function public.ai_complete(p_user uuid, p_message uuid, p_reply text, p_tokens_in integer, p_tokens_out integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_conv uuid; v_id uuid;
begin
  select m.conversation_id into v_conv from public.ai_messages m where m.id = p_message and m.user_id = p_user and m.role = 'user' for update;
  if v_conv is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_reply is null or char_length(btrim(p_reply)) = 0 or char_length(p_reply) > 8000 then raise exception 'invalid_reply' using errcode = 'P0001'; end if;
  -- One reply per question (the unique index says the same, for two replies that arrive at once).
  if exists (select 1 from public.ai_messages r where r.in_reply_to = p_message) then raise exception 'already_answered' using errcode = 'P0001'; end if;
  insert into public.ai_messages (conversation_id, user_id, role, body, in_reply_to) values (v_conv, p_user, 'assistant', p_reply, p_message) returning id into v_id;
  update public.ai_conversations c set updated_at = clock_timestamp() where c.id = v_conv;
  update public.ai_usage u set tokens_in = u.tokens_in + greatest(coalesce(p_tokens_in, 0), 0), tokens_out = u.tokens_out + greatest(coalesce(p_tokens_out, 0), 0)
   where u.user_id = p_user and u.day = (select m.charged_day from public.ai_messages m where m.id = p_message);
  return v_id;
end $$;

-- The reply never came (the provider was down): give the message back and remove the question, so a failure costs nothing.
create function public.ai_release(p_user uuid, p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_conv uuid; v_day date;
begin
  -- Only the person's own message, and only while it has no reply: an answered message cannot be taken back for a free one.
  delete from public.ai_messages m where m.id = p_message and m.user_id = p_user and m.role = 'user'
    and not exists (select 1 from public.ai_messages r where r.in_reply_to = m.id)
  returning m.conversation_id, m.charged_day into v_conv, v_day;
  if v_conv is null then return; end if;
  -- Give it back to the day it was taken from, which is not today if midnight passed while OpenAI was thinking.
  update public.ai_usage u set messages = greatest(u.messages - 1, 0) where u.user_id = p_user and u.day = v_day;
  -- A conversation whose only message was this one is not worth keeping.
  delete from public.ai_conversations c where c.id = v_conv and not exists (select 1 from public.ai_messages x where x.conversation_id = c.id);
end $$;

revoke all on function public.ai_rate_ok(uuid), public.ai_reserve(uuid, uuid, text, jsonb), public.ai_complete(uuid, uuid, text, integer, integer), public.ai_release(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.ai_rate_ok(uuid), public.ai_reserve(uuid, uuid, text, jsonb), public.ai_complete(uuid, uuid, text, integer, integer), public.ai_release(uuid, uuid) to service_role;
