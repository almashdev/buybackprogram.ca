# BuyBack SEO pages (programmatic)

> The counts on this page are from the first plan and are out of date. The real ones show in Admin, Search; the rule is REQ-029 (`docs/owner/requirements.md`). Counted Dec 25 over the starting price table: about 168 million addresses, about 3.2 million of them offer pages for a place in Canada.

Used Apple device buyback (iPhone, iPad, MacBook, Apple Watch, AirPods, Mac desktops; other brands later). Programmatic pages answer "sell my <model> <place>", "how much is my <model> worth", "sell broken <model>", "sell iPhones for my business" and "sell vs trade-in", each with BuyBack's own current offer price for that model, storage and condition, payout speed, and how to send it or drop it off. BuyBack buys by mail anywhere in Canada; drop-off is Ontario only (OPEN_QUESTIONS 3), so places outside Canada stay switched off.

Read first: `docs/handoff/SEO_STRATEGY.md` in the Almash repo (shared approach, the shared place set in `@almash/kit/places`, the shared generator `@almash/kit/seo-pages`, cross-site linking rules, the totals of every business).

| | |
|---|---|
| Addressable URLs | 11.93 million (Canada); 4.59 million of them in Ontario |
| Launch sitemap | 19,428 URLs (top 30 models in the 444 Ontario municipalities, worth pages for every priced model, device-type and business pages for the Ontario municipalities, comparisons for the top models) |
| Quality rule | Index only with at least 8 page-specific facts including a real, current offer price for that model from the price table (no price row, or a row older than `price_max_age_days`, means noindex); place pages also need a local signal (sellers paid in that province in 12 months, or the shipping days and drop-off distance for that place). |
| First family ships in | R1 (BB1 Ontario municipalities, BB3, BB6), R2 (BB2, BB4), R3 (BB5, BB7, BB8) |

## 1. Page families

**Dimensions.**

| Dimension | Examples | Size | Source |
|---|---|---|---|
| Device model | iPhone 11 to 16 series (about 30), iPad (about 40), MacBook Air and Pro (about 30), Apple Watch (about 25), AirPods (8), Mac mini and iMac (12) | 150 at launch (about 300 once Samsung and Google are added, OPEN_QUESTIONS 4) | Price table (every model with an active offer price); synonyms ("iPhone 13 Pro Max", "13 pro max", "iphone13promax") 301 |
| Device type | iPhone, iPad, MacBook, Apple Watch, AirPods, Mac desktop | 6 | Fixed list |
| Condition | like new, good, fair, broken or cracked (OPEN_QUESTIONS 5) | 4 | Grading scale in settings |
| Storage | 64 GB to 2 TB | 1 to 6 per model (average 3) | Price table |
| Business / bulk industry | schools, hospitals, law firms, accountants, real estate teams, retailers, telecom resellers, IT leasing, startups, government offices | 40 | Fixed list; valid pairs with device types |
| Comparison / alternative | sell vs Apple Trade In, carrier trade-in, marketplaces, other buyback companies | 28 channel pairs, 30 brands | Owner list; mig `0522` wording |
| How-to topic | back up, sign out of iCloud, turn off Find My, find the IMEI, factory reset, check Activation Lock | 25 | Hand-written guides |
| Place | Canadian cities, towns, neighbourhoods, FSAs (mail buyback anywhere in Canada) | P | `@almash/kit/places` |

P = places: Canada about 13,000 (cities, towns, neighbourhoods and the 1,643 FSAs), Ontario about 5,000, GTA about 800. Planning estimates from SEO_STRATEGY.md section 3; the places build's `counts.json` replaces them. The US part of the shared set stays switched off.

**Families and counts.** "Addressable" means the URL grammar can answer it (a valid combination of real terms and real places). Combinations that make no sense (for example "sell AirPods Pro 2 in broken condition with 1 TB") are excluded by a valid-pairs table, not counted.

