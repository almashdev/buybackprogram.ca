# CarmaCars port log

Each time CarmaCars ships, the fixes that belong to the shared platform are ported here and this log says through which CarmaCars commit. Read it first the next time: port only what CarmaCars changed after the commit below.

**Ported through CarmaCars `carmacars/carmacars` origin/r50-int `f363f2ab` and origin/r51-booking `a3aa34c9` (2026-11-24): release 50 (hotfix 3650, 3700 to 3820) and release 51 booking (3900). Not yet: origin/r51-guide (`eb44daf1`, Guide me, 3950).** Before this: `ac859ff3` (hotfix 3420, 3430, release 49), then release 48 (`docs/changes/*r48*`, `docs/almash-port/progress.md`).

## 2026-12-04 port, kit 0.2.0, round 5 and round 6

**Kit 0.2.0 re-vendored from almash main `bcce2479` (`packages/kit/VENDORED_FROM`), replacing 0.1.7 and its local patches: a diff of the old copy against the master found nothing only here. Round 5 is the reference brand's `ee0a62f` (CarmaCars release 50, 4701 to 5063). Round 6 read CarmaCars origin/r50-hotfix2, brand side only.** Almash REQ-049, REQ-056, REQ-046.

| Item | Here |
|---|---|
| Kit 0.2.0 (heal, steps, calendar, calls, push, client-error/server, admin-digest, Quo API, AdminEmailRules, five SQL templates) | done: `packages/kit`, `package-lock.json`; no brand code broke (types, lint, unit tests unchanged) |
| Site errors, one crash To do per error, closed after 24 quiet hours (4701, 5052) | done: `0067_self_heal.sql`, `src/instrumentation.ts`, `/api/client-error` logs real crashes, `crash_sweep` job |
| Self-healing: engine on the tick, fix library, escalation once, breaker (4800, 4801) | done: `0067_self_heal.sql`, `src/server/tick.ts` (`tickWithHeal`), `/admin/self-healing`, `src/server/actions/heal.ts`, Admin menu link |
| Money is never fixed automatically (payouts are money out here) | done: kit `app.heal_is_money` kept as it is; `db/tests/44_self_heal.sql` checks payouts and the ledger count as money |
| The Admin's quiet inbox: at once only when chosen, 3 an hour, the rest in one 07:00 email (5051, 5063) | done: `0067_self_heal.sql` (outbox `code` feeds the gate, `app.admin_digest_queue`), `emails/src/emails/admin_digest.mjs` in BuyBack's layout, Settings "Emails to you" |
| Admin guide: Self-healing, Emails to you | done: `docs/guides/src/admin.md`, `0068_learn_content.sql`; `learn.config.json` reads the kit heal and ui screens |
| tsconfig path for `@almash/kit/heal/ui` | n/a: the kit's package exports resolve it here (no kit paths in `tsconfig.json`) |
| Helcim confirm limit (reference brand) | n/a: no Helcim route here (no card payments in) |
| Connector tools site_errors, site_health, search_console_issues, heal_status (4701, 4800) | not done: queued for the next connector pass (`/api/mcp`) |
| REQ-178 one tap to accept new terms (c5819ba7, 936d6d5b, de5a91bb) | done: `src/app/account/page.tsx`, "Accept new terms" with the full terms one link away. Staff terms are signed in the hub; investor documents are the kit's. No "what changed" summary: `app.legal_text` has no summary field yet |
| REQ-166 one Not opened alert and one Passed to you per request (b5d47425 to 914d9d00) | n/a: no unopened-alert escalation here; an unclaimed sell request alerts Sales once per lead (`app.leads_tick`, `unassigned_alerted_at`, `0009_leads_email.sql`) |
| REQ-148/167 sitemap names the failing file, no silent shorter list (256286a7, 460da11c, ee7f4cfc) | done: `src/app/sitemap.xml/route.ts`, `named` in `src/lib/sitemap-guard.ts`, `gatedPagesRead`, `shopRead`, `eventsRead` |
| REQ-148/167 only live pages, skip empty landing pages (460da11c, 21dd81f3, 534dac76) | done: `db/tests/45_sitemap_live_gone.sql` (every model page in the sitemap is a live, indexable page); landing text cannot be empty (check constraints on `app.industry.intro`, `app.howto.body_md`) |
| REQ-148 sitemaps from stored rows (41509923, 82b2e135, 1e590917, d7eeb4d2) | n/a: one small file here, read live through `publicRead` (five minutes, last good copy for a day) |
| REQ-148 usage, ads facts, return alerts, deploy SES (ad1e961e, ddfd7354) | n/a: car rental and CarmaCars server items |
| REQ-542 Visitors and live map read failures kept in site errors (38c60cb3, bdcf94e5, 9d174908) | done by round 5: these pages do not catch their reads, so a failure reaches `src/instrumentation.ts` |
| REQ-165 refused Google sign-ins kept in site errors (54b54084, 9b018e6c, cbb4364d) | done: `src/app/account/sign-in/google/callback/route.ts` (kept only when the cookie and state match, inside the sign-in rate limit), `refusalText` in `src/lib/request-safety.ts`, Google's reason in `src/integrations/google/oauth.ts`. The reset email and SES probe parts: n/a (no Supabase reset email here) |
| REQ-667 crawlers never get the Busy 503 (992a8d46, c07fb854) | done: `crawlerVerifier` in `server/page-store.mjs` (DNS resolve4/resolve6, not the hosts file), own lane in `server/entry.mjs`, one render run per lane. CF-Connecting-IP counts only from Caddy or the container itself (`visitorIp`): Caddy overwrites it, but other containers on the business network reach the port too |
| REQ-612/680 off-market pages answer 410 (992a8d46, d0b957ff, 214e1902) | done: retired device models, `0069_retired_model_gone.sql`, `src/server/gone.ts` (410 kept 5 minutes), `src/proxy.ts`; a 410 render drops the page store's kept copy (`server/entry.mjs`). A copy under 10 minutes old is still served until it ages out |
| REQ-186/118/671 drawn e-signatures with the ID check | not done: applies (sellers sign the bill of sale and the final offer with a typed name), but the signature pad, ID comparison and signed copies are a feature-size port; queued for its own pass |
| REQ-180 (test and suppressed addresses never mailed) | not needed: notification_outbox_guard from kit 0.1.2 already covers every outbox insert |
| REQ-181, REQ-182 (owner names never public) | done: kit 0.2.1 re-vendored from almash main `ead64df` (`seo/private-names.ts`); the CI SEO audit now fails a public page or sitemap file that names an owner. Nothing to wire: the audit step already runs `packages/kit/bin/seo-audit.mjs` |
| REQ-151, REQ-152, REQ-541, REQ-707, REQ-154 | waits for kit 0.2.x (port lead thread) |
| Self-healing resend of failed emails (kit `requeue_outbox`) | open: the kit offers no setting or hook to keep payout emails out of the resend; to raise in the platform repo |
| Accessibility found by the axe pass | fixed: amber labels on light backgrounds use `--amber-ink` (home), the logo link is named by its own text, the price tables that scroll sideways can take focus (`OfferPage.tsx`, French model page) |
| The Admin's daily email | fixed: the kit's `admin_digest_due` returns a table and `rpc` reads one value, so the tick failed with a TypeError whenever lines were due; the tick now reads `app.admin_digest_list` (0067, `db/tests/44_self_heal.sql`) |
| Checks (2026-12-04, after the review fixes and kit 0.2.1) | text check passed; gitleaks not run (not installed here); lint clean; types clean; native app types clean and 6 of 6; migration guard ok (69 files); schema marker 0069 matches (`/api/health` schema_state match); unit tests 114 of 114; emails 85 current; learn check passed; store app check passed; kit unit tests 308 passed, 4 skipped (database tests, run in the kit SQL runner); kit SQL suite 421 of 421 and 4 driver tests passed; DB suite 852 of 852 in 36 suites on a fresh database; ledger package 42 of 42; generated types current; build passed; smoke 409 of 409; contract test 73 of 73; e2e self-test 80 of 80; SEO audit 319 pages, 0 problems; e2e with axe at 375 and 1440: 50 of 50 page views (25 public pages, WCAG 2.1 AA, no serious or critical finding, no sideways scroll; a local script, the repo has no Playwright suite yet); npm audit --omit=dev: 0 vulnerabilities |

