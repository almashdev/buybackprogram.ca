> **Claude Code project: start by reading docs/handoff/START_HERE.md and do everything in it. The owner may say only "go".**

# BuyBack Program (buybackprogram.ca)

Used phone, tablet and laptop buyback (iPhone, iPad, MacBook, Samsung, Google Pixel and other Android, as the existing estimator already prices). People (and businesses with fleets of devices) get an instant price estimate, turn it into a real offer, send or drop off the device, have it inspected, and get paid. The existing site (a Next.js app built with v0, repo `almashdev/buybackprogram.ca`) has the pages; this build upgrades it onto the Almash platform.

This file is read at the start of every Claude Code session in this repo. Follow it as written. Output is final, not a brainstorm: no filler, no re-explaining basics. If something here or in the code is wrong, say so, fix it and carry on.

## How to work

1. Answer first, then next steps, then how it was checked, then edge cases only.
2. Batch requests. Queue every new request into the next release. Do not start a new agent or a new deploy per message. When a release ships, move straight on to the next one without waiting to be asked.
3. One combined CI run per release. Helpers do not run CI themselves. Full checks (types, lint, unit tests, DB tests, e2e, copy check, schema marker) run before every deploy, and a deploy happens only when they pass. Speed never costs quality: no broken features, no broken builds.
4. At most 3 helper agents at once. Each gets a tight brief (goal, files, done-when) and reports back in about 15 lines with no repeats.
5. Use the cheaper model for routine work (merges, test fixes, guides, small bugs). Use the top model only for design-heavy or tricky work.
6. Screenshots only when a page's look changed.
7. Keep status updates short. Find and fix problems (broken data, bugs, dead links) yourself and report them; do not leave them for the owner to spot.
8. If work needs the owner's laptop or browser turned on, say so at once. For accounts and setup, do everything possible and tell the owner only when a button must be clicked by him.
9. Use the platform's own API or connector for site operations instead of clicking through a browser. If the API cannot do something, extend it.
10. Fresh session per release, seeded from `docs/knowledge-base.md`. Update that doc at the end of each release.
11. Fixes to the live site ship as hotfixes on the live branch, deployed as soon as the full checks pass; never under a new release name or number (owner, Nov 28: "Don't name it R52. Just do hot fixes and deploy them ASAP."). While a release has not gone live, new requests join it.

## Source of truth

- GitHub is the source of truth for the code and the database. Nothing lives only on a server or in a dashboard.
- Database changes are numbered migrations in `db/migrations/` named `NNNN_lower_snake.sql`. Once on `main` a migration is never edited, renamed or removed; a fix is a new migration.
- Generated types (`npm run db:types`) are never edited by hand; CI regenerates them and fails on a diff.
- Schema marker: every response carries the migration number the site was built for, and `/api/health` returns it, so monitoring can tell "site older than DB" from "broken".
- One change record per migration in `docs/changes/`, and release notes in `docs/releases/`.
- Settings (prices, fees, limits, wording an Admin may change) live in a settings table, never as constants in code.
- No dead code. One implementation per rule: search before writing a helper.

## Security

- Row-level security on every table. A new table gets an admin policy only and nothing for `anon` or `PUBLIC`. A DB test enforces it.
- Business rules and role checks live in the database; the UI only mirrors them. Every rule has a DB test.
- Roles: Admin, per-function staff roles, and seller or business seller roles. Browser roles never delete; the server validates and writes. Suspending a person ends access at once.
- Staff sign in through the Almash hub (single sign-on) and must use two-step sign-in (2FA).
- Audit log for every sensitive change, with a per-person activity view.
- Rate limits on every visitor-callable write. Bot check on public forms.
- Secrets stay on the server (`server-only`). Only `NEXT_PUBLIC_*` values reach the browser, and none of them is a secret.
- Webhooks verify the provider's signature on the raw body and fail closed.
- Uploads: size cap, file type read from the bytes, storage key built by the server.
- No secrets and no personal data in commits, logs, URLs or screenshots. Logs carry ids, not emails or phone numbers.
- `npm audit --omit=dev` shows no high or critical finding at release time.
- Test data uses `example.test` addresses and made-up names. No real person, key or account number.

