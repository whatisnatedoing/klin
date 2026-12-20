-- Reporting: tell us about something your partner sent or wrote, without them ever knowing.
--
-- docs/architecture/01-security-architecture.md section 9: admins operate the platform, they do not read couples' lives. A report therefore carries its
-- own evidence. The app builds it from the one item the reporter explicitly chose to report (a text excerpt, and for a photo or video a reference to
-- the file) and shows the reporter exactly what will be sent. Moderators review that evidence and nothing else. Nothing here gives an admin standing
-- access to messages, diaries, letters or storage: a moderator tool signs the referenced file with the server key for that one review.
--
--   user_reports   one row per report. Closed to every API role (RLS on, no policy, no grant): the reported partner can never read it, and the
--                  reporter reads only their own through my_reports(). Nothing about a report is ever sent to the partner, not even a notification.
--
-- Evidence shape (checked here, not just in the app):  {"v": 1, "text": "<= 2000 characters", "media": [{"bucket", "path", "kind"}]}
--   at most four media references, each of which must be a photo or video belonging to the thing reported (checked against the media tables), and
--   the whole evidence at most 8 KB. Unknown keys are refused.
--
-- Retention (docs/reporting-privacy-notes.md): when the reporter's account is purged their identity goes at once (reporter_id becomes null and the
-- clock `orphaned_at` starts) and the evidence is kept 90 days for abuse handling, then deleted. Closed reports are deleted a year after they were
-- closed, and a report nobody has looked at in a year is deleted too. The reported person's account being deleted only blanks reported_user_id.
-- A file referenced as evidence disappears with its space (30 days after it ends), so media evidence must be reviewed inside that time; text stays.

create table public.user_reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid references public.profiles (id) on delete set null,
  relationship_id  uuid references public.relationships (id) on delete set null,
  reported_user_id uuid references public.profiles (id) on delete set null,
  target_kind      text not null check (target_kind in ('message', 'memory', 'diary_entry', 'letter', 'photo', 'video', 'other')),
  target_id        uuid,
  reason           text not null check (reason in ('threats_or_abuse', 'harassment', 'unwanted_sexual_content', 'private_image_shared', 'hate', 'self_harm', 'spam_or_scam', 'other')),
  note             text check (note is null or char_length(note) between 1 and 500),
  evidence         jsonb not null check (jsonb_typeof(evidence) = 'object' and octet_length(evidence::text) <= 8192),
  status           text not null default 'open' check (status in ('open', 'in_review', 'resolved', 'dismissed')),
  resolution_note  text check (resolution_note is null or char_length(resolution_note) <= 1000),
  resolved_by      uuid,                       -- the moderator; the admin tables arrive with the admin app, so no foreign key yet
  resolved_at      timestamptz,
  orphaned_at      timestamptz,                -- set when the reporter's account is purged
  created_at       timestamptz not null default now(),
  check ((status in ('resolved', 'dismissed')) = (resolved_at is not null)),
  check (target_kind = 'other' or target_id is not null)
);
-- The same person reporting the same thing for the same reason while an earlier report is still open is one report.
create unique index user_reports_open_dedupe on public.user_reports (reporter_id, target_kind, target_id, reason)
  where status in ('open', 'in_review') and target_id is not null;
create index user_reports_reporter_idx on public.user_reports (reporter_id, created_at desc);
create index user_reports_reported_idx on public.user_reports (reported_user_id);
create index user_reports_relationship_idx on public.user_reports (relationship_id);
create index user_reports_queue_idx on public.user_reports (status, created_at) where status in ('open', 'in_review');

-- Deleting the reporter's account sets reporter_id to null through the foreign key; that is when the 90 days start.
create function private.user_reports_orphan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.reporter_id is not null and new.reporter_id is null and new.orphaned_at is null then new.orphaned_at := now(); end if;
  return new;
end $$;
create trigger user_reports_orphan before update of reporter_id on public.user_reports for each row execute function private.user_reports_orphan();
revoke all on function private.user_reports_orphan() from public, anon, authenticated;

alter table public.user_reports enable row level security;   -- no policy and no grant: only the functions below and the server key reach it
revoke all on public.user_reports from anon, authenticated;
grant select, insert, update, delete on public.user_reports to service_role;

