-- Files and live channels: private buckets, who may read and write each path, and who may join a space's channel.
-- (RLS on tables does not cover these; they have their own policies. See migration 0006.)
begin;
select plan(52);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

-- Fixture files, created as the server. A path is {space}/{uploader}/{file} for shared buckets and {person}/{file} for private ones.
insert into storage.objects (bucket_id, name, owner) values
  ('chat-media',   (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/p1.jpg', tests.uid('a1')),
  ('chat-media',   (select id from ids where name = 'B') || '/' || tests.uid('b1') || '/p2.jpg', tests.uid('b1')),
  ('memories',     (select id from ids where name = 'A') || '/' || tests.uid('a2') || '/m1.jpg', tests.uid('a2')),
  ('letter-media', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/l1.jpg', tests.uid('a1')),
  ('diary-media',  tests.uid('a1') || '/d1.jpg', tests.uid('a1')),
  ('avatars',      tests.uid('a1') || '/me.jpg', tests.uid('a1')),
  ('avatars',      tests.uid('b1') || '/me.jpg', tests.uid('b1'));

create function pg_temp.put(p_bucket text, p_path text) returns text language sql as $$
  select format($f$insert into storage.objects (bucket_id, name) values (%L, %L)$f$, p_bucket, p_path)
$$;
grant execute on function pg_temp.put(text, text) to public;
create function pg_temp.sees(p_bucket text, p_prefix text default '') returns text language sql as $$
  select format($f$select 1 from storage.objects where bucket_id = %L and name like %L$f$, p_bucket, p_prefix || '%')
$$;
grant execute on function pg_temp.sees(text, text) to public;

-- The buckets themselves -----------------------------------------------------------------------------------------------
select is((select count(*)::int from storage.buckets where id in ('chat-media','memories','diary-media','letter-media','avatars')), 5, 'all five buckets exist');
select is((select count(*)::int from storage.buckets where public), 0, 'and none of them is public');
select is((select count(*)::int from storage.buckets where file_size_limit is null or allowed_mime_types is null), 0, 'each has a size limit and a list of allowed file types');
select is((select count(*)::int from storage.buckets b, unnest(b.allowed_mime_types) m where m ~* '(svg|html|javascript|xml|pdf)'), 0, 'none of them accepts a type that can carry script (SVG, HTML and the like)');
select is((select file_size_limit from storage.buckets where id = 'avatars'), 5242880::bigint, 'avatars are capped at 5 MB');

-- Shared buckets: chat-media and memories -------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), pg_temp.sees('chat-media')), 1::bigint, 'a person sees their own couple''s chat files');
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('chat-media')), 1::bigint, 'and so does their partner');
select is(tests.count_as(tests.uid('b1'), pg_temp.sees('chat-media', (select id from ids where name = 'A')::text)), 0::bigint, 'another couple cannot see them');
select is(tests.count_as(tests.uid('s'), pg_temp.sees('chat-media')), 0::bigint, 'a stranger sees nothing');
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('memories')), 1::bigint, 'memories follow the same rule for the couple');
select is(tests.count_as(tests.uid('b2'), pg_temp.sees('memories')), 0::bigint, 'and stay closed to everyone else');
select tests.as_anon();
select is((select count(*)::int from storage.objects), 0, 'an anonymous visitor sees no file at all');
select tests.reset();

