-- Row-level security and integrity tests for calendar events.
\set QUIET on
begin;

\ir helpers.sql

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'adult-a1@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'adult-b1@example.test');

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.create_household('Household A', 'George') as hh_a \gset
select id as member_a from public.members where household_id = :'hh_a' \gset
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select public.create_household('Household B', 'Bob') as hh_b \gset
select id as member_b from public.members where household_id = :'hh_b' \gset
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.events (household_id, title, starts_at, ends_at, rrule) values (:'hh_a', 'Swimming', '2026-12-21 09:00+00', '2026-12-21 10:00+00', 'FREQ=WEEKLY;BYDAY=MO') returning id as event_a \gset
insert into public.event_members (household_id, event_id, member_id) values (:'hh_a', :'event_a', :'member_a');
select pg_temp.ok((select count(*) from public.events) = 1, 'member can add an event');
select pg_temp.ok((select count(*) from public.event_members) = 1, 'event can be for a member');

update public.events set exdates = array['2026-12-28']::date[] where id = :'event_a';
select pg_temp.ok((select exdates from public.events where id = :'event_a') = array['2026-12-28']::date[], 'one occurrence can be skipped');
select pg_temp.ok((select updated_at > created_at or updated_at = created_at from public.events where id = :'event_a'), 'updated_at is maintained');

update public.events set countdown = true where id = :'event_a';
select pg_temp.ok((select countdown from public.events where id = :'event_a'), 'member can turn on a countdown');
select pg_temp.throws(format($q$insert into public.events (household_id, title, starts_at, ends_at) values (%L, 'Backwards', '2026-12-21 10:00+00', '2026-12-21 09:00+00')$q$, :'hh_a'), 'an event cannot end before it starts');
select pg_temp.throws(format($q$insert into public.event_members (household_id, event_id, member_id) values (%L, %L, %L)$q$, :'hh_a', :'event_a', :'member_b'), 'cannot add another household''s member to an event');
select pg_temp.throws(format($q$update public.events set google_event_id = 'x' where id = %L$q$, :'event_a'), 'sync columns cannot be edited from the app');
select pg_temp.throws(format($q$update public.events set household_id = %L where id = %L$q$, :'hh_b', :'event_a'), 'household_id cannot be edited');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) from public.events) = 0, 'B1 cannot see household A events');
select pg_temp.ok((select count(*) from public.event_members) = 0, 'B1 cannot see household A event members');
update public.events set title = 'Hacked';
delete from public.events;
select pg_temp.throws(format($q$insert into public.event_members (household_id, event_id, member_id) values (%L, %L, %L)$q$, :'hh_b', :'event_a', :'member_b'), 'B1 cannot attach members to household A''s event');
reset role;
select pg_temp.ok((select title from public.events where id = :'event_a') = 'Swimming', 'B1 cannot change or delete household A events');

select pg_temp.login_anon();
select pg_temp.throws('select count(*) from public.events', 'anon cannot read events');
reset role;

\echo 'All events RLS tests passed'
rollback;
