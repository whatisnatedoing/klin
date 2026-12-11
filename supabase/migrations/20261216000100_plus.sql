-- Klin Plus: what you pay for, who it covers, and the limits that come with each plan.
--
-- Free is meant to be genuinely useful: everything in the app works on it. Plus raises four limits, and nothing else is held back:
--   memory storage        1 GB       ->  25 GB
--   albums                5          ->  20
--   recap length          ~2 months  ->  a year (past year, "our year")
--   (assistant messages a day are in the table for later and are not used yet)
-- Either partner's Plus covers both of you (decision D2). The two of you are asked once, and whoever buys, the space is on Plus.
--
-- Money is handled by the app stores and RevenueCat. This database only learns the result: the revenuecat-webhook function calls
-- apply_subscription_event(), the only way a subscription row is written. Nobody, including the person who bought it, can write the table.
-- Whether a space is on Plus is worked out on the spot from those rows (is_plus) rather than stored, so it ends by itself on the day a
-- subscription runs out, with no job needed to notice.

create table public.plan_limits (
  plan                text primary key check (plan in ('free', 'plus')),
  memory_storage_mb   integer not null check (memory_storage_mb > 0),
  albums_max          integer not null check (albums_max > 0),
  recap_days_max      integer not null check (recap_days_max between 1 and 366),
  ai_messages_per_day integer not null check (ai_messages_per_day >= 0)
);
insert into public.plan_limits values ('free', 1024, 5, 62, 10), ('plus', 25600, 20, 366, 100);
alter table public.plan_limits enable row level security;
create policy plan_limits_read on public.plan_limits for select to authenticated using (true);
revoke all on public.plan_limits from anon, authenticated;
grant select on public.plan_limits to authenticated;
grant select, insert, update, delete on public.plan_limits to service_role;

create table public.subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  entitlement        text not null default 'plus' check (entitlement = 'plus'),
  product_id         text not null check (char_length(product_id) between 1 and 200),
  store              text not null check (store in ('app_store', 'play_store', 'promotional', 'other')),
  status             text not null check (status in ('trial', 'active', 'grace', 'billing_retry', 'cancelled', 'expired', 'refunded')),
  current_period_end timestamptz not null,
  cancelled_at       timestamptz,
  environment        text not null default 'production' check (environment in ('production', 'sandbox')),
  last_event_id      text not null,
  last_event_type    text not null,
  last_event_at      timestamptz not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, entitlement)
);
create trigger subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();
alter table public.subscriptions enable row level security;
-- You can see your own subscription and nobody else's. Your partner learns only "covered by your partner" through my_plan().
create policy subscriptions_select on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;

-- A subscription gives access while it has time left. Cancelled means "will not renew", and still lasts to the end of what was paid for.
create function private.sub_live(p_status text, p_end timestamptz) returns boolean
language sql stable set search_path = '' as $$ select p_status in ('trial', 'active', 'grace', 'billing_retry', 'cancelled') and p_end > now() $$;

create function private.is_plus(p_relationship uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.relationship_members m join public.subscriptions s on s.user_id = m.user_id
     where m.relationship_id = p_relationship and m.left_at is null and private.sub_live(s.status, s.current_period_end))
$$;

create function private.limit_of(p_relationship uuid, p_key text) returns bigint
language sql stable security definer set search_path = '' as $$
  select case p_key when 'memory_storage_mb' then l.memory_storage_mb when 'albums_max' then l.albums_max
                    when 'recap_days_max' then l.recap_days_max when 'ai_messages_per_day' then l.ai_messages_per_day end::bigint
    from public.plan_limits l where l.plan = case when private.is_plus(p_relationship) then 'plus' else 'free' end
$$;
revoke all on function private.sub_live(text, timestamptz), private.is_plus(uuid), private.limit_of(uuid, text) from public, anon, authenticated;

