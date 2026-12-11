-- 0005 chat: conversations, messages, attachments, reactions, read receipts.
--
-- One conversation per space, created when the space becomes active. Rules that matter (docs/database/schema.md §2.2, §4):
--  * Read access follows can_read_relationship (so an ended space stays readable for 30 days); every write needs
--    is_member (so it stops the moment the space ends).
--  * Each row carries its relationship_id, tied to the parent by a composite foreign key. A message can therefore never
--    point at one couple's conversation while claiming another couple's id, and policies need no joins.
--  * Sending is idempotent: (conversation, sender, client_id) is unique, so a retry after a dropped connection cannot
--    create a second copy.
--  * Deleting a message blanks its text and drops its attachments straight away and keeps a tombstone row.

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null unique references public.relationships (id) on delete cascade,
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  unique (id, relationship_id)
);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  relationship_id uuid not null,
  sender_id       uuid references public.profiles (id) on delete set null,   -- null once the sender's account is purged
  client_id       uuid not null,
  kind            public.message_kind not null default 'text',
  body            text check (body is null or char_length(body) <= 4000),
  reply_to_id     uuid references public.messages (id) on delete set null,
  edited_at       timestamptz,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  body_tsv        tsvector generated always as (to_tsvector('simple', coalesce(body, ''))) stored,
  foreign key (conversation_id, relationship_id) references public.conversations (id, relationship_id) on delete cascade,
  unique (id, relationship_id),
  unique (conversation_id, sender_id, client_id),
  check (kind <> 'text' or deleted_at is not null or char_length(btrim(coalesce(body, ''))) > 0),
  check (deleted_at is null or body is null)
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc) where deleted_at is null;
create index messages_body_tsv_idx on public.messages using gin (body_tsv);
create index messages_reply_to_idx on public.messages (reply_to_id) where reply_to_id is not null;
create index messages_sender_idx on public.messages (sender_id);

create table public.conversation_members (
  conversation_id      uuid not null,
  relationship_id      uuid not null,
  user_id              uuid not null references public.profiles (id) on delete cascade,
  last_read_message_id uuid references public.messages (id) on delete set null,
  last_read_at         timestamptz,
  muted                boolean not null default false,
  primary key (conversation_id, user_id),
  foreign key (conversation_id, relationship_id) references public.conversations (id, relationship_id) on delete cascade
);
create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.message_attachments (
  id              uuid primary key default gen_random_uuid(),
  message_id      uuid not null,
  relationship_id uuid not null,
  storage_path    text not null,
  mime_type       text not null check (mime_type ~ '^(image|video|audio)/[a-z0-9.+-]+$'),
  size_bytes      integer not null check (size_bytes between 1 and 104857600),
  width           integer check (width > 0),
  height          integer check (height > 0),
  duration_ms     integer check (duration_ms >= 0),
  blurhash        text check (char_length(blurhash) <= 100),
  thumb_path      text,
  created_at      timestamptz not null default now(),
  foreign key (message_id, relationship_id) references public.messages (id, relationship_id) on delete cascade,
  -- Files live under {relationship_id}/{uploader_id}/..., so a path can only point into this couple's own folder.
  check (storage_path like relationship_id::text || '/%/%'),
  check (thumb_path is null or thumb_path like relationship_id::text || '/%/%')
);
create index message_attachments_message_idx on public.message_attachments (message_id);

create table public.message_reactions (
  message_id      uuid not null,
  relationship_id uuid not null,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  emoji           text not null check (char_length(emoji) between 1 and 16),
  created_at      timestamptz not null default now(),
  primary key (message_id, user_id, emoji),
  foreign key (message_id, relationship_id) references public.messages (id, relationship_id) on delete cascade
);

-- Triggers ----------------------------------------------------------------------------------------------------------

-- When a space becomes active it gets its conversation, and both people get their read-state row.
create function private.open_conversation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_conv uuid;
begin
  insert into public.conversations (relationship_id) values (new.id)
  on conflict (relationship_id) do nothing
  returning id into v_conv;
  if v_conv is null then return new; end if;
  insert into public.conversation_members (conversation_id, relationship_id, user_id)
  select v_conv, new.id, m.user_id from public.relationship_members m where m.relationship_id = new.id and m.left_at is null;
  return new;
end $$;
create trigger relationships_open_conversation after update of status on public.relationships
  for each row when (old.status = 'pending' and new.status = 'active') execute function private.open_conversation();

create function private.messages_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to_id is not null
     and not exists (select 1 from public.messages r where r.id = new.reply_to_id and r.conversation_id = new.conversation_id) then
    raise exception 'invalid_reply';
  end if;
  return new;
