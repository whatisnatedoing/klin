-- Shared playlists: a link to a playlist (or album, or track) that one of you made in Spotify, Apple Music or YouTube Music.
--
-- There is no music-service login anywhere in Klin. A person pastes a link, Klin keeps the link and an optional name, and both of you see it on
-- the Songs screen. Nothing about anyone's music account is stored, and no one's listening is read or shared.
--
-- Same rules as songs: the space's two people read (and a space that ended stays readable for 30 days, then goes with the space), and the rows
-- go when the space is purged. Unlike songs, nothing is written straight to the table: the app can only read, and the two functions below check
-- the link on the server, so the host and the shape of the path are enforced here and not just in the app.
--
-- Stored links are canonical, the form the app's parser (apps/mobile/features/playlists/parse.ts) produces. Keep the two in step:
--   spotify        https://open.spotify.com/{playlist|album|track}/{22 letters and digits}
--   apple_music    https://music.apple.com/{xx}/{playlist|album}/[{slug}/]{pl.id | digits}
--   youtube_music  https://music.youtube.com/playlist?list={id}

create table public.playlist_links (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  added_by        uuid references public.profiles (id) on delete set null,
  provider        text not null check (provider in ('spotify', 'apple_music', 'youtube_music')),
  kind            text not null check (kind in ('playlist', 'album', 'track')),
  url             text not null check (char_length(url) <= 300),
  title           text check (title is null or (char_length(title) between 1 and 60 and title = btrim(title) and title !~ '[[:cntrl:]]')),
  created_at      timestamptz not null default now(),
  unique (relationship_id, url),
  check (
    (provider = 'spotify' and kind in ('playlist', 'album', 'track')
      and url ~ '^https://open\.spotify\.com/(playlist|album|track)/[A-Za-z0-9]{22}$'
      and url like 'https://open.spotify.com/' || kind || '/%')
    or (provider = 'apple_music' and kind in ('playlist', 'album')
      and url ~ '^https://music\.apple\.com/[a-z]{2}/(playlist|album)/([A-Za-z0-9%][A-Za-z0-9%._~-]{0,199}/)?(pl\.[A-Za-z0-9-]{1,80}|[0-9]{1,20})$'
      and url like 'https://music.apple.com/__/' || kind || '/%')
    or (provider = 'youtube_music' and kind = 'playlist'
      and url ~ '^https://music\.youtube\.com/playlist\?list=[A-Za-z0-9_-]{10,64}$')
  )
);
create index playlist_links_rel_idx on public.playlist_links (relationship_id, created_at desc);
create index playlist_links_added_by_idx on public.playlist_links (added_by);

-- At most ten per space, whoever adds them. The functions lock the space first, so two people adding at once cannot both squeeze past.
create function private.playlist_links_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.playlist_links where relationship_id = new.relationship_id) >= 10 then
    raise exception 'limit_reached' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger playlist_links_cap before insert on public.playlist_links for each row execute function private.playlist_links_limit();
revoke all on function private.playlist_links_limit() from public, anon, authenticated;

alter table public.playlist_links enable row level security;
create policy playlist_links_select on public.playlist_links for select to authenticated using (public.can_read_relationship(relationship_id));
revoke all on public.playlist_links from anon, authenticated;
grant select on public.playlist_links to authenticated;
grant select, insert, update, delete on public.playlist_links to service_role;

-- Add a link. Provider and kind are worked out here from the link itself, and who added it is the caller, never something the app says.
-- Errors: not_found (not in this space, or it has ended), invalid_link, invalid_title, already_added, limit_reached.
create function public.add_playlist_link(p_relationship uuid, p_url text, p_title text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_url      text := p_url;
  v_title    text := nullif(btrim(p_title), '');
  v_provider text;
  v_kind     text;
  v_id       uuid;
begin
  if p_relationship is null or not public.is_member(p_relationship) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_url is null or char_length(v_url) > 300 then raise exception 'invalid_link' using errcode = '22023'; end if;
  if v_title is not null and (char_length(v_title) > 60 or v_title ~ '[[:cntrl:]]') then raise exception 'invalid_title' using errcode = '22023'; end if;

  if v_url ~ '^https://open\.spotify\.com/(playlist|album|track)/[A-Za-z0-9]{22}$' then
    v_provider := 'spotify'; v_kind := split_part(v_url, '/', 4);
  elsif v_url ~ '^https://music\.apple\.com/[a-z]{2}/(playlist|album)/([A-Za-z0-9%][A-Za-z0-9%._~-]{0,199}/)?(pl\.[A-Za-z0-9-]{1,80}|[0-9]{1,20})$' then
    v_provider := 'apple_music'; v_kind := split_part(v_url, '/', 5);
  elsif v_url ~ '^https://music\.youtube\.com/playlist\?list=[A-Za-z0-9_-]{10,64}$' then
    v_provider := 'youtube_music'; v_kind := 'playlist';
  else
    raise exception 'invalid_link' using errcode = '22023';
  end if;

  perform 1 from public.relationships where id = p_relationship for update;
  if exists (select 1 from public.playlist_links where relationship_id = p_relationship and url = v_url) then
    raise exception 'already_added' using errcode = '23505';
  end if;
  insert into public.playlist_links (relationship_id, added_by, provider, kind, url, title)
  values (p_relationship, (select auth.uid()), v_provider, v_kind, v_url, v_title)
  returning id into v_id;
  return v_id;
end $$;

-- Either of you can take a link off, whoever added it: it is a shelf for the two of you.
create function public.remove_playlist_link(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rel uuid;
begin
  select relationship_id into v_rel from public.playlist_links where id = p_id;
  if v_rel is null or not public.is_member(v_rel) then raise exception 'not_found' using errcode = 'P0002'; end if;
  delete from public.playlist_links where id = p_id;
end $$;

revoke all on function public.add_playlist_link(uuid, text, text), public.remove_playlist_link(uuid) from public, anon;
grant execute on function public.add_playlist_link(uuid, text, text), public.remove_playlist_link(uuid) to authenticated;
