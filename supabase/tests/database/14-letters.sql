-- Letters: drafts and sealed letters are the author's alone, delivery is a clock not a flag, and nothing can be changed after it arrives.
begin;
select plan(44);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

create function pg_temp.letter(p_by text, p_to text, p_body text default 'Dear you.', p_subject text default null, p_occasion text default null, p_couple text default 'A') returns text language sql as $$
  select format('insert into public.letters (relationship_id, author_id, recipient_id, subject, body, occasion) values (%L, %L, %L, %L, %L, %L)',
    (select id from ids where name = p_couple), tests.uid(p_by), tests.uid(p_to), p_subject, p_body, p_occasion)
$$;
create function pg_temp.token(p text) returns text language sql as $$ select 'ExponentPushToken[' || p || '0123456789]' $$;
create function pg_temp.lid(p text) returns uuid language sql as $$ select id from public.letters where subject = p $$;
grant execute on function pg_temp.letter(text, text, text, text, text, text), pg_temp.token(text), pg_temp.lid(text) to public;
select tests.as_user(tests.uid('a2')); select public.register_device(pg_temp.token('a2phone'), 'ios'); select tests.reset();

-- Writing ------------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a1'), pg_temp.letter('a1', 'a2', 'Dear Ada, I wanted you to have this.', 'First')), 'ok', 'a letter can be written to your partner');
select is((select deliver_at from public.letters where subject = 'First'), null, 'and starts as a draft');
select alike(tests.try_as(tests.uid('a1'), pg_temp.letter('a1', 'a2', '  ')), '%check%', 'a letter needs words');
select alike(tests.try_as(tests.uid('a1'), pg_temp.letter('a1', 'a2', repeat('x', 20001))), '%check%', 'and has a limit');
select alike(tests.try_as(tests.uid('a1'), pg_temp.letter('a1', 'a2', 'x', null, 'revenge')), '%check%', 'the occasion must be one that exists');
select alike(tests.try_as(tests.uid('a1'), pg_temp.letter('a1', 'a1')), '%check%', 'you cannot write a letter to yourself');
select alike(tests.try_as(tests.uid('a1'), pg_temp.letter('a1', 'b1')), '%foreign key%', 'or to someone outside your space');
select alike(tests.try_as(tests.uid('a2'), pg_temp.letter('a1', 'a2')), '%row-level security%', 'nobody can write as someone else');
select alike(tests.try_as(tests.uid('b1'), pg_temp.letter('b1', 'a2', 'x', null, null, 'A')), '%row-level security%', 'or into another couple''s space');
select alike(tests.try_as(tests.uid('s'), pg_temp.letter('s', 'a2')), '%row-level security%', 'or without a space');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.letters (relationship_id, author_id, recipient_id, body, deliver_at) values (%L, %L, %L, ''x'', now())', (select id from ids where name = 'A'), tests.uid('a1'), tests.uid('a2'))), '%permission denied%', 'a letter cannot be created already delivered');

-- Drafts are private ---------------------------------------------------------------------------------------------------------------
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.letters'), 1::bigint, 'the author sees the draft');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.letters'), 0::bigint, 'the recipient does not');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.letters'), 0::bigint, 'nor does another couple');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2')), 0, 'a draft sends no notification');
select alike(tests.try_as(tests.uid('a2'), format('select public.seal_letter(%L)::text', pg_temp.lid('First'))), '%letter_not_found%', 'only the author can seal it');

-- Sealing for later ------------------------------------------------------------------------------------------------------------------
select is(tests.call_as(tests.uid('a1'), format('select to_jsonb(public.seal_letter(%L, now() + interval ''3 days''))', pg_temp.lid('First'))) is not null, true, 'the author seals it for three days from now');
select is((select deliver_at > now() + interval '2 days' from public.letters where subject = 'First'), true, 'it is set for then');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.letters'), 0::bigint, 'and the recipient still cannot tell it exists');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'letter_delivered' and sent_at is null and send_at > now() + interval '2 days'), 1, 'one notification is queued for the time of delivery');
select is((select body from public.push_outbox where user_id = tests.uid('a2') and kind = 'letter_delivered'), 'Sent you a letter.', 'which does not say what is in it');
select is(tests.try_as(tests.uid('a1'), 'update public.letters set body = ''Dear Ada, I changed my mind about one line.'' where subject = ''First'''), 'ok', 'a sealed letter can still be edited');
select is(tests.call_as(tests.uid('a1'), format('select to_jsonb(public.seal_letter(%L, now() + interval ''5 days''))', pg_temp.lid('First'))) is not null, true, 'and moved to another day');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'letter_delivered' and sent_at is null), 1, 'which replaces the queued notification rather than adding one');
select alike(tests.try_as(tests.uid('a1'), format('select to_jsonb(public.seal_letter(%L, now() + interval ''11 years''))', pg_temp.lid('First'))), '%invalid_date%', 'a date over ten years away is refused');
select tests.as_user(tests.uid('a1')); select public.unseal_letter(pg_temp.lid('First')); select tests.reset();
select is((select deliver_at from public.letters where subject = 'First'), null, 'it can be unsealed back to a draft');
select is((select count(*)::int from public.push_outbox where user_id = tests.uid('a2') and kind = 'letter_delivered'), 0, 'and the queued notification goes with it');

