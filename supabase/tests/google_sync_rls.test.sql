-- Google Calendar sync: triggers, tombstones and the connect/status/disconnect functions.
\set QUIET on
begin;

\ir helpers.sql

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'adult-a1@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'adult-b1@example.test');

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.create_household('Household A', 'George') as hh_a \gset
reset role;
insert into public.members (household_id, display_name, role) values (:'hh_a', 'Arthur', 'child') returning id as child \gset
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select public.create_household('Household B', 'Bob') as hh_b \gset
reset role;

-- App inserts can't forge sync fields and start dirty.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.events (household_id, title, starts_at, ends_at, google_event_id, read_only)
  values (:'hh_a', 'Swimming', '2026-12-21 17:00+00', '2026-12-21 18:00+00', 'forged', true) returning id as ev \gset
select pg_temp.ok((select google_event_id is null and not read_only and sync_state = 'dirty' from public.events where id = :'ev'), 'app inserts cannot set sync fields');
select pg_temp.throws(format($q$update public.events set sync_state = 'synced' where id = %L$q$, :'ev'), 'app cannot mark an event synced');
reset role;

-- The sync process links it to Google and marks it synced.
select set_config('app.google_sync', 'on', true);
update public.events set google_event_id = 'g1', google_etag = '"1"', sync_state = 'synced' where id = :'ev';
select set_config('app.google_sync', '', true);
select pg_temp.ok((select sync_state = 'synced' and google_event_id = 'g1' from public.events where id = :'ev'), 'sync writes are not marked dirty');

-- App edits to synced fields mark it dirty; Family Hub-only fields don't.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
update public.events set countdown = true, reminder_minutes = 15 where id = :'ev';
reset role;
select pg_temp.ok((select sync_state from public.events where id = :'ev') = 'synced', 'countdown/reminder changes do not trigger a push');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
update public.events set title = 'Swimming lesson' where id = :'ev';
reset role;
select pg_temp.ok((select sync_state from public.events where id = :'ev') = 'dirty', 'editing the title marks it for pushing');

select set_config('app.google_sync', 'on', true);
update public.events set sync_state = 'synced' where id = :'ev';
select set_config('app.google_sync', '', true);
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.event_members (event_id, household_id, member_id) values (:'ev', :'hh_a', :'child');
reset role;
select pg_temp.ok((select sync_state from public.events where id = :'ev') = 'dirty', 'changing who is on it marks it for pushing');

-- Read-only (Google-only repeat) events can't be edited here, but can be deleted.
select set_config('app.google_sync', 'on', true);
insert into public.events (household_id, title, starts_at, ends_at, google_event_id, read_only, sync_state)
  values (:'hh_a', 'Book club', '2026-12-08 19:00+00', '2026-12-08 21:00+00', 'g2', true, 'synced') returning id as ro \gset
select set_config('app.google_sync', '', true);
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.throws(format($q$update public.events set title = 'x' where id = %L$q$, :'ro'), 'read-only events cannot be edited');

-- Deleting a linked event leaves a tombstone for Google, and takes its moved occurrences with it.
reset role;
select set_config('app.google_sync', 'on', true);
insert into public.events (household_id, title, starts_at, ends_at, google_event_id, google_recurring_event_id, sync_state)
  values (:'hh_a', 'Book club (moved)', '2026-12-09 19:00+00', '2026-12-09 21:00+00', 'g2_x', 'g2', 'synced');
select set_config('app.google_sync', '', true);
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
delete from public.events where id = :'ro';
reset role;
select pg_temp.ok(not exists (select 1 from public.events where google_event_id = 'g2_x'), 'moved occurrences go with their series');
select pg_temp.ok(not exists (select 1 from private.google_deletions where google_event_id = 'g2_x'), 'and are not queued separately');
select pg_temp.ok(exists (select 1 from private.google_deletions where household_id = :'hh_a' and google_event_id = 'g2'), 'deleting a linked event queues the Google deletion');

-- Private tables are out of reach.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.throws('select * from private.calendar_links', 'calendar links are not readable from the app');
select pg_temp.throws('select * from private.google_deletions', 'tombstones are not readable from the app');

-- Connect / status / disconnect.
reset role;
insert into private.calendar_links (household_id, refresh_token_enc, status, calendar_name, google_email) values (:'hh_a', 'enc', 'connected', 'Family', 'family@example.test');

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select calendar_name from public.google_calendar_status(:'hh_a')) = 'Family', 'members can see the connection status');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) from public.google_calendar_status(:'hh_a')) = 0, 'another household cannot see it');
select pg_temp.throws(format('select public.disconnect_google_calendar(%L)', :'hh_a'), 'another household cannot disconnect');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.events (household_id, title, starts_at, ends_at) values (:'hh_a', 'Local only', '2026-12-30 10:00+00', '2026-12-30 11:00+00');
select public.disconnect_google_calendar(:'hh_a');
reset role;
select pg_temp.ok(not exists (select 1 from private.calendar_links where household_id = :'hh_a'), 'disconnect removes the link');
select pg_temp.ok((select count(*) from public.events where household_id = :'hh_a') = 1, 'disconnect removes Google events but keeps local ones');
select pg_temp.ok(not exists (select 1 from private.google_deletions where household_id = :'hh_a'), 'disconnect does not queue Google deletions');

\echo All Google sync tests passed
rollback;
