#!/usr/bin/env bash
# Debug helper: a fresh database, every migration, then every test file in order, stopping at the first error with its
# message (scripts/test-db.sh reruns a failed file to print it, which can hide the first error behind a second one).
#   BB_PGURL=postgresql://postgres@127.0.0.1:55407/postgres scripts/test-db-one.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
URL="${BB_PGURL%/*}/${BB_TEST_DB:-buyback_test}"
SKIP_TESTS=1 bash "$ROOT/scripts/test-db.sh" 2>&1 | tail -1
psql -X -q -v ON_ERROR_STOP=1 "$URL" -f "$ROOT/packages/kit/src/sql/test-helpers.sql" > /dev/null
for f in "$ROOT"/db/tests/[0-9]*.sql; do psql -X -q -v ON_ERROR_STOP=1 "$URL" -f "$f" 2>&1 | grep -E "ERROR|CONTEXT|LINE" | head -6 || true; done
psql -X -At "$URL" -c "select 'FAIL ' || name || coalesce(' (' || detail || ')', '') from test.results where not passed" -c "select count(*) filter (where passed) || '/' || count(*) from test.results"
