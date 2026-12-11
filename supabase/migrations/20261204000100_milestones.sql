-- Milestones and the timeline. A milestone is a date that matters to the two of you: an anniversary, a first date, a birthday.
-- The app works out the countdown from the date. There are no reminders from here yet; those arrive with the scheduled sender.
-- The timeline is not a table: it is read from what already exists (memories, milestones, finished bucket items, shared past events).

create table public.milestones (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  author_id       uuid references public.profiles (id) on delete set null,
  kind            text not null default 'custom'
                  check (kind in ('anniversary', 'first_date', 'first_trip', 'birthday', 'engagement', 'wedding', 'achievement', 'custom')),
  title           text not null check (char_length(btrim(title)) between 1 and 80),
  note            text check (note is null or char_length(note) <= 300),
  on_date         date not null check (on_date between date '1900-01-01' and date '2199-12-31'),
  repeats_yearly  boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index milestones_rel_idx on public.milestones (relationship_id, on_date);
create index milestones_author_idx on public.milestones (author_id);

create trigger milestones_updated before update on public.milestones for each row execute function public.set_updated_at();
create trigger milestones_immutable before update on public.milestones for each row
  execute function public.forbid_column_change('id', 'relationship_id', '~author_id', 'created_at');

-- A sensible ceiling, so a runaway app cannot fill a space.
create function private.milestones_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.milestones where relationship_id = new.relationship_id) >= 60 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger milestones_cap before insert on public.milestones for each row execute function private.milestones_limit();
revoke all on function private.milestones_limit() from public, anon, authenticated;

alter table public.milestones enable row level security;
create policy milestones_select on public.milestones for select to authenticated using (public.can_read_relationship(relationship_id));
create policy milestones_insert on public.milestones for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy milestones_update on public.milestones for update to authenticated using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
create policy milestones_delete on public.milestones for delete to authenticated
  using (public.is_member(relationship_id) and (author_id is null or author_id = (select auth.uid())));
revoke all on public.milestones from anon, authenticated;
grant select on public.milestones to authenticated;
grant insert (relationship_id, author_id, kind, title, note, on_date, repeats_yearly) on public.milestones to authenticated;
grant update (kind, title, note, on_date, repeats_yearly) on public.milestones to authenticated;
grant delete on public.milestones to authenticated;
grant select, insert, update, delete on public.milestones to service_role;

-- The timeline ---------------------------------------------------------------------------------------------------------------------------------
-- Newest first. Security invoker, so every table underneath applies its own rules: you see only what you could already see.
-- Private calendar events, diary entries, moods and letters are left out on purpose; the timeline is the part of your story that is shared.
create function public.timeline(p_relationship uuid, p_limit integer default 60, p_offset integer default 0)
returns table (kind text, ref_id uuid, title text, detail text, on_date date)
language sql stable security invoker set search_path = '' as $$
  select * from (
    select 'memory'::text as kind, m.id as ref_id, coalesce(nullif(btrim(m.title), ''), 'A memory') as title, m.place_name as detail, m.happened_on as on_date
      from public.memories m where m.relationship_id = p_relationship
    union all
    select 'milestone', s.id, s.title, s.kind, s.on_date
      from public.milestones s where s.relationship_id = p_relationship
    union all
    select 'bucket', b.id, b.title, b.category, (b.completed_at at time zone 'UTC')::date
      from public.bucket_list_items b where b.relationship_id = p_relationship and b.completed_at is not null
    union all
    select 'event', e.id, e.title, null, e.starts_on
      from public.calendar_events e
     where e.relationship_id = p_relationship and e.visibility = 'shared' and e.recurrence is null and e.starts_on <= current_date
  ) t
  where public.can_read_relationship(p_relationship)
  order by t.on_date desc, t.kind, t.ref_id
  limit greatest(1, least(coalesce(p_limit, 60), 100)) offset greatest(0, coalesce(p_offset, 0))
$$;
revoke all on function public.timeline(uuid, integer, integer) from public, anon;
grant execute on function public.timeline(uuid, integer, integer) to authenticated;
