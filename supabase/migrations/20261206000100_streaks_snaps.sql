-- Snaps: photos and videos sent in the chat and kept there (nothing disappears), and a way for a streak to need both of you.
--
--   send_media_message()  one photo or video, stored with its message in one step, so your partner never sees a half-sent message.
--   streak "snap"         counts a photo or video in the chat (with its file attached) as an activity.
--   streak needs_both     when on, a day counts only if each of you did one of the things you chose. Off by default: "either of us" stays the gentle way.
--
-- Mood cannot be chosen together with "both of us": with "both", you can tell whether your partner has done today's thing yet, and a private
-- mood entry should not be something you can see the shape of. The database refuses the combination, and streak_status() never looks at mood in that case.

-- A message with a photo or a video ---------------------------------------------------------------------------------------------------------------------
-- Runs as the caller, so every row-level rule on messages and message_attachments applies exactly as if the app had inserted the rows itself.
-- Sending the same id twice stores it once.
create function public.send_media_message(
  p_id uuid, p_relationship uuid, p_kind public.message_kind, p_reply_to uuid,
  p_storage_path text, p_mime_type text, p_size_bytes integer,
  p_width integer default null, p_height integer default null, p_duration_ms integer default null, p_thumb_path text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_kind not in ('image', 'video') then raise exception 'bad_media' using errcode = '22023'; end if;
  if p_mime_type !~ ('^' || p_kind::text || '/[a-z0-9.+-]+$') then raise exception 'bad_media' using errcode = '22023'; end if;
  if p_size_bytes is null or p_size_bytes < 1 or p_size_bytes > 52428800 then raise exception 'bad_media' using errcode = '22023'; end if;
  if p_kind = 'video' and p_duration_ms is not null and p_duration_ms > 60000 then raise exception 'bad_media' using errcode = '22023'; end if;

  select c.id into v_conv from public.conversations c where c.relationship_id = p_relationship;
  if v_conv is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  insert into public.messages (id, conversation_id, relationship_id, sender_id, client_id, kind, body, reply_to_id)
  values (p_id, v_conv, p_relationship, v_uid, p_id, p_kind, null, p_reply_to)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then return p_id; end if;      -- an earlier try already got through: its attachment went in with it

  insert into public.message_attachments (message_id, relationship_id, storage_path, mime_type, size_bytes, width, height, duration_ms, thumb_path)
  values (v_id, p_relationship, p_storage_path, p_mime_type, p_size_bytes, p_width, p_height, p_duration_ms, p_thumb_path);
  return v_id;
end $$;
revoke all on function public.send_media_message(uuid, uuid, public.message_kind, uuid, text, text, integer, integer, integer, integer, text) from public, anon;
grant execute on function public.send_media_message(uuid, uuid, public.message_kind, uuid, text, text, integer, integer, integer, integer, text) to authenticated;

-- The push for a photo or a video says so, rather than "a message".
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
      when new.kind = 'text' and private.wants_preview(v_to) then left(new.body, 140)
      when new.kind = 'image' and private.wants_preview(v_to) then 'Sent you a photo'
      when new.kind = 'video' and private.wants_preview(v_to) then 'Sent you a video'
      else 'Sent you a message' end,
    jsonb_build_object('t', 'message'));
  return new;
end $$;

-- Streak settings ---------------------------------------------------------------------------------------------------------------------------------------
alter table public.streak_settings add column needs_both boolean not null default false;
grant insert (needs_both) on public.streak_settings to authenticated;
grant update (needs_both) on public.streak_settings to authenticated;

