-- Data rights: deleting a household and deleting your own account.
\set QUIET on
begin;

\ir helpers.sql

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'adult-a1@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'adult-a2@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'adult-b1@example.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'adult-c1@example.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'admin-d1@example.test');

-- Household A: two adults with logins and a child, plus lists and a Google-linked event.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.create_household('Household A', 'George') as hh_a \gset
reset role;
insert into public.members (household_id, user_id, display_name, role) values (:'hh_a', '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult') returning id as sam \gset
insert into public.members (household_id, display_name, role) values (:'hh_a', 'Arthur', 'child');
select set_config('app.google_sync', 'on', true);
insert into public.events (household_id, title, starts_at, ends_at, google_event_id, sync_state)
  values (:'hh_a', 'Swimming', '2026-12-21 17:00+00', '2026-12-21 18:00+00', 'g1', 'synced') returning id as ev \gset
select set_config('app.google_sync', '', true);
insert into public.event_members (household_id, event_id, member_id) values (:'hh_a', :'ev', :'sam');

-- Household B: one adult.
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select public.create_household('Household B', 'Bob') as hh_b \gset
reset role;

-- Someone outside the household can't delete it; the name must match.
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.throws(format($q$select public.delete_household(%L, 'Household A')$q$, :'hh_a'), 'another household cannot delete it');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.throws(format($q$select public.delete_household(%L, 'household a')$q$, :'hh_a'), 'the confirmation must match the name exactly');
reset role;
select pg_temp.login_anon();
select pg_temp.throws(format($q$select public.delete_household(%L, 'Household A')$q$, :'hh_a'), 'signed-out users cannot call it');
reset role;

-- Sam leaves: allowed, because George still has a login. Their member row goes too.
select pg_temp.login('00000000-0000-0000-0000-0000000000a2');
select public.delete_my_account();
reset role;
select pg_temp.ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000a2'), 'deleting your account removes the login');
select pg_temp.ok(not exists (select 1 from public.members where id = :'sam'), 'and your member row');
select pg_temp.ok(not exists (select 1 from public.event_members where member_id = :'sam'), 'and your place on events');
select pg_temp.ok(exists (select 1 from public.households where id = :'hh_a'), 'the household stays');

-- George is now the only adult with a login, so must delete the household instead.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.throws('select public.delete_my_account()', 'the last adult with a login cannot just leave');
select public.delete_household(:'hh_a', ' Household A ');
reset role;
select pg_temp.ok(not exists (select 1 from public.households where id = :'hh_a'), 'the household is deleted');
select pg_temp.ok(not exists (select 1 from public.members where household_id = :'hh_a'), 'with its members');
select pg_temp.ok(not exists (select 1 from public.events where household_id = :'hh_a'), 'and events');
select pg_temp.ok(not exists (select 1 from private.google_deletions where household_id = :'hh_a'), 'without queuing Google deletions');
select pg_temp.ok(exists (select 1 from public.households where id = :'hh_b'), 'other households are untouched');
select pg_temp.ok(exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000a1'), 'the login stays, ready to start again');

-- With no household left, George can delete his login too.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.delete_my_account();
reset role;
select pg_temp.ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000a1'), 'an adult with no household can delete their account');

-- The app admin can't delete themselves from the app.
insert into private.app_admins (user_id) values ('00000000-0000-0000-0000-0000000000d1') on conflict do nothing;
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select pg_temp.throws('select public.delete_my_account()', 'the app admin cannot delete their account');
reset role;

\echo All data rights tests passed
rollback;
