#!/usr/bin/env bash
# One command: a fresh database, every migration, the kit's test helpers, every db/tests/*.sql.
#   BB_PGURL=postgresql://postgres@127.0.0.1:55407/postgres scripts/test-db.sh        (a superuser on a server you run)
# Without BB_PGURL it uses DATABASE_URL (CI: the service container). The database named by BB_TEST_DB (default
# buyback_test) is dropped and made again. KEEP=1 leaves it for inspection.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ADMIN="${BB_PGURL:-${DATABASE_URL:?set BB_PGURL or DATABASE_URL}}"
DB="${BB_TEST_DB:-buyback_test}"
URL="${ADMIN%/*}/$DB"
# the CI server lets only a plain SET switch this, set_config() is refused there: say so before the long run
if grep -ln "set_config('session_replication_role'" "$ROOT"/db/tests/*.sql; then echo "Use: set local session_replication_role = replica;"; exit 1; fi
# psql's own error lines can carry table values (DETAIL, literal): the log shows them hidden (scripts/mask-sql-errors.sed).
psql() { command psql "$@" 2> >(sed -E -f "$(dirname "${BASH_SOURCE[0]}")/mask-sql-errors.sed" >&2); }
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
run "$ADMIN" <<SQL
drop database if exists $DB;
select format('create role %I nologin', r) from unnest(array['anon', 'authenticated', 'service_role']) r where not exists (select 1 from pg_roles where rolname = r) \gexec
select 'create role bb_app login' where not exists (select 1 from pg_roles where rolname = 'bb_app') \gexec
grant service_role to bb_app;
create database $DB;
SQL
run "$URL" -c "revoke all on schema public from public" -c "grant connect on database $DB to bb_app"
for f in "$ROOT"/db/migrations/[0-9][0-9][0-9][0-9]_*.sql; do run "$URL" -1 -f "$f" > /dev/null || { echo "FAILED in $(basename "$f")"; exit 1; }; done
echo "migrations: $(ls "$ROOT"/db/migrations | wc -l) applied, marker $(psql -X -At "$URL" -c 'select version from app.schema_marker')"
[ "${SKIP_TESTS:-}" = 1 ] && exit 0
run "$URL" -f "$ROOT/node_modules/@almash/kit/src/sql/test-helpers.sql" > /dev/null
# tests that switch to a browser or server role call the helpers too (as every other build)
run "$URL" -c "grant usage on schema test to anon, authenticated, service_role" -c "grant execute on all functions in schema test to anon, authenticated, service_role" > /dev/null
# a failing file shows its FIRST error (running it again on the same database would only show a duplicate-row symptom)
ERRF=$(mktemp)
for f in "$ROOT"/db/tests/[0-9]*.sql; do run "$URL" -f "$f" > /dev/null 2> "$ERRF" || { echo "ERROR running $(basename "$f")"; tail -5 "$ERRF"; rm -f "$ERRF"; exit 1; }; done
rm -f "$ERRF"
# the tests that need two sessions at the same time
bash "$ROOT/db/tests/payout_run_two_at_once.sh" "$URL" || { echo "ERROR running payout_run_two_at_once.sh"; exit 1; }
psql -X -At "$URL" -c "select suite || ': ' || count(*) filter (where passed) || '/' || count(*) from test.results group by suite order by min(id)" 2>/dev/null || psql -X -At "$URL" -c "select count(*) filter (where passed) || '/' || count(*) from test.results"
psql -X -At "$URL" -c "select 'FAIL ' || name || coalesce(' (' || detail || ')', '') from test.results where not passed"
FAILED="$(psql -X -At "$URL" -c "select count(*) from test.results where not passed")"
[ "${KEEP:-}" = 1 ] || psql -X -q "$ADMIN" -c "drop database $DB"
[ "$FAILED" = 0 ] || { echo "FAILED: $FAILED assertion(s)"; exit 1; }
echo "ALL DB TESTS PASSED"
