# BuyBack SEO pages (programmatic)

BuyBack buys used iPhone, iPad, MacBook, Samsung Galaxy, Google Pixel and other Android devices by mail anywhere in Canada. Sections 1 and 3 say what is built (Jan 2, 2027). Section 2 is the serving design and section 4 the source files. The first plan's grammar (BB1 to BB8 with a quality gate) is replaced by the grid below (almash REQ-071, REQ-134, REQ-155).

## 1. Page families that exist

Counts are from `app.seo_lists()`, `gridParts` and `buyParts` on a fresh database with the seeded price table (141 models, 1,420 prices) and the kit place set (6,248 world places, 2,145 of them in Canada; 414 Ontario municipalities for the older families). Admin, Search shows the live counts. Every page is offered to search and stands in one sitemap file.

| Family | Address | Multipliers | Count | Code |
|---|---|---|---|---|
| Model value | `/worth/<model>` | models | 141 | `features/seo/OfferPage.tsx` |
| Value by storage and condition | `/worth/<model>/<storage>/<condition>` | priced storage x condition | 1,420 | same |
| Use case | `/offer/<model>[/..]/for/<use>` | 1,561 bases x 5 uses | 7,805 | `features/seo/GridPage.tsx` |
| Model in a place | `/offer/<model>[/..]/in/<place>` | 1,561 bases x 6,248 places | 9,753,128 | same |
| Use case in a place | `/offer/<model>[/..]/for/<use>/in/<place>` | 1,561 x 5 x 6,248 | 48,765,640 | same |
| Place hub | `/in/<place>` (hub `/in`) | places | 6,248 | `app/in/[...slug]/page.tsx` |
| Device type | `/sell-<type>` | 6 types | 6 | `features/seo/TypeHub.tsx` |
| Device type in a place | `/sell-<type>/<place>` | 414 x 6 | 2,484 | `features/seo/TypePage.tsx` |
| Model in a small town | `/sell/<model>/<place>` (places the grid lacks) | towns x 141 | 35,814 | `features/seo/OfferPage.tsx` |
| Business | `/business`, `/business/<place>` | 414 | 414 | `features/seo/BusinessPage.tsx` |
| Business by industry | `/business/sell-<type>/<industry>[/<place>]` | 48 pairs x 414 | 19,872 in places, 48 without | `features/seo/IndustryPage.tsx` |
| Broken or cracked | `/sell-broken` | 1 | 1 | `features/seo/BrokenPage.tsx` |
| Compare | `/compare` (three ways), `/compare/sell-vs-<way>/<model>` | 141 x 2 | 282 | `app/compare` |
| Guides, blog, notes, events | `/guides/<slug>`, `/blog`, `/notes`, `/events` | written | 7 guides | `app/` |
| French | `/fr`, `/fr/faq`, `/fr/comment-ca-marche`, `/fr/valeur/<model>` | models | 141 model pages | `app/fr` |
| Buyers (apart, REQ-082) | `/buy/<model>[/<grade>][/in/<place>]` | 141 x 5 x (1 + 6,248) | 4,405,545 | `app/buy` |

The grid parts add up to 58,592,825 addresses. The other rows are listed in `/sitemap.xml` or the buyers' sitemap.

Not built: review pages (they wait for real reviews); French for the place, type, business, compare and broken pages (the owner decides how far French goes); more device types (the business does not buy watches or earbuds).

## Offers on every page (REQ-012)

Every public seller page ends with the offer bar (`components/OfferBar.tsx`, list in `features/offers/offers.ts`): eight ways to sell (one device, several, business, broken, mail or drop-off, price alerts, bonus codes, trade-in days) and the six device type pages. The phone app shows the same list. The home page has a section for each; the shop and the buyers' pages are the other side and carry neither (REQ-082). `features/offers/families.test.ts` fails when a page family loses the bar.

## Sections, and how they map to the CarmaCars car page template

The template (CarmaCars car and place pages): price figures and chart, specification or condition table, place facts, process timeline, terms, questions with structured data, reviews, related links.

