-- 0020 little surprises: a short note for your partner that arrives later, or a reminder for yourself.
--
-- Rules that matter:
--  * Same idea as letters, smaller. A surprise has a time it arrives (`deliver_at`) and is simply "there" once `deliver_at <= now()`. The read
--    policy checks that clock, so it arrives on time even if every scheduled job is down. Until then only its author can see it: the partner
--    cannot tell one is waiting.
--  * There is one kind of row. A note for your partner is one where the recipient is the other member; a reminder is one where you are the
--    recipient. A reminder is never visible to your partner, before or after it is due.
--  * They are made through `schedule_surprise()` only. The clock is the database's: a time already past is refused, and so is one over a year away.
--  * Nothing is edited. Before it arrives the author can throw it away; after, a note stays (like a letter), and a reminder can still be deleted
--    by the person it is for, who is its author.
--  * The partner is told once, at the arrival time, that a surprise is waiting, never what it says. A reminder to yourself shows its words only
--    if you have previews on.
--  * A sensible ceiling: 30 waiting at once per person.

create table public.surprises (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  recipient_id    uuid not null references public.profiles (id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 280),
  deliver_at      timestamptz not null,
  created_at      timestamptz not null default now(),
  foreign key (relationship_id, author_id) references public.relationship_members (relationship_id, user_id) on delete cascade,
  foreign key (relationship_id, recipient_id) references public.relationship_members (relationship_id, user_id) on delete cascade
);
create index surprises_author_idx on public.surprises (author_id, deliver_at desc);
create index surprises_recipient_idx on public.surprises (recipient_id, deliver_at desc);

alter table public.surprises enable row level security;
create policy surprises_select on public.surprises for select to authenticated
  using (public.can_read_relationship(relationship_id)
    and (author_id = (select auth.uid()) or (recipient_id = (select auth.uid()) and deliver_at <= now())));
create policy surprises_delete on public.surprises for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_member(relationship_id) and (deliver_at > now() or recipient_id = author_id));

revoke all on public.surprises from anon, authenticated;
grant select, delete on public.surprises to authenticated;
grant select, insert, update, delete on public.surprises to service_role;

alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment', 'letter_delivered', 'bucket_new', 'bucket_done', 'song_new', 'surprise_delivered'));

-- Take back a surprise that has not been sent yet and its queued notification goes too.
create function private.surprises_unqueue() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_outbox where dedupe_key = 'surprise:' || old.id::text and sent_at is null;
  return old;
end $$;
create trigger surprises_unqueue after delete on public.surprises for each row execute function private.surprises_unqueue();
revoke all on function private.surprises_unqueue() from public, anon, authenticated;

-- Leave a note for your partner (p_for_me false) or a reminder for yourself (true), to arrive at p_at.
create function public.schedule_surprise(p_relationship uuid, p_for_me boolean, p_body text, p_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_to uuid;
  v_id uuid;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_uid is null or not public.is_member(p_relationship) then raise exception 'not_found' using errcode = '42501'; end if;
  v_to := case when p_for_me then v_uid else private.partner_of(p_relationship, v_uid) end;
  if v_to is null then raise exception 'not_found' using errcode = '42501'; end if;
  if p_at is null or p_at <= now() or p_at > now() + interval '1 year' then raise exception 'invalid_date' using errcode = '23514'; end if;
  if (select count(*) from public.surprises s where s.author_id = v_uid and s.relationship_id = p_relationship and s.deliver_at > now()) >= 30 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;

  insert into public.surprises (relationship_id, author_id, recipient_id, body, deliver_at) values (p_relationship, v_uid, v_to, v_body, p_at) returning id into v_id;

  if p_for_me then
    perform private.enqueue_push(v_uid, 'reminder', 'Reminder', case when private.wants_preview(v_uid) then left(v_body, 140) else 'A reminder you set.' end,
      jsonb_build_object('t', 'surprise', 'id', v_id), 'surprise:' || v_id::text, p_at);
  else
    perform private.enqueue_push(v_to, 'surprise_delivered', private.name_for(v_to, v_uid, p_relationship), 'Left you a little surprise.',
      jsonb_build_object('t', 'surprise', 'id', v_id), 'surprise:' || v_id::text, p_at);
  end if;
  return v_id;
end $$;
revoke all on function public.schedule_surprise(uuid, boolean, text, timestamptz) from public, anon;
grant execute on function public.schedule_surprise(uuid, boolean, text, timestamptz) to authenticated;
