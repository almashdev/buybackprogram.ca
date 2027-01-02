# BuyBack Program knowledge base

Seed for every new session. Read this, then `CLAUDE.md`, then the release notes of the last release.

## What the business is

BuyBack Program (buybackprogram.ca) buys used phones, tablets and laptops in Canada. A seller gets an instant quote from a price table, sends a sell request, mails the device in or drops it off, has it inspected and is paid. Businesses sell many devices at once through the bulk desk.

## Stack and hosting

- Next.js 16 (App Router), TypeScript, Node 22, `output: 'standalone'`, one container on the Almash server behind Caddy. Cloudflare is DNS and proxy only. No Vercel, no Cloudflare Workers (owner rule, 2026-11-13). See `docs/hosting/README.md`.
- Postgres: own database `buyback`, roles `bb_*`. The web role is a member of `service_role` and reaches the database only through `app.*` functions. It has no table access. Staff calls go through `app.door`.
- `@almash/kit` is a git dependency pinned to a tag in `package.json` (kit-v0.85.0 on Dec 26) and used as `@almash/kit/<module>`. Never copy its files here.
- Email: Amazon SES for every email. Every email is built from `emails/` in the BuyBack theme.
- Scheduled work: the server's scheduler calls `POST /api/tick` every minute with `TICK_SECRET`.

## Roles

Admin, Sales, Intake, Finance (staff, through the Almash hub single sign-on with two-step sign-in). Sellers have an account (`/account`: Almash account, Google, password, email link or text code) and a private link for each sale (`/sale/<token>`) and request (`/my-request/<token>`).

## Where things live

| What | Where |
|---|---|
| Public pages | `src/app/page.tsx`, `src/app/{devices,business,worth,sell,blog,careers,privacy,terms}` |
| Programmatic pages | `src/features/seo/` (one database read: `app.seo_page`), every page offered to search since `every_page_offered` (almash REQ-134) |
| Estimator, quote list, price alerts and forms | `src/features/home/Estimator.tsx`, `src/features/quote/`, `src/lib/quote-list.ts`, `src/features/forms/LeadForm.tsx`, `/api/quote/list`, `/api/price-watch`, `/api/lead` |
| First-party analytics | `src/features/track/Beacon.tsx`, `/api/t` |
| Staff portal | `src/app/staff`, `src/app/admin`, `src/features/portal/` |
| Hub contract | `src/app/internal/v1/[...path]/route.ts`, `src/app/sso/*` |
| Server modules | `src/server/` (db, staff, site, mail, tick, forms, hub) |
| Database | `db/migrations/` (numbered; `src/lib/schema-marker.ts` names the newest), tests in `db/tests/` |
| Device tests (R5, 0056) | The checklist engine (`app.checklist_*`, reusable: no phone or sale column), the phone template, the seller self-test `/test/<link>` (`src/features/device-test`, `src/portable/checklist`, `/api/device-test`), the staff device test `/staff/sales/<id>/test/<device>`, grading through `app.intake_test_finish`, the seller's signature for price changes (`app.deduction_acceptance`), browser test `tests/e2e/self-test.mjs` |
| Security audit (R5, 0057) | `docs/security/AUDIT-2026-11-20.md`, DB test `40_security_audit.sql`, `src/lib/request-safety.ts` |
| Bulk deals (R3) | `db/migrations/0031_bulk_deals.sql`, `src/features/bulk/BulkCard.tsx`, `/staff/business`, statement `src/server/statement.ts`, `/sale/<token>/statement` |
| Growth (R3) | `0033_growth.sql`: reviews, bonus codes, prize game (`src/features/games`, `/api/game`), partners (`/partner/<token>`), campaigns; `/staff/reviews`, `/admin/growth` |
| Chat and AI (R3) | `0034_chat_ai.sql`, `src/server/chat.ts`, `/api/chat`, `src/features/chat`, model adapter `src/integrations/llm` (fake by default), answered in `/staff/inbox` |
| One inbox (0174) | `app.inbox_*` (the kit's inbox with this business's hooks), `/staff/inbox`, `/api/staff/inbox`, mail comes in through `app.inbox_mail_in`; slow pages: `app.page_times`, `watchPages` in `src/instrumentation.ts` |
| Search pages (R3) | `0036_seo_r3.sql`: `app.howto` guides (`/guides`), comparisons (`/compare`), site search (`/search`) |
| Device type pages and offer bar (REQ-012) | `/sell-iphone` and five more: `src/features/seo/type-hub.ts` (words), `TypeHub.tsx`. Every offer: `src/features/offers/offers.ts`, shown by `src/components/OfferBar.tsx` through `Page` (`offers={false}` turns it off). One page per "sell my X in city": `sellTwin` in `src/lib/seo/grid.ts` sends `/sell/<model>/<place>` to `/offer/<model>/in/<place>` |
| Risk and retention (R4) | `0038_risk_retention.sql`, device check adapter `src/integrations/imei`, `/staff/risk`, nightly `retention_run` |
| Loader and motion (R5) | `src/components/loader/` (BrandLoader is the one loader; RouteProgress; skeletons), `src/portable/motion/` (tokens, runtime, pause control, LineDraw), `src/features/home/HeroMark.tsx` |
| R48 port (R5, 0054) | texts fall back and drop (`app.texts_due`), `app.push_lost` and `PushKeeper`, staff inactivity (`app.session_state`, `/staff-restore`, `/admin/staff-access`), Work chats (`src/features/onboarding`), deduction evidence (`app.deduction_evidence`), disputes (`/staff/disputes`), tips (`app.tip`, ledger 2220), lead source and merge (`app.lead_extras`, `app.lead_merge`) |
| Several devices (0103) | `app.lead_item`, `app.offer_create_list`, the Devices card on `/staff/leads/<id>` |
| Price alerts (0104, 0109) | `app.price_watch`, started only by the button in our email |
| New shop devices by email (0175) | `app.shop_news`, `app.shop_news_tick`, `/shop-news/<token>`; closed while `company_address` is empty |
| Drop-offs in a calendar (0175) | `app.dropoff_invite` (UID from the sale, `sale.dropoff_seq` is the SEQUENCE), `src/features/calendar/dropoff.ts`, `/calendar/sale/<token>`, `/calendar/staff/<token>.ics` |
| Prices | `/staff/prices` (Models with no price, Change many prices at once), 0105 adds 70 models with no price |
| Erasure certificate (0106) | `app.wipe_certificate_try`, `/certificate/<code>` |
| Staff menu and search (0107) | `src/features/portal/menu.ts`, `/staff/search` (`app.desk_search`) |
| Live map (0108) | kit `live-map`, `/staff/live-map` |
| Data checks (0088, 0089) | `/staff/data-checks`, kit `data-checks` |
| Phone app | `apps/buyback-native`, `/api/m/v1`, `src/features/mobile`; layouts in `apps/buyback-native/src/layout.ts` |
| Investor updates | `src/content/investor-news.ts`, written by hand. `deck-updates.json` is generated and shown nowhere |
| Emails | `emails/src/emails/*.mjs`, built into `src/emails/templates.generated.json` |
| Checks | `scripts/check-all.sh` (the CI order, locally), `scripts/smoke.mjs`, `.github/workflows/ci.yml` |