| Template section | BuyBack section | Source | Pages |
|---|---|---|---|
| Price figures and chart | offer by storage and condition, offer by condition, price history | price table | worth, offer, sell |
| Condition and specification | grade table; "what counts as broken" | grading table | offer, type, broken, devices |
| Place facts | people, age, income, languages, commute, climate, nearby | kit place-data, GeoNames | offer in a place, `/in` |
| Delivery | mail days, drop-off, collection | carrier table, settings | place pages, business |
| Process | quote, send, inspect, paid | settings | offer, type, broken, how it works |
| Terms | payout, quote hold, before you send, scams, batch selling | settings | offer |
| Questions | FAQ with FAQPage data where the answers carry page data | the FAQ and the price table | worth, offer, type hub, broken, industry, compare |
| Reviews | real reviews of that model only; none shown without them | review table | worth, sell |
| Related links | same type, nearby places, other uses, other types | grid lists | all |

## 2. How the pages are served

Written for the first plan. Where it says a page passes a gate, or names a launch slice, read: every page is offered (section 3).

Read SEO_STRATEGY.md section 4 for the shared machinery; this section is what BuyBack sets.

**Generated on demand, never pre-built.** Every family is one dynamic route that reads one SQL function (`public.seo_page(family, term_slug, place_id)` returning one JSON row, the CarmaCars `public.place_hub` pattern of mig `0095`). `generateStaticParams` returns nothing; `next build` makes no database call for these routes (CarmaCars inventory row "Build without database timeouts"). A URL whose term, place or region is unknown or switched off answers 404 before the app renders (CarmaCars `l/edge/scraper-guard.ts` `offMarketPlace`, here in the Node entry middleware).

**Cache layers (the CarmaCars cost guards, translated from the Worker to our Node + Caddy + Cloudflare free stack).**

