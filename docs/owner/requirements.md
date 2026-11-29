# Owner requirements

### Port the CarmaCars Nov 28 hotfixes
- Status: done on the rebuilt app (re-done Nov 28 on this code; open: the design kit guard waits for CarmaCars)
- Proof: see the checklist below, each item with its file and line
- Test: src/lib/portal-hotfixes.test.ts, src/lib/sitemap-guard.test.ts (npm test, 110 pass); database suite passes
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [~] 411ae7e7 settings cache: STRUCK. The app.setting_* functions read the table directly (db/migrations/0007_settings_events.sql:33); no cached settings row, no program_settings columns.
  - [x] 411ae7e7 mask SQL values in logs. Proof: scripts/mask-sql-errors.sed, scripts/test-db.sh:12 and scripts/test-db-one.sh:9 (psql wrapped so its errors pass through the mask). Test: src/lib/portal-hotfixes.test.ts 'sql errors in deploy and CI logs'; the database suite ran through the masked script (ALL DB TESTS PASSED).
  - [~] ddfd7354 raise_task: STRUCK. No raise_task function in db/migrations (grep); the open-row indexes (todo_source_open db/migrations/0017_sales_ops.sql:45, seo_draft_open, guide_rewrite_open) already stop duplicates, no To do race.
  - [x] ddfd7354 live refresh on an error panel. Proof: src/features/portal/Act.tsx:41 (no refresh while [data-testid="error-panel"] is shown), src/lib/client-error/Recover.tsx:22 (the panel carries it). Test: src/lib/portal-hotfixes.test.ts 'a live refresh never fires while the error panel is shown' (source check).
  - [~] ddfd7354 deploy SES line: STRUCK. Deploy is the Almash server's forced command (.github/workflows/ci.yml); its script lives in the platform repo. Goes to the platform repo list.
  - [x] ee7f4cfc sitemap fails with a reason. Proof: src/lib/sitemap-guard.ts, src/app/sitemap.xml/route.ts:7,12 (503, Retry-After, x-buyback-reason, logged). Test: src/lib/sitemap-guard.test.ts. One sitemap route, no hub queries to trim.
  - [x] b7ac4b3f phone tiles 3 a row. Proof: src/app/portal.css:21 (the Today tiles .pt, three a row under 40rem, lone last tile full width; used by Tiles in src/features/portal/ui.tsx:13). Test: src/lib/portal-hotfixes.test.ts 'Today tiles'. Account menu part STRUCK: the staff shell has a visible Sign out (src/features/portal/Shell.tsx:55), no hidden account panel.
  - [~] 14892176 top bar direct buttons: STRUCK. The staff shell has no Alerts or Account icons hiding pages; every page is a link in the portal menu (src/features/portal/Shell.tsx:44-57, PortalMenu.tsx).
  - [ ] 2ed6b22f design kit guard: OPEN, waiting. Only on CarmaCars origin/hotfix-design (git branch -r --contains, Nov 28), not on r50-hotfix2; port when it merges.
  - [x] 7d669f9e and 088cdae2 usage notices and Cloudflare wording: no usage banners or digests here. Wording check: no Resend-limit or Cloudflare Email limit text in src, emails, scripts or .github (src/content/deck-updates.json:116 says 'no Cloudflare Workers'). Open for the owner: inbound email still uses the free Cloudflare Email Routing worker (infra/cloudflare/email-forwarder, src/app/api/inbound/email/route.ts); CarmaCars REQ-164 keeps free Email Routing, so it stays. Test: GAP (YAGNI).
  - [x] 34c6e64d pg_temp last. Proof: db/tests/41_definer_search_path.sql (every definer function in app and public, names failures). Test: that assertion, passing in the full database run.
  - [~] 86471cf3 academy quiz: STRUCK. src/app/staff/academy and src/app/admin/academy have no per-question no-AI note and no 'tries left' text (grep).
  - [x] 40f1160f process: hotfixes, no new release number. Proof: CLAUDE.md:21 (rule 11). Test: not testable, a written rule.
- Not applicable here: insurer rentals, referral credits, partner e-sign, car or field-shift items, WhatsApp group names, ads facts, CarmaCars-only branding.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.


### One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.
