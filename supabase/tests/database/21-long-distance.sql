-- Long-distance mode: the switch, the two time zones, and a visit as a milestone.
begin;
select plan(11);
select tests.create_world();
create temp table ids (name text primary key, id uuid);
grant all on ids to public;
insert into ids values ('A', tests.space_of('a1')), ('B', tests.space_of('b1'));

select is(tests.try_as(tests.uid('a1'), format($$update public.relationships set long_distance_mode = true where id = %L$$, (select id from ids where name = 'A'))), 'ok', 'one of you can switch long-distance mode on');
select is((select long_distance_mode from public.relationships where id = (select id from ids where name = 'A')), true, 'and it is on for the space');
select is(tests.try_as(tests.uid('a2'), format($$update public.relationships set long_distance_mode = false where id = %L$$, (select id from ids where name = 'A'))), 'ok', 'the other can switch it off');
select is((select long_distance_mode from public.relationships where id = (select id from ids where name = 'A')), false, 'and it is off again');
select tests.try_as(tests.uid('b1'), format($$update public.relationships set long_distance_mode = true where id = %L$$, (select id from ids where name = 'A')));
select is((select long_distance_mode from public.relationships where id = (select id from ids where name = 'A')), false, 'another couple cannot change it');

select is(tests.try_as(tests.uid('a1'), format($$update public.profiles set timezone = 'Pacific/Auckland' where id = %L$$, tests.uid('a1'))), 'ok', 'you can update your own time zone');
select is(tests.try_as(tests.uid('a2'), format($$select timezone from public.profiles where id = %L$$, tests.uid('a1'))), 'ok', 'your partner can read it');
select is(tests.count_as(tests.uid('b1'), format($$select 1 from public.profiles where id = %L$$, tests.uid('a1'))), 0::bigint, 'another couple cannot');
select alike(tests.try_as(tests.uid('a1'), format($$update public.profiles set timezone = 'Mars/Olympus' where id = %L$$, tests.uid('a1'))), '%invalid_timezone%', 'a time zone that does not exist is refused');

select is(tests.try_as(tests.uid('a1'), format($$insert into public.milestones (relationship_id, author_id, kind, title, on_date) values (%L, %L, 'visit', 'Next visit', current_date + 30)$$, (select id from ids where name = 'A'), tests.uid('a1'))), 'ok', 'a visit is a kind of milestone');
select alike(tests.try_as(tests.uid('a1'), format($$insert into public.milestones (relationship_id, author_id, kind, title, on_date) values (%L, %L, 'holiday', 'x', current_date)$$, (select id from ids where name = 'A'), tests.uid('a1'))), '%violates check constraint%', 'and other kinds are still refused');
select * from finish();
rollback;
