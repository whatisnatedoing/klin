-- Streaks: optional, and only when both of you say yes. Nothing here nags: the database never sends a streak notification,
-- a missed day does not take anything away (the best run is always recomputed from what happened), and what counts is the couple's choice.
--
--   streak_optins   one row per person who has said yes. Streaks run only while both people have a row. Either can leave at any time.
--   streak_settings what counts, how many days can be skipped without ending a run, and an optional pause. Either partner can change them.
--   streak_status() works the run out from the real activity. It returns totals and the dates that counted, never who did what.

create table public.streak_optins (
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (relationship_id, user_id)
);
create index streak_optins_user_idx on public.streak_optins (user_id);

create table public.streak_settings (
  relationship_id uuid primary key references public.relationships (id) on delete cascade,
  counts          text[] not null default array['question', 'mood', 'memory'],
  grace_days      smallint not null default 1 check (grace_days between 0 and 3),
  paused_from     date,
  paused_until    date,
  updated_at      timestamptz not null default now(),
  check (cardinality(counts) between 1 and 4 and counts <@ array['question', 'mood', 'memory', 'message']),
  check ((paused_from is null) = (paused_until is null)),
  check (paused_from is null or (paused_until >= paused_from and paused_until - paused_from <= 60))
);
create trigger streak_settings_updated before update on public.streak_settings for each row execute function public.set_updated_at();
create trigger streak_settings_immutable before update on public.streak_settings for each row execute function public.forbid_column_change('relationship_id');

alter table public.streak_optins enable row level security;
create policy streak_optins_select on public.streak_optins for select to authenticated using (public.can_read_relationship(relationship_id));
create policy streak_optins_insert on public.streak_optins for insert to authenticated with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy streak_optins_delete on public.streak_optins for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.streak_optins from anon, authenticated;
grant select on public.streak_optins to authenticated;
grant insert (relationship_id, user_id) on public.streak_optins to authenticated;
grant delete on public.streak_optins to authenticated;
grant select, insert, update, delete on public.streak_optins to service_role;

alter table public.streak_settings enable row level security;
create policy streak_settings_select on public.streak_settings for select to authenticated using (public.can_read_relationship(relationship_id));
create policy streak_settings_insert on public.streak_settings for insert to authenticated with check (public.is_member(relationship_id));
create policy streak_settings_update on public.streak_settings for update to authenticated using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
revoke all on public.streak_settings from anon, authenticated;
grant select on public.streak_settings to authenticated;
grant insert (relationship_id, counts, grace_days, paused_from, paused_until) on public.streak_settings to authenticated;
grant update (counts, grace_days, paused_from, paused_until) on public.streak_settings to authenticated;
grant select, insert, update, delete on public.streak_settings to service_role;

-- Leaving the space, or a space ending, ends the opt-in with it.
create function private.streak_optins_cleanup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.left_at is not null and old.left_at is null then
    delete from public.streak_optins where relationship_id = new.relationship_id and user_id = new.user_id;
  end if;
  return new;
end $$;
create trigger streak_optins_cleanup after update of left_at on public.relationship_members for each row execute function private.streak_optins_cleanup();
revoke all on function private.streak_optins_cleanup() from public, anon, authenticated;

-- The run ------------------------------------------------------------------------------------------------------------------------------------------
-- A day counts when either of you did one of the things you chose. "Either", so one person's quiet day never costs the other.
-- A run holds while the days missed between two counted days are no more than the grace you set; days inside a pause are forgiven.
-- Dates are UTC days. The caller's local date is accepted within a day of UTC today, as the daily question does.
create function public.streak_status(p_relationship uuid, p_today date)
returns table (mine boolean, partner boolean, counts text[], grace_days smallint, paused_from date, paused_until date,
               current_run integer, best_run integer, counted_today boolean, recent date[])
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_utc date := (now() at time zone 'utc')::date;
  v_counts text[] := array['question', 'mood', 'memory'];
  v_grace smallint := 1;
  v_pf date; v_pu date;
  v_mine boolean; v_partner boolean; v_active boolean;
  v_ref date; v_last date; v_missed integer; v_current integer := 0; v_best integer := 0; v_today_counted boolean := false; v_recent date[] := '{}';
