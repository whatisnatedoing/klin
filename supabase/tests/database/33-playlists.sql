-- Shared playlists: isolation, no direct writes, the server-side link check, who added a link, the limit of ten, the ended-space window and purges.
begin;
select plan(66);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));
create function pg_temp.rel(p text) returns uuid language sql as $$ select id from ids where name = p $$;
create function pg_temp.add(p text, sp text, u text, t text default null) returns text language sql as $$
  select tests.try_as(tests.uid(p), format('select public.add_playlist_link(%L, %L, %L)', pg_temp.rel(sp), u, t)) $$;
create function pg_temp.seen(p text) returns bigint language sql as $$ select tests.count_as(tests.uid(p), 'select 1 from public.playlist_links') $$;
create function pg_temp.n(sp text) returns bigint language sql as $$ select count(*) from public.playlist_links where relationship_id = pg_temp.rel(sp) $$;
grant execute on function pg_temp.rel(text), pg_temp.add(text, text, text, text), pg_temp.seen(text), pg_temp.n(text) to public;

\set sp 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'

-- Adding ----------------------------------------------------------------------------------------------------------------
select is(pg_temp.add('a1', 'A', :'sp', 'Our drive home'), 'ok', 'a1 adds a Spotify playlist with a name');
select is(pg_temp.n('A'), 1::bigint, 'it is stored');
select is((select added_by from public.playlist_links where relationship_id = pg_temp.rel('A')), tests.uid('a1'), 'added_by is the caller');
select is((select provider || '/' || kind from public.playlist_links where relationship_id = pg_temp.rel('A')), 'spotify/playlist', 'provider and kind are worked out by the database');
select is(pg_temp.seen('a1'), 1::bigint, 'a1 sees it');
select is(pg_temp.seen('a2'), 1::bigint, 'and so does a2');
select is(pg_temp.add('a2', 'A', 'https://music.apple.com/gb/playlist/sunday-mornings/pl.u-76oNk1pu2Ee'), 'ok', 'a2 adds an Apple Music playlist, no name');
select is((select title from public.playlist_links where url like '%apple%'), null, 'the name is optional');
select is(pg_temp.add('a2', 'A', 'https://music.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf'), 'ok', 'and a YouTube Music one');
select is(pg_temp.add('a1', 'A', 'https://music.apple.com/us/album/1440857781'), 'ok', 'an Apple Music album link with no slug');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'), 'ok', 'a Spotify track');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC'), 'ok', 'a Spotify album');
select is(pg_temp.add('a2', 'A', :'sp'), 'already_added', 'the same link twice is refused');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M', '  '), 'already_added', 'a blank name does not make it a different link');

-- Isolation --------------------------------------------------------------------------------------------------------------
select is(pg_temp.seen('b1') + pg_temp.seen('b2') + pg_temp.seen('s'), 0::bigint, 'another couple and a stranger see none of them');
select is(pg_temp.add('b1', 'A', 'https://open.spotify.com/playlist/0000000000000000000001'), 'not_found', 'another couple cannot add to this space');
select is(pg_temp.add('s', 'A', 'https://open.spotify.com/playlist/0000000000000000000001'), 'not_found', 'nor can a stranger');
select is(tests.try_as(tests.uid('b1'), format('select public.remove_playlist_link(%L)', (select id from public.playlist_links where url = :'sp'))), 'not_found', 'another couple cannot remove one');
select is(pg_temp.add('a1', 'B', 'https://open.spotify.com/playlist/0000000000000000000001'), 'not_found', 'a1 cannot add to another couple''s space');
select is(pg_temp.add('a1', 'A', :'sp') , 'already_added', 'a link is only unique inside its own space...');
select is(pg_temp.add('b1', 'B', :'sp'), 'ok', '...so another couple can add the same one');
select is(pg_temp.n('B'), 1::bigint, 'and it sits in their space only');