## 2026-11-25 port, round 4 (academy visuals and jokes, calendar invites, calls, townhall slides)

**Round 4 ported CarmaCars origin/r50-int `adb3c5c2` (4000 to 4002, 4201, 4510 to 4513, 4600, 4620, 5000, 5010, 5011) and the owner's joke rule of 2026-11-24, 2026-11-25.** The kit (vendored from the almash repo, kit 0.1.8, `packages/kit/VENDORED_FROM`) now has the academy visuals (`learn/visuals.tsx`, `learn/icons.ts`, the See it check, pictures of 150 KB or less) and the joke rule in `learn/content.ts` (optional, written for its own question, never shared, under 90 characters).

| Item | Here |
|---|---|
| Academy: a See it visual in every section (4201) | done: every section (11) ends with a See it lesson: a simple SVG flow, Do and Do not pairs and an icon list, each with alt text, in BuyBack colours through the portal tokens; content migration `0065_learn_content.sql`. No annotated screen yet: those need webp captures of the running build (150 KB or less, checked by `learn check`). |
| Academy jokes per question (owner rule 2026-11-24) | done: the shared pool is gone; 9 of 62 questions have a light wrong answer written for that question (none on ID checks, payouts, prices, privacy or settings approvals). |
| Connector read tools in /api/mcp (3870, 3871) | done: migration `0066_connector_reads.sql` and four tools: `comms_get` (calls, texts, notes, sale messages, chats, emails in and out, no addresses; Sales only on what they hold), `id_checks_list` (with the ID images as signed links, Finance and Admin), `tax_records` (expenses with GST/HST and shop sales with the GST/HST inside the price, totals), `sale_photos` (signed links). Links last ten minutes and are bound to the document and the person; `/api/connector/file/...` asks `document_open` again. Recordings: none exist (Quo in the hub). Payer matching: n/a (no card payments in). Change record `docs/changes/2026-11-25-r4-connector-reads.md`. |
| Calendar invites by email (5000) | n/a here: the weekly staff meeting runs in the hub for all Almash staff and the hub emails each of this build's staff the invite (.ics, updates, cancels); interview invites come from hub Hiring. |
| In-site calls (5010, 5011) | n/a here: in the hub, behind the kit's provider seam, off until the shared Almash LiveKit is configured. |
| Townhall deck slides (4600, 4620) | n/a here: no townhall in this build; the hub's weekly meeting deck covers every business. |
| Owner/supplier step pipeline, check-ins | n/a: no owners, listers or rentals. |
| Checks | DB suite on a fresh database: all passed (43 connector reads: 12 of 12); `tsc` clean; the tools unit test passes; `learn check` passed. |