| ID | Family | URL pattern | Math (place = P) | Canada | Ontario | GTA |
|---|---|---|---|---|---|---|
| BB1 | Sell a model in a place | `/sell/<model>/<place>` | 150 x P | 1,950,000 | 750,000 | 120,000 |
| BB2 | Sell a model in a condition in a place | `/sell/<model>/<condition>/<place>` | 600 pairs x P | 7,800,000 | 3,000,000 | 480,000 |
| BB3 | What is it worth (no place: the offer is the same everywhere) | `/worth/<model>, /worth/<model>/<storage>/<condition>` | 150 x (1 + 3 x 4) | 1,950 | 1,950 | 1,950 |
| BB4 | Device type in a place | `/sell-<device-type>/<place>` | 6 x P | 78,000 | 30,000 | 4,800 |
| BB5 | Business: industry x device type in a place | `/business/sell-<device-type>/<industry>/<place>` | 160 valid pairs x P | 2,080,000 | 800,000 | 128,000 |
| BB6 | Business / bulk in a place | `/business/<place>` | 1 x P | 13,000 | 5,000 | 800 |
| BB7 | Comparisons and alternatives (no place) | `/compare/sell-vs-<channel>/<model>, /alternatives/<brand>/<model>` | 150 + 30 x 150 + 28 x 6 | 4,818 | 4,818 | 4,818 |
| BB8 | How-to and checks (no place) | `/guides/<topic>/<model-family>` | 25 x 30 families | 750 | 750 | 750 |
| | **Total addressable** | | | **11,928,518** | **4,592,518** | **741,118** |

**Honest read.** About 11.9 million URLs are addressable, and 9.8 million of them are BB1 and BB2 multiplied by every Canadian place. Mailing an iPhone from a small town is real, but the offer for a model is the same in every place, so most place pages differ only by the shipping days and the nearest drop-off. Expect BB1 and BB2 to be indexable at city level only (and BB2 only for the "broken or cracked" and "like new" conditions that people search); neighbourhood and FSA levels stay noindex unless a local signal exists. BB3 worth pages and BB7 comparisons are the strongest non-local families (a real price table, real figures) and are not place-bound. BB5 is small in demand but high in value: a business with 200 phones is a large sale.

Languages multiply later families once a language reaches 90% string coverage (CarmaCars mig `2004` rule) (French for Canada first); they are not counted above.

**Launch slice (stage 1 sitemap).**

| Slice | What | URLs |
|---|---|---|
| BB1 x Ontario municipalities | top 30 models x 444 Ontario municipalities | 13,320 |
| BB3 worth pages | every priced model: the model page plus storage x condition pages | 1,950 |
| BB4 device type | 6 device types x 444 Ontario municipalities | 2,664 |
| BB6 business / bulk | `/business/<place>` for the 444 Ontario municipalities | 444 |
| BB7 comparisons | sell vs trade-in for 150 models, alternatives for 30 brands x top 30 models | 1,050 |
| | **Launch sitemap total** | **19,428** |

## 2. How the pages are served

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
- Every page is self-canonical only when it passes the gate; a page below the gate carries `noindex, follow` and no canonical (kit `pageMeta`).

## 3. Quality gate

Google indexes pages that carry distinct, useful content. Mass-produced pages that only swap a place or keyword are what Google's scaled content abuse policy targets, and a manual action or a site-wide quality demotion hurts every page on the domain, including the money pages. So the addressable set (section 1) is a URL grammar, not a publishing plan: **a page enters the sitemap, IndexNow and the internal links only when it passes the gate below, and the indexed set grows only as fast as quality and Search Console evidence allow.**

Note on CarmaCars: it ran with its quality gate off (`place_quality_gate`, mig `0095`) and later made every page indexable (mig `1100`), because every one of its place pages had live cars, prices and distances. It still needed the Core search scope to keep crawl CPU in check (`ch/11-03-crawl-scope.md`). BuyBack starts on a new domain with little authority, so here the gate is **on** by default and is the only way into the sitemap.

**What makes each page unique (real data, never invented).** Every sentence comes from the database or a value computed for that page; a missing fact drops its sentence, never a filler line (CarmaCars mig `1100` scaled-content rule, `features/seo/depth.ts`).

