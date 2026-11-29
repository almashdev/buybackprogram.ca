#!/bin/bash
# DB tests on a database built fresh from the migrations.
# Usage: PG_URL=postgresql://postgres@127.0.0.1:5432 DB_PREFIX=me bash scripts/db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_URL="${PG_URL:?set PG_URL to a Postgres server (no database name)}"
DB="${DB_PREFIX:-site}_dbtest_$$"
export PGOPTIONS="-c client_min_messages=warning"
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
run "$PG_URL/postgres" -c "create database $DB" >/dev/null
trap 'run "$PG_URL/postgres" -c "drop database if exists $DB" >/dev/null' EXIT
run "$PG_URL/$DB" -f "$ROOT/supabase/tests/00_supabase_stub.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql; do run "$PG_URL/$DB" -f "$f" >/dev/null; done
run "$PG_URL/$DB" -At -f "$ROOT/supabase/tests/01_rls.sql" | grep -E 'PASS|FAIL'