## Settings

Admin > Settings holds every promise and rule: site facts (phone, email, service area, reply time, payout time and methods), pricing rules (carrier-lock multiplier, quote days, price review window, bulk threshold), lead timers, email caps, search switches, bulk terms, the careers feed. Code holds no price and no promise.

## What the existing site did, and what became of it

The site before this build is described in `docs/handoff/EXISTING.md` (every route, form, data source and problem). Confirmed unchanged at import (commit `bb1d8a7`).

| Existing | Release 1 status |
|---|---|
| `/`, `/blog`, `/blog/[slug]` and the anchors `#estimator`, `#how-it-works`, `#get-offer`, `#business-sales`, `#faq`, `#contact` | Kept. Same addresses. |
| Estimator with hard-coded prices | Kept look and steps. Reads the price table; the range became one frozen quote. |
| Lead, business and contact forms posting to the Almash site | Replaced with local capture, a lead, emails, a bot check and consent. |
| Vercel Analytics | Removed. First-party beacon. |
| Blog HTML injected as received | Cleaned with an allow-list before it is shown. |
| "10,000+ phones bought", "500+ happy sellers", four testimonials | Removed. Stats return from real counts (settings); reviews return when real ones exist. |
| Cash, crypto, cheque and same-day promises | Copy names only the methods in settings (Interac e-Transfer by default). |
| Unused shadcn components, placeholder images, `ignoreBuildErrors` | Removed. |

Tables, buckets, scheduled jobs and Vercel features the old app used: none (no database, no storage, no cron, only Vercel Analytics and Vercel hosting). Cutover is therefore a DNS change with nothing to migrate.

## Release log

| Release | State | Notes |
|---|---|---|
| R1 | Built and checked locally | `docs/releases/r1.md` |
| R2, R2A | Built and checked locally | `docs/releases/r2*.md`, `r2a.md` |
| R3 | Built in six parts (0031 to 0044), checked locally; rows still open are marked in the plan | `docs/releases/r3.md` |
| R4 | Parts 1 to 6 built (0038, 0039, 0045 to 0053, part 6 is the books at /staff/accounting), checked locally; only the Fable security audit is open | `docs/releases/r4.md` |
| R5 | Part 1: evidence, disputes, tips and staff access (0054, 0055). Part 2: device tests (0056, 0058) and the security audit (0057). Checked locally; go-live steps in `docs/handoff/GO_LIVE.md` | `docs/releases/r5.md` |
| Dec 24 and 25 | Schema 0139. Built, not deployed: the domain is not registered yet | `docs/releases/2026-12-25.md` |

New in R3 parts 4 to 6 and R4 parts 2 and 3: staff and Admin calls are rows in `app.door_route` (no door rewrite); outside services each have an adapter with a fake in `src/integrations/` (google, meta, maps, llm, media, ads, crm; media, ads and crm wait in production until their key is set, fakes only in CI and local runs); jobs are listed in `src/server/tick.ts`.

Price of a carrier-locked device (0101): `app.price_for` is the one place that takes the locked factor off, for the estimator, an offer and the agent's check. Use it, never `app.price_current` with a factor of your own.

Role agents (REQ-050, 0097, 0099): `docs/agents/` holds the brief and the tools of each staff role's agent. A change there needs a new migration with the output of `node node_modules/@almash/kit/bin/agents-sql.mjs`. What waits for a role is `app._agent_work`; what the door lacks is `app._agent_own`. What an agent may not do though a person of its role may is `app._agent_guard` (runs before every write); amounts in a message are checked by `app._agent_amount_check`, and another contact's record stays closed by `app._agent_others` (inbox) and `app._agent_people` (whose record an id is: a To do and a daily check stay with one person, so the daily check makes one item for each sale). A write needs a read by id with the same tag; a list opens nothing. A new write tool needs its rule there and its own line in the test. An agent's account (`app.staff_is_agent`) is not a person: a new loop over `app.staff` that mails, assigns or counts people must leave it out.
