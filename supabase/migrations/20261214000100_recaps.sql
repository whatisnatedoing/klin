-- Recaps: a short look back over a stretch of days, made only from what you share.
--
-- Counts of things the two of you made or did together. It never reads what was said: no message text, no diary entries, no moods, no letters, no private
-- events, and no count of who wrote more. A recap is worked out when it is opened and nothing is stored, so there is nothing extra to keep or delete.
-- Security invoker: every table underneath applies its own rules, and a space that has ended can still be recapped during its 30 days of reading.
create function public.recap(p_relationship uuid, p_from date, p_to date)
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