| Family | Page-specific data that must be on the page |
|---|---|
| BB1 | The current offer for the model by storage and condition (price table, with the date it was set); payout time and methods; shipping days and the prepaid label rule for that place (carrier table); distance to the nearest drop-off point when one exists; devices paid for in that province in 12 months (count, 3 or more); reviews from that province |
| BB2 | Condition-specific offer and what the grade means for that model (grading checklist: screen, body, battery health band, functions); what happens when the inspected grade differs from the quoted one |
| BB3 | Price table by storage and condition with the last update date; price history of the last 90 days (median and range) from our own offers; the next-generation model's offer for context |
| BB4 | The device type's models we buy with their top offers; payout time; mail-in steps; sellers paid in that province |
| BB5 | Bulk terms from settings (minimum quantity, free pickup threshold, payout terms), data-wipe certificate sample, sample bulk offer range for the industry's typical fleet (from our own bulk deals only, otherwise left out), local pickup coverage |
| BB6 | Same bulk terms; pickup coverage and courier days for that place; businesses served in that province in 12 months (count, 3 or more) |
| BB7 | Our own figures only; the other channel is named as what was searched, with the not-affiliated sentence |
| BB8 | The steps for that device family (screens and menu names verified on the current OS), time needed, what to do if locked; links to the models it applies to |

All families also carry: the writing kit text (250 to 600 words, banks written for BuyBack, chosen per address by hash, CarmaCars `features/kit/engine.ts`), FAQs answered with this page's own numbers (FAQPage JSON-LD only when at least 3 answers carry page data), reviews from customers in this place or region when there are real ones (never invented, never AggregateRating without `seo_rating_min_reviews` own reviews), and photos only when real and licensed for that subject.

