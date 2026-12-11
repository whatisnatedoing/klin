-- 0002 identity: profiles, private profile data, preferences, devices, consents.
--
-- Design change from docs/database/schema.md §2.1: the Phase 1 design put everything on `profiles`. A partner must be
-- able to read a name and avatar, but never a birthday or a deletion request, and RLS works on rows, not columns. So
-- the partner-visible fields stay on `profiles` and the rest moves to `profile_private`, which only its owner reads.
-- That keeps every access rule a plain row policy instead of a column-privilege trick.

-- profiles: what a partner may see ---------------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  first_name  text check (first_name is null or char_length(btrim(first_name)) between 1 and 50),
  avatar_path text check (avatar_path is null or (char_length(avatar_path) <= 300 and avatar_path like id::text || '/%')),
  timezone    text not null default 'UTC',
  locale      text not null default 'en-GB' check (locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create function private.validate_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.first_name := nullif(btrim(new.first_name), '');
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'invalid_timezone';
  end if;
  return new;
end $$;

create trigger profiles_validate  before insert or update on public.profiles for each row execute function private.validate_profile();
create trigger profiles_updated   before update on public.profiles for each row execute function public.set_updated_at();
create trigger profiles_immutable before update on public.profiles for each row execute function public.forbid_column_change('id', 'created_at');

-- profile_private: only the owner reads it; changes go through functions ---------------------------------------------

create table public.profile_private (
  user_id                uuid primary key references public.profiles (id) on delete cascade,
  date_of_birth          date,
  onboarded_at           timestamptz,
  deletion_requested_at  timestamptz,
  deletion_scheduled_for timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (onboarded_at is null or date_of_birth is not null),
  check ((deletion_requested_at is null) = (deletion_scheduled_for is null))
);

-- Age gate (decision D1: 18+). A CHECK cannot depend on today's date, so this is a trigger. The birthday is set once;
-- changing it later would let anyone walk round the gate, so a correction goes through support.
create function private.enforce_adult() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.date_of_birth is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.date_of_birth is not null and new.date_of_birth is distinct from old.date_of_birth then
    raise exception 'birthday_locked';
  end if;
  if new.date_of_birth < date '1900-01-01' or new.date_of_birth > current_date then
    raise exception 'invalid_birthday';
  end if;
  if new.date_of_birth > (current_date - interval '18 years')::date then
    raise exception 'under_age';
  end if;
  return new;
end $$;

create trigger profile_private_adult    before insert or update on public.profile_private for each row execute function private.enforce_adult();
create trigger profile_private_updated  before update on public.profile_private for each row execute function public.set_updated_at();
create trigger profile_private_immutable before update on public.profile_private for each row execute function public.forbid_column_change('user_id', 'created_at');

-- user_preferences ------------------------------------------------------------------------------------------------

create table public.user_preferences (
  user_id           uuid primary key references public.profiles (id) on delete cascade,
  notifications     jsonb   not null default '{}' check (jsonb_typeof(notifications) = 'object' and pg_column_size(notifications) < 4096),
  ai_enabled        boolean not null default false,
  app_lock_enabled  boolean not null default false,
  theme             text    not null default 'system' check (theme in ('system', 'light', 'dark')),
  analytics_consent text    not null default 'unknown' check (analytics_consent in ('unknown', 'granted', 'denied')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger user_preferences_updated before update on public.user_preferences for each row execute function public.set_updated_at();

-- devices (push tokens) -------------------------------------------------------------------------------------------

create table public.devices (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  expo_push_token text not null unique check (expo_push_token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$'),
  platform        text not null check (platform in ('ios', 'android')),
  app_version     text check (char_length(app_version) <= 40),
  os_version      text check (char_length(os_version) <= 40),
  last_seen_at    timestamptz not null default now(),
  disabled_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index devices_user_id_idx on public.devices (user_id);

-- consents: the record of what a person agreed to, and which version ----------------------------------------------

create table public.consents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('terms', 'privacy', 'ai', 'analytics')),
  version       text not null check (char_length(version) between 1 and 40),
  granted_at    timestamptz not null default now(),
  withdrawn_at  timestamptz,
  superseded_at timestamptz
);
create unique index consents_one_current on public.consents (user_id, kind) where withdrawn_at is null and superseded_at is null;
create index consents_user_id_idx on public.consents (user_id);

-- A profile, its private half and its preferences appear together when someone signs up.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, first_name)
  values (new.id, nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'given_name', '')), 50), ''))
  on conflict (id) do nothing;
  insert into public.profile_private (user_id) values (new.id) on conflict do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

-- Row level security ------------------------------------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.profile_private enable row level security;
alter table public.user_preferences enable row level security;
alter table public.devices         enable row level security;
alter table public.consents        enable row level security;

