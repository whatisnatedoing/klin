-- 0010 daily question: one question a day for the two of you, answered separately, shown together.
--
-- Rules that matter (docs/database/schema.md, daily questions; claims register row 3):
--  * Each person answers on their own. Your partner's answer is not readable by you until you have answered too. That is
--    enforced here, in the database, not in the app: until you answer, your partner's answer is not a row you can select.
--    You can learn that they have answered (so the app can say "Ada has answered"), never what they wrote.
--  * Once both have answered the pair is locked. Before that, you can still reword your own.
--  * Today's question is chosen when the first of you opens it, the same one for both. A couple is never given a question
--    twice until the bank has run out. The bank is shared content; couples only ever see the one they were given.
--  * Answers belong to their author. When an account is purged its answers go; the partner keeps their own.

-- The bank ---------------------------------------------------------------------------------------------------------
create table public.daily_questions (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null default 'question' check (kind in ('question', 'gratitude', 'reflection', 'activity')),
  body       text not null check (char_length(btrim(body)) between 8 and 200),
  category   text not null check (category in ('us', 'memories', 'little things', 'dreams', 'ordinary days', 'play', 'gratitude', 'growing', 'together')),
  tier       text not null default 'free' check (tier in ('free', 'plus')),
  locale     text not null default 'en',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (locale, body)
);

-- One per couple per day -------------------------------------------------------------------------------------------
create table public.relationship_prompts (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  question_id     uuid not null references public.daily_questions (id),
  prompt_on       date not null,
  created_at      timestamptz not null default now(),
  unique (relationship_id, prompt_on),
  unique (id, relationship_id)
);
create index relationship_prompts_question_idx on public.relationship_prompts (question_id);

create table public.question_responses (
  id              uuid primary key default gen_random_uuid(),
  prompt_id       uuid not null,
  relationship_id uuid not null,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 1000),
  answered_at     timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (prompt_id, user_id),
  foreign key (prompt_id, relationship_id) references public.relationship_prompts (id, relationship_id) on delete cascade
);
create index question_responses_user_idx on public.question_responses (user_id);

create trigger question_responses_updated before update on public.question_responses for each row execute function public.set_updated_at();
create trigger question_responses_immutable before update on public.question_responses for each row
  execute function public.forbid_column_change('id', 'prompt_id', 'relationship_id', 'user_id', 'answered_at');

-- Has this person answered this prompt? Used by the notification trigger. Security definer so it can see both answers.
create function private.has_answered(p_prompt uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.question_responses r where r.prompt_id = p_prompt and r.user_id = p_user)
$$;

-- Once your partner has answered as well, the pair is fixed. Neither of you can quietly reword it afterwards.
create function private.question_responses_lock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.question_responses r where r.prompt_id = old.prompt_id and r.user_id <> old.user_id) then
    raise exception 'answers_locked' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger question_responses_lock before update on public.question_responses for each row execute function private.question_responses_lock();

-- The same question about the caller only, for the read rule: a policy runs with the caller's rights, so it needs a function they may call.
create function public.i_answered(p_prompt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.question_responses r where r.prompt_id = p_prompt and r.user_id = (select auth.uid()))
$$;
revoke all on function public.i_answered(uuid) from public, anon;
grant execute on function public.i_answered(uuid) to authenticated;

revoke all on function private.has_answered(uuid, uuid), private.question_responses_lock() from public, anon, authenticated;

-- Row level security -----------------------------------------------------------------------------------------------
alter table public.daily_questions enable row level security;
alter table public.relationship_prompts enable row level security;
alter table public.question_responses enable row level security;

-- The bank is content, readable by anyone signed in.
create policy daily_questions_select on public.daily_questions for select to authenticated using (active);
create policy relationship_prompts_select on public.relationship_prompts for select to authenticated using (public.can_read_relationship(relationship_id));
-- Your own answer always. Your partner's only once you have answered the same question.
create policy question_responses_select on public.question_responses for select to authenticated
  using (public.can_read_relationship(relationship_id)
         and (user_id = (select auth.uid()) or public.i_answered(prompt_id)));
create policy question_responses_insert on public.question_responses for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy question_responses_update on public.question_responses for update to authenticated
  using (user_id = (select auth.uid()) and public.is_member(relationship_id))
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));

revoke all on public.daily_questions, public.relationship_prompts, public.question_responses from anon, authenticated;
grant select on public.daily_questions, public.relationship_prompts, public.question_responses to authenticated;
grant insert (prompt_id, relationship_id, user_id, body) on public.question_responses to authenticated;
grant update (body) on public.question_responses to authenticated;
grant select, insert, update, delete on public.daily_questions, public.relationship_prompts, public.question_responses to service_role;

-- Today's question -------------------------------------------------------------------------------------------------
-- The first of the two to ask creates today's prompt; the second gets the same one. The date is the asker's local date,
-- allowed to be one day either side of UTC today so partners in different zones agree on a day. Unused questions come
-- first, then the one this couple saw longest ago; ties break by a hash so it is the same whoever asks first.
create function public.todays_prompt(p_relationship uuid, p_on date)
returns table (prompt_id uuid, prompt_on date, kind text, body text, category text, i_answered boolean, partner_answered boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'utc')::date;
  v_prompt uuid;
  v_question uuid;
