-- Row-level security tests for households, members and invites.
-- Run with: psql -v ON_ERROR_STOP=1 -f supabase/tests/households_rls.test.sql "<db url>"
-- Everything runs in one transaction and is rolled back.
\set QUIET on
begin;

-- --- test helpers (pg_temp = this session only) -----------------------------
create function pg_temp.ok(cond boolean, description text) returns void language plpgsql as $$
begin
  if cond is distinct from true then
    raise exception 'FAIL: %', description;
  end if;
  raise notice 'ok - %', description;
end $$;

create function pg_temp.throws(sql text, description text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'ok - % (%)', description, sqlerrm;
    return;
  end;
  raise exception 'FAIL: expected an error: %', description;
end $$;

-- Switch to a signed-in user (call `reset role;` first when already switched).
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- --- fixtures -----------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'adult-a1@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'adult-a2@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'adult-b1@example.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'no-household@example.test');

-- A1 creates household A, B1 creates household B.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.create_household('  Household A ', 'George') as hh_a \gset
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select public.create_household('Household B', 'Bob') as hh_b \gset
reset role;

-- --- signed-in users can use the tables through the API (explicit grants) ----------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select count(*) from public.members where user_id = '00000000-0000-0000-0000-0000000000a1') = 1, 'signed-in user can read their own member row');
select pg_temp.ok((select count(*) from public.households) = 1, 'signed-in user can read their household');
reset role;

-- --- creating a household -------------------------------------------------------
select pg_temp.ok((select name from public.households where id = :'hh_a') = 'Household A', 'household name is trimmed');
select pg_temp.ok((select role::text from public.members where household_id = :'hh_a' and user_id = '00000000-0000-0000-0000-0000000000a1') = 'adult', 'creator becomes an adult member');

-- --- isolation between households -------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) from public.households) = 1, 'B1 sees only one household');
select pg_temp.ok((select count(*) from public.households where id = :'hh_a') = 0, 'B1 cannot see household A');
select pg_temp.ok((select count(*) from public.members where household_id = :'hh_a') = 0, 'B1 cannot see household A members');

update public.households set name = 'Hacked' where id = :'hh_a';
reset role;
select pg_temp.ok((select name from public.households where id = :'hh_a') = 'Household A', 'B1 cannot rename household A');

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.throws(format($q$insert into public.members (household_id, display_name, role) values (%L, 'Intruder', 'child')$q$, :'hh_a'), 'B1 cannot add a member to household A');
select pg_temp.throws(format($q$select public.create_invite(%L)$q$, :'hh_a'), 'B1 cannot create an invite for household A');
select pg_temp.ok((select count(*) from public.household_invites) = 0, 'B1 sees no invites');
delete from public.members where household_id = :'hh_a';
reset role;
select pg_temp.ok((select count(*) from public.members where household_id = :'hh_a') = 1, 'B1 cannot delete household A members');

-- A user can't attach a login to a household, even their own, except through an invite.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select pg_temp.throws(format($q$insert into public.members (household_id, user_id, display_name) values (%L, '00000000-0000-0000-0000-0000000000c1', 'Sneaky')$q$, :'hh_a'), 'adult cannot link another login directly');
select pg_temp.throws(format($q$insert into public.members (household_id, display_name) values (%L, 'Sneaky')$q$, :'hh_b'), 'A1 cannot add members to household B');
select pg_temp.throws($q$update public.members set user_id = '00000000-0000-0000-0000-0000000000c1'$q$, 'user_id column cannot be edited');
select pg_temp.throws(format($q$update public.members set household_id = %L$q$, :'hh_b'), 'household_id column cannot be edited');
select pg_temp.throws($q$insert into public.households (name) values ('Direct')$q$, 'households cannot be inserted directly');

-- --- children (members without a login) ------------------------------------------------
insert into public.members (household_id, display_name, role, colour) values (:'hh_a', 'Son', 'child', '#16a34a');
select pg_temp.ok((select count(*) from public.members where household_id = :'hh_a') = 2, 'adult can add a child');
select pg_temp.throws(format($q$insert into public.members (household_id, display_name, colour) values (%L, 'Bad colour', 'red')$q$, :'hh_a'), 'colour must be a hex value');

-- --- invites -------------------------------------------------------------------------------
select public.create_invite(:'hh_a') as code \gset
select pg_temp.ok(:'code' ~ '^[A-HJ-NP-Z2-9]{10}$', 'invite code is 10 unambiguous characters');
select pg_temp.ok((select count(*) from public.household_invites where household_id = :'hh_a') = 1, 'adult can see their invites');
reset role;

-- Someone with no household can't see anything.
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select pg_temp.ok((select count(*) from public.households) = 0, 'user without a household sees no households');
select pg_temp.ok((select count(*) from public.household_invites) = 0, 'user without a household sees no invites');
reset role;

-- A2 joins with the code (lower case with a space, to check it's forgiving).
select pg_temp.login('00000000-0000-0000-0000-0000000000a2');
select public.accept_invite(lower(substr(:'code', 1, 5)) || ' ' || substr(:'code', 6), 'Partner') as joined \gset
select pg_temp.ok(:'joined' = :'hh_a', 'accept_invite returns the household');
select pg_temp.ok((select count(*) from public.members where household_id = :'hh_a') = 3, 'A2 sees all household A members');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.throws(format($q$select public.accept_invite(%L, 'Bob again')$q$, :'code'), 'a used code cannot be reused');
select pg_temp.throws($q$select public.accept_invite('AAAAAAAAAA', 'Guess')$q$, 'a made-up code is rejected');
reset role;

-- Expired codes are rejected.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.create_invite(:'hh_a') as old_code \gset
reset role;
update public.household_invites set expires_at = now() - interval '1 minute' where code = :'old_code';
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select pg_temp.throws(format($q$select public.accept_invite(%L, 'Late')$q$, :'old_code'), 'an expired code is rejected');
reset role;

-- --- signed-out (anon) access ----------------------------------------------------------------
select pg_temp.login_anon();
select pg_temp.throws('select count(*) from public.households', 'anon cannot read households');
select pg_temp.throws($q$select public.create_household('Anon', 'Anon')$q$, 'anon cannot create a household');
reset role;

-- Not signed in at all (no sub claim) as authenticated is refused too.
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;
select pg_temp.throws($q$select public.create_household('Nobody', 'Nobody')$q$, 'create_household needs a signed-in user');
reset role;

\echo 'All household RLS tests passed'
rollback;
