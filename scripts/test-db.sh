#!/usr/bin/env bash
# Runs every supabase/tests/*.test.sql file against a database.
# Usage: scripts/test-db.sh "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
set -euo pipefail
DB_URL="${1:?database url required}"
for f in supabase/tests/*.test.sql; do
  echo "== $f"
  psql -X -q -t -v ON_ERROR_STOP=1 -o /dev/null -f "$f" "$DB_URL" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR):  /\1: /'
done