## 2026-11-24 port, round 3 (Guide me)

| Item | Here |
|---|---|
| Guide me (engine, button, preference, runs, step files) | done: `0063_guide_me.sql` (kit `sql/guide-me.sql.tmpl`, no table grant to the web role, the three functions on the pinned list), `/api/guide-me` (staff, or `?as=seller`), the coach in the staff menu for every role and on the seller's account page, four step files with their `data-guide` anchors (`ActForm` takes a `guide` name for its button), checked by `src/features/guide-me/flows.test.ts`; `docs/guide-me-coverage.md`. |
| DB suite | fresh database: all pass. `scripts/test-db.sh` now grants the test helpers to the browser and server roles: the investor portal's `99_investor_portal.sql` switches roles and stopped the run with `permission denied for schema test`. |

## 2026-11-25 port, round 3 (investor portal, academy, sweeps)

**Round 3 ported CarmaCars origin/r50-investor-docs `609d10db` (4300, 4301), origin/main `424b8e28` (300 ms), `243ac107` (disabled hints) and `a810549a` (4200: academy jokes), 2026-11-25.** The kit (vendored, `packages/kit/VENDORED_FROM`) now has `investor/` with `sql/investor-portal.sql.tmpl` and its SQL test, the academy joke check in `learn/content.ts`, and `disabledHint` on the `ui/Act.tsx` button.

