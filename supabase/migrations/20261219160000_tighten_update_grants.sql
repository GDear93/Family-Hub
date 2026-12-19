-- Limit UPDATE to the editable columns even where the database grants API roles broad
-- default privileges (local Supabase does; our hosted project doesn't). Column grants only
-- narrow access when the table-wide UPDATE grant is revoked first.
revoke update on public.lists, public.list_items, public.chores, public.chore_assignees, public.chore_completions, public.events, public.event_members from authenticated;
revoke all on public.lists, public.list_items, public.chores, public.chore_assignees, public.chore_completions, public.events, public.event_members from anon;

grant update (name, kind, sort) on public.lists to authenticated;
grant update (text, done, done_at, assignee_id) on public.list_items to authenticated;
grant update (title, rrule, start_date) on public.chores to authenticated;
grant update (title, notes, location, all_day, starts_at, ends_at, rrule, exdates) on public.events to authenticated;
-- chore_assignees, chore_completions and event_members are added and removed, never edited.

-- Also drop table-wide privileges the app never needs.
revoke truncate, references, trigger on public.households, public.members, public.household_invites, public.lists, public.list_items, public.chores, public.chore_assignees, public.chore_completions, public.events, public.event_members from authenticated;