-- No direct writes -------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), format($q$insert into public.playlist_links (relationship_id, added_by, provider, kind, url) values (%L, %L, 'spotify', 'track', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD')$q$, pg_temp.rel('A'), tests.uid('a1'))), 'permission denied for table playlist_links', 'a client cannot insert a row directly');
select is(tests.try_as(tests.uid('a1'), $q$update public.playlist_links set title = 'x'$q$), 'permission denied for table playlist_links', 'or update one');
select is(tests.try_as(tests.uid('a1'), 'delete from public.playlist_links'), 'permission denied for table playlist_links', 'or delete one');
select is(pg_temp.n('A'), 6::bigint, 'and nothing changed');
select tests.as_anon();
select throws_ok(format('select public.add_playlist_link(%L, %L)', pg_temp.rel('A'), 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD'), '42501', null, 'an anonymous visitor cannot add');
select throws_ok('select 1 from public.playlist_links', '42501', null, 'or read');
select tests.reset();

-- Spoofing --------------------------------------------------------------------------------------------------------------
select matches(tests.try_as(tests.uid('a1'), format('select public.add_playlist_link(%L, %L, %L, %L)', pg_temp.rel('A'), 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD', null, tests.uid('a2'))), 'does not exist$', 'there is no way to say who added a link');
select is((select count(*)::int from public.playlist_links where added_by is distinct from tests.uid('a1') and added_by is distinct from tests.uid('a2') and added_by is distinct from tests.uid('b1')), 0, 'every link is attributed to a real member of its own space');

-- Server-side check of the link --------------------------------------------------------------------------------------------
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com.evil.com/playlist/37i9dQZF1DXcBWIGoYBM5M'), 'invalid_link', 'a look-alike host is refused');
select is(pg_temp.add('a1', 'A', 'https://evil.com/https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'), 'invalid_link', 'a link wrapped in another site is refused');
select is(pg_temp.add('a1', 'A', 'http://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'), 'invalid_link', 'plain http is refused');
select is(pg_temp.add('a1', 'A', 'javascript:alert(1)'), 'invalid_link', 'javascript: is refused');
select is(pg_temp.add('a1', 'A', 'https://spotify.link/abc123'), 'invalid_link', 'spotify.link short links are refused');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/artist/37i9dQZF1DXcBWIGoYBM5M'), 'invalid_link', 'an artist page is not a playlist');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'), 'invalid_link', 'the database wants the clean form: tracking parameters are the app''s job to strip');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/playlist/short'), 'invalid_link', 'a malformed Spotify id is refused');
select is(pg_temp.add('a1', 'A', E'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M\n'), 'invalid_link', 'a trailing newline is refused');
select is(pg_temp.add('a1', 'A', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ'), 'invalid_link', 'a single YouTube video is not a playlist');
select is(pg_temp.add('a1', 'A', 'https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf'), 'invalid_link', 'only the canonical YouTube Music form is stored');
select is(pg_temp.add('a1', 'A', 'https://music.apple.com/us/playlist/x/pl.abc/../../evil'), 'invalid_link', 'path tricks on Apple Music are refused');
select is(pg_temp.add('a1', 'A', 'https://music.apple.com/us/album/../1440857781'), 'invalid_link', 'a slug of dots is refused');
select is(pg_temp.add('a1', 'A', null), 'invalid_link', 'no link is refused');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD', repeat('x', 61)), 'invalid_title', 'a name over 60 characters is refused');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD', E'two\nlines'), 'invalid_title', 'and one with a line break');
select throws_ok($q$select tests.sudo($$insert into public.playlist_links (relationship_id, provider, kind, url) values ((select id from public.relationships limit 1), 'spotify', 'playlist', 'https://evil.com/x')$$)$q$, '23514', null, 'the table itself refuses a bad host even from the server key');
select throws_ok($q$select tests.sudo($$insert into public.playlist_links (relationship_id, provider, kind, url) values ((select id from public.relationships limit 1), 'apple_music', 'playlist', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD')$$)$q$, '23514', null, 'and a provider that does not match the link');

-- The limit of ten, and removing ---------------------------------------------------------------------------------------------
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD'), 'ok', 'a seventh');
select is(pg_temp.add('a2', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQE'), 'ok', 'an eighth');
select is(pg_temp.add('a2', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQF'), 'ok', 'a ninth');
select is(pg_temp.add('a1', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQG'), 'ok', 'a tenth');
select is(pg_temp.add('a2', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQH'), 'limit_reached', 'an eleventh is refused, from either of them');
select is(pg_temp.n('B'), 1::bigint, 'the limit is per space');
select is(tests.try_as(tests.uid('a2'), format('select public.remove_playlist_link(%L)', (select id from public.playlist_links where added_by = tests.uid('a1') and relationship_id = pg_temp.rel('A') limit 1))), 'ok', 'a2 can remove a link a1 added');
select is(pg_temp.add('a2', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQH'), 'ok', 'which makes room');
select is(tests.try_as(tests.uid('a1'), format('select public.remove_playlist_link(%L)', gen_random_uuid())), 'not_found', 'removing something that is not there says so');

-- Ended space: read-only for 30 days, then gone with the space -------------------------------------------------------------
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('a1')));
select tests.call_as(tests.uid('a1'), 'select public.leave_relationship()');
select is(pg_temp.seen('a2'), 10::bigint, 'after the space ends, the links can still be read');
select is(pg_temp.add('a2', 'A', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQI'), 'not_found', 'but nothing can be added');
select is(tests.try_as(tests.uid('a2'), format('select public.remove_playlist_link(%L)', (select id from public.playlist_links where relationship_id = pg_temp.rel('A') limit 1))), 'not_found', 'or removed');
select tests.sudo(format($$update public.relationships set ended_at = now() - interval '31 days' where id = %L$$, pg_temp.rel('A')));
select is(pg_temp.seen('a2'), 0::bigint, 'after 30 days they cannot be read either');
select is(public.purge_space(pg_temp.rel('A')), true, 'the lapsed space is purged');
select is(pg_temp.n('A'), 0::bigint, 'and every link in it goes with it');
select is(pg_temp.n('B'), 1::bigint, 'the other couple''s link is untouched');

-- Deleting an account -----------------------------------------------------------------------------------------------------
select pg_temp.add('b2', 'B', 'https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC');
select tests.sudo(format($$update auth.users set last_sign_in_at = now() where id = %L$$, tests.uid('b2')));
select tests.try_as(tests.uid('b2'), 'select public.request_account_deletion()');
delete from public.profiles where id = tests.uid('b2');
select is((select added_by from public.playlist_links where url like '%album%' and relationship_id = pg_temp.rel('B')), null, 'when an account is deleted, its links stay in the space and lose the name of who added them');
delete from public.relationships where id = pg_temp.rel('B');
select is(pg_temp.n('B'), 0::bigint, 'deleting a space removes its links');

select * from finish();
rollback;