end $$;
create trigger messages_before_insert before insert on public.messages for each row execute function private.messages_before_insert();

create function private.messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at
   where id = new.conversation_id and (last_message_at is null or last_message_at < new.created_at);
  return new;
end $$;
create trigger messages_after_insert after insert on public.messages for each row execute function private.messages_after_insert();

-- Edits are allowed for 15 minutes; deleting is always allowed and blanks the message.
create function private.messages_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.deleted_at is not null then raise exception 'message_deleted'; end if;
  if new.deleted_at is not null then
    new.body := null;
    new.edited_at := old.edited_at;
    delete from public.message_attachments where message_id = old.id;
  elsif new.body is distinct from old.body then
    if old.kind = 'system' then raise exception 'read_only_column' using errcode = '42501'; end if;
    if now() - old.created_at > interval '15 minutes' then raise exception 'edit_window_closed'; end if;
    new.edited_at := now();
  end if;
  return new;
end $$;
create trigger messages_before_update before update on public.messages for each row execute function private.messages_before_update();
create trigger messages_immutable before update on public.messages for each row
  execute function public.forbid_column_change('id', 'conversation_id', 'relationship_id', '~sender_id', 'client_id', 'kind', '~reply_to_id', 'created_at');

-- A read pointer may only point at a message in the same conversation.
create function private.conversation_members_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.last_read_message_id is not null
     and not exists (select 1 from public.messages m where m.id = new.last_read_message_id and m.conversation_id = new.conversation_id) then
    raise exception 'invalid_read_pointer';
  end if;
  return new;
end $$;
create trigger conversation_members_before_update before update on public.conversation_members for each row
  execute function private.conversation_members_before_update();
create trigger conversation_members_immutable before update on public.conversation_members for each row
  execute function public.forbid_column_change('conversation_id', 'relationship_id', 'user_id');

revoke all on function private.open_conversation(), private.messages_before_insert(), private.messages_after_insert(),
  private.messages_before_update(), private.conversation_members_before_update() from public, anon, authenticated;

-- Row level security ------------------------------------------------------------------------------------------------

alter table public.conversations        enable row level security;
alter table public.messages             enable row level security;
alter table public.conversation_members enable row level security;
alter table public.message_attachments  enable row level security;
alter table public.message_reactions    enable row level security;

create policy conversations_select on public.conversations for select to authenticated using (public.can_read_relationship(relationship_id));

create policy messages_select on public.messages for select to authenticated using (public.can_read_relationship(relationship_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.is_member(relationship_id)
              and kind in ('text', 'image', 'video', 'voice', 'appreciation')   -- 'system' is written by the server only
              and deleted_at is null and edited_at is null);
create policy messages_update_own on public.messages for update to authenticated
  using (sender_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (sender_id = (select auth.uid()) and public.is_member(relationship_id));

create policy conversation_members_select on public.conversation_members for select to authenticated using (public.can_read_relationship(relationship_id));
create policy conversation_members_update_own on public.conversation_members for update to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));

create policy attachments_select on public.message_attachments for select to authenticated using (public.can_read_relationship(relationship_id));
create policy attachments_insert on public.message_attachments for insert to authenticated
  with check (public.is_member(relationship_id)
              and split_part(storage_path, '/', 2) = (select auth.uid())::text      -- the uploader's own folder
              and exists (select 1 from public.messages m
                           where m.id = message_id and m.sender_id = (select auth.uid()) and m.deleted_at is null));

create policy reactions_select on public.message_reactions for select to authenticated using (public.can_read_relationship(relationship_id));
create policy reactions_insert on public.message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy reactions_delete_own on public.message_reactions for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id));

revoke all on public.conversations, public.messages, public.conversation_members, public.message_attachments, public.message_reactions
  from anon, authenticated;
grant select on public.conversations, public.messages, public.conversation_members, public.message_attachments, public.message_reactions to authenticated;
-- Insert is granted per column, so a client can never set created_at, edited_at, deleted_at or an attachment's id.
grant insert (id, conversation_id, relationship_id, sender_id, client_id, kind, body, reply_to_id) on public.messages to authenticated;
grant insert (message_id, relationship_id, storage_path, mime_type, size_bytes, width, height, duration_ms, blurhash, thumb_path)
  on public.message_attachments to authenticated;
grant insert (message_id, relationship_id, user_id, emoji) on public.message_reactions to authenticated;
grant update (body, deleted_at) on public.messages to authenticated;
grant update (last_read_message_id, last_read_at, muted) on public.conversation_members to authenticated;
grant delete on public.message_reactions to authenticated;

-- Live updates: Postgres Changes respect RLS, so each person only receives rows they could select anyway.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.message_reactions, public.conversation_members;
  end if;
end $$;
