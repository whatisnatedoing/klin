-- 0014 bucket list and date ideas: things to do together, and a shelf of ideas to start from.
--
-- Rules that matter (docs/KLIN-master-prompt.md 7.12, 7.13):
--  * date_ideas is a read-only catalogue. Everyone signed in can read the active ones; nobody but the service can change them.
--  * The bucket list belongs to the space, not to one person: either of you can add, edit, tick off or untick an item. Only the person
--    who added an item can delete it (so a partner cannot remove your dream), unless that person's account is gone, in which case either can.
--  * An item stays when its author's account is deleted, like a shared calendar event. It is shared planning, not personal writing.
--  * Ticking an item off can carry a memory (completion_memory_id), which must be a memory in the same space. Unticking removes that link.
--  * Your partner is told when you add something and when something is ticked off, never what it is.
--  * Inspiration photos are not part of this migration; photos for the diary, letters and this list come together in a later step.

create table public.date_ideas (
  id                    uuid primary key default gen_random_uuid(),
  title                 text not null unique check (char_length(btrim(title)) between 1 and 80),
  description           text not null check (char_length(btrim(description)) between 1 and 400),
  category              text not null check (category in ('at_home', 'outdoors', 'budget', 'long_distance', 'movie_night', 'cooking', 'games', 'conversation', 'weekend', 'special_occasion')),
  tier                  text not null default 'free' check (tier in ('free', 'plus')),
  long_distance_friendly boolean not null default false,
  active                boolean not null default true,
  created_at            timestamptz not null default now()
);
alter table public.date_ideas enable row level security;
create policy date_ideas_select on public.date_ideas for select to authenticated using (active and tier = 'free');
revoke all on public.date_ideas from anon, authenticated;
grant select on public.date_ideas to authenticated;
grant select, insert, update, delete on public.date_ideas to service_role;

create table public.bucket_list_items (
  id                   uuid primary key default gen_random_uuid(),
  relationship_id      uuid not null references public.relationships (id) on delete cascade,
  author_id            uuid references public.profiles (id) on delete set null,
  title                text not null check (char_length(btrim(title)) between 1 and 120),
  description          text check (description is null or char_length(description) <= 1000),
  category             text not null default 'other' check (category in ('at_home', 'outdoors', 'budget', 'long_distance', 'movie_night', 'cooking', 'games', 'conversation', 'weekend', 'special_occasion', 'travel', 'other')),
  target_on            date check (target_on is null or target_on between date '2000-01-01' and date '2199-12-31'),
  date_idea_id         uuid references public.date_ideas (id) on delete set null,
  completed_at         timestamptz,
  completion_memory_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  foreign key (completion_memory_id, relationship_id) references public.memories (id, relationship_id) on delete set null (completion_memory_id),
  check (completion_memory_id is null or completed_at is not null)
);
create index bucket_list_items_rel_idx on public.bucket_list_items (relationship_id, created_at desc);
create index bucket_list_items_author_idx on public.bucket_list_items (author_id);

create trigger bucket_list_items_updated before update on public.bucket_list_items for each row execute function public.set_updated_at();
create trigger bucket_list_items_immutable before update on public.bucket_list_items for each row
  execute function public.forbid_column_change('id', 'relationship_id', '~author_id', '~date_idea_id', 'created_at');

-- Unticking an item lets go of its memory.
create function private.bucket_list_items_untick() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.completed_at is null then new.completion_memory_id := null; end if;
  return new;
end $$;
create trigger bucket_list_items_untick before update on public.bucket_list_items for each row execute function private.bucket_list_items_untick();
revoke all on function private.bucket_list_items_untick() from public, anon, authenticated;

alter table public.bucket_list_items enable row level security;
create policy bucket_select on public.bucket_list_items for select to authenticated using (public.can_read_relationship(relationship_id));
create policy bucket_insert on public.bucket_list_items for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy bucket_update on public.bucket_list_items for update to authenticated
  using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
create policy bucket_delete on public.bucket_list_items for delete to authenticated
  using (public.is_member(relationship_id) and (author_id is null or author_id = (select auth.uid())));

revoke all on public.bucket_list_items from anon, authenticated;
grant select on public.bucket_list_items to authenticated;
grant insert (relationship_id, author_id, title, description, category, target_on, date_idea_id) on public.bucket_list_items to authenticated;
grant update (title, description, category, target_on, completed_at, completion_memory_id) on public.bucket_list_items to authenticated;
grant delete on public.bucket_list_items to authenticated;
grant select, insert, update, delete on public.bucket_list_items to service_role;

