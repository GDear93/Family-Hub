-- Run by the Database workflow on main (never committed with real values):
-- __CRON_SECRET__ and __REF__ are filled in at deploy time. Safe to run repeatedly.
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if exists (select 1 from vault.secrets where name = 'notify_cron_secret') then
    perform vault.update_secret((select id from vault.secrets where name = 'notify_cron_secret'), '__CRON_SECRET__');
  else
    perform vault.create_secret('__CRON_SECRET__', 'notify_cron_secret', 'Shared secret for the notify Edge Function');
  end if;
end $$;

-- Every minute: send whatever phone notifications are due.
select cron.schedule(
  'family-hub-notify',
  '* * * * *',
  $job$
  select net.http_post(
    url := 'https://__REF__.supabase.co/functions/v1/notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_cron_secret')
    ),
    body := '{"action": "run"}'::jsonb,
    timeout_milliseconds := 20000
  )
  $job$
);

-- Every 2 minutes: two-way sync with Google Calendar for connected households.
select cron.schedule(
  'family-hub-google-sync',
  '*/2 * * * *',
  $job$
  select net.http_post(
    url := 'https://__REF__.supabase.co/functions/v1/google-calendar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_cron_secret')
    ),
    body := '{"action": "run"}'::jsonb,
    timeout_milliseconds := 60000
  )
  $job$
);

-- Daily: keep the cron history small.
select cron.schedule(
  'family-hub-cron-history-cleanup',
  '17 3 * * *',
  $job$ delete from cron.job_run_details where end_time < now() - interval '3 days' $job$
);

select jobname, schedule, active from cron.job where jobname like 'family-hub-%' order by jobname;
