#!/usr/bin/env bash
# Run the database tests against a throwaway local PostgreSQL 17 database.
# Uses the standard PG* environment variables (PGHOST, PGPORT, PGUSER) and
# needs a superuser. Usage: supabase/tests/run.sh [dbname]
set -euo pipefail

cd "$(dirname "$0")/../.."
DB="${1:-karios_test}"

dropdb --if-exists "$DB" >/dev/null
createdb "$DB"
trap 'dropdb --if-exists "$DB" >/dev/null' EXIT

psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/supabase_stub.sql >/dev/null 2>&1
for f in supabase/migrations/*.sql; do
  psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null
done
psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/tenant_isolation.sql