do $$
declare r record;
begin
  for r in select c.conname from pg_constraint c
            where c.conrelid = 'public.streak_settings'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%cardinality%' loop
    execute format('alter table public.streak_settings drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.streak_settings
  add constraint streak_settings_counts_known check (cardinality(counts) between 1 and 5 and counts <@ array['question', 'mood', 'memory', 'message', 'snap']),
  add constraint streak_settings_no_mood_with_both check (not needs_both or not ('mood' = any (counts)));

-- What each of you did, by day --------------------------------------------------------------------------------------------------------------------------
-- Private: the app never calls this. It lists (UTC day, person) for the activities chosen, only for people still in the space.
-- "message" is any message you wrote; "snap" is a photo or video with its file attached.
create function private.streak_acts(p_relationship uuid, p_counts text[]) returns table (d date, u uuid)
language sql stable security definer set search_path = '' as $$
  with members as (select m.user_id from public.relationship_members m where m.relationship_id = p_relationship and m.left_at is null)
  select rp.prompt_on, q.user_id from public.relationship_prompts rp join public.question_responses q on q.prompt_id = rp.id
   where rp.relationship_id = p_relationship and 'question' = any (p_counts) and q.user_id in (select user_id from members)
  union all
  select e.entry_on, e.user_id from public.mood_entries e
   where e.relationship_id = p_relationship and 'mood' = any (p_counts) and e.user_id in (select user_id from members)
  union all
  select (y.created_at at time zone 'utc')::date, y.author_id from public.memories y
   where y.relationship_id = p_relationship and 'memory' = any (p_counts) and y.author_id in (select user_id from members)
  union all
  select (g.created_at at time zone 'utc')::date, g.sender_id from public.messages g
   where g.relationship_id = p_relationship and g.deleted_at is null and g.sender_id in (select user_id from members)
     and (('message' = any (p_counts))
          or ('snap' = any (p_counts) and g.kind in ('image', 'video') and exists (select 1 from public.message_attachments a where a.message_id = g.id)))
$$;
revoke all on function private.streak_acts(uuid, text[]) from public, anon, authenticated;

-- The run -----------------------------------------------------------------------------------------------------------------------------------------------
-- Same rules as before. The one new thing: with needs_both, a day counts only when each person still in the space did something that counts.
-- mine_today and partner_today are filled in only then (otherwise null), so "either of us" still never says who did what.
drop function public.streak_status(uuid, date);
create function public.streak_status(p_relationship uuid, p_today date)
returns table (mine boolean, partner boolean, counts text[], grace_days smallint, paused_from date, paused_until date,
               current_run integer, best_run integer, counted_today boolean, recent date[],
               needs_both boolean, mine_today boolean, partner_today boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_utc date := (now() at time zone 'utc')::date;
  v_counts text[] := array['question', 'mood', 'memory'];
  v_grace smallint := 1;
  v_both boolean := false;
  v_pf date; v_pu date;
  v_mine boolean; v_partner boolean; v_active boolean;
  v_members integer;
  v_days date[] := '{}';
  v_ref date; v_last date; v_missed integer; v_current integer := 0; v_best integer := 0; v_today_counted boolean := false; v_recent date[] := '{}';
  v_mine_today boolean; v_partner_today boolean;
begin
  if v_uid is null or not public.can_read_relationship(p_relationship) then return; end if;
  if p_today is null or p_today not between v_utc - 1 and v_utc + 1 then raise exception 'bad_date' using errcode = '22023'; end if;

  select s.counts, s.grace_days, s.paused_from, s.paused_until, s.needs_both into v_counts, v_grace, v_pf, v_pu, v_both
    from public.streak_settings s where s.relationship_id = p_relationship;
  if not found then v_counts := array['question', 'mood', 'memory']; v_grace := 1; v_pf := null; v_pu := null; v_both := false; end if;

  select bool_or(o.user_id = v_uid), bool_or(o.user_id <> v_uid) into v_mine, v_partner from public.streak_optins o where o.relationship_id = p_relationship;
  v_mine := coalesce(v_mine, false); v_partner := coalesce(v_partner, false);
  v_active := v_mine and v_partner and exists (select 1 from public.relationships r where r.id = p_relationship and r.status = 'active');

  if v_active then
    v_ref := case when v_pf is not null and p_today between v_pf and v_pu then v_pf - 1 else p_today end;
    select count(*)::integer into v_members from public.relationship_members m where m.relationship_id = p_relationship and m.left_at is null;

    -- The days that count.
    select coalesce(array_agg(x.d order by x.d), '{}') into v_days from (
      select a.d from private.streak_acts(p_relationship, v_counts) a where a.d <= p_today
       group by a.d having (not v_both) or count(distinct a.u) >= v_members) x;

    with d as (select unnest(v_days) as d),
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
    select coalesce(array_agg(x order by x), '{}') into v_recent from unnest(v_days) x where x between p_today - 20 and p_today;
    v_today_counted := p_today = any (v_days);

    if v_both then
      select coalesce(bool_or(a.u = v_uid), false), coalesce(bool_or(a.u <> v_uid), false) into v_mine_today, v_partner_today
        from private.streak_acts(p_relationship, v_counts) a where a.d = p_today;
    end if;
  end if;

  return query select v_mine, v_partner, v_counts, v_grace, v_pf, v_pu, v_current, v_best, v_today_counted, v_recent,
                      v_both, v_mine_today, v_partner_today;
end $$;
revoke all on function public.streak_status(uuid, date) from public, anon;
grant execute on function public.streak_status(uuid, date) to authenticated;
