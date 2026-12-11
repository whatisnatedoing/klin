-- Long-distance mode needs no new table: the switch (`relationships.long_distance_mode`) and each person's time zone (`profiles.timezone`) exist already.
-- The one thing it adds is "the next visit", which is a milestone of a new kind, so it shows up in Milestones and the timeline like any other date.
do $$
declare r record;
begin
  for r in select c.conname from pg_constraint c
            where c.conrelid = 'public.milestones'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%first_trip%' loop
    execute format('alter table public.milestones drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.milestones add constraint milestones_kind_known
  check (kind in ('anniversary', 'first_date', 'first_trip', 'visit', 'birthday', 'engagement', 'wedding', 'achievement', 'custom'));
