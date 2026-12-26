# SEO data cards and the buyers' pages (REQ-082, kit place-data)

Sell pages (`/offer`) carry data cards built in `src/lib/seo/data-blocks.ts`: offer by condition, price history, grade guide, payout timeline, mail time from the place, before you send it, batch selling, scams. Each card reads a figure we hold (price table, public settings, place facts, grade checklists) and is left out when the data is missing. Place cards (people, age, income, languages, commute, climate, nearby) come from `@almash/kit/place-data` and appear only when the kit holds a dataset for the place (see the kit README for the dataset files).

The buyers' tree is separate: `/buy`, `/buy/<model>[/<grade>][/in/<place>]`, its own sitemaps (`/sitemap-buy.xml`, `/buy-sitemaps/<file>`), its own shell. No sell page links to it and it names nothing of the selling side; `src/lib/seo/buy.test.ts` fails if either changes.

- Every page is offered to search: with none in stock it says so, and a place we do not deliver to yet says coming soon.
- The sitemap lists every model and grade, alone and in every place, in stock or not.
- Buyers' blocks not built because no data exists: warranty and return window (V4), carrier bands (V5), battery health per grade (V6), delivery times (V8), financing (V11).

## Every page is offered to search (almash REQ-134)

Owner, Dec 26: "offering every single page". Each page that answers says index, names itself as canonical and stands in one sitemap file, the strongest first (`gridParts` in `src/lib/seo/grid.ts`, `buyParts` in `src/lib/seo/buy.ts`). A model with no price today says "ask us", a place we do not buy from yet says "coming soon", a model with none in stock says so. What moves instead: `/trade-in/...` and `/cash-for/...` (other words for `/offer/...`, which says them itself), a town the source lists twice, short model names. What answers 410: a retired model.

A file is worked out from its number and `app.seo_lists()`, one short read that is kept; two files are made at once, the next asker gets 503 with Retry-After. The facts about a place also stand on its hub (`/in/<place>`).