begin
  if v_uid is null or not public.is_member(p_relationship) then raise exception 'not_a_member' using errcode = '42501'; end if;
  if p_on is null or p_on not between v_today - 1 and v_today + 1 then raise exception 'bad_date' using errcode = '22023'; end if;

  select rp.id into v_prompt from public.relationship_prompts rp where rp.relationship_id = p_relationship and rp.prompt_on = p_on;
  if v_prompt is null then
    select q.id into v_question
      from public.daily_questions q
     where q.active and q.locale = 'en' and q.tier = 'free'
     order by exists (select 1 from public.relationship_prompts u where u.relationship_id = p_relationship and u.question_id = q.id),
              coalesce((select max(u.prompt_on) from public.relationship_prompts u where u.relationship_id = p_relationship and u.question_id = q.id), date '1900-01-01'),
              md5(p_relationship::text || p_on::text || q.id::text)
     limit 1;
    if v_question is null then raise exception 'no_questions' using errcode = 'P0002'; end if;
    insert into public.relationship_prompts (relationship_id, question_id, prompt_on) values (p_relationship, v_question, p_on)
      on conflict on constraint relationship_prompts_relationship_id_prompt_on_key do nothing;
  end if;

  return query
    select rp.id, rp.prompt_on, q.kind, q.body, q.category,
           exists (select 1 from public.question_responses r where r.prompt_id = rp.id and r.user_id = v_uid),
           exists (select 1 from public.question_responses r where r.prompt_id = rp.id and r.user_id <> v_uid)
      from public.relationship_prompts rp join public.daily_questions q on q.id = rp.question_id
     where rp.relationship_id = p_relationship and rp.prompt_on = p_on;
end $$;
revoke all on function public.todays_prompt(uuid, date) from public, anon;
grant execute on function public.todays_prompt(uuid, date) to authenticated;

-- Whether your partner has answered a given earlier question, for the history list (never what they said).
create function public.partner_answered(p_prompt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.question_responses r
      join public.relationship_prompts rp on rp.id = r.prompt_id
     where r.prompt_id = p_prompt and r.user_id <> (select auth.uid()) and public.can_read_relationship(rp.relationship_id))
$$;
revoke all on function public.partner_answered(uuid) from public, anon;
grant execute on function public.partner_answered(uuid) to authenticated;

-- Telling your partner ---------------------------------------------------------------------------------------------
-- A new kind of notification. What was written is never in it, even with "Show the words" on: it is not shown until you answer.
alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer'));

create function private.push_on_question_answer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_to uuid;
begin
  v_to := private.partner_of(new.relationship_id, new.user_id);
  if v_to is null then return new; end if;
  perform private.enqueue_push(
    v_to, 'question_answer', private.name_for(v_to, new.user_id, new.relationship_id),
    case when private.has_answered(new.prompt_id, v_to) then 'Both answers are in. Take a look.' else 'Answered today''s question. Your turn.' end,
    jsonb_build_object('t', 'question'));
  return new;
end $$;
create trigger push_on_question_answer after insert on public.question_responses for each row execute function private.push_on_question_answer();
revoke all on function private.push_on_question_answer() from public, anon, authenticated;

