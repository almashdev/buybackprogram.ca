# BuyBack R3/R4 progress (helper, 2026-11-15)

Branch almash-rebuild on gh. Migrations to 0048. Every push had the full check green (last: smoke 336+, SEO 245 pages 0 problems).
Session 2 pushes (last 7c5473d): d2154ab (0040 access+usage, 0041 visitors+messaging, 0042 learn), 7a458c0 (0043 BB4/BB5 pages, outside reviews, social, openings; 0044 learn),
d6ee7db (0045 commissions, KPIs, statement+expenses, assistant, rewards; 0046 learn), then 0047 stuck help + trim, 0048 learn.
Owner steps 30 to 33 added (Google sign-in keys, inbound email routing, Meta app, Maps key). Defaults to confirm: end of each change record (docs/changes/2026-11-15-r3-*.md, r4-*.md).
Mechanics: new staff/Admin calls are rows in app.door_route; adapters with fakes in src/integrations/{google,meta,maps,llm}.
Helpers (recreate): bb-dev-reset.sh, bb-dbt.sh, bb-check.sh (Postgres 16 on 55407: initdb under /var/lib/postgresql/buyback-r3), bb-pin.py, bb-rowstate.py. node_modules: cp -al ../boook/node_modules.
Open rows (20, BUILD_PLAN R3/R4 "Copy from CarmaCars"): Site Call button (needs the hub bridge), AI image editing, AI social video and short video (3 rows),
event pages for marketing, photo scenes and marketing photo scenes, vision reading of ID and device photos, AI guide rewrite, partner CRM sync, languages (French first),
advertising automation, listing channels and directory sign-ups, drive photo import, finance model sheets and forecast job, guide screenshot upkeep (2 rows).
Skipped by brief: security audit (Fable), /alternatives/<brand> pages.

## Session 3 (2026-11-16)
Chunk 1 (all 20 open R3/R4 rows): migrations 0049 growth_media, 0050 ops_depth, 0051 learn; DB test 36; smoke section 18; pages /admin/marketing, /admin/guides, /staff/model, /events, /fr, /fr/valeur/<model>; adapters src/integrations/{media,ads,crm}, llm/writing.ts; jobs src/server/media-jobs.ts; scripts/guide-upkeep.mjs.
Chunk 2 tips: not built (no staff service step; couriers are outside companies). Noted in BUILD_PLAN "Owner queue 2026-11-15".
Pushed: 4366b45 (chunk 1, 0049 to 0051) and faac2cd (chunk 3, the books: 0052 ledger, 0053 learn, /staff/accounting, DB test 37, email staff_ledger_statement).
Last full check (faac2cd): DB suite green (ledger 28/28), smoke 377/0, contract 70/0 (count varies with data), SEO 319 pages 0 problems.
Open in R4: only the Fable security audit (owner rule). Owner step 34 lists the new optional keys (Gemini, video, Drive, ads, CRM).
Gotcha: bb-check.sh stages and builds the working tree, so do not write files in the repo while it runs.

## Session 4 (2026-11-20): R5 part 1, the CarmaCars R48 port, and go-live
Pushed acabbd9 (0054 r48 port, 0055 learn): loader, RouteProgress, skeletons, motion kit, hero logo draw, text fallbacks, push_lost, staff inactivity, nudges, Work chats, deduction evidence, disputes, tips (ledger 2220), lead source and merge. DB test 38, smoke section 20.
Full check green: smoke 385, contract 72, SEO 319 pages with 0 problems. The production build plus smoke on a fresh database passed (docs/handoff/GO_LIVE.md).
Gotchas: no loading.tsx above a page that redirects or 404s by itself (keeps 307 and 404 status codes). The Turnstile site key is now read at run time (meta bb-turnstile).
The PG cluster was recreated at /var/lib/postgresql/buyback-r3/data on port 55407 (initdb as postgres, trust auth).

## Session 5 (2026-11-20): R5 part 2, device tests and the security audit
Pushed 449ba4d (0056 device tests, 0057 security audit, 0058 learn). Full check EXIT 0: DB suite green (device tests 58/58, security audit 26/26), smoke 404, e2e 80 (new: tests/e2e/self-test.mjs, Chrome over CDP, no install), contract 72, SEO 319 pages 0 problems, npm audit 0.
Gotchas: the 55407 cluster was found stopped mid-run (restart: pg_ctl -D /var/lib/postgresql/buyback-r3/data, port 55407). DB test files cannot be rerun on a used database; a test must not read a function's own write in the same statement. plpgsql IF stops at the first THEN, so no bare CASE in an IF condition.
Open: Caddy version check in hub infra; audit "Left for others" list in docs/security/AUDIT-2026-11-20.md.