-- Telling your partner, never what ----------------------------------------------------------------------------------------------------
alter table public.push_outbox drop constraint push_outbox_kind_check;
alter table public.push_outbox add constraint push_outbox_kind_check
  check (kind in ('message', 'event_new', 'event_answer', 'memory_new', 'reminder', 'question_answer', 'mood_shared', 'diary_shared', 'diary_comment', 'letter_delivered', 'bucket_new', 'bucket_done'));

create function private.push_on_bucket() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); v_to uuid;
begin
  if v_actor is null then return new; end if;
  v_to := private.partner_of(new.relationship_id, v_actor);
  if v_to is null then return new; end if;
  if tg_op = 'INSERT' then
    perform private.enqueue_push(v_to, 'bucket_new', private.name_for(v_to, v_actor, new.relationship_id), 'Added something to your bucket list.',
      jsonb_build_object('t', 'bucket', 'id', new.id), 'bucket:' || new.id::text);
  elsif old.completed_at is null and new.completed_at is not null then
    perform private.enqueue_push(v_to, 'bucket_done', private.name_for(v_to, v_actor, new.relationship_id), 'Ticked something off your bucket list.',
      jsonb_build_object('t', 'bucket', 'id', new.id), 'bucketdone:' || new.id::text);
  end if;
  return new;
end $$;
create trigger push_on_bucket after insert or update of completed_at on public.bucket_list_items for each row execute function private.push_on_bucket();
revoke all on function private.push_on_bucket() from public, anon, authenticated;

