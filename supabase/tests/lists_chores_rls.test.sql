-- Row-level security and integrity tests for lists and chores.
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
select id as list_b from public.lists where household_id = :'hh_b' and kind = 'shopping' \gset
reset role;

-- --- default lists ---------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select string_agg(name, ',' order by sort) from public.lists) = 'Shopping,To-do', 'new household gets Shopping and To-do lists');
select id as list_a from public.lists where kind = 'shopping' \gset
select id as todo_a from public.lists where kind = 'todo' \gset

-- --- list items ------------------------------------------------------------------
insert into public.list_items (household_id, list_id, text) values (:'hh_a', :'list_a', 'Milk');
select pg_temp.ok((select count(*) from public.list_items) = 1, 'member can add a shopping item');
update public.list_items set done = true, done_at = now() where text = 'Milk';
select pg_temp.ok((select done from public.list_items where text = 'Milk'), 'member can tick an item');
insert into public.list_items (household_id, list_id, text, assignee_id) values (:'hh_a', :'todo_a', 'Book MOT', :'member_a');
select pg_temp.ok((select assignee_id from public.list_items where text = 'Book MOT') = :'member_a', 'to-do can be assigned to a member');

select pg_temp.throws(format($q$insert into public.list_items (household_id, list_id, text) values (%L, %L, 'Sneaky')$q$, :'hh_a', :'list_b'), 'cannot add an item to another household''s list using own household_id');
select pg_temp.throws(format($q$insert into public.list_items (household_id, list_id, text) values (%L, %L, 'Sneaky')$q$, :'hh_b', :'list_b'), 'cannot add an item to another household directly');
select pg_temp.throws(format($q$insert into public.list_items (household_id, list_id, text, assignee_id) values (%L, %L, 'Sneaky', %L)$q$, :'hh_a', :'todo_a', :'member_b'), 'cannot assign a to-do to another household''s member');
select pg_temp.throws(format($q$update public.list_items set list_id = %L$q$, :'todo_a'), 'list_id cannot be edited, even within the household');
select pg_temp.throws($q$update public.list_items set created_by = null$q$, 'created_by cannot be edited');
select pg_temp.throws(format($q$update public.list_items set household_id = %L$q$, :'hh_b'), 'household_id cannot be edited');
select pg_temp.throws(format($q$insert into public.list_items (household_id, list_id, text) values (%L, %L, '   ')$q$, :'hh_a', :'list_a'), 'blank items are rejected');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) from public.list_items) = 0, 'B1 cannot see household A items');
select pg_temp.ok((select count(*) from public.lists where household_id = :'hh_a') = 0, 'B1 cannot see household A lists');
update public.list_items set text = 'Hacked';
delete from public.list_items;
reset role;
select pg_temp.ok((select count(*) from public.list_items where household_id = :'hh_a' and text <> 'Hacked') = 2, 'B1 cannot change or delete household A items');

-- --- chores ----------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.members (household_id, display_name, role) values (:'hh_a', 'Arthur', 'child');
select id as arthur from public.members where display_name = 'Arthur' \gset
insert into public.chores (household_id, title, rrule, start_date) values (:'hh_a', 'Feed the cat', 'FREQ=DAILY', '2026-12-01') returning id as chore_a \gset
insert into public.chore_assignees (household_id, chore_id, member_id) values (:'hh_a', :'chore_a', :'arthur');
select pg_temp.ok((select count(*) from public.chore_assignees) = 1, 'chore can be assigned to a child');
insert into public.chore_completions (household_id, chore_id, due_date, completed_by) values (:'hh_a', :'chore_a', '2026-12-19', :'arthur');
select pg_temp.throws(format($q$insert into public.chore_completions (household_id, chore_id, due_date) values (%L, %L, '2026-12-19')$q$, :'hh_a', :'chore_a'), 'a chore can only be completed once per day');
select pg_temp.throws(format($q$insert into public.chore_assignees (household_id, chore_id, member_id) values (%L, %L, %L)$q$, :'hh_a', :'chore_a', :'member_b'), 'cannot assign a chore to another household''s member');
select pg_temp.throws($q$update public.chore_completions set due_date = '2026-12-20'$q$, 'completions cannot be edited, only added or removed');
delete from public.chore_completions where chore_id = :'chore_a';
select pg_temp.ok((select count(*) from public.chore_completions) = 0, 'a completion can be undone');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) from public.chores) = 0, 'B1 cannot see household A chores');
select pg_temp.ok((select count(*) from public.chore_assignees) = 0, 'B1 cannot see household A chore assignees');
select pg_temp.throws(format($q$insert into public.chore_completions (household_id, chore_id, due_date) values (%L, %L, '2026-12-20')$q$, :'hh_b', :'chore_a'), 'B1 cannot complete household A''s chore');
select pg_temp.throws(format($q$insert into public.chore_completions (household_id, chore_id, due_date) values (%L, %L, '2026-12-20')$q$, :'hh_a', :'chore_a'), 'B1 cannot add completions to household A');
reset role;

-- Removing a member un-assigns them rather than deleting the to-do.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.list_items (household_id, list_id, text, assignee_id) values (:'hh_a', :'todo_a', 'Tidy room', :'arthur');
delete from public.members where id = :'arthur';
select pg_temp.ok((select assignee_id is null from public.list_items where text = 'Tidy room'), 'removing a member keeps their to-dos, unassigned');
select pg_temp.ok((select count(*) from public.chore_assignees where member_id = :'arthur') = 0, 'removing a member removes their chore assignments');
reset role;

-- --- signed out --------------------------------------------------------------------
select pg_temp.login_anon();
select pg_temp.throws('select count(*) from public.list_items', 'anon cannot read list items');
select pg_temp.throws('select count(*) from public.chores', 'anon cannot read chores');
reset role;

\echo 'All lists and chores RLS tests passed'
rollback;
