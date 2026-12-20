#!/bin/bash
# End-to-end test of the google-calendar Edge Function: plain Postgres with the real migrations,
# a fake Google Calendar (fake.ts) and a scenario script (driver.ts). Needs Deno and PostgreSQL 16.
#   DENO=/path/to/deno scripts/google-sync-test/run.sh
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
cd "$HERE/../.."
W=/tmp/gsync; D=${DENO:-deno}; PG=${PG_BIN:-/usr/lib/postgresql/16/bin}; PORT=55445
pkill -f "google-calendar/index.ts" 2>/dev/null || true; pkill -f "run -A fake.ts" 2>/dev/null || true; sleep 1
su postgres -c "$PG/pg_ctl -D $W/data stop -m fast" >/dev/null 2>&1 || true
rm -rf $W/data; mkdir -p $W; chmod 777 $W; cp "$HERE/fake.ts" "$HERE/driver.ts" $W/
su postgres -c "$PG/initdb -D $W/data -A trust -U postgres >/dev/null && $PG/pg_ctl -D $W/data -o '-p $PORT -k /tmp' -l $W/pglog start >/dev/null"; sleep 1
url="postgresql://postgres@127.0.0.1:$PORT/postgres"
psql -X -q -c "create publication supabase_realtime" "$url"; psql -X -q -v ON_ERROR_STOP=1 -f supabase/tests/local-shim.sql "$url"
for m in supabase/migrations/*.sql; do psql -X -q -v ON_ERROR_STOP=1 -f "$m" "$url" >/dev/null; done
psql -X -q -v ON_ERROR_STOP=1 "$url" <<SQL
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1','g@example.test');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', false);
select public.create_household('Dears','George');
select set_config('request.jwt.claims', '', false);
insert into public.members (household_id, display_name, role) select id, 'Arthur', 'child' from public.households;
SQL
(cd $W && nohup $D run -A fake.ts > $W/fake.log 2>&1 < /dev/null &) > /dev/null 2>&1
rm -rf $W/fn; cp -r supabase/functions $W/fn
KEY=$(openssl rand -base64 32)
(cd $W/fn && SUPABASE_DB_URL="$url" CRON_SECRET=s3cret GOOGLE_TOKEN_KEY=$KEY GOOGLE_CLIENT_ID=cid GOOGLE_CLIENT_SECRET=csec GOOGLE_API_BASE=http://127.0.0.1:8555 GOOGLE_TOKEN_URL=http://127.0.0.1:8555/token SUPABASE_URL=http://127.0.0.1:8555 SUPABASE_ANON_KEY=anon NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost nohup $D run -A google-calendar/index.ts > $W/fn.log 2>&1 < /dev/null &) > /dev/null 2>&1
sleep 5
cd $W && DB="$url" NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost $D run -A driver.ts || true
echo "--- function log"; grep -v Listening $W/fn.log | tail -15
