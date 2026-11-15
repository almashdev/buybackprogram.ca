# Search pages: guides, comparisons, site search (migrations 0036, 0037)

Migration `0036_seo_r3.sql` (guides and site search from the staged release 3 SQL; comparisons new), guides in `0037_learn_content.sql`, DB test `29_seo_r3.sql`.

| Part | What changed |
| --- | --- |
| Guides (BB8) | `app.howto` (named so because `app.guide` is the staff guides table): six hand-written guides (back up an iPhone, sign out and turn off Find My, factory reset an iPhone or iPad, find the IMEI, reset an Android phone, check the activation lock), each linked to the models it applies to. Pages `/guides` and `/guides/<slug>` with Article data; Admin edits them on Search. URL shape is `/guides/<task>` rather than SEO_PAGES' `/guides/<topic>/<family>` (one guide covers a family; your default, confirm) |
| Comparisons (BB7) | `seo_compare_page`: `/compare/sell-vs-trade-in/<model>` and `/compare/sell-vs-private-sale/<model>` for every model with a current price, with our own prices and terms only, the not-affiliated line and FAQ data; linked from each model page. The `/alternatives/<brand>/<model>` half of BB7 is not built: it would name other companies |
| Site search | `site_search`: models by name and synonyms, guides by their words, fixed pages. Page `/search` (results are noindex), in the menu |
| Web app | `manifest.webmanifest` in BuyBack's colours |
| Sitemap | `seo_sitemap` lists the comparisons and the guides, gated on a current price and the family switches |