**Minimum uniqueness rule (`app.seo_page_score`, computed when the page's facts change, stored with the page row).**

1. Data facts: at least **8** facts specific to this page (a fact shared by every sibling page in the family does not count).
2. Price: the model has a **current offer price** (a price-table row set within `price_max_age_days`, default 14, active and not paused); place pages also need a local signal (devices paid for there 3 or more in 12 months, or a drop-off point within 100 km, or carrier days from the carrier table for an FSA that is not remote).
3. Text: kit text at least 250 words; near-duplicate check (MinHash over five-word shingles, 128 hashes) below 0.5 similarity to every sibling page in the same family and place ring; the CI test (`kit.test.ts` port) samples 10,000 addresses and fails above 1% near-duplicates (CarmaCars measured 0).
4. No dead end: at least 3 indexed links out to related pages and a working lead form or booking action.

| Score | Page answers | Sitemap / IndexNow | Linked from indexed pages |
|---|---|---|---|
| Passes 1 to 4 | 200, `index, follow`, self-canonical | Yes | Yes |
| Fails any of 1 to 4 but the place and term exist | 200 for people, `noindex, follow`, no canonical | No | No |
| Region or term switched off, unknown place | 404 before render | No | No |
| Synonym | 301 to the group page | No | No |

Program settings (Admin > Settings > Search, Admin only, audited): `place_quality_gate` (on), `seo_min_facts` (8), `price_max_age_days` (14), `seo_local_signal_min` (3 sales or a drop-off within 100 km), `search_scope` (Core at launch), one index switch per family, one enable switch per region.

**Rollout (Ontario first, matching CarmaCars' decision in mig `2402`: "Keep it to every neighborhood in Ontario"; other regions stay loaded but switched off).**

| Stage | What is in the sitemap | Go to the next stage when (Search Console, 28-day window) | When it does not hold |
|---|---|---|---|
| 1 | Launch slice: BB1 top 30 x Ontario municipalities, BB3, BB4, BB6, BB7 for top models (about 19,400 URLs) | Indexed share of the slice 60% or more (coverage sample), 'Crawled, currently not indexed' under 30%, impressions growing 4 weeks in a row, no manual action | Hold; rewrite striking-distance pages; deepen data; no new URLs |
| 2 | BB1 all priced models in Ontario municipalities; BB2 for "broken" and "like new" conditions; BB4 and BB6 for Ontario neighbourhoods with a signal | Same three conditions on the new set | Hold or pull the lowest-scoring half back to noindex |
| 3 | Other provinces (mail-in covers Canada); BB5 industry pages where the bulk signal holds; BB7 all; BB8; BB2 remaining conditions last | Same conditions per region and family; each new region only where the business really buys by mail | Region stays switched off |

**Growth loop (CarmaCars mig `1860`, `2350`, `2640`, kit `gsc-sync.ts`, `gsc-plan.ts`).** Search Console sync every 3 hours (per page, per page+query); "striking distance" = average position 5 to 30 with 100+ impressions, and "shown a lot, clicked little" = CTR under 1.0% with 100+ impressions. Those pages enter the rewrite queue (up to 5 a day, `seo-queue.mjs` / `seo-import.mjs` flow of `docs/seo-batches.md`): the copy is rewritten from the page's facts and the data block is deepened (more local data, a better FAQ), never padded. Pages not indexed after 30 days are re-sent on a growing schedule (50 URL inspections a day). Coverage is counted by bucket (indexed, crawled not indexed, discovered, unknown) for the priority set and the long tail apart (mig `1103`). A family is expanded only by the stage table above; a family whose indexed share stays under 20% for 8 weeks has its lowest-scoring half set to noindex while its data is improved.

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

## 5. Releases and acceptance

| Release | SEO pages work |
|---|---|
| R1 | BB1 for the top 30 models in Ontario municipalities, BB3 worth pages, BB6 business pages, place set, sitemaps, IndexNow, cache, Search Console; price-table gate |
| R2 | BB2 (broken and like new), BB4, all priced models in Ontario |
| R3 | BB5, BB7, BB8, other provinces by stage rule, growth loop |
| Later | Remaining BB2 conditions and neighbourhood levels by stage rule; Samsung and Google models when added |

Acceptance for the first family (live site; each is a test or a command):

- [ ] `/sell/iphone-13/<an Ontario municipality>` answers 200 with the current offer by storage and condition and its date, shipping days to that place, at least 8 page-specific facts, Breadcrumb + Product (with a real Offer) + FAQPage JSON-LD.
- [ ] Pausing the offer for a model (or letting its price row pass `price_max_age_days`) makes its pages answer 200 with `noindex, follow`, drops them from every sitemap file, the IndexNow queue and all links within one tick (DB test plus linkcheck).
- [ ] The second request for the same page shows `cf-cache-status: HIT` and the origin log shows no render; a burst of 300 distinct uncached pages a minute with a crawler user agent keeps the container under its `cpus` cap, gets 503 with Retry-After once the render queue is full, and a person's request in the same minute gets 200.
- [ ] A page below the gate answers 200 with `noindex, follow`, is absent from every sitemap file and the IndexNow queue, and no indexed page links to it (DB test plus linkcheck).
- [ ] A synonym URL (`/sell/13-pro-max/<place>`) answers 301 to its group page in one hop; the group page shows "Also searched as: ..."; a place in a switched-off set (outside Canada) answers 404 with no database call in the log.
- [ ] Every sitemap file holds at most 50,000 URLs (place files 25,000); `/sitemap-priority-1.xml` is first in the index; 500 sampled sitemap URLs all answer 200, indexable and self-canonical (linkcheck).
- [ ] `kit.test.ts` over 10,000 sampled addresses: no unfilled slot, word counts in range, Flesch 50 or more, near-duplicates (similarity 0.5 or more) under 1%.
- [ ] A changed page (a new price) is in the IndexNow queue within one tick; a mocked 429 pauses the queue until Retry-After.
- [ ] Search Console connected, sitemap index submitted, the 3-hourly sync fills the striking-distance list (shown empty with a plain reason until data exists).

Expansions are not new code: each later family is a term set, a route prefix and its data block, switched on by Program settings once its stage condition (section 3) holds.
