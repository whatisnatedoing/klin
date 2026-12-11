-- Voice notes in the chat.
--
--   send_voice_message()  one recording, stored with its message in one step, like a photo or video: your partner never sees an empty message.
--
-- A voice note is a message of kind 'voice' with one audio attachment (the chat-media bucket already accepts m4a, mp4 and aac audio).
-- It is at most five minutes and 20 MB. Nothing is transcribed and nothing is analysed: it is a sound file that only the two of you can open.

create function public.send_voice_message(
  p_id uuid, p_relationship uuid, p_reply_to uuid,
  p_storage_path text, p_mime_type text, p_size_bytes integer, p_duration_ms integer
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_mime_type !~ '^audio/[a-z0-9.+-]+$' then raise exception 'bad_media' using errcode = '22023'; end if;
  if p_size_bytes is null or p_size_bytes < 1 or p_size_bytes > 20971520 then raise exception 'bad_media' using errcode = '22023'; end if;
  if p_duration_ms is null or p_duration_ms < 500 or p_duration_ms > 300500 then raise exception 'bad_media' using errcode = '22023'; end if;

  select c.id into v_conv from public.conversations c where c.relationship_id = p_relationship;
  if v_conv is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  insert into public.messages (id, conversation_id, relationship_id, sender_id, client_id, kind, body, reply_to_id)
  values (p_id, v_conv, p_relationship, v_uid, p_id, 'voice', null, p_reply_to)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then return p_id; end if;      -- an earlier try already got through: its attachment went in with it

  insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes, duration_ms)
  values (v_id, p_relationship, p_storage_path, p_mime_type, p_size_bytes, p_duration_ms);
  return v_id;
end $$;
revoke all on function public.send_voice_message(uuid, uuid, uuid, text, text, integer, integer) from public, anon;
grant execute on function public.send_voice_message(uuid, uuid, uuid, text, text, integer, integer) to authenticated;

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
      when new.kind = 'voice' then 'Sent you a voice note'
      else 'Sent you a message' end,
    jsonb_build_object('t', 'message'));
  return new;
end $$;