-- The ideas ------------------------------------------------------------------------------------------------------------------------------
insert into public.date_ideas (title, description, category, long_distance_friendly) values
('Blanket fort, adults only', 'Pull every cushion into one room and eat dinner inside it. Phones stay outside.', 'at_home', false),
('Breakfast for dinner', 'Pancakes, eggs, whatever feels wrong at eight in the evening. Make it together and eat it slowly.', 'at_home', false),
('Home spa night', 'Face masks, a foot soak, one playlist. Trade shoulder rubs until someone falls asleep.', 'at_home', false),
('Swap playlists', 'Each of you makes ten songs the other has never heard. Listen in order and guess whose is whose.', 'at_home', true),
('Rearrange one room', 'Pick a room and move everything. Argue about the sofa. Keep the new layout for a month.', 'at_home', false),
('Candlelit takeaway', 'Order from somewhere you have never tried, plate it properly and turn the big light off.', 'at_home', false),
('Sunrise walk', 'Set the alarm earlier than feels reasonable and walk somewhere with a view. Bring something warm to drink.', 'outdoors', false),
('Picnic with one rule', 'Each of you brings one thing the other has not seen. No phones on the blanket.', 'outdoors', false),
('Find a new park', 'Pick one neither of you has been to and walk every path in it.', 'outdoors', false),
('Stargazing', 'Drive somewhere dark, lie back and count satellites. Bring a blanket and a flask.', 'outdoors', false),
('Bike somewhere unplanned', 'Choose a direction, ride for an hour, and eat wherever you end up.', 'outdoors', false),
('A day by the water', 'Any water will do. Swim if you dare, paddle if you do not, nap on the bank.', 'outdoors', false),
('Free museum afternoon', 'Find a museum or gallery with no entry fee. Each of you picks a favourite piece and explains why.', 'budget', false),
('Small-budget gift swap', 'Agree a tiny amount and buy each other something with it. Open them together.', 'budget', false),
('Cook from the cupboard', 'No shopping. Make dinner from whatever is in the house and give it a name.', 'budget', false),
('Library date', 'Pick a book for each other. Read the first chapter side by side.', 'budget', false),
('Market walk', 'Wander, taste, and buy one thing for the other without them seeing.', 'budget', false),
('Photo walk', 'One phone each, one hour, one theme. Compare what you saw.', 'budget', false),
('Same film, same minute', 'Press play together on a call and keep the chat open for reactions.', 'long_distance', true),
('Cook the same dish apart', 'Pick one recipe and cook it on a video call. Eat together even though the tables are far apart.', 'long_distance', true),
('Send a box', 'Post a small parcel with five things that made you think of them. Open it together on a call.', 'long_distance', true),
('Walk and talk', 'Both go outside at the same time and call. Describe what you can each see.', 'long_distance', true),
('Two truths and a wish', 'Take turns on a call: two true things about your week and one thing you want.', 'long_distance', true),
('Plan the next visit', 'Spend an evening planning your next time together in detail: what you will cook, where you will walk, what you will do first.', 'long_distance', true),
('Their favourite, your first', 'Watch the film they love most that you have never seen. No commentary until the credits.', 'movie_night', true),
('Double bill', 'One film each, back to back. Whoever loses the argument picks the snacks.', 'movie_night', true),
('Silent film night', 'Mute it and make up the dialogue.', 'movie_night', false),
('Start a series from the beginning', 'Pick something old and start at episode one. Keep a tally of the cliffhangers.', 'movie_night', true),
('Documentary about nothing you know', 'Choose a subject neither of you knows anything about. Argue about it afterwards.', 'movie_night', true),
('The empty matinee', 'Go to a weekday afternoon showing and share one very large popcorn.', 'movie_night', false),
('Pasta from scratch', 'Flour, eggs, a rolling pin. It will be uneven and it will still taste better than shop pasta.', 'cooking', false),
('Cook each other''s childhood meal', 'Ask for the dish they grew up with and learn it from their description.', 'cooking', true),
('Mystery basket', 'One of you buys five ingredients in secret. The other has to make dinner out of them.', 'cooking', false),
('Bake something ridiculous', 'A cake with too many layers, or bread shaped like an animal.', 'cooking', false),
('Street food at home', 'Pick a city and recreate its street food. Eat with your hands.', 'cooking', false),
('Dessert first', 'Make the dessert, eat it, and then decide whether you still want dinner.', 'cooking', false),
('Card night with stakes', 'Small ones. The loser washes up or tells a secret.', 'games', true),
('A board game you have never played', 'Buy or borrow one, read the rules aloud together, and be bad at it.', 'games', false),
('A thousand-piece puzzle', 'Start it on Friday. Whoever places the last piece chooses what you do on Sunday.', 'games', false),
('Co-op video game', 'Pick one you can finish together, and do not skip the cutscenes.', 'games', true),
('Trivia about each other', 'Each write ten questions about the other. Keep score.', 'games', true),
('Charades from your own life', 'Act out moments from your relationship and see how fast the other gets them.', 'games', false),
('The thirty-six questions', 'The famous list. Go slowly. You do not have to finish it in one night.', 'conversation', true),
('Letters you will not send', 'Each write what you were afraid to say in the first year. Read them aloud and keep them.', 'conversation', true),
('Where we were', 'Tell each other what you remember about the first week you met, then compare. You will have remembered different things.', 'conversation', true),
('An ordinary Tuesday, five years out', 'Describe a normal weekday five years from now, in detail. Compare.', 'conversation', true),
('Rose, thorn, seed', 'Each share one good thing, one hard thing and one thing you are hoping for.', 'conversation', true),
('What I never asked', 'Take turns asking one question you have always wondered about the other.', 'conversation', true),
('A day trip by train', 'Pick a town on the line that you have never visited and go without a plan.', 'weekend', false),
('One night off the grid', 'A cabin or a campsite somewhere with no signal.', 'weekend', false),
('Brunch crawl', 'Three places, one dish each, and a verdict on every one.', 'weekend', false),
('A do-nothing day', 'Cancel everything. Stay in bed late, read, and see where the day goes.', 'weekend', false),
('Volunteer together', 'Give a few hours to something local, and talk about it on the way home.', 'weekend', false),
('Thrift-shop makeover', 'Pick an outfit for each other from a charity shop, with a small limit.', 'weekend', false),
('Recreate your first date', 'Go back to the same place, order the same thing, and tell the story of how it went.', 'special_occasion', false),
('A year in twelve photos', 'Choose one photo for each month of the last year and put them in order. Write a line under each.', 'special_occasion', true),
('Ask a friend to hide a note', 'Someone you both trust leaves a note somewhere your partner will find it today.', 'special_occasion', false),
('A time capsule', 'Write to yourselves a year ahead, seal the letters and set a date to open them.', 'special_occasion', true),
('Dress up for dinner at home', 'Put the good clothes on and cook something that takes too long.', 'special_occasion', false),
('A day of their favourites', 'Plan a whole day around everything your partner loves, so they do not have to decide anything.', 'special_occasion', false);
