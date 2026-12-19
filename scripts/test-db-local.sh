#!/usr/bin/env bash
# Runs the SQL tests on a throwaway local Postgres (no Docker), twice:
#   strict  - API roles get only what migrations grant (like our hosted Supabase project)
#   lenient - API roles get broad default privileges (like local Supabase / CI)
# Both must pass. Needs Postgres 15+ binaries; set PG_BIN if they aren't on PATH.
set -euo pipefail
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT=55433
for mode in strict lenient; do
  dir=$(mktemp -d); chmod 777 "$dir"
  runas() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
  runas "$PG_BIN/initdb -D $dir/data -A trust -U postgres >/dev/null && $PG_BIN/pg_ctl -D $dir/data -o '-p $PORT -k /tmp' -l $dir/log start >/dev/null"
  url="postgresql://postgres@127.0.0.1:$PORT/postgres"
  sleep 1
  psql -X -q -c "create publication supabase_realtime" "$url" 2>/dev/null
  psql -X -q -v ON_ERROR_STOP=1 -f supabase/tests/local-shim.sql "$url"
  if [ "$mode" = lenient ]; then
    psql -X -q -c "alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role;" "$url"
  fi
  for m in supabase/migrations/*.sql; do psql -X -q -v ON_ERROR_STOP=1 -f "$m" "$url" >/dev/null; done
  echo "### $mode"
  status=0
  scripts/test-db.sh "$url" | grep -E "^==|FAIL|ERROR|passed" || status=$?
  runas "$PG_BIN/pg_ctl -D $dir/data stop -m fast >/dev/null"
  rm -rf "$dir"
  [ $status -eq 0 ] || exit $status
done
