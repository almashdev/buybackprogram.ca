# START HERE

You are this business's Claude Code project (the owner talks to you here). Use Opus unless he says otherwise. Be mindful of usage: read only what you need, at most 3 helpers with short reports, one combined CI run per release, a cheaper model for routine work.

**Branch:** `main` is the source of truth. Work on a short branch and merge it by pull request after the checks pass.

**State (checked 2027-01-02, schema 0179):** the site, the database and the phone app are built. Nothing is deployed, because nobody owns buybackprogram.ca yet. The Almash server is running. The steps to go live are in `docs/handoff/GO_LIVE.md`.

Read first, in order: `CLAUDE.md` (owner rules), `docs/knowledge-base.md` (where things live), the newest files in `docs/releases/` and `docs/changes/`, `docs/owner/requirements.md`, `docs/handoff/OPEN_QUESTIONS.md`. For history only: `SESSION_BRIEF.md`, `BUILD_PLAN.md` and `EXISTING.md` in this folder describe the plan of November 2026. Where they differ from the code, the code is right.

Owner rules (non-negotiable):
- Hosting is the Almash server: Next.js standalone in its own container behind Caddy, Cloudflare for DNS and proxy, self-hosted Postgres. Never Vercel, never Cloudflare Workers hosting.
- Every email goes through Amazon SES, marketing too.
- GitHub is the source of truth for code and database (numbered migrations).
- Every email in this business's own branding. Merch is never built here.
- Shared phone line through the hub: rings everyone, staff greet with their own name, callers routed by which business's database they exist in, one thread per number, STOP covers all businesses, never per-rep numbers, no "this call may be recorded" notice.
- Lead-capture prize games. Careers sync to almash.ca/careers through the feed contract in `SESSION_BRIEF.md`. No pay figures in the repo.
- iOS and Android apps for every business. This one is fully native: `apps/buyback-native` (Expo, React Native). Steps: `docs/apps/native-publish.md`.
- Never invent reviews, testimonials, stats or prices. Flag unverified claims. No long dashes.
- `@almash/kit` is installed at the tag in `package.json`. Never copy its files here. Its upgrade templates become new migrations.
- Never print or commit secrets. Never ask the owner to paste secrets in chat.
- The reference platform's code is read only. Its data never comes here.

`docs/security-hotfix/` holds two patches for the old site, which `main` has replaced. Do not apply them here.

## This business

Payouts go by Interac e-Transfer within one business day by default. The old site also offered cash, crypto and cheque: those are settings. The unsourced "10,000+ phones / 500+ sellers" figures and 4 testimonials were removed: do not bring them back.
