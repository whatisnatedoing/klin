-- 0013 letters: write to your partner now, or seal it to arrive later.
--
-- Rules that matter (docs/KLIN-master-prompt.md 7.9, claims register row 4):
--  * A letter is a draft (only its author sees it), sealed for a time (still only its author sees it), or delivered (its author and its
--    recipient see it). "Delivered" is not a column that a job flips: it is simply `deliver_at <= now()`, checked by the read policy,
--    so a letter appears on time even if every scheduled job is down. The recipient cannot tell that a sealed letter exists.
--  * Once delivered a letter cannot be edited or taken back. Before that the author can change it, move its date, or unseal it to a draft.
--  * Nothing the author can set decides when it arrives: `seal_letter` uses the database clock and refuses dates over ten years away.
--  * Opening and archiving are each person's own business. `letter_marks` holds one private row per person per letter, so the author
--    never learns whether, or when, a letter was opened.
--  * Letters are deleted with either person's account.
--  * Photos are not part of this migration (same storage reason as the diary) and come in a later step.
--  * The recipient is told once, at the delivery time, that a letter arrived, never what it says.

create table public.letters (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  recipient_id    uuid not null references public.profiles (id) on delete cascade,
  subject         text check (subject is null or char_length(btrim(subject)) between 1 and 120),
  body            text not null check (char_length(btrim(body)) between 1 and 20000),
  occasion        text check (occasion is null or occasion in ('anniversary', 'birthday', 'thank_you', 'sorry', 'just_because')),
  deliver_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (relationship_id, author_id) references public.relationship_members (relationship_id, user_id) on delete cascade,
  foreign key (relationship_id, recipient_id) references public.relationship_members (relationship_id, user_id) on delete cascade,
  check (author_id <> recipient_id)
);
create index letters_author_idx on public.letters (author_id, created_at desc);
create index letters_recipient_idx on public.letters (recipient_id, deliver_at desc) where deliver_at is not null;

create table public.letter_marks (
  letter_id  uuid not null references public.letters (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  read_at    timestamptz,
  archived   boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (letter_id, user_id)
);
create index letter_marks_user_idx on public.letter_marks (user_id);

create trigger letters_updated before update on public.letters for each row execute function public.set_updated_at();
create trigger letters_immutable before update on public.letters for each row
  execute function public.forbid_column_change('id', 'relationship_id', 'author_id', 'recipient_id', 'created_at');
create trigger letter_marks_updated before update on public.letter_marks for each row execute function public.set_updated_at();
create trigger letter_marks_immutable before update on public.letter_marks for each row
  execute function public.forbid_column_change('letter_id', 'user_id');

-- Words cannot change once the letter has arrived.
create function private.letters_lock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.deliver_at is not null and old.deliver_at <= now() then raise exception 'letter_delivered' using errcode = '23514'; end if;
  return new;
end $$;
create trigger letters_lock before update of subject, body, occasion on public.letters for each row execute function private.letters_lock();
revoke all on function private.letters_lock() from public, anon, authenticated;

alter table public.letters enable row level security;
alter table public.letter_marks enable row level security;

create policy letters_select on public.letters for select to authenticated
  using (public.can_read_relationship(relationship_id)
    and (author_id = (select auth.uid()) or (recipient_id = (select auth.uid()) and deliver_at is not null and deliver_at <= now())));
create policy letters_insert on public.letters for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id) and deliver_at is null);
create policy letters_update on public.letters for update to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
-- Only a letter that has not arrived can be thrown away.
create policy letters_delete on public.letters for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id) and (deliver_at is null or deliver_at > now()));

-- A mark is yours alone, and only for a letter you can read right now.
create policy letter_marks_select on public.letter_marks for select to authenticated using (user_id = (select auth.uid()));
create policy letter_marks_insert on public.letter_marks for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.letters l where l.id = letter_id));
create policy letter_marks_update on public.letter_marks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from public.letters l where l.id = letter_id));

revoke all on public.letters, public.letter_marks from anon, authenticated;
grant select on public.letters, public.letter_marks to authenticated;
grant insert (relationship_id, author_id, recipient_id, subject, body, occasion) on public.letters to authenticated;
grant update (subject, body, occasion) on public.letters to authenticated;
grant delete on public.letters to authenticated;
grant insert (letter_id, user_id, read_at, archived) on public.letter_marks to authenticated;
grant update (read_at, archived) on public.letter_marks to authenticated;
grant select, insert, update, delete on public.letters, public.letter_marks to service_role;

-- Sealing -----------------------------------------------------------------------------------------------------------------------
alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment', 'letter_delivered'));

-- Seal a letter for a time (null means now). The database clock decides: a time already past means now, and a time over ten years away is refused.
-- The recipient is queued one notification for the moment of delivery. Moving the date replaces it; unsealing removes it.
create function public.seal_letter(p_letter uuid, p_at timestamptz default null) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  l public.letters;
  v_at timestamptz;
begin
  select * into l from public.letters where id = p_letter and author_id = v_uid;
  if not found or not public.is_member(l.relationship_id) then raise exception 'letter_not_found' using errcode = '42501'; end if;
  if l.deliver_at is not null and l.deliver_at <= now() then raise exception 'letter_delivered' using errcode = '23514'; end if;
  v_at := greatest(coalesce(p_at, now()), now());
  if v_at > now() + interval '10 years' then raise exception 'invalid_date' using errcode = '23514'; end if;
  update public.letters set deliver_at = v_at where id = l.id;
  delete from public.push_outbox where user_id = l.recipient_id and dedupe_key = 'letter:' || l.id::text and sent_at is null;
  perform private.enqueue_push(l.recipient_id, 'letter_delivered', private.name_for(l.recipient_id, l.author_id, l.relationship_id), 'Sent you a letter.',
    jsonb_build_object('t', 'letter', 'id', l.id), 'letter:' || l.id::text, v_at);
  return v_at;
end $$;

create function public.unseal_letter(p_letter uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  l public.letters;
begin
  select * into l from public.letters where id = p_letter and author_id = v_uid;
  if not found or not public.is_member(l.relationship_id) then raise exception 'letter_not_found' using errcode = '42501'; end if;
  if l.deliver_at is not null and l.deliver_at <= now() then raise exception 'letter_delivered' using errcode = '23514'; end if;
  update public.letters set deliver_at = null where id = l.id;
  delete from public.push_outbox where user_id = l.recipient_id and dedupe_key = 'letter:' || l.id::text and sent_at is null;
end $$;
revoke all on function public.seal_letter(uuid, timestamptz), public.unseal_letter(uuid) from public, anon;
grant execute on function public.seal_letter(uuid, timestamptz), public.unseal_letter(uuid) to authenticated;