begin
  if v_uid is null or not public.can_read_relationship(p_relationship) then return; end if;
  if p_today is null or p_today not between v_utc - 1 and v_utc + 1 then raise exception 'bad_date' using errcode = '22023'; end if;

  select s.counts, s.grace_days, s.paused_from, s.paused_until into v_counts, v_grace, v_pf, v_pu
    from public.streak_settings s where s.relationship_id = p_relationship;
  if not found then v_counts := array['question', 'mood', 'memory']; v_grace := 1; v_pf := null; v_pu := null; end if;

  select bool_or(o.user_id = v_uid), bool_or(o.user_id <> v_uid) into v_mine, v_partner from public.streak_optins o where o.relationship_id = p_relationship;
  v_mine := coalesce(v_mine, false); v_partner := coalesce(v_partner, false);
  v_active := v_mine and v_partner and exists (select 1 from public.relationships r where r.id = p_relationship and r.status = 'active');

  if v_active then
    v_ref := case when v_pf is not null and p_today between v_pf and v_pu then v_pf - 1 else p_today end;
    with members as (select m.user_id from public.relationship_members m where m.relationship_id = p_relationship and m.left_at is null),
    counted as (
      select rp.prompt_on as d from public.relationship_prompts rp join public.question_responses q on q.prompt_id = rp.id
       where rp.relationship_id = p_relationship and 'question' = any (v_counts)
      union select e.entry_on from public.mood_entries e where e.relationship_id = p_relationship and e.user_id in (select user_id from members) and 'mood' = any (v_counts)
      union select (y.created_at at time zone 'utc')::date from public.memories y where y.relationship_id = p_relationship and 'memory' = any (v_counts)
      union select (g.created_at at time zone 'utc')::date from public.messages g
             where g.relationship_id = p_relationship and g.deleted_at is null and g.sender_id in (select user_id from members) and 'message' = any (v_counts)
    ),
    d as (select distinct c.d from counted c where c.d <= p_today),
    pairs as (select d.d, lag(d.d) over (order by d.d) as prev from d),
    gaps as (
      select p.d, p.prev,
             case when p.prev is null then 0
                  else greatest(0, p.d - p.prev - 1) - case when v_pf is null then 0 else greatest(0, least(p.d - 1, v_pu) - greatest(p.prev + 1, v_pf) + 1) end end as missed
        from pairs p
    ),
    runs as (select g.d, sum(case when g.prev is null or g.missed > v_grace then 1 else 0 end) over (order by g.d) as run from gaps g),
    sizes as (select r.run, count(*) as n, max(r.d) as last_day from runs r group by r.run)
    select coalesce(max(s.n), 0), (select s2.n from sizes s2 order by s2.run desc limit 1), (select s3.last_day from sizes s3 order by s3.run desc limit 1)
      into v_best, v_current, v_last from sizes s;
    v_current := coalesce(v_current, 0);
    -- The latest run is still going only if the days missed since its last day, less any pause, are within the grace.
    v_missed := case when v_last is null then 0 else greatest(0, v_ref - v_last - 1) - case when v_pf is null then 0 else greatest(0, least(v_ref, v_pu) - greatest(v_last + 1, v_pf) + 1) end end;
    if v_last is null or v_missed > v_grace then v_current := 0; end if;
    -- Today and the last three weeks, for the little row of cells.
    with members as (select m.user_id from public.relationship_members m where m.relationship_id = p_relationship and m.left_at is null),
    counted as (
      select rp.prompt_on as d from public.relationship_prompts rp join public.question_responses q on q.prompt_id = rp.id
       where rp.relationship_id = p_relationship and 'question' = any (v_counts)
      union select e.entry_on from public.mood_entries e where e.relationship_id = p_relationship and e.user_id in (select user_id from members) and 'mood' = any (v_counts)
      union select (y.created_at at time zone 'utc')::date from public.memories y where y.relationship_id = p_relationship and 'memory' = any (v_counts)
      union select (g.created_at at time zone 'utc')::date from public.messages g
             where g.relationship_id = p_relationship and g.deleted_at is null and g.sender_id in (select user_id from members) and 'message' = any (v_counts)
    )
    select coalesce(array_agg(c.d order by c.d), '{}'), coalesce(bool_or(c.d = p_today), false) into v_recent, v_today_counted
      from (select distinct c0.d from counted c0 where c0.d between p_today - 20 and p_today) c;
  end if;

  return query select v_mine, v_partner, v_counts, v_grace, v_pf, v_pu, v_current, v_best, v_today_counted, v_recent;
end $$;
revoke all on function public.streak_status(uuid, date) from public, anon;
grant execute on function public.streak_status(uuid, date) to authenticated;
