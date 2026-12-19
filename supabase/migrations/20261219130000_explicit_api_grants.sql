-- Grant table access to signed-in users explicitly.
-- Newer Supabase projects don't grant the API roles access to new tables by default,
-- so relying on default privileges left `authenticated` with no access at all
-- ("permission denied for table members"). RLS still decides which rows they see.
grant usage on schema public to authenticated;

grant select on public.households to authenticated;
grant update (name, timezone) on public.households to authenticated;

grant select, insert, delete on public.members to authenticated;
grant update (display_name, colour, role) on public.members to authenticated;

grant select, delete on public.household_invites to authenticated;