-- Delivery is the clock ---------------------------------------------------------------------------------------------------------------
select tests.as_user(tests.uid('a1')); select public.seal_letter(pg_temp.lid('First'), now() + interval '1 day'); select tests.reset();
select tests.sudo('update public.letters set deliver_at = now() where subject = ''First''');
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.letters'), 1::bigint, 'once the time has come the recipient sees it, with no job needed');
select is(tests.count_as(tests.uid('b1'), 'select 1 from public.letters'), 0::bigint, 'another couple still sees nothing');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.letters'), 1::bigint, 'and the author still has their copy');

-- After it arrives ------------------------------------------------------------------------------------------------------------------------------
select alike(tests.try_as(tests.uid('a1'), 'update public.letters set body = ''Take it back.'' where subject = ''First'''), '%letter_delivered%', 'a delivered letter cannot be edited');
select is(tests.try_as(tests.uid('a1'), 'delete from public.letters where subject = ''First'''), 'ok', 'nor deleted (this removes nothing)');
select is((select count(*)::int from public.letters where subject = 'First'), 1, 'it is still there');
select alike(tests.try_as(tests.uid('a1'), format('select public.unseal_letter(%L)::text', pg_temp.lid('First'))), '%letter_delivered%', 'nor unsealed');
select alike(tests.try_as(tests.uid('a1'), format('select to_jsonb(public.seal_letter(%L))', pg_temp.lid('First'))), '%letter_delivered%', 'nor sealed again');
select is(tests.try_as(tests.uid('a2'), 'update public.letters set body = ''Mine now.'' where subject = ''First'''), 'ok', 'the recipient''s attempt to edit changes nothing');
select is((select body from public.letters where subject = 'First') like 'Dear Ada%', true, 'and indeed changed nothing');

-- Sending now -----------------------------------------------------------------------------------------------------------------------------------------
select tests.sudo(pg_temp.letter('a1', 'a2', 'Just a note to say hello.', 'Now'));
select tests.as_user(tests.uid('a1')); select public.seal_letter(pg_temp.lid('Now')); select tests.reset();
select is(tests.count_as(tests.uid('a2'), 'select 1 from public.letters where subject = ''Now'''), 1::bigint, 'sealing with no date delivers at once');

-- Each person's own marks -----------------------------------------------------------------------------------------------------------------------
select is(tests.try_as(tests.uid('a2'), format('insert into public.letter_marks (letter_id, user_id, read_at) values (%L, %L, now())', pg_temp.lid('First'), tests.uid('a2'))), 'ok', 'the recipient can mark a letter as opened');
select is(tests.count_as(tests.uid('a1'), 'select 1 from public.letter_marks'), 0::bigint, 'the author cannot see that it was opened');
select is(tests.try_as(tests.uid('a1'), format('insert into public.letter_marks (letter_id, user_id, archived) values (%L, %L, true)', pg_temp.lid('First'), tests.uid('a1'))), 'ok', 'the author can archive their own copy');
select alike(tests.try_as(tests.uid('a1'), format('insert into public.letter_marks (letter_id, user_id, read_at) values (%L, %L, now())', pg_temp.lid('First'), tests.uid('a2'))), '%row-level security%', 'nobody can mark things for someone else');
select tests.sudo(pg_temp.letter('a1', 'a2', 'Not sent yet.', 'Hidden'));
select alike(tests.try_as(tests.uid('a2'), format('insert into public.letter_marks (letter_id, user_id, read_at) values (%L, %L, now())', pg_temp.lid('Hidden'), tests.uid('a2'))), '%row-level security%', 'and a letter that has not arrived cannot be marked by its recipient');

-- Going away ---------------------------------------------------------------------------------------------------------------------------------------------
delete from public.profiles where id = tests.uid('a1');
select is((select count(*)::int from public.letters), 0, 'letters go with their author''s account');

select * from finish();
rollback;