| Layer | Rule for BuyBack | CarmaCars source |
|---|---|---|
| Cloudflare edge | One Cache Rule per programmatic prefix (`/sell/`, `/sell-iphone/` and the other `/sell-<device-type>/` roots, `/worth/`, `/business/`, `/compare/`, `/alternatives/`, `/guides/`): cache eligible, respect origin. Origin sends `Cache-Control: public, max-age=600, s-maxage=86400, stale-while-revalidate=604800` (1 day at the edge, 7 days stale-while-revalidate). Only plain GET, no query string, no session cookie, 200 without Set-Cookie | `l/edge/page-cache.ts` `PROGRAMMATIC`, `PROGRAMMATIC_TTL_S`, `PROGRAMMATIC_CC` |
| Origin page store | Rendered HTML gzipped on disk (`/data/buyback/page-cache`), key = path + template epoch, 30 days, LRU-capped at 2 GB (about 100,000 pages at 20 KB); a miss renders once and stores in the background; concurrent misses for one path wait on one render | `l/edge/global-store.ts` (R2 store, `edge-pages/v1/`), mig `0670` |
| Stale on error | Any good public answer is kept 7 days under a stale key; a 5xx or a render slower than 4 s serves the stale copy with `x-edge-stale` | `page-cache.ts` `serveEdge`, `staleKeep`, `busyPage` |
| One DB read per page | Heavy facts precomputed: shared `geo.place_facts` (kit) and the business's own `seo_place_stats` (counts, medians, next dates) refreshed by pg_cron; `seo_links` and hub lists from a `public_read_cache` table up to an hour old | mig `0533_public_read_cache`, `0534` |
| Render cap | A semaphore of 2 concurrent programmatic renders per container; a crawler that finds it full gets 503 with `Retry-After: 120`; people wait their turn and are never refused | new (the Worker had per-request CPU limits instead) |
| Crawler pace | Hub spec 10.4: crawlers paced at 60 pages a minute per app in the Node entry (86,400 a day, about 2.6 million a month at most) | hub spec 10.4 |
| CPU guard | From 70% of the container's `cpus` quota averaged over 15 minutes, or 70% of the month's render budget (Program setting `seo_render_budget_month`, cache-miss renders counted), crawlers on programmatic paths get 503 `Retry-After: 86400` before render; the saved copy still serves people | mig `1860_r35g3_seo_loop` (usage degrade), `ch/11-03-crawl-scope.md` (70% guard) |
| Search scope | Program setting `search_scope` Full or Core, read without a deploy by robots.txt, the sitemaps, IndexNow and the Node entry (Core = the launch slice only; deeper paths disallowed and 403 to crawlers) | `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `ch/11-03-crawl-scope.md` |

**Sitemaps.** `/sitemap.xml` is the index; the kit's `chunk()` caps a file at 50,000 URLs (CarmaCars place files use 25,000 by primary key range, priority files 10,000; keep those sizes). All files at the root (Google reads an index only for files at or below its directory, CarmaCars mig `0124`). Order in the index: `/sitemap-priority-1.xml` first (the launch slice and every page with Search Console clicks in the last 28 days), then fixed pages, then one file set per family and region: `/sitemap-bb-<family>-<region>-<n>.xml`. A sitemap lists only pages that pass the quality gate (section 3), are self-canonical and answer 200; `lastmod` is the page's own content date or the template epoch (`lastmod.ts`). Above 50,000 files, `/sitemap-index-<n>.xml` (CarmaCars mig `0110`). Sitemaps are cached an hour and precomputed into `sitemap_files` (mig `0107`, `0109`). Search Console gets up to 500 sitemaps (kit `gsc-plan.ts`); robots.txt names the index files.

**IndexNow.** One key file per domain from Program settings; changed pages first (`indexnow_queue`, batch 100), then the sweep of gated sitemap URLs (batch 1,000, daily ceiling a setting, default 10,000 for a new domain), back-off 429 by Retry-After else 1 hour doubling to a day, 5xx 10 minutes doubling to 6 hours (CarmaCars mig `0097`, `0124`, `0220`, `1101`, `1103`, `web/src/server/seo-job.ts`). Only gated, in-scope URLs are ever sent.

**Internal linking.**

- Hubs: `/sell/<model>` (national model page, same data as `/worth/<model>`) > province > municipality > neighbourhood; device-type hubs `/sell-<device-type>` link their gated model pages; `/business` links the industry pages.
- Related models: the 6 models sellers most often sell together or next to it (same family, previous and next generation), from real sales, else catalogue siblings.
- Nearby places: 6 nearest gated places for the same model.
- Worth pages link to the place pages for the five largest Ontario cities and to the condition pages of the same model; condition pages link back to the grading guide.

Every page also gets breadcrumbs (BreadcrumbList), the kit `relatedLinks` block (at most 6, same hub first), and no page is deeper than 4 clicks from home (kit `clickDepth`, `tooDeep` in the audit). Links point only at pages that pass the gate (a noindexed page is never linked from an indexed page's body; it can be reached through on-site search).

**Canonical and duplicate rules.**

- `/sell/<model>/<place>` and `/worth/<model>` carry the same offer; the place page must add its own facts (shipping days, drop-off distance, sellers paid nearby) or it is noindex. A condition page whose model has one priced condition 301s to BB1.
- Worth pages do not take a place: the price is the same everywhere, so a place version would be a duplicate; place-specific facts (shipping days, drop-off, payout time) live on BB1 and BB4.
- A model without a current offer price (the device is no longer bought) keeps its URL for people with a plain "not buying this model now" note, `noindex`, and drops out of every sitemap and link.

- Synonyms ("Also searched as"): a synonym term's URL answers 301 to its group's URL in one hop, is in no sitemap, and the group page lists the synonyms in a visible line (CarmaCars `f/places/synonyms.ts` `alsoSearched`, mig `2402` section D). A synonym of a synonym is repointed by trigger.
- "near me", "best", "top", "top rated", "affordable", "local", "professional" never get their own URL: they are synonyms of the base page (Google already localises "near me"; separate pages would be duplicates).
- Query strings (sort, filter, page) never change the canonical; robots.txt disallows them on programmatic prefixes.
- Every page is self-canonical and indexable; there is no gate (section 3).

## 3. Quality

The owner asked that every page is offered (Dec 26, Jan 1), so there is no gate that keeps a page out of search: `place_quality_gate`, `seo_min_facts` and `seo_place_min_sellers` were removed (migration 0136). What keeps pages honest:

- Every sentence comes from the database or a value computed for that page; a missing fact drops its sentence. No invented price, review or rating.
- A model with no price says "ask us"; a place we do not buy from yet says "coming soon".
- Each page has its own title (20 to 60 characters), a description (70 to 160), one h1, a canonical and structured data.
- The near-duplicate check (`src/lib/seo/near-duplicate.ts`, MinHash over five-word shingles) runs in the smoke over programmatic pages.

## 4. CarmaCars files to copy (read-only repo; paths use the inventory short forms)

| Piece | CarmaCars files and migrations | What to change for BuyBack |
|---|---|---|
| Place set (shared) | `web/scripts/places/{build,load}.mjs`, `web/src/features/places/gazetteer.ts`, `/place-data` page, `.github/workflows/places.yml`, mig `0095` (places, place_regions), `0108` | Do not copy per business: use `@almash/kit/places` (SEO_STRATEGY.md section 3). Load the shared release into `geo.*` with `almash-places load`. |
| Terms and synonyms | mig `0095` (`place_terms`), `0098` (term rows), `0115` (coverage, synonyms), `2402` section D (`canonical_slug`, group triggers), `f/places/synonyms.ts` | Rename `place_terms` to `seo_terms`; vertical values become this business's families; seed the term and synonym rows listed in section 1. |
| Page route | `web/src/app/car-rental/[slug]/[place]`, `web/src/app/car-rental/[slug]/page.tsx`, `f/places/{route,HubPage,ServicePage,PlaceLeadForm,data,copy}.tsx?` | One route per family prefix; `HubPage` sections become this business's blocks; lead form posts to this business's `submit_place_lead` kinds. |
| Page read | mig `0095` `public.place_hub`, `2402` (wrapped version with synonyms and market mask) | `public.seo_page(family, term, place)`: one JSON row with facts, score, links; refuses off-region places. |
| Writing kit | `f/kit/{engine,facts,pages,plans,KitText,index}.ts`, `f/kit/lib/*.ts`, `f/kit/kit.test.ts` | Engine as is. Rewrite every bank in `lib/` for this business (no car words); keep the 10,000-address test with the same thresholds. |
| Depth sections | `f/seo/{depth,depth-data,local-data,facts,business,business-data}.ts`, `Depth.tsx`, mig `1100` | Sections become this business's data blocks (section 3 table); `local-data.ts` holds only vetted facts per city. |
| SEO data loads | `web/scripts/{seo-data,seo-import}.mjs`, `wf/seo-data.yml`, mig `0149`, `2001` | Feeds become this business's sources; runs as a server job (hub spec D9: no scheduled GitHub workflows). |
| Copy checks | `f/seo/{copy,copy-lint}.ts`, `scripts/check-seo-copy.mjs`, `web/tests/lint/{seo-audit,linkcheck}.mjs` | Kit `copy-lint.ts` and `audit.ts` first; add this business's banned words and the honesty rules of section 1. |
| Sitemaps | `web/src/app/sitemap*.xml/route.ts`, `app/sitemap-files/{index,priority,places}/[file]/route.ts`, `f/seo/sitemap.ts`, mig `0107`, `0109`, `0110`, `0115`, `0119`, `0124`, `0128` | Use kit `seo/sitemap.ts` (`urlset`, `sitemapIndex`, `chunk`); file families renamed per section 2; gated URLs only. |
| IndexNow | `web/src/server/seo-job.ts`, `f/seo/sweep.test.ts`, mig `0097` (`indexnow_*`), `0124`, `0220`, `1101`, `1103` | As is; daily ceiling default 10,000 for a new domain; sweep reads gated sitemap rows only. |
| Search Console and growth loop | `f/seo/{gsc-sync,gsc-plan,coverage,actions-model}.ts`, `ActionsView.tsx`, `SeoAdmin.tsx`, `GscCard.tsx`, `web/scripts/{gsc,gsc-coverage,seo-queue}.mjs`, mig `0564`, `1103`, `1860`, `2350`, `2640` | Kit already has `gsc-google`, `gsc-sync`, `gsc-plan`, `coverage` (use them); port the SQL of `1860`/`2350`/`2640` and the Admin page. |
| Cache and cost guards | `l/edge/{page-cache,global-store,crawl-scope,bot-shield,scraper-guard}.ts`, `web/custom-worker.ts`, mig `0533`, `0534`, `1860` | Translate to the Node entry middleware + Caddy + one Cloudflare Cache Rule (section 2 table); keep the path regex, TTLs, stale rules and the 70% guard. |
| Reviews on pages | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx`, `f/seo/{reviews-ld.ts,SiteReviews.tsx}` | Kit `reviews-ld.ts`; reviews filtered to this place or region when there are enough. |
| Alternatives and comparisons | mig `0522_seo_alternatives`, `1102_r35m_01_motors_terms`, `2003_r36s_page_families` | Same wording rule: the other company is named only as what was searched, with the not-affiliated sentence, and nothing is said about it; our own figures only. |
| Scope and market switches | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Region switches (Ontario on, every other region off), per-family index switches, `search_scope`. |


Migrations are renumbered into this repo's `db/migrations/` and never edited after they are applied. Every CarmaCars noun (car, vehicle, rental, renter, fleet, delivery reach) is renamed; the copy check fails on CarmaCars words in BuyBack source.

State, Jan 2 2027: the pages above are in pull request 138. They are live only after the next release.
