-- Chat extras: finding an old message, an unread count for the Chat tab, and a short thank-you.
--
--   search_messages()   words you typed, found in your own chat. Runs as the caller, so row-level security decides what can be found.
--   message_context()   the few messages either side of one, so a search result can be read where it was said.
--   chat_unread()       how many of your partner's messages you have not read yet (counts up to 100).
--   send_appreciation() a thank-you: a message of its own kind, a sentence or two, that the chat shows a little differently.
--
-- Nothing here stores anything new about anyone. Search reads the same messages the chat already shows, and only the two of you can read them.

-- Search ------------------------------------------------------------------------------------------------------------------------------------------------
-- A plain "contains", ignoring capitals. The characters % _ and \ are matched as themselves, not as wildcards.
-- Newest first. p_before is the created_at of the last result you already have, for the next page.
create function public.search_messages(p_relationship uuid, p_query text, p_before timestamptz default null, p_limit integer default 30)
returns table (id uuid, sender_id uuid, kind public.message_kind, body text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select m.id, m.sender_id, m.kind, m.body, m.created_at
    from public.messages m
   where m.relationship_id = p_relationship
     and m.deleted_at is null
     and m.kind in ('text', 'appreciation')
     and char_length(btrim(coalesce(p_query, ''))) between 2 and 100
     and m.body ilike '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
     and (p_before is null or m.created_at < p_before)
   order by m.created_at desc, m.id desc
   limit least(greatest(coalesce(p_limit, 30), 1), 50)
$$;
revoke all on function public.search_messages(uuid, text, timestamptz, integer) from public, anon;
grant execute on function public.search_messages(uuid, text, timestamptz, integer) to authenticated;

-- A message and the ones around it ------------------------------------------------------------------------------------------------------------------------
-- p_span messages before and after (1 to 5), oldest first. Deleted messages are left out.
create function public.message_context(p_message uuid, p_span integer default 3)
returns table (id uuid, sender_id uuid, kind public.message_kind, body text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with here as (select m.conversation_id, m.created_at, m.id from public.messages m where m.id = p_message and m.deleted_at is null),
       n as (select least(greatest(coalesce(p_span, 3), 1), 5) as n)
  select x.id, x.sender_id, x.kind, x.body, x.created_at from (
    (select m.id, m.sender_id, m.kind, m.body, m.created_at from public.messages m, here h
      where m.conversation_id = h.conversation_id and m.deleted_at is null and (m.created_at, m.id) < (h.created_at, h.id)
      order by m.created_at desc, m.id desc limit (select n.n from n))
    union all
    (select m.id, m.sender_id, m.kind, m.body, m.created_at from public.messages m, here h where m.id = h.id)
    union all
    (select m.id, m.sender_id, m.kind, m.body, m.created_at from public.messages m, here h
      where m.conversation_id = h.conversation_id and m.deleted_at is null and (m.created_at, m.id) > (h.created_at, h.id)
      order by m.created_at asc, m.id asc limit (select n.n from n))
  ) x
  order by x.created_at, x.id
$$;
revoke all on function public.message_context(uuid, integer) from public, anon;
grant execute on function public.message_context(uuid, integer) to authenticated;

-- Unread -------------------------------------------------------------------------------------------------------------------------------------------------
-- Your partner's messages after the one you last read (all of them, if you have not read any). Your own, deleted and system messages never count.
create function public.chat_unread(p_relationship uuid) returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from (
    select 1
      from public.conversation_members cm
      join public.messages m on m.conversation_id = cm.conversation_id
     where cm.relationship_id = p_relationship
       and cm.user_id = (select auth.uid())
       and m.sender_id is not null and m.sender_id <> (select auth.uid())
       and m.deleted_at is null and m.kind <> 'system'
       and m.created_at > coalesce((select r.created_at from public.messages r where r.id = cm.last_read_message_id), cm.last_read_at, '-infinity'::timestamptz)
     limit 100
  ) x
$$;
revoke all on function public.chat_unread(uuid) from public, anon;
grant execute on function public.chat_unread(uuid) to authenticated;

-- A thank-you ---------------------------------------------------------------------------------------------------------------------------------------------
-- It has words (up to 280 characters), and like a system message it cannot be edited afterwards: a thank-you is said once. It can still be deleted.
alter table public.messages
  add constraint messages_appreciation_has_words
  check (kind <> 'appreciation' or deleted_at is not null or (body is not null and char_length(btrim(body)) between 1 and 280));

create or replace function private.messages_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.deleted_at is not null then raise exception 'message_deleted'; end if;
  if new.deleted_at is not null then
    new.body := null;
    new.edited_at := old.edited_at;
    delete from public.message_attachments where message_id = old.id;
  elsif new.body is distinct from old.body then
    if old.kind in ('system', 'appreciation') then raise exception 'read_only_column' using errcode = '42501'; end if;
    if now() - old.created_at > interval '15 minutes' then raise exception 'edit_window_closed'; end if;
    new.edited_at := now();
  end if;
  return new;
end $$;

-- Runs as the caller, so the same row-level rules apply as if the app had inserted the row. Sending the same id twice stores it once.
create function public.send_appreciation(p_id uuid, p_relationship uuid, p_body text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_body text := btrim(replace(coalesce(p_body, ''), E'\r\n', E'\n'));
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if char_length(v_body) not between 1 and 280 then raise exception 'bad_appreciation' using errcode = '22023'; end if;

  select c.id into v_conv from public.conversations c where c.relationship_id = p_relationship;
  if v_conv is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  insert into public.messages (id, conversation_id, relationship_id, sender_id, client_id, kind, body)
  values (p_id, v_conv, p_relationship, v_uid, p_id, 'appreciation', v_body)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;
  return coalesce(v_id, p_id);
end $$;
revoke all on function public.send_appreciation(uuid, uuid, text) from public, anon;
grant execute on function public.send_appreciation(uuid, uuid, text) to authenticated;

-- The push for a thank-you shows the words (if previews are on) or says what it is.
create or replace function private.push_on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  if new.sender_id is null or new.kind = 'system' or new.deleted_at is not null then return new; end if;
  v_to := private.partner_of(new.relationship_id, new.sender_id);
  if v_to is null then return new; end if;
  perform private.enqueue_push(
    v_to, 'message', private.name_for(v_to, new.sender_id, new.relationship_id),
    case
      when new.kind in ('text', 'appreciation') and private.wants_preview(v_to) then left(new.body, 140)
      when new.kind = 'appreciation' then 'Sent you a thank-you'
      when new.kind = 'image' and private.wants_preview(v_to) then 'Sent you a photo'
      when new.kind = 'video' and private.wants_preview(v_to) then 'Sent you a video'
      else 'Sent you a message' end,
    jsonb_build_object('t', 'message'));
  return new;
end $$;