create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- A partner's name and avatar are readable too; that policy arrives with the pairing tables (0003).

create policy profile_private_select_own on public.profile_private for select to authenticated using (user_id = (select auth.uid()));
create policy preferences_select_own on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy preferences_update_own on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy devices_select_own on public.devices for select to authenticated using (user_id = (select auth.uid()));
create policy devices_delete_own on public.devices for delete to authenticated using (user_id = (select auth.uid()));
create policy consents_select_own on public.consents for select to authenticated using (user_id = (select auth.uid()));

-- Privileges: nothing for anon; the narrowest possible grants for signed-in users.
revoke all on public.profiles, public.profile_private, public.user_preferences, public.devices, public.consents from anon, authenticated;
grant select on public.profiles, public.profile_private, public.user_preferences, public.devices, public.consents to authenticated;
grant update (first_name, avatar_path, timezone, locale) on public.profiles to authenticated;
grant update (notifications, app_lock_enabled, theme) on public.user_preferences to authenticated;
grant delete on public.devices to authenticated;
-- ai_enabled and analytics_consent change only through record_consent / withdraw_consent, so the consent record and
-- the switch can never disagree.

-- Functions ---------------------------------------------------------------------------------------------------------

create function public.complete_onboarding(
  p_first_name    text,
  p_date_of_birth date,
  p_timezone      text,
  p_locale        text default 'en-GB'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_first_name, ''));
  v_priv public.profile_private;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if char_length(v_name) not between 1 and 50 then raise exception 'invalid_name'; end if;
  if p_date_of_birth is null then raise exception 'invalid_birthday'; end if;

  select * into v_priv from public.profile_private where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  if v_priv.deletion_requested_at is not null then raise exception 'account_deleting'; end if;
  if v_priv.onboarded_at is not null then raise exception 'already_onboarded'; end if;

  -- The age gate fires here (trigger), so an under-age birthday is rejected before anything is stored.
  update public.profile_private set date_of_birth = p_date_of_birth, onboarded_at = now() where user_id = v_uid;
  update public.profiles set first_name = v_name, timezone = coalesce(nullif(p_timezone, ''), 'UTC'),
                             locale = coalesce(nullif(p_locale, ''), 'en-GB')
   where id = v_uid;
end $$;

create function public.register_device(
  p_token       text,
  p_platform    text,
  p_app_version text default null,
  p_os_version  text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.profile_private where user_id = v_uid and deletion_requested_at is not null) then
    raise exception 'account_deleting';
  end if;
  -- A token identifies a physical device. If someone else signs in on it, the token moves to them.
  insert into public.devices (user_id, expo_push_token, platform, app_version, os_version)
  values (v_uid, p_token, p_platform, p_app_version, p_os_version)
  on conflict (expo_push_token) do update
    set user_id = excluded.user_id, platform = excluded.platform, app_version = excluded.app_version,
        os_version = excluded.os_version, last_seen_at = now(), disabled_at = null;
end $$;

create function public.record_consent(p_kind text, p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_current public.consents;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('terms', 'privacy', 'ai', 'analytics') then raise exception 'invalid_consent'; end if;

  select * into v_current from public.consents
   where user_id = v_uid and kind = p_kind and withdrawn_at is null and superseded_at is null;
  if found and v_current.version = p_version then return; end if;
  if found then update public.consents set superseded_at = now() where id = v_current.id; end if;

  insert into public.consents (user_id, kind, version) values (v_uid, p_kind, p_version);
  if p_kind = 'ai'        then update public.user_preferences set ai_enabled = true            where user_id = v_uid; end if;
  if p_kind = 'analytics' then update public.user_preferences set analytics_consent = 'granted' where user_id = v_uid; end if;
end $$;

-- Withdrawal is a right for optional processing. The terms and privacy policy are the basis of having an account, so
-- they end only by deleting the account.
create function public.withdraw_consent(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('ai', 'analytics') then raise exception 'consent_required'; end if;

  update public.consents set withdrawn_at = now()
   where user_id = v_uid and kind = p_kind and withdrawn_at is null and superseded_at is null;
  if p_kind = 'ai'        then update public.user_preferences set ai_enabled = false            where user_id = v_uid; end if;
  if p_kind = 'analytics' then update public.user_preferences set analytics_consent = 'denied'  where user_id = v_uid; end if;
end $$;

revoke all on function public.complete_onboarding(text, date, text, text), public.register_device(text, text, text, text),
                       public.record_consent(text, text), public.withdraw_consent(text) from public, anon;
grant execute on function public.complete_onboarding(text, date, text, text), public.register_device(text, text, text, text),
                          public.record_consent(text, text), public.withdraw_consent(text) to authenticated;
revoke all on function private.validate_profile(), private.enforce_adult(), private.handle_new_user() from public, anon, authenticated;
