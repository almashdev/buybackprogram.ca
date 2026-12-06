#!/usr/bin/env bash
# Lighthouse on the production build against a running server (speed budgets of CLAUDE.md: LCP under 2.5 s, no layout
# shift). Run in CI and by scripts/check-all.sh after the SEO audit. Budgets are in .lighthouserc.json.
#   LH_BASE=http://localhost:3000 bash scripts/lighthouse.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
BASE="${LH_BASE:-http://localhost:3000}"
CFG="$(mktemp)"; trap 'rm -f "$CFG"' EXIT
sed "s#http://localhost:3000#${BASE}#g" .lighthouserc.json > "$CFG"
npx --yes @lhci/cli@0.15 autorun --config="$CFG"
