-- The assistant was removed again by 20261221000100_remove_assistant.sql: none of its tables or functions are left.
begin;
select plan(4);
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'ai\_%'), 0::bigint, 'no ai_ tables remain');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'ai\_%' or p.proname = 'delete_all_assistant_chats')), 0::bigint, 'no public assistant functions remain');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname like 'ai\_%'), 0::bigint, 'no private assistant functions remain');
select is((select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'plan_limits' and column_name = 'ai_messages_per_day'), 1::bigint, 'the old plan_limits column is left in place, unused');
select * from finish();
rollback;
