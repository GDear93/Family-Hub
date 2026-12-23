-- Row-level security tests for phone reminders.
\set QUIET on
begin;

\ir helpers.sql

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'adult-a1@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'adult-a2@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'adult-b1@example.test');

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.create_household('Household A', 'George') as hh_a \gset
select id as member_a1 from public.members where household_id = :'hh_a' \gset
reset role;
insert into public.members (household_id, user_id, display_name) values (:'hh_a', '00000000-0000-0000-0000-0000000000a2', 'Partner') returning id as member_a2 \gset
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select public.create_household('Household B', 'Bob') as hh_b \gset
reset role;

\set ep '''https://web.push.apple.com/device-one'''
\set key '''BOr2rPCF0fTrUwmvdYFBJPeILjeuHDdJxAS6pdlbEyyS0dqh3uGkmmUEhSPpnOf2a3C-_vUULVLQmzlGd_oVl4c'''

-- A1 turns notifications on.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.save_push_subscription(:'hh_a', :ep, :key, 'abcdefghijklmnop', 'iPhone') as sub_a1 \gset
select pg_temp.ok((select count(*) from public.push_subscriptions) = 1, 'owner sees their own subscription');
select pg_temp.ok((select morning_time from public.notification_settings where member_id = :'member_a1') = '07:30', 'default morning summary is 07:30');
update public.notification_settings set morning_time = '06:45', evening_time = '19:00', event_reminders = false where member_id = :'member_a1';
select pg_temp.ok((select evening_time from public.notification_settings where member_id = :'member_a1') = '19:00', 'owner can change their settings');
select pg_temp.throws($q$insert into public.push_subscriptions (household_id, member_id, endpoint, p256dh, auth) values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'https://x', 'k', 'a')$q$, 'subscriptions are only saved through the function');
select pg_temp.throws(format($q$update public.notification_settings set member_id = %L where member_id = %L$q$, :'member_a2', :'member_a1'), 'cannot move settings to someone else');
select pg_temp.throws(format($q$select public.save_push_subscription(%L, 'https://web.push.apple.com/x', %L, 'abcdefghijklmnop')$q$, :'hh_b', :key), 'cannot subscribe in another household');
select pg_temp.throws('select * from private.notification_log', 'the send log is server-only');
reset role;

-- A2 (same household) cannot see or remove A1's devices or settings.
select pg_temp.login('00000000-0000-0000-0000-0000000000a2');
select pg_temp.ok((select count(*) from public.push_subscriptions) = 0, 'another adult in the household cannot see my devices');
select pg_temp.ok((select count(*) from public.notification_settings) = 0, 'another adult cannot see my settings');
delete from public.push_subscriptions where id = :'sub_a1';
update public.notification_settings set morning_time = null where member_id = :'member_a1';
select pg_temp.throws(format($q$insert into public.notification_settings (member_id, household_id) values (%L, %L)$q$, :'member_a1', :'hh_a'), 'cannot create settings for someone else');
-- A2 signs in on the same device: it moves to A2.
select public.save_push_subscription(:'hh_a', :ep, :key, 'abcdefghijklmnop', 'Kitchen iPad') as sub_a2 \gset
select pg_temp.ok((select count(*) from public.push_subscriptions) = 1, 'a device that changes hands moves to the new user');
reset role;
select pg_temp.ok((select morning_time from public.notification_settings where member_id = :'member_a1') = '06:45', 'A2 could not change A1''s settings');
select pg_temp.ok((select member_id from public.push_subscriptions where endpoint = :ep) = :'member_a2', 'only one row per device');

-- Household B sees nothing.
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) from public.push_subscriptions) = 0, 'B1 cannot see household A devices');
select pg_temp.ok((select count(*) from public.notification_settings) = 0, 'B1 cannot see household A settings');
reset role;

-- Event reminders.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.events (household_id, title, starts_at, ends_at, reminder_minutes) values (:'hh_a', 'Dentist', '2026-12-21 09:00+00', '2026-12-21 10:00+00', 15) returning id as ev \gset
update public.events set reminder_minutes = 60 where id = :'ev';
select pg_temp.ok((select reminder_minutes from public.events where id = :'ev') = 60, 'members can set an event reminder');
select pg_temp.throws(format($q$update public.events set reminder_minutes = 7 where id = %L$q$, :'ev'), 'only the offered reminder times are allowed');
reset role;

select pg_temp.login_anon();
select pg_temp.throws('select * from public.push_subscriptions', 'signed-out visitors cannot read subscriptions');
reset role;

\echo All reminders RLS tests passed
rollback;
