-- The notify function's send log is server-only, so it belongs in the private schema
-- (never exposed by the API), not in public behind a policy-less RLS table.
alter table public.notification_log set schema private;
revoke all on private.notification_log from anon, authenticated;