| Item | Here |
|---|---|
| Investor portal: Documents library and What's new for investors (4300, 4301) | done: migration `0062_investor_portal.sql` (kit `sql/investor-portal.sql.tmpl`), `/investor` (sign-in by a one-time emailed link, dashboard, **Documents**, **Updates**), Admin > **Investors** (documents and people), emails in BuyBack Program branding (sign-in link, invitation, New document / New version once per version to every active investor), portal notices, PDFs (under 20 MB, read from their bytes) through 5-minute signed links, decks as https links, versions kept, hide and show. What's new for investors from `src/content/deck-updates.json` with the deny list (no sister business, vendor, cost or build talk). The ready documents (`investor-docs/BuyBack/`) are not committed (the repo is public and there is no safe local seed path): an Admin uploads them in the Documents section after deploy. |
| Monthly check-in visits for long rentals (4000 to 4002) | n/a: only Ajar (EJAR) and Boook have long rentals. |
| Academy: one joke option per question (4200) | done: every quiz question has one funny wrong option (`joke`, its index; `learn check` refuses a question without one), content migration `0064_learn_content.sql`. |
| Academy: a visual (See it lesson) in every section (4201) | pending: needs screenshots of the live screens (a running build); the scenes already take an image. |
| Admin connector read tools (3870, 3871) | pending: BuyBack has the Admin connector (`/api/mcp`); the reads (calls, texts, chats, emails, recordings, ID checks, invoice lines with HST, signed photo links, payer matching; reference 3870, 3871) need their own pass against its tables. |
| Every disabled button has a hint (site-wide) | done: every disabled button in `src` says why (one moment while it works, or what to do first); the kit `Act` button takes `disabledHint`. Left to the helper doing them: the card pages, Report a bug and Guide me. The prize games keep their own state. |
| Every animation at or under 300 ms (site-wide) | done: every UI transition and animation at or under 300 ms, line draws included; ambient loops (spinners, skeleton shimmer, marquees) and the prize games keep their own timing. |
| EJAR photo pipeline (renders, gate, retries) | unchanged (see round 2). |

## 2026-11-24 port, round 2 (the rest of release 50)

**Round 2 ported through CarmaCars origin/main `376600b3` (`424b8e28`: the production card provider is Helcim) and origin/r50-investor-docs `609d10db` (read, not ported yet), 2026-11-24.**

