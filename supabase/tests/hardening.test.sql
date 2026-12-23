-- Guards that apply to every table and function, so a future migration can't quietly skip them.
\set QUIET on
begin;

\ir helpers.sql

-- Every table the API can see has row-level security switched on.
select pg_temp.ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  'every public table has row-level security: ' || coalesce((
    select string_agg(c.relname, ', ') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity), 'none missing'));

-- Every table in public has at least one policy (RLS on with no policy hides it entirely,
-- which is only intended for none of ours).
select pg_temp.ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not exists (select 1 from pg_policy p where p.polrelid = c.oid)),
  'every public table has a policy');

-- Every table in public has a household_id (multi-household from day one), except households itself.
select pg_temp.ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'households'
      and not exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'household_id' and not a.attisdropped)),
  'every public table carries household_id');

-- Security-definer functions pin search_path, so a caller can't shadow the tables they use.
select pg_temp.ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')),
  'security-definer functions set search_path: ' || coalesce((
    select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')), 'all set'));

-- Signed-out visitors can't run any public security-definer function.
select pg_temp.ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.proname <> 'hook_before_user_created'
      and has_function_privilege('anon', p.oid, 'execute')),
  'anon cannot execute public security-definer functions: ' || coalesce((
    select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.proname <> 'hook_before_user_created'
      and has_function_privilege('anon', p.oid, 'execute')), 'none'));

-- The private schema's tables are never reachable through the API roles.
select pg_temp.ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private' and c.relkind = 'r'
      and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))),
  'private tables are not readable by anon or authenticated');

\echo All hardening checks passed
rollback;
