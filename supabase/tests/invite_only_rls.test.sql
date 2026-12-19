-- Invite-only sign-up: admin-only management and the before-user-created hook.
\set QUIET on
begin;

\ir helpers.sql

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'partner@example.test');
-- Tests start from an empty user table, so make the owner an admin explicitly.
insert into private.app_admins (user_id) values ('00000000-0000-0000-0000-0000000000a1') on conflict do nothing;

-- The owner manages invites.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok(public.is_app_admin(), 'owner is an app admin');
select public.invite_signup('  Friend@Example.TEST ');
select public.invite_signup('friend@example.test');
select pg_temp.ok((select count(*) from public.list_signup_invites()) = 1, 'invites are stored once, lower-cased and trimmed');
select pg_temp.ok((select email from public.list_signup_invites()) = 'friend@example.test', 'invite email is normalised');
select pg_temp.throws($q$select public.invite_signup('not-an-email')$q$, 'invalid emails are rejected');
select pg_temp.throws('select count(*) from private.signup_invites', 'the invite table is not readable directly');
reset role;

-- Anyone else cannot.
select pg_temp.login('00000000-0000-0000-0000-0000000000a2');
select pg_temp.ok(not public.is_app_admin(), 'other users are not admins');
select pg_temp.throws($q$select public.invite_signup('mate@example.test')$q$, 'non-admins cannot invite');
select pg_temp.throws($q$select * from public.list_signup_invites()$q$, 'non-admins cannot list invites');
select pg_temp.throws($q$select public.revoke_signup_invite('friend@example.test')$q$, 'non-admins cannot remove invites');
select pg_temp.throws($q$select public.hook_before_user_created('{"user":{"email":"x@example.test"}}')$q$, 'users cannot call the hook');
reset role;

select pg_temp.login_anon();
select pg_temp.throws($q$select public.invite_signup('x@example.test')$q$, 'anon cannot invite');
reset role;

-- The hook: Supabase Auth (supabase_auth_admin) may call it; nobody else may.
select pg_temp.ok(has_function_privilege('supabase_auth_admin', 'public.hook_before_user_created(jsonb)', 'execute'), 'Supabase Auth can call the hook');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.hook_before_user_created(jsonb)', 'execute'), 'signed-in users cannot call the hook');
select pg_temp.ok(not has_function_privilege('anon', 'public.hook_before_user_created(jsonb)', 'execute'), 'anon cannot call the hook');
select pg_temp.ok(public.hook_before_user_created('{"user":{"email":"FRIEND@example.test"}}') = '{}'::jsonb, 'hook allows an invited email (any case)');
select pg_temp.ok((public.hook_before_user_created('{"user":{"email":"stranger@example.test"}}') -> 'error' ->> 'http_code') = '403', 'hook refuses an uninvited email');
select pg_temp.ok((public.hook_before_user_created('{"user":{"phone":"+447700900000"}}') -> 'error') is not null, 'hook refuses sign-ups without an email');

-- Revoking stops future sign-ups.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.revoke_signup_invite('friend@example.test');
reset role;
select pg_temp.ok((public.hook_before_user_created('{"user":{"email":"friend@example.test"}}') -> 'error') is not null, 'a removed invite no longer allows sign-up');

\echo 'All invite-only tests passed'
rollback;