-- Evidence shape ----------------------------------------------------------------------------------------------------------------------------------
-- True when the evidence has exactly the permitted shape. Whether each media reference belongs to the thing reported is checked in create_report.
create function private.report_evidence_ok(p_ev jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  m jsonb;
begin
  if p_ev is null or jsonb_typeof(p_ev) <> 'object' or octet_length(p_ev::text) > 8192 then return false; end if;
  if exists (select 1 from jsonb_object_keys(p_ev) k where k not in ('v', 'text', 'media')) then return false; end if;
  if p_ev -> 'v' is distinct from to_jsonb(1) then return false; end if;
  if p_ev ? 'text' and (jsonb_typeof(p_ev -> 'text') <> 'string' or char_length(p_ev ->> 'text') > 2000) then return false; end if;
  if p_ev ? 'media' then
    if jsonb_typeof(p_ev -> 'media') <> 'array' or jsonb_array_length(p_ev -> 'media') > 4 then return false; end if;
    for m in select * from jsonb_array_elements(p_ev -> 'media') loop
      if jsonb_typeof(m) <> 'object' or exists (select 1 from jsonb_object_keys(m) k where k not in ('bucket', 'path', 'kind')) then return false; end if;
      if jsonb_typeof(m -> 'bucket') is distinct from 'string' or jsonb_typeof(m -> 'path') is distinct from 'string' or jsonb_typeof(m -> 'kind') is distinct from 'string' then return false; end if;
      if (m ->> 'bucket') not in ('chat-media', 'memories', 'diary-media', 'letter-media', 'plan-media') then return false; end if;
      if (m ->> 'kind') not in ('image', 'video') or char_length(m ->> 'path') not between 3 and 300 then return false; end if;
    end loop;
  end if;
  return true;
end $$;

-- Whether the caller may report this thing in this space, and which files belong to it. The partner is the other member of the space.
-- The caller must be able to read what they report: a shared diary entry, a delivered letter, a message that is not deleted, and so on. Nothing the
-- caller could not already see can be reported, so a report cannot be used to probe for a partner's private diary or a sealed letter.
create function private.report_files(p_kind text, p_target uuid, p_rel uuid, p_partner uuid, p_uid uuid)
returns table (ok boolean, bucket text, path text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_kind = 'other' then return query select true, null::text, null::text; return; end if;

  if p_kind = 'message' then
    if exists (select 1 from public.messages m where m.id = p_target and m.relationship_id = p_rel and m.sender_id = p_partner and m.deleted_at is null) then
      return query select true, null::text, null::text;
      return query select true, 'chat-media'::text, a.storage_path from public.message_attachments a
                    where a.message_id = p_target and (a.mime_type like 'image/%' or a.mime_type like 'video/%');
    end if;
  elsif p_kind = 'memory' then
    -- A memory the caller wrote cannot be reported as the partner's. A photo the partner added to it is reported as a photo.
    if exists (select 1 from public.memories m where m.id = p_target and m.relationship_id = p_rel and m.author_id = p_partner) then
      return query select true, null::text, null::text;
      return query select true, 'memories'::text, a.storage_path from public.memory_media a
                    where a.memory_id = p_target and split_part(a.storage_path, '/', 2) = p_partner::text;
    end if;
  elsif p_kind = 'diary_entry' then
    if exists (select 1 from public.diary_entries e where e.id = p_target and e.relationship_id = p_rel and e.author_id = p_partner and e.visibility = 'shared') then
      return query select true, null::text, null::text;
      return query select true, 'diary-media'::text, a.storage_path from public.diary_media a where a.entry_id = p_target;
    end if;
  elsif p_kind = 'letter' then
    if exists (select 1 from public.letters l where l.id = p_target and l.relationship_id = p_rel and l.author_id = p_partner and l.recipient_id = p_uid
                  and l.deliver_at is not null and l.deliver_at <= now()) then
      return query select true, null::text, null::text;
      return query select true, 'letter-media'::text, a.storage_path from public.letter_media a where a.letter_id = p_target;
    end if;
  else   -- photo or video: the id of one media row, in any of the places a photo or video can live
    return query
      select true, 'chat-media'::text, a.storage_path from public.message_attachments a join public.messages m on m.id = a.message_id
       where a.id = p_target and a.relationship_id = p_rel and m.sender_id = p_partner and m.deleted_at is null
         and a.mime_type like (case p_kind when 'photo' then 'image/%' else 'video/%' end)
      union all
      select true, 'memories'::text, a.storage_path from public.memory_media a
       where a.id = p_target and a.relationship_id = p_rel and split_part(a.storage_path, '/', 2) = p_partner::text
         and a.kind = (case p_kind when 'photo' then 'image' else 'video' end)
      union all
      select true, 'diary-media'::text, a.storage_path from public.diary_media a
       where p_kind = 'photo' and a.id = p_target and a.relationship_id = p_rel and a.author_id = p_partner
         and exists (select 1 from public.diary_entries e where e.id = a.entry_id and e.visibility = 'shared')
      union all
      select true, 'letter-media'::text, a.storage_path from public.letter_media a join public.letters l on l.id = a.letter_id
       where p_kind = 'photo' and a.id = p_target and a.relationship_id = p_rel and a.author_id = p_partner and l.recipient_id = p_uid
         and l.deliver_at is not null and l.deliver_at <= now()
      union all
      select true, 'plan-media'::text, a.storage_path from public.bucket_item_media a
       where p_kind = 'photo' and a.id = p_target and a.relationship_id = p_rel and a.uploader_id = p_partner;
  end if;
end $$;

-- Report -------------------------------------------------------------------------------------------------------------------------------------------
-- p_relationship is the space; p_kind and p_target say what is reported (p_target is null only for 'other'); p_evidence is the snapshot the reporter chose.
-- Returns {ok: true, id, deduped}. An identical report that is still open is not made twice (deduped: true, same id). More than 10 reports in a day returns
-- {ok: false, reason: 'rate_limited'}. A space that ended less than 30 days ago can still be reported from.
-- Errors: not_found (not your space, or not something of your partner's that you can see), invalid_reason, invalid_note, invalid_evidence.
create function public.create_report(p_relationship uuid, p_kind text, p_target uuid, p_reason text, p_note text default null, p_evidence jsonb default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := (select auth.uid());
  v_partner uuid;
  v_note    text := nullif(btrim(p_note), '');
  v_ev      jsonb := coalesce(p_evidence, jsonb_build_object('v', 1));
  v_id      uuid;
  m         jsonb;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('message', 'memory', 'diary_entry', 'letter', 'photo', 'video', 'other') then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_reason is null or p_reason not in ('threats_or_abuse', 'harassment', 'unwanted_sexual_content', 'private_image_shared', 'hate', 'self_harm', 'spam_or_scam', 'other') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  if not private.report_evidence_ok(v_ev) then raise exception 'invalid_evidence' using errcode = '22023'; end if;
  if p_kind <> 'other' and (p_target is null or (not (v_ev ? 'text') and jsonb_array_length(coalesce(v_ev -> 'media', '[]')) = 0)) then
    raise exception 'invalid_evidence' using errcode = '22023';
  end if;
  if p_kind in ('photo', 'video') and jsonb_array_length(coalesce(v_ev -> 'media', '[]')) = 0 then raise exception 'invalid_evidence' using errcode = '22023'; end if;   -- a photo or video report carries the file
  if p_kind = 'other' and (v_ev ? 'media' or p_target is not null) then raise exception 'invalid_evidence' using errcode = '22023'; end if;

  if p_relationship is null or not public.can_read_relationship(p_relationship) then raise exception 'not_found' using errcode = 'P0002'; end if;
  select mm.user_id into v_partner from public.relationship_members mm where mm.relationship_id = p_relationship and mm.user_id <> v_uid limit 1;
  if v_partner is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  if not exists (select 1 from private.report_files(p_kind, p_target, p_relationship, v_partner, v_uid) f where f.ok) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- Every file in the evidence must be one of the files of the thing reported.
  for m in select * from jsonb_array_elements(coalesce(v_ev -> 'media', '[]')) loop
    if not exists (select 1 from private.report_files(p_kind, p_target, p_relationship, v_partner, v_uid) f
                    where f.path = m ->> 'path' and f.bucket = m ->> 'bucket') then
      raise exception 'invalid_evidence' using errcode = '22023';
    end if;
  end loop;

  select r.id into v_id from public.user_reports r
   where r.reporter_id = v_uid and r.target_kind = p_kind and r.target_id is not distinct from p_target and r.reason = p_reason
     and r.status in ('open', 'in_review')
     and (p_target is not null or r.evidence = v_ev);
  if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'deduped', true); end if;

  if not private.rate_limit_hit('report:' || v_uid, 10, interval '1 day') then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  begin
    insert into public.user_reports (reporter_id, relationship_id, reported_user_id, target_kind, target_id, reason, note, evidence)
    values (v_uid, p_relationship, v_partner, p_kind, p_target, p_reason, v_note, v_ev)
    returning id into v_id;
  exception when unique_violation then   -- two taps at once: the other one won
    select r.id into v_id from public.user_reports r
     where r.reporter_id = v_uid and r.target_kind = p_kind and r.target_id = p_target and r.reason = p_reason and r.status in ('open', 'in_review');
    return jsonb_build_object('ok', true, 'id', v_id, 'deduped', true);
  end;
  return jsonb_build_object('ok', true, 'id', v_id, 'deduped', false);
end $$;

-- The reporter's own reports: when, what kind, why and where it stands. Never the evidence, the resolution note or who was reported.
create function public.my_reports() returns table (id uuid, target_kind text, reason text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.target_kind, r.reason, r.status, r.created_at
    from public.user_reports r
   where r.reporter_id = (select auth.uid())
   order by r.created_at desc
   limit 100
$$;

-- For the scheduled job (see supabase/functions/README.md): reports of deleted reporters after 90 days, closed ones a year after closing, and any
-- report nobody has looked at for a year.
create function private.purge_old_reports() returns integer
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.user_reports
     where (orphaned_at is not null and orphaned_at <= now() - interval '90 days')
        or (resolved_at is not null and resolved_at <= now() - interval '1 year')
        or (resolved_at is null and created_at <= now() - interval '1 year')
    returning 1
  ) select count(*)::integer from gone
$$;

revoke all on function private.report_evidence_ok(jsonb), private.report_files(text, uuid, uuid, uuid, uuid), private.purge_old_reports()
  from public, anon, authenticated;
revoke all on function public.create_report(uuid, text, uuid, text, text, jsonb), public.my_reports() from public, anon;
grant execute on function public.create_report(uuid, text, uuid, text, text, jsonb), public.my_reports() to authenticated;
