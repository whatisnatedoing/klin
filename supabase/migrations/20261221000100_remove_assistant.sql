-- The AI assistant was dropped (running cost). 20261218000100_assistant.sql was applied to klin-dev before that decision, so it stays in
-- the history and this migration removes what it created. Nothing else depended on it. Each statement is safe to run on a database
-- where the assistant was never applied.
--
-- Left in place on purpose: the 'ai' value in consents_kind_check and plan_limits.ai_messages_per_day (both from earlier migrations
-- that were already applied). They are unused.

drop function if exists public.ai_rate_ok(uuid);
drop function if exists public.ai_reserve(uuid, uuid, text, jsonb);
drop function if exists public.ai_complete(uuid, uuid, text, integer, integer);
drop function if exists public.ai_release(uuid, uuid);
drop function if exists public.ai_today();
drop function if exists public.delete_all_assistant_chats();
drop function if exists private.ai_limit_for(uuid);
drop function if exists private.ai_day_for(uuid);

drop table if exists public.ai_messages;
drop table if exists public.ai_conversations;
drop table if exists public.ai_usage;