The kit (vendored, `packages/kit/VENDORED_FROM`) now has: Helcim as the only card processor (`cardProvider` never returns Stripe; production unset means helcim, off until its keys exist; no Stripe origin in the CSP or the payment permission), `queueManualPayouts` with `sql/manual-payout.sql.tmpl` (a payout due becomes an Admin To do; marking it done records it sent by hand), `bug-report/` with `sql/bug-report.sql.tmpl` (button, form, page capture, redacted logs, server checks, the Admin inbox, the hub inbox kind `bug_report`, the copy above every pop-up and the left-edge tab under 48rem), `guide-me/` with `sql/guide-me.sql.tmpl` (engine, coach, link, step file check, preference and run tracking for staff and every portal's people), and `photos/` with `sql/photo-render.sql.tmpl` (render chain, gate, three tries, timeouts counted, spend cap, flags; the real photo stays until a render passes).

| Item | Here |
|---|---|
| Helcim everywhere, nothing on Stripe | n/a: no card payments (e-Transfer out only); the kit is re-vendored. |
| Connect payouts become manual e-Transfer Admin To dos | n/a |
| Report a bug (base feature, above pop-ups, left-edge tab) | n/a this round. |
| Guide me (engine, button, preference, runs, step files) | pending. |
| Photo processing pipeline (renders, gate, retries, flags) | n/a |
| EJAR lister agreement | n/a |
| Monthly check-in visits (r50 4000) | pending: next pass, adapted where this build has the feature. |
| Academy: one joke answer per question, a visual in every section (4201) | pending: next pass, adapted where this build has the feature. |
| Admin connector read tools (comms, recordings, ID checks, invoices with HST, signed photo links, payer matching) | pending: next pass, adapted where this build has the feature. |
| Investor portal: Documents library and What's new for investors (r50-investor-docs 4300, 4301) | pending: the branch was pushed during this round; it needs its own pass (an investor portal where none exists). |
| Gallery counts renders toward the phone gate | pending: next pass, adapted where this build has the feature. |
| Every disabled button has a hint; animations at or under 300 ms (site-wide sweep) | pending: the site-wide sweep (every page) is the next pass; the screens changed here have their hints. |

## 2026-11-24 port (release 50, release 51 booking)

The kit (platform repo `almash-rebuild`, vendored here, patch note in `packages/kit/VENDORED_FROM`) carries the shared parts: `payments/provider.ts` (`cardProvider`, `cardSetupFromEnv`, `offPayments`, `CardsOffError`), `payments/helcim*.ts` (the Helcim adapter, API client, fake, confirm and webhook handlers, HelcimPay.js browser helper; unit tests in `helcim.test.ts`), `payments/etransfer.ts` (the e-Transfer steps), `sql/helcim.sql.tmpl` (the Helcim store, SQL test `08_helcim.sql`), Helcim in `security/csp.ts`, `runPayouts` leaving payouts queued when the processor has no Connect, `ui/BugOverPopup.tsx` with `ui/bug-overlay.ts`, and the approval kinds `reimbursement` (money, decided in the portal) and `booking_request` in `internal/bridge.ts`. The hub's Admin inbox and its morning and end-of-day digests take any approval kind a business sends (`hub.approval.kind`, digests group by kind), and the inbox labels the two new ones.

| Item | Here |
|---|---|
| Card processor seam (Helcim, Stripe, off, fake; e-Transfer when off) | n/a: BuyBack pays sellers; it takes no card payments. |
| Field and staff expenses: whose money paid | n/a: company expenses are entered in Money by Finance only. |
| Photos: one studio look, processed renders on hero and home, no heavy decoding in a request | n/a: device photos are condition evidence; touch-ups keep every mark, run in the server job, are recorded once when they fail (no loop) and show only after staff approve them. |
| Sign before transfer, owner documents prefilled | n/a: sellers sell their device outright; nothing is listed on their behalf. |
| Book instantly or Request to book | n/a: no bookings. |
| Report a bug clickable above every pop-up | done: the portal shell mounts the kit `BugOverPopup`; Report a bug on Activity takes the page and the open pop-up. |
| Guide me (r51-guide) | skipped: r51-guide was not ported in this pass. It needs its own release: the coach engine and component go into the kit first, then each business writes step files for its own key workflows and puts the step anchors on its live screens. |

## 2026-11-24 port (hotfix 3420, 3430, R49)

- CSP and Stripe domains: Stripe.js frames on `*.js.stripe.com`, Link on `link.com`, and the Permissions-Policy payment grant, in the vendored kit `security/csp.ts` (kept in step; no Stripe page on this site). A kit patch note is in `packages/kit/VENDORED_FROM`; the same change goes upstream in the platform repo.
- Squish and wrap: The Site health **Check now** button never wraps (`.pf__nowrap`, `src/app/portal.css`). Its tile grid is `auto-fit` and already stacks.
- Portal gates before streaming (a `loading.tsx` must not turn a redirect or a 404 into a 200): checked, already in place from the November HTTP status rule (portal layouts gate sign-in above the boundary; no `loading.tsx` above a public page that can 404 or redirect). The investor gate (R49) has no counterpart here.
- Security definer `search_path` ending in `pg_temp`: migration `db/migrations/0060_definer_search_path.sql` and its DB test (`docs/changes/0060_definer_search_path.md`).
- Types: `src/lib/db/types.ts` regenerated from the migrated schema after the new migration (the schema marker is in it); regenerate it with every migration.
- Date fields are native inputs, so the portalled-date-picker and typed-day fixes do not apply.
- Skipped, CarmaCars-only: offers and their hold and pay rules, deposits on cars, fleet and tolls, field jobs, gift cards (3600), the renter e-Transfer wording, RBC specifics, the Cloudflare Worker upload path (BR-3), the connector tools (`stripe_find_payments`, `etransfer_check`) and the CarmaCars notification map (`scripts/notification-map.json`).
- Not ported yet, needs its own release (per-business design: the roles that report and decide, the payable it settles, the screens, emails and notices, the guides): the **Renter sent an e-Transfer / Check e-Transfer** report flow (3610) and the **Finance dashboard with bank import and matching** (3480). The kit's `app.manual_payment_record` (finance and admin limits) and `payment_unlinked_resolve` (linking a processor payment that no reference knows) already exist in every build that has the kit payments template.
