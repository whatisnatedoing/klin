-- 0004 account lifecycle: delete with a grace period, restore, and the lists the purge job works from.
--
-- J11 / decision D3: asking to delete an account disables it at once and schedules the purge for 14 days later
-- (immediately for an account that never finished onboarding, which is how an under-age sign-up is discarded).
-- Signing in during the grace period lets the person restore it. The space ends the moment deletion is requested,
-- so the partner keeps read-only access to shared content for the usual 30 days and no longer.
--
-- The purge itself is the `purge-deleted` Edge Function: it removes storage files through the Storage API (deleting
-- storage rows in SQL would orphan the files), then deletes the auth user, which cascades through everything here.

create function public.request_account_deletion() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_priv public.profile_private;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  perform private.require_recent_auth();

  select * into v_priv from public.profile_private where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  if v_priv.deletion_requested_at is not null then
    return jsonb_build_object('ok', true, 'scheduled_for', v_priv.deletion_scheduled_for);   -- asking twice changes nothing
  end if;

  perform private.end_membership(v_uid);
  update public.profile_private
     set deletion_requested_at = now(),
         deletion_scheduled_for = case when onboarded_at is null then now() else now() + interval '14 days' end
   where user_id = v_uid
   returning deletion_scheduled_for into v_priv.deletion_scheduled_for;
  update public.devices set disabled_at = now() where user_id = v_uid and disabled_at is null;

  return jsonb_build_object('ok', true, 'scheduled_for', v_priv.deletion_scheduled_for);
end $$;

-- Restores an account that is still inside its grace period. It does not reopen the space that ended.
create function public.cancel_account_deletion() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  update public.profile_private
     set deletion_requested_at = null, deletion_scheduled_for = null
   where user_id = v_uid and deletion_scheduled_for > now();
  if not found then raise exception 'not_deleting'; end if;
end $$;

revoke all on function public.request_account_deletion(), public.cancel_account_deletion() from public, anon;
grant execute on function public.request_account_deletion(), public.cancel_account_deletion() to authenticated;

-- The purge job's work lists. Service role only: a client has no business asking who is due for deletion.

create function public.accounts_due_for_purge() returns table (user_id uuid, relationship_ids uuid[])
language sql stable security definer set search_path = '' as $$
  select pp.user_id,
         coalesce(array(select m.relationship_id from public.relationship_members m where m.user_id = pp.user_id), '{}')
    from public.profile_private pp
   where pp.deletion_scheduled_for <= now()
$$;

create function public.spaces_due_for_purge() returns table (relationship_id uuid)
language sql stable security definer set search_path = '' as $$
  select r.id from public.relationships r where r.status = 'ended' and r.ended_at <= now() - private.read_only_window()
$$;

-- Deletes an ended space once its read-only window has closed. Storage files must be removed first.
create function public.purge_space(p_relationship_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.relationships
   where id = p_relationship_id and status = 'ended' and ended_at <= now() - private.read_only_window();
  return found;
end $$;

-- A space that was started but never joined, with nothing left that could join it.
create function public.purge_abandoned_spaces() returns integer
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.relationships r
     where r.status = 'pending' and r.created_at < now() - interval '30 days'
       and not exists (select 1 from public.invitations i where i.relationship_id = r.id and i.status = 'pending')
    returning 1
  ) select count(*)::integer from gone
$$;

revoke all on function public.accounts_due_for_purge(), public.spaces_due_for_purge(), public.purge_space(uuid),
  public.purge_abandoned_spaces() from public, anon, authenticated;
grant execute on function public.accounts_due_for_purge(), public.spaces_due_for_purge(), public.purge_space(uuid),
  public.purge_abandoned_spaces() to service_role;