-- What the app shows on the Plus screen. Either of you can ask about your own space, and only that.
create function public.my_plan(p_relationship uuid)
returns table (plan text, plus_until timestamptz, covered_by text, memory_used_bytes bigint, memory_limit_bytes bigint, albums_used integer, albums_max integer, recap_days_max integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_mine timestamptz;
  v_hers timestamptz;
begin
  if v_uid is null or not public.can_read_relationship(p_relationship) then raise exception 'not_found' using errcode = '42501'; end if;
  select max(s.current_period_end) filter (where s.user_id = v_uid), max(s.current_period_end) filter (where s.user_id <> v_uid)
    into v_mine, v_hers
    from public.relationship_members m join public.subscriptions s on s.user_id = m.user_id
   where m.relationship_id = p_relationship and m.left_at is null and private.sub_live(s.status, s.current_period_end);
  return query select
    case when v_mine is not null or v_hers is not null then 'plus' else 'free' end,
    greatest(v_mine, v_hers),
    case when v_mine is not null then 'you' when v_hers is not null then 'partner' else null end,
    (select coalesce(sum(mm.size_bytes), 0) from public.memory_media mm where mm.relationship_id = p_relationship)::bigint,
    private.limit_of(p_relationship, 'memory_storage_mb') * 1048576,
    (select count(*) from public.albums a where a.relationship_id = p_relationship)::integer,
    private.limit_of(p_relationship, 'albums_max')::integer,
    private.limit_of(p_relationship, 'recap_days_max')::integer;
end $$;
revoke all on function public.my_plan(uuid) from public, anon;
grant execute on function public.my_plan(uuid) to authenticated;

-- The one way a subscription is written: the webhook, as the service role. Events can arrive late or twice. An event older than the one
-- already applied, or the same event again, changes nothing and returns false.
create function public.apply_subscription_event(
  p_user uuid, p_product text, p_store text, p_status text, p_period_end timestamptz, p_cancelled_at timestamptz,
  p_event_id text, p_event_type text, p_event_at timestamptz, p_environment text
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not exists (select 1 from public.profiles where id = p_user) then return false; end if;
  insert into public.subscriptions as s (user_id, entitlement, product_id, store, status, current_period_end, cancelled_at, environment, last_event_id, last_event_type, last_event_at)
  values (p_user, 'plus', p_product, p_store, p_status, p_period_end, p_cancelled_at, coalesce(p_environment, 'production'), p_event_id, p_event_type, p_event_at)
  on conflict (user_id, entitlement) do update
     set product_id = excluded.product_id, store = excluded.store, status = excluded.status, current_period_end = excluded.current_period_end,
         cancelled_at = excluded.cancelled_at, environment = excluded.environment, last_event_id = excluded.last_event_id,
         last_event_type = excluded.last_event_type, last_event_at = excluded.last_event_at
   where s.last_event_at < excluded.last_event_at and s.last_event_id <> excluded.last_event_id;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.apply_subscription_event(uuid, text, text, text, timestamptz, timestamptz, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.apply_subscription_event(uuid, text, text, text, timestamptz, timestamptz, text, text, timestamptz, text) to service_role;

-- The limits ----------------------------------------------------------------------------------------------------------------------------------
create index if not exists memory_media_relationship_idx on public.memory_media (relationship_id);

create or replace function private.memory_media_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select coalesce(sum(m.size_bytes), 0) from public.memory_media m where m.relationship_id = new.relationship_id) + new.size_bytes
       > private.limit_of(new.relationship_id, 'memory_storage_mb') * 1048576 then
    raise exception 'storage_full' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.memory_media_limit() from public, anon, authenticated;
create trigger memory_media_limit before insert on public.memory_media for each row execute function private.memory_media_limit();

create or replace function private.albums_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.albums a where a.relationship_id = new.relationship_id) >= private.limit_of(new.relationship_id, 'albums_max') then
    raise exception 'albums_full' using errcode = '23514';
  end if;
  return new;
end $$;

-- Recaps: a stretch longer than the plan allows asks for Plus. (Same function as before with one more check.)
create or replace function public.recap(p_relationship uuid, p_from date, p_to date)
returns table (
  memories integer, photos integer, videos integer, hearted integer, bucket_done integer, places_visited integer,
  shared_events integer, milestones integer, messages integer, days_talked integer,
  top_memory_id uuid, top_memory_title text
)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.can_read_relationship(p_relationship) then raise exception 'not_found' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 or p_to > current_date + 1 or p_from < date '2000-01-01' then
    raise exception 'invalid_date' using errcode = '23514';
  end if;
  -- A stretch of about two months is free. A year, or "our year", is Klin Plus.
  if p_to - p_from + 1 > (select p.recap_days_max from public.my_plan(p_relationship) p) then raise exception 'plus_required' using errcode = '42501'; end if;
  return query
  with m as (select x.id, x.title from public.memories x where x.relationship_id = p_relationship and x.happened_on between p_from and p_to),
       hearts as (select f.memory_id, count(*) as n from public.memory_favourites f join m on m.id = f.memory_id group by f.memory_id),
       msg as (select (g.created_at at time zone 'UTC')::date as d from public.messages g
                where g.relationship_id = p_relationship and g.deleted_at is null and g.kind <> 'system'
                  and (g.created_at at time zone 'UTC')::date between p_from and p_to)
  select
    (select count(*) from m)::integer,
    (select count(*) from public.memory_media mm join m on m.id = mm.memory_id where mm.kind = 'image')::integer,
    (select count(*) from public.memory_media mm join m on m.id = mm.memory_id where mm.kind = 'video')::integer,
    (select count(*) from hearts)::integer,
    (select count(*) from public.bucket_list_items b where b.relationship_id = p_relationship and b.completed_at is not null
        and (b.completed_at at time zone 'UTC')::date between p_from and p_to)::integer,
    (select count(*) from public.places p where p.relationship_id = p_relationship and p.visited_on between p_from and p_to)::integer,
    (select count(*) from public.calendar_events e where e.relationship_id = p_relationship and e.visibility = 'shared' and e.recurrence is null
        and e.starts_on between p_from and least(p_to, current_date))::integer,
    (select count(*) from public.milestones s where s.relationship_id = p_relationship and s.on_date between p_from and p_to)::integer,
    (select count(*) from msg)::integer,
    (select count(distinct d) from msg)::integer,
    (select h.memory_id from hearts h join m on m.id = h.memory_id order by h.n desc, m.id limit 1),
    (select coalesce(nullif(btrim(m.title), ''), 'A memory') from hearts h join m on m.id = h.memory_id order by h.n desc, m.id limit 1);
end $$;
revoke all on function public.recap(uuid, date, date) from public, anon;
grant execute on function public.recap(uuid, date, date) to authenticated;
