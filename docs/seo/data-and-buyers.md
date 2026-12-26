# SEO data cards and the buyers' pages (REQ-082, kit place-data)

Sell pages (`/offer`, `/trade-in`, `/cash-for`) carry data cards built in `src/lib/seo/data-blocks.ts`: offer by condition, price history, grade guide, payout timeline, mail time from the place, before you send it, batch selling, scams. Each card reads a figure we hold (price table, public settings, place facts, grade checklists) and is left out when the data is missing. Place cards (people, age, income, languages, commute, climate, nearby) come from `@almash/kit/place-data` and appear only when the kit holds a dataset for the place (see the kit README for the dataset files).

The buyers' tree is separate: `/buy`, `/buy/<model>[/<grade>][/in/<place>]`, its own sitemaps (`/sitemap-buy.xml`, `/buy-sitemaps/<file>`), its own shell. No sell page links to it and it names nothing of the selling side; `src/lib/seo/buy.test.ts` fails if either changes.

- A page is indexable only when the model (and grade) is in stock in the shop now. A place page also needs the place in the core and a local data card; otherwise it is served `noindex, follow`.
- The core sitemap lists stocked model and grade addresses in every core place that has a census dataset. Until the ingest has run it lists none.
- Buyers' blocks not built because no data exists: warranty and return window (V4), carrier bands (V5), battery health per grade (V6), delivery times (V8), financing (V11).

## Pages people found (REQ-112)

A page people found in search stays in it for good: one click, or five showings in a sync at average place 20 or better, is remembered in `app.seo_earned` by the Search Console sync. `src/server/earned.ts` keeps it indexable and in a sitemap while it still stands at its own address. The facts about a place also stand on its hub (`/in/<place>`).
