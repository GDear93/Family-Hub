-- Server-side weather cache (weather Edge Function): one row per town, refreshed every 30
-- minutes, rows older than a day removed. Town-level coordinates only; no personal data.
create table private.weather_cache (
  key text primary key check (char_length(key) <= 100),
  body jsonb not null,
  fetched_at timestamptz not null default now()
);
revoke all on private.weather_cache from anon, authenticated;