select is(tests.try_as(tests.uid('a1'), pg_temp.put('chat-media', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/new.jpg')), 'ok', 'a member can upload into their own folder in their space');
select is(tests.try_as(tests.uid('a1'), pg_temp.put('memories', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/new.jpg')), 'ok', 'in memories too');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('chat-media', (select id from ids where name = 'A') || '/' || tests.uid('a2') || '/spoof.jpg')), '%row-level security%', 'but not into their partner''s folder');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('chat-media', (select id from ids where name = 'B') || '/' || tests.uid('a1') || '/in.jpg')), '%row-level security%', 'nor into another couple''s space');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('chat-media', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/sub/deep.jpg')), '%row-level security%', 'the path must be exactly space, person, file');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('chat-media', (select id from ids where name = 'A') || '/flat.jpg')), '%row-level security%', 'a file straight in the space folder is refused');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('chat-media', 'not-a-uuid/' || tests.uid('a1') || '/x.jpg')), '%row-level security%', 'a malformed space id is simply refused, not an error that explains the check');
select alike(tests.try_as(tests.uid('s'), pg_temp.put('chat-media', (select id from ids where name = 'A') || '/' || tests.uid('s') || '/x.jpg')), '%row-level security%', 'a stranger cannot upload into someone''s space');
select tests.as_anon();
select throws_ok(pg_temp.put('chat-media', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/anon.jpg'), '42501', null, 'an anonymous visitor cannot upload');
select tests.reset();

select tests.try_as(tests.uid('a2'), format($$delete from storage.objects where bucket_id = 'chat-media' and name = %L$$, (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/p1.jpg'));
select is((select count(*)::int from storage.objects where name = (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/p1.jpg'), 1, 'a partner cannot delete the other''s file');
select tests.try_as(tests.uid('a1'), format($$delete from storage.objects where bucket_id = 'chat-media' and name = %L$$, (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/new.jpg'));
select is((select count(*)::int from storage.objects where name = (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/new.jpg' and bucket_id = 'chat-media'), 0, 'but anyone can delete their own');
select tests.try_as(tests.uid('a1'), format($$update storage.objects set name = %L where bucket_id = 'chat-media' and name = %L$$, (select id from ids where name = 'B') || '/' || tests.uid('b1') || '/moved.jpg', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/p1.jpg'));
select is((select count(*)::int from storage.objects where name = (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/p1.jpg'), 1, 'a file cannot be renamed into someone else''s space');

-- Letters: author only ---------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), pg_temp.sees('letter-media')), 1::bigint, 'the author can open their letter files');
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('letter-media')), 0::bigint, 'their partner cannot (delivery rules arrive with the letters feature)');
select is(tests.try_as(tests.uid('a1'), pg_temp.put('letter-media', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/l2.jpg')), 'ok', 'the author can add a file');
select alike(tests.try_as(tests.uid('a2'), pg_temp.put('letter-media', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/l3.jpg')), '%row-level security%', 'nobody can add one in the author''s name');

-- Personal diary: the person, and only them -------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), pg_temp.sees('diary-media')), 1::bigint, 'you can open your own diary files');
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('diary-media')), 0::bigint, 'your partner cannot');
select is(tests.count_as(tests.uid('s'), pg_temp.sees('diary-media')), 0::bigint, 'nor can a stranger');
select is(tests.try_as(tests.uid('a1'), pg_temp.put('diary-media', tests.uid('a1') || '/d2.jpg')), 'ok', 'you can add one');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('diary-media', tests.uid('a2') || '/d3.jpg')), '%row-level security%', 'but not into someone else''s diary folder');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('diary-media', (select id from ids where name = 'A') || '/' || tests.uid('a1') || '/d4.jpg')), '%row-level security%', 'and a diary file is never filed under a space');

-- Avatars: your own and your partner's -------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), pg_temp.sees('avatars', tests.uid('a1')::text)), 1::bigint, 'you can see your own avatar');
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('avatars', tests.uid('a1')::text)), 1::bigint, 'your partner can see it while you share a space');
select is(tests.count_as(tests.uid('b1'), pg_temp.sees('avatars', tests.uid('a1')::text)), 0::bigint, 'another couple cannot');
select alike(tests.try_as(tests.uid('a1'), pg_temp.put('avatars', tests.uid('a2') || '/me.jpg')), '%row-level security%', 'you cannot set someone else''s avatar');

-- When the space ends -------------------------------------------------------------------------------------------------------
select is(tests.call_as(tests.uid('a1'), 'select public.leave_relationship()') ->> 'state', 'ended', 'a couple parts');
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('chat-media')), 1::bigint, 'the files stay readable for the export window');
select alike(tests.try_as(tests.uid('a2'), pg_temp.put('chat-media', (select id from ids where name = 'A') || '/' || tests.uid('a2') || '/late.jpg')), '%row-level security%', 'but nobody can add to the ended space');
select tests.sudo(format($$update public.relationships set ended_at = now() - interval '31 days' where id = %L$$, (select id from ids where name = 'A')));
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('chat-media')), 0::bigint, 'after 30 days the files are unreadable');
select is(tests.count_as(tests.uid('a2'), pg_temp.sees('avatars', tests.uid('a1')::text)), 0::bigint, 'and the former partner''s avatar is no longer visible');

-- Live channels (typing and presence) ----------------------------------------------------------------------------------------
select is(public.topic_relationship_id('rel:' || (select id from ids where name = 'B')), (select id from ids where name = 'B'), 'a channel name maps to its space');
select is(public.topic_relationship_id('rel:not-a-uuid'), null::uuid, 'a malformed channel name maps to nothing');
select is(public.topic_relationship_id('chat:' || (select id from ids where name = 'B')), null::uuid, 'and so does a channel with another prefix');

select set_config('realtime.topic', 'rel:' || (select id from ids where name = 'B'), true);
select is(tests.try_as(tests.uid('b1'), $$insert into realtime.messages (topic, extension, payload, private) values (realtime.topic(), 'broadcast', '{"typing":true}', true)$$), 'ok', 'a member can speak on their own space''s channel');
select alike(tests.try_as(tests.uid('b1'), $$insert into realtime.messages (topic, extension, payload, private) values (realtime.topic(), 'postgres_changes', '{}', true)$$), '%row-level security%', 'only broadcast and presence are allowed on it');
select alike(tests.try_as(tests.uid('a1'), $$insert into realtime.messages (topic, extension, payload, private) values (realtime.topic(), 'broadcast', '{}', true)$$), '%row-level security%', 'another couple cannot speak on it');
select is(tests.count_as(tests.uid('b2'), 'select 1 from realtime.messages'), 1::bigint, 'a member can listen on it');
select is(tests.count_as(tests.uid('s'), 'select 1 from realtime.messages'), 0::bigint, 'a stranger cannot listen');
select tests.as_anon();
select throws_ok($$insert into realtime.messages (topic, extension, payload, private) values (realtime.topic(), 'broadcast', '{}', true)$$, '42501', null, 'an anonymous visitor cannot speak');
select tests.reset();

select * from finish();
rollback;
