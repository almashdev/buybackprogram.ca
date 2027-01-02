#!/usr/bin/env bash
# The release checks, in CI order, for a local run before a push (no GitHub needed):
#   BB_PGURL=postgresql://postgres@127.0.0.1:55407/postgres WEB_PORT=3107 scripts/check-all.sh
# Heavy steps take the shared build lock when HEAVY_LOCK names one.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
: "${BB_PGURL:?set BB_PGURL to a superuser URL of your own Postgres}"
PORT="${WEB_PORT:-3107}"
heavy() { if [ -n "${HEAVY_LOCK:-}" ]; then flock -o "$HEAVY_LOCK" nice -n 5 "$@"; else "$@"; fi; }
step() { echo; echo "== $1"; }
step "text check"; bash node_modules/@almash/kit/bin/check-text.sh
step "check-in wording"; node node_modules/@almash/kit/bin/check-checkin-wording.mjs
step "learn check"; npm run -s learn:check
step "old features"; npm run -s check:old-features
step "emails current"; node emails/build.mjs --check
step "lint"; heavy npm run -s lint
step "types"; heavy npm run -s typecheck
step "native app"; (cd apps/buyback-native && npm ci --ignore-scripts --silent && heavy npx tsc --noEmit && npm test 2>&1 | grep -E "^# (tests|pass|fail)")
step "native parity"; (cd apps/buyback-native && node scripts/merge-parity.mjs --check); node node_modules/@almash/kit/bin/native-parity-check.mjs buyback; node node_modules/@almash/kit/bin/native-app-check.mjs; node node_modules/@almash/kit/bin/native-words-check.mjs buyback; node node_modules/@almash/kit/bin/native-style-check.mjs
step "migration guard"; node node_modules/@almash/kit/bin/check-migrations.mjs
step "notification registry (REQ-030)"; node node_modules/@almash/kit/bin/check-notification-registry.mjs
step "notification map: every event, its phone surfaces and the screen a tap opens (REQ-120)"; npm run -s check:notifications
step "agents (REQ-050)"; node node_modules/@almash/kit/bin/agents-sql.mjs --check
step "unit tests"; npm test 2>&1 | grep -E "^# (tests|pass|fail)"
step "store app"; node apps/buyback/scripts/check-app.mjs
step "database suite"; KEEP=1 bash scripts/test-db.sh
step "ledger package suite"; PGURL_BASE="${BB_PGURL%/*}" bash node_modules/@almash/kit/bin/ledger-test-db.sh
step "generated types"; DATABASE_URL="${BB_PGURL%/*}/buyback_test" node scripts/gen-types.mjs && git diff --exit-code src/lib/db/types.ts
export DATABASE_URL="postgresql://bb_app@${BB_PGURL#*@}"; DATABASE_URL="${DATABASE_URL%/*}/buyback_test"
export SMOKE_PGURL="${BB_PGURL%/*}/buyback_test" SESSION_SECRET=local-session-secret-local-session-0123 INTERNAL_KEY_ID=local INTERNAL_KEY_SECRET=local-secret-local-secret-local TICK_SECRET=local-tick MOBILE_ELEVATE_SECRET=local-elevate-secret-local-elevate-01 EMAIL_PROVIDER=fake TEXT_PROVIDER=fake CAREERS_FEED_URL=http://127.0.0.1:9 APP_ENV=ci NEXT_PUBLIC_APP_URL="http://localhost:$PORT"
step "next build"; heavy npm run -s build
cp -r .next/static .next/standalone/.next/static; cp -r public .next/standalone/public
PAGES="$(mktemp -d)"
PORT=$PORT HOSTNAME=127.0.0.1 PAGE_CACHE_DIR="$PAGES" node server/entry.mjs > "${SERVER_LOG:-/tmp/bb-server.log}" 2>&1 & SERVER=$!
trap 'kill $SERVER 2>/dev/null || true; rm -rf "$PAGES"' EXIT
for i in $(seq 1 60); do curl -fsS "http://localhost:$PORT/healthz" > /dev/null 2>&1 && break; sleep 1; done
step "smoke"; SMOKE_ENTRY=1 SMOKE_BASE="http://localhost:$PORT" node scripts/smoke.mjs
step "e2e self-test"; SMOKE_BASE="http://localhost:$PORT" node --experimental-strip-types --no-warnings tests/e2e/self-test.mjs | tail -12
step "browser e2e with axe"; E2E_BASE_URL="http://localhost:$PORT" npx playwright test 2>&1 | tail -6
step "contract test"; ALMASH_CONTRACT_KEY_ID=local ALMASH_CONTRACT_SECRET=local-secret-local-secret-local node node_modules/@almash/kit/bin/contract-test.mjs "http://localhost:$PORT" | tail -4
step "seo audit"; node node_modules/@almash/kit/bin/seo-audit.mjs "http://localhost:$PORT" --site-types=Organization,WebSite --noindex=/sign-in,/staff,/admin --require=BreadcrumbList --must-disallow=/staff,/api/,/internal/ --extra=/worth/iphone-13 | tail -6
step "floating parts never overlap (kit float-overlap, 375 and 1440, REQ-087)"; BASE_URL="http://localhost:$PORT" node node_modules/@almash/kit/bin/float-overlap.mjs --wait 4
step "no page scrolls sideways (kit page-width, 375 and 1440, REQ-089)"; BASE_URL="http://localhost:$PORT" node node_modules/@almash/kit/bin/page-width.mjs --max 40
step "lighthouse"; LH_BASE="http://localhost:$PORT" CHROME_PATH="${CHROME_PATH:-}" bash scripts/lighthouse.sh 2>&1 | tail -12
step "npm audit"; npm audit --omit=dev --audit-level=high | tail -3
echo; echo "ALL CHECKS PASSED"