## Speed budgets

- Public pages: LCP under 2.5 s on a mid phone, no layout shift, images resized on upload and served responsive.
- Lists read in one query (no N+1). Pages that need several reads run them in parallel. Every join foreign key has an index.
- Heavy libraries load with dynamic `import()`. Check a package's size before adding it.
- Public reads are cached with a last-good copy. Lighthouse runs in CI.
- Pages stay readable and fast at 375px wide.

## Look and copy

- Plain words. Short sentences. Positive wording. No long dashes (em or en) anywhere in copy, docs or SQL; use a comma, a colon or a full stop. `scripts/check-text.sh` enforces it.
- One shared UI kit and tokens file for the public site and every portal. No one-off button styles.
- Forms that cannot send list what is missing beside the send button and keep what was typed. Database refusals are shown in plain words.
- New lists sort newest first. Lists and detail pages update live without a reload.

## Staff portals

- Every Admin portal upgrade is also applied to each staff role's portal it is relevant to (for example visitors and the live map for Sales). Say which roles got it.
- Site-wide fixes are checked on every page and every role, not a sample (the crawl-as-every-role test).

## The Almash hub contract

This business is one of several under Almash. It must:

1. Expose an internal API (bearer token, rate limited) that the Almash portal reads: counts and status for leads, open To-dos, alerts, key totals, and health with the schema marker.
2. Accept staff sign-in through the Almash hub SSO. Roles come from the hub; the business maps them to its own roles.
3. Record marketing consent per business. One business's consent never covers another. Every marketing email and text has a one-click unsubscribe, and transactional messages are kept separate.
4. Keep its own database. Other businesses never read it directly; they go through the internal API.

## Other businesses

Do not put plans, numbers or details of other Almash businesses in this repo's docs or commits. The only cross-business surface is the hub contract above.

## BuyBack facts

- Slug `buyback`, database `buyback`, role prefix `bb_`, repo `almashdev/buybackprogram.ca` (the existing repo; rename to `almashdev/buyback` only if the owner asks).
- Main work item for the hub contract (`/orders` kind): `sale`.
- Roles: Admin; staff functions Sales, Intake (receiving and inspection), Finance (payouts); Seller; Business seller (a company selling many devices).
- Noun map when porting CarmaCars:

| CarmaCars | BuyBack |
|---|---|
| renter | seller |
| owner | business seller (company selling a fleet) |
| booking / trip | sale |
| vehicle / car | device (model, storage, condition, serial or IMEI) |
| request to book | sell request (the estimator answers plus contact) |
| offer | offer (a price held for a number of days) |
| handover | device intake and inspection |
| payment from renter | payout to seller (money goes out, not in) |
| Field staff | Intake |
| Fleet staff | Sales (bulk desk) |

