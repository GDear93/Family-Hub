-- Covering indexes for foreign keys flagged by Supabase's performance advisor. They speed up
-- the cascades when a member, user or household is deleted, and the joins the app makes.
create index if not exists chore_assignees_chore_fk_idx on public.chore_assignees (chore_id, household_id);
create index if not exists chore_assignees_member_fk_idx on public.chore_assignees (member_id, household_id);
create index if not exists chore_completions_chore_fk_idx on public.chore_completions (chore_id, household_id);
create index if not exists chore_completions_completed_by_fk_idx on public.chore_completions (completed_by, household_id);
create index if not exists event_members_event_fk_idx on public.event_members (event_id, household_id);
create index if not exists event_members_member_fk_idx on public.event_members (member_id, household_id);
create index if not exists events_created_by_idx on public.events (created_by);
create index if not exists household_invites_created_by_idx on public.household_invites (created_by);
create index if not exists household_invites_used_by_idx on public.household_invites (used_by);
create index if not exists list_items_assignee_fk_idx on public.list_items (assignee_id, household_id);
create index if not exists list_items_created_by_idx on public.list_items (created_by);
create index if not exists list_items_list_fk_idx on public.list_items (list_id, household_id);
create index if not exists meal_plan_recipe_fk_idx on public.meal_plan (recipe_id, household_id);
create index if not exists notification_settings_household_idx on public.notification_settings (household_id);
create index if not exists notification_settings_member_fk_idx on public.notification_settings (member_id, household_id);
create index if not exists push_subscriptions_household_idx on public.push_subscriptions (household_id);
create index if not exists push_subscriptions_member_fk_idx on public.push_subscriptions (member_id, household_id);
create index if not exists recipe_ingredients_recipe_fk_idx on public.recipe_ingredients (recipe_id, household_id);
create index if not exists recipes_created_by_idx on public.recipes (created_by);
create index if not exists calendar_links_connected_by_idx on private.calendar_links (connected_by);
create index if not exists google_oauth_states_household_idx on private.google_oauth_states (household_id);
create index if not exists google_oauth_states_user_idx on private.google_oauth_states (user_id);
create index if not exists signup_invites_invited_by_idx on private.signup_invites (invited_by);