-- The bank -----------------------------------------------------------------------------------------------------------
insert into public.daily_questions (kind, category, body) values
  -- us
  ('question', 'us', 'What is something I do that you have never told me you love?'),
  ('question', 'us', 'When did you realise you liked me more than you had planned to?'),
  ('question', 'us', 'What is a moment from this week you would like to live again?'),
  ('question', 'us', 'What do you think we are best at, as a pair?'),
  ('question', 'us', 'What is one thing you would like us to do more of this month?'),
  ('question', 'us', 'What did you think of me before we properly knew each other?'),
  ('question', 'us', 'When do you feel closest to me?'),
  ('question', 'us', 'What did I do recently that made your day easier?'),
  ('question', 'us', 'What is something about us that nobody else would guess?'),
  ('question', 'us', 'Which of our habits would you miss most if it disappeared?'),
  -- memories
  ('question', 'memories', 'What is the first thing you remember us doing together?'),
  ('question', 'memories', 'Which trip, even a short one, do you think about most?'),
  ('question', 'memories', 'Which meal we have shared do you still remember?'),
  ('question', 'memories', 'Describe our best ordinary day.'),
  ('question', 'memories', 'Which photo of us would you put in a frame?'),
  ('question', 'memories', 'Which song takes you straight back to the early days of us?'),
  ('question', 'memories', 'What is the funniest thing that has happened to us?'),
  ('question', 'memories', 'What did we get through that you are quietly proud of?'),
  ('question', 'memories', 'What is a small moment of ours that you have never told me you remember?'),
  ('question', 'memories', 'What was the first present you got me, and what did you hope I would think?'),
  -- little things
  ('question', 'little things', 'What tiny thing always makes you feel looked after?'),
  ('question', 'little things', 'How do you like to be woken up?'),
  ('question', 'little things', 'What is your favourite way for me to say goodnight?'),
  ('question', 'little things', 'What smell reminds you of home?'),
  ('question', 'little things', 'What sound do you find calming?'),
  ('question', 'little things', 'What is the best part of your morning?'),
  ('question', 'little things', 'What could you happily eat every week for a year?'),
  ('question', 'little things', 'What is your comfort show, and why does it work on you?'),
  ('question', 'little things', 'Which text from me did you not expect, and love?'),
  ('question', 'little things', 'Which part of your day do you wish I could see more of?'),
  -- dreams
  ('question', 'dreams', 'Where would you like us to be in five years, on an ordinary Tuesday?'),
  ('question', 'dreams', 'What is a place you want us to see together?'),
  ('question', 'dreams', 'If money were no problem for a month, what would we do?'),
  ('question', 'dreams', 'What do you want to learn, and would you like to learn it with me?'),
  ('question', 'dreams', 'What does a perfect slow weekend look like to you?'),
  ('question', 'dreams', 'What tradition would you like us to start?'),
  ('question', 'dreams', 'What kind of home do you picture us in?'),
  ('question', 'dreams', 'What is one fear about the future you would like to say out loud?'),
  ('question', 'dreams', 'What would you like to try before the year ends?'),
  ('question', 'dreams', 'What is a goal of yours that I could help with this month?'),
  -- ordinary days
  ('question', 'ordinary days', 'What has been on your mind today that you have not said?'),
  ('question', 'ordinary days', 'What was the best part of today, and the worst?'),
  ('question', 'ordinary days', 'What made you laugh today?'),
  ('question', 'ordinary days', 'What do you need more of this week?'),
  ('question', 'ordinary days', 'What small thing are you looking forward to?'),
  ('question', 'ordinary days', 'How are you really doing, somewhere between tired and wonderful?'),
  ('question', 'ordinary days', 'What did you do today that you would like to tell me about?'),
  ('question', 'ordinary days', 'What is one thing I could do tomorrow that would help?'),
  ('question', 'ordinary days', 'Who, other than me, did you think about today?'),
  ('question', 'ordinary days', 'What did you notice today that I would have liked?'),
  -- play
  ('question', 'play', 'If we swapped jobs for a day, what would go wrong first?'),
  ('question', 'play', 'What would our reality show be called?'),
  ('question', 'play', 'Which of us is more likely to get lost, and where?'),
  ('question', 'play', 'What is the most us thing we have ever done?'),
  ('question', 'play', 'Pick a film that describes our relationship. Be honest.'),
  ('question', 'play', 'What secret talent do you think I have?'),
  ('question', 'play', 'If we opened a cafe together, what would be on the menu and who would burn things?'),
  ('question', 'play', 'What is the strangest thing we have in common?'),
  ('question', 'play', 'Which of my habits do you pretend not to notice?'),
  ('question', 'play', 'What would we argue about if we were housemates and not a couple?'),
  -- gratitude
  ('gratitude', 'gratitude', 'Name something I did this week that you are thankful for.'),
  ('gratitude', 'gratitude', 'What do you appreciate about the people I love?'),
  ('gratitude', 'gratitude', 'What about our life together do you not want to take for granted?'),
  ('gratitude', 'gratitude', 'What have I taught you without meaning to?'),
  ('gratitude', 'gratitude', 'Thank me for something small.'),
  ('gratitude', 'gratitude', 'Which quality of mine do you wish you had more of?'),
  ('gratitude', 'gratitude', 'What are you grateful for about today?'),
  ('gratitude', 'gratitude', 'What did I do this month that made you proud of me?'),
  -- growing
  ('reflection', 'growing', 'What have you changed your mind about since we met?'),
  ('reflection', 'growing', 'What did you want to say the last time we argued?'),
  ('reflection', 'growing', 'When do you feel most like yourself with me?'),
  ('reflection', 'growing', 'What do you find hard to ask me for?'),
  ('reflection', 'growing', 'How have we changed since the beginning, for the better?'),
  ('reflection', 'growing', 'How could I make your hard days a little easier?'),
  ('reflection', 'growing', 'What do you need to hear from me this week?'),
  ('reflection', 'growing', 'What should I know about how you love?'),
  ('reflection', 'growing', 'What is a boundary of yours that I could respect better?'),
  ('reflection', 'growing', 'What are you still learning about me?'),
  -- together (small things to do, then talk about)
  ('activity', 'together', 'Send each other a song you love right now, then say why you picked it.'),
  ('activity', 'together', 'Write down three things you want for us this year. Compare them tonight.'),
  ('activity', 'together', 'Describe me in three words. No explaining until tonight.'),
  ('activity', 'together', 'Pick a photo from your phone from this month and tell the story behind it.'),
  ('activity', 'together', 'Tell me one thing you love about how I look today, in specific detail.'),
  ('activity', 'together', 'Name one place near us we have not been to and should.'),
  ('activity', 'together', 'Plan a ten minute date for tonight. What is it?'),
  ('activity', 'together', 'Say one thing you are proud of yourself for this week. I will do the same.');