- Seller flow: estimate > sell request > offer > accepted > label or drop-off > received > inspected > final offer accepted > paid out (or device returned). Business flow: bulk enquiry > device list > bulk offer > pickup > count and inspect > payout statement.
- Prices come from a price table in the database that Admin edits (OPEN_QUESTIONS 1); the estimator, the offer and every SEO page read that one table.
- Open decisions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`. Work proceeds on the defaults.

## Check the existing repo first

The existing repo has already been read: `docs/handoff/EXISTING.md` in this pack lists every route, form, data source, content asset and problem, and the BUILD_PLAN Status column marks what exists. Still confirm the repo has not changed since that read: every page (hero, instant price estimator, how it works, lead and quote form, business and bulk sales, why us, reviews, FAQ, CTA, contact), every form and where it posts, every table, every integration and every environment variable. Write the result in `docs/knowledge-base.md`, mark each R1 row of the build plan "exists, upgrade", "exists, replace with port" or "new", keep existing public URLs (301 any that move), and keep the device list and prices the estimator already uses as the seed of the price table (check them with the owner only if they look wrong). Reviews already on the site count only if they are real and can be traced to a source; otherwise they are removed from structured data and shown as sample text or not at all.

## Apps (owner rule)

Owner decision 2026-11-13: every Almash business ships real iOS and Android apps. BuyBack's app is fully native: `apps/buyback-native` (Expo, React Native), with its screens from `@almash/kit/native` and its data from the site's mobile API (`/api/m/v1`, `src/features/mobile`). It replaced the older Capacitor shell in `apps/buyback`, which is not built any more (only its `assets` are used).

- One app for every role: sellers by default, and Sales, Intake, Finance and Admin with their own phone key. Every new page or action on the site comes to the app in the same work; `apps/buyback-native/parity.json` lists them and CI checks it. A change in the app itself needs a new store build; a change behind the mobile API does not.
- BuyBack branding throughout (name, icon, splash, colours), bundle and package id `ca.buybackprogram.app`, universal links and app links for `buybackprogram.ca`, push notifications for every time-sensitive seller notice (offer ready, offer expiring, label ready, device received, final offer, payout sent), native camera for device and ID photos, biometric unlock.
- Store listing copy, keywords and screenshots written for BuyBack. Apple guideline 4.3: each Almash app must carry real native value, as they publish from one developer account.
- Developer accounts: Almash Corp's Apple Developer Program and Google Play Console (default, OPEN_QUESTIONS 6). Keys and signing files go to GitHub secrets, never the repo. Owner steps are in `docs/apps/native-publish.md`.

## Stack

- Next.js (App Router), TypeScript, Node 22, `output: 'standalone'`, one Docker container on the Almash server behind Caddy, Cloudflare free proxy in front (hub spec D1, section 1).
- Postgres 17: own database `buyback`, role prefix `bb_` (`infra/businesses.conf`). Slim Supabase set: auth, rest, storage. No Kong, Studio or Edge Functions runtime: outside calls run from the minute tick (`/api/tick`).
- `node --test` for unit tests, SQL test files for the database, Playwright for e2e (375 and 1440 wide, with axe).
- `@almash/kit` as a git dependency pinned to a tag: `"@almash/kit": "git+https://github.com/almashdev/almash.git#kit-vX.Y.Z"` (installed into node_modules, never copied into this repo).
- Build a feature once and reuse it everywhere (owner, Dec 6: "Don't rebuild a feature everywhere it has to be used."). A feature two or more Almash businesses need lives in the kit (almashdev/almash packages/kit) and this repo only configures it (words, colours, settings, data). Never copy kit files or another brand's feature into this repo; change the kit, publish it with that repo's `scripts/kit-release.sh` (tag kit-vX.Y.Z) and bump the version here (almash REQ-078).
- Payouts to sellers by Interac e-Transfer recorded in the payout ledger (OPEN_QUESTIONS 2); no card payments in, so no Stripe account is needed at launch. Amazon SES for every email, Quo through the hub, Cloudflare Turnstile, Google Search Console, first-party analytics (no third-party trackers).

## Repo layout

```
buyback/
  src/app/                   public site, portals (/account, /business, /staff, /admin), /api, /internal/v1, /sso
  src/features/<area>/       UI by feature (CarmaCars `web/src/features/<area>`)
  src/server/                server modules and actions (CarmaCars `web/src/server`, `web/src/server/actions`)
  src/integrations/<svc>/    one adapter per outside service with a fake (CarmaCars `web/src/integrations`)
  src/lib/                   schema-marker.ts, db/types.ts (generated), env.ts, public-env.ts
  db/migrations/NNNN_*.sql   numbered, immutable once on main
  db/tests/*.sql             01_rls.sql, 02_security.sql, 03_internal_api.sql, one file per business rule
  emails/                    email sources and catalogue (CarmaCars `emails/`)
  tests/                     Playwright e2e (375 and 1440), lint crawlers
  infra/                     Dockerfile, site.caddy, compose.yml
  .github/workflows/ci.yml   from @almash/kit src/ci/ci.yml (+ seo-check.yml)
  docs/                      knowledge-base.md, changes/, releases/, handoff (this pack), guides/
```

CarmaCars paths map as: `web/src/app` to `src/app`, `web/src/features` to `src/features`, `web/src/server` to `src/server`, `web/src/integrations` to `src/integrations`, `web/src/lib` to `src/lib`, `supabase/migrations` to `db/migrations`, `supabase/tests` to `db/tests`, `web/tests` to `tests`.

## Using @almash/kit

Import by module path (`@almash/kit/sso`). Read the module's README before wiring it. Never fork a kit module into this repo; if it lacks something, add it to the kit in `almashdev/almash` and bump the tag.

| Module | Use it for |
|---|---|
| `sso` | Staff sign-in from the hub: `/sso/start`, `/sso/callback`, `/sso/logout`; role map from hub roles to this business's roles; money step-up |
| `auth` | Customer sign-in pieces (TOTP, hashing, Supabase cookie and JWT readers), break-glass `app.local_admin` |
| `internal` | `/internal/v1/*` for the hub: signing, envelope, paging, `createHandler`; `npx almash-contract-test` in CI |
| `db` | `Repo`, the door (`app.door(...)`), friendly refusals, `maskPersonal` |
| `platform` | Schema check, `/api/health`, minute tick and cadence, last-good copy |
| `email` | SES over fetch, SNS webhook check, outbox runner with fallback, caps, suppression, quiet hours, List-Unsubscribe |
| `comms` | The shared phone line (see below): Quo webhook parse, texts signed with a person's name, STOP across businesses, pop-up model |
| `track` | Beacon `emit`, visitor signals, intent score per brand, `cleanLead`, dedupe, round-robin, consent per business |
| `alerts`, `live`, `sort`, `time`, `guides`, `forms`, `ui` | Alert tiers and routing; live polling topics; newest-first; Toronto time; guides renderer; form error summaries; UI kit and tokens |
| `payments` | Ledger and approval pieces; Stripe parts unused at launch (no card payments in) |
| `storage` | S3-compatible storage, `putChecked`, `safeKey`, `MemoryStore` |
| `security` | CSP nonce, headers, cross-site write guard, `safeNext`, rate check, Turnstile, bot shield, webhook verify |
| `seo` | `pageMeta`, JSON-LD, robots, sitemap, OG, llms.txt, Search Console sync, audits |
| `sql/*.tmpl` | Apply in this order as the first migrations: `platform`, `door`, `signals`, `alerts`, `telephony`, `gsc`; `patch-fn.sql.tmpl` and `test-helpers.sql` as described below |
| `ci/ci.yml`, `ci/seo-check.yml` | The one workflow; CLI tools `almash-check-migrations`, `almash-check-text`, `almash-seo-audit`, `almash-contract-test` |

## Database and migrations (detail)

- Location: `db/migrations/`, named `NNNN_lower_snake.sql`, four digits, applied in number order by `almash migrate buyback`. `almash-check-migrations` fails on a bad name, a reused number, or a changed or missing file compared with `origin/main`.
- A ported CarmaCars migration gets a new number here; its header names the CarmaCars source (`-- from CarmaCars 0085_quo_phone`) and what changed.
- Schema marker: `src/lib/schema-marker.ts` exports `SCHEMA_MARKER = 'NNNN'`; a unit test fails until it equals the highest migration number. Every response carries `x-almash-schema`; `/api/health` returns `schema` and `db_schema`.
- Changing an existing function: a new migration that starts with `pg_temp.patch_fn` from the kit (`sql/patch-fn.sql.tmpl`): `select pg_temp.patch_fn('app.fn(args)'::regprocedure, 'old text', 'new text');`. It stops when the old text is missing, so another migration's change is never overwritten. A replacement function copies grants with `pg_temp.copy_grants`.
- RLS on every table, internal ones too; a new table gets an admin-only policy and nothing for `anon` or `PUBLIC`. `db/tests/01_rls.sql` enforces it.
- Every `SECURITY DEFINER` function has `set search_path = ''` (or a fixed path), is revoked from `public`, `anon` and `authenticated`, and is granted to `service_role` only, unless it is on the pinned callable list in `db/tests/02_security.sql`. The web app reaches the database through the door as `service_role`.
- `pg_safeupdate`: no UPDATE or DELETE without WHERE. Every join foreign key has an index (test).
- Migrations are backward compatible with the previous image (add first, remove one release later), because rollback restarts the old image against the new schema.
- `db/tests/03_internal_api.sql` checks the `internal_api` views return the documented columns.

## Testing and CI (detail)

- One workflow `.github/workflows/ci.yml` from the kit, jobs `check` then `deploy` (hub spec section 8). Order: text check and gitleaks, `npm ci`, lint, types, migration guard and schema marker, unit, DB suite on a throwaway Postgres 17 with types compared, `next build`, node smoke with the contract test, e2e at 375 and 1440 with axe and SSO against the kit's fake hub, `npm audit --omit=dev`, `seo` job.
- One combined CI run per release. Helpers never run CI. A test that passed only on retry counts as a failure to fix. No focused or skipped tests.
- Deploy only from `workflow_dispatch` on `main` or a tag `rNN`, after `check` passes; post-deploy live verification rolls back on failure.

## Public repo hygiene

- Write every commit as if the repo were public: no personal data, secrets, keys, real names, real phone numbers or real emails in code, tests, fixtures, docs or commit messages.
- Test data uses `example.test` addresses, `+1 555 01xx` style numbers and made-up names.
- No CarmaCars business data (customers, prices, partners, investors, agreements) is copied; only code and patterns.

## SEO must-haves (from `@almash/kit/seo`; copy into every release checklist)

- [ ] Every indexable page has a unique title of 20 to 60 characters and a description of 70 to 160 (`checkMeta` in a unit test over the page list).
- [ ] Every indexable page has a canonical on its own origin: no query string, no trailing slash, https.
- [ ] Hreflang pairs are reciprocal and include `x-default` (only if the site has more than one language).
- [ ] Exactly one `<h1>` per page, headings do not skip levels, every image has alt text.
- [ ] Organization and WebSite JSON-LD on every page; Breadcrumb on every inner page; Product with an Offer (only for a model with a current price), Service, FAQ or Article where the page is one. Ratings only when there are real reviews.
- [ ] Open Graph and Twitter tags on every page, with a share image that works (`/og`).
- [ ] `robots.txt` closes sign-in, portals, `/api`, `/internal`, and lists the sitemap. Staging is `closed`.
- [ ] Sitemap lists only indexable, canonical, 200 pages, no private paths, no other origins, under 50,000 URLs per file.
- [ ] Private pages carry `noindex` (meta or `X-Robots-Tag`) and no canonical. No indexable page carries noindex (leak).
- [ ] A missing URL answers 404, not 200 (soft 404), and a redirect a real 307/308: no segment `loading.tsx` above a page that can 404 or redirect (docs/almash-port/design-rules-reels.md, HTTP status). Redirected URLs are not in the sitemap.
- [ ] Every page is linked from at least one other page and is within three clicks of home. Hubs link to their pages and back.
- [ ] No two pages share a title or description. Link text says where the link goes ("Sell my iPhone 14", not "click here").
- [ ] Page copy passes `copy-lint` (no filler, no long dashes).
- [ ] Search Console connected, sitemap submitted, URL Inspection shows the key pages indexed.
- [ ] `llms.txt` is served and matches the site.
- [ ] The `seo` CI job is required for merging to main.

## The shared phone line (inventory section 10b)

All Almash businesses except CarmaCars share ONE number. Quo's key lives only in the hub.

- One line, rings everyone. Staff greet with their own name only, no business name.
- Callers are routed by which business database they exist in: on every call or text the hub asks each business's `/internal/v1/customers/lookup?phone=`.
  - Found in one business: auto-tagged to it; the pop-up opens that record and its scripts.
  - Found in several: each record side by side, defaulting to the one with the most recent open item; staff can switch.
  - Found in none: new caller, untagged; staff tag the business with one tap when a lead or sale is made.
- The pop-up shows the caller as one person across all businesses (calls, texts, notes, open items, each labelled by business).
- One thread per phone number. Missed-call and other texts are signed with the person's name, no business name; once a day; quiet hours kept.
- STOP opts the number out of marketing texts from every business; transactional texts for an open sale still go.
- Per-business scripts are tabs in the pop-up, defaulting to the matched business.
- No call-recording notice (calls run through Quo).
- This app sends texts only by a signed `POST hub/internal/v1/comms/text`; it never holds a Quo key and never sets a caller ID of its own.
- When porting CarmaCars phone code, every place that assumes a dedicated number must change: `site_settings.phone` as "our number" in `app.phone_match` and templates (mig `0085`), the missed-call text naming the business (`0085`), `f/phone/quo-links.ts` `from=`, Twilio caller ID (`0970`), greetings seeded with a business name (`2720`), STOP/START as one-business consent (`0085`, `0096`), the number hard-replaced in guides (`1851`), Quo contacts naming (`0190`), matching without a business dimension, the single booking card in the pop-up (`0800`).

## Copy from CarmaCars first

The CarmaCars repo is attached read only. Never edit, commit or push there. Its code may be reused (approved by the owner); its data, names and figures may not.

For every feature:

1. Find its row in `docs/handoff/BUILD_PLAN.md` (it cites the row of `docs/spec/carmacars-inventory.md` in `almashdev/almash`).
2. Open the cited files in the CarmaCars repo: the migrations, `web/src/features/<area>`, `web/src/server`, the pages, the emails and the SQL tests.
3. Port them: the kit module first where one exists, then the CarmaCars code, with its tests. Keep the CarmaCars structure (door, events core, status flows, outbox) so later fixes can be ported the same way.
4. Adapt: nouns, statuses, settings, copy and the "Change for" note in the plan. Remove car-only parts.
5. Never write from scratch what the inventory lists. If something is genuinely new (not in the inventory), say so in the change record.

## Email branding (owner rule)

Every email this business sends: transactional, marketing, staff, owner, supplier, hiring is written and designed in **this business's own brand**: its name, logo, colours, fonts, tone of voice, sender name and address (on its own domain), signature and footer (legal line, address, unsubscribe). Never send as another Almash brand, never as CarmaCars, never unbranded. Build one brand theme for the email templates in R1 (copy CarmaCars' email layout and catalogue from `emails/` and `web/src/emails`, then re-skin) and use it for every email in every later release. Acceptance: every template renders with this brand's theme in the email preview test; no other brand's name or colours appear.

## Careers page (owner rule)

This business's /careers page **syncs from the central hub**: it shows only this business's open roles (read from the hub's public role feed), in this business's branding, and every Apply button opens the central Almash application with the role pre-selected. Don't build applicant tables, interviews or a hiring pipeline here; all of it lives in the hub, and every role also appears on almash.ca/careers. Shared roles (Executive Assistant / Customer Service / Operations, Sales) are Almash's and are listed centrally.

## Check every build before it is done (REQ-133)

This is how you confirm that what you built is right, for everything you build. It works with the definition of done in docs/, not instead of it.

1. **Compare.** Put the result next to the request and a real example: our design, the existing feature, or a product that does it well.
2. **Try it as the person who uses it**, on a local or test copy first. Never try it with real money, real customers or real messages, there or on the live site.
   - Screen: render it at 375 and 1440 px and click through it.
   - Feature: walk the whole path for every role it touches, including empty, wrong input and not allowed.
   - Money: work an example by hand first, then match the code to it, including zero, partial, refund, repeated press and rounding.
   - Email, text or notice: render it and read it as the recipient: every name, figure, date and link.
   - Bug fix: see the bug first, then see that it is gone, and look for the same cause elsewhere.
   - Job or agent: run it once and read what it wrote; run it again to see that nothing happens twice.
   - Picture, video, game or deck: look at it, and check consecutive frames for flicker.
3. **Fresh review, once, before it merges.** A separate reviewer on a cheaper model gets only the request, the diff and, for anything seen, the rendered pictures, and criticizes it as an expert in that work would. Required for money, security, migrations, more than a few files, and new pages, features, emails or visual pieces. A small fix outside those (one or two files): re-read your own diff against the request and run its one test.
4. **Fix and check again**, then report what is still weak and what you could not check. "Done" still means checked on the live site and app.

Size the effort to the job: a small fix takes minutes, not an hour. This changes how you check, never what you build.
