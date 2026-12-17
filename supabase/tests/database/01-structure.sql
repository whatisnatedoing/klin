-- Rules every table, function, bucket and schema must follow, checked from the catalog so a new table cannot slip past.
begin;
select plan(18);

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity
$$, 'every table in public and private has row level security enabled');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname not in ('waitlist_signups', 'push_outbox', 'location_shares', 'location_requests')
     and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
$$, 'every public table has at least one policy (no policy means no access)');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger'))
$$, 'anonymous visitors hold no privilege on any public table');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and has_table_privilege('authenticated', c.oid, 'truncate,references,trigger')
$$, 'signed-in users can never truncate or add triggers to a table');

select is_empty($$
  select relname from pg_class where relnamespace = 'public'::regnamespace and relname in ('waitlist_signups', 'push_outbox', 'location_shares', 'location_requests')
     and (has_table_privilege('anon', oid, 'select,insert,update,delete') or has_table_privilege('authenticated', oid, 'select,insert,update,delete'))
$$, 'the waitlist, the push queue and the location tables are closed to every API role (only functions and the server key reach them)');

select is_empty($$
  select relname from pg_class where relnamespace = 'public'::regnamespace and relname = 'playlist_links'
     and (has_table_privilege('authenticated', oid, 'insert,update,delete') or not has_table_privilege('authenticated', oid, 'select'))
$$, 'playlist links can be read by signed-in users but only written through functions');

select is_empty($$
  select relname from pg_class where relnamespace = 'public'::regnamespace and relname in ('ai_conversations', 'ai_messages', 'ai_usage')
     and (has_table_privilege('anon', oid, 'select,insert,update,delete') or has_table_privilege('service_role', oid, 'select,insert,update,delete')
          or has_table_privilege('authenticated', oid, 'insert,update'))
$$, 'assistant chats: anonymous visitors and the server key hold no table privilege, and signed-in people can only read (and delete whole conversations)');

select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('ai_reserve', 'ai_complete', 'ai_release', 'ai_rate_ok')
     and (has_function_privilege('authenticated', p.oid, 'execute') or not has_function_privilege('service_role', p.oid, 'execute'))
$$, 'the assistant''s reserve, complete, release and burst functions are for the server key only');

select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('ai_today', 'delete_all_assistant_chats')
     and (not has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
$$, 'asking how many assistant messages are left, and deleting all chats, are for signed-in people only');

select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
   where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
$$, 'every security definer function pins its search_path');

select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
   where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
$$, 'anonymous visitors cannot execute any function in public');

select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('expire_invitations', 'accounts_due_for_purge', 'spaces_due_for_purge', 'purge_space', 'purge_abandoned_spaces')
     and has_function_privilege('authenticated', p.oid, 'execute')
$$, 'job functions can be run by the server only');

select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype
     and has_function_privilege('authenticated', p.oid, 'execute')
$$, 'trigger functions cannot be called directly');

select ok(not has_schema_privilege('authenticated', 'private', 'usage') and not has_schema_privilege('anon', 'private', 'usage'),
  'API roles cannot reach the private schema');

select is((select count(*)::int from storage.buckets where public), 0, 'no storage bucket is public');
select is((select count(*)::int from storage.buckets where id in ('chat-media', 'memories', 'diary-media', 'letter-media', 'avatars')), 5,
  'all five buckets exist');
select is_empty($$ select id from storage.buckets where file_size_limit is null or allowed_mime_types is null $$,
  'every bucket has a size limit and a MIME allow-list');

select is_empty($$
  select p.polname from pg_policy p join pg_class c on c.oid = p.polrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and (p.polroles = '{0}'::oid[] or p.polroles @> array[(select oid from pg_roles where rolname = 'anon')])
$$, 'no policy applies to anon or to public');

select * from finish();
rollback;
