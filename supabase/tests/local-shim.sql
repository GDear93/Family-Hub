-- LOCAL USE ONLY: imitates the bits of Supabase the migrations and tests rely on,
-- so they can run on a plain Postgres without Docker. Never run against Supabase.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key,
  email text,
  created_at timestamptz not null default now()
);

-- Same logic as Supabase's auth.uid().
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

grant usage on schema public to anon, authenticated, service_role;
-- Deliberately NO default table grants: like newer Supabase projects, API roles only get
-- what the migrations grant explicitly. (Default grants hid a missing-grant bug once.)

-- Role Supabase Auth uses to call hooks.
create role supabase_auth_admin nologin;
