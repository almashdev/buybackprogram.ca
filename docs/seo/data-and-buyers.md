# SEO data cards and the buyers' pages (REQ-082, kit place-data)

Sell pages (`/offer`, `/trade-in`, `/cash-for`) carry data cards built in `src/lib/seo/data-blocks.ts`: offer by condition, price history, grade guide, payout timeline, mail time from the place, before you send it, batch selling, scams. Each card reads a figure we hold (price table, public settings, place facts, grade checklists) and is left out when the data is missing. Place cards (people, age, income, languages, commute, climate, nearby) come from `@almash/kit/place-data` and appear only when the kit holds a dataset for the place (see the kit README for the dataset files).

The buyers' tree is separate: `/buy`, `/buy/<model>[/<grade>][/in/<place>]`, its own sitemaps (`/sitemap-buy.xml`, `/buy-sitemaps/<file>`), its own shell. No sell page links to it and it names nothing of the selling side; `src/lib/seo/buy.test.ts` fails if either changes.

- A page is indexable only when the model (and grade) is in stock in the shop now and the address names no place (REQ-112). A place page is served `noindex, follow`: it repeats the page of the next town.
- `/buy-sitemaps/base.xml` lists the hub, the shop, its devices, each stocked model and grade, and the pages people found in search.
- Buyers' blocks not built because no data exists: warranty and return window (V4), carrier bands (V5), battery health per grade (V6), delivery times (V8), financing (V11).

## Which pages search engines are offered (REQ-112)

- Offered: the site's own pages, each model's value and type pages, the use-case page of a priced model (`/offer/<model>/for/<use>`), each stocked model in the shop, and one hub for each core place (`/in/<place>`). The facts about a place stand on its hub.
- Not offered, but open and linked: a model in one place (`/offer/<model>/in/<place>`, `/buy/<model>/in/<place>`). The offer is the same wherever a device is mailed from, so these pages repeat each other.
- A page people found stays for good: one click, or five showings in a sync at average place 20 or better, is remembered in `app.seo_earned` (0133) by the Search Console sync. `src/server/earned.ts` keeps it indexable and in the sitemap while it still stands at its own address.
- Checks: `node node_modules/@almash/kit/bin/page-duplication.mjs <address of a running copy>` measures shared text, and `bin/image-audit.mjs` checks pictures.
